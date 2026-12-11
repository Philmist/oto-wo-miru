// 映像のための解析。完成した音から、多重解像度の対数周波数スペクトログラムを作る（mv/features.py と同じ考え方）。
// 結果は 1 マス 2 バイト（強さ・定位を 0..255 に量子化）で、行が周波数、列が時間。
import { SR } from "../song.ts";
import { RealFFT } from "./fft.ts";
import { COLS_PER_SEC, N_COLS } from "./mix.ts";

export const ROWS = 768;
export const F_MIN = 27.5;
export const F_MAX = 20000.0;
const DB_RANGE = 96.0;
export const HOP = SR / COLS_PER_SEC;

// [窓の長さ, 受け持つ帯域の下端, 上端]。低い音は長い窓で細く、高い音は短い窓で鋭く視る
const WINDOWS: [number, number, number][] = [[8192, 0, 160], [4096, 160, 640], [2048, 640, 2560], [1024, 2560, 1e9]];
export const MAX_HALF = 4096;

export function rowFreqs(edges = false): Float64Array {
  const n = edges ? ROWS + 1 : ROWS;
  const off = edges ? 0 : 0.5;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = F_MIN * (F_MAX / F_MIN) ** ((i + off) / ROWS);
  return out;
}

/** 各窓が各行をどれだけ受け持つか。境目は 1 オクターブかけて入れ替える。 */
function weights(): Float64Array[] {
  const lf = rowFreqs().map(Math.log2);
  const w = WINDOWS.map(([, lo, hi]) => lf.map((v) => {
    const up = lo > 0 ? Math.min(1, Math.max(0, v - Math.log2(lo) + 0.5)) : 1;
    const down = hi < 1e8 ? Math.min(1, Math.max(0, Math.log2(hi) - v + 0.5)) : 1;
    return up * down;
  }));
  for (let r = 0; r < ROWS; r++) {
    let s = 0;
    for (const x of w) s += x[r];
    for (const x of w) x[r] /= s;
  }
  return w;
}

interface WindowPlan {
  nfft: number;
  fft: RealFFT;
  win: Float64Array;
  rows: Int32Array;
  weight: Float64Array;
  c0: Int32Array;
  frac: Float64Array;
  bLo: Int32Array;
  bHi: Int32Array;
  wide: Uint8Array;
}

let plans: WindowPlan[] | null = null;

function getPlans(): WindowPlan[] {
  if (plans) return plans;
  const w = weights();
  const edges = rowFreqs(true), centres = rowFreqs();
  plans = WINDOWS.map(([nfft], wi) => {
    const rows: number[] = [];
    for (let r = 0; r < ROWS; r++) if (w[wi][r] > 0) rows.push(r);
    const win = new Float64Array(nfft);
    let s = 0;
    for (let i = 0; i < nfft; i++) {
      win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (nfft - 1)); // np.hanning
      s += win[i];
    }
    for (let i = 0; i < nfft; i++) win[i] /= s / 2; // 振幅 A の正弦波が A になるように
    const binHz = SR / nfft;
    const n = rows.length;
    const p: WindowPlan = {
      nfft, fft: new RealFFT(nfft), win, rows: Int32Array.from(rows), weight: new Float64Array(n),
      c0: new Int32Array(n), frac: new Float64Array(n), bLo: new Int32Array(n), bHi: new Int32Array(n), wide: new Uint8Array(n),
    };
    rows.forEach((r, i) => {
      p.weight[i] = w[wi][r];
      const lo = Math.floor(edges[r] / binHz);
      const hi = Math.max(Math.ceil(edges[r + 1] / binHz), lo + 1);
      const c = centres[r] / binHz;
      p.bLo[i] = lo;
      p.bHi[i] = hi;
      p.c0[i] = Math.floor(c);
      p.frac[i] = c - Math.floor(c);
      p.wide[i] = hi - lo > 2 ? 1 : 0;
    });
    return p;
  });
  return plans;
}

/** 列 [c0, c1) を解析するのに要るサンプルの範囲。 */
export function sliceRange(c0: number, c1: number): [number, number] {
  return [c0 * HOP - MAX_HALF, (c1 - 1) * HOP + MAX_HALF];
}

/**
 * 列 [c0, c1) を解析する。l, r は sliceRange(c0, c1) の範囲のサンプル（範囲外は 0）。
 * 返り値は [行][列][強さ, 定位] の Uint8Array。
 */
export function analyzeChunk(l: Float32Array, r: Float32Array, c0: number, c1: number): Uint8Array {
  const ncol = c1 - c0;
  const sliceStart = c0 * HOP - MAX_HALF;
  const db = [new Float32Array(ROWS * ncol), new Float32Array(ROWS * ncol)];
  for (const p of getPlans()) {
    const { nfft, fft, win, rows, weight, c0: cb, frac, bLo, bHi, wide } = p;
    const buf = new Float64Array(nfft), re = new Float64Array(fft.bins), im = new Float64Array(fft.bins);
    const mag = new Float64Array(fft.bins);
    for (let ch = 0; ch < 2; ch++) {
      const x = ch ? r : l;
      const d = db[ch];
      for (let col = c0; col < c1; col++) {
        const start = col * HOP - nfft / 2 - sliceStart;
        for (let j = 0; j < nfft; j++) {
          const k = start + j;
          buf[j] = k >= 0 && k < x.length ? x[k] * win[j] : 0;
        }
        fft.forward(buf, re, im);
        for (let k = 0; k < fft.bins; k++) mag[k] = Math.hypot(re[k], im[k]);
        const cc = col - c0;
        for (let i = 0; i < rows.length; i++) {
          let v: number;
          if (wide[i]) {
            v = 0;
            for (let k = bLo[i]; k < bHi[i]; k++) if (mag[k] > v) v = mag[k];
          } else {
            v = mag[cb[i]] * (1 - frac[i]) + mag[cb[i] + 1] * frac[i];
          }
          d[rows[i] * ncol + cc] += weight[i] * 20 * Math.log10(v + 1e-7);
        }
      }
    }
  }
  const out = new Uint8Array(ROWS * ncol * 2);
  for (let i = 0; i < ROWS * ncol; i++) {
    const a0 = 10 ** (db[0][i] / 20), a1 = 10 ** (db[1][i] / 20);
    const mid = Math.sqrt((a0 * a0 + a1 * a1) / 2);
    const level = Math.min(1, Math.max(0, (20 * Math.log10(mid + 1e-7) + DB_RANGE) / DB_RANGE));
    const pan = 0.5 + (0.5 * (a1 - a0)) / (a0 + a1 + 1e-6);
    out[2 * i] = Math.round(level * 255);
    out[2 * i + 1] = Math.round(Math.min(1, Math.max(0, pan)) * 255);
  }
  return out;
}

export { N_COLS };
