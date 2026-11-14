"""映像のための解析。完成した音から、映像が読むデータを作る。 uv run python -m mv.features

出力: build/features.npz
  spec   (rows, cols, 2) float16  対数周波数スペクトログラム。[...,0]=強さ 0..1（-96..0 dB）、[...,1]=定位 0..1
  env_*  (cols,) float32          各トラックの音量の包絡
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from scipy.io import wavfile

from . import song

BUILD = Path(__file__).resolve().parent.parent / "build"

COLS_PER_SEC = 120
ROWS = 768
F_MIN, F_MAX = 27.5, 20000.0
DB_RANGE = 96.0

# (窓の長さ, 受け持つ帯域の下端, 上端)。低い音は長い窓で細く、高い音は短い窓で鋭く視る
WINDOWS = [(8192, 0.0, 160.0), (4096, 160.0, 640.0), (2048, 640.0, 2560.0), (1024, 2560.0, 1e9)]


def row_freqs(edges: bool = False) -> np.ndarray:
    n = ROWS + 1 if edges else ROWS
    off = 0.0 if edges else 0.5
    return F_MIN * (F_MAX / F_MIN) ** ((np.arange(n) + off) / ROWS)


def _weights() -> np.ndarray:
    """各窓が各行をどれだけ受け持つか。境目は 1 オクターブかけて入れ替える。"""
    lf = np.log2(row_freqs())
    w = np.zeros((len(WINDOWS), ROWS))
    for i, (_, lo, hi) in enumerate(WINDOWS):
        up = np.clip((lf - np.log2(lo) + 0.5), 0, 1) if lo > 0 else 1.0
        down = np.clip((np.log2(hi) - lf + 0.5), 0, 1) if hi < 1e8 else 1.0
        w[i] = up * down
    return w / w.sum(axis=0)


def _stft_rows(x: np.ndarray, sr: int, nfft: int, n_cols: int, rows: np.ndarray) -> np.ndarray:
    """窓 nfft の STFT を計算し、指定した行（対数周波数）の振幅だけを返す。"""
    hop = sr // COLS_PER_SEC
    win = np.hanning(nfft)
    win /= win.sum() / 2  # 振幅 A の正弦波が A になるように
    pad = np.concatenate([np.zeros(nfft // 2), x, np.zeros(nfft)])
    edges = row_freqs(edges=True)
    bin_hz = sr / nfft
    b_lo = np.floor(edges[rows] / bin_hz).astype(int)
    b_hi = np.maximum(np.ceil(edges[rows + 1] / bin_hz).astype(int), b_lo + 1)
    centre = row_freqs()[rows] / bin_hz
    c0 = np.floor(centre).astype(int)
    frac = centre - c0
    out = np.zeros((len(rows), n_cols), dtype=np.float32)
    chunk = 1024
    for start in range(0, n_cols, chunk):
        cols = np.arange(start, min(n_cols, start + chunk))
        idx = cols[:, None] * hop + np.arange(nfft)[None, :]
        mag = np.abs(np.fft.rfft(pad[idx] * win, axis=1))
        interp = mag[:, c0] * (1 - frac) + mag[:, c0 + 1] * frac
        # 行が複数のビンにまたがるときは、細い線が消えないよう最大値を取る
        peak = np.stack([mag[:, a:b].max(axis=1) for a, b in zip(b_lo, b_hi)], axis=1)
        wide = (b_hi - b_lo) > 2
        out[:, cols] = np.where(wide[None, :], peak, interp).T
    return out


def spectrogram(stereo: np.ndarray, sr: int) -> np.ndarray:
    n_cols = int(len(stereo) / sr * COLS_PER_SEC)
    w = _weights()
    db = np.zeros((2, ROWS, n_cols), dtype=np.float32)
    for i, (nfft, _, _) in enumerate(WINDOWS):
        rows = np.nonzero(w[i] > 0)[0]
        for c in range(2):
            mag = _stft_rows(stereo[:, c].astype(np.float64), sr, nfft, n_cols, rows)
            db[c, rows] += w[i, rows, None] * 20 * np.log10(mag + 1e-7)
    amp = 10 ** (db / 20)
    mid = np.sqrt((amp[0] ** 2 + amp[1] ** 2) / 2)
    level = np.clip((20 * np.log10(mid + 1e-7) + DB_RANGE) / DB_RANGE, 0, 1)
    pan = 0.5 + 0.5 * (amp[1] - amp[0]) / (amp[0] + amp[1] + 1e-6)
    return np.stack([level, pan], axis=2).astype(np.float16)


def envelope(x: np.ndarray, sr: int, n_cols: int, window: float = 0.03) -> np.ndarray:
    hop = sr // COLS_PER_SEC
    n = int(window * sr)
    power = np.concatenate([[0.0], np.cumsum(np.mean(x.astype(np.float64) ** 2, axis=1))])
    i0 = np.arange(n_cols) * hop
    i1 = np.minimum(i0 + n, len(x))
    i0 = np.minimum(i0, len(x) - 1)
    return np.sqrt(np.maximum(power[i1] - power[i0], 0) / n).astype(np.float32)


def main() -> None:
    sr, master = wavfile.read(BUILD / "audio/master.wav")
    spec = spectrogram(master, sr)
    out = {"spec": spec}
    for name in ("kick", "snare", "hat", "bass", "pad", "pluck", "lead", "sine", "choir", "tone", "art"):
        _, x = wavfile.read(BUILD / f"audio/stems/{name}.wav")
        e = envelope(x, sr, spec.shape[1])
        out[f"env_{name}"] = e / max(1e-9, float(e.max()))
    out["env_master"] = envelope(master, sr, spec.shape[1])
    np.savez(BUILD / "features.npz", **out)
    lv = spec[..., 0].astype(np.float32)
    print("spec", spec.shape, "level percentiles 50/90/99/max:", [round(float(v), 3) for v in np.percentile(lv, [50, 90, 99, 100])])
    assert abs(spec.shape[1] / COLS_PER_SEC - song.TOTAL_SEC) < 0.1


if __name__ == "__main__":
    main()
