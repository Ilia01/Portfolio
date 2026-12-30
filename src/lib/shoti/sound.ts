/** The soundtrack: one file, the four scenes back to back. */
import { PROPS, STEP } from "../sack/score";
import { Speaker } from "../sack/speaker";
import { EVENTS } from "./cues";
import { FPS } from "./stage";

const FILE = "/motion/shoti/shoti.mp3";
/** how long a scene's last sound may ring on, in seconds */
const TAIL = 0.45;

class Sound extends Speaker {
  private track?: AudioBuffer;
  private props?: AudioBuffer;
  private playing?: AudioBufferSourceNode;

  protected async load(ctx: AudioContext) {
    const get = async (name: string) => {
      const file = await fetch(name);
      if (!file.ok) throw new Error("no sound file");
      return ctx.decodeAudioData(await file.arrayBuffer());
    };
    [this.track, this.props] = await Promise.all([
      get(FILE),
      get("/motion/film/props.mp3"),
    ]);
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
  /** One of the single sounds. */
  hit(name: (typeof PROPS)[number], volume: number) {
    if (!this.on || !this.ctx || !this.props) return;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    source.buffer = this.props;
    gain.gain.value = volume;
    source.connect(gain).connect(this.ctx.destination);
    source.start(0, PROPS.indexOf(name) * STEP, STEP - 0.05);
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
