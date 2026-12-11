// 入口。フォントを読み、曲と解析をこの場で作り、再生ボタンを待つ。
import "./style.css";
import { generate } from "./pipeline.ts";
import { Player } from "./player.ts";
import { MV, H, W } from "./render/mv.ts";
import { artImage, loadFonts } from "./render/text.ts";
import { buildScore } from "./score.ts";
import { TOTAL_SEC } from "./song.ts";

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const canvas = $<HTMLCanvasElement>("#view");
const loader = $("#loader");
const log = $("#log");
const bar = $<HTMLSpanElement>(".bar span");
const playBtn = $<HTMLButtonElement>("#play");
const controls = $("#controls");
const toggle = $<HTMLButtonElement>("#toggle");
const seek = $("#seek");
const seekFill = $<HTMLSpanElement>("#seek span");
const timeLabel = $("#time");

const lines: string[] = [];
function say(line: string): void {
  lines.push(line);
  log.textContent = lines.slice(-8).join("\n");
}

function fail(message: string): never {
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = message;
  loader.append(p);
  throw new Error(message);
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

async function main(): Promise<void> {
  canvas.width = W;
  canvas.height = H;
  const gl = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: false, premultipliedAlpha: false, powerPreference: "high-performance",
  });
  if (!gl) fail("WebGL2 が使えないため再生できません。");
  if (!gl.getExtension("EXT_color_buffer_float")) fail("このGPUでは EXT_color_buffer_float が使えないため再生できません。");

  const t0 = performance.now();
  const elapsed = () => ((performance.now() - t0) / 1000).toFixed(1).padStart(5);
  say(`${elapsed()} s  fonts`);
  await loadFonts();
  const art = artImage();

  let last = "";
  const data = await generate(art, ({ phase, label, done }) => {
    bar.style.width = `${(done * 100).toFixed(1)}%`;
    bar.parentElement!.setAttribute("aria-valuenow", String(Math.round(done * 100)));
    const line = `${elapsed()} s  ${phase.padEnd(9)} ${label}`;
    if (line !== last) say(line);
    last = line;
  });

  say(`${elapsed()} s  gpu       textures`);
  const mono = new Float32Array(data.master.l.length);
  for (let i = 0; i < mono.length; i++) mono[i] = (data.master.l[i] + data.master.r[i]) / 2;
  const mv = new MV(gl, { spec: data.spec, env: data.env, mono, score: buildScore() });
  const player = new Player(data.master);
  bar.style.width = "100%";
  say(`${elapsed()} s  ready`);

  const hashT = parseFloat(new URLSearchParams(location.hash.slice(1)).get("t") ?? "");
  const startAt = Number.isFinite(hashT) ? Math.min(TOTAL_SEC, Math.max(0, hashT)) : 0;
  mv.frame(startAt);

  playBtn.hidden = false;
  (loader.querySelector(".hint") as HTMLElement).hidden = false;
  playBtn.focus();

  // ------------------------------------------------------------ 操作
  let dirty = true;
  let idleTimer = 0;
  const wake = () => {
    controls.classList.remove("idle");
    document.body.classList.add("awake");
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (player.playing) {
        controls.classList.add("idle");
        document.body.classList.remove("awake");
      }
    }, 2500);
  };
  const sync = () => {
    toggle.textContent = player.playing ? "❚❚" : "▶";
    toggle.setAttribute("aria-label", player.playing ? "一時停止" : "再生");
    document.body.classList.toggle("playing", player.playing);
    dirty = true;
    wake();
  };
  const togglePlay = () => {
    if (player.playing) player.pause();
    else player.play();
    sync();
  };
  const seekTo = (t: number) => {
    player.seek(t);
    dirty = true;
    wake();
  };
  player.onEnded = sync;

  playBtn.addEventListener("click", () => {
    loader.classList.add("gone");
    controls.hidden = false;
    player.play(startAt);
    sync();
  });
  toggle.addEventListener("click", togglePlay);
  canvas.addEventListener("click", () => { if (loader.classList.contains("gone")) togglePlay(); });
  $("#fs").addEventListener("click", () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  });
  const seekFromPointer = (e: PointerEvent) => {
    const r = seek.getBoundingClientRect();
    seekTo(((e.clientX - r.left) / r.width) * TOTAL_SEC);
  };
  seek.addEventListener("pointerdown", (e) => {
    seek.setPointerCapture(e.pointerId);
    seekFromPointer(e);
  });
  seek.addEventListener("pointermove", (e) => { if (seek.hasPointerCapture(e.pointerId)) seekFromPointer(e); });
  window.addEventListener("pointermove", wake);
  window.addEventListener("keydown", (e) => {
    if (!loader.classList.contains("gone")) return;
    if (e.key === " " || e.key === "k") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowLeft") seekTo(player.time() - 5);
    else if (e.key === "ArrowRight") seekTo(player.time() + 5);
    else if (e.key === "Home") seekTo(0);
    else if (e.key === "f") $("#fs").click();
  });

  const loop = () => {
    const t = player.time();
    if (player.playing || dirty) {
      mv.frame(t);
      dirty = false;
      seekFill.style.width = `${(t / TOTAL_SEC) * 100}%`;
      seek.setAttribute("aria-valuenow", t.toFixed(0));
      timeLabel.textContent = `${mmss(t)} / ${mmss(TOTAL_SEC)}`;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch((e: unknown) => {
  console.error(e);
  if (!loader.querySelector(".error")) {
    const p = document.createElement("p");
    p.className = "error";
    p.textContent = `準備中に問題が起きました: ${e instanceof Error ? e.message : String(e)}`;
    loader.append(p);
  }
});
