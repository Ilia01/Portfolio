"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from "react";
import { score } from "@/lib/sack/score";
import type { Recorded } from "@/lib/motion/record";
import type { Told } from "@/lib/motion/steps";
import { LinkForm, type FormHandle } from "./link-form";
import type { Phase, Show } from "./show";

export type OpeningHandle = { replay: () => void };
const SEEN = "motion-sheet-seen";
/** Hides the page's own words before the first paint, so the end of the film never flashes up. Lets go again if the film never starts. */
const HOLD = `(function(d){if(!matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.film="1";setTimeout(function(){if(d.dataset.film==="1")delete d.dataset.film},6000)}})(document.documentElement)`;

export function Opening({
  ref,
  onSheet,
}: {
  ref?: Ref<OpeningHandle>;
  onSheet: (s: Recorded) => Promise<void>;
}) {
  const host = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const show = useRef<Show>(null);
  const form = useRef<FormHandle>(null);
  const typedEarly = useRef(false);
  const [phase, setPhase] = useState<Phase | "still">("still");

  useLayoutEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      document.documentElement.dataset.film = "1";
    return () => void delete document.documentElement.dataset.film;
  }, []);

  useEffect(() => {
    let gone = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    (async () => {
      try {
        const [{ Show }] = await Promise.all([
          import("./show"),
          document.fonts.load("800 60px Sheet"),
        ]);
        if (gone) return;
        const s = new Show(host.current!, canvas.current!, still, (p) => {
          setPhase(p);
          if (p !== "film") localStorage.setItem(SEEN, "1");
        });
        show.current = s;
        if (
          still ||
          typedEarly.current ||
          window.scrollY > window.innerHeight * 0.6
        ) {
          s.rest();
          setPhase("rest");
        } else s.play(!!localStorage.getItem(SEEN));
      } finally {
        delete document.documentElement.dataset.film;
      }
    })();
    return () => {
      gone = true;
      show.current?.end();
      show.current = null;
    };
  }, []);

  // a link pasted anywhere on the page goes in the field
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text").trim() ?? "";
      if (
        (e.target as HTMLElement).closest?.("input,textarea,select") ||
        !/^\S+\.\S+$/.test(text)
      )
        return;
      e.preventDefault();
      window.scrollTo({ top: 0 });
      show.current?.skip();
      form.current?.fill(text);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") show.current?.skip();
    };
    window.addEventListener("paste", paste);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("paste", paste);
      window.removeEventListener("keydown", esc);
    };
  }, []);

  const replay = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    show.current?.play(false);
  }, []);
  useImperativeHandle(ref, () => ({ replay }), [replay]);

  const told = useCallback((e: Told) => {
    const k = show.current?.keeper;
    if (!k) return;
    if (e.t === "typed") k.typed();
    else if (e.t === "press") k.press();
    else if (e.t === "sent") k.wait();
    else if (e.t === "fail") k.fail();
    else if (e.t === "step") k.progress = Math.max(k.progress, e.progress);
  }, []);

  /** Waits for the jump out of frame before the flour covers the page. */
  const done = useCallback(
    (s: Recorded): Promise<void> => {
      const k = show.current?.keeper;
      if (!k || !show.current?.awake) return onSheet(s).then(() => k?.return());
      return new Promise<void>((over) =>
        k.leave(() =>
          onSheet(s).then(() => {
            k.return();
            over();
          }),
        ),
      );
    },
    [onSheet],
  );

  const last = useRef<{ x: number; y: number; word?: unknown }>({ x: 0, y: 0 });
  const move = (e: React.PointerEvent) => {
    const s = show.current;
    if (!s || s.phase !== "rest" || e.pointerType === "touch") return;
    const at = s.spot(e),
      k = s.keeper,
      l = last.current,
      dx = at[0] - l.x,
      word = k.wordAt(at);
    k.look(at);
    // letters give when the pointer runs into them
    if (word && Math.abs(dx) + Math.abs(at[1] - l.y) > 5)
      word.hit(
        at[0],
        Math.min(0.09, Math.abs(at[1] - l.y) / 260),
        60,
        Math.max(-0.12, Math.min(0.12, dx / 260)),
      );
    if (word && word !== l.word)
      score.hit(
        `boing${Math.min(4, k.words.indexOf(word) * 2) as 0 | 2 | 4}`,
        0.35,
        at[0] / 1000 - 0.7,
      );
    last.current = { x: at[0], y: at[1], word };
    host.current!.style.cursor = k.over(at) ? "pointer" : "";
  };
  const down = (e: React.PointerEvent) => {
    const s = show.current;
    if (
      !s ||
      s.phase !== "rest" ||
      (e.target as HTMLElement).closest("a,button,input")
    )
      return;
    const at = s.spot(e),
      word = s.keeper.wordAt(at);
    if (s.keeper.over(at)) s.keeper.poke();
    else if (word) {
      word.hit(at[0], 0.55, 110, 0);
      score.hit(
        `boing${Math.min(4, s.keeper.words.indexOf(word) * 2) as 0 | 2 | 4}`,
        0.8,
        at[0] / 1000 - 0.7,
      );
    }
  };

  return (
    <section
      className="op"
      ref={host}
      data-phase={phase}
      aria-label="Record a page"
      onPointerMove={move}
      onPointerDown={down}
      onPointerLeave={() => show.current?.keeper.look(null)}
    >
      <script dangerouslySetInnerHTML={{ __html: HOLD }} />
      <canvas ref={canvas} aria-hidden="true" />
      <header className="op-top">
        <strong>Motion sheet</strong>
        <a href="https://www.iliagoginashvili.com">Ilia Goginashvili</a>
      </header>
      <h1 className="op-title">
        <span className="ms-sr">How did they animate that? </span>Paste a{" "}
        <span>link.</span>
      </h1>
      <LinkForm
        ref={form}
        onSheet={done}
        onTold={told}
        onFocus={() => {
          typedEarly.current = true;
          show.current?.skip();
        }}
      />
      <div className="op-controls">
        <Sound />
        {phase === "film" && (
          <button
            type="button"
            className="op-end"
            onClick={() => show.current?.skip()}
          >
            Skip
          </button>
        )}
        {phase === "rest" && (
          <a className="op-end" href="#sheet">
            See an example
          </a>
        )}
      </div>
    </section>
  );
}

function Sound() {
  const state = useSyncExternalStore(score.listen, score.state, () => "off");
  return (
    <button
      type="button"
      aria-pressed={state === "on"}
      onClick={() => score.toggle()}
    >
      {state === "on"
        ? "Sound is on"
        : state === "loading"
          ? "Loading sound"
          : "Turn the sound on"}
    </button>
  );
}
