// ローディングの段取り。トラックの合成 → ミックス → 解析を Worker に振り分ける。
import { ROWS, sliceRange } from "./dsp/analysis.ts";
import { N_COLS } from "./dsp/mix.ts";
import type { Image, Stereo32 } from "./dsp/synth.ts";
import { TRACK_ORDER } from "./dsp/tracks.ts";

export interface Generated {
  master: Stereo32;
  spec: Uint8Array; // [行][列][強さ, 定位]
  env: Record<string, Float32Array>;
}

export interface Progress {
  phase: "synth" | "mix" | "analysis";
  label: string;
  done: number; // 0..1、全体の進み
}

const workerCount = (cap: number) => Math.max(2, Math.min(cap, (navigator.hardwareConcurrency || 4) - 1));

function spawn(kind: "synth" | "mix" | "analysis"): Worker {
  // Vite が各 Worker を別ファイルとして束ねられるよう、URL はリテラルで書く
  if (kind === "synth") return new Worker(new URL("./workers/synth.worker.ts", import.meta.url), { type: "module" });
  if (kind === "mix") return new Worker(new URL("./workers/mix.worker.ts", import.meta.url), { type: "module" });
  return new Worker(new URL("./workers/analysis.worker.ts", import.meta.url), { type: "module" });
}

/** 仕事の列を、n 個の Worker で順に片づける。 */
async function pool<J, R>(kind: "synth" | "analysis", n: number, jobs: J[],
  send: (w: Worker, job: J) => void, onResult: (r: R) => void): Promise<void> {
  const workers = Array.from({ length: Math.min(n, jobs.length) }, () => spawn(kind));
  let next = 0;
  await Promise.all(workers.map((w) => new Promise<void>((resolve, reject) => {
    const take = () => {
      if (next >= jobs.length) {
        w.terminate();
        resolve();
        return;
      }
      send(w, jobs[next++]);
    };
    w.onmessage = (e: MessageEvent<R>) => {
      onResult(e.data);
      take();
    };
    w.onerror = (e) => reject(new Error(`${kind} worker: ${e.message}`));
    take();
  })));
}

// 全体の進みに占める各段の重み
const W_SYNTH = 0.45, W_MIX = 0.15, W_ANALYSIS = 0.4;

export async function generate(art: Image, onProgress: (p: Progress) => void): Promise<Generated> {
  // --- 合成とミックス。ミックスは届いたトラックから順に足し込む
  const mixer = spawn("mix");
  const env: Record<string, Float32Array> = {};
  let synthDone = 0;
  let mixStep = 0;
  const master = new Promise<Stereo32>((resolve, reject) => {
    mixer.onmessage = (e) => {
      const m = e.data;
      if (m.type === "step") {
        mixStep++;
        onProgress({ phase: "mix", label: m.step, done: W_SYNTH + (W_MIX * mixStep) / 4 });
      } else if (m.type === "master") {
        mixer.terminate();
        resolve({ l: m.l, r: m.r });
      }
    };
    mixer.onerror = (e) => reject(new Error(`mix worker: ${e.message}`));
  });

  onProgress({ phase: "synth", label: TRACK_ORDER.join(" "), done: 0 });
  await pool<string, { name: string; l: Float32Array; r: Float32Array; env: Float32Array; ms: number }>(
    "synth", workerCount(6), TRACK_ORDER,
    (w, name) => w.postMessage(name === "art" ? { name, art } : { name }),
    ({ name, l, r, env: e, ms }) => {
      env[name] = e;
      mixer.postMessage({ type: "stem", name, l, r }, [l.buffer, r.buffer]);
      synthDone++;
      onProgress({ phase: "synth", label: `${name}  ${(ms / 1000).toFixed(1)} s`, done: (W_SYNTH * synthDone) / TRACK_ORDER.length });
    },
  );
  mixer.postMessage({ type: "finish" });
  const m = await master;

  // --- 解析。曲を列の区間に分け、それぞれに必要なサンプルだけを渡す
  const CHUNK = 768;
  const jobs: [number, number][] = [];
  for (let c0 = 0; c0 < N_COLS; c0 += CHUNK) jobs.push([c0, Math.min(N_COLS, c0 + CHUNK)]);
  const spec = new Uint8Array(ROWS * N_COLS * 2);
  let analysed = 0;
  const slice = (x: Float32Array, s0: number, s1: number) => {
    const o = new Float32Array(s1 - s0);
    const a = Math.max(0, s0), b = Math.min(x.length, s1);
    if (b > a) o.set(x.subarray(a, b), a - s0);
    return o;
  };
  await pool<[number, number], { c0: number; c1: number; data: Uint8Array }>(
    "analysis", workerCount(12), jobs,
    (w, [c0, c1]) => {
      const [s0, s1] = sliceRange(c0, c1);
      const l = slice(m.l, s0, s1), r = slice(m.r, s0, s1);
      w.postMessage({ id: c0, c0, c1, l, r }, [l.buffer, r.buffer]);
    },
    ({ c0, c1, data }) => {
      const w = (c1 - c0) * 2;
      for (let row = 0; row < ROWS; row++) spec.set(data.subarray(row * w, (row + 1) * w), (row * N_COLS + c0) * 2);
      analysed++;
      onProgress({ phase: "analysis", label: `${analysed} / ${jobs.length}`, done: W_SYNTH + W_MIX + (W_ANALYSIS * analysed) / jobs.length });
    },
  );
  return { master: m, spec, env };
}
