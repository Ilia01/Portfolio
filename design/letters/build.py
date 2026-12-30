"""Makes brush.woff2 out of Sheet, and the outlines the canvas draws. See README.md.

    python design/letters/build.py outlines sheet.json   what paint.ts goes over
    python design/letters/build.py font painted.json     the font and both type.json
"""
import json
import math
import string
import sys
from io import BytesIO
from pathlib import Path

import numpy as np
import shapely
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph

ROOT = Path(__file__).resolve().parents[2]
SHEET = ROOT / "src/app/motion/sheet.woff2"
OUT = ROOT / "src/app/motion/brush.woff2"

# what the film and the easings page draw on canvas
WORDS = {
    "src/lib/sack/type.json": ["How", "did", "they", "animate", "that", "?", "Paste", "a", "link."],
    "src/lib/sack/ease/type.json": [
        "none", "sine", "power", "expo", "circ", "back", "bounce", "elastic", "Easings",
    ],
}
# Sheet has no arrows sideways: its arrow up, turned
TURNED = {"→": ("arrowright", "arrowup", -1), "←": ("arrowleft", "arrowup", 1)}
# how far an edge may be moved to save points, and the smallest speck worth keeping
LOOSE = 0.9
SPECK = 300


def kept(sheet):
    """Characters taken over. Stacked Vietnamese accents and combining marks stay with Sheet."""
    return {
        c: n for c, n in sheet.getBestCmap().items()
        if 0x20 <= c < 0x300 and not 0x1D5 <= c <= 0x22D or 0x2000 <= c < 0xFE00
    }


def extras(sheet):
    """Glyphs reached through a feature: figures of one width and the f ligatures."""
    look = sheet["GSUB"].table.LookupList.Lookup
    feats = {f.FeatureTag: f.Feature.LookupListIndex for f in sheet["GSUB"].table.FeatureList.FeatureRecord}
    tnum = look[feats["tnum"][0]].SubTable[0].mapping
    tab = {a: b for a, b in tnum.items() if not a.startswith("glyph")}
    liga = {}
    for first, ligs in look[feats["liga"][0]].SubTable[0].ligatures.items():
        for lig in ligs:
            liga[lig.LigGlyph] = [first] + lig.Component
    return tab, liga


def after(sheet):
    """Glyphs Sheet swaps in after certain others: its accents sit higher after a capital."""
    import uharfbuzz as hb

    plain = BytesIO()
    font = TTFont(SHEET)
    font.flavor = None
    font.save(plain)
    hbfont, order, chars = hb.Font(hb.Face(plain.getvalue())), sheet.getGlyphOrder(), kept(sheet)
    found = {}
    for a, first in chars.items():
        for b, second in chars.items():
            buf = hb.Buffer()
            buf.add_str(chr(a) + chr(b))
            buf.guess_segment_properties()
            hb.shape(hbfont, buf, {"liga": False})
            got = [order[i.codepoint] for i in buf.glyph_infos]
            # the soft hyphen shows as nothing, and the dollar and the cent have a twin that looks the same
            if b != 0xAD and got[0] == first and got[1] not in (second, "glyph00381", "glyph00380"):
                found.setdefault((second, got[1]), []).append(first)
    return found


def sheet_pairs(sheet):
    """Kerning of Sheet as plain pairs."""
    first, classes = sheet["GPOS"].table.LookupList.Lookup[0].SubTable
    pairs = {}
    for g, row in zip(first.Coverage.glyphs, first.PairSet):
        for rec in row.PairValueRecord:
            pairs[g, rec.SecondGlyph] = rec.Value1.XAdvance
    c1, c2 = classes.ClassDef1.classDefs, classes.ClassDef2.classDefs
    for g in classes.Coverage.glyphs:
        row = classes.Class1Record[c1.get(g, 0)].Class2Record
        for h in sheet.getGlyphOrder():
            v = row[c2.get(h, 0)].Value1.XAdvance
            if v and (g, h) not in pairs:
                pairs[g, h] = v
    return {k: v for k, v in pairs.items() if v}


def segments(ops):
    """A glyph as rings of lines (x0 y0 x1 y1) and curves (x0 y0 cx cy x1 y1)."""
    rings, ring, at, start = [], [], None, None
    for op, args in ops:
        if op == "moveTo":
            ring, at = [], args[0]
            start = at
        elif op == "lineTo":
            if args[0] != at:
                ring.append([*at, *args[0]])
            at = args[0]
        elif op == "qCurveTo":
            pts = list(args)
            if pts[-1] is None:
                pts = pts[:-1]
                start = at = ((pts[-1][0] + pts[0][0]) / 2, (pts[-1][1] + pts[0][1]) / 2)
                pts.append(at)
            for i, c in enumerate(pts[:-1]):
                end = pts[-1] if i == len(pts) - 2 else ((c[0] + pts[i + 1][0]) / 2, (c[1] + pts[i + 1][1]) / 2)
                ring.append([*at, *c, *end])
                at = end
        elif op == "closePath":
            if at != start:
                ring.append([*at, *start])
            rings.append(ring)
    return rings


def turned(rings, way):
    """A quarter turn, set between the side bearings the arrow had. Gives its new width too."""
    xs = [v for r in rings for s in r for v in s[0::2]]
    ys = [v for r in rings for s in r for v in s[1::2]]
    cy, side = (min(ys) + max(ys)) / 2, min(xs)
    x0 = side + (max(ys) if way > 0 else -min(ys))
    turn = lambda s: [v for x, y in zip(s[0::2], s[1::2]) for v in (x0 - way * y, cy + way * (x - (min(xs) + max(xs)) / 2))]
    return [[turn(s) for s in r] for r in rings], round(max(ys) - min(ys) + 2 * side)


def outlines(path):
    sheet = TTFont(SHEET)
    gs = sheet.getGlyphSet()
    chars = kept(sheet)
    tab, liga = extras(sheet)
    three = {sheet.getBestCmap()[ord(c)] for c in string.ascii_letters + string.digits}
    out = {}
    swapped = [new for _, new in after(sheet)]
    for name in dict.fromkeys([*chars.values(), *tab.values(), *liga, *swapped]):
        pen = DecomposingRecordingPen(gs)
        gs[name].draw(pen)
        sets = 3 if name in three or name in [tab[n] for n in three if n in tab] else 1
        out[name] = {"sets": sets, "rings": segments(pen.value)}
    for name, source, way in TURNED.values():
        out[name] = {"sets": 1, "rings": turned(out[source]["rings"], way)[0]}
    Path(path).write_text(json.dumps(out))


def ribbon(ring):
    """A stroke of the brush comes as its left edge and then its right edge backwards."""
    n = len(ring) // 2
    left, right = np.array(ring[:n], float), np.array(ring[n:][::-1], float)
    a = np.stack([left[:-1], left[1:], right[:-1]], 1)
    b = np.stack([left[1:], right[1:], right[:-1]], 1)
    tri = shapely.polygons(np.concatenate([a, b]))
    return shapely.union_all(tri[shapely.area(tri) > 0.01])


def shape(painted):
    """Outlines run clockwise and counters the other way. Whatever overlaps becomes one."""
    g = shapely.Polygon()
    for p in sorted(map(shapely.Polygon, painted["rings"]), key=lambda p: -p.area):
        g = g.difference(p.buffer(0)) if p.exterior.is_ccw else g.union(p.buffer(0))
    if painted["cut"]:
        g = g.difference(shapely.union_all([ribbon(c) for c in painted["cut"]]))
    g = g.buffer(0).simplify(LOOSE, preserve_topology=True)
    out = []
    for p in getattr(g, "geoms", [g]):
        if p.area < SPECK:
            continue
        inner = [h for h in p.interiors if shapely.Polygon(h).area > SPECK / 3]
        p = shapely.geometry.polygon.orient(shapely.Polygon(p.exterior, inner), -1)
        out += [list(p.exterior.coords)[:-1]] + [list(h.coords)[:-1] for h in p.interiors]
    return [[(round(x), round(y)) for x, y in ring] for ring in out]


def corner(a, b, c):
    t = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0])
    return abs((t + math.pi) % (2 * math.pi) - math.pi) > 0.9


def draw(rings, pen):
    """Every point pulls the edge towards it, only the corners are gone through."""
    for ring in rings:
        n = len(ring)
        on = [corner(ring[i - 1], ring[i], ring[(i + 1) % n]) for i in range(n)]
        if not any(on):
            pen.qCurveTo(*ring, None)
            pen.closePath()
            continue
        k = on.index(True)
        ring, on = ring[k:] + ring[:k], on[k:] + on[:k]
        pen.moveTo(ring[0])
        off = []
        for p, hard in list(zip(ring, on))[1:] + [(ring[0], True)]:
            if not hard:
                off.append(p)
            elif off:
                pen.qCurveTo(*off, p)
                off = []
            else:
                pen.lineTo(p)
        pen.closePath()


def glyph(rings):
    pen = TTGlyphPen(None)
    draw(rings, pen)
    return pen.glyph()


def classes(pairs, same):
    """Glyphs that kern alike get one class. `same` lists the other paintings of a glyph."""
    def group(side):
        rows = {}
        for (a, b), v in pairs.items():
            rows.setdefault((a, b)[side], []).append(((a, b)[1 - side], v))
        sets = {}
        for g, row in rows.items():
            sets.setdefault(tuple(sorted(row)), []).append(g)
        return list(sets.values())
    left, right = group(0), group(1)
    lines = []
    for tag, groups in (("L", left), ("R", right)):
        for i, gs in enumerate(groups):
            names = [n for g in sorted(gs) for n in [g] + same.get(g, [])]
            lines.append(f"@{tag}{i} = [{' '.join(names)}];")
    lines.append("feature kern {")
    ri = {g: i for i, gs in enumerate(right) for g in gs}
    for i, gs in enumerate(left):
        seen = {}
        for (a, b), v in pairs.items():
            if a == gs[0]:
                seen[ri[b]] = v
        for j, v in sorted(seen.items()):
            lines.append(f"  pos @L{i} @R{j} {v};")
    lines.append("} kern;")
    return "\n".join(lines)


def build(painted_path):
    painted = json.loads(Path(painted_path).read_text())
    sheet = TTFont(SHEET)
    hmtx = sheet["hmtx"]
    chars = kept(sheet)
    tab, liga = extras(sheet)
    gs = sheet.getGlyphSet()
    for ch, (name, source, way) in TURNED.items():
        pen = DecomposingRecordingPen(gs)
        gs[source].draw(pen)
        chars[ord(ch)] = name
        hmtx.metrics[name] = (turned(segments(pen.value), way)[1], 0)

    order, glyphs, widths, same = [".notdef"], {".notdef": Glyph()}, {".notdef": 500}, {}
    for name, sets in painted.items():
        for i, p in enumerate(sets):
            n = name if i == 0 else f"{name}.{i + 1}"
            order.append(n)
            glyphs[n], widths[n] = glyph(shape(p)) if p["rings"] else Glyph(), hmtx[name][0]
            if i:
                same.setdefault(name, []).append(n)

    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(chars)
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    fb.setupHorizontalMetrics({n: (widths[n], getattr(glyf[n], "xMin", 0) or 0) for n in order})
    hhea, os2 = sheet["hhea"], sheet["OS/2"]
    fb.setupHorizontalHeader(ascent=hhea.ascent, descent=hhea.descent, lineGap=hhea.lineGap)
    fb.setupNameTable({"familyName": "Brush", "styleName": "Regular"})
    fb.setupOS2(
        version=4,
        sTypoAscender=os2.sTypoAscender, sTypoDescender=os2.sTypoDescender, sTypoLineGap=os2.sTypoLineGap,
        usWinAscent=os2.usWinAscent, usWinDescent=os2.usWinDescent, sxHeight=os2.sxHeight,
        sCapHeight=os2.sCapHeight, usWeightClass=os2.usWeightClass, fsSelection=os2.fsSelection,
        fsType=0, achVendID="NONE",
    )
    fb.setupPost(underlinePosition=sheet["post"].underlinePosition, underlineThickness=sheet["post"].underlineThickness)

    pairs = {k: v for k, v in sheet_pairs(sheet).items() if k[0] in painted and k[1] in painted}
    three = sorted(n for n in same if n not in tab.values())
    fea = [
        f"@one = [{' '.join(three)}];",
        f"@two = [{' '.join(n + '.2' for n in three)}];",
        f"@three = [{' '.join(n + '.3' for n in three)}];",
        "@any = [@one @two @three];",
        "feature ccmp {",
        *[f"  sub [{' '.join(n for f in firsts for n in [f] + same.get(f, []))}] {old}' by {new};"
          for (old, new), firsts in after(sheet).items()],
        "} ccmp;",
        "feature liga {",
        *[f"  sub {' '.join(parts)} by {name};" for name, parts in sorted(liga.items(), key=lambda v: -len(v[1]))],
        "} liga;",
        # a letter never gets the painting it had one, two or three letters back
        "feature calt {",
    ]
    for n in three:
        for gap in ("", " @any", " @any @any"):
            fea += [
                f"  ignore sub {n}.3{gap} {n}';",
                f"  sub {n}.2{gap} {n}' by {n}.3;",
                f"  sub {n}{gap} {n}' by {n}.2;",
            ]
    figs = [f"{n}{k}" for n in tab for k in ("", ".2", ".3")]
    fea += [
        "} calt;",
        # the sets, moved on by one and by two, for boiling a word
        "feature ss01 { sub @one by @one; } ss01;",
        "feature ss02 { sub [@one @two @three] by [@two @three @one]; } ss02;",
        "feature ss03 { sub [@one @two @three] by [@three @one @two]; } ss03;",
        f"feature tnum {{ sub [{' '.join(figs)}] by [{' '.join(f'{tab[n]}{k}' for n in tab for k in ('', '.2', '.3'))}]; }} tnum;",
        classes(pairs, same),
    ]
    addOpenTypeFeaturesFromString(fb.font, "\n".join(fea))
    # the same file every time it is made
    fb.font["head"].created = fb.font["head"].modified = sheet["head"].modified
    fb.font.recalcTimestamp = False
    fb.font.flavor = "woff2"
    fb.save(OUT)
    print(OUT.relative_to(ROOT), OUT.stat().st_size, "bytes,", len(order), "glyphs,",
          sum(len(getattr(glyf[n], "coordinates", [])) for n in order), "points")
    words()


def words():
    """Words as rings of points for the canvas, set the way the browser sets them."""
    import uharfbuzz as hb

    font = TTFont(OUT)
    font.flavor = None
    plain = BytesIO()
    font.save(plain)
    face = hb.Face(plain.getvalue())
    hbfont = hb.Font(face)
    gs = font.getGlyphSet()
    order = font.getGlyphOrder()
    for path, texts in WORDS.items():
        out = {}
        for text in texts:
            buf = hb.Buffer()
            buf.add_str(text)
            buf.guess_segment_properties()
            hb.shape(hbfont, buf, {"tnum": True})
            x, rings = 0, []
            for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
                pen = DecomposingRecordingPen(gs)
                gs[order[info.codepoint]].draw(pen)
                rings += flat(pen.value, x + pos.x_offset)
                x += pos.x_advance
            out[text] = {"w": x, "r": rings}
        (ROOT / path).write_text(json.dumps(out, separators=(",", ":")) + "\n")
        print(path, {t: sum(len(r) for r in v["r"]) for t, v in out.items()})


def flat(ops, dx, step=34):
    """Outline to points close enough together that a word can be bent."""
    rings, ring, at = [], [], None
    def line(p):
        n = max(1, round(math.dist(at, p) / step))
        ring.extend((at[0] + (p[0] - at[0]) * i / n, at[1] + (p[1] - at[1]) * i / n) for i in range(1, n + 1))
    for op, args in ops:
        if op == "moveTo":
            ring, at = [args[0]], args[0]
            start = at
        elif op == "lineTo":
            line(args[0])
            at = args[0]
        elif op == "qCurveTo":
            pts = list(args)
            if pts[-1] is None:
                # no corner anywhere: start halfway between the last and the first
                pts = pts[:-1]
                start = at = ((pts[-1][0] + pts[0][0]) / 2, (pts[-1][1] + pts[0][1]) / 2)
                ring = [at]
                pts.append(at)
            for i, c in enumerate(pts[:-1]):
                end = pts[-1] if i == len(pts) - 2 else ((c[0] + pts[i + 1][0]) / 2, (c[1] + pts[i + 1][1]) / 2)
                n = max(1, round((math.dist(at, c) + math.dist(c, end)) / step))
                for k in range(1, n + 1):
                    t = k / n
                    ring.append(tuple((1 - t) ** 2 * at[j] + 2 * t * (1 - t) * c[j] + t * t * end[j] for j in (0, 1)))
                at = end
        elif op in ("closePath", "endPath"):
            if math.dist(at, start) > 1:
                line(start)
            if math.dist(ring[0], ring[-1]) < 1:
                ring.pop()
            rings.append([[round(x + dx), round(-y)] for x, y in ring])
    return rings


if __name__ == "__main__":
    if sys.argv[1] == "outlines":
        outlines(sys.argv[2])
    else:
        build(sys.argv[2])
