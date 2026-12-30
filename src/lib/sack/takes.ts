import { mixPose, type Key } from "./act";
import { REST, type P, type Pose } from "./draw";
import { clamp, io, mix } from "./kit";
import type { Step } from "../motion/steps";
import type { Bit, Clip, Shoot } from "./shoot";
import { CRANK, feet, K, PULL, SIT, TIME } from "./stance";

/** What he does at each step of a recording, from the screen coming down to going out of the top. */

const { abs, sin, cos, PI, max, min, sign, floor, round } = Math;

export function down(s: Shoot): Clip {
  const { R, screen: S, sc } = s,
    X0 = s.x,
    Y = s.Y,
    [sx, sy, sw, sh] = R.screen,
    mid = (sx + sw / 2) / sc,
    ready = K([
      [0, { ...REST, ...s.pure() }, "out"],
      [
        4,
        {
          h: 52,
          bottom: 1.3,
          top: 1.14,
          la: -0.7,
          ra: -0.7,
          lean: 9,
          bend: 4,
          turn: -0.5,
        },
        "hold",
      ],
      [6, {}, "in"],
      [
        8,
        {
          h: 152,
          bottom: 0.7,
          top: 0.8,
          la: 1.2,
          ra: 1.2,
          lean: -26,
          bend: -4,
        },
        "even",
      ],
      [13, {}],
    ]),
    // how low the bar is, by frame: a fall, a catch, then all his weight
    full = sy + 16 + sh,
    hang = 168,
    barY = (f: number) => {
      const a = sy + 16 + 30,
        b = R.floor - hang * sc * 0.93;
      if (f < 19) return a;
      if (f < 24) return mix(a, b, ((f - 19) / 5) ** 1.8);
      if (f < 31) return mix(b, full - 44 * R.u, 1 - (1 - (f - 24) / 7) ** 2.2);
      return full - 44 * R.u;
    },
    ride = K(
      [
        [
          18,
          {
            h: 136,
            bottom: 0.78,
            top: 0.9,
            la: 1.45,
            ra: 1.45,
            ll: 36,
            rl: 36,
            lf: [3, 6],
            rf: [-3, 8],
            lean: 3,
            rot: 0.1,
          },
          "even",
        ],
        [21, { rot: -0.08, lean: -4, h: 142, lf: [5, 3], rf: [-5, 6] }, "even"],
        [
          24,
          {
            rot: 0.02,
            lean: 0,
            h: 120,
            bottom: 0.95,
            lf: [0, 0],
            rf: [0, 0],
          },
          "out",
        ],
        [27, { h: 78, bottom: 1.18, top: 1.04, la: 1.0, ra: 1.0 }, "out"],
        [
          31,
          {
            h: 48,
            bottom: 1.36,
            top: 1.16,
            la: 0.2,
            ra: 0.2,
            ll: 30,
            rl: 30,
          },
          "hold",
        ],
        [33, {}, "in"],
        [
          37,
          { h: 116, bottom: 0.9, top: 0.94, la: 1.1, ra: 1.1, lean: -4 },
          "both",
        ],
        [
          41,
          {
            h: 97,
            bottom: 1.03,
            top: 1,
            la: 0.25,
            ra: 0.25,
            lean: 0,
            turn: 0.4,
          },
        ],
      ],
      REST,
    );
  return {
    len: 41,
    pose: (f) => {
      if (f < 18) {
        // a leap for the bar: he has it before he starts to come down
        const t = clamp((f - 7) / 11),
          grab = min(Y, barY(18) / sc + hang - 6),
          p = f < 14 ? ready(f) : mixPose(ready(13), ride(18), (f - 13) / 5);
        return {
          ...p,
          x: mix(X0, mid, 1 - (1 - t) ** 1.6),
          y: mix(Y, grab, t) - 4 * (26 + max(0, Y - grab) * 0.25) * t * (1 - t),
        };
      }
      const y = f < 24 ? min(Y, barY(f) / sc + hang - (f < 20 ? 6 : 0)) : Y;
      return { ...ride(f), x: mid, y };
    },
    hands: (f) =>
      f >= 18 && f < 33
        ? {
            l: [mid * sc - 34 * R.u, barY(f)],
            r: [mid * sc + 34 * R.u, barY(f)],
          }
        : undefined,
    each: (f) => {
      if (f >= 5) S.drop = 1 - io((f - 5) / 11);
      if (f >= 18 && f < 33) S.barTo(barY(f));
      if (f < 18) S.out = 30 / sh;
    },
    hits: {
      4: () => s.say("strain", 0.4),
      7: () => {
        s.floor.push(-9);
        s.say("boing3", 0.9);
      },
      13: () => s.say("unroll", 0.9, mid * sc),
      18: () => {
        S.jolt(0.9);
        s.say("clank", 0.5, mid * sc);
      },
      24: () => {
        s.x = mid;
        s.floor.thud(1.1, mid * sc);
        S.push(5);
        for (const w of s.floor.words) w.up = false;
      },
      33: () => {
        S.out = 1;
        S.push(-13);
        S.flap(1.2);
        S.jolt(-0.5);
        s.say("knock", 0.7, mid * sc);
      },
      36: () => s.say("flap", 0.4),
    },
    stop: () => {
      s.x = mid;
      s.where = "screen";
      S.drop = 0;
      S.out = 1;
    },
  };
}

export function queue(s: Shoot, place: number, was: number): Bit[] {
  const mine = () => s.su(s.lineX(place, place));
  if (was < 0)
    return [
      {
        make: () => {
          s.lineUp(place);
          s.say("scribble", 0.6, s.R.cam);
          // sees it, and lets his air out
          return s.act(
            [
              [0, {}],
              [
                4,
                {
                  h: 108,
                  lean: 10,
                  turn: 0.9,
                  la: 0.9,
                  ra: 0.9,
                  bottom: 0.94,
                },
                "hold",
              ],
              [12, {}, "both"],
              [
                20,
                {
                  h: 84,
                  lean: 4,
                  la: -0.5,
                  ra: -0.5,
                  bottom: 1.1,
                  top: 1.02,
                },
                "hold",
              ],
              [24, {}],
            ],
            24,
            { hits: { 13: () => s.say("sigh", 0.6) } },
          );
        },
      },
      { make: () => trudge(s, mine()) },
    ];
  return [
    {
      make: () => {
        const live = s.line.filter((g) => g.gone === undefined),
          leaving = live.slice(0, max(0, live.length - place));
        leaving.forEach((g) => (g.gone = 0));
        s.lineUp(place);
        if (leaving.length) s.say("step", 0.4, s.board.L.w);
        return trudge(s, mine(), 5 + place * 3);
      },
    },
  ];
}

/** A slow walk: he is in no hurry to stand in a line. */
export function trudge(s: Shoot, to: number, wait = 0): Clip {
  const from = s.x,
    D = abs(to - from),
    dir = sign(to - from) || 1,
    N = max(6, round(D / 5.2)),
    Y = s.Y,
    base = { ...REST, ...s.pure() };
  return {
    len: wait + N + 5,
    pose: (f) => {
      const t = clamp((f - wait) / N),
        gone = D * io(t),
        [lf, rf, ph] = feet(gone, 21, 12, dir),
        k = clamp(t * 5) * clamp((1 - t) * 5),
        walk: Pose = {
          ...REST,
          h: 92 - 5 * cos(4 * PI * (ph - 0.06)),
          lean: dir * 8,
          bend: dir * (3 - 4 * sin(4 * PI * ph)),
          lf,
          rf,
          la: -0.35 + 0.3 * sin(2 * PI * ph),
          ra: -0.35 - 0.3 * sin(2 * PI * ph),
          turn: 0.8,
          rot: 0.04 * sin(2 * PI * ph),
          x: 0,
          y: 0,
        },
        p = mixPose(
          { ...base, h: 96, turn: 0.85, la: -0.2, ra: -0.2 },
          walk,
          k,
        );
      return { ...p, x: from + dir * gone, y: Y };
    },
    hits: Object.fromEntries(
      Array.from({ length: floor(N / 9) }, (_, i) => [
        wait + 4 + i * 9,
        () => s.say("step", 0.3),
      ]),
    ),
    stop: () => {
      s.x = to;
      s.where = "line";
    },
  };
}

/** He goes off to the right for it. */
export function zip(s: Shoot): Clip {
  const from = s.x,
    // as far as the edge, where the camera is kept: half of him stays in the picture
    to = s.su(s.board.L.view.x1 - 34 * s.R.u),
    Y = s.Y,
    wind = K([
      [0, { ...REST, ...s.pure() }, "out"],
      [
        5,
        {
          h: 88,
          lean: -22,
          bend: -8,
          turn: 0.9,
          la: 1.0,
          ra: -0.6,
          lf: [-4, -12],
          rf: [6, 0],
          bottom: 1.08,
          rot: -0.08,
        },
        "hold",
      ],
      [7, {}, "in"],
      [
        8,
        {
          h: 112,
          lean: 38,
          bend: 6,
          la: -0.9,
          ra: -0.9,
          lf: [-16, -4],
          rf: [14, -2],
          bottom: 0.9,
          rot: 0.22,
        },
      ],
    ]);
  return {
    len: 11,
    pose: (f) => ({
      ...wind(f),
      x: f < 7 ? from : mix(from, to, ((f - 6) / 4) ** 1.5),
      y: Y - (f > 7 ? 6 : 0),
    }),
    hits: {
      2: () => s.say("strain", 0.35),
      7: () => {
        s.say("rush", 0.8);
        s.puff(from * s.sc - 30, 120);
        s.line.forEach((g) => (g.gone ??= 0));
      },
    },
    stop: () => {
      s.x = to;
      s.where = "off";
    },
  };
}

/** Backwards, a heave at a time. The camera comes after him and stops after him, and then a leg gives way. */
export function drag(s: Shoot): Clip {
  const { R, sc } = s,
    u = R.u,
    Y = s.Y,
    grip = R.cam - R.front,
    from = s.board.L.view.x1 - 34 * u,
    a = mix(from + grip, R.cam, 0.5),
    camAt = (f: number) =>
      f < 8
        ? from + grip
        : f < 18
          ? mix(from + grip, a, 1 - (1 - (f - 8) / 10) ** 2.6)
          : f < 28
            ? a
            : mix(a, R.cam, 1 - (1 - clamp((f - 28) / 10)) ** 2.6),
    // he leads it by two frames, and is still when it arrives
    himAt = (f: number) =>
      f < 6
        ? mix(from, a - grip, (f / 6) * 0.1)
        : f < 18
          ? mix(
              from,
              a - grip,
              0.1 + 0.9 * (1 - (1 - clamp((f - 6) / 10)) ** 2.4),
            )
          : f < 26
            ? a - grip
            : mix(
                a - grip,
                R.cam - grip,
                1 - (1 - clamp((f - 26) / 10)) ** 2.4,
              ),
    rock = (f: number, at: number, by: number) =>
      f >= at ? by * Math.exp(-(f - at) * 0.3) * cos((f - at) * 1.3) : 0,
    heave = K(
      [
        [
          0,
          {
            h: 96,
            lean: -14,
            bend: -4,
            turn: 0.9,
            lf: [8, 0],
            rf: [10, 0],
            la: 0.2,
            ra: 0.2,
          },
          "both",
        ],
        [
          3,
          {
            h: 78,
            lean: -8,
            bend: 6,
            bottom: 1.12,
            lf: [10, 0],
            rf: [12, 0],
          },
          "both",
        ],
        [
          6,
          {
            h: 104,
            lean: -44,
            bend: -16,
            bottom: 0.94,
            top: 0.95,
            lf: [20, 0],
            rf: [24, 0],
            rot: -0.06,
          },
          "even",
        ],
        [14, { h: 98, lean: -40, bend: -12, lf: [22, 0], rf: [26, 0] }, "both"],
        [
          17,
          {
            h: 92,
            lean: -6,
            bend: 4,
            bottom: 1.06,
            lf: [6, 0],
            rf: [8, 0],
            rot: 0,
          },
          "both",
        ],
        [20, { h: 88, lean: 9, bend: 8, lf: [2, 0], rf: [4, 0] }, "both"],
        [
          23,
          {
            h: 76,
            lean: -4,
            bend: 8,
            bottom: 1.14,
            lf: [10, 0],
            rf: [14, 0],
          },
          "both",
        ],
        [
          26,
          {
            h: 106,
            lean: -46,
            bend: -17,
            bottom: 0.93,
            lf: [20, 0],
            rf: [25, 0],
            rot: -0.07,
          },
          "even",
        ],
        [34, { h: 100, lean: -38, bend: -12 }, "both"],
        [
          38,
          {
            h: 92,
            lean: 2,
            bend: 4,
            bottom: 1.06,
            lf: [0, 0],
            rf: [0, 0],
            rot: 0,
          },
          "out",
        ],
        // the leg goes, and it nods at him
        [
          40,
          { h: 108, lean: -10, bend: -2, bottom: 0.95, la: 0.9, ra: 0.9 },
          "both",
        ],
        [
          43,
          { h: 96, lean: 13, bend: 5, la: 0.1, ra: 0.1, bottom: 1.03 },
          "hold",
        ],
        [47, {}, "both"],
        [
          50,
          {
            h: 86,
            lean: -18,
            bend: -6,
            rf: [-22, -16],
            la: 0.9,
            ra: -0.3,
            rot: -0.1,
            bottom: 1.06,
          },
          "in",
        ],
        [
          52,
          {
            h: 108,
            lean: -24,
            bend: -8,
            rf: [44, -9],
            la: -0.6,
            ra: 1.0,
            rot: -0.2,
            bottom: 0.95,
          },
          "hold",
        ],
        [55, {}, "both"],
        [
          59,
          {
            h: 92,
            lean: 4,
            bend: 0,
            rf: [0, 0],
            la: 0.2,
            ra: 0.2,
            rot: 0,
            bottom: 1.06,
          },
          "both",
        ],
        [63, { h: 100, lean: 0, bottom: 1, la: 0.35, ra: 0.35, turn: 0.9 }],
      ],
      REST,
    );
  return {
    len: 63,
    pose: (f) => ({ ...heave(f), x: himAt(f) / sc, y: Y }),
    hands: (f) => {
      if (f > 38 || !s.cam) return;
      const c = s.cp;
      return { r: c.on(-152, -52), l: c.on(-150, -30) };
    },
    each: (f) => {
      const c = (s.cam ??= {
        x: from + grip,
        tilt: 0,
        fold: 0,
        crank: 0.1,
      });
      c.x = camAt(f);
      // it leans back against the pull, and rocks when it stops
      const v = camAt(f) - camAt(f - 1);
      c.fold = f >= 39 && f < 52 ? min(1, (f - 38) / 2) : 0;
      c.tilt =
        f < 38
          ? clamp(-v / 400, -0.1, 0.1) +
            (f >= 18 && f < 26 ? rock(f, 18, 0.05) : 0)
          : f < 52
            ? -rock(f, 40, 0.06)
            : rock(f, 52, 0.1);
    },
    hits: {
      3: () => s.say("grunt", 0.7, R.off),
      7: () => s.say("drag", 0.8, a),
      8: () => s.puff(himAt(8) + 60, 70),
      18: () => s.say("clank", 0.4, a),
      23: () => s.say("grunt", 0.8, a),
      27: () => s.say("drag", 0.9, R.cam),
      28: () => s.puff(himAt(28) + 60, 80),
      38: () => s.say("creak", 0.7, R.cam),
      40: () => s.say("clank", 0.6, R.cam),
      52: () => {
        s.say("kick", 0.9, R.cam);
        s.puff(R.cam - 70 * u, 60, R.floor - 50 * u, 8);
      },
    },
    stop: () => {
      s.x = R.front / sc;
      s.cam = { x: R.cam, tilt: 0, fold: 0, crank: 0.1 };
      s.where = "front";
    },
  };
}

export function fetch(s: Shoot): Bit[] {
  return [
    { make: () => (s.cam ? undefined : zip(s)) },
    {
      make: () => (s.cam && s.where !== "off" ? undefined : s.wait(3)),
    },
    {
      make: () => (s.cam && s.where !== "off" ? undefined : drag(s)),
    },
  ];
}

/** The camera, there in a burst of flour, for when something needs it and it was never fetched. */
export function appear(s: Shoot): Clip {
  const R = s.R;
  s.cam = { x: R.cam, tilt: 0, fold: 0, crank: 0.1 };
  s.puff(R.cam, 220, R.floor - 100 * R.u, 14);
  s.say("burst", 0.5, R.cam);
  return s.wait(6);
}

/** A tug on the rope starts the countdown. */
export function tug(s: Shoot): Clip {
  const { R, rope } = s,
    d = R.pull,
    h = rope.home,
    pull = (f: number) =>
      (f < 6
        ? 0
        : f < 8
          ? -10
          : f < 10
            ? mix(-10, 46, (f - 8) / 2)
            : f < 13
              ? 46
              : -1) * R.u;
  return s.act(
    [
      [0, {}],
      [
        5,
        {
          h: 114,
          lean: -10,
          turn: -0.9,
          la: 1.2,
          ra: 0.3,
          bottom: 0.93,
          top: 1,
        },
        "both",
      ],
      [8, { h: 120, lean: -11, bottom: 0.9 }, "in"],
      [10, { h: 90, lean: -3, bend: 4, bottom: 1.1 }, "hold"],
      [13, {}, "out"],
      [17, { h: 106, lean: 4, la: 0.9, ra: 0.5, bottom: 0.96 }, "both"],
      [22, { h: 100, lean: -4, turn: -1.1, la: 0.3, ra: 0.3, bottom: 1 }],
    ],
    22,
    {
      flip: d < 0,
      hands: (f) => {
        const y = pull(f);
        return f >= 5 && y >= 0 - 11 * R.u && f < 13
          ? { [d > 0 ? "l" : "r"]: [h[0], h[1] - 6 * R.u + y] as P }
          : undefined;
      },
      each: (f, tip) => {
        if (f >= 5 && f < 13) rope.to([h[0], h[1] + pull(f)]);
        else rope.let();
        void tip;
      },
      hits: {
        5: () => s.say("rope", 0.4, h[0]),
        10: () => {
          s.say("click", 0.9, h[0]);
          s.count = { n: 8, f: 0, on: true, stuck: false };
          s.screen.flap(0.8);
        },
        13: () => rope.twang(9),
        14: () => s.say("leader", 0.7, R.screen[0] + R.screen[2] / 2),
      },
      stop: () => {
        rope.let();
        s.where = "cord";
      },
    },
  );
}

export function open(s: Shoot): Bit[] {
  return [
    unhood(s),
    s.go(s.R.cord, { face: -s.R.pull * 0.9 }),
    { make: () => tug(s) },
  ];
}

export function unhood(s: Shoot): Bit {
  return {
    make: () => {
      if (s.where !== "hood") return;
      return s.act(
        [
          [0, {}],
          [
            3,
            {
              h: 86,
              lean: -8,
              bend: 2,
              turn: -0.6,
              la: 0.2,
              ra: 0.6,
              bottom: 1.08,
            },
            "both",
          ],
          [6, { h: 104, lean: 4, turn: 0, la: 0.5, ra: 0.5, bottom: 0.97 }],
        ],
        6,
        {
          hits: {
            2: () => {
              s.hooded = false;
              s.say("hood", 0.5, s.R.cam);
            },
          },
          stop: () => {
            s.hooded = false;
            s.where = "front";
          },
        },
      );
    },
  };
}

/** Head under the cloth. */
export function hood(s: Shoot): Bit {
  return {
    make: () => {
      if (s.where === "hood" || !s.cam) return;
      return s.act(
        [
          [0, {}],
          [
            3,
            { h: 104, lean: -4, turn: -0.9, la: 1.1, ra: 0.4, bottom: 0.97 },
            "both",
          ],
          [
            6,
            { h: 88, lean: -30, bend: 9, la: 0.2, ra: 0.7, bottom: 1.06 },
            "both",
          ],
          [9, { ...CRANK }],
        ],
        9,
        {
          hits: {
            4: () => {
              s.hooded = true;
              s.say("hood", 0.6, s.R.cam);
            },
          },
          stop: () => {
            s.hooded = true;
            s.where = "hood";
          },
        },
      );
    },
  };
}

/** Round to the back of the camera. The first time he goes over the top of it; after that he just runs. */
export function behind(s: Shoot, plain = false): Bit[] {
  const R = s.R;
  return [
    {
      make: () => {
        if (s.where === "hood") return;
        const to = s.su(R.behind),
          across = !plain && (s.x - s.su(R.cam)) * (to - s.su(R.cam)) < 0;
        if (abs(to - s.x) < 4) return;
        const c = across
          ? s.hop(to, {
              height: 138,
              flip: sign(to - s.x),
              air: 14,
              size: 0.9,
              land: { turn: -0.9 },
            })
          : abs(to - s.x) < 60
            ? s.hop(to, {
                height: 20,
                air: 7,
                quick: true,
                size: 0.5,
                land: { turn: -0.9 },
              })
            : s.run(to, { face: -0.9 });
        const end = c.stop;
        return {
          ...c,
          len: across ? c.len - 6 : c.len,
          stop: () => {
            end?.();
            if (s.cam && across) s.cam.shake = 5;
          },
        };
      },
    },
    hood(s),
  ];
}

export function watchIt(s: Shoot): Bit[] {
  return [
    {
      make: () => {
        // the countdown runs out, and there's only light
        s.count.on = false;
        s.screen.slide = { kind: "light" };
        s.screen.flap(0.5);
        return undefined;
      },
    },
    ...behind(s),
  ];
}

/** Cranking. One turn takes len frames. */
export function crank(
  s: Shoot,
  turns: number,
  len = 12,
  o: { tired?: boolean } = {},
): Clip {
  const Y = s.Y,
    X = s.x,
    t0 = s.cranks;
  return {
    len: turns * len,
    pose: (f) => {
      const a = ((f / len) % 1) * PI * 2,
        sag = o.tired ? io(f / (turns * len)) : 0;
      return {
        ...REST,
        ...CRANK,
        h: CRANK.h! + 3.4 * sin(a - 0.5) - 8 * sag,
        lean: CRANK.lean! + 2.6 * cos(a - 0.3),
        bend: CRANK.bend! + 1.6 * sin(a),
        bottom: 1.04 - 0.02 * sin(a - 0.5) + 0.06 * sag,
        ra: 0.55 + 0.22 * sin(a * 2 + 1) - 0.5 * sag,
        x: X,
        y: Y,
      };
    },
    hands: () => (s.cam ? { l: s.cp.handle } : undefined),
    each: (f) => {
      if (!s.cam) return;
      s.cam.crank = t0 + 0.1 + f / len;
      const turn = floor(f / len + 0.4);
      if (turn !== s.turns) {
        s.turns = turn;
        s.say("crank", len < 9 ? 0.5 : 0.4, s.R.cam);
        feed(s);
      }
    },
    stop: () => {
      s.cranks = t0 + turns;
      s.turns = -1;
    },
  };
}

/** Film comes out as fast as the recording gets on. */
export function feed(s: Shoot, n = 1) {
  const want = 5 + s.progress * 62;
  for (let i = 0; i < n; i++)
    if (s.film.count < want + 1 && s.cam) s.film.add(s.cp.slot);
  if (s.film.count % 4 === 0) s.say("film", 0.3, s.R.pile);
}

/** A scroll is the recorder's business: he cranks until its picture comes. */
export function scroll(s: Shoot): Bit[] {
  return behind(s, true).map((b) => ({ ...b, spare: true }));
}
/** Off to the rope to bring a new picture up, a different way each time, and back. */
export function pull(s: Shoot, image: CanvasImageSource): Bit[] {
  const R = s.R,
    kind = s.pulls++ % 4;
  return [
    unhood(s),
    s.go(R.cord, { face: -R.pull * 0.9 }),
    {
      make: () => {
        s.coming = image;
        return {
          ...[byHand, byWeight, taken, lyingDown][kind](s),
          enough: [27, 31, 44, 27][kind],
        };
      },
    },
    ...behind(s, true).map((b) => ({ ...b, spare: true })),
  ];
}

/** The picture that goes up as the rope comes down. */
export function page(s: Shoot) {
  const S = s.screen,
    img = s.coming;
  s.coming = undefined;
  if (S.next) {
    S.slide = S.next;
    S.next = undefined;
  }
  S.fall = 0;
  S.next = img ? { kind: "shot", image: img } : { kind: "light" };
  S.roll = 0;
  s.count.on = false;
  return (r: number) => {
    S.roll = clamp(r, 0, 1);
  };
}

export function landed(s: Shoot) {
  const S = s.screen;
  if (S.next) S.slide = S.next;
  S.next = undefined;
  S.roll = 0;
  S.flap(0.7);
  S.push(2 * s.R.pull);
  s.say("sheet", 0.6, s.R.screen[0] + s.R.screen[2] / 2);
}

export function ropeClip(
  s: Shoot,
  keys: Key[],
  len: number,
  /** how far down the handle is, 0..1, and whether he has it */
  pull: (f: number) => number | null,
  o: Partial<Clip> & {
    roll?: (f: number) => number;
    y?: (f: number) => number;
    /** how far he has swung in under the rope, 0..1 */
    under?: (f: number) => number;
  } = {},
): Clip {
  const { R, rope } = s,
    d = R.pull,
    h = rope.home,
    D = PULL * R.u,
    set = page(s),
    c = s.act(keys, len, { flip: d < 0, ...o }),
    own = c.pose;
  let done = false,
    begun = false;
  return {
    ...c,
    pose: (f) => {
      const p = own(f),
        in_ = o.under ? (o.under(f) * 98 * R.u) / s.sc : 0;
      return { ...p, x: p.x - d * in_, y: p.y + (o.y ? o.y(f) : 0) };
    },
    hands: (f) => {
      const y = pull(f);
      if (y === null) return;
      const at: P = [h[0], h[1] - 8 * R.u + y * D],
        both = (o.under?.(f) ?? 0) > 0.6,
        near: P = [at[0], at[1]],
        far: P = [at[0], at[1] - 10 * R.u];
      return d > 0
        ? { l: near, r: both ? far : undefined }
        : { r: near, l: both ? far : undefined };
    },
    each: (f, tip, p) => {
      const y = pull(f);
      if (y === null) rope.let();
      else rope.to([h[0], h[1] + y * D]);
      if (y !== null) begun = true;
      const r = o.roll ? o.roll(f) : (y ?? (begun ? 1 : 0));
      if (!done) set(r);
      if (r >= 1 && !done) {
        done = true;
        landed(s);
      }
      o.each?.(f, tip, p);
    },
    stop: () => {
      rope.let();
      if (!done) landed(s);
      s.where = "cord";
      o.stop?.();
    },
  };
}

/** First time: by hand, two pulls. */
export function byHand(s: Shoot): Clip {
  const pull = (f: number) =>
    f < 5
      ? null
      : f < 8
        ? -0.12
        : f < 12
          ? mix(-0.12, 0.56, 1 - (1 - (f - 8) / 4) ** 2)
          : f < 15
            ? 0.5
            : f < 17
              ? 0.44
              : f < 22
                ? mix(0.44, 1.08, 1 - (1 - (f - 17) / 5) ** 2)
                : f < 25
                  ? 1
                  : null;
  return ropeClip(
    s,
    [
      [0, {}],
      [
        5,
        { h: 116, lean: -11, turn: -0.9, bottom: 0.92, top: 0.98, ra: 0.2 },
        "both",
      ],
      [8, { h: 122, lean: -8, bottom: 0.9, ra: 0.5 }, "in"],
      [12, { h: 84, lean: 8, bend: 6, bottom: 1.12, ra: 1.0 }, "both"],
      [15, { h: 92, lean: 3, bottom: 1.06, ra: 0.5 }, "both"],
      [17, { h: 106, lean: -6, bend: 0, bottom: 0.97, ra: 0.3 }, "in"],
      [
        22,
        { h: 60, lean: 3, bend: 7, bottom: 1.28, top: 1.08, ra: 1.1 },
        "hold",
      ],
      [25, {}, "out"],
      [
        29,
        { h: 110, lean: -2, bend: 0, bottom: 0.94, top: 1, la: 0.9, ra: 0.9 },
        "both",
      ],
      [34, { h: 100, lean: 0, bottom: 1, la: 0.35, ra: 0.35 }],
    ],
    34,
    pull,
    {
      hits: {
        5: () => s.say("rope", 0.5, s.R.rope),
        9: () => s.say("grunt", 0.4),
        18: () => s.say("rope", 0.7, s.R.rope),
        22: () => s.floor.push(4),
        25: () => {
          s.rope.twang(10);
          s.say("twang", 0.4, s.R.rope);
        },
      },
    },
  );
}

/** Second time: all his weight on it. */
export function byWeight(s: Shoot): Clip {
  const pull = (f: number) =>
      f < 9
        ? null
        : f < 16
          ? 0.03 + 0.03 * sin(f * 2.2)
          : f < 26
            ? mix(0.05, 1, ((f - 16) / 10) ** 2.2)
            : f < 29
              ? 1
              : null,
    high = (PULL * s.R.u) / s.sc;
  return ropeClip(
    s,
    [
      [0, {}],
      [
        3,
        {
          h: 58,
          lean: 5,
          turn: -0.9,
          bottom: 1.26,
          top: 1.08,
          la: -0.6,
          ra: -0.6,
        },
        "hold",
      ],
      [5, {}, "in"],
      [
        9,
        {
          h: 96,
          lean: 0,
          turn: -0.3,
          bottom: 1.02,
          top: 0.96,
          la: 1.45,
          ra: 1.45,
          lf: [5, -9],
          rf: [-5, -7],
        },
        "both",
      ],
      [
        12,
        { h: 84, rot: 0.13, lean: 2, bottom: 1.1, lf: [9, -12], rf: [2, -9] },
        "both",
      ],
      [
        16,
        { h: 88, rot: -0.09, lean: -2, lf: [-2, -8], rf: [-7, -11] },
        "both",
      ],
      [22, { h: 92, rot: 0.04, lf: [3, -6], rf: [-3, -6] }, "in"],
      [
        26,
        { h: 64, rot: 0, bottom: 1.24, top: 1.06, lf: [0, 0], rf: [0, 0] },
        "out",
      ],
      [29, { h: 52, bottom: 1.34, top: 1.1 }, "in"],
      [33, { h: 112, bottom: 0.93, top: 0.97, la: 0.7, ra: 0.7 }, "both"],
      [38, { h: 100, bottom: 1, top: 1, la: 0.35, ra: 0.35, turn: -0.9 }],
    ],
    38,
    pull,
    {
      under: (f) =>
        f < 5 ? 0 : f < 9 ? io((f - 5) / 4) : f < 29 ? 1 : 1 - io((f - 29) / 7),
      y: (f) =>
        f < 5
          ? 0
          : f < 9
            ? -high * (1 - (1 - (f - 5) / 4) ** 2)
            : f < 26
              ? -high * (1 - (pull(f) ?? 1))
              : 0,
      hits: {
        5: () => {
          s.say("boing1", 0.6);
          s.floor.push(-4);
        },
        9: () => {
          s.say("rope", 0.8, s.R.rope);
          s.rope.twang(7);
        },
        13: () => s.say("creak", 0.5, s.R.rope),
        26: () => s.floor.thud(0.9, s.R.rope),
        29: () => {
          s.rope.twang(-10);
          s.say("twang", 0.5, s.R.rope);
        },
      },
    },
  );
}

/** Third time: he gets it down, and it takes him back up with it. */
export function taken(s: Shoot): Clip {
  const pull = (f: number) =>
      f < 5
        ? null
        : f < 8
          ? -0.1
          : f < 13
            ? mix(-0.1, 1.04, 1 - (1 - (f - 8) / 5) ** 2)
            : f < 17
              ? 1
              : f < 22
                ? mix(1, -1.5, ((f - 17) / 5) ** 1.5)
                : f < 35
                  ? -1.5 +
                    0.12 * sin((f - 22) * 0.8) * Math.exp(-(f - 22) * 0.16)
                  : null,
    high = (PULL * s.R.u) / s.sc,
    top = (300 * s.R.u) / s.sc,
    // how long he is, hanging by his corners
    long = 156,
    lift = (f: number) => {
      if (f < 17) return 0;
      if (f < 35) return -max(0, top - (pull(f) ?? 0) * high - long);
      const drop = top + 1.5 * high - long;
      return f < 40 ? -drop * (1 - ((f - 35) / 5) ** 2) : 0;
    };
  return ropeClip(
    s,
    [
      [0, {}],
      [5, { h: 116, lean: -10, turn: -0.9, bottom: 0.92 }, "both"],
      [8, { h: 122, lean: -7, bottom: 0.9 }, "in"],
      [13, { h: 54, lean: 10, bend: 8, bottom: 1.3, top: 1.08 }, "hold"],
      [17, {}, "in"],
      [
        19,
        {
          h: 150,
          lean: 0,
          bend: 0,
          turn: -0.3,
          bottom: 0.72,
          top: 0.86,
          lf: [3, 8],
          rf: [-3, 10],
        },
        "out",
      ],
      [22, { h: 128, rot: 0.16, bottom: 0.9, lf: [10, 2], rf: [6, 6] }, "both"],
      [26, { h: 132, rot: -0.12, lf: [-8, 5], rf: [-10, 1] }, "both"],
      [30, { h: 130, rot: 0.05, turn: 0, lf: [0, 6], rf: [0, 4] }, "hold"],
      [35, {}, "in"],
      [
        40,
        {
          h: 150,
          rot: 0,
          bottom: 0.76,
          top: 0.9,
          la: 1.3,
          ra: 1.3,
          lf: [0, 6],
          rf: [0, 6],
        },
        "even",
      ],
      [
        42,
        {
          h: 46,
          bottom: 1.38,
          top: 1.16,
          la: 0.3,
          ra: 0.3,
          lf: [0, 0],
          rf: [0, 0],
        },
        "out",
      ],
      [48, { h: 112, bottom: 0.92, top: 0.96 }, "both"],
      [53, { h: 100, bottom: 1, top: 1, la: 0.35, ra: 0.35, turn: -0.5 }],
    ],
    53,
    pull,
    {
      roll: (f) => (f < 13 ? max(0, pull(f) ?? 0) : 1),
      under: (f) =>
        f < 13
          ? 0
          : f < 17
            ? io((f - 13) / 4)
            : f < 42
              ? 1
              : 1 - io((f - 42) / 9),
      y: lift,
      hits: {
        5: () => s.say("rope", 0.5, s.R.rope),
        9: () => s.say("rope", 0.8, s.R.rope),
        13: () => s.floor.push(5),
        17: () => {
          s.say("boing4", 0.8);
          s.floor.push(-6);
        },
        22: () => s.say("twang", 0.6, s.R.rope),
        35: () => s.say("flap", 0.4),
        41: () => s.floor.thud(1, s.R.rope),
      },
    },
  );
}

/** Fourth time: he takes hold and falls over backwards. That does it. */
export function lyingDown(s: Shoot): Clip {
  const d = s.R.pull,
    { R, rope, sc } = s,
    lie = (f: number) =>
      f < 7
        ? 0
        : f < 13
          ? ((f - 7) / 6) ** 1.7
          : f < 36
            ? 1
            : 1 - io((f - 36) / 8),
    set = page(s);
  let up = false,
    has = false;
  const c = s.act(
    [
      [0, {}],
      [
        5,
        {
          h: 118,
          lean: -9,
          turn: -0.9,
          la: 1.4,
          ll: 38,
          ra: 0.3,
          bottom: 0.92,
        },
        "hold",
      ],
      [7, {}, "in"],
      [
        13,
        {
          h: 104,
          lean: 0,
          turn: 0,
          la: 1.0,
          ll: 44,
          ra: 1.3,
          bottom: 1.08,
          top: 1.04,
          lf: [0, -4],
          rf: [0, 3],
        },
        "out",
      ],
      [15, { h: 96, bottom: 1.16, lf: [0, 3], rf: [0, -6] }, "both"],
      [18, { h: 101, bottom: 1.12, lf: [0, 0], rf: [0, 0], ra: 0.4 }, "hold"],
      [24, {}, "both"],
      [27, { la: 0.2, ll: 30 }, "hold"],
      [36, { ra: 0.9 }, "both"],
      [44, { h: 106, bottom: 0.96, top: 1, la: 0.8, ra: 0.8 }, "both"],
      [49, { h: 100, bottom: 1, la: 0.35, ra: 0.35, turn: -0.9 }],
    ],
    49,
    { flip: d < 0 },
  );
  const own = c.pose;
  return {
    ...c,
    // over he goes, to lie with his head toward the screen
    pose: (f) => {
      const p = own(f),
        k = lie(f),
        breath = k * 1.6 * sin(f * 0.3);
      return {
        ...p,
        rot: d * k * 1.5,
        x: p.x + d * k * 34,
        y: p.y - k * 13,
        h: p.h + breath,
      };
    },
    hands: (f) => {
      if (f < 4 || f >= 7) return;
      const at: P = [rope.home[0], rope.home[1] - 8 * R.u];
      return d > 0 ? { l: at } : { r: at };
    },
    each: (f, tip) => {
      has = f >= 5 && f < 25;
      if (has)
        rope.to(
          d > 0
            ? [tip.l[0], tip.l[1] + 8 * R.u]
            : [tip.r[0], tip.r[1] + 8 * R.u],
        );
      else rope.let();
      if (!up) set(clamp((rope.down / (PULL * R.u)) * 0.62));
      if (f >= 13 && !up) {
        up = true;
        set(1);
        landed(s);
      }
    },
    hits: {
      5: () => s.say("rope", 0.5, R.rope),
      7: () => s.say("sigh", 0.6),
      9: () => s.say("rope", 0.8, R.rope),
      13: () => s.floor.thud(0.9, s.x * sc + d * 60),
      25: () => {
        rope.twang(12);
        s.say("twang", 0.6, R.rope);
      },
      40: () => s.say("step", 0.4),
    },
    stop: () => {
      rope.let();
      if (!up) landed(s);
      s.where = "cord";
    },
  };
}

export function timing(s: Shoot): Bit[] {
  const R = s.R;
  return [
    unhood(s),
    {
      make: () => {
        const to = s.su(R.pile + 6 * R.u),
          c = s.hop(to, {
            height: 70,
            air: 12,
            size: 1,
            up: (s.film.heightAt(to * s.sc) * 0.68) / s.sc,
            flip: abs(to - s.x) > 120 ? sign(to - s.x) : 0,
            land: { ...SIT, turn: -0.4 },
          });
        const end = c.stop;
        return {
          ...c,
          stop: () => {
            end?.();
            s.where = "pile";
            for (let i = 0; i < 3; i++)
              s.film.add([to * s.sc + 60 + i * 40, R.floor - 150 * R.u]);
            s.say("pile", 0.8, R.pile);
            s.say("whump", 0.6, R.pile);
          },
        };
      },
    },
    { make: () => pick(s, true) },
  ];
}

/** Pulls a strip out of the heap, holds it up and times it. */
export function pick(s: Shoot, first = false): Clip {
  const u = s.R.u;
  return s.act(
    [
      [0, first ? {} : { ...TIME }],
      [
        5,
        {
          ...SIT,
          h: 60,
          lean: 20,
          bend: -6,
          turn: 0.7,
          la: 0.3,
          ll: 30,
          ra: -0.6,
          rl: 36,
        },
        "hold",
      ],
      [8, { ra: -0.2 }, "in"],
      [
        12,
        {
          h: 82,
          lean: 10,
          bend: -4,
          turn: -0.6,
          la: 1.7,
          ll: 52,
          ra: 0.5,
          rl: 29,
          bottom: 1.14,
        },
        "out",
      ],
      [16, { ...TIME }, "hold"],
      [22, {}, "both"],
      [25, { ra: 0.8, h: 75 }, "in"],
      [27, { ra: 0.3, h: 70 }, "out"],
      [32, { h: 72 }],
    ],
    32,
    {
      each: (f) => {
        s.strip =
          f >= 9 ? { len: clamp((f - 8) / 5) * 104 * u, from: "l" } : undefined;
        if (f >= 14) s.watch = { hand: 0, press: f === 26 || f === 27 ? 1 : 0 };
      },
      hits: {
        5: () => s.say("film", 0.5, s.R.pile),
        9: () => s.say("paper", 0.5),
        26: () => {
          s.say("watch", 0.8);
          s.tick = s.f;
        },
      },
    },
  );
}

/** Out of the top, with the film after him. Under a second. */
export function out(s: Shoot, gone: () => void): Clip {
  s.rise = 0;
  const R = s.R,
    X = s.x,
    Y = s.Y,
    y0 = s.shown.y,
    up = R.top / s.sc - 70,
    go = K(
      [
        [0, { ...REST, ...s.pure() }, "out"],
        [
          5,
          { ...REST, h: 46, bottom: 1.32, top: 1.15, la: -0.7, ra: -0.7 },
          "hold",
        ],
        [7, {}, "in"],
        [9, { h: 158, bottom: 0.68, top: 0.78, la: 1.1, ra: 1.1 }, "even"],
        [16, {}],
      ],
      REST,
    );
  s.hooded = false;
  s.strip = s.watch = undefined;
  s.rope.let();
  return {
    len: 17,
    // if the sheet caught him in the air, he comes down first
    pose: (f) => ({
      ...go(f),
      x: X,
      y: f < 9 ? mix(y0, Y, clamp(f / 3)) : mix(Y, up, (f - 9) / 6),
    }),
    each: (f) => {
      s.trailing = f >= 9 ? f - 8 : 0;
      if (f >= 11) {
        s.film.stretch = 1 + (f - 10) * 0.5;
        s.film.shift = [
          (X * s.sc - R.pile) * clamp((f - 10) / 5),
          -((f - 10) ** 2) * 14,
        ];
      }
    },
    hits: {
      0: () => s.snap(),
      // with the camera in front of them they stay down, the flour is on its way
      3: () => {
        if (!s.cam) s.wordsUp();
      },
      8: () => {
        s.floor.push(-9);
        s.say("boing4", 0.9);
      },
      10: () => s.film.count && s.say("film", 0.7, R.pile),
      15: gone,
    },
    hidden: (f) => f >= 16,
    stop: () => {
      s.hide = true;
    },
  };
}

/** The first picture: it drops on to the screen out of focus, and he turns the knob until it's sharp. */
export function dropIn(s: Shoot, image: CanvasImageSource): Bit[] {
  const S = s.screen;
  return [
    {
      make: () => {
        S.was = S.slide;
        S.slide = { kind: "shot", image, soft: 2 };
        S.fall = 1;
        S.next = undefined;
        s.count.on = false;
        s.say("unroll", 0.4, s.R.screen[0] + s.R.screen[2] / 2);
        return undefined;
      },
    },
    ...behind(s),
    { make: () => focus(s) },
  ];
}
export function focus(s: Shoot): Clip | undefined {
  const S = s.screen,
    cam = s.cam;
  if (!cam || s.where !== "hood") {
    if (S.slide.kind === "shot") S.slide.soft = 0;
    return;
  }
  const sharpen = (to: number) => () => {
    if (S.slide.kind === "shot") S.slide.soft = to;
    cam.focus = 1 - to / 2;
    S.flap(0.3);
    s.say("screw", 0.5, s.R.cam);
  };
  return s.act(
    [
      [0, { ...CRANK }],
      // lets go of the crank and looks: that's not right
      [4, { h: 100, lean: -14, bend: 3, la: 0.6, ll: 30 }, "hold"],
      [9, {}, "both"],
      [13, { h: 88, lean: -34, bend: 10, bottom: 1.07 }, "hold"],
      [15, {}, "both"],
      [17, { h: 84, lean: -36, rot: -0.05 }, "both"],
      [20, { h: 88, lean: -34, rot: 0 }, "hold"],
      [23, {}, "both"],
      [25, { h: 83, lean: -37, rot: -0.06 }, "both"],
      [28, { h: 90, lean: -32, rot: 0 }, "hold"],
      // a look, and back to work
      [36, {}, "both"],
      [40, { ...CRANK }],
    ],
    40,
    {
      hands: (f) => (f >= 12 && f <= 30 ? { l: s.cp.knob } : undefined),
      hits: { 4: () => s.say("creak", 0.3), 17: sharpen(1), 25: sharpen(0) },
      stop: () => {
        if (S.slide.kind === "shot") S.slide.soft = 0;
        cam.focus = 1;
      },
    },
  );
}

/** How far the camera rolls toward the screen when it follows the page. */
const TRACK = 150;
/** Which side of the camera he is working from, and how far from it he stands there. */
const side = (s: Shoot) => (s.x * s.sc < (s.cam?.x ?? s.R.cam) ? -1 : 1);
const reachOf = (s: Shoot, d: number) =>
  d < 0 ? s.R.front - s.R.cam : s.R.behind - s.R.cam;
const gripOf = (s: Shoot, d: number) =>
  d < 0
    ? { r: s.cp.on(-152, -52), l: s.cp.on(-150, -30) }
    : { l: s.cp.on(84, -86), r: s.cp.on(88, -50) };

/**
 * Following the page: the camera goes on a board with wheels and is walked toward the screen. He does it
 * from whichever side he's on: in front he pulls it after him, behind he pushes.
 */
export function follow(s: Shoot): Bit[] {
  return [
    unhood(s),
    {
      make: () =>
        s
          .go(side(s) < 0 ? s.R.front : s.R.behind, { face: -side(s) * 0.9 })
          .make(),
    },
    {
      make: (): Clip | undefined => {
        const cam = s.cam;
        if (!cam) return;
        const d = side(s);
        // he tips it and the board goes under
        return s.act(
          [
            [0, {}],
            [
              3,
              {
                h: 92,
                lean: -d * 20,
                bend: -d * 5,
                turn: -d * 0.9,
                la: 0.3,
                ra: 0.3,
              },
              "both",
            ],
            [6, { h: 104, lean: -d * 6, bend: d * 4, bottom: 0.96 }, "hold"],
            [9, {}, "both"],
            [12, { h: 96, lean: -d * 16, bend: -d * 4, bottom: 1.03 }],
          ],
          12,
          {
            hands: (f) => (f >= 2 ? gripOf(s, d) : undefined),
            each: (f) => {
              cam.tilt =
                -d *
                (f < 3
                  ? 0
                  : f < 9
                    ? 0.09 * io((f - 3) / 3)
                    : 0.09 * (1 - io((f - 9) / 3)));
              cam.dolly = f >= 6;
            },
            hits: {
              3: () => s.say("grunt", 0.5, s.R.cam),
              6: () => s.say("board", 0.7, s.R.cam),
              11: () => s.say("clank", 0.4, s.R.cam),
            },
            stop: () => {
              cam.dolly = true;
              cam.tilt = 0;
              s.where = "dolly";
            },
          },
        );
      },
    },
    { make: () => wheel(s, -1) },
  ];
}
/** Walks the camera along: toward the screen, or back. He stops when it does. */
export function wheel(s: Shoot, way: -1 | 1, over = 70): Clip | undefined {
  const cam = s.cam,
    R = s.R;
  if (!cam) return;
  const d = side(s),
    from = cam.x,
    to = way < 0 ? R.cam - TRACK * R.u : R.cam,
    gap = reachOf(s, d),
    D = abs(to - from) / s.sc,
    Y = s.Y,
    // leaning into it when he pushes, away from it when he pulls
    pushing = d === -way;
  if (D < 2) return;
  return {
    len: over,
    pose: (f) => {
      const t = io(clamp(f / (over - 6))),
        [lf, rf, ph] = feet(D * t, 20, 11, way),
        going = clamp(t * 6) * clamp((1 - t) * 6);
      return {
        ...REST,
        h: 95 - 4 * cos(4 * PI * (ph - 0.06)) * going,
        lean: -d * (pushing ? 24 : 12) + (pushing ? 0 : way * 10 * going),
        bend: -d * (pushing ? 6 : -3),
        turn: -d * 0.9,
        lf,
        rf,
        la: 0.3,
        ra: 0.3,
        rot: 0.03 * sin(2 * PI * ph) * going,
        x: (mix(from, to, t) + gap) / s.sc,
        y: Y,
      };
    },
    hands: () => gripOf(s, d),
    each: (f) => {
      cam.x = mix(from, to, io(clamp(f / (over - 6))));
      cam.tilt = way * 0.02 * sin(clamp(f / 8) * PI);
    },
    hits: {
      2: () => s.say("wheels", 0.6, from),
      [Math.round(over / 2)]: () => s.say("wheels", 0.5, to),
      [over - 6]: () => s.say("knock", 0.3, to),
    },
    stop: () => {
      cam.x = to;
      cam.tilt = 0;
      s.x = (to + gap) / s.sc;
    },
  };
}
/** Before anything else is done with the camera, it goes back to where it stood. */
export function wheelHome(s: Shoot): Clip | undefined {
  if (!s.cam || abs(s.cam.x - s.R.cam) < 2) return;
  const c = wheel(s, 1, 16);
  return c && { ...c, stop: () => (c.stop!(), void (s.where = "front")) };
}

/**
 * The mouse is on something, so he goes and puts his own corner on it: a stroke for the mouse, a slap for a click.
 * What's too high to reach he jumps for.
 */
export function touch(
  s: Shoot,
  { at, x, y }: Extract<Step, { at: "hover" | "click" }>,
): Bit[] {
  const S = s.screen,
    R = s.R,
    hard = at === "click",
    // the picture has a hem round it
    spot = (): P => S.at(0.04 + 0.92 * x, S.length * (0.04 + 0.92 * y)),
    // with his nearer corner, so that he doesn't stand in front of it
    d = x > 0.5 ? 1 : -1,
    foot = spot()[0] - d * 46 * R.u;
  return [
    unhood(s),
    s.go(foot, { face: d * 0.5 }),
    {
      make: (): Clip | undefined => {
        if (!S.there) return;
        const Y = s.Y,
          X = s.x,
          up = max(0, R.floor - spot()[1] - 196 * R.u) / s.sc,
          air = up > 4 ? round(8 + up / 14) : 6,
          down = 5,
          on = down + round(air * 0.42),
          off = on + (hard ? 3 : 6),
          land = down + air + (hard ? 0 : 3),
          stretch = K([
            [0, { ...REST, turn: d * 0.5 }],
            [
              down,
              {
                h: up > 4 ? 64 : 88,
                bottom: 1.14,
                la: 0.8,
                ra: 0.8,
                lean: -d * 6,
              },
              "out",
            ],
            [
              on,
              { h: 122, bottom: 0.86, top: 0.92, lean: d * 9, turn: d * 0.8 },
            ],
            [off, { h: 114, bottom: 0.9, lean: d * 4 }, "both"],
            [
              land,
              { h: up > 4 ? 66 : 92, bottom: 1.16, la: 0.7, ra: 0.7, lean: 0 },
              "in",
            ],
            [land + 5, { h: 104, bottom: 0.97, la: 0.3, ra: 0.3 }, "out"],
            [land + 9, { ...REST, turn: d * 0.5 }],
          ]);
        return {
          len: land + 9,
          enough: land + 2,
          pose: (f) => {
            const t = clamp((f - down) / (land - down));
            return {
              ...stretch(f),
              x: X,
              y:
                Y -
                up * (f > down && f < land ? 1 - (2 * t - 1) ** 2 : 0) ** 0.7,
            };
          },
          hands: (f) => {
            if (f < on - 1 || f > off) return;
            const p = spot(),
              // the mouse goes across it, a click stays where it is
              q: P = hard
                ? p
                : [p[0] + ((f - on) / 6 - 0.5) * 34 * R.u * d, p[1]];
            return d > 0 ? { r: q } : { l: q };
          },
          hits: {
            [down]: () => up > 4 && s.say("boing2", 0.5),
            [on]: () => {
              S.flap(hard ? 1 : 0.35);
              S.push(d * (hard ? 1.6 : 0.4));
              s.say(hard ? "whump" : "paper", hard ? 0.6 : 0.4, spot()[0]);
              if (hard) s.puff(spot()[0], 46, spot()[1], 9);
            },
            [land]: () => up > 4 && s.floor.thud(0.5, X * s.sc),
          },
          stop: () => {
            s.where = "screen";
          },
        };
      },
    },
  ];
}
