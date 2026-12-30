/** The soundtrack: one file, the four scenes back to back. Nothing is fetched until it is switched on. */
import { EVENTS } from "./cues";
import { FPS } from "./stage";

const FILE = "/motion/shoti/shoti.mp3";
/** how long a scene's last sound may ring on, in seconds */
const TAIL = 0.45;

class Sound {
  on = false;
  loading = false;
  private ctx?: AudioContext;
  private track?: AudioBuffer;
  private playing?: AudioBufferSourceNode;
  private ears = new Set<() => void>();

  listen = (f: () => void) => {
    this.ears.add(f);
    return () => void this.ears.delete(f);
  };
  state = () => (this.on ? "on" : this.loading ? "loading" : "off");
  private tell() {
    this.ears.forEach((f) => f());
  }

  /** Call from a click: browsers allow sound only after one. */
  async toggle() {
    if (this.on || this.loading) {
      this.on = this.loading = false;
      this.stop();
      this.tell();
      return;
    }
    this.loading = true;
    this.tell();
    try {
      this.ctx ??= new AudioContext();
      const awake = this.ctx.resume();
      if (!this.track) {
        const file = await fetch(FILE);
        if (!file.ok) throw new Error("no sound file");
        this.track = await this.ctx.decodeAudioData(await file.arrayBuffer());
      }
      await awake;
      this.on = this.loading;
    } catch {
      // without the file the page stays silent
      this.on = false;
    }
    this.loading = false;
    this.tell();
  }

  /** Plays a scene's part of the file from a point in the scene. */
  play(scene: number, seconds: number) {
    this.stop();
    const { ctx, track } = this,
      part = EVENTS.scenes[scene];
    if (!this.on || !ctx || !track || !part) return;
    const late = (ctx.outputLatency || 0) + (ctx.baseLatency || 0),
      into = Math.max(0, seconds + late + 0.01),
      left = part.frames / FPS + TAIL - into;
    if (left <= 0 || part.start + into >= track.duration) return;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = track;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.03);
    source.connect(gain).connect(ctx.destination);
    source.start(ctx.currentTime + 0.01, part.start + into, left);
    this.playing = source;
  }
  stop() {
    try {
      this.playing?.stop();
    } catch {
      /* it had already ended */
    }
    this.playing = undefined;
  }
}
export const sound = new Sound();
