// 映像を描く。音の解析データと楽譜だけを材料にする（mv/video.py の移植）。
// 座標は 1920×1080、左下原点。1 コマごとに frame(t) を呼ぶ。
import { N_COLS } from "../dsp/mix.ts";
import { F_MAX, F_MIN, ROWS } from "../dsp/analysis.ts";
import type { Score } from "../score.ts";
import { CHAPTERS, CREDITS, LABELS, LYRICS, NARRATION, TITLE } from "../script.ts";
import { BEAT, SECTIONS, SR, TOTAL_BARS, TOTAL_SEC, sec, span, type Chord, type Note } from "../song.ts";
import { Program, bindTex, canvasTexture, setSampling, target, type Target } from "./gl.ts";
import * as S from "./shaders.ts";
import { MINCHO, monoAtlas, textLine, type Atlas } from "./text.ts";

export const W = 1920, H = 1080;
const PANEL: [number, number, number, number] = [120, 250, 1740, 700];
const PAPER: [number, number, number] = [1.0, 0.93, 0.8];
const L2 = Math.log2;
const LAYER_W = 4096, LAYER_STEP = LAYER_W - 1;
const MAX_GLYPHS = 12000;

const smooth = (t: number, a: number, b: number): number => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** a で現れ b で消える。 */
const pulse = (t: number, a: number, b: number, fin = 0.4, fout = 0.4): number =>
  smooth(t, a, a + fin) * (1 - smooth(t, b - fout, b));

/** キーフレームのあいだを滑らかにつなぐ。 */
function kf(t: number, keys: [number, number][]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i + 1 < keys.length; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t < t1) return v0 + (v1 - v0) * smooth(t, t0, t1);
  }
  return keys[keys.length - 1][1];
}

/** スペクトログラムのどこを映すか: 左端・右端の時刻、下端・上端の log2(Hz)。 */
function camera(t: number): [number, number, number, number] {
  const win = kf(t, [[0, 8.0], [72, 8.0], [79.5, 11.0], [80, 8.0]]);
  let tl = t - 0.72 * win, tr = t + 0.28 * win;
  // ブリッジでは流すのをやめ、一枚の紙（116〜124秒）に左から書いていく
  const page = smooth(t, 115.6, 116.1) - smooth(t, 123.9, 124.4);
  tl += (116.0 - tl) * page;
  tr += (124.0 - tr) * page;
  const flo = kf(t, [[0, L2(110)], [22.5, L2(110)], [24, L2(30)], [39, L2(30)], [41, L2(50)], [72, L2(50)],
    [79, L2(30)], [115.6, L2(30)], [116.1, L2(640)], [123.9, L2(640)], [124.4, L2(30)]]);
  const fhi = kf(t, [[0, L2(7000)], [22.5, L2(7000)], [24, L2(20000)], [39, L2(20000)], [41, L2(3600)],
    [72, L2(3600)], [79, L2(20000)]]);
  return [tl, tr, flo, fhi];
}

const fmtSigned = (v: number) => (v < 0 || Object.is(v, -0) ? "-" : "+") + Math.abs(v).toFixed(4);

export interface MVData {
  spec: Uint8Array;
  env: Record<string, Float32Array>;
  mono: Float32Array;
  score: Score;
}

interface Blur { a: Target; b: Target }

export class MV {
  private readonly gl: WebGL2RenderingContext;
  private readonly env: Record<string, Float32Array>;
  private readonly mono: Float32Array;
  private readonly chords: Chord[];
  private readonly lead: Note[];
  private readonly specTex: WebGLTexture;
  private readonly sdim: [number, number, number, number];
  private readonly waveTex: WebGLTexture;
  private readonly wave = new Float32Array(2048);
  private readonly pSpec: Program;
  private readonly pTerrain: Program;
  private readonly pScope: Program;
  private readonly pBlur: Program;
  private readonly pFinal: Program;
  private readonly pNote: Program;
  private readonly pText: Program;
  private readonly pGlyph: Program;
  private readonly vNote: WebGLVertexArrayObject;
  private readonly vText: WebGLVertexArrayObject;
  private readonly vGlyph: WebGLVertexArrayObject;
  private readonly vFull = new Map<Program, WebGLVertexArrayObject>();
  private readonly nNotes: number;
  private readonly glyphBuf: WebGLBuffer;
  private readonly glyphData = new Float32Array(MAX_GLYPHS * 12);
  private nGlyphs = 0;
  private readonly atlas: Atlas;
  private readonly atlasTex: WebGLTexture;
  private readonly texts = new Map<string, { tex: WebGLTexture; w: number; h: number }>();
  private readonly scene: Target;
  private readonly blur: Blur[];
  private terrainA = 0;

  constructor(gl: WebGL2RenderingContext, data: MVData) {
    this.gl = gl;
    this.env = data.env;
    this.mono = data.mono;
    this.chords = data.score.chords;
    this.lead = [...data.score.lead].sort((a, b) => a.start - b.start);

    // スペクトログラム。時間方向に 4096 列ずつ層に分け、隣の層と 1 列重ねる
    const layers = Math.ceil((N_COLS - 1) / LAYER_STEP);
    this.sdim = [N_COLS, LAYER_W, LAYER_STEP, layers];
    this.specTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.specTex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG8, LAYER_W, ROWS, layers);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const layer = new Uint8Array(LAYER_W * ROWS * 2);
    for (let L = 0; L < layers; L++) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < LAYER_W; c++) {
          const src = (r * N_COLS + Math.min(N_COLS - 1, L * LAYER_STEP + c)) * 2;
          const dst = (r * LAYER_W + c) * 2;
          layer[dst] = data.spec[src];
          layer[dst + 1] = data.spec[src + 1];
        }
      }
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, LAYER_W, ROWS, 1, gl.RG, gl.UNSIGNED_BYTE, layer);
    }
    setSampling(gl, gl.TEXTURE_2D_ARRAY, gl.LINEAR, gl.LINEAR);

    const floatLinear = !!gl.getExtension("OES_texture_float_linear");
    this.waveTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.waveTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, 2048, 1);
    setSampling(gl, gl.TEXTURE_2D, floatLinear ? gl.LINEAR : gl.NEAREST, floatLinear ? gl.LINEAR : gl.NEAREST);

    this.pSpec = new Program(gl, S.FULLSCREEN_VS, S.SPEC_FS);
    this.pTerrain = new Program(gl, S.FULLSCREEN_VS, S.TERRAIN_FS);
    this.pScope = new Program(gl, S.FULLSCREEN_VS, S.SCOPE_FS);
    this.pBlur = new Program(gl, S.FULLSCREEN_VS, S.BLUR_FS);
    this.pFinal = new Program(gl, S.FULLSCREEN_VS, S.FINAL_FS);
    this.pNote = new Program(gl, S.NOTE_VS, S.NOTE_FS);
    this.pText = new Program(gl, S.TEXT_VS, S.TEXT_FS);
    this.pGlyph = new Program(gl, S.GLYPH_VS, S.GLYPH_FS);

    const triBuf = this.buffer(new Float32Array([-1, -1, 3, -1, -1, 3]));
    const quadBuf = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    for (const p of [this.pSpec, this.pTerrain, this.pScope, this.pBlur, this.pFinal]) {
      this.vFull.set(p, this.vao([[p.attrib("in_pos"), triBuf, 2, 0, 0, 0]]));
    }

    const notes = this.buildNotes(data.score);
    this.nNotes = notes.length / 4;
    const noteBuf = this.buffer(notes);
    this.vNote = this.vao([
      [this.pNote.attrib("in_q"), quadBuf, 2, 0, 0, 0],
      [this.pNote.attrib("in_note"), noteBuf, 4, 0, 0, 1],
    ]);
    this.vText = this.vao([[this.pText.attrib("in_q"), quadBuf, 2, 0, 0, 0]]);
    this.glyphBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glyphBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.glyphData.byteLength, gl.DYNAMIC_DRAW);
    this.vGlyph = this.vao([
      [this.pGlyph.attrib("in_q"), quadBuf, 2, 0, 0, 0],
      [this.pGlyph.attrib("in_rect"), this.glyphBuf, 4, 48, 0, 1],
      [this.pGlyph.attrib("in_uv"), this.glyphBuf, 4, 48, 16, 1],
      [this.pGlyph.attrib("in_color"), this.glyphBuf, 4, 48, 32, 1],
    ]);

    this.atlas = monoAtlas();
    this.atlasTex = canvasTexture(gl, this.atlas.canvas, true);
    // 和文はすべて前もって画像にしておく。再生中にテクスチャを作るとコマが落ちる
    for (const [, , text] of NARRATION) this.textTex(text, 46);
    for (const [, , text] of LYRICS) this.textTex(text, 56, 0.1);
    this.textTex(TITLE, 132, 0.22);

    this.scene = target(gl, W, H);
    this.blur = [1, 2, 3].map((s) => ({ a: target(gl, W >> s, H >> s), b: target(gl, W >> s, H >> s) }));
    gl.enable(gl.BLEND);
  }

  // ------------------------------------------------------------ 準備

  private buffer(data: Float32Array): WebGLBuffer {
    const gl = this.gl;
    const b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }

  /** [属性の位置, バッファ, 要素数, 歩幅, 先頭, インスタンスごとか] */
  private vao(attrs: [number, WebGLBuffer, number, number, number, number][]): WebGLVertexArrayObject {
    const gl = this.gl;
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    for (const [loc, buf, size, stride, offset, divisor] of attrs) {
      if (loc < 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(loc, divisor);
    }
    gl.bindVertexArray(null);
    return v;
  }

  private buildNotes(score: Score): Float32Array {
    const rows: number[] = [];
    const add = (notes: Note[], kind: number) => {
      for (const n of notes) rows.push(sec(n.start), sec(n.dur), L2(440) + (n.midi - 69) / 12, kind);
    };
    for (const c of score.chords) add(c.pad.map((m) => ({ start: c.start, dur: c.dur, midi: m })), 0);
    add(score.bass, 1);
    add(score.lead, 2);
    add(score.harmony, 2);
    add(score.pluck, 3);
    add(score.sine, 4);
    return new Float32Array(rows);
  }

  private textTex(s: string, size: number, tracking = 0.06) {
    const key = `${s}|${size}|${tracking}`;
    let t = this.texts.get(key);
    if (!t) {
      const c = textLine(s, size, MINCHO, tracking);
      t = { tex: canvasTexture(this.gl, c), w: c.width, h: c.height };
      this.texts.set(key, t);
    }
    return t;
  }

  private full(p: Program): void {
    const gl = this.gl;
    gl.bindVertexArray(this.vFull.get(p)!);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ------------------------------------------------------------ 描く部品

  private jp(s: string, x: number, y: number, size: number, alpha: number, wipe = 1, align = "l",
    color = PAPER, tracking = 0.06): void {
    if (alpha <= 0.003 || !s) return;
    const gl = this.gl;
    const { tex, w, h } = this.textTex(s, size, tracking);
    if (align === "c") x -= w / 2;
    bindTex(gl, 0, tex);
    this.pText.set({ u_res: [W, H], u_rect: [x, y, w, h], u_color: [...color, alpha], u_wipe: wipe, u_tex: 0 });
    gl.bindVertexArray(this.vText);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** 等幅の文字をためておく。flushGlyphs でまとめて描く。 */
  private monoText(s: string, x: number, y: number, size: number, alpha: number, align = "l", color = PAPER): void {
    if (alpha <= 0.003) return;
    const [adv, cw, ch, pad, desc] = this.atlas.em.map((v) => v * size);
    const chars = [...s];
    if (align === "r") x -= adv * chars.length;
    else if (align === "c") x -= (adv * chars.length) / 2;
    chars.forEach((c, i) => {
      const uv = this.atlas.uv.get(c);
      if (c === " " || !uv || this.nGlyphs >= MAX_GLYPHS) return;
      this.glyphData.set([x + i * adv - pad, y - pad - desc, cw, ch, ...uv, ...color, alpha], this.nGlyphs * 12);
      this.nGlyphs++;
    });
  }

  private flushGlyphs(): void {
    if (!this.nGlyphs) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glyphBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.glyphData, 0, this.nGlyphs * 12);
    bindTex(gl, 0, this.atlasTex);
    this.pGlyph.set({ u_res: [W, H], u_tex: 0 });
    gl.bindVertexArray(this.vGlyph);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nGlyphs);
    this.nGlyphs = 0;
  }

  private envAt(name: string, t: number): number {
    const e = this.env[name];
    return e[Math.min(e.length - 1, Math.max(0, Math.trunc(t * 120)))];
  }

  private chordAt(t: number): [Chord | undefined, Chord | undefined] {
    const beat = t / BEAT;
    const i = this.chords.findIndex((c) => c.start <= beat && beat < c.start + c.dur);
    return i < 0 ? [undefined, undefined] : [this.chords[i], this.chords[i + 1]];
  }

  private leadAt(t: number): number | null {
    const beat = t / BEAT;
    for (const n of this.lead) {
      if (n.start <= beat && beat < n.start + n.dur + 0.1) return L2(440) + (n.midi - 69) / 12;
    }
    return null;
  }

  /** いまの波形を 2048 サンプルぶんテクスチャに載せる。 */
  private loadWave(t: number): void {
    let i = Math.trunc(t * SR);
    // 周期のわかっている場面では、波が止まって見えるよう周期の整数倍の位置から切り出す
    const period = t < 20 || t >= 172 ? SR / 440 : t < 24.4 ? SR / 110 : 0;
    if (period) i = Math.trunc(Math.round(Math.round(i / period) * period));
    const m = this.mono, seg = this.wave;
    seg.fill(0);
    const a = Math.max(0, i), b = Math.min(m.length, i + 2048);
    for (let k = a; k < b; k++) seg[k - i] = m[k];
    let peak = 0;
    for (let k = Math.max(0, i - 4096); k < Math.min(m.length, i + 4096); k++) peak = Math.max(peak, Math.abs(m[k]));
    const g = 0.92 / Math.max(peak, 0.06);
    for (let k = 0; k < 2048; k++) seg[k] *= g;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.waveTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2048, 1, gl.RED, gl.FLOAT, seg);
  }

  // ------------------------------------------------------------ 1コマ

  frame(t: number): void {
    const gl = this.gl;
    const [b, a] = span("chorus1"), [b2, a2] = span("chorus2");
    const terrainA = Math.max(pulse(t, b, a + 0.3, 0.05, 0.6), pulse(t, b2, a2 + 0.5, 0.05, 0.9));
    const gap = Math.max(pulse(t, 79.5, 80.0, 0.08, 0.02), pulse(t, 127.75, 128.0, 0.06, 0.02));
    const specA = Math.max(pulse(t, 12.0, 80.0, 1.2, 0.02), pulse(t, 111.7, 128.0, 0.6, 0.02), pulse(t, 159.6, 177.5, 0.9, 1.6))
      * (1 - gap);
    this.terrainA = terrainA;
    const inChorus = (b <= t && t < a) || (b2 <= t && t < a2) ? 1 : 0;
    const kick = this.envAt("kick", t);
    const cam = camera(t);
    const [tl, tr, flo, fhi] = cam;
    const [, , pw, ph] = PANEL;
    const ftex = [L2(F_MIN), L2(F_MAX)];

    this.loadWave(t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE);

    // --- 枠の中: スペクトログラムと、その上に重ねる楽譜
    if (specA > 0.003) {
      gl.viewport(...PANEL);
      bindTex(gl, 0, this.specTex, gl.TEXTURE_2D_ARRAY);
      const page = smooth(t, 115.6, 116.1) - smooth(t, 123.9, 124.4);
      const ceil = kf(t, [[0, 0.76], [23, 0.76], [25, 0.88]]) - 0.14 * page;
      this.pSpec.set({
        u_spec: 0, u_sdim: this.sdim, u_dur: TOTAL_SEC, u_time: [tl, tr], u_freq: [flo, fhi], u_ftex: ftex,
        u_level: [kf(t, [[0, 0.5], [23, 0.5], [25, 0.32]]), ceil], u_res: [pw, ph], u_now: t, u_alpha: specA, u_grid: 0.5,
        u_treble: 0,
      });
      this.full(this.pSpec);
      const noteA = Math.max(pulse(t, 40.0, 79.5, 1.0, 0.1), pulse(t, 112.2, 115.7, 0.5, 0.3),
        pulse(t, 124.3, 127.7, 0.4, 0.1), pulse(t, 160.0, 176.5, 0.8, 1.0)) * specA;
      if (noteA > 0.003) {
        this.pNote.set({ u_time: [tl, tr], u_freq: [flo, fhi], u_res: [pw, ph], u_now: t, u_alpha: noteA });
        gl.bindVertexArray(this.vNote);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nNotes);
      }
      gl.viewport(0, 0, W, H);
    }

    // --- サビ: スペクトログラムを地形として見る
    if (terrainA > 0.003) {
      bindTex(gl, 0, this.specTex, gl.TEXTURE_2D_ARRAY);
      bindTex(gl, 1, this.waveTex);
      const fr = [L2(40), L2(16000)];
      const lead = this.leadAt(t);
      // 1回目は斜めから眺め、2回目は谷の底から輪を正面に見る
      const second = t >= b2 - 1 ? 1 : 0;
      const u = (t - (second ? b2 : b)) / (a - b);
      this.pTerrain.set({
        u_spec: 0, u_sdim: this.sdim, u_wave: 1, u_dur: TOTAL_SEC, u_ftex: ftex, u_frange: fr,
        u_level: [0.44, 0.9], u_res: [W, H], u_now: t, u_hist: 5.5 + 1.5 * second,
        u_amp: 0.34 + 0.04 * second, u_alpha: terrainA,
        u_kick: kick, u_lead: lead !== null ? (lead - fr[0]) / (fr[1] - fr[0]) : -1,
        u_lead_amp: lead !== null ? this.envAt("lead", t) : 0, u_warm: second,
        u_horizon: 0.57 + 0.02 * u, u_sway: (1 - second) * 0.16 * Math.sin(2 * Math.PI * u),
        u_valley: second, u_ring: 0.175 + 0.015 * second,
      });
      this.full(this.pTerrain);
    }

    // --- 波形。はじめは画面いっぱい、線が見えてからは右下の帯に退く
    const big = 1 - smooth(t, 12.0, 13.2) + smooth(t, 175.8, 177.8);
    const scopeA = smooth(t, 0.6, 1.8) * (1 - 0.25 * (1 - big)) * (1 - terrainA) * (1 - gap) * (1 - smooth(t, 182.3, 183.6));
    if (scopeA > 0.003) {
      bindTex(gl, 0, this.waveTex);
      const rect = [1160 * (1 - big), 1860 + 60 * big, 132 + (540 - 132) * big, 52 + (t < 100 ? 150 : 90) * big];
      const spn = (1536 + (545 - 1536) * big) / 2048;
      this.pScope.set({ u_wave: 0, u_res: [W, H], u_rect: rect, u_span: spn, u_alpha: scopeA, u_color: PAPER });
      this.full(this.pScope);
    }

    // --- 文字
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.drawNumbers(t);
    this.drawAxes(t, specA, cam);
    this.drawHud(t);
    this.drawWords(t);
    this.flushGlyphs();

    // --- にじみと仕上げ
    gl.blendFunc(gl.ONE, gl.ZERO);
    let src = this.scene.tex;
    this.blur.forEach(({ a: ta, b: tb }) => {
      for (const [tin, dst, dir] of [[src, ta, [1 / ta.w, 0]], [ta.tex, tb, [0, 1 / tb.h]]] as [WebGLTexture, Target, number[]][]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.w, dst.h);
        bindTex(gl, 0, tin);
        this.pBlur.set({ u_tex: 0, u_dir: dir });
        this.full(this.pBlur);
      }
      src = tb.tex;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    bindTex(gl, 0, this.scene.tex);
    this.blur.forEach(({ b: tb }, i) => bindTex(gl, i + 1, tb.tex));
    this.pFinal.set({
      u_scene: 0, u_b1: 1, u_b2: 2, u_b3: 3, u_res: [W, H], u_time: t,
      u_fade: smooth(t, 0.0, 0.8) * (1 - smooth(t, 183.0, 183.95)),
      u_exposure: 1 + 0.12 * kick * inChorus,
    });
    this.full(this.pFinal);
    gl.bindVertexArray(null);
  }

  // ------------------------------------------------------------ 文字の層

  /** 冒頭。音はまず数の列として届く。その数をそのまま並べる。 */
  private drawNumbers(t: number): void {
    const a = pulse(t, 2.4, 10.8, 1.6, 1.6) * 0.3;
    if (a <= 0.003) return;
    const i0 = Math.trunc((Math.floor(t * 15) / 15) * SR);
    let k = 0;
    for (let y = 1010; y > 210; y -= 46) {
      for (let x = 120; x < 1800; x += 152) {
        if (!(Math.abs(y - 540) < 150 || (y < 230 && x < 1100) || (y > 950 && x < 900))) {
          const v = i0 + k < this.mono.length ? this.mono[i0 + k] : 0;
          this.monoText(fmtSigned(v), x, y, 21, a);
        }
        k++;
      }
    }
  }

  private drawAxes(t: number, specA: number, cam: [number, number, number, number]): void {
    if (specA <= 0.003) return;
    const [tl, tr, flo, fhi] = cam;
    const [px, py, pw, ph] = PANEL;
    const names: [number, string][] = [[55, "55"], [110, "110"], [220, "220"], [440, "440"], [880, "880"],
      [1760, "1.8k"], [3520, "3.5k"], [7040, "7k"], [14080, "14k"]];
    for (const [f, name] of names) {
      const y = (L2(f) - flo) / (fhi - flo);
      if (y > 0.02 && y < 0.98) this.monoText(name, px - 12, py + y * ph - 6, 17, 0.5 * specA, "r");
    }
    this.monoText("Hz", px - 12, py + ph + 10, 15, 0.35 * specA, "r");
    for (let bar = Math.max(0, Math.floor(tl / 2)); bar <= Math.floor(tr / 2); bar++) {
      const x = (bar * 2 - tl) / (tr - tl);
      if (x >= 0 && x <= 0.985 && bar < TOTAL_BARS) this.monoText(String(bar + 1), px + x * pw + 5, py - 24, 15, 0.38 * specA);
    }
    for (const [tl_, f, text] of LABELS) {
      const x = (tl_ - tl) / (tr - tl);
      const y = (L2(f) - flo) / (fhi - flo);
      if (t >= tl_ && x > 0 && x < 0.97 && y > 0.03 && y < 0.95) {
        const a = smooth(t, tl_, tl_ + 0.3) * smooth(x, 0, 0.05) * specA;
        this.monoText(text, px + x * pw + 8, py + y * ph + 9, 18, 0.85 * a);
      }
    }
  }

  private drawHud(t: number): void {
    const a = smooth(t, 1.0, 2.5) * (1 - smooth(t, 176.0, 177.5));
    const name = Object.keys(SECTIONS).find((n) => span(n)[0] <= t && t < span(n)[1]) ?? "tail";
    const beat = t / BEAT;
    this.monoText(CHAPTERS[name], 120, 1010, 22, 0.8 * a);
    const tt = t.toFixed(3).padStart(7, "0");
    const bar = String(Math.floor(beat / 4) + 1).padStart(3, "0");
    this.monoText(`t = ${tt} s    bar ${bar}.${Math.floor(beat % 4) + 1}    120 BPM    A = 440 Hz`,
      120, 976, 17, 0.42 * a * (1 - this.terrainA));
    const [chord, nxt] = this.chordAt(t);
    if (chord) {
      const ca = a * smooth(t, 36.0, 36.6);
      this.monoText(chord.name, 1860, 1000, 40, 0.92 * ca, "r");
      this.monoText(chord.degree + (nxt ? `   → ${nxt.name}` : ""), 1860, 968, 17, 0.45 * ca, "r");
    }
  }

  private drawWords(t: number): void {
    for (const [t0, t1, text, sub] of NARRATION) {
      if (t0 - 0.1 <= t && t <= t1 + 0.1) {
        const a = pulse(t, t0, t1, 0.3, 0.6);
        const wipe = Math.min(1, (t - t0) / (0.07 * [...text].length + 0.2));
        this.jp(text, 116, 118, 46, a, wipe);
        this.monoText(sub, 122, 84, 20, 0.5 * a * smooth(t, t0 + 0.5, t0 + 1.1));
      }
    }
    for (const [t0, t1, text] of LYRICS) {
      if (t0 - 0.1 <= t && t <= t1 + 0.1) {
        const a = pulse(t, t0, t1, 0.3, 0.8);
        const wipe = Math.min(1, (t - t0) / (0.09 * [...text].length + 0.2));
        this.jp(text, W / 2, 900, 56, a, wipe, "c", PAPER, 0.1);
      }
    }
    const ta = pulse(t, 176.9, 183.4, 1.4, 0.8);
    this.jp(TITLE, W / 2, 700, 132, ta, 1, "c", PAPER, 0.22);
    CREDITS.forEach((line, i) => {
      this.monoText(line, W / 2, 330 - i * 42, 20, 0.8 * pulse(t, 178.2 + 0.25 * i, 183.4, 1.0, 0.8), "c");
    });
  }
}
