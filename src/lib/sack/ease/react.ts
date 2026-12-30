import { inbetween, mixPose } from "../act";
import { REST, type Pose } from "../draw";
import { io } from "../kit";
import { FAMILIES, onFoot } from "./index";
import { runPose, strides } from "./runner";
import {
  film,
  Player,
  shotAt,
  type Act,
  type Fn,
  type Plan,
  type Stage,
} from "./stage";
import { track } from "./tools";

/** What he does on the sheet when a move has been changed. Each of these is played once. */

export type Change = "shorter" | "longer" | "later" | "eased" | "back";

const { min, round, sin } = Math;

/** Much shorter: he is yanked across, arrives pulled long and thin, and shakes it off. */
function yanked(stage: Stage, ease: Fn, n: number): Act {
  const T = track(stage, ease, n),
    lead = 7,
    pull = inbetween(
      [
        [0, { turn: 0.3 }],
        [3, { h: 96, lean: -5 }],
        // something has him by the ear
        [
          7,
          {
            h: 118,
            lean: 34,
            bend: -8,
            bottom: 0.92,
            ra: 0.25,
            rl: 50,
            la: -0.6,
          },
          "in",
        ],
      ],
      REST,
    ),
    flung: Pose = {
      ...REST,
      h: 138,
      rot: 1.0,
      lean: 10,
      bottom: 0.72,
      top: 0.84,
      ra: 0.9,
      rl: 46,
      la: -0.9,
      lf: [-6, 6],
      rf: [-2, 9],
      turn: 0.4,
    },
    after = inbetween(
      [
        [0, { ...flung, rot: 0.3, h: 142, lean: 26 }, "out"],
        [3, { ...REST, h: 64, bottom: 1.28, top: 1.1, lean: -8 }, "out"],
        [6, { h: 112, bottom: 0.92, lean: 3 }],
        // shakes like a dog
        [8, { h: 100, turn: -0.5, rot: -0.1, la: 0.9, ra: 0.9 }],
        [10, { turn: 0.5, rot: 0.1 }],
        [12, { turn: -0.4, rot: -0.07 }],
        [14, { turn: 0.3, rot: 0.04 }],
        [18, { ...REST }],
      ],
      REST,
    );
  return film({
    stage,
    ease,
    n,
    lead,
    tail: 18,
    path: T.path,
    back: T.back,
    along: (k) => (k < 0 ? 0 : 1),
    rise: (s) => 14 * stage.sc * sin(Math.PI * s.t),
    pose: (s) =>
      s.k < 0
        ? pull(s.F)
        : s.k > n
          ? after(s.k - n)
          : mixPose(pull(7), flung, io(s.k / 2)),
    cues: [
      { f: lead - 1, name: "twang", v: 0.7 },
      { f: lead + round(n) + 3, name: "flap", v: 0.7 },
    ],
  });
}

/** Much longer: sets off, loses patience, looks at his watch, and sits down for the rest of the way. */
function patient(stage: Stage, ease: Fn, n: number): Act {
  const T = track(stage, ease, n),
    reach = T.span / stage.sc,
    plan: Plan = {
      stage,
      ease,
      n,
      lead: 3,
      tail: 12,
      path: T.path,
      back: T.back,
      along: (k) => (k < 0 ? 0 : 1),
      pose: () => REST,
    },
    stride = strides(
      Array.from({ length: n + 16 }, (_, F) => shotAt(plan, F)),
      reach,
    ),
    bored = inbetween(
      [
        [0, { turn: 0.3 }],
        [0.3, { turn: 0.3 }],
        // the watch
        [
          0.38,
          { h: 97, turn: -0.2, lean: -4, la: 1.0, lc: 1.5, ll: 34 },
          "out",
        ],
        [0.5, { h: 95, lean: -6 }],
        [0.56, { la: 0.3, lc: 0, turn: 0.1, h: 103 }],
        // and down he goes
        [
          0.66,
          {
            h: 58,
            bottom: 1.32,
            top: 1.06,
            lean: -9,
            la: -0.5,
            ra: -0.5,
            lf: [-8, 0],
            rf: [10, 0],
            turn: 0.2,
          },
          "out",
        ],
        [0.7, { h: 63 }],
        [1, { h: 62 }],
      ],
      REST,
    ),
    up = inbetween(
      [
        [0, { ...bored(1) }],
        [
          5,
          {
            h: 108,
            bottom: 0.95,
            la: 0.5,
            ra: 0.5,
            lean: 3,
            lf: [0, 0],
            rf: [0, 0],
          },
          "out",
        ],
        [12, { ...REST }],
      ],
      REST,
    );
  plan.pose = (s) => {
    if (s.k > n) return up(s.k - n);
    const walk = runPose(s, reach, stride[s.F] ?? 0),
      w = io((s.t - 0.26) / 0.1);
    return mixPose(walk, bored(s.t), w);
  };
  plan.cues = [
    { f: 3 + round(n * 0.4), name: "click", v: 0.5 },
    { f: 3 + round(n * 0.6), name: "sigh", v: 0.7 },
    { f: 3 + round(n * 0.66), name: "flop", v: 0.6 },
  ];
  return film(plan);
}

/** Starts later: he waits, looks at us, and then goes. */
function waits(stage: Stage, ease: Fn, n: number, wait: number): Act {
  const base = onFoot({ ...stage, fixed: undefined }, ease, n, "out"),
    lead = wait,
    look = inbetween(
      [
        [0, { turn: 0.3 }],
        [0.2, { h: 98, rf: [3, -4] }],
        [0.3, { rf: [3, 0] }],
        [0.4, { rf: [3, -4] }],
        [0.5, { rf: [3, 0], turn: 0, h: 101 }],
        // well?
        [0.66, { la: 1.0, ra: 1.0, h: 95, top: 1.08 }, "out"],
        [0.84, {}, "in"],
        [1, { la: 0.2, ra: 0.2, h: 96, top: 1, turn: 0.3, lean: 5 }],
      ],
      REST,
    );
  return film({
    ...base,
    lead,
    tail: min(base.tail, 14),
    along: (k) => (k < 0 ? 0 : base.along!(k)),
    pose: (s) =>
      s.k < 0
        ? look((s.k + lead) / lead)
        : base.pose({ ...s, F: s.k + base.lead }),
    puffs: [],
    cues: [{ f: round(lead * 0.66), name: "shrug", v: 0.6 }],
  });
}

/** Put back the way it was: a small bow. */
function bows(stage: Stage, at: number): Act {
  const here = (): [number, number] => [at, stage.ground],
    bow = inbetween(
      [
        [0, { turn: 0 }],
        [4, { h: 106, la: 0.9, ra: 0.9, lean: -3 }, "out"],
        [
          10,
          { h: 74, lean: 30, bend: -16, bottom: 1.1, la: -0.9, ra: -0.6 },
          "out",
        ],
        [15, { h: 72, lean: 32 }, "in"],
        [21, { h: 103, lean: -2, bend: 0, bottom: 1, la: 0.5, ra: 0.5 }],
        [25, { ...REST }],
      ],
      REST,
    );
  return film({
    stage,
    ease: (x) => x,
    n: 1,
    lead: 0,
    tail: 24,
    path: here,
    back: () => 0,
    free: here,
    pose: (s) => bow(s.F),
    cues: [{ f: 9, name: "flap", v: 0.4 }],
  });
}

export type Reacting = {
  /** first and last frame worth showing */
  from: number;
  to: number;
  act: Act;
  draw: (canvas: HTMLCanvasElement, ratio: number, f: number) => void;
};

/**
 * The performance for a change. The strip he does it in is given in pixels: its size, the ground, his
 * size, and the furthest left and right he may get.
 */
export function reaction(
  change: Change,
  ease: Fn,
  seconds: number,
  room: {
    w: number;
    h: number;
    ground: number;
    sc: number;
    xl: number;
    xr: number;
  },
  {
    family = "",
    mode = "out" as "in" | "out" | "inOut",
    level = 2,
    wait = 12,
    at = 0,
  } = {},
): Reacting {
  // drawn at the size of the easings page and scaled down, so the line stays in proportion
  const K = room.sc / 1.6,
    stage: Stage = {
      w: room.w / K,
      h: room.h / K,
      ground: room.ground / K,
      sc: 1.6,
      xl: room.xl / K,
      xr: room.xr / K,
      tall: false,
    },
    n = Math.max(2, round(seconds * 24)),
    F = FAMILIES.find((f) => f.id === family && f.height === "low"),
    // a prop only if there is room to see what it is
    act =
      change === "shorter"
        ? yanked(stage, ease, n)
        : change === "longer"
          ? patient(stage, ease, n)
          : change === "later"
            ? waits(stage, ease, n, wait)
            : change === "back"
              ? bows(stage, at / K)
              : F && room.w > 380
                ? F.build(stage, ease, n, mode, level)
                : onFoot(stage, ease, n, "out");
  let player: Player | undefined;
  return {
    // never more than a second on top of the move itself
    from: change === "eased" ? Math.max(0, act.lead - 9) : 0,
    to: min(act.total, act.lead + act.n + (change === "eased" ? 14 : 24)),
    act,
    draw: (canvas, ratio, f) => {
      player ??= new Player(canvas, act, undefined, { bare: true });
      const x = canvas.getContext("2d")!;
      x.setTransform(ratio * K, 0, 0, ratio * K, 0, 0);
      player.draw(f);
    },
  };
}
