import { type P } from "../draw";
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
