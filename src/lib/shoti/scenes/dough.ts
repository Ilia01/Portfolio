/** Scene 2. The dough rises under him, and he hauls it out of the bowl into three loaves. */
import type { Key } from "../../sack/act";
import type { P } from "../../sack/draw";
import {
  act,
  CLOTH_FLAT,
  CLOTH_SIZE,
  drawCloth,
  drawDrape,
  drawHim,
  hand,
  poseAt,
  spot,
} from "../actor";
import { drawDust, drawSpecks } from "../dust";
import {
  BOWL,
  bowlNodes,
  BY_THE_ROW,
  dustedLetters,
  LIP,
  LOAF_SIZE,
  DRAPE,
  DRAPED,
  doughHalf,
  ROW,
  turnedBowl,
} from "../set";
import {
  dome,
  domePiece,
  mass,
  strand,
  strandPiece,
  type Ctx,
} from "../shapes";
import {
  Camera,
  clamp,
  frame,
  GROUND,
  keyed,
  mix,
  ramp,
  Track,
  twos,
  type Box,
  type Cue,
  type Node,
  type Scene,
  type View,
} from "../stage";

const FRAMES = 204;
/** his feet at the end; as a cloth he is drawn about his middle */
const HOME: P = [BY_THE_ROW, GROUND],
  CLOTH: P = [HOME[0] + 120, HOME[1] - 14];
const at = (x: number) => x - HOME[0];

/** each breath of the dough: from, to, how far up it gets and where it sinks back to */
const RISES = [
    [12, 20, 45, 33],
    [28, 36, 92, 76],
    [44, 53, 160, 146],
  ],
  WAKE = 59,
  PEER = 63,
  SLIDE = 67,
  LAND = 75,
  UP = 82,
  INHALE = 83,
  POP = 94,
  GRAB = 105,
  /** a skidding step lands on each */
  HAULS = [111, 117, 123, 129],
  DRAG = 121,
  LOOK_BACK = 131,
  HELD = 136,
  SNAP = 149,
  SLAPS = [154, 163, 169],
  /** the bowl comes down on its rim, rattles and lies still */
  BOWL_DOWN = 159,
  BOWL_STILL = 172;
/** where he stands: asleep he is carried, then by the bowl, hauling, and at each slap */
const STOOD = 560,
  AT_BOWL = 474,
  HELD_AT = 950,
  SLAPPED_AT = [1010, 960, BY_THE_ROW];
const BOWL_DRAGGED = 190,
  BOWL_ENDS = 330;

export const cues: Cue[] = [
  ...RISES.map(([f, to], i) => ({
    f,
    type: "rise",
    n: to - f,
    v: 0.5 + i * 0.2,
    x: -0.3,
  })),
  { f: RISES[2][0] + 4, type: "creak", n: 6, v: 0.5, x: -0.3 },
  { f: WAKE, type: "wake", v: 0.7, x: -0.3 },
  { f: PEER, type: "look", v: 0.6, x: -0.3 },
  { f: SLIDE, type: "cloth", n: LAND - SLIDE, v: 0.7, x: -0.2 },
  { f: LAND, type: "land", v: 0.4, x: -0.1 },
  { f: LAND + 3, type: "cloth", n: UP - LAND - 3, v: 0.5, x: -0.1 },
  { f: INHALE, type: "inhale", n: POP - INHALE, v: 0.9, x: -0.1 },
  { f: POP, type: "pop", v: 1, x: -0.1 },
  { f: 100, type: "step", v: 0.6, x: -0.15 },
  { f: 103, type: "step", v: 0.6, x: -0.2 },
  { f: GRAB, type: "grab", v: 0.9, x: -0.25 },
  { f: GRAB + 2, type: "stretch", n: HELD - GRAB - 2, v: 0.9, x: 0 },
  ...HAULS.map((f, i) => ({ f, type: "skid", v: 0.6 + i * 0.1, x: i * 0.1 })),
  { f: DRAG, type: "push", n: HELD - DRAG, v: 0.7, x: -0.3 },
  { f: LOOK_BACK, type: "look", v: 0.6, x: 0.3 },
  { f: HELD, type: "tremble", n: SNAP - HELD, v: 0.8, x: 0.1 },
  { f: HELD + 5, type: "creak", n: 6, v: 0.7, x: -0.2 },
  { f: SNAP, type: "snap", v: 1, x: -0.2 },
  { f: SNAP + 1, type: "whip", n: 4, v: 1, x: 0.3 },
  { f: SLAPS[0], type: "slap", v: 1, x: 0.7 },
  { f: SNAP + 1, type: "spin", n: BOWL_DOWN - SNAP - 1, v: 0.8, x: -0.4 },
  { f: BOWL_DOWN, type: "clunk", v: 0.9, x: -0.4 },
  {
    f: BOWL_DOWN + 1,
    type: "spin",
    n: BOWL_STILL - BOWL_DOWN - 1,
    v: 0.6,
    x: -0.4,
  },
  { f: SLAPS[1] - 2, type: "whip", n: 2, v: 0.8, x: 0.4 },
  { f: SLAPS[1], type: "slap", v: 0.9, x: 0.5 },
  { f: SLAPS[2] - 2, type: "whip", n: 2, v: 0.8, x: 0.3 },
  { f: SLAPS[2], type: "slap", v: 0.85, x: 0.35 },
  { f: BOWL_STILL, type: "clunk", v: 0.5, x: -0.4 },
  { f: 181, type: "cloth", v: 0.5, x: 0 },
];

const HAUL: Key[1] = {
  h: 104,
  lean: 46,
  bend: 10,
  turn: 0.6,
  la: 0.25,
  ra: -0.6,
  ll: 36,
  top: 1,
  bottom: 1,
};
const SLAP: Key[1] = {
    h: 78,
    lean: 64,
    bend: 24,
    la: -0.9,
    ra: -0.7,
    top: 1.08,
    bottom: 1.1,
    lf: [0, 0],
    rf: [0, 0],
  },
  /** the rest of the dough hugged to his front with both corners */
  HUG: Key[1] = {
    h: 106,
    lean: -8,
    bend: -4,
    la: -0.7,
    ra: -0.7,
    lc: -1.5,
    rc: -1.5,
    ll: 38,
    rl: 38,
    top: 1.05,
    bottom: 0.96,
    turn: 0.5,
  },
  /** and swung up over his head to be thrown down */
  SWUNG: Key[1] = {
    ...HUG,
    h: 124,
    lean: -30,
    la: 1.2,
    ra: 1.3,
    lc: 0,
    rc: 0,
    ll: 29,
    rl: 29,
  };
const keys: Key[] = [
  [LAND, { h: 100, la: -0.2, ra: -0.2 }, "hold"],
  [UP, { h: 96, la: -1.0, ra: -1.0, lean: 4 }],
  // he fills himself with air
  [
    POP - 1,
    { h: 130, top: 1.4, bottom: 0.85, la: 0.9, ra: 0.9, lean: 0 },
    "in",
  ],
  [POP, { h: 82, top: 1.15, bottom: 1.2, la: 1.3, ra: 1.3 }, "out"],
  [POP + 2, { h: 110, top: 0.95, bottom: 0.92, la: 0.9, ra: 0.9 }],
  [POP + 4, { h: 100, top: 1, bottom: 1, la: 0.35, ra: 0.35, turn: -0.4 }],
  [POP + 7, { lean: -14, lf: [-6, -6] }],
  [
    GRAB - 2,
    {
      h: 96,
      lean: -36,
      la: 0.6,
      ra: 0.3,
      ll: 36,
      rl: 36,
      turn: -0.7,
      lf: [0, 0],
    },
    "in",
  ],
  [GRAB, { h: 86, lean: -54, bend: -6, la: 0.1, ra: -0.2 }, "out"],
  [GRAB + 3, { h: 98, lean: -6, turn: 0.2, la: 0.5, ra: 0.2, rl: 29 }],
  ...HAULS.flatMap((f): Key[] => [
    [f - 3, { ...HAUL, h: 92, lean: 34, lf: [-10, 0], rf: [14, -10] }, "in"],
    [f, { ...HAUL, h: 108, lean: 56, lf: [-22, 0], rf: [8, 0] }, "out"],
  ]),
  [LOOK_BACK + 1, { turn: -0.6, lean: 30, h: 100, bend: 0 }],
  [LOOK_BACK + 3, { turn: -0.6, lean: 32 }],
  [
    HELD,
    {
      turn: 0.5,
      lean: 92,
      h: 124,
      bend: 20,
      la: 0.5,
      ra: -0.9,
      top: 0.95,
      bottom: 0.9,
      lf: [-24, 0],
      rf: [-6, 0],
    },
  ],
  [SNAP, { lean: 98, h: 126 }, "out"],
  [
    SNAP + 2,
    {
      h: 122,
      lean: 30,
      bend: -10,
      la: 1.2,
      ra: 1.5,
      lf: [-10, -8],
      rf: [6, -4],
    },
    "in",
  ],
  [SLAPS[0], { ...SLAP, lc: 0, rc: 0, ll: 29, rl: 29 }, "out"],
  [SLAPS[0] + 4, HUG],
  [SLAPS[1] - 4, HUG],
  [SLAPS[1] - 2, SWUNG, "in"],
  [SLAPS[1], SLAP, "out"],
  [SLAPS[1] + 3, HUG],
  [SLAPS[2] - 2, SWUNG, "in"],
  [SLAPS[2], SLAP, "out"],
  [
    SLAPS[2] + 6,
    {
      h: 104,
      lean: 0,
      bend: 0,
      la: 0.3,
      ra: 0.3,
      top: 1,
      bottom: 1,
      turn: 0.3,
    },
  ],
  [181, { h: 96, la: -0.3, ra: -0.3 }],
  [187, { h: 103, la: 0.8, ra: 0.8, turn: 0 }],
  [193, { h: 100, la: 0.35, ra: 0.35 }],
];

/** the cloth: how it lies, how far its middle is pushed up, and his two top corners */
/** how far the dough holds him up in the middle */
const tent = keyed([
  [0, DRAPE],
  [RISES[2][1], DRAPE - 26],
]);
/** sliding off: how he lies, how far his middle is pushed up, and his two top corners */
const lie = keyed([
    [SLIDE, 1.72],
    [SLIDE + 3, 2.3],
    [SLIDE + 5, 2.5],
    [LAND, 1.57],
  ]),
  arch = keyed([
    [SLIDE, -36],
    [SLIDE + 4, -10],
    [LAND - 1, 16],
    [LAND, 0],
  ]),
  ears = keyed([
    [SLIDE, 0.6],
    [LAND, -0.2],
  ]);
/** sliding off he turns edge on, and lies on the table as thin as he will stand up */
const face = keyed([
    [SLIDE, CLOTH_FLAT],
    [LAND, 0.17],
  ]),
  long = keyed([
    [SLIDE, CLOTH_SIZE],
    [LAND, 1],
  ]);
const tilt = keyed([
    [LAND, 1.57],
    [LAND + 2, 1.5],
    [UP, 0],
  ]),
  girth = keyed([
    [LAND, 0.16],
    [UP, 0.2],
    [POP - 1, 0.46],
    [POP, 1.2],
    [POP + 2, 0.94],
    [POP + 4, 1],
  ]);
/** the loose end of the dough once the bowl has let go of it: over his head and down on the table */
const FREE_END: P[] = [
  [BOWL[0] + BOWL_DRAGGED + 60, GROUND - 190],
  [720, GROUND - 430],
  [1010, GROUND - 610],
  [1290, GROUND - 540],
  [1470, GROUND - 310],
  [ROW[0][0] + 110, GROUND - 40],
];

export const nodes: Node[] = [
  ...dustedLetters(),
  ...bowlNodes(true, { over: true }),
  turnedBowl([BOWL[0] + BOWL_ENDS, BOWL[1]], true),
  ...ROW.map(([x, tilt]): Node => ({
    name: "loaf",
    art: "raw-loaf",
    box: [x, GROUND - 34, ...LOAF_SIZE],
    origin: [50, 80],
    tilt,
  })),
  { name: "sack", cel: "sack", box: [HOME[0], HOME[1] - 150, 800, 760] },
  { name: "dough", cel: "dough", box: [790, -40, 1640, 680], sharp: 1.8 },
  { name: "fx", cel: "fx", box: [840, 150, 1500, 300], sharp: 1.6 },
];

function make(view: View) {
  const shot = (wide: Box, tall: Box, floor = false) =>
    frame(view, view.tall ? tall : wide, { floor, most: 2.5 });
  const camera = new Camera(
    shot([-840, -30, 480, 300], [-190, -30, 470, 300], true),
  )
    .move(4, 26, shot([-50, -200, 570, 300], [0, -330, 480, 400]))
    .move(60, 80, shot([40, -180, 830, 300], [150, -330, 760, 400]))
    .move(GRAB, HELD - 2, shot([170, -150, 1140, 300], [300, -330, 1100, 400]))
    .move(
      SNAP - 1,
      SNAP + 7,
      shot([330, -420, 1600, 300], [820, -400, 1570, 400]),
      "power2.out",
    )
    .move(174, 192, shot([330, -60, 1600, 300], [800, -40, 1570, 300], true));

  const asleep: P = [DRAPED[0] - CLOTH[0], DRAPED[1] - CLOTH[1]];
  const sack = new Track({ x: asleep[0], y: asleep[1] });
  RISES.forEach(([from, to, up, back]) =>
    sack
      .to(from, to, { y: asleep[1] - up }, "sine.inOut")
      .to(to, to + 6, { y: asleep[1] - back }, "sine.inOut"),
  );
  sack
    .to(SLIDE, LAND, { x: at(STOOD) }, "power1.in")
    .to(SLIDE, LAND, { y: 0 }, "power2.in")
    .to(POP + 4, GRAB - 1, { x: at(AT_BOWL) }, "power1.inOut");
  HAULS.forEach((f, i) =>
    sack.to(
      f - 3,
      f + 2,
      { x: at(mix(AT_BOWL, HELD_AT, (i + 1) / HAULS.length)) },
      "power2.out",
    ),
  );
  sack
    .to(SNAP, SLAPS[0], { x: at(SLAPPED_AT[0]) }, "power2.out")
    .to(SLAPS[0] + 1, SLAPS[1] - 2, { x: at(SLAPPED_AT[1]) }, "power1.inOut")
    .to(SLAPS[1] + 1, SLAPS[2] - 1, { x: 0 }, "power1.inOut");
  const him = act(keys, FRAMES, sack);

  const bowl = new Track()
    .to(DRAG, HELD, { x: BOWL_DRAGGED }, "power1.in")
    .to(DRAG, HELD, { rotation: 15 }, "power1.out")
    // let go of, it jumps, turns over and comes down on its rim
    .to(SNAP, BOWL_DOWN, { x: BOWL_ENDS }, "power1.out")
    .to(SNAP, SNAP + 5, { y: -200 }, "power2.out")
    .to(SNAP + 5, BOWL_DOWN, { y: 0 }, "power2.in")
    .to(SNAP, BOWL_DOWN, { rotation: 200 })
    .cut(SNAP + 5, { opacity: 0 });
  const turned = new Track({ opacity: 0, rotation: -80, y: -200, x: -65 })
    .cut(SNAP + 5, { opacity: 1 })
    .to(SNAP + 5, BOWL_DOWN, { x: 0 }, "none")
    .to(SNAP + 5, BOWL_DOWN, { y: 0 }, "power2.in")
    .to(SNAP + 5, BOWL_DOWN, { rotation: 20 })
    .to(BOWL_DOWN, BOWL_DOWN + 4, { rotation: -12 }, "sine.inOut")
    .to(BOWL_DOWN + 4, BOWL_DOWN + 7, { rotation: 7 }, "sine.inOut")
    .to(BOWL_DOWN + 7, BOWL_DOWN + 10, { rotation: -3 }, "sine.inOut")
    .to(BOWL_DOWN + 10, BOWL_STILL, { rotation: 0 }, "sine.inOut");
  const loaf = (i: number) =>
    new Track({ opacity: 0, scaleX: 1.3, scaleY: 0.5 })
      .cut(SLAPS[i], { opacity: 1 })
      .to(
        SLAPS[i],
        SLAPS[i] + 10,
        { scaleX: 1, scaleY: 1 },
        "elastic.out(1,0.4)",
      );

  /** how far the dough has risen above the rim */
  const risen = (f: number) => {
    const g = Math.min(f, SLIDE);
    return (
      BOWL[1] +
      LIP -
      (CLOTH[1] + sack.at(g).y) -
      1.2 * tent(g) * CLOTH_SIZE -
      14
    );
  };
  const drawInside = (x: Ctx, f: number) => {
    if (f >= GRAB) return false;
    const up =
        risen(f) +
        (f > SLIDE
          ? 14 * Math.sin((f - SLIDE) / 2) * Math.exp((SLIDE - f) / 6)
          : 0),
      grown = clamp((up - 90) / 150);
    dome(x, 0, LIP, doughHalf(grown), up, 16 * grown);
  };

  const drawSack = (x: Ctx, f: number) => {
    if (f < SLIDE) {
      // asleep on the dough: he rises with it, and his hem follows a beat late
      const up = risen(f),
        grown = clamp((up - 90) / 150),
        at = sack.at(f),
        peer = ramp(f, PEER - 1, SLIDE);
      drawDrape(
        x,
        BOWL[0] + 46 * peer - at.x,
        BOWL[1] + LIP - up - 10 - at.y,
        doughHalf(grown),
        up,
        f,
        {
          // one corner comes up as he wakes, then the other, and both hang over the side to look
          ears: [
            ramp(f, WAKE - 1, WAKE + 1) * (1 - 0.7 * peer),
            ramp(f, WAKE + 2, WAKE + 4) * (1 - peer),
          ],
          swing:
            clamp((risen(f - 5) - risen(f - 3)) / 5, -1.5, 1.5) + 1.2 * peer,
          tight: grown,
        },
      );
      return;
    }
    if (f < LAND) {
      // he starts from the crown of the dough
      const off = 1 - ramp(f, SLIDE, SLIDE + 5);
      drawCloth(
        x,
        [CLOTH[0] + 30 * off, CLOTH[1] - 24 * off],
        lie(f),
        {
          bend: arch(f),
          la: ears(f) * 0.6 - 0.1,
          ra: ears(f),
          lf: [0, 3],
          rf: [0, -3],
        },
        f,
        face(f),
        long(f),
      );
      return;
    }
    const still = f >= FRAMES,
      n = Math.min(f, FRAMES),
      p = poseAt(him, n),
      shake = f >= HELD && f < SNAP ? 2.5 * Math.sin(f * 2.4) : 0,
      breath = still ? 1.6 * Math.sin((f - FRAMES) / 8) : 0;
    drawHim(
      x,
      HOME,
      { ...p, lean: p.lean + shake, h: p.h + breath },
      {
        n: still ? twos(Math.floor(f / 2)) : f,
        speed: him.speed[n],
        tilt: tilt(f),
        girth: girth(f),
      },
    );
  };

  const grip = (f: number, side: "left" | "right") =>
    hand(HOME, sack, poseAt(him, f), f, side);
  /** points along a bent line from a to b, pushed out by bow at its middle */
  const bowed = (a: P, b: P, bow: P, count = 22): P[] =>
    Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count,
        k = 4 * t * (1 - t);
      return [mix(a[0], b[0], t) + bow[0] * k, mix(a[1], b[1], t) + bow[1] * k];
    });
  const drawDough = (x: Ctx, f: number) => {
    if (f < GRAB || f > SLAPS[2]) return false;
    if (f < SNAP) {
      // pulled over the rim: what is left sags in the bowl, and the rest thins as it gets longer
      const p = ramp(f, GRAB + 1, HELD) ** 1.2,
        was = bowl.at(f),
        bx = BOWL[0] + was.x,
        lip = BOWL[1] + LIP,
        turn = (was.rotation * Math.PI) / 180,
        about: P = [bx, BOWL[1] + 82],
        hit = f < GRAB + 2 ? 0.9 : 1,
        high = mix(risen(GRAB), 40, p ** 0.7) * hit,
        half = mix(194, 150, p),
        lean = 110 * Math.min(1, p * 4) * (1 - 0.4 * p),
        to = grip(f, "left"),
        tremble = f >= HELD ? 3 * Math.sin(f * 2.9) : 0,
        c = Math.cos(turn),
        s = Math.sin(turn),
        // where the strand leaves the lump
        rx = bx + lean + half * 0.3,
        ry = lip - high * 0.62,
        root: P = [
          about[0] + (rx - about[0]) * c - (ry - about[1]) * s,
          about[1] + (rx - about[0]) * s + (ry - about[1]) * c,
        ],
        thick = Math.min(high * 0.36, mix(84, 34, p)),
        thin = mix(50, 9, p);
      mass(
        x,
        [
          domePiece(bx, lip, half, high, 16 * (1 - p), lean, turn, about),
          strandPiece(
            bowed(root, to, [0, mix(-24, 6, p) + tremble]),
            (t) =>
              thin +
              (thick - thin) * (1 - t) ** (2 + 5 * p) +
              16 * Math.exp(-(((1 - t) / 0.06) ** 2)),
          ),
        ],
        f,
      );
      return;
    }
    if (f < SLAPS[0]) {
      // let go of, it whips over him
      const t = f - SNAP,
        end = FREE_END[Math.min(t, FREE_END.length - 1)],
        from = grip(f, "right");
      strand(
        x,
        bowed(from, end, [0, -170 + t * 26]),
        (u) => 13 + 34 * u ** 3 + 8 * Math.exp(-((u / 0.08) ** 2)),
        f,
      );
      return;
    }
    // what he still has, between his hands, and thrown down
    const next = f < SLAPS[1] ? 1 : 2,
      right = grip(f, "right"),
      size = next === 1 ? 34 : 26;
    if (f >= SLAPS[next] - 2) {
      if (f >= SLAPS[next]) return false;
      // thrown down: the dough goes first and pulls out long behind
      const [lx] = ROW[next],
        there = f === SLAPS[next] - 1,
        to: P = there
          ? [lx + 60, GROUND - 46]
          : [right[0] + 150, right[1] - 190];
      strand(
        x,
        bowed([right[0], right[1] + 6], to, there ? [120, -90] : [-30, -60]),
        (u) => size * (0.34 + 0.9 * u ** 2),
        f,
      );
      return;
    }
    // a ball of it against his front
    const moved = sack.at(f),
      [cx, cy] = spot(HOME, poseAt(him, f), 0, 0.12, 0.7),
      mx = cx + moved.x,
      my = cy + moved.y;
    strand(
      x,
      bowed([mx - size * 0.7, my + 4], [mx + size * 0.7, my - 4], [0, -3], 8),
      (u) => size * (1.05 + 0.3 * Math.sin(Math.PI * u)),
      f,
    );
  };

  const drawFx = (x: Ctx, f: number) => {
    let any = false;
    const dust = (
      from: number,
      px: number,
      size: number,
      len: number,
      seed: number,
      spread = 1.3,
    ) => {
      if (f < from || f >= from + len) return;
      any = true;
      drawDust(x, px, GROUND - 6, size, (f - from) / len, seed, spread);
    };
    dust(LAND, STOOD + 120, 40, 10, 3, 1.6);
    HAULS.forEach((h, i) =>
      dust(h, mix(AT_BOWL, HELD_AT, (i + 1) / 4) - 50, 26, 8, 10 + i, 0.9),
    );
    SLAPS.forEach((s, i) => {
      dust(s, ROW[i][0], 60, 12, 20 + i, 2.6);
      if (f >= s && f < s + 9) {
        any = true;
        drawSpecks(x, ROW[i][0], GROUND - 20, 150, 60, (f - s) / 9, 30 + i);
      }
    });
    dust(BOWL_DOWN, BOWL[0] + BOWL_ENDS + 120, 40, 10, 40, 1);
    return any;
  };

  return {
    camera,
    tracks: [
      [".pile", new Track().to(6, 14, { opacity: 0 })],
      [".bowl", bowl],
      [".turned", turned],
      [".loaf", loaf],
      [".sack", sack],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) =>
      (f >= SLIDE && f <= LAND + 2) ||
      (f >= POP - 2 && f <= POP + 4) ||
      (f >= HELD && f <= BOWL_STILL)
        ? f
        : twos(f),
    draw: { sack: drawSack, inside: drawInside, dough: drawDough, fx: drawFx },
    rides: { sack },
    leave: [0, 120] as [number, number],
  };
}

export const dough: Scene = {
  name: "dough",
  frames: FRAMES,
  caption: 184,
  cues,
  nodes,
  make,
};
