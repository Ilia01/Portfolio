"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Css } from "@/lib/motion/css";
import { easeFn } from "@/lib/motion/ease";
import { FPS } from "@/lib/sack/kit";
import { FAMILIES, MODES, nameOf, parseName } from "@/lib/sack/ease";
import { Run, someonePlaying } from "@/lib/sack/ease/run";
import { SHELF, stageFor, WORD_X, type Mode } from "@/lib/sack/ease/stage";
import MORE from "@/lib/sack/ease/type.json";
import { Soft, TYPE } from "@/lib/sack/soft";
import {
  Code,
  cssCode,
  Curve,
  dotTo,
  gsapCode,
  Seconds,
  still,
  useTall,
} from "./parts";

Object.assign(TYPE, MORE);

const hashName = () => {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
};

/** One family of easings: the stage he acts it out on, and everything to set and copy underneath. */
export function Strip({
  family,
  css,
  acting,
  children,
}: {
  family: string;
  /** the CSS for every easing in the family, worked out when the page was built */
  css: Record<string, Css>;
  /** what he does, for anyone who can't see it */
  acting: Record<Mode, string>;
  children: ReactNode;
}) {
  const F = FAMILIES.find((f) => f.id === family)!;
  const [mode, setMode] = useState<Mode>(F.modes ? "out" : "inOut");
  const [level, setLevel] = useState(2);
  const [dur, setDur] = useState(1);
  const [live, setLive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const run = useRef<Run>(null);
  const seen = useRef({ in: false, played: false });
  const tall = useTall(box);
  const name = nameOf(family, mode, level);
  const fn = useMemo(() => easeFn({ t: "named", n: name }), [name]);
  const n = Math.round(dur * FPS);
  const stage = useMemo(
    () => stageFor(F.height, tall, TYPE[family].w / 1000, F),
    [F, tall, family],
  );
  const act = useMemo(
    () => F.build(stage, fn, n, mode, level),
    [F, stage, fn, n, mode, level],
  );

  // a new performance: shown finished if it has been seen, and played if he was asked to change it
  const asked = useRef(false);
  useEffect(() => {
    const r = (run.current ??= new Run(canvas.current!));
    r.onFrame = ([s]) =>
      dotTo(dot.current, s.t, s.k < 0 ? 0 : s.k > s.n ? 1 : s.p);
    r.onEnd = () => setPlaying(false);
    const word = new Soft(
      family,
      WORD_X,
      stage.tall ? SHELF - 14 : (act.wordOn ?? stage.ground),
      stage.type,
    );
    word.up = true;
    word.h.fill(1);
    r.set([act], word, still() || seen.current.played);
    setLive(true);
    if (asked.current && !still()) {
      asked.current = false;
      seen.current.played = true;
      r.play();
      setPlaying(true);
    }
  }, [act, family, stage]);

  useEffect(() => {
    const el = box.current!,
      c = canvas.current!;
    const ro = new ResizeObserver(() => run.current?.fit());
    let away: ReturnType<typeof setTimeout>;
    ro.observe(c);
    // plays once when most of it can be seen, and stops if it is scrolled away
    const io = new IntersectionObserver(
      ([e]) => {
        const r = run.current,
          was = seen.current.in;
        seen.current.in = e.isIntersecting;
        if (!r) return;
        const most =
          e.intersectionRect.height >
          Math.min(e.boundingClientRect.height, window.innerHeight) * 0.62;
        // he doesn't start here while he is busy in another strip
        if (most && !seen.current.played && !still() && !someonePlaying()) {
          seen.current.played = true;
          r.play();
          setPlaying(true);
        } else if (!e.isIntersecting && was) {
          // gone for good, and not just pushed about while the page finds its heights
          clearTimeout(away);
          away = setTimeout(() => !seen.current.in && r.finish(), 250);
        }
      },
      { threshold: [0, 0.3, 0.45, 0.62, 0.8] },
    );
    io.observe(c);
    const fromHash = () => {
      const p = parseName(hashName());
      if (!p || p.family !== family) return;
      asked.current = true;
      seen.current.played = true;
      setMode(F.modes ? p.mode : "inOut");
      setLevel(p.level);
      el.scrollIntoView({ block: "start" });
      // the same easing again still gets played
      setTimeout(() => {
        // the strips above have found their height by now
        el.scrollIntoView({ block: "start" });
        if (asked.current && !still()) {
          asked.current = false;
          run.current?.play();
          setPlaying(true);
        }
      }, 60);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => {
      ro.disconnect();
      io.disconnect();
      clearTimeout(away);
      window.removeEventListener("hashchange", fromHash);
      run.current?.drop();
    };
  }, [F.modes, family]);

  const change = (next: { mode?: Mode; level?: number; dur?: number }) => {
    asked.current = true;
    if (next.mode) setMode(next.mode);
    if (next.level) setLevel(next.level);
    if (next.dur) setDur(next.dur);
    if (next.mode || next.level)
      history.replaceState(
        null,
        "",
        `#${nameOf(family, next.mode ?? mode, next.level ?? level)}`,
      );
  };
  const again = () => {
    const r = run.current;
    if (!r) return;
    if (playing) r.finish();
    else if (still()) r.redraw();
    else {
      seen.current.played = true;
      r.play();
      setPlaying(true);
    }
  };

  const c = css[name];
  return (
    <section
      className="ez-strip"
      ref={box}
      id={family}
      data-live={live || undefined}
      aria-labelledby={`ez-${family}`}
    >
      {/* so a link to any one easing lands here, with or without scripts */}
      {Object.keys(css)
        .filter((k) => k !== family)
        .map((k) => (
          <span key={k} id={k} className="ez-anchor" />
        ))}
      <h2 id={`ez-${family}`}>{family}</h2>
      <canvas
        ref={canvas}
        className="ez-stage"
        style={{
          aspectRatio: `${stage.w} / ${stage.h + (stage.tall ? SHELF : 0)}`,
        }}
        role="img"
        aria-label={`${name}. ${acting[mode]}`}
        onPointerDown={(e) => run.current?.poke(e.clientX, e.clientY)}
      />
      <div className="ez-under">
        <div className="ez-say">
          {children}
          <div className="ez-set">
            {F.modes && (
              <div role="group" aria-label="Which way">
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mode === m}
                    onClick={() => change({ mode: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
            {F.levels && (
              <div role="group" aria-label="How hard">
                {[1, 2, 3, 4].map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={level === l}
                    onClick={() => change({ level: l })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
            <Seconds value={dur} onChange={(v) => change({ dur: v })} />
            <button type="button" className="ms-play" onClick={again}>
              {playing ? "Stop" : "Again"}
            </button>
          </div>
        </div>
        <figure>
          <Curve fn={fn} dot={dot} label={`The curve of ${name}`} />
          <figcaption>{name}</figcaption>
        </figure>
        <Code gsap={gsapCode(name, dur)} css={cssCode(c, dur)} />
      </div>
    </section>
  );
}
