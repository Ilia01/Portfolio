import { leap, mixPose, Trail, type Key } from "./act";
import { body, drawPuff, drawSack, REST, rng, type P, type Pose } from "./draw";
import { deadEnd, stillEnd } from "./ends";
import {
  camPoints,
  drawCamera,
  drawCrank,
  drawHood,
  drawStrip,
  drawWatch,
  Film,
  rig,
  Rope,
  Screen,
  type CamState,
  type Rig,
} from "./gear";
import { clamp, GHOST, io, mix, PAL, twos, type Board, type Ctx } from "./kit";
import { idle } from "./pastimes";
import type { SoundName } from "./score";
import type { Soft } from "./soft";
import { CRANK, feet, K, mirror, reach, TIME } from "./stance";
import { FLOUR } from "./stamp";
import {
  down,
  dropIn,
  fetch,
  follow,
  landed,
  open,
  out,
  page,
  pull,
  queue,
  scroll,
  timing,
  unhood,
  watchIt,
  wheelHome,
} from "./takes";
import type { Step, Why } from "../motion/steps";

/**
 * What he does while a page is being recorded. This is the director: it takes what the recorder says,
 * decides what he does about it and how much of a hurry he is in, and draws the stage.
 * What he does at each step is in takes.ts, what he does while a step lasts in pastimes.ts,
 * and the ways it can go wrong in ends.ts.
 */

const { abs, sin, cos, PI, hypot, max, min, sign, floor, round } = Math;

export type Clip = {
  len: number;
  /** in sack units, where he really is */
  pose: (f: number) => Pose;
  /** where his top corners have to be, on the stage */
  hands?: (f: number) => { l?: P; r?: P } | undefined;
  /** runs once the drawing for a frame is settled, so props can follow his corners */
  each?: (f: number, tip: { l: P; r: P }, p: Pose) => void;
  hits?: Record<number, () => void>;
  stop?: () => void;
  /** something he does to pass the time, which can be cut short */
  idle?: boolean;
  /** not needed if there's something else to get on with */
  spare?: boolean;
  /** the frame after which nothing more happens but settling: he can go from here if he's wanted */
  enough?: number;
  back?: boolean;
  hidden?: (f: number) => boolean;
};
export type Bit = {
  make: () => Clip | undefined;
  spare?: boolean;
  /** it gets done whatever else comes in */
  must?: boolean;
};
type Where =
  | "seat"
  | "screen"
  | "line"
  | "front"
  | "cord"
  | "hood"
  | "pile"
  | "dolly"
  | "off";
/** A loose thing on the stage. If it has a place, it goes in a puff of flour. */
export type Extra = {
  draw: (x: Ctx, n: number, front: boolean) => void;
  at?: () => P;
};
/** What the field and the letters can be asked to do. */
export type Floor = {
  words: Soft[];
  say: (name: SoundName, volume?: number, pan?: number) => void;
  /** a weight coming down on the field */
  thud: (size: number, X: number, quiet?: boolean) => void;
  push: (v: number) => void;
  /** lifts the top edge of the field at a place */
  lift: (at: number, by: number) => void;
};
/** Enough to set the same scene up again on a canvas of another size. */
export type Memo = {
  host: string;
  /** how far down the page the last picture was */
  y: number;
  step?: Step;
  shots: CanvasImageSource[];
  failed?: Why;
};

export class Shoot {
  on = false;
  readonly R: Rig;
  readonly sc: number;
  screen: Screen;
  rope: Rope;
  film: Film;
  cam?: CamState;
  hooded = false;
  /** his place along the field, in sack units */
  x = 0;
  shown: Pose = REST;
  speed: P = [0, 0];
  where: Where = "seat";
  f = 0;
  host = "";
  now?: Step;
  failed?: Why;
  progress = 0;
  shots: CanvasImageSource[] = [];
  /** pictures that have come in and not been pulled up yet */
  /** the ones ahead of him in the line, nearest first */
  line: {
    x: number;
    to: number;
    pose: Pose;
    f: number;
    gone?: number;
    born: number;
    /** the drawing, done once */
    kept?: HTMLCanvasElement;
    /** a bit of business of its own: a look back, a shuffle, a look at a watch */
    busy?: { what: number; f: number };
  }[] = [];
  /** loose things a clip has put on the stage */
  extras: Extra[] = [];
  private dust?: Ctx;
  puffs: {
    x: number;
    y: number;
    f: number;
    s: number;
    len: number;
    over?: boolean;
  }[] = [];
  /** what's in his corners */
  strip?: { len: number; from: "l" | "r" };
  watch?: { hand: number; press: number };
  trailing = 0;
  /** how far off the field he sits, when he is on the heap */
  rise = 0;
  clip?: Clip & { f: number; t: number };
  todo: Bit[] = [];
  steps: (
    | Step
    | { pic: CanvasImageSource; how: "first" | "same" | "next"; at: number }
    | { fail: Why }
    | { leave: () => void }
  )[] = [];
  /** the picture a pull is about to bring up, and how far down the page the one on the screen is */
  coming?: CanvasImageSource;
  shownY = -1;
  /** the page rolling on by itself, when he has his hands full */
  rolls?: { f: number };
  private softFor = 0;
  trail = new Trail();
  last: Pose = REST;
  blend = 1;
  raw: Pose = REST;
  count = { n: 0, f: 0, on: false, stuck: false };
  cranks = 0;
  turns = 0;
  pulls = 0;
  did = -1;
  r = rng(11);
  quiet = 0;
  hide = false;
  isBack = false;
  over?: () => void;
  ending = false;

  constructor(
    readonly board: Board,
    readonly floor: Floor,
    readonly still: boolean,
    R = rig(board.L),
  ) {
    this.R = R;
    this.sc = this.R.sc;
    this.screen = new Screen(this.R);
    this.rope = new Rope(this.R);
    this.film = new Film(
      this.R,
      board.canvas.width / (board.L.view.x1 - board.L.view.x0),
    );
  }

  get Y() {
    return this.R.floor / this.sc - this.rise;
  }
  /** stage units to his */
  su(X: number) {
    return X / this.sc;
  }
  pan(X = this.x * this.sc) {
    return (X / this.board.L.w) * 1.4 - 0.7;
  }
  say(name: SoundName, volume = 1, X?: number) {
    this.floor.say(name, volume, this.pan(X));
  }
  puff(X: number, s: number, y = this.R.floor + 10, len = 12) {
    this.puffs.push({ x: X, y, f: this.f, s, len, over: len > 12 });
  }
  get cp() {
    return camPoints(this.R, this.cam!);
  }
  get hurry() {
    return this.steps.length > 0;
  }
  /** a clip that stands still at a mark and plays keys */
  act(
    keys: Key[],
    len: number,
    o: Partial<Clip> & { flip?: boolean; base?: Pose } = {},
  ): Clip {
    const k = K(keys, o.base ?? { ...REST, ...this.pure() }),
      X = this.x,
      Y = this.Y;
    return {
      len,
      pose: (f) => {
        const p = k(f),
          q = o.flip ? mirror(p) : p;
        return { ...q, x: X + q.x, y: Y + q.y };
      },
      ...o,
    };
  }
  /** his drawing now, without where he stands or anything the springs add */
  pure(): Partial<Pose> {
    const { x: _x, y: _y, ...rest } = this.raw;
    void _x;
    void _y;
    return {
      ...rest,
      rot: 0,
      lf: [0, 0],
      rf: [0, 0],
      lc: 0,
      rc: 0,
      ll: 29,
      rl: 29,
    };
  }

  /* ---------- getting about ---------- */

  /** Runs along the field to a place, leaning into it and skidding to a stop. */
  run(
    to: number,
    o: { speed?: number; face?: number; stop?: boolean } = {},
  ): Clip {
    this.rise = 0;
    const from = this.x,
      D = abs(to - from),
      dir = sign(to - from) || 1,
      v = o.speed ?? 11,
      N = max(4, round(D / v) + 3),
      ant = D > 40 ? 4 : 2,
      skid = o.stop === false ? 0 : 6,
      Y = this.Y,
      start = { ...REST, ...this.pure() },
      end = o.face ?? dir * 0.9,
      away = K(
        [
          [0, start, "out"],
          [
            ant,
            {
              h: 88,
              lean: -dir * 16,
              bend: -dir * 6,
              turn: dir * 0.9,
              la: 0.9,
              ra: -0.5,
              lf: [0, 0],
              rf: [0, 0],
              bottom: 1.06,
              top: 1,
            },
          ],
        ],
        start,
      ),
      halt = K([
        [
          0,
          {
            h: 84,
            lean: -dir * 24,
            bend: -dir * 9,
            turn: dir * 0.9,
            la: 1.1,
            ra: 1.1,
            lf: [dir * 15, 0],
            rf: [dir * 15, 0],
            bottom: 1.1,
          },
          "out",
        ],
        [
          3,
          {
            h: 96,
            lean: dir * 9,
            bend: 0,
            la: 0.1,
            ra: 0.1,
            lf: [0, 0],
            rf: [0, 0],
            bottom: 1,
          },
          "both",
        ],
        [6, { h: 100, lean: 0, turn: end, la: 0.35, ra: 0.35 }],
      ]);
    return {
      len: ant + N + skid,
      pose: (f) => {
        if (f < ant) return { ...away(f), x: from, y: Y };
        const t = clamp((f - ant) / N),
          // off quickly, and still moving when the heels go in
          s = skid
            ? 1 - (1 - t) ** 1.7 * (1 + 0.7 * t) * (1 - 0.12 * t)
            : t ** 1.3 * (2 - t) ** 0.3,
          gone = D * clamp(s),
          x = from + dir * gone;
        if (f >= ant + N) return { ...halt(f - ant - N), x: to, y: Y };
        const [lf, rf, ph] = feet(gone, 30, 20, dir),
          fast = clamp((1 - t) * 3) * clamp(t * 6 + 0.4),
          near = skid ? clamp((t - 0.82) / 0.18) : 0,
          p: Pose = {
            ...REST,
            x,
            y: Y - 5 * abs(sin(ph * 2 * PI)) * fast,
            h: 100 - 7 * cos(4 * PI * (ph - 0.06)) + 6 * fast,
            lean: dir * (10 + 18 * fast),
            bend: dir * (2 - 5 * sin(4 * PI * ph)),
            rot: dir * 0.07 * fast + 0.05 * sin(2 * PI * ph),
            lf,
            rf,
            la: 0.1 + 0.8 * sin(2 * PI * ph - 0.4),
            ra: 0.1 - 0.8 * sin(2 * PI * ph - 0.4),
            turn: dir * 0.75 + 0.1 * sin(2 * PI * ph),
            bottom: 0.96,
            top: 1,
          };
        return near
          ? { ...mixPose(p, { ...halt(0), x, y: Y }, near), x, y: Y }
          : p;
      },
      hits: {
        [ant]: () => {
          this.puff(from * this.sc - dir * 30, 70);
          this.say("step", 0.5);
        },
        ...(skid
          ? {
              [ant + N - 3]: () => {
                this.say("skid", 0.6, to * this.sc);
                this.puff(to * this.sc + dir * 40, 80);
              },
            }
          : {}),
      },
      stop: () => {
        this.x = to;
      },
    };
  }
  /** One of his jumps, from where he is to a place. */
  hop(
    to: number,
    o: {
      height?: number;
      flip?: number;
      air?: number;
      twirl?: number;
      size?: number;
      land?: Partial<Pose>;
      quick?: boolean;
      up?: number;
    } = {},
  ): Clip {
    const from = this.x,
      Y = this.Y,
      ground = this.R.floor / this.sc,
      up = o.up ?? 0,
      crouch = o.quick ? 4 : 6,
      air = o.air ?? 11,
      go = leap({
        from: [from, Y],
        to: [to, ground - up],
        crouch,
        air,
        height: o.height ?? 50,
        flip: o.flip ?? 0,
        twirl: o.twirl ?? 0,
        squash: 54,
        hang: 0.4,
      }),
      settle = K([
        [0, { ...REST, h: 58, bottom: 1.2, la: 0.8, ra: 0.8 }, "out"],
        [2, { h: 48, bottom: 1.3, top: 1.15, la: 0, ra: 0 }, "out"],
        [7, { h: 110, bottom: 0.93, top: 0.95 }],
        [11, { h: 96, bottom: 1.02, top: 1, ...o.land }],
        [15, { h: 100, bottom: 1, ...o.land }],
      ]),
      end = crouch + air;
    return {
      len: end + 15,
      pose: (f) =>
        f < end ? go(f) : { ...settle(f - end), x: to, y: ground - up },
      hits: {
        [crouch]: () => {
          this.floor.push(-5);
          this.say("boing2", 0.7);
        },
        [end]: () => {
          this.x = to;
          this.rise = up;
          this.floor.thud(o.size ?? 0.8, to * this.sc, up > 0);
        },
      },
      stop: () => {
        this.x = to;
      },
    };
  }
  /** Gets to a mark whichever way suits the distance. */
  go(X: number, o: { face?: number; over?: boolean } = {}): Bit {
    return {
      make: () => {
        const to = this.su(X),
          d = abs(to - this.x);
        if (d < 4) return;
        if (o.over)
          return this.hop(to, {
            height: 150,
            flip: sign(to - this.x),
            air: 14,
            size: 0.9,
            land: { turn: o.face ?? 0 },
          });
        if (d < 46)
          return this.hop(to, {
            height: 22,
            air: 7,
            quick: true,
            size: 0.5,
            land: { turn: o.face ?? 0 },
          });
        return this.run(to, { face: o.face });
      },
    };
  }

  /* ---------- the steps ---------- */

  begin(host: string, from: number) {
    this.on = true;
    this.host = this.screen.host = host;
    this.x = from;
    this.where = "seat";
    this.failed = undefined;
    this.raw = this.shown = this.last = { ...REST, x: from, y: this.Y };
    this.blend = 1;
    this.trail = new Trail();
    if (this.still) return this.settle();
    this.todo = [{ make: () => down(this), must: true }];
  }
  /** Gives him something to do that isn't a step of a recording. */
  play(bits: Bit[]) {
    this.todo.push(...bits);
  }
  /** what he does when he has nothing to do, if it isn't the usual */
  pastime?: () => Clip | undefined;
  /** Takes him over where he stands, with nothing set up: for the dead ends that never leave the page. */
  enter(from: Pose) {
    this.on = true;
    this.x = from.x;
    this.where = "seat";
    this.raw = this.shown = this.last = from;
    this.blend = 1;
    this.trail = new Trail();
  }
  tell(step: Step, progress: number) {
    this.progress = max(this.progress, progress);
    if (!this.on) return;
    const lastStep = this.steps[this.steps.length - 1];
    // only the newest place in the line matters
    if (
      step.at === "line" &&
      lastStep &&
      "at" in lastStep &&
      lastStep.at === "line"
    )
      this.steps.pop();
    if (this.still) {
      this.now = step;
      return this.settle();
    }
    this.steps.push(step);
  }
  shot(image: CanvasImageSource, y: number) {
    this.shots.push(image);
    if (this.still) {
      this.shownY = y;
      return this.settle();
    }
    if (!this.on) return;
    // what kind of picture it is is settled as it comes in, whatever happens to the queue after
    const how =
      this.shownY < 0 ? "first" : y <= this.shownY + 2 ? "same" : "next";
    this.shownY = y;
    this.steps.push({ pic: image, how, at: this.f });
  }
  fail(why: Why) {
    if (this.still) {
      this.failed = why;
      return this.settle();
    }
    this.steps = this.steps.filter((s) => "leave" in s);
    this.steps.push({ fail: why });
    this.todo = this.todo.filter((b) => b.must);
  }
  leave(gone: () => void) {
    if (this.still) return gone();
    // the sheet is here: whatever he was in the middle of, he goes now
    this.steps = [{ leave: gone }];
    this.todo = [];
    this.clip = undefined;
    this.x = this.shown.x;
  }

  /** Works out what to do about the next thing he's been told. */
  take() {
    const s = this.steps.shift();
    if (!s) return;
    if ("leave" in s) {
      this.todo = [{ make: () => out(this, s.leave) }];
      this.cut();
      return;
    }
    if ("fail" in s) {
      this.failed = s.fail;
      this.ending = true;
      this.todo = deadEnd(this, s.fail);
      return;
    }
    if ("pic" in s) return this.picture(s.pic, s.how, this.f - s.at > 20);
    // too far behind to act it all out: a burst of flour, and everything is where it should be
    if (this.steps.filter((q) => "at" in q && q.at !== "line").length >= 2) {
      const skip = this.steps.filter((q): q is Step => "at" in q);
      this.steps = this.steps.filter((q) => !("at" in q) && !("pic" in q));
      this.now = skip[skip.length - 1];
      this.settle();
      this.puff(this.x * this.sc, 200, this.R.floor - 60, 14);
      if (this.cam) this.puff(this.R.cam, 220, this.R.floor - 100, 14);
      this.say("burst", 0.5);
      return;
    }
    const was = this.now;
    this.now = s;
    this.did = -1;
    this.todo =
      s.at === "line"
        ? queue(this, s.place, was?.at === "line" ? was.place : -1)
        : s.at === "camera"
          ? fetch(this)
          : s.at === "open"
            ? open(this)
            : s.at === "watch"
              ? watchIt(this)
              : s.at === "scroll"
                ? scroll(this)
                : s.at === "follow"
                  ? follow(this)
                  : timing(this);
    if (this.cam && s.at !== "follow" && s.at !== "line")
      this.todo.unshift({ make: () => wheelHome(this) });
  }
  /** A picture has come in. The first one drops on to the screen, the rest come up from below. */
  picture(
    image: CanvasImageSource,
    how: "first" | "same" | "next",
    late: boolean,
  ) {
    const S = this.screen,
      first = how === "first" && S.slide.kind !== "shot",
      same = how === "same" || (how === "first" && !first);
    if (!S.there) return;
    if (first) {
      this.todo = dropIn(this, image);
      return;
    }
    if (same) {
      // the same part of the page, a moment later: it changes on the screen and that's all
      const soft = S.slide.kind === "shot" ? S.slide.soft : 0;
      S.slide = { kind: "shot", image, soft };
      return;
    }
    // if he couldn't get to it within a second, the page moves on without him
    const busy =
      late ||
      this.steps.some((q) => "pic" in q) ||
      this.where === "pile" ||
      this.where === "dolly" ||
      !this.cam;
    if (busy) {
      this.coming = image;
      const set = page(this);
      this.rolls = { f: 0 };
      set(0);
      return;
    }
    this.todo = pull(this, image);
  }

  cut() {
    this.clip?.stop?.();
    this.clip = undefined;
  }
  next() {
    for (;;) {
      const b = this.todo.shift();
      if (!b) return;
      if (b.spare && this.hurry) continue;
      const c = b.make();
      if (!c) continue;
      this.last = this.shown;
      this.blend = 0;
      this.clip = { ...c, f: 0, t: 0, spare: b.spare };
      this.isBack = !!c.back;
      c.hits?.[0]?.();
      return;
    }
  }

  /** One frame. */
  step() {
    this.f++;
    // with reduced motion there is only ever the drawing settle() made
    if (this.still) return;
    if (this.clip?.idle && (this.steps.length || this.todo.length)) this.cut();
    // on his way back to the camera and something new has come: he turns round where he is
    if (this.clip?.spare && this.steps.length) {
      this.clip = undefined;
      this.todo = this.todo.filter((b) => !b.spare);
      this.x = this.shown.x;
      this.hooded = false;
      if (this.where === "hood") this.where = "front";
    }
    if (!this.clip && !this.todo.length && this.steps.length) this.take();
    if (!this.clip) this.next();
    if (!this.clip && this.on) {
      const c = idle(this);
      if (c) {
        this.last = this.shown;
        this.blend = 0;
        this.clip = { ...c, idle: true, f: 0, t: 0 };
        this.isBack = !!c.back;
        c.hits?.[0]?.();
      }
    }
    const c = this.clip;
    let p = this.raw,
      hands: ReturnType<NonNullable<Clip["hands"]>>;
    if (c) {
      // when there's more waiting he gets on with it
      const before = c.f;
      // the recorder has moved on to something that isn't another scroll: quicker still
      const pressed = this.steps.some((q) => "at" in q && q.at !== "scroll");
      c.t += c.idle || !this.hurry ? 1 : pressed ? 1.6 : 1.4;
      c.f = min(c.len, floor(c.t));
      if (this.hurry && c.enough && c.f >= c.enough) c.f = c.len;
      for (let k = before + 1; k <= c.f; k++) c.hits?.[k]?.();
      if (c.f >= c.len) {
        p = c.pose(c.len);
        hands = c.hands?.(c.len);
        this.raw = p;
        c.stop?.();
        this.clip = undefined;
        if (this.over && this.ending && !this.todo.length) {
          this.ending = false;
          const o = this.over;
          this.over = undefined;
          o();
        }
      } else {
        p = c.pose(c.f);
        hands = c.hands?.(c.f);
        this.raw = p;
      }
      this.hide = !!c.hidden?.(c.f);
    }
    this.x = c && !c.stop ? p.x : this.x;
    if (this.blend < 1) {
      this.blend = min(1, this.blend + 0.25);
      p = { ...mixPose(this.last, p, io(this.blend)), x: p.x, y: p.y };
    }
    p = this.trail.step(p);
    if (hands?.l)
      p = reach(p, -1, [hands.l[0] / this.sc, hands.l[1] / this.sc]);
    if (hands?.r) p = reach(p, 1, [hands.r[0] / this.sc, hands.r[1] / this.sc]);
    const v: P = [p.x - this.shown.x, p.y - this.shown.y],
      far = hypot(...v);
    // drawn on twos, and on ones when he's quick
    if (this.f % 2 === 0 || far > 16 || far < 0.01) {
      this.speed =
        far > 180
          ? [0, 0]
          : [v[0] / (this.f % 2 ? 1 : 2), v[1] / (this.f % 2 ? 1 : 2)];
      if (far > 16 && this.f % 2) this.speed = v;
      this.shown = p;
      const b = body(p),
        s = this.sc,
        tip = {
          l: [b.tl[0] * s, b.tl[1] * s] as P,
          r: [b.tr[0] * s, b.tr[1] * s] as P,
        };
      c?.each?.(min(c.f, c.len), tip, p);
      if (this.hooded && this.cam) {
        const at = (a: number, t: number, dx: number, dy: number): P => {
          const q = b.at(a, t);
          return [q[0] * s + dx * this.R.u, q[1] * s + dy * this.R.u];
        };
        this.cam.hood = {
          over: [
            at(-0.7, 1, 0, -12),
            at(0.25, 1.02, 0, -13),
            at(0.95, 0.9, 8, -2),
          ],
        };
      } else if (this.cam) this.cam.hood = null;
    }
    this.physics();
  }
  /** The screen goes up like a blind that has been let go. */
  snap(stay = false) {
    if (this.rolling || !this.screen.there) return;
    this.rolling = {
      f: this.screen.out > 0.05 ? 0 : 4,
      out: this.screen.out,
      stay,
    };
    this.rope.let();
    this.screen.flap(2);
    this.count.on = false;
    this.say("snapup", 0.9, this.R.screen[0] + this.R.screen[2] / 2);
  }
  rolling?: { f: number; out: number; stay: boolean };
  physics() {
    const g = this.rolling;
    if (g) {
      g.f++;
      this.screen.out = max(0, g.out * (1 - (g.f / 4) ** 2));
      if (g.f >= 4 && !g.stay) this.screen.drop = clamp(((g.f - 4) / 5) ** 2);
      if (g.f === 4) this.screen.jolt(1);
      if (g.f >= (g.stay ? 4 : 9)) this.rolling = undefined;
    }
    const S = this.screen;
    if (S.fall > 0) {
      S.fall = S.fall < 0.03 ? 0 : S.fall * 0.6;
      if (!S.fall) {
        S.flap(1);
        S.push(3);
        this.say("sheet", 0.7, this.R.screen[0] + this.R.screen[2] / 2);
      }
    }
    // nothing stays out of focus for long, whether or not he got to the knob
    if (S.slide.kind === "shot" && S.slide.soft) {
      if (++this.softFor > 72) S.slide.soft = 0;
    } else this.softFor = 0;
    if (this.rolls) {
      S.roll = io(++this.rolls.f / 12);
      if (this.rolls.f >= 12) {
        this.rolls = undefined;
        landed(this);
      }
    }
    this.screen.step();
    this.rope.step();
    this.film.step();
    this.puffs = this.puffs.filter((q) => this.f - q.f < q.len);
    const k = this.count;
    if (k.on && !k.stuck) k.f++;
    for (const g of this.line) {
      g.x += (g.to - g.x) * 0.3;
      if (g.gone !== undefined) g.gone++;
    }
    this.line = this.line.filter((g) => g.gone === undefined || g.gone < 16);
    // the ones ahead of him don't just stand there
    const waiting = this.line.filter(
      (g) => g.gone === undefined && this.f > g.born + 20,
    );
    for (const g of waiting) if (g.busy && ++g.busy.f > 34) g.busy = undefined;
    if (waiting.length && !waiting.some((g) => g.busy) && this.f % 46 === 17) {
      const g = waiting[floor(this.r() * waiting.length)];
      g.busy = { what: floor(this.r() * 3), f: 0 };
      if (g.busy.what === 1) this.say("step", 0.25, g.x);
    }
    if (this.cam) this.cam.shake = (this.cam.shake ?? 0) * 0.8;
  }
  get lively() {
    return this.on;
  }

  /* ---------- line ---------- */

  lineX(i: number, n: number) {
    const { R, board } = this,
      head = min(board.L.view.x1 - 96 * R.u, board.L.w - 60),
      gap = clamp((head - 130 * R.u) / (n + 0.5), 132 * R.u, 182 * R.u),
      first = max(head, 130 * R.u + n * gap + gap * 0.2);
    return first - i * gap;
  }
  ghost(i: number): Pose {
    const r = rng(i * 13 + 3);
    r();
    return {
      ...REST,
      h: 94 + r() * 12,
      lean: 2 + r() * 7,
      turn: 0.75 + r() * 0.3,
      la: 0.1 + r() * 0.4,
      ra: 0.1 + r() * 0.4,
      bend: r() * 4 - 2,
      y: this.Y,
    };
  }
  /** Sets the line to a number of places, with him at the back. */
  lineUp(place: number, born = this.f) {
    while (this.line.filter((g) => g.gone === undefined).length < place)
      this.line.push({
        x: 0,
        to: 0,
        pose: this.ghost(this.line.length + this.f),
        f: 0,
        born: born + this.line.length * 3,
      });
    const live = this.line.filter((g) => g.gone === undefined);
    live.forEach((g, i) => {
      g.to = this.lineX(i, place);
      if (!g.x) g.x = g.to;
    });
  }

  /* ---------- camera ---------- */

  wait(n: number): Clip {
    const p = { ...this.raw };
    return { len: n, pose: () => p };
  }

  /* ---------- open ---------- */

  /* ---------- watch ---------- */

  /* ---------- scroll ---------- */

  /* ---------- timing ---------- */

  tick = 0;

  /* ---------- done ---------- */

  wordsUp() {
    this.floor.words.forEach((w, i) => {
      if (w.up) return;
      w.up = true;
      w.hit(w.mid, -0.1 - 0.03 * i, 160);
    });
  }
  /** Clears the stage after a dead end: the camera goes off with him, and he comes back in on the button. */
  strike(): Bit[] {
    const { R, sc } = this,
      seat = this.su(R.seat),
      clear = () => {
        this.snap();
        this.wordsUp();
        if (this.line.some((g) => g.gone === undefined))
          this.say("rub", 0.6, this.x * this.sc);
        this.line.forEach((g) => (g.gone ??= 0));
        for (const e of this.extras) {
          const at = e.at?.();
          if (at) this.puff(at[0], 130, at[1], 12);
        }
        this.extras = [];
        this.strip = this.watch = undefined;
      },
      home = (): Clip => {
        const away = false,
          far = abs(this.x - seat) > 30,
          c = this.hop(seat, {
            height: far ? 90 : 40,
            flip: far ? sign(seat - this.x) : 0,
            air: away ? 9 : far ? 13 : 10,
            quick: away,
            size: 1,
          }),
          hits = c.hits!,
          land = Object.keys(hits)
            .map(Number)
            .sort((a, b) => b - a)[0],
          thud = hits[land];
        return {
          ...c,
          hits: {
            ...hits,
            [land]: () => {
              thud();
              clear();
            },
          },
          stop: () => {
            this.x = seat;
            this.where = "seat";
          },
        };
      };
    return [
      unhood(this),
      {
        make: () => {
          const cam = this.cam;
          if (!cam) return;
          // he runs it to the edge and lets it go on without him
          const from = this.x,
            edge = this.board.L.view.x1,
            to = this.su(edge - 74 * R.u),
            left = from * sc < cam.x,
            meet = left ? cam.x - 150 * R.u : cam.x + 120 * R.u,
            run = this.run(to, { speed: 15, face: 0.9 }),
            x0 = cam.x;
          let v = 0;
          return {
            ...run,
            each: (f, tip, p) => {
              const X = p.x * sc,
                was = cam.x,
                got = left ? X > meet : f > 3,
                held = max(x0, X + (left ? 150 : -120) * R.u);
              if (got && X < to * sc - 2) {
                cam.x = held;
                v = max(v, cam.x - was);
              } else if (got) cam.x += max(v, 46 * R.u);
              cam.tilt = got ? 0.12 : 0;
              this.film.shift = [max(0, cam.x - x0 - 50 * R.u), 0];
              this.film.stretch = 1 / (1 + (cam.x - x0) / 900);
            },
            hits: {
              ...run.hits,
              2: () => this.say("grunt", 0.5),
              5: () => this.say("drag", 0.7, cam.x),
            },
            stop: () => {
              run.stop?.();
              this.cam = undefined;
              this.film = new Film(
                R,
                this.board.canvas.width /
                  (this.board.L.view.x1 - this.board.L.view.x0),
              );
              this.where = "front";
            },
          };
        },
      },
      { make: home },
      { make: () => this.wait(6) },
    ];
  }
  /**
   * Sent again while a dead end is still being cleared. He drops what he has, and if the screen is still
   * down he runs back to it and the new address goes up; otherwise it starts from the top.
   */
  again(host: string) {
    const S = this.screen,
      standing = S.there && !this.rolling && S.out > 0.9;
    this.cut();
    this.todo = [];
    this.steps = [];
    this.over = undefined;
    this.ending = false;
    this.failed = this.now = undefined;
    for (const e of this.extras) {
      const at = e.at?.();
      if (at) this.puff(at[0], 130, at[1], 12);
    }
    if (this.strip || this.watch || this.cam?.loose)
      this.puff(this.x * this.sc, 70, this.R.floor - 120 * this.R.u, 9);
    this.extras = [];
    this.strip = this.watch = undefined;
    this.line.forEach((g) => (g.gone ??= 0));
    this.hooded = this.hide = this.isBack = false;
    this.rise = 0;
    this.rope.let();
    this.shots = [];
    this.shownY = -1;
    this.pulls = 0;
    this.rolls = this.coming = undefined;
    this.count = { n: 0, f: 0, on: false, stuck: false };
    this.host = S.host = host;
    if (this.cam) Object.assign(this.cam, { loose: false, fold: 0, tilt: 0 });
    if (!standing) {
      this.where = "seat";
      this.todo = [{ make: () => down(this) }];
      return;
    }
    S.out = 1;
    S.next = undefined;
    S.roll = S.fall = 0;
    S.slide = { kind: "bare" };
    S.flap(1);
    this.say("rub", 0.6, this.R.screen[0] + this.R.screen[2] / 2);
    this.todo = [
      unhood(this),
      {
        make: () => {
          const c = this.run(this.su(this.R.screen[0] + this.R.screen[2] / 2), {
            speed: 14,
            face: 0,
          });
          return {
            ...c,
            stop: () => (c.stop!(), void (this.where = "screen")),
          };
        },
      },
    ];
  }
  /** Back to how the page was before anything was sent. */
  reset() {
    this.on = false;
    this.clip = undefined;
    this.todo = [];
    this.steps = [];
    this.screen = new Screen(this.R);
    this.rope = new Rope(this.R);
    this.film = new Film(
      this.R,
      this.board.canvas.width / (this.board.L.view.x1 - this.board.L.view.x0),
    );
    this.cam = undefined;
    this.rolling = undefined;
    this.ending = false;
    this.hooded = this.hide = this.isBack = false;
    this.rise = 0;
    this.line = [];
    this.extras = [];
    this.strip = this.watch = undefined;
    this.shots = [];
    this.now = this.failed = undefined;
    this.progress = this.trailing = this.pulls = this.cranks = 0;
    this.shownY = -1;
    this.rolls = this.coming = undefined;
    this.count = { n: 0, f: 0, on: false, stuck: false };
    this.where = "seat";
    this.floor.words.forEach((w) => (w.up = true));
  }
  /** The dead end has been played: hands the stage back. */
  finish(then: () => void) {
    this.over = then;
  }
  get back() {
    return this.isBack;
  }
  get hidden() {
    return this.hide;
  }

  /* ---------- waiting ---------- */

  /* ---------- one still for each step ---------- */

  /** Puts everything where it is once a step has been acted out. */
  settle() {
    const { R, screen: S } = this,
      at = this.now?.at,
      stand = (X: number, o: Partial<Pose>, where: Where) => {
        this.x = this.su(X);
        this.where = where;
        this.raw =
          this.shown =
          this.last =
            { ...REST, ...o, x: this.x, y: this.Y };
        this.blend = 1;
        this.trail = new Trail();
      };
    this.cut();
    this.todo = [];
    this.clip = undefined;
    S.drop = 0;
    S.out = 1;
    S.next = undefined;
    S.roll = 0;
    this.rope.let();
    this.hooded = false;
    this.strip = this.watch = undefined;
    this.line = [];
    this.extras = [];
    this.hide = this.isBack = false;
    this.rise = 0;
    this.floor.words.forEach((w) => {
      w.up = false;
      w.h.fill(0.03);
      w.still();
    });
    const shown = this.shots[this.shots.length - 1];
    this.count.on = false;
    S.slide = shown
      ? { kind: "shot", image: shown }
      : {
          kind:
            at && at !== "line" && at !== "camera" && at !== "open"
              ? "light"
              : "bare",
        };
    if (at && at !== "line")
      this.cam ??= { x: R.cam, tilt: 0, fold: 0, crank: 0.1 };
    if (this.cam)
      Object.assign(this.cam, {
        x: R.cam,
        tilt: 0,
        fold: 0,
        loose: undefined,
        hood: null,
      });
    this.film.fillTo(
      at === "watch" || at === "scroll" || at === "timing"
        ? round(5 + this.progress * 62)
        : 0,
    );
    if (this.failed) return stillEnd(this, this.failed, stand);
    if (!at)
      return stand(
        R.screen[0] + R.screen[2] / 2,
        { turn: 4.5, h: 102 },
        "screen",
      );
    if (at === "line") {
      this.lineUp(this.now && "place" in this.now ? this.now.place : 1, -99);
      return stand(
        this.lineX(this.line.length, this.line.length),
        { turn: 0.85, lean: 3, la: -0.2, ra: -0.2, h: 97 },
        "line",
      );
    }
    if (at === "camera")
      return stand(R.front, { turn: 0.9, lean: 14, la: 0.1, ra: 0.5 }, "front");
    if (at === "open") {
      this.count = { n: 6, f: 30, on: true, stuck: false };
      return stand(
        R.cord,
        { turn: -R.pull * 0.9, la: -0.6, ra: -0.6, lc: 0.6, rc: 0.6 },
        "cord",
      );
    }
    if (at === "follow") {
      const cam = this.cam!;
      cam.dolly = true;
      cam.x = R.cam - 110 * R.u;
      return stand(
        cam.x + R.front - R.cam,
        { h: 95, lean: -12, bend: 3, turn: 0.9, la: 0.3, ra: 0.5 },
        "dolly",
      );
    }
    if (at === "timing") {
      this.rise = (this.film.heightAt(R.pile + 6 * R.u) * 0.68) / this.sc;
      stand(R.pile + 6 * R.u, { ...TIME }, "pile");
      this.strip = { len: 104 * R.u, from: "l" };
      this.watch = { hand: 0.04, press: 0 };
      return;
    }
    stand(R.behind, CRANK, "hood");
    this.hooded = true;
    const p = reach(this.raw, -1, [
        this.cp.handle[0] / this.sc,
        this.cp.handle[1] / this.sc,
      ]),
      b = body(p),
      s = this.sc,
      o = (a: number, t: number, dx: number, dy: number): P => {
        const q = b.at(a, t);
        return [q[0] * s + dx * R.u, q[1] * s + dy * R.u];
      };
    this.raw = this.shown = this.last = p;
    this.cam!.hood = {
      over: [o(-0.7, 1, 0, -12), o(0.25, 1.02, 0, -13), o(0.95, 0.9, 8, -2)],
    };
  }
  memo(): Memo | undefined {
    return this.on
      ? {
          host: this.host,
          y: this.shownY,
          step: this.now,
          shots: this.shots,
          failed: this.failed,
        }
      : undefined;
  }
  /** Picks a recording up on a new canvas, or after the tab was away. */
  resume(m: Memo, progress: number) {
    this.on = true;
    this.host = this.screen.host = m.host;
    this.now = m.step;
    this.shots = m.shots.slice();
    this.shownY = m.y;
    this.progress = progress;
    this.failed = m.failed;
    this.settle();
  }
  /** The tab was away: if things went on without him, he is where they are now. */
  wake() {
    if (!this.on || !this.steps.length) return;
    const leave = this.steps.find((s) => "leave" in s),
      fail = this.steps.find((s) => "fail" in s),
      step = this.steps.filter((s): s is Step => "at" in s).pop();
    if (leave) return;
    if (step) this.now = step;
    this.steps = fail ? [fail] : [];
    this.settle();
  }

  /* ---------- drawing ---------- */

  private ticked = 0;
  counting() {
    const k = this.count;
    if (!k.on) return;
    // each number has half a second, until it sticks on 3
    const n = max(3, k.n - floor(k.f / 12)),
      stuck = n === 3 && k.f >= (k.n - 3) * 12 + 9;
    if (n !== this.ticked) {
      this.ticked = n;
      this.say("tick", 0.5, this.R.screen[0] + this.R.screen[2] / 2);
    }
    this.screen.slide = {
      kind: "count",
      n,
      hand: stuck ? 0.78 : (k.f % 12) / 12,
      stuck: stuck || k.stuck,
    };
  }
  /** Behind the field: the line, the screen and its rope. */
  under(x: Ctx, n: number) {
    const { R, sc } = this;
    // pencil drawings don't boil: each is drawn once and moved about
    const k =
        this.board.canvas.width / (this.board.L.view.x1 - this.board.L.view.x0),
      W = 190 * sc,
      H = 150 * sc;
    for (const g of this.line) {
      if (this.f < g.born) continue;
      if (!g.kept) {
        g.kept = document.createElement("canvas");
        g.kept.width = Math.ceil(W * k);
        g.kept.height = Math.ceil(H * k);
        const c = g.kept.getContext("2d")!;
        c.scale(k * sc, k * sc);
        c.translate(95, 140);
        drawSack(c, { ...g.pose, x: 0, y: 0 }, g.born, GHOST, {
          line: 0.7,
          stamp: FLOUR,
        });
      }
      const hop = g.gone === undefined ? abs(g.to - g.x) : 0;
      x.save();
      if (g.gone !== undefined) x.globalAlpha = max(0, 1 - g.gone / 14);
      else if (this.f - g.born < 6) x.globalAlpha = (this.f - g.born + 1) / 6;
      if (g.busy && g.gone === undefined) {
        const t = g.busy.f,
          k = io(t / 7) * (1 - io((t - 27) / 7)),
          p: Pose = [
            {
              ...g.pose,
              turn: mix(g.pose.turn, -0.7, k),
              lean: g.pose.lean - 9 * k,
            },
            {
              ...g.pose,
              lf: [0, -7 * max(0, sin(t * 0.7)) * k] as P,
              rf: [0, -7 * max(0, -sin(t * 0.7)) * k] as P,
              h: g.pose.h - 3 * k * abs(sin(t * 0.7)),
            },
            {
              ...g.pose,
              la: mix(g.pose.la, 0.95, k),
              lc: 1.1 * k,
              lean: g.pose.lean - 5 * k,
              h: g.pose.h + 3 * k,
            },
          ][g.busy.what];
        x.scale(sc, sc);
        drawSack(x, { ...p, x: g.x / sc, y: R.floor / sc }, twos(n), GHOST, {
          line: 0.7,
          stamp: FLOUR,
        });
        if (g.busy.what === 2 && k > 0.5) {
          const b = body({ ...p, x: g.x / sc, y: R.floor / sc });
          x.fillStyle = GHOST.cloth;
          x.strokeStyle = GHOST.ink;
          x.lineWidth = 1.2;
          x.beginPath();
          x.arc(b.tl[0] + 2, b.tl[1] + 3, 5, 0, 7);
          x.fill();
          x.stroke();
        }
      } else
        x.drawImage(
          g.kept,
          g.x + (g.gone ?? 0) * 9 - W / 2,
          R.floor - 140 * sc - min(12, hop * 0.4),
          W,
          H,
        );
      x.restore();
    }
    this.counting();
    if (this.screen.there) {
      this.hung(x, n);
      const top = R.screen[1] - this.screen.drop * (R.screen[1] - R.top + 90);
      if (R.rope < this.board.L.view.x1 + 400) this.rope.draw(x, n, top);
    }
    for (const e of this.extras) e.draw(x, n, false);
  }
  /** On the field, behind him. */
  mid(x: Ctx, n: number) {
    if (this.cam) this.camera(x, n);
    this.flour(x, false);
  }
  /** In front of him. */
  front(x: Ctx, n: number) {
    const { R, cam } = this,
      b = body(this.shown),
      s = this.sc,
      tl: P = [b.tl[0] * s, b.tl[1] * s],
      tr: P = [b.tr[0] * s, b.tr[1] * s];
    if (cam) {
      drawHood(x, R, cam, n);
      drawCamera(x, R, cam, n, "front");
      if (cam.loose) drawCrank(x, R.u, tl, 0.6, twos(n));
      if (this.film.count && !this.trailing)
        this.film.strand(x, this.cp.slot, n, cam.crank * 6);
    }
    this.film.draw(x, n);
    if (this.trailing && this.film.count) {
      const foot: P = [b.bl[0] * s, b.bl[1] * s],
        from: P = [
          R.pile + this.film.shift[0],
          R.floor - 30 * R.u + this.film.shift[1] * 0.6,
        ];
      drawStrip(
        x,
        [
          from,
          [mix(from[0], foot[0], 0.4) + 30, mix(from[1], foot[1], 0.5)],
          [mix(from[0], foot[0], 0.8) - 20, mix(from[1], foot[1], 0.8)],
          foot,
        ],
        R.u,
        twos(n),
      );
    }
    if (this.strip) {
      const a = this.strip.from === "l" ? tl : tr,
        L = this.strip.len,
        sw = sin(this.f * 0.15) * 5;
      drawStrip(
        x,
        [
          a,
          [a[0] + 3 + sw * 0.3, a[1] + L * 0.4],
          [a[0] - 4 + sw, a[1] + L * 0.8],
          [a[0] + 8 + sw, a[1] + L],
        ],
        R.u,
        twos(n),
        12,
      );
    }
    if (this.watch)
      drawWatch(
        x,
        [tr[0] + 4 * R.u, tr[1] + 8 * R.u],
        R.u,
        n,
        this.watch.hand + (this.f - this.tick) / 240,
        this.watch.press,
      );
    for (const e of this.extras) e.draw(x, n, true);
    this.flour(x, true);
  }
  /** The screen, kept between boils for as long as it hangs still with the same thing on it. */
  private hung(x: Ctx, n: number) {
    const S = this.screen,
      { R } = this,
      quiet =
        !S.lively &&
        !S.next &&
        !this.rolling &&
        S.drop === 0 &&
        S.out === 1 &&
        S.fall === 0,
      // what's on it, as far as it changes the drawing: the countdown and the bare light move on twos
      on =
        S.slide.kind === "count"
          ? `${S.slide.n}/${round(S.slide.hand * 12)}/${S.slide.stuck ? n % 4 : 0}`
          : S.slide.kind === "light"
            ? n - (n % 2)
            : S.slide.kind === "shot"
              ? (S.slide.soft ?? 0)
              : "";
    if (!quiet) {
      this.scrKey = "";
      return S.draw(x, n);
    }
    const k =
        this.board.canvas.width / (this.board.L.view.x1 - this.board.L.view.x0),
      [sx, , sw] = R.screen,
      box = [
        sx - 50 * R.u,
        R.top - 24,
        sw + 110 * R.u,
        R.floor + 16 - R.top + 24,
      ],
      // it boils half as often as he does, and never on the frame the camera is redrawn
      key = `${n - (n % 8)}/${S.host}/${on}`,
      c = (this.scrKept ??= document.createElement("canvas").getContext("2d")!);
    if (
      key !== this.scrKey ||
      this.scrKind !== S.slide.kind ||
      this.scrImage !== (S.slide.kind === "shot" ? S.slide.image : undefined)
    ) {
      this.scrKey = key;
      this.scrKind = S.slide.kind;
      this.scrImage = S.slide.kind === "shot" ? S.slide.image : undefined;
      const cw = Math.ceil(box[2] * k),
        ch = Math.ceil(box[3] * k);
      // a new sheet only when the size changes: making one is slow
      if (c.canvas.width !== cw || c.canvas.height !== ch) {
        c.canvas.width = cw;
        c.canvas.height = ch;
      } else {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, cw, ch);
      }
      c.setTransform(k, 0, 0, k, -box[0] * k, -box[1] * k);
      S.draw(c, n);
    }
    x.drawImage(c.canvas, box[0], box[1], box[2], box[3]);
  }
  private scrKept?: Ctx;
  private scrKey = "";
  private scrKind = "";
  private scrImage?: CanvasImageSource;
  /** The camera stands still most of the time, so its drawing is kept until the line boils or it moves. */
  private camera(x: Ctx, n: number) {
    const { R } = this,
      cam = this.cam!,
      u = R.u,
      k =
        this.board.canvas.width / (this.board.L.view.x1 - this.board.L.view.x0),
      box = [cam.x - 200 * u, R.floor - 330 * u, 400 * u, 345 * u],
      place = `${cam.x.toFixed(1)}/${cam.tilt.toFixed(3)}/${cam.fold.toFixed(2)}/${cam.dolly ? 1 : 0}/${(cam.shake ?? 0) > 0.3 ? n : 0}`,
      key = `${n - ((n + 2) % 4)}/${place}`,
      c = (this.camKept ??= document.createElement("canvas").getContext("2d")!);
    // on the move it would be redrawn every frame anyway, so it goes straight on
    const moving = place !== this.camPlace;
    this.camPlace = place;
    if (moving) {
      this.camKey = "";
      return drawCamera(x, R, cam, n, "back");
    }
    if (key !== this.camKey) {
      this.camKey = key;
      const cw = Math.ceil(box[2] * k),
        ch = Math.ceil(box[3] * k);
      // a new sheet only when the size changes: making one is slow
      if (c.canvas.width !== cw || c.canvas.height !== ch) {
        c.canvas.width = cw;
        c.canvas.height = ch;
      } else {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, cw, ch);
      }
      c.setTransform(k, 0, 0, k, -box[0] * k, -box[1] * k);
      drawCamera(c, R, cam, n, "back");
    }
    x.drawImage(c.canvas, box[0], box[1], box[2], box[3]);
  }
  private camKept?: Ctx;
  private camKey = "";
  private camPlace = "";
  /** The puffs of flour: those kicked up off the field go behind him, a burst goes over everything. */
  private flour(x: Ctx, over: boolean) {
    // flour is cut out of its own small sheet, so the whole picture isn't copied for a puff
    const k =
      this.board.canvas.width / (this.board.L.view.x1 - this.board.L.view.x0);
    for (const q of this.puffs) {
      if (!!q.over !== over) continue;
      const a = twos(this.f - q.f),
        w = Math.ceil(7 * q.s * k),
        h = Math.ceil(2.3 * q.s * k),
        c = (this.dust ??= document.createElement("canvas").getContext("2d")!);
      if (c.canvas.width < w || c.canvas.height < h) {
        c.canvas.width = Math.max(w, c.canvas.width);
        c.canvas.height = Math.max(h, c.canvas.height);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      c.setTransform(k, 0, 0, k, 3.5 * q.s * k, 1.95 * q.s * k);
      drawPuff(c, 0, 0, q.s, (a + 1) / q.len, a, 12 + round(q.x), PAL, {
        up: 0.42,
        spread: 1.4,
      });
      x.drawImage(
        c.canvas,
        0,
        0,
        w,
        h,
        q.x - 3.5 * q.s,
        q.y - 1.95 * q.s,
        w / k,
        h / k,
      );
    }
  }
}
