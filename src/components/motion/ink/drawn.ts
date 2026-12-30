import { FPS } from "@/lib/motion/play";

/** Timing for element.animate: as many drawings a second as he gets. on: 2 holds each for two frames, for anything slow. */
export const drawn = (ms: number, on = 1): KeyframeAnimationOptions => {
  const n = Math.round((ms / 1000) * (FPS / on));
  return { duration: (n * on * 1000) / FPS, easing: `steps(${n}, end)` };
};
