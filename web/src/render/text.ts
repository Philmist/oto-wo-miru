// 文字を画像にする。Python 版は Pillow で描いていたところを Canvas 2D で描く。
import type { Image } from "../dsp/synth.ts";
import { ART_TEXT } from "../song.ts";

export const MINCHO = "MVMincho";
export const MINCHO_BOLD = "MVMinchoBold";
export const MONO = "MVMono";

const FONT_FILES: [string, string, string][] = [
  [MINCHO, "fonts/ShipporiMincho-Medium.woff2", "500"],
  [MINCHO_BOLD, "fonts/ShipporiMincho-ExtraBold.woff2", "800"],
  [MONO, "fonts/JetBrainsMono-Regular.woff2", "400"],
];

export async function loadFonts(): Promise<void> {
  await Promise.all(FONT_FILES.map(async ([family, path, weight]) => {
    const face = new FontFace(family, `url(${new URL(path, document.baseURI).href})`, { weight });
    await face.load();
    document.fonts.add(face);
  }));
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#fff";
  return [c, ctx];
}

function metrics(family: string, size: number): { asc: number; desc: number; ctx: CanvasRenderingContext2D } {
  const [, ctx] = canvas(1, 1);
  ctx.font = `${size}px ${family}`;
  const m = ctx.measureText("M");
  return { asc: Math.ceil(m.fontBoundingBoxAscent), desc: Math.ceil(m.fontBoundingBoxDescent), ctx };
}

/** 和文の一行を画像にする。字間は size × tracking だけ広げる。 */
export function textLine(s: string, size: number, family = MINCHO, tracking = 0.06): HTMLCanvasElement {
  const { asc, desc, ctx: probe } = metrics(family, size);
  const chars = [...s];
  const adv = chars.map((c) => probe.measureText(c).width + tracking * size);
  const [c, ctx] = canvas(Math.ceil(adv.reduce((a, b) => a + b, 0)) + 8, asc + desc + 8);
  ctx.font = `${size}px ${family}`;
  ctx.textBaseline = "alphabetic";
  let x = 4;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, 4 + asc);
    x += adv[i];
  });
  return c;
}

export interface Atlas {
  canvas: HTMLCanvasElement;
  uv: Map<string, [number, number, number, number]>;
  em: [number, number, number, number, number]; // 送り, 升の幅, 升の高さ, 余白, ディセンダ（いずれも 1em あたり）
}

/** 等幅フォントを一枚の画像に並べる。数字や注記はここから拾って描く。 */
export function monoAtlas(): Atlas {
  const chars = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ..."×→·π–—…"];
  const size = 48, pad = 6, cols = 16;
  const { asc, desc, ctx: probe } = metrics(MONO, size);
  const advM = probe.measureText("M").width;
  const cw = Math.ceil(advM) + 2 * pad, ch = asc + desc + 2 * pad;
  const rows = Math.ceil(chars.length / cols);
  const [c, ctx] = canvas(cw * cols, ch * rows);
  ctx.font = `${size}px ${MONO}`;
  ctx.textBaseline = "alphabetic";
  const uv = new Map<string, [number, number, number, number]>();
  chars.forEach((chr, i) => {
    const gx = (i % cols) * cw, gy = Math.floor(i / cols) * ch;
    ctx.fillText(chr, gx + pad, gy + pad + asc);
    uv.set(chr, [gx / c.width, 1 - (gy + ch) / c.height, (gx + cw) / c.width, 1 - gy / c.height]);
  });
  return { canvas: c, uv, em: [advM / size, cw / size, ch / size, pad / size, desc / size] };
}

/** スペクトログラムに書く字の画像。0..1、上の行が高い音。 */
export function artImage(rows = 120): Image {
  const size = Math.trunc(rows * 0.92), gap = Math.trunc(rows * 0.12);
  const { ctx: probe } = metrics(MINCHO_BOLD, size);
  const chars = [...ART_TEXT];
  const widths = chars.map((ch) => Math.ceil(probe.measureText(ch).actualBoundingBoxRight));
  const width = widths.reduce((a, b) => a + b, 0) + gap * (chars.length + 1);
  const [c, ctx] = canvas(width, rows);
  ctx.font = `${size}px ${MINCHO_BOLD}`;
  ctx.textBaseline = "middle";
  let x = gap;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, Math.trunc(rows / 2));
    x += widths[i] + gap;
  });
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const data = new Float32Array(c.width * c.height);
  for (let i = 0; i < data.length; i++) data[i] = px[4 * i] / 255;
  return { data, rows: c.height, cols: c.width };
}
