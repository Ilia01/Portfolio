/** Shapes shared by the pictures in design/shoti and the live drawing on /motion/shoti. */
import { brush, bristle, curve, rng, type P } from "../sack/draw";

export type Ctx = CanvasRenderingContext2D;
export const INK = "#1b1a2e",
  WHITE = "#fdfcf6",
  CLAY = "#d86f3d",
  CLAY_DARK = "#a84a26",
  DOUGH = "#f6e6c4",
  DOUGH_DARK = "#dcbf8c",
  CRUST = "#eba43c",
  CRUST_DARK = "#bd6a1e";

export const closed = (pts: P[], per = 14) => {
  const n = pts.length,
    all = curve([pts[n - 2], pts[n - 1], ...pts, pts[0], pts[1], pts[2]], per);
  return all.slice(per * 2, per * (n + 2) + 1);
};
export const trace = (x: Ctx, l: P[]) => {
  x.beginPath();
  l.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
  x.closePath();
};
export const line = (
  x: Ctx,
  pts: P[],
  w: number,
  seed: number,
  ink = INK,
  opt = {},
) => {
  x.fillStyle = ink;
  brush(x, curve(pts, 14), w, seed, opt);
};
/** A filled shape, shaded on the lower right and outlined. */
export const solid = (
  x: Ctx,
  pts: P[],
  {
    fill,
    dark,
    seed = 1,
    w = 9,
    shade = [-0.1, -0.12],
    inside,
  }: {
    fill: string;
    dark?: string;
    seed?: number;
    w?: number;
    shade?: P;
    inside?: () => void;
  },
) => {
  const l = closed(pts);
  const xs = l.map((p) => p[0]),
    ys = l.map((p) => p[1]),
    W = Math.max(...xs) - Math.min(...xs),
    H = Math.max(...ys) - Math.min(...ys);
  x.save();
  x.translate(2.5, 2);
  trace(x, l);
  x.fillStyle = dark ?? fill;
  x.fill();
  x.clip();
  if (dark) {
    x.save();
    x.translate(shade[0] * W, shade[1] * H);
    trace(x, l);
    x.fillStyle = fill;
    x.fill();
    x.restore();
  }
  inside?.();
  x.restore();
  x.fillStyle = INK;
  brush(x, l, w, seed, { from: 0.7, to: 0.7, side: 0.8, drift: 1 });
  x.fillStyle = fill;
  bristle(x, l, w, seed + 5);
};
export const shotiShape = (
  cx: number,
  cy: number,
  L: number,
  H: number,
): P[] => [
  [cx - L, cy + H * 0.1],
  [cx - L * 0.72, cy - H * 0.42],
  [cx - L * 0.3, cy - H * 0.92],
  [cx + L * 0.1, cy - H],
  [cx + L * 0.5, cy - H * 0.76],
  [cx + L * 0.8, cy - H * 0.32],
  [cx + L, cy - H * 0.08],
  [cx + L * 0.74, cy + H * 0.36],
  [cx + L * 0.36, cy + H * 0.78],
  [cx - L * 0.05, cy + H * 0.86],
  [cx - L * 0.5, cy + H * 0.62],
  [cx - L * 0.8, cy + H * 0.32],
];
/** A loaf in a 500 by 190 box, baked or halfway there. Either end can be bitten off. */
export const loaf = (x: Ctx, bite: boolean, biteLeft = false, half = false) => {
  const pts = shotiShape(250, 95, 226, 68);
  if (bite)
    pts.splice(5, 3, [408, 62], [388, 78], [402, 94], [380, 108], [392, 126]);
  if (biteLeft) {
    pts.splice(pts.length - 1, 1, [112, 136], [124, 120], [104, 106]);
    pts.splice(0, 2, [122, 90], [106, 74], [118, 58]);
  }
  solid(x, pts, {
    fill: half ? "#f3cf7e" : CRUST,
    dark: half ? "#dba657" : CRUST_DARK,
    seed: 31,
    w: 10,
    inside: () => {
      const r = rng(9);
      r();
      for (let i = 0; i < (half ? 24 : 70); i++) {
        x.fillStyle = half ? "#e9b765" : i % 3 ? "#d98526" : "#f8c56a";
        x.beginPath();
        x.ellipse(
          60 + r() * 380,
          40 + r() * 110,
          2 + r() * 7,
          1.5 + r() * 3.5,
          r() * 3,
          0,
          7,
        );
        x.fill();
      }
      line(
        x,
        [
          [90, 74],
          [160, 48],
          [240, 38],
          [310, 44],
        ],
        9,
        4,
        "#fbdc93",
        { from: 0.1, to: 0.05 },
      );
    },
  });
  solid(
    x,
    [
      [196, 100],
      [232, 84],
      [276, 86],
      [300, 98],
      [272, 116],
      [228, 118],
    ],
    half
      ? { fill: "#d99a45", dark: "#bd7a2c", seed: 8, w: 6 }
      : { fill: "#7d3f12", dark: "#5e2d0e", seed: 8, w: 6 },
  );
  line(
    x,
    [
      [150, 118],
      [172, 128],
      [196, 132],
    ],
    5,
    12,
  );
  line(
    x,
    [
      [318, 76],
      [340, 80],
      [356, 90],
    ],
    5,
    15,
  );
  if (bite) {
    x.fillStyle = "#fbe9c2";
    trace(
      x,
      closed([
        [404, 64],
        [390, 78],
        [403, 94],
        [382, 108],
        [390, 124],
        [374, 118],
        [366, 100],
        [376, 84],
        [380, 68],
      ]),
    );
    x.fill();
    line(
      x,
      [
        [406, 62],
        [388, 78],
        [402, 94],
        [380, 108],
        [392, 126],
      ],
      7,
      3,
    );
  }
  if (biteLeft) {
    x.fillStyle = "#fbe9c2";
    trace(
      x,
      closed([
        [114, 134],
        [124, 120],
        [106, 106],
        [122, 90],
        [108, 74],
        [118, 60],
        [132, 72],
        [136, 96],
        [130, 122],
      ]),
    );
    x.fill();
    line(
      x,
      [
        [112, 136],
        [124, 120],
        [104, 106],
        [122, 90],
        [106, 74],
        [118, 58],
      ],
      7,
      5,
    );
  }
};

/** A loaf before it is baked, in a 500 by 190 box. */
export const rawLoaf = (x: Ctx) =>
  solid(x, shotiShape(250, 95, 226, 66), {
    fill: DOUGH,
    dark: DOUGH_DARK,
    seed: 23,
    w: 10,
    inside: () => {
      line(
        x,
        [
          [96, 78],
          [170, 50],
          [250, 42],
        ],
        10,
        6,
        WHITE,
        { from: 0.1, to: 0.05 },
      );
      line(
        x,
        [
          [216, 98],
          [248, 90],
          [284, 96],
        ],
        6,
        3,
      );
      line(
        x,
        [
          [330, 110],
          [350, 100],
          [362, 86],
        ],
        5,
        11,
      );
    },
  });

/** A flame in a 140 by 226 box, leaning one way or the other. */
export const flame = (x: Ctx, seed: number) => {
  const k = seed % 2 ? 1 : -1,
    at = (px: number, py: number): P => [70 + px * k, py];
  solid(
    x,
    [
      at(0, 12),
      at(16, 62),
      at(48, 100),
      at(52, 160),
      at(28, 204),
      at(0, 212),
      at(-30, 204),
      at(-54, 158),
      at(-40, 116),
      at(-26, 128),
      at(-20, 70),
    ],
    {
      fill: "#ff7a2f",
      dark: "#e2491f",
      seed,
      w: 8,
      inside: () => {
        x.fillStyle = "#ffd257";
        trace(
          x,
          closed([
            at(4, 92),
            at(26, 140),
            at(24, 190),
            at(0, 210),
            at(-24, 188),
            at(-20, 150),
          ]),
        );
        x.fill();
      },
    },
  );
};

const domePoints = (
  cx: number,
  lip: number,
  half: number,
  high: number,
  sag: number,
  lean: number,
): P[] => [
  [cx - half, lip - 10 + sag],
  [cx - half * 1.03 + lean * 0.3, lip - high * 0.42],
  [cx - half * 0.66 + lean * 0.8, lip - high * 0.88],
  [cx + lean, lip - high],
  [cx + half * 0.66 + lean * 0.9, lip - high * 0.88],
  [cx + half * 1.03 + lean * 0.4, lip - high * 0.42],
  [cx + half, lip - 10 + sag],
  [cx + half * 0.55, lip + 9 + sag],
  [cx, lip + 15 + sag * 0.6],
  [cx - half * 0.55, lip + 9 + sag],
];
/** Dough risen in the bowl: a dome over the mouth, sagging over the rim once it is big enough. */
export const dome = (
  x: Ctx,
  cx: number,
  lip: number,
  half: number,
  high: number,
  sag = 0,
  seed = 23,
) =>
  solid(x, domePoints(cx, lip, half, high, sag, 0), {
    fill: DOUGH,
    dark: DOUGH_DARK,
    seed,
    w: 8,
    shade: [-0.06, -0.08],
    inside: () =>
      line(
        x,
        [
          [cx - half * 0.62, lip - high * 0.5],
          [cx - half * 0.42, lip - high * 0.76],
          [cx - half * 0.1, lip - high * 0.88],
        ],
        9,
        6,
        WHITE,
        { from: 0.1, to: 0.05 },
      ),
  });

/** One piece of a lump of dough: its outline, and either the part in shade or how far the light part is moved. */
export type Piece = { all: P[]; shade?: P[]; lit?: P };
/** The same dome as a piece, leaning over as it is pulled. turn tips it about a point with the bowl. */
export const domePiece = (
  cx: number,
  lip: number,
  half: number,
  high: number,
  sag: number,
  lean: number,
  turn = 0,
  about: P = [cx, lip],
): Piece => {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return {
    all: closed(domePoints(cx, lip, half, high, sag, lean)).map(
      ([px, py]): P => [
        about[0] + (px - about[0]) * c - (py - about[1]) * s,
        about[1] + (px - about[0]) * s + (py - about[1]) * c,
      ],
    ),
    lit: [-0.12 * half, -0.08 * high],
  };
};

/** Dough pulled out long: a line down its middle and how thick it is along the way, 0..1. */
export const strandPiece = (
  middle: P[],
  half: (t: number) => number,
): Piece => {
  const top: P[] = [],
    under: P[] = [],
    shade: P[] = [],
    last = middle.length - 1,
    // the side that is lower over the whole length takes the shade, and keeps it round every bend
    s = middle[last][0] >= middle[0][0] ? 1 : -1;
  middle.forEach((p, i) => {
    const a = middle[Math.max(0, i - 1)],
      b = middle[Math.min(last, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      nx = -(b[1] - a[1]) / l,
      ny = (b[0] - a[0]) / l,
      h = half(i / last);
    top.push([p[0] - nx * h * s, p[1] - ny * h * s]);
    under.push([p[0] + nx * h * s, p[1] + ny * h * s]);
    shade.push([p[0] + nx * h * s * 0.45, p[1] + ny * h * s * 0.45]);
  });
  // both ends are round
  const cap = (at: number, from: P): P[] => {
    const c = middle[at],
      o = middle[at ? at - 1 : 1],
      l = Math.hypot(c[0] - o[0], c[1] - o[1]) || 1,
      out: P = [(c[0] - o[0]) / l, (c[1] - o[1]) / l],
      r = Math.hypot(from[0] - c[0], from[1] - c[1]),
      u: P = [(from[0] - c[0]) / (r || 1), (from[1] - c[1]) / (r || 1)];
    return Array.from({ length: 7 }, (_, k): P => {
      const a = (Math.PI * (k + 1)) / 8;
      return [
        c[0] + r * (Math.cos(a) * u[0] + Math.sin(a) * out[0]),
        c[1] + r * (Math.cos(a) * u[1] + Math.sin(a) * out[1]),
      ];
    });
  };
  const tip = cap(last, top[last]),
    heel = cap(0, under[0]);
  return {
    all: [...top, ...tip, ...[...under].reverse(), ...heel],
    shade: [...shade, ...[...under].reverse()],
  };
};

const within = (poly: P[], [px, py]: P) => {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i],
      [bx, by] = poly[j];
    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax)
      on = !on;
  }
  return on;
};
/**
 * A lump of dough made of pieces that run into one another: one line goes round the lot.
 * Drawn fresh each frame, so n keeps the line alive.
 */
export const mass = (x: Ctx, pieces: Piece[], n: number, seed = 3) => {
  for (const { all, shade, lit } of pieces) {
    x.save();
    trace(x, all);
    x.fillStyle = lit ? DOUGH_DARK : DOUGH;
    x.fill();
    x.clip();
    if (lit) {
      x.translate(...lit);
      trace(x, all);
      x.fillStyle = DOUGH;
      x.fill();
    } else if (shade) {
      trace(x, shade);
      x.fillStyle = DOUGH_DARK;
      x.fill();
    }
    x.restore();
  }
  x.fillStyle = INK;
  pieces.forEach(({ all }, i) => {
    const others = pieces.filter((_, k) => k !== i),
      ring = [...all, all[0]];
    let run: P[] = [];
    const ink = () => {
      if (run.length > 2)
        brush(x, run, 8, seed + i * 7 + (n % 3), {
          from: 0.5,
          to: 0.5,
          rough: 0.16,
          side: 0.6,
        });
      run = [];
    };
    for (const p of ring)
      if (others.some((o) => within(o.all, p))) ink();
      else run.push(p);
    ink();
  });
};
/** A single strand of dough. */
export const strand = (
  x: Ctx,
  middle: P[],
  half: (t: number) => number,
  n: number,
  seed = 3,
) => mass(x, [strandPiece(middle, half)], n, seed);
