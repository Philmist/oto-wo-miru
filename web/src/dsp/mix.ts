// ミックス。トラックを一本ずつ受け取って足し込み、最後に空間と仕上げを掛ける。
// Python 版はすべてのトラックを同時に持っていたが、ここでは受け取ったら畳み込んで捨てる。
import { GAPS, SR, TOTAL_SAMPLES, sec, type Hit } from "../song.ts";
import { hp } from "./filter.ts";
import { MIX } from "./tracks.ts";
import { limiter, pingPong, reverb, type Stereo, type Stereo32 } from "./synth.ts";

export const COLS_PER_SEC = 120;
export const N_COLS = Math.trunc((TOTAL_SAMPLES / SR) * COLS_PER_SEC);

const MASTER_DRIVE = 0.9; // 軽い飽和
const MASTER_GAIN = 1.0; // リミッターへの押し込み

/** 「間」では打楽器以外を切る。残響だけが残る。 */
export function gateCurve(): Float32Array {
  const g = new Float32Array(TOTAL_SAMPLES).fill(1);
  const fade = Math.trunc(0.012 * SR);
  for (const [a, b] of GAPS) {
    const i = Math.trunc(sec(a) * SR), j = Math.trunc(sec(b) * SR);
    for (let k = 0; k < fade; k++) g[i - fade + k] = 1 - k / (fade - 1);
    g.fill(0, i, j);
  }
  return g;
}

/** キックが鳴るたび 1 から落ちて戻る曲線。深さ 1 のときの形。 */
export function duckCurve(kicks: Hit[]): Float32Array {
  const g = new Float32Array(TOTAL_SAMPLES).fill(1);
  const n = Math.trunc(0.5 * SR);
  const shape = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    shape[i] = 1 - Math.exp(-t / 0.1) * Math.min(1, t / 0.005);
  }
  for (const [beat] of kicks) {
    const i = Math.trunc(sec(beat) * SR);
    const lim = Math.min(n, g.length - i);
    for (let k = 0; k < lim; k++) g[i + k] = Math.min(g[i + k], shape[k]);
  }
  return g;
}

/** 音量・間・ダッキングを、その場で掛ける。 */
export function processStem(name: string, x: Stereo32, gate: Float32Array, duck: Float32Array): void {
  const [gain, , , depth] = MIX[name];
  const gated = !["kick", "snare", "boom"].includes(name);
  for (let i = 0; i < x.l.length; i++) {
    let g = gain;
    if (gated) g *= gate[i];
    if (depth) g *= 1 - depth * (1 - duck[i]);
    x.l[i] *= g;
    x.r[i] *= g;
  }
}

/** 映像が読む音量の包絡。1 秒に COLS_PER_SEC 個。 */
export function envelope(x: Stereo32, window = 0.03): Float32Array {
  const hop = SR / COLS_PER_SEC;
  const n = Math.trunc(window * SR);
  const len = x.l.length;
  const out = new Float32Array(N_COLS);
  for (let c = 0; c < N_COLS; c++) {
    const i0 = Math.min(c * hop, len - 1), i1 = Math.min(c * hop + n, len);
    let s = 0;
    for (let i = i0; i < i1; i++) s += (x.l[i] * x.l[i] + x.r[i] * x.r[i]) / 2;
    out[c] = Math.sqrt(Math.max(s, 0) / n);
  }
  return out;
}

const stereo32 = (): Stereo32 => ({ l: new Float32Array(TOTAL_SAMPLES), r: new Float32Array(TOTAL_SAMPLES) });

export class Mixer {
  private dry = stereo32();
  private sendDelay = stereo32();
  private sendReverb = stereo32();

  add(name: string, x: Stereo32): void {
    const [, dly, rev] = MIX[name];
    for (const ch of ["l", "r"] as const) {
      const src = x[ch], dry = this.dry[ch], sd = this.sendDelay[ch], sr = this.sendReverb[ch];
      for (let i = 0; i < src.length; i++) {
        const v = src[i];
        dry[i] += v;
        if (dly) sd[i] += dly * v;
        if (rev) sr[i] += rev * v;
      }
    }
  }

  finish(ir: Stereo, progress: (step: string) => void = () => {}): Stereo32 {
    progress("delay");
    const wetDelay = pingPong(this.sendDelay, sec(0.75));
    for (const ch of ["l", "r"] as const) {
      const sr = this.sendReverb[ch], wd = wetDelay[ch];
      for (let i = 0; i < sr.length; i++) sr[i] += 0.35 * wd[i];
    }
    progress("reverb");
    const wetReverb = reverb(this.sendReverb, ir);
    progress("master");
    const y: Stereo = { l: new Float64Array(TOTAL_SAMPLES), r: new Float64Array(TOTAL_SAMPLES) };
    const norm = Math.tanh(MASTER_DRIVE);
    for (const ch of ["l", "r"] as const) {
      const out = y[ch], dry = this.dry[ch], wd = wetDelay[ch], wr = wetReverb[ch];
      for (let i = 0; i < out.length; i++) out[i] = dry[i] + wd[i] + 0.55 * wr[i];
      hp(out, 22);
      let mean = 0;
      for (let i = 0; i < out.length; i++) mean += out[i];
      mean /= out.length;
      for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] - mean) * MASTER_DRIVE) / norm;
    }
    for (let i = 0; i < y.l.length; i++) {
      y.l[i] *= MASTER_GAIN;
      y.r[i] *= MASTER_GAIN;
    }
    limiter(y.l, y.r, 0.84);
    return { l: Float32Array.from(y.l), r: Float32Array.from(y.r) };
  }
}
