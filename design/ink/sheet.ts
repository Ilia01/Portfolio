/** The furniture around the sheet: what the paper hangs from, what the picture hangs from, the pencil, the clapper.
 *    motion-worker/node_modules/.bin/esbuild design/ink/sheet.ts --bundle --platform=node --outfile=ink.cjs && node ink.cjs src/app/motion/ink */
import { curve, rng, type P } from "../../src/lib/sack/draw";
import { across, down, edge, parts, save, strip, type Part } from "./pen";

const dir = process.argv[2];
const INK = "#12281c",
  SLIP = "#fdfefc",
  SHADE = "#a9cbb0",
  SHEET = "#eff6ed",
  RED = "#cf2a1c",
  PINK = "#e4614f",
  WOOD = "#f3dfb8";

// a roller with paper on it. It turns, so the marks on it go round in four drawings
const roller =
  (h: number, paper: string, seed: number) =>
  (i: number): Part[] => {
    const r = rng(seed);
    r();
    const marks: Part[] = Array.from({ length: 9 }, (_, k) => {
      const x = 30 + k * 86 + r() * 40,
        y = (((r() + i / 4) % 1) * 0.72 + 0.14) * h;
      return {
        line: across(x, x + 50 + r() * 90, y, 9),
        width: 1.6 + r(),
        seed: seed + k + i * 13,
        ink: SHADE,
        opt: { from: 0.2, to: 0.1, rough: 0.4 },
      };
    });
    return [
      {
        fill: paper,
        pts: [
          [0, 2],
          [800, 2],
          [800, h - 2],
          [0, h - 2],
        ],
      },
      {
        fill: SHADE,
        pts: [
          ...edge([0, h * 0.7], [800, h * 0.72], seed + i, 1.4, 14),
          [800, h - 2],
          [0, h - 2],
        ],
      },
      ...marks,
      { line: across(-20, 830, 3, 16), width: 3, seed: seed + 2, ink: INK },
      { line: across(-20, 830, h - 3, 16), width: 4, seed: seed + 3, ink: INK },
    ];
  };
save(dir, "roller", 800, 30 * 4, strip(4, 30, roller(30, SHEET, 4)), true);
save(
  dir,
  "screen-roller",
  800,
  20 * 4,
  strip(4, 20, roller(20, SLIP, 31)),
  true,
);

// the wooden end of a roller, with the pin it turns on
const knob = (h: number, seed: number): Part[] => [
  {
    fill: INK,
    pts: [
      [0, h / 2 - 3.4],
      [9, h / 2 - 3],
      [9, h / 2 + 3],
      [0, h / 2 + 3.4],
    ],
  },
  {
    fill: WOOD,
    pts: [
      [7, 3],
      [17, 2],
      [18, h - 2],
      [8, h - 3],
    ],
  },
  { line: down(7.5, 2, h - 1, 5), width: 2.6, seed, ink: INK },
  { line: down(17.5, 1, h, 5), width: 3, seed: seed + 1, ink: INK },
  { line: across(6, 20, 2.4, 4), width: 2.4, seed: seed + 2, ink: INK },
  { line: across(6, 20, h - 2.4, 4), width: 3, seed: seed + 3, ink: INK },
];
save(dir, "knob", 20, 34, parts(knob(34, 7)));

// the bar along the bottom of the screen, and the ring to pull it by
save(
  dir,
  "bar",
  800,
  14,
  parts([
    {
      line: across(-10, 815, 7, 16),
      width: 11,
      seed: 21,
      ink: INK,
      opt: { drift: 0.5 },
    },
    {
      line: across(40, 520, 4.6, 14),
      width: 1.8,
      seed: 25,
      ink: SHADE,
      opt: { from: 0.1, to: 0.1, rough: 0.5 },
    },
  ]),
  true,
);
const loop = (cx: number, cy: number, rx: number, ry: number): P[] =>
  Array.from({ length: 17 }, (_, i) => [
    cx + Math.cos((i / 16) * 6.3 - 1.4) * rx,
    cy + Math.sin((i / 16) * 6.3 - 1.4) * ry,
  ]);
save(
  dir,
  "pull-ring",
  22,
  26,
  parts([{ line: loop(11, 13, 7, 9), width: 3.6, seed: 5, ink: INK }]),
);
save(
  dir,
  "cord",
  8,
  400,
  parts([
    {
      line: down(4, -20, 420, 18),
      width: 2.6,
      seed: 9,
      ink: INK,
      opt: { drift: 0.7 },
    },
  ]),
);

// a red pencil lying flat, its point to the right. Four sides go past as it rolls
const L = 210,
  H = 22;
save(
  dir,
  "pencil",
  L,
  H * 4,
  strip(4, H, (i) => {
    const y = [7, 9.5, 12, 14.5][i],
      s = 40 + i * 9;
    return [
      {
        fill: RED,
        pts: [
          [0, 3],
          [176, 3],
          [176, 19],
          [0, 19],
        ],
      },
      {
        fill: PINK,
        pts: [
          [0, y - 2.6],
          [176, y - 2.6],
          [176, y],
          [0, y],
        ],
      },
      {
        fill: WOOD,
        pts: [
          [176, 3],
          [180, 7],
          [176, 11],
          [180, 15],
          [176, 19],
          [201, 12.5],
          [201, 9.5],
        ],
      },
      {
        fill: RED,
        pts: [
          [196, 8],
          [209, 11],
          [196, 14],
        ],
      },
      { line: across(-8, 182, 3, 9.5), width: 2.4, seed: s, ink: INK },
      { line: across(-8, 182, 19, 9.5), width: 3.2, seed: s + 1, ink: INK },
      { line: across(-8, 182, y, 9.5), width: 1.2, seed: s + 2, ink: INK },
      {
        line: [
          [176, 3],
          [186, 5.4],
          [197, 8.4],
          [208, 11],
        ],
        width: 2.2,
        seed: s + 3,
        ink: INK,
      },
      {
        line: [
          [176, 19],
          [186, 16.6],
          [197, 13.6],
          [208, 11],
        ],
        width: 2.8,
        seed: s + 4,
        ink: INK,
      },
      {
        line: curve(
          [
            [176, 3],
            [179, 7],
            [176, 11],
            [179, 15],
            [176, 19],
          ],
          4,
        ),
        width: 1.6,
        seed: s + 5,
        ink: INK,
      },
    ];
  }),
);

// paper tabs, clipped to the roller. The one that's picked is inked over
const tab = (paper: string, line: string, s: number): Part[] => [
  {
    fill: paper,
    pts: [
      [4, 0],
      ...edge([156, 0], [156, 78], s, 0.8),
      ...edge([156, 78], [146, 87], s + 1, 0.4),
      ...edge([146, 87], [14, 87], s + 2, 0.8),
      ...edge([14, 87], [4, 78], s + 3, 0.4),
      [4, 78],
    ],
  },
  { line: down(4, -6, 78, 7), width: 2.2, seed: s + 4, ink: line },
  {
    line: [
      [156, 76],
      [152, 82],
      [146, 87],
    ],
    width: 2.8,
    seed: s + 5,
    ink: line,
  },
  {
    line: [
      [4, 76],
      [8, 82],
      [14, 87],
    ],
    width: 2.4,
    seed: s + 6,
    ink: line,
  },
  { line: across(12, 150, 87, 9), width: 2.8, seed: s + 7, ink: line },
  { line: down(156, -6, 78, 7), width: 2.6, seed: s + 8, ink: line },
];
for (const [i, s] of [3, 60, 140].entries())
  save(dir, `tab-${i + 1}`, 160, 90, parts(tab(SHEET, INK, s)), true);
save(dir, "tab-on", 160, 90, parts(tab(INK, INK, 220)), true);

// where the paper ends: torn off, and it curls a little
{
  const r = rng(91);
  r();
  const torn: P[] = [];
  for (let x = -10; x <= 1210; x += 12)
    torn.push([x, 12 + 7 * Math.sin((x / 1200) * 6.283 * 2) + (r() - 0.5) * 7]);
  save(
    dir,
    "torn-end",
    1200,
    34,
    parts([
      { fill: SHEET, pts: [[-10, 0], [1210, 0], ...torn.slice().reverse()] },
      { line: torn, width: 3, seed: 6, ink: INK, opt: { drift: 0.2 } },
      {
        line: torn.map(([x, y]): P => [x, y + 6]),
        width: 2,
        seed: 12,
        ink: SHADE,
        opt: { drift: 0.4, rough: 0.5 },
      },
    ]),
  );
}

// the clapper: black and white, leaning
const clap = (lean: number, seed: number): Part[] => {
  const h = 30;
  const bars: Part[] = [];
  for (let i = -1; i < 15; i++) {
    const x = i * 60;
    bars.push({
      fill: INK,
      pts: [
        [x + lean, 3],
        [x + 30 + lean, 3],
        [x + 30, h - 3],
        [x, h - 3],
      ],
    });
  }
  return [
    {
      fill: SLIP,
      pts: [
        [-10, 3],
        [850, 3],
        [850, h - 3],
        [-10, h - 3],
      ],
    },
    ...bars,
    {
      line: across(-20, 870, 3, 14),
      width: 3,
      seed,
      ink: INK,
      opt: { drift: 0.4 },
    },
    {
      line: across(-20, 870, h - 3, 14),
      width: 3.6,
      seed: seed + 1,
      ink: INK,
      opt: { drift: 0.4 },
    },
  ];
};
save(dir, "clap-up", 840, 30, parts(clap(20, 5)));
save(dir, "clap-down", 840, 30, parts(clap(-20, 15)));

// the crank on the bench: a plate with two screws, and the arm that turns on it
const ring = (cx: number, cy: number, rad: number, n = 22): P[] =>
  Array.from({ length: n + 2 }, (_, i) => [
    cx + Math.cos((i / n) * 6.283) * rad,
    cy + Math.sin((i / n) * 6.283) * rad,
  ]);
save(
  dir,
  "crank-plate",
  60,
  60,
  parts([
    { fill: SLIP, pts: ring(30, 30, 17) },
    { line: ring(30, 30, 17), width: 3.4, seed: 4, ink: INK },
    {
      line: [
        [22, 37],
        [27, 41],
        [35, 41],
      ],
      width: 3,
      seed: 7,
      ink: SHADE,
      opt: { from: 0.2, to: 0.2 },
    },
    { line: ring(30, 30, 4, 10), width: 3, seed: 5, ink: INK },
  ]),
);
save(
  dir,
  "crank-arm",
  60,
  60,
  parts([
    {
      line: [
        [30, 30],
        [41, 24],
        [53, 17],
      ],
      width: 6.4,
      seed: 8,
      ink: INK,
    },
    { fill: RED, pts: ring(53, 17, 5.4, 14) },
    { line: ring(53, 17, 5.4, 14), width: 2.4, seed: 9, ink: INK },
  ]),
);

// two nails, for whatever is pinned to the wall
save(
  dir,
  "nail",
  24,
  30,
  parts([
    {
      line: [
        [13, 14],
        [12, 21],
        [11, 27],
      ],
      width: 3,
      seed: 3,
      ink: SHADE,
    },
    { fill: INK, pts: ring(12, 9, 7, 14) },
    {
      line: [
        [8, 7],
        [11, 5],
        [14, 5],
      ],
      width: 2,
      seed: 5,
      ink: SLIP,
    },
  ]),
);
// a big sheet of paper: a torn top edge, a corner that comes away from the wall
{
  const r = rng(17);
  r();
  const w = 600,
    h = 400,
    top: P[] = [];
  for (let x = 8; x <= w - 8; x += 14) top.push([x, 9 + (r() - 0.5) * 5]);
  save(
    dir,
    "poster",
    w,
    h,
    parts([
      {
        fill: SHEET,
        pts: [
          ...top,
          [w - 8, 9],
          [w - 8, h - 46],
          [w - 46, h - 8],
          [8, h - 8],
          [8, 9],
        ],
      },
      {
        fill: SHADE,
        pts: [
          [w - 8, h - 46],
          [w - 30, h - 36],
          [w - 40, h - 26],
          [w - 46, h - 8],
        ],
      },
      { line: top, width: 2.4, seed: 4, ink: INK, opt: { drift: 0.2 } },
      { line: down(8, 6, h - 4, 11), width: 3, seed: 9, ink: INK },
      { line: down(w - 8, 6, h - 44, 11), width: 3.6, seed: 14, ink: INK },
      { line: across(4, w - 44, h - 8, 11), width: 4, seed: 18, ink: INK },
      {
        line: curve(
          [
            [w - 8, h - 46],
            [w - 30, h - 36],
            [w - 40, h - 26],
            [w - 46, h - 8],
          ],
          5,
        ),
        width: 3,
        seed: 21,
        ink: INK,
      },
      {
        line: [
          [w - 8, h - 46],
          [w - 26, h - 26],
          [w - 46, h - 8],
        ],
        width: 2.6,
        seed: 23,
        ink: INK,
      },
    ]),
    true,
  );
}

// the ruled paper of the front page (paper() in lib/sack/page.ts), six rows of it
save(
  dir,
  "ruled",
  1600,
  384,
  parts(
    Array.from({ length: 6 }, (_, i) => ({
      line: across(-20, 1620, 40 + i * 64, 820),
      width: i ? 1.7 : 3.4,
      seed: 60 + i,
      ink: "#a9c9b0",
      opt: { drift: 0.6 },
    })),
  ),
);
