/** Generates the page's border and rule SVGs with the same brush as the character.
 *    motion-worker/node_modules/.bin/esbuild design/ink/make.ts --bundle --platform=node --outfile=ink.cjs && node ink.cjs src/app/motion/ink */
import { writeFileSync } from "node:fs";
import { brush, type P } from "../../src/lib/sack/draw";

type Stroke = {
  line: P[];
  width: number;
  seed: number;
  ink: string;
  opt?: Parameters<typeof brush>[4];
};
const path = ({ line, width, seed, ink, opt }: Stroke) => {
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
    from: 1,
    to: 1,
    ...opt,
  });
  return `<path fill="${ink}" d="${d}"/>`;
};
const across = (x0: number, x1: number, y: number, step = 14): P[] => {
  const l: P[] = [];
  for (let x = x0; x <= x1; x += step) l.push([x, y]);
  return l;
};
const down = (x: number, y0: number, y1: number, step = 14): P[] => {
  const l: P[] = [];
  for (let y = y0; y <= y1; y += step) l.push([x, y]);
  return l;
};
const save = (name: string, w: number, h: number, strokes: Stroke[]) =>
  writeFileSync(
    `${process.argv[2]}/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${strokes.map(path).join("")}</svg>\n`,
  );

const INK = "#12281c",
  RULE = "#a9c9b0",
  HEAVY = "#5d8c70";
// four strokes that cross a little at the corners. Used as a border, cut into nine
save("frame", 420, 240, [
  {
    line: across(3, 417, 8),
    width: 4,
    seed: 3,
    ink: INK,
    opt: { from: 0.5, to: 0.4 },
  },
  {
    line: across(5, 415, 231),
    width: 5,
    seed: 8,
    ink: INK,
    opt: { from: 0.4, to: 0.5 },
  },
  {
    line: down(8, 4, 236),
    width: 4,
    seed: 5,
    ink: INK,
    opt: { from: 0.4, to: 0.5 },
  },
  {
    line: down(411, 3, 237),
    width: 5,
    seed: 9,
    ink: INK,
    opt: { from: 0.5, to: 0.4 },
  },
]);
save("across", 1600, 8, [
  { line: across(-30, 1640, 4, 20), width: 3.4, seed: 12, ink: INK },
]);
save("down", 8, 1200, [
  { line: down(4, -30, 1240, 20), width: 3.2, seed: 21, ink: INK },
]);
// one row to a frame, a heavier line every half second
save(
  "rows",
  1200,
  240,
  Array.from({ length: 12 }, (_, i) => ({
    line: across(-30, 1240, i * 20 + 2, 30),
    width: i ? 1.3 : 2.4,
    seed: 40 + i,
    ink: i ? RULE : HEAVY,
    opt: { drift: 0.5 },
  })),
);
