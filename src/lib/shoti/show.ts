/** Runs the four scenes on the page: one timeline at a time, with the drawings kept in step with it. */
import type { gsap as Gsap } from "gsap";
import { flour as flourWipe } from "../sack/kit";
import { SCENES } from "./scenes";
import { FPS, GROUND, Track, type Scene, type Take } from "./stage";

type Cel = {
  name: string;
  canvas: HTMLCanvasElement;
  x: CanvasRenderingContext2D;
  /** middle and size in stage units; the whole stage when left out */
  box?: number[];
  dirty: boolean;
  at: string;
};
/** frames a drawing is held once a scene is over */
const REST_HOLD = 4;
/** the flour covers the screen by the first, and has cleared by the second */
const COVERED = 6,
  GONE = 22;

export class Show {
  private now = -1;
  private wanted = -1;
  private line?: gsap.core.Timeline;
  private take?: Take;
  private cels: Cel[] = [];
  private drawn = -1;
  private wipe = { t: GONE, from: [0, 0], seed: 0, drawn: -1 };
  private parts: HTMLElement[];
  private stage: HTMLElement;
  private cloud: HTMLCanvasElement;
  private resized = 0;
  /** pixels to one unit of the scene that is up */
  private scale = 1;

  constructor(
    private root: HTMLElement,
    private gsap: typeof Gsap,
    private still: boolean,
    /** told when a scene starts, and with -1 when it is cut short */
    private onScene: (scene: number) => void,
  ) {
    Track.easeOf = (name) => gsap.parseEase(name);
    this.stage = root.querySelector<HTMLElement>(".stage")!;
    this.cloud = root.querySelector<HTMLCanvasElement>(".wipe")!;
    this.parts = [...root.querySelectorAll<HTMLElement>(".scene")];
    gsap.ticker.add(this.tick);
    window.addEventListener("resize", this.resize);
  }

  /** one stage unit in pixels, before a scene is enlarged */
  private unit = () =>
    this.root.querySelector<HTMLElement>(".unit")!.offsetWidth / 100;
  /** Wide screens show a scene larger, about the ground line, as far as it still fits. */
  private zoom() {
    const u = this.unit(),
      fit = SCENES[Math.max(0, this.now)].fit,
      w = this.stage.clientWidth / 2 / u,
      h = this.stage.clientHeight / 2 / u;
    return Math.max(1, Math.min(fit.most, w / fit.w, (h + GROUND) / fit.h));
  }
  private view() {
    const u = this.unit(),
      z = this.zoom();
    return {
      w: this.stage.clientWidth / 2 / u / z,
      h: (this.stage.clientHeight / 2 / u + GROUND) / z - GROUND,
      z,
      clear: 96 / u,
    };
  }

  /** Changes scene: at once on the first call, behind a cloud of flour after that. */
  go(n: number) {
    if (n === this.wanted) return;
    this.wanted = n;
    if (this.now < 0 || this.still) return this.open(n);
    this.onScene(-1);
    const { gsap, wipe } = this;
    const clear = () => {
      this.open(this.wanted);
      gsap.to(wipe, {
        t: GONE,
        duration: (GONE - COVERED) / 26,
        ease: "none",
        onUpdate: this.paintWipe,
      });
    };
    const busy = wipe.t < GONE;
    gsap.killTweensOf(wipe);
    if (busy) {
      wipe.t = COVERED;
      this.paintWipe();
      return clear();
    }
    const u = this.unit(),
      z = this.zoom(),
      from = this.take?.leave ?? [0, 0];
    wipe.from = [
      this.stage.clientWidth / 2 + from[0] * u * z,
      this.stage.clientHeight / 2 + GROUND * u + (from[1] - GROUND) * u * z,
    ];
    wipe.seed = n;
    wipe.t = 0;
    gsap.to(wipe, {
      t: COVERED,
      duration: 0.17,
      ease: "none",
      onUpdate: this.paintWipe,
      onComplete: clear,
    });
  }

  /** seconds into the scene that is playing, for the sound to join in */
  where(): [scene: number, seconds: number] | null {
    return this.line && this.now >= 0 && this.wipe.t >= COVERED
      ? [this.now, this.line.time()]
      : null;
  }

  private paintWipe = () => {
    const { wipe, cloud } = this,
      t = Math.floor(wipe.t),
      W = this.stage.clientWidth,
      H = this.stage.clientHeight;
    if (t === wipe.drawn) return;
    wipe.drawn = t;
    if (cloud.width !== W || cloud.height !== H) {
      cloud.width = W;
      cloud.height = H;
    }
    const x = cloud.getContext("2d")!;
    x.clearRect(0, 0, W, H);
    if (t < GONE)
      flourWipe(
        x,
        { x0: 0, y0: 0, x1: W, y1: H },
        t,
        wipe.from as [number, number],
        [W / 2, H * 0.55],
        wipe.seed,
      );
  };

  private open(n: number) {
    this.now = n;
    this.parts.forEach(
      (p, i) => (p.style.visibility = i === n ? "visible" : "hidden"),
    );
    this.start(0);
    this.onScene(n);
  }

  /** Builds the scene for the screen as it is now, and picks it up at a time. */
  private start(seconds: number) {
    const { gsap } = this,
      scene: Scene = SCENES[this.now],
      part = this.parts[this.now],
      view = this.view(),
      u = this.unit() * view.z,
      take = scene.make(view);
    part.style.setProperty("--z", String(view.z));
    this.scale = u;
    this.line?.kill();
    gsap.set(part.querySelectorAll("*"), { clearProps: "transform,opacity" });
    const line = gsap.timeline({ paused: true });
    for (const [selector, track] of take.tracks)
      part.querySelectorAll<HTMLElement>(selector).forEach((el, i) => {
        const t = typeof track === "function" ? track(i) : track,
          px = (prop: string, v: number) =>
            prop === "x" || prop === "y" ? v * u : v;
        gsap.set(
          el,
          Object.fromEntries(
            Object.entries(t.start).map(([k, v]) => [k, px(k, v)]),
          ),
        );
        for (const s of t.segments)
          if (s.f1 <= s.f0)
            line.set(el, { [s.prop]: px(s.prop, s.to) }, s.f0 / FPS);
          else
            line.fromTo(
              el,
              { [s.prop]: px(s.prop, s.from) },
              {
                [s.prop]: px(s.prop, s.to),
                duration: (s.f1 - s.f0) / FPS,
                ease: s.ease,
                immediateRender: false,
              },
              s.f0 / FPS,
            );
      });
    line.fromTo(
      part.querySelectorAll(".caption .line > span"),
      { y: 76 * this.unit() },
      { y: 0, duration: 0.7, ease: "power3.out", stagger: 0.09 },
      scene.caption / FPS,
    );
    take.more?.(line, part);
    // the clock runs on after the last move, so that he can go on breathing
    line.to({}, { duration: 3600 }, scene.frames / FPS);
    this.line = line;
    this.take = take;
    this.fit(part);
    this.drawn = -1;
    if (this.still) line.time(scene.frames / FPS);
    else line.time(seconds).play();
    this.tick();
  }

  private fit(part: HTMLElement) {
    const { w, h, z } = this.view(),
      u = this.unit() * z,
      ratio = Math.min(window.devicePixelRatio || 1, 2),
      tall = this.stage.clientHeight / u,
      whole = [0, tall / 2 - h, w * 2, tall];
    this.cels = [...part.querySelectorAll<HTMLCanvasElement>("[data-cel]")].map(
      (canvas) => {
        const box = canvas.dataset.box?.split(",").map(Number),
          [cx, cy, bw, bh] = box ?? whole,
          k = u * ratio;
        canvas.width = Math.round(bw * k);
        canvas.height = Math.round(bh * k);
        canvas.style.left = canvas.style.top = "0px";
        const x = canvas.getContext("2d")!;
        x.setTransform(k, 0, 0, k, -(cx - bw / 2) * k, -(cy - bh / 2) * k);
        return {
          name: canvas.dataset.cel!,
          canvas,
          x,
          box,
          dirty: false,
          at: "",
        };
      },
    );
  }

  private tick = () => {
    const { line, take } = this;
    if (!line || !take || document.hidden) return;
    const scene = SCENES[this.now],
      now = line.time() * FPS,
      f = Math.floor(now + 1e-3),
      shown =
        f < scene.frames ? take.shown(f) : f - ((f - scene.frames) % REST_HOLD);
    if (shown !== this.drawn) {
      this.drawn = shown;
      for (const cel of this.cels) {
        const paint = take.draw[cel.name];
        if (!paint) continue;
        const { x, canvas } = cel;
        if (cel.dirty) {
          x.save();
          x.setTransform(1, 0, 0, 1, 0, 0);
          x.clearRect(0, 0, canvas.width, canvas.height);
          x.restore();
        }
        x.save();
        cel.dirty = paint(x, shown) !== false;
        x.restore();
      }
    }
    // a drawing stays where it was made until the next one is up
    const u = this.scale;
    for (const cel of this.cels) {
      const ride = take.rides[cel.name];
      if (!ride) continue;
      const a = ride.at(shown),
        b = ride.at(Math.min(now, scene.frames)),
        at = `${((a.x - b.x) * u).toFixed(1)},${((a.y - b.y) * u).toFixed(1)}`;
      if (at === cel.at) continue;
      cel.at = at;
      const [l, t] = at.split(",");
      cel.canvas.style.left = `${l}px`;
      cel.canvas.style.top = `${t}px`;
    }
  };

  private resize = () => {
    window.clearTimeout(this.resized);
    this.resized = window.setTimeout(() => {
      if (this.line && this.now >= 0) this.start(this.line.time());
    }, 150);
  };

  end() {
    window.clearTimeout(this.resized);
    window.removeEventListener("resize", this.resize);
    this.gsap.ticker.remove(this.tick);
    this.gsap.killTweensOf(this.wipe);
    this.line?.kill();
  }
}
