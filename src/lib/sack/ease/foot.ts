import { inbetween, mixPose } from "../act";
import { REST } from "../draw";
import { clamp, io } from "../kit";
import { block, ink, wheel } from "./props";
import { runPose, strides } from "./runner";
import { film, shotAt, type Plan, type Puff } from "./stage";
import { ends, track, type Build } from "./tools";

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
    tail = runsOut
      ? clamp(ceil((stage.w + 110 - T.x2) / (v1 * T.span)), 2, 14) + 6
      : 20;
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
      const p = runsOut ? 1 + (k - n) * v1 : 1;
      return T.path(p)[0] > stage.w + 100 ? null : p;
    },
    pose: () => REST,
  };
  const shots = Array.from({ length: lead + n + tail + 1 }, (_, F) =>
      shotAt(plan, F),
    ),
    stride = strides(shots, reach);
  // up on his toes twice, then down into the start
  const ready = inbetween([
    [0, { ...REST, turn: 0.3 }],
    [4, { h: 86, bottom: 1.12, la: -0.3, ra: -0.3 }, "out"],
    [7, { h: 110, bottom: 0.92, la: 0.7, ra: 0.7 }],
    [10, { h: 88, bottom: 1.1, la: -0.2, ra: -0.2 }, "out"],
    [13, { h: 106, bottom: 0.95, la: 0.5, ra: 0.5 }],
    [16, { h: 94, lean: 6, la: 0, ra: 0 }],
  ]);
  const rest = inbetween([
    [0, { ...REST, turn: 0.3 }],
    [4, { h: 90, bottom: 1.08, lean: -4, la: 0.1, ra: 0.1 }, "out"],
    [9, { h: 104, lean: 1, bottom: 0.97, la: 0.6, ra: 0.6 }],
    [14, { h: 99, lean: 0, turn: 0.15 }],
    [20, { ...REST, turn: 0 }],
  ]);
  plan.pose = (s) => {
    const run = runPose(s, reach, stride[s.F]);
    if (s.k < 0 && !runsIn) return mixPose(ready(s.F), run, io((s.k + 3) / 3));
    if (s.k > n && !runsOut)
      return mixPose(run, rest(s.k - n), io((s.k - n) / 5));
    return run;
  };
  // dust where the heels go in
  const puffs: Puff[] = [];
  for (let k = 1; k <= n; k++) {
    const s = shots[lead + k],
      a = s.a * reach,
      v = s.v * reach;
    if (-a * sign(v) > 1.2 && abs(v) > 5 && k % 3 === 0)
      puffs.push({
        f: lead + k,
        x: T.path(s.p)[0] + 44 * sign(v),
        y: stage.ground + 2,
        s: 26 + min(34, abs(v) * 1.3),
        len: 10,
        up: 0.5,
        spread: 1,
      });
  }
  plan.puffs = puffs;
  plan.cues = [
    ...(runsIn ? [] : [{ f: lead - 9, name: "step" as const, v: 0.5 }]),
    ...puffs.slice(0, 1).map((q) => ({ f: q.f, name: "skid" as const })),
    ...(runsOut ? [] : [{ f: lead + n + 4, name: "tap" as const, v: 0.5 }]),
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
