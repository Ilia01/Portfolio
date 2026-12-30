/** Draws one flour sack: body, brush line, folds, stamp. Every call is a fresh drawing of a pose. */

export type P = [number, number];
export type Pose = {
  /** where the feet stand, in sack units (a sack at rest is 100 tall), y grows downward */
  x: number;
  y: number;
  h: number;
  /** turn about the middle of the body, in radians */
  rot: number;
  /** how far the top leans sideways, and how far the belly pushes out */
  lean: number;
  bend: number;
  /** width of the top and the bottom against normal */
  top: number;
  bottom: number;
  /** arms: angle from straight out sideways (up is positive) and length */
  la: number;
  ra: number;
  ll: number;
  rl: number;
  /** how far each arm curls beyond its angle: cloth dragging behind */
  lc: number;
  rc: number;
  /** feet, moved from where they rest */
  lf: P;
  rf: P;
  /** turns the front of the sack: about 1 is a three-quarter view, 4.5 shows his back */
  turn: number;
};
export const REST: Pose = {
  x: 0,
  y: 0,
  h: 100,
  rot: 0,
  lean: 0,
  bend: 0,
  top: 1,
  bottom: 1,
  la: 0.35,
  ra: 0.35,
  ll: 29,
  rl: 29,
  lc: 0,
  rc: 0,
  lf: [0, 0],
  rf: [0, 0],
  turn: 0,
};

export type Palette = {
  ink: string;
  cloth: string;
  shade: string;
  stamp: string;
  pencil: string;
};

const { sin, cos, PI, hypot, min, max, floor, abs } = Math;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];

export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
/** Smooth wobble along a line, different for every drawing. */
export function wobble(seed: number) {
  const r = rng(seed);
  r();
  const v = Array.from({ length: 64 }, () => r() * 2 - 1);
  return (x: number) => {
    const i = floor(x),
      f = x - i,
      k = f * f * (3 - 2 * f);
    return lerp(v[((i % 64) + 64) % 64], v[(((i + 1) % 64) + 64) % 64], k);
  };
}

/** A smooth line through points, sampled evenly enough to ink. */
export function curve(pts: P[], per = 12): P[] {
  const out: P[] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[max(0, i - 1)],
      b = pts[i],
      c = pts[i + 1],
      d = pts[min(n - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per,
        t2 = t * t,
        t3 = t2 * t;
      out.push(
        [0, 1].map(
          (j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3),
        ) as P,
      );
    }
  }
  out.push(pts[n - 1]);
  return out;
}

/** One brush stroke, with uneven width and rough edges. */
export function brush(
  ctx: CanvasRenderingContext2D,
  line: P[],
  width: number,
  seed: number,
  { from = 0.25, to = 0.12, drift = 0.55, rough = 0.13, side = 0 } = {},
) {
  if (line.length < 2) return;
  const w1 = wobble(seed),
    w2 = wobble(seed + 77),
    wd = wobble(seed + 191),
    wp = wobble(seed + 313);
  const L: P[] = [],
    R: P[] = [];
  let s = 0;
  const total =
    line.reduce(
      (a, p, i) =>
        a + (i ? hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0),
      0,
    ) || 1;
  line.forEach((p, i) => {
    const a = line[max(0, i - 1)],
      b = line[min(line.length - 1, i + 1)];
    let tx = b[0] - a[0],
      ty = b[1] - a[1];
    const l = hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    if (i) s += hypot(p[0] - a[0], p[1] - a[1]);
    const u = s / total,
      taper = min(
        1,
        from + (1 - from) * min(1, u / 0.22),
        to + (1 - to) * min(1, (1 - u) / 0.3),
      );
    // light comes from the upper left, so the line gets heavier on the lower right
    const weight = 1 + side * (0.55 * ty * 0.8 - 0.55 * tx * 0.6);
    const half =
      (width / 2) * taper * max(0.35, weight) * (1 + 0.22 * wp(s / 17));
    const d = drift * wd(s / 26);
    const x = p[0] - ty * d,
      y = p[1] + tx * d;
    const e1 = half * (1 + rough * w1(s / 3.1)),
      e2 = half * (1 + rough * w2(s / 3.6));
    L.push([x - ty * e1, y + tx * e1]);
    R.push([x + ty * e2, y - tx * e2]);
  });
  ctx.beginPath();
  [...L, ...R.reverse()].forEach((p, i) =>
    i ? ctx.lineTo(...p) : ctx.moveTo(...p),
  );
  ctx.closePath();
  ctx.fill();
}

/** Light streaks inside heavy lines, like a dry brush. */
export function bristle(
  ctx: CanvasRenderingContext2D,
  line: P[],
  width: number,
  seed: number,
) {
  const r = rng(seed);
  r();
  for (let i = 0; i < 5; i++) {
    const a = floor((0.12 + 0.6 * r()) * line.length),
      n = floor((0.08 + 0.17 * r()) * line.length),
      o = (r() - 0.5) * width;
    const l = line.slice(a, a + n);
    if (l.length < 4) continue;
    brush(
      ctx,
      l.map((p, k) => {
        const q = l[min(l.length - 1, k + 1)],
          z = l[max(0, k - 1)],
          d = hypot(q[0] - z[0], q[1] - z[1]) || 1;
        return [
          p[0] - ((q[1] - z[1]) / d) * o,
          p[1] + ((q[0] - z[0]) / d) * o,
        ] as P;
      }),
      width * 0.17,
      seed + i,
      { from: 0.2, to: 0.05, drift: 0.2, rough: 0.6 },
    );
  }
}

export type Body = {
  at: (u: number, t: number) => P;
  tl: P;
  tr: P;
  bl: P;
  br: P;
  top: P[];
  right: P[];
  bottom: P[];
  left: P[];
  all: P[];
  mid: P;
  k: number;
};

export function body(p: Pose): Body {
  const k = (100 / p.h) ** 0.62; // the same flour, however it is squeezed
  const p0: P = [0, 0],
    p1: P = [p.bend, -p.h * 0.5],
    p2: P = [p.lean, -p.h];
  const S = (t: number): P =>
    [0, 1].map(
      (j) => (1 - t) ** 2 * p0[j] + 2 * (1 - t) * t * p1[j] + t * t * p2[j],
    ) as P;
  const N = (t: number): P => {
    const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]),
      dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
    const l = hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  };
  const wb = 31 * k * p.bottom,
    wm = 39 * k,
    wt = 26 * k * p.top;
  const W = (t: number) =>
    t < 0.36
      ? lerp(wb, wm, sin(((t / 0.36) * PI) / 2))
      : lerp(wm, wt, 1 - cos((((t - 0.36) / 0.64) * PI) / 2));
  const at = (u: number, t: number): P => add(S(t), N(t), W(t) * u);
  const mid = S(0.5),
    c = cos(p.rot),
    s = sin(p.rot);
  const place = (q: P): P => {
    const x = q[0] - mid[0],
      y = q[1] - mid[1];
    return [p.x + mid[0] + x * c - y * s, p.y + mid[1] + x * s + y * c];
  };
  // an arm is a tapering sleeve of cloth that bends along its length
  const arm = (side: 1 | -1, ang0: number, curl: number, len: number) => {
    const room =
      0.1 +
      0.75 *
        max(0, min(1, (p.h - 42) / 52)) *
        (1 - 0.6 * max(0, min(1, (side * p.lean) / 30)));
    const soft = (v: number) => (v < 0 ? -room * (1 - Math.exp(v / room)) : v);
    const n = N(1),
      up: P = [n[1], -n[0]];
    const b = at(side * 0.92, 0.95);
    const dir = (a: number): P => [
      n[0] * side * cos(a) + up[0] * sin(a),
      n[1] * side * cos(a) + up[1] * sin(a),
    ];
    const a1 = soft(ang0 + curl * 0.25),
      a2 = soft(ang0 + curl * 0.7),
      a3 = soft(ang0 + curl * 1.25) * 1.35;
    const m1 = add(b, dir(a1), len * 0.42),
      m2 = add(m1, dir(a2), len * 0.33),
      tip = add(m2, dir(a3), len * 0.34);
    const w = (m: P, a: number, r: number, sg: number): P => {
      const d = dir(a + PI / 2);
      return add(m, d, r * sg * k);
    };
    return {
      tip,
      in1: w(m1, a1, 6.2, 1),
      in2: w(m2, a2, 3.1, 1),
      out1: w(m1, a1, 7.4, -1),
      out2: w(m2, a2, 3.4, -1),
    };
  };
  const foot = (side: 1 | -1, o: P): P =>
    add(add(at(side, 0), [side * 15, 2.5]), o);
  const AL = arm(-1, p.la, p.lc, p.ll),
    AR = arm(1, p.ra, p.rc, p.rl),
    TL = AL.tip,
    TR = AR.tip,
    BL = foot(-1, p.lf),
    BR = foot(1, p.rf);
  const near = (tip: P, base: P, q: number): P => [
    lerp(base[0], tip[0], q),
    lerp(base[1], tip[1], q),
  ];
  const sagT: P = add(S(1), [0, 1], 3.2 * k);
  const top = curve([
    TL,
    AL.in2,
    AL.in1,
    at(-0.56, 0.98),
    sagT,
    at(0.56, 0.98),
    AR.in1,
    AR.in2,
    TR,
  ]);
  const right = curve([
    TR,
    AR.out2,
    AR.out1,
    at(0.985, 0.74 - max(0, -p.ra - p.rc * 0.5) * 0.1),
    at(1, 0.6),
    at(1.01, 0.34),
    at(0.98, 0.13),
    near(BR, at(1, 0.05), 0.5),
    BR,
  ]);
  const lift = -6.5 * k;
  const bottom = curve([
    BR,
    add(near(BR, at(0.62, 0), 0.4), [0, 1.2]),
    add(at(0.5, 0), [0, lift * 0.5]),
    add(S(0), [0, lift]),
    add(at(-0.5, 0), [0, lift * 0.5]),
    add(near(BL, at(-0.62, 0), 0.4), [0, 1.2]),
    BL,
  ]);
  const left = curve([
    BL,
    near(BL, at(-1, 0.05), 0.5),
    at(-0.98, 0.13),
    at(-1.01, 0.34),
    at(-1, 0.6),
    at(-0.985, 0.74 - max(0, -p.la - p.lc * 0.5) * 0.1),
    AL.out1,
    AL.out2,
    TL,
  ]);
  const m = (l: P[]) => l.map(place);
  const parts = {
    top: m(top),
    right: m(right),
    bottom: m(bottom),
    left: m(left),
  };
  return {
    at: (u, t) => place(at(u, t)),
    tl: place(TL),
    tr: place(TR),
    bl: place(BL),
    br: place(BR),
    ...parts,
    all: [...parts.top, ...parts.right, ...parts.bottom, ...parts.left],
    mid: place(mid),
    k,
  };
}

const trace = (ctx: CanvasRenderingContext2D, pts: P[], o: P = [0, 0]) => {
  ctx.beginPath();
  pts.forEach((q, i) =>
    i
      ? ctx.lineTo(q[0] + o[0], q[1] + o[1])
      : ctx.moveTo(q[0] + o[0], q[1] + o[1]),
  );
  ctx.closePath();
};

/** The stamp is given as flat outlines in a -1..1 box and gets wrapped round the belly. */
export type Stamp = P[][];

export function drawSack(
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  n: number,
  c: Palette,
  {
    stamp,
    line = 1,
    cloth = true,
  }: { stamp?: Stamp; line?: number; cloth?: boolean } = {},
) {
  const b = body(pose),
    seed = n * 13 + 5,
    wob = wobble(seed);
  if (cloth) {
    // paint sits slightly off the line, the way hand-painted cels do
    ctx.fillStyle = c.cloth;
    trace(ctx, b.all, [0.5, 0.4]);
    ctx.fill();
    ctx.save();
    trace(ctx, b.all, [0.5, 0.4]);
    ctx.clip();
    ctx.fillStyle = c.shade;
    const sh: P[] = [];
    for (let i = 0; i <= 26; i++) {
      const t = 0.97 - i / 26;
      sh.push(
        b.at(
          0.56 +
            0.13 * sin(t * 5.2 + 0.6) +
            0.045 * wob(i / 2.2) +
            pose.turn * 0.18,
          t,
        ),
      );
    }
    trace(ctx, [
      ...sh,
      b.at(0.1, -0.02),
      b.at(-0.55, -0.1),
      b.at(1.6, -0.3),
      b.at(1.8, 0.5),
      b.at(1.7, 1.1),
    ]);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const l: P[] = [];
      const off = 0.05 + i * 0.075;
      for (
        let t = 0.9 - i * 0.1 - 0.06 * wob(i);
        t > 0.16 + i * 0.09;
        t -= 0.07
      )
        l.push(
          b.at(0.56 + 0.13 * sin(t * 5.2 + 0.6) + pose.turn * 0.18 - off, t),
        );
      brush(ctx, l, 2.6 - i * 0.45, seed + 500 + i, {
        rough: 0.5,
        drift: 1.1,
        from: 0.1,
        to: 0.05,
      });
    }
    if (stamp) {
      ctx.fillStyle = c.stamp;
      ctx.beginPath();
      const yaw =
        ((((pose.turn * 0.7 + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;
      for (const ring of stamp)
        ring.forEach((q, i) => {
          const a = max(-PI / 2, min(PI / 2, q[0] * 0.92 + yaw));
          const v = b.at(sin(a) * 0.96, 0.44 - q[1] * 0.17);
          if (i) ctx.lineTo(...v);
          else ctx.moveTo(...v);
        });
      ctx.fill("evenodd");
    }
    ctx.restore();
  }
  ctx.fillStyle = c.ink;
  const o = { side: 1 };
  brush(ctx, b.left, 3.4 * line, seed + 1, o);
  brush(ctx, b.top, 2.9 * line, seed + 2, o);
  brush(ctx, b.right, 3.9 * line, seed + 3, o);
  brush(ctx, b.bottom, 3.6 * line, seed + 4, { ...o, from: 0.25, to: 0.25 });
  if (cloth) {
    ctx.fillStyle = c.shade;
    bristle(ctx, b.right, 3.4 * line, seed + 8);
    bristle(ctx, b.bottom, 2.8 * line, seed + 9);
    ctx.fillStyle = c.ink;
  }
  // knots at the four corners
  for (const [tip, base] of [
    [b.tl, b.at(-0.7, 0.9)],
    [b.tr, b.at(0.7, 0.9)],
    [b.bl, b.at(-0.8, 0.1)],
    [b.br, b.at(0.8, 0.1)],
  ] as [P, P][]) {
    const dx = base[0] - tip[0],
      dy = base[1] - tip[1],
      l = hypot(dx, dy) || 1;
    const q = (f: number, s: number): P => [
      tip[0] + (dx / l) * f - (dy / l) * s,
      tip[1] + (dy / l) * f + (dx / l) * s,
    ];
    brush(
      ctx,
      curve([q(7.5, -3.2), q(9, 0.2), q(7.2, 3.4)], 6),
      1.7 * line,
      seed + tip[0],
      { from: 0.5 },
    );
  }
  // the sewn edge
  const seam: P[] = [];
  for (let i = 0; i <= 14; i++)
    seam.push(
      b.at(-0.8 + (1.6 * i) / 14, 0.885 - 0.035 * (1 - (i / 7 - 1) ** 2)),
    );
  for (let i = 0; i < 14; i += 2)
    brush(
      ctx,
      [
        seam[i],
        [(seam[i][0] + seam[i + 1][0]) / 2, (seam[i][1] + seam[i + 1][1]) / 2],
        seam[i + 1],
      ],
      1.5 * line,
      seed + 40 + i,
      { from: 0.8, to: 0.7 },
    );
  // where the front meets the side
  const yw = pose.turn * 0.7;
  for (const e of [-1.45, 1.45]) {
    const a = e + yw;
    if (abs(a) < 1.3) {
      const l: P[] = [];
      for (let t = 0.86; t > 0.1; t -= 0.08) l.push(b.at(sin(a) * 0.98, t));
      brush(ctx, l, 1.9 * line, seed + 81 + e, { from: 0.5, drift: 0.9 });
    }
  }
  // folds pull away from the arms, and gather wherever the body folds
  const fold = (pts: P[], w: number, i: number) =>
    brush(ctx, curve(pts, 8), w * line, seed + 60 + i, { from: 0.9, to: 0.05 });
  const la = max(0, sin(pose.la)),
    ra = max(0, sin(pose.ra));
  fold(
    [
      b.at(-0.72, 0.84),
      b.at(-0.62, 0.74 - la * 0.05),
      b.at(-0.36, 0.66 - la * 0.06),
    ],
    2.1,
    1,
  );
  fold(
    [
      b.at(0.74, 0.84),
      b.at(0.66, 0.73 - ra * 0.06),
      b.at(0.44, 0.64 - ra * 0.08),
    ],
    2.3,
    2,
  );
  fold([b.at(0.78, 0.07), b.at(0.66, 0.15), b.at(0.42, 0.18)], 2.1, 3);
  fold([b.at(-0.8, 0.07), b.at(-0.7, 0.13), b.at(-0.5, 0.15)], 1.7, 4);
  const crease = pose.bend - pose.lean * 0.5;
  if (abs(crease) > 5) {
    const sd = crease > 0 ? -1 : 1,
      d = min(1, abs(crease) / 22);
    for (let i = 0; i < 3; i++)
      fold(
        [
          b.at(sd * 0.99, 0.57 - i * 0.1),
          b.at(sd * (0.8 - d * 0.1), 0.55 - i * 0.085),
          b.at(sd * (0.72 - d * (0.34 - i * 0.06)), 0.575 - i * 0.075),
        ],
        2.4,
        5 + i,
      );
  }
  if (pose.h < 80) {
    const d = (80 - pose.h) / 34;
    for (const sd of [-1, 1])
      for (let i = 0; i < 2; i++)
        fold(
          [
            b.at(sd * 1, 0.44 + i * 0.2),
            b.at(sd * 0.84, 0.4 + i * 0.2),
            b.at(sd * (0.76 - 0.26 * d), 0.42 + i * 0.2),
          ],
          2.4,
          9 + i + sd,
        );
  }
  if (pose.h > 118)
    for (const u of [-0.35, 0.1, 0.5])
      fold(
        [b.at(u, 0.82), b.at(u * 0.9, 0.6), b.at(u * 0.95, 0.32 + 0.1 * u)],
        1.5,
        14 + u * 10,
      );
}

/** The blue-pencil rough under an ink drawing: centre line, belly, arcs. */
export function drawRough(
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  n: number,
  color: string,
) {
  const b = body(pose),
    s = n * 31 + 900;
  ctx.fillStyle = color;
  const oval = (t: number, ry: number, u: number, i: number) => {
    const l: P[] = [];
    for (let a = -0.3; a < PI * 2 + 0.5; a += 0.22)
      l.push(b.at(cos(a) * u, t + sin(a) * ry));
    brush(ctx, l, 1.1, s + i, { drift: 2.4, from: 0.5, to: 0.4 });
  };
  oval(0.33, 0.33, 1.02, 1);
  oval(0.35, 0.35, 1.0, 2);
  oval(0.78, 0.2, 0.92, 3);
  oval(0.77, 0.21, 0.88, 4);
  const spine: P[] = [];
  for (let t = -0.08; t < 1.15; t += 0.06) spine.push(b.at(0, t));
  brush(ctx, spine, 1.2, s + 5, { drift: 1 });
  for (const [a, z] of [
    [b.at(-0.5, 0.9), b.tl],
    [b.at(0.5, 0.9), b.tr],
    [b.at(-0.5, 0.1), b.bl],
    [b.at(0.5, 0.1), b.br],
  ] as [P, P][])
    for (let i = 0; i < 2; i++)
      brush(
        ctx,
        [
          a,
          [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2 - 1.5],
          [z[0] + (z[0] - a[0]) * 0.2, z[1] + (z[1] - a[1]) * 0.2],
        ],
        1,
        s + 9 + i + z[0],
        { drift: 1.4 },
      );
}

/** Flour in the air. age runs 0..1; the cloud billows out, then tears open from the inside. */
export function drawPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  age: number,
  n: number,
  seed: number,
  c: Palette,
  { spread = 1, up = 0.5, count = 13 } = {},
) {
  if (age < 0 || age >= 1) return;
  const r = rng(seed),
    wob = wobble(n * 7 + seed),
    out = 1 - (1 - age) ** 3;
  const L = Array.from({ length: count }, (_, i) => {
    const a = -PI * (0.04 + 0.92 * ((i + 0.5 * r()) / count)),
      d = size * (0.5 + 0.75 * r()) * out;
    const flat = abs(cos(a));
    const grow = 0.3 + 0.7 * min(1, age * 4),
      fade = age > 0.35 ? 1 - ((age - 0.35) / 0.65) ** 1.4 : 1;
    return {
      x: x + cos(a) * d * spread * (0.75 + flat * 0.7),
      y: y + sin(a) * d * up * (1 + age * 0.5),
      r:
        size *
        (0.12 + 0.3 * r() * r() + 0.1 * r()) *
        grow *
        max(0, 0.35 + 0.65 * fade),
      i,
      a,
    };
  });
  const blob = (
    q: { x: number; y: number; r: number; i: number },
    extra: number,
  ) => {
    const l: P[] = [];
    for (let a = 0; a < PI * 2; a += 0.35) {
      const k = max(0, q.r + extra) * (1 + 0.07 * wob(a * 1.6 + q.i * 5));
      l.push([q.x + cos(a) * k, q.y + sin(a) * k * 0.94]);
    }
    trace(ctx, curve([...l, l[0]], 3));
    ctx.fill();
  };
  const lw = size * 0.021 + 0.4;
  ctx.fillStyle = c.ink;
  L.forEach((q) => q.r > 1 && blob(q, lw * (1.1 + 0.5 * wob(q.i))));
  ctx.fillStyle = c.cloth;
  L.forEach((q) => q.r > 1 && blob(q, 0));
  if (age > 0.4) {
    // the cloud is eaten away from below, leaving thinner and thinner crescents
    const o = (age - 0.4) / 0.6;
    const holes = L.map((q) => {
      const dx = x - q.x,
        dy = y + size * 0.1 - q.y,
        l = hypot(dx, dy) || 1,
        k = q.r * (0.66 - o * 0.42);
      return {
        ...q,
        x: q.x + (dx / l) * k,
        y: q.y + (dy / l) * k + q.r * 0.12,
        r: q.r * (0.52 + o * 0.62),
      };
    });
    ctx.fillStyle = c.ink;
    holes.forEach((q) => q.r > 1 && blob(q, lw * (1 - o)));
    ctx.globalCompositeOperation = "destination-out";
    holes.forEach((q) => q.r > 1 && blob(q, 0));
    ctx.globalCompositeOperation = "source-over";
    return;
  }
  // a curl inside some of the lobes
  ctx.fillStyle = c.ink;
  L.forEach((q) => {
    if (q.i % 3 || q.r < size * 0.12) return;
    const l: P[] = [];
    for (let a = 0; a < 2.3; a += 0.25)
      l.push([
        q.x + cos(q.a + a - 0.5) * q.r * (0.62 - a * 0.07),
        q.y + sin(q.a + a - 0.5) * q.r * (0.62 - a * 0.07),
      ]);
    brush(ctx, l, size * 0.022, seed + q.i + n, {});
  });
  // loose specks thrown furthest
  if (age < 0.75)
    for (let i = 0; i < 9; i++) {
      const a = -PI * (0.05 + 0.9 * r()),
        d = size * (0.95 + 0.9 * r()) * out,
        s = size * 0.022 * (1 - age) * (0.5 + r());
      ctx.beginPath();
      ctx.ellipse(
        x + cos(a) * d * spread * 1.25,
        y + sin(a) * d * up * 1.5 + size * age * age * 0.5,
        s * 1.5,
        s,
        a,
        0,
        7,
      );
      ctx.fill();
    }
}
