/** Scene 3. He slaps the loaves on the wall of the oven, and one comes back. */
import type { Key } from "../../sack/act";
import { body, brush, drawPuff, type P } from "../../sack/draw";
import { PAL } from "../../sack/kit";
import {
  act,
  arrive,
  breathe,
  crown,
  drawHim,
  hand,
  poseAt,
  SIZE,
} from "../actor";
import { INK, type Ctx } from "../shapes";
import {
  GROUND,
  Track,
  twos,
  type Cue,
  type Line,
  type Scene,
  type View,
} from "../stage";

const FRAMES = 188;
/** how far the fire sends him */
const BOLT = 198;
export const HOME: P = [110, GROUND];
export const OVEN = [0, GROUND - 246, 930, 498];
/** where each loaf sticks, and the tilt of the wall there */
export const WALL: [x: number, y: number, tilt: number][] = [
  [-318, 20, -74],
  [-138, -108, -16],
  [142, -112, 14],
];
/** the loaves wait in a stack; the top one goes first */
const STACK: P[] = [
  [315, 136],
  [315, 184],
  [315, 232],
];
export const FIRE: [x: number, size: number][] = [
  [-196, 0.8],
  [-104, 1.1],
  [0, 1.35],
  [100, 1.05],
  [194, 0.85],
];

const LAND = 30,
  GRABS = [37, 57, 70],
  WINDS = [42, 61, 73],
  THROWS = [48, 65, 76],
  HITS = [51, 68, 79],
  DUST = [84, 87],
  PROUD = 91,
  PEEL = 93,
  DROPS = 106,
  HAT = 112,
  LIFT = 121,
  CROUCH = 129,
  SLAM = 132,
  LETS_GO = 135,
  DOWN = 139,
  FLARE = 154,
  HOPS = [161, 168],
  PATS = [174, 178];

export const cues: Cue[] = [
  { f: 0, type: "rise", n: 20, v: 1, x: 0 },
  { f: 16, type: "fire", n: FRAMES - 16, v: 0.5, x: 0 },
  { f: LAND, type: "land", v: 0.8, x: 0.25 },
  ...GRABS.map((f) => ({ f, type: "grab", v: 0.5, x: 0.55 })),
  ...THROWS.map((f, i) => ({ f, type: "whoosh", v: 0.7 + i * 0.1, x: 0.2 })),
  ...HITS.map((f, i) => ({
    f,
    type: "slap",
    v: 0.8 + i * 0.05,
    x: WALL[i][0] / 450,
  })),
  ...DUST.map((f) => ({ f, type: "step", v: 0.4, x: 0.25 })),
  { f: HAT, type: "slap", v: 0.6, x: 0.25 },
  { f: HAT + 6, type: "look", v: 0.5, x: 0.25 },
  { f: LIFT, type: "grab", v: 0.7, x: 0.25 },
  { f: CROUCH, type: "hop", v: 0.9, x: 0.25 },
  { f: SLAM - 2, type: "whoosh", v: 1, x: 0.3 },
  { f: SLAM, type: "slap", v: 1, x: 0.3 },
  { f: DOWN, type: "land", v: 0.6, x: 0.3 },
  { f: DOWN + 4, type: "look", v: 0.6, x: 0.3 },
  { f: FLARE, type: "flare", v: 1, x: 0.2 },
  { f: FLARE + 1, type: "singe", v: 1, x: 0.3 },
  { f: FLARE + 1, type: "hop", v: 1, x: 0.3 },
  ...HOPS.map((f, i) => ({
    f,
    type: "land",
    v: 0.7 - i * 0.1,
    x: 0.5 + i * 0.2,
  })),
  ...PATS.map((f) => ({ f, type: "step", v: 0.35, x: 0.7 })),
];

const AIM = [-36, -22, 5];
const throwing = (i: number): Key[] => [
  [
    GRABS[i] - 3,
    {
      h: 100,
      lean: 12,
      bend: 0,
      la: 0.3,
      ra: 0.1,
      rl: 36,
      turn: 0.4,
      rot: 0,
      bottom: 1,
    },
  ],
  [
    GRABS[i],
    { h: 97 - i * 6, lean: 26, bend: 6, ra: -0.1 - i * 0.22, rl: 46, la: 0.6 },
    "both",
  ],
  [
    WINDS[i],
    {
      h: 92,
      lean: 22,
      bend: 10,
      ra: 0.8,
      rl: 38,
      la: -0.5,
      rot: 0.13,
      turn: 0.9,
      bottom: 1.1,
    },
  ],
  [THROWS[i] - 3, { h: 84, lean: 30, rot: 0.2, ra: 0.95 }, "in"],
  [
    THROWS[i],
    {
      h: 124,
      lean: AIM[i],
      bend: -6,
      ra: 1.5,
      rl: 46,
      la: -0.8,
      rot: -0.13,
      bottom: 0.86,
      turn: -0.6,
    },
    "out",
  ],
  [
    HITS[i] + 1,
    {
      h: 98,
      lean: AIM[i] * 1.15,
      ra: 0.8,
      rl: 34,
      la: -0.3,
      rot: -0.04,
      bottom: 1,
    },
  ],
];
const keys: Key[] = [
  ...arrive(LAND, -1),
  ...throwing(0),
  ...throwing(1),
  ...throwing(2),
  [
    82,
    { h: 104, lean: 0, bend: 0, la: 0.4, ra: 0.4, rl: 29, rot: 0, turn: -0.2 },
  ],
  [DUST[0] - 1, { la: 1.15, ra: 1.15 }, "in"],
  [DUST[0] + 1, { la: -0.15, ra: -0.15 }, "out"],
  [DUST[1] - 1, { la: 1.1, ra: 1.1 }, "in"],
  [DUST[1] + 1, { la: -0.2, ra: -0.2 }, "out"],
  // chest out, fists on hips, pleased with himself
  [
    PROUD,
    {
      h: 114,
      bend: -13,
      lean: 7,
      top: 1.18,
      bottom: 0.9,
      la: -0.25,
      ra: -0.25,
      lc: 2,
      rc: 2,
      ll: 30,
      rl: 30,
      turn: -0.55,
    },
    "out",
  ],
  [PROUD + 4, { h: 107, lean: 5 }],
  [PROUD + 7, { h: 116, lean: 8 }, "out"],
  [PROUD + 10, { h: 108 }],
  [PROUD + 13, { h: 115, lean: 9, rot: -0.03 }, "out"],
  [PROUD + 17, { h: 110, lean: 7 }],
  [HAT - 1, {}, "hold"],
  [
    HAT,
    {
      h: 68,
      bottom: 1.26,
      top: 1.1,
      la: -0.7,
      ra: -0.7,
      lc: 0,
      rc: 0,
      lean: 0,
      bend: 0,
    },
    "out",
  ],
  [HAT + 4, { h: 80, bottom: 1.12, top: 1.04, la: -0.25, ra: -0.25 }],
  [HAT + 6, { h: 77, la: 0.15, ra: 0.15 }],
  [HAT + 8, { h: 79, la: -0.2, ra: -0.2 }],
  [LIFT - 1, {}],
  [LIFT + 3, { h: 98, bottom: 1, top: 1, la: 1.35, ra: 1.35, ll: 36, rl: 36 }],
  [
    CROUCH - 1,
    { h: 58, bottom: 1.28, top: 1.1, la: 1.2, ra: 1.2, lean: -4 },
    "in",
  ],
  [
    CROUCH + 1,
    {
      h: 126,
      bottom: 0.8,
      top: 0.9,
      la: 1.45,
      ra: 1.45,
      ll: 44,
      rl: 44,
      lean: 6,
      lf: [0, 8],
      rf: [0, 8],
    },
    "out",
  ],
  [SLAM, { h: 110, top: 1.22, la: 1.3, ra: 1.3 }],
  [LETS_GO, { h: 120, top: 1.05 }],
  [
    DOWN - 1,
    {
      h: 126,
      top: 0.9,
      la: 1.0,
      ra: 1.0,
      ll: 29,
      rl: 29,
      lf: [0, 6],
      rf: [0, 6],
    },
    "even",
  ],
  [
    DOWN,
    {
      h: 70,
      bottom: 1.22,
      top: 1.1,
      la: 0,
      ra: 0,
      lf: [0, 0],
      rf: [0, 0],
      lean: 0,
    },
    "out",
  ],
  [
    DOWN + 4,
    {
      h: 106,
      bottom: 1,
      top: 1,
      lean: -10,
      bend: -4,
      la: 1.0,
      ra: 1.0,
      turn: 0.3,
    },
  ],
  [DOWN + 9, { h: 104, lean: -9, la: 0.9, ra: 0.95 }],
  [FLARE - 3, { h: 102, lean: 0, bend: 0, la: -0.3, ra: -0.3, turn: -0.3 }],
  [FLARE, {}, "hold"],
  [
    FLARE + 1,
    {
      h: 142,
      bottom: 0.7,
      top: 0.82,
      la: 1.5,
      ra: 1.5,
      ll: 34,
      rl: 34,
      lean: 4,
    },
    "out",
  ],
  [
    FLARE + 3,
    {
      h: 120,
      lean: 30,
      bend: 4,
      la: -0.9,
      ra: -0.9,
      ll: 29,
      rl: 29,
      lf: [-8, 6],
      rf: [-8, 4],
      turn: 0.5,
    },
  ],
  [
    HOPS[0] - 1,
    { h: 100, lean: 16, la: 0.2, ra: 0.2, lf: [4, -5], rf: [-4, -7] },
    "even",
  ],
  [HOPS[0], { h: 68, lean: 12, bottom: 1.2, lf: [0, 0], rf: [0, 0] }, "out"],
  [
    HOPS[0] + 1,
    {
      h: 124,
      lean: 28,
      la: -0.9,
      ra: -0.9,
      bottom: 0.82,
      lf: [-8, 6],
      rf: [-8, 4],
    },
  ],
  [
    HOPS[1] - 1,
    { h: 112, lean: 4, la: 1.1, ra: 1.1, lf: [4, 5], rf: [4, 5] },
    "even",
  ],
  [
    HOPS[1],
    {
      h: 68,
      bottom: 1.24,
      lean: -6,
      la: -0.2,
      ra: -0.2,
      lf: [0, 0],
      rf: [0, 0],
    },
    "out",
  ],
  [HOPS[1] + 4, { h: 108, bottom: 1, lean: -10, la: 1.1, ra: 0.2, turn: -0.5 }],
  [PATS[0], { la: 0.3 }, "out"],
  [PATS[0] + 2, { la: 1.2, h: 104 }],
  [PATS[1], { la: 0.35 }, "out"],
  [PATS[1] + 2, { la: 1.05, lean: -12, h: 98 }],
  [PATS[1] + 7, { la: 0.75, lean: -9, h: 99, ra: 0.1 }],
];

function make(view: View) {
  const sack = new Track({ x: view.w + 190 - HOME[0], y: -150 })
    .to(LAND - 14, LAND, { x: 0 })
    .to(LAND - 14, LAND - 9, { y: -240 }, "power2.out")
    .to(LAND - 9, LAND, { y: 0 }, "power2.in")
    .to(CROUCH, SLAM, { x: 30, y: -112 }, "power2.out")
    .to(LETS_GO, DOWN, { y: 0 }, "power2.in")
    .to(FLARE + 2, HOPS[1], { x: BOLT }, "power2.out")
    .to(FLARE + 1, FLARE + 4, { y: -86 }, "power2.out")
    .to(FLARE + 4, HOPS[0], { y: 0 }, "power2.in")
    .to(HOPS[0], HOPS[0] + 3, { y: -44 }, "power2.out")
    .to(HOPS[0] + 3, HOPS[1], { y: 0 }, "power2.in");
  const him = act(keys, FRAMES, sack);
  const pose = (f: number) => poseAt(him, f);
  const held = (f: number): P => {
    const [x, y] = hand(HOME, sack, pose(f), f, "right");
    return [x + 6, y - 8];
  };
  const onHead = (f: number): P => {
    const [x, y] = crown(HOME, sack, pose(f), f);
    return [x, y - 26];
  };

  const loaf = (i: number) => {
    const [wx, wy, tilt] = WALL[i],
      from = STACK[i],
      wind = held(WINDS[i]),
      let_go = held(THROWS[i]);
    const t = new Track({ x: from[0] - wx, y: from[1] - wy, rotation: -tilt })
      .to(
        GRABS[i],
        WINDS[i],
        { x: wind[0] - wx, y: wind[1] - wy, rotation: -tilt + 40 },
        "power2.out",
      )
      .to(
        THROWS[i] - 3,
        THROWS[i],
        { x: let_go[0] - wx, y: let_go[1] - wy, rotation: -tilt - 30 },
        "power2.in",
      )
      .to(THROWS[i], HITS[i], { x: 0, y: 0, rotation: 0 });
    if (i < 2) return t;
    const hat = onHead(HAT),
      settled = onHead(HAT + 4),
      lifted = onHead(LIFT + 3),
      low = onHead(CROUCH - 1);
    return t
      .to(PEEL, DROPS, { rotation: 42, x: 10, y: 34 }, "power2.in")
      .to(
        DROPS,
        HAT,
        { x: hat[0] - wx, y: hat[1] - wy, rotation: -tilt },
        "power2.in",
      )
      .to(HAT, HAT + 4, { y: settled[1] - wy }, "power2.out")
      .to(LIFT, LIFT + 3, { y: lifted[1] - 16 - wy }, "power2.out")
      .to(LIFT + 4, CROUCH - 1, { y: low[1] - 16 - wy }, "power2.in")
      .to(CROUCH, SLAM, { x: 0, y: 0, rotation: 0 }, "power2.out");
  };
  const splat = (i: number) => {
    const t = new Track()
      .to(HITS[i], HITS[i] + 1, { scaleX: 1.3, scaleY: 0.5 })
      .to(
        HITS[i] + 1,
        HITS[i] + 17,
        { scaleX: 1, scaleY: 1 },
        "elastic.out(1,0.35)",
      );
    if (i < 2) return t;
    return t
      .to(HAT, HAT + 1, { scaleX: 1.15, scaleY: 0.7 })
      .to(HAT + 1, HAT + 9, { scaleX: 1, scaleY: 1 }, "elastic.out(1,0.4)")
      .to(SLAM, SLAM + 1, { scaleX: 1.4, scaleY: 0.42 })
      .to(SLAM + 1, SLAM + 19, { scaleX: 1, scaleY: 1 }, "elastic.out(1,0.3)");
  };
  const oven = new Track({ y: Math.max(view.h + 250, 520) }).to(
    0,
    20,
    { y: 0 },
    "power2.out",
  );
  const flame = (i: number) =>
    new Track({ scaleX: 0.5, scaleY: 0 })
      .to(14 + i * 2, 28 + i * 2, { scaleX: 1, scaleY: 1 }, "back.out(2)")
      .to(FLARE, FLARE + 2, { scaleX: 1.35, scaleY: 2.2 }, "power2.out")
      .to(FLARE + 2, FLARE + 16, { scaleX: 1, scaleY: 1 }, "power2.inOut");

  const corner = (f: number): P => hand(HOME, sack, pose(f), f, "left");
  const drawSack = (x: Ctx, f: number) => {
    const at = Math.min(f, FRAMES),
      p = f >= FRAMES ? breathe(pose(at), f) : pose(at);
    drawHim(x, HOME, p, { n: f, speed: him.speed[at] });
    if (at <= FLARE) return;
    // the corner the fire caught
    const tip = body(p).tl;
    x.fillStyle = INK;
    x.beginPath();
    x.ellipse(
      HOME[0] + tip[0] * SIZE + 8,
      HOME[1] + tip[1] * SIZE + 5,
      20,
      15,
      0.6,
      0,
      7,
    );
    x.fill();
  };
  const drawFx = (x: Ctx, f: number) => {
    let any = false;
    const puff = (
      px: number,
      py: number,
      size: number,
      from: number,
      len: number,
      seed: number,
      spread = 1,
    ) => {
      if (f < from || f >= from + len) return;
      any = true;
      drawPuff(x, px, py, size, (f - from) / len, f, seed, PAL, { spread });
    };
    puff(-430, GROUND, 70, 12, 16, 1, 1.4);
    puff(430, GROUND, 70, 12, 16, 2, 1.4);
    puff(HOME[0], GROUND, 54, LAND, 14, 3);
    HITS.forEach((h, i) => puff(WALL[i][0], WALL[i][1] + 30, 54, h, 12, 4 + i));
    DUST.forEach((d, i) => {
      puff(
        hand(HOME, sack, pose(d), d, "left")[0],
        GROUND - 150,
        24,
        d,
        9,
        8 + i,
      );
      puff(
        hand(HOME, sack, pose(d), d, "right")[0],
        GROUND - 150,
        24,
        d,
        9,
        10 + i,
      );
    });
    puff(onHead(HAT)[0], onHead(HAT)[1] + 30, 50, HAT, 12, 12, 1.6);
    puff(WALL[2][0], WALL[2][1] + 36, 90, SLAM, 14, 13, 1.3);
    puff(HOME[0] + 30, GROUND, 40, DOWN, 12, 14);
    HOPS.forEach((h, i) =>
      puff(HOME[0] + sack.at(h).x, GROUND, 40, h, 12, 15 + i),
    );
    // a line of smoke climbs from the corner
    if (f > FLARE + 1) {
      any = true;
      const [cx, cy] = corner(Math.min(f, FRAMES)),
        t = f * 0.3,
        grown = Math.min(1, (f - FLARE) / 14),
        smoke: P[] = [];
      for (let i = 0; i <= 14; i++) {
        const s = i / 14;
        smoke.push([
          cx - 6 + Math.sin(s * 6.5 - t) * 13 * s,
          cy - 10 - s * 120 * grown,
        ]);
      }
      x.fillStyle = INK;
      brush(x, smoke, 6, twos(f), { from: 0.9, to: 0.05 });
    }
    return any;
  };

  return {
    tracks: [
      [".oven", oven],
      [".flame", flame],
      [".dough", loaf],
      [".splat", splat],
      [".sack", sack],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) => (Math.hypot(...him.speed[f]) > 9 ? f : twos(f)),
    draw: { sack: drawSack, fx: drawFx },
    rides: { sack },
    leave: [HOME[0] + BOLT, GROUND - 100] as [number, number],
    more: (line: Line, part: HTMLElement) =>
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
          1,
        ),
      ),
  };
}

export const oven: Scene = {
  name: "oven",
  frames: FRAMES,
  caption: 54,
  cues,
  fit: { w: 480, h: 530, most: 1.4 },
  make,
};
