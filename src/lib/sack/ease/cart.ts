import { inbetween, mixPose } from "../act";
import { REST, type P, type Pose } from "../draw";
import { clamp, io, mix, type Ctx } from "../kit";
import { block, ink, lump, ring, wheel } from "./props";
import { strides, walk } from "./runner";
import { film, reach, shotAt, type Cue, type Plan, type Stage } from "./stage";
import { ends, GONE, peek, PEEK, track, type Build } from "./tools";

const { abs, cos, min, PI, round, sin } = Math;

/** The cart, standing with the back of its deck at X. */
function drawCart(
  x: Ctx,
  { ground: g, sc: u }: Stage,
  X: number,
  level: number,
) {
  const top = g - 15 * u,
    len = 96 * u;
  // the post he pushes on, with the dial that says how hard
  ink(
    x,
    [
      [X + 5 * u, top],
      [X + 1 * u, g - 52 * u],
      [X - 3 * u, g - 88 * u],
    ],
    5.5,
    21,
    { from: 0.9, to: 0.9 },
  );
  ink(
    x,
    [
      [X - 13 * u, g - 87 * u],
      [X + 7 * u, g - 89 * u],
    ],
    7,
    22,
    { from: 0.8, to: 0.8 },
  );
  const d: P = [X + 14 * u, g - 58 * u],
    a = PI * (1.12 + 0.25 * level);
  lump(x, ring(d[0], d[1], 11 * u, 12), 23, { w: 3.4, by: 3 });
  for (let i = 1; i <= 4; i++) {
    const b = PI * (1.12 + 0.25 * i);
    ink(
      x,
      [
        [d[0] + cos(b) * 7 * u, d[1] + sin(b) * 7 * u],
        [d[0] + cos(b) * 9.5 * u, d[1] + sin(b) * 9.5 * u],
      ],
      2,
      24 + i,
      { from: 0.9, to: 0.9 },
    );
  }
  ink(
    x,
    [
      [d[0] - cos(a) * 2 * u, d[1] - sin(a) * 2 * u],
      [d[0] + cos(a) * 8 * u, d[1] + sin(a) * 8 * u],
    ],
    3.2,
    29,
    { from: 1, to: 0.4 },
  );
  block(
    x,
    [
      [X, top],
      [X + len, top],
      [X + len + 3 * u, top + 6 * u],
      [X - 2 * u, top + 6 * u],
    ],
    31,
    { w: 4.2, by: 3 },
  );
  for (const wx of [X + 17 * u, X + len - 17 * u])
    wheel(x, wx, g - 7.5 * u, 7.5 * u, X / (7.5 * u), 33);
}

/** power: a cart. He leans on it until it goes, or kicks off and rides it to a stop. */
export const cart: Build = (stage, ease, n, mode, level = 2) => {
  const u = stage.sc,
    g = stage.ground,
    T = track(stage, ease, n, {
      left: mode === "out" ? 0 : -40,
      right: mode === "in" ? (stage.tall ? 150 : 60) : 0,
    }),
    span = T.span / u,
    [, v1] = ends(ease, n),
    BEHIND = -92 * u,
    ON = 48 * u,
    DECK = 15 * u,
    lead = mode === "out" ? 20 : 22,
    // on the way there and back he jumps on about half way
    hop = mode === "inOut" ? round(n * 0.5) - 1 : n + 1,
    HOP = 7,
    out1 = v1 * T.span,
    // frames until he has ridden out of the picture
    gone = clamp(
      Math.ceil((stage.w + 90 - T.x2 - ON + BEHIND) / out1),
      HOP,
      26,
    ),
    tail = mode === "in" ? gone + GONE + PEEK + 10 : 16;
  /** how far on to the cart he is, 0 behind it and 1 standing on it */
  const aboard = (k: number) => (mode === "out" ? 1 : clamp((k - hop) / HOP)),
    off = (k: number) => mix(BEHIND, ON, io(aboard(k))),
    lift = (k: number) => {
      const a = aboard(k);
      return DECK * io(clamp(a * 1.4)) + 26 * u * sin(PI * a) * (a < 1 ? 1 : 0);
    };
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    path: T.path,
    back: T.back,
    rise: (s) => lift(s.k),
    free: (s) => {
      if (s.k < 0) return [T.x1, g - lift(0)];
      if (mode !== "in") return [T.x2, g - DECK];
      // the cart keeps going, and he gets on it
      const i = s.k - n;
      if (i <= gone)
        return [T.x2 - BEHIND + out1 * i + off(s.k), g - lift(s.k)];
      // and a moment later he looks back in to see where it went
      return i < gone + GONE ? null : [peek(stage, i - gone - GONE).x, g];
    },
    pose: () => REST,
  };
  const shots = Array.from({ length: lead + n + tail + 1 }, (_, F) =>
      shotAt(plan, F),
    ),
    stride = strides(shots, span),
    cartAt = (s: { k: number; p: number }) =>
      s.k < 0
        ? T.x1 - off(0)
        : s.k <= n
          ? T.path(s.p)[0] - off(s.k)
          : mode === "in"
            ? T.x2 - BEHIND + out1 * (s.k - n)
            : T.x2 - ON;

  const lean = inbetween([
    [0, { ...REST, turn: 0.4, lean: 4 }],
    [4, { h: 105, lean: -2, la: 0.6 }],
    [
      9,
      {
        h: 96,
        lean: 15,
        rot: 0.2,
        bend: -4,
        lf: [-8, 0],
        la: -0.3,
        turn: 0.45,
      },
      "in",
    ],
    [
      12,
      {
        h: 104,
        lean: 17,
        rot: 0.42,
        bend: -7,
        lf: [-12, 0],
        rf: [-3, -12],
        la: -0.5,
      },
    ],
  ]);
  const kick = inbetween([
    [0, { ...REST, h: 97, turn: 0.4, la: 0.45, ra: 0.45 }],
    [5, { h: 94, lean: 3, lf: [-8, 15] }],
    [
      12,
      {
        h: 77,
        lean: -18,
        bend: 7,
        bottom: 1.16,
        lf: [11, 15],
        la: -0.5,
        ra: 0.95,
      },
      "out",
    ],
    [17, { h: 74, lean: -21 }, "in"],
    [
      20,
      {
        h: 116,
        lean: 25,
        bend: -5,
        bottom: 0.88,
        lf: [-36, 11],
        la: 0.95,
        ra: -0.3,
      },
      "out",
    ],
    [24, { h: 104, lean: 14, lf: [-22, 3] }],
    [
      28,
      { h: 96, lean: 6, bend: 0, bottom: 1.04, lf: [0, 0], la: 0.45, ra: 0.45 },
    ],
  ]);
  const settle = inbetween([
    [
      0,
      { ...REST, h: 96, turn: 0.4, lean: 9, la: 0.5, ra: 0.5, bottom: 1.04 },
      "out",
    ],
    [4, { lean: -7, h: 101, la: 0.8, ra: 0.2 }],
    [9, { lean: 3, h: 98, la: 0.4, ra: 0.5 }],
    [14, { ...REST, turn: 0.2 }],
  ]);
  /** on the deck: thrown about by whatever the cart does under him */
  const ride = (s: { a: number; v: number; F: number }): Pose => {
    const a = s.a * span,
      v = abs(s.v * span);
    return {
      ...REST,
      h: 97 - min(12, v * 0.5) - min(8, abs(a) * 3),
      bottom: 1.05 + min(0.12, v * 0.006),
      lean: clamp(-a * 11, -22, 24) - min(5, v * 0.2),
      bend: clamp(a * 4, -6, 6),
      la: 0.5 + min(0.5, v * 0.03),
      ra: 0.5 + min(0.5, v * 0.03),
      turn: 0.4,
    };
  };
  /** behind it: all his weight on the post until it moves, then running to keep up */
  // twice before it gives, a foot goes out from under him
  const SLIPS = [lead - 11, lead - 4, lead + Math.round(n * 0.12)],
    slipped = (F: number) => {
      let w = 0;
      for (const f of SLIPS)
        if (F >= f && F < f + 4) w = [1, 0.8, 0.45, 0.15][F - f];
      return w;
    };
  /** behind it: one long line from the back foot to the hands, legs driving, until it rolls and he has to run */
  const push = (s: { v: number; a: number; F: number }): Pose => {
    const v = abs(s.v * span),
      rolling = clamp(v / 6),
      // while it won't move his feet go on working, and get nowhere
      step = walk(
        stride[s.F] + s.F * 0.085 * (1 - rolling),
        0.45 + 0.5 * rolling,
      ),
      slip = slipped(s.F) * (1 - rolling);
    return {
      ...step,
      h: step.h + 6 - 13 * slip,
      lean: 17 + 5 * rolling + (s.F % 4 < 2 ? 1 : -1) * (1 - rolling),
      rot: 0.42 - 0.1 * rolling + 0.09 * slip,
      bend: -7 + 3 * rolling,
      bottom: step.bottom + 0.04,
      lf: [step.lf[0] - 9 - 17 * slip, step.lf[1] * (1 - slip)],
      // leaning this far, the front foot would be through the floor
      rf: [step.rf[0] - 3 - 6 * slip, step.rf[1] - 12],
      la: -0.5,
      turn: 0.45,
    };
  };
  plan.pose = (s) => {
    if (mode === "out") {
      if (s.k < 0) return kick(s.F);
      if (s.k > n) return settle(s.k - n);
      return mixPose(kick(s.F), ride(s), io((s.k - 3) / 6));
    }
    if (s.k < 0) return mixPose(lean(s.F), push(s), io((s.F - 9) / 4));
    const i = s.k - n;
    if (mode === "in" && i >= gone + GONE)
      return peek(stage, i - gone - GONE).pose;
    const a = aboard(s.k);
    if (a <= 0) return push(s);
    const on =
      s.k > n && mode === "inOut"
        ? settle(s.k - n)
        : s.k > n
          ? { ...ride(s), lean: -8, ra: 1.25, rl: 36, h: 102 }
          : ride(s);
    if (a >= 1) return on;
    // the jump: off the back foot, knees up, down on to the deck
    return mixPose(
      mixPose(
        push(s),
        {
          ...REST,
          h: 112,
          lean: 12,
          bottom: 0.86,
          lf: [-6, -8],
          rf: [3, -10],
          la: 0.9,
          ra: 0.9,
          turn: 0.4,
        },
        io(a * 2),
      ),
      { ...on, h: 84, bottom: 1.16 },
      io(a * 2 - 1),
    );
  };
  // one hand stays on the post for as long as he is behind it
  plan.grip = (p, s) => {
    if (mode === "out" || aboard(s.k) > 0.15) return {};
    return reach(p, "r", [cartAt(s) - 5 * u, g - 87 * u], u);
  };
  /** a wheel comes back without the cart */
  const stray = (i: number) => {
    const t = clamp((i - gone - GONE - 5) / 22);
    return t <= 0
      ? null
      : { x: stage.w + 30 - 250 * u * (1 - (1 - t) ** 2.2), t };
  };
  plan.props = (x, s, _him, _n, over) => {
    if (over) return;
    const i = s.k - n;
    if (mode !== "in" || i <= gone + 3)
      return drawCart(x, stage, cartAt(s), level);
    const w = stray(i);
    if (!w) return;
    // it rolls in, slows, and falls over
    const down = io((w.t - 0.8) / 0.2),
      r = 7.5 * u;
    x.save();
    x.translate(w.x, g - r * (1 - 0.72 * down));
    x.scale(1, 1 - 0.72 * down);
    wheel(x, 0, 0, r, w.x / r, 33);
    x.restore();
  };
  const first = shots.find((s) => s.k > 0 && abs(s.v * span) > 1.5),
    cues: Cue[] = [];
  if (mode === "out")
    cues.push(
      { f: lead, name: "step" },
      { f: lead + 1, name: "wheels", v: 0.8 },
      { f: lead + n + 2, name: "tap", v: 0.5 },
    );
  else {
    cues.push(
      { f: 12, name: "grunt", v: 0.7 },
      { f: lead - 2, name: "strain", v: 0.6 },
      { f: first?.F ?? lead, name: "wheels", v: 0.8 },
    );
    const up = lead + (mode === "in" ? n + 1 : hop) + HOP;
    cues.push({ f: up, name: "land", v: 0.6 });
    for (const f of SLIPS.slice(0, 2))
      cues.push({ f, name: "scrabble", v: 0.8 });
    if (mode === "in")
      cues.push(
        { f: lead + n + gone + 6, name: "clank", v: 0.5 },
        { f: lead + n + gone + GONE + 2, name: "shrug", v: 0.5 },
      );
  }
  plan.cues = cues;
  plan.puffs =
    mode === "out"
      ? [{ f: lead, x: T.x1 - 60 * u, y: g + 2, s: 44, len: 10 }]
      : SLIPS.slice(0, 2).map((f) => ({
          f,
          x: T.x1 - 26 * u,
          y: g + 2,
          s: 34,
          len: 9,
        }));
  return film(plan);
};
