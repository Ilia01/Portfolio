import { inbetween, leap, trailArms } from "./act";
import {
  body,
  brush,
  curve,
  drawPuff,
  drawSack,
  REST,
  type P,
  type Pose,
} from "./draw";
import {
  figure,
  GHOST,
  io,
  mix,
  outc,
  clamp,
  PAL,
  RED,
  twos,
  type Board,
  type Ctx,
} from "./kit";
import type { Frame, LeapSpec } from "./layout";
import { FLOUR } from "./stamp";

/** One leap, taken apart: the drawings he leaves behind, the arc through them, and the sheet they are written on. */

const { hypot, max, min, sin, floor, exp, PI } = Math;
/** drawings in the leap, and the ones that stay behind in pencil */
export const DRAWINGS = 46;
export const AIR = [11, 27] as const;
const KEPT = [0, 6, 11, 13, 15, 18, 21, 23, 25, 27];

export function soloAct({ x1, x2, ground, sc }: LeapSpec): (f: number) => Pose {
  const G = ground / sc,
    go = leap({
      from: [x1, G],
      to: [x2, G],
      crouch: 11,
      air: 16,
      height: 250,
      flip: 1,
      squash: 46,
      hang: 0.45,
    });
  const rest = inbetween([
    [0, { ...REST, x: x2, y: G, h: 60, bottom: 1.15, la: 0.8, ra: 0.8 }, "out"],
    [2, { h: 46, bottom: 1.28, top: 1.12, la: -0.1, ra: -0.1 }, "out"],
    [8, { h: 114, bottom: 0.9, top: 0.93, lean: 5 }, "both"],
    [12, { h: 93, lean: -3, bottom: 1.04 }, "both"],
    [16, { h: 100, lean: 0, bottom: 1, top: 1, la: 0.35, ra: 0.35 }],
  ]);
  return (f) => (f < 27 ? go(f) : rest(f - 27));
}
export const leapPoses = (spec: LeapSpec) => {
  const act = soloAct(spec);
  return trailArms(Array.from({ length: DRAWINGS }, (_, f) => act(f)));
};

/** How high the middle of him is, 0 on the ground and 1 at the top. */
export const heightOf = ({ ground, sc }: LeapSpec, y: number) =>
  clamp((ground - 49.4 * sc - y) / (255.6 * sc));

export class LeapFigure {
  private mids: P[];
  private pencil?: Ctx;
  private kept = 0;
  private small = new Map<number, HTMLCanvasElement>();
  private ruled?: Ctx;
  constructor(
    private board: Board<Frame>,
    private spec: LeapSpec,
    private poses: Pose[],
  ) {
    this.mids = poses.map((p) => {
      const m = body(p).mid;
      return [m[0] * spec.sc, m[1] * spec.sc];
    });
  }

  height(d: number) {
    const a = floor(d),
      b = min(DRAWINGS - 1, a + 1);
    return heightOf(this.spec, mix(this.mids[a][1], this.mids[b][1], d - a));
  }

  ground() {
    const { x } = this.board,
      { ground, sc, x2 } = this.spec,
      len = x2 * sc + 134;
    x.fillStyle = PAL.ink;
    brush(
      x,
      Array.from(
        { length: 28 },
        (_, i) => [30 + (i * (len - 30)) / 27, ground + 5 + sin(i) * 0.8] as P,
      ),
      4,
      5,
      { drift: 2 },
    );
  }
  /** The drawings left behind so far. Finished ones are kept on a layer, so nothing is drawn twice. */
  ghosts(seen: number) {
    const want = KEPT.filter((d) => d < seen - 1).length;
    if (!this.pencil || want < this.kept) {
      this.pencil = this.board.layer();
      this.kept = 0;
    }
    const c = this.pencil;
    for (; this.kept < want; this.kept++) {
      const d = KEPT[this.kept];
      c.save();
      this.board.base(c);
      c.scale(this.spec.sc, this.spec.sc);
      drawSack(c, this.poses[d], d * 2, GHOST, { line: 0.7, stamp: FLOUR });
      c.restore();
    }
    if (want) this.board.lay(c.canvas);
  }
  /** The path through the air, with a tick for every frame. */
  arc(amount: number, n: number) {
    const { x } = this.board,
      pts = this.mids.slice(AIR[0], AIR[1] + 1),
      line = curve(pts, 6);
    x.fillStyle = RED;
    brush(
      x,
      line.slice(0, max(2, floor(line.length * amount))),
      4.2,
      71 + twos(n),
      { drift: 0.8, from: 0.5, to: 0.3 },
    );
    pts.forEach((p, i) => {
      if (i / pts.length > amount) return;
      const q = pts[min(pts.length - 1, i + 1)],
        z = pts[max(0, i - 1)],
        l = hypot(q[0] - z[0], q[1] - z[1]) || 1,
        s = i % 2 ? 9 : 15,
        a = (-(q[1] - z[1]) / l) * s,
        b = ((q[0] - z[0]) / l) * s;
      brush(x, [[p[0] - a, p[1] - b], p, [p[0] + a, p[1] + b]], 4, i * 7 + 3, {
        from: 0.7,
        to: 0.5,
      });
    });
  }

  private rules(x: Ctx, g: number) {
    const { col, top, row, split, width, size } = this.spec.sheet,
      R = DRAWINGS / 2;
    x.fillStyle = PAL.ink;
    for (let r = 0; r <= R; r++) {
      const a = outc((g - r * 0.6) / 9);
      if (a <= 0) continue;
      const y = top + r * row,
        heavy = r % 6 === 0;
      x.globalAlpha = heavy ? 1 : 0.38;
      brush(
        x,
        [
          [col, y],
          [col + (width / 2) * a, y + 0.5],
          [col + width * a, y],
        ],
        heavy ? 3.2 : 1.8,
        r * 3 + 1,
        { drift: 0.5, from: 0.8, to: 0.6 },
      );
      x.globalAlpha = 1;
      if (r < R && a > 0.4) {
        x.font = `800 ${size}px Brush, Sheet`;
        x.textAlign = "right";
        x.fillText(String(r + 1), col - 12, y + row * 0.5 + size * 0.36);
      }
    }
    const a = outc((g - 4) / 14);
    if (a > 0.01)
      for (const X of [0, split, width])
        brush(
          x,
          [
            [col + X, top - 6],
            [col + X, top + R * row * a * 0.5],
            [col + X, top + R * row * a],
          ],
          3,
          X + 9,
          { drift: 0.7, from: 0.8, to: 0.6 },
        );
  }
  /** One drawing, small enough for its row. */
  private slot(d: number) {
    let c = this.small.get(d);
    if (!c) {
      const k = this.board.x.getTransform().a * 0.29 * 1.75;
      c = document.createElement("canvas");
      c.width = c.height = Math.ceil(220 * k);
      const x = c.getContext("2d")!,
        m = body(this.poses[d]).mid;
      x.scale(k, k);
      x.translate(110 - m[0], 110 - m[1]);
      drawSack(x, this.poses[d], d * 2, PAL, { line: 1.7 });
      this.small.set(d, c);
    }
    return c;
  }
  /** g counts frames since the sheet began to rule itself. struck says how recently each row was passed. */
  sheet(g: number, struck: (row: number) => number) {
    const { x } = this.board,
      { sc, lift, sheet } = this.spec,
      { col, top, row, split, width } = sheet,
      reach = width - split - 70;
    if (g < 26) this.rules(x, g);
    else {
      if (!this.ruled) {
        this.ruled = this.board.layer();
        this.board.base(this.ruled);
        this.rules(this.ruled, 99);
      }
      this.board.lay(this.ruled.canvas);
    }
    for (let i = 0; i < DRAWINGS / 2; i++) {
      const u = (g - 8 - i * 1.5) / 12;
      if (u <= 0) break;
      const d = i * 2,
        a = io(u),
        m = this.mids[d],
        hit = struck(i),
        ex = col + split / 2,
        ey = top + (i + 0.5) * row,
        k = 1 + hit * 0.75;
      if (a >= 1) {
        const s = 220 * 0.29 * k;
        x.drawImage(this.slot(d), ex - s / 2, ey - s / 2, s, s);
      } else {
        const s = mix(sc, 0.29, outc(u * 2.4)) * k,
          b = body(this.poses[d]).mid;
        x.save();
        x.translate(
          mix(m[0], ex, a),
          mix(m[1], ey, a) -
            sin(a * PI) * lift * (150 + 130 * clamp((m[1] - 300) / 380)),
        );
        x.scale(s, s);
        x.translate(-b[0], -b[1]);
        drawSack(x, this.poses[d], d * 2, PAL, {
          line: mix(1, 1.7, a),
          stamp: a < 0.7 ? FLOUR : undefined,
        });
        x.restore();
      }
      const dot = outc((g - 20 - i * 1.5) / 5);
      if (dot > 0) {
        x.fillStyle = hit > 0.05 ? RED : PAL.ink;
        x.beginPath();
        x.arc(
          col + split + 35 + this.height(d) * reach,
          ey,
          (6.5 + 9 * hit) * dot,
          0,
          7,
        );
        x.fill();
      }
    }
  }
  cursor(t: number, n: number) {
    const { x } = this.board,
      { col, top, row, split, width } = this.spec.sheet,
      y = top + min(DRAWINGS / 2 - 0.5, t / 2 + 0.5) * row;
    x.fillStyle = RED;
    brush(
      x,
      [
        [col - 44, y],
        [col + width / 2, y],
        [col + width + 14, y],
      ],
      5,
      5 + twos(n),
      { drift: 0.5, from: 0.9, to: 0.8 },
    );
    x.beginPath();
    x.arc(
      col + split + 35 + this.height(t) * (width - split - 70),
      y,
      12,
      0,
      7,
    );
    x.fill();
  }
  /** The character on drawing t of the leap. */
  him(t: number) {
    const { x } = this.board,
      { sc, x2, ground } = this.spec,
      a = this.poses[t],
      b = this.poses[max(0, t - 1)],
      v: P = [a.x - b.x, a.y - b.y];
    const d = hypot(...v) > 9 ? t : twos(t),
      p = this.poses[d],
      z = this.poses[max(0, d - 1)],
      draw = () =>
        figure(x, p, [p.x - z.x, p.y - z.y], d, sc, {
          lines: false,
          most: 1.4,
        });
    const l = t - AIR[1];
    if (l >= 0 && l < 12)
      this.board.apart((c) =>
        drawPuff(
          c,
          x2 * sc,
          ground + 5,
          110,
          (twos(l) + 1) / 12,
          twos(l),
          9,
          PAL,
          { up: 0.4, spread: 1.3 },
        ),
      );
    draw();
  }
  /** Where he stood last, fading into pencil. */
  fade(alpha: number) {
    const { x } = this.board;
    x.save();
    x.globalAlpha = alpha;
    x.scale(this.spec.sc, this.spec.sc);
    drawSack(x, this.poses[DRAWINGS - 1], 7, GHOST, {
      line: 0.7,
      stamp: FLOUR,
    });
    x.restore();
  }
}

export const fading = (since: number) => exp(-since * 0.26);
