import { mixPose } from "../act";
import { body, REST, type P, type Pose } from "../draw";
import { clamp, io, mix, PAL } from "../kit";
import { ink, lump, ring } from "./props";
import { film, reach, shotAt, type Cue, type Plan, type Puff } from "./stage";
import { track, type Build } from "./tools";

const { abs, cos, exp, hypot, max, min, sign, sin } = Math;

/** elastic: tied to a post by one ear with a rubber band. */
export const band: Build = (stage, ease, n, mode) => {
  const u = stage.sc,
    g = stage.ground,
    T = track(stage, ease, n, { left: 30, right: 30 }),
    span = T.span / u,
    MID = g - 50 * u,
    // the post is wherever the band would leave him: at the end, or at the start for elastic.in
    home = mode === "in" ? 0 : 1,
    POST = T.path(home)[0],
    RING: P = [POST, g - 118 * u],
    SLACK = 74 * u,
    lead = mode === "in" ? 12 : 18,
    tail = mode === "in" ? 30 : 20,
    all = lead + n + tail;
  /** after elastic.in the band runs out and fetches him back */
  const fetched = (i: number) => {
    const t = clamp(i / 7);
    return i < 2
      ? 1 + 0.06 * i
      : mix(1.12, 0.07, t * t * (3 - 2 * t)) +
          0.07 * exp(-(i - 7) * 0.25) * cos((i - 7) * 0.8) * (i > 7 ? 1 : 0) -
          (i > 7 ? 0.07 * (1 - exp(-(i - 7) * 0.25)) : 0);
  };
  const plan: Plan = {
    stage,
    ease,
    n,
    lead,
    tail,
    hold: "mid",
    path: (p) => [T.x1 + T.span * p, MID],
    back: T.back,
    along: (k) => (k < 0 ? 0 : mode === "in" ? fetched(k - n) : 1),
    pose: () => REST,
  };
  const shots = Array.from({ length: all + 1 }, (_, F) => shotAt(plan, F));
  // in the air whenever the band has him going, back on his feet when it lets up
  const air: number[] = [];
  let was = 0;
  for (const s of shots) {
    const fast = abs(s.v * span) > 6 ? 1 : 0;
    was = mix(was, fast, fast ? 0.7 : 0.34);
    air.push(was);
  }
  const lift = (F: number) => air[F] * 16 * u;
  plan.rise = (s) => lift(s.F);
  plan.along = (k) => (k < 0 ? 0 : mode === "in" ? fetched(k - n) : 1);
  plan.path = (p) => [T.x1 + T.span * p, MID];

  plan.pose = (s) => {
    const x = T.x1 + T.span * s.p,
      // which way the post is, and how hard the band pulls
      to = sign(POST - x) || 1,
      pull = clamp((abs(POST - x) - SLACK * 0.6) / (T.span * 0.5)),
      v = s.v * span,
      a = air[s.F];
    // on his feet: leaning away from it with everything he has, the ear dragged the other way
    const dig = sin(s.F * 1.25) * (s.k < 0 ? 1.8 : 1),
      strain: Pose = {
        ...REST,
        h: 94 - 8 * pull,
        lean: -to * (6 + 26 * pull) + (s.F % 4 < 2 ? 1 : -1) * pull,
        bend: to * 9 * pull,
        bottom: 1 + 0.16 * pull,
        lf: [-to * 4 * pull + 6 * dig * pull, min(0, -4 * dig) * pull],
        rf: [-to * 9 * pull - 6 * dig * pull, min(0, 4 * dig) * pull],
        la: 0.2,
        ra: 0.2,
        turn: to * 0.3,
      },
      // off them: pulled along ear first, the rest of him streaming out behind
      flown: Pose = {
        ...REST,
        h: 112 + min(22, abs(v) * 0.7),
        rot: to * clamp(0.5 + pull * 1.2 + abs(v) * 0.02, 0, 1.3),
        bottom: 0.8,
        top: 0.9,
        lf: [-sign(v) * 6, 5],
        rf: [-sign(v) * 2, 8],
        la: -0.6,
        ra: -0.6,
        turn: to * 0.4,
      };
    let p = mixPose(strain, flown, io(a));
    if (s.k > n && mode !== "in") {
      // it has stopped pulling. He hasn't stopped going round
      const i = s.k - n,
        q = exp(-i * 0.16);
      p = mixPose(
        p,
        {
          ...REST,
          lean: 9 * q * sin(i * 0.8),
          rot: 0.1 * q * sin(i * 0.8 + 1),
          h: 100 - 6 * q,
          la: 0.35 + 0.5 * q,
          ra: 0.35 + 0.5 * q,
        },
        io(i / 4),
      );
    }
    if (s.k > n + 8 && mode === "in") {
      // fetched up against the post
      const i = s.k - n - 8;
      p = mixPose(
        p,
        {
          ...REST,
          h: 70 + 16 * exp(-i * 0.3) * cos(i * 0.9),
          bottom: 1.24,
          lean: -10,
          bend: 6,
          la: -0.4,
          ra: -0.5,
          turn: 0.2,
        },
        io(i / 3),
      );
    }
    return p;
  };
  /** the ear the band is tied to: whichever is nearer the post */
  const ear = (s: { p: number }) => (POST >= T.x1 + T.span * s.p ? "r" : "l");
  plan.grip = (p, s) => {
    const side = ear(s),
      b = body(p),
      tip = side === "r" ? b.tr : b.tl,
      d = hypot(RING[0] - tip[0] * u, RING[1] - tip[1] * u);
    if (d < SLACK * 0.9) return {};
    const r = reach(p, side, RING, u),
      stretch = clamp((d - SLACK) / (300 * u));
    return side === "r"
      ? { ra: r.ra, rc: 0, rl: 30 + 24 * stretch }
      : { la: r.la, lc: 0, ll: 30 + 24 * stretch };
  };
  // the post gives towards him and springs back after
  const flex: number[] = [];
  {
    let at = 0,
      vel = 0;
    const pre = film({ ...plan, props: undefined });
    pre.poses.forEach((p, F) => {
      let want = 0;
      if (p) {
        const b = body(p),
          tip = ear(shots[F]) === "r" ? b.tr : b.tl,
          dx = tip[0] * u - RING[0],
          d = hypot(dx, tip[1] * u - RING[1]);
        want = sign(dx) * clamp((d - SLACK) / T.span) * 26 * u;
      }
      vel += (want - at) * 0.5 - vel * 0.35;
      at += vel;
      flex.push(at);
    });
  }
  plan.props = (x, s, him, nn, over) => {
    if (over) return;
    const f = flex[s.F] ?? 0,
      top: P = [RING[0] + f, RING[1]];
    ink(
      x,
      [
        [POST, g + 3],
        [POST + f * 0.3, g - 62 * u],
        [top[0], top[1] - 10 * u],
      ],
      9,
      80,
      { from: 0.9, to: 0.7 },
    );
    lump(x, ring(top[0], top[1], 7 * u, 10), 81, { w: 3.4, by: 2 });
    if (!him) return;
    const b = body(him),
      tip = ear(s) === "r" ? b.tr : b.tl,
      e: P = [tip[0] * u, tip[1] * u],
      d = hypot(e[0] - top[0], e[1] - top[1]),
      sag = max(0, SLACK - d) * 0.9 + 3,
      w = clamp(5.5 * (SLACK / max(d, SLACK)) ** 0.6, 2.2, 5.5),
      hum = d > SLACK ? (nn % 4 < 2 ? 1 : -1) * min(4, (d - SLACK) * 0.02) : 0;
    ink(
      x,
      [
        top,
        [mix(top[0], e[0], 0.33), mix(top[1], e[1], 0.33) + sag * 0.8 + hum],
        [mix(top[0], e[0], 0.66), mix(top[1], e[1], 0.66) + sag - hum],
        e,
      ],
      w,
      82,
      { from: 0.9, to: 0.9, drift: 0.3 },
      PAL.stamp,
    );
  };
  // every time he comes to a stop out at the end of it
  const cues: Cue[] = [{ f: 4, name: "strain", v: 0.6 }],
    puffs: Puff[] = [];
  let twangs = 0;
  for (let k = 1; k < n; k++) {
    const a = shots[lead + k - 1].v,
      b = shots[lead + k].v,
      far = abs(shots[lead + k].p - home);
    if (sign(a) !== sign(b) && far > 0.04 && twangs < 6) {
      cues.push({ f: lead + k, name: "twang", v: clamp(far * 2.5, 0.25, 1) });
      twangs++;
    }
  }
  const off = shots.find((s) => s.k >= 0 && air[s.F] > 0.5);
  if (off) {
    cues.push({ f: off.F, name: "rush", v: 0.7 });
    puffs.push({
      f: off.F,
      x: T.x1 + T.span * off.p,
      y: g + 2,
      s: 46,
      len: 10,
    });
  }
  if (mode === "in")
    cues.push(
      { f: lead + n + 2, name: "twang" },
      { f: lead + n + 8, name: "knock" },
    );
  else cues.push({ f: lead + n + 6, name: "wobble", v: 0.5 });
  plan.cues = cues;
  plan.puffs = puffs;
  plan.bumps =
    mode === "in" ? [{ f: lead + n + 8, x: POST, force: 0.25, side: -1 }] : [];
  return film(plan);
};
