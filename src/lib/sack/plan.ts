import { inbetween, leap, trailArms, type Key } from "./act";
import { body, REST, rng, type P, type Pose } from "./draw";
import { clamp, io, mix } from "./kit";
import type { Layout, View } from "./layout";
import { heightOf, soloAct } from "./leap";
import { setWords, type Soft } from "./soft";

/** Works out the whole film up front: poses, letters, camera and sound cues for every frame. */

const { sin, cos, PI, hypot, min, max, abs, floor } = Math;

export type Puff = {
  x: number;
  y: number;
  s: number;
  f: number;
  len: number;
  up?: number;
  spread?: number;
  count?: number;
};
export type Speck = { f: number; x: number; y: number; r: number; w: number };
export type Loose = Speck & { vx: number; vy: number };
/** row of the sheet, frame it is struck on, and which time through */
export type Strike = [row: number, frame: number, pass: number];
export type Sound = {
  f: number;
  type: string;
  v?: number;
  pan?: number;
  n?: number;
  note?: number;
  up?: number;
  hi?: number;
  turns?: number;
  small?: number;
  i?: number;
  h?: number;
  pass?: number;
};
type Cue =
  | "land"
  | "top"
  | "cut"
  | "stamp"
  | "pop"
  | "answer"
  | "smash"
  | "two"
  | "leap"
  | "pencil"
  | "play"
  | "again"
  | "exit"
  | "blind"
  | "last"
  | "sit";
export type Plan = {
  end: number;
  cue: Record<Cue, number>;
  words: Soft[];
  title: Soft[];
  poses: Pose[];
  puffs: Puff[];
  shakes: [frame: number, size: number][];
  specks: Speck[];
  loose: Loose[];
  cam: [frame: number, x: number, y: number, zoom: number][];
  /** which drawing of the leap is up, for each frame of the playback */
  order: number[];
  strikes: Strike[];
  snds: Sound[];
};

/** frames the blind takes to come down */
export const BL = 34;
/** The bottom edge of the blind: a drop, a catch, a second tug. */
export function edge({ y0, y1 }: View, f: number) {
  const y = (a: number) => y0 + a * (y1 - y0);
  if (f < 9) return mix(y0 - 30, y(0.367), (f / 9) ** 1.7);
  if (f < 14) return mix(y(0.367), y(0.439), 1 - (1 - (f - 9) / 5) ** 3);
  if (f < 20) return mix(y(0.439), y(0.333), io((f - 14) / 6));
  return mix(y(0.333), y1 + 280, clamp((f - 20) / 13) ** 1.9);
}

export function speed(poses: Pose[], f: number): P {
  const a = poses[f],
    b = poses[max(0, f - 1)],
    v: P = [a.x - b.x, a.y - b.y];
  return hypot(...v) > 90 ? [0, 0] : v;
}

/** Flour left in the air after a jump. Hangs, then sinks. */
function shaken(poses: Pose[], until: number, sc: number) {
  const out: Loose[] = [],
    r = rng(91);
  for (let f = 1; f < until; f++) {
    const v = speed(poses, f),
      s = hypot(...v);
    if (s < 9) continue;
    const m = body(poses[f]).mid;
    for (let i = 0; i < min(5, s / 6); i++)
      out.push({
        f,
        x: m[0] * sc + (r() - 0.5) * 90,
        y: m[1] * sc + (r() - 0.5) * 120,
        vx: v[0] * sc * 0.16 + (r() - 0.5) * 3,
        vy: v[1] * sc * 0.1 - r() * 2,
        r: 1.4 + 4.6 * r() ** 2.5,
        w: r(),
      });
  }
  return out;
}

export function plan(L: Layout): Plan {
  const { sc: SC, view } = L,
    { sc: SC2, x1: X1, x2: X2 } = L.two,
    SCF = L.page.sc;
  const cue = {} as Plan["cue"],
    puffs: Puff[] = [],
    shakes: Plan["shakes"] = [],
    specks: Speck[] = [],
    snds: Sound[] = [],
    order: number[] = [],
    strikes: Strike[] = [];
  const snd = (f: number, type: string, o: Omit<Sound, "f" | "type"> = {}) =>
    void snds.push({ f, type, ...o });
  const pn = (px: number) => clamp((px - L.w / 2) / (L.w / 2), -1, 1) * 0.6;
  const words = setWords(L.lines, L.x0, L.gap, L.fs);
  const [How, did, they, ani, that, q] = words,
    CAP = How.cap,
    FY = L.page.box[1];
  const mid = (w: Soft) => w.mid;
  const seq: Pose[] = [];
  const ev: Record<number, (() => void)[]> = {};
  const on = (f: number, g: () => void) => (ev[f] ??= []).push(g);
  const footOn: ({ w: Soft; ride: boolean } | null)[] = [];
  const add = (
    g: (f: number) => Pose,
    n: number,
    w: Soft | null = null,
    ride = false,
  ) => {
    for (let f = 0; f < n; f++) {
      seq.push(g(f));
      footOn.push(w ? { w, ride } : null);
    }
  };
  const land = (w: Soft, f: number, size = 1) => {
    snd(f, "thud", { v: 0.55 * size, pan: pn(mid(w)) });
    snd(f, "poof", { v: 0.45 * size, pan: pn(mid(w)) });
    puffs.push({
      x: mid(w),
      y: w.y + 5,
      s: 165 * size,
      f,
      len: 13,
      up: 0.4,
      spread: 1.3,
    });
    shakes.push([f, 9 * size]);
    const r = rng(f * 7 + 3);
    for (let i = 0; i < 70 * size; i++) {
      const a = -PI * r(),
        d = (50 + 190 * r() * r()) * size;
      specks.push({
        f: f + 2 + floor(r() * 4),
        x: mid(w) + cos(a) * d * 1.3,
        y: w.y + sin(a) * d * 0.75,
        r: 1.2 + 4.5 * r() ** 3,
        w: r(),
      });
    }
  };
  const at = (w: Soft): P => [mid(w) / SC, w.y / SC];
  // 1. his shadow, then the whole weight of him
  snd(2, "fall", { n: 19, v: 0.5, pan: pn(mid(How)) });
  add(() => ({ ...REST, x: at(How)[0], y: view.y0 / SC - 260, h: 100 }), 14);
  const A = at(How);
  for (let i = 0; i < 7; i++) {
    const u = (i + 1) / 7.6;
    add(
      () => ({
        ...REST,
        x: A[0],
        y: mix(view.y0 / SC - 60, A[1], u ** 2.6),
        h: 118 + 38 * u,
        bottom: 0.8,
        top: 0.86,
        la: 0.3,
        ra: 0.3,
        rot: 0.12 * (1 - u),
      }),
      1,
    );
  }
  land(How, seq.length, 1.35);
  cue.land = seq.length;
  add(
    inbetween([
      [
        0,
        { x: A[0], y: A[1], h: 44, bottom: 1.3, top: 1.2, la: 0.1, ra: 0.1 },
        "out",
      ],
      [2, { h: 36, bottom: 1.42, top: 1.32 }, "hold"],
      [6, {}, "both"],
      [10, { h: 72, bottom: 1.15, top: 0.95, lean: -9, bend: 3 }, "both"],
      [13, { h: 82, lean: 6, turn: 0.9 }, "both"],
      [15, { h: 88, lean: -6, turn: -0.9 }, "both"],
      [17, { h: 94, lean: 6, turn: 0.9 }, "both"],
      [19, { h: 98, lean: -4, turn: -0.6 }, "both"],
      [
        22,
        { h: 101, lean: 0, turn: 0, bottom: 1, top: 1, la: 0.3, ra: 0.3 },
        "hold",
      ],
      [25, {}, "both"],
      [29, { h: 92, lean: 16, bend: 5, turn: 0.5 }, "hold"],
      [35, {}, "both"],
      [
        40,
        {
          h: 62,
          bottom: 1.12,
          top: 1,
          la: 0.9,
          ra: 0.9,
          lean: 5,
          bend: 0,
          turn: 0.18,
        },
      ],
    ]),
    40,
    How,
  ); // shakes it off, peers down
  [11, 13, 15, 17].forEach((k, i) =>
    snd(cue.land + k, "flap", { v: 0.5, pan: -0.35 + (i % 2) * 0.1 }),
  );
  snd(cue.land + 6, "creak", { n: 5, v: 0.35, up: 1 });
  // 2. every word throws him to the next, quicker each time
  type Hop = {
    crouch: number;
    air: number;
    height: number;
    flip?: number;
    twirl?: number;
    tilt?: number;
    squash?: number;
    hang?: number;
    size?: number;
  };
  const hop = (from: Soft, to: Soft, o: Hop) => {
    const s0 = seq.length;
    const go = leap({
      from: at(from),
      to: at(to),
      squash: 46,
      ...o,
      flip: (o.flip ?? 0) * (to.mid < from.mid ? -1 : 1),
    });
    const wi = words.indexOf(from);
    snd(s0 + 2, "creak", {
      n: o.crouch - 2,
      v: 0.4,
      up: 1,
      pan: pn(mid(from)),
    });
    snd(s0 + o.crouch - 1, "boing", { note: wi, v: 0.8, pan: pn(mid(from)) });
    if (o.flip || o.twirl)
      snd(s0 + o.crouch + 2, "twirl", {
        n: o.air - 3,
        v: 0.5,
        turns: abs(o.flip || 0) + (o.twirl || 0),
      });
    on(s0 + max(2, o.crouch - 4), () => {
      from.up = true;
    });
    add(
      (f) => {
        const p = go(f),
          k = o.tilt ? o.tilt * max(0, 1 - f / 4) : 0;
        return k ? { ...p, rot: k, y: p.y - abs(k) * 16 } : p;
      },
      o.crouch,
      from,
    );
    on(s0 + o.crouch, () => from.hit(mid(from), -0.12, 90));
    add((f) => go(o.crouch + f), o.air);
    land(to, seq.length, o.size ?? 1);
  };
  hop(How, did, { crouch: 10, air: 11, height: 96 });
  hop(did, they, {
    crouch: 6,
    air: 9,
    height: 60,
    twirl: 1,
    squash: 56,
    tilt: -0.2,
  });
  hop(they, ani, {
    crouch: 8,
    air: 17,
    height: 100,
    flip: 2,
    hang: 0.5,
    size: 1.3,
    squash: 50,
    tilt: 0.34,
  });
  hop(ani, that, { crouch: 9, air: 11, height: 76, squash: 36 });
  {
    const s0 = seq.length;
    snd(s0 + 1, "creak", { n: 4, v: 0.4, up: 1, pan: 0.4 });
    snd(s0 + 4, "boing", { note: 4, v: 0.85, pan: 0.4 });
    snd(s0 + 7, "twirl", { n: 13, v: 0.5, turns: 1 });
    const top: P = [mid(did) / SC, (did.y - CAP) / SC];
    const go = leap({
      from: at(that),
      to: top,
      squash: 54,
      crouch: 5,
      air: 17,
      height: 52,
      flip: did.mid < that.mid ? -1 : 1,
      hang: 0.45,
    });
    on(s0 + 2, () => {
      that.up = true;
    });
    add((f) => go(f), 5, that);
    add((f) => go(5 + f), 17);
  }
  const s1 = seq.length;
  cue.top = s1;
  snd(s1, "thud", { v: 0.42, pan: -0.1 });
  snd(s1, "wobble", { v: 0.35, note: 1 });
  snd(s1, "poof", { v: 0.25 });
  on(s1, () => did.hit(mid(did), 0.3, 90));
  shakes.push([s1, 6]);
  puffs.push({
    x: mid(did),
    y: did.y - CAP + 40,
    s: 120,
    f: s1,
    len: 11,
    up: 0.4,
    spread: 1.3,
  });
  const [tx, ty] = [mid(did) / SC, (did.y - CAP) / SC];
  // 3. one of them won't get up
  const flat = { bottom: 1, top: 1 };
  const UPY = view.y0 / SC - 200;
  const K: Key[] = [
    [
      0,
      {
        x: tx,
        y: ty,
        h: 58,
        bottom: 1.15,
        top: 1,
        la: 0.8,
        ra: 0.8,
        rot: 0,
        turn: 0,
        lean: 0,
        bend: 0,
        lf: [0, 0],
        rf: [0, 0],
      },
      "out",
    ],
    [2, { h: 48, bottom: 1.25, top: 1.12, la: -0.1, ra: -0.1 }, "out"],
    [8, { h: 114, bottom: 0.9, top: 0.92, lean: -4 }, "both"],
    [12, { h: 93, lean: 3, bottom: 1.04, top: 1.03, la: 0.5, ra: 0.5 }, "both"],
    [16, { h: 101, lean: 0, la: 0.3, ra: 0.3, ...flat }, "both"],
    [22, { h: 104, lean: -4, la: 0.55, ra: 0.55 }, "hold"],
    [27, {}, "both"],
    [32, { h: 96, lean: 12, turn: 0.7, la: 0.1, ra: 0.1 }, "both"],
    [35, { h: 99, lean: 14, turn: 0.9 }, "hold"],
    [86, {}, "out"], // looks along the line, and we cut to what he sees
    [
      89,
      { h: 64, bottom: 1.17, lean: 0, turn: 0.9, la: -0.6, ra: -0.6 },
      "out",
    ],
    [
      93,
      { h: 132, bottom: 0.82, top: 0.9, lean: 6, turn: 0.9, la: 1.1, ra: 1.1 },
      "both",
    ],
    [98, { h: 104, ...flat, lean: 13, la: 0.3, ra: 0.3 }, "hold"],
    [104, {}, "both"],
    [111, { h: 98, lean: 29, bend: 9, turn: 1.1, la: 0.15, ra: -0.2 }, "hold"],
    [117, {}, "both"],
    [
      122,
      { h: 112, lean: 9, bend: 0, turn: 0.8, y: ty - 11, ra: 0.8, la: 0.8 },
      "in",
    ],
    [
      124,
      { y: ty, h: 72, bottom: 1.15, top: 1.05, lean: 11, la: 0.3, ra: 0.3 },
      "hold",
    ],
    [126, {}, "out"],
    [131, { h: 101, ...flat, lean: 17, turn: 1, la: 0.2, ra: 0.2 }, "hold"],
    [145, {}, "both"], // a polite little stamp. nothing
    [149, { h: 97, lean: 28, bend: 7, turn: 1.25, la: 0, ra: 0 }, "in"],
    [
      151,
      {
        h: 109,
        lean: 0,
        bend: 0,
        turn: 0,
        top: 1.15,
        bottom: 0.93,
        la: 1,
        ra: 1,
      },
      "out",
    ],
    [155, { h: 103, la: 0.05, ra: 0.05 }, "hold"],
    [170, {}, "both"],
    [177, { h: 90, top: 1.05, bottom: 1.07, la: -0.6, ra: -0.6 }, "hold"],
    [181, {}, "both"], // looks at us. sags
    [
      189,
      { h: 50, bottom: 1.3, top: 1.12, la: -0.8, ra: -0.8, lean: -3 },
      "both",
    ],
    [194, { h: 43, bottom: 1.36, top: 1.16 }, "in"],
    [196, { h: 162, bottom: 0.66, top: 0.76, la: -1, ra: -1, lean: 0 }, "even"],
    [201, { y: UPY, h: 140 }, "hold"],
    [213, { y: UPY, h: 150, la: 1.3, ra: 1.3 }, "in"], // gone
    [218, { y: ty, h: 176, bottom: 0.62, top: 0.72 }, "even"],
    [219, { h: 34, bottom: 1.5, top: 1.4, la: 0.2, ra: 0.2 }, "hold"],
    [225, {}, "out"],
    [230, { h: 124, bottom: 0.87, top: 0.9, lean: -4, la: 1, ra: 1 }, "both"],
    [
      235,
      {
        h: 112,
        lean: -22,
        bend: 8,
        turn: 0.8,
        bottom: 0.95,
        top: 1,
        la: 0.1,
        ra: 0.5,
      },
      "hold",
    ],
    [246, {}, "both"], // watches the sky
    [250, { h: 103, lean: 0, bend: 0, turn: 0.9 }, "both"],
    [255, { h: 84, lean: 9, bottom: 1.08, la: 0.9, ra: 0.9 }, "out"],
    [260, { h: 103, ...flat, lean: 11, la: 0.3, ra: 0.3 }, "hold"],
    [270, {}, "both"], // there it is
    [275, { h: 104, lean: -6, turn: 0, la: 1.15, ra: 1.15 }, "out"],
    [
      281,
      {
        h: 84,
        lean: 19,
        bend: -5,
        turn: 0.15,
        la: -0.5,
        ra: -0.5,
        bottom: 1.05,
      },
      "hold",
    ],
    [287, {}, "both"],
    [
      293,
      { h: 102, lean: 0, bend: 0, turn: 0, la: 0.35, ra: 0.35, ...flat },
      "hold",
    ],
    [297, {}, "both"], // takes his bow
    [
      305,
      { h: 52, bottom: 1.28, top: 1.15, la: -0.5, ra: -0.5, lean: 7, bend: 4 },
      "both",
    ],
    [309, { h: 49 }, "in"],
    [
      311,
      { h: 156, bottom: 0.68, top: 0.8, lean: -8, la: 1.2, ra: 1.2, bend: 0 },
      "even",
    ],
    [320, { y: ty + 22, x: tx + 90, h: 126, rot: 0.5 }],
  ];
  add(inbetween(K), 320, did, true);
  cue.cut = s1 + 41;
  const Q = pn(mid(q));
  const rise = (f: number, t: number, len: number, v: number, pan: number) => {
    on(f, () => {
      q.up = true;
      q.target = t;
    });
    on(f + len, () => {
      q.up = false;
      q.hit(mid(q), 0.3, 200);
    });
    snd(f, "strain", { n: len, v, pan });
    snd(f + len + 3, "flop", { v: v * 0.9, pan });
  };
  snd(s1 + 28, "flap", { v: 0.25 });
  rise(s1 + 46, 0.74, 12, 0.55, 0);
  rise(s1 + 66, 0.42, 7, 0.4, 0);
  snd(s1 + 87, "gulp", { v: 0.5 });
  snd(s1 + 90, "flap", { v: 0.6 });
  snd(s1 + 104, "creak", { n: 9, v: 0.4, up: 1 });
  const s2 = s1 + 124;
  on(s2, () => did.hit(mid(did), 0.3, 80));
  on(s2 + 1, () => they.hit(they.x, 0.1, 70));
  snd(s2, "tap", { v: 0.5 });
  rise(s2 + 2, 0.55, 10, 0.22, Q);
  snd(s1 + 149, "flap", { v: 0.3 });
  snd(s1 + 171, "trickle", { n: 9, v: 0.25 });
  snd(s1 + 181, "creak", { n: 13, v: 0.75, up: 1.6 });
  snd(s1 + 195, "boing", { note: -1, v: 0.8 });
  snd(s1 + 195, "rush", { n: 9, v: 0.8, up: 1 });
  on(s1 + 195, () => did.hit(mid(did), -0.3, 90));
  // the letters brace, then freeze
  for (let k = 0; k < 14; k++)
    on(s1 + 201 + k, () =>
      words.forEach((w) => {
        if (w !== q) w.target = 1 - 0.16 * io(k / 9);
        if (k > 3) w.sv.forEach((_, i) => (w.sv[i] += k % 2 ? 0.014 : -0.014));
        if (k === 13) w.still();
      }),
    );
  snd(s1 + 204, "tremble", { n: 10, v: 0.22 });
  const st = s1 + 219;
  cue.stamp = st;
  snd(st, "slam", { v: 1 });
  snd(st + 1, "poof", { v: 0.8 });
  shakes.push([st, 30]);
  puffs.push({
    x: mid(did),
    y: did.y - CAP * 0.55,
    s: 300,
    f: st,
    len: 19,
    up: 0.5,
    spread: 1.7,
    count: 18,
  });
  on(st, () => {
    words.forEach((w) => (w.target = 1));
    did.hit(mid(did), 0.8, 150);
  });
  const wave = (w: Soft, edge: number, d: number, k: number, side: number) => {
    on(st + d, () => w.hit(edge, k, 120, side));
    snd(st + d, "wobble", {
      v: k * 0.55,
      note: words.indexOf(w),
      pan: pn(edge),
    });
  };
  wave(How, How.x + How.w, 1, 0.55, -0.75);
  wave(they, they.x, 1, 0.6, 0.8);
  wave(ani, ani.x + ani.w * 0.5, 2, 0.5, 0.2);
  wave(ani, ani.x, 5, 0.35, -0.4);
  wave(they, they.x + they.w, 4, 0.35, 0.4);
  wave(that, that.x, 5, 0.6, 0.8);
  wave(How, How.x, 4, 0.3, -0.4);
  {
    const r = rng(77);
    for (let i = 0; i < 150; i++) {
      const a = -PI * r(),
        d = 80 + 700 * r() ** 1.6;
      specks.push({
        f: st + 2 + floor(d / 90),
        x: mid(did) + cos(a) * d,
        y: did.y - 40 + (r() - 0.4) * 330,
        r: 1.5 + 6 * r() ** 3,
        w: r(),
      });
    }
  }
  const pop = st + 6,
    DOWN = 30;
  cue.pop = pop;
  on(pop, () => {
    q.up = true;
    q.target = 1;
    q.hit(mid(q), -0.2, 200);
  });
  snd(pop, "boing", { note: 6, v: 0.6, pan: Q });
  snd(pop, "rush", { n: 9, v: 0.45, up: 1, pan: Q });
  const SQ = [
    [0.6, 1.26],
    [0.62, 1.24],
    [1.14, 0.9],
    [1.1, 0.92],
    [0.94, 1.05],
    [0.97, 1.03],
    [1.03, 0.99],
    [1.01, 1],
  ];
  for (let k = 0; k <= DOWN + 8; k++)
    on(pop + k, () => {
      const g = k - (DOWN - 9),
        h = k - DOWN;
      if (k < 15) {
        q.dy = (-(q.y - view.y0 + 100) / 11) * k;
        q.rot = max(0, k - 3) * 0.5;
        q.dx = -15 * min(k, 6);
      } else if (h < 0) {
        q.dy =
          g < 0
            ? -(q.y - view.y0 + 470)
            : -(q.y - view.y0 + 320) * (1 - (g / 9) ** 2);
        q.rot = -max(0, 6 - g) * 0.45;
        q.dx = 26 * (1 - max(0, g) / 9);
      } else {
        q.dy = q.rot = q.dx = 0;
        q.force = SQ[h]?.[0] ?? null;
        q.sx = SQ[h]?.[1] ?? 1;
        q.h.fill(1);
        q.still();
      }
    });
  const dn = pop + DOWN;
  cue.answer = dn;
  snd(dn - 11, "fall", { n: 11, v: 0.4, pan: Q, hi: 1 });
  on(dn, () => that.hit(that.x + that.w, 0.18, 60, -0.2));
  snd(dn, "thud", { v: 0.46, pan: Q, small: 1 });
  snd(dn, "resolve", { v: 0.8, pan: Q * 0.5 });
  puffs.push({
    x: mid(q),
    y: q.y + 4,
    s: 105,
    f: dn,
    len: 12,
    up: 0.35,
    spread: 1.3,
    count: 9,
  });
  shakes.push([dn, 6]);
  snd(s1 + 271, "flap", { v: 0.4 });
  snd(s1 + 277, "flap", { v: 0.3 });
  snd(s1 + 299, "creak", { n: 10, v: 0.5, up: 1.2 });
  snd(s1 + 310, "rush", { n: 8, v: 0.8, up: 1 });
  cue.smash = seq.length;
  snd(cue.smash, "burst", { v: 0.95 });
  snd(cue.smash + 8, "tear", { n: 14, v: 0.5 });
  // letters are run alongside him, frame by frame, so each feels the other
  for (let f = 0; f < seq.length; f++) {
    (ev[f] ?? []).forEach((g) => g());
    const o = footOn[f];
    for (const w of words) {
      w.step(
        o && o.w === w && !o.ride
          ? {
              x: seq[f].x * SC,
              half: 84,
              top: max(0, (w.y - seq[f].y * SC) / CAP),
            }
          : undefined,
      );
      w.save();
    }
    if (o?.ride) {
      const u = f - s1,
        k = u < 195 || (u > 218 && u < 310) ? 1 : 0;
      seq[f] = {
        ...seq[f],
        y: seq[f].y + (((1 - o.w.heightAt(seq[f].x * SC)) * CAP) / SC) * k,
      };
    }
  }
  // 4. how he was animated
  cue.two = cue.smash + 7;
  for (let i = 0; i < 7; i++) seq.push(seq[seq.length - 1]);
  const N = 46,
    G = L.two.ground / SC2;
  const solo = soloAct(L.two);
  cue.leap = seq.length + 19;
  {
    const pre = inbetween([
      [0, { ...REST, x: X1, y: G, la: 0.3, ra: 0.3 }, "hold"],
      [6, {}, "both"],
      [11, { h: 97, lean: 13, bend: 3, turn: 0.8, la: 0.1, ra: 0.1 }, "hold"],
      [14, {}, "both"],
      [19, { ...solo(0) }],
    ]);
    for (let i = 0; i < 19; i++) seq.push(pre(i));
  }
  for (let f = 0; f < N; f++) seq.push(solo(f));
  cue.pencil = seq.length;
  {
    const e = solo(N - 1),
      look = inbetween([
        [0, { ...e }, "both"],
        [4, { lean: -17, bend: -3, turn: -0.9, h: 104 }, "hold"],
        [6, {}, "both"],
        [16, { lean: 3, bend: 0, turn: 0.3 }, "both"],
        [19, { h: 92, lean: 0, turn: 0.5 }, "out"],
        [22, { h: 107, lean: 11, turn: 1, la: 0.8, ra: 0.8 }, "both"],
        [26, { h: 101, lean: 12, la: 0.3, ra: 0.3 }, "both"],
        [40, { h: 103, lean: 5, bend: -3, la: 0.25, ra: 0.25 }, "both"],
        [54, { h: 99, lean: 16, bend: 3 }, "hold"],
        [62, {}, "both"],
        [69, { h: e.h, lean: 0, bend: 0, turn: e.turn, la: e.la, ra: e.ra }],
      ]);
    for (let f = 0; f < 70; f++) seq.push(look(f));
  }
  cue.play = seq.length;
  {
    const row = (r: number, n: number) => {
      if (r * 2 < N) strikes.push([r, cue.play + order.length, 0]);
      for (let i = 0; i < n; i++) order.push(min(N - 1, r * 2));
    };
    row(0, 9);
    for (let r = 1; r < N / 2; r++) row(r, r < 5 || r > 14 ? 2 : r < 7 ? 3 : 4);
    for (let i = 0; i < 7; i++) order.push(N - 1);
    cue.again = cue.play + order.length;
    for (let i = 0; i < 5; i++) order.push(0);
    for (let f = 1; f < N; f++) order.push(f);
    for (let r = 0; r < N / 2; r++)
      strikes.push([r, cue.again + (r ? 4 + r * 2 : 0), 1]);
    for (let i = 0; i < 6; i++) order.push(N - 1);
    order.forEach((t) => seq.push(solo(t)));
  }
  const LP = cue.leap;
  for (const b of [LP, cue.again + 4]) {
    snd(b + 2, "creak", { n: 8, v: 0.35, up: 1, pan: -0.5 });
    snd(b + 10, "boing", { note: 0, v: b === LP ? 0.6 : 0.3, pan: -0.45 });
    snd(b + 13, "twirl", { n: 12, v: 0.45, turns: 1 });
    snd(b + 27, "thud", { v: 0.55, pan: 0.1 });
    snd(b + 27, "poof", { v: 0.35, pan: 0.1 });
  }
  [0, 6, 11, 13, 15, 18, 21, 23, 25, 27].forEach((d, i) =>
    snd(LP + d + 1, "scribble", { n: 3, v: 0.4, pan: -0.5 + i * 0.06 }),
  );
  snd(cue.pencil + 1, "line", { n: 14, v: 0.6 });
  for (let i = 0; i < 17; i++)
    snd(cue.pencil + 14 * (1 - (1 - i / 17) ** (1 / 3)), "tick", {
      v: 0.25,
      i,
      pan: -0.45 + i * 0.035,
    });
  for (let r = 0; r <= N / 2; r++)
    snd(cue.pencil + 10 + r * 0.6, "rule", {
      v: r % 6 ? 0.12 : 0.26,
      i: r,
      pan: 0.5,
    });
  for (let i = 0; i < N / 2; i++) {
    snd(cue.pencil + 18 + i * 1.5 + 3, "flutter", {
      v: 0.2,
      i,
      pan: -0.3 + i * 0.02,
    });
    snd(cue.pencil + 18 + i * 1.5 + 11, "file", { v: 0.4, i, pan: 0.5 });
  }
  for (const [i, f, p] of strikes) {
    const m = body(solo(i * 2)).mid[1] * SC2;
    snd(f, "note", {
      v: p ? 0.55 : 0.5,
      h: heightOf(L.two, m),
      i,
      pan: 0.4,
      pass: p,
    });
  }
  // up and out
  cue.exit = seq.length;
  const up = inbetween([
    [0, { ...solo(N - 1) }, "both"],
    [7, { h: 48, bottom: 1.3, top: 1.12, la: -0.7, ra: -0.7 }, "both"],
    [10, { h: 45 }, "in"],
    [12, { h: 160, bottom: 0.68, top: 0.78, la: 1.1, ra: 1.1 }, "even"],
    [18, { y: view.y0 / SC2 - 130 }, "hold"],
  ]);
  for (let f = 0; f < 19; f++) seq.push(up(f));
  snd(cue.exit + 2, "creak", { n: 9, v: 0.5, up: 1.3, pan: 0.1 });
  snd(cue.exit + 11, "boing", { note: 2, v: 0.6, pan: 0.1 });
  snd(cue.exit + 11, "rush", { n: 8, v: 0.7, up: 1 });
  for (let f = 0; f < 9; f++) seq.push({ ...up(18), y: view.y0 / SC2 - 470 });
  // hanging off the edge of the blind
  cue.blind = seq.length;
  for (let f = 0; f < BL; f++) {
    const E = edge(view, f),
      v = edge(view, f + 1) - E;
    const h = 118 + clamp(-v * 0.5, -26, 40) + 10 * sin(f * 0.5);
    seq.push({
      ...REST,
      x: X2 + 5 * sin(f * 0.33),
      y: E / SC2 + h + 14,
      h,
      la: 1.5,
      ra: 1.5,
      ll: 34,
      rl: 34,
      top: 0.86,
      bottom: 1.08,
      lean: 9 * sin(f * 0.42 + 0.4),
      rot: 0.1 * sin(f * 0.36),
      lf: [4 * sin(f * 0.6), 3],
      rf: [5 * sin(f * 0.6 + 1), 5],
    });
  }
  snd(cue.blind, "blind", { n: BL, v: 0.7 });
  snd(cue.blind + 10, "grab", { v: 0.6, pan: 0.1 });
  snd(cue.blind + BL - 2, "clack", { v: 0.7 });
  // and up again from under it, onto the box
  cue.last = seq.length;
  for (let f = 0; f < 8; f++)
    seq.push({ ...REST, x: 700, y: view.y1 / SCF + 300 });
  const to: P = [L.page.seat / SCF, FY / SCF],
    fr: P = [L.page.from / SCF, (view.y1 + 110) / SCF];
  const HOP = 19,
    LL = leap({
      from: fr,
      to,
      crouch: 0.001,
      air: HOP,
      height: 175,
      flip: Math.sign(to[0] - fr[0]),
      hang: 0.4,
    });
  for (let f = 0; f < HOP; f++) seq.push(LL(f + 0.002));
  snd(cue.last + 7, "rush", { n: 8, v: 0.55, up: 1, pan: 0.5 });
  snd(cue.last + 12, "twirl", { n: 12, v: 0.5, turns: 1 });
  cue.sit = seq.length;
  const fin = inbetween([
    [
      0,
      { ...REST, x: to[0], y: to[1], h: 58, bottom: 1.15, la: 0.9, ra: 0.9 },
      "out",
    ],
    [2, { h: 40, bottom: 1.36, top: 1.24, la: 0, ra: 0 }, "hold"],
    [5, {}, "out"],
    [10, { h: 119, bottom: 0.88, top: 0.9 }, "both"],
    [14, { h: 91, bottom: 1.05, top: 1.03, la: 0.5, ra: 0.5 }, "both"],
    [19, { h: 101, bottom: 1, top: 1, la: 0.3, ra: 0.3 }, "hold"],
    [27, {}, "both"],
    [33, { h: 97, lean: -20, bend: 5, turn: -0.8, la: -0.5, ra: 0.2 }, "hold"],
    [46, {}, "both"],
    [
      52,
      { h: 108, lean: 6, bend: 0, turn: 0, la: 1.05, ll: 40, ra: -0.1 },
      "both",
    ],
    [56, { la: 0.4, lean: 1 }, "both"],
    [60, { la: 1.15, lean: 7 }, "both"],
    [64, { la: 0.4, lean: 1 }, "both"],
    [68, { la: 1.1, lean: 6 }, "both"],
    [76, { h: 100, lean: 0, la: 0.3, ll: 29, ra: 0.3 }, "both"],
    [88, { h: 97, la: 0.22, ra: 0.22 }, "both"],
    [100, { h: 101, la: 0.32, ra: 0.32 }],
  ]);
  for (let f = 0; f < 104; f++) seq.push(fin(f));
  const end = seq.length;
  snd(cue.sit, "thud", { v: 0.8, pan: 0.25 });
  snd(cue.sit, "poof", { v: 0.5, pan: 0.25 });
  snd(cue.sit + 1, "finale", { v: 0.85 });
  [27, 47].forEach((k) => snd(cue.sit + k, "flap", { v: 0.25, pan: 0.25 }));
  [50, 54, 58, 62, 66].forEach((k) =>
    snd(cue.sit + k, "flap", { v: 0.2, pan: 0.2 }),
  );
  const title = setWords(L.page.lines, L.page.x0, L.page.gap, L.page.fs);
  {
    for (let f = 0; f < 140; f++) {
      if (f === HOP + 8 + 1) title[2].up = true;
      if (f === HOP + 8 + 3) title[1].up = true;
      if (f === HOP + 8 + 4) title[0].up = true;
      title.forEach((w) => {
        w.step();
        w.save();
      });
    }
  }
  const poses = trailArms(seq);
  const cam = L.camera({
    land: cue.land,
    top: s1,
    stamp: st,
    pop,
    smash: cue.smash,
  });
  return {
    end,
    cue,
    words,
    title,
    poses,
    puffs,
    shakes,
    specks,
    loose: shaken(poses, cue.smash - 8, SC),
    cam,
    order,
    strikes,
    snds,
  };
}
