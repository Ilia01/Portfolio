import { brush, type P } from "../draw";

/** A brush stroke as the d of an SVG path, so curves can be in the page before any script runs. */
export function stroke(
  line: P[],
  width: number,
  seed: number,
  opt: Parameters<typeof brush>[4] = {},
) {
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
    from: 0.9,
    to: 0.9,
    ...opt,
  });
  return d;
}

/** An easing drawn in a box: time across, distance up. Room is left for the ones that go past either end. */
export function curveIn(
  f: (x: number) => number,
  size: number,
  { over = 0.42, width = 4, seed = 3, steps = 90 } = {},
) {
  const h = size * (1 + 2 * over),
    at = (t: number, p: number): P => [t * size, size * (1 + over) - p * size],
    line: P[] = [];
  for (let i = 0; i <= steps; i++) line.push(at(i / steps, f(i / steps)));
  return { d: stroke(line, width, seed, { drift: 0.3 }), w: size, h, at };
}
