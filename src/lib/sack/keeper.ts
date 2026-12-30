import { inbetween, leap, mixPose, pace, Trail } from "./act";
import { brush, drawPuff, drawSack, REST, type P, type Pose } from "./draw";
import { clamp, figure, GHOST, io, PAL, RED, twos, type Board } from "./kit";
import { field, paper } from "./page";
import { setWords, type Soft } from "./soft";
import { FLOUR } from "./stamp";
import type { SoundName } from "./score";

/** The character after the film: idle on the button, reacting to the pointer and the form. */

type Mood = "idle" | "watch" | "wait" | "sad" | "gone";
type Act = {
  pose: (f: number) => Pose;
  len: number;
  hits?: Record<number, () => void>;
};
type Say = (name: SoundName, volume?: number, pan?: number) => void;

const { abs, hypot, max, min, sin, sign, round } = Math;
const SAG = 7;

const WAVE = inbetween(
  [
    [0, {}],
    [6, { h: 108, lean: 6, la: 1.05, ll: 40, ra: -0.1 }],
    [10, { la: 0.4, lean: 1 }],
    [14, { la: 1.15, lean: 7 }],
    [18, { la: 0.4, lean: 1 }],
    [22, { la: 1.1, lean: 6 }],
    [30, {}],
  ].map(
    ([f, p]) => [f, f === 0 || f === 30 ? REST : p] as [number, Partial<Pose>],
  ),
);
const SHAKE = inbetween([
  [0, REST],
  [4, { h: 84, bottom: 1.1 }],
  [7, { h: 92, lean: 8, turn: 1 }],
  [9, { h: 97, lean: -8, turn: -1 }],
  [11, { h: 101, lean: 8, turn: 1 }],
  [13, { h: 103, lean: -6, turn: -0.7 }],
  [17, { ...REST, h: 106 }],
  [22, REST],
]);
const STRETCH = inbetween([
  [0, REST],
  [8, { h: 82, bottom: 1.1, la: -0.3, ra: -0.3 }],
  [18, { h: 128, bottom: 0.84, top: 0.88, la: 1.25, ra: 1.25, lean: 5 }],
  [26, { h: 130, lean: -5 }],
  [32, { h: 90, bottom: 1.06, top: 1.02, la: 0.6, ra: 0.6, lean: 0 }],
  [38, REST],
]);

export class Keeper {
  readonly words: Soft[];
  progress = 0;
  private f = 0;
  private x: number;
  private readonly seat: number;
  private readonly sc: number;
  private mood: Mood = "idle";
  private act?: Act & { from: number };
  private rest = 40;
  private turnTo = 0;
  private turn = 0;
  private tilt = 0;
  private tiltTo = 0;
  private face = -1;
  private way = -1;
  private step0 = 0;
  private pacing = false;
  private squash = 0;
  private squashV = 0;
  private dip = SAG;
  private dipV = 0;
  private blend = 1;
  private last: Pose;
  private shown: Pose;
  private speed: P = [0, 0];
  private trail = new Trail();
  private marks: { p: Pose; f: number }[] = [];
  private puff?: { x: number; f: number; s: number };
  private still?: HTMLCanvasElement;
  private spree = 0;
  private nod = 1;
  private nodAt = -99;
  private low = 0;

  constructor(
    private board: Board,
    private say: Say = () => {},
  ) {
    const { page } = board.L;
    this.sc = page.sc;
    this.seat = this.x = page.seat / page.sc;
    this.words = setWords(page.lines, page.x0, page.gap, page.fs);
    this.words.forEach((w) => {
      w.up = true;
      w.h.fill(1);
    });
    this.last = this.shown = this.place(REST);
  }
  private get top() {
    return this.board.L.page.box[1] / this.sc;
  }
  private place(p: Pose): Pose {
    return { ...p, x: this.x, y: this.top };
  }
  private pan() {
    return ((this.x * this.sc) / this.board.L.w) * 1.4 - 0.7;
  }

  private feel(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    this.cutFrom();
  }
  private cutFrom() {
    this.last = this.shown;
    this.blend = 0;
  }
  private play(act: Act) {
    this.act = { ...act, from: this.f };
    this.cutFrom();
  }
  private land(size: number) {
    this.dipV += 11 * size;
    this.puff = { x: this.x * this.sc, f: this.f, s: 120 * size };
    this.nudge(size);
    this.say("thud", 0.8 * size, this.pan());
  }
  /** Pushes down the letters near a landing. */
  private nudge(size: number) {
    const X = this.x * this.sc;
    for (const w of this.words) {
      const d = max(0, w.x - X, X - w.end);
      if (d < 500)
        w.hit(
          w.end < X ? w.end : w.x,
          0.28 * size * (1 - d / 600),
          130,
          0.35 * size * sign(w.mid - X),
        );
    }
  }

  /** Where the pointer is, in stage units; null when it has left. */
  look(at: P | null) {
    if (!at) {
      this.turnTo = this.tiltTo = 0;
      return;
    }
    const X = this.x * this.sc,
      Y = this.top * this.sc - 100;
    this.turnTo = clamp((at[0] - X) / 420, -1, 1);
    this.tiltTo = clamp((at[1] - Y) / 420, -1, 1);
  }
  over([X, Y]: P) {
    return (
      this.mood !== "gone" &&
      !this.pacing &&
      abs(X - this.shown.x * this.sc) < 78 &&
      Y > this.shown.y * this.sc - 215 &&
      Y < this.shown.y * this.sc
    );
  }
  wordAt([X, Y]: P) {
    return this.words.find(
      (w) =>
        X > w.x - 6 && X < w.end + 6 && Y > w.y - w.cap - 20 && Y < w.y + 24,
    );
  }

  poke() {
    if (this.act || this.mood === "gone" || this.pacing) return;
    if (this.mood === "sad") this.mood = "idle";
    const spin = this.spree++ % 3,
      at: P = [this.x, this.top];
    const go = leap({
      from: at,
      to: at,
      crouch: 6,
      air: spin === 2 ? 15 : 11,
      height: [40, 58, 88][spin],
      squash: 52,
      twirl: spin === 1 ? 1 : 0,
      flip: spin === 2 ? -1 : 0,
      hang: 0.4,
    });
    this.jump(go, 6, spin === 2 ? 15 : 11, 0.7 + spin * 0.15);
  }
  private jump(
    go: (f: number) => Pose,
    crouch: number,
    air: number,
    size: number,
    then?: () => void,
  ) {
    const settle = inbetween([
        [0, { ...REST, h: 58, bottom: 1.2, la: 0.8, ra: 0.8 }, "out"],
        [2, { h: 47, bottom: 1.3, top: 1.15, la: 0, ra: 0 }, "out"],
        [8, { h: 112, bottom: 0.92, top: 0.94 }],
        [12, { h: 94, bottom: 1.03 }],
        [17, REST],
      ]),
      end = crouch + air;
    this.play({
      len: end + 17,
      pose: (f) => {
        if (f < end) {
          const p = go(f);
          this.x = p.x;
          return p;
        }
        return this.place(settle(f - end));
      },
      hits: {
        [crouch]: () => {
          this.dipV -= 5;
          this.say("boing2", 0.7, this.pan());
        },
        [end]: () => {
          this.land(size);
          then?.();
        },
      },
    });
  }
  wave() {
    if (!this.act && this.mood === "idle")
      this.play({
        pose: (f) => this.place(WAVE(f)),
        len: 30,
        hits: {
          5: () => this.say("flap", 0.5, this.pan()),
          13: () => this.say("flap", 0.4, this.pan()),
          21: () => this.say("flap", 0.4, this.pan()),
        },
      });
  }

  /** A key was pressed in the field. */
  typed() {
    this.home();
    if (!this.act) {
      this.feel("watch");
      this.squashV -= 6;
      this.nod = this.nod > 0 ? -1 : 1;
      this.nodAt = this.f;
    }
    this.rest = 34;
    this.say("tap", 0.5, this.pan());
  }
  press() {
    this.squashV -= 9;
    this.dipV += 5;
    this.say("tap", 0.9, this.pan());
  }
  /** Back to the button, if he had wandered off. */
  private home() {
    if (this.act || this.pacing || abs(this.x - this.seat) < 6) return;
    const crouch = 6,
      air = 15;
    this.mood = "idle";
    this.jump(
      leap({
        from: [this.x, this.top],
        to: [this.seat, this.top],
        crouch,
        air,
        height: 60,
        flip: 1,
        squash: 52,
        hang: 0.4,
      }),
      crouch,
      air,
      0.8,
    );
  }
  wait() {
    this.act = undefined;
    this.pacing = true;
    this.step0 = this.f;
    this.face = this.way = -1;
    this.progress = 0.02;
    this.feel("wait");
  }
  fail() {
    this.pacing = false;
    this.marks = [];
    this.progress = 0;
    this.act = undefined;
    this.low = this.f;
    this.feel("sad");
    this.rest = 130;
    this.say("flop", 0.8, this.pan());
  }
  cancel() {
    this.pacing = false;
    this.marks = [];
    this.progress = 0;
    this.feel("idle");
  }
  /** Jumps out of the top of the picture. Calls back when he is gone. */
  leave(gone: () => void) {
    this.pacing = false;
    const Y = this.top,
      up = this.board.L.view.y0 / this.sc - 60;
    const go = inbetween([
      [0, REST],
      [6, { h: 46, bottom: 1.32, top: 1.15, la: -0.7, ra: -0.7 }, "hold"],
      [8, {}, "in"],
      [10, { h: 158, bottom: 0.68, top: 0.78, la: 1.1, ra: 1.1 }, "even"],
      [16, {}],
    ]);
    this.mood = "gone";
    this.play({
      len: 17,
      pose: (f) => ({
        ...this.place(go(f)),
        y: f < 10 ? Y : Y + (up - Y) * ((f - 10) / 6),
      }),
      hits: {
        9: () => {
          this.dipV -= 9;
          this.say("boing4", 0.9, this.pan());
        },
        15: gone,
      },
    });
  }
  return() {
    this.mood = "idle";
    this.act = undefined;
    this.pacing = false;
    this.marks = [];
    this.progress = 0;
    this.x = this.seat;
    this.last = this.shown = this.place(REST);
    this.blend = 1;
  }

  /** Whether anything is moving enough to be worth drawing on every frame. */
  get lively() {
    return (
      !!this.act ||
      this.pacing ||
      this.blend < 1 ||
      abs(this.squashV) > 0.3 ||
      abs(this.dipV) > 0.3 ||
      abs(this.turnTo - this.turn) > 0.06 ||
      !!this.puff ||
      this.words.some((w) => w.lively)
    );
  }

  private pose(): Pose {
    const f = this.f,
      breath = sin(f * 0.13);
    if (this.act) return this.act.pose(f - this.act.from);
    if (this.pacing) {
      // he turns round at each end, slowing into it
      const [bx, , bw] = this.board.L.page.box,
        lo = (bx + 110) / this.sc,
        hi = (bx + bw - 110) / this.sc;
      if (this.x < lo) this.way = 1;
      else if (this.x > hi) this.way = -1;
      this.face += clamp(this.way - this.face, -0.22, 0.22);
      this.x += this.face * 4.4;
      const n = f - this.step0,
        p = mixPose(
          pace(n, 22, 24, 1),
          pace(n, 22, 24, -1),
          (1 - this.face) / 2,
        );
      if (n % 13 === 0) this.marks.push({ p: this.place(p), f });
      this.marks = this.marks.filter((m) => f - m.f < 28);
      if (n % 11 === 0) this.say("tap", 0.35, this.pan());
      return this.place(p);
    }
    if (this.mood === "sad") {
      // one long sigh, then slow heavy breathing, sinking a little further all the while
      const k = f - this.low,
        sigh = Math.exp(-(((k - 26) / 9) ** 2)) * 17,
        slow = sin(k * 0.1),
        sink = 7 * io(k / 70);
      return this.place({
        ...REST,
        h: 70 + sigh + slow * 2.4 - sink,
        bottom: 1.17 + sink * 0.008 - sigh * 0.006,
        top: 0.94 + sigh * 0.004,
        lean: 3 + this.turn * 3 + sin(k * 0.05) * 3,
        bend: -5,
        la: -0.6 + sigh * 0.05 + slow * 0.06,
        ra: -0.6 + sigh * 0.04 - slow * 0.06,
        turn: 0.35 + this.turn * 0.3,
      });
    }
    if (this.mood === "watch") {
      const q = this.nod * Math.exp(-(f - this.nodAt) * 0.12);
      return this.place({
        ...REST,
        h: 97 + breath * 1.6,
        lean: -23 + q * 6,
        bend: 5 - q * 3,
        turn: -0.95 + q * 0.16,
        la: -0.35 + breath * 0.08,
        ra: 0.25 - q * 0.3,
      });
    }
    return this.place({
      ...REST,
      h: 100 + breath * 1.5 - this.tilt * 5,
      lean: this.turn * 13,
      bend: this.turn * 3 * (1 + this.tilt),
      turn: this.turn * 0.95,
      la: 0.3 + breath * 0.05 + max(0, -this.tilt) * 0.25,
      ra: 0.3 + breath * 0.05 + max(0, -this.tilt) * 0.25,
    });
  }

  /** One frame. */
  step() {
    this.f++;
    if (this.act) {
      const n = this.f - this.act.from;
      if (n >= this.act.len) {
        this.act = undefined;
        if (this.mood !== "gone") this.cutFrom();
      } else this.act.hits?.[n]?.();
    }
    this.turn += (this.turnTo - this.turn) * 0.3;
    this.tilt += (this.tiltTo - this.tilt) * 0.3;
    this.squashV += -this.squash * 0.34 - this.squashV * 0.24;
    this.squash += this.squashV;
    this.dipV += (SAG - this.dip) * 0.4 - this.dipV * 0.28;
    this.dip += this.dipV;
    if (this.puff && this.f - this.puff.f > 11) this.puff = undefined;
    if (!this.act && !this.pacing && --this.rest < 0) {
      if (this.mood === "watch") {
        this.feel("idle");
        this.rest = 60;
      } else if (this.mood === "sad") {
        this.home();
        if (!this.act) this.feel("idle");
        this.rest = 70;
      } else if (this.mood === "idle") {
        const pick = [WAVE, STRETCH, SHAKE][round(this.f / 7) % 3],
          len = pick === WAVE ? 30 : pick === STRETCH ? 38 : 22;
        this.play({
          pose: (f) => this.place(pick(f)),
          len,
          hits:
            pick === SHAKE
              ? {
                  7: () => this.say("flap", 0.4, this.pan()),
                  11: () => this.say("flap", 0.4, this.pan()),
                }
              : undefined,
        });
        this.rest = 150 + (this.f % 90);
      }
    }
    let p = this.pose();
    if (this.blend < 1) {
      this.blend = min(1, this.blend + 0.2);
      p = { ...mixPose(this.last, p, io(this.blend)), x: p.x, y: p.y };
    }
    p = this.trail.step({
      ...p,
      h: max(30, p.h + this.squash),
      bottom: p.bottom - this.squash * 0.006,
    });
    this.speed =
      hypot(p.x - this.shown.x, p.y - this.shown.y) > 90
        ? [0, 0]
        : [p.x - this.shown.x, p.y - this.shown.y];
    this.shown = p;
    // words duck to let him through while he paces
    const X = this.x * this.sc,
      by = this.board.L.page.box[1];
    this.words.forEach((w) =>
      w.step(
        this.pacing && by - w.y < 130
          ? { x: X, half: 118, top: 0.46 }
          : undefined,
      ),
    );
  }

  draw() {
    const b = this.board,
      { x, L } = b,
      [bx, by, bw, bh] = L.page.box,
      at = this.x * this.sc,
      n = twos(this.f);
    b.base(x);
    x.globalAlpha = 1;
    if (!this.still) {
      paper(b);
      const c = b.layer();
      c.drawImage(b.canvas, 0, 0);
      this.still = c.canvas;
    } else b.lay(this.still);
    // the drawings he leaves while he paces lie under the letters
    for (const m of this.marks) {
      const age = this.f - m.f;
      if (age < 5) continue;
      x.save();
      x.globalAlpha = 1 - (age / 28) ** 2;
      x.scale(this.sc, this.sc);
      drawSack(x, m.p, m.f, GHOST, { line: 0.7, stamp: FLOUR });
      x.restore();
    }
    x.fillStyle = PAL.ink;
    for (const w of this.words) w.draw(x);
    field(x, L, this.dip, at, 0);
    if (this.progress) {
      x.fillStyle = RED;
      const w = bw * clamp(this.progress);
      brush(
        x,
        [
          [bx, by + bh],
          [bx + w / 2, by + bh + 1],
          [bx + w, by + bh],
        ],
        9,
        5 + n,
        { from: 0.9, to: 0.6, drift: 0.5 },
      );
    }
    if (this.puff) {
      const { x: X, f, s } = this.puff,
        a = twos(this.f - f);
      b.apart((c) =>
        drawPuff(c, X, by + 12, s, (a + 1) / 12, a, 12, PAL, {
          up: 0.42,
          spread: 1.4,
        }),
      );
    }
    const sink = this.dip / this.sc;
    if (this.mood !== "gone" || this.act) {
      const air = this.shown.y < this.top - 1;
      figure(
        x,
        { ...this.shown, y: this.shown.y + (air ? 0 : sink) },
        this.speed,
        this.lively ? n : 3 * round(this.f / 9),
        this.sc,
      );
    }
    b.grain();
  }
}
