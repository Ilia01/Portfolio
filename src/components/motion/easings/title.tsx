"use client";

import { useEffect, useRef } from "react";
import { inbetween, leap, Trail } from "@/lib/sack/act";
import { drawPuff, REST, type Pose } from "@/lib/sack/draw";
import MORE from "@/lib/sack/ease/type.json";
import { figure, FPS, grain, PAL, twos } from "@/lib/sack/kit";
import { score } from "@/lib/sack/score";
import { Soft, TYPE } from "@/lib/sack/soft";

Object.assign(TYPE, MORE);

const SIZE = 420,
  /** stage units to one of his */
  SC = 2.5,
  H = 470,
  BASE = 360;
// propped against the last letter, and what he does when he is poked: pushes off, hops, leans back in
const LEANS: Partial<Pose> = {
  h: 96,
  lean: -25,
  bend: 7,
  la: 0.5,
  ll: 32,
  ra: -0.7,
  lf: [2, 0],
  rf: [10, 0],
  turn: -0.25,
};
const off = inbetween(
  [
    [0, LEANS],
    [3, { lean: -30, h: 90, la: 0.3 }, "out"],
    [
      7,
      {
        lean: 6,
        bend: 0,
        h: 104,
        la: 0.5,
        ra: 0.5,
        lf: [0, 0],
        rf: [0, 0],
        turn: 0.2,
      },
    ],
  ],
  REST,
);
const back = inbetween(
  [
    [0, { h: 62, bottom: 1.2, la: 0.8, ra: 0.8 }, "out"],
    [3, { h: 48, bottom: 1.3, la: 0, ra: 0 }, "out"],
    [9, { h: 110, bottom: 0.92 }],
    [14, { ...REST, turn: 0 }],
    [20, { turn: -0.2, lean: -6 }],
    [27, LEANS],
  ],
  REST,
);

/** The name of the page, with him leaning on the end of it. The letters give when they are touched. */
export function Title() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = canvas.current!,
      x = c.getContext("2d")!,
      word = new Soft("Easings", 0, BASE, SIZE),
      W = word.w + 330,
      X = (word.end + 92) / SC,
      G = (BASE + 2) / SC,
      still = window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      hop = leap({
        from: [X + 14, G],
        to: [X, G],
        crouch: 5,
        air: 12,
        height: 30,
        squash: 54,
        hang: 0.4,
      });
    word.up = true;
    word.h.fill(1);
    let raf = 0,
      began = 0,
      shown = -1,
      trail = new Trail(),
      was: Pose | undefined,
      at = -1;
    const pose = (f: number): Pose =>
      f < 0
        ? { ...REST, ...LEANS, x: X, y: G }
        : f < 8
          ? { ...off(f), x: X + (14 * Math.min(f, 7)) / 7, y: G }
          : f < 8 + 5 + 12
            ? hop(f - 8)
            : { ...back(f - 25), x: X, y: G };
    const draw = (f: number) => {
      const r = Math.min(window.devicePixelRatio || 1, 2),
        w = c.clientWidth;
      if (!w) return;
      if (c.width !== Math.round(w * r)) {
        c.width = Math.round(w * r);
        c.height = Math.round(((w * r) / W) * H);
      }
      const k = c.width / W;
      x.setTransform(k, 0, 0, k, 0, 0);
      x.clearRect(0, 0, W, H);
      x.fillStyle = PAL.ink;
      word.draw(x);
      const p = trail.step(pose(f)),
        land = f - 25;
      if (land >= 0 && land < 12)
        drawPuff(
          x,
          X * SC,
          BASE,
          90,
          (twos(land) + 1) / 12,
          twos(land),
          9,
          PAL,
        );
      figure(
        x,
        p,
        was && f >= 0 ? [p.x - was.x, p.y - was.y] : [0, 0],
        twos(Math.max(0, f)),
        SC,
      );
      grain(x, true);
      was = p;
    };
    const tick = (now: number) => {
      const f = Math.floor(((now - began) / 1000) * FPS);
      if (f !== shown) {
        shown = f;
        word.step();
        if (at >= 0) {
          const g = f - at;
          // leaning back in, he gives the word a shove
          if (g === 3) word.hit(word.end - 40, 0.05, 90, -1.2);
          if (g === 25) score.hit("thud", 0.6, 0.3);
          if (g === 48) word.hit(word.end - 40, 0.1, 90, -0.9);
          if (g > 56) at = -1;
          draw(at < 0 ? -1 : g);
        } else draw(-1);
      }
      raf = at >= 0 || word.lively ? requestAnimationFrame(tick) : 0;
      if (!raf) {
        word.still();
        draw(-1);
      }
    };
    const wake = () => {
      if (raf) return;
      began = performance.now();
      shown = -1;
      at = -1;
      raf = requestAnimationFrame(tick);
    };
    const press = (e: PointerEvent) => {
      const r = c.getBoundingClientRect(),
        px = ((e.clientX - r.left) / r.width) * W;
      if (px > word.end + 6) {
        if (still || at >= 0) return;
        wake();
        trail = new Trail();
        at = Math.max(0, shown);
        score.hit("boing2", 0.6, 0.3);
      } else {
        word.hit(px, 0.5, 120, 0);
        score.hit("boing1", 0.6, px / W - 0.5);
        if (!still) wake();
      }
    };
    const ro = new ResizeObserver(() => !raf && draw(-1));
    ro.observe(c);
    document.fonts.ready.then(() => !raf && draw(-1));
    c.addEventListener("pointerdown", press);
    box.current!.dataset.live = "1";
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      c.removeEventListener("pointerdown", press);
    };
  }, []);
  return (
    <div className="ez-title" ref={box}>
      <h1 id="ez-title">Easings</h1>
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
