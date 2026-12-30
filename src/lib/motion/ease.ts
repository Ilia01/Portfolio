import type { Ease } from "./types";

type Fn = (x: number) => number;
const { PI } = Math;
const out =
  (f: Fn): Fn =>
  (x) =>
    1 - f(1 - x);
const inOut =
  (f: Fn): Fn =>
  (x) =>
    x < 0.5 ? f(2 * x) / 2 : 1 - f(2 - 2 * x) / 2;

const bounceOut: Fn = (x) => {
  const n = 7.5625;
  const d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
};
const back =
  (s: number): Fn =>
  (x) =>
    x * x * ((s + 1) * x - s);
const elastic = (a: number, p: number): Fn => {
  const p1 = Math.max(a, 1);
  const p2 = p / Math.min(a, 1);
  const p3 = (p2 / (2 * PI)) * (Math.asin(1 / p1) || 0);
  return (x) =>
    x >= 1 ? 1 : p1 * 2 ** (-10 * x) * Math.sin(((x - p3) * 2 * PI) / p2) + 1;
};
/** GSAP builds its elastic eases from the out curve, and gives inOut a longer period. */
const elasticOut = elastic(1, 0.3);
const elasticWide = elastic(1, 0.45);

const FAMILIES: Record<string, Fn> = {
  power1: (x) => x ** 2,
  power2: (x) => x ** 3,
  power3: (x) => x ** 4,
  power4: (x) => x ** 5,
  sine: (x) => (x === 1 ? 1 : 1 - Math.cos((x * PI) / 2)),
  expo: (x) => 2 ** (10 * (x - 1)) * x + x ** 6 * (1 - x),
  circ: (x) => 1 - Math.sqrt(Math.max(0, 1 - x * x)),
  back: back(1.70158),
  bounce: (x) => 1 - bounceOut(1 - x),
};

const NAMED: Record<string, Fn> = {
  none: (x) => x,
  "elastic.out": elasticOut,
  "elastic.in": (x) => 1 - elasticOut(1 - x),
  "elastic.inOut": (x) =>
    x < 0.5
      ? (1 - elasticWide(1 - 2 * x)) / 2
      : 0.5 + elasticWide(2 * x - 1) / 2,
};
for (const [name, f] of Object.entries(FAMILIES)) {
  NAMED[`${name}.out`] = out(f);
  NAMED[`${name}.in`] = f;
  NAMED[`${name}.inOut`] = inOut(f);
}
export const EASE_NAMES = Object.keys(NAMED).sort((a, b) =>
  a === "none" ? -1 : b === "none" ? 1 : a.localeCompare(b),
);

const bezier =
  ([a, b, c, d]: [number, number, number, number]): Fn =>
  (x) => {
    let lo = 0;
    let hi = 1;
    let u = x;
    for (let i = 0; i < 26; i++) {
      const w = 1 - u;
      const q = 3 * w * w * u * a + 3 * w * u * u * c + u * u * u;
      if (q < x) lo = u;
      else hi = u;
      u = (lo + hi) / 2;
    }
    const w = 1 - u;
    return 3 * w * w * u * b + 3 * w * u * u * d + u * u * u;
  };

/** A spring let go at 0 and pulled to 1. The recorder has the same one in motion-worker/engine/fit.js */
const spring = (w: number, z: number, v = 0): Fn => {
  const a = z * w;
  if (Math.abs(z - 1) < 1e-4)
    return (x) => 1 - Math.exp(-w * x) * (1 + (w - v) * x);
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z);
    return (x) =>
      1 -
      Math.exp(-a * x) * (Math.cos(wd * x) + ((a - v) / wd) * Math.sin(wd * x));
  }
  const q = w * Math.sqrt(z * z - 1),
    A = (a + q - v) / (2 * q);
  return (x) =>
    1 - A * Math.exp((q - a) * x) - (1 - A) * Math.exp((-q - a) * x);
};
type Spring = { stiffness: number; damping: number; velocity: number };
/** A spring in the numbers people type, for a mass of 1. The velocity is against the distance, so 1 is all of it in a second. */
export function springOf(
  e: Extract<Ease, { t: "spring" }>,
  dur: number,
): Spring {
  const round = (v: number, d: number) => {
    const whole = Math.round(v);
    return Math.abs(v - whole) < v * 0.002 ? whole : +v.toFixed(d);
  };
  return {
    stiffness: round((e.w / dur) ** 2, 1),
    damping: round((2 * e.z * e.w) / dur, 2),
    velocity: +((e.v ?? 0) / dur).toFixed(2),
  };
}
/** The other way round, with how long it takes until less than `close` of the distance is left. */
export function springFrom(
  { stiffness, damping, velocity }: Spring,
  close = 0.0025,
): { ease: Ease; dur: number } {
  const W = Math.sqrt(Math.max(1, stiffness)),
    z = Math.max(0.01, damping / (2 * W)),
    f = spring(W, z, velocity);
  let dur = 0.05;
  for (let t = 10; t > 0.05; t -= 1 / 240)
    if (Math.abs(1 - f(t)) > close) {
      dur = t;
      break;
    }
  dur = +dur.toFixed(3);
  return {
    dur,
    ease: {
      t: "spring",
      w: +(W * dur).toFixed(4),
      z: +z.toFixed(4),
      ...(velocity && { v: +(velocity * dur).toFixed(3) }),
    },
  };
}

/** Slope at every point of a path, the way a smooth line through them would have it. */
const slopes = (p: number[]) => {
  const n = p.length / 2;
  return Array.from({ length: n }, (_, i) => {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1);
    return (p[2 * b + 1] - p[2 * a + 1]) / (p[2 * b] - p[2 * a] || 1);
  });
};
export function through(p: number[]): Fn {
  const n = p.length / 2,
    m = slopes(p);
  return (x) => {
    if (x <= p[0]) return p[1];
    if (x >= p[2 * n - 2]) return p[2 * n - 1];
    let i = 0;
    while (x > p[2 * i + 2]) i++;
    const h = p[2 * i + 2] - p[2 * i],
      t = (x - p[2 * i]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * p[2 * i + 1] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * p[2 * i + 3] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}
/** GSAP counts the places it rests in, so steps(8) changes 8 times and holds the last one too. */
const steps =
  (n: number): Fn =>
  (x) =>
    Math.min(n, Math.floor(x * (n + 1) + 1e-6)) / n;

const cache = new Map<string, Fn>();
export function easeFn(e: Ease | undefined): Fn {
  if (!e) return NAMED.none;
  const key = JSON.stringify(e);
  let f = cache.get(key);
  if (!f) {
    const raw =
      e.t === "named"
        ? (NAMED[e.n] ?? NAMED.none)
        : e.t === "bezier"
          ? bezier(e.p)
          : e.t === "back"
            ? { in: back(e.s), out: out(back(e.s)), inOut: inOut(back(e.s)) }[
                e.m
              ]
            : e.t === "elastic"
              ? elastic(e.a, e.p)
              : e.t === "spring"
                ? spring(e.w, e.z, e.v)
                : e.t === "steps"
                  ? steps(e.n)
                  : through(e.p);
    f = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : raw(x));
    cache.set(key, f);
  }
  return f;
}

const n = (v: number, d = 2) => String(+v.toFixed(d));

export function easeLabel(e: Ease | undefined, dur = 1): string {
  if (!e) return "irregular";
  switch (e.t) {
    case "named":
      return e.n;
    case "bezier":
      return `cubic-bezier(${e.p.map((v) => n(v, 3)).join(", ")})`;
    case "back":
      return `back.${e.m}(${n(e.s)})`;
    case "elastic":
      return `elastic.out(${n(e.a)}, ${n(e.p)})`;
    case "spring": {
      const { stiffness, damping } = springOf(e, dur);
      return `spring(${stiffness}, ${damping})`;
    }
    case "steps":
      return `steps(${e.n})`;
    case "path":
      return "its own curve";
  }
}

/** What GSAP needs: an ease string, plus a CustomEase path when GSAP has no name for the curve. */
export function easeForGsap(e: Ease | undefined): {
  ease: string;
  path?: string;
} {
  if (!e) return { ease: "none" };
  if (e.t === "named" || e.t === "back" || e.t === "steps")
    return { ease: easeLabel(e) };
  if (e.t === "elastic") return { ease: `elastic.out(${n(e.a)},${n(e.p)})` };
  if (e.t === "bezier")
    return {
      ease: "",
      path: `M0,0 C${n(e.p[0], 3)},${n(e.p[1], 3)} ${n(e.p[2], 3)},${n(e.p[3], 3)} 1,1`,
    };
  if (e.t === "path") {
    const { p } = e,
      m = slopes(p),
      at = (x: number, y: number) => `${n(x, 3)},${n(y, 3)}`;
    let d = `M${at(p[0], p[1])}`;
    for (let i = 0; i < m.length - 1; i++) {
      const [x, y, u, v] = p.slice(2 * i, 2 * i + 4),
        h = (u - x) / 3;
      d += ` C${at(x + h, y + m[i] * h)} ${at(u - h, v - m[i + 1] * h)} ${at(u, v)}`;
    }
    return { ease: "", path: d };
  }
  return { ease: "", path: smooth(easeFn(e)) };
}
/** Any curve as an SVG path that stays within a thousandth of it, for CustomEase. */
function smooth(f: Fn, close = 0.001): string {
  const slope = (x: number) => {
      const a = Math.max(0, x - 1e-4),
        b = Math.min(1 - 1e-6, x + 1e-4);
      return (f(b) - f(a)) / (b - a);
    },
    piece = (a: number, b: number): string => {
      const h = b - a,
        // it's set to exactly 1 at the end, a hair off where the curve was going
        [ya, yb] = [f(a), f(b)],
        [ma, mb] = [slope(a), slope(b)];
      let far = 0;
      for (let i = 1; i < 8; i++) {
        const t = i / 8,
          t2 = t * t,
          t3 = t2 * t,
          y =
            (2 * t3 - 3 * t2 + 1) * ya +
            (t3 - 2 * t2 + t) * h * ma +
            (3 * t2 - 2 * t3) * yb +
            (t3 - t2) * h * mb;
        far = Math.max(far, Math.abs(y - f(a + h * t)));
      }
      if (far > close && h > 0.01)
        return piece(a, a + h / 2) + piece(a + h / 2, b);
      const at = (x: number, y: number) => `${n(x, 4)},${n(y, 4)}`;
      return ` C${at(a + h / 3, ya + (ma * h) / 3)} ${at(b - h / 3, yb - (mb * h) / 3)} ${at(b, yb)}`;
    };
  return `M0,0${piece(0, 0.5)}${piece(0.5, 1)}`;
}
