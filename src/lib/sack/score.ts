import { Speaker } from "./speaker";

/** The film's soundtrack, and single sounds for everything after it. */

/** seconds from one single sound to the next, in both files */
export const STEP = 1.2;
/** order of the single sounds, as laid out by design/film-sound/sprite.py */
const NAMES = [
  "boing0",
  "boing1",
  "boing2",
  "boing3",
  "boing4",
  "thud",
  "tap",
  "flop",
  "flap",
  "rush",
  "burst",
  "wobble",
  "strain",
  "note0",
  "note1",
  "note2",
  "note3",
  "note4",
  "note5",
] as const;
/** The recorded ones: props and what he does with them. Same order as design/film-sound/props.py */
export const PROPS = [
  "step",
  "skid",
  "land",
  "grunt",
  "sigh",
  "yawn",
  "rope",
  "unroll",
  "snapup",
  "sheet",
  "drag",
  "clank",
  "kick",
  "screw",
  "click",
  "crank",
  "film",
  "leader",
  "ding",
  "scribble",
  "paper",
  "knock",
  "bang",
  "spring",
  "smoke",
  "plug",
  "belt",
  "creak",
  "wheels",
  "fuse",
  "rocket",
  "cannon",
  "pile",
  "twang",
  "bounce",
  "shrug",
  "snatch",
  "board",
  "whump",
  "far",
  "scrabble",
  "watch",
  "blow",
  "tick",
  "hood",
  "cough",
  "rub",
] as const;
export type SoundName = (typeof NAMES)[number] | (typeof PROPS)[number];

class Score extends Speaker {
  private out?: GainNode;
  private film?: AudioBuffer;
  private singles?: AudioBuffer;
  private props?: AudioBuffer;
  private track?: AudioBufferSourceNode;

  protected async load(ctx: AudioContext) {
    this.out = ctx.createGain();
    this.out.connect(ctx.destination);
    const get = async (name: string) =>
      ctx.decodeAudioData(
        await (await fetch(`/motion/film/${name}.mp3`)).arrayBuffer(),
      );
    [this.film, this.singles, this.props] = await Promise.all([
      get("film"),
      get("sounds"),
      get("props"),
    ]);
  }

  /** Runs the soundtrack from a point in the film, allowing for the time sound takes to reach the speakers. */
  follow(seconds: number) {
    this.stop();
    if (!this.on || !this.ctx || !this.out || !this.film) return;
    const late = (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0),
      at = seconds + late + 0.01;
    if (at >= this.film.duration) return;
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain();
    s.buffer = this.film;
    g.gain.setValueAtTime(0, this.ctx.currentTime);
    g.gain.linearRampToValueAtTime(1, this.ctx.currentTime + 0.03);
    s.connect(g).connect(this.out);
    s.start(this.ctx.currentTime + 0.01, Math.max(0, at));
    this.track = s;
  }
  stop() {
    try {
      this.track?.stop();
    } catch {
      /* it had already ended */
    }
    this.track = undefined;
  }

  private touched = 0;
  /** For things on the page that answer a hand: quiet, and never two at once. */
  touch(name: SoundName, volume = 0.3, pan = 0) {
    const now = performance.now();
    if (now - this.touched < 280) return;
    this.touched = now;
    this.hit(name, volume, pan);
  }

  hit(name: SoundName, volume = 1, pan = 0) {
    const own = (NAMES as readonly string[]).indexOf(name),
      prop = (PROPS as readonly string[]).indexOf(name),
      sheet = own < 0 ? this.props : this.singles;
    if (own < 0 && prop < 0) return;
    if (!this.on || !this.ctx || !this.out || !sheet) return;
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      p = this.ctx.createStereoPanner();
    s.buffer = sheet;
    g.gain.value = volume;
    p.pan.value = Math.max(-0.7, Math.min(0.7, pan));
    s.connect(g).connect(p).connect(this.out);
    s.start(0, (own < 0 ? prop : own) * STEP, STEP - 0.05);
  }
}
export const score = new Score();
