/** Scene 4. He carries the loaves home past the sign, and the ends do not make it. */
import { inbetween, pace, type Key } from "../../sack/act";
import type { P, Pose } from "../../sack/draw";
import { act, drawHim, drawStack, poseAt, spot, then } from "../actor";
import { drawDust, drawFall, drawSpecks } from "../dust";
import { stamp } from "../pictures";
import {
  BOWL,
  dustedLetters,
  LETTER_TOP,
  LETTERS,
  ovenNode,
  turnedBowl,
} from "../set";
import type { Ctx } from "../shapes";
import {
  Camera,
  frame,
  GROUND,
  keyed,
  Track,
  twos,
  type Box,
  type Cue,
  type Line,
  type Node,
  type Scene,
  type View,
} from "../stage";
import { flicker, steaming } from "./oven";

const FRAMES = 216;
/** the sign stands nearer the oven than the table did */
const SHIFT = 394,
  SIGN = LETTERS.map((x) => x + SHIFT),
  OVEN = 1830,
  START = 1370;
/** the right edge of the sign, which he goes behind */
const EDGE = SIGN[3] + 72;
const HOME: P = [EDGE + 380, GROUND];
const at = (x: number) => x - HOME[0];
const STOPS = EDGE + 190,
  /** behind the last two letters */
  HIDES = SIGN[3] - 80;

const WALK = 2,
  STOP = 53,
  LOOKS = [60, 66],
  SNEAK = 72,
  BEHIND = 82,
  /** down behind the letter with the loaves in his lap */
  DOWN = 89,
  CRUNCH = 99,
  LEAN_OUT = 107,
  BACK = 119,
  /** he runs along behind the sign */
  RUN = 122,
  THERE = 130,
  CRUNCH_AGAIN = 133,
  RUN_BACK = 139,
  COMES_OUT = 147,
  STANDS = 158,
  SEES_US = 162,
  TUCK = 173,
  GULP = 183,
  FALLS = 190,
  FLAT = 197;
const STEPS = [6, 12, 18, 24, 30, 36, 42, 48],
  SNEAKS = [74, 77, 80],
  OUT_STEPS = [149, 153, 157];
/** the letter he is behind for each bite */
const BITES: [f: number, letter: number][] = [
  [CRUNCH, 3],
  [CRUNCH_AGAIN, 1],
];

export const cues: Cue[] = [
  { f: 0, type: "steam", n: SNEAK, v: 0.5, x: 0.3 },
  { f: 0, type: "fire", n: 34, v: 0.3, x: 0.8 },
  ...STEPS.map((f, i) => ({ f, type: "step", v: 0.6, x: 0.4 - i * 0.05 })),
  { f: STOP + 2, type: "cloth", v: 0.5, x: 0.2 },
  ...LOOKS.map((f) => ({ f, type: "look", v: 0.7, x: 0.2 })),
  ...SNEAKS.map((f, i) => ({ f, type: "step", v: 0.3, x: 0.15 - i * 0.05 })),
  { f: BEHIND + 1, type: "cloth", n: DOWN - BEHIND - 1, v: 0.5, x: 0 },
  { f: 94, type: "look", v: 0.3, x: 0 },
  { f: CRUNCH, type: "crunch", v: 1, x: 0 },
  { f: CRUNCH + 1, type: "settle", n: 12, v: 0.4, x: 0 },
  { f: CRUNCH + 3, type: "crumb", n: 8, v: 0.7, x: 0.2 },
  { f: LEAN_OUT + 2, type: "look", v: 0.7, x: 0.15 },
  { f: LEAN_OUT + 8, type: "look", v: 0.5, x: 0.15 },
  { f: BACK, type: "cloth", v: 0.5, x: 0.1 },
  { f: RUN, type: "skid", n: THERE - RUN, v: 0.6, x: -0.2 },
  { f: CRUNCH_AGAIN, type: "crunch", v: 1, x: -0.4 },
  { f: CRUNCH_AGAIN + 1, type: "settle", n: 12, v: 0.4, x: -0.4 },
  { f: CRUNCH_AGAIN + 3, type: "crumb", n: 8, v: 0.7, x: -0.6 },
  { f: RUN_BACK, type: "skid", n: COMES_OUT - RUN_BACK, v: 0.6, x: -0.2 },
  ...OUT_STEPS.map((f, i) => ({ f, type: "step", v: 0.6, x: 0.1 + i * 0.05 })),
  { f: COMES_OUT, type: "steam", n: FRAMES - COMES_OUT, v: 0.4, x: 0.2 },
  { f: SEES_US, type: "look", v: 0.9, x: 0.25 },
  { f: TUCK, type: "cloth", v: 0.7, x: 0.25 },
  { f: GULP, type: "gulp", v: 1, x: 0.25 },
  { f: FALLS, type: "creak", n: FLAT - FALLS, v: 0.7, x: 0 },
  { f: FLAT, type: "letter", i: 3, v: 1, x: 0.1 },
  { f: FLAT + 1, type: "hop", v: 0.5, x: 0.3 },
  { f: FLAT + 5, type: "land", v: 0.4, x: 0.3 },
];

const STAND: Key[1] = {
  h: 100,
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
  turn: -0.3,
};
/** down on his haunches, with only his corners showing over the letter */
const LOW: Key[1] = {
  ...STAND,
  h: 58,
  bottom: 1.22,
  top: 1.1,
  la: 1.15,
  ra: 1.15,
  turn: 0,
};
/** a bite, and the chewing after it */
const chew = (f: number): Key[] => [
  [f - 1, { ...LOW, h: 66, la: 0.9, ra: 0.9 }, "in"],
  [f, { ...LOW, h: 48, la: 1.4, ra: 1.4 }, "out"],
  [f + 2, { ...LOW, h: 68 }],
  [f + 4, { ...LOW, h: 56, la: 0.8, ra: 1.3 }],
  [f + 6, { ...LOW, h: 68, la: 1.3, ra: 0.8 }],
];
/** scuttling along bent double */
const scuttle = (from: number, to: number, dir: 1 | -1): Key[] =>
  Array.from({ length: (to - from) / 2 + 1 }, (_, i): Key => [
    from + i * 2,
    {
      ...LOW,
      h: i % 2 ? 78 : 68,
      lean: dir * 22,
      turn: dir * 0.6,
      la: 0.4,
      ra: 0.4,
      lf: i % 2 ? [8, -8] : [-8, 0],
      rf: i % 2 ? [-8, 0] : [8, -8],
    },
  ]);
const keys: Key[] = [
  [STOP, { ...STAND, h: 90, lean: -12, la: 0.9, ra: 0.9 }, "out"],
  [STOP + 4, { h: 104, lean: 5 }],
  [STOP + 6, STAND],
  [LOOKS[0] - 2, { h: 96 }, "in"],
  [LOOKS[0], { h: 108, lean: -14, turn: -1.0, la: -0.2, ra: 0.5 }, "out"],
  [LOOKS[1] - 3, { lean: -12 }, "in"],
  [LOOKS[1], { h: 108, lean: 14, turn: 1.0, la: 0.5, ra: -0.2 }, "out"],
  [SNEAK - 3, { lean: 12 }],
  // on tiptoe
  [SNEAK, { h: 112, lean: -10, turn: -0.6, la: 0.9, ra: 0.9, bottom: 0.88 }],
  ...SNEAKS.flatMap((f, i): Key[] => [
    [
      f - 2,
      {
        h: 114,
        lf: i % 2 ? [0, 0] : [-10, -8],
        rf: i % 2 ? [-10, -8] : [0, 0],
      },
    ],
    [f, { h: 106, lf: [0, 0], rf: [0, 0] }],
  ]),
  [BEHIND, { ...STAND, h: 104, turn: 0 }],
  [BEHIND + 4, LOW],
  [92, LOW],
  [93, { la: 1.5 }],
  [95, { la: 0.9 }],
  ...chew(CRUNCH),
  // he leans out to see who is there
  [LEAN_OUT - 2, { ...STAND, h: 96, turn: 0.2 }],
  [
    LEAN_OUT + 3,
    { h: 110, lean: 8, bend: -6, turn: 0.9, la: 0.3, ra: 0.8 },
    "out",
  ],
  [LEAN_OUT + 6, { turn: 0.9 }],
  [LEAN_OUT + 8, { turn: -0.5, lean: 2 }, "out"],
  [LEAN_OUT + 10, { turn: -0.5 }],
  [BACK, { turn: 0.4, h: 100, lean: 0 }],
  ...scuttle(RUN, THERE, -1),
  [THERE + 2, LOW],
  ...chew(CRUNCH_AGAIN),
  ...scuttle(RUN_BACK, COMES_OUT - 1, 1),
  [STANDS, { ...STAND, h: 92, lean: 10, turn: 0.4, la: 0.8, ra: 0.8 }, "out"],
  [STANDS + 3, { ...STAND, h: 102, turn: 0.4 }],
  [SEES_US - 1, { turn: 0.4 }, "in"],
  [
    SEES_US + 1,
    { h: 112, turn: 0, la: 0.1, ra: 0.1, top: 0.95, bottom: 0.92 },
    "out",
  ],
  [TUCK - 4, { h: 110 }],
  // one corner comes round and the crumb is gone
  [TUCK - 1, { h: 100, ra: -0.9, rl: 40, rc: -1.6, lean: -4 }, "in"],
  [TUCK + 1, { ra: -1.3, rc: -2.4 }],
  [TUCK + 5, { ...STAND, turn: 0, la: -0.6, ra: -0.6, h: 104 }],
  [GULP - 2, { h: 114, top: 0.9, bottom: 0.9 }, "in"],
  [GULP, { h: 86, top: 1.05, bottom: 1.16 }, "out"],
  [GULP + 3, { h: 102, top: 1, bottom: 1 }],
  [FALLS + 2, { h: 102, turn: -0.5 }, "in"],
  [FLAT - 1, { h: 104, turn: -0.9, lean: 6 }, "in"],
  [
    FLAT + 1,
    { h: 128, la: 1.4, ra: 1.4, lean: 14, lf: [0, 6], rf: [0, 6] },
    "out",
  ],
  [
    FLAT + 5,
    {
      h: 82,
      la: 0.2,
      ra: 0.2,
      lean: 4,
      lf: [0, 0],
      rf: [0, 0],
      bottom: 1.12,
    },
  ],
  [FLAT + 9, { h: 100, turn: -0.9, lean: -12, la: -0.4, ra: 0.2, bottom: 1 }],
  [FRAMES - 2, { turn: 0, lean: 0, la: -0.5, ra: -0.5 }],
];
const tilt = keyed([
  [LEAN_OUT - 1, 0.2],
  [LEAN_OUT + 3, 1.08],
  [LEAN_OUT + 5, 1.0],
  [BACK - 4, 1.02],
  [BACK, 0],
]);
const sway = keyed([
  [0, 0.5],
  [STOP - 2, 0.5],
  [STOP + 2, -1.3],
  [STOP + 6, 0.7],
  [STOP + 10, -0.3],
  [STOP + 13, 0],
  [RUN, 0],
  [RUN + 3, 0.9],
  [THERE, 0.6],
  [THERE + 2, -0.4],
  [THERE + 4, 0],
  [RUN_BACK, 0],
  [RUN_BACK + 3, -0.9],
  [STANDS - 1, -0.5],
  [STANDS + 2, 1.1],
  [STANDS + 5, -0.5],
  [STANDS + 9, 0],
  [GULP - 1, 0],
  [GULP, 0.3],
  [GULP + 4, 0],
  [FLAT, 0],
  [FLAT + 2, 0.9],
  [FLAT + 6, -0.5],
  [FLAT + 10, 0],
]);
/** how far the loaves are down in his lap, out of sight */
const lowered = keyed([
  [BEHIND + 4, 0],
  [DOWN, 1],
  [CRUNCH, 1],
  [CRUNCH + 2, 0],
  [THERE, 0],
  [THERE + 2, 1],
  [CRUNCH_AGAIN, 1],
  [CRUNCH_AGAIN + 2, 0],
]);

/** crumbs: which bite they are from and where they come to rest */
const CRUMBS: [bite: 0 | 1, x: number][] = [
  [0, EDGE + 60],
  [0, EDGE + 104],
  [0, EDGE + 142],
  [0, EDGE + 190],
  [0, EDGE + 236],
  [1, SIGN[1] - 130],
  [1, SIGN[1] - 190],
  [1, SIGN[1] - 250],
  [1, SIGN[1] - 320],
  [1, SIGN[1] - 400],
];
const BITE_FROM: P[] = [
  [EDGE + 10, GROUND - 190],
  [SIGN[1] - 30, LETTER_TOP + 10],
];

export const nodes: Node[] = [
  ovenNode(OVEN),
  turnedBowl([1010, BOWL[1]]),
  { name: "sack", cel: "sack", box: [HOME[0], HOME[1] - 190, 900, 860] },
  {
    name: "steams",
    steam: true,
    box: [HOME[0], GROUND - 452, 230, 126],
    origin: [50, 100],
  },
  ...dustedLetters(SHIFT).map((n, i) =>
    i === 3 ? { ...n, origin: [72, 77] as [number, number] } : n,
  ),
  ...CRUMBS.map(([, x], i): Node => ({
    name: "crumb",
    art: "crumb",
    box: [x, GROUND - 6 - (i % 3) * 3, 26, 23],
  })),
  { name: "fx", cel: "fx", box: [EDGE - 250, 70, 1300, 440], sharp: 2 },
];

function make(view: View) {
  const shot = (wide: Box, tall: Box) =>
    frame(view, view.tall ? tall : wide, { floor: true, most: 2.5 });
  const looks = shot(
      [EDGE - 430, -110, EDGE + 470, 300],
      [EDGE - 210, -130, EDGE + 420, 300],
    ),
    hides = shot(
      [EDGE - 400, -50, EDGE + 330, 300],
      [EDGE - 300, -60, EDGE + 190, 300],
    );
  const camera = new Camera(
    shot([1205, -200, 2290, 300], [1205, -200, 1880, 300]),
  )
    .move(WALK, STOP + 2, looks, "power1.inOut")
    .move(BEHIND, CRUNCH - 2, hides, "sine.inOut")
    .move(
      RUN - 1,
      THERE + 1,
      shot(
        [SIGN[1] - 420, -50, SIGN[1] + 310, 300],
        [SIGN[1] - 300, -60, SIGN[1] + 190, 300],
      ),
    )
    .move(RUN_BACK, COMES_OUT + 3, looks)
    .move(
      STANDS + 2,
      TUCK - 3,
      shot(
        [EDGE - 230, -120, EDGE + 640, 300],
        [EDGE - 50, -130, EDGE + 560, 300],
      ),
    );

  const sack = new Track({ x: at(START) })
    .to(WALK, STOP, { x: at(STOPS) })
    .to(SNEAK, BEHIND, { x: at(HIDES) }, "power1.inOut")
    // leaning out he is up on one corner
    .to(LEAN_OUT, LEAN_OUT + 3, { y: -30 }, "power2.out")
    .to(BACK - 3, BACK, { y: 0 }, "power2.in")
    .to(RUN, THERE, { x: at(SIGN[1]) }, "power1.inOut")
    .to(RUN_BACK, COMES_OUT, { x: at(HIDES) }, "power1.inOut")
    .to(COMES_OUT, STANDS, { x: 0 });
  const walk =
    (from: number, dir: 1 | -1) =>
    (f: number): Pose => ({
      ...pace(f - from, 12, 40, dir),
      la: 0.7,
      ra: 0.7,
    });
  const posed = inbetween(keys);
  const him = act(
    then(
      then(
        then(walk(WALK, -1), STOP, posed),
        COMES_OUT + 3,
        walk(COMES_OUT, 1),
      ),
      STANDS,
      posed,
    ),
    FRAMES,
    sack,
  );
  const steams = new Track({ x: at(START), rotation: 28 })
    .to(WALK, STOP, { x: at(STOPS) })
    .to(STOP, STOP + 6, { rotation: 0 }, "back.out(2)")
    .to(SNEAK, SNEAK + 4, { opacity: 0 })
    .cut(COMES_OUT + 4, { x: at(EDGE + 80), rotation: -24 })
    .to(COMES_OUT + 4, COMES_OUT + 9, { opacity: 1 })
    .to(COMES_OUT + 4, STANDS, { x: 0 })
    .to(STANDS, STANDS + 6, { rotation: 0 }, "back.out(2)");

  const shake = (t: Track, f: number, by: number) =>
    t
      .to(f, f + 2, { rotation: by }, "power2.out")
      .to(f + 2, f + 10, { rotation: 0 }, "elastic.out(1,0.3)");
  const letter = (i: number) => {
    const t = new Track();
    // he brushes past on his way in, and along the back
    if (i === 3) shake(t, BEHIND - 4, -2);
    for (const [f, hit] of BITES) {
      if (hit === i)
        t.to(f, f + 2, { scaleY: 0.84, scaleX: 1.08, y: -18 }, "power2.out")
          .to(f + 2, f + 12, { scaleY: 1, scaleX: 1 }, "elastic.out(1,0.3)")
          .to(f + 2, f + 8, { y: 0 }, "bounce.out");
      else if (Math.abs(hit - i) === 1) shake(t, f + 1, hit > i ? -2.5 : 2.5);
    }
    if (i < 3 && i >= 1) {
      shake(t, RUN + (3 - i) * 3, 3);
      shake(t, RUN_BACK + (i - 1) * 3 + 1, -3);
    }
    if (i === 3)
      t.to(FALLS, FLAT, { rotation: 90 }, "power2.in")
        .to(FLAT, FLAT + 3, { rotation: 83 }, "power2.out")
        .to(FLAT + 3, FLAT + 6, { rotation: 90 }, "power2.in");
    return t;
  };
  const crumb = (i: number) => {
    const [bite, x] = CRUMBS[i],
      f = BITES[bite][0] + (i % 3),
      [fx, fy] = BITE_FROM[bite],
      rest = GROUND - 6 - (i % 3) * 3,
      air = 8 + (i % 4);
    return new Track({ opacity: 0, x: fx - x, y: fy - rest, rotation: 0 })
      .cut(f, { opacity: 1 })
      .to(f, f + air, { x: 0 }, "power1.out")
      .to(
        f,
        f + air,
        { rotation: (bite ? -1 : 1) * (200 + i * 40) },
        "power1.out",
      )
      .to(f, f + air + 3, { y: 0 }, "bounce.out");
  };

  /** what is on his head: whole, bitten at one end, or at both */
  const carried = (f: number) =>
    Array(3).fill(
      f <= CRUNCH ? "loaf" : f <= CRUNCH_AGAIN ? "loaf-bitten" : "loaf-ends",
    );

  const drawSack = (x: Ctx, f: number) => {
    const still = f >= FRAMES,
      n = Math.min(f, FRAMES),
      p0 = poseAt(him, n),
      p = still ? { ...p0, h: p0.h + 1.6 * Math.sin((f - FRAMES) / 8) } : p0,
      lean = tilt(n);
    drawHim(x, HOME, p, {
      n: still ? twos(Math.floor(f / 2)) : f,
      speed: him.speed[n],
      tilt: lean,
    });
    const top = spot(HOME, p, lean, 0, 1);
    x.save();
    x.translate(...top);
    x.rotate(lean);
    drawStack(
      x,
      [0, 2 + 88 * lowered(n)],
      carried(f),
      sway(n) + (f < STOP ? 0.25 * Math.sin(f / 3) : 0),
      f >= GULP - 1 && f < GULP + 2 ? 0.6 : 0,
    );
    x.restore();
    // the crumb he has not noticed
    if (f > CRUNCH_AGAIN && f < TUCK)
      stamp(x, "crumb", [...spot(HOME, p, lean, 0.42, 0.66), 24, 21], 0.4);
  };

  const drawFx = (x: Ctx, f: number) => {
    let any = false;
    // flour jumps off the letter he bites behind, and comes down
    for (const [at, i] of BITES) {
      const age = f - at;
      if (age < 0 || age >= 16) continue;
      any = true;
      drawSpecks(x, SIGN[i], LETTER_TOP - 6, 50, 46, age / 10, 3 + i);
      drawFall(
        x,
        [SIGN[i] - 110, LETTER_TOP - 40, SIGN[i] + 110, GROUND + 80],
        age / 16,
        7 + i,
        16,
      );
    }
    if (f >= FLAT && f < FLAT + 12) {
      any = true;
      drawDust(x, EDGE + 110, GROUND - 6, 60, (f - FLAT) / 12, 5, 1.8);
    }
    return any;
  };

  return {
    camera,
    tracks: [
      [".letter", letter],
      [".crumb", crumb],
      [".sack", sack],
      [".steams", steams],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) =>
      (f >= BEHIND && f <= DOWN) ||
      BITES.some(([b]) => f >= b - 2 && f <= b + 7) ||
      (f >= LEAN_OUT - 2 && f <= LEAN_OUT + 4) ||
      (f >= BACK - 4 && f <= THERE + 2) ||
      (f >= RUN_BACK && f <= COMES_OUT + 2) ||
      (f >= TUCK - 2 && f <= TUCK + 2) ||
      (f >= FLAT - 1 && f <= FLAT + 6)
        ? f
        : twos(f),
    draw: { sack: drawSack, fx: drawFx },
    rides: { sack },
    leave: [0, 60] as [number, number],
    more: (line: Line, part: HTMLElement) => {
      flicker(line, part);
      steaming(line, part, 0);
    },
  };
}

export const home: Scene = {
  name: "home",
  frames: FRAMES,
  caption: 205,
  cues,
  nodes,
  make,
};
