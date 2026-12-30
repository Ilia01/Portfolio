/** Goes over the outlines of Sheet by hand: edges bow and swell, ends sit a little askew, corners fill with ink,
 *  and now and then the brush runs dry. Uses the wobble and the brush that draw him. See README.md. */
import { readFileSync, writeFileSync } from "node:fs";
import { brush, rng, wobble, type P } from "../../src/lib/sack/draw";

/** a line as x0 y0 x1 y1, or a curve as x0 y0 cx cy x1 y1 */
type Seg = number[];
type Glyph = { sets: number; rings: Seg[][] };
type Painted = { rings: P[][]; cut: P[][] };
type End = { mid: P; in: P; along: P; width: number };

/** font units to one unit of the brush */
const S = 30,
  STEP = 7;
const { hypot, sin, cos, PI, min, max, abs } = Math;

function fill(line: P[], width: number, seed: number, opt: object): P[] {
  const ring: P[] = [];
  const pen = {
    beginPath() {},
    moveTo: (x: number, y: number) => ring.push([x * S, y * S]),
    lineTo: (x: number, y: number) => ring.push([x * S, y * S]),
    closePath() {},
    fill() {},
  };
  brush(
    pen as unknown as CanvasRenderingContext2D,
    line.map(([x, y]) => [x / S, y / S] as P),
    width / S,
    seed,
    opt,
  );
  return ring;
}

type Dot = { p: P; t: P; tin: P; corner: boolean; s: number };

/** points along a contour, with the way it is heading at each */
function walk(ring: Seg[]): Dot[] {
  const out: Dot[] = [];
  let last: P | null = null;
  const unit = (x: number, y: number): P => {
    const l = hypot(x, y) || 1;
    return [x / l, y / l];
  };
  const ends = ring.map((g) =>
    g.length === 4
      ? [unit(g[2] - g[0], g[3] - g[1]), unit(g[2] - g[0], g[3] - g[1])]
      : [
          unit(g[2] - g[0] || g[4] - g[0], g[3] - g[1] || g[5] - g[1]),
          unit(g[4] - g[2] || g[4] - g[0], g[5] - g[3] || g[5] - g[1]),
        ],
  );
  ring.forEach((g, k) => {
    const [x0, y0] = g,
      line = g.length === 4,
      [cx, cy, x1, y1] = line
        ? [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2, g[2], g[3]]
        : g.slice(2),
      len = hypot(cx - x0, cy - y0) + hypot(x1 - cx, y1 - cy),
      n = max(1, Math.ceil(len / STEP));
    last = ends[(k + ring.length - 1) % ring.length][1];
    for (let i = 0; i < n; i++) {
      const t = i / n,
        a = (1 - t) ** 2,
        b = 2 * t * (1 - t),
        c = t * t;
      const dir = i
        ? unit(
            (1 - t) * (cx - x0) + t * (x1 - cx),
            (1 - t) * (cy - y0) + t * (y1 - cy),
          )
        : ends[k][0];
      const tin: P = i ? dir : last!;
      out.push({
        p: [a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1],
        t: dir,
        tin,
        corner: !i && tin[0] * dir[0] + tin[1] * dir[1] < 0.9,
        s: 0,
      });
    }
  });
  return out;
}

const dist = (a: P, b: P) => hypot(a[0] - b[0], a[1] - b[1]);
/** away from the ink: outlines run clockwise, counters the other way */
const away = (t: P): P => [-t[1], t[0]];

/** part of a line, with this much taken off each end */
function trim(line: P[], a: number, b: number): P[] {
  const cut = (l: P[], d: number) => {
    const out = l.slice();
    while (out.length > 1 && d > 0) {
      const e = dist(out[0], out[1]);
      if (e > d) {
        const t = d / e;
        out[0] = [
          out[0][0] + (out[1][0] - out[0][0]) * t,
          out[0][1] + (out[1][1] - out[0][1]) * t,
        ];
        break;
      }
      d -= e;
      out.shift();
    }
    return out;
  };
  return cut(cut(line, a).reverse(), b).reverse();
}

function redraw(ring: Seg[], seed: number, ends: End[]): P[] {
  const dots = walk(ring),
    r = rng(seed),
    w = wobble(seed + 3),
    n = dots.length;
  r();
  const first = dots.findIndex((d) => d.corner);
  // a little heavier or lighter, and never where it was
  const push = (r() - 0.5) * 3 + 0.8,
    slip: P = [(r() - 0.5) * 5, (r() - 0.5) * 5];
  if (first < 0) {
    let total = 0;
    dots.forEach((d, i) => {
      if (i) total += dist(d.p, dots[i - 1].p);
      d.s = total;
    });
    total += dist(dots[0].p, dots[n - 1].p);
    const per = max(120, total / 3.2),
      size = min(6, total / 90);
    return dots.map((d) => {
      const t = d.s / total,
        e =
          push +
          size * (w(d.s / per) * (1 - t) + w((d.s - total) / per) * t) * 1.6,
        o = away(d.t);
      return [d.p[0] + o[0] * e + slip[0], d.p[1] + o[1] * e + slip[1]] as P;
    });
  }
  const turned = [...dots.slice(first), ...dots.slice(0, first)],
    at = turned.flatMap((d, i) => (d.corner ? [i] : []));
  type Edge = { dots: Dot[]; len: number; d: (u: number) => number; line: P[] };
  const edges: Edge[] = at.map((a, k) => {
    const part = [...turned.slice(a, at[k + 1] ?? n), turned[at[k + 1] ?? 0]];
    let len = 0;
    part.forEach((d, i) => {
      if (i) len += dist(d.p, part[i - 1].p);
      d = part[i] = { ...d, s: len };
    });
    const short = len < 210,
      tilt = (r() - 0.5) * (short ? min(18, len * 0.13) : 8),
      bow = (r() - 0.5) * min(15, len / 26) * (short ? 0.4 : 1),
      ph = r() * 60,
      own = push + (r() - 0.5) * 2;
    return {
      dots: part,
      len,
      line: [],
      d: (u: number) =>
        own +
        tilt * (u - 0.5) +
        bow * sin(PI * u) +
        2.4 * w(ph + (u * len) / 170),
    };
  });
  // where two edges meet after each was moved
  const corners = edges.map((e, k) => {
    const prev = edges[(k + edges.length - 1) % edges.length],
      c = e.dots[0],
      n1 = away(c.tin),
      n2 = away(c.t),
      d1 = prev.d(1),
      d2 = e.d(0),
      det = n1[0] * n2[1] - n1[1] * n2[0];
    const move: P =
      abs(det) < 0.3
        ? [(n1[0] * d1 + n2[0] * d2) / 2, (n1[1] * d1 + n2[1] * d2) / 2]
        : [(d1 * n2[1] - d2 * n1[1]) / det, (n1[0] * d2 - n2[0] * d1) / det];
    return {
      p: [c.p[0] + move[0] + slip[0], c.p[1] + move[1] + slip[1]] as P,
      // turning towards the ink is the outside of a corner
      out: c.tin[0] * c.t[1] - c.tin[1] * c.t[0] < 0,
    };
  });
  edges.forEach((e, k) => {
    e.line = e.dots.map((d, i) => {
      if (!i) return corners[k].p;
      if (i === e.dots.length - 1) return corners[(k + 1) % edges.length].p;
      const o = away(d.t),
        v = e.d(d.s / e.len);
      return [d.p[0] + o[0] * v + slip[0], d.p[1] + o[1] * v + slip[1]] as P;
    });
  });
  // the end of a stroke: a short straight edge between two long ones
  edges.forEach((e, k) => {
    const a = edges[(k + edges.length - 1) % edges.length],
      b = edges[(k + 1) % edges.length],
      p = corners[k],
      q = corners[(k + 1) % edges.length];
    if (!p.out || !q.out || e.len < 75 || e.len > 200) return;
    if (a.len < 230 || b.len < 230) return;
    if (dist(p.p, q.p) < e.len * 0.97) return;
    const along: P = [(q.p[0] - p.p[0]) / e.len, (q.p[1] - p.p[1]) / e.len],
      o = away(along);
    ends.push({
      mid: [(p.p[0] + q.p[0]) / 2, (p.p[1] + q.p[1]) / 2],
      in: [-o[0], -o[1]],
      along,
      width: e.len,
    });
  });
  // ink fills a corner, more on the inside of one
  const round = corners.map((c, k) => {
    const lim =
      min(edges[k].len, edges[(k + edges.length - 1) % edges.length].len) * 0.3;
    return min(lim, c.out ? 5 + r() * 12 : 7 + r() * 10);
  });
  const out: P[] = [];
  edges.forEach((e, k) => {
    const next = (k + 1) % edges.length,
      line = trim(e.line, round[k], round[next]),
      c = corners[next].p,
      a = line[line.length - 1],
      b = trim(edges[next].line, round[next], 0)[0];
    out.push(...line);
    for (const t of [0.25, 0.5, 0.75])
      out.push([
        (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0],
        (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1],
      ]);
  });
  return out;
}

function paint(name: string, g: Glyph, set: number): Painted {
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 100003;
  const seed = h * 7 + set * 977,
    r = rng(seed + 1),
    ends: End[] = [];
  r();
  const rings = g.rings.map((ring, i) => redraw(ring, seed + i * 53, ends)),
    cut: P[][] = [];
  // now and then a letter runs dry, at one end. Small letters never do in the first set: words begin
  // with it, so the same streak would turn up again and again
  const dry = g.sets === 1 ? 0.08 : set ? 0.3 : /^[a-z]$/.test(name) ? 0 : 0.2;
  if (ends.length && r() < dry) {
    const e = ends[Math.floor(r() * ends.length)],
      count = r() < 0.5 ? 3 : 2;
    let off = (r() - 0.5) * 0.4;
    for (let j = 0; j < count; j++) {
      const len = 50 + r() * 110,
        lean = (r() - 0.5) * 0.12,
        dir: P = [e.in[0] + e.along[0] * lean, e.in[1] + e.along[1] * lean],
        from: P = [
          e.mid[0] + e.along[0] * off * e.width - e.in[0] * 14,
          e.mid[1] + e.along[1] * off * e.width - e.in[1] * 14,
        ],
        line: P[] = [];
      for (let d = 0; d <= len; d += 8)
        line.push([from[0] + dir[0] * d, from[1] + dir[1] * d]);
      cut.push(
        fill(line, 8 + r() * 7, seed + 11 + j, {
          from: 1,
          to: 0.05,
          drift: 0.15,
          rough: 0.3,
        }),
      );
      off += (off > 0 ? -1 : 1) * (0.16 + r() * 0.12) * (j + 1);
    }
  }
  // the whole letter sits a little differently every time
  const all = rings.flat(),
    cx = (min(...all.map((p) => p[0])) + max(...all.map((p) => p[0]))) / 2,
    cy = (min(...all.map((p) => p[1])) + max(...all.map((p) => p[1]))) / 2,
    loose = g.sets > 1 ? 1 : 0.5,
    a = (r() - 0.5) * 0.024 * loose,
    up = (r() - 0.5) * 10 * loose;
  const place = (p: P): P => [
    Math.round((cx + (p[0] - cx) * cos(a) - (p[1] - cy) * sin(a)) * 10) / 10,
    Math.round((cy + (p[0] - cx) * sin(a) + (p[1] - cy) * cos(a) + up) * 10) /
      10,
  ];
  return {
    rings: rings.map((l) => l.map(place)),
    cut: cut.map((l) => l.map(place)),
  };
}

const glyphs: Record<string, Glyph> = JSON.parse(
  readFileSync(process.argv[2], "utf8"),
);
const out: Record<string, Painted[]> = {};
for (const [name, g] of Object.entries(glyphs))
  out[name] = Array.from({ length: g.sets }, (_, set) => paint(name, g, set));
writeFileSync(process.argv[3], JSON.stringify(out));
