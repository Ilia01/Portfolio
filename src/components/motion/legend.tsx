"use client";

import { useEffect, useRef } from "react";
import { Board, clamp } from "@/lib/sack/kit";
import { TURN, type LeapSpec, type View } from "@/lib/sack/layout";
import { DRAWINGS, fading, LeapFigure, leapPoses } from "@/lib/sack/leap";
import { score, type SoundName } from "@/lib/sack/score";

const WIDE: [LeapSpec, View] = [
  {
    sc: 1.78,
    x1: 92,
    x2: 518,
    ground: 770,
    sheet: { col: 1096, top: 20, row: 33.6, split: 150, width: 474, size: 19 },
    lift: 1,
  },
  { x0: 0, y0: 4, x1: 1600, y1: 806 },
];
const TALL: [LeapSpec, View] = [
  {
    sc: 1.45,
    x1: 84,
    x2: 536,
    ground: 540,
    sheet: { col: 120, top: 640, row: 34, split: 170, width: 700, size: 25 },
    lift: 0.3,
  },
  { x0: 0, y0: 90, x1: 900, y1: 1440 },
];

/** The leap from the film, laid out as a sheet. Scrolling plays it; so does the slider, or a finger down the rows. */
export function Legend() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const slider = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = box.current!,
      c = canvas.current!,
      range = slider.current!;
    let fig: LeapFigure,
      board: Board<{ view: View; k: number }>,
      spec: LeapSpec,
      t = 0,
      shown = -1,
      last = -1,
      raf = 0,
      held = false,
      seen = false,
      width = 0;
    const draw = () => {
      raf = 0;
      if (!seen || Math.round(t) === shown) return;
      const f = (shown = Math.round(t)),
        row = Math.floor(f / 2);
      board.x.setTransform(1, 0, 0, 1, 0, 0);
      board.x.clearRect(0, 0, c.width, c.height);
      board.base(board.x);
      fig.ground();
      fig.ghosts(99);
      fig.arc(1, f);
      fig.sheet(99, (r) =>
        r <= row && row - r < 6 ? fading((row - r) * 3) : 0,
      );
      fig.cursor(f, f);
      fig.him(f);
      board.grain(true);
      if (row !== last && last >= 0)
        score.hit(
          `note${Math.round(fig.height(f) * 5)}` as SoundName,
          0.5,
          0.3,
        );
      last = row;
      if (!held) range.value = String(row + 1);
    };
    const ask = () => {
      raf ||= requestAnimationFrame(draw);
    };
    const build = () => {
      if (!seen || Math.abs(el.clientWidth - width) < 1) return;
      width = el.clientWidth;
      const pick =
          width / window.innerHeight >= TURN || width > 760 ? WIDE : TALL,
        view = pick[1];
      spec = pick[0];
      const k = width / (view.x1 - view.x0);
      board = new Board(
        c,
        { view, k },
        Math.min(window.devicePixelRatio || 1, 2),
      );
      fig = new LeapFigure(board, spec, leapPoses(spec));
      shown = -1;
      ask();
    };
    const scroll = () => {
      if (held || !seen) return;
      const r = el.getBoundingClientRect(),
        h = window.innerHeight,
        a = h * 0.9 - r.height * 0.45,
        b = h * 0.3 - r.height * 0.45;
      t = clamp((a - r.top) / (a - b)) * (DRAWINGS - 1);
      ask();
    };
    const point = (e: PointerEvent) => {
      if (!board || (e.type === "pointermove" && e.pointerType === "touch"))
        return;
      const r = c.getBoundingClientRect(),
        { view, k } = board.L,
        X = view.x0 + (e.clientX - r.left) / k,
        Y = view.y0 + (e.clientY - r.top) / k,
        s = spec.sheet;
      if (X < s.col - 60 || Y < s.top - 10 || Y > s.top + s.row * 23 + 10)
        return;
      held = true;
      t = clamp((Y - s.top) / (s.row * 23)) * (DRAWINGS - 1);
      ask();
    };
    const slide = () => {
      held = true;
      t = (Number(range.value) - 1) * 2;
      ask();
    };
    const free = () => {
      held = false;
    };
    const io = new IntersectionObserver(
      ([e]) => {
        seen = e.isIntersecting;
        if (seen) {
          document.fonts.load("800 20px Brush, Sheet").then(() => {
            build();
            scroll();
            ask();
          });
        }
      },
      { rootMargin: "200px" },
    );
    const ro = new ResizeObserver(build);
    io.observe(el);
    ro.observe(el);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("wheel", free, { passive: true });
    window.addEventListener("touchmove", free, { passive: true });
    c.addEventListener("pointermove", point);
    c.addEventListener("pointerdown", point);
    range.addEventListener("input", slide);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("wheel", free);
      window.removeEventListener("touchmove", free);
      c.removeEventListener("pointermove", point);
      c.removeEventListener("pointerdown", point);
      range.removeEventListener("input", slide);
    };
  }, []);

  return (
    <div className="ms-legend" ref={box}>
      <canvas
        ref={canvas}
        role="img"
        aria-label="A flour sack’s leap in 23 drawings, with a pencil trail through the air. Beside it the same drawings are written on a sheet, one to a row, each with a dot showing how high he is."
      />
      <label>
        <span>Drawing</span>
        <input
          ref={slider}
          className="ms-slide"
          type="range"
          min={1}
          max={23}
          defaultValue={1}
        />
      </label>
    </div>
  );
}
