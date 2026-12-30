/** An easing written for CSS: cubic-bezier() where one is close enough, otherwise linear() with as few stops as it takes. */

import { easeFn } from "./ease";
import type { Ease } from "./types";

type Fn = (x: number) => number;
type Four = [number, number, number, number];

/** how far off a CSS version may be, against the whole distance */
export const CLOSE = 0.005;
const STEPS = 400;

const num = (v: number, d = 3) =>
  String(+v.toFixed(d)).replace(/^(-?)0\./, "$1.");

export const bezierAt =
  ([a, b, c, d]: Four): Fn =>
  (x) => {
    let lo = 0,
      hi = 1,
      u = x;
    for (let i = 0; i < 30; i++) {
      const w = 1 - u,
        q = 3 * w * w * u * a + 3 * w * u * u * c + u * u * u;
      if (q < x) lo = u;
      else hi = u;
      u = (lo + hi) / 2;
    }
    const w = 1 - u;
    return 3 * w * w * u * b + 3 * w * u * u * d + u * u * u;
  };

const worst = (f: Fn, g: Fn) => {
  let off = 0;
  for (let i = 0; i <= STEPS; i++)
    off = Math.max(off, Math.abs(f(i / STEPS) - g(i / STEPS)));
  return off;
};

/** The closest cubic-bezier: walks downhill from a few starting points and keeps the best. */
function nearestBezier(f: Fn): [Four, number] {
  const slope = (e: number) => [
    Math.max(-3, Math.min(6, f(e) / e)),
    Math.max(-3, Math.min(6, (1 - f(1 - e)) / e)),
  ];
  const [s0, s1] = slope(0.02),
    [t0, t1] = slope(0.0001);
  const starts: Four[] = [
    [1 / 3, t0 / 3, 2 / 3, 1 - t1 / 3],
    [1 / 3, s0 / 3, 2 / 3, 1 - s1 / 3],
    [0.4, 0, 0.6, 1],
    [0.1, s0 * 0.1, 0.9, 1 - s1 * 0.1],
    [0.6, s0 * 0.6, 0.4, 1 - s1 * 0.6],
  ];
  let best = starts[0],
    off = Infinity;
  for (const from of starts) {
    let p = from,
      o = worst(f, bezierAt(p));
    for (let step = 0.2; step > 0.0002; step /= 2) {
      let moved = true;
      while (moved) {
        moved = false;
        for (let i = 0; i < 4; i++)
          for (const d of [-step, step]) {
            const q = [...p] as Four;
            q[i] += d;
            if (i % 2 === 0 && (q[i] < 0 || q[i] > 1)) continue;
            const n = worst(f, bezierAt(q));
            if (n < o - 1e-8) {
              p = q;
              o = n;
              moved = true;
            }
          }
      }
    }
    if (o < off) {
      best = p;
      off = o;
    }
  }
  // two decimals when that is still as good as exact, three otherwise
  for (const d of [2, 3]) {
    const r = best.map((v) => +v.toFixed(d)) as Four,
      o = worst(f, bezierAt(r));
    if (o < Math.max(off * 1.5, 0.001) || d === 3) return [r, o];
  }
  return [best, off];
}

/** Stops for linear(), each one on the curve, each piece as long as it can be. */
function stops(f: Fn, close: number): [number, number][] {
  const N = 500,
    y = Array.from({ length: N + 1 }, (_, i) => f(i / N)),
    fits = (a: number, b: number) => {
      for (let i = a + 1; i < b; i++)
        if (
          Math.abs(y[i] - (y[a] + ((y[b] - y[a]) * (i - a)) / (b - a))) > close
        )
          return false;
      return true;
    };
  const pts = [0];
  let a = 0;
  while (a < N) {
    let b = a + 1,
      misses = 0;
    for (let k = a + 2; k <= N && misses < 40; k++)
      if (fits(a, k)) {
        b = k;
        misses = 0;
      } else misses++;
    pts.push(b);
    a = b;
  }
  return pts.map((i) => [i / N, y[i]]);
}

export type Css = {
  /** the value for animation-timing-function or transition-timing-function */
  value: string;
  kind: "linear" | "bezier" | "keyword";
  /** furthest it gets from the real curve */
  off: number;
  stops: number;
};

export function toCss(f: Fn, close = CLOSE): Css {
  if (worst(f, (x) => x) < 1e-6)
    return { value: "linear", kind: "keyword", off: 0, stops: 2 };
  const [p, off] = nearestBezier(f);
  if (off < close)
    return {
      value: `cubic-bezier(${p.map((v) => num(v)).join(", ")})`,
      kind: "bezier",
      off,
      stops: 2,
    };
  // rounding the stops costs a little, so they are found with some to spare
  let last: Css | undefined;
  for (const spare of [0.94, 0.85, 0.7, 0.5]) {
    const s = stops(f, close * spare).map(([x, y]): [number, number] => [
        +(x * 100).toFixed(1) / 100,
        +y.toFixed(3),
      ]),
      g: Fn = (x) => {
        let k = 1;
        while (k < s.length - 1 && s[k][0] < x) k++;
        const [x0, y0] = s[k - 1],
          [x1, y1] = s[k];
        return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      };
    last = {
      value: `linear(${s
        .map(
          ([x, y], i) =>
            `${num(y)}${i && i < s.length - 1 ? ` ${num(x * 100, 1)}%` : ""}`,
        )
        .join(", ")})`,
      kind: "linear",
      off: worst(f, g),
      stops: s.length,
    };
    if (last.off < close) break;
  }
  return last!;
}

export const parseBezier = (text: string): Four | null => {
  const m = text.match(
    /cubic-bezier\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/i,
  );
  if (!m) return null;
  const p = m.slice(1, 5).map(Number) as Four;
  if (p.some((v) => !Number.isFinite(v))) return null;
  return [
    Math.min(1, Math.max(0, p[0])),
    Math.min(3, Math.max(-2, p[1])),
    Math.min(1, Math.max(0, p[2])),
    Math.min(3, Math.max(-2, p[3])),
  ];
};

const third = 1 / 3;
/** The ones that are a cubic-bezier to the last digit. */
export function bezierOf(e: Ease | undefined): number[] | null {
  if (e?.t === "bezier") return e.p;
  if (e?.t === "named" && e.n === "power1.in")
    return [third, 0, 2 * third, third];
  if (e?.t === "named" && e.n === "power1.out")
    return [third, 2 * third, 2 * third, 1];
  if (e?.t === "named" && e.n === "power2.in") return [third, 0, 2 * third, 0];
  if (e?.t === "named" && e.n === "power2.out") return [third, 1, 2 * third, 1];
  const s =
    e?.t === "back"
      ? e.s
      : e?.t === "named" && e.n.startsWith("back.")
        ? 1.70158
        : null;
  const way = e?.t === "back" ? e.m : e?.t === "named" ? e.n.split(".")[1] : "";
  if (s === null || way === "inOut") return null;
  return way === "in"
    ? [third, 0, 2 * third, -s / 3]
    : [third, 1 + s / 3, 2 * third, 1];
}
const WORDS: Record<string, string> = {
  "0.25,0.1,0.25,1": "ease",
  "0.42,0,1,1": "ease-in",
  "0,0,0.58,1": "ease-out",
  "0.42,0,0.58,1": "ease-in-out",
};
/** An easing the way CSS has it: a word, or the four numbers when it is a cubic-bezier already. */
export function cssEase(e: Ease | undefined): string {
  if (e?.t === "steps") return `steps(${e.n + 1}, jump-none)`;
  const p = bezierOf(e);
  if (p)
    return (
      WORDS[p.join()] ?? `cubic-bezier(${p.map((v) => num(v)).join(", ")})`
    );
  return toCss(easeFn(e)).value;
}
