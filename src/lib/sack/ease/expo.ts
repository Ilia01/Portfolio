import { inbetween, mixPose } from "../act";
import { REST, type P, type Pose } from "../draw";
import { clamp, io, mix, PAL, type Ctx } from "../kit";
import { block, ink, lump, wheel } from "./props";
import {
  film,
  shotAt,
  type Bump,
  type Cue,
  type Plan,
  type Puff,
  type Stage,
} from "./stage";
import { ends, GONE, peek, PEEK, track, type Build } from "./tools";

const { abs, atan2, cos, max, min, PI, round, sin } = Math;

/** A short line of sparks where something is burning. */
function spark(x: Ctx, at: P, size: number, n: number) {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + n * 0.9,
      r = size * (0.6 + 0.4 * sin(i * 7 + n));
    ink(
      x,
      [
        [at[0] + cos(a) * size * 0.25, at[1] + sin(a) * size * 0.25],
        [at[0] + cos(a) * r, at[1] + sin(a) * r],
      ],
      2.6,
      n + i,
      { from: 1, to: 0.2 },
    );
  }
}
/** A fuse lying along some points, burnt away from its far end. */
function fuse(x: Ctx, pts: P[], burnt: number, n: number) {
  if (burnt >= 1) return;
  const from = burnt * (pts.length - 1),
    i = Math.floor(from),
    t = from - i,
    at: P = [
      mix(pts[i][0], pts[i + 1][0], t),
      mix(pts[i][1], pts[i + 1][1], t),
    ];
  ink(x, [at, ...pts.slice(i + 1)], 4, 17, { from: 0.9, to: 0.9, drift: 0.4 });
  spark(x, at, 19, n);
}

function drawRocket(
  x: Ctx,
  { sc: u }: Stage,
  X: number,
  Y: number,
  /** how hard it burns, 0 to 1 */
  burn: number,
  shake: number,
  n: number,
) {
  const r = 15 * u,
    len = 118 * u,
    y = Y + shake;
  // the stick
  ink(
    x,
    [
      [X - 66 * u, y + r * 0.9 + 4 * u],
      [X + len * 0.4, y + r * 0.9],
    ],
    4,
    40,
    { from: 0.6, to: 0.9 },
  );
  if (burn > 0.02) {
    const L = (26 + 60 * burn) * u * (0.8 + 0.2 * sin(n * 2.1)),
      w = r * (0.55 + 0.35 * burn);
    lump(
      x,
      [
        [X + 2, y - w],
        [X - L * 0.45, y - w * 0.9 - 3 * sin(n)],
        [X - L, y + 2 * sin(n * 1.7)],
        [X - L * 0.5, y + w * 0.8],
        [X + 2, y + w],
      ],
      41 + n,
      { w: 3.4, by: 4 },
    );
  }
  block(
    x,
    [
      [X, y - r],
      [X + len, y - r],
      [X + len, y + r],
      [X, y + r],
    ],
    42,
    { w: 4.4, by: 5 },
  );
  lump(
    x,
    [
      [X + len, y - r - 3],
      [X + len + 20 * u, y - r * 0.55],
      [X + len + 34 * u, y],
      [X + len + 20 * u, y + r * 0.55],
      [X + len, y + r + 3],
    ],
    43,
    { fill: PAL.shade, shade: PAL.stamp, w: 4.4, by: 4 },
  );
  for (const k of [0.2, 0.3])
    ink(
      x,
      [
        [X + len * k, y - r + 3],
        [X + len * k - 2, y + r - 3],
      ],
      4.5,
      44,
      { from: 0.8, to: 0.8 },
      PAL.stamp,
    );
  // two small trestles it slides on
  for (const k of [0.22, 0.8])
    ink(
      x,
      [
        [X + len * k - 9 * u, Y + r + 12 * u],
        [X + len * k, Y + r + 2],
        [X + len * k + 9 * u, Y + r + 12 * u],
      ],
      4,
      45,
      { from: 0.8, to: 0.8 },
    );
}

/** expo on a firework: nothing, nothing, then gone. On the way there and back it burns out half way. */
const rocket: Build = (stage, ease, n, mode) => {
  const u = stage.sc,
    g = stage.ground,
    SEAT = -60 * u,
    ROCKET = -39 * u,
    T = track(stage, ease, n, { left: 90, right: mode === "in" ? 0 : 60 * u }),
    span = T.span / u,
    [, v1] = ends(ease, n),
    lead = 22,
    after = (i: number) => 1 + i * v1 * 1.1 ** i,
    // frames until the rocket has taken him out of the picture
    out =
      Array.from({ length: 14 }, (_, i) => i).find(
        (i) => T.x1 + T.span * after(i) > stage.w + 260,
      ) ?? 14,
    tail = mode === "in" ? out + GONE + PEEK : 16,
    /** when the fuse reaches the powder */
    lit = 0.5;
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    path: (p) => [T.x1 + T.span * p, g + SEAT],
    back: T.back,
    along: (k) => {
      if (k < 0) return 0;
      if (mode !== "in") return 1;
      const i = k - n;
      if (i < out) return after(i);
      // he comes back without it
      return i < out + GONE ? null : T.back([peek(stage, i - out - GONE).x, 0]);
    },
    rise: (s) => (s.k - n >= out + GONE ? SEAT : 0),
    pose: () => REST,
  };
  const sit: Partial<Pose> = {
    h: 82,
    bottom: 1.18,
    lf: [-5, 9],
    rf: [6, 9],
    la: 0.2,
    ra: 0.2,
    turn: 0.35,
  };
  const wait = inbetween(
    [
      [0, { ...sit }],
      [0.08, { turn: -0.55, lean: -9, bend: 4, la: -0.2 }],
      [0.3, {}],
      // looks at us: is this thing on
      [0.38, { turn: 0, lean: 0, bend: 0, h: 84 }],
      [0.5, {}],
      [0.56, { h: 90, la: 1.05, ra: 1.05, bottom: 1.1 }, "out"],
      [0.68, {}, "in"],
      [0.76, { h: 80, la: 0.1, ra: 0.1, bottom: 1.2 }],
      [0.84, { turn: -0.55, lean: -10 }],
      [0.93, {}],
      // sees it catch
      [1, { h: 96, bottom: 1, la: 1.3, ra: 1.3, lean: -4, turn: 0.2 }],
    ],
    REST,
  );
  const tAt = (s: { k: number }) => (s.k + lead) / (lead + lit * n);
  const shots = Array.from({ length: lead + n + tail + 1 }, (_, F) =>
    shotAt(plan, F),
  );
  plan.pose = (s) => {
    const v = abs(s.v * span),
      a = s.a * span,
      w = clamp(v / 9),
      hang: Pose = {
        ...REST,
        ...sit,
        h: 70 + min(48, v * 1.4),
        bottom: 1.2 - min(0.35, v * 0.012),
        lean: -clamp(a * 9 + v * 0.7, -24, 34),
        bend: clamp(a * 3, -6, 8),
        rot: -clamp(a * 0.08, -0.2, 0.34),
        la: -0.2,
        ra: -0.2,
        turn: 0.45,
      };
    if (mode === "in" && s.k - n >= out + GONE)
      return peek(stage, s.k - n - out - GONE).pose;
    if (tAt(s) < 1) return wait(tAt(s));
    const held = mixPose(
      {
        ...REST,
        ...sit,
        h: 66,
        lean: 12,
        bottom: 1.24,
        la: -0.5,
        ra: -0.5,
        turn: 0.4,
      },
      hang,
      w,
    );
    if (mode === "inOut" && s.t > 0.5) {
      // it has burnt out: he looks back at it, and rides it down
      const calm = inbetween(
        [
          [0, held],
          [0.3, { ...sit, h: 82, lean: 6, rot: 0, la: 0.3, ra: 0.3 }],
          [0.55, { turn: -0.5, lean: -6 }],
          [0.85, {}],
          [1, { turn: 0.3, lean: 0 }],
        ],
        REST,
      );
      return mixPose(held, calm((s.t - 0.5) * 2), io((s.t - 0.5) * 8));
    }
    return mixPose(wait(1), held, io((tAt(s) - 1) * 6));
  };
  const burning = (s: { k: number; t: number; a: number }) =>
      s.k < lit * n * 0.98
        ? 0
        : s.k > n
          ? mode === "in"
            ? 1
            : 0
          : mode === "inOut" && s.t > 0.5
            ? max(0, 1 - (s.t - 0.5) * 8)
            : clamp(0.25 + s.a * span * 0.5 + (s.t - lit) * 1.2),
    rocketX = (s: { p: number }) => T.x1 + T.span * s.p - 52 * u;
  plan.props = (x, s, _him, nn, over) => {
    if (over) return;
    const X = rocketX(s),
      Y = g + ROCKET,
      b = burning(s);
    const lies: P[] = [
      [T.x1 - 170 * u, g - 3],
      [T.x1 - 150 * u, g - 10 * u],
      [T.x1 - 128 * u, g - 3],
      [T.x1 - 100 * u, g - 4],
      [T.x1 - 76 * u, g - 14 * u],
      [T.x1 - 60 * u, Y + 6 * u],
      [T.x1 - 52 * u, Y],
    ];
    fuse(x, lies, clamp(tAt(s)), nn);
    if (s.k <= n || (mode === "in" && s.k - n < out))
      drawRocket(
        x,
        stage,
        X,
        Y,
        b,
        b && s.k < n * 0.75 ? (s.F % 2 ? 1.5 : -1.5) : 0,
        nn,
      );
  };
  const puffs: Puff[] = [],
    go = lead + round(lit * n);
  for (const s of shots) {
    if (burning(s) > 0.2 && s.F % 2 === 0 && s.k <= n + 2)
      puffs.push({
        f: s.F,
        x: rocketX(s) - 30 * u,
        y: g - 22 * u,
        s: 30 + 50 * burning(s),
        len: 16,
        up: 0.8,
        spread: 0.9,
      });
  }
  plan.puffs = puffs;
  plan.cues = [
    { f: 2, name: "fuse", v: 0.7 },
    { f: go, name: "rocket" },
    // out of sight it gives up
    ...(mode === "in"
      ? [
          { f: lead + n + out + 5, name: "smoke" as const, v: 0.4 },
          { f: lead + n + out + GONE + 2, name: "shrug" as const, v: 0.5 },
        ]
      : []),
    ...(mode === "inOut"
      ? [{ f: lead + n, name: "sigh" as const, v: 0.5 }]
      : []),
  ];
  plan.bumps = [{ f: go + 2, x: T.x1, force: 0.12, side: -0.5 }];
  return film(plan);
};

function drawCannon(
  x: Ctx,
  { sc: u, ground: g }: Stage,
  X: number,
  tilt: number,
  /** how far the barrel is squeezed back along itself */
  kick: number,
  n: number,
  front: boolean,
) {
  const axle: P = [X, g - 24 * u],
    c = cos(tilt),
    s = -sin(tilt),
    at = (along: number, across: number): P => [
      axle[0] + (along * c - across * -s) * u,
      axle[1] + (along * s + across * c) * u,
    ],
    back = -34 - kick * 0.3,
    mouth = 92 - kick;
  if (front) {
    // the barrel, wider at the breech, with a lip at the mouth
    block(x, [at(back, -24), at(mouth, -19), at(mouth, 19), at(back, 24)], 50, {
      fill: PAL.stamp,
      shade: PAL.ink,
      w: 4.6,
      by: 5,
    });
    lump(
      x,
      [
        at(back, -24),
        at(back - 16, -15),
        at(back - 20, 0),
        at(back - 16, 15),
        at(back, 24),
      ],
      51,
      { fill: PAL.stamp, shade: PAL.ink, w: 4.6, by: 4 },
    );
    block(
      x,
      [
        at(mouth - 9, -22),
        at(mouth + 3, -22),
        at(mouth + 3, 22),
        at(mouth - 9, 22),
      ],
      52,
      { fill: PAL.shade, shade: PAL.stamp, w: 4, by: 3 },
    );
    wheel(x, X - 4 * u, g - 24 * u, 24 * u, X / (24 * u), 53);
    void n;
  } else {
    ink(
      x,
      [
        [X - 80 * u, g + 2],
        [X - 40 * u, g - 12 * u],
        [X - 6 * u, g - 24 * u],
      ],
      7,
      54,
      { from: 0.8, to: 0.8 },
    );
  }
}

/** expo.out: out of a cannon, into a pile of flour. */
const cannon: Build = (stage, ease, n) => {
  const u = stage.sc,
    g = stage.ground,
    TILT = 0.36,
    T = track(stage, ease, n, { left: (stage.tall ? 110 : 60) * u, right: 40 }),
    GUN = T.x1 - 100 * u,
    mouth: P = [GUN + 92 * cos(TILT) * u, g - 24 * u - 92 * sin(TILT) * u],
    end: P = [T.x2, g - 50 * u],
    span = Math.hypot(end[0] - mouth[0], end[1] - mouth[1]) / u,
    lead = 26,
    tail = 22,
    path = (p: number): P => [
      mix(mouth[0], end[0], p),
      mix(mouth[1], end[1], p) - 86 * u * sin(PI * clamp(p)) * (1 - 0.35 * p),
    ];
  /** how far up the barrel he is while he waits in it */
  const up = inbetween([
    [0, { x: -64 }],
    [6, { x: -26 }, "out"],
    [14, { x: -22 }],
    [18, { x: -70 }, "in"],
    [26, { x: -74 }],
  ]);
  const recoil = (k: number) =>
    k < 0
      ? 0
      : -46 * u * Math.exp(-k * 0.16) * cos(k * 0.5) * (k < 1 ? 0.5 : 1);
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    hold: "mid",
    path,
    back: (at) => (at[0] - mouth[0]) / (end[0] - mouth[0]),
    free: (s) => {
      if (s.k > n) return end;
      const d = up(s.F).x * u;
      return [mouth[0] + d * cos(TILT), mouth[1] - d * -sin(TILT) * -1];
    },
    pose: (s) => {
      if (s.k < 0)
        return {
          h: 96,
          rot: PI / 2 - TILT,
          top: 0.8,
          bottom: 0.7,
          la: 0.9 - (s.F > 6 && s.F < 16 ? 0.5 : 0),
          ra: 0.9 - (s.F > 6 && s.F < 16 ? 0.5 : 0),
          turn: 0.3,
        };
      const a = path(s.p),
        b = path(s.p + 0.004),
        dir = atan2(b[1] - a[1], b[0] - a[0]),
        v = abs(s.v) * span,
        w = clamp(v / 12),
        // head first while he is going like a shot, then the cloth fills and he comes down like washing
        fly: Pose = {
          ...REST,
          h: 132,
          rot: PI / 2 + dir,
          bottom: 0.72,
          top: 0.84,
          la: -1,
          ra: -1,
          lf: [0, 8],
          rf: [0, 8],
          turn: 0.3,
        },
        hang: Pose = {
          ...REST,
          h: 88 + 5 * sin(s.F * 0.7),
          top: 1.3,
          bottom: 0.92,
          la: 1.05,
          ra: 1.05,
          ll: 36,
          rl: 36,
          lf: [-2, 6],
          rf: [2, 6],
          lean: 3 * sin(s.F * 0.45),
          rot: 0.08 * sin(s.F * 0.45),
          turn: 0.2,
        };
      if (s.k <= n) return mixPose(hang, fly, io(w));
      const land = inbetween(
        [
          [0, hang],
          [
            3,
            { ...REST, h: 62, bottom: 1.3, top: 1.1, la: 0.2, ra: 0.2 },
            "out",
          ],
          [8, { h: 70 }],
          [12, { h: 112, bottom: 0.9, top: 0.95, la: 1.2, ra: 1.2 }, "out"],
          [15, { h: 98, rot: 0.12 }],
          [17, { rot: -0.12 }],
          [19, { rot: 0.07 }],
          [22, { ...REST }],
        ],
        REST,
      );
      return land(s.k - n);
    },
    rail: (p) => [
      [path(p)[0], g + 34],
      [0, 1],
    ],
    unseen: (k) => k < 1,
    // while he is in the barrel, only what sticks out of the mouth is drawn
    clip: (x, s) => {
      if (s.k >= 0) return;
      const c = cos(TILT),
        t = -sin(TILT),
        m: P = [mouth[0] + recoil(s.k) - 6 * u * c, mouth[1] - 6 * u * t],
        far = 2000;
      x.beginPath();
      x.moveTo(m[0] + t * far, m[1] - c * far);
      x.lineTo(m[0] + t * far + c * far, m[1] - c * far + t * far);
      x.lineTo(m[0] - t * far + c * far, m[1] + c * far + t * far);
      x.lineTo(m[0] - t * far, m[1] + c * far);
      x.clip();
    },
  };
  plan.props = (x, s, _him, nn, over) => {
    const sq =
        s.k >= -3 && s.k < 0 ? (3 + s.k) * 3 : s.k >= 0 && s.k < 3 ? -4 : 0,
      X = GUN + recoil(s.k);
    drawCannon(x, stage, X, TILT, sq, nn, over);
    if (!over) {
      // the heap he is aiming for
      return;
    }
    if (s.k < -2)
      fuse(
        x,
        [
          [GUN - 74 * u, g - 62 * u],
          [GUN - 62 * u, g - 54 * u],
          [GUN - 48 * u, g - 50 * u],
          [GUN - 36 * u, g - 42 * u],
        ],
        clamp(s.F / (lead - 3)),
        nn,
      );
    const sunk = s.k > n ? clamp((s.k - n) / 3) : 0,
      wob =
        s.k > n ? 5 * Math.exp(-(s.k - n) * 0.25) * cos((s.k - n) * 0.9) : 0,
      top = g - (46 - 9 * sunk) * u + wob;
    lump(
      x,
      [
        [end[0] - 150 * u, g + 3],
        [end[0] - 96 * u, g - 14 * u],
        [end[0] - 44 * u, top + 6 * u],
        [end[0], top],
        [end[0] + 48 * u, top + 8 * u],
        [end[0] + 92 * u, g - 12 * u],
        [end[0] + 132 * u, g + 3],
      ],
      70,
      { w: 4.6, by: 6 },
    );
    for (const [dx, dy, w] of [
      [-60, -12, 30],
      [30, -18, 26],
      [70, -6, 18],
    ])
      ink(
        x,
        [
          [end[0] + (dx - w) * u, g + (dy + 4) * u],
          [end[0] + dx * u, g + dy * u],
          [end[0] + (dx + w) * u, g + (dy + 5) * u],
        ],
        2.4,
        71 + dx,
        { from: 0.2, to: 0.1 },
        PAL.shade,
      );
  };
  const bang: Puff = {
      f: lead,
      x: mouth[0] + 30 * u,
      y: mouth[1] + 30 * u,
      s: 120,
      len: 16,
      up: 0.9,
      spread: 1,
    },
    cues: Cue[] = [
      { f: 1, name: "fuse", v: 0.6 },
      { f: lead, name: "cannon" },
      { f: lead + n + 1, name: "bounce", v: 0.7 },
      { f: lead + n + 12, name: "shrug", v: 0.6 },
    ],
    bumps: Bump[] = [{ f: lead, x: GUN - 120 * u, force: 0.3, side: -1.6 }];
  plan.puffs = [
    bang,
    { f: lead + n + 1, x: end[0], y: g - 30 * u, s: 90, len: 14, up: 0.7 },
    { f: lead + n + 12, x: end[0], y: g - 70 * u, s: 60, len: 12, up: 0.8 },
  ];
  plan.cues = cues;
  plan.bumps = bumps;
  return film(plan);
};

export const expo: Build = (stage, ease, n, mode) =>
  (mode === "out" ? cannon : rocket)(stage, ease, n, mode);
