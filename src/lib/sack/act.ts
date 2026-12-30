import { REST, type P, type Pose } from "./draw";

/** Key poses are set by hand. The arms are simulated and follow the body. */
export type Key = [
  frame: number,
  pose: Partial<Pose>,
  how?: "in" | "out" | "both" | "even" | "hold",
];
const EASE = {
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) ** 2,
  both: (t: number) => t * t * (3 - 2 * t),
  even: (t: number) => t,
  hold: () => 0,
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const o = {} as Record<string, unknown>;
  for (const k of Object.keys(a) as (keyof Pose)[]) {
    const x = a[k],
      y = b[k];
    o[k] = Array.isArray(x)
      ? [mix(x[0], (y as P)[0], t), mix(x[1], (y as P)[1], t)]
      : mix(x as number, y as number, t);
  }
  return o as Pose;
}

/** Fills in the drawings between keys. Values a key leaves out carry on from the key before. */
export function inbetween(keys: Key[], base: Pose = REST): (f: number) => Pose {
  let cur = base;
  const full = keys.map(([f, p, how]) => ({
    f,
    how: how ?? "both",
    pose: (cur = { ...cur, ...p }),
  }));
  return (f) => {
    let i = 0;
    while (i < full.length - 1 && full[i + 1].f <= f) i++;
    const a = full[i],
      b = full[i + 1];
    if (!b || f <= a.f) return a.pose;
    return mixPose(a.pose, b.pose, EASE[a.how]((f - a.f) / (b.f - a.f)));
  };
}

/** One leap: squash, wind-up, stretch, float, reach for the ground. Lands on the last frame. */
export type Leap = {
  from: P;
  to: P;
  crouch: number;
  air: number;
  height: number;
  flip?: number;
  squash?: number;
  hang?: number;
  twirl?: number;
};
export function leap({
  from,
  to,
  crouch,
  air,
  height,
  flip = 0,
  squash = 50,
  hang = 0.3,
  twirl = 0,
}: Leap): (f: number) => Pose {
  const dir = Math.sign(to[0] - from[0]) || 1;
  const down = inbetween([
    [
      0,
      { h: 62, bottom: 1.12, top: 1, la: 0.9, ra: 0.9, lean: dir * 5 },
      "out",
    ],
    [
      2,
      {
        h: squash,
        bottom: 1.25,
        top: 1.1,
        la: -0.15,
        ra: -0.15,
        lean: -dir * 3,
      },
      "both",
    ],
    [
      Math.max(3, crouch - 2),
      { h: squash + 7, lean: -dir * 17, bend: -dir * 9, la: -0.75, ra: -0.75 },
      "in",
    ],
    [
      crouch,
      {
        h: 132,
        lean: dir * 30,
        bend: dir * 3,
        bottom: 0.78,
        top: 0.86,
        la: -1.05,
        ra: -1.05,
      },
      "even",
    ],
  ]);
  return (f) => {
    if (f <= crouch) {
      const p = down(f);
      return { ...p, x: from[0], y: from[1], turn: dir * 0.18 };
    }
    const lin = (f - crouch) / air,
      t = lin + (hang * Math.sin(2 * Math.PI * lin)) / (2 * Math.PI);
    const y = from[1] + (to[1] - from[1]) * t - height * 4 * t * (1 - t),
      x = mix(from[0], to[0], t);
    const fall = inbetween([
      [
        0,
        {
          h: 142,
          lean: dir * 30,
          bottom: 0.7,
          top: 0.85,
          la: -1.1,
          ra: -1.1,
          lf: [dir * -9, 9],
          rf: [dir * -9, 6],
        },
        "out",
      ],
      [
        0.42,
        {
          h: 88,
          lean: dir * 4,
          bend: -dir * 7,
          bottom: 1,
          top: 1.05,
          la: 0.15,
          ra: 0.15,
          lf: [6, -7],
          rf: [-6, -9],
        },
        "both",
      ],
      [
        0.6,
        {
          h: 90,
          lean: 0,
          bend: -dir * 5,
          la: 0.75,
          ra: 0.75,
          lf: [3, -5],
          rf: [-3, -6],
        },
        "in",
      ],
      [
        1,
        {
          h: 134,
          lean: -dir * 13,
          bend: 0,
          bottom: 0.8,
          top: 0.82,
          la: 1.3,
          ra: 1.3,
          lf: [dir * 5, 7],
          rf: [dir * 5, 7],
        },
      ],
    ])(t);
    const spin = flip
      ? flip *
        Math.PI *
        2 *
        EASE.both(Math.min(1, Math.max(0, (t - 0.12) / 0.76)))
      : dir * 0.32 * Math.sin((t - 0.45) * 3);
    return {
      ...fall,
      x,
      y,
      rot: spin,
      turn:
        dir * 0.35 +
        (twirl * Math.PI * 2 * EASE.both(Math.min(1, t * 1.15))) / 0.7,
    };
  };
}

/** Pacing: contact, down, passing, up, twice per loop. */
export function pace(f: number, loop = 22, stride = 24, dir = 1): Pose {
  const a = (f / loop) * Math.PI * 2,
    step = (o: number): P => {
      const s = Math.sin(a + o),
        c = Math.cos(a + o);
      return [dir * c * stride, Math.min(0, -s * 17)];
    };
  const down = Math.cos(a * 2); // twice a cycle: low just after each contact, high as the feet pass
  return {
    ...REST,
    h: 97 - down * 7,
    y: 0,
    lean: dir * (14 + 4 * Math.sin(a * 2 + 0.6)),
    bend: dir * (4 - 6 * Math.sin(a * 2)),
    rot: 0.05 * Math.sin(a),
    lf: step(Math.PI),
    rf: step(0),
    la: 0.05 + 0.75 * Math.sin(a - 0.5),
    ra: 0.05 - 0.75 * Math.sin(a - 0.5),
    turn: dir * 0.42 + 0.1 * Math.sin(a),
  };
}

const cap = (n: number, m: number) => m * Math.tanh(n / m);
/** Arm physics: the arm lags behind the body, and its end lags behind the arm. */
export class Trail {
  private px = 0;
  private py = 0;
  private vx = 0;
  private vy = 0;
  private started = false;
  private st = [0, 0, 0, 0];
  private v = [0, 0, 0, 0];
  step(p: Pose): Pose {
    const { st, v } = this,
      up = p.h * 0.5;
    const x = p.x + p.lean * Math.cos(p.rot) + Math.sin(p.rot) * up,
      y = p.y - up - Math.cos(p.rot) * up;
    if (!this.started) {
      this.started = true;
      this.px = p.x;
      this.py = p.y - p.h;
    }
    const nx = x - this.px,
      ny = y - this.py;
    // a cut, not a movement
    if (Math.hypot(nx, ny) > 60) {
      this.px = x;
      this.py = y;
      this.vx = this.vy = 0;
      return p;
    }
    const c = Math.cos(-p.rot),
      s = Math.sin(-p.rot),
      wx = nx * c - ny * s,
      wy = nx * s + ny * c,
      ax = nx - this.vx,
      ay = ny - this.vy;
    this.px = x;
    this.py = y;
    this.vx = nx;
    this.vy = ny;
    const jx = ax * c - ay * s,
      jy = ax * s + ay * c;
    // air pushes against the way he travels, and stopping throws the cloth on
    for (const [i, side] of [
      [0, -1],
      [1, 1],
    ] as const) {
      const push = wy * 0.05 - wx * side * 0.035 + jy * 0.05 - jx * side * 0.03;
      v[i] += (cap(push, 1) - st[i]) * 0.3 - v[i] * 0.28;
      st[i] += v[i];
      v[i + 2] +=
        (cap(push * 1.7 + v[i] * 1.6, 1.7) - st[i + 2]) * 0.2 - v[i + 2] * 0.2;
      st[i + 2] += v[i + 2];
    }
    const reach = Math.min(12, Math.hypot(nx, ny) * 0.3);
    return {
      ...p,
      la: p.la + st[0] * 0.75,
      ra: p.ra + st[1] * 0.75,
      lc: p.lc + st[2],
      rc: p.rc + st[3],
      ll: p.ll + reach,
      rl: p.rl + reach,
    };
  }
}
export function trailArms(poses: Pose[]): Pose[] {
  const t = new Trail();
  return poses.map((p) => t.step(p));
}
