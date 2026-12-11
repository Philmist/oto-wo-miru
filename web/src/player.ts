// 音の再生と、映像が読む時計。時計は実際にスピーカーから出ている位置に合わせる。
import type { Stereo32 } from "./dsp/synth.ts";
import { SR, TOTAL_SEC } from "./song.ts";

export class Player {
  readonly ctx: AudioContext;
  private readonly buf: AudioBuffer;
  private src: AudioBufferSourceNode | null = null;
  private startAt = 0;
  private offset = 0;
  playing = false;
  onEnded: () => void = () => {};

  constructor(master: Stereo32) {
    this.ctx = new AudioContext({ sampleRate: SR, latencyHint: "playback" });
    this.buf = this.ctx.createBuffer(2, master.l.length, SR);
    this.buf.copyToChannel(master.l, 0);
    this.buf.copyToChannel(master.r, 1);
  }

  /**
   * from 秒から鳴らす。時計はこの場で切り替える（resume を待つと、続けて押したシークが古い時刻を基準にしてしまう）。
   * 止まっている AudioContext に start した音は、resume されたところから鳴りはじめる。
   */
  play(from = this.offset): void {
    if (this.ctx.state !== "running") void this.ctx.resume();
    this.stopSource();
    if (from >= TOTAL_SEC) from = 0;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buf;
    src.connect(this.ctx.destination);
    src.onended = () => {
      if (this.src === src) {
        this.src = null;
        this.playing = false;
        this.offset = TOTAL_SEC;
        this.onEnded();
      }
    };
    src.start(0, from);
    this.src = src;
    this.startAt = this.ctx.currentTime - from;
    this.offset = from;
    this.playing = true;
  }

  pause(): void {
    if (!this.playing) return;
    this.offset = this.time();
    this.stopSource();
    this.playing = false;
  }

  seek(t: number): void {
    t = Math.min(TOTAL_SEC, Math.max(0, t));
    if (t >= TOTAL_SEC) {
      // 終わりを越えたら、最後のコマで止める
      this.stopSource();
      const was = this.playing;
      this.playing = false;
      this.offset = TOTAL_SEC;
      if (was) this.onEnded();
    } else if (this.playing) this.play(t);
    else this.offset = t;
  }

  /** いま耳に届いている位置（秒）。 */
  time(): number {
    if (!this.playing) return this.offset;
    const ts = this.ctx.getOutputTimestamp?.();
    let t: number;
    if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.contextTime > 0) {
      t = ts.contextTime + (performance.now() - ts.performanceTime) / 1000 - this.startAt;
    } else {
      t = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0) - this.startAt;
    }
    return Math.min(TOTAL_SEC, Math.max(this.offset - 0.25, t, 0));
  }

  private stopSource(): void {
    if (this.src) {
      const s = this.src;
      this.src = null;
      s.onended = null;
      try { s.stop(); } catch { /* 既に止まっている */ }
    }
  }
}
