import { mixPose, type Key } from "./act";
import { REST, type Pose } from "./draw";
import { clamp, io, mix } from "./kit";
import type { Clip, Shoot } from "./shoot";
import { CRANK, SIT, TIME } from "./stance";
import { crank, pick, wheel } from "./takes";

/** What he does while a step lasts. Three things for each place he can be, and never the same one twice running. */

const { sin, cos, floor } = Math;

/** Something to do while a step lasts. Never the same thing twice running. */
export function idle(s: Shoot): Clip | undefined {
  const at = s.failed ? "end" : s.now?.at,
    pick = (n: number) => {
      let k = floor(s.r() * n);
      if (k === s.did) k = (k + 1) % n;
      return (s.did = k);
    },
    rest = (o: Partial<Pose>, n: number): Clip => {
      const X = s.x,
        Y = s.Y,
        from = { ...REST, ...s.pure() },
        to = { ...REST, ...o },
        f0 = s.f;
      return {
        len: n,
        pose: (f) => {
          const b = sin((f0 + f) * 0.13);
          return {
            ...mixPose(from, to, io(f / 6)),
            h: mix(from.h, to.h, io(f / 6)) + b * 1.4,
            x: X,
            y: Y,
          };
        },
      };
    };
  if (s.pastime) return s.pastime();
  if (s.failed) return rest(s.raw, 30);
  // a breath between two bits of business
  if ((s.quiet = 1 - s.quiet)) {
    if (s.where === "hood") return crank(s, 2 + floor(s.r() * 3));
    if (s.where === "pile") return hold(s, 14 + floor(s.r() * 16));
    return rest(
      s.where === "screen"
        ? { turn: 4.5, lean: 0, h: 102 }
        : s.where === "line"
          ? { turn: 0.85, lean: 3, la: -0.2, ra: -0.2, h: 97 }
          : {
              turn: s.where === "cord" ? -s.R.pull * 1.0 : 0.9,
              lean: 0,
            },
      12 + floor(s.r() * 14),
    );
  }
  if (s.where === "hood")
    return [() => shake(s), () => peek(s), () => faster(s)][pick(3)]();
  if (s.where === "pile")
    return [() => nextStrip(s), () => countUp(s), () => lost(s)][pick(3)]();
  if (at === "line" || s.where === "line")
    return [() => lookRound(s), () => sitDown(s), () => earStretch(s)][
      pick(3)
    ]();
  if (s.where === "front" && s.cam)
    return [() => wipe(s), () => screw(s), () => blow(s)][pick(3)]();
  if (s.where === "dolly" && s.cam) {
    // along to the screen, a look over the top, and back again
    const near = s.cam.x < s.R.cam - 60 * s.R.u,
      go = wheel(s, near ? 1 : -1, near ? 60 : 84);
    return pick(3) === 0 || !go ? over(s) : go;
  }
  if (s.where === "cord")
    return [() => tapFoot(s), () => lookBehind(s), () => rock(s)][pick(3)]();
  if (s.where === "screen")
    return [() => rock(s, 4.5), () => tapFoot(s, 4.5)][pick(2)]();
  return rest({}, 20);
}

export function hold(s: Shoot, n: number): Clip {
  const X = s.x,
    Y = s.Y,
    f0 = s.f,
    base = { ...REST, ...TIME };
  return {
    len: n,
    pose: (f) => ({
      ...base,
      h: 72 + 1.2 * sin((f0 + f) * 0.14),
      lean: 7 + 1.5 * sin((f0 + f) * 0.07),
      x: X,
      y: Y,
    }),
    each: () => {
      s.strip ??= { len: 104 * s.R.u, from: "l" };
      s.watch ??= { hand: 0, press: 0 };
    },
  };
}

// by the camera
export function wipe(s: Shoot): Clip {
  const lens = () => s.cp.on(-150, -64);
  return s.act(
    [
      [0, {}],
      [5, { h: 104, lean: 16, bend: 4, turn: 0.9, la: -0.2, ra: 0.3 }, "both"],
      [30, { h: 102, lean: 18 }, "both"],
      [34, { h: 108, lean: 4, bend: 0, ra: 0.9 }, "hold"],
      [40, {}, "both"],
      [44, { h: 100, lean: 0, ra: 0.35, la: 0.35 }],
    ],
    44,
    {
      hands: (f) => {
        if (f < 5 || f > 30) return;
        const a = (f - 5) * 1.05,
          [lx, ly] = lens();
        return {
          r: [lx + 4 * s.R.u + cos(a) * 3 * s.R.u, ly + sin(a) * 17 * s.R.u],
        };
      },
      hits: {
        6: () => s.say("flap", 0.25, s.R.cam),
        12: () => s.say("flap", 0.25, s.R.cam),
        18: () => s.say("flap", 0.25, s.R.cam),
        24: () => s.say("flap", 0.25, s.R.cam),
      },
    },
  );
}

export function screw(s: Shoot): Clip {
  const at = () => s.cp.lean([s.R.cam - 40 * s.R.u, s.R.floor - 68 * s.R.u]);
  return s.act(
    [
      [0, {}],
      [
        5,
        {
          h: 80,
          lean: 20,
          bend: 8,
          turn: 0.9,
          bottom: 1.1,
          la: -0.2,
          ra: -0.3,
        },
        "hold",
      ],
      [8, {}, "both"],
      [10, { h: 74, lean: 22, rot: 0.06, bottom: 1.14 }, "both"],
      [13, { h: 80, lean: 20, rot: 0, bottom: 1.1 }, "hold"],
      [15, {}, "both"],
      [17, { h: 74, lean: 22, rot: 0.06, bottom: 1.14 }, "both"],
      [20, { h: 80, lean: 20, rot: 0, bottom: 1.1 }, "hold"],
      [22, {}, "both"],
      [24, { h: 70, lean: 24, rot: 0.09, bottom: 1.17 }, "both"],
      [28, { h: 82, lean: 18, rot: 0 }, "hold"],
      [32, {}, "both"],
      [37, { h: 100, lean: 0, bend: 0, bottom: 1, la: 0.35, ra: 0.35 }],
    ],
    37,
    {
      hands: (f) => (f >= 5 && f <= 30 ? { r: at() } : undefined),
      each: (f) => {
        if (s.cam) s.cam.shake = [9, 16, 23].includes(f) ? 2 : s.cam.shake;
      },
      hits: {
        9: () => s.say("screw", 0.6, s.R.cam),
        16: () => s.say("screw", 0.6, s.R.cam),
        23: () => s.say("screw", 0.7, s.R.cam),
      },
    },
  );
}

export function blow(s: Shoot): Clip {
  return s.act(
    [
      [0, {}],
      [
        6,
        {
          h: 116,
          lean: -10,
          bend: -3,
          turn: 0.9,
          top: 1.16,
          bottom: 0.9,
          la: 0.9,
          ra: 0.9,
        },
        "hold",
      ],
      [9, {}, "in"],
      [
        12,
        {
          h: 84,
          lean: 26,
          bend: 9,
          top: 0.8,
          bottom: 1.1,
          la: -0.5,
          ra: -0.5,
        },
        "hold",
      ],
      [20, { top: 0.84 }, "both"],
      [26, { h: 100, lean: 0, bend: 0, top: 1, bottom: 1, la: 0.35, ra: 0.35 }],
    ],
    26,
    {
      hits: {
        3: () => s.say("strain", 0.3),
        11: () => {
          const c = s.cp.on(-100, -130);
          s.puff(c[0], 90, c[1], 14);
          s.say("blow", 0.8, s.R.cam);
        },
      },
    },
  );
}

// by the rope
export function tapFoot(s: Shoot, turn = -s.R.pull * 0.9): Clip {
  const keys: Key[] = [
    [0, {}],
    [
      4,
      { h: 98, lean: -3, turn, la: -0.7, ra: -0.7, lc: 0.6, rc: 0.6 },
      "hold",
    ],
  ];
  for (let i = 0; i < 4; i++) {
    keys.push(
      [6 + i * 7, { rf: [3, -9], h: 99 }, "in"],
      [8 + i * 7, { rf: [3, 0], h: 97.5 }, "hold"],
    );
  }
  keys.push(
    [36, {}, "both"],
    [40, { h: 100, lean: 0, la: 0.35, ra: 0.35, lc: 0, rc: 0 }],
  );
  return s.act(keys, 40, {
    hits: {
      8: () => s.say("tap", 0.5),
      15: () => s.say("tap", 0.4),
      22: () => s.say("tap", 0.5),
      29: () => s.say("tap", 0.4),
    },
  });
}

export function lookBehind(s: Shoot): Clip {
  const d = s.R.pull;
  return s.act(
    [
      [0, {}],
      [4, { h: 92, lean: 6, turn: -0.9, bottom: 1.05 }, "both"],
      [
        10,
        {
          h: 112,
          lean: -36,
          bend: -10,
          turn: -1.5,
          la: 0.2,
          ra: 0.9,
          rf: [0, -6],
          rot: -0.12,
          bottom: 0.95,
        },
        "hold",
      ],
      [22, { lean: -38 }, "both"],
      [26, { h: 114, lean: -30, turn: -3 }, "hold"],
      [34, {}, "both"],
      [
        40,
        {
          h: 100,
          lean: 0,
          bend: 0,
          turn: -0.9,
          rf: [0, 0],
          rot: 0,
          bottom: 1,
          la: 0.35,
          ra: 0.35,
        },
      ],
    ],
    40,
    { flip: d < 0, hits: { 9: () => s.say("creak", 0.3) } },
  );
}

export function rock(s: Shoot, turn = -s.R.pull * 0.9): Clip {
  return s.act(
    [
      [0, {}],
      [
        5,
        { h: 100, turn, la: -0.9, ra: -0.9, lc: 0.9, rc: 0.9, lean: 0 },
        "both",
      ],
      [12, { h: 104, lean: 7, lf: [0, 0], rf: [0, 0] }, "both"],
      [19, { h: 98, lean: -7 }, "both"],
      [26, { h: 104, lean: 7 }, "both"],
      [33, { h: 98, lean: -6 }, "both"],
      [40, { h: 100, lean: 0, la: 0.35, ra: 0.35, lc: 0, rc: 0 }],
    ],
    40,
  );
}

// under the cloth
export function shake(s: Shoot): Clip {
  const c = s.act(
    [
      [0, { ...CRANK }],
      [4, { h: 92, lean: -14, la: 0.4, ll: 30, bend: 3 }, "both"],
      [7, { la: 1.1, ll: 38 }, "both"],
      [9, { la: 0.2, lc: -0.8 }, "both"],
      [11, { la: 1.0, lc: 0.6 }, "both"],
      [13, { la: 0.2, lc: -0.8 }, "both"],
      [15, { la: 0.9, lc: 0.5 }, "both"],
      [19, { la: 0.3, lc: 0 }, "both"],
      [24, { ...CRANK }],
    ],
    24,
    {
      hits: {
        8: () => s.say("flap", 0.4),
        12: () => s.say("flap", 0.4),
        3: () => s.say("sigh", 0.3),
      },
    },
  );
  return c;
}

export function peek(s: Shoot): Clip {
  return s.act(
    [
      [0, { ...CRANK }],
      [4, { h: 84, lean: -18, bend: 4, bottom: 1.1 }, "both"],
      [
        9,
        {
          h: 122,
          lean: -2,
          bend: -2,
          turn: -0.7,
          la: 0.3,
          ra: 1.0,
          bottom: 0.9,
          top: 0.96,
        },
        "hold",
      ],
      [20, { lean: -5 }, "both"],
      [23, { h: 124, lean: 2, turn: 0.2 }, "hold"],
      [29, {}, "both"],
      [
        34,
        {
          h: 88,
          lean: -30,
          bend: 9,
          bottom: 1.06,
          la: 0.2,
          ra: 0.7,
          turn: -1,
        },
        "both",
      ],
      [38, { ...CRANK }],
    ],
    38,
    {
      hits: {
        5: () => {
          s.hooded = false;
          s.say("hood", 0.5, s.R.cam);
        },
        33: () => {
          s.hooded = true;
          s.say("hood", 0.5, s.R.cam);
        },
      },
      stop: () => {
        s.hooded = s.where === "hood";
      },
    },
  );
}

export function faster(s: Shoot): Clip {
  const a = crank(s, 6, 6),
    b = crank(s, 2, 16, { tired: true });
  return {
    ...a,
    len: a.len + b.len,
    pose: (f) => {
      if (f >= a.len) return b.pose(f - a.len);
      const p = a.pose(f);
      return {
        ...p,
        h: p.h + 3 * sin(f * 1.05),
        rf: [0, f % 6 < 2 ? -3 : 0],
      };
    },
    each: (f, t, p) =>
      f >= a.len ? b.each!(f - a.len, t, p) : a.each!(f, t, p),
    hits: {
      0: () => s.say("grunt", 0.4),
      [a.len]: () => {
        s.cranks += 6;
        s.turns = -1;
        s.say("sigh", 0.5);
      },
    },
    stop: () => {
      s.cranks += 2;
      s.turns = -1;
    },
  };
}

// in the line
export function lookRound(s: Shoot): Clip {
  return s.act(
    [
      [0, {}],
      [5, { h: 92, lean: -4, turn: 0.9, bottom: 1.05 }, "both"],
      [
        11,
        {
          h: 118,
          lean: 30,
          bend: 10,
          turn: 0.9,
          rot: 0.16,
          lf: [0, -7],
          la: 0.9,
          ra: 0.2,
          bottom: 0.92,
        },
        "hold",
      ],
      [24, { lean: 33 }, "both"],
      [
        30,
        {
          h: 96,
          lean: 2,
          bend: 0,
          rot: 0,
          lf: [0, 0],
          la: -0.2,
          ra: -0.2,
          bottom: 1.03,
        },
        "both",
      ],
      [35, { h: 97, lean: 3 }],
    ],
    35,
    { hits: { 10: () => s.say("creak", 0.3) } },
  );
}

export function sitDown(s: Shoot): Clip {
  return s.act(
    [
      [0, {}],
      [6, { h: 104, lean: 0, la: 0.5, ra: 0.5 }, "in"],
      [10, { ...SIT, h: 58, turn: 0.6, lean: 2 }, "out"],
      [14, { h: 68 }, "hold"],
      [44, { h: 66 }, "both"],
      [
        50,
        {
          h: 106,
          bottom: 0.96,
          top: 1,
          la: 0.4,
          ra: 0.4,
          lf: [0, 0],
          rf: [0, 0],
        },
        "both",
      ],
      [54, { h: 97, bottom: 1, la: -0.2, ra: -0.2, turn: 0.85, lean: 3 }],
    ],
    54,
    {
      hits: {
        10: () => s.floor.thud(0.5, s.x * s.sc),
        14: () => s.say("sigh", 0.5),
      },
    },
  );
}

export function earStretch(s: Shoot): Clip {
  return s.act(
    [
      [0, {}],
      [6, { h: 88, bottom: 1.08, la: -0.3, ra: -0.3, turn: 0.4 }, "both"],
      [
        16,
        {
          h: 124,
          bottom: 0.88,
          top: 0.92,
          la: 1.5,
          ll: 50,
          ra: -0.5,
          lean: 6,
          rot: 0.06,
        },
        "hold",
      ],
      [24, { lean: 9 }, "both"],
      [
        30,
        {
          h: 96,
          bottom: 1.03,
          top: 1,
          la: 0.3,
          ll: 29,
          ra: 0.3,
          lean: 0,
          rot: 0,
        },
        "both",
      ],
      [35, { h: 97, la: -0.2, ra: -0.2, turn: 0.85, lean: 3, bottom: 1 }],
    ],
    35,
    { hits: { 8: () => s.say("yawn", 0.6) } },
  );
}

// in the heap
export function nextStrip(s: Shoot): Clip {
  const toss = s.act(
    [
      [0, { ...TIME }],
      [3, { la: 0.9, lean: 0, h: 67 }, "in"],
      [6, { la: 1.9, lc: 1, lean: 14, h: 79, turn: -0.2 }, "out"],
      [10, { la: 0.4, lc: 0, lean: 2, h: 69 }],
    ],
    10,
    {
      each: (f) => {
        if (f >= 6) s.strip = undefined;
      },
      hits: {
        6: () => {
          s.say("flap", 0.4);
          const X = s.x * s.sc;
          s.film.add([X + 60 * s.R.u, s.R.floor - 230 * s.R.u]);
        },
      },
    },
  );
  const again = pick(s);
  return {
    ...toss,
    len: toss.len + again.len,
    pose: (f) => (f < toss.len ? toss.pose(f) : again.pose(f - toss.len)),
    each: (f, t, p) =>
      f < toss.len ? toss.each!(f, t, p) : again.each!(f - toss.len, t, p),
    hits: {
      ...toss.hits,
      ...Object.fromEntries(
        Object.entries(again.hits ?? {}).map(([k, v]) => [+k + toss.len, v]),
      ),
    },
  };
}

export function countUp(s: Shoot): Clip {
  const keys: Key[] = [[0, { ...TIME }]];
  for (let i = 0; i < 4; i++)
    keys.push(
      [4 + i * 6, { ra: 0.55 + i * 0.3, h: 76, lean: 7 - i }, "out"],
      [7 + i * 6, { h: 71 }, "hold"],
    );
  keys.push([30, {}, "both"], [36, { ...TIME }]);
  return s.act(keys, 36, {
    hits: {
      4: () => s.say("tap", 0.4),
      10: () => s.say("tap", 0.4),
      16: () => s.say("tap", 0.4),
      22: () => s.say("tap", 0.5),
    },
  });
}

export function lost(s: Shoot): Clip {
  const u = s.R.u;
  return s.act(
    [
      [0, { ...TIME }],
      [14, { la: 1.75, ll: 52, lean: 11, h: 77, turn: -0.95 }, "hold"],
      [18, {}, "out"],
      [20, { turn: 0.4, h: 79, lean: 3 }, "hold"],
      [26, {}, "out"],
      [28, { turn: -0.9, h: 74, lean: 8 }, "hold"],
      [32, {}, "both"],
      [38, { h: 58, la: 0.5, ll: 34, lean: -4, bottom: 1.3, ra: -0.4 }, "hold"],
      [46, {}, "both"],
      [52, { ...TIME }],
    ],
    52,
    {
      // the strip runs through his corner to the end, then all the way back
      each: (f) => {
        s.strip = {
          len:
            (f < 14
              ? 104 - f * 5.5
              : f < 44
                ? 27
                : mix(27, 104, clamp((f - 44) / 6))) * u,
          from: "l",
        };
      },
      hits: {
        2: () => s.say("film", 0.4),
        20: () => s.say("flap", 0.3),
        34: () => s.say("sigh", 0.6),
        46: () => s.say("film", 0.4),
      },
    },
  );
}

/** On the board: he comes up on his toes for a look at what the camera is seeing. */
export function over(s: Shoot): Clip {
  const d = s.x * s.sc < (s.cam?.x ?? 0) ? -1 : 1;
  return s.act(
    [
      [0, {}],
      [
        5,
        {
          h: 90,
          lean: -d * 12,
          bend: -d * 3,
          turn: -d * 0.9,
          la: 0.3,
          ra: 0.3,
          bottom: 1.05,
        },
        "both",
      ],
      [
        11,
        {
          h: 126,
          lean: d < 0 ? -14 : -12,
          turn: d < 0 ? -1.4 : -0.9,
          bottom: 0.88,
          top: 0.94,
          la: 0.5,
          ra: 0.9,
          lf: [0, -3],
          rf: [0, -3],
        },
        "hold",
      ],
      [24, {}, "both"],
      [
        30,
        {
          h: 96,
          lean: -d * 14,
          turn: -d * 0.9,
          bottom: 1.03,
          top: 1,
          la: 0.3,
          ra: 0.3,
          lf: [0, 0],
          rf: [0, 0],
        },
      ],
    ],
    30,
    { hits: { 10: () => s.say("creak", 0.3) } },
  );
}
