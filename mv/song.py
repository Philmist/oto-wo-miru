"""楽譜。曲の構成・コード進行・旋律・リズムをデータとして持つ。音と映像の両方がここを読む。

調は A メジャー。最初に鳴る 440 Hz の正弦波が、そのまま主音になる。
位置はすべて「拍」で持ち、秒に直すのは sec() だけ。
"""
from __future__ import annotations

from .synth import midi

BPM = 120.0
BEAT = 60.0 / BPM
BAR = 4  # 1小節の拍数


def sec(beats: float) -> float:
    return beats * BEAT


# 名前: (開始小節, 小節数)
SECTIONS = {
    "silence": (0, 4),     # 無音。数の列だけがある
    "sine": (4, 8),        # 440 Hz、倍音、整数比
    "rhythm": (12, 8),     # 落ちる線＝キック、面＝ハイハット
    "verse1": (20, 8),     # 線を束ねてコード進行にする
    "verse2": (28, 8),     # 一本の線が動いて旋律になる
    "prechorus": (36, 4),
    "chorus1": (40, 16),
    "bridge": (56, 8),     # スペクトログラムに字を書く
    "chorus2": (64, 16),
    "outro": (80, 8),      # 440 Hz に還る
    "tail": (88, 4),
}
TOTAL_BARS = 92
TOTAL_SEC = sec(TOTAL_BARS * BAR)


def bar0(name: str) -> int:
    return SECTIONS[name][0]


def span(name: str) -> tuple[float, float]:
    """セクションの開始・終了（秒）。"""
    b, n = SECTIONS[name]
    return sec(b * BAR), sec((b + n) * BAR)


# コード名: (ベース音, パッドの積み方, A メジャーでの度数)
# 隣のコードへ動くとき、各声部がなるべく近い音へ進むように積んである。
VOICINGS = {
    "F#m7":   ("F#2", ["A3", "C#4", "E4", "F#4"], "VIm7"),
    "Dmaj7":  ("D2",  ["A3", "C#4", "D4", "F#4"], "IVmaj7"),
    "A":      ("A1",  ["A3", "C#4", "E4", "A4"],  "I"),
    "Aadd9":  ("A1",  ["A3", "B3", "C#4", "E4"],  "Iadd9"),
    "A7":     ("A1",  ["A3", "C#4", "E4", "G4"],  "I7"),
    "E":      ("E2",  ["G#3", "B3", "E4", "G#4"], "V"),
    "E7":     ("E2",  ["G#3", "B3", "D4", "E4"],  "V7"),
    "E7sus4": ("E2",  ["A3", "B3", "D4", "E4"],   "V7sus4"),
    "C#m7":   ("C#2", ["G#3", "B3", "C#4", "E4"], "IIIm7"),
    "C#7":    ("C#2", ["G#3", "B3", "C#4", "F4"], "III7"),
    "Bm7":    ("B1",  ["A3", "B3", "D4", "F#4"],  "IIm7"),
    "Dm6":    ("D2",  ["A3", "B3", "D4", "F4"],   "IVm6"),
}

# 1要素が1小節。タプルは小節を2拍ずつに割る。
PROGRESSIONS = {
    # 助走。主和音からドミナントへ。次の VIm7 へは偽終止で入る
    "rhythm_tail": ["Aadd9", "E"],
    # VI–IV–I–V。落ち着いた循環
    "verse": ["F#m7", "Dmaj7", "A", "E"] * 2,
    # II–III–IV–V と順に登って、sus4 の解決でサビへ押し出す
    "prechorus": ["Bm7", "C#m7", "Dmaj7", ("E7sus4", "E")],
    # 王道進行 IV–V–III–VI。前半は I7 で IV へ戻り、
    # 後半は III7（VI へのセカンダリードミナント）で一度翳らせてから II–V–I で閉じる
    "chorus": ["Dmaj7", "E", "C#m7", "F#m7", "Dmaj7", "E", "A", "A7",
               "Dmaj7", "E", "C#7", "F#m7", "Bm7", "E7", "A", "A"],
    # VI–V–IV–III7 と下る。各コードの第3音が A–G#–F#–E# と半音・全音で降りていく
    "bridge": ["F#m7", "E", "Dmaj7", "C#7", "F#m7", "E", "Dmaj7", ("E7sus4", "E7")],
    # IV–IVm–I。サブドミナントマイナーで F#–F–E と半音ずつ主和音へ降りる
    "outro": ["Dmaj7", "Dm6", "Aadd9", "Aadd9", "Dmaj7", "Dm6", "A", "A"],
}

CHORD_PLAN = [
    ("rhythm_tail", bar0("rhythm") + 6),
    ("verse", bar0("verse1")),
    ("verse", bar0("verse2")),
    ("prechorus", bar0("prechorus")),
    ("chorus", bar0("chorus1")),
    ("bridge", bar0("bridge")),
    ("chorus", bar0("chorus2")),
    ("outro", bar0("outro")),
]


def chords() -> list[dict]:
    """コードの並び。start と dur は拍。"""
    out = []
    for prog, start_bar in CHORD_PLAN:
        for i, item in enumerate(PROGRESSIONS[prog]):
            names = item if isinstance(item, tuple) else (item,)
            each = BAR / len(names)
            for j, name in enumerate(names):
                bass, pad, degree = VOICINGS[name]
                out.append({
                    "start": (start_bar + i) * BAR + j * each, "dur": each, "name": name,
                    "degree": degree, "bass": midi(bass), "pad": [midi(p) for p in pad],
                })
    return out


def _parse(lines: list[str], start_bar: int) -> list[dict]:
    """'拍 音名 長さ' をカンマ区切りで並べた小節ごとの文字列を、音符の列にする。"""
    notes = []
    for i, line in enumerate(lines):
        for tok in filter(None, (s.strip() for s in line.split(","))):
            beat, name, dur = tok.split()
            notes.append({"start": (start_bar + i) * BAR + float(beat), "dur": float(dur), "midi": midi(name)})
    return notes


# ---- 旋律。長さが小節をまたぐ音は、次の小節の頭を先取りしている（シンコペーション）。

VERSE_MELODY = [
    "1 C#5 1, 2 E5 .5, 2.5 F#5 1.5",
    "0 F#5 .5, .5 E5 .5, 1 C#5 1, 2 A4 2",
    "1 A4 1, 2 B4 .5, 2.5 C#5 1.5",
    "0 B4 3",
    "1 C#5 1, 2 E5 .5, 2.5 A5 1.5",
    "0 G#5 .5, .5 F#5 .5, 1 E5 1, 2 F#5 2",     # 頭の G# は Dmaj7 の #11。すぐ F# へ解決する
    "0 E5 1, 1 C#5 1, 2 B4 .5, 2.5 A4 1.5",
    "0 B4 3",
]

# 同じ形を一音ずつ上げて繰り返す（ゼクエンツ）
PRECHORUS_MELODY = [
    "0 D5 1, 1 D5 .5, 1.5 E5 .5, 2 F#5 2",
    "0 E5 1, 1 E5 .5, 1.5 F#5 .5, 2 G#5 2",
    "0 F#5 1, 1 F#5 .5, 1.5 G#5 .5, 2 A5 2",
    "0 B5 3",
]

CHORUS_MELODY = [
    "0 F#5 1, 1 A5 1.5, 2.5 G#5 .5, 3 F#5 .5, 3.5 E5 3",
    "3 C#5 .5, 3.5 E5 1.5",
    "1 G#5 1.5, 2.5 F#5 .5, 3 E5 .5, 3.5 C#5 3",
    "3 E5 .5, 3.5 F#5 1.5",
    "1 A5 1.5, 2.5 G#5 .5, 3 A5 .5, 3.5 B5 2",
    "1.5 G#5 .5, 2 E5 1.5, 3.5 C#6 2",
    "1.5 B5 .5, 2 A5 2",
    "0 A5 2, 2 G5 2",                            # A7 の第7音 G。次の小節で F# へ降りる
    "0 F#5 1, 1 A5 1.5, 2.5 G#5 .5, 3 F#5 .5, 3.5 E5 3",
    "3 C#5 .5, 3.5 E5 .5",
    "0 F5 1, 1 G#5 1.5, 2.5 B5 .5, 3 G#5 .5, 3.5 F#5 3",   # F は E#。C#7 の第3音で、F# へ導く
    "3 A5 .5, 3.5 B5 .5",
    "0 D6 1.5, 1.5 C#6 .5, 2 B5 1, 3 A5 1",      # 最高音
    "0 B5 1.5, 1.5 A5 .5, 2 G#5 1.5, 3.5 A5 4.5",  # 導音 G# から主音 A へ
    "",
    "",
]

# 2回目のサビ後半で旋律の下に重ねる声部
CHORUS_HARMONY = [
    "0 D5 1, 1 F#5 1.5, 2.5 E5 .5, 3 D5 .5, 3.5 B4 3",
    "3 A4 .5, 3.5 B4 .5",
    "0 C#5 1, 1 F5 1.5, 2.5 G#5 .5, 3 F5 .5, 3.5 C#5 3",
    "3 F#5 .5, 3.5 G#5 .5",
    "0 B5 1.5, 1.5 A5 .5, 2 F#5 1, 3 F#5 1",
    "0 G#5 1.5, 1.5 F#5 .5, 2 E5 1.5, 3.5 E5 4.5",
]

# ブリッジの正弦波。各コードの第3音をたどり、最後は sus4 の A が G# へ解決する
BRIDGE_SINE = [
    "0 A4 4", "0 G#4 4", "0 F#4 4", "0 F4 4",
    "0 A5 4", "0 G#5 4", "0 F#5 4", "0 A5 2, 2 G#5 2",
]

OUTRO_SINE = [
    "0 F#5 4", "0 F5 4", "0 E5 8", "",
    "0 F#5 4", "0 F5 4", "0 E5 4", "",
]


def lead() -> list[dict]:
    return (_parse(VERSE_MELODY, bar0("verse2")) + _parse(PRECHORUS_MELODY, bar0("prechorus"))
            + _parse(CHORUS_MELODY, bar0("chorus1")) + _parse(CHORUS_MELODY, bar0("chorus2")))


def harmony() -> list[dict]:
    return _parse(CHORUS_HARMONY, bar0("chorus2") + 8)


def sine_line() -> list[dict]:
    return _parse(BRIDGE_SINE, bar0("bridge")) + _parse(OUTRO_SINE, bar0("outro"))


# ---- 冒頭の音。平均律ではなく整数比で積む。
# 各要素: (開始拍, 基音 Hz, 倍音番号, 強さ)
def intro_partials() -> list[tuple[float, float, int, float]]:
    b = float(bar0("sine") * BAR)
    out = [(b, 440.0, 1, 1.0)]
    for i, k in enumerate(range(2, 9)):          # 3小節後から、1拍半ごとに倍音を一本ずつ
        out.append((b + 12 + i * 1.5, 440.0, k, 1.0 / k))
    for k in range(1, 7):                        # 5/4 = 長3度
        out.append((b + 24, 550.0, k, 0.7 / k))
    for k in range(1, 7):                        # 3/2 = 完全5度
        out.append((b + 28, 660.0, k, 0.7 / k))
    return out


INTRO_END = (bar0("sine") + 8) * BAR  # ここで冒頭の音は消える


# ---- リズム。16分音符 16 個で 1 小節。x=強 o=中 .=休み

def _hits(pattern: str, bar: int, vel: dict[str, float]) -> list[tuple[float, float]]:
    return [(bar * BAR + i * 0.25, vel[c]) for i, c in enumerate(pattern) if c != "."]


_V = {"x": 1.0, "o": 0.6, "-": 0.3}
FOUR = "x...x...x...x..."
BACK = "....x.......x..."


def drums() -> dict[str, list[tuple[float, float]]]:
    """各打楽器の (拍, 強さ)。hat の強さが 1 を超えるものは開いたハイハット。"""
    k, s, c, h, cr = [], [], [], [], []
    hat16 = {"x": 0.9, "o": 0.55, "-": 0.3, "O": 1.5}

    r = bar0("rhythm")
    k += _hits("x.......x.......", r, _V)
    for b in range(r + 1, r + 8):
        k += _hits(FOUR, b, _V)
    h += _hits("..o...o...o...o.", r + 2, hat16)
    for b in range(r + 3, r + 8):
        h += _hits("x-o-x-o-x-o-x-o-", b, hat16)
    for b in range(r + 4, r + 8):
        c += _hits(BACK, b, _V)
    s += _hits("........o-o-xoxx", r + 7, _V)

    for name in ("verse1", "verse2"):
        v = bar0(name)
        for b in range(v, v + 8):
            k += _hits("x.....x...x.....", b, _V)
            s += _hits("....o.......o...", b, _V)
            h += _hits("x.o.x.o.x.o.x.o.", b, hat16)
    s += _hits("............-o-x", bar0("verse2") + 7, _V)

    p = bar0("prechorus")
    for b in range(p, p + 3):
        k += _hits(FOUR, b, _V)
        h += _hits("x-o-x-o-x-o-x-o-", b, hat16)
    k += _hits("x...x...x.......", p + 3, _V)
    s += _hits(BACK, p, _V)
    s += _hits("....x.......x.o.", p + 1, _V)
    s += _hits("o.o.o.o.o.o.o.o.", p + 2, _V)
    s += [(t, 0.35 + 0.65 * i / 11) for i, (t, _) in enumerate(_hits("xxxxxxxxxxxx....", p + 3, _V))]

    for name in ("chorus1", "chorus2"):
        ch = bar0(name)
        cr += [(ch * BAR, 1.0), ((ch + 8) * BAR, 0.8)]
        for b in range(ch, ch + 16):
            k += _hits(FOUR, b, _V)
            c += _hits(BACK, b, _V)
            h += _hits("x-O-x-O-x-O-x-O-", b, hat16)
        s += _hits("............o-xx", ch + 7, _V)
        s += _hits("........o-o-xxxx", ch + 15, _V)

    br = bar0("bridge")
    for b in range(br + 4, br + 7):
        k += _hits("x.......o.......", b, _V)
    k += _hits("x...x...x...x...", br + 7, _V)
    s += _hits("....o...o.o.o.o.", br + 6, _V)
    s += [(t, 0.35 + 0.65 * i / 13) for i, (t, _) in enumerate(_hits("xxxxxxxxxxxxxx..", br + 7, _V))]

    o = bar0("outro")
    cr.append((o * BAR, 0.7))
    for b in range(o, o + 4):
        k += _hits("x...............", b, {"x": 0.8})

    return {"kick": k, "snare": s, "clap": c, "hat": h, "crash": cr}


# 無音の「間」。ここでは全パートを切る（拍）
GAPS = [((bar0("prechorus") + 3) * BAR + 3, bar0("chorus1") * BAR),
        ((bar0("bridge") + 7) * BAR + 3.5, bar0("chorus2") * BAR)]

# ブリッジでスペクトログラムに書く字と、その位置
ART_TEXT = "音を視る"
ART_START = (bar0("bridge") + 2) * BAR + 1.5   # 拍
ART_BEATS = 13.0                                # 6.5 秒
ART_F_LO, ART_F_HI = 3500.0, 15000.0
