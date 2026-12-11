// 音の部品。波形はすべてここで数式から作る。外部の音源・サンプル・プリセットは使わない。
// mv/synth.py を TypeScript に移したもの。信号は Float64Array、ステレオは {l, r}。
import { SR, TAU } from "../song.ts";
import { RealFFT, convolveInto } from "./fft.ts";
import { bp, hp, lp } from "./filter.ts";
import { Rng } from "./rng.ts";

export interface Stereo { l: Float64Array; r: Float64Array }
export interface Stereo32 { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> }

const trunc = Math.trunc;

/** 末尾 n サンプルを 1 から 0 へ直線で下げる（np.linspace(1, 0, n) を掛けるのと同じ）。 */
export function fadeOut(x: Float64Array, n: number): void {
  const off = x.length - n;
  for (let i = 0; i < n; i++) x[off + i] *= n > 1 ? 1 - i / (n - 1) : 1;
}

// ---------------------------------------------------------------- エンベロープ

/** gate 秒だけ鍵を押したときの音量曲線。d と r は指数減衰の時定数。 */
export function adsr(gate: number, a: number, d: number, s: number, r: number): Float64Array {
  const nGate = Math.max(1, trunc(gate * SR));
  const nRel = trunc(r * 6 * SR);
  const env = new Float64Array(nGate + nRel);
  const aa = Math.max(a, 1e-4), dd = Math.max(d, 1e-4), rr = Math.max(r, 1e-4);
  for (let i = 0; i < nGate; i++) {
    const t = i / SR;
    const att = Math.sin(Math.min(1, t / aa) * (Math.PI / 2)) ** 2;
    env[i] = att * (s + (1 - s) * Math.exp(-Math.max(t - a, 0) / dd));
  }
  const last = env[nGate - 1];
  for (let j = 0; j < nRel; j++) env[nGate + j] = last * Math.exp(-(j / SR) / rr);
  fadeOut(env, Math.min(env.length, trunc(0.004 * SR)));
  return env;
}

/** 打楽器用。すぐ立ち上がって指数的に消える。 */
export function perc(length: number, decay: number, attack = 0.001): Float64Array {
  const n = trunc(length * SR);
  const env = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    env[i] = Math.min(1, t / attack) * Math.exp(-t / decay);
  }
  fadeOut(env, Math.min(n, trunc(0.003 * SR)));
  return env;
}

// ---------------------------------------------------------------- 発振

export interface AdditiveOptions {
  cutoff?: number | Float64Array;
  slope?: number;
  res?: number;
  maxPartials?: number;
  seed?: number;
  /** cutoff が時間とともに下がり続けるとき true。消えた倍音の計算を途中で打ち切れる。 */
  cutoffFalls?: boolean;
}

/**
 * 倍音を一本ずつ足して作る声部。gain(k) が k 次倍音の強さ。
 * cutoff（Hz、時変可）より上の倍音は、信号にフィルタを掛けるのではなく振幅を直接弱める。
 */
export function additive(f0: number | Float64Array, n: number, gain: (k: number) => number, opt: AdditiveOptions = {}): Float64Array {
  const { cutoff, slope = 2, res = 0, maxPartials = 200, seed, cutoffFalls = false } = opt;
  const phase = new Float64Array(n);
  let fmax = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const f = typeof f0 === "number" ? f0 : f0[i];
    if (f > fmax) fmax = f;
    acc += f;
    phase[i] = (TAU * acc) / SR;
  }
  const kmax = Math.min(maxPartials, trunc(20000 / fmax));
  const rng = seed !== undefined ? new Rng(seed) : null;
  const phi = new Float64Array(kmax + 1);
  if (rng) for (let k = 0; k <= kmax; k++) phi[k] = rng.uniform(0, TAU);

  const out = new Float64Array(n);
  const h = cutoff !== undefined ? new Float64Array(n) : null;
  for (let k = 1; k <= kmax; k++) {
    const g = gain(k);
    if (g === 0) continue;
    const ph = phi[k];
    if (!h) {
      for (let i = 0; i < n; i++) out[i] += g * Math.sin(k * phase[i] + ph);
      continue;
    }
    let hmax = 0, end = n;
    const ag = Math.abs(g);
    for (let i = 0; i < n; i++) {
      const f = typeof f0 === "number" ? f0 : f0[i];
      const c = typeof cutoff === "number" ? cutoff : (cutoff as Float64Array)[i];
      const ratio = (k * f) / c;
      const r2 = ratio * ratio;
      let v = 1 / Math.sqrt(1 + (slope === 2 ? r2 * r2 : Math.pow(ratio, 2 * slope)));
      if (res && ratio > 0.3 && ratio < 3.4) {
        const l = Math.log2(ratio);
        v *= 1 + res * Math.exp(-(l * l) / 0.045);
      }
      h[i] = v;
      if (v > hmax) hmax = v;
      if (cutoffFalls && ratio > 1.5 && ag * v < 1e-6) {
        end = i + 1;
        break;
      }
    }
    if (hmax * ag < 2e-4) break;
    for (let i = 0; i < end; i++) out[i] += g * h[i] * Math.sin(k * phase[i] + ph);
  }
  return out;
}

/** PolyBLEP で折り返しを抑えたノコギリ波。 */
export function saw(f0: number | Float64Array, n: number, phase0 = 0): Float64Array {
  const y = new Float64Array(n);
  let acc = phase0 % 1;
  for (let i = 0; i < n; i++) {
    const dt = (typeof f0 === "number" ? f0 : f0[i]) / SR;
    acc += dt;
    acc -= Math.floor(acc);
    const t = acc;
    let v = 2 * t - 1;
    if (t < dt) {
      const x = t / dt;
      v -= 2 * x - x * x - 1;
    } else if (t > 1 - dt) {
      const x = (t - 1) / dt;
      v -= x * x + 2 * x + 1;
    }
    y[i] = v;
  }
  return y;
}

export function noise(n: number, seed: number): Float64Array {
  const r = new Rng(seed);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) y[i] = r.normal();
  return y;
}

/** 正規化しない対称ハン窓（scipy.signal.windows.hann と同じ）。 */
function hannSym(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((TAU * i) / (n - 1));
  return w;
}

// ---------------------------------------------------------------- スペクトル上の加工

/**
 * スペクトログラム上で音を削る。mask(f, t) が 0..1 の透過率を返す。
 * scipy.signal.stft / istft（hann、3/4 重ね）と同じ組み立て。
 */
export function spectralShape(x: Float64Array, mask: (f: number, t: number) => number, nfft = 2048): Float64Array {
  const hop = nfft / 4, half = nfft / 2;
  let len = x.length + nfft;
  const extra = ((-(len - nfft) % hop) + hop) % hop;
  len += extra;
  const xp = new Float64Array(len);
  xp.set(x, half);
  const win = new Float64Array(nfft);
  for (let i = 0; i < nfft; i++) win[i] = 0.5 - 0.5 * Math.cos((TAU * i) / nfft);
  const f = new RealFFT(nfft);
  const seg = new Float64Array(nfft), re = new Float64Array(f.bins), im = new Float64Array(f.bins);
  const ola = new Float64Array(len), norm = new Float64Array(len);
  const frames = (len - nfft) / hop + 1;
  for (let k = 0; k < frames; k++) {
    const s0 = k * hop;
    for (let j = 0; j < nfft; j++) seg[j] = xp[s0 + j] * win[j];
    f.forward(seg, re, im);
    const t = s0 / SR;
    for (let b = 0; b < f.bins; b++) {
      const m = mask((b * SR) / nfft, t);
      re[b] *= m;
      im[b] *= m;
    }
    f.inverse(re, im, seg);
    for (let j = 0; j < nfft; j++) {
      ola[s0 + j] += seg[j] * win[j];
      norm[s0 + j] += win[j] * win[j];
    }
  }
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const nv = norm[half + i];
    y[i] = nv > 1e-10 ? ola[half + i] / nv : ola[half + i];
  }
  return y;
}

// ---------------------------------------------------------------- 打楽器

/** 落ちていく正弦波。スペクトログラムでは左上から右下へ流れる一本の線になる。 */
export function kick(vel = 1, length = 0.5): Float64Array {
  const n = trunc(length * SR);
  const env = perc(length, 0.16, 0.0015);
  const click = hp(noise(n, 11), 3000);
  const out = new Float64Array(n);
  const norm = Math.tanh(1.6);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    acc += 55 + 120 * Math.exp(-t / 0.045) + 420 * Math.exp(-t / 0.007); // 行き着く先は A1
    const body = Math.sin((TAU * acc) / SR) * env[i];
    const c = click[i] * Math.exp(-t / 0.0025) * 0.25;
    out[i] = Math.tanh((body + c) * 1.6 * vel) / norm;
  }
  return out;
}

export function snare(vel = 1, length = 0.35): Float64Array {
  const n = trunc(length * SR);
  const nz = bp(noise(n, 23), 900, 9000);
  const env = perc(length, 0.085);
  const out = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    acc += 175 + 90 * Math.exp(-t / 0.02);
    const tone = Math.sin((TAU * acc) / SR) * Math.exp(-t / 0.07);
    out[i] = (0.7 * tone + 0.9 * nz[i] * env[i]) * vel;
  }
  return out;
}

export function clap(vel = 1, length = 0.4): Float64Array {
  const n = trunc(length * SR);
  const nz = bp(noise(n, 31), 900, 4200);
  const out = new Float64Array(n);
  const delays = [0, 0.011, 0.023];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = 0;
    delays.forEach((d, j) => {
      if (t >= d) env += Math.exp(-(t - d) / (j < 2 ? 0.008 : 0.09));
    });
    out[i] = nz[i] * env * vel * 0.8;
  }
  fadeOut(out, 200);
  return out;
}

function metal(n: number, freqs: number[]): Float64Array {
  const m = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (const f of freqs) s += Math.sign(Math.sin(TAU * f * t));
    m[i] = s / freqs.length;
  }
  return m;
}

/** 帯域を絞ったノイズ。スペクトログラムでは高域の短い面になる。 */
export function hat(vel = 1, decay = 0.03, seed = 41): Float64Array {
  const length = decay * 7 + 0.01;
  const n = trunc(length * SR);
  const m = metal(n, [5237, 6841, 8203, 9377, 11083, 12611]);
  const nz = noise(n, seed);
  for (let i = 0; i < n; i++) nz[i] = nz[i] * 0.7 + m[i] * 0.6;
  hp(nz, 7000, 4);
  const env = perc(length, decay, 0.0008);
  for (let i = 0; i < n; i++) nz[i] *= env[i] * vel;
  return nz;
}

export function crash(length = 2.6, seed = 53): Float64Array {
  const n = trunc(length * SR);
  const m = metal(n, [3111, 4177, 5519, 6733, 8089, 9871]);
  const nz = noise(n, seed);
  for (let i = 0; i < n; i++) nz[i] += 0.5 * m[i];
  hp(nz, 3500, 2);
  const env = perc(length, 0.55, 0.002);
  for (let i = 0; i < n; i++) nz[i] *= env[i];
  return nz;
}

/** ノイズの面を、上へ動く帯で切り抜く。 */
export function riser(length: number, fStart = 300, fEnd = 12000, seed = 61): Float64Array {
  const n = trunc(length * SR);
  const y = spectralShape(noise(n, seed), (f, t) => {
    const centre = fStart * (fEnd / fStart) ** Math.min(1, Math.max(0, t / length));
    const l = Math.log2(Math.max(f, 1) / centre);
    return Math.exp(-(l * l) / (2 * 0.35 * 0.35));
  });
  for (let i = 0; i < n; i++) y[i] *= (i / SR / length) ** 2;
  return y;
}

// ---------------------------------------------------------------- 絵を音にする

export interface Image { data: Float32Array; rows: number; cols: number }

/** 画像をスペクトログラムとして鳴らす。行が周波数（対数、上ほど高い）、列が時間。 */
export function paint(img: Image, length: number, fLo: number, fHi: number, seed = 71): Float64Array {
  const { rows, cols, data } = img;
  const n = trunc(length * SR);
  const rng = new Rng(seed);
  const out = new Float64Array(n);
  // 明るさの変化を 12 ms のハン窓でならす。1/16 に間引いた速さで計算してから戻す
  const D = 16;
  const nd = Math.ceil(n / D) + 1;
  const kernel = hannSym(trunc((0.012 * SR) / D));
  const ksum = kernel.reduce((a, b) => a + b, 0);
  const kh = trunc(kernel.length / 2);
  const ampD = new Float64Array(nd), smooth = new Float64Array(nd);
  for (let r = 0; r < rows; r++) {
    const phi = rng.uniform(0, TAU);
    let mx = 0;
    for (let c = 0; c < cols; c++) mx = Math.max(mx, data[r * cols + c]);
    if (mx < 0.02) continue;
    const freq = fLo * (fHi / fLo) ** (1 - r / (rows - 1));
    for (let j = 0; j < nd; j++) {
      const xi = (Math.min(j * D, n - 1) * (cols - 1)) / (n - 1);
      const c0 = Math.min(cols - 2, Math.floor(xi)), fr = xi - c0;
      ampD[j] = data[r * cols + c0] * (1 - fr) + data[r * cols + c0 + 1] * fr;
    }
    for (let j = 0; j < nd; j++) {
      let s = 0;
      for (let k = 0; k < kernel.length; k++) {
        const idx = j + k - kh;
        if (idx >= 0 && idx < nd) s += kernel[k] * ampD[idx];
      }
      smooth[j] = s / ksum;
    }
    const w = (TAU * freq) / SR;
    for (let i = 0; i < n; i++) {
      const jf = i / D, j0 = Math.floor(jf), fr = jf - j0;
      const a = smooth[j0] * (1 - fr) + smooth[j0 + 1] * fr;
      if (a !== 0) out[i] += a * Math.sin(w * i + phi);
    }
  }
  let peak = 1e-9;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < n; i++) out[i] /= peak;
  return out;
}

// ---------------------------------------------------------------- 空間

/** 残響のインパルス応答。ノイズを、周波数ごとに違う速さで減衰させて作る。 */
export function makeIr(length = 3.2, t60Low = 3.0, t60High = 0.9, seed = 81): Stereo {
  const n = trunc(length * SR);
  const span = Math.log2(12000 / 200);
  const chans = [0, 1].map((c) => {
    const y = spectralShape(noise(n, seed + c), (f, t) => {
      if (f <= 120) return 0;
      const x = Math.min(1, Math.max(0, Math.log2(Math.max(f, 60) / 200) / span));
      const t60 = t60Low * (t60High / t60Low) ** x;
      return Math.exp((-6.91 * t) / t60);
    });
    const fin = trunc(0.004 * SR);
    for (let i = 0; i < fin; i++) y[i] *= fin > 1 ? i / (fin - 1) : 1;
    fadeOut(y, 2000);
    let e = 0;
    for (let i = 0; i < n; i++) e += y[i] * y[i];
    const g = 1 / Math.sqrt(e);
    for (let i = 0; i < n; i++) y[i] *= g;
    return y;
  });
  return { l: chans[0], r: chans[1] };
}

/** ステレオ信号に残響をかけ、残響成分だけを同じ長さで返す。 */
export function reverb(x: Stereo32, ir: Stereo, predelay = 0.02): Stereo32 {
  const pd = trunc(predelay * SR);
  const len = x.l.length;
  const out = { l: new Float32Array(len), r: new Float32Array(len) };
  convolveInto(x.l, ir.l, out.l, pd);
  convolveInto(x.r, ir.r, out.r, pd);
  return out;
}

/** 左右に跳ねるディレイ。跳ね返るたびに高域を落とす。返すのは遅延成分だけ。 */
export function pingPong(x: Stereo32, delay: number, feedback = 0.45, repeats = 6, damp = 4500): Stereo32 {
  const d = trunc(delay * SR);
  const len = x.l.length;
  const out = { l: new Float32Array(len), r: new Float32Array(len) };
  const cur = new Float64Array(len);
  for (let i = 0; i < len; i++) cur[i] = (x.l[i] + x.r[i]) / 2;
  let g = 1;
  for (let i = 1; i <= repeats; i++) {
    lp(cur, damp);
    if (i > 1) g *= feedback;
    if (i * d >= len) break;
    const main = (i + 1) % 2 === 0 ? out.l : out.r;
    const side = i % 2 === 0 ? out.l : out.r;
    const off = i * d;
    for (let j = 0; j < len - off; j++) {
      main[off + j] += g * cur[j];
      side[off + j] += 0.25 * g * cur[j];
    }
  }
  return out;
}

/** p は -1（左）から +1（右）。等パワー。 */
export function panGains(p: number): [number, number] {
  const a = ((p + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}

// ---------------------------------------------------------------- 仕上げ

/** 先読みつきのリミッター。ピークの手前から滑らかに音量を下げる。 */
export function limiter(l: Float64Array, r: Float64Array, ceiling = 0.89, window = 0.006): void {
  const w = trunc(window * SR);
  const n = l.length;
  const need = new Float64Array(n);
  for (let i = 0; i < n; i++) need[i] = Math.min(1, ceiling / Math.max(Math.abs(l[i]), Math.abs(r[i]), 1e-9));
  // 幅 2w+1 の最小値（単調キュー）
  const mn = new Float64Array(n);
  const q = new Int32Array(n + 2 * w + 1);
  let head = 0, tail = 0;
  for (let i = 0; i < n + w; i++) {
    if (i < n) {
      while (tail > head && need[q[tail - 1]] >= need[i]) tail--;
      q[tail++] = i;
    }
    const c = i - w;
    if (c >= 0) {
      while (q[head] < c - w) head++;
      mn[c] = need[q[head]];
    }
  }
  // 幅 w+1 の移動平均（中心合わせ、端は端の値で埋める）
  const half = trunc((w + 1) / 2);
  const at = (i: number) => mn[Math.min(n - 1, Math.max(0, i))];
  let s = 0;
  for (let k = -half; k <= w - half; k++) s += at(k);
  for (let i = 0; i < n; i++) {
    const g = s / (w + 1);
    l[i] *= g;
    r[i] *= g;
    s += at(i + w - half + 1) - at(i - half);
  }
}

export class Track {
  readonly l: Float32Array<ArrayBuffer>;
  readonly r: Float32Array<ArrayBuffer>;

  constructor(samples: number) {
    this.l = new Float32Array(samples);
    this.r = new Float32Array(samples);
  }

  /** モノラルなら p で定位させて、t 秒の位置に重ねる。 */
  add(sig: Float64Array | Stereo, t: number, gain = 1, p = 0): void {
    let i = Math.round(t * SR), skip = 0;
    if (i < 0) {
      skip = -i;
      i = 0;
    }
    const sl = sig instanceof Float64Array ? sig : sig.l;
    const j = Math.min(this.l.length, i + sl.length - skip);
    if (sig instanceof Float64Array) {
      const [gl, gr] = panGains(p);
      for (let k = i; k < j; k++) {
        const v = sig[k - i + skip] * gain;
        this.l[k] += v * gl;
        this.r[k] += v * gr;
      }
    } else {
      for (let k = i; k < j; k++) {
        this.l[k] += sig.l[k - i + skip] * gain;
        this.r[k] += sig.r[k - i + skip] * gain;
      }
    }
  }
}
