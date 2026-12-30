import { writeFileSync } from "node:fs";
import { brush, wobble, type P } from "../../src/lib/sack/draw";

/** What both of the scripts here draw with: the character's brush, written out as SVG paths. */
export type Stroke = {
  line: P[];
  width: number;
  seed: number;
  ink: string;
  opt?: Parameters<typeof brush>[4];
};
export type Fill = { fill: string; pts: P[] };
export type Part = Stroke | Fill;

const r1 = (v: number) => +v.toFixed(1);
const path = ({ line, width, seed, ink, opt }: Stroke) => {
  let d = "";
  const pen = {
    beginPath() {},
    moveTo: (x: number, y: number) => (d += `M${r1(x)} ${r1(y)}`),
    lineTo: (x: number, y: number) => (d += `L${r1(x)} ${r1(y)}`),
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
const area = ({ fill, pts }: Fill) =>
  `<path fill="${fill}" d="M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}Z"/>`;
export const parts = (list: Part[]) =>
  list.map((p) => ("pts" in p ? area(p) : path(p))).join("");

export const across = (x0: number, x1: number, y: number, step = 14): P[] => {
  const l: P[] = [];
  for (let x = x0; x <= x1; x += step) l.push([x, y]);
  return l;
};
export const down = (x: number, y0: number, y1: number, step = 14): P[] => {
  const l: P[] = [];
  for (let y = y0; y <= y1; y += step) l.push([x, y]);
  return l;
};
/** an edge that isn't quite straight, as points from a to b */
export const edge = (a: P, b: P, seed: number, off: number, step = 9): P[] => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.max(2, Math.round(l / step)),
    w = wobble(seed),
    slow = wobble(seed + 50),
    nx = -(b[1] - a[1]) / l,
    ny = (b[0] - a[0]) / l;
  return Array.from({ length: n }, (_, i) => {
    const t = i / n,
      d = off * (0.45 * w(i * 1.3) + 0.8 * slow(i * 0.24));
    return [
      a[0] + (b[0] - a[0]) * t + nx * d,
      a[1] + (b[1] - a[1]) * t + ny * d,
    ];
  });
};
export const save = (
  dir: string,
  name: string,
  w: number,
  h: number,
  body: string,
  stretch = false,
) =>
  writeFileSync(
    `${dir}/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${stretch ? ' preserveAspectRatio="none"' : ""}>${body}</svg>\n`,
  );
/** Several drawings of the same thing, one above the other, to step through. */
export const strip = (n: number, h: number, draw: (i: number) => Part[]) =>
  Array.from(
    { length: n },
    (_, i) => `<g transform="translate(0 ${i * h})">${parts(draw(i))}</g>`,
  ).join("");
