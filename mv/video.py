"""映像を描く。音の解析データ（features.npz）と楽譜（score.json）だけを材料にする。

  uv run python -m mv.video still 12.5            1コマを build/stills/ に書き出す
  uv run python -m mv.video sheet 1 9 13 20 ...   複数コマを一枚に並べる
  uv run python -m mv.video render [t0 t1]        out/ に mp4 を書き出す
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import moderngl
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.io import wavfile

from . import script, shaders, song
from .features import COLS_PER_SEC, F_MAX, F_MIN

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
FONTS = ROOT / "assets/fonts"
MINCHO = FONTS / "ShipporiMincho/ShipporiMincho-Medium.ttf"
MONO = FONTS / "JetBrainsMono/JetBrainsMono-Regular.ttf"

W, H, FPS = 1920, 1080, 60
PANEL = (120, 250, 1740, 700)          # スペクトログラムの枠: x, y, 幅, 高さ（左下原点）
PAPER = (1.0, 0.93, 0.80)
CORAL = (0.90, 0.42, 0.26)
L2 = math.log2


def smooth(t: float, a: float, b: float) -> float:
    x = min(1.0, max(0.0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)


def pulse(t: float, a: float, b: float, fin: float = 0.4, fout: float = 0.4) -> float:
    """a で現れ b で消える。"""
    return smooth(t, a, a + fin) * (1.0 - smooth(t, b - fout, b))


def kf(t: float, keys: list[tuple[float, float]]) -> float:
    """キーフレームのあいだを滑らかにつなぐ。"""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t < t1:
            return v0 + (v1 - v0) * smooth(t, t0, t1)
    return keys[-1][1]


def camera(t: float) -> tuple[float, float, float, float]:
    """スペクトログラムのどこを映すか: 左端・右端の時刻、下端・上端の log2(Hz)。"""
    win = kf(t, [(0, 8.0), (72, 8.0), (79.5, 11.0), (80, 8.0)])
    tl, tr = t - 0.72 * win, t + 0.28 * win
    # ブリッジでは流すのをやめ、一枚の紙（116〜124秒）に左から書いていく
    page = smooth(t, 115.6, 116.1) - smooth(t, 123.9, 124.4)
    tl += (116.0 - tl) * page
    tr += (124.0 - tr) * page
    flo = kf(t, [(0, L2(110)), (22.5, L2(110)), (24, L2(30)), (39, L2(30)), (41, L2(50)), (72, L2(50)),
                 (79, L2(30)), (115.6, L2(30)), (116.1, L2(640)), (123.9, L2(640)), (124.4, L2(30))])
    fhi = kf(t, [(0, L2(7000)), (22.5, L2(7000)), (24, L2(20000)), (39, L2(20000)), (41, L2(3600)),
                 (72, L2(3600)), (79, L2(20000))])
    return tl, tr, flo, fhi


class MV:
    def __init__(self) -> None:
        self.ctx = ctx = moderngl.create_standalone_context()
        feats = np.load(BUILD / "features.npz")
        spec = feats["spec"]
        self.env = {k[4:]: feats[k] for k in feats.files if k.startswith("env_")}
        self.spec_tex = ctx.texture((spec.shape[1], spec.shape[0]), 2, np.ascontiguousarray(spec).tobytes(), dtype="f2")
        self.spec_tex.repeat_x = self.spec_tex.repeat_y = False

        sr, master = wavfile.read(BUILD / "audio/master.wav")
        self.sr = sr
        self.mono = master.mean(axis=1).astype(np.float32)
        self.wave_tex = ctx.texture((2048, 1), 1, dtype="f4")
        self.wave_tex.repeat_x = False

        self.score = json.loads((BUILD / "score.json").read_text(encoding="utf-8"))
        self.chords = self.score["chords"]
        self.lead = sorted(self.score["lead"], key=lambda n: n["start"])
        self._build_notes()

        vs = shaders.FULLSCREEN_VS
        self.tri = ctx.buffer(np.array([-1, -1, 3, -1, -1, 3], dtype="f4"))
        self.quad = ctx.buffer(np.array([0, 0, 1, 0, 0, 1, 1, 1], dtype="f4"))

        def full(fs: str):
            prog = ctx.program(vertex_shader=vs, fragment_shader=fs)
            return prog, ctx.vertex_array(prog, [(self.tri, "2f", "in_pos")])

        self.p_spec, self.v_spec = full(shaders.SPEC_FS)
        self.p_terrain, self.v_terrain = full(shaders.TERRAIN_FS)
        self.p_scope, self.v_scope = full(shaders.SCOPE_FS)
        self.p_blur, self.v_blur = full(shaders.BLUR_FS)
        self.p_final, self.v_final = full(shaders.FINAL_FS)

        self.p_note = ctx.program(vertex_shader=shaders.NOTE_VS, fragment_shader=shaders.NOTE_FS)
        self.v_note = ctx.vertex_array(self.p_note, [(self.quad, "2f", "in_q"), (self.note_buf, "4f/i", "in_note")])
        self.p_text = ctx.program(vertex_shader=shaders.TEXT_VS, fragment_shader=shaders.TEXT_FS)
        self.v_text = ctx.vertex_array(self.p_text, [(self.quad, "2f", "in_q")])
        self.p_glyph = ctx.program(vertex_shader=shaders.GLYPH_VS, fragment_shader=shaders.GLYPH_FS)
        self.glyph_buf = ctx.buffer(reserve=12 * 4 * 12000)
        self.v_glyph = ctx.vertex_array(self.p_glyph, [
            (self.quad, "2f", "in_q"), (self.glyph_buf, "4f 4f 4f/i", "in_rect", "in_uv", "in_color")])
        self.glyphs: list[tuple] = []
        self._build_atlas()
        self.text_cache: dict[tuple, tuple] = {}

        def target(w: int, h: int):
            tex = ctx.texture((w, h), 4, dtype="f2")
            tex.repeat_x = tex.repeat_y = False
            return tex, ctx.framebuffer([tex])

        self.scene_tex, self.scene = target(W, H)
        self.blur = [(target(W >> s, H >> s), target(W >> s, H >> s)) for s in (1, 2, 3)]
        self.out = ctx.simple_framebuffer((W, H), components=3)
        ctx.enable(moderngl.BLEND)

    # ------------------------------------------------------------ 準備

    def _build_notes(self) -> None:
        rows = []

        def add(notes, kind):
            for n in notes:
                rows.append((song.sec(n["start"]), song.sec(n["dur"]), L2(440.0) + (n["midi"] - 69) / 12, kind))

        for c in self.chords:
            add([{"start": c["start"], "dur": c["dur"], "midi": m} for m in c["pad"]], 0)
        add(self.score["bass"], 1)
        add(self.score["lead"], 2)
        add(self.score["harmony"], 2)
        add(self.score["pluck"], 3)
        add(self.score["sine"], 4)
        self.n_notes = len(rows)
        self.note_buf = self.ctx.buffer(np.array(rows, dtype="f4").tobytes())

    def _build_atlas(self) -> None:
        """等幅フォントを一枚のテクスチャに並べる。数字や注記はここから拾って描く。"""
        chars = [chr(c) for c in range(32, 127)] + list("×→·π–—…")
        size, pad, cols = 48, 6, 16
        font = ImageFont.truetype(str(MONO), size)
        asc, desc = font.getmetrics()
        cw, ch = math.ceil(font.getlength("M")) + 2 * pad, asc + desc + 2 * pad
        n_rows = math.ceil(len(chars) / cols)
        img = Image.new("L", (cw * cols, ch * n_rows), 0)
        draw = ImageDraw.Draw(img)
        self.glyph_uv = {}
        for i, c in enumerate(chars):
            gx, gy = (i % cols) * cw, (i // cols) * ch
            draw.text((gx + pad, gy + pad), c, font=font, fill=255)
            self.glyph_uv[c] = (gx / img.width, 1 - (gy + ch) / img.height, (gx + cw) / img.width, 1 - gy / img.height)
        self.glyph_em = (font.getlength("M") / size, cw / size, ch / size, pad / size, desc / size)
        self.atlas = self.ctx.texture(img.size, 1, np.flipud(np.asarray(img)).tobytes(), alignment=1)
        self.atlas.build_mipmaps()
        self.atlas.filter = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR)

    def text_tex(self, s: str, size: int, font_path: Path = MINCHO, tracking: float = 0.06):
        """和文の一行をテクスチャにする。(texture, 幅, 高さ)"""
        key = (s, size, str(font_path))
        if key not in self.text_cache:
            font = ImageFont.truetype(str(font_path), size)
            asc, desc = font.getmetrics()
            adv = [font.getlength(c) + tracking * size for c in s]
            img = Image.new("L", (math.ceil(sum(adv)) + 8, asc + desc + 8), 0)
            draw = ImageDraw.Draw(img)
            x = 4.0
            for c, a in zip(s, adv):
                draw.text((x, 4), c, font=font, fill=255)
                x += a
            tex = self.ctx.texture(img.size, 1, np.flipud(np.asarray(img)).tobytes(), alignment=1)
            tex.repeat_x = tex.repeat_y = False
            self.text_cache[key] = (tex, img.width, img.height)
        return self.text_cache[key]

    # ------------------------------------------------------------ 描く部品

    @staticmethod
    def set(prog, **uniforms) -> None:
        for k, v in uniforms.items():
            if k in prog:
                prog[k].value = v

    def jp(self, s: str, x: float, y: float, size: int, alpha: float, wipe: float = 1.0,
           align: str = "l", color=PAPER, font: Path = MINCHO, tracking: float = 0.06) -> None:
        if alpha <= 0.003 or not s:
            return
        tex, w, h = self.text_tex(s, size, font, tracking)
        if align == "c":
            x -= w / 2
        tex.use(0)
        self.set(self.p_text, u_res=(W, H), u_rect=(x, y, w, h), u_color=(*color, alpha), u_wipe=wipe, u_tex=0)
        self.v_text.render(moderngl.TRIANGLE_STRIP)

    def mono_text(self, s: str, x: float, y: float, size: float, alpha: float, align: str = "l", color=PAPER) -> None:
        """等幅の文字をためておく。flush_glyphs でまとめて描く。"""
        if alpha <= 0.003:
            return
        adv, cw, ch, pad, desc = (v * size for v in self.glyph_em)
        if align == "r":
            x -= adv * len(s)
        elif align == "c":
            x -= adv * len(s) / 2
        for i, c in enumerate(s):
            if c == " " or c not in self.glyph_uv:
                continue
            self.glyphs.append((x + i * adv - pad, y - pad - desc, cw, ch, *self.glyph_uv[c], *color, alpha))

    def flush_glyphs(self) -> None:
        if not self.glyphs:
            return
        data = np.array(self.glyphs[:12000], dtype="f4")
        self.glyph_buf.write(data.tobytes())
        self.atlas.use(0)
        self.set(self.p_glyph, u_res=(W, H), u_tex=0)
        self.v_glyph.render(moderngl.TRIANGLE_STRIP, instances=len(data))
        self.glyphs.clear()

    def env_at(self, name: str, t: float) -> float:
        e = self.env[name]
        return float(e[min(len(e) - 1, max(0, int(t * COLS_PER_SEC)))])

    def chord_at(self, t: float):
        beat = t / song.BEAT
        for i, c in enumerate(self.chords):
            if c["start"] <= beat < c["start"] + c["dur"]:
                return c, (self.chords[i + 1] if i + 1 < len(self.chords) else None)
        return None, None

    def lead_at(self, t: float) -> float | None:
        beat = t / song.BEAT
        for n in self.lead:
            if n["start"] <= beat < n["start"] + n["dur"] + 0.1:
                return L2(440.0) + (n["midi"] - 69) / 12
        return None

    def load_wave(self, t: float) -> None:
        """いまの波形を 2048 サンプルぶんテクスチャに載せる。"""
        i = int(t * self.sr)
        # 周期のわかっている場面では、波が止まって見えるよう周期の整数倍の位置から切り出す
        period = self.sr / 440.0 if (t < 20.0 or t >= 172.0) else self.sr / 110.0 if t < 24.4 else 0.0
        if period:
            i = int(round(round(i / period) * period))
        seg = np.zeros(2048, dtype=np.float32)
        a, b = max(0, i), min(len(self.mono), i + 2048)
        if b > a:
            seg[a - i:b - i] = self.mono[a:b]
        near = self.mono[max(0, i - 4096):i + 4096]
        peak = float(np.max(np.abs(near))) if len(near) else 0.0
        self.wave_tex.write((seg * (0.92 / max(peak, 0.06))).tobytes())

    # ------------------------------------------------------------ 1コマ

    def frame(self, t: float) -> bytes:
        ctx = self.ctx
        b, a = song.span("chorus1")
        b2, a2 = song.span("chorus2")
        terrain_a = max(pulse(t, b, a + 0.3, 0.05, 0.6), pulse(t, b2, a2 + 0.5, 0.05, 0.9))
        gap = max(pulse(t, 79.5, 80.0, 0.08, 0.02), pulse(t, 127.75, 128.0, 0.06, 0.02))
        spec_a = (max(pulse(t, 12.0, 80.0, 1.2, 0.02), pulse(t, 111.7, 128.0, 0.6, 0.02), pulse(t, 159.6, 177.5, 0.9, 1.6))
                  * (1.0 - gap))
        self.terrain_a = terrain_a
        in_chorus = 1.0 if (b <= t < a or b2 <= t < a2) else 0.0
        kick = self.env_at("kick", t)
        tl, tr, flo, fhi = camera(t)
        px, py, pw, ph = PANEL
        ftex = (L2(F_MIN), L2(F_MAX))

        self.load_wave(t)
        self.scene.use()
        ctx.viewport = (0, 0, W, H)
        ctx.clear(0.0, 0.0, 0.0, 1.0)
        ctx.blend_func = (moderngl.ONE, moderngl.ONE)

        # --- 枠の中: スペクトログラムと、その上に重ねる楽譜
        if spec_a > 0.003:
            ctx.viewport = PANEL
            self.spec_tex.use(0)
            page = smooth(t, 115.6, 116.1) - smooth(t, 123.9, 124.4)
            ceil = kf(t, [(0, 0.76), (23, 0.76), (25, 0.88)]) - 0.14 * page
            self.set(self.p_spec, u_spec=0, u_dur=song.TOTAL_SEC, u_time=(tl, tr), u_freq=(flo, fhi), u_ftex=ftex,
                     u_level=(kf(t, [(0, 0.50), (23, 0.50), (25, 0.32)]), ceil), u_res=(pw, ph), u_now=t, u_alpha=spec_a, u_grid=0.5,
                     u_treble=0.0)
            self.v_spec.render(moderngl.TRIANGLES)
            note_a = (max(pulse(t, 40.0, 79.5, 1.0, 0.1), pulse(t, 112.2, 115.7, 0.5, 0.3),
                          pulse(t, 124.3, 127.7, 0.4, 0.1), pulse(t, 160.0, 176.5, 0.8, 1.0)) * spec_a)
            if note_a > 0.003:
                self.set(self.p_note, u_time=(tl, tr), u_freq=(flo, fhi), u_res=(pw, ph), u_now=t, u_alpha=note_a)
                self.v_note.render(moderngl.TRIANGLE_STRIP, instances=self.n_notes)
            ctx.viewport = (0, 0, W, H)

        # --- サビ: スペクトログラムを地形として見る
        if terrain_a > 0.003:
            self.spec_tex.use(0)
            self.wave_tex.use(1)
            fr = (L2(40.0), L2(16000.0))
            lead = self.lead_at(t)
            # 1回目は斜めから眺め、2回目は谷の底から輪を正面に見る
            second = 1.0 if t >= b2 - 1 else 0.0
            u = (t - (b2 if second else b)) / (a - b)
            self.set(self.p_terrain, u_spec=0, u_wave=1, u_dur=song.TOTAL_SEC, u_ftex=ftex, u_frange=fr,
                     u_level=(0.44, 0.90), u_res=(W, H), u_now=t, u_hist=5.5 + 1.5 * second,
                     u_amp=0.34 + 0.04 * second, u_alpha=terrain_a,
                     u_kick=kick, u_lead=(lead - fr[0]) / (fr[1] - fr[0]) if lead else -1.0,
                     u_lead_amp=self.env_at("lead", t) if lead else 0.0, u_warm=second,
                     u_horizon=0.57 + 0.02 * u, u_sway=(1.0 - second) * 0.16 * math.sin(math.tau * u),
                     u_valley=second, u_ring=0.175 + 0.015 * second)
            self.v_terrain.render(moderngl.TRIANGLES)

        # --- 波形。はじめは画面いっぱい、線が見えてからは右下の帯に退く
        big = 1.0 - smooth(t, 12.0, 13.2) + smooth(t, 175.8, 177.8)
        scope_a = smooth(t, 0.6, 1.8) * (1.0 - 0.25 * (1 - big)) * (1.0 - terrain_a) * (1.0 - gap) * (1.0 - smooth(t, 182.3, 183.6))
        if scope_a > 0.003:
            self.wave_tex.use(0)
            rect = (1160 * (1 - big), 1860 + 60 * big, 132 + (540 - 132) * big, 52 + (150 if t < 100 else 90) * big)
            span = (1536 + (545 - 1536) * big) / 2048
            self.set(self.p_scope, u_wave=0, u_res=(W, H), u_rect=rect, u_span=span, u_alpha=scope_a, u_color=PAPER)
            self.v_scope.render(moderngl.TRIANGLES)

        # --- 文字
        ctx.blend_func = (moderngl.SRC_ALPHA, moderngl.ONE_MINUS_SRC_ALPHA)
        self.draw_numbers(t)
        self.draw_axes(t, spec_a, (tl, tr, flo, fhi))
        self.draw_hud(t)
        self.draw_words(t)
        self.flush_glyphs()

        # --- にじみと仕上げ
        ctx.blend_func = (moderngl.ONE, moderngl.ZERO)
        src = self.scene_tex
        for s, ((ta, fa), (tb, fb)) in zip((1, 2, 3), self.blur):
            w, h = W >> s, H >> s
            for tex_in, fbo, d in ((src, fa, (1.0 / w, 0.0)), (ta, fb, (0.0, 1.0 / h))):
                fbo.use()
                ctx.viewport = (0, 0, w, h)
                tex_in.use(0)
                self.set(self.p_blur, u_tex=0, u_dir=d)
                self.v_blur.render(moderngl.TRIANGLES)
            src = tb
        self.out.use()
        ctx.viewport = (0, 0, W, H)
        self.scene_tex.use(0)
        for i, ((_, _), (tb, _)) in enumerate(self.blur):
            tb.use(i + 1)
        self.set(self.p_final, u_scene=0, u_b1=1, u_b2=2, u_b3=3, u_res=(W, H), u_time=t,
                 u_fade=smooth(t, 0.0, 0.8) * (1.0 - smooth(t, 183.0, 183.95)),
                 u_exposure=1.0 + 0.12 * kick * in_chorus)
        self.v_final.render(moderngl.TRIANGLES)
        return self.out.read(components=3)

    # ------------------------------------------------------------ 文字の層

    def draw_numbers(self, t: float) -> None:
        """冒頭。音はまず数の列として届く。その数をそのまま並べる。"""
        a = pulse(t, 2.4, 10.8, 1.6, 1.6) * 0.30
        if a <= 0.003:
            return
        i0 = int(math.floor(t * 15) / 15 * self.sr)
        k = 0
        for y in range(1010, 210, -46):
            for x in range(120, 1800, 152):
                if abs(y - 540) < 150 or (y < 230 and x < 1100) or (y > 950 and x < 900):
                    k += 1
                    continue
                v = float(self.mono[i0 + k]) if i0 + k < len(self.mono) else 0.0
                self.mono_text(f"{v:+.4f}", x, y, 21, a)
                k += 1

    def draw_axes(self, t: float, spec_a: float, cam) -> None:
        if spec_a <= 0.003:
            return
        tl, tr, flo, fhi = cam
        px, py, pw, ph = PANEL
        names = {55: "55", 110: "110", 220: "220", 440: "440", 880: "880", 1760: "1.8k", 3520: "3.5k", 7040: "7k", 14080: "14k"}
        for f, name in names.items():
            y = (L2(f) - flo) / (fhi - flo)
            if 0.02 < y < 0.98:
                self.mono_text(name, px - 12, py + y * ph - 6, 17, 0.5 * spec_a, "r")
        self.mono_text("Hz", px - 12, py + ph + 10, 15, 0.35 * spec_a, "r")
        for bar in range(max(0, int(tl // 2)), int(tr // 2) + 1):
            x = (bar * 2 - tl) / (tr - tl)
            if 0.0 <= x <= 0.985 and bar < song.TOTAL_BARS:
                self.mono_text(str(bar + 1), px + x * pw + 5, py - 24, 15, 0.38 * spec_a)
        for tl_, f, text in script.LABELS:
            x = (tl_ - tl) / (tr - tl)
            y = (L2(f) - flo) / (fhi - flo)
            if t >= tl_ and 0.0 < x < 0.97 and 0.03 < y < 0.95:
                a = smooth(t, tl_, tl_ + 0.3) * smooth(x, 0.0, 0.05) * spec_a
                self.mono_text(text, px + x * pw + 8, py + y * ph + 9, 18, 0.85 * a)

    def draw_hud(self, t: float) -> None:
        a = smooth(t, 1.0, 2.5) * (1.0 - smooth(t, 176.0, 177.5))
        name = next((n for n in song.SECTIONS if song.span(n)[0] <= t < song.span(n)[1]), "tail")
        beat = t / song.BEAT
        self.mono_text(script.CHAPTERS[name], 120, 1010, 22, 0.80 * a)
        self.mono_text(f"t = {t:07.3f} s    bar {int(beat // 4) + 1:03d}.{int(beat % 4) + 1}    120 BPM    A = 440 Hz",
                       120, 976, 17, 0.42 * a * (1.0 - self.terrain_a))
        chord, nxt = self.chord_at(t)
        if chord:
            ca = a * smooth(t, 36.0, 36.6)
            self.mono_text(chord["name"], 1860, 1000, 40, 0.92 * ca, "r")
            self.mono_text(chord["degree"] + (f"   → {nxt['name']}" if nxt else ""), 1860, 968, 17, 0.45 * ca, "r")

    def draw_words(self, t: float) -> None:
        for t0, t1, text, sub in script.NARRATION:
            if t0 - 0.1 <= t <= t1 + 0.1:
                a = pulse(t, t0, t1, 0.3, 0.6)
                wipe = min(1.0, (t - t0) / (0.07 * len(text) + 0.2))
                self.jp(text, 116, 118, 46, a, wipe)
                self.mono_text(sub, 122, 84, 20, 0.50 * a * smooth(t, t0 + 0.5, t0 + 1.1))
        for t0, t1, text in script.LYRICS:
            if t0 - 0.1 <= t <= t1 + 0.1:
                a = pulse(t, t0, t1, 0.3, 0.8)
                wipe = min(1.0, (t - t0) / (0.09 * len(text) + 0.2))
                self.jp(text, W / 2, 900, 56, a, wipe, "c", tracking=0.10)
        ta = pulse(t, 176.9, 183.4, 1.4, 0.8)
        self.jp(script.TITLE, W / 2, 700, 132, ta, 1.0, "c", tracking=0.22)
        for i, line in enumerate(script.CREDITS):
            self.mono_text(line, W / 2, 330 - i * 42, 20, 0.80 * pulse(t, 178.2 + 0.25 * i, 183.4, 1.0, 0.8), "c")


# ---------------------------------------------------------------- 書き出し

def to_image(raw: bytes) -> Image.Image:
    return Image.frombytes("RGB", (W, H), raw).transpose(Image.Transpose.FLIP_TOP_BOTTOM)


def main() -> None:
    cmd = sys.argv[1]
    mv = MV()
    if cmd == "still":
        t = float(sys.argv[2])
        out = BUILD / "stills" / f"still_{t:07.2f}.png"
        out.parent.mkdir(parents=True, exist_ok=True)
        to_image(mv.frame(t)).save(out)
        print(out)
    elif cmd == "sheet":
        times = [float(v) for v in sys.argv[2:]]
        cols = 2 if len(times) <= 4 else 3
        tw, th = 1920 // cols, 1080 // cols
        sheet = Image.new("RGB", (tw * cols, th * math.ceil(len(times) / cols)))
        for i, t in enumerate(times):
            sheet.paste(to_image(mv.frame(t)).resize((tw, th), Image.Resampling.LANCZOS), ((i % cols) * tw, (i // cols) * th))
        out = BUILD / "stills" / f"sheet_{'_'.join(str(int(t)) for t in times)}.png"
        out.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(out)
        print(out)
    elif cmd == "render":
        t0 = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
        t1 = float(sys.argv[3]) if len(sys.argv) > 3 else song.TOTAL_SEC
        full = len(sys.argv) <= 2
        out = ROOT / "out" / ("oto_wo_miru.mp4" if full else f"part_{int(t0)}_{int(t1)}.mp4")
        out.parent.mkdir(exist_ok=True)
        ff = subprocess.Popen([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
            "-i", "-", "-ss", str(t0), "-t", str(t1 - t0), "-i", str(BUILD / "audio/master.wav"),
            "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
            "-c:v", "libx264", "-preset", "slow", "-crf", "16",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
        n = int(round((t1 - t0) * FPS))
        for i in range(n):
            ff.stdin.write(mv.frame(t0 + i / FPS))
            if i % 600 == 0:
                print(f"{i}/{n}", flush=True)
        ff.stdin.close()
        ff.wait()
        print(out)


if __name__ == "__main__":
    main()
