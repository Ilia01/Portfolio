import { brush, REST, type P, type Pose } from "./draw";
import { Board, clamp, figure, mix, PAL, twos } from "./kit";
import { fit, type Frame } from "./layout";
import { paper } from "./page";
import { reach } from "./stance";

/** The blind between two pages. He comes down on its cord, and it goes back up with him on it. */

const { exp, sin, min, sqrt } = Math;
/** frames it takes to cover the page, and to be gone again */
export const COVER = 8;
export const OPEN = 11;
const CORD = 104;

export class Blind {
  private b: Board<Frame>;
  private sc: number;
  /** where the cord hangs */
  private at: number;

  constructor(canvas: HTMLCanvasElement) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      L = fit(w, h);
    this.b = new Board(
      canvas,
      { view: L.view, k: L.k },
      min(window.devicePixelRatio || 1, 2, sqrt(2.6e6 / (w * h))),
    );
    this.sc = L.page.sc * 0.92;
    this.at = mix(L.view.x0, L.view.x1, w > h ? 0.72 : 0.66);
  }

  /** Where the bottom edge is: f counts from the pull, or from the moment it's let go. */
  private edge(f: number, up: boolean) {
    const { y0, y1 } = this.b.L.view,
      low = y1 + 70;
    if (!up) return mix(y0 - 50, low, clamp(f / COVER) ** 1.7);
    // a tug to free the catch, then it's away
    if (f < 2) return low + 7 * f;
    return mix(low + 14, y0 - 140, clamp((f - 2) / (OPEN - 2)) ** 1.5);
  }

  /** One drawing. Past COVER on the way down the page is covered and nothing moves. */
  draw(f: number, up = false) {
    const b = this.b,
      { x, canvas } = b,
      { x0, x1, y0, y1 } = b.L.view,
      sc = this.sc,
      n = twos(Math.floor(f)),
      E = this.edge(f, up),
      v = this.edge(f + 1, up) - E,
      at = this.at + (up ? 9 : 6) * sin(f * 0.9 + 1);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, canvas.width, canvas.height);
    b.base(x);
    // his weight on the cord shows in the hem
    const sag = up ? -10 : 22,
      hem: P[] = [];
    for (let i = 0; i <= 40; i++) {
      const X = x0 - 10 + (i / 40) * (x1 - x0 + 20);
      hem.push([X, E - 8 + sag * exp(-(((X - this.at) / 230) ** 2))]);
    }
    x.save();
    x.beginPath();
    x.moveTo(x0 - 10, y0 - 60);
    hem.forEach((p) => x.lineTo(...p));
    x.lineTo(x1 + 10, y0 - 60);
    x.closePath();
    x.save();
    x.fillStyle = PAL.ink;
    x.globalAlpha = 0.12;
    x.translate(0, 16);
    x.fill();
    x.restore();
    x.clip();
    // the lines are on the blind, so they travel with it. It lands a little hard
    const jolt = up || f < COVER || f >= COVER + 2 ? 0 : f < COVER + 1 ? 9 : -3;
    paper(b, min(0, E - (y1 + 70)) + jolt);
    x.restore();
    x.fillStyle = PAL.ink;
    brush(x, hem, 13, 4 + n, { from: 1, to: 1, drift: 1 });
    if (E > y1 + 60 && !up) return;

    const top: P = [this.at, E + sag - 4],
      grip: P = [at, top[1] + CORD * (up ? 1.12 : 1)];
    brush(
      x,
      [
        top,
        [mix(top[0], grip[0], 0.5) + (up ? -4 : 3), mix(top[1], grip[1], 0.5)],
        grip,
      ],
      3.4,
      20 + n,
      { from: 1, to: 1 },
    );
    brush(
      x,
      [
        [grip[0] - 19, grip[1] + 1],
        [grip[0], grip[1] - 1],
        [grip[0] + 19, grip[1] + 2],
      ],
      10,
      30 + n,
      { from: 0.8, to: 0.8, rough: 0.2 },
    );
    // coming down he is all weight, going up he is pulled out long
    const h = up ? 126 + clamp(-v * 0.1, 0, 14) : 104 + clamp(v * 0.06, 0, 8),
      hang: Pose = {
        ...REST,
        x: grip[0] / sc + (up ? 3 : 0),
        y: grip[1] / sc + h + (up ? 30 : 26),
        h,
        top: up ? 0.8 : 0.9,
        bottom: up ? 0.82 : 1.2,
        lean: (up ? -5 : 7) * sin(f * 0.7 + 0.4),
        bend: up ? 3 : -2,
        rot: (up ? 0.09 : -0.07) * sin(f * 0.6 + 2),
        turn: up ? 0.5 : -0.4,
        lf: up ? [3, 9] : [4 * sin(f * 0.8), 3],
        rf: up ? [-2, 13] : [5 * sin(f * 0.8 + 1), 5],
      },
      g: P = [grip[0] / sc, grip[1] / sc],
      him = reach(reach(hang, -1, [g[0] - 6, g[1]]), 1, [g[0] + 6, g[1]]),
      // he'd be one long smear at this speed, so the drawing only gets a part of it
      speed: P = [0, clamp(v / sc, -60, 60) * 0.45];
    figure(x, him, speed, n, sc, { most: 1.12, reach: 0.8 });
  }
}
