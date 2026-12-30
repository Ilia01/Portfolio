import { Trail } from "../act";
import {
  body,
  brush,
  drawPuff,
  drawSack,
  REST,
  type P,
  type Pose,
} from "../draw";
import { clamp, figure, GHOST, PAL, RED, twos, type Ctx } from "../kit";
import type { SoundName } from "../score";
import type { Soft } from "../soft";
import { FLOUR } from "../stamp";
import { block, ink, lump, ring } from "./props";

/** A strip of the easings page: he gets from A to B with exactly the timing of one easing. */

export type Fn = (x: number) => number;
export type Mode = "in" | "out" | "inOut";
export type Stage = {
  w: number;
  h: number;
  ground: number;
  /** stage units to one unit of the sack */
  sc: number;
  /** the furthest left and right the timed part may reach */
  xl: number;
  xr: number;
  tall: boolean;
  /** the right-hand end of the word, when it stands on the ground beside him */
  wall?: number;
  /** a race: everyone on the same marks, from a standing start */
  fixed?: [number, number];
  /** and how he did in it */
  place?: "first" | "last";
};
/**
 * Two heights of strip, for the page as it is on a desk and on a phone. On a desk the name of the easing
 * stands on the ground at the left and he works beside it. On a phone it gets a shelf of its own above him.
 */
const STAGES = {
  low: {
    wide: { w: 1600, h: 456, ground: 340, sc: 1.6, xr: 1320, type: 215 },
    tall: { w: 900, h: 474, ground: 356, sc: 1.3, xr: 760, type: 200 },
  },
  high: {
    wide: { w: 1600, h: 780, ground: 664, sc: 1.5, xr: 1320, type: 215 },
    tall: { w: 900, h: 920, ground: 802, sc: 1.22, xr: 760, type: 200 },
  },
};
export const WORD_X = 44;
/** room above the stage for the word, where it does not stand on the ground */
export const SHELF = 190;
export function stageFor(
  height: "low" | "high",
  tall: boolean,
  /** width of the word at a size of 1 */
  word = 0,
  /** a smaller word and a longer run, for an easing that needs the room */
  { type, gap = 150, xr }: { type?: number; gap?: number; xr?: number } = {},
): Stage & { type: number } {
  const s = STAGES[height][tall ? "tall" : "wide"],
    size = tall ? s.type : (type ?? s.type);
  return {
    ...s,
    type: size,
    tall,
    xr: tall ? s.xr : (xr ?? s.xr),
    xl: tall ? 140 : Math.max(280, WORD_X + word * size + gap),
    wall: tall || !word ? undefined : WORD_X + word * size,
  };
}

/** A or B on a paper tag, tied to its mark by a bit of thread. */
function tag(
  x: Ctx,
  name: string,
  from: P,
  [cx, cy]: P,
  size: number,
  i: number,
) {
  const w = size * 0.52,
    h = size * 0.6,
    lean = i ? 0.09 : -0.07,
    c = Math.cos(lean),
    s = Math.sin(lean),
    at = (u: number, v: number): P => [
      cx + u * w * c - v * h * s,
      cy + u * w * s + v * h * c,
    ],
    hole = at(0.02, -0.78);
  block(
    x,
    // the corners by the thread are cut off, and no two sides are the same length
    [
      at(-0.46, -1.16),
      at(0.5, -1.12),
      at(1, -0.62),
      at(0.97, 1),
      at(-1, 1.05),
      at(-1.02, -0.56),
    ],
    80 + i * 23,
    { w: 3.4, by: 3.5 },
  );
  ink(x, ring(...hole, size * 0.075, 8), size * 0.07, 76 + i);
  // through the hole and up round the mark, with a loose end
  ink(
    x,
    [
      hole,
      [(from[0] + hole[0]) / 2 + 4, (from[1] + hole[1]) / 2],
      [from[0] + 3, from[1] + 2],
      [from[0] - 4, from[1] - 2],
    ],
    2.2,
    70 + i,
    { from: 0.9, to: 0.7 },
  );
  ink(
    x,
    [
      [from[0] - 4, from[1] - 2],
      [from[0] - 9, from[1] + 5],
      [from[0] - 8, from[1] + 13],
    ],
    2,
    73 + i,
  );
  x.save();
  x.translate(cx, cy);
  x.rotate(lean);
  x.font = `800 ${size * 0.86}px Brush, Sheet`;
  x.textAlign = "center";
  x.fillText(name, 0, size * 0.4);
  x.restore();
}

/** The posts of a race: a plain one to start from, a chequered one to get to. */
function post(x: Ctx, X: number, ground: number, end: boolean, sc: number) {
  const top = ground - 152 * sc,
    w = 7 * sc,
    lean = 3 * sc;
  if (!end) {
    block(
      x,
      [
        [X - w * 0.62 + lean, top - 3],
        [X + w * 0.58 + lean, top + 2],
        [X + w * 0.66, ground + 3],
        [X - w * 0.6, ground + 3],
      ],
      51,
      { w: 3, by: 3 },
    );
    return;
  }
  block(
    x,
    [
      [X - w * 2, top],
      [X + w * 2.05, top + 2],
      [X + w * 2, ground + 3],
      [X - w * 2.05, ground + 3],
    ],
    53,
    { w: 3.2, by: 4 },
  );
  // painted on by hand, one stroke a square
  for (let k = 0, y = ground - w; y > top + w; y -= w * 2, k++) {
    const o = k % 2 ? 1 : -1;
    ink(
      x,
      [
        [X + o * w * 0.15, y + (k % 3) - 1],
        [X + o * w * 1, y],
        [X + o * w * 1.85, y + 1 - (k % 2)],
      ],
      w * 1.86,
      90 + k,
      { from: 0.94, to: 0.9, rough: 0.09, drift: 0.8 },
    );
  }
}

/** The bell over the start. It swings for a second once they're off. */
export function bell(
  x: Ctx,
  X: number,
  ground: number,
  sc: number,
  k: number,
  n: number,
) {
  const top = ground - 152 * sc,
    hang: P = [X - 72 * sc, top + 4 * sc];
  // the bell is drawn bigger than the posts
  sc *= 1.5;
  const a = k < 0 ? 0 : 0.6 * Math.sin(k * 1.25) * Math.exp(-k / 9),
    c = Math.cos(a),
    s = Math.sin(a),
    at = (u: number, v: number): P => [
      hang[0] + (u * c - v * s) * sc,
      hang[1] + (u * s + v * c) * sc,
    ],
    seed = 60 + (k < 0 || k > 30 ? 0 : n),
    even = { from: 0.9, to: 0.8 };
  // a bent arm with a strut under it
  ink(
    x,
    [
      [X + 7, top + 5],
      [X - 24 * sc, top - 2],
      [hang[0] - 3 * sc, top - 1],
      [hang[0] - 7 * sc, top + 5],
    ],
    6,
    58,
    even,
  );
  ink(
    x,
    [
      [X + 2, top + 22 * sc],
      [X - 7 * sc, top + 13 * sc],
      [X - 17 * sc, top + 1],
    ],
    3.6,
    59,
    even,
  );
  // the clapper lags behind
  const lag = k < 0 ? 0 : -0.5 * Math.sin(k * 1.25 - 0.9) * Math.exp(-k / 9),
    tip = at(Math.sin(lag) * 32, 27 + Math.cos(lag) * 11);
  ink(x, [at(0, 20), tip], 3, seed + 2, { from: 1, to: 1 });
  lump(x, ring(...tip, 4 * sc, 8), seed + 3, {
    fill: PAL.ink,
    shade: PAL.ink,
    w: 2,
    by: 0,
  });
  ink(x, ring(...at(0, 1), 3.4 * sc, 8), 3, seed + 1, { from: 1, to: 1 });
  lump(
    x,
    [
      at(-5, 5),
      at(0, 3.4),
      at(5, 5),
      at(8.6, 11),
      at(10.4, 20),
      at(13, 27),
      at(18, 32),
      at(10, 34.4),
      at(0, 35),
      at(-10, 34.4),
      at(-18, 32),
      at(-13, 27),
      at(-10.4, 20),
      at(-8.6, 11),
    ],
    seed,
    { w: 3.8, by: 5 * sc },
  );
  ink(x, [at(-12.4, 27.4), at(0, 29.4), at(12.4, 27.4)], 2.4, seed + 4);
  // and it can be seen ringing
  if (k >= 0 && k < 10 && k % 4 < 2)
    for (const side of [-1, 1])
      for (const far of [0, 7])
        ink(
          x,
          [
            at(side * (23 + far), 10 - far / 2),
            at(side * (28 + far), 18),
            at(side * (25 + far), 27 + far / 2),
          ],
          3,
          seed + 5 + side + far,
        );
}

/** One frame, as the acting sees it. */
export type Shot = {
  /** frame of the whole performance, and frames since the timed part began */
  F: number;
  k: number;
  n: number;
  /** how far through the timed part, in time and in distance */
  t: number;
  p: number;
  /** distance covered since the frame before, and how that is changing */
  v: number;
  a: number;
  inside: boolean;
};
export type Cue = { f: number; name: SoundName; v?: number };
export type Bump = { f: number; x: number; force: number; side?: number };
export type Puff = {
  f: number;
  x: number;
  y: number;
  s: number;
  len: number;
  up?: number;
  spread?: number;
};
export type Plan = {
  stage: Stage;
  ease: Fn;
  /** frames before, during and after the timed part */
  lead: number;
  n: number;
  tail: number;
  /** where a given part of the way is on the stage, and the other way round */
  path: (p: number) => P;
  back: (at: P) => number;
  /** what is kept on the path: his feet or his middle */
  hold?: "feet" | "mid";
  /** where he is before and after. Nothing means he is out of the picture. */
  free?: (s: Shot) => P | null;
  /** or how far along the same path he is before and after, counted in frames from the start */
  along?: (k: number) => number | null;
  pose: (s: Shot) => Partial<Pose>;
  /** how far off the path he is lifted, for a path that only says how far along he is */
  rise?: (s: Shot) => number;
  /** hands that hold something, put back after the cloth has been thrown about */
  grip?: (p: Pose, s: Shot) => Partial<Pose>;
  props?: (x: Ctx, s: Shot, him: Pose | null, n: number, over: boolean) => void;
  /** he is being carried and not moving himself: no smear, no cloth flying */
  carried?: boolean;
  /** the word is nearer to us than he is */
  behind?: boolean;
  /** what the word stands on, when that is not the ground */
  wordOn?: number;
  /** cuts away the part of him that is inside something */
  clip?: (x: Ctx, s: Shot) => void;
  /** frames of the timed part where there is nothing of him to leave behind */
  unseen?: (k: number) => boolean;
  /** the ground and whatever never moves */
  set?: (x: Ctx) => void;
  /** where a frame's tick goes, and which way it points */
  rail?: (p: number) => [P, P];
  /** which way the letters A and B stand off from their marks */
  off?: [P, P];
  cues?: Cue[];
  bumps?: Bump[];
  puffs?: Puff[];
};
export type Act = Plan & {
  total: number;
  shots: Shot[];
  poses: (Pose | null)[];
  speed: P[];
  /** the point of him that is kept on the path, as drawn */
  anchor: (F: number) => P | null;
  /** frames of the timed part that leave a pencil drawing behind */
  kept: number[];
};

const { hypot, max, min, round } = Math;

/** Stands a pose so that its feet, or its middle, are at a point on the stage. */
export function place(p: Pose, at: P, sc: number, hold: "feet" | "mid"): Pose {
  const mx = 0.5 * p.bend + 0.25 * p.lean,
    my = -0.5 * p.h;
  if (hold === "mid") return { ...p, x: at[0] / sc - mx, y: at[1] / sc - my };
  const c = Math.cos(p.rot),
    s = Math.sin(p.rot);
  return {
    ...p,
    x: at[0] / sc - mx + (mx * c - my * s),
    y: at[1] / sc - my + (mx * s + my * c),
  };
}
const held = (p: Pose, sc: number, hold: "feet" | "mid"): P => {
  const mx = 0.5 * p.bend + 0.25 * p.lean,
    my = -0.5 * p.h;
  if (hold === "mid") return [(p.x + mx) * sc, (p.y + my) * sc];
  const c = Math.cos(p.rot),
    s = Math.sin(p.rot);
  return [
    (p.x + mx - (mx * c - my * s)) * sc,
    (p.y + my - (mx * s + my * c)) * sc,
  ];
};

/** Turns an arm until its end is as near a point as it gets. */
export function reach(
  p: Pose,
  side: "l" | "r",
  to: P,
  sc: number,
): Partial<Pose> {
  const T: P = [to[0] / sc, to[1] / sc];
  let best = { a: 0, l: 29, d: Infinity };
  const tryIt = (a: number, l: number) => {
    const q = {
        ...p,
        lc: side === "l" ? 0 : p.lc,
        rc: side === "r" ? 0 : p.rc,
      },
      b = body(side === "l" ? { ...q, la: a, ll: l } : { ...q, ra: a, rl: l }),
      tip = side === "l" ? b.tl : b.tr,
      d = hypot(tip[0] - T[0], tip[1] - T[1]);
    if (d < best.d) best = { a, l, d };
  };
  for (let a = -1.5; a <= 1.55; a += 0.25)
    for (const l of [24, 34, 46]) tryIt(a, l);
  for (let step = 0.12; step > 0.01; step /= 2) {
    const { a, l } = best;
    for (const da of [-step, 0, step])
      for (const dl of [-step * 40, 0, step * 40])
        tryIt(a + da, clamp(l + dl, 18, 62));
  }
  return side === "l"
    ? { la: best.a, ll: best.l, lc: 0 }
    : { ra: best.a, rl: best.l, rc: 0 };
}

export function shotAt({ ease, lead, n, along }: Plan, F: number): Shot {
  const k = F - lead,
    at = (i: number) =>
      i < 0 || i > n ? (along?.(i) ?? ease(clamp(i / n))) : ease(i / n),
    inside = k >= 0 && k <= n;
  return {
    F,
    k,
    n,
    t: clamp(k / n),
    p: at(k),
    v: (at(k + 1) - at(k - 1)) / 2,
    a: at(k + 1) - 2 * at(k) + at(k - 1),
    inside,
  };
}

/** Works out every drawing of a performance. */
export function film(plan: Plan): Act {
  const { stage, lead, n, tail, path } = plan,
    hold = plan.hold ?? "feet",
    total = round(lead + n + tail),
    shots: Shot[] = [],
    spots: (P | null)[] = [],
    poses: (Pose | null)[] = [],
    speed: P[] = [];
  for (let F = 0; F <= total; F++) {
    const s = shotAt(plan, F);
    shots.push(s);
    const on = s.inside ? path(s.p) : null;
    spots.push(
      on
        ? [on[0], on[1] - (plan.rise?.(s) ?? 0)]
        : plan.along
          ? plan.along(s.k) === null
            ? null
            : [path(s.p)[0], path(s.p)[1] - (plan.rise?.(s) ?? 0)]
          : plan.free!(s),
    );
  }
  let trail = new Trail();
  for (let F = 0; F <= total; F++) {
    const at = spots[F],
      was = spots[max(0, F - 1)];
    if (!at) {
      poses.push(null);
      speed.push([0, 0]);
      trail = new Trail();
      continue;
    }
    const v: P = was
        ? [(at[0] - was[0]) / stage.sc, (at[1] - was[1]) / stage.sc]
        : [0, 0],
      // he is drawn on twos, and on ones when he is getting anywhere
      d = hypot(...v) > 2.5 || !spots[twos(F)] ? F : twos(F),
      s = shots[d],
      stood = place({ ...REST, ...plan.pose(s) }, at, stage.sc, hold),
      swung = plan.carried ? stood : trail.step(stood),
      p = plan.grip ? { ...swung, ...plan.grip(swung, s) } : swung;
    poses.push(p);
    const next = spots[min(total, F + 1)],
      stops = !next || hypot(next[0] - at[0], next[1] - at[1]) < 1;
    speed.push(hypot(...v) > 90 || stops || plan.carried ? [0, 0] : v);
  }
  // the pencil drawings: evenly through the frames, but never one on top of another
  const kept: number[] = [],
    every = max(2, Math.ceil(n / (stage.tall ? 6 : 9)));
  let last: P | null = null;
  for (let k = 0; k <= n; k += every) {
    if (plan.unseen?.(k)) continue;
    const at = spots[lead + k]!;
    if (last && hypot(at[0] - last[0], at[1] - last[1]) < 34 * stage.sc)
      continue;
    kept.push(lead + k);
    last = at;
  }
  return {
    ...plan,
    total,
    shots,
    poses,
    speed,
    kept,
    anchor: (F) => {
      const p = poses[F];
      return p ? held(p, stage.sc, hold) : null;
    },
  };
}

const ground = (x: Ctx, { w, ground }: Stage) => {
  x.fillStyle = PAL.ink;
  brush(
    x,
    Array.from({ length: 117 }, (_, i): P => [
      -20 + (i * (w + 40)) / 116,
      ground + 4 + Math.sin(i / 4) * 0.8,
    ]),
    4.5,
    5,
    { drift: 2, from: 1, to: 1 },
  );
};
const onGround =
  (stage: Stage, path: Plan["path"]) =>
  (p: number): [P, P] => [
    [path(p)[0], stage.ground + 34],
    [0, 1],
  ];

/** Draws a performance. Keeps the pencil drawings and the set on layers of their own, so each is drawn once. */
export class Player {
  private pencil?: HTMLCanvasElement;
  private scenery?: HTMLCanvasElement;
  private done = 0;
  private marked = -1;
  constructor(
    private canvas: HTMLCanvasElement,
    readonly act: Act,
    private word?: Soft,
    private opt: {
      letters?: boolean;
      shelf?: number;
      bare?: boolean;
      /** written at the start line */
      label?: string;
      /** the lane the bell hangs over */
      bell?: boolean;
    } = {},
  ) {}
  /** how far down the canvas the stage begins */
  get shelf() {
    return this.opt.shelf ?? (this.word && this.act.stage.tall ? SHELF : 0);
  }

  private layer() {
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const x = c.getContext("2d")!;
    x.setTransform(this.canvas.getContext("2d")!.getTransform());
    return [c, x] as const;
  }
  private lay(x: Ctx, c: HTMLCanvasElement) {
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(c, 0, 0);
    x.restore();
  }
  private rail = (p: number) =>
    (this.act.rail ?? onGround(this.act.stage, this.act.path))(p);

  /** A and B, the rule between them, and the length of it in frames. */
  private marks(x: Ctx) {
    const { act } = this,
      { n, path, stage } = act,
      line: P[] = [];
    let lo = 0,
      hi = 1;
    for (let k = 0; k <= n; k++) {
      const p = act.shots[act.lead + k].p;
      lo = min(lo, p);
      hi = max(hi, p);
    }
    for (let i = 0; i <= 40; i++)
      line.push(this.rail(lo + ((hi - lo) * i) / 40)[0]);
    x.fillStyle = PAL.ink;
    brush(x, line, 2.2, 31, { drift: 0.5, from: 0.9, to: 0.9 });
    const size = stage.tall ? 40 : 46;
    x.font = `800 ${size}px Brush, Sheet`;
    x.textAlign = "center";
    if (this.opt.label) {
      const [at] = this.rail(0);
      x.font = `800 ${stage.tall ? 30 : 34}px Brush, Sheet`;
      x.textAlign = "right";
      x.fillText(
        this.opt.label,
        // on a phone it goes under the far end, clear of the letters
        stage.tall ? stage.w - 12 : at[0] - 78 * stage.sc,
        stage.tall ? stage.ground + 66 : stage.ground - 8,
      );
      x.font = `800 ${size}px Brush, Sheet`;
      x.textAlign = "center";
    }
    (["A", "B"] as const).forEach((name, i) => {
      const [at, d] = this.rail(i),
        o = act.off?.[i] ?? d,
        on = path(i),
        // the mark starts on the path itself when the rule runs beside it
        from: P =
          hypot(on[0] - at[0], on[1] - at[1]) < 60 ? on : [at[0], at[1]];
      brush(
        x,
        [
          [from[0] - d[0] * 4, from[1] - d[1] * 4],
          [
            (from[0] + at[0] + d[0] * 20) / 2,
            (from[1] + at[1] + d[1] * 20) / 2,
          ],
          [at[0] + d[0] * 20, at[1] + d[1] * 20],
        ],
        6.5,
        40 + i,
        { from: 0.9, to: 0.8 },
      );
      if (this.opt.letters !== false)
        tag(
          x,
          name,
          [at[0] + d[0] * 20, at[1] + d[1] * 20],
          [at[0] + o[0] * (30 + size * 0.5), at[1] + o[1] * (30 + size * 0.5)],
          size,
          i,
        );
      if (stage.fixed) post(x, on[0], stage.ground, !!i, stage.sc);
    });
  }

  /** One red tick for every frame he has been through. */
  private ticks(x: Ctx, upTo: number) {
    const { act } = this;
    x.fillStyle = RED;
    for (let k = 0; k <= min(act.n, upTo); k++) {
      const [at, d] = this.rail(act.shots[act.lead + k].p),
        s = k % 2 ? 8 : 13;
      brush(
        x,
        [
          [at[0] - d[0] * s, at[1] - d[1] * s],
          at,
          [at[0] + d[0] * s, at[1] + d[1] * s],
        ],
        3.6,
        k * 7 + 3,
        { from: 0.8, to: 0.7 },
      );
    }
  }

  private puffs(x: Ctx, f: number) {
    for (const q of this.act.puffs ?? []) {
      const a = f - q.f;
      if (a >= 0 && a < q.len)
        drawPuff(x, q.x, q.y, q.s, (twos(a) + 1) / q.len, twos(a), q.f, PAL, {
          up: q.up ?? 0.45,
          spread: q.spread ?? 1.2,
        });
    }
  }

  /**
   * Frame F of the performance. Past the last frame it is the finished drawing: where he ended up, every
   * pencil drawing and every tick.
   */
  draw(F: number, clear = true) {
    const { act, canvas } = this,
      x = canvas.getContext("2d")!,
      { stage } = act,
      f = clamp(round(F), 0, act.total),
      s = act.shots[f],
      n = twos(f);
    if (clear) x.clearRect(0, 0, stage.w, stage.h + this.shelf);
    const word = () => {
      if (!this.word) return;
      x.fillStyle = PAL.ink;
      this.word.draw(x);
    };
    if (!act.behind || stage.tall) word();
    x.save();
    x.translate(0, this.shelf);
    if (this.opt.bare) {
      // only him and what he is using, for the small strip above the preview
      const him = act.poses[f];
      act.props?.(x, s, him, n, false);
      this.puffs(x, f);
      if (him) {
        x.save();
        act.clip?.(x, s);
        figure(x, him, act.speed[f], n, stage.sc, {
          most: 1.1,
          lines: hypot(...act.speed[f]) > 19,
        });
        x.restore();
      }
      act.props?.(x, s, him, n, true);
      x.restore();
      return;
    }
    if (!this.scenery) {
      const [c, l] = this.layer();
      this.scenery = c;
      if (act.set) act.set(l);
      else ground(l, stage);
      this.marks(l);
    }
    this.lay(x, this.scenery);
    if (!this.pencil || s.k < this.marked) {
      this.pencil = this.layer()[0];
      this.done = 0;
      this.marked = -1;
    }
    const want = act.kept.filter((k) => k < f - 1).length,
      g = this.pencil.getContext("2d")!;
    if (want > this.done || s.k > this.marked) {
      g.setTransform(x.getTransform());
      for (; this.done < want; this.done++) {
        const d = act.kept[this.done];
        g.save();
        g.scale(stage.sc, stage.sc);
        drawSack(g, act.poses[d]!, d, GHOST, {
          line: 0.62,
          stamp: FLOUR,
        });
        g.restore();
      }
    }
    this.marked = s.k;
    this.lay(x, this.pencil);
    if (this.opt.bell) bell(x, act.path(0)[0], stage.ground, stage.sc, s.k, n);
    this.ticks(x, s.k);
    const him = act.poses[f];
    act.props?.(x, s, him, n, false);
    this.puffs(x, f);
    if (him) {
      x.save();
      act.clip?.(x, s);
      figure(x, him, act.speed[f], n, stage.sc, {
        most: 1.1,
        lines: hypot(...act.speed[f]) > 19,
      });
      x.restore();
    }
    act.props?.(x, s, him, n, true);
    x.restore();
    if (act.behind && !stage.tall) word();
  }
}
