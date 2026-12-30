import { mixPose } from "../act";
import { body, brush, curve, REST, type P, type Pose } from "../draw";
import { clamp, io, PAL, type Ctx } from "../kit";
import type { Shot } from "./stage";

/**
 * How he gets along the ground when nothing carries him. He has no legs, so the two bottom corners do the
 * walking. The cycle is eight drawings, set by hand, and which one is up depends on how far he has come,
 * so a foot that is down stays where it was put.
 */

const { abs, cos, min, PI, sign, sin } = Math;

/** how far he travels in one whole cycle, at a stride of 1 */
const CYCLE = 68;

type Step = {
  /** the foot in front at the start of the cycle, then the other */
  near: P;
  far: P;
  h: number;
  bottom: number;
  bend: number;
  lean: number;
  rot: number;
  /** which way the near arm is thrown, the far one goes the other way */
  arm: number;
};
// contact, down, passing, up, and the same again on the other foot
const HALF: Step[] = [
  {
    near: [22, 0],
    far: [-21, -4],
    h: 96,
    bottom: 1.04,
    bend: -3,
    lean: 9,
    rot: 0.03,
    arm: -0.6,
  },
  {
    near: [11, 0],
    far: [-23, -13],
    h: 84,
    bottom: 1.16,
    bend: -8,
    lean: 13,
    rot: 0.07,
    arm: -0.35,
  },
  {
    near: [0, 0],
    far: [-2, -21],
    h: 100,
    bottom: 0.98,
    bend: 4,
    lean: 8,
    rot: 0,
    arm: 0.1,
  },
  {
    near: [-13, 0],
    far: [16, -12],
    h: 113,
    bottom: 0.9,
    bend: 7,
    lean: 14,
    rot: -0.05,
    arm: 0.5,
  },
];
const WALK: Step[] = [
  ...HALF,
  ...HALF.map((s) => ({ ...s, near: s.far, far: s.near, arm: -s.arm })),
];

/** How far round the cycle he is on each frame, from the distance covered. */
export function strides(shots: Shot[], reach: number) {
  const out: number[] = [];
  let at = 0;
  shots.forEach((s, i) => {
    const d = i ? (s.p - shots[i - 1].p) * reach : 0;
    at += d / (CYCLE * stretch(abs(d)));
    out.push(at);
  });
  return out;
}
/** the faster he goes, the longer the steps */
const stretch = (fast: number) => clamp(0.42 + fast / 15, 0.42, 1.5);

/**
 * What stopping does to the cloth. Braking throws the top of him back; once he has stopped it comes on
 * past him and takes a few drawings to settle.
 */
export function sways(shots: Shot[], reach: number) {
  const out: number[] = [];
  let at = 0,
    vel = 0;
  for (const s of shots) {
    const push = clamp(s.a * abs(reach) * 5.5, -26, 26);
    vel += (push - at) * 0.34 - vel * 0.3;
    at += vel;
    out.push(at);
  }
  return out;
}

const blend = (a: Step, b: Step, t: number): Step => {
  const m = (x: number, y: number) => x + (y - x) * t;
  return {
    near: [m(a.near[0], b.near[0]), m(a.near[1], b.near[1])],
    far: [m(a.far[0], b.far[0]), m(a.far[1], b.far[1])],
    h: m(a.h, b.h),
    bottom: m(a.bottom, b.bottom),
    bend: m(a.bend, b.bend),
    lean: m(a.lean, b.lean),
    rot: m(a.rot, b.rot),
    arm: m(a.arm, b.arm),
  };
};

/** One drawing of the walk. size is the length of the stride against the longest. */
export function walk(phase: number, size: number, dir = 1): Pose {
  const u = (((phase % 1) + 1) % 1) * 8,
    i = Math.floor(u),
    k = blend(WALK[i], WALK[(i + 1) % 8], u - i),
    s = 0.35 + 0.65 * size;
  return {
    ...REST,
    h: 100 + (k.h - 100) * s,
    bottom: 1 + (k.bottom - 1) * s,
    bend: dir * k.bend * s,
    lean: dir * k.lean * (0.5 + 0.5 * size),
    rot: dir * k.rot * s,
    // seen from a little to one side, the near foot is his right going right
    rf: [dir * k.near[0] * size, k.near[1] * s],
    lf: [dir * k.far[0] * size, k.far[1] * s],
    ra: 0.2 + k.arm * s,
    la: 0.2 - k.arm * s,
    turn: dir * 0.42,
  };
}

/** how much of a scramble his feet are in, 0 to 1 */
export const scrambling = (s: Shot, reach: number) => {
  const v = s.v * abs(reach),
    a = s.a * abs(reach);
  return clamp((abs(v) - 19) / 9) * (a * sign(v) > -0.9 ? 1 : 0);
};

export function runPose(
  s: Shot,
  /** distance from A to B in his own units, negative when B is to the left */
  reach: number,
  phase: number,
  sway = 0,
): Pose {
  const dir = sign(reach) || 1,
    v = s.v * abs(reach),
    a = s.a * abs(reach),
    fast = abs(v),
    going = sign(v) || 1,
    moving = clamp(fast / 2.2),
    stand: Pose = {
      ...REST,
      lean: dir * sway,
      bend: -dir * sway * 0.3,
      h: 100 - min(7, abs(sway) * 0.25),
      turn: dir * 0.3,
    };
  const step = walk(phase, clamp(stretch(fast) / 1.5), dir);
  let p: Pose = mixPose(
    stand,
    {
      ...step,
      lean: step.lean * going + dir * (clamp(a * 5, -9, 12) + sway * 0.4),
    },
    moving,
  );
  // too quick for steps: laid out along the way he is going, feet a blur under him
  const dash = scrambling(s, reach);
  if (dash > 0) {
    const flick = s.F % 2 ? 1 : -1;
    p = mixPose(
      p,
      {
        ...REST,
        h: 116,
        lean: dir * going * 30,
        bend: dir * going * 5,
        rot: dir * going * 0.16,
        bottom: 0.9,
        top: 0.88,
        la: -0.7,
        ra: -0.5,
        lf: [dir * going * (flick > 0 ? -16 : 8), flick > 0 ? -7 : -1],
        rf: [dir * going * (flick > 0 ? 12 : -12), flick > 0 ? 0 : -9],
        turn: dir * 0.45,
      },
      dash,
    );
  }
  // braking hard: both heels in, thrown back
  // not while he is still backing off for a run-up: that is a turn, not a stop
  const skid =
    clamp((-a * going - 0.7) / 1.5) * clamp((fast - 2.5) / 5) * clamp(s.p * 25);
  if (skid > 0)
    p = mixPose(
      p,
      {
        ...REST,
        h: 84,
        lean: -dir * going * 21,
        bend: dir * going * 10,
        bottom: 1.14,
        top: 1.12,
        la: 0.25,
        ra: 0.1,
        lf: [dir * going * 5, 0],
        rf: [dir * going * 8, 0],
        turn: dir * 0.45,
      },
      skid,
    );
  // past the mark and nearly stopped: on his toes, arms going round
  const over = (s.p - 1) * abs(reach),
    teeter = clamp(over / 5) * clamp(1 - fast / 3.5);
  if (teeter > 0)
    p = mixPose(
      p,
      {
        ...REST,
        h: 110,
        lean: dir * (20 + 6 * sin(s.F * 1.3)),
        bend: -dir * 9,
        bottom: 0.86,
        la: 0.3 + 1.15 * sin(s.F * 1.05),
        ra: 0.3 + 1.15 * sin(s.F * 1.05 + PI),
        ll: 36,
        rl: 36,
        lf: [-dir * 4, -5 - 3 * sin(s.F * 1.3)],
        rf: [dir * 5, 0],
        turn: dir * 0.4,
      },
      teeter,
    );
  // behind the start: gathering himself to go
  const under = -s.p * abs(reach),
    coil = clamp(under / 6) * clamp(1 - fast / 5);
  if (coil > 0)
    p = mixPose(
      p,
      {
        ...REST,
        h: 76,
        lean: dir * 10,
        bend: -dir * 5,
        bottom: 1.2,
        top: 1.04,
        la: -0.4,
        ra: 0.1,
        lf: [-dir * 9, 0],
        rf: [dir * 6, 0],
        turn: dir * 0.45,
      },
      io(coil),
    );
  return p;
}

/** His feet when they are going too fast to draw one at a time: two more of them, big, going round, and the line they leave. */
export function scramble(
  x: Ctx,
  p: Pose,
  sc: number,
  n: number,
  amount: number,
  dir = 1,
) {
  if (amount < 0.15) return;
  const b = body(p),
    cx = ((b.bl[0] + b.br[0]) / 2) * sc,
    cy = Math.max(b.bl[1], b.br[1]) * sc - 13 * sc,
    rx = 34 * sc,
    ry = 8 * sc,
    turn = n * 2.4;
  // the wheel of them, drawn once round
  const round: P[] = [];
  for (let a = 0; a < PI * 1.7; a += 0.3)
    round.push([cx + cos(a + turn) * rx, cy + sin(a + turn) * ry + 3 * sc]);
  x.fillStyle = PAL.ink;
  brush(x, round, 3, n, { from: 0.9, to: 0.05 });
  for (const half of [0, PI]) {
    const a = turn + half,
      at: P = [cx + cos(a) * rx * 0.8, cy + sin(a) * ry],
      // a corner of the sack, knot leading
      toe: P = [
        at[0] + dir * 20 * sc * cos(a),
        at[1] + 7 * sc * sin(a) + 2 * sc,
      ],
      l = curve(
        [
          [at[0] - 9 * sc * dir, at[1] - 9 * sc],
          [at[0] + 3 * sc * dir, at[1] - 7 * sc],
          toe,
          [at[0] + 2 * sc * dir, at[1] + 5 * sc],
          [at[0] - 10 * sc * dir, at[1] + 3 * sc],
        ],
        6,
      );
    x.fillStyle = PAL.cloth;
    x.beginPath();
    l.forEach((q, k) => (k ? x.lineTo(...q) : x.moveTo(...q)));
    x.fill();
    x.fillStyle = PAL.ink;
    brush(x, l, 4.2, n * 3 + half, { from: 0.7, to: 0.7 });
  }
}
