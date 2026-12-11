// 種から決まる乱数。xoshiro128** を splitmix32 で初期化する。
// numpy と同じ列にはならないが、同じ種からは毎回同じ音ができる。

function splitmix32(state: number): [number, number] {
  state = (state + 0x9e3779b9) | 0;
  let t = state ^ (state >>> 16);
  t = Math.imul(t, 0x21f0aaad);
  t ^= t >>> 15;
  t = Math.imul(t, 0x735a2d97);
  t ^= t >>> 15;
  return [t >>> 0, state];
}

export class Rng {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;
  private spare: number | null = null;

  constructor(seed: number) {
    let st = seed | 0;
    let v: number;
    [v, st] = splitmix32(st); this.s0 = v;
    [v, st] = splitmix32(st); this.s1 = v;
    [v, st] = splitmix32(st); this.s2 = v;
    [v, st] = splitmix32(st); this.s3 = v;
  }

  nextU32(): number {
    const result = Math.imul(rotl(Math.imul(this.s1, 5), 7), 9) >>> 0;
    const t = this.s1 << 9;
    this.s2 ^= this.s0;
    this.s3 ^= this.s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = rotl(this.s3, 11);
    return result;
  }

  /** [lo, hi) の一様乱数（53 ビット）。 */
  uniform(lo = 0, hi = 1): number {
    const a = this.nextU32() >>> 5, b = this.nextU32() >>> 6;
    return lo + (hi - lo) * ((a * 67108864 + b) * 2 ** -53);
  }

  /** 標準正規分布。Box–Muller 法で2つずつ作る。 */
  normal(): number {
    if (this.spare !== null) {
      const v = this.spare;
      this.spare = null;
      return v;
    }
    let u = 0;
    while (u <= 1e-300) u = this.uniform();
    const v = this.uniform();
    const r = Math.sqrt(-2 * Math.log(u));
    this.spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  }
}

function rotl(x: number, k: number): number {
  return (x << k) | (x >>> (32 - k));
}
