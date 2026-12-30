import { inbetween, leap, mixPose, Trail } from "./act";
import { brush, drawPuff, REST, type P, type Pose } from "./draw";
import { clamp, figure, io, PAL, RED, twos, type Board } from "./kit";
import { field, paper } from "./page";
import { setWords, type Soft } from "./soft";
import type { SoundName } from "./score";
import { Shoot, type Memo } from "./shoot";
import type { Told } from "../motion/steps";

/** The character after the film: idle on the button, reacting to the pointer and the form. */

type Mood = "idle" | "watch" | "sad" | "gone";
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
  readonly shoot: Shoot;
  private raise = { at: 0, by: 0, to: 0, v: 0 };
  private squash = 0;
  private squashV = 0;
  private dip = SAG;
  private dipV = 0;
  private blend = 1;
  private last: Pose;
  private shown: Pose;
  private speed: P = [0, 0];
  private trail = new Trail();
  private puff?: { x: number; f: number; s: number };
  private still?: HTMLCanvasElement;
  private spree = 0;
  private nod = 1;
  private nodAt = -99;
  private low = 0;

  constructor(
    private board: Board,
    private say: Say = () => {},
    still = false,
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
    this.shoot = new Shoot(
      board,
      {
        words: this.words,
        say,
        thud: (size, X, quiet) => {
          this.x = X / this.sc;
          if (quiet) return void (this.dipV += 8 * size);
          this.dipV += 11 * size;
          this.nudge(size);
          this.say("thud", 0.8 * size, this.pan());
          this.shoot.puff(X, 120 * size, this.board.L.page.box[1] + 12);
        },
        push: (v) => (this.dipV += v),
        lift: (at, by) => {
          this.raise.at = at;
          this.raise.to = by;
        },
      },
      still,
    );
  }
  private get busy() {
    return this.shoot.on;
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
      !this.busy &&
      abs(X - this.shown.x * this.sc) < 78 &&
      Y > this.shown.y * this.sc - 215 &&
      Y < this.shown.y * this.sc
    );
  }
  wordAt([X, Y]: P) {
    return this.words.find(
      (w) =>
        w.up &&
        X > w.x - 6 &&
        X < w.end + 6 &&
        Y > w.y - w.cap - 20 &&
        Y < w.y + 24,
    );
  }

  poke() {
    if (this.act || this.mood === "gone" || this.busy) return;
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
    if (this.busy) {
      if (this.shoot.still && this.shoot.failed) this.return();
      return;
    }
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
    if (this.busy) return;
    this.squashV -= 9;
    this.dipV += 5;
    this.say("tap", 0.9, this.pan());
  }
  /** Back to the button, if he had wandered off. */
  private home() {
    if (this.act || abs(this.x - this.seat) < 6) return;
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
  /** What the form has to say. */
  told(e: Told) {
    const s = this.shoot;
    if (e.t === "typed") this.typed();
    else if (e.t === "press") this.press();
    else if (e.t === "drop") this.drop();
    else if (e.t === "sent") {
      this.act = undefined;
      this.mood = "idle";
      this.progress = 0.02;
      // sent again before the last one was cleared away: he carries on with what's standing
      if (s.on && !s.still) s.again(e.host);
      else {
        if (s.on) s.reset();
        s.begin(e.host, this.x);
      }
    } else if (e.t === "step") {
      this.progress = max(this.progress, e.progress);
      s.tell(e.step, e.progress);
    } else if (e.t === "shot") s.shot(e.image, e.y);
    else if (e.t === "fail") {
      this.progress = 0;
      if (e.why === "empty" || e.why === "link" || !s.on) {
        if (s.on) s.reset();
        this.act = undefined;
        this.mood = "idle";
        s.enter(this.place(REST));
      }
      s.fail(e.why);
      s.finish(() => this.back());
    }
  }
  /** Called off in the middle: he clears the stage and comes back to the button. */
  private drop() {
    const s = this.shoot;
    if (!s.on || s.ending) return;
    this.progress = 0;
    if (s.still) return this.return();
    s.steps = [];
    s.todo = s.todo.filter((b) => b.must);
    s.ending = true;
    s.play(s.strike());
    s.finish(() => this.back());
  }
  /** He has the page to himself again. */
  private back() {
    this.x = this.shoot.x;
    this.shown = this.shoot.shown;
    this.shoot.reset();
    this.low = this.f;
    this.mood = "idle";
    this.cutFrom();
    this.rest = 50;
  }
  memo(): Memo | undefined {
    return this.shoot.memo();
  }
  resume(m: Memo, progress: number) {
    this.progress = progress;
    this.shoot.resume(m, progress);
  }
  /** Jumps out of the top of the picture. Calls back when he is gone. */
  leave(gone: () => void) {
    if (this.busy) {
      this.mood = "gone";
      return this.shoot.leave(gone);
    }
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
    this.shoot.reset();
    this.progress = 0;
    this.x = this.seat;
    this.last = this.shown = this.place(REST);
    this.blend = 1;
  }

  /** Whether anything is moving enough to be worth drawing on every frame. */
  get lively() {
    return (
      !!this.act ||
      this.busy ||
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
    if (!this.act && !this.busy && --this.rest < 0) {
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
    const up = this.raise;
    if (up.to >= 0) up.by = up.to;
    else {
      // let go, it slaps back down
      up.v += -up.by * 0.5 - up.v * 0.3;
      up.by += up.v;
    }
    if (this.busy) {
      this.shoot.step();
      this.x = this.shoot.x;
      this.shown = this.shoot.shown;
      this.speed = this.shoot.speed;
      this.words.forEach((w) => w.step());
      return;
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
    this.words.forEach((w) => w.step());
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
    x.fillStyle = PAL.ink;
    // a letter that is lying flat is behind the screen, or under his feet: not worth a line
    for (const w of this.words)
      if (w.up || w.h.some((v) => v > 0.06)) w.draw(x);
    const sink = this.dip / this.sc,
      shoot = this.shoot,
      him = () => {
        if (this.mood === "gone" && !this.act && !this.busy) return;
        if (this.busy && shoot.hidden) return;
        const air = this.shown.y < this.top - 1;
        figure(
          x,
          { ...this.shown, y: this.shown.y + (air ? 0 : sink) },
          this.speed,
          this.lively ? n : 3 * round(this.f / 9),
          this.sc,
        );
      };
    if (this.busy) {
      if (shoot.back) him();
      shoot.under(x, n);
    }
    field(x, L, this.dip, at, 0, this.raise);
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
    if (this.busy) {
      shoot.mid(x, n);
      if (!shoot.back) him();
      shoot.front(x, n);
    } else him();
    b.grain();
  }
}
