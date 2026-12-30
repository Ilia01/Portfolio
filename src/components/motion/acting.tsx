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
import { easeLabel } from "@/lib/motion/ease";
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
import { parseName } from "@/lib/sack/ease";
import { reaction, type Change, type Reacting } from "@/lib/sack/ease/react";
import { grain } from "@/lib/sack/kit";
import { score } from "@/lib/sack/score";
import { progressAt } from "./column";

export const toMove = (m: Motion, layer: Layer | undefined): Move => ({
  start: m.start,
  dur: Math.max(m.dur, 1 / FPS),
  each: m.members.map((_, i) => offsetOf(m, i)),
  at: (t) => progressAt(m, layer, Math.max(0, t)),
  leaps: m.kind === "tween",
  ease: m.kind === "tween" ? easeLabel(m.ease, m.dur) : undefined,
});

/** What kind of change it was, if it was big enough for him to notice. */
const changed = (now: Move, was: Move, first: Move): Change | null => {
  const same = (a: Move, b: Move) =>
    Math.abs(a.start - b.start) < 0.005 &&
    Math.abs(a.dur - b.dur) < 0.005 &&
    a.ease === b.ease;
  if (same(now, was)) return null;
  if (same(now, first)) return "back";
  if (now.ease !== was.ease) return "eased";
  if (now.dur < was.dur * 0.7) return "shorter";
  if (now.dur > was.dur * 1.4) return "longer";
  if (now.start > was.start + 0.15) return "later";
  return null;
};

export type ActingHandle = { seek: (t: number) => void };

/** The character acts out the selected motion above the preview, using its real timing. */
export function Acting({
  ref,
  move,
  original,
  id,
  label,
  away,
}: {
  ref: Ref<ActingHandle>;
  move: Move;
  /** the same move as it was recorded, and which move it is */
  original: Move;
  id: string;
  label: string;
  /** he is busy down on the sheet */
  away?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  const drawn = useRef(-1);
  const pressed = useRef(false);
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

  /** a reaction being played, which the sheet's own clock has to wait for */
  const acting = useRef<{ r: Reacting; raf: number } | null>(null);
  const settled = useRef({ id, move });
  const latest = useRef({ move, path, original, size });
  latest.current = { move, path, original, size };

  const seek = (t: number) => {
    time.current = t;
    const c = canvas.current,
      f = Math.floor(t * FPS + 0.01);
    if (!c || !size[0] || f === drawn.current || acting.current) return;
    drawn.current = f;
    const x = c.getContext("2d")!,
      r = c.width / size[0];
    x.setTransform(r, 0, 0, r, 0, 0);
    x.clearRect(0, 0, size[0], size[1]);
    if (row) drawRow(x, move, path, f / FPS);
    else drawMove(x, move, path, f / FPS);
    grain(x, true);
  };
  useImperativeHandle(ref, () => ({ seek }));

  // He reacts to a change once, when the hand that made it has let go.
  useEffect(() => {
    const stop = () => {
      if (!acting.current) return;
      cancelAnimationFrame(acting.current.raf);
      acting.current = null;
      drawn.current = -1;
    };
    if (settled.current.id !== id) {
      stop();
      settled.current = { id, move };
      return;
    }
    let down = false,
      timer: ReturnType<typeof setTimeout>;
    const go = () => {
      const { move: m, path: p, original: first, size: s } = latest.current,
        was = settled.current.move,
        kind = changed(m, was, first),
        c = canvas.current;
      settled.current = { id, move: m };
      if (
        !kind ||
        !c ||
        !s[0] ||
        !m.leaps ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      stop();
      const named = parseName(m.ease ?? ""),
        r = reaction(
          kind,
          (x) => m.at(m.start + x * m.dur),
          m.dur,
          {
            w: s[0],
            h: s[1],
            ground: p.ground,
            sc: p.sc,
            xl: 66 * p.sc + 4,
            xr: s[0] - 58 * p.sc - 8,
          },
          {
            family: named?.family,
            mode: named?.mode,
            level: named?.level,
            wait: Math.round(Math.min(1, m.start - was.start) * FPS),
            at: p.x1 + (p.x2 - p.x1) * m.at(time.current),
          },
        ),
        began = performance.now(),
        ratio = c.width / s[0];
      let shown = r.from - 1;
      const tick = (now: number) => {
        const f = r.from + Math.floor(((now - began) / 1000) * FPS);
        if (f > r.to) return (stop(), seek(time.current));
        if (f !== shown) {
          for (const cue of r.act.cues ?? [])
            if (cue.f > shown && cue.f <= f)
              score.hit(cue.name, (cue.v ?? 1) * 0.6, 0.4);
          shown = f;
          r.draw(c, ratio, f);
          grain(c.getContext("2d")!, true);
        }
        acting.current = { r, raf: requestAnimationFrame(tick) };
      };
      acting.current = { r, raf: requestAnimationFrame(tick) };
    };
    const wait = () => {
      clearTimeout(timer);
      if (!down) timer = setTimeout(go, 420);
    };
    const press = () => {
      down = true;
      clearTimeout(timer);
    };
    const lift = () => {
      down = false;
      wait();
    };
    // a drag on the sheet is already under way when the first change arrives
    down = pressed.current;
    wait();
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointerup", lift, true);
    window.addEventListener("pointercancel", lift, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointerup", lift, true);
      window.removeEventListener("pointercancel", lift, true);
    };
    // seek and stop only read refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, move, row]);
  useEffect(() => {
    const set = (e: PointerEvent) => {
      pressed.current = e.type === "pointerdown";
    };
    window.addEventListener("pointerdown", set, true);
    window.addEventListener("pointerup", set, true);
    window.addEventListener("pointercancel", set, true);
    return () => {
      window.removeEventListener("pointerdown", set, true);
      window.removeEventListener("pointerup", set, true);
      window.removeEventListener("pointercancel", set, true);
      if (acting.current) cancelAnimationFrame(acting.current.raf);
    };
  }, []);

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
    <div
      className="ms-acting"
      role="img"
      aria-label={label}
      data-away={away || undefined}
    >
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
