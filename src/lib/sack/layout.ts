import type { P } from "./draw";

export type View = { x0: number; y0: number; x1: number; y1: number };

/** Where the leap is taken apart, and the sheet it is written on. */
export type LeapSpec = {
  sc: number;
  /** take-off and landing, in sack units */
  x1: number;
  x2: number;
  ground: number;
  sheet: {
    col: number;
    top: number;
    row: number;
    split: number;
    width: number;
    size: number;
  };
  /** how high the drawings fly on their way to the sheet */
  lift: number;
};

export type Frame = {
  /** what the canvas shows, in stage units */
  view: View;
  /** screen pixels to one stage unit */
  k: number;
};
export type Layout = Frame & {
  /** the part of the stage that is always in view */
  w: number;
  h: number;
  fs: number;
  x0: number;
  gap: number;
  /** the question, line by line, with each baseline */
  lines: [number, string[]][];
  sc: number;
  camera: (at: {
    land: number;
    top: number;
    stamp: number;
    pop: number;
    smash: number;
  }) => [frame: number, x: number, y: number, zoom: number][];
  close: { dx: number; dy: number; zoom: number };
  flour: { from: P; to: P };
  two: LeapSpec;
  page: {
    sc: number;
    fs: number;
    x0: number;
    gap: number;
    lines: [number, string[]][];
    box: [x: number, y: number, w: number, h: number];
    cut: number;
    seat: number;
    from: number;
    prefix: number;
    label: number;
  };
};

/** Wider than this gets the wide staging. The stylesheet uses the same number. */
export const TURN = 1.1;

export function fit(width: number, height: number): Layout {
  const wide = width / height >= TURN;
  const w = wide ? 1600 : 900,
    h = wide ? 900 : 1600;
  const k = Math.min(width / w, height / h),
    ox = (width / k - w) / 2,
    oy = (height / k - h) / 2;
  const common = {
    w,
    h,
    k,
    view: { x0: -ox, y0: -oy, x1: w + ox, y1: h + oy },
  };
  if (wide)
    return {
      ...common,
      fs: 302,
      x0: 44,
      gap: 57,
      sc: 2.55,
      lines: [
        [556, ["How", "did", "they"]],
        [826, ["animate", "that", "?"]],
      ],
      camera: ({ land, top, stamp, pop, smash }) => [
        [0, 560, 440, 1.12],
        [20, 520, 440, 1.12],
        [land + 3, 420, 440, 1.34],
        [land + 38, 430, 440, 1.4],
        [land + 64, 800, 440, 1.08],
        [land + 84, 830, 450, 1.04],
        [top - 6, 800, 432, 1],
        [top + 88, 800, 412, 1],
        [top + 98, 800, 414, 1],
        [top + 112, 873, 421, 1.1],
        [top + 178, 873, 421, 1.1],
        [top + 194, 800, 420, 1],
        [stamp + 4, 802, 424, 1],
        [pop + 24, 800, 436, 1],
        [smash, 800, 436, 1],
      ],
      close: { dx: -46, dy: -58, zoom: 3.1 },
      flour: { from: [700, 330], to: [380, 560] },
      two: {
        sc: 1.78,
        x1: 92,
        x2: 518,
        ground: 770,
        sheet: {
          col: 1130,
          top: 62,
          row: 33.6,
          split: 150,
          width: 440,
          size: 19,
        },
        lift: 1,
      },
      page: {
        sc: 2.05,
        fs: 268,
        x0: 60,
        gap: 50,
        lines: [[472, ["Paste", "a", "link."]]],
        box: [60, 542, 1480, 128],
        cut: 38,
        seat: 1386,
        from: 1130,
        prefix: 62,
        label: 50,
      },
    };
  return {
    ...common,
    fs: 280,
    x0: 45,
    gap: 53,
    sc: 2.3,
    lines: [
      [620, ["How", "did"]],
      [870, ["they"]],
      [1120, ["animate"]],
      [1370, ["that", "?"]],
    ],
    camera: ({ land, top, stamp, pop, smash }) => [
      [0, 400, 560, 1.3],
      [20, 380, 560, 1.3],
      [land + 3, 330, 540, 1.6],
      [land + 38, 330, 540, 1.66],
      [land + 60, 450, 680, 1.12],
      [land + 84, 450, 800, 1],
      [top - 6, 450, 790, 1],
      [top + 178, 450, 790, 1],
      [stamp + 4, 452, 790, 1],
      [pop + 24, 450, 800, 1],
      [smash, 450, 800, 1],
    ],
    close: { dx: -70, dy: -80, zoom: 2.1 },
    flour: { from: [520, 500], to: [250, 640] },
    two: {
      sc: 1.45,
      x1: 84,
      x2: 536,
      ground: 640,
      sheet: { col: 120, top: 740, row: 34, split: 170, width: 700, size: 25 },
      lift: 0.3,
    },
    page: {
      sc: 1.95,
      fs: 305,
      x0: 40,
      gap: 55,
      lines: [
        [515, ["Paste", "a"]],
        [790, ["link."]],
      ],
      box: [40, 868, 820, 140],
      cut: 34,
      seat: 740,
      from: 420,
      prefix: 56,
      label: 52,
    },
  };
}
