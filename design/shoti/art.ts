/** Draws the pictures for /motion/shoti with the same brush as the character. Runs in a browser, see art.mjs. */
import { brush, rng, type P } from "../../src/lib/sack/draw";
import {
  CLAY,
  CLAY_DARK,
  closed,
  CRUST,
  CRUST_DARK,
  flame,
  INK,
  line,
  loaf,
  rawLoaf,
  solid,
  trace,
  WHITE,
  type Ctx,
} from "../../src/lib/shoti/shapes";

const FLOUR_SHADE = "#cfe0ea";
/** where flour lies on top of each letter: from, to (across its width) and how high */
const HEAPS: [number, number, number][][] = [
  [
    [0.3, 0.74, 34],
    [0.02, 0.22, 16],
  ],
  [
    [0.04, 0.52, 30],
    [0.6, 0.97, 22],
  ],
  [
    [0.06, 0.4, 24],
    [0.5, 0.96, 34],
  ],
  [[0.1, 0.9, 30]],
];
const letter =
  (ch: string, seed: number, floured = false) =>
  (x: Ctx, w: number, h: number) => {
    const glyph = (c: Ctx, face: boolean) => {
      c.font = "900 330px Georgian";
      c.textAlign = "center";
      c.lineJoin = "round";
      c.fillStyle = c.strokeStyle = INK;
      c.save();
      c.translate(w / 2 + 9, h * 0.72 + 9);
      c.rotate(((seed % 3) - 1) * 0.02);
      c.lineWidth = 16;
      if (!face) {
        c.strokeText(ch, 0, 0);
        c.fillText(ch, 0, 0);
      }
      c.translate(-9, -9);
      if (!face) c.strokeText(ch, 0, 0);
      c.fillStyle = WHITE;
      c.fillText(ch, 0, 0);
      c.restore();
    };
    glyph(x, false);
    if (!floured) return;
    // the face of the letter alone, to find its top and to keep the dust on it
    const mask = document.createElement("canvas");
    mask.width = w;
    mask.height = h;
    const m = mask.getContext("2d")!;
    glyph(m, true);
    const px = m.getImageData(0, 0, w, h).data,
      solidAt = (cx: number, cy: number) =>
        px[(Math.round(cy) * w + Math.round(cx)) * 4 + 3] > 128,
      top = (cx: number) => {
        for (let y = 0; y < h; y++) if (solidAt(cx, y)) return y;
        return h;
      };
    let left = w,
      right = 0;
    for (let cx = 0; cx < w; cx++)
      if (top(cx) < h) {
        left = Math.min(left, cx);
        right = cx;
      }
    const r = rng(seed * 7 + 2);
    r();
    // dust on the face
    x.fillStyle = FLOUR_SHADE;
    for (let i = 0; i < 70; i++) {
      const cx = left + r() * (right - left),
        cy = top(cx) + 6 + r() * r() * 220,
        big = i < 7 ? 7 + r() * 9 : 1.5 + r() * 4,
        wide = big * (1 + r());
      if (
        ![-1, 0, 1].every((k) => solidAt(cx + k * (wide + 3), cy)) ||
        ![-1, 1].every((k) => solidAt(cx, cy + k * (big + 3)))
      )
        continue;
      x.beginPath();
      x.ellipse(cx, cy, wide, big, 0, 0, 7);
      x.fill();
    }
    // and loose flour on the dark edge
    x.fillStyle = WHITE;
    for (let i = 0; i < 40; i++) {
      const cx = left - 6 + r() * (right - left + 24),
        cy = top(Math.min(right, Math.max(left, cx))) - 8 + r() * 250,
        big = 1.2 + r() * 3;
      x.beginPath();
      x.ellipse(cx, cy, big * 1.4, big, r() * 3, 0, 7);
      x.fill();
    }
    HEAPS[seed - 1].forEach(([a, b, high], i) => {
      const x0 = left + a * (right - left),
        x1 = left + b * (right - left),
        over: P[] = [],
        under: P[] = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8,
          cx = x0 + (x1 - x0) * t,
          y = top(cx);
        if (k % 2 === 0) under.push([cx, y + 5]);
        if (k > 0 && k < 8)
          over.push([
            cx,
            // never past the edge of the picture, the line around it needs room too
            Math.max(
              9 + 3 * Math.abs(k - 4),
              y - high * Math.sin(Math.PI * t) ** 0.7 * (0.8 + 0.4 * r()) - 3,
            ),
          ]);
      }
      solid(x, [...over, ...under.reverse()], {
        fill: WHITE,
        dark: FLOUR_SHADE,
        seed: seed * 10 + i,
        w: 7,
      });
    });
  };
const BOWL_BODY: P[] = [
  [506, 130],
  [430, 214],
  [350, 246],
  [280, 250],
  [210, 246],
  [130, 214],
  [54, 130],
];
/** the white bands painted round the bowl; the other way up when it is turned over */
const bands = (x: Ctx, flip: (p: P) => P) => {
  line(
    x,
    (
      [
        [40, 112],
        [160, 134],
        [280, 140],
        [400, 134],
        [520, 112],
      ] as P[]
    ).map(flip),
    15,
    21,
    WHITE,
    { from: 0.8, to: 0.8 },
  );
  for (let i = 0; i < 9; i++)
    line(
      x,
      (
        [
          [96 + i * 46, 158 + Math.sin((i / 8) * 3.14) * 8],
          [106 + i * 46, 176 + Math.sin((i / 8) * 3.14) * 8],
        ] as P[]
      ).map(flip),
      12,
      40 + i,
      WHITE,
      { from: 0.8, to: 0.6 },
    );
};

export const ART: Record<
  string,
  [number, number, (x: Ctx, w: number, h: number) => void]
> = {
  "letter-1": [360, 400, letter("შ", 1)],
  "letter-2": [360, 400, letter("ო", 2)],
  "letter-3": [360, 400, letter("თ", 3)],
  "letter-4": [360, 400, letter("ი", 4)],
  "letter-1-floured": [360, 400, letter("შ", 1, true)],
  "letter-2-floured": [360, 400, letter("ო", 2, true)],
  "letter-3-floured": [360, 400, letter("თ", 3, true)],
  "letter-4-floured": [360, 400, letter("ი", 4, true)],
  // the bowl comes in two layers, so that things can go into it
  "bowl-back": [
    560,
    270,
    (x) =>
      solid(
        x,
        [
          [24, 42],
          [140, 22],
          [280, 16],
          [420, 22],
          [536, 42],
          [420, 62],
          [280, 68],
          [140, 62],
        ],
        { fill: "#7a3218", seed: 13, w: 9 },
      ),
  ],
  "bowl-front": [
    560,
    270,
    (x) =>
      solid(
        x,
        [[24, 42], [140, 62], [280, 68], [420, 62], [536, 42], ...BOWL_BODY],
        {
          fill: CLAY,
          dark: CLAY_DARK,
          seed: 3,
          w: 11,
          inside: () => bands(x, (p) => p),
        },
      ),
  ],
  "bowl-down": [
    560,
    270,
    (x) => {
      const flip = ([px, py]: P): P => [px, 268 - py];
      solid(
        x,
        (
          [
            [24, 30],
            [140, 16],
            [280, 12],
            [420, 16],
            [536, 30],
            ...BOWL_BODY,
          ] as P[]
        ).map(flip),
        {
          fill: CLAY,
          dark: CLAY_DARK,
          seed: 3,
          w: 11,
          inside: () => bands(x, flip),
        },
      );
      line(
        x,
        [
          [214, 34],
          [280, 40],
          [346, 34],
        ],
        7,
        19,
      );
    },
  ],
  pile: [
    440,
    170,
    (x) =>
      solid(
        x,
        [
          [14, 146],
          [70, 112],
          [120, 76],
          [172, 42],
          [222, 18],
          [262, 34],
          [306, 70],
          [360, 104],
          [426, 146],
          [320, 158],
          [220, 161],
          [110, 158],
        ],
        {
          fill: WHITE,
          dark: "#cfe0ea",
          seed: 17,
          inside: () => {
            line(
              x,
              [
                [132, 104],
                [160, 82],
                [184, 70],
              ],
              5,
              2,
            );
            line(
              x,
              [
                [268, 88],
                [292, 104],
                [318, 116],
              ],
              5,
              7,
            );
          },
        },
      ),
  ],
  "raw-loaf": [500, 190, (x) => rawLoaf(x)],
  oven: [
    1120,
    600,
    (x) => {
      solid(
        x,
        [
          [60, 640],
          [40, 420],
          [90, 220],
          [220, 70],
          [360, 28],
          [560, 18],
          [760, 28],
          [900, 70],
          [1030, 220],
          [1080, 420],
          [1060, 640],
          [560, 680],
        ],
        {
          fill: CLAY,
          dark: CLAY_DARK,
          seed: 41,
          w: 14,
          shade: [-0.03, -0.02],
          inside: () => {
            const r = rng(5);
            r();
            for (let i = 0; i < 26; i++) {
              const a = 3.3 + (i / 25) * 2.85,
                px = 560 + Math.cos(a) * 482,
                py = 560 + Math.sin(a) * 482 * (0.95 + r() * 0.06);
              line(
                x,
                [
                  [px, py],
                  [px + 12 + r() * 16, py + 6 + r() * 8],
                ],
                7,
                60 + i,
                CLAY_DARK,
                { from: 0.3 },
              );
            }
          },
        },
      );
      solid(
        x,
        [
          [150, 640],
          [134, 430],
          [190, 260],
          [300, 140],
          [420, 96],
          [560, 86],
          [700, 96],
          [820, 140],
          [930, 260],
          [986, 430],
          [970, 640],
          [560, 690],
        ],
        {
          fill: "#4a1d1c",
          seed: 43,
          w: 11,
          inside: () => {
            for (const [k, c] of [
              [1, "#6b2519"],
              [0.76, "#97351a"],
              [0.5, "#c9501d"],
            ] as const) {
              x.fillStyle = c;
              trace(
                x,
                closed([
                  [560 - 380 * k, 660],
                  [560 - 320 * k, 600 - 200 * k],
                  [560 - 120 * k, 600 - 320 * k],
                  [560 + 140 * k, 600 - 330 * k],
                  [560 + 330 * k, 600 - 190 * k],
                  [560 + 390 * k, 660],
                ]),
              );
              x.fill();
            }
          },
        },
      );
    },
  ],
  "flame-1": [140, 226, (x) => flame(x, 1)],
  "flame-2": [140, 226, (x) => flame(x, 2)],
  "loaf-half": [500, 190, (x) => loaf(x, false, false, true)],
  loaf: [500, 190, (x) => loaf(x, false)],
  "loaf-bitten": [500, 190, (x) => loaf(x, true)],
  "loaf-ends": [500, 190, (x) => loaf(x, true, true)],
  crumb: [
    34,
    30,
    (x) =>
      solid(
        x,
        [
          [6, 16],
          [13, 6],
          [25, 7],
          [28, 18],
          [18, 25],
          [9, 23],
        ],
        { fill: CRUST, dark: CRUST_DARK, seed: 6, w: 2.6 },
      ),
  ],
  ground: [
    2600,
    40,
    (x) => {
      const l: P[] = [];
      for (let i = 0; i <= 2600; i += 14) l.push([i, 20]);
      x.fillStyle = INK;
      brush(x, l, 12, 71, { from: 1, to: 1, drift: 2 });
    },
  ],
};

Object.assign(window, {
  names: Object.keys(ART),
  draw: async (name: string) => {
    await document.fonts.load("900 100px Georgian", "შოთი");
    const [w, h, f] = ART[name],
      c = document.createElement("canvas");
    c.width = w * 2;
    c.height = h * 2;
    const x = c.getContext("2d")!;
    x.scale(2, 2);
    f(x, w, h);
    return c.toDataURL("image/webp", 0.9);
  },
});
