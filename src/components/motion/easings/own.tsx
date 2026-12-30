"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { parseBezier } from "@/lib/motion/css";
import { easeFn } from "@/lib/motion/ease";
import { FPS } from "@/lib/sack/kit";
import { score } from "@/lib/sack/score";
import { onFoot } from "@/lib/sack/ease";
import { Run } from "@/lib/sack/ease/run";
import { stageFor } from "@/lib/sack/ease/stage";
import { curveIn, stroke } from "@/lib/sack/ease/svg";
import { Code, dotTo, gsapCode, Seconds, still, useTall } from "./parts";

type Four = [number, number, number, number];
const BOX = 200,
  OVER = 0.42,
  START: Four = [0.3, 1.5, 0.6, 1];
const show = (v: number) => String(+v.toFixed(2));
const text = (p: Four) => `cubic-bezier(${p.map(show).join(", ")})`;
const fromHash = (): Four | null => {
  try {
    return parseBezier(decodeURIComponent(window.location.hash.slice(1)));
  } catch {
    return null;
  }
};

/** A ring of ink round a point: the edge of a handle. */
const knob = ([x, y]: [number, number], r: number, width: number, seed = 1) =>
  stroke(
    Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2 + seed;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r] as [number, number];
    }),
    width,
    seed,
    { drift: 0.6, rough: 0.2 },
  );

/** A curve of the visitor's own: two handles to drag, or a cubic-bezier() pasted in. He runs whatever it says. */
export function Own() {
  const [p, setP] = useState<Four>(START);
  const [dur, setDur] = useState(1);
  const [draft, setDraft] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const run = useRef<Run>(null);
  /** which handle a finger has hold of */
  const held = useRef<0 | 1 | null>(null);
  const ask = useRef(false);
  const went = useRef(false);
  const soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** which handle is being redrawn, and which of its drawings is up */
  const [live, setLive] = useState<{ i: 0 | 1; n: number } | null>(null);
  const boil = useRef<ReturnType<typeof setInterval>>(undefined);
  const touch = (i: 0 | 1 | null) => {
    clearInterval(boil.current);
    setLive(i === null ? null : { i, n: 0 });
    if (i !== null && !still())
      boil.current = setInterval(
        () => setLive((l) => l && { i: l.i, n: (l.n + 1) % 3 }),
        120,
      );
  };
  useEffect(() => () => clearInterval(boil.current), []);
  const tall = useTall(box);
  const fn = useMemo(() => easeFn({ t: "bezier", p }), [p]);
  const n = Math.round(dur * FPS);
  const act = useMemo(
    () => onFoot(stageFor("low", tall), fn, n, "out"),
    [fn, n, tall],
  );

  useEffect(() => {
    const r = (run.current ??= new Run(canvas.current!));
    r.onFrame = ([s]) =>
      dotTo(dot.current, s.t, s.k < 0 ? 0 : s.k > s.n ? 1 : s.p);
    r.onEnd = () => setPlaying(false);
    r.set([act], undefined, still() || went.current);
    // he waits until the hand has let go, or the keys have gone quiet
    clearTimeout(soon.current);
    if (ask.current && held.current === null && !still())
      soon.current = setTimeout(() => {
        ask.current = false;
        went.current = true;
        r.play();
        setPlaying(true);
      }, 320);
  }, [act]);
  useEffect(() => {
    const c = canvas.current!,
      ro = new ResizeObserver(() => run.current?.fit()),
      io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting && run.current?.playing) run.current.finish();
      });
    ro.observe(c);
    io.observe(c);
    const read = () => {
      const q = fromHash();
      if (!q) return;
      ask.current = true;
      setP(q);
      box.current?.scrollIntoView({ block: "start" });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => {
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("hashchange", read);
      run.current?.drop();
    };
  }, []);

  const change = (q: Four, play = true) => {
    ask.current = play;
    setP(q);
    history.replaceState(null, "", `#${text(q).replace(/ /g, "")}`);
  };
  const play = () => {
    const r = run.current;
    if (!r) return;
    if (playing) return r.finish();
    went.current = true;
    if (still()) return r.redraw();
    r.play();
    setPlaying(true);
  };
  const drag = (e: React.PointerEvent) => {
    const i = held.current;
    if (i === null) return;
    const r = svg.current!.getBoundingClientRect(),
      k = (BOX + 28) / r.width,
      x = Math.min(1, Math.max(0, ((e.clientX - r.left) * k - 14) / BOX)),
      y = Math.min(3, Math.max(-2, 1 + OVER - ((e.clientY - r.top) * k) / BOX)),
      q = [...p] as Four;
    q[i * 2] = +x.toFixed(2);
    q[i * 2 + 1] = +y.toFixed(2);
    change(q);
  };
  const letGo = () => {
    if (held.current === null) return;
    held.current = null;
    if (!svg.current?.contains(document.activeElement)) touch(null);
    if (ask.current && !still()) {
      ask.current = false;
      went.current = true;
      run.current?.play();
      setPlaying(true);
    }
  };
  const key = (i: 0 | 1) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01,
      d =
        e.key === "ArrowLeft"
          ? [-step, 0]
          : e.key === "ArrowRight"
            ? [step, 0]
            : e.key === "ArrowUp"
              ? [0, step]
              : e.key === "ArrowDown"
                ? [0, -step]
                : null;
    if (!d) return;
    e.preventDefault();
    const q = [...p] as Four;
    q[i * 2] = +Math.min(1, Math.max(0, q[i * 2] + d[0])).toFixed(2);
    q[i * 2 + 1] = +Math.min(3, Math.max(-2, q[i * 2 + 1] + d[1])).toFixed(2);
    change(q);
  };

  const c = curveIn(fn, BOX, { over: OVER }),
    ends = [c.at(0, 0), c.at(1, 1)],
    knobs = [c.at(p[0], p[1]), c.at(p[2], p[3])];
  return (
    <div className="ez-own" ref={box} id="own">
      <canvas
        ref={canvas}
        className="ez-stage"
        style={{ aspectRatio: `${act.stage.w} / ${act.stage.h}` }}
        role="img"
        aria-label={`The flour sack running from A to B on ${text(p)}, with a red tick for every frame.`}
      />
      <div className="ez-under">
        <div className="ez-say">
          <label className="ms-field ez-paste">
            <span>Curve</span>
            <input
              type="text"
              spellCheck={false}
              value={draft ?? text(p)}
              onChange={(e) => {
                setDraft(e.target.value);
                const q = parseBezier(e.target.value);
                if (q) change(q);
              }}
              onBlur={() => setDraft(null)}
            />
          </label>
          <div className="ez-set">
            <Seconds value={dur} onChange={setDur} />
            <button type="button" className="ms-play" onClick={play}>
              {playing ? "Stop" : "Again"}
            </button>
          </div>
        </div>
        <figure>
          <svg
            ref={svg}
            className="ez-curve ez-edit"
            viewBox={`-14 0 ${c.w + 28} ${c.h}`}
            onPointerMove={drag}
            onPointerUp={letGo}
            onPointerCancel={letGo}
          >
            <path
              className="ez-axis"
              d={
                stroke(
                  [
                    ends[0],
                    [ends[0][0], (ends[0][1] + ends[1][1]) / 2],
                    [ends[0][0], ends[1][1]],
                  ],
                  2,
                  5,
                ) +
                stroke(
                  [
                    ends[0],
                    [(ends[0][0] + ends[1][0]) / 2, ends[0][1]],
                    [ends[1][0], ends[0][1]],
                  ],
                  2,
                  6,
                ) +
                stroke(
                  [
                    [ends[0][0], ends[1][1]],
                    [(ends[0][0] + ends[1][0]) / 2, ends[1][1]],
                    ends[1],
                  ],
                  1.2,
                  7,
                )
              }
            />
            {knobs.map((k, i) => (
              <path
                key={i}
                className="ez-arm"
                d={stroke(
                  [
                    ends[i],
                    [(ends[i][0] + k[0]) / 2, (ends[i][1] + k[1]) / 2],
                    k,
                  ],
                  2.2,
                  11 + i,
                )}
              />
            ))}
            <path d={c.d} />
            <circle
              ref={dot}
              className="ez-dot"
              data-over={OVER}
              cx={ends[0][0]}
              cy={ends[0][1]}
              r={7}
            />
            {knobs.map((k, i) => (
              <g
                key={i}
                className="ez-knob"
                tabIndex={0}
                role="slider"
                aria-label={`${i ? "Second" : "First"} handle. Arrow keys move it.`}
                aria-valuemin={0}
                aria-valuemax={1}
                aria-valuenow={p[i * 2]}
                aria-valuetext={`x ${show(p[i * 2])}, y ${show(p[i * 2 + 1])}`}
                onKeyDown={key(i as 0 | 1)}
                onFocus={() => touch(i as 0 | 1)}
                onBlur={() => held.current === null && touch(null)}
                onPointerDown={(e) => {
                  held.current = i as 0 | 1;
                  svg.current!.setPointerCapture(e.pointerId);
                  e.preventDefault();
                  (e.currentTarget as SVGGElement).focus();
                  touch(i as 0 | 1);
                  score.touch("tap", 0.3);
                }}
              >
                {/* room for a finger */}
                <circle cx={k[0]} cy={k[1]} r={17} fill="none" />
                <circle cx={k[0]} cy={k[1]} r={11} />
                <path
                  d={knob(
                    k,
                    live?.i === i ? 12 : 11,
                    live?.i === i ? 4.6 : 3.4,
                    live?.i === i ? 40 + live.n * 7 : 5 + i,
                  )}
                />
              </g>
            ))}
          </svg>
          <figcaption>{text(p)}</figcaption>
        </figure>
        <Code
          gsap={gsapCode(
            "",
            dur,
            `M0,0 C${show(p[0])},${show(p[1])} ${show(p[2])},${show(p[3])} 1,1`,
          )}
          css={`.box {\n  transition: translate ${+dur.toFixed(2)}s ${text(p)};\n}\n.box.moved {\n  translate: 400px;\n}`}
        />
      </div>
    </div>
  );
}
