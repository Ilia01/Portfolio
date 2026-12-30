"use client";

import { useImperativeHandle, useRef, type Ref } from "react";
import { Board, flour, FPS, WIPE } from "@/lib/sack/kit";
import { score } from "@/lib/sack/score";

export type WipeHandle = {
  run: (swap: () => void | Promise<unknown>, from?: [number, number]) => void;
};

/** A burst of flour that hides a change. The swap happens while everything is white, and it waits if the new pictures are late. */
export function FlourWipe({
  ref,
  className,
}: {
  ref: Ref<WipeHandle>;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const run = useRef(0);
  useImperativeHandle(ref, () => ({
    run(swap, from = [0.5, 0.55]) {
      const c = canvas.current;
      if (!c || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        return void swap();
      const id = ++run.current;
      c.style.display = "block";
      const w = c.clientWidth,
        h = c.clientHeight,
        k = Math.max(w, h) / 1300;
      const board = new Board(
        c,
        { view: { x0: 0, y0: 0, x1: w / k, y1: h / k }, k },
        Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h))),
      );
      const seed = id * 5,
        X = board.L.view.x1,
        Y = board.L.view.y1;
      let t = 0,
        last = performance.now(),
        drawn = -1,
        ready = false,
        asked = false;
      score.hit("burst", 0.7);
      const tick = (now: number) => {
        if (id !== run.current) return;
        t += Math.min(0.1, (now - last) / 1000) * FPS;
        last = now;
        if (t >= 7 && !asked) {
          asked = true;
          Promise.race([
            Promise.resolve(swap()),
            new Promise((r) => setTimeout(r, 2500)),
          ]).finally(() => (ready = true));
        }
        if (!ready) t = Math.min(t, 8);
        const f = Math.floor(t);
        if (f !== drawn) {
          drawn = f;
          board.x.setTransform(1, 0, 0, 1, 0, 0);
          board.x.clearRect(0, 0, c.width, c.height);
          board.base(board.x);
          flour(
            board.x,
            board.L.view,
            f + 1,
            [X * from[0], Y * from[1]],
            [X * 0.4, Y * 0.6],
            seed,
          );
        }
        if (t < WIPE) requestAnimationFrame(tick);
        else c.style.display = "none";
      };
      requestAnimationFrame(tick);
    },
  }));
  return (
    <canvas
      ref={canvas}
      className={`ms-flour ${className ?? ""}`}
      aria-hidden="true"
    />
  );
}
