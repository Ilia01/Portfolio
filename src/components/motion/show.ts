import { Film } from "@/lib/sack/film";
import { Keeper } from "@/lib/sack/keeper";
import { Board, flour, FPS, ratio, WIPE } from "@/lib/sack/kit";
import { fit } from "@/lib/sack/layout";
import type { P } from "@/lib/sack/draw";
import { score } from "@/lib/sack/score";
import type { Told } from "@/lib/motion/steps";

export type Phase = "film" | "field" | "rest";
/** Runs the opening: the film first, then the live character. */
export class Show {
  keeper!: Keeper;
  phase: Phase = "rest";
  private board!: Board;
  private film?: Film;
  private at = 0;
  private drawn = -1;
  private last = 0;
  private raf = 0;
  private seen = false;
  private wipe?: { t: number; to: number; done: boolean };
  private quality = 1;
  private slow = 0;
  private count = 0;
  private changed = false;
  private stops: (() => void)[] = [];

  constructor(
    private host: HTMLElement,
    private canvas: HTMLCanvasElement,
    private still: boolean,
    private onPhase: (p: Phase) => void,
  ) {
    this.build();
    const io = new IntersectionObserver(
      ([e]) => {
        this.seen = e.intersectionRatio > 0.12;
        this.sleep();
      },
      { threshold: [0, 0.12, 0.3] },
    );
    io.observe(host);
    let wait = 0;
    const ro = new ResizeObserver(() => {
      clearTimeout(wait);
      wait = window.setTimeout(() => {
        const { view, k } = this.board.L;
        if (
          Math.abs((view.x1 - view.x0) * k - host.clientWidth) > 1 ||
          Math.abs((view.y1 - view.y0) * k - host.clientHeight) > 1
        )
          this.rebuild();
      }, 120);
    });
    ro.observe(host);
    const hide = () => this.sleep();
    document.addEventListener("visibilitychange", hide);
    const off = score.listen(() => this.sound());
    this.stops.push(
      () => io.disconnect(),
      () => ro.disconnect(),
      () => clearTimeout(wait),
      () => document.removeEventListener("visibilitychange", hide),
      off,
    );
  }
  private build() {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.board = new Board(this.canvas, fit(w, h), ratio(w, h) * this.quality);
    this.keeper = new Keeper(
      this.board,
      (n, v, p) => score.hit(n, v, p),
      this.still,
    );
  }
  private rebuild() {
    const going = this.keeper.memo(),
      progress = this.keeper.progress;
    this.build();
    this.film = this.phase === "rest" ? undefined : new Film(this.board);
    if (going) this.keeper.resume(going, progress);
    this.drawn = -1;
    this.paint();
  }
  get awake() {
    return this.seen && !document.hidden;
  }
  private set(p: Phase) {
    if (p !== this.phase) {
      this.phase = p;
      this.onPhase(p);
    }
  }
  private get playing() {
    return this.phase !== "rest";
  }

  /** from: the frame to begin on. Later visits begin near the end. */
  play(later: boolean) {
    this.film ??= new Film(this.board);
    this.at = later ? (this.film.plan.cue.exit - 12) / FPS : 0;
    this.drawn = -1;
    this.wipe = undefined;
    this.phase = "film";
    this.onPhase("film");
    this.paint();
    this.sound();
    this.sleep();
  }
  /** Skip: covers the picture with flour and cuts to the jump onto the field. */
  skip() {
    if (this.phase !== "film" || this.wipe || !this.film) return;
    const to = this.film.plan.cue.last + 5;
    if (this.at * FPS >= to - 30) return;
    this.wipe = { t: 0, to, done: false };
    score.stop();
    score.hit("burst", 0.8);
  }
  rest() {
    this.set("rest");
    this.film = undefined;
    this.keeper.step();
    this.paint();
    this.sleep();
  }

  private sound() {
    const cutting = this.wipe && !this.wipe.done;
    if (this.playing && this.awake && !cutting && score.on)
      score.follow(this.at);
    else score.stop();
  }
  /** Passes on what the form says. With reduced motion every change is one new drawing. */
  told(e: Told) {
    this.keeper.told(e);
    if (this.still && !this.playing) {
      this.keeper.step();
      this.keeper.draw();
    }
  }
  private sleep() {
    if (this.awake && !this.raf && !(this.still && !this.playing)) {
      this.keeper.shoot.wake();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.sound();
    } else if (!this.awake && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      score.stop();
    }
  }

  private tick = (now: number) => {
    // the first frame can carry a time from just before it was asked for
    const dt = Math.max(0, Math.min(0.25, (now - this.last) / 1000));
    this.last = now;
    if (this.playing) this.run(dt);
    else {
      this.at += dt;
      const f = Math.floor(this.at * FPS);
      if (f !== this.drawn) {
        for (let i = Math.min(3, f - this.drawn); i > 0; i--)
          this.keeper.step();
        this.drawn = f;
        if (this.keeper.lively || this.changed || f % 2 === 0)
          this.keeper.draw();
        this.changed = this.keeper.lively;
      }
    }
    this.raf =
      this.still && !this.playing ? 0 : requestAnimationFrame(this.tick);
  };
  private run(dt: number) {
    const w = this.wipe,
      film = this.film!,
      { cue, end } = film.plan;
    if (w) {
      w.t += dt * FPS;
      if (!w.done && w.t >= 7) {
        w.done = true;
        this.at = w.to / FPS;
        score.follow(this.at);
      }
    }
    if (!w || w.done) this.at += dt;
    const f = Math.floor(this.at * FPS),
      key = w ? 1e5 + Math.floor(w.t) : f;
    if (f >= end) {
      this.at = 0;
      this.drawn = 0;
      this.film = undefined;
      this.set("rest");
      // sitting there is easy to draw, so it's sharp again
      if (this.quality < 1) {
        this.quality = 1;
        this.rebuild();
      }
      this.keeper.step();
      this.keeper.draw();
      return;
    }
    if (key === this.drawn) return;
    this.drawn = key;
    if (f >= cue.sit + 6) this.set("field");
    const t0 = performance.now();
    film.draw(f, { words: this.phase === "film" });
    if (w) {
      const { view, flour: at } = this.board.L;
      this.board.apart((c) => flour(c, view, w.t + 1, at.from, at.to, 3));
      if (w.t >= WIPE) this.wipe = undefined;
    }
    // lower the canvas resolution if drawing is slow
    this.slow += performance.now() - t0;
    if (++this.count === 24) {
      if (this.slow / 24 > 34 && this.quality > 0.6) {
        this.quality *= 0.75;
        const p = this.phase;
        this.build();
        this.film = new Film(this.board);
        this.phase = p;
      }
      this.count = this.slow = 0;
    }
  }
  private paint() {
    if (this.playing)
      this.film!.draw(
        Math.min(this.film!.plan.end - 1, Math.floor(this.at * FPS)),
        { words: this.phase === "film" },
      );
    else this.keeper.draw();
  }

  /** From the screen to the stage. */
  spot(e: { clientX: number; clientY: number }): P {
    const r = this.canvas.getBoundingClientRect(),
      { view, k } = this.board.L;
    return [
      view.x0 + (e.clientX - r.left) / k,
      view.y0 + (e.clientY - r.top) / k,
    ];
  }
  end() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    score.stop();
    this.stops.forEach((f) => f());
  }
}
