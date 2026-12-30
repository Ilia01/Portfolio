import { mixPose, pace } from "../act";
import { REST, type Pose } from "../draw";
import { clamp } from "../kit";
import type { Shot } from "./stage";

/** How he gets along the ground when nothing carries him: stands, steps, runs, skids, teeters. */

const { abs, sign, sin, PI, min } = Math;

/** How far round his stride he is on each frame, from the distance covered. */
export function strides(shots: Shot[], reach: number) {
  const out: number[] = [];
  let at = 0;
  shots.forEach((s, i) => {
    const d = i ? (s.p - shots[i - 1].p) * reach : 0,
      stride = clamp(7 + abs(d) * 1.1, 7, 26);
    at += d / (4 * stride);
    out.push(at);
  });
  return out;
}

export function runPose(
  s: Shot,
  /** distance from A to B in his own units, negative when B is to the left */
  reach: number,
  stride: number,
): Pose {
  const dir = sign(reach) || 1,
    v = s.v * abs(reach),
    a = s.a * abs(reach),
    fast = abs(v),
    going = sign(v) || 1,
    w = clamp(fast / 5);
  const step = pace(stride * 22, 22, clamp(7 + fast * 1.1, 7, 26), dir);
  let p: Pose = mixPose(
    {
      ...REST,
      lean: dir * clamp(a * 9, -16, 16),
      turn: dir * 0.3,
      h: 100 - min(8, abs(a) * 3),
    },
    {
      ...step,
      lean:
        dir * (going * clamp(4 + fast * 0.8, 0, 20) + clamp(a * 7, -12, 16)),
      h: step.h + min(10, fast * 0.3),
    },
    w,
  );
  // too quick for legs: stretched out along the way he is going
  const dash = clamp((fast - 17) / 12) * (a * going > -0.6 ? 1 : 0.3);
  if (dash > 0)
    p = mixPose(
      p,
      {
        ...REST,
        h: 126,
        lean: dir * going * 34,
        bend: dir * going * 4,
        bottom: 0.8,
        top: 0.86,
        la: -0.9,
        ra: -0.9,
        lf: [-dir * going * 12, -3],
        rf: [-dir * going * 7, -7],
        turn: dir * 0.45,
        rot: dir * going * 0.1,
      },
      dash,
    );
  // braking hard: heels in, leaning away from it
  const skid = clamp((-a * going - 0.5) / 1.6) * clamp((fast - 3) / 6);
  if (skid > 0)
    p = mixPose(
      p,
      {
        ...REST,
        h: 86,
        lean: -dir * going * 30,
        bend: dir * going * 9,
        bottom: 1.14,
        top: 1.02,
        la: 0.75,
        ra: 0.95,
        lf: [dir * going * 9, 0],
        rf: [dir * going * 17, -1],
        turn: dir * 0.45,
        rot: -dir * going * 0.12,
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
        h: 109,
        lean: dir * (21 + 5 * sin(s.F * 1.3)),
        bend: -dir * 8,
        bottom: 0.86,
        rot: dir * 0.13,
        la: 0.3 + 1.1 * sin(s.F * 1.05),
        ra: 0.3 + 1.1 * sin(s.F * 1.05 + PI),
        ll: 36,
        rl: 36,
        lf: [0, -1],
        rf: [-dir * 3, -4],
        turn: dir * 0.4,
      },
      teeter,
    );
  // behind the start: gathering himself to go
  const under = -s.p * abs(reach),
    coil = clamp(under / 6) * clamp(1 - fast / 6);
  if (coil > 0)
    p = mixPose(
      p,
      {
        ...REST,
        h: 74,
        lean: dir * 16,
        bend: -dir * 10,
        bottom: 1.2,
        top: 1.05,
        la: -0.9,
        ra: -0.7,
        lf: [-dir * 8, 0],
        rf: [dir * 4, 0],
        turn: dir * 0.45,
      },
      coil,
    );
  return p;
}
