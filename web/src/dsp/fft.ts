// 高速フーリエ変換。長さは 2 の冪。実信号は半分の長さの複素 FFT にまとめて計算する。

interface Plan {
  rev: Uint32Array;
  cos: Float64Array;
  sin: Float64Array;
}

const plans = new Map<number, Plan>();

function getPlan(n: number): Plan {
  const cached = plans.get(n);
  if (cached) return cached;
  const bits = Math.round(Math.log2(n));
  if (1 << bits !== n) throw new Error(`FFT length must be a power of two: ${n}`);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0, x = i; b < bits; b++, x >>= 1) r = (r << 1) | (x & 1);
    rev[i] = r;
  }
  const half = Math.max(1, n >> 1);
  const cos = new Float64Array(half), sin = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    cos[k] = Math.cos((2 * Math.PI * k) / n);
    sin[k] = Math.sin((2 * Math.PI * k) / n);
  }
  const plan = { rev, cos, sin };
  plans.set(n, plan);
  return plan;
}

/** その場で計算する複素 FFT。inverse のときも 1/n は掛けない。 */
export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  const { rev, cos, sin } = getPlan(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  const sgn = inverse ? 1 : -1;
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const wr = cos[k], wi = sgn * sin[k];
        const a = i + j, b = a + half;
        const xr = re[b], xi = im[b];
        const tr = xr * wr - xi * wi, ti = xr * wi + xi * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

/** 長さ n の実信号の FFT。出力は 0..n/2 の n/2+1 本。 */
export class RealFFT {
  readonly n: number;
  readonly bins: number;
  private readonly m: number;
  private readonly zr: Float64Array;
  private readonly zi: Float64Array;
  private readonly wr: Float64Array;
  private readonly wi: Float64Array;

  constructor(n: number) {
    this.n = n;
    this.m = n >> 1;
    this.bins = this.m + 1;
    this.zr = new Float64Array(this.m);
    this.zi = new Float64Array(this.m);
    this.wr = new Float64Array(this.m + 1);
    this.wi = new Float64Array(this.m + 1);
    for (let k = 0; k <= this.m; k++) {
      this.wr[k] = Math.cos((2 * Math.PI * k) / n);
      this.wi[k] = -Math.sin((2 * Math.PI * k) / n);
    }
  }

  forward(x: Float64Array, outRe: Float64Array, outIm: Float64Array): void {
    const { m, zr, zi, wr, wi } = this;
    for (let j = 0; j < m; j++) {
      zr[j] = x[2 * j];
      zi[j] = x[2 * j + 1];
    }
    fft(zr, zi, false);
    for (let k = 0; k <= m; k++) {
      const k1 = k === m ? 0 : k, k2 = k === 0 ? 0 : m - k;
      const ar = zr[k1], ai = zi[k1], br = zr[k2], bi = -zi[k2];
      const er = 0.5 * (ar + br), ei = 0.5 * (ai + bi);
      const or = 0.5 * (ai - bi), oi = -0.5 * (ar - br);
      const c = wr[k], s = wi[k];
      outRe[k] = er + c * or - s * oi;
      outIm[k] = ei + c * oi + s * or;
    }
  }

  /** forward の逆。1/n まで掛けて元の実信号に戻す。 */
  inverse(re: Float64Array, im: Float64Array, out: Float64Array): void {
    const { m, zr, zi, wr, wi } = this;
    for (let k = 0; k < m; k++) {
      const ar = re[k], ai = im[k], br = re[m - k], bi = -im[m - k];
      const er = 0.5 * (ar + br), ei = 0.5 * (ai + bi);
      const dr = 0.5 * (ar - br), di = 0.5 * (ai - bi);
      const c = wr[k], s = wi[k];
      const or = dr * c + di * s, oi = di * c - dr * s;
      zr[k] = er - oi;
      zi[k] = ei + or;
    }
    fft(zr, zi, true);
    const inv = 1 / m;
    for (let j = 0; j < m; j++) {
      out[2 * j] = zr[j] * inv;
      out[2 * j + 1] = zi[j] * inv;
    }
  }
}

/**
 * x と h の畳み込みを、out[offset + i] に足し込む（out の長さで打ち切る）。
 * FFT を使った重畳加算法。
 */
export function convolveInto(x: ArrayLike<number>, h: Float64Array, out: Float32Array | Float64Array, offset = 0): void {
  const M = h.length;
  let nfft = 1;
  while (nfft < 2 * M) nfft <<= 1;
  const L = nfft - M + 1;
  const f = new RealFFT(nfft);
  const buf = new Float64Array(nfft);
  const hr = new Float64Array(f.bins), hi = new Float64Array(f.bins);
  buf.set(h);
  f.forward(buf, hr, hi);
  const xr = new Float64Array(f.bins), xi = new Float64Array(f.bins);
  for (let s = 0; s < x.length && offset + s < out.length; s += L) {
    buf.fill(0);
    const n = Math.min(L, x.length - s);
    for (let j = 0; j < n; j++) buf[j] = x[s + j];
    f.forward(buf, xr, xi);
    for (let k = 0; k < f.bins; k++) {
      const a = xr[k], b = xi[k];
      xr[k] = a * hr[k] - b * hi[k];
      xi[k] = a * hi[k] + b * hr[k];
    }
    f.inverse(xr, xi, buf);
    const base = offset + s;
    const lim = Math.min(nfft, out.length - base);
    for (let j = 0; j < lim; j++) out[base + j] += buf[j];
  }
}
