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

const spring =
  (w: number, z: number): Fn =>
  (x) => {
    if (z >= 1) return 1 - Math.exp(-w * x) * (1 + w * x);
    const wd = w * Math.sqrt(1 - z * z);
    return (
      1 -
      Math.exp(-z * w * x) *
        (Math.cos(wd * x) + ((z * w) / wd) * Math.sin(wd * x))
    );
  };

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
              : spring(e.w, e.z);
    f = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : raw(x));
    cache.set(key, f);
  }
  return f;
}

const n = (v: number) => String(+v.toFixed(2));

export function easeLabel(e: Ease | undefined, dur = 1): string {
  if (!e) return "irregular";
  switch (e.t) {
    case "named":
      return e.n;
    case "bezier":
      return `cubic-bezier(${e.p.map(n).join(", ")})`;
    case "back":
      return `back.${e.m}(${n(e.s)})`;
    case "elastic":
      return `elastic.out(${n(e.a)}, ${n(e.p)})`;
    case "spring":
      return `spring(${Math.round((e.w / dur) ** 2)}, ${n((2 * e.z * e.w) / dur)})`;
  }
}

/** What GSAP needs: an ease string, plus a CustomEase path when GSAP has no name for the curve. */
export function easeForGsap(e: Ease | undefined): {
  ease: string;
  path?: string;
} {
  if (!e) return { ease: "none" };
  if (e.t === "named" || e.t === "back") return { ease: easeLabel(e) };
  if (e.t === "elastic") return { ease: `elastic.out(${n(e.a)},${n(e.p)})` };
  if (e.t === "bezier")
    return {
      ease: "",
      path: `M0,0 C${n(e.p[0])},${n(e.p[1])} ${n(e.p[2])},${n(e.p[3])} 1,1`,
    };
  const f = easeFn(e);
  const pts = Array.from(
    { length: 41 },
    (_, i) => `${n(i / 40)},${+f(i / 40).toFixed(3)}`,
  );
  return { ease: "", path: `M0,0 L${pts.slice(1).join(" ")}` };
}
