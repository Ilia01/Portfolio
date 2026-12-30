"use client";

import { useEffect, useRef } from "react";
import { inbetween, leap, Trail } from "@/lib/sack/act";
import { drawPuff, REST, type Pose } from "@/lib/sack/draw";
import { figure, FPS, grain, PAL, twos } from "@/lib/sack/kit";
import { score } from "@/lib/sack/score";

const W = 180,
  G = 170,
  X = 90,
  AIR = 13;
const fall = (f: number): Pose => ({
  ...REST,
  x: X,
  y: -30 + (G + 30) * (f / AIR) ** 2,
  h: 116 + f * 2,
  bottom: 0.82,
  top: 0.88,
  la: 1.1,
  ra: 1.1,
  rot: 0.14 * (1 - f / AIR),
});
const sit = inbetween([
  [0, { ...REST, h: 50, bottom: 1.28, top: 1.15, la: 0.8, ra: 0.8 }, "out"],
  [2, { h: 40, bottom: 1.36, la: 0, ra: 0 }, "out"],
  [8, { h: 112, bottom: 0.9, top: 0.93 }],
  [13, { h: 94, bottom: 1.04 }],
  [18, { ...REST }, "hold"],
  [26, {}],
  [33, { h: 108, lean: -6, ra: 1.05, rl: 40, la: -0.1 }],
  [37, { ra: 0.4, lean: -1 }],
  [41, { ra: 1.15, lean: -7 }],
  [45, { ra: 0.4, lean: -1 }],
  [49, { ra: 1.1, lean: -6 }],
  [58, { ...REST }],
]);

/** The character at the end of the page. Drops in and waves, jumps on click. */
export function Goodbye() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!,
      x = c.getContext("2d")!,
      still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0,
      t = 0,
      last = 0,
      drawn = -1,
      trail = new Trail(),
      jump = false,
      seen = false,
      was: Pose | undefined;
    const hop = leap({
      from: [X, G],
      to: [X, G],
      crouch: 6,
      air: AIR,
      height: 26,
      squash: 52,
      twirl: 1,
      hang: 0.4,
    });
    const draw = (f: number) => {
      const r = Math.min(window.devicePixelRatio || 1, 2),
        w = c.clientWidth;
      if (c.width !== Math.round(w * r)) {
        c.width = w * r;
        c.height = c.clientHeight * r;
      }
      const s = c.width / W,
        start = jump ? 6 + AIR : AIR;
      const p = trail.step(
        f < start
          ? jump
            ? hop(f)
            : fall(f)
          : { ...sit(f - start), x: X, y: G },
      );
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, c.width, c.height);
      x.scale(s, s);
      const a = f - start;
      if (a >= 0 && a < 12)
        drawPuff(x, X, G, 46, (twos(a) + 1) / 12, twos(a), 9, PAL, {
          up: 0.45,
          spread: 1.2,
        });
      figure(x, p, was ? [p.x - was.x, p.y - was.y] : [0, 0], twos(f), 1);
      grain(x, true);
      was = p;
      if (a === 0) score.hit("thud", 0.7, 0.5);
    };
    const tick = (now: number) => {
      t += Math.min(0.1, (now - last) / 1000) * FPS;
      last = now;
      const f = Math.floor(t);
      while (drawn < f) draw(++drawn);
      raf = f < (jump ? 6 : 0) + AIR + 60 ? requestAnimationFrame(tick) : 0;
    };
    const go = (j: boolean) => {
      if (raf || still) return;
      jump = j;
      t = 0;
      drawn = -1;
      was = undefined;
      trail = new Trail();
      last = performance.now();
      raf = requestAnimationFrame(tick);
      if (j) score.hit("boing2", 0.7, 0.5);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !seen) {
          seen = true;
          if (still) {
            jump = false;
            draw(AIR + 58);
          } else go(false);
        } else if (!e.isIntersecting && !raf) seen = false;
      },
      { threshold: 0.9 },
    );
    io.observe(c);
    const poke = () => go(true);
    c.addEventListener("click", poke);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      c.removeEventListener("click", poke);
    };
  }, []);
  return <canvas ref={canvas} className="ms-goodbye" aria-hidden="true" />;
}
