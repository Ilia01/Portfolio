import { inbetween, mixPose } from "../act";
import { body, REST, type P, type Pose } from "../draw";
import { clamp, io, mix, PAL, type Ctx } from "../kit";
import { block, ink, lump, ring, wheel } from "./props";
import { runPose, strides } from "./runner";
import {
  film,
  shotAt,
  type Bump,
  type Cue,
  type Plan,
  type Puff,
  type Shot,
  type Stage,
} from "./stage";
import { ends, type Build } from "./tools";

const { abs, atan2, ceil, cos, exp, hypot, max, min, PI, round, sin } = Math;
/** the pipe is built of something a little darker than the paper */
const WOOD = "#cbdfcd";

/** A plank on a post, to stand on. */
function perch(x: Ctx, { ground: g, sc: u }: Stage, at: P, seed: number) {
  ink(
    x,
    [
      [at[0], at[1] + 4],
      [at[0] + 2, (at[1] + g) / 2],
      [at[0], g + 3],
    ],
    8,
    seed,
    { from: 0.9, to: 0.9 },
  );
  for (const d of [-1, 1])
    ink(
      x,
      [
        [at[0] + d * 30 * u, at[1] + 5],
        [at[0], at[1] + 40 * u],
      ],
      4,
      seed + 2 + d,
      { from: 0.8, to: 0.8 },
    );
  block(
    x,
    [
      [at[0] - 44 * u, at[1]],
      [at[0] + 44 * u, at[1]],
      [at[0] + 44 * u, at[1] + 8 * u],
      [at[0] - 44 * u, at[1] + 8 * u],
    ],
    seed + 5,
    { w: 4.4, by: 3 },
  );
}

/** sine: a swing on a rope. Down one side, up the other, or both. */
export const rope: Build = (stage, ease, n, mode) => {
  const u = stage.sc,
    g = stage.ground,
    SWING = 0.92,
    // the swing is as wide as the room beside the word
    half = (stage.xr - stage.xl) / 2 - (stage.tall ? 0 : 20),
    cx = (stage.xl + stage.xr) / 2,
    R = half / sin(SWING),
    LOW = g - 28 - 50 * u,
    py = LOW - R,
    a0 = mode === "out" ? 0 : -SWING,
    a1 = mode === "in" ? 0 : SWING,
    on = (th: number): P => [cx + R * sin(th), py + R * cos(th)],
    path = (p: number) => on(mix(a0, a1, p)),
    back = (at: P) => (atan2(at[0] - cx, at[1] - py) - a0) / (a1 - a0),
    [v0, v1] = ends(ease, n),
    // how fast he is going along the arc at either end, a frame
    in0 = v0 * abs(a1 - a0) * R,
    out1 = v1 * abs(a1 - a0) * R,
    lead = mode === "out" ? clamp(ceil((on(0)[0] + 110) / in0), 5, 16) : 26,
    tail = mode === "in" ? 26 : 24,
    left = on(-SWING),
    right = on(SWING),
    STAND = 50 * u;
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    hold: "mid",
    path,
    back,
    free: (s) => {
      if (s.k < 0) {
        if (mode !== "out") return left;
        // runs in along the ground and jumps for it
        const i = -s.k,
          up = clamp(1 - i / 3);
        return [on(0)[0] - in0 * i, mix(g - STAND, LOW, io(up))];
      }
      if (mode !== "in")
        return [right[0] + 14 * u * io((s.k - n) / 5), right[1]];
      // lets go at the bottom and goes along the ground on his front
      const i = s.k - n,
        slid = (out1 * (1 - 0.8 ** i)) / 0.2;
      return [on(0)[0] + slid, min(g - 21 * u, LOW + i * i * 2.2)];
    },
    pose: () => REST,
    rail: (p) => {
      const th = mix(a0, a1, p);
      return [
        [cx + (R + 72 * u) * sin(th), py + (R + 72 * u) * cos(th)],
        [sin(th), cos(th)],
      ];
    },
  };
  const shots = Array.from({ length: lead + n + tail + 1 }, (_, F) =>
      shotAt(plan, F),
    ),
    stride = strides(
      shots.map((s) => ({ ...s, p: s.k < 0 ? (-s.k * -in0) / (half * 2) : 0 })),
      (half * 2) / u,
    );
  const ready = inbetween(
    [
      [0, { h: 100, la: 1.0, ra: 1.3, rl: 40, ll: 34, turn: 0.4, lean: 4 }],
      [8, { h: 104, lean: 8 }],
      // looks down, thinks better of it
      [14, { h: 90, lean: 15, bend: -5, bottom: 1.08 }],
      [19, { h: 96, lean: -9, bend: 4 }, "in"],
      [26, { h: 108, lean: 14, bottom: 0.92, lf: [0, -3], rf: [5, -8] }],
    ],
    REST,
  );
  const arrive = inbetween(
    [
      [0, { h: 104, la: 1.3, ra: 1.3, rot: -SWING * 0.8, turn: 0.4 }, "out"],
      [4, { h: 84, rot: 0, bottom: 1.14, la: 0.3, ra: 1.2, lean: 10 }, "out"],
      [8, { h: 106, lean: -5, la: 1.25, ra: 1.25, bottom: 0.95 }],
      [14, { h: 98, lean: 0, la: 1.1, ra: 1.1, turn: 0 }],
      [24, { h: 100, la: 0.5, ra: 0.5, turn: 0 }],
    ],
    REST,
  );
  const hang = (s: Shot): Pose => {
    const th = mix(a0, a1, s.p),
      v = (s.v * (a1 - a0) * R) / u;
    return {
      ...REST,
      h: 100 + min(18, abs(v) * 0.8),
      rot: -th + clamp(v * 0.014, -0.3, 0.3),
      bend: clamp(-v * 0.35, -8, 8),
      bottom: 0.94,
      lf: [clamp(-v * 0.5, -9, 9), 4],
      rf: [clamp(-v * 0.3, -6, 6), 7],
      la: 1.32,
      ra: 1.32,
      ll: 36,
      rl: 36,
      turn: 0.35,
    };
  };
  plan.pose = (s) => {
    if (s.k < 0) {
      if (mode !== "out") return ready(s.F);
      const run = runPose(
        { ...s, v: in0 / (half * 2), a: 0, p: 0.5 },
        (half * 2) / u,
        stride[s.F],
      );
      return mixPose(run, hang({ ...s, k: 0, p: 0, v: v0 }), io((s.k + 3) / 3));
    }
    if (s.k <= n) {
      const h = hang(s);
      return s.k < 5 && mode !== "out" ? mixPose(ready(26), h, io(s.k / 5)) : h;
    }
    const i = s.k - n;
    if (mode !== "in") return arrive(i);
    // flat out along the floor
    return mixPose(
      hang({ ...s, p: 1, v: v1 }),
      {
        ...REST,
        h: 112,
        rot: PI / 2 - 0.08,
        bottom: 0.9,
        la: 1.2,
        ra: 0.9,
        lf: [0, 3],
        rf: [0, -3],
        turn: 0.3,
      },
      io(i / 4),
    );
  };
  const holds = (s: Shot) =>
    s.k >= (mode === "out" ? -2 : -99) && s.k <= n + (mode === "in" ? 0 : 3);
  plan.grip = (_p, s) =>
    holds(s) ? { la: 1.3, ra: 1.34, lc: 0, rc: 0, ll: 36, rl: 36 } : {};
  /** where the loose end of the rope is when nobody is on it */
  let grip = R - 110 * u;
  const loose = (s: Shot) => {
    if (s.k < 0) return 0;
    const i = s.k - n - (mode === "in" ? 0 : 3);
    return (
      a1 * 0.85 * exp(-i * 0.05) * cos(i * 0.3) * (mode === "in" ? 0 : 1) +
      (mode === "in" ? 0.34 * exp(-i * 0.05) * sin(i * 0.33) : 0)
    );
  };
  plan.set = (x) => {
    if (mode !== "out") perch(x, stage, [left[0] - 4 * u, left[1] + STAND], 90);
    if (mode !== "in")
      perch(x, stage, [right[0] + 18 * u, right[1] + STAND], 96);
    // what the rope hangs from
    ink(
      x,
      [
        [cx - 3, -10],
        [cx + 2, py / 2],
        [cx, py - 6],
      ],
      7,
      86,
      { from: 1, to: 0.8 },
    );
    lump(x, ring(cx, py, 7 * u, 10), 87, { w: 3.4, by: 2 });
    ink(
      x,
      Array.from({ length: 24 }, (_, i): P => [
        -20 + (i * (stage.w + 40)) / 23,
        g + 4 + sin(i) * 0.8,
      ]),
      4.5,
      5,
      { drift: 2, from: 1, to: 1 },
    );
  };
  plan.props = (x, s, him, _n, over) => {
    if (over) return;
    let end: P;
    if (him && holds(s)) {
      const b = body(him);
      end = [((b.tl[0] + b.tr[0]) / 2) * u, ((b.tl[1] + b.tr[1]) / 2) * u + 4];
      grip = hypot(end[0] - cx, end[1] - py);
    } else {
      const th = loose(s);
      end = [cx + grip * sin(th), py + grip * cos(th)];
    }
    ink(
      x,
      [[cx, py], [(cx + end[0]) / 2, (py + end[1]) / 2], end],
      5,
      88,
      { from: 1, to: 0.9, drift: 0.4 },
      PAL.stamp,
    );
    lump(x, ring(end[0], end[1] + 3, 5 * u, 8), 89, { w: 3, by: 2 });
  };
  const cues: Cue[] = [];
  if (mode === "out")
    cues.push(
      { f: lead - 3, name: "boing1", v: 0.6 },
      { f: lead, name: "rope" },
    );
  else cues.push({ f: 14, name: "creak", v: 0.5 }, { f: lead, name: "rope" });
  if (mode === "in")
    cues.push(
      { f: lead + n + 3, name: "flop" },
      { f: lead + n + 4, name: "skid", v: 0.7 },
    );
  else cues.push({ f: lead + n + 4, name: "land", v: 0.7 });
  plan.cues = cues;
  plan.puffs =
    mode === "in"
      ? [3, 6, 10].map((i) => ({
          f: lead + n + i,
          x: on(0)[0] + (out1 * (1 - 0.8 ** i)) / 0.2 - 40,
          y: g + 2,
          s: 62 - i * 3,
          len: 12,
        }))
      : [];
  return film(plan);
};

/** circ: the curve is a quarter of a circle, so it's a quarter pipe. */
export const pipe: Build = (stage, ease, n, mode) => {
  const u = stage.sc,
    g = stage.ground,
    BOARD = 9 * u,
    R = min(
      g - 150 * u - 26,
      (stage.xr - stage.xl) / (mode === "inOut" ? 2 : 1.25),
    ),
    // the middle of the circle the pipe is cut from
    cx =
      mode === "inOut"
        ? (stage.xl + stage.xr) / 2
        : mode === "in"
          ? stage.xl + R + 10
          : stage.xr - R - 10,
    cy = g - R,
    f0 = mode === "out" ? PI / 2 : 0,
    f1 = mode === "in" ? PI / 2 : PI,
    arc = (f1 - f0) * R,
    wall = (f: number, r = R - BOARD): P => [cx - r * cos(f), cy + r * sin(f)],
    path = (p: number) => wall(mix(f0, f1, p)),
    [v0, v1] = ends(ease, n),
    in0 = v0 * arc,
    out1 = v1 * arc,
    lead = mode === "out" ? clamp(ceil((cx + 120) / in0), 2, 10) : 24,
    tail =
      mode === "in" ? clamp(ceil((stage.w + 120 - cx) / out1), 2, 10) + 8 : 22;
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    path,
    back: (at) => (atan2(at[1] - cy, cx - at[0]) - f0) / (f1 - f0),
    free: (s) => {
      if (s.k < 0)
        return mode === "out" ? [cx + s.k * in0, g - BOARD] : wall(0);
      if (mode === "in") {
        const X = cx + (s.k - n) * out1;
        return X > stage.w + 110 ? null : [X, g - BOARD];
      }
      // over the lip and on to the deck
      const i = io((s.k - n) / 6);
      return [
        cx + R - BOARD + i * 46 * u,
        cy - BOARD * i - 30 * u * sin(PI * i),
      ];
    },
    pose: () => REST,
    wordOn: mode === "out" ? undefined : cy,
    rail: (p) => {
      const f = mix(f0, f1, p);
      return [wall(f, R + 22), [-cos(f), sin(f)]];
    },
    off: [
      mode === "out" ? [0, 1] : [-1, 0.3],
      mode === "in" ? [0, 1] : [1, 0.3],
    ],
  };
  const drop = inbetween(
    [
      [0, { h: 100, la: 0.5, ra: 0.5, turn: 0.4 }],
      [7, { h: 104, lean: 6, la: 0.9, ra: 0.9 }],
      // looks over the edge
      [13, { h: 88, lean: 16, bend: -6, bottom: 1.1, la: 0.2, ra: 0.2 }],
      [19, { h: 98, lean: -10, bend: 4, la: 1.1, ra: 1.1 }, "in"],
      [24, { h: 92, lean: 4, la: 0.8, ra: 0.8, bottom: 1.06 }],
    ],
    REST,
  );
  const up = inbetween(
    [
      [0, { h: 104, la: 1.1, ra: 1.1, turn: 0.4 }],
      [6, { h: 84, bottom: 1.14, lean: 8, la: 0.3, ra: 0.3 }, "out"],
      [11, { h: 108, lean: -3, la: 1.3, ra: 1.3, bottom: 0.94 }],
      [16, { h: 99, lean: 0 }],
      [22, { h: 100, la: 0.6, ra: 0.6, turn: 0.1 }],
    ],
    REST,
  );
  /** which way up he is: square to the wall, apart from the tipping in and the stepping off */
  const lie = (s: Shot) => {
    const f = mix(f0, f1, s.p),
      square = PI / 2 - f;
    if (s.k < 0) return mode === "out" ? 0 : 0;
    if (s.k > n) return mode === "in" ? 0 : square * (1 - io((s.k - n) / 5));
    const tip = mode === "out" ? 1 : io(clamp(s.k / max(3, n * 0.3)) ** 1.6);
    return square * tip;
  };
  plan.pose = (s) => {
    const v = (abs(s.v) * arc) / u,
      ride: Pose = {
        ...REST,
        h: 98 - min(26, v * 1.1),
        bottom: 1.04 + min(0.2, v * 0.008),
        lean: 4 + min(8, v * 0.3),
        la: 0.5 + min(0.5, v * 0.03),
        ra: 0.7 + min(0.4, v * 0.03),
        lf: [-5, 0],
        rf: [6, 0],
        turn: 0.45,
        rot: lie(s),
      };
    if (s.k < 0)
      return mode === "out"
        ? { ...ride, h: 76, bottom: 1.2, lean: 10, rot: 0 }
        : { ...drop(s.F), rot: 0 };
    if (s.k > n)
      return mode === "in"
        ? { ...ride, h: 74, bottom: 1.22, lean: -8, rot: 0 }
        : { ...up(s.k - n), rot: lie(s) };
    // weightless at the top
    const top = mode !== "in" ? clamp((s.t - 0.75) * 4) * clamp(1 - v / 6) : 0,
      p = mixPose(
        ride,
        { ...ride, h: 106, la: 1.15, ra: 1.15, bottom: 0.95 },
        top,
      );
    return s.k < 6 && mode !== "out"
      ? { ...mixPose(drop(24), p, io(s.k / 6)), rot: lie(s) }
      : p;
  };
  plan.set = (x) => {
    // the wood: a deck either side, as far as the pipe goes
    const face: P[] = [],
      a = mode === "out" ? PI / 2 : 0,
      b = mode === "in" ? PI / 2 : PI;
    for (let i = 0; i <= 30; i++) face.push(wall(mix(a, b, i / 30), R));
    const shape: P[] = [
      ...(mode === "out" ? [[-40, g] as P] : [[-40, cy] as P]),
      ...face,
      ...(mode === "in" ? [[stage.w + 40, g] as P] : [[stage.w + 40, cy] as P]),
      [stage.w + 40, g + 14],
      [-40, g + 14],
    ];
    x.fillStyle = WOOD;
    x.beginPath();
    shape.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
    x.fill();
    x.fillStyle = PAL.shade;
    x.beginPath();
    [...face, ...face.map(([X, Y]): P => [X + 9, Y + 12]).reverse()].forEach(
      (q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)),
    );
    x.fill();
    const top: P[] = [
      ...(mode === "out"
        ? [[-40, g + 3] as P]
        : [[-40, cy] as P, [cx - R - 60, cy + 1] as P]),
      ...face,
      ...(mode === "in"
        ? [[stage.w + 40, g + 3] as P]
        : [[cx + R + 60, cy + 1] as P, [stage.w + 40, cy] as P]),
    ];
    x.fillStyle = PAL.ink;
    ink(x, top, 5.5, 60, { from: 1, to: 1, drift: 1 });
    // boards in the decks
    const posts = [
      ...(mode !== "out" ? [cx - R - 70, cx - R - 190, cx - R - 310] : []),
      ...(mode !== "in" ? [cx + R + 70, cx + R + 190, cx + R + 310] : []),
    ];
    for (const X of posts)
      if (X > 0 && X < stage.w)
        ink(
          x,
          [
            [X, cy + 8],
            [X + 2, (cy + g) / 2],
            [X, g - 4],
          ],
          2.4,
          X,
          { from: 0.6, to: 0.3 },
          "#a9c9b0",
        );
    ink(
      x,
      [
        [-40, g + 5],
        [stage.w / 2, g + 6],
        [stage.w + 40, g + 5],
      ],
      4.5,
      5,
      { from: 1, to: 1, drift: 2 },
    );
  };
  // the board goes wherever his feet go
  let rolled = 0;
  plan.props = (x, s, him, _n, over) => {
    if (over || !him) return;
    const at = planAct.anchor(s.F)!,
      c = cos(him.rot),
      sn = sin(him.rot),
      to = (dx: number, dy: number): P => [
        at[0] + dx * c - dy * sn,
        at[1] + dx * sn + dy * c,
      ];
    rolled = s.p * arc;
    ink(
      x,
      [
        to(-34 * u, -1 * u),
        to(-26 * u, 2 * u),
        to(26 * u, 2 * u),
        to(36 * u, -3 * u),
      ],
      5.5,
      63,
      { from: 0.8, to: 0.8 },
    );
    for (const d of [-20, 20]) {
      const w = to(d * u, 5.5 * u);
      wheel(x, w[0], w[1], 4 * u, rolled / (4 * u), 64);
    }
  };
  const cues: Cue[] = [];
  if (mode === "out") cues.push({ f: 0, name: "wheels", v: 0.8 });
  else
    cues.push(
      { f: 13, name: "creak", v: 0.4 },
      { f: lead + round(n * 0.25), name: "wheels", v: 0.8 },
    );
  if (mode !== "in") cues.push({ f: lead + n + 5, name: "land", v: 0.6 });
  plan.cues = cues;
  const planAct = film(plan);
  return planAct;
};

/** bounce: falls in from above and bounces. In is a trampoline: small hops that turn into a big one. */
export const bounce: Build = (stage, ease, n, mode) => {
  const u = stage.sc,
    g = stage.ground,
    X = stage.tall ? stage.w * 0.5 : (stage.xl + stage.xr) / 2 + 60,
    NET = g - 40 * u,
    SHELF = 150 * u + 34,
    // on the way there and back he ends up under a shelf, the wrong way up
    y0 = mode === "out" ? SHELF : NET,
    y1 = mode === "out" ? g : mode === "in" ? SHELF : 34,
    side = mode === "out" ? -150 * u : mode === "in" ? 150 * u : 0,
    span = abs(y1 - y0) / u,
    lead = 24,
    tail = 26,
    path = (p: number): P => [
      mode === "out"
        ? X + side * (1 - p) ** 2
        : X + side * p * p * (p > 1 ? 0 : 1),
      mix(y0, y1, p),
    ],
    RAIL =
      X - (mode === "inOut" ? 150 : 120) * u - (mode === "out" ? 150 * u : 0);
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    path,
    back: (at) => (at[1] - y0) / (y1 - y0),
    free: (s) => (s.k < 0 ? path(0) : path(1)),
    pose: () => REST,
    rail: (p) => [
      [RAIL, mix(y0, y1, p)],
      [1, 0],
    ],
    off: [
      [-1, 0],
      [-1, 0],
    ],
  };
  const shots = Array.from({ length: lead + n + tail + 1 }, (_, F) =>
    shotAt(plan, F),
  );
  // where he touches: the frames either side of each turn, and how hard he was going
  const hits: { k: number; hard: number; at: number }[] = [];
  for (let k = 1; k < n; k++) {
    const a = shots[lead + k - 1],
      b = shots[lead + k],
      c = shots[lead + k + 1],
      wall = b.p > 0.5 ? 1 : 0,
      turned = wall ? b.p >= a.p && b.p > c.p : b.p <= a.p && b.p < c.p;
    if (turned && abs(b.p - wall) < 0.05)
      hits.push({
        k,
        hard: max(abs(b.p - a.p), abs(c.p - b.p)) * span,
        at: wall,
      });
  }
  if (mode !== "in")
    hits.push({
      k: n,
      hard: abs(shots[lead + n].p - shots[lead + n - 1].p) * span,
      at: 1,
    });
  if (mode !== "out")
    hits.unshift({ k: 0, hard: abs(shots[lead + 1].p) * span * 2 + 3, at: 0 });
  const edge = inbetween(
    [
      [0, { h: 100, turn: mode === "out" ? 0.3 : 0, la: 0.4, ra: 0.4 }],
      [6, { h: 96, lean: 7 }],
      // has a look at how far down it is
      [12, { h: 86, lean: 18, bend: -6, bottom: 1.1, la: -0.2, ra: 0.1 }],
      [17, { h: 100, lean: -8, bend: 3, la: 1.0, ra: 1.0 }, "in"],
      [24, { h: 104, lean: 9, bottom: 0.95, la: 0.7, ra: 0.7, rf: [6, -6] }],
    ],
    REST,
  );
  const spring = inbetween(
    [
      [0, { h: 100, la: 0.6, ra: 0.6 }],
      [8, { h: 94, bottom: 1.06, la: 0.3, ra: 0.3 }],
      [14, { h: 104, bottom: 0.96, la: 0.9, ra: 0.9 }],
      [19, { h: 96 }, "in"],
      [24, { h: 70, bottom: 1.24, top: 1.08, la: -0.3, ra: -0.3 }],
    ],
    REST,
  );
  const done = inbetween(
    [
      [0, { h: 100 }],
      [5, { h: 106, la: 1.25, ra: 1.25, bottom: 0.95 }],
      [12, { h: 99, la: 1.1, ra: 1.1 }],
      [26, { h: 100, la: 0.45, ra: 0.45 }],
    ],
    REST,
  );
  const shrug = inbetween(
    [
      [0, { h: 100, la: 0.3, ra: 0.3 }],
      [8, { turn: 0 }],
      [13, { h: 94, la: 1.15, ra: 1.15, top: 1.1 }, "out"],
      [20, {}, "in"],
      [26, { h: 100, la: 0.3, ra: 0.3, top: 1 }],
    ],
    REST,
  );
  const flip = (s: Shot) =>
    mode === "inOut" ? PI * io((s.k / n - 0.4) / 0.2) : 0;
  plan.pose = (s) => {
    if (s.k < 0) return mode === "out" ? edge(s.F) : spring(s.F);
    const v = s.v * span * (y1 > y0 ? 1 : -1),
      // towards whatever he will hit next
      falling = mode === "inOut" && s.t > 0.5 ? -v : v,
      air: Pose = {
        ...REST,
        h: 100 + min(32, abs(v) * 1.5),
        bottom: 1 - min(0.2, abs(v) * 0.012),
        top: 1 - min(0.1, abs(v) * 0.006),
        lf: [-3, falling > 0 ? min(8, falling * 0.5) : -min(6, -falling * 0.3)],
        rf: [3, falling > 0 ? min(6, falling * 0.4) : -min(8, -falling * 0.4)],
        la: 0.5,
        ra: 0.5,
        rot: flip(s) + (mode === "inOut" ? 0 : clamp(v * 0.004, -0.1, 0.1)),
        turn: mode === "out" ? 0.2 : 0,
      };
    let p = air;
    for (const h of hits) {
      const w = exp(-(((s.k - h.k) / 0.95) ** 2)) * clamp(h.hard / 9, 0.15, 1);
      if (w > 0.02)
        p = mixPose(
          p,
          {
            ...air,
            h: 50,
            bottom: 1.34,
            top: 1.16,
            la: 0,
            ra: 0,
            lf: [-4, 0],
            rf: [4, 0],
          },
          w,
        );
    }
    if (s.k > n) {
      const i = s.k - n,
        end = mode === "inOut" ? { ...shrug(i), rot: PI } : done(i),
        q = exp(-i * 0.3) * cos(i * 0.8);
      return mixPose(
        p,
        { ...REST, ...end, h: (end.h ?? 100) - 14 * q },
        io(i / 3),
      );
    }
    if (s.k < 4 && mode === "out") return mixPose(edge(24), p, io(s.k / 4));
    return p;
  };
  // the net gives under him and wobbles after
  const sag: number[] = [];
  {
    let at = 0,
      vel = 0;
    shots.forEach((s) => {
      const hit = mode !== "out" && hits.find((h) => h.at === 0 && h.k === s.k);
      if (hit) vel += min(14, 3 + hit.hard * 0.9);
      if (s.k < 0 && mode !== "out") at = mix(at, s.F > 19 ? 9 : 3, 0.4);
      vel += -at * 0.5 - vel * 0.3;
      at += vel;
      sag.push(at);
    });
  }
  plan.set = (x) => {
    ink(
      x,
      Array.from({ length: 24 }, (_, i): P => [
        -20 + (i * (stage.w + 40)) / 23,
        g + 4 + sin(i) * 0.8,
      ]),
      4.5,
      5,
      { drift: 2, from: 1, to: 1 },
    );
    if (mode === "inOut") {
      // a shelf with nothing on it, yet
      for (const d of [-1, 1])
        ink(
          x,
          [
            [X + d * 70 * u, -10],
            [X + d * 70 * u, 14],
          ],
          6,
          95 + d,
          { from: 1, to: 0.9 },
        );
      block(
        x,
        [
          [X - 100 * u, 14],
          [X + 100 * u, 14],
          [X + 100 * u, 14 + 10 * u],
          [X - 100 * u, 14 + 10 * u],
        ],
        97,
        { w: 4.4, by: 3 },
      );
    } else perch(x, stage, [X + side, SHELF], 92);
  };
  plan.props = (x, s, him, _n, over) => {
    if (over) return;
    if (mode !== "out") {
      const d = sag[s.F] ?? 0,
        w = 86 * u;
      for (const sd of [-1, 1]) {
        ink(
          x,
          [
            [X + sd * (w + 8 * u), g + 3],
            [X + sd * w, NET + 2],
          ],
          6,
          100 + sd,
          { from: 0.9, to: 0.9 },
        );
        // springs
        ink(
          x,
          [
            [X + sd * w, NET],
            [X + sd * (w - 9 * u), NET + 3 + d * 0.15],
            [X + sd * (w - 18 * u), NET + d * 0.3],
          ],
          3,
          102 + sd,
          { from: 0.9, to: 0.9 },
          PAL.stamp,
        );
      }
      ink(
        x,
        [
          [X - w + 18 * u, NET + d * 0.3],
          [X - w * 0.4, NET + d * 0.85],
          [X, NET + d],
          [X + w * 0.4, NET + d * 0.85],
          [X + w - 18 * u, NET + d * 0.3],
        ],
        6,
        105,
        { from: 0.9, to: 0.9 },
      );
    }
    // his shadow, smaller the higher he is
    if (him && mode !== "inOut") {
      const at = act.anchor(s.F)!,
        floor = mode === "out" ? g : abs(at[0] - X) < 90 * u ? NET : SHELF,
        high = clamp((floor - at[1]) / (span * u));
      if (floor !== SHELF) {
        x.fillStyle = PAL.shade;
        x.globalAlpha = 0.9 - 0.5 * high;
        x.beginPath();
        x.ellipse(
          at[0],
          floor + 5,
          44 * u * (1 - 0.5 * high),
          5 * u * (1 - 0.4 * high),
          0,
          0,
          7,
        );
        x.fill();
        x.globalAlpha = 1;
      }
    }
  };
  const cues: Cue[] = [],
    puffs: Puff[] = [],
    bumps: Bump[] = [];
  hits.forEach((h) => {
    const vol = clamp(h.hard / 12, 0.2, 1);
    if (mode === "out" || (mode === "inOut" && h.at === 1)) {
      cues.push({
        f: lead + h.k,
        name: "land",
        v: vol,
      });
      if (mode === "out") {
        puffs.push({
          f: lead + h.k,
          x: X,
          y: g + 2,
          s: 30 + 70 * vol,
          len: 12,
        });
        bumps.push({ f: lead + h.k, x: X - 300, force: 0.2 * vol });
      }
    } else {
      // the mat every time, and the springs as well when he really goes
      cues.push({ f: lead + h.k, name: "bounce", v: vol });
      if (vol > 0.7) cues.push({ f: lead + h.k, name: "spring", v: 0.5 });
    }
  });
  if (mode === "out") cues.unshift({ f: 12, name: "creak", v: 0.4 });
  if (mode === "inOut") cues.push({ f: lead + n + 13, name: "shrug", v: 0.7 });
  plan.cues = cues;
  plan.puffs = puffs;
  plan.bumps = bumps;
  const act = film(plan);
  return act;
};
