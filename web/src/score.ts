// 編曲の決めごと。ベースと分散和音の並べ方を、音（tracks.ts）と映像（楽譜の重ね描き）の両方へ同じ形で渡す。
import {
  BAR, SECTIONS, bar0, chords, drums, harmony, lead, sineLine,
  type Chord, type Drums, type Note,
} from "./song.ts";

export function sectionAt(beat: number): string {
  for (const [name, [b, n]] of Object.entries(SECTIONS)) {
    if (b * BAR <= beat && beat < (b + n) * BAR) return name;
  }
  return "tail";
}

export function chordAt(cs: Chord[], beat: number): Chord | undefined {
  return cs.find((c) => c.start <= beat && beat < c.start + c.dur);
}

export interface BassEvent { beat: number; sixteenths: number; midi: number; bright: number; gain: number }
export interface PluckEvent { beat: number; midi: number; bright: number; vel: number; pan: number }

export function bassEvents(cs: Chord[]): BassEvent[] {
  const out: BassEvent[] = [];
  for (let bar = bar0("rhythm") + 6; bar < bar0("outro") + 6; bar++) {
    const name = sectionAt(bar * BAR);
    const bIn = bar - bar0(name);
    // [16分位置, 16分の個数, オクターブ上げるか, 明るさ]
    let pat: [number, number, number, number][];
    if (name === "chorus1" || name === "chorus2") {
      pat = [0, 0, 1, 0, 0, 1, 0, 1].map((o, i) => [i * 2, 1.7, o, 0.9]);
    } else if (name === "verse1" || name === "verse2") {
      pat = [[0, 5.5, 0, 0.5], [6, 2, 0, 0.5], [10, 3.5, 0, 0.5], [14, 1.7, 1, 0.6]];
    } else if (name === "prechorus") {
      pat = Array.from({ length: 8 }, (_, i) => [i * 2, 1.7, 0, 0.5 + 0.1 * bIn]);
    } else if (name === "rhythm") {
      pat = Array.from({ length: 8 }, (_, i) => [i * 2, 1.6, 0, 0.6]);
    } else if (name === "bridge") {
      pat = bIn < 7 ? [[0, 7.6, 0, 0.25], [8, 7.6, 0, 0.25]]
        : Array.from({ length: 8 }, (_, i) => [i * 2, 1.7, 0, 0.7]);
    } else {
      pat = [[0, 15.5, 0, 0.25]];
    }
    for (const [pos, length, octave, bright] of pat) {
      const beat = bar * BAR + pos * 0.25;
      const c = chordAt(cs, beat)!;
      out.push({ beat, sixteenths: length, midi: c.bass + 12 * octave, bright, gain: length > 6 ? 0.6 : 1.0 });
    }
  }
  return out;
}

export function pluckEvents(cs: Chord[]): PluckEvent[] {
  const out: PluckEvent[] = [];
  let arpI = 0;
  for (let bar = bar0("rhythm") + 6; bar < bar0("outro") + 6; bar++) {
    const name = sectionAt(bar * BAR);
    const bIn = bar - bar0(name);
    // [16分位置, 和音の何番目か, 明るさ, 強さ]
    let arp: [number, number, number, number][] = [];
    if (name === "verse1") {
      arp = [0, 1, 2, 3].map((i) => [i * 4, i, 0.35, 0.8]);
    } else if (name === "verse2") {
      arp = [0, 1, 2, 3, 2, 1, 2, 3].map((j, i) => [i * 2, j, 0.4, 0.75]);
    } else if (name === "prechorus") {
      arp = [0, 1, 2, 3, 2, 1, 2, 3].map((j, i) => [i * 2, j, 0.45 + 0.1 * bIn, 0.8]);
    } else if (name === "chorus1" || name === "chorus2") {
      for (let i = 0; i < 16; i++) {
        arp.push([i, [0, 1, 2, 3, 2, 1][arpI % 6], 0.8, i % 4 === 0 ? 1.0 : 0.7]);
        arpI++;
      }
    } else if (name === "bridge") {
      arp = [0, 2, 3, 1].map((j, i) => [i * 4, j, 0.3, 0.8]);
    } else if (name === "outro" && bIn < 4) {
      arp = [0, 1, 2, 3].map((j, i) => [i * 4, j, 0.3, 0.7]);
    }
    arp.forEach(([pos, idx, bright, vel], i) => {
      const beat = bar * BAR + pos * 0.25;
      const c = chordAt(cs, beat)!;
      out.push({ beat, midi: c.pad[idx] + 12, bright: Math.round(bright * 100) / 100, vel, pan: 0.4 * (-1) ** i });
    });
  }
  return out;
}

export interface Score {
  chords: Chord[];
  drums: Drums;
  bass: Note[];
  pluck: Note[];
  lead: Note[];
  harmony: Note[];
  sine: Note[];
}

export function buildScore(): Score {
  const cs = chords();
  const leadNotes = lead().map((x) => ({ ...x, vel: sectionAt(x.start).startsWith("chorus") ? 1.0 : 0.8 }));
  return {
    chords: cs,
    drums: drums(),
    bass: bassEvents(cs).map((e) => ({ start: e.beat, dur: e.sixteenths * 0.25, midi: e.midi })),
    pluck: pluckEvents(cs).map((e) => ({ start: e.beat, dur: 0.25, midi: e.midi })),
    lead: leadNotes,
    harmony: harmony(),
    sine: sineLine(),
  };
}
