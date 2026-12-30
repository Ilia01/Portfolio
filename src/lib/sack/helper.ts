import { drawPuff, REST, type Pose } from "./draw";
import { clamp, figure, mix, PAL, twos, type Ctx } from "./kit";
import { reach } from "./stance";

const { sin, abs, min } = Math;

/** Which end of a move he has got hold of: standing on its start, hanging off its end, or riding along on the whole thing. */
export type Hold = "start" | "end" | "move";

/** frames for the cloud he comes and goes in */
const PUFF = 9;

/**
 * He helps with whatever is being dragged on the sheet. The bar he has hold of is at 0,0 and the
 * caller moves the picture along with it, so all this needs to know is how fast it is going.
 */
export class Helper {
  private n = 0;
  private left = -1;
  /** height, sideways lean and swing, each on a spring */
  private h = 58;
  private hv = 0;
  private lean = 0;
  private lv = 0;
  private v = 0;

  constructor(
    readonly hold: Hold,
    /** which way there is room to swing */
    private side: 1 | -1,
  ) {}

  leave() {
    if (this.left < 0) this.left = this.n;
  }
  get gone() {
    return this.left >= 0 && this.n - this.left > PUFF;
  }

  /** One frame on. v is how far the bar went since the last one, in his units. */
  step(v: number) {
    this.n++;
    this.v = mix(this.v, clamp(v, -34, 34), 0.5);
    const under = this.hold === "end",
      busy = abs(this.v) > 0.7,
      // pulling down he goes long, pushing up he bunches. On top of a bar it is the other way about
      want = 100 + (under ? this.v * 1.25 : -abs(this.v) * 0.9 - this.v * 0.35);
    this.hv += (clamp(want, 56, 136) - this.h) * 0.34 - this.hv * 0.42;
    this.h += this.hv;
    const to = busy ? 0 : this.side * 5 * sin(this.n * 0.21);
    this.lv +=
      (to - this.v * this.side * 0.5 - this.lean) * 0.2 - this.lv * 0.3;
    this.lean += this.lv;
  }

  private pose(): Pose {
    const { h, lean, v, n } = this,
      wide = clamp(1 + (100 - h) / 190, 0.86, 1.3),
      base: Pose = {
        ...REST,
        h,
        lean,
        top: mix(1, wide, 0.7),
        bottom: wide,
      };
    if (this.hold === "end") {
      const kick = v < -0.7 ? sin(n * 1.5) * 9 : 3 * sin(n * 0.3),
        p: Pose = {
          ...base,
          y: 25 + h,
          rot: (lean * 0.9 * Math.PI) / 180,
          la: 1.3,
          ra: 1.3,
          turn: this.side * 0.25,
          lf: [-2 + kick * 0.4, min(0, kick) + 3],
          rf: [2 + kick * 0.4, min(0, -kick) + 3],
        };
      return reach(reach(p, -1, [-31, 1]), 1, [31, 1]);
    }
    // sat down on it, and rocking to make it go
    if (this.hold === "start")
      return {
        ...base,
        y: 2,
        h: h * 0.7,
        bottom: wide * 1.2,
        top: mix(1.02, wide, 0.5),
        lean: lean * 1.3,
        rot: (lean * 0.8 * Math.PI) / 180,
        turn: this.side * 0.35,
        la: -0.15 + clamp(-v * 0.06, -0.3, 1.1),
        ra: -0.15 + clamp(-v * 0.06, -0.3, 1.1),
        lf: [-8, 7 + 5 * sin(n * 0.5)],
        rf: [8, 7 - 5 * sin(n * 0.5)],
      };
    // along for the ride, arms out
    return {
      ...base,
      y: 0,
      rot: (lean * 1.1 * Math.PI) / 180,
      la: 0.5 + lean * 0.05 + clamp(v * 0.05, -0.5, 0.9),
      ra: 0.5 - lean * 0.05 + clamp(v * 0.05, -0.5, 0.9),
      lf: [-5, 0],
      rf: [5, 0],
    };
  }

  draw(x: Ctx, sc: number) {
    const { n, left } = this,
      off = left < 0 ? -1 : n - left,
      mid = this.hold === "end" ? 78 : -46;
    if (off < 2) {
      const p = this.pose();
      if (n < 3) {
        x.save();
        x.translate(0, mid * sc);
        x.scale(0.7 + n * 0.12, 0.7 + n * 0.12);
        x.translate(0, -mid * sc);
      }
      figure(x, p, [0, 0], twos(n), sc, { lines: false });
      if (n < 3) x.restore();
    }
    for (const [from, seed] of [
      [0, 3],
      [left, 17],
    ]) {
      const t = n - from;
      if (from < 0 || t < 0 || t >= PUFF) continue;
      drawPuff(
        x,
        0,
        (mid + 34) * sc,
        (from ? 62 : 34) * sc,
        (twos(t) + 1) / PUFF,
        twos(t),
        seed,
        PAL,
        { up: 0.7, spread: 1 },
      );
    }
  }
  /** whether a sound is due: he only groans at a good pull */
  get strains() {
    return abs(this.v) > 9;
  }
}
