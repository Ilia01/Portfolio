import { type Key } from "./act";
import { body, REST, type P, type Pose } from "./draw";
import { drawCable, drawChair, drawPlug, drawSmoke, drawSpring } from "./gear";
import { clamp, io, mix } from "./kit";
import { lookRound, tapFoot } from "./pastimes";
import type { Bit, Clip, Shoot } from "./shoot";
import { appear, behind, crank, trudge, unhood, zip } from "./takes";
import type { Why } from "../motion/steps";

/** One short gag for each way a recording can fail. After it he clears the stage. */

const { sin, cos, PI, exp, abs, min } = Math;
type Stand = (
  X: number,
  o: Partial<Pose>,
  where: "seat" | "front" | "hood" | "screen" | "cord" | "line",
) => void;

const SAT: Partial<Pose> = {
  h: 64,
  bottom: 1.25,
  top: 1.03,
  lf: [-6, 0],
  rf: [6, 0],
};

/** nothing typed: he lifts the edge of the field and looks under it */
function empty(s: Shoot): Bit[] {
  const [bx, , bw] = s.board.L.page.box,
    cut = bx + (bw * s.board.L.page.cut) / 48,
    u = s.R.u,
    stand = cut - 30 * u,
    edge = stand - 160 * u,
    up = (f: number) =>
      (f < 9
        ? 0
        : f < 13
          ? 58 * io((f - 9) / 4)
          : f < 38
            ? 58 + 3 * sin(f * 0.5)
            : 0) * u;
  return [
    s.go(stand, { face: -0.9 }),
    {
      make: () =>
        s.act(
          [
            [0, {}],
            [
              5,
              {
                h: 80,
                lean: -24,
                bend: 6,
                turn: -0.9,
                la: -0.3,
                ra: 0.2,
                bottom: 1.1,
              },
              "both",
            ],
            [
              9,
              {
                h: 58,
                lean: -40,
                bend: 12,
                la: -1.0,
                ll: 46,
                bottom: 1.24,
                top: 1.04,
              },
              "both",
            ],
            [13, { h: 68, lean: -36, la: -0.6 }, "both"],
            [
              17,
              {
                h: 54,
                lean: -54,
                bend: 18,
                turn: -1.7,
                rot: -0.3,
                rf: [0, -9],
                bottom: 1.2,
              },
              "hold",
            ],
            [24, {}, "both"],
            [28, { lean: -48, rot: -0.24 }, "both"],
            [33, { lean: -55, rot: -0.31 }, "hold"],
            [36, {}, "both"],
            [
              40,
              {
                h: 94,
                lean: -8,
                bend: 0,
                rot: 0,
                rf: [0, 0],
                turn: -0.5,
                bottom: 1.03,
                la: 0.2,
                ll: 29,
              },
              "both",
            ],
            [
              45,
              {
                h: 106,
                lean: 3,
                turn: 0,
                la: 1.0,
                ra: 1.0,
                top: 1.05,
                bottom: 0.96,
              },
              "hold",
            ],
            [50, {}, "both"],
            [56, { h: 96, la: -0.3, ra: -0.3, top: 1, bottom: 1.02 }, "both"],
            [62, { h: 100, la: 0.35, ra: 0.35, bottom: 1 }],
          ],
          62,
          {
            hands: (f) =>
              f >= 8 && f < 38
                ? { l: [edge + 34 * u, s.R.floor - up(f) - 3 * u] }
                : undefined,
            each: (f) => s.floor.lift(edge, f < 38 ? up(f) : -1),
            hits: {
              9: () => s.say("paper", 0.6, edge),
              17: () => s.say("creak", 0.3),
              38: () => s.say("flap", 0.6, edge),
              45: () => s.say("shrug", 0.6),
            },
            stop: () => s.floor.lift(edge, -1),
          },
        ),
    },
  ];
}

/** not a link: he reads it, straightens up and slowly shakes his head */
function link(s: Shoot): Bit[] {
  return [
    {
      make: () =>
        s.act(
          [
            [0, {}],
            [
              6,
              { h: 86, lean: -18, bend: 4, turn: -0.9, bottom: 1.07 },
              "both",
            ],
            [
              12,
              {
                h: 56,
                lean: -50,
                bend: 17,
                turn: -1.6,
                rot: -0.3,
                la: -0.7,
                ra: 0.5,
                rf: [0, -8],
                bottom: 1.22,
              },
              "both",
            ],
            [20, { lean: -56, rot: -0.34 }, "both"],
            [30, { lean: -44, rot: -0.26 }, "hold"],
            [34, {}, "both"],
            [
              41,
              {
                h: 110,
                lean: 0,
                bend: 0,
                rot: 0,
                turn: 0,
                rf: [0, 0],
                bottom: 0.94,
                la: 0.3,
                ra: 0.3,
              },
              "both",
            ],
            [45, { h: 100, bottom: 1 }, "hold"],
            [50, {}, "both"],
            [57, { turn: -0.85, lean: 3 }, "both"],
            [65, { turn: 0.85, lean: -3 }, "both"],
            [73, { turn: -0.75, lean: 2 }, "both"],
            [80, { turn: 0.5, lean: -1, la: 0, ra: 0 }, "both"],
            [
              86,
              { turn: 0, lean: 0, h: 94, la: -0.35, ra: -0.35, bottom: 1.04 },
              "hold",
            ],
            [92, {}, "both"],
            [98, { h: 100, la: 0.35, ra: 0.35, bottom: 1 }],
          ],
          98,
          {
            hits: {
              8: () => s.say("creak", 0.4),
              57: () => s.say("flap", 0.2),
              65: () => s.say("flap", 0.2),
              73: () => s.say("flap", 0.2),
              86: () => s.say("sigh", 0.5),
            },
          },
        ),
    },
  ];
}

/** private address: he goes behind the screen and is shoved back out */
function priv(s: Shoot): Bit[] {
  const { R, sc } = s,
    [sx, , sw] = R.screen,
    edge = sx + sw,
    u = R.u,
    Y = s.Y;
  return [
    s.go(edge + 96 * u, { face: -0.9 }),
    {
      make: (): Clip => {
        const from = s.x,
          to = s.su(edge - 150 * u);
        // in he goes; all we see is feet
        return {
          len: 26,
          back: true,
          pose: (f) => {
            const t = clamp(f / 12),
              a = f * 0.9;
            return {
              ...REST,
              h: 96 - 4 * abs(sin(a)),
              lean: -8,
              turn: -0.9,
              lf: [0, t < 1 ? min(0, -9 * sin(a)) : 0],
              rf: [0, t < 1 ? min(0, 9 * sin(a)) : 0],
              la: -0.2,
              ra: -0.2,
              x: mix(from, to, io(t)),
              y: Y,
            };
          },
          hits: {
            3: () => s.say("step", 0.4),
            8: () => s.say("step", 0.4),
            13: () => s.screen.push(-2),
            17: () => s.say("knock", 0.6, edge),
            20: () => s.screen.push(3),
          },
          stop: () => {
            s.x = to;
          },
        };
      },
    },
    {
      make: (): Clip => {
        const from = s.x,
          to = s.su(edge + 300 * u),
          sat = s.act(
            [
              [
                0,
                {
                  ...SAT,
                  h: 44,
                  bottom: 1.4,
                  top: 1.2,
                  la: 0.9,
                  ra: 0.9,
                  turn: -0.4,
                },
                "out",
              ],
              [5, { h: 74, bottom: 1.14, lean: 9, la: -0.2, ra: -0.2 }, "both"],
              [9, { h: 62, lean: -8, turn: 0.4 }, "both"],
              [13, { h: 68, lean: 7, turn: -0.4 }, "both"],
              [17, { h: 64, lean: -4, turn: 0.2 }, "both"],
              [21, { h: 66, lean: 0, turn: 0 }, "hold"],
              [25, {}, "both"],
              [
                30,
                {
                  h: 108,
                  bottom: 0.95,
                  top: 1,
                  lf: [0, 0],
                  rf: [0, 0],
                  la: 0.6,
                  ra: 0.6,
                },
                "both",
              ],
              [34, { h: 98, bottom: 1.02 }, "hold"],
              // dusts himself off
              [36, {}, "both"],
              [38, { la: -1.0, lc: -0.9, lean: 4, h: 96 }, "both"],
              [40, { la: 0.2, lc: 0.3 }, "both"],
              [42, { ra: -1.0, rc: -0.9, lean: -4 }, "both"],
              [44, { ra: 0.2, rc: 0.3 }, "both"],
              [46, { la: -1.0, lc: -0.9, lean: 4 }, "both"],
              [48, { la: 0.2, lc: 0.3, lean: 0 }, "both"],
              [
                52,
                { lc: 0, rc: 0, la: 0.3, ra: 0.3, turn: -0.9, h: 100 },
                "hold",
              ],
              [62, {}],
            ],
            62,
            { base: REST },
          );
        return {
          len: 9 + 62,
          pose: (f) => {
            if (f >= 9) return { ...sat.pose(f - 9), x: to };
            const t = f / 9;
            return {
              ...REST,
              h: 92,
              bottom: 1.05,
              la: 1.1,
              ra: 1.1,
              rot: t * PI * 4,
              x: mix(from, to, t ** 0.8),
              y: Y - 30 - 190 * t * (1 - t),
            };
          },
          hits: {
            0: () => {
              s.screen.push(26);
              s.screen.flap(2.4);
              s.say("bang", 1, edge);
              s.puff(edge, 150, R.floor - 120 * u, 12);
            },
            9: () => {
              s.x = to;
              s.floor.thud(1.2, to * sc);
              s.say("land", 0.8);
            },
            [9 + 38]: () => {
              s.say("flap", 0.5);
              s.puff((to - 34) * sc, 60, R.floor - 100 * u, 9);
            },
            [9 + 42]: () => {
              s.say("flap", 0.5);
              s.puff((to + 34) * sc, 60, R.floor - 100 * u, 9);
            },
            [9 + 46]: () => {
              s.say("flap", 0.4);
              s.puff((to - 34) * sc, 50, R.floor - 100 * u, 9);
            },
          },
          stop: () => {
            s.x = to;
          },
        };
      },
    },
  ];
}

/** the page didn't open: the countdown sticks, he tugs, and the screen rolls him up with it */
function closed(s: Shoot): Bit[] {
  const { R, sc, screen: S } = s,
    [sx, sy, sw, sh] = R.screen,
    mid = sx + sw / 2,
    u = R.u,
    Y = s.Y;
  return [
    unhood(s),
    {
      make: () => {
        s.count.stuck = true;
        if (!s.count.on) {
          s.count = { n: 3, f: 9, on: true, stuck: true };
          S.next = undefined;
        }
        return tapFoot(s, s.x * sc < mid ? 0.9 : -0.9);
      },
    },
    s.go(mid + 6 * u, { face: 0 }),
    {
      make: (): Clip => {
        const X = s.x,
          bar = sy + 16 + sh,
          roll = sy / sc + 52,
          tug = s.act(
            [
              [0, {}],
              [
                5,
                { h: 70, lean: 0, turn: 4.5, bottom: 1.16, la: -0.9, ra: -0.9 },
                "both",
              ],
              [8, { h: 62, bottom: 1.22 }, "in"],
              [10, { h: 80, bottom: 1.1 }, "out"],
              [12, { h: 58, bottom: 1.26 }, "hold"],
              [13, {}],
            ],
            13,
          );
        return {
          len: 62,
          pose: (f) => {
            if (f <= 13) return tug.pose(f);
            if (f < 17) {
              const t = (f - 13) / 4;
              return {
                ...REST,
                turn: 4.5,
                h: 150,
                bottom: 0.72,
                top: 0.85,
                la: 1.4,
                ra: 1.4,
                x: X,
                y: mix(Y, roll + 60, t),
              };
            }
            if (f < 35) {
              // round and round with the cloth
              const t = (f - 17) / 18,
                a = PI * 2 * 3.5 * (1 - (1 - t) ** 1.6);
              return {
                ...REST,
                h: 78,
                bottom: 1.1,
                top: 1.05,
                la: 0.9,
                ra: 0.9,
                rot: a,
                turn: a * 0.7,
                x: X + 8 * sin(a),
                y: roll + 8 * cos(a),
              };
            }
            if (f < 41) {
              const t = (f - 35) / 6;
              return {
                ...REST,
                h: 120,
                bottom: 0.86,
                la: 1.2,
                ra: 1.2,
                rot: PI * (1 - t),
                x: X,
                y: mix(roll + 20, Y, t * t),
              };
            }
            const g = f - 41,
              dizzy = exp(-g * 0.11);
            return {
              ...REST,
              ...SAT,
              h:
                g < 2
                  ? 42
                  : 64 + 22 * (1 - exp(-g * 0.3)) * (g > 12 ? 1 : g / 12),
              bottom: g < 2 ? 1.42 : 1.2 - 0.15 * clamp(g / 14),
              lean: 13 * dizzy * sin(g * 0.75),
              bend: 9 * dizzy * cos(g * 0.75),
              turn: 0.8 * dizzy * sin(g * 0.75 + 1),
              la: 0.2 + 0.5 * dizzy,
              ra: 0.2 + 0.5 * dizzy,
              x: X,
              y: Y,
            };
          },
          hands: (f) =>
            f >= 5 && f < 17
              ? {
                  l: [mid - 8 * u, S.bar[1] + 12 * u],
                  r: [mid + 8 * u, S.bar[1] + 12 * u],
                }
              : undefined,
          each: (f) => {
            if (f >= 8 && f < 13) S.barTo(bar + (f < 10 ? -6 : 9) * u);
          },
          hits: {
            8: () => s.say("rope", 0.5, mid),
            12: () => s.say("click", 0.8, mid),
            13: () => s.snap(true),
            19: () => s.say("flap", 0.6, mid),
            24: () => s.say("flap", 0.5, mid),
            29: () => s.say("flap", 0.4, mid),
            35: () => S.jolt(1.4),
            41: () => {
              s.floor.thud(1.2, X * sc);
              s.say("land", 0.8);
            },
          },
        };
      },
    },
  ];
}

/** nothing moved: he cranks, then goes and prods the page */
function still(s: Shoot): Bit[] {
  const { R, screen: S } = s,
    [sx, , sw] = R.screen,
    u = R.u,
    spot: P = [sx + sw - 70 * u, R.floor - 190 * u],
    poke = (f: number) => (f >= 6 && f < 9 ? 1 : f >= 14 && f < 19 ? 1.25 : 0);
  return [
    { make: () => (s.where === "hood" ? crank(s, 2) : undefined) },
    unhood(s),
    s.go(sx + sw + 92 * u, { face: -0.9 }),
    {
      make: () =>
        s.act(
          [
            [0, {}],
            [4, { h: 100, lean: 4, turn: -0.9, la: 0.5, ra: 0.2 }, "in"],
            [6, { h: 102, lean: -18, bend: -4, la: 0.2, ll: 44 }, "out"],
            [10, { h: 100, lean: 2, bend: 0, ll: 30, la: 0.6 }, "hold"],
            [12, {}, "in"],
            [14, { h: 104, lean: -26, bend: -6, la: 0.2, ll: 48 }, "hold"],
            [19, {}, "both"],
            [
              23,
              { h: 102, lean: 0, bend: 0, ll: 29, la: 0.3, ra: 0.3 },
              "hold",
            ],
            [34, {}, "both"],
            [39, { turn: 0, lean: 0, h: 100 }, "hold"],
            [44, {}, "out"],
            [
              48,
              {
                h: 108,
                la: 1.2,
                ra: 1.2,
                ll: 33,
                rl: 33,
                top: 1.07,
                bottom: 0.97,
              },
              "hold",
            ],
            [56, {}, "both"],
            [
              62,
              {
                h: 95,
                la: -0.35,
                ra: -0.35,
                ll: 29,
                rl: 29,
                top: 1,
                bottom: 1.03,
              },
              "hold",
            ],
            [70, {}],
          ],
          70,
          {
            hands: (f) =>
              poke(f)
                ? {
                    l: [
                      spot[0] + 10 * u - poke(f) * 16 * u + S.sway * 0.5,
                      spot[1],
                    ],
                  }
                : undefined,
            hits: {
              6: () => {
                S.push(-3);
                S.flap(0.5);
                s.say("knock", 0.3, spot[0]);
              },
              14: () => {
                S.push(-6);
                S.flap(0.9);
                s.say("knock", 0.5, spot[0]);
              },
              46: () => s.say("shrug", 0.7),
              60: () => s.say("sigh", 0.5),
            },
          },
        ),
    },
  ];
}

/** took too long: the film buries him */
function late(s: Shoot): Bit[] {
  const { R, sc } = s,
    u = R.u;
  return [
    { make: () => (s.cam ? undefined : appear(s)) },
    ...behind(s),
    {
      make: (): Clip => {
        const X = s.x * sc,
          spin = crank(s, 5, 6),
          end = spin.len,
          under = s.act(
            [
              [0, { h: 92, lean: -20, turn: -0.9, la: 0.1, ra: 0.5 }],
              [4, { h: 104, lean: -4, turn: 0.2, la: 0.9, ra: 0.9 }, "hold"],
              [10, {}, "both"],
              [
                14,
                { h: 84, lean: 0, la: 0.3, ra: 0.3, turn: 0, bottom: 1.08 },
                "hold",
              ],
              // one corner finds its way out
              [22, {}, "out"],
              [28, { h: 124, la: 1.5, ll: 60, lean: 5, bottom: 0.94 }, "both"],
              [31, { la: 1.2, lc: 0.6 }, "both"],
              [34, { la: 1.6, lc: -0.5 }, "both"],
              [37, { la: 1.25, lc: 0.5 }, "both"],
              [40, { la: 1.5, lc: 0 }, "hold"],
              [46, {}, "in"],
              [
                51,
                { h: 80, la: 0.2, lc: -1.4, ll: 40, lean: 0, bottom: 1.1 },
                "hold",
              ],
              [60, {}],
            ],
            60,
            { base: REST },
          );
        return {
          len: end + 60,
          pose: (f) => (f < end ? spin.pose(f) : under.pose(f - end)),
          hands: (f) => (f < end ? spin.hands!(f) : undefined),
          each: (f, tip, p) => {
            if (f < end) spin.each!(f, tip, p);
            // it comes out faster than he can turn
            if (f > 6 && f < end + 12)
              for (let i = 0; i < (f % 2 ? 2 : 1); i++)
                s.film.add(s.cp.slot, X - 6 * u);
            if (s.cam) s.cam.crank += f < end + 10 ? 0.2 : 0;
          },
          hits: {
            0: () => s.say("film", 0.8, X),
            8: () => s.say("pile", 0.6, X),
            16: () => s.say("pile", 0.8, X),
            24: () => s.say("pile", 0.9, X),
            [end]: () => {
              s.hooded = false;
            },
            [end + 28]: () => s.say("flap", 0.4, X),
            [end + 50]: () => s.say("flop", 0.7, X),
          },
          stop: () => {
            spin.stop?.();
            s.hooded = false;
            s.where = "front";
          },
        };
      },
    },
  ];
}

/** the recording broke: the crank comes off, and then a spring */
function broke(s: Shoot): Bit[] {
  const { R } = s,
    u = R.u;
  let sprung = -1;
  return [
    { make: () => (s.cam ? undefined : appear(s)) },
    ...behind(s),
    { make: () => crank(s, 1) },
    {
      make: (): Clip => {
        const cam = s.cam!,
          c = s.cp,
          axle = c.axle,
          air = (f: number): P => {
            const a = 0.1 * PI * 2 + (f / 12) * PI * 2;
            return [
              axle[0] + 20 * u + cos(a) * 31 * u,
              axle[1] - 6 * u + sin(a) * 31 * u,
            ];
          },
          keys: Key[] = [
            [
              0,
              {
                h: 92,
                lean: -26,
                bend: 7,
                turn: -1,
                la: 0.1,
                ra: 0.55,
                bottom: 1.04,
              },
            ],
            [12, { h: 92, lean: -22 }, "hold"],
            [14, {}, "both"],
            [
              19,
              {
                h: 106,
                lean: -4,
                bend: 0,
                turn: -0.4,
                la: 0.9,
                ll: 34,
                ra: 0.3,
                bottom: 0.97,
              },
              "hold",
            ],
            [28, {}, "both"],
            [31, { h: 94, lean: -22, bend: 5, turn: -0.9, la: 0.2 }, "both"],
            [34, { h: 98, lean: -14 }, "both"],
            [36, { h: 92, lean: -25, bend: 6 }, "hold"],
            [38, {}, "out"],
            [
              41,
              {
                h: 116,
                lean: 26,
                bend: 6,
                la: 1.3,
                ra: 1.3,
                rf: [10, -8],
                rot: 0.1,
                bottom: 0.92,
              },
              "hold",
            ],
            [48, {}, "both"],
            [
              54,
              {
                h: 88,
                lean: 6,
                bend: 0,
                la: -0.2,
                ra: -0.4,
                rf: [0, 0],
                rot: 0,
                bottom: 1.07,
                turn: -0.5,
              },
              "hold",
            ],
            [64, {}],
          ];
        s.extras.push({
          draw: (x, n, front) => {
            if (!front || sprung < 0 || !s.cam) return;
            const g = s.f - sprung,
              p = s.cp,
              from = p.on(-24, -96),
              len =
                (120 + 80 * exp(-g * 0.1) * cos(g * 0.9)) * u * min(1, g / 2),
              sway = 0.6 * exp(-g * 0.07) * sin(g * 0.7);
            drawSpring(
              x,
              from,
              [
                from[0] + sin(-0.5 + sway) * len,
                from[1] - cos(-0.5 + sway) * len,
              ],
              u,
              n - (n % 2),
              7,
            );
          },
        });
        return s.act(keys, 64, {
          base: REST,
          hands: (f) =>
            f < 12
              ? { l: air(f) }
              : f >= 30 && f < 37
                ? {
                    l: [
                      axle[0] + (f === 31 || f === 32 || f === 36 ? 4 : 16) * u,
                      axle[1],
                    ],
                  }
                : undefined,
          each: (f) => {
            cam.loose = true;
            cam.shake = f === 31 || f === 36 ? 3 : cam.shake;
            if (f >= 12) s.hooded = false;
          },
          hits: {
            0: () => s.say("clank", 0.8, R.cam),
            12: () => s.say("flap", 0.4, R.cam),
            31: () => s.say("knock", 0.6, R.cam),
            36: () => s.say("knock", 0.7, R.cam),
            38: () => {
              sprung = s.f;
              s.say("spring", 1, R.cam);
            },
            52: () => s.say("sigh", 0.5),
          },
          stop: () => {
            s.hooded = false;
            s.where = "front";
          },
        });
      },
    },
  ];
}

/** no connection: he follows the cable off and comes back with the end of it */
function offline(s: Shoot): Bit[] {
  const { R, sc, board } = s,
    u = R.u,
    edge = board.L.view.x1 + 30,
    back = min(board.L.w - 250 * u, edge - 330 * u);
  let born = 0,
    got = false;
  return [
    {
      make: () => {
        const from: P = s.cam
          ? [s.cp.foot[0], R.floor - 4 * u]
          : [s.screen.there ? R.rope : 80 * u, R.floor - 4 * u];
        born = s.f;
        s.extras.push({
          draw: (x, n, front) => {
            if (front !== got) return;
            const g = s.f - born,
              pts: P[] = [];
            if (!got) {
              // it goes slack: a wave runs along it from the far end
              for (let i = 0; i <= 12; i++) {
                const t = i / 12,
                  X = mix(from[0], edge, t),
                  w =
                    exp(-(((t - (1 - g / 10)) / 0.16) ** 2)) *
                    26 *
                    u *
                    clamp(2 - g / 8);
                pts.push([X, R.floor - 13 * u - w - 8 * u * sin(t * 11 + 1)]);
              }
              return drawCable(x, pts, u, n);
            }
            const b = body(s.shown),
              tip: P = [b.tr[0] * sc, b.tr[1] * sc],
              plug: P = [tip[0] + 8 * u, tip[1] - 6 * u];
            drawCable(
              x,
              [
                [plug[0] + 6 * u, plug[1] + 8 * u],
                [plug[0] + 46 * u, mix(plug[1], R.floor, 0.7)],
                [plug[0] + 130 * u, R.floor - 5 * u],
                [edge, R.floor - 4 * u],
              ],
              u,
              n,
            );
            drawPlug(x, plug, -PI / 2, u, n);
          },
        });
        s.say("plug", 0.8, edge);
        return s.act(
          [
            [0, {}],
            [
              4,
              { h: 108, lean: 6, turn: 0.9, la: 0.9, ra: 0.9, bottom: 0.95 },
              "hold",
            ],
            [9, {}, "both"],
            [
              14,
              {
                h: 90,
                lean: 16,
                bend: 5,
                turn: 0.9,
                la: 0.1,
                ra: -0.3,
                bottom: 1.05,
              },
            ],
          ],
          14,
        );
      },
    },
    { make: () => s.run(s.su(edge + 160 * u), { speed: 12, stop: false }) },
    {
      make: () => {
        got = true;
        return s.wait(8);
      },
    },
    { make: () => trudge(s, s.su(back)) },
    {
      make: () =>
        s.act(
          [
            [0, {}],
            [
              5,
              {
                h: 102,
                lean: 8,
                bend: 2,
                turn: 0.9,
                ra: 0.9,
                rl: 36,
                la: -0.2,
              },
              "hold",
            ],
            [16, {}, "both"],
            [21, { turn: 0, lean: 0, h: 100 }, "hold"],
            [30, {}, "both"],
            [36, { h: 90, ra: 0.2, rl: 30, la: -0.5, bottom: 1.06 }, "hold"],
            [46, {}],
          ],
          46,
          { hits: { 30: () => s.say("sigh", 0.6) } },
        ),
    },
  ];
}

/** too many in an hour: the camera is smoking, and he fans it */
function many(s: Shoot): Bit[] {
  const { R, sc } = s,
    u = R.u;
  let fan = 0;
  const smoke = () => {
    const born = s.f;
    s.extras.push({
      draw: (x, n, front) => {
        if (front && s.cam)
          drawSmoke(x, s.cp.on(10, -150), u, s.f - born, n, -fan);
      },
    });
    s.say("smoke", 0.7, R.cam);
  };
  return [
    unhood(s),
    { make: () => (s.cam ? undefined : zip(s)) },
    { make: () => (s.where === "off" ? s.wait(3) : undefined) },
    {
      make: (): Clip | undefined => {
        smoke();
        if (s.where !== "off") return;
        // in it comes, already smoking, with him pushing
        const gap = R.behind - R.cam,
          from = R.off + 200 * u,
          at = (f: number) => mix(from, R.cam, 1 - (1 - clamp(f / 15)) ** 2.3),
          cam = (s.cam = { x: from, tilt: 0, fold: 0, crank: 0.1 }),
          Y = s.Y;
        return {
          len: 22,
          pose: (f) => {
            const t = clamp(f / 15),
              k = clamp((f - 15) / 5);
            return {
              ...REST,
              h: mix(92, 100, k),
              lean: mix(-34, 0, io(k)) + (f >= 15 && f < 18 ? 10 : 0),
              bend: mix(-10, 0, k),
              turn: -0.9,
              la: 0.2,
              ra: 0.2,
              lf: [
                mix(-14 * sin(f * 1.3), 0, k),
                min(0, -10 * sin(f * 1.3)) * (1 - k),
              ],
              rf: [
                mix(14 * sin(f * 1.3), 0, k),
                min(0, 10 * sin(f * 1.3)) * (1 - k),
              ],
              x: (at(f) + gap + 26 * u * (1 - t)) / sc,
              y: Y,
            };
          },
          hands: (f) =>
            f < 17 ? { l: s.cp.on(84, -84), r: s.cp.on(86, -52) } : undefined,
          each: (f) => {
            cam.x = at(f);
            cam.tilt =
              f < 15
                ? -0.07
                : 0.08 * exp(-(f - 15) * 0.4) * cos((f - 15) * 1.4);
          },
          hits: {
            1: () => s.say("drag", 0.8, R.off),
            14: () => {
              s.say("skid", 0.5, R.cam);
              s.puff(R.behind + 40 * u, 80);
            },
            15: () => s.say("clank", 0.5, R.cam),
          },
          stop: () => {
            s.x = s.su(R.behind);
            s.where = "front";
            cam.x = R.cam;
            cam.tilt = 0;
          },
        };
      },
    },
    s.go(R.behind, { face: -0.9, over: true }),
    {
      make: () => {
        const keys: Key[] = [
          [0, {}],
          [
            4,
            {
              h: 104,
              lean: 12,
              bend: 3,
              turn: -0.9,
              la: 0.9,
              ll: 42,
              ra: -0.2,
              bottom: 0.98,
            },
            "both",
          ],
        ];
        // two drawings to a flap, quick ones and then tired ones
        for (let f = 6, i = 0; f < 64; i++) {
          const slow = f > 40 ? 3 : 2;
          keys.push([
            f,
            {
              la: i % 2 ? 1.0 : 0.0,
              lc: i % 2 ? 0.5 : -0.6,
              lean: 12 + (i % 2 ? 1.5 : -1.5),
              h: f > 26 && f < 31 ? 84 : 103,
            },
            "both",
          ]);
          f += slow;
        }
        keys.push(
          [66, { la: 0.5, lc: 0, turn: 0, lean: 6, h: 100 }, "hold"],
          [74, {}],
        );
        return s.act(keys, 74, {
          each: (f) => {
            fan = f > 5 && f < 64 ? 0.5 + 0.3 * sin(f * 1.5) : fan * 0.8;
          },
          hits: {
            8: () => s.say("flap", 0.4),
            16: () => s.say("flap", 0.4),
            24: () => s.say("flap", 0.4),
            27: () => s.say("grunt", 0.6),
            36: () => s.say("flap", 0.4),
            46: () => s.say("flap", 0.3),
            56: () => s.say("flap", 0.3),
            66: () => s.say("sigh", 0.5),
          },
        });
      },
    },
  ];
}

/** the line is too long: it goes out of the picture, and he gets a chair */
function busy(s: Shoot): Bit[] {
  const { R, sc } = s,
    u = R.u,
    n = Math.ceil((s.board.L.view.x1 + 60 * u - 150 * u) / (138 * u)),
    seatH = 64 * u;
  let chair: { at: P; open: number; held: boolean } | undefined;
  return [
    {
      make: () => {
        s.lineUp(n);
        s.say("scribble", 0.7, R.cam);
        return s.act(
          [
            [0, {}],
            [
              4,
              { h: 110, lean: 10, turn: 0.9, la: 1.0, ra: 1.0, bottom: 0.94 },
              "hold",
            ],
            [14, {}, "both"],
            [
              22,
              { h: 82, lean: 4, la: -0.6, ra: -0.6, bottom: 1.1, top: 1.02 },
              "hold",
            ],
            [26, {}],
          ],
          26,
          { hits: { 15: () => s.say("sigh", 0.7) } },
        );
      },
    },
    { make: () => trudge(s, s.su(s.lineX(n, n))) },
    { make: () => lookRound(s) },
    {
      make: () => {
        const X = s.x * sc,
          spot: P = [X - 8 * u, R.floor];
        chair = { at: spot, open: 0, held: true };
        s.extras.push({
          at: () => [spot[0], R.floor - 50 * u],
          draw: (x, n2, front) => {
            if (front || !chair || s.f < born + 7) return;
            drawChair(x, chair.at, u, n2, chair.open, chair.held ? -0.5 : 0);
          },
        });
        const born = s.f,
          up = seatH / sc,
          hopY = (f: number) =>
            f < 24
              ? 0
              : f < 30
                ? -up * (1 - (1 - (f - 24) / 6) ** 2) -
                  16 * sin(((f - 24) / 6) * PI)
                : -up;
        const c = s.act(
          [
            [0, {}],
            [
              5,
              { h: 96, lean: 6, turn: 0.5, ra: -0.9, rc: -1.2, la: 0.2 },
              "hold",
            ],
            [7, {}, "in"],
            [
              10,
              { h: 110, lean: -4, ra: 1.3, rc: 0, rl: 36, bottom: 0.95 },
              "hold",
            ],
            [13, {}, "both"],
            [15, { h: 100, ra: 0.9, la: 0.9, ll: 34 }, "in"],
            [17, { h: 96, ra: 0.3, la: 0.3, ll: 29, rl: 29 }, "hold"],
            [19, {}, "both"],
            [
              22,
              { h: 60, bottom: 1.26, la: -0.6, ra: -0.6, turn: 0.6 },
              "hold",
            ],
            [24, {}, "in"],
            [27, { h: 128, bottom: 0.84, la: 1.0, ra: 1.0 }, "both"],
            [
              30,
              {
                ...SAT,
                h: 52,
                bottom: 1.3,
                la: 0.6,
                ra: 0.6,
                lf: [-4, 7],
                rf: [4, 7],
              },
              "out",
            ],
            [35, { h: 70, bottom: 1.18 }, "both"],
            [
              40,
              {
                h: 66,
                la: -0.8,
                ra: -0.8,
                lc: 0.9,
                rc: 0.9,
                turn: 0.7,
                lean: 3,
                lf: [-4, 9],
                rf: [4, 5],
              },
              "hold",
            ],
            [50, {}],
          ],
          50,
          {
            each: (f, tip) => {
              if (!chair) return;
              chair.held = f < 17;
              chair.open = f < 15 ? 0 : f < 17 ? (f - 14) / 2 : 1;
              if (f < 17)
                chair.at = [
                  mix(tip.r[0] + 4 * u, spot[0], clamp((f - 13) / 4)),
                  mix(tip.r[1] + 100 * u, spot[1], clamp((f - 13) / 4)),
                ];
              else chair.at = spot;
            },
            hits: {
              7: () => s.say("flap", 0.5),
              15: () => s.say("clank", 0.7, X),
              17: () => s.say("knock", 0.5, X),
              24: () => s.say("boing1", 0.5),
              30: () => s.say("creak", 0.8, X),
            },
          },
        );
        const own = c.pose;
        return { ...c, pose: (f) => ({ ...own(f), y: own(f).y + hopY(f) }) };
      },
    },
  ];
}

const GAGS: Record<Why, (s: Shoot) => Bit[]> = {
  empty,
  link,
  private: priv,
  closed,
  still,
  late,
  broke,
  offline,
  many,
  busy,
};

/** The gag, a moment to take it in, and the stage cleared. */
export function deadEnd(s: Shoot, why: Why): Bit[] {
  const light = why === "empty" || why === "link";
  return [
    {
      make: () =>
        s.screen.there && s.screen.out < 1
          ? ((s.screen.out = 1), undefined)
          : undefined,
    },
    ...GAGS[why](s),
    { make: () => s.wait(light ? 4 : 16) },
    ...(light ? [s.go(s.R.seat, {})] : s.strike()),
  ];
}

/** With reduced motion: the one drawing that says it. */
export function stillEnd(s: Shoot, why: Why, stand: Stand) {
  const { R } = s,
    u = R.u,
    [sx, , sw] = R.screen;
  s.film.fillTo(why === "late" ? 60 : s.film.count);
  if (why === "empty" || why === "link") {
    s.screen.drop = 1;
    s.cam = undefined;
    s.floor.words.forEach((w) => {
      w.up = true;
      w.h.fill(1);
    });
    return stand(
      R.seat,
      why === "link"
        ? { turn: -0.8, lean: 3, la: -0.2, ra: -0.2 }
        : { h: 60, lean: -46, bend: 15, turn: -1.6, rot: -0.28, la: -0.8 },
      "seat",
    );
  }
  if (why === "private")
    return stand(
      sx + sw + 300 * u,
      { ...SAT, lean: 8, turn: -0.5, la: -0.3, ra: -0.3 },
      "front",
    );
  if (why === "closed") {
    s.screen.out = 0;
    return stand(
      sx + sw / 2,
      { ...SAT, lean: 10, bend: 6, turn: 0.5, la: 0.6, ra: 0.6 },
      "front",
    );
  }
  if (why === "still")
    return stand(
      sx + sw + 92 * u,
      { h: 108, la: 1.2, ra: 1.2, top: 1.07 },
      "front",
    );
  if (why === "busy") {
    const n = 12;
    s.lineUp(n, -99);
    return stand(
      s.lineX(n, n),
      { ...SAT, turn: 0.7, la: -0.8, ra: -0.8, lc: 0.9, rc: 0.9 },
      "line",
    );
  }
  s.cam ??= { x: R.cam, tilt: 0, fold: 0, crank: 0.1 };
  if (why === "late") {
    for (let i = 0; i < 46; i++) s.film.add(undefined, R.behind - 6 * u);
    return stand(
      R.behind,
      { h: 80, la: 0.2, lc: -1.4, ll: 40, bottom: 1.1 },
      "front",
    );
  }
  if (why === "broke") {
    stand(
      R.behind,
      { h: 106, lean: -4, turn: -0.4, la: 0.9, ll: 34, ra: 0.3 },
      "front",
    );
    s.cam.loose = true;
    s.extras.push({
      draw: (x, n, front) =>
        front &&
        s.cam &&
        drawSpring(
          x,
          s.cp.on(-24, -96),
          [s.cp.on(-24, -96)[0] - 60 * u, s.cp.on(-24, -96)[1] - 110 * u],
          u,
          n,
          7,
        ),
    });
    return;
  }
  if (why === "many") {
    s.extras.push({
      draw: (x, n, front) =>
        front && s.cam && drawSmoke(x, s.cp.on(10, -150), u, 12, n, -0.5),
    });
    return stand(
      R.behind,
      { h: 104, lean: 12, turn: -0.9, la: 1.0, ll: 42, ra: -0.2 },
      "front",
    );
  }
  // offline
  stand(
    min(s.board.L.w - 250 * u, s.board.L.view.x1 - 300 * u),
    { h: 102, lean: 8, turn: 0.9, ra: 0.9, rl: 36, la: -0.2 },
    "front",
  );
  s.extras.push({
    draw: (x, n, front) => {
      if (!front) return;
      const b = body(s.shown),
        plug: P = [b.tr[0] * s.sc + 8 * u, b.tr[1] * s.sc - 6 * u];
      drawCable(
        x,
        [
          [plug[0] + 6 * u, plug[1] + 8 * u],
          [plug[0] + 46 * u, mix(plug[1], R.floor, 0.7)],
          [plug[0] + 130 * u, R.floor - 5 * u],
          [s.board.L.view.x1 + 30, R.floor - 4 * u],
        ],
        u,
        n,
      );
      drawPlug(x, plug, -PI / 2, u, n);
    },
  });
}
