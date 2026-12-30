import { FPS, grain } from "../kit";
import { score } from "../score";
import type { Soft } from "../soft";
import { Player, SHELF, type Act, type Shot } from "./stage";

/** Plays performances on a canvas at 24 frames a second. Only one of these runs at a time on the page. */

/** whichever one is playing */
const now: { run: Run | null } = { run: null };

/** True while one of them is in the middle of a performance. */
export const someonePlaying = () => !!now.run?.playing;

export class Run {
  private players: Player[] = [];
  private acts: Act[] = [];
  private word?: Soft;
  private labels?: string[];
  private raf = 0;
  private began = 0;
  private shown = -1;
  private width = 0;
  playing = false;
  /** told about every new drawing, and when it is over */
  onFrame?: (shots: Shot[], f: number) => void;
  onEnd?: () => void;
  /** quieter for the small ones */
  loud = 1;

  constructor(private canvas: HTMLCanvasElement) {}

  get total() {
    return Math.max(0, ...this.acts.map((a) => a.total));
  }
  get shelf() {
    return this.word && this.acts[0]?.stage.tall ? SHELF : 0;
  }

  /** New performances for the same canvas. They are shown finished, or at their first frame. */
  set(acts: Act[], word?: Soft, finished = false, labels?: string[]) {
    this.labels = labels;
    this.halt();
    this.acts = acts;
    this.word = word;
    this.width = 0;
    this.fit();
    this.still(finished ? this.total : 0);
  }
  /** Sizes the canvas for the room it has. */
  fit() {
    const c = this.canvas,
      st = this.acts[0]?.stage,
      w = c.clientWidth;
    if (!st || !w || Math.abs(w - this.width) < 1) return false;
    this.width = w;
    const r = Math.min(window.devicePixelRatio || 1, 2),
      k = (w * r) / st.w;
    c.width = Math.round(w * r);
    c.height = Math.round((st.h + this.shelf) * k);
    c.getContext("2d")!.setTransform(k, 0, 0, k, 0, 0);
    this.players = this.acts.map(
      (a, i) =>
        new Player(c, a, i ? undefined : this.word, {
          letters: i === this.acts.length - 1,
          label: this.labels?.[i],
          bell: !!this.labels && !i,
          shelf: this.shelf,
        }),
    );
    if (this.shown >= 0) this.paint(this.shown);
    return true;
  }
  private paint(f: number) {
    this.shown = f;
    this.players.forEach((p, i) => p.draw(Math.min(f, p.act.total), i === 0));
    grain(this.canvas.getContext("2d")!, true);
    this.onFrame?.(
      this.acts.map((a) => a.shots[Math.min(f, a.total)]),
      f,
    );
  }
  still(f: number) {
    this.halt();
    this.paint(f);
  }

  /** For anyone who has asked for no movement: the paper cleared, then the finished drawing again. */
  redraw() {
    this.still(0);
    setTimeout(() => !this.playing && this.still(this.total), 280);
  }

  private halt() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.playing) {
      this.playing = false;
      if (now.run === this) now.run = null;
    }
  }
  /** Stops where it is and shows how it ends. */
  finish() {
    if (!this.playing) return;
    this.still(this.total);
    this.word?.still();
    this.onEnd?.();
  }
  play() {
    if (now.run !== this) now.run?.finish();
    this.halt();
    now.run = this;
    this.playing = true;
    this.began = performance.now();
    this.shown = -1;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    // the first frame can carry a time from just before it was asked for
    const f = Math.max(0, Math.floor(((now - this.began) / 1000) * FPS)),
      last = this.total;
    if (f !== this.shown) {
      // anything on a frame that was skipped still happens
      for (let g = this.shown + 1; g <= Math.min(f, last); g++) this.cues(g);
      this.word?.step();
      this.paint(Math.min(f, last));
    }
    if (f < last || this.word?.lively)
      this.raf = requestAnimationFrame(f < last + 60 ? this.tick : this.over);
    else this.over();
  };
  private over = () => {
    this.raf = 0;
    this.playing = false;
    if (now.run === this) now.run = null;
    this.word?.still();
    this.paint(this.total);
    this.onEnd?.();
  };
  private cues(f: number) {
    // a race starts on the bell
    if (this.labels && f === this.acts[0]?.lead)
      score.hit("ding", 0.45 * this.loud, -0.4);
    for (const a of this.acts) {
      const w = a.stage.w;
      for (const c of a.cues ?? [])
        if (c.f === f) {
          const at = a.anchor(Math.min(f, a.total));
          score.hit(
            c.name,
            (c.v ?? 1) * this.loud,
            at ? (at[0] / w) * 1.2 - 0.6 : 0,
          );
        }
      if (!this.word) continue;
      for (const b of a.bumps ?? [])
        if (b.f === f) this.word.hit(b.x, b.force, 150, b.side ?? 0);
      // he has backed into the word
      const at = a.anchor(f),
        v = a.speed[f]?.[0] ?? 0,
        wall = a.stage.wall;
      if (wall && at && v < -1 && at[0] - 44 * a.stage.sc < wall + 4)
        this.word.hit(wall - 40, 0.04, 90, Math.max(-1.6, v * 0.12));
    }
  }

  /** A finger on the letters. True if it found one. */
  poke(clientX: number, clientY: number) {
    const w = this.word,
      st = this.acts[0]?.stage;
    if (!w || !st) return false;
    const r = this.canvas.getBoundingClientRect(),
      k = st.w / r.width,
      X = (clientX - r.left) * k,
      Y = (clientY - r.top) * k;
    if (
      X < w.x - 10 ||
      X > w.end + 10 ||
      Y > w.y + 20 ||
      Y < w.y - w.size * 0.8
    )
      return false;
    w.hit(X, 0.5, 100, 0);
    score.hit("boing2", 0.6, (X / st.w) * 1.2 - 0.6);
    if (!this.raf) {
      const f = Math.max(0, this.shown);
      let left = 90;
      const wobble = () => {
        w.step();
        this.paint(f);
        this.raf = w.lively && --left > 0 ? requestAnimationFrame(wobble) : 0;
        if (!this.raf) {
          w.still();
          this.paint(f);
        }
      };
      this.raf = requestAnimationFrame(wobble);
    }
    return true;
  }
  drop() {
    this.halt();
  }
}
