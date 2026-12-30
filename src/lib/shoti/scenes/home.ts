/** Scene 4. He carries a loaf home and eats both ends on the way. */
import { inbetween, pace, type Key } from "../../sack/act";
import { brush, drawPuff, REST, type P, type Pose } from "../../sack/draw";
import { PAL } from "../../sack/kit";
import { act, breathe, crown, drawHim, poseAt } from "../actor";
import { INK, loaf as paintLoaf, type Ctx } from "../shapes";
import {
  GROUND,
  Track,
  twos,
  type Cue,
  type Line,
  type Scene,
  type View,
} from "../stage";

const FRAMES = 200;
export const HOME: P = [60, GROUND];
export const PILE: [x: number, y: number, tilt: number][] = [
  [-250, 206, -3],
  [-60, 208, 4],
  [-150, 124, -2],
];
export const LOAF_SIZE = [380, 144];
/** where the loaf rides: over his head, on both hands */
export const CARRY: P = [HOME[0], GROUND - 284];
export const CARRY_BOX = [CARRY[0], CARRY[1], 460, 320];

const LANDS = [9, 14, 19],
  CATCH = 32,
  LOOKS = [38, 42],
  TUCK = 45,
  WALK = 52,
  STOP = 100,
  BACK = 103,
  CRUNCH = 113,
  WALK_ON = 124,
  STOP_AGAIN = 140,
  BACK_AGAIN = 143,
  CRUNCH_AGAIN = 154,
  GULP = 169;
/** a step lands every so many frames, and carries him this far */
const STEP = 8,
  STRIDE = 13,
  REACHES = STRIDE * 2 * 2.4;
/** how far he gets across the screen; the rest of the walk slides the pile away behind him */
const FIRST_LEG = 110,
  FAR = 160,
  BEHIND = [6 * REACHES - FIRST_LEG, 8 * REACHES - FAR];
const STEPS = [0, 1, 2, 3, 4, 5].map((i) => WALK + 4 + i * STEP),
  MORE_STEPS = [0, 1].map((i) => WALK_ON + 4 + i * STEP);
/** an end is tipped down to his mouth and pulled in */
const TIP = 28,
  REACH = 71;
/** crumbs: where each one comes to rest */
export const CRUMBS: P[] = [
  [190, GROUND - 6],
  [226, GROUND - 10],
  [258, GROUND - 5],
  [290, GROUND - 9],
  [322, GROUND - 6],
  [66, GROUND - 6],
  [98, GROUND - 10],
  [126, GROUND - 5],
  [150, GROUND - 9],
  [176, GROUND - 7],
];

export const cues: Cue[] = [
  ...LANDS.map((f, i) => ({
    f,
    type: "loaf",
    v: 0.8 + i * 0.1,
    x: PILE[i][0] / 450,
  })),
  { f: 24, type: "steam", n: 40, v: 0.5, x: -0.45 },
  { f: CATCH, type: "grab", v: 0.9, x: 0.2 },
  ...LOOKS.map((f, i) => ({ f, type: "look", v: 0.6, x: 0.2 + i * 0.05 })),
  ...STEPS.map((f, i) => ({ f, type: "step", v: 0.6, x: 0.15 + i * 0.04 })),
  { f: BACK, type: "look", v: 0.7, x: 0.5 },
  { f: CRUNCH, type: "crunch", v: 1, x: 0.6 },
  ...MORE_STEPS.map((f, i) => ({
    f,
    type: "step",
    v: 0.6,
    x: 0.42 + i * 0.05,
  })),
  { f: BACK_AGAIN, type: "look", v: 0.7, x: 0.65 },
  { f: CRUNCH_AGAIN, type: "crunch", v: 1, x: 0.55 },
  { f: GULP, type: "gulp", v: 1, x: 0.65 },
];

/** both arms up under the loaf */
const HUG = { la: 1.3, ra: 1.3, ll: 34, rl: 34 };
const waiting: Key[] = [
  [
    0,
    { h: 104, lean: -12, bend: -4, la: -0.4, lc: 1.2, ra: 0.5, turn: -0.7 },
    "hold",
  ],
  ...LANDS.flatMap((f): Key[] => [
    [f - 1, {}, "hold"],
    [f, { h: 86, bottom: 1.12, la: 0.9, ra: 0.9 }, "out"],
    [f + 3, { h: 103, bottom: 1, la: 0.3, ra: 0.3 }],
  ]),
  [24, { h: 108, lean: 2, bend: 2, turn: 0, la: 0.5, ra: 0.5 }],
  [29, { h: 112, lean: 0, la: 1.35, ra: 1.35, ll: 34, rl: 34 }],
  [CATCH - 1, {}, "hold"],
  [CATCH, { h: 64, bottom: 1.28, top: 1.1, la: 1.1, ra: 1.1 }, "out"],
  [CATCH + 4, { h: 98, bottom: 1, top: 1, la: 1.3, ra: 1.3 }],
  [LOOKS[0], { h: 100, lean: -15, turn: -0.9, rot: -0.04 }, "out"],
  [LOOKS[0] + 2, { lean: -13 }],
  [LOOKS[1], { lean: 13, turn: 0.9, rot: 0.04 }, "out"],
  [LOOKS[1] + 2, { lean: 11 }],
  [TUCK, { lean: 4, rot: 0, turn: 0.4 }],
  [TUCK + 5, { h: 96, lean: 6, ...HUG }],
  [WALK, { h: 100 }],
];
const eating = (
  stop: number,
  back: number,
  bite: number,
  dir: 1 | -1,
): Key[] => [
  [stop, { ...REST, ...HUG, h: 98, turn: 0.4, lean: 2 }],
  [back, { h: 104, lean: -16, turn: -0.9, rot: -0.04 }, "out"],
  [back + 3, { lean: -14 }],
  [
    bite - 5,
    {
      h: 100,
      lean: -dir * 4,
      turn: dir * 0.6,
      rot: 0,
      la: dir > 0 ? 1.45 : 0.9,
      ra: dir > 0 ? 0.9 : 1.45,
    },
  ],
  [bite - 1, { h: 88, lean: -dir * 12, top: 1.26, bottom: 1.08 }, "even"],
  [
    bite,
    { h: 126, lean: dir * 22, bend: dir * 6, top: 0.84, bottom: 0.9 },
    "out",
  ],
  [bite + 2, { h: 100, lean: dir * 10, bend: 0, bottom: 1 }],
  [bite + 4, { h: 90, top: 1.1, lean: dir * 6 }],
  [bite + 6, { h: 100, top: 0.94 }],
  [bite + 8, { h: 91, top: 1.08, lean: dir * 3, ...HUG }],
  [bite + 10, { h: 100, top: 1, lean: 2, turn: 0.4 }],
];
const ending: Key[] = [
  ...eating(STOP_AGAIN, BACK_AGAIN, CRUNCH_AGAIN, -1),
  [GULP - 3, { h: 122, top: 0.72, bottom: 0.92, lean: 0 }, "in"],
  [GULP + 2, { h: 84, top: 1.05, bottom: 1.32 }, "out"],
  [GULP + 6, { h: 105, bottom: 0.97 }],
  // nothing happened: eyes front, rocking a little
  [GULP + 11, { h: 101, bottom: 1, lean: -5, bend: -3, turn: -0.25, rot: 0 }],
  [GULP + 17, { h: 99, lean: 4, bend: 2, rot: 0.02 }],
  [GULP + 24, { h: 101, lean: -3, bend: -2, turn: 0.15, rot: 0 }],
];

function make(view: View) {
  const sack = new Track()
    .to(WALK, STOP, { x: FIRST_LEG })
    .to(WALK_ON, STOP_AGAIN, { x: FAR });
  const start = inbetween(waiting, REST),
    first = inbetween(eating(STOP, BACK, CRUNCH, 1)),
    last = inbetween(ending);
  // the loaf is heavy: he sinks on every step and leans into it
  const walk = (f: number, from: number): Pose => {
    const p = pace(f - from, STEP * 2, STRIDE, 1),
      sink = Math.cos(((f - from) / STEP) * Math.PI * 2);
    return {
      ...p,
      ...HUG,
      h: p.h - 3 - 4 * sink,
      bottom: 1.04 + 0.05 * sink,
      lean: p.lean * 0.8,
      turn: 0.45,
    };
  };
  const him = act(
    (f) =>
      f < WALK
        ? start(f)
        : f < STOP
          ? walk(f, WALK)
          : f < WALK_ON
            ? first(f)
            : f < STOP_AGAIN
              ? walk(f, WALK_ON)
              : last(f),
    FRAMES,
    sack,
  );
  const pose = (f: number) => poseAt(him, f);
  const pile = (i: number) =>
    new Track({ y: -(view.h + 260), rotation: [-50, 60, -40][i] })
      .to(2 + i * 5, 22 + i * 5, { y: 0 }, "bounce.out")
      .to(2 + i * 5, 22 + i * 5, { rotation: 0 }, "power2.out")
      .to(WALK, STOP, { x: -BEHIND[0] })
      .to(WALK_ON, STOP_AGAIN, { x: -BEHIND[1] });
  const steam = new Track()
    .to(WALK, STOP, { x: -BEHIND[0] })
    .to(WALK_ON, STOP_AGAIN, { x: -BEHIND[1] });
  const over = (f: number) =>
    crown(HOME, undefined, pose(f), f)[1] - 44 - CARRY[1];
  const carried = new Track({ y: -(view.h + 300) })
    .to(24, CATCH, { y: over(CATCH - 1) }, "power2.in")
    .to(CATCH, CATCH + 1, { y: over(CATCH) })
    .to(CATCH + 1, CATCH + 5, { y: 0 }, "power2.out")
    .to(WALK, STOP, { x: FIRST_LEG });
  const bitten = (bite: number, at: number, dir: 1 | -1) =>
    carried
      .to(
        bite - 8,
        bite - 2,
        { rotation: dir * TIP, x: at - dir * REACH, y: -50 },
        "power2.out",
      )
      .to(bite - 1, bite, { x: at - dir * (REACH + 16) }, "power2.in")
      .to(bite + 2, bite + 9, { rotation: 0, x: at, y: 0 }, "power2.inOut");
  bitten(CRUNCH, FIRST_LEG, 1).to(WALK_ON, STOP_AGAIN, { x: FAR });
  bitten(CRUNCH_AGAIN, FAR, -1);
  const mouths: P[] = [
    [HOME[0] + FIRST_LEG + 76, GROUND - 262],
    [HOME[0] + FAR - 76, GROUND - 262],
  ];
  const crumb = (i: number) => {
    const bite = i < 5 ? CRUNCH : CRUNCH_AGAIN,
      from = mouths[i < 5 ? 0 : 1],
      to = CRUMBS[i],
      air = 9 + (i % 3) * 2;
    const t = new Track({
      x: from[0] - to[0],
      y: from[1] - to[1],
      opacity: 0,
      rotation: -200 - i * 40,
    })
      .cut(bite, { opacity: 1 })
      .to(bite, bite + air, { x: 0, rotation: 0 })
      .to(
        bite,
        bite + 3,
        { y: from[1] - to[1] - 30 - (i % 2) * 18 },
        "power2.out",
      )
      .to(bite + 3, bite + air, { y: 0 }, "power2.in");
    // the first crumbs are left behind with the pile
    if (i < 5) t.to(WALK_ON, STOP_AGAIN, { x: BEHIND[0] - BEHIND[1] });
    return t;
  };

  const drawLoaf = (x: Ctx, f: number) => {
    x.translate(CARRY[0] - 190, CARRY[1] - 72);
    x.scale(0.76, 0.76);
    paintLoaf(x, f >= CRUNCH, f >= CRUNCH_AGAIN);
  };
  const drawSack = (x: Ctx, f: number) => {
    const at = Math.min(f, FRAMES);
    drawHim(x, HOME, f >= FRAMES ? breathe(pose(at), f) : pose(at), {
      n: f,
      speed: him.speed[at],
      lines: false,
    });
  };
  const drawFx = (x: Ctx, f: number) => {
    let any = false;
    LANDS.forEach((l, i) => {
      if (f < l || f >= l + 10) return;
      any = true;
      drawPuff(x, PILE[i][0], PILE[i][1] + 40, 46, (f - l) / 10, f, i, PAL, {
        spread: 1.8,
      });
    });
    // a bite: short strokes flying out from it
    [CRUNCH, CRUNCH_AGAIN].forEach((c, k) => {
      const age = f - c;
      if (age < 0 || age > 3) return;
      any = true;
      x.fillStyle = INK;
      const [mx, my] = mouths[k];
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * (0.08 + (0.84 * i) / 6),
          r0 = 34 + age * 16,
          r1 = r0 + 26 - age * 4;
        brush(
          x,
          [
            [mx + Math.cos(a) * r0, my + 20 + Math.sin(a) * r0],
            [mx + Math.cos(a) * r1, my + 20 + Math.sin(a) * r1],
          ],
          6,
          i + c,
          { from: 0.9, to: 0.3 },
        );
      }
    });
    return any;
  };

  return {
    tracks: [
      [".loaf", pile],
      [".steams", steam],
      [".shoti", carried],
      [".sack", sack],
      [".crumb", crumb],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) =>
      f === CRUNCH || f === CRUNCH_AGAIN || f === CATCH ? f : twos(f),
    draw: { loaf: drawLoaf, sack: drawSack, fx: drawFx },
    rides: { sack, loaf: carried },
    leave: [HOME[0] + FAR, GROUND - 100] as [number, number],
    more: (line: Line, part: HTMLElement) =>
      part.querySelectorAll(".steam").forEach((el, i) => {
        line.fromTo(
          el,
          // a little past the end, or the round cap leaves a dot behind
          { strokeDashoffset: 1.1, opacity: 0 },
          {
            strokeDashoffset: 0,
            opacity: 1,
            duration: 1.2,
            ease: "power1.inOut",
          },
          1 + i * 0.18,
        );
        line.to(
          el,
          {
            strokeDashoffset: -1.1,
            duration: 1.3,
            ease: "power1.in",
            repeat: -1,
            repeatDelay: 0.5,
            yoyo: true,
          },
          2.6 + i * 0.3,
        );
      }),
  };
}

export const home: Scene = {
  name: "home",
  frames: FRAMES,
  caption: 60,
  cues,
  fit: { w: 460, h: 440, most: 1.7 },
  make,
};
