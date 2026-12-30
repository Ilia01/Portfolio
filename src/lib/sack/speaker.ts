/**
 * Sound that's on from the start and stays off for good once someone turns it off. Browsers only let a page make
 * noise after a click, a tap or a key, so when it's too early it waits for the first one and joins in from there.
 */

const PREF = "motion-sheet-sound";
const HANDS = ["pointerdown", "pointerup", "keydown"] as const;
export type SoundState = "on" | "off" | "loading" | "waiting";

export abstract class Speaker {
  protected ctx?: AudioContext;
  private wanted = false;
  private loaded = false;
  private started = false;
  private ears = new Set<() => void>();

  /** Fetches and decodes what the page plays. */
  protected abstract load(ctx: AudioContext): Promise<void>;
  abstract stop(): void;

  get on() {
    return this.wanted && this.loaded && this.ctx?.state === "running";
  }
  listen = (f: () => void) => {
    this.ears.add(f);
    return () => void this.ears.delete(f);
  };
  /** one value for the interface to follow */
  state = (): SoundState =>
    !this.wanted
      ? "off"
      : this.on
        ? "on"
        : this.ctx?.state === "running"
          ? "loading"
          : "waiting";
  private tell = () => this.ears.forEach((f) => f());

  /** Call once the page is up. */
  begin() {
    if (this.started) return;
    this.started = true;
    let off: string | null = null;
    try {
      off = localStorage.getItem(PREF);
    } catch {
      /* no storage, so nothing was turned off */
    }
    if (off !== "off") void this.start();
  }
  toggle() {
    if (this.wanted && this.ctx?.state === "running") {
      this.wanted = false;
      this.stop();
    } else void this.start();
    try {
      localStorage.setItem(PREF, this.wanted ? "on" : "off");
    } catch {
      /* it will just forget */
    }
    this.tell();
  }

  private async start() {
    this.wanted = true;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.ctx.addEventListener("statechange", this.tell);
      HANDS.forEach((e) => window.addEventListener(e, this.wake, true));
    }
    this.ctx.resume().catch(() => {});
    this.tell();
    if (this.loaded) return;
    try {
      await this.load(this.ctx);
      this.loaded = true;
    } catch {
      // without the files the page stays silent
      this.wanted = false;
    }
    this.tell();
  }
  private wake = (e: Event) => {
    // the button deals with its own clicks
    if (e.target instanceof Element && e.target.closest("[data-sound]")) return;
    if (this.ctx?.state === "running")
      HANDS.forEach((n) => window.removeEventListener(n, this.wake, true));
    else if (this.wanted) this.ctx?.resume().catch(() => {});
  };
}
