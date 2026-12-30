"use client";

import { memo, useRef } from "react";
import { easeFn } from "@/lib/motion/ease";
import { FPS, RAW_HZ, loopOf, offsetOf, runAt } from "@/lib/motion/play";
import type { Edit, Layer, Motion, Plain } from "@/lib/motion/types";

type Props = {
  motion: Motion;
  original: Motion;
  layer: Layer | undefined;
  width: number;
  row: number;
  rows: number;
  selected: boolean;
  /** seconds where the next move in the same column begins, and whether one came before */
  until?: number;
  later?: boolean;
  /** how a place on the sheet is said out loud */
  say: (t: number) => string;
  onSelect: () => void;
  /** what is being dragged, from the first real move until it is let go */
  onHold: (which: "move" | "start" | "end" | null) => void;
  onEdit: (e: Edit) => void;
};

/** How far through its movement a motion is, 0 to 1, for unexplained movement as well. */
export function progressAt(
  m: Motion,
  layer: Layer | undefined,
  t: number,
): number {
  if (m.kind === "tween")
    return easeFn(m.ease)(
      runAt({ start: m.start, dur: m.dur, loop: loopOf(m) }, t),
    );
  // only pictures: a straight line for as long as they change
  if (m.drawn?.by === "film") return 0.5;
  const p = Object.keys(m.members[0].props)[0] as Plain;
  const r = layer?.raw?.[p];
  if (!r?.length) return 0;
  const lo = Math.min(...r);
  const hi = Math.max(...r);
  const v = r[Math.min(r.length - 1, Math.max(0, Math.round(t * RAW_HZ)))];
  return hi === lo ? 0 : (v - lo) / (hi - lo);
}

export const PAD = 0.24;
export const xFor = (p: number, w: number) => w * (PAD + p * (1 - 2 * PAD));

const snap = (t: number) => Math.round(t * FPS) / FPS;

export const Column = memo(function Column({
  motion: m,
  original,
  layer,
  width: w,
  row,
  rows,
  selected,
  until,
  later,
  say,
  onSelect,
  onEdit,
  onHold,
}: Props) {
  const scale = FPS * row;
  const h = rows * row;
  const edited = m !== original;
  const tween = m.kind === "tween";
  const drag = useRef<{
    y: number;
    start: number;
    dur: number;
    mode: "move" | "start" | "end";
    going?: boolean;
  } | null>(null);

  const dots = (mm: Motion, offset: number, cls: string) => {
    const whole = mm.loop && !tween;
    const from = whole ? 0 : mm.start + offset;
    // a loop goes on down the sheet, for as many rounds as it has
    const loop = loopOf(mm);
    const to =
      whole || (loop && !loop.times)
        ? rows / FPS
        : from + (loop ? loop.period * loop.times! : mm.dur);
    const out = [];
    for (
      let f = Math.max(0, Math.ceil(from * FPS - 0.001));
      f <= Math.min(rows, Math.floor(to * FPS + 0.001));
      f++
    )
      out.push(
        <circle
          key={f}
          className={cls}
          data-again={(loop && f / FPS > from + mm.dur) || undefined}
          cx={
            +xFor(
              progressAt(mm, layer, f / FPS - (tween ? offset : 0)),
              w,
            ).toFixed(2)
          }
          cy={f * row}
          r={3}
        />,
      );
    return out;
  };
  /** the line it rests on before and after it moves */
  const holds = (mm: Motion, offset: number, cls: string) => {
    if (mm.loop && (!tween || !loopOf(mm)?.times)) {
      if (!tween || later) return null;
      const a = mm.start + offset;
      return <path className={cls} d={`M${xFor(0, w)},0V${a * scale}`} />;
    }
    const a = mm.start + offset;
    const loop = loopOf(mm);
    const b = a + (loop ? loop.period * loop.times! : mm.dur);
    const x = (t: number, p: number) =>
      xFor(tween ? p : progressAt(mm, layer, t), w).toFixed(1);
    const rest = until === undefined ? h : Math.max(b, until) * scale;
    return (
      <path
        className={cls}
        d={`${later ? "" : `M${x(a, 0)},0V${Math.max(0, a * scale)}`}M${x(b, loop?.yoyo ? 0 : 1)},${Math.min(h, b * scale)}V${rest}`}
      />
    );
  };

  const begin = (mode: "move" | "start" | "end") => (e: React.PointerEvent) => {
    onSelect();
    if (!tween || (mode === "move" && e.pointerType === "touch")) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, start: m.start, dur: m.dur, mode };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dt = (e.clientY - d.y) / scale;
    if (!d.going) {
      if (Math.abs(e.clientY - d.y) < 3) return;
      d.going = true;
      onHold(d.mode);
    }
    const max = rows / FPS;
    if (d.mode === "move")
      onEdit({ start: Math.min(max - 0.05, Math.max(0, snap(d.start + dt))) });
    else if (d.mode === "end")
      onEdit({ dur: Math.max(1 / FPS, snap(d.start + d.dur + dt) - d.start) });
    else {
      const start = Math.min(
        d.start + d.dur - 1 / FPS,
        Math.max(0, snap(d.start + dt)),
      );
      onEdit({ start, dur: d.start + d.dur - start });
    }
  };
  const end = () => {
    if (drag.current?.going) onHold(null);
    drag.current = null;
  };
  const grip = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };

  const nudge = (which: "start" | "end") => (e: React.KeyboardEvent) => {
    const k = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!k) return;
    e.preventDefault();
    if (which === "end") onEdit({ dur: Math.max(1 / FPS, m.dur + k / FPS) });
    else onEdit({ start: Math.max(0, m.start + k / FPS) });
  };

  const shown = m.members.slice(0, 6);
  return (
    <div
      className="ms-col"
      data-selected={selected || undefined}
      data-edited={edited || undefined}
      style={{ width: w }}
    >
      <svg width={w} height={h} aria-hidden="true">
        {edited && tween && (
          <g className="ms-was">
            {holds(original, 0, "ms-hold")}
            {dots(original, 0, "ms-dot")}
          </g>
        )}
        {holds(m, 0, "ms-hold")}
        {shown.slice(1).map((_, i) => (
          <g key={i} className="ms-follow">
            {dots(m, offsetOf(m, i + 1), "ms-dot")}
          </g>
        ))}
        {dots(m, 0, tween ? "ms-dot" : "ms-dot ms-raw")}
      </svg>
      {tween && (
        <>
          <div
            className="ms-body"
            style={{ top: m.start * scale, height: m.dur * scale }}
            onPointerDown={begin("move")}
            {...grip}
          />
          {(["start", "end"] as const).map((which) => {
            const now =
              Math.round(
                (which === "start" ? m.start : m.start + m.dur) * 100,
              ) / 100;
            const max = Math.round((rows / FPS) * 100) / 100;
            return (
              <div
                key={which}
                className="ms-edge"
                data-which={which}
                role="slider"
                tabIndex={selected ? 0 : -1}
                aria-orientation="vertical"
                aria-label={`${m.name.replace(/[,.:;]+$/, "")}: ${which === "start" ? "starts at" : "ends at"}`}
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={now}
                aria-valuetext={say(now)}
                style={{
                  top: (which === "start" ? m.start : m.start + m.dur) * scale,
                }}
                onPointerDown={begin(which)}
                onKeyDown={nudge(which)}
                {...grip}
              />
            );
          })}
        </>
      )}
    </div>
  );
});
