/**
 * What happens when a scene is over: he stands under the picture and shoves it up, so the top of the next one shows
 * and it's plain there is more below. The picture always rests on his head, so its height is his.
 */
import { inbetween } from "../sack/act";
import { brush, drawSack, REST, type P, type Pose } from "../sack/draw";
import { PAL } from "../sack/kit";
import { FLOUR } from "../sack/stamp";

const SKY = "#9cc7ea",
  INK = "#1b1a2e";
/** frames between the end of a scene and his first push */
export const WAIT = 14;
/** from here on he only holds it, and shoves again now and then */
const UP = 50,
  AGAIN = 64;

const arms = (a: number) => ({ la: a, ra: a, ll: 20, rl: 20 });
const push = inbetween([
  [0, { ...REST, ...arms(1.1), h: 8, top: 1.3, bottom: 1.35 }, "out"],
  [6, { h: 52, top: 1.12, bottom: 1.14 }, "both"],
  [11, { h: 45, top: 1.18, bottom: 1.2, lean: -4 }, "both"],
  [19, { h: 60, top: 1.08, bottom: 1.1, lean: 5 }, "both"],
  [27, { h: 36, top: 1.24, bottom: 1.32, lean: 0, ...arms(0.8) }, "in"],
  [32, { h: 126, top: 0.88, bottom: 0.9, ...arms(1.35) }, "out"],
  [37, { h: 98, top: 1.05, bottom: 1.06 }, "both"],
  [42, { h: 111, top: 0.97, bottom: 0.97 }, "both"],
  [UP, { h: 105, top: 1, bottom: 1, ...arms(1.25) }],
]);
const shove = inbetween([
  [0, { ...REST, ...arms(1.25), h: 105 }, "both"],
  [6, { h: 88, top: 1.08, bottom: 1.12, ...arms(0.95) }, "in"],
  [10, { h: 118, top: 0.93, bottom: 0.94, ...arms(1.35) }, "out"],
  [15, { h: 101, top: 1.02, bottom: 1.03 }, "both"],
  [20, { h: 105, top: 1, bottom: 1, ...arms(1.25) }],
]);
const act = (g: number): Pose => {
  if (g <= UP) return push(g);
  const t = (g - UP) % AGAIN;
  return t >= AGAIN - 20
    ? shove(t - AGAIN + 20)
    : { ...shove(0), h: 105 + Math.sin((g - UP) / 9) * 0.8 };
};

export class Nudge {
  private x: CanvasRenderingContext2D;
  private words: HTMLElement;
  private last = -1;
  private wide = 0;
  constructor(
    private strip: HTMLElement,
    private canvas: HTMLCanvasElement,
    private hit: (name: "grunt" | "land" | "step", volume: number) => void,
  ) {
    this.x = canvas.getContext("2d")!;
    this.words = strip.querySelector("span")!;
  }

  hide(scene?: HTMLElement) {
    this.last = -1;
    this.strip.style.height = "0";
    this.strip.tabIndex = -1;
    this.canvas.style.visibility = "hidden";
    if (scene) scene.style.translate = "";
  }

  /** g counts frames since the scene was over */
  show(scene: HTMLElement, g: number) {
    const wide = this.words.offsetWidth;
    if (g < 0 || (g === this.last && wide === this.wide)) return;
    this.wide = wide;
    const { canvas, strip, x } = this;
    if (this.last < 0) this.size();
    const { width: W, height: H } = canvas,
      ratio = W / canvas.clientWidth,
      sc = this.scale(),
      // the held pose is drawn on twos, a push on every frame
      f = g > UP && (g - UP) % AGAIN < AGAIN - 20 ? g - (g % 2) : g,
      p = act(f),
      lift = (p.h + 9) * sc;
    for (const [at, name, v] of [
      [0, "step", 0.6],
      [28, "grunt", 0.9],
      [37, "land", 0.6],
    ] as const)
      if (this.last < at && g >= at && g < at + 6) this.hit(name, v);
    this.last = g;
    strip.style.height = `${lift}px`;
    strip.tabIndex = 0;
    scene.style.translate = `0 ${-lift}px`;
    canvas.style.visibility = "visible";

    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
    x.setTransform(ratio, 0, 0, ratio, 0, H);
    const w = canvas.clientWidth,
      box = this.words.getBoundingClientRect(),
      off = canvas.getBoundingClientRect(),
      left = box.left - off.left;
    x.fillStyle = SKY;
    x.fillRect(0, -lift, w, lift + 1);
    x.fillStyle = INK;
    brush(
      x,
      Array.from({ length: 24 }, (_, i): P => {
        const at = (i / 23) * (w + 40) - 20,
          near = (at - left + 52 * sc) / (90 * sc);
        // it gives a little where his head is
        return [
          at,
          -lift - 3 * sc * Math.exp(-near * near) + Math.sin(i * 1.7),
        ];
      }),
      7 * sc,
      5,
      { from: 1, to: 1, drift: 1.4 },
    );
    if (this.strip.dataset.last === undefined) {
      const bob = [0, 3, 6, 3][Math.floor(f / 4) % 4],
        X = box.right - off.left + 30 * sc,
        Y = box.top + box.height / 2 - off.bottom + bob * sc;
      brush(
        x,
        [
          [X, Y - 20 * sc],
          [X + 1, Y],
          [X, Y + 18 * sc],
        ],
        8 * sc,
        3,
        { from: 0.9, to: 0.8 },
      );
      brush(
        x,
        [
          [X - 13 * sc, Y + 6 * sc],
          [X, Y + 20 * sc],
          [X + 13 * sc, Y + 5 * sc],
        ],
        8 * sc,
        8,
        { from: 0.8, to: 0.8 },
      );
    }
    x.translate(left - 52 * sc, -4 * sc);
    x.scale(sc, sc);
    drawSack(x, p, f, PAL, { stamp: FLOUR });
  }

  private scale = () => Math.min(1.15, 0.72 + this.canvas.clientWidth / 3400);
  private size() {
    const { canvas } = this,
      ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
  }
}
