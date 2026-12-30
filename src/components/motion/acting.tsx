"use client";

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import { FPS, offsetOf } from "@/lib/motion/play";
import type { Layer, Motion } from "@/lib/motion/types";
import {
  drawMove,
  drawPath,
  drawRow,
  drawSmall,
  type Move,
  type Path,
} from "@/lib/sack/perform";
import { progressAt } from "./column";

export const toMove = (m: Motion, layer: Layer | undefined): Move => ({
  start: m.start,
  dur: Math.max(m.dur, 1 / FPS),
  each: m.members.map((_, i) => offsetOf(m, i)),
  at: (t) => progressAt(m, layer, Math.max(0, t)),
  leaps: m.kind === "tween",
});

export type ActingHandle = { seek: (t: number) => void };

/** The character acts out the selected motion above the preview, using its real timing. */
export function Acting({
  ref,
  move,
  label,
}: {
  ref: Ref<ActingHandle>;
  move: Move;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  const drawn = useRef(-1);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const row = move.each.length > 1 && move.leaps;
  const path = useMemo((): Path => {
    const [w, h] = size,
      sc = h / 192,
      a = 66 * sc + 4,
      b = w - 58 * sc - 8;
    // an easing that goes past the end needs room to be seen doing it
    let lo = 0,
      hi = 1;
    if (!row)
      for (let i = 0; i <= 80; i++) {
        const p = move.at(move.start + (i / 80) * move.dur);
        lo = Math.min(lo, p);
        hi = Math.max(hi, p);
      }
    const span = (b - a) / (hi - lo);
    return {
      x1: a - lo * span,
      x2: a + (1 - lo) * span,
      ground: h - 3,
      sc,
      high: 34 * sc,
    };
  }, [size, move, row]);

  const seek = (t: number) => {
    time.current = t;
    const c = canvas.current,
      f = Math.floor(t * FPS + 0.01);
    if (!c || !size[0] || f === drawn.current) return;
    drawn.current = f;
    const x = c.getContext("2d")!,
      r = c.width / size[0];
    x.setTransform(r, 0, 0, r, 0, 0);
    x.clearRect(0, 0, size[0], size[1]);
    if (row) drawRow(x, move, path, f / FPS);
    else drawMove(x, move, path, f / FPS);
  };
  useImperativeHandle(ref, () => ({ seek }));

  useEffect(() => {
    const el = canvas.current!.parentElement!;
    const ro = new ResizeObserver(() =>
      setSize([el.clientWidth, el.clientHeight]),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!size[0]) return;
    const r = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [canvas.current!, under.current!]) {
      c.width = size[0] * r;
      c.height = size[1] * r;
    }
    if (!row) {
      const x = under.current!.getContext("2d")!;
      x.setTransform(r, 0, 0, r, 0, 0);
      drawPath(x, move, path);
    }
    drawn.current = -1;
    seek(time.current);
    // seek reads the same values this effect depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [move, path, row, size]);

  return (
    <div className="ms-acting" role="img" aria-label={label}>
      <canvas ref={under} />
      <canvas ref={canvas} />
    </div>
  );
}

/** room above the first row for the drawing that stands on it */
const LEAD = 18;
/** The same acting, one small drawing to every second row, down the side of the sheet. */
export function Drawings({
  move,
  rows,
  row,
}: {
  move: Move;
  rows: number;
  row: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!,
      w = c.clientWidth;
    if (!w) return;
    const r = Math.min(window.devicePixelRatio || 1, 2),
      h = rows * row + LEAD,
      x = c.getContext("2d")!;
    let f = 0,
      raf = 0;
    const next = document.createElement("canvas");
    next.width = w * r;
    next.height = h * r;
    const n = next.getContext("2d")!;
    n.scale(r, r);
    // a few at a time, and shown together, so dragging stays smooth
    const some = () => {
      for (let k = 0; k < 14 && f < rows; k++, f += 2)
        drawSmall(n, move, f / FPS, w / 2, f * row + 13 + LEAD, 0.27);
      if (f < rows) raf = requestAnimationFrame(some);
      else {
        c.width = next.width;
        c.height = next.height;
        x.drawImage(next, 0, 0);
      }
    };
    raf = requestAnimationFrame(some);
    return () => cancelAnimationFrame(raf);
  }, [move, rows, row]);
  return (
    <canvas
      ref={canvas}
      className="ms-drawings"
      style={{ height: rows * row + LEAD, top: -LEAD }}
      aria-hidden="true"
    />
  );
}
