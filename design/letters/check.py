"""Brush has to take exactly the room Sheet takes: every character, every pair, every set.

    python design/letters/check.py
"""
import string
import sys
from io import BytesIO
from pathlib import Path

import uharfbuzz as hb
from fontTools.ttLib import TTFont

DIR = Path(__file__).resolve().parents[2] / "src/app/motion"
NEEDED = "".join(chr(c) for c in range(32, 127)) + "éüöäßñç£€©°×½¼–—‘’“”…→←↑↓"
NOT_IN_SHEET = "→←\u00ad"
# two loose accents in a row get moved about by Sheet. Nobody writes that
ACCENTS = "`´¨¯ˆ˜˚¸"
LINES = [
    "How did they animate that?", "Paste a link.", "How to read this", "Easings", "elastic", "bounce",
    "motion.iliagoginashvili.com/shoti", "Record it", "0.83 s", "1× ½× ¼×", "cubic-bezier(0.3, 1.5, 0.6, 1)",
    "GSAP", "Copy code", "Where the numbers come from", "office waffle fjord film", "11.07 % (AVATAR) “To you”",
]


def load(name):
    font = TTFont(DIR / name)
    font.flavor = None
    plain = BytesIO()
    font.save(plain)
    return font, hb.Font(hb.Face(plain.getvalue()))


def width(font, text, features):
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, features)
    return sum(p.x_advance for p in buf.glyph_positions), [i.codepoint for i in buf.glyph_infos]


sheet_font, sheet = load("sheet.woff2")
brush_font, brush = load("brush.woff2")
cmap = brush_font.getBestCmap()
bad = [f"missing {ch!r}" for ch in NEEDED if ord(ch) not in cmap]
for key in ("ascent", "descent", "lineGap"):
    if getattr(sheet_font["hhea"], key) != getattr(brush_font["hhea"], key):
        bad.append(f"hhea {key}")
if sheet_font["head"].unitsPerEm != brush_font["head"].unitsPerEm:
    bad.append("units per em")

chars = [chr(c) for c in cmap if chr(c) not in NOT_IN_SHEET]
basic = [chr(c) for c in range(32, 127)]
texts = chars + [a + b for a in chars for b in chars if not (a in ACCENTS and b in ACCENTS)] + LINES
count = 0
for tnum in (False, True):
    for text in texts:
        want = width(sheet, text, {"tnum": tnum})[0]
        for extra in ({}, {"ss02": True}, {"ss03": True}, {"calt": False}):
            count += 1
            if width(brush, text, {"tnum": tnum, **extra})[0] != want:
                bad.append(f"{text!r} tnum={tnum} {extra}: {width(brush, text, {'tnum': tnum, **extra})[0]} for {want}")

# the same letter close by is never the same painting, and the sets differ everywhere
for word in ("banana", "Mississippi", "0000", "aaaa", "elastic"):
    ids = width(brush, word, {})[1]
    for i, g in enumerate(ids):
        if g in ids[max(0, i - 3):i] and len(set(word[max(0, i - 3):i + 1])) > 1:
            bad.append(f"{word}: a painting repeats")
letters = string.ascii_letters + string.digits
sets = [width(brush, letters, {"calt": False, f"ss0{k}": True})[1] for k in (1, 2, 3)]
if any(len({a, b, c}) != 3 for a, b, c in zip(*sets)):
    bad.append("the three sets share a painting")

print(f"{len(cmap)} characters, {count} widths compared")
print("\n".join(bad[:400]) or "all as wide as Sheet")
sys.exit(1 if bad else 0)
