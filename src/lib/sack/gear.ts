import { brush, curve, rng, wobble, type P } from "./draw";
import { clamp, GHOST, mix, PAL, type Ctx } from "./kit";
import type { Layout } from "./layout";

/** What he films with: the roller screen and its rope, the camera, and the film that comes out of it. */

const { sin, cos, PI, hypot, min, max, abs, round } = Math;

export type Rig = {
  /** size of the props against the wide staging */
  u: number;
  sc: number;
  floor: number;
  /** the cloth when it's all the way down: left, top, width, height */
  screen: [x: number, y: number, w: number, h: number];
  /** the rope, and which side of it he pulls from */
  rope: number;
  pull: 1 | -1;
  cam: number;
  aim: number;
  /** where he stands to reach the lens, to pull the rope, and to crank */
  front: number;
  cord: number;
  behind: number;
  seat: number;
  pile: number;
  /** just out of the picture */
  off: number;
  top: number;
};

export function rig(L: Layout): Rig {
  const wide = L.w > L.h,
    { box, sc, seat } = L.page,
    u = sc / 2.05,
    ground = box[1],
    clear = 44 / L.k;
  if (wide) {
    const y = clamp(clear, 62, 130),
      h = ground - 30 - y,
      w = min(700, h * 1.6),
      rope = 440 + w / 2 + 44,
      cam = 1200;
    return {
      u,
      sc,
      floor: ground,
      screen: [440 - w / 2, y, w, h],
      rope,
      pull: 1,
      cam,
      aim: -0.07,
      front: rope + 98 * u,
      cord: rope + 98 * u,
      behind: cam + 190 * u,
      seat,
      pile: cam + 235 * u,
      off: L.view.x1 + 190,
      top: L.view.y0,
    };
  }
  const y = clamp(clear, 120, 200),
    h = min(438, ground - 262 - y),
    w = min(700, h * 1.6),
    rope = 450 + w / 2 + 40,
    cam = 440;
  return {
    u,
    sc,
    floor: ground,
    screen: [450 - w / 2, y, w, h],
    rope,
    pull: -1,
    cam,
    aim: -0.4,
    front: cam - 232 * u,
    cord: rope - 98 * u,
    behind: cam + 190 * u,
    seat,
    pile: cam + 235 * u,
    off: L.view.x1 + 180,
    top: L.view.y0,
  };
}

const line = (
  x: Ctx,
  pts: P[],
  w: number,
  seed: number,
  colour = PAL.ink,
  opt: Parameters<typeof brush>[4] = { from: 0.8, to: 0.8 },
) => {
  x.fillStyle = colour;
  brush(x, pts.length > 2 ? curve(pts, 8) : pts, w, seed, opt);
};
const fill = (x: Ctx, pts: P[], colour: string) => {
  x.fillStyle = colour;
  x.beginPath();
  pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
  x.closePath();
  x.fill();
};
/** A filled shape with a brush line round it. */
const solid = (
  x: Ctx,
  pts: P[],
  colour: string,
  w: number,
  seed: number,
  round = true,
) => {
  const l = round ? curve([...pts, pts[0]], 6) : [...pts, pts[0]];
  x.save();
  x.translate(0.6, 0.5);
  fill(x, l, colour);
  x.restore();
  x.fillStyle = PAL.ink;
  brush(x, l, w, seed, { from: 0.9, to: 0.9, side: 0.7, drift: 0.7 });
};
const ring = (cx: number, cy: number, rx: number, ry = rx, n = 20): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * PI * 2 + 0.4;
    return [cx + cos(a) * rx, cy + sin(a) * ry];
  });
const turn = ([px, py]: P, a: number, [ox, oy]: P = [0, 0]): P => {
  const c = cos(a),
    s = sin(a);
  return [
    ox + (px - ox) * c - (py - oy) * s,
    oy + (px - ox) * s + (py - oy) * c,
  ];
};

export type Slide =
  | { kind: "bare" | "light" }
  | { kind: "count"; n: number; hand: number; stuck?: boolean }
  /** soft is how far out of focus it is: 0 is sharp */
  | { kind: "shot"; image: CanvasImageSource; soft?: number };

const SW = 720,
  SH = 450;

/** The roller screen. Whatever is on it hangs with the cloth. */
export class Screen {
  /** 1 is up out of the picture, 0 is hanging in place */
  drop = 1;
  /** how much of the cloth is out */
  out = 0;
  sway = 0;
  private swayV = 0;
  private wave = 0;
  private waveV = 0;
  /** someone has the bar: it goes where their hands are */
  held = false;
  host = "";
  slide: Slide = { kind: "bare" };
  /** the picture on its way in from below, and how far it has come */
  next?: Slide;
  roll = 0;
  /** a picture on its way down from the roller: how much of it is still to come, and what it covers */
  fall = 0;
  was?: Slide;
  /** tilt of the roller on its cords */
  tip = 0;
  private tipV = 0;
  private card?: Ctx;
  private drawn = "";
  constructor(readonly R: Rig) {}

  get there() {
    return this.drop < 1;
  }
  private get rollY() {
    const [, y] = this.R.screen;
    return y - this.drop * (y - this.R.top + 90);
  }
  get length() {
    return this.out * this.R.screen[3];
  }
  /** the middle of the bottom bar */
  get bar(): P {
    const [x, , w] = this.R.screen;
    return [x + w / 2 + this.sway * this.out, this.rollY + 16 + this.length];
  }
  /** puts the bar at a height, as when it is pulled */
  barTo(y: number) {
    this.out = clamp((y - this.rollY - 16) / this.R.screen[3], 0, 1.04);
  }
  push(v: number) {
    this.swayV += v;
  }
  flap(v: number) {
    this.waveV += v;
  }
  jolt(v: number) {
    this.tipV += v;
  }
  step() {
    this.swayV += -this.sway * 0.075 - this.swayV * 0.07;
    this.sway += this.swayV;
    this.waveV += -this.wave * 0.5 - this.waveV * 0.2;
    this.wave += this.waveV;
    this.tipV += -this.tip * 0.3 - this.tipV * 0.22;
    this.tip += this.tipV;
  }
  get lively() {
    return (
      abs(this.swayV) > 0.15 || abs(this.sway) > 0.6 || abs(this.waveV) > 0.1
    );
  }
  /** a point of the cloth: across 0..1, and how far down from the roller */
  at(a: number, d: number): P {
    const [x, , w, h] = this.R.screen,
      L = max(1, this.length),
      t = clamp(d / L),
      full = clamp(d / h);
    return [
      x +
        a * w +
        this.sway * this.out * t ** 1.5 +
        this.wave * sin(full * 7 + a * 2) * 5 * t +
        this.tip * (a - 0.5) * 6,
      this.rollY +
        16 +
        d +
        this.tip * (a - 0.5) * 26 -
        abs(this.sway) * 0.02 * t * d * 0.2,
    ];
  }

  /** A picture out of focus is a small copy of it, drawn big. */
  private blurred(image: CanvasImageSource, soft: number) {
    const size = soft > 1.5 ? 64 : soft > 0.75 ? 120 : 220,
      kept = this.small.get(image as object) ?? new Map<number, Ctx>();
    this.small.set(image as object, kept);
    let c = kept.get(size);
    if (!c) {
      c = document.createElement("canvas").getContext("2d")!;
      c.canvas.width = size;
      c.canvas.height = Math.round((size * SH) / SW);
      c.imageSmoothingQuality = "high";
      c.drawImage(image, 0, 0, c.canvas.width, c.canvas.height);
      kept.set(size, c);
    }
    return c.canvas;
  }
  private small = new WeakMap<object, Map<number, Ctx>>();
  private paint(s: Slide, n: number): CanvasImageSource {
    if (s.kind === "shot")
      return s.soft && s.soft > 0.3 ? this.blurred(s.image, s.soft) : s.image;
    const key =
      s.kind === "count"
        ? `c${s.n}/${round(s.hand * 12)}/${s.stuck ? n % 4 : 0}`
        : "b";
    if (!this.card) {
      const c = document.createElement("canvas");
      c.width = SW;
      c.height = SH;
      this.card = c.getContext("2d")!;
    }
    const c = this.card;
    if (key + this.host === this.drawn) return c.canvas;
    this.drawn = key + this.host;
    c.fillStyle = PAL.cloth;
    c.fillRect(0, 0, SW, SH);
    if (s.kind === "count") countdown(c, s.n, s.hand, n, !!s.stuck);
    else {
      address(c, this.host);
    }
    return c.canvas;
  }

  /** Rows of a picture laid on rows of the cloth, in strips, so it leans and ripples with it. */
  private project(
    x: Ctx,
    img: CanvasImageSource,
    v0: number,
    v1: number,
    d0: number,
    d1: number,
  ) {
    if (d1 - d0 < 0.5) return;
    const m = 11 * this.R.u,
      a0 = m / this.R.screen[2],
      { width: iw, height: ih } = img as { width: number; height: number },
      strips = max(1, Math.ceil((d1 - d0) / 52));
    for (let i = 0; i < strips; i++) {
      const p = i / strips,
        q = (i + 1) / strips,
        A = this.at(a0, mix(d0, d1, p)),
        B = this.at(1 - a0, mix(d0, d1, p)),
        C = this.at(a0, mix(d0, d1, q));
      x.save();
      x.transform(
        B[0] - A[0],
        B[1] - A[1],
        C[0] - A[0],
        C[1] - A[1] + 0.6,
        A[0],
        A[1],
      );
      x.drawImage(
        img,
        0,
        mix(v0, v1, p) * ih,
        iw,
        (v1 - v0) * (q - p) * ih,
        0,
        0,
        1,
        1,
      );
      x.restore();
    }
  }

  draw(x: Ctx, n: number) {
    if (!this.there) return;
    const { R } = this,
      [sx, , w] = R.screen,
      u = R.u,
      L = this.length,
      y = this.rollY,
      n4 = n - (n % 4),
      thick = 9 + 15 * (1 - clamp(this.out)),
      end = (side: number): P => [
        sx + w / 2 + side * (w / 2 + 16 * u),
        y + this.tip * side * 13,
      ];
    // the cords it hangs on
    for (const s of [-1, 1]) {
      const e = end(s * 0.34);
      line(
        x,
        [e, [e[0] + s * 3, (e[1] + R.top) / 2], [e[0], R.top - 20]],
        3 * u,
        n4 + s,
        PAL.ink,
        { from: 1, to: 1, drift: 0.4 },
      );
    }
    if (L > 3) {
      const rows = max(2, Math.ceil(L / 40)),
        left: P[] = [],
        right: P[] = [];
      for (let i = 0; i <= rows; i++) {
        left.push(this.at(0, (i / rows) * L));
        right.push(this.at(1, (i / rows) * L));
      }
      // its shadow on the paper
      x.save();
      x.globalAlpha = 0.1;
      x.translate(10 * u, 12 * u);
      fill(x, [...left, ...right.slice().reverse()], PAL.ink);
      x.restore();
      fill(x, [...left, ...right.slice().reverse()], PAL.cloth);
      // the picture is fixed to the bottom of the cloth, so it comes off the roller feet first
      const m = 11 * u,
        H = R.screen[3] - 2 * m,
        base = L - m - H,
        rows0 = (v: number) => base + v * H;
      const put = (
        s: Slide,
        v0: number,
        v1: number,
        to0: number,
        to1: number,
      ) => {
        const d0 = rows0(to0),
          d1 = rows0(to1);
        if (d1 <= 1) return;
        const cut = d0 < 1 ? (1 - d0) / (d1 - d0) : 0;
        this.project(x, this.paint(s, n), mix(v0, v1, cut), v1, max(1, d0), d1);
      };
      if (this.fall > 0) {
        // dropped in from the top, over whatever was there
        put(this.was ?? { kind: "bare" }, 0, 1, 0, 1);
        put(this.slide, this.fall, 1, 0, 1 - this.fall);
      } else if (this.next && this.roll > 0) {
        const r = clamp(this.roll);
        put(this.slide, r, 1, 0, 1 - r);
        put(this.next, 0, r, 1 - r, 1);
        if (r < 0.99 && rows0(1 - r) > 2)
          line(
            x,
            [0.016, 0.3, 0.7, 0.984].map((a) => this.at(a, rows0(1 - r))),
            5 * u,
            n4 + 71,
          );
      } else put(this.slide, 0, 1, 0, 1);
      // light with no film in front of it: the marks are drawn straight on, the card under them stays as it was
      if (this.slide.kind === "light" && !this.next && rows0(0) > 1) {
        const A = this.at(m / w, rows0(0)),
          B = this.at(1 - m / w, rows0(0)),
          C = this.at(m / w, rows0(1));
        x.save();
        x.transform(
          (B[0] - A[0]) / SW,
          (B[1] - A[1]) / SW,
          (C[0] - A[0]) / SH,
          (C[1] - A[1]) / SH,
          A[0],
          A[1],
        );
        scratches(x, n - (n % 2));
        x.restore();
      }
      // a painted edge, so the picture isn't cut with a ruler
      x.fillStyle = PAL.cloth;
      const a0 = m / w;
      for (const a of [a0 * 0.75, 1 - a0 * 0.75]) {
        const e: P[] = [];
        for (let i = 0; i <= rows; i++)
          e.push(this.at(a, max(0, (i / rows) * L)));
        brush(x, e, m * 0.9, n4 + a * 9, {
          from: 1,
          to: 1,
          rough: 0.2,
          drift: 0.5,
        });
      }
      for (const d of [rows0(0) - m * 0.25, rows0(1) + m * 0.25])
        if (d > 0)
          brush(
            x,
            [0, 0.25, 0.5, 0.75, 1].map((a) => this.at(a, d)),
            m * 0.9,
            n4 + d,
            { from: 1, to: 1, rough: 0.2, drift: 0.5 },
          );
      x.fillStyle = PAL.shade;
      brush(
        x,
        [0.02, 0.3, 0.7, 0.98].map((a): P => {
          const p = this.at(a, 0);
          return [p[0], p[1] + 3 * u];
        }),
        7 * u,
        n4 + 3,
        { from: 1, to: 1, rough: 0.3 },
      );
      x.fillStyle = PAL.ink;
      brush(x, left, 4.2 * u, n4 + 11, { from: 1, to: 1, drift: 0.5 });
      brush(x, right, 5.2 * u, n4 + 12, { from: 1, to: 1, drift: 0.5 });
    }
    // the bar along the bottom, and the ring to pull it by
    const bl = this.at(-0.022, L),
      br = this.at(1.022, L),
      mid = this.at(0.5, L);
    line(x, [bl, [mid[0], mid[1] + 1.5], br], 13 * u, n4 + 21, PAL.ink, {
      from: 1,
      to: 1,
      drift: 0.6,
      side: 0.4,
    });
    line(
      x,
      ring(mid[0], mid[1] + 19 * u, 7 * u, 9 * u, 10),
      3.4 * u,
      n4 + 22,
      PAL.ink,
      {
        from: 1,
        to: 1,
      },
    );
    // the roller, thicker while the cloth is on it
    const a = end(-1),
      b = end(1);
    line(
      x,
      [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1], b],
      (thick * 2 + 2) * u,
      n4 + 31,
      PAL.ink,
      {
        from: 1,
        to: 1,
        drift: 0.5,
        rough: 0.06,
      },
    );
    x.fillStyle = PAL.shade;
    brush(
      x,
      [0.06, 0.3, 0.62].map((t): P => [
        mix(a[0], b[0], t),
        mix(a[1], b[1], t) - thick * 0.45 * u,
      ]),
      thick * 0.34 * u,
      n4 + 32,
      { from: 0.3, to: 0.05, rough: 0.5 },
    );
    for (const e of [a, b])
      solid(
        x,
        ring(e[0], e[1], 7 * u, (thick + 5) * u, 10),
        PAL.ink,
        2,
        n4 + 33,
        false,
      );
  }
}

/** The address, in pencil, the way he'd write it on the cloth. */
function address(c: Ctx, host: string) {
  if (!host) return;
  let size = 78;
  c.font = `800 ${size}px Brush, Sheet, sans-serif`;
  const wide = c.measureText(host).width;
  if (wide > SW - 120) size *= (SW - 120) / wide;
  c.font = `800 ${size}px Brush, Sheet, sans-serif`;
  c.save();
  c.translate(SW / 2, SH / 2);
  c.rotate(-0.035);
  c.textAlign = "center";
  c.globalAlpha = 0.86;
  c.fillStyle = GHOST.ink;
  c.fillText(host, 0, size * 0.3);
  const half = min(wide, SW - 120) / 2;
  brush(
    c,
    curve(
      [
        [-half - 6, size * 0.62],
        [-half * 0.2, size * 0.7],
        [half + 10, size * 0.58],
      ],
      8,
    ),
    4,
    host.length,
    { from: 0.6, to: 0.2, rough: 0.5, drift: 1.4 },
  );
  c.restore();
}
/** Scratches, dust and a hair in the gate. */
function scratches(c: Ctx, n: number) {
  const r = rng(n * 3 + 2);
  r();
  c.fillStyle = PAL.shade;
  for (let i = 0; i < 3; i++) {
    const X = 40 + r() * (SW - 80),
      y0 = r() * SH * 0.5,
      len = 60 + r() * 260;
    brush(
      c,
      [
        [X, y0],
        [X + 3 * (r() - 0.5), y0 + len / 2],
        [X + 2, y0 + len],
      ],
      2.2,
      n + i,
      { rough: 0.6 },
    );
  }
  c.fillStyle = PAL.ink;
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.ellipse(r() * SW, r() * SH, 1.5 + r() * 3, 1 + r() * 2, r() * 3, 0, 7);
    c.fill();
  }
  // a hair in the gate
  const hx = 70 + r() * 80,
    hy = SH - 30 - r() * 30;
  brush(
    c,
    curve(
      [
        [hx, SH],
        [hx + 14, hy + 20],
        [hx + 4, hy],
        [hx + 22, hy - 12],
      ],
      6,
    ),
    2.4,
    n,
    { rough: 0.5 },
  );
}
/** The countdown on the front of a reel: two rings, a cross, a number, and the hand sweeping round. */
function countdown(
  c: Ctx,
  num: number,
  hand: number,
  n: number,
  stuck: boolean,
) {
  const cx = SW / 2,
    cy = SH / 2,
    seed = stuck ? n : 0,
    j = stuck ? sin(n * 2.4) * 0.012 : 0,
    a = -PI / 2 + (hand + j) * PI * 2;
  c.fillStyle = PAL.shade;
  c.globalAlpha = 0.55;
  c.beginPath();
  c.moveTo(cx, cy);
  c.arc(cx, cy, 520, -PI / 2, a);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;
  c.fillStyle = PAL.ink;
  brush(
    c,
    [
      [0, cy],
      [cx, cy + 1],
      [SW, cy],
    ],
    3,
    4 + seed,
    { from: 1, to: 1 },
  );
  brush(
    c,
    [
      [cx, 0],
      [cx + 1, cy],
      [cx, SH],
    ],
    3,
    5 + seed,
    { from: 1, to: 1 },
  );
  brush(c, ring(cx, cy, 196, 196, 40), 7, 6 + seed, {
    from: 1,
    to: 1,
    drift: 1,
  });
  brush(c, ring(cx, cy, 168, 168, 40), 4, 7 + seed, {
    from: 1,
    to: 1,
    drift: 1,
  });
  brush(
    c,
    [
      [cx, cy],
      [cx + cos(a) * 260, cy + sin(a) * 260],
      [cx + cos(a) * 520, cy + sin(a) * 520],
    ],
    6,
    8 + seed,
    { from: 1, to: 1 },
  );
  c.font = "800 250px Brush, Sheet, sans-serif";
  c.textAlign = "center";
  c.fillStyle = PAL.cloth;
  c.fillText(String(num), cx + 5, cy + 92);
  c.fillStyle = PAL.ink;
  c.fillText(String(num), cx, cy + 88);
}

/** The rope beside the screen. Pulled down it brings the page up, let go it runs back. */
export class Rope {
  /** how far the handle is below where it hangs, and off to the side */
  down = 0;
  side = 0;
  held = false;
  private v = 0;
  private sv = 0;
  private belly = 0;
  private bv = 0;
  constructor(readonly R: Rig) {}
  get home(): P {
    return [this.R.rope, this.R.floor - 300 * this.R.u];
  }
  get handle(): P {
    const h = this.home;
    return [h[0] + this.side, h[1] + this.down];
  }
  /** takes the handle to a point */
  to([X, Y]: P) {
    const h = this.home;
    this.side = X - h[0];
    this.v = Y - h[1] - this.down;
    this.down = Y - h[1];
    this.held = true;
  }
  let() {
    this.held = false;
  }
  twang(v: number) {
    this.bv += v;
  }
  step() {
    if (!this.held) {
      this.v += -this.down * 0.16 - this.v * 0.24;
      this.down += this.v;
      this.sv += -this.side * 0.07 - this.sv * 0.09;
      this.side += this.sv;
    }
    this.bv += -this.belly * 0.4 - this.bv * 0.14;
    this.belly += this.bv;
  }
  get lively() {
    return (
      !this.held &&
      (abs(this.v) > 0.3 || abs(this.sv) > 0.2 || abs(this.bv) > 0.2)
    );
  }
  draw(x: Ctx, n: number, top: number) {
    const u = this.R.u,
      [hx, hy] = this.handle,
      ax = this.R.rope,
      ay = top,
      n4 = n - (n % 4),
      mid: P = [
        (ax + hx) / 2 + this.belly + (this.held ? 0 : this.side * 0.2),
        (ay + hy) / 2,
      ];
    const [sx, , sw] = this.R.screen,
      side = ax > sx + sw / 2 ? 1 : -1,
      arm: P = [sx + sw / 2 + side * (sw / 2 + 14 * u), ay];
    line(x, [arm, [ax + side * 6 * u, ay - 1]], 5 * u, n4 + 4, PAL.ink, {
      from: 1,
      to: 1,
    });
    line(
      x,
      [[ax, ay - 2 * u], mid, [hx, hy - 10 * u]],
      4.4 * u,
      n4 + 5,
      PAL.ink,
      {
        from: 1,
        to: 1,
        drift: 0.5,
      },
    );
    // a wooden toggle on the end
    const a = clamp((hx - mid[0]) / 80, -0.5, 0.5);
    solid(
      x,
      [
        [-7, -12],
        [7, -12],
        [9, 12],
        [0, 17],
        [-9, 12],
      ].map(([px, py]) =>
        turn([hx + px * u, hy + py * u], -a, [hx, hy - 10 * u]),
      ),
      PAL.cloth,
      3 * u,
      n4 + 6,
    );
  }
}

/** how high the top of the legs is */
const HEAD = 132;

export type CamState = {
  x: number;
  /** leaning over on its legs, and how far the front leg has given way */
  tilt: number;
  fold: number;
  /** crank: turns, and whether it is still on */
  crank: number;
  /** it stands on a board with wheels */
  dolly?: boolean;
  /** how far the focus knob is turned */
  focus?: number;
  /** the crank has come off, and he has it */
  loose?: boolean;
  /** the cloth at the back: where its far end is held, when someone is under it */
  hood?: { over: P[] } | null;
  shake?: number;
};

/** Points on the camera other things need: the crank handle, the lens, where the film comes out. */
export function camPoints(R: Rig, s: CamState) {
  const u = R.u,
    tilt = s.tilt - s.fold * 0.2,
    ground = R.floor - (s.dolly ? 17 * u : 0),
    foot: P = [s.x + 78 * u, ground],
    lean = (p: P) => turn(p, tilt, foot),
    head = lean([s.x, ground - HEAD * u + s.fold * 4 * u]),
    on = (px: number, py: number): P =>
      turn([head[0] + px * u, head[1] + py * u], tilt + R.aim, head),
    axle = on(26, -62),
    a = s.crank * PI * 2;
  return {
    head,
    on,
    lean,
    foot,
    axle,
    handle: [axle[0] + cos(a) * 31 * u, axle[1] + sin(a) * 31 * u] as P,
    lens: on(-146, -64),
    slot: on(74, -16),
    back: on(80, -116),
    top: on(0, -150),
    screw: on(-8, -2),
    knob: on(-44, -66),
    ground,
  };
}

export function drawCamera(
  x: Ctx,
  R: Rig,
  s: CamState,
  n: number,
  part: "back" | "front" | "all" = "all",
) {
  const u = R.u,
    n4 = n - (n % 4),
    c = camPoints(R, s),
    { head, on } = c,
    shake = s.shake ? sin(n * 2.1) * s.shake : 0;
  x.save();
  if (shake) x.translate(shake, 0);
  if (part !== "front") {
    if (s.dolly) {
      const y = R.floor - 9 * u,
        turned = s.x / (9 * u);
      line(
        x,
        [
          [s.x - 104 * u, y - 5 * u],
          [s.x + 2 * u, y - 6 * u],
          [s.x + 108 * u, y - 5 * u],
        ],
        8 * u,
        n4 + 30,
        PAL.ink,
        { from: 1, to: 1, side: 0.5 },
      );
      for (const wx of [-74, 78]) {
        solid(
          x,
          ring(s.x + wx * u, y, 9 * u, 9 * u, 10),
          PAL.cloth,
          3 * u,
          n4 + 31 + wx,
          false,
        );
        line(
          x,
          [
            [s.x + wx * u - cos(turned) * 6 * u, y - sin(turned) * 6 * u],
            [s.x + wx * u + cos(turned) * 6 * u, y + sin(turned) * 6 * u],
          ],
          2.2 * u,
          n4 + 33,
          PAL.ink,
          { from: 1, to: 1 },
        );
      }
    }
    // legs: the far one first
    const legs = (to: P, w: number, seed: number, knee = 0) => {
      const m: P = [(head[0] + to[0]) / 2, (head[1] + to[1]) / 2];
      if (knee) {
        const k: P = [m[0] + knee * 34 * u, m[1] + knee * 10 * u];
        line(x, [head, k], w * u, n4 + seed, PAL.ink, {
          from: 1,
          to: 0.9,
          side: 0.6,
        });
        line(x, [k, to], w * 0.8 * u, n4 + seed + 1, PAL.ink, {
          from: 0.9,
          to: 0.6,
          side: 0.6,
        });
        solid(
          x,
          ring(k[0], k[1], 5.5 * u, 5.5 * u, 8),
          PAL.cloth,
          2.4 * u,
          n4 + seed + 2,
          false,
        );
      } else {
        line(x, [head, to], w * u, n4 + seed, PAL.ink, {
          from: 1,
          to: 0.55,
          side: 0.6,
        });
        x.fillStyle = PAL.shade;
        brush(
          x,
          [mix2(head, to, 0.15), mix2(head, to, 0.5)],
          w * 0.22 * u,
          n4 + seed + 7,
          { rough: 0.5 },
        );
      }
    };
    const far = c.lean([s.x + 14 * u, c.ground - 7 * u]);
    legs(far, 7.5, 40);
    legs(c.foot, 10, 43);
    const front: P = [s.x - 74 * u + s.fold * 16 * u, c.ground];
    legs(front, 10, 46, s.fold);
    // the head they meet in
    solid(
      x,
      [on(-22, -14), on(22, -14), on(15, 8), on(-15, 8)],
      PAL.ink,
      3 * u,
      n4 + 50,
    );
    // magazines
    for (const [mx, my, r, seed] of [
      [-36, -146, 37, 60],
      [38, -150, 40, 64],
    ]) {
      const m = on(mx, my);
      solid(
        x,
        ring(m[0], m[1], r * u, r * u, 18),
        PAL.ink,
        3 * u,
        n4 + seed,
        false,
      );
      x.fillStyle = PAL.shade;
      brush(
        x,
        ring(m[0], m[1], r * 0.62 * u, r * 0.62 * u, 18).slice(9, 16),
        3.2 * u,
        n4 + seed + 1,
        { rough: 0.5 },
      );
      solid(
        x,
        ring(m[0], m[1], 6 * u, 6 * u, 8),
        PAL.cloth,
        2 * u,
        n4 + seed + 2,
        false,
      );
    }
    // the box
    solid(
      x,
      [on(-84, -118), on(76, -120), on(80, -14), on(-82, -12)],
      PAL.stamp,
      4.4 * u,
      n4 + 70,
      false,
    );
    x.fillStyle = PAL.ink;
    brush(x, [on(-84, -100), on(0, -101), on(77, -102)], 2.2 * u, n4 + 71, {
      from: 1,
      to: 1,
    });
    x.fillStyle = PAL.shade;
    brush(x, [on(-74, -108), on(-30, -109), on(10, -108.5)], 4 * u, n4 + 72, {
      from: 0.2,
      to: 0.05,
      rough: 0.5,
    });
    for (const [rx, ry] of [
      [-70, -24],
      [66, -26],
      [-70, -90],
    ])
      solid(
        x,
        ring(...on(rx, ry), 2.6 * u, 2.6 * u, 6),
        PAL.cloth,
        1.2 * u,
        n4 + 73 + rx,
        false,
      );
    // lens, and the shade in front of it
    solid(
      x,
      [on(-84, -86), on(-116, -84), on(-116, -44), on(-84, -42)],
      PAL.ink,
      3 * u,
      n4 + 80,
      false,
    );
    solid(
      x,
      [on(-116, -82), on(-150, -100), on(-152, -28), on(-116, -46)],
      PAL.stamp,
      3.6 * u,
      n4 + 82,
      false,
    );
    x.fillStyle = PAL.cloth;
    brush(x, [on(-108, -78), on(-109, -66), on(-108, -56)], 3 * u, n4 + 83, {
      rough: 0.5,
    });
    // finder on top
    solid(
      x,
      [on(-78, -134), on(-48, -134), on(-48, -120), on(-78, -120)],
      PAL.ink,
      2.4 * u,
      n4 + 86,
      false,
    );
  }
  if (part !== "back") {
    // the knob he focuses with, and the crank, on the side that faces us
    solid(
      x,
      ring(c.knob[0], c.knob[1], 7 * u, 7 * u, 8),
      PAL.ink,
      2 * u,
      n4 + 88,
      false,
    );
    const fa = (s.focus ?? 0) * 1.6 - 0.8;
    line(
      x,
      [c.knob, [c.knob[0] + sin(fa) * 6 * u, c.knob[1] - cos(fa) * 6 * u]],
      2.4 * u,
      n4 + 89,
      PAL.cloth,
      { from: 1, to: 1 },
    );
    solid(
      x,
      ring(c.axle[0], c.axle[1], 9 * u, 9 * u, 10),
      PAL.cloth,
      2.6 * u,
      n4 + 90,
      false,
    );
    if (!s.loose) {
      line(x, [c.axle, c.handle], 6.5 * u, n + 91, PAL.ink, { from: 1, to: 1 });
      solid(
        x,
        ring(c.handle[0], c.handle[1], 6.5 * u, 6.5 * u, 8),
        PAL.cloth,
        2.6 * u,
        n + 92,
        false,
      );
    }
  }
  x.restore();
}
const mix2 = (a: P, b: P, t: number): P => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
];

/** A crank on its own, held by the knob. */
export function drawCrank(x: Ctx, u: number, at: P, angle: number, n: number) {
  const end: P = [at[0] + cos(angle) * 31 * u, at[1] + sin(angle) * 31 * u];
  line(x, [at, end], 6.5 * u, n + 91, PAL.ink, { from: 1, to: 1 });
  solid(
    x,
    ring(at[0], at[1], 6.5 * u, 6.5 * u, 8),
    PAL.cloth,
    2.6 * u,
    n + 92,
    false,
  );
  solid(
    x,
    ring(end[0], end[1], 4 * u, 4 * u, 6),
    PAL.ink,
    1.5 * u,
    n + 93,
    false,
  );
}

/**
 * The black cloth at the back of the camera. It hangs from the top edge, and lies over whatever is
 * under it: over is the line it has to clear, from the camera outwards.
 */
export function drawHood(x: Ctx, R: Rig, s: CamState, n: number, lift = 0) {
  const u = R.u,
    c = camPoints(R, s),
    n2 = n - (n % 2),
    wob = wobble(n2 + 5),
    a = c.on(60, -124),
    over = s.hood?.over;
  let topLine: P[], hem: P[];
  if (over) {
    topLine = [a, ...over];
    const last = over[over.length - 1],
      first = over[0];
    hem = [
      [last[0] + 20 * u, last[1] + 58 * u],
      [last[0] - 12 * u, last[1] + (78 - lift * 40) * u],
      [
        mix(first[0], last[0], 0.5),
        max(first[1], last[1]) + (66 - lift * 50) * u,
      ],
      [first[0] - 6 * u, first[1] + (70 - lift * 40) * u],
      c.on(84, -40),
    ];
  } else {
    const b = c.on(92, -112);
    topLine = [a, b];
    hem = [
      [b[0] + 10 * u, b[1] + 54 * u],
      [b[0] + (16 + 3 * wob(1)) * u, b[1] + 100 * u],
      [b[0] - 4 * u, b[1] + 92 * u],
      c.on(84, -40),
    ];
  }
  const all = curve([...topLine, ...hem, c.on(70, -90), a], 6);
  x.save();
  x.translate(0.6, 0.5);
  fill(x, all, PAL.ink);
  x.restore();
  x.fillStyle = PAL.ink;
  brush(x, all, 3.4 * u, n2 + 7, { from: 1, to: 1, drift: 0.8 });
  // folds catch the light
  x.fillStyle = PAL.stamp;
  const top = topLine[topLine.length - 1],
    low = hem[1];
  for (let i = 0; i < 3; i++) {
    const t = 0.25 + i * 0.27,
      p0 = mix2(topLine[min(topLine.length - 1, 1)], top, t),
      p1 = mix2(hem[hem.length - 2], low, t);
    brush(
      x,
      curve(
        [
          [p0[0], p0[1] + 12 * u],
          [mix(p0[0], p1[0], 0.5) + 5 * u * wob(i), mix(p0[1], p1[1], 0.5)],
          [p1[0], p1[1] - 12 * u],
        ],
        6,
      ),
      3.2 * u,
      n2 + 20 + i,
      { from: 0.4, to: 0.05, rough: 0.5 },
    );
  }
}

type Loop = {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  seed: number;
  solid?: boolean;
};

/** The frames on a ribbon of film: short light bars along it, all filled in one go. */
function frames(x: Ctx, bars: [P, P][], w: number) {
  x.beginPath();
  for (const [a, b] of bars) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = hypot(dx, dy) || 1,
      nx = ((-dy / l) * w) / 2,
      ny = ((dx / l) * w) / 2;
    x.moveTo(a[0] + nx, a[1] + ny);
    x.lineTo(b[0] + nx, b[1] + ny);
    x.lineTo(b[0] - nx, b[1] - ny);
    x.lineTo(a[0] - nx, a[1] - ny);
    x.closePath();
  }
  x.fill();
}

/** One curl of film: a dark ribbon with its frames showing. */
function drawLoop(x: Ctx, l: Loop, u: number, n: number, squash = 1) {
  const pts: P[] = [];
  for (let i = 0; i <= 22; i++) {
    const a = -0.9 + (i / 22) * (PI * 2 + 1.3),
      grow = 1 + i * 0.012;
    pts.push(
      turn(
        [
          l.x + cos(a) * l.rx * grow,
          l.y - l.ry * squash + sin(a) * l.ry * squash * grow,
        ],
        l.rot,
        [l.x, l.y - l.ry * squash],
      ),
    );
  }
  x.fillStyle = PAL.ink;
  if (l.solid) {
    x.beginPath();
    x.ellipse(
      l.x,
      l.y - l.ry * squash,
      l.rx * 0.96,
      l.ry * squash * 1.05,
      l.rot,
      0,
      7,
    );
    x.fill();
  }
  brush(x, pts, 10.5 * u, l.seed + n, { from: 0.7, to: 0.7, drift: 0.4 });
  x.fillStyle = PAL.shade;
  frames(
    x,
    Array.from({ length: 10 }, (_, j): [P, P] => [
      pts[1 + j * 2],
      mix2(pts[1 + j * 2], pts[2 + j * 2], 0.55),
    ]),
    4.6 * u,
  );
}

/** The film he has shot so far, in a heap behind the camera. */
export class Film {
  loops: Loop[] = [];
  /** how many of them have reached the floor */
  private laid = 0;
  private falling: { l: Loop; from: P; f: number }[] = [];
  private heap?: Ctx;
  private high: Float32Array;
  private box: [number, number, number, number];
  private r = rng(57);
  private heaped = 0;
  /** where the heap is centred; it moves if it is dragged */
  shift: P = [0, 0];
  stretch = 1;
  constructor(
    readonly R: Rig,
    private scale: number,
  ) {
    const u = R.u;
    this.high = new Float32Array(40);
    this.box = [R.pile - 290 * u, R.floor - 330 * u, 580 * u, 360 * u];
  }
  get count() {
    return this.loops.length;
  }
  /** how high the heap stands at a place */
  heightAt(X: number) {
    const i = clamp(round(((X - this.box[0]) / this.box[2]) * 39), 0, 39);
    return this.high[i];
  }
  /** One more curl. from is where it leaves the camera; without it, it is just there. */
  add(from?: P, at?: number) {
    const { R, r, high } = this,
      u = R.u,
      i = this.loops.length,
      // a heap that is meant to cover something is made of bigger curls, with nothing showing through
      big = at !== undefined,
      spread = big ? 118 * u : (64 + 17 * Math.sqrt(i)) * u,
      X = (at ?? R.pile) + (r() + r() - 1) * spread,
      rx = (big ? 40 + r() * 24 : 26 + r() * 20) * u,
      ry = (big ? 24 + r() * 14 : 15 + r() * 13) * u,
      b0 = clamp(round(((X - rx - this.box[0]) / this.box[2]) * 39), 0, 39),
      b1 = clamp(round(((X + rx - this.box[0]) / this.box[2]) * 39), 0, 39),
      // a mound, filled from the bottom up
      over = max(0, 1 - ((X - (at ?? R.pile)) / (spread * 1.15)) ** 2),
      tall = big
        ? 196 * u * min(1, ++this.heaped / 44) ** 0.8
        : (8 * Math.sqrt(i) + 2) * u,
      top = tall * over * (big ? 0.72 + 0.28 * r() : 0.4 + 0.6 * r());
    for (let b = b0; b <= b1; b++) high[b] = max(high[b], top + ry);
    const l: Loop = {
      x: X,
      y: R.floor - top + 3 * u,
      rx,
      ry,
      rot: (r() - 0.5) * 0.9,
      seed: i * 7,
      solid: big,
    };
    this.loops.push(l);
    if (from) this.falling.push({ l, from, f: 0 });
  }
  step() {
    for (const q of this.falling) q.f++;
  }
  get lively() {
    return this.falling.length > 0;
  }
  private bake() {
    if (!this.heap) {
      const c = document.createElement("canvas");
      c.width = Math.ceil(this.box[2] * this.scale);
      c.height = Math.ceil(this.box[3] * this.scale);
      this.heap = c.getContext("2d")!;
      this.heap.setTransform(
        this.scale,
        0,
        0,
        this.scale,
        -this.box[0] * this.scale,
        -this.box[1] * this.scale,
      );
      this.laid = 0;
    }
    const done = new Set(
      this.falling.filter((q) => q.f < FALL).map((q) => q.l),
    );
    this.falling = this.falling.filter((q) => q.f < FALL);
    while (this.laid < this.loops.length && !done.has(this.loops[this.laid])) {
      drawLoop(this.heap, this.loops[this.laid], this.R.u, 0);
      this.laid++;
    }
  }
  /** The heap, and the curls still on their way down. */
  draw(x: Ctx, n: number) {
    if (!this.loops.length) return;
    this.bake();
    const [bx, by, bw, bh] = this.box;
    x.save();
    if (this.stretch !== 1 || this.shift[0] || this.shift[1]) {
      x.translate(this.R.pile + this.shift[0], this.R.floor + this.shift[1]);
      x.scale(1 / Math.sqrt(this.stretch), this.stretch);
      x.translate(-this.R.pile, -this.R.floor);
    }
    x.drawImage(this.heap!.canvas, bx, by, bw, bh);
    x.restore();
    for (const { l, from, f } of this.falling) {
      const t = clamp(f / (FALL - 3)),
        land = f - (FALL - 3);
      drawLoop(
        x,
        {
          ...l,
          x: mix(from[0], l.x, 1 - (1 - t) ** 2),
          y: mix(from[1] + l.ry * 2, l.y, t * t),
          rot: l.rot + (1 - t) * 1.2,
        },
        this.R.u,
        n - (n % 2),
        land < 0 ? 1 + 0.25 * t : land === 0 ? 0.6 : land === 1 ? 1.15 : 1,
      );
    }
  }
  /** The ribbon from the camera down to the heap. slack swings it. */
  strand(x: Ctx, from: P, n: number, run: number) {
    const u = this.R.u,
      to: P = [
        from[0] + 26 * u,
        this.R.floor -
          clamp(this.heightAt(from[0] + 26 * u) * 0.8, 4 * u, 70 * u),
      ],
      pts: P[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push([
        mix(from[0], to[0], t) + sin(t * 6 - run * 1.3) * 9 * u * sin(t * PI),
        mix(from[1], to[1], t ** 1.5),
      ]);
    }
    x.fillStyle = PAL.ink;
    brush(x, curve(pts, 4), 9.5 * u, n - (n % 2) + 3, {
      from: 1,
      to: 0.8,
      drift: 0.3,
    });
    x.fillStyle = PAL.shade;
    const o = (run * 0.5) % 1;
    frames(
      x,
      Array.from({ length: 8 }, (_, i): [P, P] => [
        mix2(pts[i], pts[i + 1], o * 0.5),
        mix2(pts[i], pts[i + 1], 0.5 + o * 0.4),
      ]),
      4.2 * u,
    );
  }
  /** Starts over with this many curls already down. */
  fillTo(count: number) {
    while (this.loops.length < count) this.add();
  }
}
const FALL = 9;

/** A ribbon of film through points, for strips held up and film trailing behind him. */
export function drawStrip(x: Ctx, pts: P[], u: number, n: number, w = 10) {
  const l = curve(pts, 6);
  x.fillStyle = PAL.ink;
  brush(x, l, w * u, n + 3, { from: 1, to: 1, drift: 0.3 });
  x.fillStyle = PAL.cloth;
  for (let i = 2; i < l.length - 3; i += 4)
    brush(x, [l[i], l[i + 1], l[i + 2]], w * 0.48 * u, n + i, {
      from: 1,
      to: 1,
      rough: 0.2,
    });
}

/** A stopwatch held at a point: case, button, and a hand that jumps. */
export function drawWatch(
  x: Ctx,
  [cx, cy]: P,
  u: number,
  n: number,
  hand: number,
  press = 0,
) {
  const n4 = n - (n % 4);
  solid(
    x,
    [
      [cx - 4 * u, cy - 21 * u + press * 3 * u],
      [cx + 4 * u, cy - 21 * u + press * 3 * u],
      [cx + 4 * u, cy - 12 * u],
      [cx - 4 * u, cy - 12 * u],
    ],
    PAL.ink,
    2 * u,
    n4 + 1,
    false,
  );
  solid(x, ring(cx, cy, 15 * u, 15 * u, 14), PAL.cloth, 3.4 * u, n4 + 2, false);
  const a = -PI / 2 + hand * PI * 2;
  line(
    x,
    [
      [cx, cy],
      [cx + cos(a) * 10 * u, cy + sin(a) * 10 * u],
    ],
    2.6 * u,
    n4 + 3,
    PAL.ink,
    { from: 1, to: 0.6 },
  );
}

/** A folding chair, seen from the side. open runs 0..1. */
export function drawChair(
  x: Ctx,
  [cx, cy]: P,
  u: number,
  n: number,
  open = 1,
  tip = 0,
) {
  const n4 = n - (n % 4),
    w = 30 * open + 4,
    at = (px: number, py: number): P =>
      turn([cx + px * u, cy + py * u], tip, [cx, cy]);
  line(x, [at(-w, 0), at(w * 0.9, -66)], 6 * u, n4 + 1, PAL.ink, {
    from: 1,
    to: 1,
  });
  line(
    x,
    [at(w, 0), at(-w * 0.9, -66), at(-w * 0.9 - 4 * (1 - open), -128)],
    6 * u,
    n4 + 2,
    PAL.ink,
    { from: 1, to: 1 },
  );
  line(
    x,
    [
      at(-w * 0.9 - 6, -64 - 2 * open),
      at(w * 0.9 + 12 * open, -66 + (1 - open) * 30),
    ],
    8 * u,
    n4 + 3,
    PAL.ink,
    { from: 1, to: 1 },
  );
  solid(
    x,
    [
      at(-w * 0.9 - 6, -132),
      at(-w * 0.9 + 6, -132),
      at(-w * 0.9 + 7, -98),
      at(-w * 0.9 - 5, -98),
    ],
    PAL.stamp,
    3 * u,
    n4 + 4,
    false,
  );
}

/** A plug on the end of a cable. */
export function drawPlug(
  x: Ctx,
  [cx, cy]: P,
  angle: number,
  u: number,
  n: number,
) {
  const n4 = n - (n % 4),
    at = (px: number, py: number): P =>
      turn([cx + px * u, cy + py * u], angle, [cx, cy]);
  line(x, [at(13, -6), at(27, -6)], 3.4 * u, n4 + 1, PAL.ink, {
    from: 1,
    to: 1,
  });
  line(x, [at(13, 6), at(27, 6)], 3.4 * u, n4 + 2, PAL.ink, { from: 1, to: 1 });
  solid(
    x,
    [at(-12, -11), at(9, -13), at(14, 0), at(9, 13), at(-12, 11)],
    PAL.cloth,
    3.4 * u,
    n4 + 3,
  );
}
export function drawCable(x: Ctx, pts: P[], u: number, n: number) {
  line(x, pts, 6.5 * u, n - (n % 4) + 9, PAL.ink, {
    from: 1,
    to: 1,
    drift: 0.6,
  });
}

/** A spring that has jumped out of something. t is how far it has got, 0..1. */
export function drawSpring(
  x: Ctx,
  from: P,
  to: P,
  u: number,
  n: number,
  coils = 6,
) {
  const pts: P[] = [],
    dx = to[0] - from[0],
    dy = to[1] - from[1],
    len = hypot(dx, dy) || 1,
    nx = -dy / len,
    ny = dx / len;
  for (let i = 0; i <= coils * 8; i++) {
    const t = i / (coils * 8),
      a = t * coils * PI * 2,
      r = 17 * u * (0.5 + 0.5 * t);
    pts.push([
      from[0] + dx * t + nx * sin(a) * r + (dx / len) * cos(a) * r * 0.35,
      from[1] + dy * t + ny * sin(a) * r + (dy / len) * cos(a) * r * 0.35,
    ]);
  }
  x.fillStyle = PAL.ink;
  brush(x, pts, 3.4 * u, n + 4, { from: 1, to: 1, drift: 0.2 });
  solid(x, ring(to[0], to[1], 5 * u, 5 * u, 6), PAL.cloth, 2 * u, n + 5, false);
}

/** Smoke: round lumps going up, each one bigger and thinner than the last. */
export function drawSmoke(
  x: Ctx,
  [cx, cy]: P,
  u: number,
  f: number,
  n: number,
  blown = 0,
) {
  const n2 = n - (n % 2),
    wob = wobble(n2 * 3 + 1);
  for (let i = 5; i >= 0; i--) {
    const age = ((f / 30 + i / 6) % 1) as number,
      r = (9 + 26 * age) * u,
      X = cx + (sin(age * 5 + i) * 14 + blown * age * 90) * u,
      Y = cy - age * 150 * u,
      l: P[] = [];
    if (age > 0.94) continue;
    for (let a = 0; a < PI * 2; a += 0.5)
      l.push([
        X + cos(a) * r * (1 + 0.12 * wob(a + i * 3)),
        Y + sin(a) * r * 0.9 * (1 + 0.12 * wob(a * 2 + i)),
      ]);
    const c = curve([...l, l[0]], 3);
    fill(x, c, PAL.ink);
    x.save();
    x.translate(-1.2 * u, -1.6 * u);
    x.scale(1, 1);
    fill(
      x,
      c.map(([px, py]): P => [
        X + (px - X) * (0.9 - age * 0.25),
        Y + (py - Y) * (0.9 - age * 0.25),
      ]),
      age > 0.55 ? PAL.shade : PAL.stamp,
    );
    x.restore();
  }
}

/** A nail in the wall and the mark a picture left round it. */
export function drawNail(x: Ctx, [cx, cy]: P, u: number, n: number) {
  const n4 = n - (n % 4);
  line(
    x,
    [
      [cx, cy],
      [cx + 9 * u, cy - 5 * u],
    ],
    5 * u,
    n4 + 1,
    PAL.ink,
    { from: 1, to: 0.8 },
  );
  solid(
    x,
    ring(cx + 10 * u, cy - 6 * u, 5 * u, 6 * u, 8),
    PAL.ink,
    1.5 * u,
    n4 + 2,
    false,
  );
  x.save();
  x.globalAlpha = 0.14;
  line(
    x,
    [
      [cx + 4 * u, cy + 4 * u],
      [cx + 22 * u, cy + 34 * u],
    ],
    5 * u,
    n4 + 3,
    PAL.ink,
    { from: 0.8, to: 0.1 },
  );
  x.restore();
}
