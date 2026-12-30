import {
  body,
  brush,
  drawSack,
  rng,
  wobble,
  type P,
  type Palette,
  type Pose,
} from "./draw";
import { FLOUR } from "./stamp";
import type { Frame, Layout, View } from "./layout";

export type Ctx = CanvasRenderingContext2D;
export const FPS = 24;

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** slow in, slow out */
export const io = (t: number) => {
  const u = clamp(t);
  return u * u * u * (u * (6 * u - 15) + 10);
};
export const outc = (t: number) => 1 - (1 - clamp(t)) ** 3;
export const twos = (f: number) => f - (f % 2);

export const PAL: Palette = {
  ink: "#12281c",
  cloth: "#fdfefc",
  shade: "#a9cbb0",
  stamp: "#4f8264",
  pencil: "#2f7ea8",
};
/** the drawings he leaves behind, in blue pencil */
export const GHOST: Palette = {
  ink: "#2f7ea8",
  cloth: "#d2e4d3",
  shade: "#bdd6c1",
  stamp: "#86aebb",
  pencil: "",
};
export const STOCK = "#c6dcc8";
export const PAPER = "#dceadb";
export const RULE = "#a9c9b0";
export const RED = "#cf2a1c";

/** the sharpest a canvas gets, however big the window is */
export const ratio = (w: number, h: number) =>
  Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5.6e6 / (w * h)));

let tooth: HTMLCanvasElement | undefined;
/** Paper grain over a finished picture. With drawn, only over what is on the canvas: the page has its own (ink/grain.webp). */
export function grain(x: Ctx, drawn = false) {
  if (!tooth) {
    tooth = document.createElement("canvas");
    tooth.width = tooth.height = 256;
    const z = tooth.getContext("2d")!,
      d = z.createImageData(256, 256),
      r = rng(7);
    for (let j = 0; j < d.data.length; j += 4) {
      const v = r();
      d.data[j] = d.data[j + 1] = d.data[j + 2] = v > 0.5 ? 255 : 20;
      d.data[j + 3] = Math.abs(v - 0.5) * 20;
    }
    z.putImageData(d, 0, 0);
  }
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  if (drawn) x.globalCompositeOperation = "source-atop";
  x.fillStyle = x.createPattern(tooth, "repeat")!;
  x.fillRect(0, 0, x.canvas.width, x.canvas.height);
  x.restore();
}

/** A canvas drawn in stage units, with spare layers of the same size for anything that needs cutting out. */
export class Board<L extends Frame = Layout> {
  readonly x: Ctx;
  private spare: Ctx;
  private s: number;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly L: L,
    ratio: number,
  ) {
    const { x0, y0, x1, y1 } = L.view;
    this.s = L.k * ratio;
    canvas.width = Math.round((x1 - x0) * this.s);
    canvas.height = Math.round((y1 - y0) * this.s);
    this.x = canvas.getContext("2d")!;
    this.spare = this.layer();
    this.base(this.x);
  }
  base(ctx: Ctx) {
    ctx.setTransform(
      this.s,
      0,
      0,
      this.s,
      -this.L.view.x0 * this.s,
      -this.L.view.y0 * this.s,
    );
  }
  layer(): Ctx {
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    return c.getContext("2d")!;
  }
  /** Lays a finished layer over the picture, pixel for pixel. */
  lay(from: CanvasImageSource) {
    this.x.save();
    this.x.setTransform(1, 0, 0, 1, 0, 0);
    this.x.drawImage(from, 0, 0);
    this.x.restore();
  }
  /** Draws on the spare layer, in whatever position the picture is in, then lays it down. */
  apart(draw: (ctx: Ctx) => void) {
    const s = this.spare;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.clearRect(0, 0, s.canvas.width, s.canvas.height);
    s.setTransform(this.x.getTransform());
    draw(s);
    this.lay(s.canvas);
  }
  fill(colour: string) {
    const { x0, y0, x1, y1 } = this.L.view;
    this.x.fillStyle = colour;
    this.x.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
  }
  grain(drawn = false) {
    grain(this.x, drawn);
  }
}

/** Stretches the drawing along its path when he is too quick for a clean one. */
function smear(x: Ctx, p: Pose, v: P, most: number) {
  const s = Math.hypot(...v);
  if (s <= 13) return;
  const m = body(p).mid,
    a = Math.atan2(v[1], v[0]),
    k = Math.min(most, 1 + (s - 13) * 0.02);
  x.translate(...m);
  x.rotate(a);
  x.scale(k, 1 / Math.sqrt(k));
  x.rotate(-a);
  x.translate(-m[0], -m[1]);
}

/** Draws the character, with speed lines when it moves fast enough. */
export function figure(
  x: Ctx,
  p: Pose,
  v: P,
  n: number,
  scale: number,
  { lines = true, most = 1.5, reach = 1 } = {},
) {
  x.save();
  x.scale(scale, scale);
  smear(x, p, v, most);
  drawSack(x, p, n, PAL, { stamp: FLOUR });
  x.restore();
  const s = Math.hypot(...v);
  if (!lines || s <= 11) return;
  const m = body(p).mid,
    u: P = [v[0] / s, v[1] / s],
    side: P = [-u[1], u[0]];
  for (let i = 0; i < 7; i++) {
    const o = (i - 3) * 13,
      st = -(38 + 12 * Math.abs(Math.sin(i * 5 + n))),
      len = reach * s * (1.3 + 0.9 * Math.abs(Math.sin(i * 3.1 + n * 1.7))),
      light = i % 3 === 1;
    const pt = (t: number): P => [
      (m[0] + side[0] * o + u[0] * (st - len * t)) * scale,
      (m[1] + side[1] * o + u[1] * (st - len * t)) * scale,
    ];
    x.fillStyle = light ? PAL.cloth : PAL.ink;
    brush(x, [pt(0), pt(0.33), pt(0.66), pt(1)], light ? 9 : 3.6, n * 9 + i, {
      from: 0.7,
      to: 0.02,
      rough: 0.3,
    });
  }
}

export const WIPE = 22;
/** Flour over the whole picture. It covers by frame 6, starts to clear at 9 and is gone by 22. */
export function flour(x: Ctx, view: View, t: number, from: P, to: P, seed = 0) {
  if (t < 0 || t > WIPE) return;
  const { x0, y0, x1, y1 } = view,
    D = Math.hypot(x1 - x0, y1 - y0),
    n = twos(Math.floor(t));
  const cell = D / 9.2,
    cover = Math.min(1, t / 6),
    open = Math.max(0, (t - 9) / 12),
    r = rng(41 + seed),
    scale = cell / 200;
  type Lump = { x: number; y: number; r: number; big: number; i: number };
  const L: Lump[] = [];
  const cols = Math.ceil((x1 - x0) / cell) + 1,
    rows = Math.ceil((y1 - y0) / (cell * 0.9)) + 1;
  for (let gy = 0; gy < rows; gy++)
    for (let gx = 0; gx < cols; gx++) {
      const bx =
          x0 +
          gx * cell +
          (gy % 2) * cell * 0.5 -
          cell * 0.1 +
          (r() - 0.5) * cell * 0.75,
        by = y0 + gy * cell * 0.9 + (r() - 0.5) * cell * 0.65,
        big = 0.55 + r() * 0.95;
      const dx = bx - from[0],
        dy = by - from[1],
        k = clamp(cover * 1.9 - Math.hypot(dx, dy) / (D * 0.71)),
        i = L.length;
      L.push({
        x: from[0] + dx * (0.3 + 0.7 * k),
        y: from[1] + dy * (0.3 + 0.7 * k),
        r: k * (165 + 45 * Math.sin(i * 7.3)) * scale,
        big,
        i,
      });
    }
  const wob = wobble(n * 7 + 3);
  const blob = (q: { x: number; y: number; i: number }, rad: number) => {
    x.beginPath();
    for (let a = 0; a < 6.28; a += 0.16) {
      const k = rad * (1 + 0.06 * wob(a * 2 + q.i * 5));
      x.lineTo(q.x + Math.cos(a) * k, q.y + Math.sin(a) * k);
    }
    x.closePath();
    x.fill();
  };
  x.fillStyle = PAL.ink;
  L.forEach((q) => q.r > 2 && blob(q, q.r + 5 * scale));
  x.fillStyle = PAL.cloth;
  L.forEach((q) => q.r > 2 && blob(q, q.r));
  blob({ x: from[0], y: from[1], i: 0 }, cover * cover * D * 0.63);
  if (cover === 1) x.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
  x.fillStyle = PAL.shade;
  for (const q of L) {
    if (q.i % 4 || q.r < 60 * scale) continue;
    const l: P[] = [];
    for (let a = 0.2; a < 1.9; a += 0.2)
      l.push([q.x + Math.cos(a) * q.r * 0.7, q.y + Math.sin(a) * q.r * 0.7]);
    brush(x, l, 9 * scale, q.i + n);
  }
  if (open <= 0) return;
  const holes = L.map((q) => ({
    ...q,
    k:
      Math.max(
        0,
        open * 2.5 -
          Math.hypot(q.x - to[0], q.y - to[1]) / (D * 0.49) -
          (1 - q.big) * 0.25,
      ) *
      190 *
      q.big *
      scale,
  }));
  x.fillStyle = PAL.ink;
  holes.forEach((q) => q.k > 2 && blob(q, q.k + 5 * scale));
  x.globalCompositeOperation = "destination-out";
  holes.forEach((q) => q.k > 2 && blob(q, q.k));
  x.globalCompositeOperation = "source-over";
}
