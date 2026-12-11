// ブラウザを使わずに、曲の合成と解析を一通り走らせて時間を測る。
//   node scripts/bench.ts [出力先ディレクトリ]
// 出力先を渡すと master.wav（32bit float）と spec.bin（RG8, 768 行 × 列）を書き出す。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeChunk, ROWS, sliceRange } from "../src/dsp/analysis.ts";
import { Mixer, N_COLS, duckCurve, envelope, gateCurve, processStem } from "../src/dsp/mix.ts";
import { makeIr } from "../src/dsp/synth.ts";
import { TRACK_ORDER, renderTrack } from "../src/dsp/tracks.ts";
import { buildScore } from "../src/score.ts";
import { SR } from "../src/song.ts";

const outDir = process.argv[2];
const t0 = performance.now();
const lap = (label: string, since: number) => console.log(`${label.padEnd(14)} ${((performance.now() - since) / 1000).toFixed(2)} s`);

const score = buildScore();
// Node には文字を描く手段がないので、字の代わりに縞の画像を鳴らす
const rows = 120, cols = 480;
const art = { rows, cols, data: new Float32Array(rows * cols).map((_, i) => ((Math.floor(i / cols) >> 3) + (i % cols >> 5)) % 2) };

const gate = gateCurve(), duck = duckCurve(score.drums.kick);
const mixer = new Mixer();
let t = performance.now();
const ir = makeIr();
lap("ir", t);
for (const name of TRACK_ORDER) {
  t = performance.now();
  const tr = renderTrack(name, score, art);
  processStem(name, tr, gate, duck);
  envelope(tr);
  mixer.add(name, tr);
  lap(name, t);
}
t = performance.now();
const master = mixer.finish(ir);
lap("mix", t);

let peak = 0;
for (let i = 0; i < master.l.length; i++) peak = Math.max(peak, Math.abs(master.l[i]), Math.abs(master.r[i]));
console.log("peak", peak.toFixed(3));

t = performance.now();
const spec = new Uint8Array(ROWS * N_COLS * 2);
const CHUNK = 1024;
for (let c0 = 0; c0 < N_COLS; c0 += CHUNK) {
  const c1 = Math.min(N_COLS, c0 + CHUNK);
  const [s0, s1] = sliceRange(c0, c1);
  const sl = (x: Float32Array) => {
    const o = new Float32Array(s1 - s0);
    for (let i = Math.max(0, s0); i < Math.min(x.length, s1); i++) o[i - s0] = x[i];
    return o;
  };
  const d = analyzeChunk(sl(master.l), sl(master.r), c0, c1);
  for (let r = 0; r < ROWS; r++) spec.set(d.subarray(r * (c1 - c0) * 2, (r + 1) * (c1 - c0) * 2), (r * N_COLS + c0) * 2);
}
lap("analysis", t);
lap("total", t0);

if (outDir) {
  mkdirSync(outDir, { recursive: true });
  const n = master.l.length;
  const buf = Buffer.alloc(44 + n * 8);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 8, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 8, 28); buf.writeUInt16LE(8, 32); buf.writeUInt16LE(32, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 8, 40);
  for (let i = 0; i < n; i++) {
    buf.writeFloatLE(master.l[i], 44 + i * 8);
    buf.writeFloatLE(master.r[i], 48 + i * 8);
  }
  writeFileSync(join(outDir, "master.wav"), buf);
  writeFileSync(join(outDir, "spec.bin"), spec);
  console.log("wrote", outDir);
}
