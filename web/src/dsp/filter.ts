// IIR フィルタ。バターワース特性を双一次変換で設計し、2次の節を縦に並べて掛ける。
import { SR } from "../song.ts";

/** 2次の節: [b0, b1, b2, a1, a2]（a0 = 1） */
export type Section = [number, number, number, number, number];

type C = [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const csqrt = (a: C): C => {
  const r = Math.hypot(a[0], a[1]);
  return [Math.sqrt(Math.max(0, (r + a[0]) / 2)), (a[1] < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (r - a[0]) / 2))];
};
const cprod = (xs: C[]): C => xs.reduce((acc, x) => cmul(acc, x), [1, 0] as C);

const cache = new Map<string, Section[]>();

export function butter(order: number, fc: number | [number, number], type: "low" | "high" | "band", fs = SR): Section[] {
  const key = `${order}:${fc}:${type}:${fs}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const N = order;
  const proto: C[] = [];
  for (let k = 0; k < N; k++) {
    const th = (Math.PI * (2 * k + 1 + N)) / (2 * N);
    proto.push([Math.cos(th), Math.sin(th)]);
  }
  const fs2 = 2 * fs;
  const warp = (f: number) => fs2 * Math.tan((Math.PI * f) / fs);

  let z: C[] = [], p: C[] = [], gain = 1;
  if (type === "low") {
    const wo = warp(fc as number);
    p = proto.map((q) => [q[0] * wo, q[1] * wo]);
    gain = wo ** N;
  } else if (type === "high") {
    const wo = warp(fc as number);
    p = proto.map((q) => cdiv([wo, 0], q));
    z = proto.map(() => [0, 0]);
    gain = cdiv([1, 0], cprod(proto.map((q) => [-q[0], -q[1]] as C)))[0];
  } else {
    const [f1, f2] = fc as [number, number];
    const w1 = warp(f1), w2 = warp(f2);
    const wo = Math.sqrt(w1 * w2), bw = w2 - w1;
    for (const q of proto) {
      const pl: C = [(q[0] * bw) / 2, (q[1] * bw) / 2];
      const s = csqrt([...cmul(pl, pl)].map((v, i) => (i === 0 ? v - wo * wo : v)) as C);
      p.push([pl[0] + s[0], pl[1] + s[1]], [pl[0] - s[0], pl[1] - s[1]]);
    }
    z = proto.map(() => [0, 0]);
    gain = bw ** N;
  }

  // 双一次変換
  const toZ = (q: C): C => cdiv([fs2 + q[0], q[1]], [fs2 - q[0], -q[1]]);
  const zd = z.map(toZ), pd = p.map(toZ);
  while (zd.length < pd.length) zd.push([-1, 0]);
  const num = cprod(z.map((q) => [fs2 - q[0], -q[1]] as C));
  const den = cprod(p.map((q) => [fs2 - q[0], -q[1]] as C));
  const kd = gain * cdiv(num, den)[0];

  // 共役な極を一組ずつ節にし、零点は両端から一つずつ配る
  const poles = pd.filter((q) => q[1] > 1e-12);
  const zeros = zd.map((q) => q[0]).sort((a, b) => a - b);
  const sections: Section[] = poles.map((q, i) => {
    const z1 = zeros[i], z2 = zeros[zeros.length - 1 - i];
    return [1, -(z1 + z2), z1 * z2, -2 * q[0], q[0] * q[0] + q[1] * q[1]];
  });
  sections[0] = [sections[0][0] * kd, sections[0][1] * kd, sections[0][2] * kd, sections[0][3], sections[0][4]];
  cache.set(key, sections);
  return sections;
}

/** scipy.signal.iirpeak と同じ形の、中心だけを通す2次フィルタ。 */
export function peakSection(fc: number, q: number, fs = SR): Section {
  const w0 = (2 * Math.PI * fc) / fs;
  const beta = Math.tan(w0 / q / 2);
  const g = 1 / (1 + beta);
  return [1 - g, 0, -(1 - g), -2 * g * Math.cos(w0), 2 * g - 1];
}

/** その場でフィルタを掛ける（直接形 II 転置）。 */
export function sosfilt(sections: Section[], x: Float64Array): Float64Array {
  for (const [b0, b1, b2, a1, a2] of sections) {
    let z1 = 0, z2 = 0;
    for (let i = 0; i < x.length; i++) {
      const xi = x[i];
      const y = b0 * xi + z1;
      z1 = b1 * xi - a1 * y + z2;
      z2 = b2 * xi - a2 * y;
      x[i] = y;
    }
  }
  return x;
}

export const lp = (x: Float64Array, fc: number, order = 2) => sosfilt(butter(order, fc, "low"), x);
export const hp = (x: Float64Array, fc: number, order = 2) => sosfilt(butter(order, fc, "high"), x);
export const bp = (x: Float64Array, f1: number, f2: number, order = 2) => sosfilt(butter(order, [f1, f2], "band"), x);
