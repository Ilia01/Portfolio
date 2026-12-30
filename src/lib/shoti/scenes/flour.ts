/** Scene 1. He pushes the bowl in, climbs up over it and empties himself into it in one lump. */
import type { Key } from "../../sack/act";
import type { P } from "../../sack/draw";
import {
  act,
  CLOTH_FLAT,
  drawCloth,
  drawDrape,
  drawHim,
  poseAt,
  SIZE,
} from "../actor";
import {
  drawBillow,
  drawCloud,
  drawDust,
  drawFall,
  drawLump,
  drawSpecks,
  drawStream,
  type Hole,
} from "../dust";
import {
  BOWL,
  bowlNodes,
  LETTER_BOX,
  LETTER_TOP,
  LETTER_Y,
  LIP,
  LETTERS,
  MOUTH_Y,
  DRAPED,
  doughHalf,
  HEAP_HIGH,
} from "../set";
import type { Ctx } from "../shapes";
import {
  Camera,
  clamp,
  frame,
  GROUND,
  keyed,
  ramp,
  Track,
  twos,
  type Box,
  type Cue,
  type Node,
  type Scene,
  type View,
} from "../stage";

const FRAMES = 216;
/** his feet, on top of the last letter */
const HOME: P = [LETTERS[3], LETTER_TOP + 6];
/** the rim of the bowl where he steps on it */
const RIM: P = [BOWL[0] + 160, GROUND - 152];
/** how far behind the middle of the bowl he stands to push it */
const BEHIND = 262;
/** where things land in the bowl */
const IN_BOWL: P = [BOWL[0] - 10, MOUTH_Y];

/** the letters come down one after another */
const LANDS = [5, 10, 15, 20],
  FALL = 6;
/** the bowl comes in in two heaves and a shove */
const HEAVES: [from: number, to: number, x: number][] = [
    [14, 22, 790],
    [26, 34, 580],
  ],
  FAR = 1020,
  SHOVE = 39,
  BUMP = 45,
  LOOK = 53,
  PLEASED = 58;
const HOP = 64,
  ON_RIM = 70,
  HOP_AGAIN = 73,
  ON_TOP = 80,
  TIP = 96,
  TRICKLE = 104,
  PEEK = 116,
  SHAKES = [130, 134],
  SPECK = 137,
  WIND_UP = 147,
  BIG_SHAKE = 155,
  SLIDE = 161,
  DROP = 167,
  /** the picture cuts to the bowl */
  CUT = 169,
  FWUMP = 172,
  /** the bowl comes down again after each rock */
  ROCKS = [184, 189, 193],
  CLOUD = 180,
  /** covered: the picture cuts wide behind the flour */
  COVERED = 190,
  CLEARS = 192,
  LANDS_ON_BOWL = 211;

export const cues: Cue[] = [
  ...LETTERS.map((x, i) => ({
    f: LANDS[i],
    type: "letter",
    i,
    v: 1,
    x: x / 700,
  })),
  ...HEAVES.map(([f, to]) => ({ f, type: "push", n: to - f, v: 0.8, x: 0.7 })),
  { f: HEAVES[0][0] + 2, type: "step", v: 0.6, x: 0.8 },
  { f: HEAVES[0][0] + 6, type: "step", v: 0.6, x: 0.7 },
  { f: HEAVES[1][0] + 2, type: "step", v: 0.6, x: 0.6 },
  { f: HEAVES[1][0] + 6, type: "step", v: 0.6, x: 0.5 },
  { f: SHOVE - 4, type: "cloth", v: 0.6, x: 0.5 },
  { f: SHOVE, type: "push", n: BUMP - SHOVE, v: 1, x: 0.3 },
  { f: BUMP, type: "bump", v: 0.9, x: 0 },
  { f: SHOVE + 4, type: "step", v: 0.8, x: 0.5 },
  { f: SHOVE + 7, type: "step", v: 0.7, x: 0.45 },
  { f: LOOK, type: "look", v: 0.6, x: 0.4 },
  { f: PLEASED, type: "cloth", v: 0.5, x: 0.4 },
  { f: HOP, type: "hop", v: 0.8, x: 0.4 },
  { f: ON_RIM, type: "land", v: 0.5, x: 0.25 },
  { f: ON_RIM, type: "clunk", v: 0.5, x: 0.2 },
  { f: HOP_AGAIN, type: "hop", v: 0.9, x: 0.2 },
  { f: ON_TOP, type: "land", v: 0.8, x: -0.05 },
  { f: 86, type: "look", v: 0.5, x: -0.05 },
  { f: 92, type: "cloth", v: 0.5, x: -0.05 },
  { f: TIP, type: "tip", v: 0.8, x: 0 },
  { f: TRICKLE, type: "trickle", n: 9, v: 0.4, x: 0.1 },
  { f: PEEK, type: "look", v: 0.7, x: 0 },
  { f: 127, type: "tip", v: 0.6, x: 0 },
  ...SHAKES.map((f) => ({ f, type: "shake", v: 0.6, x: 0 })),
  { f: SPECK + 5, type: "trickle", n: 2, v: 0.1, x: 0.1 },
  { f: WIND_UP, type: "cloth", n: 6, v: 0.8, x: -0.05 },
  { f: BIG_SHAKE, type: "shake", v: 1, x: 0 },
  { f: SLIDE, type: "slide", n: DROP - SLIDE, v: 0.8, x: 0 },
  { f: DROP, type: "drop", v: 1, x: 0.05 },
  { f: FWUMP, type: "fwump", v: 1, x: 0 },
  { f: 177, type: "creak", n: 5, v: 0.6, x: 0 },
  ...ROCKS.map((f, i) => ({ f, type: "rock", v: 1 - i * 0.3, x: 0 })),
  { f: CLOUD - 6, type: "cloud", n: COVERED - CLOUD + 6, v: 1, x: 0 },
  { f: CLEARS, type: "settle", n: 20, v: 0.7, x: 0 },
  {
    f: CLEARS + 2,
    type: "drift",
    n: LANDS_ON_BOWL - CLEARS - 2,
    v: 0.6,
    x: 0.1,
  },
  { f: LANDS_ON_BOWL, type: "cloth", v: 0.7, x: 0.15 },
];

const PUSH: Partial<Key[1]> = {
  h: 96,
  lean: -44,
  bend: -8,
  la: 0.15,
  ra: -0.9,
  ll: 34,
  turn: -0.6,
  lf: [8, 0],
  rf: [14, 0],
};
const keys: Key[] = [
  [0, PUSH, "hold"],
  ...HEAVES.flatMap(([from, to]): Key[] => [
    [from - 3, { h: 82, lean: -28, bend: -14, lf: [0, 0], rf: [6, 0] }, "in"],
    [
      from + 3,
      { h: 108, lean: -64, bend: -4, lf: [16, 0], rf: [26, -5] },
      "out",
    ],
    [to, PUSH],
    [to + 2, { h: 88, lean: -34, bend: -12 }],
  ]),
  [SHOVE - 4, { h: 80, lean: -8, bend: -14, la: 0.6, ra: 0.2 }],
  [SHOVE - 1, { h: 82, lean: 10, bend: -16, la: 0.9, ra: 0.5 }, "in"],
  [
    SHOVE + 1,
    {
      h: 120,
      lean: -72,
      bend: 0,
      la: 0.1,
      ra: -1.1,
      top: 0.9,
      bottom: 0.85,
      lf: [18, 0],
      rf: [30, -6],
    },
    "out",
  ],
  // the bowl is gone from under his hands
  [
    SHOVE + 4,
    {
      h: 100,
      lean: -84,
      bend: 12,
      la: -0.7,
      ra: 1.2,
      lf: [4, -10],
      rf: [26, 0],
    },
  ],
  [
    SHOVE + 7,
    {
      h: 84,
      lean: -52,
      bend: 16,
      la: 1.2,
      ra: -0.4,
      lf: [-4, 0],
      rf: [10, -8],
    },
  ],
  [
    50,
    {
      h: 100,
      lean: 0,
      bend: 0,
      top: 1,
      bottom: 1,
      la: 0.35,
      ra: 0.35,
      ll: 29,
      lf: [0, 0],
      rf: [0, 0],
      turn: -0.4,
    },
  ],
  [LOOK, { h: 110, lean: -24, bend: 6, la: -0.2, ra: -0.5, turn: -0.8 }, "out"],
  [PLEASED - 2, { h: 108, lean: -22 }],
  [PLEASED, { h: 112, lean: -6, la: 1.4, ra: 1.4, top: 1.05, turn: -0.3 }],
  [PLEASED + 3, { h: 88, la: 0.4, ra: 0.4, lean: 0, top: 1, bottom: 1.1 }],
  [PLEASED + 5, { h: 102, bottom: 1 }],
  [
    HOP - 1,
    { h: 66, bottom: 1.2, top: 1.1, lean: 6, la: -0.8, ra: -0.8 },
    "in",
  ],
  [
    HOP,
    {
      h: 136,
      lean: -26,
      bottom: 0.78,
      top: 0.86,
      la: -1.05,
      ra: -1.05,
      lf: [6, 8],
      rf: [6, 6],
    },
    "out",
  ],
  [
    HOP + 3,
    {
      h: 94,
      lean: -6,
      bend: 5,
      bottom: 1,
      top: 1,
      la: 0.4,
      ra: 0.4,
      lf: [4, -6],
      rf: [-4, -7],
    },
  ],
  [
    ON_RIM - 1,
    { h: 122, lean: 4, bottom: 0.82, la: 1.2, ra: 1.2, lf: [0, 6], rf: [0, 6] },
    "even",
  ],
  [
    ON_RIM,
    {
      h: 70,
      bottom: 1.1,
      top: 1.06,
      lean: -10,
      la: 0.2,
      ra: 0.2,
      lf: [9, 0],
      rf: [-9, 0],
    },
    "out",
  ],
  [ON_RIM + 2, { h: 98, lean: 22, la: -0.4, ra: 1.2 }, "in"],
  [
    HOP_AGAIN,
    {
      h: 134,
      lean: -34,
      bottom: 0.78,
      top: 0.86,
      la: -1.05,
      ra: -1.05,
      lf: [8, 8],
      rf: [8, 6],
    },
    "out",
  ],
  [
    HOP_AGAIN + 3,
    {
      h: 90,
      lean: -6,
      bend: 6,
      bottom: 1,
      top: 1,
      la: 0.4,
      ra: 0.4,
      lf: [5, -7],
      rf: [-5, -8],
      turn: -0.2,
    },
  ],
  [
    ON_TOP - 1,
    {
      h: 126,
      lean: 8,
      bottom: 0.82,
      la: 1.25,
      ra: 1.25,
      lf: [0, 6],
      rf: [0, 6],
    },
    "even",
  ],
  [
    ON_TOP,
    {
      h: 66,
      bottom: 1.05,
      top: 1.1,
      lean: -6,
      la: -0.2,
      ra: -0.2,
      lf: [0, 0],
      rf: [0, 0],
    },
    "out",
  ],
  [
    ON_TOP + 3,
    { h: 114, bottom: 0.9, lean: -10, la: 1.0, ra: -0.3, turn: 0.2 },
  ],
  // he looks down at the bowl
  [
    86,
    {
      h: 98,
      lean: 16,
      bend: -4,
      la: 0.2,
      ra: 0.4,
      turn: 0.55,
      bottom: 0.92,
      top: 1,
    },
  ],
  [90, { h: 102, lean: 12 }],
  [
    93,
    { h: 82, lean: -10, bend: -6, la: 1.1, ra: 1.1, top: 1.05, bottom: 1 },
    "in",
  ],
  [
    TIP,
    { h: 112, lean: 6, bend: 8, la: 0.9, ra: 0.9, top: 0.95, bottom: 0.9 },
    "out",
  ],
  [TIP + 3, { h: 102, lean: 10, bend: -6, top: 1.04 }],
  [TRICKLE - 1, { h: 102, top: 1.04 }, "out"],
  [TRICKLE + 1, { h: 97, top: 1.14, la: 1.15, ra: 1.15 }],
  [TRICKLE + 8, { h: 102, top: 1, la: 0.6, ra: 0.6 }],
  // he looks into himself
  [
    PEEK,
    {
      h: 90,
      lean: 34,
      bend: -24,
      top: 1.22,
      la: -0.7,
      ra: -1.0,
      turn: 0.2,
      bottom: 1,
    },
    "out",
  ],
  [PEEK + 4, { h: 87, lean: 39, bend: -27 }],
  [PEEK + 8, { h: 88, lean: 37 }],
  [128, { h: 106, lean: 8, bend: 6, top: 0.95, la: 0.9, ra: 0.9 }],
  ...SHAKES.flatMap((f): Key[] => [
    [f - 2, { h: 104, top: 0.92, la: 0.3, ra: 0.3, lean: -8, bend: 6 }, "in"],
    [f, { h: 92, top: 1.22, la: 1.3, ra: 1.3, lean: 18, bend: -10 }, "out"],
  ]),
  [137, { h: 100, top: 1.05, la: 0.7, ra: 0.7, lean: 8, bend: -4 }],
  [142, { h: 90, la: -0.6, ra: -0.8, top: 1, lean: 14, bend: -14 }],
  [WIND_UP, { h: 88, lean: 0, la: 0.4, ra: 0.4 }],
  [
    BIG_SHAKE - 3,
    {
      h: 114,
      lean: -14,
      bend: 8,
      top: 0.9,
      bottom: 0.85,
      la: 1.3,
      ra: 1.3,
    },
    "in",
  ],
  [
    BIG_SHAKE,
    { h: 82, lean: 24, bend: -14, top: 1.3, bottom: 1.1, la: 1.4, ra: 1.4 },
    "out",
  ],
  [BIG_SHAKE + 2, { h: 100, lean: 12, bend: -8, top: 1.08 }],
  [BIG_SHAKE + 4, { h: 94, top: 1.16, la: 1.0, ra: 1.0, bottom: 1 }],
  [SLIDE, { h: 94, top: 1.16, bend: -8 }, "in"],
  // it all comes up to his mouth
  [
    DROP - 1,
    { h: 106, top: 1.5, bend: 10, bottom: 0.78, la: 1.5, ra: 1.5 },
    "out",
  ],
  [DROP + 2, { h: 114, top: 1.1, bottom: 0.7, la: 0.1, ra: 0.1, bend: 0 }],
];

const tilt = keyed([
  [88, 0],
  [93, -0.22],
  [TIP, 1.02],
  [TIP + 2, 0.9],
  [TIP + 4, 0.96],
  [TRICKLE - 1, 0.96],
  [TRICKLE + 1, 1.04],
  [TRICKLE + 8, 0.96],
  [PEEK, 0.26],
  [PEEK + 8, 0.3],
  [128, 1.0],
  ...SHAKES.flatMap((f): [number, number][] => [
    [f - 2, 0.74],
    [f, 1.14],
  ]),
  [137, 0.96],
  [142, 0.9],
  [WIND_UP, 0.8],
  [BIG_SHAKE - 3, -0.1],
  [BIG_SHAKE, 1.24],
  [BIG_SHAKE + 2, 1.1],
  [BIG_SHAKE + 4, 1.16],
  [DROP, 1.16],
  [DROP + 2, 1.0],
]);
const girth = keyed([
  [DROP - 1, 1],
  [DROP + 3, 0.22],
]);
/** the empty cloth: how it lies as it floats down, and how far its middle is pushed up */
const lie = keyed([
    [COVERED, 1.2],
    [196, 1.95],
    [202, 1.2],
    [207, 1.8],
    [LANDS_ON_BOWL, 1.57],
  ]),
  arch = keyed([
    [COVERED, -36],
    [196, 30],
    [202, -32],
    [207, 22],
    [LANDS_ON_BOWL - 1, -12],
  ]),
  /** how hard he has just landed: 1 on the frame, gone a few frames on */
  settle = (since: number) => Math.max(0, 1 - since / 7),
  /** how much of his face shows as he swings */
  face = keyed([
    [COVERED, 0.85],
    [196, 0.5],
    [199, 0.9],
    [202, 0.5],
    [205, 0.85],
    [207, 0.55],
    [LANDS_ON_BOWL, CLOTH_FLAT],
  ]);

export const nodes: Node[] = [
  { name: "air", cel: "air", box: [-100, 60, 1700, 460], sharp: 1.7 },
  ...LETTERS.map((x, i): Node => ({
    name: "letter",
    box: [x, LETTER_Y, ...LETTER_BOX],
    origin: [50, 77],
    inside: [
      {
        name: "clean",
        art: `letter-${i + 1}`,
        box: [0, 0, ...LETTER_BOX],
        gone: true,
      },
      {
        name: "dusted",
        art: `letter-${i + 1}-floured`,
        box: [0, 0, ...LETTER_BOX],
      },
    ],
  })),
  { name: "plume", cel: "plume", box: [BOWL[0], GROUND - 330, 900, 720] },
  ...bowlNodes(true),
  {
    name: "lump",
    cel: "lump",
    box: [IN_BOWL[0], IN_BOWL[1], 300, 620],
    gone: true,
  },
  { name: "sack", cel: "sack", box: [HOME[0], HOME[1] - 150, 860, 780] },
  { name: "fx", cel: "fx", box: [140, 60, 760, 560] },
];

function make(view: View) {
  const shot = (wide: Box, tall: Box, floor = false) =>
    frame(view, view.tall ? tall : wide, { floor, most: 2.5 });
  const camera = new Camera(shot([-840, -50, 150, 300], [-840, -200, 110, 400]))
    .move(25, 34, shot([-330, -100, 1010, 300], [-250, -250, 800, 420]))
    .move(60, 80, shot([-240, -230, 500, 300], [-200, -330, 470, 380]))
    .move(110, 128, shot([-215, -225, 445, 150], [-150, -330, 400, 300]))
    .move(CUT, CUT, shot([15, -70, 465, 310], [20, -300, 460, 500]))
    .move(
      COVERED,
      COVERED,
      shot([-840, -30, 480, 300], [-190, -30, 470, 300], true),
    );

  const bowl = new Track({ x: FAR - BOWL[0] });
  HEAVES.forEach(([from, to, x]) =>
    bowl.to(from, to, { x: x - BOWL[0] }, "power2.out"),
  );
  bowl
    .to(SHOVE, BUMP, { x: -26 }, "power1.out")
    .to(BUMP, BUMP + 8, { x: 0 }, "back.out(2.5)")
    // he steps on the rim
    .to(ON_RIM, ON_RIM + 2, { rotation: 7 }, "power2.out")
    .to(HOP_AGAIN, HOP_AGAIN + 8, { rotation: 0 }, "elastic.out(1,0.4)")
    .to(FWUMP, FWUMP + 2, { scaleY: 0.74, scaleX: 1.13 }, "power2.out")
    .to(FWUMP + 2, FWUMP + 12, { scaleY: 1, scaleX: 1 }, "elastic.out(1,0.35)")
    // it nearly goes over
    .to(FWUMP + 1, 177, { rotation: 15 }, "power2.out")
    .to(177, 181, { rotation: 17.5 }, "sine.inOut")
    .to(181, ROCKS[0], { rotation: 0 }, "power2.in")
    // flat on the table for a moment each time it comes down
    .to(ROCKS[0] + 1, 187.5, { rotation: -7 }, "power2.out")
    .to(187.5, ROCKS[1], { rotation: 0 }, "power2.in")
    .to(ROCKS[1] + 1, 191.5, { rotation: 3 }, "power2.out")
    .to(191.5, ROCKS[2], { rotation: 0 }, "power2.in");

  const sack = new Track({ x: FAR + BEHIND - HOME[0], y: GROUND - HOME[1] });
  HEAVES.forEach(([from, to, x]) =>
    sack.to(from, to, { x: x + BEHIND - HOME[0] }, "power2.out"),
  );
  const stood = HEAVES[1][2] + BEHIND - HOME[0];
  sack
    .to(SHOVE - 4, SHOVE - 1, { x: stood + 26 }, "power1.out")
    .to(SHOVE - 1, SHOVE + 2, { x: stood - 50 }, "power2.in")
    .to(SHOVE + 2, SHOVE + 8, { x: stood - 150 }, "power2.out")
    .to(PLEASED - 1, PLEASED + 1, { y: GROUND - HOME[1] - 30 }, "power2.out")
    .to(PLEASED + 1, PLEASED + 3, { y: GROUND - HOME[1] }, "power2.in")
    .to(HOP, ON_RIM, { x: RIM[0] - HOME[0] })
    .to(HOP, HOP + 3, { y: RIM[1] - HOME[1] - 70 }, "power2.out")
    .to(HOP + 3, ON_RIM, { y: RIM[1] - HOME[1] }, "power2.in")
    .to(HOP_AGAIN, ON_TOP, { x: 0 })
    .to(HOP_AGAIN, HOP_AGAIN + 4, { y: RIM[1] - HOME[1] - 150 }, "power2.out")
    .to(HOP_AGAIN + 4, ON_TOP, { y: 0 }, "power2.in");
  // the cloth floats down on to the heap, swinging from side to side
  const rest: P = [DRAPED[0] - HOME[0], DRAPED[1] - HOME[1]];
  sack
    .cut(COVERED, { x: rest[0] - 190, y: rest[1] - 300 })
    .to(COVERED, 196, { x: rest[0] + 130 }, "sine.inOut")
    .to(196, 202, { x: rest[0] - 90 }, "sine.inOut")
    .to(202, 207, { x: rest[0] + 50 }, "sine.inOut")
    .to(207, LANDS_ON_BOWL, { x: rest[0] }, "sine.inOut")
    .to(COVERED, LANDS_ON_BOWL, { y: rest[1] }, "sine.in");
  const him = act(keys, FRAMES, sack);

  const drop = -(view.h * 2 + 400);
  const letter = (i: number) => {
    const hit = LANDS[i],
      last = i === 3,
      t = new Track({ y: drop, rotation: last ? 17 : 0 })
        .to(hit - FALL, hit, { y: 0 }, "power2.in")
        .to(hit, hit + 1, { scaleY: 0.8, scaleX: 1.1 })
        .to(hit + 1, hit + 13, { scaleY: 1, scaleX: 1 }, "elastic.out(1,0.4)");
    if (!last) return t;
    // the bowl knocks the last one straight, and he lands on it
    return t
      .to(BUMP, BUMP + 3, { rotation: -6 }, "power2.out")
      .to(BUMP + 3, BUMP + 14, { rotation: 0 }, "elastic.out(1,0.35)")
      .to(ON_TOP, ON_TOP + 1, { scaleY: 0.9, scaleX: 1.05 })
      .to(
        ON_TOP + 1,
        ON_TOP + 12,
        { scaleY: 1, scaleX: 1 },
        "elastic.out(1,0.4)",
      );
  };
  const lump = new Track({ opacity: 0, y: -520 })
    .cut(CUT, { opacity: 1 })
    .to(CUT, FWUMP, { y: -40 }, "power2.in")
    .cut(FWUMP + 1, { opacity: 0 });
  const pile = new Track({ scaleX: 0.4, scaleY: 0, opacity: 0 })
    .cut(FWUMP, { opacity: 1 })
    .to(FWUMP, FWUMP + 3, { scaleX: 1.12, scaleY: 1.3 }, "power2.out")
    .to(FWUMP + 3, FWUMP + 13, { scaleX: 1, scaleY: 1 }, "elastic.out(1,0.45)");

  /** the top of him while he is tipped over the bowl */
  const mouth = (f: number): P => {
    const a = tilt(f),
      l = poseAt(him, f).h * SIZE;
    return [HOME[0] + Math.sin(a) * l, HOME[1] - Math.cos(a) * l];
  };

  const drawSack = (x: Ctx, f: number) => {
    if (f < COVERED) {
      if (f >= CUT) return false;
      drawHim(x, HOME, poseAt(him, f), {
        n: f,
        speed: him.speed[f],
        tilt: f < 88 ? 0 : tilt(f),
        girth: girth(f),
      });
      return;
    }
    if (f >= LANDS_ON_BOWL) {
      // down over the heap: the hem swings once and he lies breathing
      const since = f - LANDS_ON_BOWL,
        breath = since > 8 ? Math.sin((since - 8) / 9) : 0,
        at = sack.at(Math.min(f, FRAMES));
      drawDrape(
        x,
        BOWL[0] - at.x,
        BOWL[1] + LIP - HEAP_HIGH - 10 - 2 * breath - at.y + 8 * settle(since),
        doughHalf(0),
        HEAP_HIGH + 2 * breath - 8 * settle(since),
        f < FRAMES ? f : twos(Math.floor(f / 2)),
        { swing: 1.4 * settle(since) * Math.cos(since * 1.1) - 0.4 * breath },
      );
      return;
    }
    drawCloth(
      x,
      HOME,
      lie(f),
      {
        bend: arch(f),
        // the corners trail behind the swing
        la: 0.9 * Math.sin((f - COVERED) / 1.9) - 0.2,
        ra: 0.6,
        lf: [0, 3],
        rf: [0, -3],
      },
      f,
      face(f),
    );
  };

  /** dust on the ground, far from the bowl */
  const drawAir = (x: Ctx, f: number) => {
    let any = false;
    const dust = (
      at: number,
      px: number,
      size: number,
      len: number,
      seed: number,
      spread = 1.3,
    ) => {
      if (f < at || f >= at + len) return;
      any = true;
      drawDust(x, px, GROUND - 6, size, (f - at) / len, seed, spread);
    };
    LETTERS.forEach((px, i) => dust(LANDS[i], px, 54, 12, 30 + i, 2));
    HEAVES.forEach(([from, to, px], i) =>
      dust(from + 2, px - 150, 26, to - from, 40 + i, 1),
    );
    dust(SHOVE + 1, HEAVES[1][2] - 150, 40, 10, 44, 1);
    dust(BUMP, BOWL[0] - 190, 44, 12, 45, 0.9);
    return any;
  };

  const drawFx = (x: Ctx, f: number) => {
    let any = false;
    const age = f - TRICKLE;
    if (age >= 0 && age < 11) {
      any = true;
      drawStream(
        x,
        mouth(Math.min(f, TRICKLE + 2)),
        [IN_BOWL[0] - 30, IN_BOWL[1]],
        Math.min(1, (age + 1) / 3),
        clamp((age - 4) / 6),
        26,
        f,
        4,
      );
      if (age > 2)
        drawSpecks(x, IN_BOWL[0] - 30, IN_BOWL[1], 20, 30, (age - 2) / 9, 5);
    }
    // one last speck
    if (f >= SPECK && f < SPECK + 7) {
      any = true;
      const m = mouth(SPECK),
        t = f - SPECK;
      x.fillStyle = "#fdfefc";
      x.beginPath();
      x.ellipse(m[0] + 3 * t, m[1] + 8 + 2.6 * t * t, 5, 7, 0, 0, 7);
      x.fill();
    }
    // the load comes out of him
    if (f >= DROP && f < CUT) {
      any = true;
      const m = mouth(DROP),
        t = f - DROP;
      drawLump(
        x,
        m[0] + 26 + t * 8,
        m[1] + 60 + t * 46,
        150,
        150 + t * 20,
        f,
        7,
        0.2,
      );
    }
    if (f >= FWUMP && f < FWUMP + 14) {
      any = true;
      drawDust(x, BOWL[0], GROUND - 142, 120, (f - FWUMP) / 14, 51, 1.5, -0.25);
    }
    return any;
  };

  const drawLumpCel = (x: Ctx, f: number) => {
    if (f < CUT || f > FWUMP) return false;
    drawLump(
      x,
      IN_BOWL[0],
      IN_BOWL[1] - 20,
      170,
      200,
      f,
      7,
      0.25 + 0.2 * (f - CUT),
    );
  };
  /** inside the bowl: the lump goes flat and throws flour up */
  const drawInside = (x: Ctx, f: number) => {
    if (f <= FWUMP || f > FWUMP + 4) return false;
    const t = f - FWUMP;
    drawLump(x, -10, -70 + t * 6, 190 + t * 30, 150 - t * 30, f, 7, 0);
  };
  const drawPlume = (x: Ctx, f: number) => {
    if (f < FWUMP + 1 || f >= COVERED) return false;
    drawBillow(
      x,
      BOWL[0],
      GROUND - 230,
      keyed([
        [FWUMP + 1, 110],
        [FWUMP + 5, 230],
        [COVERED, 330],
      ])(f),
      f,
      3,
      1.3,
    );
  };

  const reach = Math.hypot(view.w, view.h) * 1.25;
  const drawOver = (x: Ctx, f: number) => {
    if (f < CLOUD || f > LANDS_ON_BOWL + 4) return false;
    const [bx, by] = camera.on(f, BOWL[0], GROUND - 150);
    if (f < COVERED) {
      const hole: Hole = {
        x: bx,
        y: by,
        r: reach * (1 - ramp(f, CLOUD - 2, COVERED - 1) ** 0.7) - 60,
      };
      drawCloud(x, view.w, view.h, [hole], f, 11);
      return;
    }
    const open = ramp(f, CLEARS, CLEARS + 15),
      holes: Hole[] = [
        { x: bx, y: by - 60, r: reach * open ** 1.3 - 60 },
        {
          x: bx - view.w * 0.9,
          y: by - 180,
          r: reach * clamp(open - 0.15) - 60,
        },
        {
          x: bx + view.w * 0.5,
          y: by + 220,
          r: reach * clamp(open - 0.3) - 60,
        },
      ];
    if (open < 1) drawCloud(x, view.w, view.h, holes, f, 12);
    drawFall(
      x,
      [-view.w, -view.h, view.w, GROUND],
      ramp(f, CLEARS, LANDS_ON_BOWL + 4),
      9,
      50,
    );
  };

  return {
    camera,
    tracks: [
      [".letter", letter],
      [".clean", new Track().cut(COVERED, { opacity: 0 })],
      [".dusted", new Track({ opacity: 0 }).cut(COVERED, { opacity: 1 })],
      [".bowl", bowl],
      [".pile", pile],
      [".lump", lump],
      [".sack", sack],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) =>
      (f >= HOP - 2 && f <= ON_TOP + 2) ||
      (f >= SHOVE - 2 && f <= SHOVE + 8) ||
      SHAKES.some((s) => f >= s - 3 && f <= s + 2) ||
      (f >= BIG_SHAKE - 4 && f <= BIG_SHAKE + 4) ||
      (f >= DROP - 2 && f <= FWUMP + 6) ||
      (f >= COVERED - 2 && f <= COVERED + 1) ||
      (f >= LANDS_ON_BOWL - 3 && f <= LANDS_ON_BOWL + 5)
        ? f
        : twos(f),
    draw: {
      sack: drawSack,
      air: drawAir,
      fx: drawFx,
      lump: drawLumpCel,
      inside: drawInside,
      plume: drawPlume,
      cloud: drawOver,
    },
    rides: { sack },
    leave: [0, 120] as [number, number],
  };
}

export const flour: Scene = {
  name: "flour",
  frames: FRAMES,
  caption: 201,
  cues,
  nodes,
  over: ["cloud"],
  make,
};
