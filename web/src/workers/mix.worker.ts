// 合成されたトラックを受け取りながら足し込み、最後に空間と仕上げを掛けて曲にする。
import { Mixer } from "../dsp/mix.ts";
import { makeIr, type Stereo } from "../dsp/synth.ts";

type Msg = { type: "stem"; name: string; l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> } | { type: "finish" };

const mixer = new Mixer();
let ir: Stereo | null = null;

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data;
  if (m.type === "stem") {
    mixer.add(m.name, { l: m.l, r: m.r });
    self.postMessage({ type: "added", name: m.name });
    return;
  }
  ir ??= makeIr();
  const master = mixer.finish(ir, (step) => self.postMessage({ type: "step", step }));
  self.postMessage({ type: "master", l: master.l, r: master.r }, { transfer: [master.l.buffer, master.r.buffer] });
};
