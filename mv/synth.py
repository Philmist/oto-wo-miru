"""音の部品。波形はすべてここで数式から作る。外部の音源・サンプル・プリセットは使わない。"""
from __future__ import annotations

import numpy as np
from scipy import ndimage, signal

SR = 48000
TAU = 2.0 * np.pi

_NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def midi(name: str) -> int:
    """'F#4' や 'Bb3' を MIDI ノート番号にする（A4 = 69）。"""
    pc = _NOTE[name[0]]
    i = 1
    while name[i] in "#b":
        pc += 1 if name[i] == "#" else -1
        i += 1
    return 12 * (int(name[i:]) + 1) + pc


def hz(m) -> np.ndarray:
    """MIDI ノート番号を平均律の周波数にする。"""
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=float) - 69.0) / 12.0)


def rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


# ---------------------------------------------------------------- エンベロープ

def adsr(gate: float, a: float, d: float, s: float, r: float) -> np.ndarray:
    """gate 秒だけ鍵を押したときの音量曲線。d と r は指数減衰の時定数。"""
    n_gate = max(1, int(gate * SR))
    n_rel = int(r * 6 * SR)
    t = np.arange(n_gate) / SR
    att = np.sin(np.clip(t / max(a, 1e-4), 0, 1) * np.pi / 2) ** 2
    body = s + (1.0 - s) * np.exp(-np.maximum(t - a, 0) / max(d, 1e-4))
    held = att * body
    tr = np.arange(n_rel) / SR
    rel = held[-1] * np.exp(-tr / max(r, 1e-4))
    env = np.concatenate([held, rel])
    fade = min(len(env), int(0.004 * SR))
    env[-fade:] *= np.linspace(1, 0, fade)
    return env


def perc(length: float, decay: float, attack: float = 0.001) -> np.ndarray:
    """打楽器用。すぐ立ち上がって指数的に消える。"""
    t = np.arange(int(length * SR)) / SR
    env = np.clip(t / attack, 0, 1) * np.exp(-t / decay)
    fade = min(len(env), int(0.003 * SR))
    env[-fade:] *= np.linspace(1, 0, fade)
    return env


# ---------------------------------------------------------------- 発振

def additive(f0, n: int, gain, cutoff=None, slope: float = 2.0, res: float = 0.0,
             max_partials: int = 200, seed: int | None = None) -> np.ndarray:
    """倍音を一本ずつ足して作る声部。

    gain(k) が k 次倍音の強さ、cutoff（Hz, 時変可）より上の倍音は弱める。
    フィルタを信号にかけるのではなく、各倍音の振幅を直接描く。
    """
    f0 = np.broadcast_to(np.asarray(f0, dtype=float), (n,))
    phase = TAU * np.cumsum(f0) / SR
    kmax = min(max_partials, int(20000.0 / f0.max()))
    phi = rng(seed).uniform(0, TAU, kmax + 1) if seed is not None else np.zeros(kmax + 1)
    out = np.zeros(n)
    for k in range(1, kmax + 1):
        g = gain(k)
        if g == 0.0:
            continue
        if cutoff is not None:
            ratio = k * f0 / cutoff
            h = 1.0 / np.sqrt(1.0 + ratio ** (2.0 * slope))
            if res:
                h = h * (1.0 + res * np.exp(-(np.log2(ratio) ** 2) / 0.045))
            if np.max(h) * abs(g) < 2e-4:
                break
            out += g * h * np.sin(k * phase + phi[k])
        else:
            out += g * np.sin(k * phase + phi[k])
    return out


def saw(f0, n: int, phase0: float = 0.0) -> np.ndarray:
    """PolyBLEP で折り返しを抑えたノコギリ波。"""
    f0 = np.broadcast_to(np.asarray(f0, dtype=float), (n,))
    dt = f0 / SR
    t = (phase0 + np.cumsum(dt)) % 1.0
    y = 2.0 * t - 1.0
    lo = t < dt
    x = t[lo] / dt[lo]
    y[lo] -= 2 * x - x * x - 1
    hi = t > 1 - dt
    x = (t[hi] - 1) / dt[hi]
    y[hi] -= x * x + 2 * x + 1
    return y


def noise(n: int, seed: int) -> np.ndarray:
    return rng(seed).standard_normal(n)


# ---------------------------------------------------------------- フィルタ

def lp(x, fc, order=2):
    return signal.sosfilt(signal.butter(order, fc, "low", fs=SR, output="sos"), x, axis=0)


def hp(x, fc, order=2):
    return signal.sosfilt(signal.butter(order, fc, "high", fs=SR, output="sos"), x, axis=0)


def bp(x, f1, f2, order=2):
    return signal.sosfilt(signal.butter(order, [f1, f2], "band", fs=SR, output="sos"), x, axis=0)


def peak(x, fc, q):
    b, a = signal.iirpeak(fc, q, fs=SR)
    return signal.lfilter(b, a, x, axis=0)


def spectral_shape(x: np.ndarray, mask_fn, nfft: int = 2048) -> np.ndarray:
    """スペクトログラム上で音を削る。mask_fn(f[:,None], t[None,:]) が 0..1 の透過率を返す。"""
    f, t, z = signal.stft(x, fs=SR, nperseg=nfft, noverlap=nfft * 3 // 4)
    z *= mask_fn(f[:, None], t[None, :])
    _, y = signal.istft(z, fs=SR, nperseg=nfft, noverlap=nfft * 3 // 4)
    return y[: len(x)] if len(y) >= len(x) else np.pad(y, (0, len(x) - len(y)))


# ---------------------------------------------------------------- 打楽器

def kick(vel: float = 1.0, length: float = 0.5) -> np.ndarray:
    """落ちていく正弦波。スペクトログラムでは左上から右下へ流れる一本の線になる。"""
    n = int(length * SR)
    t = np.arange(n) / SR
    f = 55.0 + 120.0 * np.exp(-t / 0.045) + 420.0 * np.exp(-t / 0.007)   # 行き着く先は A1。曲の主音に合わせる
    body = np.sin(TAU * np.cumsum(f) / SR) * perc(length, 0.16, 0.0015)
    click = hp(noise(n, 11), 3000) * np.exp(-t / 0.0025) * 0.25
    return np.tanh((body + click) * 1.6 * vel) / np.tanh(1.6)


def snare(vel: float = 1.0, length: float = 0.35) -> np.ndarray:
    n = int(length * SR)
    t = np.arange(n) / SR
    tone_f = 175.0 + 90.0 * np.exp(-t / 0.02)
    tone = np.sin(TAU * np.cumsum(tone_f) / SR) * np.exp(-t / 0.07)
    nz = bp(noise(n, 23), 900, 9000) * perc(length, 0.085)
    return (0.7 * tone + 0.9 * nz) * vel


def clap(vel: float = 1.0, length: float = 0.4) -> np.ndarray:
    n = int(length * SR)
    t = np.arange(n) / SR
    nz = bp(noise(n, 31), 900, 4200, order=2)
    env = np.zeros(n)
    for i, d in enumerate((0.0, 0.011, 0.023)):
        tt = np.maximum(t - d, 0)
        env += (t >= d) * np.exp(-tt / (0.008 if i < 2 else 0.09))
    out = nz * env
    out[-200:] *= np.linspace(1, 0, 200)
    return out * vel * 0.8


def hat(vel: float = 1.0, decay: float = 0.03, seed: int = 41) -> np.ndarray:
    """帯域を絞ったノイズ。スペクトログラムでは高域の短い面になる。"""
    length = decay * 7 + 0.01
    n = int(length * SR)
    t = np.arange(n) / SR
    metal = sum(np.sign(np.sin(TAU * f * t)) for f in (5237.0, 6841.0, 8203.0, 9377.0, 11083.0, 12611.0)) / 6
    nz = hp(noise(n, seed) * 0.7 + metal * 0.6, 7000, order=4)
    return nz * perc(length, decay, 0.0008) * vel


def crash(length: float = 2.6, seed: int = 53) -> np.ndarray:
    n = int(length * SR)
    t = np.arange(n) / SR
    metal = sum(np.sign(np.sin(TAU * f * t)) for f in (3111.0, 4177.0, 5519.0, 6733.0, 8089.0, 9871.0)) / 6
    nz = hp(noise(n, seed) + 0.5 * metal, 3500, order=2)
    return nz * perc(length, 0.55, 0.002)


def riser(length: float, f_start: float = 300.0, f_end: float = 12000.0, seed: int = 61) -> np.ndarray:
    """ノイズの面を、上へ動く帯で切り抜く。"""
    n = int(length * SR)

    def mask(f, t):
        centre = f_start * (f_end / f_start) ** np.clip(t / length, 0, 1)
        return np.exp(-(np.log2(np.maximum(f, 1.0) / centre) ** 2) / (2 * 0.35 ** 2))

    y = spectral_shape(noise(n, seed), mask)
    t = np.arange(n) / SR
    return y * (t / length) ** 2


# ---------------------------------------------------------------- 絵を音にする

def paint(image: np.ndarray, length: float, f_lo: float, f_hi: float, seed: int = 71) -> np.ndarray:
    """画像をスペクトログラムとして鳴らす。行が周波数（対数）、列が時間。

    image は上の行ほど高い音。各行を一本の正弦波にして、明るさを音量にする。
    """
    rows, cols = image.shape
    n = int(length * SR)
    freqs = f_lo * (f_hi / f_lo) ** (1.0 - np.arange(rows) / (rows - 1))
    t = np.arange(n) / SR
    x_img = np.linspace(0, cols - 1, n)
    phi = rng(seed).uniform(0, TAU, rows)
    smooth = signal.windows.hann(int(0.012 * SR))
    smooth /= smooth.sum()
    out = np.zeros(n)
    for r in range(rows):
        if image[r].max() < 0.02:
            continue
        amp = np.interp(x_img, np.arange(cols), image[r])
        amp = signal.fftconvolve(amp, smooth, mode="same")
        out += amp * np.sin(TAU * freqs[r] * t + phi[r])
    return out / max(1e-9, np.max(np.abs(out)))


# ---------------------------------------------------------------- 空間

def make_ir(length: float = 3.2, t60_low: float = 3.0, t60_high: float = 0.9, seed: int = 81) -> np.ndarray:
    """残響のインパルス応答。ノイズを、周波数ごとに違う速さで減衰させて作る。"""
    n = int(length * SR)
    chans = []
    for c in range(2):
        def mask(f, t):
            x = np.clip(np.log2(np.maximum(f, 60.0) / 200.0) / np.log2(12000.0 / 200.0), 0, 1)
            t60 = t60_low * (t60_high / t60_low) ** x
            return np.exp(-6.91 * t / t60) * (f > 120.0)

        y = spectral_shape(noise(n, seed + c), mask)
        y[: int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
        chans.append(y)
    ir = np.stack(chans, axis=1)
    ir[-2000:] *= np.linspace(1, 0, 2000)[:, None]
    return ir / np.sqrt(np.sum(ir ** 2, axis=0, keepdims=True))


def reverb(x: np.ndarray, ir: np.ndarray, predelay: float = 0.02) -> np.ndarray:
    """ステレオ信号に残響をかけ、残響成分だけを同じ長さで返す。"""
    pd = int(predelay * SR)
    out = np.zeros_like(x)
    for c in range(2):
        y = signal.fftconvolve(x[:, c], ir[:, c])
        out[pd:, c] = y[: len(x) - pd]
    return out


def ping_pong(x: np.ndarray, delay: float, feedback: float = 0.45, repeats: int = 6, damp: float = 4500.0) -> np.ndarray:
    """左右に跳ねるディレイ。跳ね返るたびに高域を落とす。返すのは遅延成分だけ。"""
    d = int(delay * SR)
    out = np.zeros_like(x)
    cur = x.mean(axis=1)
    g = 1.0
    for i in range(1, repeats + 1):
        cur = lp(cur, damp)
        g *= feedback if i > 1 else 1.0
        if i * d >= len(x):
            break
        out[i * d:, (i + 1) % 2] += g * cur[: len(x) - i * d]
        out[i * d:, i % 2] += 0.25 * g * cur[: len(x) - i * d]
    return out


def pan(x: np.ndarray, p: float) -> np.ndarray:
    """p は -1（左）から +1（右）。等パワー。"""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


# ---------------------------------------------------------------- 仕上げ

def limiter(x: np.ndarray, ceiling: float = 0.89, window: float = 0.006) -> np.ndarray:
    """先読みつきのリミッター。ピークの手前から滑らかに音量を下げる。"""
    w = int(window * SR)
    pk = np.max(np.abs(x), axis=1)
    need = np.minimum(1.0, ceiling / np.maximum(pk, 1e-9))
    need = ndimage.minimum_filter1d(need, size=2 * w + 1)
    gain = ndimage.uniform_filter1d(need, size=w + 1)
    return x * gain[:, None]


class Track:
    """ステレオの録音テープ。秒で位置を指定して音を重ねていく。"""

    def __init__(self, seconds: float):
        self.buf = np.zeros((int(seconds * SR), 2))

    def add(self, sig: np.ndarray, t: float, gain: float = 1.0, p: float = 0.0) -> None:
        if sig.ndim == 1:
            sig = pan(sig, p)
        i = int(round(t * SR))
        if i < 0:
            sig, i = sig[-i:], 0
        j = min(len(self.buf), i + len(sig))
        if j > i:
            self.buf[i:j] += gain * sig[: j - i]
