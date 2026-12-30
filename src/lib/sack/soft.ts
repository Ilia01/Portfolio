import type { P } from "./draw";
import { clamp, mix, type Ctx } from "./kit";
import OUTLINES from "./type.json";

export const TYPE = OUTLINES as unknown as Record<
  string,
  { w: number; r: P[][] }
>;
/** cap height of the lettering, against its size */
export const CAP = 0.705;
const FLAT = 0.03;

type Shape = {
  h: Float32Array;
  s: Float32Array;
  dy: number;
  dx: number;
  rot: number;
  sx: number;
};
export type Press = { x: number; half: number; top: number };

/** A word made of something soft: a row of springs across it, each connected to its neighbours. */
export class Soft {
  readonly w: number;
  /** height of each column against normal, and how far its top is pushed sideways */
  h: Float32Array;
  s: Float32Array;
  hv: Float32Array;
  sv: Float32Array;
  up = false;
  target = 1;
  dx = 0;
  dy = 0;
  rot = 0;
  sx = 1;
  /** a height set by hand, in place of the springs */
  force: number | null = null;
  readonly log: Shape[] = [];
  private n: number;

  constructor(
    readonly text: string,
    readonly x: number,
    readonly y: number,
    readonly size: number,
  ) {
    this.w = (TYPE[text].w * size) / 1000;
    this.n = Math.max(8, Math.round(this.w / 15));
    const row = () => new Float32Array(this.n + 1);
    this.h = row().fill(FLAT);
    this.s = row();
    this.hv = row();
    this.sv = row();
  }
  get mid() {
    return this.x + this.w / 2;
  }
  get end() {
    return this.x + this.w;
  }
  get cap() {
    return CAP * this.size;
  }

  step(press?: Press) {
    const { h, hv, s, sv, n } = this,
      dt = 0.25,
      goal = this.up ? this.target : FLAT;
    for (let q = 0; q < 4; q++) {
      for (let i = 0; i <= n; i++) {
        const a = Math.max(0, i - 1),
          b = Math.min(n, i + 1);
        hv[i] +=
          ((goal - h[i]) * 0.27 * (this.up ? 1 : 1.6) +
            (h[a] + h[b] - 2 * h[i]) * 2.1 -
            hv[i] * (this.up ? 0.23 : 0.5)) *
          dt;
        sv[i] +=
          (-s[i] * 0.3 + (s[a] + s[b] - 2 * s[i]) * 1.6 - sv[i] * 0.3) * dt;
      }
      for (let i = 0; i <= n; i++) {
        h[i] += hv[i] * dt;
        s[i] += sv[i] * dt;
        if (h[i] < FLAT) {
          h[i] = FLAT;
          hv[i] = Math.max(0, hv[i]);
        }
        if (!press) continue;
        const d = Math.abs(this.x + (i / n) * this.w - press.x) / press.half;
        if (d >= 1.15) continue;
        const limit = Math.max(FLAT, press.top) + Math.max(0, d - 0.85) * 0.8;
        if (h[i] > limit) {
          h[i] = limit;
          hv[i] = Math.min(hv[i], 0);
        }
      }
    }
  }
  hit(at: number, force: number, spread = 70, side = 0) {
    for (let i = 0; i <= this.n; i++) {
      const d = this.x + (i / this.n) * this.w - at;
      this.hv[i] -= force * Math.exp(-((d / spread) ** 2));
      this.sv[i] +=
        side * Math.exp(-((d / spread / 1.5) ** 2)) +
        force * 0.35 * Math.sign(d) * Math.exp(-((d / spread / 1.4) ** 2));
    }
  }
  still() {
    this.hv.fill(0);
    this.sv.fill(0);
    this.s.fill(0);
  }
  /** true while any part of it is still moving */
  get lively() {
    return (
      this.hv.some((v) => Math.abs(v) > 0.0012) ||
      this.sv.some((v) => Math.abs(v) > 0.0012)
    );
  }
  heightAt(px: number) {
    const u = clamp((px - this.x) / this.w) * this.n,
      i = Math.min(this.n - 1, Math.floor(u));
    return mix(this.h[i], this.h[i + 1], u - i);
  }
  private shape(): Shape {
    const { force: F, dx, dy, rot, sx } = this;
    return {
      h: F === null ? this.h.slice() : this.h.slice().fill(F),
      s: F === null ? this.s.slice() : this.s.slice().fill(0),
      dx,
      dy,
      rot,
      sx,
    };
  }
  save() {
    this.log.push(this.shape());
  }
  draw(x: Ctx, f?: number) {
    const g =
        f === undefined
          ? this.shape()
          : this.log[Math.min(f, this.log.length - 1)],
      k = this.size / 1000,
      n = this.n;
    x.save();
    if (g.sx !== 1) {
      x.translate(this.mid, 0);
      x.scale(g.sx, 1);
      x.translate(-this.mid, 0);
    }
    if (g.dy || g.rot || g.dx) {
      const my = this.y - this.cap / 2;
      x.translate(this.mid + g.dx, my + g.dy);
      x.rotate(g.rot);
      x.translate(-this.mid, -my);
    }
    x.beginPath();
    for (const ring of TYPE[this.text].r) {
      ring.forEach((q, j) => {
        const u = clamp((q[0] * k) / this.w) * n,
          i = Math.min(n - 1, Math.floor(u)),
          t = u - i;
        // a curve through the columns, and its slope
        const along = (A: Float32Array): P => {
          const p0 = A[Math.max(0, i - 1)],
            p1 = A[i],
            p2 = A[i + 1],
            p3 = A[Math.min(n, i + 2)];
          return [
            0.5 *
              (2 * p1 +
                (p2 - p0) * t +
                (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
                (3 * p1 - p0 - 3 * p2 + p3) * t ** 3),
            mix((p2 - p0) / 2, (p3 - p1) / 2, t) * n,
          ];
        };
        const [h, slope] = along(g.h),
          up = -q[1] / 700;
        const X = this.x + q[0] * k + up * along(g.s)[0] * 60 - slope * up * 5,
          Y = this.y + q[1] * k * Math.max(0.02, h);
        if (j) x.lineTo(X, Y);
        else x.moveTo(X, Y);
      });
      x.closePath();
    }
    x.fill("nonzero");
    x.restore();
  }
}

/** Sets words in lines, side by side. */
export function setWords(
  lines: [number, string[]][],
  x0: number,
  gap: number,
  size: number,
) {
  return lines.flatMap(([y, words]) => {
    let x = x0;
    return words.map((t, i) => {
      const w = new Soft(t, x, y, size);
      x += w.w + (words[i + 1] === "?" ? 2 : gap);
      return w;
    });
  });
}
