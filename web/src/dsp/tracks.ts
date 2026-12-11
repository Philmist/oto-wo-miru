// 楽譜を音にする。mv/render_audio.py の楽器と編曲を、トラックごとに独立して作れる形にしたもの。
import { bassEvents, pluckEvents, sectionAt, type Score } from "../score.ts";
import {
  ART_BEATS, ART_F_HI, ART_F_LO, ART_START, BAR, INTRO_END, SR, TAU, TOTAL_SAMPLES,
  bar0, hz, introPartials, sec, type Note,
} from "../song.ts";
import { hp, lp, peakSection, sosfilt } from "./filter.ts";
import { Rng } from "./rng.ts";
import {
  Track, additive, adsr, clap, crash, hat, kick, noise, paint, panGains, riser, saw, snare,
  type Image, type Stereo,
} from "./synth.ts";

const trunc = Math.trunc;

// 各トラックの [音量, ディレイへ送る量, リバーブへ送る量, キックに合わせて沈める深さ]
export const MIX: Record<string, [number, number, number, number]> = {
  air: [1.0, 0.0, 0.0, 0.0],
  tone: [0.085, 0.0, 0.5, 0.0],
  kick: [0.5, 0.0, 0.0, 0.0],
  snare: [0.3, 0.0, 0.16, 0.0],
  hat: [0.17, 0.0, 0.04, 0.0],
  fx: [0.22, 0.0, 0.25, 0.0],
  boom: [0.4, 0.0, 0.9, 0.0],
  bass: [0.19, 0.0, 0.0, 0.55],
  pad: [0.17, 0.0, 0.3, 0.5],
  pluck: [0.15, 0.4, 0.22, 0.25],
  lead: [0.16, 0.28, 0.26, 0.0],
  sine: [0.16, 0.2, 0.45, 0.0],
  choir: [0.2, 0.0, 0.4, 0.4],
  art: [0.3, 0.0, 0.0, 0.0],
};

/** 重いものから先に配ると、並列にしたとき早く終わる。 */
export const TRACK_ORDER = ["lead", "pad", "choir", "bass", "art", "pluck", "sine", "hat", "fx", "snare", "kick", "tone", "air", "boom"];

function memo<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
  const m = new Map<string, R>();
  return (...a: A) => {
    const k = a.join("|");
    let v = m.get(k);
    if (v === undefined) {
      v = fn(...a);
      m.set(k, v);
    }
    return v;
  };
}

// ---------------------------------------------------------------- 楽器

/** 倍音を一気に開いて、すぐ閉じる。 */
const pluck = memo((m: number, dur: number, bright: number): Float64Array => {
  const env = adsr(Math.min(dur, 0.22), 0.002, 0.14, 0.12, 0.1);
  const n = env.length;
  const cutoff = new Float64Array(n);
  for (let i = 0; i < n; i++) cutoff[i] = 450 + 6500 * bright * Math.exp(-i / SR / 0.06);
  const y = additive(hz(m), n, (k) => (k % 2 ? 1.0 : 0.55) / k, { cutoff, slope: 2, res: 0.5, cutoffFalls: true });
  for (let i = 0; i < n; i++) y[i] *= env[i];
  return y;
});

const bass = memo((m: number, dur: number, bright: number): Float64Array => {
  const env = adsr(dur, 0.004, 0.22, 0.55, 0.04);
  const n = env.length;
  const f = hz(m);
  const cutoff = new Float64Array(n);
  for (let i = 0; i < n; i++) cutoff[i] = 170 + 1100 * bright * Math.exp(-i / SR / 0.11);
  const y = additive(f, n, (k) => 1 / k, { cutoff, slope: 2, res: 0.3, cutoffFalls: true });
  for (let i = 0; i < n; i++) {
    const sub = Math.sin((TAU * f * i) / SR);
    y[i] = Math.tanh((0.8 * y[i] + 0.7 * sub) * env[i] * 1.4);
  }
  return y;
});

/** 少しずつ音程をずらしたノコギリ波を束ねる。 */
function pad(notes: number[], dur: number, cutoff: number, attack: number, seed: number): Stereo {
  const env = adsr(dur, attack, 1.0, 1.0, 0.3);
  const n = env.length;
  const r = new Rng(seed);
  const l = new Float64Array(n), rr = new Float64Array(n);
  const voices: [number, number][] = [[-13, -0.8], [-6, 0.5], [0, 0], [7, -0.4], [12, 0.8]];
  for (const m of notes) {
    for (const [cents, pos] of voices) {
      const s = saw(hz(m) * 2 ** (cents / 1200), n, r.uniform());
      const [gl, gr] = panGains(pos);
      for (let i = 0; i < n; i++) {
        l[i] += s[i] * gl;
        rr[i] += s[i] * gr;
      }
    }
  }
  const g = 1 / Math.sqrt(notes.length * 5);
  for (const ch of [l, rr]) {
    for (let i = 0; i < n; i++) ch[i] *= env[i];
    lp(ch, cutoff, 2);
    for (let i = 0; i < n; i++) ch[i] *= g;
  }
  return { l, r: rr };
}

/** ノコギリ波を母音「あ」のフォルマントに通す。 */
function choir(notes: number[], dur: number, seed: number): Stereo {
  const env = adsr(dur, 0.3, 1.0, 1.0, 0.3);
  const n = env.length;
  const r = new Rng(seed);
  const src = { l: new Float64Array(n), r: new Float64Array(n) };
  const f = new Float64Array(n);
  for (const m of notes) {
    [-0.7, 0.0, 0.7].forEach((pos, j) => {
      const ph = r.uniform(0, TAU);
      const rate = 5.0 + 0.45 * j;
      for (let i = 0; i < n; i++) {
        f[i] = hz(m) * 2 ** ((8 * Math.sin((TAU * rate * i) / SR + ph) + 6 * (j - 1)) / 1200);
      }
      const s = saw(f, n, r.uniform());
      const [gl, gr] = panGains(pos);
      for (let i = 0; i < n; i++) {
        src.l[i] += s[i] * gl;
        src.r[i] += s[i] * gr;
      }
    });
  }
  const formants: [number, number, number][] = [[800, 5, 1.0], [1150, 8, 0.55], [2900, 12, 0.16], [3900, 14, 0.08]];
  const g = 1 / Math.sqrt(notes.length * 3);
  const out: Stereo = { l: new Float64Array(n), r: new Float64Array(n) };
  for (const ch of ["l", "r"] as const) {
    for (const [fc, q, gain] of formants) {
      const y = sosfilt([peakSection(fc, q)], Float64Array.from(src[ch]));
      for (let i = 0; i < n; i++) out[ch][i] += gain * y[i];
    }
    hp(out[ch], 350);
    for (let i = 0; i < n; i++) out[ch][i] *= env[i] * g;
  }
  return out;
}

/** ひと続きの単旋律。音程は線としてつながり、音から音へ滑る。[開始秒, 波形] を返す。 */
function monoLine(
  notesIn: Note[], gain: (k: number) => number, partials: number, vibCents: number, glide: number,
  a: number, d: number, s: number, r: number, detune = 0,
): [number, Float64Array] {
  const notes = [...notesIn].sort((x, y) => x.start - y.start);
  const t0 = sec(notes[0].start);
  const t1 = sec(Math.max(...notes.map((x) => x.start + x.dur))) + r * 6 + 0.1;
  const n = trunc((t1 - t0) * SR);
  const logf = new Float64Array(n), age = new Float64Array(n), amp = new Float64Array(n);
  const starts = [...notes.map((x) => trunc((sec(x.start) - t0) * SR)), n];
  const det = detune / 1200;
  notes.forEach((x, i) => {
    const i0 = starts[i], i1 = starts[i + 1];
    const lf = Math.log2(hz(x.midi)) + det;
    for (let j = i0; j < i1; j++) {
      logf[j] = lf;
      age[j] = (j - i0) / SR;
    }
    // 休符のあとは滑らせず、次の音程で待っておく
    const restFrom = i0 + trunc((sec(x.dur) + 0.2) * SR);
    if (i + 1 < notes.length && restFrom < i1) {
      const nf = Math.log2(hz(notes[i + 1].midi)) + det;
      for (let j = restFrom; j < i1; j++) logf[j] = nf;
    }
    const e = adsr(sec(x.dur) * 0.96, a, d, s, r);
    const vel = x.vel ?? 1.0;
    const lim = Math.min(e.length, n - i0);
    for (let j = 0; j < lim; j++) amp[i0 + j] = Math.max(amp[i0 + j], e[j] * vel);
  });
  const alpha = Math.exp(-1 / (glide * SR));
  const f0 = new Float64Array(n);
  let y = logf[0];
  for (let i = 0; i < n; i++) {
    y = (1 - alpha) * logf[i] + alpha * y;
    const ramp = Math.min(1, Math.max(0, (age[i] - 0.18) / 0.3));
    f0[i] = 2 ** (y + (vibCents / 1200) * ramp * Math.sin((TAU * 5.6 * i) / SR));
  }
  const out = additive(f0, n, gain, { maxPartials: partials });
  for (let i = 0; i < n; i++) out[i] *= amp[i];
  return [t0, out];
}

// ---------------------------------------------------------------- 編曲

/** name のトラックを一本だけ作る。art には字の画像が要る。 */
export function renderTrack(name: string, score: Score, art?: Image): Track {
  const tr = new Track(TOTAL_SAMPLES);
  const { chords, drums } = score;

  switch (name) {
    case "air": {
      // 無音のなかの、ごく小さな揺らぎ
      const a0 = sec(2 * BAR), a1 = sec(4 * BAR), a2 = sec(6 * BAR);
      const n = trunc((a2 - a0) * SR);
      const ch = [0, 1].map((c) => lp(noise(n, 5 + c), 3000));
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        const env = t < a1 - a0
          ? Math.sin(Math.min(1, t / (a1 - a0)) * (Math.PI / 2)) ** 2
          : Math.cos(Math.min(1, (t - (a1 - a0)) / (a2 - a1)) * (Math.PI / 2)) ** 2;
        ch[0][i] *= env * 0.004;
        ch[1][i] *= env * 0.004;
      }
      tr.add({ l: ch[0], r: ch[1] }, a0);
      break;
    }
    case "tone": {
      // 最初の音。440 Hz に倍音を一本ずつ、次に 5/4 と 3/2 を重ねる
      const end = sec(INTRO_END);
      introPartials().forEach(([start, f0, k, g], i) => {
        const ts = sec(start);
        const n = trunc((end + 0.5 - ts) * SR);
        const attack = i === 0 ? 3.0 : 0.12;
        const y = new Float64Array(n);
        for (let j = 0; j < n; j++) {
          const t = j / SR;
          let env = Math.sin(Math.min(1, t / attack) * (Math.PI / 2)) ** 2;
          env *= Math.cos(Math.min(1, Math.max(0, (t - (end - 0.75 - ts)) / 1.25)) * (Math.PI / 2)) ** 2;
          y[j] = g * Math.sin(TAU * f0 * k * t) * env;
        }
        const p = ({ 440: 0.0, 550: -0.35, 660: 0.35 } as Record<number, number>)[f0] + (k > 1 ? 0.12 * (-1) ** k : 0);
        tr.add(y, ts, 1, p);
      });
      break;
    }
    case "kick": {
      const k = memo((v: number) => kick(v));
      for (const [beat, vel] of drums.kick) tr.add(k(vel), sec(beat));
      break;
    }
    case "snare": {
      const s = memo((v: number) => snare(v)), c = memo((v: number) => clap(v));
      for (const [beat, vel] of drums.snare) tr.add(s(vel), sec(beat));
      for (const [beat, vel] of drums.clap) tr.add(c(vel), sec(beat), 1, 0.1);
      break;
    }
    case "hat": {
      const h = memo((v: number, decay: number, seed: number) => hat(v, decay, seed));
      drums.hat.forEach(([beat, vel], i) => {
        if (vel > 1.0) tr.add(h(0.8, 0.07, 43), sec(beat), 1, 0.25);
        else tr.add(h(vel, 0.022, 41 + (i % 3)), sec(beat), 1, -0.2);
      });
      const c1 = crash(2.6, 53), c2 = crash(2.6, 54);
      const [l1, r1] = panGains(-0.15), [l2, r2] = panGains(0.15);
      const cr: Stereo = { l: c1.map((v, i) => v * l1 + c2[i] * l2), r: c1.map((v, i) => v * r1 + c2[i] * r2) };
      for (const [beat, vel] of drums.crash) tr.add(cr, sec(beat), vel * 0.55);
      break;
    }
    case "boom": {
      const b = kick(1.0, 0.8);
      for (const s of [bar0("bridge"), bar0("outro")]) tr.add(b, sec(s * BAR));
      break;
    }
    case "fx": {
      const plan: [number, number][] = [
        [(bar0("rhythm") + 7) * BAR, 4.0], [(bar0("prechorus") + 2) * BAR, 7.0], [(bar0("bridge") + 6) * BAR, 7.5],
      ];
      for (const [startBeat, beats] of plan) {
        const length = sec(beats);
        tr.add({ l: riser(length, 300, 12000, 61), r: riser(length, 300, 12000, 62) }, sec(startBeat));
      }
      break;
    }
    case "pad":
    case "choir": {
      const preCut = [1800, 2300, 3000, 3800];
      chords.forEach((c, ci) => {
        const sect = sectionAt(c.start);
        const bIn = trunc(c.start / BAR) - bar0(sect);
        const dur = sec(c.dur), ts = sec(c.start);
        if (name === "choir") {
          if (sect === "chorus2") tr.add(choir(c.pad.slice(1).map((m) => m + 12), dur, 300 + ci), ts);
          return;
        }
        const table: Record<string, [number, number, number]> = {
          rhythm: [1000, 1.4, 0.6], verse1: [1300, 0.25, 0.85], verse2: [1600, 0.25, 0.85],
          prechorus: [preCut[Math.min(bIn, 3)], 0.1, 0.9], chorus1: [4200, 0.04, 1.0],
          chorus2: [4600, 0.04, 1.0], bridge: [850, 0.5, 0.9], outro: [1300, 0.4, 0.8],
        };
        let [cutoff, attack, pg] = table[sect];
        if (sect === "outro" && bIn >= 4) [cutoff, pg] = [900, 0.55];
        if (!(sect === "outro" && bIn >= 6)) tr.add(pad(c.pad, dur, cutoff, attack, 100 + ci), ts, pg);
      });
      break;
    }
    case "bass":
      for (const e of bassEvents(chords)) tr.add(bass(e.midi, sec(e.sixteenths * 0.25), e.bright), sec(e.beat), e.gain);
      break;
    case "pluck":
      for (const e of pluckEvents(chords)) tr.add(pluck(e.midi, 0.2, e.bright), sec(e.beat), e.vel, e.pan);
      break;
    case "lead": {
      // 旋律。冒頭の倍音の櫛（8本）が、そのまま歌う声になる
      for (const [det, p] of [[-5.0, -0.3], [5.0, 0.3]]) {
        const [t0, y] = monoLine(score.lead, (k) => 1 / k ** 1.3, 8, 11.0, 0.028, 0.012, 0.35, 0.7, 0.09, det);
        tr.add(y, t0, 1, p);
      }
      const [t0, y] = monoLine(score.harmony, (k) => 1 / k ** 1.5, 6, 9.0, 0.028, 0.02, 0.35, 0.7, 0.09);
      tr.add(y, t0, 0.6, 0);
      break;
    }
    case "sine": {
      // 純粋な正弦波の線。ブリッジと終わりで戻ってくる
      const outro = bar0("outro") * BAR;
      for (const group of [score.sine.filter((x) => x.start < outro), score.sine.filter((x) => x.start >= outro)]) {
        const [t0, y] = monoLine(group, () => 1, 1, 5.0, 0.07, 0.18, 1.0, 1.0, 0.3);
        tr.add(y, t0);
      }
      const ts = sec((bar0("outro") + 6) * BAR);
      const n = trunc(11.5 * SR);
      const y = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        const env = Math.sin(Math.min(1, t / 0.8) * (Math.PI / 2)) ** 2
          * Math.cos(Math.min(1, Math.max(0, (t - 5.0) / 6.0)) * (Math.PI / 2)) ** 2;
        y[i] = Math.sin(TAU * 440 * t) * env;
      }
      tr.add(y, ts, 0.9);
      break;
    }
    case "art":
      // 字を音にする
      if (art) tr.add(paint(art, sec(ART_BEATS), ART_F_LO, ART_F_HI), sec(ART_START));
      break;
    default:
      throw new Error(`unknown track: ${name}`);
  }
  return tr;
}
