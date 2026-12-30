"""The paper grain the canvases get (grain() in lib/sack/kit.ts), as a tile for the pages.
    python design/ink/grain.py src/app/motion/ink"""
import sys
from PIL import Image

s = (7 * 2654435761) & 0xFFFFFFFF


def r():
    global s
    s ^= (s << 13) & 0xFFFFFFFF
    s ^= s >> 17
    s ^= (s << 5) & 0xFFFFFFFF
    return s / 4294967296


im = Image.new("RGBA", (256, 256))
px = im.load()
for i in range(256 * 256):
    v = r()
    # canvases get every strength up to 10, steps of 3 look the same and are a third of the size
    a = round(abs(v - 0.5) * 20 / 3) * 3
    px[i % 256, i // 256] = ((255,) * 3 if v > 0.5 else (20,) * 3) + (a,) if a else (0, 0, 0, 0)
im.save(f"{sys.argv[1]}/grain.webp", lossless=True, quality=100, method=6, exact=False)
