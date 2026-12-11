// トラックを一本ずつ合成し、音量・間・ダッキングを掛けて返す。
import { duckCurve, envelope, gateCurve, processStem } from "../dsp/mix.ts";
import { renderTrack } from "../dsp/tracks.ts";
import type { Image } from "../dsp/synth.ts";
import { buildScore } from "../score.ts";

const score = buildScore();
let gate: Float32Array | null = null;
let duck: Float32Array | null = null;

self.onmessage = (e: MessageEvent<{ name: string; art?: Image }>) => {
  const { name, art } = e.data;
  const t0 = performance.now();
  gate ??= gateCurve();
  duck ??= duckCurve(score.drums.kick);
  const tr = renderTrack(name, score, art);
  processStem(name, tr, gate, duck);
  const env = envelope(tr);
  let peak = 0;
  for (let i = 0; i < env.length; i++) peak = Math.max(peak, env[i]);
  for (let i = 0; i < env.length; i++) env[i] /= Math.max(peak, 1e-9);
  const { l, r } = tr;
  self.postMessage({ name, l, r, env, ms: performance.now() - t0 }, { transfer: [l.buffer, r.buffer, env.buffer] });
};
