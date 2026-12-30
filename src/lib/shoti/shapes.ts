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
/** A baked loaf in a 500 by 190 box. Either end can be bitten off. */
export const loaf = (x: Ctx, bite: boolean, biteLeft = false) => {
  const pts = shotiShape(250, 95, 226, 68);
  if (bite)
    pts.splice(5, 3, [408, 62], [388, 78], [402, 94], [380, 108], [392, 126]);
  if (biteLeft) {
    pts.splice(pts.length - 1, 1, [112, 136], [124, 120], [104, 106]);
    pts.splice(0, 2, [122, 90], [106, 74], [118, 58]);
  }
  solid(x, pts, {
    fill: CRUST,
    dark: CRUST_DARK,
    seed: 31,
    w: 10,
    inside: () => {
      const r = rng(9);
      r();
      for (let i = 0; i < 70; i++) {
        x.fillStyle = i % 3 ? "#d98526" : "#f8c56a";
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
    { fill: "#7d3f12", dark: "#5e2d0e", seed: 8, w: 6 },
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
