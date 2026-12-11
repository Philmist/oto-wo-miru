// 楽譜。曲の構成・コード進行・旋律・リズムをデータとして持つ。音と映像の両方がここを読む。
// mv/song.py と同じ曲を TypeScript で書き直したもの。位置はすべて「拍」で持ち、秒に直すのは sec() だけ。

export const SR = 48000;
export const TAU = 2 * Math.PI;
export const BPM = 120;
export const BEAT = 60 / BPM;
export const BAR = 4; // 1小節の拍数

export const sec = (beats: number): number => beats * BEAT;

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'F#4' や 'Bb3' を MIDI ノート番号にする（A4 = 69）。 */
export function midi(name: string): number {
  let pc = NOTE[name[0]];
  let i = 1;
  while (name[i] === "#" || name[i] === "b") {
    pc += name[i] === "#" ? 1 : -1;
    i++;
  }
  return 12 * (parseInt(name.slice(i), 10) + 1) + pc;
}

export const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

// 名前: [開始小節, 小節数]
export const SECTIONS: Record<string, [number, number]> = {
  silence: [0, 4], // 無音。数の列だけがある
  sine: [4, 8], // 440 Hz、倍音、整数比
  rhythm: [12, 8], // 落ちる線＝キック、面＝ハイハット
  verse1: [20, 8], // 線を束ねてコード進行にする
  verse2: [28, 8], // 一本の線が動いて旋律になる
  prechorus: [36, 4],
  chorus1: [40, 16],
  bridge: [56, 8], // スペクトログラムに字を書く
  chorus2: [64, 16],
  outro: [80, 8], // 440 Hz に還る
  tail: [88, 4],
};
export const TOTAL_BARS = 92;
export const TOTAL_SEC = sec(TOTAL_BARS * BAR);
export const TOTAL_SAMPLES = Math.trunc(TOTAL_SEC * SR);

export const bar0 = (name: string): number => SECTIONS[name][0];

/** セクションの開始・終了（秒）。 */
export function span(name: string): [number, number] {
  const [b, n] = SECTIONS[name];
  return [sec(b * BAR), sec((b + n) * BAR)];
}

// コード名: [ベース音, パッドの積み方, A メジャーでの度数]
const VOICINGS: Record<string, [string, string[], string]> = {
  "F#m7": ["F#2", ["A3", "C#4", "E4", "F#4"], "VIm7"],
  Dmaj7: ["D2", ["A3", "C#4", "D4", "F#4"], "IVmaj7"],
  A: ["A1", ["A3", "C#4", "E4", "A4"], "I"],
  Aadd9: ["A1", ["A3", "B3", "C#4", "E4"], "Iadd9"],
  A7: ["A1", ["A3", "C#4", "E4", "G4"], "I7"],
  E: ["E2", ["G#3", "B3", "E4", "G#4"], "V"],
  E7: ["E2", ["G#3", "B3", "D4", "E4"], "V7"],
  E7sus4: ["E2", ["A3", "B3", "D4", "E4"], "V7sus4"],
  "C#m7": ["C#2", ["G#3", "B3", "C#4", "E4"], "IIIm7"],
  "C#7": ["C#2", ["G#3", "B3", "C#4", "F4"], "III7"],
  Bm7: ["B1", ["A3", "B3", "D4", "F#4"], "IIm7"],
  Dm6: ["D2", ["A3", "B3", "D4", "F4"], "IVm6"],
};

// 1要素が1小節。配列は小節を2拍ずつに割る。
const VERSE = ["F#m7", "Dmaj7", "A", "E"];
const PROGRESSIONS: Record<string, (string | string[])[]> = {
  rhythm_tail: ["Aadd9", "E"],
  verse: [...VERSE, ...VERSE],
  prechorus: ["Bm7", "C#m7", "Dmaj7", ["E7sus4", "E"]],
  chorus: ["Dmaj7", "E", "C#m7", "F#m7", "Dmaj7", "E", "A", "A7",
    "Dmaj7", "E", "C#7", "F#m7", "Bm7", "E7", "A", "A"],
  bridge: ["F#m7", "E", "Dmaj7", "C#7", "F#m7", "E", "Dmaj7", ["E7sus4", "E7"]],
  outro: ["Dmaj7", "Dm6", "Aadd9", "Aadd9", "Dmaj7", "Dm6", "A", "A"],
};

const CHORD_PLAN: [string, number][] = [
  ["rhythm_tail", bar0("rhythm") + 6],
  ["verse", bar0("verse1")],
  ["verse", bar0("verse2")],
  ["prechorus", bar0("prechorus")],
  ["chorus", bar0("chorus1")],
  ["bridge", bar0("bridge")],
  ["chorus", bar0("chorus2")],
  ["outro", bar0("outro")],
];

export interface Chord {
  start: number;
  dur: number;
  name: string;
  degree: string;
  bass: number;
  pad: number[];
}

export interface Note {
  start: number;
  dur: number;
  midi: number;
  vel?: number;
}

/** コードの並び。start と dur は拍。 */
export function chords(): Chord[] {
  const out: Chord[] = [];
  for (const [prog, startBar] of CHORD_PLAN) {
    PROGRESSIONS[prog].forEach((item, i) => {
      const names = Array.isArray(item) ? item : [item];
      const each = BAR / names.length;
      names.forEach((name, j) => {
        const [bass, pad, degree] = VOICINGS[name];
        out.push({
          start: (startBar + i) * BAR + j * each, dur: each, name, degree,
          bass: midi(bass), pad: pad.map(midi),
        });
      });
    });
  }
  return out;
}

/** '拍 音名 長さ' をカンマ区切りで並べた小節ごとの文字列を、音符の列にする。 */
function parse(lines: string[], startBar: number): Note[] {
  const notes: Note[] = [];
  lines.forEach((line, i) => {
    for (const tok of line.split(",").map((s) => s.trim()).filter(Boolean)) {
      const [beat, name, dur] = tok.split(/\s+/);
      notes.push({ start: (startBar + i) * BAR + parseFloat(beat), dur: parseFloat(dur), midi: midi(name) });
    }
  });
  return notes;
}

// ---- 旋律。長さが小節をまたぐ音は、次の小節の頭を先取りしている（シンコペーション）。

const VERSE_MELODY = [
  "1 C#5 1, 2 E5 .5, 2.5 F#5 1.5",
  "0 F#5 .5, .5 E5 .5, 1 C#5 1, 2 A4 2",
  "1 A4 1, 2 B4 .5, 2.5 C#5 1.5",
  "0 B4 3",
  "1 C#5 1, 2 E5 .5, 2.5 A5 1.5",
  "0 G#5 .5, .5 F#5 .5, 1 E5 1, 2 F#5 2",
  "0 E5 1, 1 C#5 1, 2 B4 .5, 2.5 A4 1.5",
  "0 B4 3",
];

const PRECHORUS_MELODY = [
  "0 D5 1, 1 D5 .5, 1.5 E5 .5, 2 F#5 2",
  "0 E5 1, 1 E5 .5, 1.5 F#5 .5, 2 G#5 2",
  "0 F#5 1, 1 F#5 .5, 1.5 G#5 .5, 2 A5 2",
  "0 B5 3",
];

const CHORUS_MELODY = [
  "0 F#5 1, 1 A5 1.5, 2.5 G#5 .5, 3 F#5 .5, 3.5 E5 3",
  "3 C#5 .5, 3.5 E5 1.5",
  "1 G#5 1.5, 2.5 F#5 .5, 3 E5 .5, 3.5 C#5 3",
  "3 E5 .5, 3.5 F#5 1.5",
  "1 A5 1.5, 2.5 G#5 .5, 3 A5 .5, 3.5 B5 2",
  "1.5 G#5 .5, 2 E5 1.5, 3.5 C#6 2",
  "1.5 B5 .5, 2 A5 2",
  "0 A5 2, 2 G5 2",
  "0 F#5 1, 1 A5 1.5, 2.5 G#5 .5, 3 F#5 .5, 3.5 E5 3",
  "3 C#5 .5, 3.5 E5 .5",
  "0 F5 1, 1 G#5 1.5, 2.5 B5 .5, 3 G#5 .5, 3.5 F#5 3",
  "3 A5 .5, 3.5 B5 .5",
  "0 D6 1.5, 1.5 C#6 .5, 2 B5 1, 3 A5 1",
  "0 B5 1.5, 1.5 A5 .5, 2 G#5 1.5, 3.5 A5 4.5",
  "",
  "",
];

const CHORUS_HARMONY = [
  "0 D5 1, 1 F#5 1.5, 2.5 E5 .5, 3 D5 .5, 3.5 B4 3",
  "3 A4 .5, 3.5 B4 .5",
  "0 C#5 1, 1 F5 1.5, 2.5 G#5 .5, 3 F5 .5, 3.5 C#5 3",
  "3 F#5 .5, 3.5 G#5 .5",
  "0 B5 1.5, 1.5 A5 .5, 2 F#5 1, 3 F#5 1",
  "0 G#5 1.5, 1.5 F#5 .5, 2 E5 1.5, 3.5 E5 4.5",
];

const BRIDGE_SINE = [
  "0 A4 4", "0 G#4 4", "0 F#4 4", "0 F4 4",
  "0 A5 4", "0 G#5 4", "0 F#5 4", "0 A5 2, 2 G#5 2",
];

const OUTRO_SINE = [
  "0 F#5 4", "0 F5 4", "0 E5 8", "",
  "0 F#5 4", "0 F5 4", "0 E5 4", "",
];

export const lead = (): Note[] => [
  ...parse(VERSE_MELODY, bar0("verse2")), ...parse(PRECHORUS_MELODY, bar0("prechorus")),
  ...parse(CHORUS_MELODY, bar0("chorus1")), ...parse(CHORUS_MELODY, bar0("chorus2")),
];

export const harmony = (): Note[] => parse(CHORUS_HARMONY, bar0("chorus2") + 8);

export const sineLine = (): Note[] => [...parse(BRIDGE_SINE, bar0("bridge")), ...parse(OUTRO_SINE, bar0("outro"))];

/** 冒頭の音。平均律ではなく整数比で積む。各要素: [開始拍, 基音 Hz, 倍音番号, 強さ] */
export function introPartials(): [number, number, number, number][] {
  const b = bar0("sine") * BAR;
  const out: [number, number, number, number][] = [[b, 440, 1, 1]];
  for (let i = 0, k = 2; k <= 8; i++, k++) out.push([b + 12 + i * 1.5, 440, k, 1 / k]);
  for (let k = 1; k <= 6; k++) out.push([b + 24, 550, k, 0.7 / k]);
  for (let k = 1; k <= 6; k++) out.push([b + 28, 660, k, 0.7 / k]);
  return out;
}

export const INTRO_END = (bar0("sine") + 8) * BAR;

// ---- リズム。16分音符 16 個で 1 小節。x=強 o=中 .=休み

export type Hit = [number, number];

function hits(pattern: string, bar: number, vel: Record<string, number>): Hit[] {
  const out: Hit[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c !== ".") out.push([bar * BAR + i * 0.25, vel[c]]);
  }
  return out;
}

const V: Record<string, number> = { x: 1.0, o: 0.6, "-": 0.3 };
const FOUR = "x...x...x...x...";
const BACK = "....x.......x...";

export interface Drums {
  kick: Hit[];
  snare: Hit[];
  clap: Hit[];
  hat: Hit[];
  crash: Hit[];
}

/** 各打楽器の [拍, 強さ]。hat の強さが 1 を超えるものは開いたハイハット。 */
export function drums(): Drums {
  const k: Hit[] = [], s: Hit[] = [], c: Hit[] = [], h: Hit[] = [], cr: Hit[] = [];
  const hat16: Record<string, number> = { x: 0.9, o: 0.55, "-": 0.3, O: 1.5 };

  const r = bar0("rhythm");
  k.push(...hits("x.......x.......", r, V));
  for (let b = r + 1; b < r + 8; b++) k.push(...hits(FOUR, b, V));
  h.push(...hits("..o...o...o...o.", r + 2, hat16));
  for (let b = r + 3; b < r + 8; b++) h.push(...hits("x-o-x-o-x-o-x-o-", b, hat16));
  for (let b = r + 4; b < r + 8; b++) c.push(...hits(BACK, b, V));
  s.push(...hits("........o-o-xoxx", r + 7, V));

  for (const name of ["verse1", "verse2"]) {
    const v = bar0(name);
    for (let b = v; b < v + 8; b++) {
      k.push(...hits("x.....x...x.....", b, V));
      s.push(...hits("....o.......o...", b, V));
      h.push(...hits("x.o.x.o.x.o.x.o.", b, hat16));
    }
  }
  s.push(...hits("............-o-x", bar0("verse2") + 7, V));

  const p = bar0("prechorus");
  for (let b = p; b < p + 3; b++) {
    k.push(...hits(FOUR, b, V));
    h.push(...hits("x-o-x-o-x-o-x-o-", b, hat16));
  }
  k.push(...hits("x...x...x.......", p + 3, V));
  s.push(...hits(BACK, p, V));
  s.push(...hits("....x.......x.o.", p + 1, V));
  s.push(...hits("o.o.o.o.o.o.o.o.", p + 2, V));
  s.push(...hits("xxxxxxxxxxxx....", p + 3, V).map(([t], i): Hit => [t, 0.35 + (0.65 * i) / 11]));

  for (const name of ["chorus1", "chorus2"]) {
    const ch = bar0(name);
    cr.push([ch * BAR, 1.0], [(ch + 8) * BAR, 0.8]);
    for (let b = ch; b < ch + 16; b++) {
      k.push(...hits(FOUR, b, V));
      c.push(...hits(BACK, b, V));
      h.push(...hits("x-O-x-O-x-O-x-O-", b, hat16));
    }
    s.push(...hits("............o-xx", ch + 7, V));
    s.push(...hits("........o-o-xxxx", ch + 15, V));
  }

  const br = bar0("bridge");
  for (let b = br + 4; b < br + 7; b++) k.push(...hits("x.......o.......", b, V));
  k.push(...hits("x...x...x...x...", br + 7, V));
  s.push(...hits("....o...o.o.o.o.", br + 6, V));
  s.push(...hits("xxxxxxxxxxxxxx..", br + 7, V).map(([t], i): Hit => [t, 0.35 + (0.65 * i) / 13]));

  const o = bar0("outro");
  cr.push([o * BAR, 0.7]);
  for (let b = o; b < o + 4; b++) k.push(...hits("x...............", b, { x: 0.8 }));

  return { kick: k, snare: s, clap: c, hat: h, crash: cr };
}

// 無音の「間」。ここでは全パートを切る（拍）
export const GAPS: [number, number][] = [
  [(bar0("prechorus") + 3) * BAR + 3, bar0("chorus1") * BAR],
  [(bar0("bridge") + 7) * BAR + 3.5, bar0("chorus2") * BAR],
];

// ブリッジでスペクトログラムに書く字と、その位置
export const ART_TEXT = "音を視る";
export const ART_START = (bar0("bridge") + 2) * BAR + 1.5; // 拍
export const ART_BEATS = 13.0; // 6.5 秒
export const ART_F_LO = 3500.0;
export const ART_F_HI = 15000.0;
