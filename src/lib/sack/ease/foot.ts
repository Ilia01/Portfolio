import { inbetween, mixPose } from "../act";
import { REST } from "../draw";
import { clamp, io } from "../kit";
import { block, ink, wheel } from "./props";
import { runPose, scramble, scrambling, strides, sways } from "./runner";
import { film, shotAt, type Plan, type Puff } from "./stage";
import { ends, GONE, peek, PEEK, track, type Build } from "./tools";

const { abs, ceil, max, min, sign, sin } = Math;

/** back, and any curve without a name: nothing but himself, so he runs it. */
export const onFoot: Build = (stage, ease, n) => {
  const T = track(stage, ease, n),
    reach = T.span / stage.sc,
    [v0, v1] = ends(ease, n),
    // an easing that is already moving at the start has him run in, and one still moving at the end, run out
    runsIn = !stage.fixed && v0 * reach > 6,
    runsOut = !stage.fixed && v1 * reach > 6,
    lead = runsIn ? clamp(ceil((T.x1 + 110) / (v0 * T.span)), 2, 14) : 16,
    out = runsOut
      ? clamp(ceil((stage.w + 110 - T.x2) / (v1 * T.span)), 1, 14)
      : 0,
    tail = runsOut ? out + GONE + PEEK : 24;
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    path: T.path,
    back: T.back,
    along: (k) => {
      if (k < 0) return runsIn ? k * v0 : 0;
      if (!runsOut) return 1;
      const i = k - n;
      if (i <= out) return 1 + i * v1;
      if (i < out + GONE) return null;
      return T.back([peek(stage, i - out - GONE).x, 0]);
    },
    pose: () => REST,
  };
  const shots = Array.from({ length: lead + n + tail + 1 }, (_, F) =>
      shotAt(plan, F),
    ),
    stride = strides(shots, reach),
    sway = sways(shots, reach);
  // up on his toes twice, then down into the start
  const ready = inbetween([
    [0, { ...REST, turn: 0.3 }],
    [4, { h: 86, bottom: 1.12, la: -0.3, ra: -0.3 }, "out"],
    [7, { h: 110, bottom: 0.92, la: 0.7, ra: 0.7 }],
    [10, { h: 88, bottom: 1.1, la: -0.2, ra: -0.2 }, "out"],
    [13, { h: 106, bottom: 0.95, la: 0.5, ra: 0.5 }],
    [16, { h: 94, lean: 6, la: 0, ra: 0 }],
  ]);
  const rest = inbetween(
    stage.place === "first"
      ? [
          // first home: one small hop about it
          [0, { ...REST, turn: 0.3 }],
          [4, { h: 76, bottom: 1.2, la: -0.4, ra: -0.4 }, "in"],
          [
            7,
            {
              h: 122,
              bottom: 0.84,
              la: 1.25,
              ra: 1.25,
              lf: [0, 4],
              rf: [0, 4],
            },
            "out",
          ],
          [11, { h: 104, lf: [0, -3], rf: [0, -5] }, "in"],
          [
            14,
            { h: 70, bottom: 1.24, la: 0.3, ra: 0.3, lf: [0, 0], rf: [0, 0] },
            "out",
          ],
          [18, { h: 106, bottom: 0.96, la: 0.9, ra: 0.9 }],
          [24, { ...REST, turn: 0 }],
        ]
      : stage.place === "last"
        ? [
            // last: looks along at the others, and lets the air out
            [0, { ...REST, turn: 0.3 }],
            [5, { h: 98, turn: -0.45, lean: -4 }],
            [11, {}],
            [
              16,
              {
                h: 76,
                bottom: 1.2,
                top: 0.94,
                lean: 7,
                bend: -6,
                la: -0.9,
                ra: -0.9,
                turn: 0.1,
              },
              "out",
            ],
            [24, { h: 79 }],
          ]
        : [
            [0, { ...REST, turn: 0.3 }],
            [9, { h: 99, lean: 0, turn: 0.15 }],
            [16, { ...REST, turn: 0 }],
            [24, {}],
          ],
  );
  const hop = (i: number) =>
    stage.place === "first" && i > 4 && i < 14
      ? 30 * stage.sc * Math.sin((Math.PI * (i - 4)) / 10)
      : 0;
  plan.rise = (s) => hop(s.k - n);
  plan.pose = (s) => {
    const i = s.k - n;
    if (runsOut && i >= out + GONE) return peek(stage, i - out - GONE).pose;
    const run = runPose(s, reach, stride[s.F], sway[s.F]);
    if (s.k < 0 && !runsIn) return mixPose(ready(s.F), run, io((s.k + 3) / 3));
    // the settling is the cloth's own, until he is still
    if (i > 5 && !runsOut) return mixPose(run, rest(i - 5), io((i - 5) / 4));
    return run;
  };
  // the cloth that flies when he stops is thrown, not stretched
  plan.grip = (p) => ({ ll: min(p.ll, 31), rl: min(p.rl, 31) });
  plan.props = (x, s, him, _n, over) => {
    if (him && over)
      scramble(x, him, stage.sc, s.F, scrambling(s, reach), sign(s.v));
  };
  // dust where the heels go in
  const puffs: Puff[] = [];
  let skids = 0;
  for (let k = 1; k <= n; k++) {
    const s = shots[lead + k],
      a = s.a * reach,
      v = s.v * reach;
    if (-a * sign(v) > 1 && abs(v) > 4 && k - skids > 2) {
      skids = k;
      puffs.push({
        f: lead + k,
        x: T.path(s.p)[0] + 50 * sign(v) * stage.sc * 0.6,
        y: stage.ground + 2,
        s: (22 + min(30, abs(v) * 1.2)) * stage.sc * 0.62,
        len: 10,
        up: 0.5,
        spread: 1,
      });
    }
  }
  plan.puffs = puffs;
  const dash = shots.find((s) => s.k >= 0 && scrambling(s, reach) > 0.5);
  plan.cues = [
    ...(runsIn ? [] : [{ f: lead - 9, name: "step" as const, v: 0.5 }]),
    ...(dash ? [{ f: dash.F, name: "scrabble" as const, v: 0.8 }] : []),
    ...puffs.slice(0, 1).map((q) => ({ f: q.f, name: "skid" as const })),
    ...(runsOut
      ? [{ f: lead + n + out + GONE + 2, name: "shrug" as const, v: 0.5 }]
      : stage.place === "first"
        ? [
            { f: lead + n + 9, name: "boing1" as const, v: 0.5 },
            { f: lead + n + 19, name: "land" as const, v: 0.5 },
          ]
        : stage.place === "last"
          ? [{ f: lead + n + 20, name: "sigh" as const, v: 0.7 }]
          : [{ f: lead + n + 4, name: "step" as const, v: 0.4 }]),
  ];
  return film(plan);
};

/** none: carried past on a belt, at the same speed the whole way. */
export const belt: Build = (stage, ease, n) => {
  const u = stage.sc,
    top = stage.ground - 30 * u,
    x1 = stage.xl,
    span = stage.xr - stage.xl,
    per = span / n,
    lead = clamp(ceil((x1 + 100) / per), 4, 40),
    tail = clamp(ceil((stage.w + 100 - stage.xr) / per), 4, 40),
    all = lead + n + tail;
  const bored = inbetween([
    [0, { ...REST, h: 97, la: -0.8, ra: -0.8, lean: -3, bend: 2, turn: 0.35 }],
    [0.34, {}],
    // looks at us
    [0.42, { turn: -0.05, lean: 0, h: 100 }],
    [0.58, {}],
    // and sighs
    [0.64, { h: 105, top: 1.06, la: -0.5, ra: -0.5 }, "in"],
    [0.74, { h: 91, top: 0.97, bottom: 1.07, la: -0.95, ra: -0.95, lean: -5 }],
    [0.86, { h: 97, bottom: 1, turn: 0.35, lean: -3 }],
    [1, {}],
  ]);
  return film({
    stage,
    ease,
    n,
    lead,
    tail,
    path: (p) => [x1 + span * p, top],
    back: (at) => (at[0] - x1) / span,
    along: (k) => k / n,
    carried: true,
    behind: true,
    pose: (s) => {
      const t = s.F / all,
        tap = t > 0.08 && t < 0.3 ? max(0, sin(s.F * 0.8)) * 5 : 0;
      return { ...bored(t), rf: [3, -tap] };
    },
    set: () => {},
    props: (x, s, _him, _n, over) => {
      if (over) return;
      const g = stage.ground,
        thick = 17 * u,
        shift = ((((s.k * per) % 96) + 96) % 96) - 96;
      block(
        x,
        [
          [-30, top],
          [stage.w + 30, top],
          [stage.w + 30, top + thick],
          [-30, top + thick],
        ],
        61,
        { w: 4.5, by: 6 },
      );
      // the joins in the belt travel with it
      for (let X = shift; X < stage.w + 40; X += 96)
        ink(
          x,
          [
            [X, top + 4],
            [X - 8, top + thick - 4],
          ],
          3,
          7,
          { from: 0.7, to: 0.5 },
        );
      for (let X = 90; X < stage.w; X += stage.tall ? 240 : 284) {
        ink(
          x,
          [
            [X - 18, g + 3],
            [X, top + thick + 4],
            [X + 18, g + 3],
          ],
          4,
          X + 2,
          { from: 0.8, to: 0.8 },
        );
        wheel(x, X, top + thick + 3, 8 * u, (s.k * per) / (8 * u), X);
      }
      ink(
        x,
        [
          [-20, g + 4],
          [stage.w / 2, g + 5],
          [stage.w + 20, g + 4],
        ],
        4.5,
        5,
        { from: 1, to: 1, drift: 2 },
      );
    },
    cues: [
      { f: 0, name: "belt", v: 0.6 },
      { f: lead + Math.round(n * 0.66), name: "sigh", v: 0.6 },
    ],
  });
};
