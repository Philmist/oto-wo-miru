// 曲の一区間をスペクトログラムにする。
import { analyzeChunk } from "../dsp/analysis.ts";

self.onmessage = (e: MessageEvent<{ id: number; c0: number; c1: number; l: Float32Array; r: Float32Array }>) => {
  const { id, c0, c1, l, r } = e.data;
  const data = analyzeChunk(l, r, c0, c1);
  self.postMessage({ id, c0, c1, data }, { transfer: [data.buffer] });
};
