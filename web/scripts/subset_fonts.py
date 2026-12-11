"""Web 版で使う字だけを残したフォント（woff2）を public/fonts/ に作る。

  uv run --with fonttools --with brotli python web/scripts/subset_fonts.py

和文の字は src/script.ts と src/song.ts に書かれているものを拾う。
"""
from __future__ import annotations

import shutil
from pathlib import Path

from fontTools import subset

WEB = Path(__file__).resolve().parent.parent
FONTS = WEB.parent / "assets/fonts"
OUT = WEB / "public/fonts"

ASCII = "".join(chr(c) for c in range(32, 127))
MONO_EXTRA = "×→·π–—…"


def used_chars() -> str:
    text = "".join((WEB / "src" / name).read_text(encoding="utf-8") for name in ("script.ts", "song.ts"))
    return "".join(sorted({c for c in text if ord(c) > 126} | set(ASCII)))


def make(src: Path, dst: Path, text: str) -> None:
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.notdef_outline = True
    font = subset.load_font(str(src), opts)
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    subset.save_font(font, str(dst), opts)
    print(f"{dst.name}: {dst.stat().st_size / 1024:.1f} KiB")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    jp = used_chars()
    make(FONTS / "ShipporiMincho/ShipporiMincho-Medium.ttf", OUT / "ShipporiMincho-Medium.woff2", jp)
    make(FONTS / "ShipporiMincho/ShipporiMincho-ExtraBold.ttf", OUT / "ShipporiMincho-ExtraBold.woff2", jp)
    make(FONTS / "JetBrainsMono/JetBrainsMono-Regular.ttf", OUT / "JetBrainsMono-Regular.woff2", ASCII + MONO_EXTRA)
    shutil.copy(FONTS / "ShipporiMincho/OFL.txt", OUT / "ShipporiMincho-OFL.txt")
    shutil.copy(FONTS / "JetBrainsMono/OFL.txt", OUT / "JetBrainsMono-OFL.txt")


if __name__ == "__main__":
    main()
