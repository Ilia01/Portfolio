import {
  body,
  brush,
  drawPuff,
  drawSack,
  rng,
  type P,
  type Pose,
} from "./draw";
import {
  clamp,
  figure,
  flour,
  io,
  outc,
  PAL,
  STOCK,
  twos,
  type Board,
} from "./kit";
import { DRAWINGS, fading, LeapFigure } from "./leap";
import { field, labels, paper } from "./page";
import { BL, edge, plan, speed, type Plan } from "./plan";
import { FLOUR } from "./stamp";

const { sin, cos, PI, hypot, min, max, exp, round, sqrt } = Math;
/** how far the field sinks and springs back once he has landed on it */
export const settle = (s: number) =>
  s < 0 ? 0 : 34 * exp(-s * 0.16) * cos(s * 0.62) + (s > 0 ? 7 : 0);

/** The opening film. Every frame can be drawn on its own, in any order. */
export class Film {
  readonly plan: Plan;
  private figure: LeapFigure;
  constructor(private board: Board) {
    this.plan = plan(board.L);
    const { poses, cue } = this.plan;
    this.figure = new LeapFigure(
      board,
      board.L.two,
      poses.slice(cue.leap, cue.leap + DRAWINGS),
    );
  }

  /** under is whatever the blind comes down over; words are the ones in the field, until the real ones take over. */
  draw(
    f: number,
    {
      under,
      words = true,
    }: { under?: CanvasImageSource; words?: boolean } = {},
  ) {
    const { cue } = this.plan,
      b = this.board,
      { flour: puff, view } = b.L;
    b.base(b.x);
    b.x.globalAlpha = 1;
    if (f < cue.last || under) b.fill(STOCK);
    if (f < cue.two) this.question(f);
    else if (f < cue.blind) this.answer(f);
    else this.blind(f, words, under);
    const t = f - cue.smash + 1;
    if (t >= 0 && t <= 22)
      b.apart((c) => flour(c, view, t, puff.from, puff.to));
    b.grain();
  }

  /** He is drawn on twos, and on ones when he is moving fast. */
  private at(f: number, poses: Pose[] = this.plan.poses): [Pose, P, number] {
    const d = hypot(...speed(poses, f)) > 9 ? f : twos(f);
    return [poses[d], speed(poses, d), d];
  }
  private him(f: number, scale: number, lift = 0) {
    const [p, v, d] = this.at(f);
    figure(this.board.x, lift ? { ...p, y: p.y + lift } : p, v, d, scale);
  }

  private camera(f: number): [number, number, number] {
    const { cue, cam, words, shakes } = this.plan,
      { close } = this.board.L;
    if (f >= cue.cut && f < cue.cut + 37) {
      const q = words[5];
      return [
        q.mid + close.dx,
        q.y + close.dy,
        close.zoom + (0.25 * (f - cue.cut)) / 37,
      ];
    }
    let i = 0;
    while (i < cam.length - 1 && cam[i + 1][0] <= f) i++;
    const a = cam[i],
      b = cam[min(cam.length - 1, i + 1)],
      t = b[0] === a[0] ? 0 : io((f - a[0]) / (b[0] - a[0]));
    let [x, y] = [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (const [s, m] of shakes) {
      const d = f - s;
      if (d >= 0 && d < 14) {
        y += m * exp(-d * 0.28) * cos(d * 2.1);
        x += m * 0.35 * exp(-d * 0.3) * sin(d * 2.7);
      }
    }
    return [x, y, a[3] + (b[3] - a[3]) * t];
  }
  private look(f: number, zoom = 1) {
    const { x, L } = this.board,
      [X, Y, Z] = this.camera(f);
    x.translate(L.w / 2, L.h / 2);
    x.scale(Z * zoom, Z * zoom);
    x.translate(-X, -Y);
  }

  /** The hit, for two frames, with ink and paper swapped. */
  private impact(f: number) {
    const { x, L } = this.board,
      p = this.plan.poses[f],
      cx = p.x * L.sc,
      cy = p.y * L.sc - 30,
      r = rng(f * 5 + 2);
    this.board.fill(PAL.ink);
    x.save();
    this.look(f, 1.05);
    x.fillStyle = PAL.cloth;
    const reach = hypot(L.w, L.h) / 1836;
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * PI * 2 + r() * 0.12,
        d0 = 190 + 190 * r(),
        d1 = d0 + (260 + 900 * r()) * reach,
        at = (d: number): P => [cx + cos(a) * d, cy + sin(a) * d];
      brush(x, [at(d1), at((d0 + d1) / 2), at(d0)], 8 + 26 * r(), i * 3 + f, {
        from: 1,
        to: 0.01,
        rough: 0.3,
      });
    }
    x.fillStyle = STOCK;
    this.plan.words.forEach((w) => w.draw(x, f));
    const all = body(p).all;
    x.fillStyle = PAL.cloth;
    brush(
      x,
      [...all, all[0]].map((q): P => [q[0] * L.sc, q[1] * L.sc]),
      16,
      3,
    );
    x.scale(L.sc, L.sc);
    drawSack(x, p, f, PAL, { stamp: FLOUR });
    x.restore();
  }

  /** Act one: the question. */
  private question(f: number) {
    const {
        board: b,
        plan: { cue, words, poses, specks, puffs, loose },
      } = this,
      { x, L } = b;
    if (f === cue.stamp || f === cue.stamp + 1) return this.impact(f);
    x.save();
    this.look(f);
    if (f < cue.land) {
      const t = clamp((f - 2) / (cue.land - 2));
      x.fillStyle = PAL.shade;
      this.shadow(
        words[0].mid,
        words[0].y + 6,
        9,
        13,
        260 - 90 * t,
        7 * t * (0.4 + 0.6 * t),
        f,
      );
    }
    x.save();
    if (f < 10) {
      x.beginPath();
      x.rect(
        L.view.x0,
        L.view.y0,
        (L.view.x1 - L.view.x0) * io((f - 1) / 9),
        L.view.y1 - L.view.y0,
      );
      x.clip();
    }
    x.fillStyle = PAL.ink;
    words.forEach((w) => w.draw(x, f));
    x.restore();
    // flour stays where it fell, on the letters as well
    x.save();
    x.fillStyle = PAL.cloth;
    x.globalAlpha = 0.92;
    x.beginPath();
    for (const s of specks)
      if (f >= s.f) {
        x.moveTo(s.x + s.r, s.y);
        x.ellipse(s.x, s.y, s.r * (1 + s.w * 0.6), s.r, s.w * 3, 0, 7);
      }
    x.fill();
    x.restore();
    for (const q of puffs) {
      const a = twos(f - q.f);
      if (f >= q.f && f - q.f < q.len)
        b.apart((c) =>
          drawPuff(c, q.x, q.y, q.s, (a + 1) / q.len, a, round(q.x), PAL, q),
        );
    }
    x.fillStyle = PAL.cloth;
    for (const p of loose) {
      const a = twos(f) - p.f;
      if (a < 1 || a > 26) continue;
      const k = 0.5 + (1 - a / 27) * 0.6,
        q = (1 - 0.9 ** a) * 10;
      x.beginPath();
      x.ellipse(
        p.x + p.vx * q,
        p.y + p.vy * q + 0.16 * a * a,
        p.r * k * (1 + p.w * 0.5),
        p.r * k,
        p.w * 3,
        0,
        7,
      );
      x.fill();
    }
    if (f >= cue.stamp - 9 && f < cue.stamp) {
      const t = (f - cue.stamp + 10) / 9,
        w = words[1];
      x.fillStyle = PAL.stamp;
      this.shadow(
        w.mid,
        w.y - w.cap * w.heightAt(w.mid) * 0.85 - 8,
        5,
        20,
        300 - 120 * t,
        3 + 7 * t,
        f,
      );
    }
    if (f >= cue.smash - 6 && f < cue.smash + 4) {
      const t = (f - cue.smash + 7) / 6,
        p = poses[f],
        k = 1 + t * t * 3.4,
        X = p.x * L.sc,
        Y = (p.y - 60) * L.sc;
      x.save();
      x.translate(X, Y);
      x.scale(k, k);
      x.translate(-X, -Y);
      this.him(f, L.sc);
      x.restore();
    } else if (f > 13 && f < cue.smash) this.him(f, L.sc);
    x.restore();
  }
  private shadow(
    at: number,
    y: number,
    n: number,
    gap: number,
    len: number,
    width: number,
    f: number,
  ) {
    for (let i = 0; i < n; i++) {
      const k = (i - (n - 1) / 2) / (n / 2),
        l = len * sqrt(1 - k * k);
      brush(
        this.board.x,
        [
          [at - l / 2, y + k * gap],
          [at, y + k * gap - 2],
          [at + l / 2, y + k * gap],
        ],
        width,
        i + twos(f) * 3,
        { rough: 0.45 },
      );
    }
  }

  /** Act two: the leap, split into drawings and played back from the sheet. */
  private answer(f: number, still = false) {
    const {
        figure: g,
        plan: { cue, order, strikes },
      } = this,
      sc = this.board.L.two.sc;
    const t = min(
        DRAWINGS - 1,
        max(
          0,
          f >= cue.play
            ? order[min(order.length - 1, f - cue.play)]
            : f - cue.leap,
        ),
      ),
      pen = f - cue.pencil;
    g.ground();
    g.ghosts(f >= cue.pencil ? 99 : f - cue.leap);
    if (pen > 0) g.arc(outc(pen / 14), f);
    if (pen > 10)
      g.sheet(pen - 10, (row) =>
        still
          ? 0
          : strikes.reduce(
              (m, [r, h]) => (r === row && f >= h ? max(m, fading(f - h)) : m),
              0,
            ),
      );
    if (f >= cue.play) g.cursor(t, f);
    if (still) return;
    if (f < cue.leap || (f >= cue.pencil && f < cue.play) || f >= cue.exit)
      return this.him(f, sc);
    for (const s of [cue.play, cue.again])
      if (f >= s && f < s + 5) g.fade(1 - (f - s) / 5);
    g.him(t);
  }

  /** The blind that comes down with the page on it, and the landing on the field. */
  private blind(f: number, words: boolean, under?: CanvasImageSource) {
    const {
        board: b,
        plan: { cue, title },
      } = this,
      { x, L } = b,
      { x0, x1, y0, y1 } = L.view,
      k = f - cue.blind,
      l = f - cue.last,
      s = f - cue.sit,
      down = k >= BL;
    const E = down ? y1 + 300 : edge(L.view, k),
      at = L.two.x2 * L.two.sc,
      hem: P[] = [];
    if (!down) {
      if (under) b.lay(under);
      else this.answer(cue.exit - 1, true);
      for (let i = 0; i <= 40; i++) {
        const X = x0 - 10 + (i / 40) * (x1 - x0 + 20);
        hem.push([X, E - 14 + 26 * exp(-(((X - at) / 210) ** 2))]);
      }
      x.save();
      x.beginPath();
      x.moveTo(x0 - 10, y0 - 40);
      hem.forEach((p) => x.lineTo(...p));
      x.lineTo(x1 + 10, y0 - 40);
      x.closePath();
      x.save();
      x.fillStyle = PAL.ink;
      x.globalAlpha = 0.12;
      x.translate(0, 16);
      x.fill();
      x.restore();
      x.clip();
    }
    const off = down ? 0 : min(0, E - y1 - 100),
      dip = settle(s);
    paper(b, off);
    if (down || k >= BL - 14) {
      x.save();
      x.translate(0, off);
      field(x, L, dip, L.page.seat, f);
      if (words) labels(x, L, dip);
      x.fillStyle = PAL.ink;
      title.forEach((w) => w.draw(x, max(0, l)));
      x.restore();
    }
    if (!down) {
      x.restore();
      x.fillStyle = PAL.ink;
      brush(x, hem, 13, 4 + twos(f), { from: 1, to: 1, drift: 1 });
      return this.him(f, L.two.sc);
    }
    if (s >= 0 && s < 14)
      b.apart((c) =>
        drawPuff(
          c,
          L.page.seat,
          L.page.box[1] + 14,
          170,
          (twos(s) + 1) / 14,
          twos(s),
          12,
          PAL,
          { up: 0.42, spread: 1.4 },
        ),
      );
    if (l >= 8) this.him(f, L.page.sc, dip / L.page.sc);
  }
}
