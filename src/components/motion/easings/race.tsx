"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EASE_NAMES, easeFn } from "@/lib/motion/ease";
import { FPS } from "@/lib/sack/kit";
import { onFoot } from "@/lib/sack/ease";
import { Run } from "@/lib/sack/ease/run";
import type { Stage } from "@/lib/sack/ease/stage";
import { range } from "@/lib/sack/ease/tools";
import { Seconds, still, useTall } from "./parts";

const PITCH = 186;

/** Up to four of him, each on an easing of his own: same start, same distance, same time. */
export function Race() {
  const [lanes, setLanes] = useState(["power1.out", "power4.out", "back.out"]);
  const [dur, setDur] = useState(1.2);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const run = useRef<Run>(null);
  const went = useRef(false);
  const tall = useTall(box);
  const n = Math.round(dur * FPS);
  const h = lanes.length * PITCH + 70;

  const acts = useMemo(() => {
    const fns = lanes.map((name) => easeFn({ t: "named", n: name }));
    // everyone gets the same marks, with room for whoever goes furthest past them
    let lo = 0,
      hi = 1;
    for (const f of fns) {
      const [a, b] = range(f, n);
      lo = Math.min(lo, a);
      hi = Math.max(hi, b);
    }
    // who is as good as there first, and who last
    const home = fns.map((f) => {
        let k = n;
        while (k > 0 && Math.abs(f((k - 1) / n) - 1) < 0.02) k--;
        return k;
      }),
      first = Math.min(...home),
      last = Math.max(...home);
    return fns.map((f, i) => {
      const stage: Stage = {
        w: tall ? 900 : 1600,
        h,
        ground: 132 + i * PITCH,
        sc: tall ? 0.86 : 0.98,
        xl: tall ? 110 : 260,
        xr: tall ? 800 : 1400,
        tall,
        fixed: [lo, hi],
        place:
          first === last || home.filter((h) => h === home[i]).length > 1
            ? undefined
            : home[i] === first
              ? "first"
              : home[i] === last
                ? "last"
                : undefined,
      };
      return onFoot(stage, f, n, "out");
    });
  }, [lanes, n, tall, h]);

  useEffect(() => {
    const r = (run.current ??= new Run(canvas.current!));
    r.loud = 0.6;
    r.onEnd = () => setPlaying(false);
    r.set(acts, undefined, still() || went.current, lanes);
  }, [acts, lanes]);
  useEffect(() => {
    const c = canvas.current!,
      ro = new ResizeObserver(() => run.current?.fit()),
      io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting && run.current?.playing) run.current.finish();
      });
    ro.observe(c);
    io.observe(c);
    return () => {
      ro.disconnect();
      io.disconnect();
      run.current?.drop();
    };
  }, []);

  const go = () => {
    const r = run.current;
    if (!r) return;
    if (playing) return r.finish();
    went.current = true;
    if (still()) return r.redraw();
    r.play();
    setPlaying(true);
  };
  const set = (i: number, name: string) =>
    setLanes((all) =>
      name
        ? all.map((v, k) => (k === i ? name : v))
        : all.filter((_, k) => k !== i),
    );

  return (
    <div className="ez-race" ref={box}>
      <div className="ez-set">
        {lanes.map((name, i) => (
          <label key={i} className="ms-field ms-ease">
            <span>Track {i + 1}</span>
            <select value={name} onChange={(e) => set(i, e.target.value)}>
              {EASE_NAMES.map((e) => (
                <option key={e}>{e}</option>
              ))}
              {lanes.length > 2 && <option value="">Take this one out</option>}
            </select>
          </label>
        ))}
        {lanes.length < 4 && (
          <button
            type="button"
            className="ez-more"
            onClick={() => setLanes((all) => [...all, "elastic.out"])}
          >
            Add one
          </button>
        )}
        <Seconds value={dur} onChange={setDur} />
        <button type="button" className="ms-play" onClick={go}>
          {playing ? "Stop" : "Go"}
        </button>
      </div>
      <canvas
        ref={canvas}
        className="ez-stage"
        style={{ aspectRatio: `${tall ? 900 : 1600} / ${h}` }}
        role="img"
        aria-label={`${lanes.length} flour sacks on tracks one above the other, running the same distance in ${dur} seconds on ${lanes.join(", ")}. Each leaves a red tick for every frame.`}
      />
    </div>
  );
}
