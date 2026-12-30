import { brush, REST, rng, type P } from "./draw";
import { drawNail, type Rig } from "./gear";
import { Board, figure, PAL, twos, type Ctx } from "./kit";
import { fit, type Layout } from "./layout";
import { paper } from "./page";
import type { SoundName } from "./score";
import { Shoot, type Bit, type Clip } from "./shoot";
import { trudge } from "./takes";

/** Two pages with nothing on them: a recording that has run out, and an address that was never there. */

export type GoneKind = "expired" | "missing";
const FLOOR = 770,
  SC = 2;

/** A stage 700 wide that sits on the bottom of whatever window it gets. */
function stage(width: number, height: number): Layout {
  const k = Math.min(width / 700, height / 840),
    spare = width / k - 700,
    // in a wide window the words are on the left, so he keeps to the right
    ox = spare * (spare > 300 ? 0.78 : 0.5),
    L = fit(1600, 900);
  return {
    ...L,
    w: 700,
    h: 900,
    k,
    view: { x0: -ox, y0: 900 - height / k, x1: 700 + spare - ox, y1: 900 },
    page: {
      ...L.page,
      sc: SC,
      seat: 470,
      box: [-ox - 40, FLOOR, 780 + spare, 0],
    },
  };
}

export class GoneScene {
  private board: Board;
  private s: Shoot;
  private f = 0;
  private r = rng(5);
  private did = -1;
  private readonly R: Rig;
  private top = 0;
  constructor(
    canvas: HTMLCanvasElement,
    readonly kind: GoneKind,
    private still: boolean,
    say: (name: SoundName, volume?: number, pan?: number) => void = () => {},
  ) {
    const { clientWidth: w, clientHeight: h } = canvas,
      L = stage(w, h);
    this.board = new Board(
      canvas,
      L,
      Math.min(window.devicePixelRatio || 1, 2),
    );
    const top = L.view.y0,
      hung = Math.max(top + 70, 250);
    this.top = top;
    this.R = {
      u: 1,
      sc: SC,
      floor: FLOOR,
      screen: [96, hung, 420, 322],
      rope: 9000,
      pull: 1,
      cam: 2000,
      aim: 0,
      front: 610,
      cord: 610,
      behind: 610,
      seat: 470,
      pile: 2000,
      off: L.view.x1 + 170,
      // it hangs from two nails, not from the top of the picture
      top: hung - 52,
    };
    this.s = new Shoot(
      this.board,
      {
        words: [],
        say,
        thud: (size, X) => this.s.puff(X, 110 * size),
        push: () => {},
        lift: () => {},
      },
      still,
      this.R,
    );
    const s = this.s;
    s.enter({
      ...REST,
      x: (still ? 520 : this.R.off) / SC,
      y: FLOOR / SC,
      turn: kind === "expired" ? 4.5 : 0.3,
    });
    if (kind === "missing") {
      s.screen.drop = 0;
      s.screen.out = still ? 1 : 0.06;
    }
    if (still) return;
    s.play(kind === "expired" ? this.arrive() : this.unroll());
    s.pastime = () => this.pastime();
  }

  private get nail(): P {
    return [300, Math.max(this.top + 150, 330)];
  }
  private pick(n: number) {
    let k = Math.floor(this.r() * n);
    if (k === this.did) k = (k + 1) % n;
    return (this.did = k);
  }
  private wait(o: object, n: number): Clip {
    const s = this.s;
    return s.act(
      [
        [0, {}],
        [6, { ...REST, ...o }, "both"],
        [n, { h: ((o as { h?: number }).h ?? 100) + 1.5 }],
      ],
      n,
    );
  }

  /* a recording that has run out */

  private arrive(): Bit[] {
    const s = this.s;
    return [
      { make: () => trudge(s, 470 / SC) },
      {
        make: () =>
          s.act(
            [
              [0, {}],
              [8, { h: 104, lean: -5, turn: 4.5, la: 0.2, ra: 0.2 }, "hold"],
              [26, {}, "both"],
              [32, { h: 112, lean: -9, bottom: 0.95 }, "hold"],
              [50, {}],
            ],
            50,
          ),
      },
    ];
  }
  /** Looking at where it was. */
  private mourn(): Clip {
    const s = this.s,
      [nx, ny] = this.nail,
      back = {
        h: 104,
        lean: -5,
        turn: 4.5,
        la: 0.2,
        ra: 0.2,
        bottom: 1,
        top: 1,
        rot: 0,
        bend: 0,
      };
    return [
      // puts his head on one side, then the other
      () =>
        s.act(
          [
            [0, { ...back }],
            [10, { lean: -16, rot: -0.07, h: 102 }, "hold"],
            [30, {}, "both"],
            [42, { lean: 9, rot: 0.06, h: 103 }, "hold"],
            [60, {}, "both"],
            [70, { ...back }],
          ],
          70,
        ),
      // stretches up to touch the nail, and can't
      () =>
        s.act(
          [
            [0, { ...back }],
            [8, { h: 92, bottom: 1.06 }, "both"],
            [
              16,
              {
                h: 132,
                bottom: 0.86,
                top: 0.92,
                lean: -12,
                la: 1.2,
                ra: 1.5,
                rl: 52,
                lf: [0, -3],
                rf: [0, -3],
              },
              "hold",
            ],
            [24, { rl: 56, h: 135 }, "both"],
            [28, { rl: 50, h: 131 }, "both"],
            [32, { rl: 57, h: 136 }, "hold"],
            [40, {}, "both"],
            [
              48,
              {
                ...back,
                h: 94,
                bottom: 1.05,
                rl: 29,
                la: -0.3,
                ra: -0.3,
                lf: [0, 0],
                rf: [0, 0],
              },
              "hold",
            ],
            [62, {}, "both"],
            [70, { ...back }],
          ],
          70,
          {
            hands: (f) =>
              f >= 16 && f < 40 ? { r: [nx - 6, ny + 150] } : undefined,
            hits: {
              9: () => s.say("strain", 0.3),
              48: () => s.say("sigh", 0.5),
            },
          },
        ),
      // turns to us: well, it was here
      () =>
        s.act(
          [
            [0, { ...back }],
            [8, { turn: 3.2, h: 100, lean: 0 }, "both"],
            [14, { turn: 0, lean: 2 }, "hold"],
            [24, {}, "out"],
            [28, { h: 108, la: 1.15, ra: 1.15, top: 1.06 }, "hold"],
            [38, {}, "both"],
            [44, { h: 96, la: -0.3, ra: -0.3, top: 1 }, "hold"],
            [58, {}, "both"],
            [64, { turn: 2 }, "both"],
            [72, { ...back }],
          ],
          72,
          { hits: { 26: () => s.say("shrug", 0.6) } },
        ),
    ][this.pick(3)]();
  }

  /* an address with nothing at it */

  private unroll(): Bit[] {
    const s = this.s,
      S = s.screen,
      [sx, sy, sw, sh] = this.R.screen,
      mid = sx + sw / 2,
      Y = FLOOR / SC,
      full = sy + 16 + sh,
      hang = 166,
      bar = (f: number) => {
        const a = sy + 16 + sh * 0.06,
          b = FLOOR - hang * SC * 0.93;
        return f < 12
          ? a
          : f < 17
            ? a + (b - a) * ((f - 12) / 5) ** 1.8
            : f < 23
              ? b + (full - 46 - b) * (1 - (1 - (f - 17) / 6) ** 2.2)
              : full - 46;
      };
    return [
      { make: () => s.run(mid / SC, { face: 4.5 }) },
      {
        make: (): Clip => {
          const c = s.act(
            [
              [0, {}],
              [
                4,
                {
                  h: 54,
                  bottom: 1.3,
                  top: 1.12,
                  la: -0.7,
                  ra: -0.7,
                  turn: 4.5,
                },
                "hold",
              ],
              [6, {}, "in"],
              [
                9,
                { h: 150, bottom: 0.72, top: 0.82, la: 1.4, ra: 1.4 },
                "even",
              ],
              [
                12,
                {
                  h: 136,
                  bottom: 0.8,
                  top: 0.9,
                  la: 1.45,
                  ra: 1.45,
                  ll: 36,
                  rl: 36,
                  lf: [3, 6],
                  rf: [-3, 8],
                },
                "even",
              ],
              [15, { rot: -0.08, h: 140 }, "even"],
              [
                17,
                { rot: 0.02, h: 120, bottom: 0.95, lf: [0, 0], rf: [0, 0] },
                "out",
              ],
              [20, { h: 78, bottom: 1.18, top: 1.04, la: 1, ra: 1 }, "out"],
              [
                24,
                {
                  h: 50,
                  bottom: 1.36,
                  top: 1.16,
                  la: 0.2,
                  ra: 0.2,
                  ll: 30,
                  rl: 30,
                  rot: 0,
                },
                "hold",
              ],
              [26, {}, "in"],
              [
                30,
                { h: 116, bottom: 0.9, top: 0.94, la: 1.1, ra: 1.1 },
                "both",
              ],
              [35, { h: 100, bottom: 1, top: 1, la: 0.3, ra: 0.3 }, "hold"],
              // nothing. he steps back for a better look
              [44, {}, "both"],
              [50, { h: 106, lean: -6 }, "hold"],
              [70, {}],
            ],
            70,
          );
          const own = c.pose;
          return {
            ...c,
            pose: (f) => {
              const p = own(f),
                grab = bar(12) / SC + hang,
                y =
                  f < 6
                    ? Y
                    : f < 12
                      ? Y + (grab - Y) * ((f - 6) / 6) ** 0.7
                      : f < 17
                        ? Math.min(Y, bar(f) / SC + hang)
                        : Y;
              return { ...p, y };
            },
            hands: (f) =>
              f >= 11 && f < 26
                ? { l: [mid - 30, bar(f)], r: [mid + 30, bar(f)] }
                : undefined,
            each: (f) => {
              if (f >= 11 && f < 26) S.barTo(bar(f));
            },
            hits: {
              6: () => s.say("boing3", 0.8),
              12: () => s.say("unroll", 0.9),
              17: () => {
                s.floor.thud(1, mid);
                S.push(4);
              },
              26: () => {
                S.out = 1;
                S.push(-11);
                S.flap(1.2);
                s.say("knock", 0.6);
              },
            },
          };
        },
      },
      {
        make: () =>
          s.hop(610 / SC, { height: 30, air: 9, land: { turn: -0.9 } }),
      },
    ];
  }
  /** There has to be something. */
  private search(): Clip | undefined {
    const s = this.s,
      S = s.screen,
      [sx, , sw] = this.R.screen,
      Y = FLOOR / SC,
      side = s.x * SC > sx + sw / 2 ? 1 : -1,
      far = (side > 0 ? sx - 86 : sx + sw + 86) / SC,
      from = s.x;
    return [
      // round the back, and out the other side
      (): Clip => ({
        len: 64,
        back: true,
        pose: (f) => {
          const t = Math.min(1, Math.max(0, (f - 6) / 46)),
            a = f * 0.8,
            k = t > 0 && t < 1 ? 1 : 0;
          return {
            ...REST,
            h: 100 - 4 * k * Math.abs(Math.sin(a)) + (f > 54 ? 6 : 0),
            lean: -side * 8 * k,
            turn: f < 54 ? -side * 0.9 : 0,
            lf: [0, k * Math.min(0, -9 * Math.sin(a))],
            rf: [0, k * Math.min(0, 9 * Math.sin(a))],
            la: f > 56 ? 1.1 : -0.2,
            ra: f > 56 ? 1.1 : -0.2,
            x: from + (far - from) * (t * t * (3 - 2 * t)),
            y: Y,
          };
        },
        hits: {
          14: () => S.push(side * 3),
          24: () => {
            S.push(-side * 4);
            s.say("knock", 0.4);
          },
          36: () => S.push(side * 3),
          57: () => s.say("shrug", 0.6),
        },
        stop: () => {
          s.x = far;
        },
      }),
      // leans round the edge of it
      () =>
        s.act(
          [
            [0, {}],
            [
              5,
              { h: 94, lean: side * 5, turn: -side * 0.9, bottom: 1.04 },
              "both",
            ],
            [
              12,
              {
                h: 116,
                lean: -side * 36,
                bend: -side * 10,
                turn: -side * 1.6,
                rot: -side * 0.12,
                bottom: 0.94,
                la: 0.6,
                ra: 0.6,
              },
              "hold",
            ],
            [30, { lean: -side * 39 }, "both"],
            [
              38,
              {
                h: 100,
                lean: 0,
                bend: 0,
                rot: 0,
                turn: 0,
                bottom: 1,
                la: 0.3,
                ra: 0.3,
              },
              "hold",
            ],
            [50, {}],
          ],
          50,
          { hits: { 11: () => s.say("creak", 0.3) } },
        ),
      // gives it a knock
      () =>
        s.act(
          [
            [0, {}],
            [
              5,
              { h: 102, lean: -side * 4, turn: -side * 0.9, la: 0.6, ra: 0.6 },
              "in",
            ],
            [
              7,
              {
                lean: -side * 20,
                [side > 0 ? "ll" : "rl"]: 46,
                [side > 0 ? "la" : "ra"]: 0.5,
              },
              "out",
            ],
            [10, { lean: -side * 6, ll: 29, rl: 29 }, "in"],
            [12, { lean: -side * 22, [side > 0 ? "ll" : "rl"]: 48 }, "out"],
            [16, { lean: 0, ll: 29, rl: 29, la: 0.3, ra: 0.3 }, "hold"],
            [34, {}, "both"],
            [40, { turn: 0, h: 96, la: -0.3, ra: -0.3 }, "hold"],
            [54, {}],
          ],
          54,
          {
            hits: {
              7: () => {
                S.push(-side * 4);
                S.flap(0.6);
                s.say("knock", 0.4);
              },
              12: () => {
                S.push(-side * 6);
                S.flap(0.8);
                s.say("knock", 0.5);
              },
              38: () => s.say("sigh", 0.5),
            },
          },
        ),
    ][this.pick(3)]();
  }

  private rested = false;
  private pastime(): Clip | undefined {
    // a pause between one thing and the next
    if ((this.rested = !this.rested))
      return this.wait(
        this.kind === "expired"
          ? { h: 104, lean: -5, turn: 4.5, la: 0.2, ra: 0.2 }
          : { turn: this.s.x * SC > 306 ? -0.9 : 0.9 },
        36 + Math.floor(this.r() * 40),
      );
    return this.kind === "expired" ? this.mourn() : this.search();
  }

  step() {
    this.f++;
    this.s.step();
  }
  draw() {
    const b = this.board,
      { x } = b,
      s = this.s,
      n = twos(this.f),
      { x0, x1 } = b.L.view,
      him = () => {
        if (!s.hidden) figure(x, s.shown, s.speed, n, SC);
      };
    b.base(x);
    x.globalAlpha = 1;
    paper(b);
    if (this.kind === "expired") this.wall(x, n);
    if (s.back) him();
    s.under(x, n);
    if (this.kind === "missing") {
      const [sx, , sw] = this.R.screen;
      for (const side of [-1, 1])
        drawNail(
          x,
          [sx + sw / 2 + side * 0.34 * (sw / 2 + 16), this.R.top - 22],
          1,
          n,
        );
    }
    x.fillStyle = PAL.ink;
    brush(
      x,
      [
        [x0 - 20, FLOOR + 1],
        [(x0 + x1) / 2, FLOOR + 3],
        [x1 + 20, FLOOR + 1],
      ],
      7,
      9,
      { from: 1, to: 1, drift: 0.8 },
    );
    if (!s.back) him();
    s.front(x, n);
    b.grain();
  }
  /** The nail, and the patch the paper kept its colour under. */
  private wall(x: Ctx, n: number) {
    const [nx, ny] = this.nail,
      w = 236,
      h = 168,
      at = (px: number, py: number): P => {
        const c = Math.cos(0.035),
          s = Math.sin(0.035);
        return [nx + px * c - py * s, ny + 26 + px * s + py * c];
      },
      edge: P[] = [at(-w / 2, 0), at(w / 2, 0), at(w / 2, h), at(-w / 2, h)];
    x.save();
    x.globalAlpha = 0.5;
    x.fillStyle = PAL.cloth;
    x.beginPath();
    edge.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
    x.closePath();
    x.fill();
    x.globalAlpha = 0.35;
    x.fillStyle = PAL.shade;
    for (let i = 0; i < 4; i++) {
      const a = edge[i],
        c = edge[(i + 1) % 4];
      brush(
        x,
        [a, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], c],
        i % 2 ? 5 : 3,
        40 + i,
        { from: 0.6, to: 0.6, rough: 0.4, drift: 0.8 },
      );
    }
    x.restore();
    drawNail(x, [nx, ny], 1.15, n);
  }
}
