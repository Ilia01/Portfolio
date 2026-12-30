/** Draws the pictures for /motion/shoti with the same brush as the character. Runs in a browser, see art.mjs. */
import { brush, rng, type P } from "../../src/lib/sack/draw";
import {
  CLAY,
  CLAY_DARK,
  closed,
  CRUST,
  CRUST_DARK,
  INK,
  line,
  loaf,
  rawLoaf,
  solid,
  trace,
  WHITE,
  type Ctx,
} from "../../src/lib/shoti/shapes";

const letter = (ch: string, seed: number) => (x: Ctx, w: number, h: number) => {
  x.font = "900 330px Georgian";
  x.textAlign = "center";
  x.lineJoin = "round";
  x.fillStyle = x.strokeStyle = INK;
  x.save();
  x.translate(w / 2 + 9, h * 0.72 + 9);
  x.rotate(((seed % 3) - 1) * 0.02);
  x.lineWidth = 16;
  x.strokeText(ch, 0, 0);
  x.fillText(ch, 0, 0);
  x.translate(-9, -9);
  x.strokeText(ch, 0, 0);
  x.fillStyle = WHITE;
  x.fillText(ch, 0, 0);
  x.restore();
};
const fire = (seed: number) => (x: Ctx) => {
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

export const ART: Record<
  string,
  [number, number, (x: Ctx, w: number, h: number) => void]
> = {
  "letter-1": [360, 400, letter("შ", 1)],
  "letter-2": [360, 400, letter("ო", 2)],
  "letter-3": [360, 400, letter("თ", 3)],
  "letter-4": [360, 400, letter("ი", 4)],
  bowl: [
    560,
    270,
    (x) => {
      solid(
        x,
        [
          [24, 40],
          [140, 26],
          [280, 22],
          [420, 26],
          [536, 40],
          [506, 130],
          [430, 214],
          [350, 246],
          [280, 250],
          [210, 246],
          [130, 214],
          [54, 130],
        ],
        {
          fill: CLAY,
          dark: CLAY_DARK,
          seed: 3,
          w: 11,
          inside: () => {
            line(
              x,
              [
                [40, 112],
                [160, 134],
                [280, 140],
                [400, 134],
                [520, 112],
              ],
              15,
              21,
              WHITE,
              { from: 0.8, to: 0.8 },
            );
            for (let i = 0; i < 9; i++)
              line(
                x,
                [
                  [96 + i * 46, 158 + Math.sin((i / 8) * 3.14) * 8],
                  [106 + i * 46, 176 + Math.sin((i / 8) * 3.14) * 8],
                ],
                12,
                40 + i,
                WHITE,
                { from: 0.8, to: 0.6 },
              );
          },
        },
      );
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
  "flame-1": [140, 226, fire(1)],
  "flame-2": [140, 226, fire(2)],
  loaf: [500, 190, (x) => loaf(x, false)],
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
