import { type P, type Pose } from "../draw";
import type { Act, Fn, Mode, Stage } from "./stage";

export type Build = (
  stage: Stage,
  ease: Fn,
  /** frames in the timed part */
  n: number,
  mode: Mode,
  /** which of the four powers, where that matters */
  level?: number,
) => Act;

const { max, min } = Math;

/** The lowest and highest an easing gets. */
export function range(ease: Fn, n: number): [number, number] {
  let lo = 0,
    hi = 1;
  for (let k = 0; k <= n; k++) {
    lo = min(lo, ease(k / n));
    hi = max(hi, ease(k / n));
  }
  return [lo, hi];
}

/** A straight run along the ground, with room for an easing that goes past either end. */
export function track(
  stage: Stage,
  ease: Fn,
  n: number,
  { left = 0, right = 0, y = stage.ground } = {},
) {
  const [lo, hi] = stage.fixed ?? range(ease, n),
    a = stage.xl + left,
    span = (stage.xr - right - a) / (hi - lo),
    x1 = a - lo * span;
  return {
    x1,
    x2: x1 + span,
    span,
    path: (p: number): P => [x1 + span * p, y],
    back: (at: P) => (at[0] - x1) / span,
  };
}

/** how far he gets in the first and in the last frame of the timed part */
export const ends = (ease: Fn, n: number) => [ease(1 / n), 1 - ease(1 - 1 / n)];

/** frames between leaving the picture and looking back into it */
export const GONE = 12;
/** and how long that lasts */
export const PEEK = 18;
/**
 * He has gone off the right-hand side at full speed. A moment later he leans back in round the edge to
 * see how it went, and stays there. i counts frames since he looked in.
 */
export function peek(
  stage: Stage,
  i: number,
): { x: number; pose: Partial<Pose> } {
  const u = stage.sc,
    t = Math.min(1, i / 5),
    // in a little too far, then back
    slide = 1 - (1 - t) ** 3 + 0.14 * Math.sin(Math.PI * Math.min(1, i / 9));
  return {
    // further in on a phone, where there is less of him to see
    x: stage.w + (96 - (stage.tall ? 104 : 80) * slide) * u,
    pose: {
      h: 104,
      lean: -33,
      bend: 9,
      bottom: 0.96,
      la: i > 8 ? 0.95 + 0.35 * Math.sin((i - 8) * 0.9) : 0.2,
      ll: 34,
      ra: -0.6,
      lf: [0, 0],
      rf: [6, 0],
      turn: -0.4,
    },
  };
}
