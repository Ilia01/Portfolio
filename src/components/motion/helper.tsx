"use client";

import { useEffect, useRef } from "react";
import { FPS, grain } from "@/lib/sack/kit";
import { Helper, type Hold } from "@/lib/sack/helper";
import { score } from "@/lib/sack/score";

const W = 150,
  H = 150,
  SC = 0.56;

/** Him on the sheet, at the end of whatever is being dragged. He goes up in flour once it is let go. */
export function Hand({
  hold,
  x,
  y,
  side,
  done,
  onGone,
}: {
  hold: Hold;
  /** where the bar is, in the picture of the columns */
  x: number;
  y: number;
  side: 1 | -1;
  done: boolean;
  onGone: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const him = useRef<Helper>(null);
  const bar = useRef(y);
  bar.current = y;
  const gone = useRef(onGone);
  gone.current = onGone;
  const under = hold === "end";

  useEffect(() => {
    const c = canvas.current!,
      g = c.getContext("2d")!,
      r = Math.min(window.devicePixelRatio || 1, 2),
      me = (him.current = new Helper(hold, side));
    c.width = W * r;
    c.height = H * r;
    let raf = 0,
      last = performance.now(),
      was = bar.current,
      strained = 0;
    score.hit("snatch", 0.35, -0.3);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / FPS - 2) return;
      last = now;
      me.step((bar.current - was) / SC);
      was = bar.current;
      if (me.strains && now - strained > 900) {
        strained = now;
        score.hit("strain", 0.3, -0.3);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(r, 0, 0, r, (W / 2) * r, (under ? 10 : H - 10) * r);
      me.draw(g, SC);
      grain(g, true);
      if (me.gone) {
        cancelAnimationFrame(raf);
        gone.current();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hold, side, under]);
  useEffect(() => {
    if (!done) return;
    him.current?.leave();
    score.hit("flap", 0.4, -0.3);
  }, [done]);

  return (
    <canvas
      ref={canvas}
      className="ms-hand"
      aria-hidden="true"
      style={{
        width: W,
        height: H,
        transform: `translate(${x - W / 2}px, ${under ? y - 10 : y - H + 10}px)`,
      }}
    />
  );
}
