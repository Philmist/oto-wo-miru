"""音を視るための道具。聴く代わりに、スペクトログラムと数値で確かめる。

  uv run python -m mv.analyze overview            曲全体
  uv run python -m mv.analyze zoom 80 88 [stem]   区間の拡大（秒）
  uv run python -m mv.analyze levels              セクション×トラックの音量表
"""
from __future__ import annotations

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy import signal
from scipy.io import wavfile

from . import song

BUILD = Path(__file__).resolve().parent.parent / "build"
OUT = BUILD / "analysis"


def load(name: str = "master") -> tuple[int, np.ndarray]:
    path = BUILD / "audio" / ("master.wav" if name == "master" else f"stems/{name}.wav")
    return wavfile.read(path)


def spectrogram(x: np.ndarray, sr: int, nfft: int, hop: int):
    f, t, z = signal.stft(x, fs=sr, nperseg=nfft, noverlap=nfft - hop, window="hann")
    return f, t, 20 * np.log10(np.abs(z) + 1e-9)


def plot(x: np.ndarray, sr: int, t0: float, t1: float, title: str, path: Path, nfft: int = 4096) -> None:
    seg = x[int(t0 * sr):int(t1 * sr)].mean(axis=1)
    hop = max(64, int((t1 - t0) * sr / 1800))
    f, t, db = spectrogram(seg, sr, nfft, hop)
    fig, (a0, a1) = plt.subplots(2, 1, figsize=(18, 9), height_ratios=[1, 4], sharex=True)
    blk = max(1, len(seg) // 3000)
    env = np.abs(seg[: len(seg) // blk * blk]).reshape(-1, blk).max(axis=1)
    tt = t0 + np.arange(len(env)) * blk / sr
    a0.fill_between(tt, -env, env, color="k", lw=0)
    a0.set_ylim(-1, 1)
    a0.set_title(title)
    a1.pcolormesh(t0 + t, f[1:], db[1:], vmin=-100, vmax=-20, cmap="magma", shading="auto")
    a1.set_yscale("log")
    a1.set_ylim(30, 20000)
    a1.set_yticks([55, 110, 220, 440, 880, 1760, 3520, 7040, 14080])
    a1.set_yticklabels(["55", "110", "220", "440", "880", "1.8k", "3.5k", "7k", "14k"])
    for name in song.SECTIONS:
        s, _ = song.span(name)
        if t0 <= s <= t1:
            for ax in (a0, a1):
                ax.axvline(s, color="cyan", lw=0.6)
            a1.text(s, 17000, " " + name, color="cyan", fontsize=8, va="top")
    a1.set_xlim(t0, t1)
    fig.tight_layout()
    OUT.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=80)
    plt.close(fig)
    print(path)


def levels() -> None:
    names = ["master", "kick", "snare", "hat", "bass", "pad", "pluck", "lead", "sine", "choir", "tone", "art", "fx", "delay", "reverb"]
    data = {n: load(n)[1] for n in names}
    sr = 48000
    print(f"{'RMS dBFS':10s}" + "".join(f"{n[:6]:>7s}" for n in names))
    for sect in song.SECTIONS:
        a, b = song.span(sect)
        row = f"{sect:10s}"
        for n in names:
            seg = data[n][int(a * sr):int(b * sr)]
            rms = np.sqrt(np.mean(seg ** 2))
            row += f"{20 * np.log10(rms + 1e-9):7.1f}" if rms > 1e-6 else "      ."
        print(row)
    row = f"{'peak':10s}"
    for n in names:
        row += f"{20 * np.log10(np.max(np.abs(data[n])) + 1e-9):7.1f}"
    print(row)
    m = data["master"]
    corr = np.corrcoef(m[:, 0], m[:, 1])[0, 1]
    print(f"L/R correlation {corr:.2f}   DC {m.mean():.5f}")


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "overview"
    if cmd == "levels":
        levels()
        return
    if cmd == "overview":
        sr, x = load()
        plot(x, sr, 0, song.TOTAL_SEC, "master", OUT / "overview.png")
        return
    t0, t1 = float(sys.argv[2]), float(sys.argv[3])
    stem = sys.argv[4] if len(sys.argv) > 4 else "master"
    sr, x = load(stem)
    nfft = int(sys.argv[5]) if len(sys.argv) > 5 else 4096
    plot(x, sr, t0, t1, f"{stem} {t0}-{t1}s", OUT / f"zoom_{stem}_{int(t0)}_{int(t1)}.png", nfft)


if __name__ == "__main__":
    main()
