"""楽譜を音にする。 uv run python -m mv.render_audio

出力: build/audio/master.wav, build/audio/stems/*.wav, build/score.json
"""
from __future__ import annotations

import json
import time
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import signal
from scipy.io import wavfile

from . import song
from . import synth as S
from .song import BAR, bar0, sec
from .synth import SR, TAU

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
FONT_BOLD = ROOT / "assets/fonts/ShipporiMincho/ShipporiMincho-ExtraBold.ttf"

# 各トラックの音量と、ディレイ・リバーブへ送る量、キックに合わせて沈める深さ
MIX = {
    #          gain  delay reverb duck
    "air":    (1.00, 0.00, 0.00, 0.0),
    "tone":   (0.085, 0.00, 0.50, 0.0),
    "kick":   (0.50, 0.00, 0.00, 0.0),
    "snare":  (0.30, 0.00, 0.16, 0.0),
    "hat":    (0.17, 0.00, 0.04, 0.0),
    "fx":     (0.22, 0.00, 0.25, 0.0),
    "boom":   (0.40, 0.00, 0.90, 0.0),
    "bass":   (0.19, 0.00, 0.00, 0.55),
    "pad":    (0.17, 0.00, 0.30, 0.50),
    "pluck":  (0.15, 0.40, 0.22, 0.25),
    "lead":   (0.16, 0.28, 0.26, 0.0),
    "sine":   (0.16, 0.20, 0.45, 0.0),
    "choir":  (0.20, 0.00, 0.40, 0.40),
    "art":    (0.30, 0.00, 0.00, 0.0),
}


MASTER_DRIVE = 0.9   # 軽い飽和
MASTER_GAIN = 1.0   # リミッターへの押し込み


def section_at(beat: float) -> str:
    for name, (b, n) in song.SECTIONS.items():
        if b * BAR <= beat < (b + n) * BAR:
            return name
    return "tail"


# ---------------------------------------------------------------- 楽器

@lru_cache(maxsize=None)
def pluck(m: int, dur: float, bright: float) -> np.ndarray:
    """倍音を一気に開いて、すぐ閉じる。"""
    env = S.adsr(min(dur, 0.22), 0.002, 0.14, 0.12, 0.10)
    t = np.arange(len(env)) / SR
    cutoff = 450.0 + 6500.0 * bright * np.exp(-t / 0.06)
    y = S.additive(S.hz(m), len(env), lambda k: (1.0 if k % 2 else 0.55) / k, cutoff, slope=2.0, res=0.5)
    return y * env


@lru_cache(maxsize=None)
def bass(m: int, dur: float, bright: float) -> np.ndarray:
    env = S.adsr(dur, 0.004, 0.22, 0.55, 0.04)
    t = np.arange(len(env)) / SR
    f = float(S.hz(m))
    cutoff = 170.0 + 1100.0 * bright * np.exp(-t / 0.11)
    y = S.additive(f, len(env), lambda k: 1.0 / k, cutoff, slope=2.0, res=0.3)
    sub = np.sin(TAU * f * t)
    return np.tanh((0.8 * y + 0.7 * sub) * env * 1.4)


def pad(notes: list[int], dur: float, cutoff: float, attack: float, seed: int) -> np.ndarray:
    """少しずつ音程をずらしたノコギリ波を束ねる。"""
    env = S.adsr(dur, attack, 1.0, 1.0, 0.30)
    n = len(env)
    r = S.rng(seed)
    out = np.zeros((n, 2))
    for m in notes:
        for cents, pos in zip((-13.0, -6.0, 0.0, 7.0, 12.0), (-0.8, 0.5, 0.0, -0.4, 0.8)):
            out += S.pan(S.saw(S.hz(m) * 2 ** (cents / 1200), n, r.uniform()), pos)
    out = S.lp(out * env[:, None], cutoff, order=2)
    return out / np.sqrt(len(notes) * 5)


def choir(notes: list[int], dur: float, seed: int) -> np.ndarray:
    """ノコギリ波を母音「あ」のフォルマントに通す。"""
    env = S.adsr(dur, 0.30, 1.0, 1.0, 0.30)
    n = len(env)
    t = np.arange(n) / SR
    r = S.rng(seed)
    src = np.zeros((n, 2))
    for m in notes:
        for j, pos in enumerate((-0.7, 0.0, 0.7)):
            vib = 2 ** ((8.0 * np.sin(TAU * (5.0 + 0.45 * j) * t + r.uniform(0, TAU)) + 6.0 * (j - 1)) / 1200)
            src += S.pan(S.saw(S.hz(m) * vib, n, r.uniform()), pos)
    y = sum(g * S.peak(src, f, q) for f, q, g in ((800, 5, 1.0), (1150, 8, 0.55), (2900, 12, 0.16), (3900, 14, 0.08)))
    y = S.hp(y, 350) * env[:, None]
    return y / np.sqrt(len(notes) * 3)


def mono_line(notes: list[dict], gain, partials: int, vib_cents: float, glide: float,
              a: float, d: float, s: float, r: float, detune: float = 0.0) -> tuple[float, np.ndarray]:
    """ひと続きの単旋律。音程は線としてつながり、音から音へ滑る。(開始秒, 波形) を返す。"""
    notes = sorted(notes, key=lambda x: x["start"])
    t0 = sec(notes[0]["start"])
    t1 = sec(max(x["start"] + x["dur"] for x in notes)) + r * 6 + 0.1
    n = int((t1 - t0) * SR)
    logf = np.zeros(n)
    age = np.zeros(n)
    amp = np.zeros(n)
    starts = [int((sec(x["start"]) - t0) * SR) for x in notes] + [n]
    for i, x in enumerate(notes):
        i0, i1 = starts[i], starts[i + 1]
        lf = np.log2(S.hz(x["midi"])) + detune / 1200
        logf[i0:i1] = lf
        age[i0:i1] = np.arange(i1 - i0) / SR
        # 休符のあとは滑らせず、次の音程で待っておく
        rest_from = i0 + int((sec(x["dur"]) + 0.2) * SR)
        if i + 1 < len(notes) and rest_from < i1:
            logf[rest_from:i1] = np.log2(S.hz(notes[i + 1]["midi"])) + detune / 1200
        e = S.adsr(sec(x["dur"]) * 0.96, a, d, s, r) * x.get("vel", 1.0)
        seg = amp[i0:i0 + len(e)]
        np.maximum(seg, e[: len(seg)], out=seg)
    alpha = np.exp(-1.0 / (glide * SR))
    logf = signal.lfilter([1 - alpha], [1, -alpha], logf, zi=[alpha * logf[0]])[0]
    t = np.arange(n) / SR
    ramp = np.clip((age - 0.18) / 0.3, 0, 1)
    f0 = 2 ** (logf + vib_cents / 1200 * ramp * np.sin(TAU * 5.6 * t))
    return t0, S.additive(f0, n, gain, max_partials=partials) * amp


def art_image(rows: int = 120) -> np.ndarray:
    """スペクトログラムに書く字の画像。0..1、上の行が高い音。"""
    font = ImageFont.truetype(str(FONT_BOLD), int(rows * 0.92))
    gap = int(rows * 0.12)
    widths = [font.getbbox(c)[2] for c in song.ART_TEXT]
    img = Image.new("L", (sum(widths) + gap * (len(widths) + 1), rows), 0)
    draw = ImageDraw.Draw(img)
    x = gap
    for c, w in zip(song.ART_TEXT, widths):
        draw.text((x, rows // 2), c, font=font, fill=255, anchor="lm")
        x += w + gap
    return np.asarray(img, dtype=float) / 255.0


# ---------------------------------------------------------------- 編曲

def arrange() -> tuple[dict[str, S.Track], dict]:
    tr = {name: S.Track(song.TOTAL_SEC) for name in MIX}
    chords = song.chords()
    drums = song.drums()
    score: dict = {"chords": chords, "drums": drums, "pluck": [], "bass": []}

    def chord_at(beat: float) -> dict | None:
        for c in chords:
            if c["start"] <= beat < c["start"] + c["dur"]:
                return c
        return None

    # --- 無音のなかの、ごく小さな揺らぎ
    a0, a1, a2 = sec(2 * BAR), sec(4 * BAR), sec(6 * BAR)
    n = int((a2 - a0) * SR)
    t = np.arange(n) / SR
    env = np.where(t < a1 - a0, np.sin(np.clip(t / (a1 - a0), 0, 1) * np.pi / 2) ** 2,
                   np.cos(np.clip((t - (a1 - a0)) / (a2 - a1), 0, 1) * np.pi / 2) ** 2)
    air = np.stack([S.lp(S.noise(n, 5 + c), 3000) for c in range(2)], axis=1)
    tr["air"].add(air * env[:, None] * 0.004, a0)

    # --- 最初の音。440 Hz に倍音を一本ずつ、次に 5/4 と 3/2 を重ねる
    end = sec(song.INTRO_END)
    for i, (start, f0, k, g) in enumerate(song.intro_partials()):
        ts = sec(start)
        n = int((end + 0.5 - ts) * SR)
        t = np.arange(n) / SR
        attack = 3.0 if i == 0 else 0.12
        env = np.sin(np.clip(t / attack, 0, 1) * np.pi / 2) ** 2
        env *= np.cos(np.clip((t - (end - 0.75 - ts)) / 1.25, 0, 1) * np.pi / 2) ** 2
        p = {440.0: 0.0, 550.0: -0.35, 660.0: 0.35}[f0] + (0.12 * (-1) ** k * (k > 1))
        tr["tone"].add(g * np.sin(TAU * f0 * k * t) * env, ts, p=p)

    # --- 打楽器
    for beat, vel in drums["kick"]:
        tr["kick"].add(S.kick(vel), sec(beat))
    for beat, vel in drums["snare"]:
        tr["snare"].add(S.snare(vel), sec(beat))
    for beat, vel in drums["clap"]:
        tr["snare"].add(S.clap(vel), sec(beat), p=0.1)
    for i, (beat, vel) in enumerate(drums["hat"]):
        if vel > 1.0:
            tr["hat"].add(S.hat(0.8, decay=0.07, seed=43), sec(beat), p=0.25)
        else:
            tr["hat"].add(S.hat(vel, decay=0.022, seed=41 + i % 3), sec(beat), p=-0.2)
    for beat, vel in drums["crash"]:
        tr["hat"].add(S.pan(S.crash(seed=53), -0.15) + S.pan(S.crash(seed=54), 0.15), sec(beat), gain=vel * 0.55)
    for b in (bar0("bridge"), bar0("outro")):
        tr["boom"].add(S.kick(1.0, 0.8), sec(b * BAR))

    for start_beat, beats in (((bar0("rhythm") + 7) * BAR, 4.0),
                              ((bar0("prechorus") + 2) * BAR, 7.0),
                              ((bar0("bridge") + 6) * BAR, 7.5)):
        length = sec(beats)
        rs = np.stack([S.riser(length, seed=61), S.riser(length, seed=62)], axis=1)
        tr["fx"].add(rs, sec(start_beat))

    # --- パッド、ベース、分散和音
    pre_cut = [1800.0, 2300.0, 3000.0, 3800.0]
    arp_i = 0
    for ci, c in enumerate(chords):
        name = section_at(c["start"])
        b_in = int(c["start"] // BAR) - bar0(name)
        dur = sec(c["dur"])
        ts = sec(c["start"])

        cutoff, attack, pg = {
            "rhythm": (1000.0, 1.4, 0.6), "verse1": (1300.0, 0.25, 0.85), "verse2": (1600.0, 0.25, 0.85),
            "prechorus": (pre_cut[min(b_in, 3)], 0.10, 0.9), "chorus1": (4200.0, 0.04, 1.0),
            "chorus2": (4600.0, 0.04, 1.0), "bridge": (850.0, 0.5, 0.9), "outro": (1300.0, 0.4, 0.8),
        }[name]
        if name == "outro" and b_in >= 4:
            cutoff, pg = 900.0, 0.55
        if not (name == "outro" and b_in >= 6):
            tr["pad"].add(pad(c["pad"], dur, cutoff, attack, seed=100 + ci), ts, gain=pg)
        if name == "chorus2":
            tr["choir"].add(choir([m + 12 for m in c["pad"][1:]], dur, seed=300 + ci), ts)

    for bar in range(bar0("rhythm") + 6, bar0("outro") + 6):
        name = section_at(bar * BAR)
        b_in = bar - bar0(name)
        # ベース: (16分位置, 16分の個数, オクターブ上げるか, 明るさ)
        if name in ("chorus1", "chorus2"):
            pat = [(i * 2, 1.7, o, 0.9) for i, o in enumerate((0, 0, 1, 0, 0, 1, 0, 1))]
        elif name in ("verse1", "verse2"):
            pat = [(0, 5.5, 0, 0.5), (6, 2, 0, 0.5), (10, 3.5, 0, 0.5), (14, 1.7, 1, 0.6)]
        elif name == "prechorus":
            pat = [(i * 2, 1.7, 0, 0.5 + 0.1 * b_in) for i in range(8)]
        elif name == "rhythm":
            pat = [(i * 2, 1.6, 0, 0.6) for i in range(8)]
        elif name == "bridge":
            pat = [(0, 7.6, 0, 0.25), (8, 7.6, 0, 0.25)] if b_in < 7 else [(i * 2, 1.7, 0, 0.7) for i in range(8)]
        else:  # outro
            pat = [(0, 15.5, 0, 0.25)]
        for pos, length, octave, bright in pat:
            beat = bar * BAR + pos * 0.25
            c = chord_at(beat)
            m = c["bass"] + 12 * octave
            tr["bass"].add(bass(m, sec(length * 0.25), bright), sec(beat), gain=0.6 if length > 6 else 1.0)
            score["bass"].append({"start": beat, "dur": length * 0.25, "midi": m})

        # 分散和音: (16分位置, 和音の何番目か, 明るさ, 強さ)
        if name == "verse1":
            arp = [(i * 4, i, 0.35, 0.8) for i in range(4)]
        elif name == "verse2":
            arp = [(i * 2, j, 0.4, 0.75) for i, j in enumerate((0, 1, 2, 3, 2, 1, 2, 3))]
        elif name == "prechorus":
            arp = [(i * 2, j, 0.45 + 0.1 * b_in, 0.8) for i, j in enumerate((0, 1, 2, 3, 2, 1, 2, 3))]
        elif name in ("chorus1", "chorus2"):
            arp = []
            for i in range(16):
                arp.append((i, (0, 1, 2, 3, 2, 1)[arp_i % 6], 0.8, 1.0 if i % 4 == 0 else 0.7))
                arp_i += 1
        elif name == "bridge":
            arp = [(i * 4, j, 0.3, 0.8) for i, j in enumerate((0, 2, 3, 1))]
        elif name == "outro" and b_in < 4:
            arp = [(i * 4, j, 0.3, 0.7) for i, j in enumerate((0, 1, 2, 3))]
        else:
            arp = []
        for i, (pos, idx, bright, vel) in enumerate(arp):
            beat = bar * BAR + pos * 0.25
            c = chord_at(beat)
            m = c["pad"][idx] + 12
            tr["pluck"].add(pluck(m, 0.2, round(bright, 2)), sec(beat), gain=vel, p=0.4 * (-1) ** i)
            score["pluck"].append({"start": beat, "dur": 0.25, "midi": m})

    # --- 旋律。冒頭の倍音の櫛（8本）が、そのまま歌う声になる
    lead_notes = song.lead()
    for x in lead_notes:
        x["vel"] = 1.0 if section_at(x["start"]).startswith("chorus") else 0.8
    for det, p in ((-5.0, -0.3), (5.0, 0.3)):
        t0, y = mono_line(lead_notes, lambda k: 1.0 / k ** 1.3, 8, 11.0, 0.028, 0.012, 0.35, 0.7, 0.09, det)
        tr["lead"].add(y, t0, p=p)
    harm = song.harmony()
    t0, y = mono_line(harm, lambda k: 1.0 / k ** 1.5, 6, 9.0, 0.028, 0.02, 0.35, 0.7, 0.09)
    tr["lead"].add(y, t0, gain=0.6, p=0.0)

    # --- 純粋な正弦波の線。ブリッジと終わりで戻ってくる
    line = song.sine_line()
    for group in (
        [x for x in line if x["start"] < bar0("outro") * BAR],
        [x for x in line if x["start"] >= bar0("outro") * BAR],
    ):
        t0, y = mono_line(group, lambda k: 1.0, 1, 5.0, 0.07, 0.18, 1.0, 1.0, 0.3)
        tr["sine"].add(y, t0)
    ts = sec((bar0("outro") + 6) * BAR)
    n = int(11.5 * SR)
    t = np.arange(n) / SR
    env = np.sin(np.clip(t / 0.8, 0, 1) * np.pi / 2) ** 2 * np.cos(np.clip((t - 5.0) / 6.0, 0, 1) * np.pi / 2) ** 2
    tr["sine"].add(np.sin(TAU * 440.0 * t) * env, ts, gain=0.9)

    # --- 字を音にする
    tr["art"].add(S.paint(art_image(), sec(song.ART_BEATS), song.ART_F_LO, song.ART_F_HI), sec(song.ART_START))

    score.update({"lead": lead_notes, "harmony": harm, "sine": line})
    return tr, score


# ---------------------------------------------------------------- ミックス

def duck_curve(kicks: list[tuple[float, float]]) -> np.ndarray:
    """キックが鳴るたび 1 から落ちて戻る曲線。深さ 1 のときの形。"""
    g = np.ones(int(song.TOTAL_SEC * SR))
    t = np.arange(int(0.5 * SR)) / SR
    shape = 1.0 - np.exp(-t / 0.10) * np.clip(t / 0.005, 0, 1)
    for beat, _ in kicks:
        i = int(sec(beat) * SR)
        seg = g[i:i + len(shape)]
        np.minimum(seg, shape[: len(seg)], out=seg)
    return g


def mix(tr: dict[str, S.Track], score: dict) -> tuple[np.ndarray, dict[str, np.ndarray]]:
    total = int(song.TOTAL_SEC * SR)
    duck = duck_curve(score["drums"]["kick"])

    # 「間」では打楽器以外を切る。残響だけが残る
    gate = np.ones(total)
    fade = int(0.012 * SR)
    for a, b in song.GAPS:
        i, j = int(sec(a) * SR), int(sec(b) * SR)
        gate[i - fade:i] = np.linspace(1, 0, fade)
        gate[i:j] = 0.0

    ir = S.make_ir()
    stems = {}
    send_delay = np.zeros((total, 2))
    send_reverb = np.zeros((total, 2))
    for name, (gain, dly, rev, depth) in MIX.items():
        x = tr[name].buf * gain
        if name not in ("kick", "snare", "boom"):
            x = x * gate[:, None]
        if depth:
            x = x * (1.0 - depth * (1.0 - duck))[:, None]
        stems[name] = x
        send_delay += dly * x
        send_reverb += rev * x
    wet_delay = S.ping_pong(send_delay, sec(0.75))
    wet_reverb = S.reverb(send_reverb + 0.35 * wet_delay, ir) * 0.55
    stems["delay"] = wet_delay
    stems["reverb"] = wet_reverb

    y = S.hp(sum(stems.values()), 22.0)
    y = y - y.mean(axis=0)
    y = np.tanh(y * MASTER_DRIVE) / np.tanh(MASTER_DRIVE)
    y = S.limiter(y * MASTER_GAIN, ceiling=0.84)
    return y, stems


def main() -> None:
    t0 = time.time()
    tr, score = arrange()
    print(f"arrange {time.time() - t0:.1f}s")
    master, stems = mix(tr, score)
    print(f"mix {time.time() - t0:.1f}s  peak {np.max(np.abs(master)):.3f}")

    (BUILD / "audio/stems").mkdir(parents=True, exist_ok=True)
    wavfile.write(BUILD / "audio/master.wav", SR, master.astype(np.float32))
    for name, x in stems.items():
        wavfile.write(BUILD / f"audio/stems/{name}.wav", SR, x.astype(np.float32))

    score["sections"] = {k: list(song.span(k)) for k in song.SECTIONS}
    score["intro_partials"] = [list(p) for p in song.intro_partials()]
    (BUILD / "score.json").write_text(json.dumps(score), encoding="utf-8")
    print(f"done {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
