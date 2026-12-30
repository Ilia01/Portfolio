/** Generates the page's border and rule SVGs with the same brush as the character.
 *  The small things (buttons, fields, ticks) go into kit.css as variables, three drawings of each,
 *  so a line can be redrawn while someone touches it.
 *    motion-worker/node_modules/.bin/esbuild design/ink/make.ts --bundle --platform=node --outfile=ink.cjs && node ink.cjs src/app/motion/ink */
import { writeFileSync } from "node:fs";
import { brush, curve, rng, wobble, type P } from "../../src/lib/sack/draw";

type Stroke = {
  line: P[];
  width: number;
  seed: number;
  ink: string;
  opt?: Parameters<typeof brush>[4];
};
type Fill = { fill: string; pts: P[] };
const path = ({ line, width, seed, ink, opt }: Stroke) => {
  let d = "";
  const n = (v: number) => +v.toFixed(1);
  const pen = {
    beginPath() {},
    moveTo: (x: number, y: number) => (d += `M${n(x)} ${n(y)}`),
    lineTo: (x: number, y: number) => (d += `L${n(x)} ${n(y)}`),
    closePath: () => (d += "Z"),
    fill() {},
  };
  brush(pen as unknown as CanvasRenderingContext2D, line, width, seed, {
    from: 1,
    to: 1,
    ...opt,
  });
  return `<path fill="${ink}" d="${d}"/>`;
};
const across = (x0: number, x1: number, y: number, step = 14): P[] => {
  const l: P[] = [];
  for (let x = x0; x <= x1; x += step) l.push([x, y]);
  return l;
};
const down = (x: number, y0: number, y1: number, step = 14): P[] => {
  const l: P[] = [];
  for (let y = y0; y <= y1; y += step) l.push([x, y]);
  return l;
};
const area = ({ fill, pts }: Fill) =>
  `<path fill="${fill}" d="M${pts.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join("L")}Z"/>`;
const save = (name: string, w: number, h: number, strokes: Stroke[]) =>
  writeFileSync(
    `${process.argv[2]}/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${strokes.map(path).join("")}</svg>\n`,
  );

const INK = "#12281c",
  RULE = "#a9c9b0",
  HEAVY = "#5d8c70";
// four strokes that cross a little at the corners. Used as a border, cut into nine
save("frame", 420, 240, [
  {
    line: across(3, 417, 8),
    width: 4,
    seed: 3,
    ink: INK,
    opt: { from: 0.5, to: 0.4 },
  },
  {
    line: across(5, 415, 231),
    width: 5,
    seed: 8,
    ink: INK,
    opt: { from: 0.4, to: 0.5 },
  },
  {
    line: down(8, 4, 236),
    width: 4,
    seed: 5,
    ink: INK,
    opt: { from: 0.4, to: 0.5 },
  },
  {
    line: down(411, 3, 237),
    width: 5,
    seed: 9,
    ink: INK,
    opt: { from: 0.5, to: 0.4 },
  },
]);
save("across", 1600, 8, [
  { line: across(-30, 1640, 4, 20), width: 3.4, seed: 12, ink: INK },
]);
save("down", 8, 1200, [
  { line: down(4, -30, 1240, 20), width: 3.2, seed: 21, ink: INK },
]);
// one row to a frame, a heavier line every half second
save(
  "rows",
  1200,
  240,
  Array.from({ length: 12 }, (_, i) => ({
    line: across(-30, 1240, i * 20 + 2, 30),
    width: i ? 1.3 : 2.4,
    seed: 40 + i,
    ink: i ? RULE : HEAVY,
    opt: { drift: 0.5 },
  })),
);

/* the kit */
const SLIP = "#fdfefc",
  WASH = "#c6dcc8",
  RED = "#cf2a1c",
  LEAD = "#f3dfb8";
type Part = Stroke | Fill;
const vars: string[] = [];
const kit = (
  name: string,
  w: number,
  h: number,
  draw: (seed: number) => Part[],
  drawings = 3,
) => {
  for (let i = 0; i < drawings; i++) {
    const body = draw(i * 37 + 5)
      .map((p) => ("pts" in p ? area(p) : path(p)))
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`;
    vars.push(
      `--${name}${drawings > 1 ? `-${i + 1}` : ""}:url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}")`,
    );
  }
};
/** an edge that isn't quite straight, as points from a to b */
const edge = (a: P, b: P, seed: number, off: number, step = 9): P[] => {
  const n = Math.max(
      2,
      Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step),
    ),
    w = wobble(seed),
    slow = wobble(seed + 50),
    l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    nx = -(b[1] - a[1]) / l,
    ny = (b[0] - a[0]) / l;
  return Array.from({ length: n }, (_, i) => {
    const t = i / n,
      d = off * (0.45 * w(i * 1.3) + 0.8 * slow(i * 0.24));
    return [
      a[0] + (b[0] - a[0]) * t + nx * d,
      a[1] + (b[1] - a[1]) * t + ny * d,
    ];
  });
};
const quad = (c: P[], seed: number, off = 1.6) =>
  c.flatMap((p, i) => edge(p, c[(i + 1) % 4], seed + i * 11, off));

// a slab of ink, laid down with a wide brush. The dry end is on the right
const slab =
  (dry: boolean) =>
  (seed: number): Part[] => {
    const r = rng(seed + 900);
    r();
    const streaks: Part[] = Array.from({ length: 5 }, (_, i) => {
      const y = 11 + i * 9.5 + r() * 5,
        from = 190 + r() * 12;
      return {
        line: across(from, 206 + r() * 8, y, 5),
        width: 1.3 + r() * 1.3,
        seed: seed + 60 + i,
        ink: SLIP,
        opt: { from: 0.1, to: 0.7, drift: 0.4, rough: 0.5 },
      };
    });
    return [
      {
        fill: INK,
        pts: quad(
          [
            [4 + r() * 3, 5],
            [214 - r() * 3, 3 + r() * 3],
            [211 + r() * 5, 57],
            [5 + r() * 3, 56 + r() * 2],
          ],
          seed,
          2.2,
        ),
      },
      // the brush came off the paper a little late
      ...[14, 30, 45].map((y, i): Part => ({
        line: across(196, 212 + r() * 6, y + r() * 5, 4),
        width: 9,
        seed: seed + 90 + i,
        ink: INK,
        opt: { from: 1, to: 0.3, rough: 0.3 },
      })),
      ...(dry ? streaks : []),
    ];
  };
kit("slab", 220, 60, slab(true));
// for short words, where a streak would run through the last letter
kit("dab", 220, 60, slab(false));
// the same, scrubbed in lightly: what a choice looks like under the mouse
kit("wash", 220, 60, (seed) =>
  Array.from({ length: 5 }, (_, i) => ({
    line: across(6 + ((i * 7) % 9), 212 - ((i * 5) % 11), 9 + i * 10.5, 8),
    width: 12,
    seed: seed + i * 3,
    ink: WASH,
    opt: { from: 0.7, to: 0.4, drift: 1.4, rough: 0.35 },
  })),
);
const frame = (
  w: number,
  h: number,
  seed: number,
  width = 2.6,
  ink = INK,
  m = 5,
): Part[] => [
  {
    line: across(m - 3, w - m + 3, m, 9),
    width,
    seed,
    ink,
    opt: { from: 0.5, to: 0.4 },
  },
  {
    line: across(m - 2, w - m + 4, h - m, 9),
    width: width * 1.25,
    seed: seed + 5,
    ink,
    opt: { from: 0.4, to: 0.5 },
  },
  {
    line: down(m, m - 3, h - m + 2, 9),
    width,
    seed: seed + 9,
    ink,
    opt: { from: 0.4, to: 0.5 },
  },
  {
    line: down(w - m, m - 2, h - m + 3, 9),
    width: width * 1.2,
    seed: seed + 14,
    ink,
    opt: { from: 0.5, to: 0.4 },
  },
];
const inside = (w: number, h: number, seed: number, m = 5): P[] =>
  quad(
    [
      [m, m],
      [w - m, m],
      [w - m, h - m],
      [m, h - m],
    ],
    seed,
    0.6,
  );
// a slip of paper to write on
kit("slip", 160, 60, (s) => [
  { fill: SLIP, pts: inside(160, 60, s) },
  ...frame(160, 60, s),
]);
kit(
  "leaf",
  300,
  300,
  (s) => [{ fill: SLIP, pts: inside(300, 300, s) }, ...frame(300, 300, s, 3)],
  1,
);
kit("ring", 160, 60, (s) => frame(160, 60, s, 3.4, INK, 5));
kit("under", 200, 10, (s) => [
  {
    line: across(2, 199, 5, 7),
    width: 3,
    seed: s,
    ink: INK,
    opt: { from: 0.5, to: 0.25, drift: 1.3, rough: 0.25 },
  },
]);
kit("under-red", 200, 10, (s) => [
  {
    line: across(2, 199, 5, 7),
    width: 3,
    seed: s,
    ink: RED,
    opt: { from: 0.5, to: 0.25, drift: 1.3, rough: 0.25 },
  },
]);
kit("box", 28, 28, (s) => [
  { fill: SLIP, pts: inside(28, 28, s, 4) },
  ...frame(28, 28, s, 2.6, INK, 4),
]);
const tick = curve(
  [
    [6, 14],
    [11, 21],
    [15, 14],
    [25, 1],
  ],
  8,
);
// drawn in three goes
for (const [i, n] of [9, 16, 99].entries())
  kit(
    `tick${i + 1}`,
    28,
    28,
    () => [
      {
        line: tick.slice(0, n),
        width: 4.4,
        seed: 8,
        ink: INK,
        opt: { from: 0.4, to: 0.3, rough: 0.2 },
      },
    ],
    1,
  );
kit(
  "chevron",
  20,
  14,
  () => [
    {
      line: curve(
        [
          [3, 3],
          [10, 11],
          [17, 2],
        ],
        6,
      ),
      width: 3.2,
      seed: 4,
      ink: INK,
      opt: { from: 0.6, to: 0.4 },
    },
  ],
  1,
);
// up and down, for a number that can be pulled
kit(
  "pull",
  16,
  30,
  () => [
    {
      line: curve(
        [
          [3, 10],
          [8, 4],
          [13, 11],
        ],
        6,
      ),
      width: 2.6,
      seed: 4,
      ink: INK,
      opt: { from: 0.6, to: 0.5 },
    },
    {
      line: curve(
        [
          [3, 20],
          [8, 26],
          [13, 19],
        ],
        6,
      ),
      width: 2.6,
      seed: 9,
      ink: INK,
      opt: { from: 0.6, to: 0.5 },
    },
  ],
  1,
);
// a page off a pad: holes along the top where it tears, a torn edge once it's off
const pad =
  (torn: boolean) =>
  (s: number): Part[] => {
    const w = 300,
      h = 200,
      top = 7,
      r = rng(s + 5);
    const upper: P[] = [];
    for (let x = 5; x < w - 5; x += torn ? 5 : 20)
      upper.push([x, top + (torn ? r() * 7 : 0)]);
    return [
      {
        fill: SLIP,
        pts: [
          ...upper,
          ...edge([w - 5, top], [w - 5, h - 6], s + 2, 0.6),
          ...edge([w - 5, h - 6], [5, h - 6], s + 3, 0.6),
          ...edge([5, h - 6], [5, top], s + 4, 0.6),
        ],
      },
      ...(torn
        ? [{ line: upper, width: 1.6, seed: s, ink: INK, opt: { drift: 0.2 } }]
        : []),
      {
        line: across(3, w - 3, h - 6, 9),
        width: 3.6,
        seed: s + 5,
        ink: INK,
        opt: { from: 0.4, to: 0.5 },
      },
      {
        line: down(5, top - 2, h - 4, 9),
        width: 2.6,
        seed: s + 9,
        ink: INK,
        opt: { from: 0.4, to: 0.5 },
      },
      {
        line: down(w - 5, top - 1, h - 3, 9),
        width: 3.2,
        seed: s + 14,
        ink: INK,
        opt: { from: 0.5, to: 0.4 },
      },
    ];
  };
kit("pad", 300, 200, pad(false), 1);
kit("torn", 300, 200, pad(true), 1);
kit(
  "holes",
  120,
  8,
  () =>
    Array.from({ length: 8 }, (_, i) => ({
      line: across(4 + i * 15, 11 + i * 15, 4, 3),
      width: 2,
      seed: 30 + i,
      ink: INK,
      opt: { from: 0.6, to: 0.6, drift: 0.3 },
    })),
  1,
);
// a stub of red pencil, held upright, for sliders
kit(
  "stub",
  30,
  62,
  () => [
    {
      fill: RED,
      pts: [
        [7, 3],
        [23, 4],
        [23, 36],
        [7, 36],
      ],
    },
    {
      fill: "#e4614f",
      pts: [
        [8, 4],
        [12, 4],
        [12, 36],
        [8, 36],
      ],
    },
    {
      fill: LEAD,
      pts: [
        [7, 36],
        [11, 40],
        [15, 36],
        [19, 40],
        [23, 36],
        [16, 54],
        [14, 54],
      ],
    },
    {
      fill: RED,
      pts: [
        [12.6, 49],
        [17.4, 49],
        [15, 58],
      ],
    },
    { line: down(7, 2, 37, 6), width: 2.2, seed: 3, ink: INK },
    { line: down(23, 3, 37, 6), width: 2.8, seed: 6, ink: INK },
    { line: across(6, 25, 3, 5), width: 2.4, seed: 8, ink: INK },
    {
      line: [
        [7, 36],
        [10, 45],
        [15, 58],
      ],
      width: 2.2,
      seed: 11,
      ink: INK,
    },
    {
      line: [
        [23, 36],
        [20, 45],
        [15, 58],
      ],
      width: 2.6,
      seed: 12,
      ink: INK,
    },
  ],
  1,
);
kit(
  "track",
  520,
  14,
  (s) => [
    {
      line: across(3, 516, 7, 12),
      width: 3.4,
      seed: s + 2,
      ink: INK,
      opt: { drift: 1, from: 0.6, to: 0.4 },
    },
  ],
  1,
);
kit(
  "track-down",
  14,
  520,
  (s) => [
    {
      line: down(7, 3, 516, 12),
      width: 3.4,
      seed: s + 2,
      ink: INK,
      opt: { drift: 1, from: 0.6, to: 0.4 },
    },
  ],
  1,
);

/* for the pages round the sheet: the sound, nails, film, and Shoti's own ink */
const NAVY = "#1b1a2e",
  CREAM = "#fdfcf6",
  PAGE = "#dceadb";
const arc = (cx: number, cy: number, r: number, a0: number, a1: number): P[] =>
  Array.from({ length: 9 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / 8;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
// a horn. With the sound on there are lines coming out of it, with it off there's a stroke through it
const horn =
  (on: boolean, ink = INK, light = SLIP) =>
  (s: number): Part[] => [
    {
      fill: light,
      pts: [
        [4, 11],
        [10, 10],
        [22, 3],
        [22, 27],
        [10, 20],
        [4, 19],
      ],
    },
    {
      line: [
        [10, 10],
        [16, 6.6],
        [22, 3],
      ],
      width: 2.4,
      seed: s + 1,
      ink,
      opt: { from: 0.8, to: 0.7 },
    },
    {
      line: [
        [10, 20],
        [16, 23.4],
        [22, 27],
      ],
      width: 2.8,
      seed: s + 2,
      ink,
      opt: { from: 0.8, to: 0.7 },
    },
    { line: down(22.4, 2, 28, 5), width: 3, seed: s + 3, ink },
    {
      line: [
        [10, 9.6],
        [4, 10.8],
        [3.6, 15],
        [4, 19.2],
        [10, 20.4],
      ],
      width: 2.6,
      seed: s + 4,
      ink,
      opt: { from: 0.9, to: 0.9 },
    },
    ...(on
      ? [8, 14].map((r, i): Part => ({
          line: arc(22, 15, r + 1.5, -0.62 - i * 0.08, 0.62 + i * 0.08),
          width: 2.4,
          seed: s + 7 + i,
          ink,
          opt: { from: 0.5, to: 0.5, drift: 0.3 },
        }))
      : [
          {
            line: [
              [27, 8],
              [32, 15],
              [38, 23],
            ] as P[],
            width: 2.8,
            seed: s + 9,
            ink,
            opt: { from: 0.7, to: 0.5 },
          },
          {
            line: [
              [38, 8],
              [32.5, 15.5],
              [27, 23],
            ] as P[],
            width: 2.6,
            seed: s + 10,
            ink,
            opt: { from: 0.7, to: 0.5 },
          },
        ]),
  ];
kit("horn-on", 42, 30, horn(true));
kit("horn-off", 42, 30, horn(false), 1);
kit("horn-on-navy", 42, 30, horn(true, NAVY, CREAM));
kit("horn-off-navy", 42, 30, horn(false, NAVY, CREAM), 1);
kit("under-navy", 200, 10, (s) => [
  {
    line: across(2, 199, 5, 7),
    width: 3.4,
    seed: s,
    ink: NAVY,
    opt: { from: 0.5, to: 0.25, drift: 1.3, rough: 0.25 },
  },
]);
kit("slip-navy", 160, 60, (s) => [
  { fill: CREAM, pts: inside(160, 60, s) },
  ...frame(160, 60, s, 3.2, NAVY),
]);
kit("dab-navy", 220, 60, (seed) =>
  slab(false)(seed).map((p) =>
    "pts" in p ? { ...p, fill: NAVY } : { ...p, ink: NAVY },
  ),
);
// a nail in the wall, seen a little from the side, and what hangs on it by a loop of thread
kit(
  "nail",
  26,
  30,
  () => [
    {
      line: [
        [11, 13],
        [18, 8],
      ],
      width: 4.6,
      seed: 3,
      ink: INK,
      opt: { from: 1, to: 0.8 },
    },
    {
      fill: INK,
      pts: arc(19, 7.4, 5.4, 0, 6.3).map(([x, y]) => [
        x,
        7.4 + (y - 7.4) * 1.15,
      ]),
    },
    {
      line: [
        [13, 16],
        [18, 27],
      ],
      width: 4,
      seed: 5,
      ink: "#b9cfbc",
      opt: { from: 0.8, to: 0.1 },
    },
  ],
  1,
);
// a length of film: holes down both edges, cut off a bit roughly at the ends
const film =
  (upright: boolean) =>
  (s: number): Part[] => {
    const turn = (p: P): P => (upright ? [p[1], p[0]] : p),
      r = rng(s + 3),
      hole = (x: number, y: number): Part => ({
        fill: PAGE,
        pts: quad(
          [
            [x, y],
            [x + 12 + r(), y + 0.5 * r()],
            [x + 12, y + 8.6],
            [x + 0.8 * r(), y + 8],
          ],
          s + x,
          0.5,
        ).map(turn),
      });
    return [
      {
        fill: INK,
        pts: quad(
          [
            [2, 1.5],
            [130, 1],
            [130.5, 94.5],
            [1.5, 95],
          ],
          s,
          1.1,
        ).map(turn),
      },
      ...[0, 1, 2, 3].flatMap((i) => [
        hole(24 + i * 24, 5),
        hole(24 + i * 24, 82.4),
      ]),
    ];
  };
kit("film", 132, 96, film(false), 1);
kit("film-up", 96, 132, film(true), 1);
// one picture on the film: a window with thin edges
kit("cell", 120, 80, (s) => frame(120, 80, s, 1.5, HEAVY, 3));
kit("cell-lit", 120, 80, (s) => [
  { fill: SLIP, pts: inside(120, 80, s, 3) },
  ...frame(120, 80, s, 1.8, INK, 3),
]);
// a card with something drawn on it
kit(
  "card",
  300,
  300,
  (s) => [
    { fill: "#eaf3e9", pts: inside(300, 300, s + 4) },
    ...frame(300, 300, s + 4, 2.4),
  ],
  1,
);
// a note sticking out from under something: no edge along the top
kit(
  "note",
  300,
  120,
  (s) => [
    {
      fill: "#eaf3e9",
      pts: [
        [5, 0],
        [295, 0],
        ...edge([295, 0], [294, 114], s + 2, 0.7),
        ...edge([294, 114], [6, 115], s + 3, 0.9),
        ...edge([6, 115], [5, 0], s + 4, 0.7),
      ],
    },
    {
      line: across(3, 297, 114.5, 9),
      width: 2.8,
      seed: s + 5,
      ink: INK,
      opt: { from: 0.4, to: 0.5 },
    },
    {
      line: down(5.5, -2, 116, 9),
      width: 1.8,
      seed: s + 9,
      ink: INK,
      opt: { from: 1, to: 0.5 },
    },
    {
      line: down(294.5, -2, 116, 9),
      width: 2.4,
      seed: s + 14,
      ink: INK,
      opt: { from: 1, to: 0.4 },
    },
  ],
  1,
);
// a clothes peg, for whatever hangs on a line
kit(
  "peg",
  16,
  34,
  () => [
    {
      fill: LEAD,
      pts: [
        [3.5, 2],
        [12.5, 2.4],
        [11.6, 31],
        [8.6, 31.6],
        [8, 15],
        [7.4, 31.6],
        [4.4, 31],
      ],
    },
    { line: down(3.8, 1, 31, 6), width: 2, seed: 3, ink: INK },
    { line: down(12.2, 1.4, 31, 6), width: 2.4, seed: 6, ink: INK },
    { line: across(3, 13, 2.2, 5), width: 2.2, seed: 8, ink: INK },
    { line: down(8, 14, 32, 6), width: 1.6, seed: 9, ink: INK },
    { line: across(2.6, 13.4, 11, 5), width: 2.6, seed: 12, ink: INK },
  ],
  1,
);
const boil = (name: string, prop: string, part: string) =>
  `@keyframes ${name}{0%{${prop}:var(--${part}-2)}34%{${prop}:var(--${part}-3)}67%,to{${prop}:var(--${part}-1)}}`;
writeFileSync(
  `${process.argv[2]}/kit.css`,
  `/* made by design/ink/make.ts */\n.ms,.gone-page,.sh{${vars.join(";\n")}}\n${[
    boil("boil-slab", "border-image-source", "slab"),
    boil("boil-wash", "border-image-source", "wash"),
    boil("boil-slip", "border-image-source", "slip"),
    boil("boil-ring", "border-image-source", "ring"),
    boil("boil-under", "background-image", "under"),
    boil("boil-under-red", "background-image", "under-red"),
    boil("boil-box", "background-image", "box"),
    boil("boil-horn", "background-image", "horn-on"),
    boil("boil-horn-navy", "background-image", "horn-on-navy"),
    boil("boil-under-navy", "background-image", "under-navy"),
    boil("boil-slip-navy", "border-image-source", "slip-navy"),
    boil("boil-cell", "border-image-source", "cell-lit"),
  ].join("\n")}\n`,
);
