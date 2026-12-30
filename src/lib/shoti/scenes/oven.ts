/** Scene 3. He carries the loaves to the oven on his head, slaps them on its wall, and gets them back baked. */
import { inbetween, pace, type Key } from "../../sack/act";
import { brush, type P, type Pose } from "../../sack/draw";
import {
  act,
  corner,
  drawFlame,
  drawHim,
  drawStack,
  poseAt,
  spot,
  STACK_LOAF,
  then,
} from "../actor";
import { drawDust, drawSpecks } from "../dust";
import { stamp } from "../pictures";
import { BOWL, BY_THE_ROW, LOAF_SIZE, ovenNode, ROW, turnedBowl } from "../set";
import { INK, type Ctx } from "../shapes";
import {
  Camera,
  FPS,
  frame,
  GROUND,
  keyed,
  mix,
  ramp,
  Track,
  twos,
  type Box,
  type Cue,
  type Line,
  type Node,
  type Scene,
  type View,
} from "../stage";

const FRAMES = 216;
/** the middle of the oven, and where he stands in front of it */
const OVEN = 1830,
  HOME: P = [1500, GROUND];
const at = (x: number) => x - HOME[0];
/** where the loaves stick to the wall, in the order he puts them there, and how each is turned */
const WALL: [x: number, y: number, tilt: number][] = [
  [OVEN + 212, GROUND - 262, 52],
  [OVEN, GROUND - 362, 0],
  [OVEN - 212, GROUND - 262, -52],
];
const WALL_LOAF = [230, 87];
/** the order they end up in on his head, lowest first */
const PILED = [1, 0, 2];

const WALK = 2,
  ARRIVE = 48;
/** the frame he passes each loaf on the table and takes it on his head */
const SCOOPS = [2, 1, 0].map(
  (i) =>
    WALK +
    Math.round(
      ((ROW[i][0] - 40 - BY_THE_ROW) / (HOME[0] - BY_THE_ROW)) *
        (ARRIVE - WALK),
    ),
);
const STEPS = [8, 14, 20, 26, 32, 38, 44];
/** each slap: the frame he leaves the ground, hits the wall and is down again */
const SLAPS: [leave: number, hit: number, down: number][] = [
    [62, 66, 71],
    [74, 78, 83],
    [85, 88, 92],
  ],
  /** how far he jumps for each, how high, and how far he leans over */
  JUMPS: [x: number, y: number, tilt: number][] = [
    [1836, 150, 1.0],
    [1700, 160, 0.66],
    [1556, 64, 0.3],
  ],
  BETWEEN = 1570;
const BAKES = [102, 112, 122],
  BROWN = 12,
  LEAN_IN = 136,
  UNDER = OVEN - 30,
  HAT = 146,
  FLARE = 158,
  RUN = 160,
  OUT = 168,
  OUT_AT = 1370,
  /** the picture cuts to his burning corner */
  CLOSE = 169,
  NOTICE = 171,
  BLOW = 181,
  WIDE = 187,
  /** the other two leave the wall and land on him */
  POPS: [leave: number, land: number, from: number][] = [
    [191, 197, 0],
    [198, 204, 2],
  ],
  /** the pile has settled; from here the loaves are pictures again */
  RESTS = 211;

export const cues: Cue[] = [
  ...STEPS.map((f, i) => ({ f, type: "step", v: 0.6, x: -0.3 + i * 0.05 })),
  ...SCOOPS.map((f, i) => ({
    f,
    type: "grab",
    v: 0.6 + i * 0.1,
    x: -0.2 + i * 0.1,
  })),
  { f: 14, type: "oven", n: ARRIVE - 14, v: 0.8, x: 0.6 },
  { f: 30, type: "fire", n: FRAMES - 30, v: 0.4, x: 0.4 },
  { f: ARRIVE + 2, type: "cloth", v: 0.5, x: -0.2 },
  ...SLAPS.flatMap(([leave, hit, down], i) => [
    { f: leave, type: "hop", v: 0.9 - i * 0.1, x: -0.1 },
    { f: hit, type: "slap", v: 1 - i * 0.1, x: [0.45, 0.2, 0][i] },
    { f: down, type: "land", v: 0.7 - i * 0.1, x: -0.1 },
  ]),
  { f: 96, type: "step", v: 0.4, x: -0.2 },
  { f: 99, type: "step", v: 0.4, x: -0.25 },
  ...BAKES.flatMap((f, i) => [
    { f, type: "bake", v: 0.8, x: [0.45, 0.2, 0][i] },
    { f: f + BROWN + 4, type: "crackle", v: 0.7, x: [0.45, 0.2, 0][i] },
  ]),
  { f: BAKES[0] + 2, type: "look", v: 0.4, x: -0.25 },
  { f: 130, type: "step", v: 0.5, x: -0.1 },
  { f: 134, type: "step", v: 0.5, x: 0.05 },
  { f: LEAN_IN + 2, type: "look", v: 0.6, x: 0.15 },
  { f: HAT - 3, type: "pop", v: 0.5, x: 0.2 },
  { f: HAT, type: "hat", v: 1, x: 0.2 },
  { f: FLARE, type: "flare", v: 1, x: 0.25 },
  { f: FLARE + 1, type: "singe", v: 0.8, x: 0.2 },
  { f: RUN, type: "step", v: 0.7, x: 0.1 },
  { f: RUN + 2, type: "step", v: 0.7, x: 0 },
  { f: RUN + 4, type: "step", v: 0.7, x: -0.1 },
  { f: RUN + 6, type: "step", v: 0.7, x: -0.2 },
  { f: OUT, type: "skid", v: 0.7, x: -0.3 },
  { f: CLOSE, type: "crackle", n: BLOW - CLOSE, v: 0.5, x: 0.1 },
  { f: NOTICE, type: "look", v: 0.8, x: 0 },
  { f: BLOW - 5, type: "inhale", n: 5, v: 0.7, x: 0 },
  { f: BLOW, type: "blow", v: 1, x: 0 },
  { f: BLOW + 1, type: "singe", n: 10, v: 0.5, x: 0.1 },
  ...POPS.flatMap(([leave, land], i) => [
    { f: leave, type: "pop", v: 0.8, x: i ? 0.1 : 0.5 },
    { f: land, type: "tock", v: 1 - i * 0.1, x: -0.3 },
  ]),
  { f: POPS[1][1] + 1, type: "steam", n: 11, v: 0.5, x: -0.3 },
];

const STAND: Key[1] = {
  h: 100,
  lean: 0,
  bend: 0,
  top: 1,
  bottom: 1,
  la: 0.35,
  ra: 0.35,
  lf: [0, 0],
  rf: [0, 0],
  turn: 0.5,
};
const DOWN: Key[1] = {
  h: 72,
  lean: -6,
  bottom: 1.18,
  top: 1.08,
  la: -0.5,
  ra: -0.5,
  lf: [0, 0],
  rf: [0, 0],
};
const keys: Key[] = [
  [ARRIVE, { ...STAND, h: 90, lean: 12, la: 0.9, ra: 0.9 }, "out"],
  [ARRIVE + 4, { h: 104, lean: -5 }],
  [ARRIVE + 8, STAND],
  [SLAPS[0][0] - 4, { ...DOWN, lean: -12 }, "in"],
  ...SLAPS.flatMap(([leave, hit, down], i): Key[] => [
    [
      leave,
      {
        h: 134,
        lean: 12,
        bottom: 0.8,
        top: 0.88,
        la: 1.1,
        ra: 1.1,
        lf: [-6, 8],
        rf: [-6, 6],
      },
      "out",
    ],
    [hit - 1, { h: 126, lean: 4, la: 1.3, ra: 1.3 }, "in"],
    [hit, { h: 92, top: 1.2, bottom: 0.95, la: 1.5, ra: 1.5 }, "out"],
    [hit + 2, { h: 112, top: 1, la: 0.5, ra: 0.5, lf: [4, -6], rf: [-4, -6] }],
    [down - 1, { h: 118, la: 1.1, ra: 1.1, lf: [0, 5], rf: [0, 5] }, "even"],
    [down, i < 2 ? { ...DOWN, lean: -10 } : DOWN, "out"],
  ]),
  [95, { ...STAND, h: 106, la: 0.8, ra: 0.8 }],
  [99, { ...STAND, la: -0.5, ra: -0.5, lean: -4 }],
  // he watches each one puff up
  ...BAKES.flatMap((f, i): Key[] => [
    [f - 1, { h: 99, lean: -4 + i * 3, la: -0.5, ra: -0.5 }, "in"],
    [f + 2, { h: 108, lean: 8 - i * 3, la: 0.7, ra: 0.7, turn: 0.7 }, "out"],
    [f + 6, { h: 100, la: -0.4, ra: -0.4 }],
  ]),
  [129, { ...STAND, lean: 10 }],
  [LEAN_IN, { h: 108, lean: 18, bend: -8, la: 0.2, ra: 0.6, turn: 0.6 }, "out"],
  [HAT - 4, { h: 120, lean: 10, bend: -10, la: 0.9, ra: 1.0, top: 0.95 }],
  [HAT - 1, { h: 122, lean: 10 }, "in"],
  [
    HAT,
    { h: 60, lean: 0, bend: 0, bottom: 1.28, top: 1.22, la: -0.9, ra: -0.9 },
    "out",
  ],
  [HAT + 3, { h: 70, bottom: 1.2, top: 1.15 }],
  [FLARE - 1, { h: 70 }, "in"],
  [
    FLARE + 1,
    {
      h: 140,
      bottom: 0.76,
      top: 0.84,
      la: 1.5,
      ra: 1.5,
      lf: [0, 8],
      rf: [0, 6],
    },
    "out",
  ],
  [
    RUN,
    {
      h: 104,
      lean: 26,
      bend: -8,
      la: 0.9,
      ra: 1.2,
      top: 1,
      bottom: 1,
      lf: [10, 0],
      rf: [-8, -8],
      turn: 0.5,
    },
  ],
  [RUN + 2, { lf: [-8, -8], rf: [10, 0], h: 98 }],
  [RUN + 4, { lf: [10, 0], rf: [-8, -8], h: 104 }],
  [RUN + 6, { lf: [-8, -8], rf: [10, 0], h: 98 }],
  [OUT, { h: 88, lean: 16, lf: [6, 0], rf: [12, 0], la: 0.6, ra: 0.9 }],
  [NOTICE - 1, { ...STAND, turn: 0.3, ra: 0.7 }, "in"],
  [
    NOTICE + 1,
    { h: 112, lean: -14, bend: 6, turn: 0.9, la: -0.6, ra: 0.9, top: 0.95 },
    "out",
  ],
  // he flaps it, which does not help
  [NOTICE + 4, { ra: 1.4, h: 104, lean: -6 }],
  [NOTICE + 5, { ra: 0.3 }],
  [NOTICE + 6, { ra: 1.4 }],
  [NOTICE + 7, { ra: 0.3 }],
  [BLOW - 5, { h: 100, ra: 0.8, lean: -4, top: 1, bottom: 1 }, "in"],
  [
    BLOW - 1,
    { h: 122, top: 1.32, bottom: 0.9, lean: -16, la: 0.9, ra: 1.0 },
    "in",
  ],
  [
    BLOW,
    { h: 82, top: 0.82, bottom: 1.15, lean: 22, bend: -10, la: -0.4, ra: 0.9 },
    "out",
  ],
  [BLOW + 4, { h: 86, lean: 18 }],
  [BLOW + 8, { ...STAND, h: 96, la: -0.5, ra: 0.2, turn: 0.4 }],
  ...POPS.flatMap(([, land]): Key[] => [
    [land - 2, { ...STAND, h: 104, la: 0.6, ra: 0.6, turn: 0.3 }, "in"],
    [land, { ...DOWN, h: 78, lean: 0 }, "out"],
    [land + 3, { ...STAND, h: 106, turn: 0.2 }],
  ]),
  [RESTS - 1, { ...STAND, turn: 0.2 }],
  [FRAMES - 1, { ...STAND, turn: 0, la: 0.5, ra: 0.5 }],
];
const tilt = keyed([
  [0, 0],
  ...SLAPS.flatMap(([leave, hit, down], i): [number, number][] => [
    [leave, 0.1],
    [hit - 1, JUMPS[i][2]],
    [hit + 1, JUMPS[i][2]],
    [down, 0],
  ]),
]);
/** how far the pile on his head leans over */
const sway = keyed([
  [0, -0.5],
  [ARRIVE - 2, -0.5],
  [ARRIVE + 2, 1.3],
  [ARRIVE + 6, -0.7],
  [ARRIVE + 10, 0.3],
  [ARRIVE + 13, 0],
  [RUN - 1, 0],
  [RUN + 3, 1.2],
  [OUT, 1.0],
  [OUT + 3, -0.6],
  [OUT + 6, 0],
]);
/** how high the fire burns */
const fire = keyed([
  [0, 0.4],
  [92, 0.45],
  [100, 0.75],
  [FLARE - 1, 0.8],
  [FLARE + 2, 1.9],
  [FLARE + 10, 1.2],
  [180, 0.9],
]);

const wallLoaf = ([x, y, turn]: (typeof WALL)[number]): Node => ({
  name: "loaf",
  box: [x, y, ...WALL_LOAF],
  tilt: turn,
  gone: true,
  inside: ["loaf-half", "raw-loaf", "loaf"].map((art, i) => ({
    name: ["half", "raw", "baked"][i],
    art,
    box: [0, 0, ...WALL_LOAF],
    tilt: turn,
  })),
});
export const nodes: Node[] = [
  turnedBowl([BOWL[0] + 330, BOWL[1]]),
  ovenNode(OVEN),
  ...ROW.map(([x, turn]): Node => ({
    name: "row",
    art: "raw-loaf",
    box: [x, GROUND - 34, ...LOAF_SIZE],
    tilt: turn,
    gone: true,
  })),
  ...PILED.map((i) => wallLoaf(WALL[i])),
  { name: "sack", cel: "sack", box: [HOME[0], HOME[1] - 190, 900, 860] },
  { name: "steams", steam: true, box: [OUT_AT, GROUND - 452, 230, 126] },
  { name: "fx", cel: "fx", box: [1500, 60, 1300, 500], sharp: 1.6 },
];

function make(view: View) {
  const shot = (wide: Box, tall: Box, floor = false) =>
    frame(view, view.tall ? tall : wide, { floor, most: 2.5 });
  const atOven = shot([1220, -330, 2340, 300], [1330, -480, 2080, 420]);
  const camera = new Camera(
    shot([330, -60, 1600, 300], [800, -40, 1570, 300], true),
  )
    .move(4, ARRIVE, atOven, "power1.inOut")
    .move(130, HAT - 2, shot([1480, -330, 2200, 300], [1560, -480, 2100, 420]))
    .move(CLOSE, CLOSE, shot([1190, -150, 1570, 130], [1190, -330, 1570, 300]))
    .move(
      WIDE,
      WIDE + 8,
      shot([1205, -200, 2290, 300], [1205, -200, 1880, 300], true),
    );

  const sack = new Track({ x: at(BY_THE_ROW) }).to(WALK, ARRIVE, { x: 0 });
  SLAPS.forEach(([leave, hit, down], i) =>
    sack
      .to(leave, hit, { x: at(JUMPS[i][0]) }, "power1.out")
      .to(leave, hit, { y: -JUMPS[i][1] }, "power2.out")
      .to(hit + 1, down, { x: i < 2 ? at(BETWEEN) : 0 }, "power1.in")
      .to(hit + 1, down, { y: 0 }, "power2.in"),
  );
  sack
    .to(129, LEAN_IN, { x: at(UNDER) }, "power1.inOut")
    .to(RUN, OUT, { x: at(OUT_AT) }, "power1.out");
  const walking = (f: number): Pose => {
    const p = pace(f - WALK, 12, 32, 1),
      dip = Math.max(0, ...SCOOPS.map((s) => 1 - Math.abs(f - s + 1) / 3));
    return {
      ...p,
      h: p.h - 22 * dip,
      la: 0.7,
      ra: 0.7,
      lean: p.lean + 8 * dip,
    };
  };
  const him = act(then(walking, ARRIVE, inbetween(keys)), FRAMES, sack);

  const oven = new Track({ x: 640 }).to(12, ARRIVE - 2, { x: 0 }, "power2.out");
  const flame = () => {
    const t = new Track({ scaleX: 0.7, scaleY: 0.4 });
    [
      [92, 100, 0.9, 0.75],
      [FLARE - 1, FLARE + 2, 1.15, 1.9],
      [FLARE + 2, FLARE + 12, 1, 1.1],
    ].forEach(([f0, f1, sx, sy], i) =>
      t.to(
        f0,
        f1,
        { scaleX: sx, scaleY: sy },
        i === 1 ? "back.out(2)" : "sine.inOut",
      ),
    );
    return t;
  };
  const row = (i: number) => new Track().cut(SCOOPS[2 - i] - 2, { opacity: 0 });

  /** where a loaf lies in the pile on his head once he is out of the oven */
  const onHead = (place: number): P => [OUT_AT, GROUND - 240 - 22 - place * 34];
  const loaf = (k: number) => {
    const i = PILED[k],
      [, hit] = SLAPS[i],
      t = new Track({ opacity: 0, scaleX: 1.35, scaleY: 0.55 })
        .cut(hit, { opacity: 1 })
        .to(hit, hit + 9, { scaleX: 1, scaleY: 1 }, "elastic.out(1,0.4)")
        .to(
          BAKES[i],
          BAKES[i] + 5,
          { scaleX: 1.14, scaleY: 1.3 },
          "back.out(3)",
        )
        .to(
          BAKES[i] + BROWN,
          BAKES[i] + BROWN + 8,
          { scaleY: 1.18 },
          "sine.inOut",
        );
    if (i === 1)
      // the middle one lets go and comes down on him
      return t
        .to(HAT - 3, HAT, { y: GROUND - 150 - WALL[1][1] }, "power2.in")
        .to(HAT - 3, HAT, { x: UNDER + 20 - WALL[1][0], scaleX: 1, scaleY: 1 })
        .cut(HAT, { opacity: 0 })
        .cut(RESTS, {
          opacity: 1,
          x: onHead(0)[0] - WALL[1][0],
          y: onHead(0)[1] - WALL[1][1],
          scaleX: 1.13,
          scaleY: 1.13,
          rotation: -2.3,
        });
    const [leave, land] = POPS.find((p) => p[2] === i)!,
      place = i === 0 ? 1 : 2,
      [hx, hy] = onHead(place),
      spun = -WALL[i][2] + (i ? 360 : -360);
    return t
      .to(leave, land, { x: hx - WALL[i][0], scaleX: 1.13, scaleY: 1.13 })
      .to(leave, leave + 2, { y: -40 }, "power2.out")
      .to(leave + 2, land, { y: hy - WALL[i][1] }, "power2.in")
      .to(leave, land, { rotation: spun }, "power1.out")
      .cut(land, { opacity: 0 })
      .cut(RESTS, { opacity: 1, rotation: spun + (place % 2 ? 1.7 : -2.3) });
  };
  const inner =
    (name: string) =>
    (k: number, i = PILED[k]) =>
      name === "raw"
        ? new Track().to(BAKES[i], BAKES[i] + 7, { opacity: 0 })
        : new Track({ opacity: 0 }).to(
            BAKES[i] + BROWN,
            BAKES[i] + BROWN + 10,
            {
              opacity: 1,
            },
          );

  /** what he has on his head */
  const carried = (f: number): string[] => {
    const raw =
        SCOOPS.filter((s) => f >= s).length -
        SLAPS.filter((s) => f >= s[1]).length,
      baked =
        f < HAT || f >= RESTS ? 0 : 1 + POPS.filter((p) => f >= p[1]).length;
    return [
      ...Array(Math.max(0, raw)).fill("raw-loaf"),
      ...Array(baked).fill("loaf"),
    ];
  };
  const alight = (f: number) => f >= FLARE + 1 && f <= BLOW;

  const drawSack = (x: Ctx, f: number) => {
    const still = f >= FRAMES,
      n = Math.min(f, FRAMES),
      p0 = poseAt(him, n),
      // the pile on his head is pictures by now, so only his corners breathe
      p = still ? { ...p0, la: p0.la + 0.08 * Math.sin((f - FRAMES) / 8) } : p0,
      lean = tilt(n);
    drawHim(x, HOME, p, {
      n: still ? twos(Math.floor(f / 2)) : f,
      speed: him.speed[n],
      tilt: lean,
    });
    // the fire on him
    const glow = fire(n) * ramp(sack.at(n).x + HOME[0], 1200, 1700);
    if (glow > 0.05) {
      x.save();
      x.globalCompositeOperation = "source-atop";
      x.fillStyle = `rgba(255,128,40,${Math.min(0.5, 0.16 * glow)})`;
      x.fillRect(HOME[0] - 20, HOME[1] - 600, 600, 700);
      x.restore();
    }
    const tip = corner(HOME, p, lean, "right");
    if (f >= FLARE + 1) {
      // the corner that caught
      x.fillStyle = INK;
      brush(
        x,
        [
          [tip[0] - 16, tip[1] + 12],
          [tip[0] - 4, tip[1] + 3],
          [tip[0] + 2, tip[1] - 2],
        ],
        11,
        4,
        { from: 0.2, to: 0.6 },
      );
    }
    if (alight(f)) drawFlame(x, tip, f, f < RUN ? 1.5 : 1);
    if (f > BLOW && f < BLOW + 16) {
      const t = f - BLOW,
        wisp: P[] = [];
      for (let k = 0; k <= 10; k++)
        wisp.push([
          tip[0] + 9 * Math.sin(k * 0.9 + t * 0.5) + k * 1.5,
          tip[1] - 6 - k * (3 + t * 0.9) - Math.max(0, t - 8) * 9,
        ]);
      x.fillStyle = INK;
      brush(x, wisp, 5 - t * 0.25, 9, { from: 0.3, to: 0.05, rough: 0.3 });
    }
    // the pile on his head
    const pile = carried(f),
      top = spot(HOME, p, lean, 0, 1),
      lands = [...POPS.map((q) => q[1]), HAT].find((l) => f >= l && f < l + 3),
      press = lands === undefined ? 0 : 1 - (f - lands) / 3;
    x.save();
    x.translate(...top);
    x.rotate(lean);
    drawStack(
      x,
      [0, 2],
      pile,
      sway(n) + 0.25 * Math.sin(f / 3) * (f < ARRIVE ? 1 : 0),
      press,
    );
    x.restore();
    // one on its way up from the table
    SCOOPS.forEach((s, i) => {
      const t = (f - s + 3) / 3;
      if (t < 0 || t >= 1) return;
      const from: P = [ROW[2 - i][0] - sack.at(f).x, GROUND - 34],
        to: P = [top[0], top[1] - 22 - i * 34];
      stamp(
        x,
        "raw-loaf",
        [
          mix(from[0], to[0], t),
          mix(from[1], to[1], t) - 70 * Math.sin(Math.PI * t),
          ...STACK_LOAF,
        ],
        (1 - t) * -1.2,
      );
    });
  };

  const drawFx = (x: Ctx, f: number) => {
    let any = false;
    const dust = (
      from: number,
      px: number,
      size: number,
      len: number,
      seed: number,
    ) => {
      if (f < from || f >= from + len) return;
      any = true;
      drawDust(x, px, GROUND - 6, size, (f - from) / len, seed, 1.2);
    };
    SLAPS.forEach(([, hit, down], i) => {
      dust(down, i < 2 ? BETWEEN : HOME[0], 34, 9, 10 + i);
      if (f >= hit && f < hit + 8) {
        any = true;
        drawSpecks(
          x,
          WALL[i][0],
          WALL[i][1] + 30,
          110,
          50,
          (f - hit) / 8,
          20 + i,
        );
      }
    });
    dust(OUT, OUT_AT + 60, 40, 10, 30);
    return any;
  };

  return {
    camera,
    tracks: [
      [".oven", oven],
      [".flame", flame],
      [".row", row],
      [".loaf", loaf],
      [".raw", inner("raw")],
      [".baked", inner("baked")],
      [".sack", sack],
      [
        ".steams",
        new Track({ opacity: 0 }).to(POPS[1][1], POPS[1][1] + 6, {
          opacity: 1,
        }),
      ],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) =>
      SLAPS.some(([leave, , down]) => f >= leave - 1 && f <= down + 1) ||
      (f >= HAT - 2 && f <= HAT + 2) ||
      (f >= FLARE - 1 && f <= CLOSE + 1) ||
      (f >= NOTICE + 3 && f <= NOTICE + 8) ||
      (f >= BLOW - 1 && f <= BLOW + 2) ||
      POPS.some(([, land]) => f >= land - 1 && f <= land + 2)
        ? f
        : twos(f),
    draw: { sack: drawSack, fx: drawFx },
    rides: { sack },
    leave: [0, 60] as [number, number],
    more: (line: Line, part: HTMLElement) => {
      flicker(line, part);
      steaming(line, part, POPS[1][1]);
    },
  };
}

/** The flames never stand still. */
export const flicker = (line: Line, part: HTMLElement) =>
  part.querySelectorAll(".flicker").forEach((el, i) =>
    line.to(
      el,
      {
        scaleY: 1.16,
        scaleX: 0.93,
        duration: 0.2 + i * 0.03,
        ease: "sine.inOut",
        repeat: -1,
        yoyo: true,
      },
      0,
    ),
  );
/** Steam goes up off the hot loaves, line after line, from a frame on. */
export const steaming = (line: Line, part: HTMLElement, from: number) =>
  part.querySelectorAll(".steam").forEach((el, i) =>
    line.fromTo(
      el,
      { strokeDashoffset: 1.1 },
      {
        strokeDashoffset: -1.1,
        duration: 1.7,
        ease: "none",
        repeat: -1,
        immediateRender: false,
      },
      from / FPS + i * 0.3,
    ),
  );

export const oven: Scene = {
  name: "oven",
  frames: FRAMES,
  caption: 205,
  cues,
  nodes,
  make,
};
