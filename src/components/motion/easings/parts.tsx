"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Css } from "@/lib/motion/css";
import { curveIn, stroke } from "@/lib/sack/ease/svg";
import { score } from "@/lib/sack/score";

export function Sound() {
  const state = useSyncExternalStore(score.listen, score.state, () => "off");
  return (
    <button
      type="button"
      className="ez-sound"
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

/** True below the width where the stage is turned on its end. */
export function useTall(el: React.RefObject<HTMLElement | null>) {
  const [tall, setTall] = useState(false);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setTall(e.contentRect.width < 720));
    if (el.current) ro.observe(el.current);
    return () => ro.disconnect();
  }, [el]);
  return tall;
}
export const still = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const BOX = 200;
/** The curve, inked, with a red dot that goes along it in time with him. */
export function Curve({
  fn,
  dot,
  label,
}: {
  fn: (x: number) => number;
  dot?: React.Ref<SVGCircleElement>;
  label: string;
}) {
  const over = room(fn),
    c = curveIn(fn, BOX, { over }),
    [x0, y0] = c.at(0, 0),
    [x1, y1] = c.at(1, 1);
  return (
    <svg
      className="ez-curve"
      viewBox={`-14 0 ${c.w + 28} ${c.h}`}
      role="img"
      aria-label={label}
    >
      <path
        className="ez-axis"
        d={
          stroke(
            [
              [x0, y1],
              [x0, (y0 + y1) / 2],
              [x0, y0],
            ],
            2,
            5,
          ) +
          stroke(
            [
              [x0, y0],
              [(x0 + x1) / 2, y0],
              [x1, y0],
            ],
            2,
            6,
          ) +
          stroke(
            [
              [x0, y1],
              [(x0 + x1) / 2, y1],
              [x1, y1],
            ],
            1.2,
            7,
          )
        }
      />
      <path d={c.d} />
      <circle
        ref={dot}
        className="ez-dot"
        data-over={over}
        cx={x0}
        cy={y0}
        r={7}
      />
    </svg>
  );
}
/** how much room a curve needs above and below the box, for going past either end */
export const room = (fn: (x: number) => number) => {
  let far = 0;
  for (let i = 0; i <= 100; i++)
    far = Math.max(far, -fn(i / 100), fn(i / 100) - 1);
  return +(far + 0.07).toFixed(2);
};
/** Puts the dot where frame t of the curve is. */
export const dotTo = (dot: SVGCircleElement | null, t: number, p: number) => {
  if (!dot) return;
  dot.setAttribute("cx", String(t * BOX));
  dot.setAttribute("cy", String(BOX * (1 + Number(dot.dataset.over) - p)));
};

const secs = (v: number) => `${+v.toFixed(2)}s`;
export const gsapCode = (ease: string, dur: number, custom?: string) =>
  custom
    ? `gsap.registerPlugin(CustomEase);\nCustomEase.create("mine", "${custom}");\n\ngsap.to(".box", { x: 400, duration: ${+dur.toFixed(2)}, ease: "mine" });`
    : `gsap.to(".box", { x: 400, duration: ${+dur.toFixed(2)}, ease: "${ease}" });`;
export const cssCode = (css: Css, dur: number) => {
  const note =
    css.kind === "linear"
      ? `/* ${css.stops} stops, never more than ${Math.max(0.1, +(css.off * 100).toFixed(1))}% off */\n`
      : css.kind === "bezier" && css.off > 0.0006
        ? `/* never more than ${Math.max(0.1, +(css.off * 100).toFixed(1))}% off */\n`
        : "";
  return `${note}.box {\n  transition: translate ${secs(dur)} ${css.value};\n}\n.box.moved {\n  translate: 400px;\n}`;
};

/** Code for GSAP and for CSS, one at a time, with a button that copies it. */
export function Code({ gsap, css }: { gsap: string; css: string }) {
  const [which, setWhich] = useState<"gsap" | "css">("gsap");
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const [live, setLive] = useState(false);
  const code = which === "gsap" ? gsap : css;
  useEffect(() => setLive(true), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
    setTimeout(() => setCopied(""), 1800);
  };
  return (
    <div className="ms-code ez-code">
      <div className="ms-code-bar">
        <div role="group" aria-label="Code for">
          <button
            type="button"
            aria-pressed={which === "gsap"}
            onClick={() => setWhich("gsap")}
          >
            GSAP
          </button>
          <button
            type="button"
            aria-pressed={which === "css"}
            onClick={() => setWhich("css")}
          >
            CSS
          </button>
        </div>
        <button type="button" className="ms-copy" onClick={copy}>
          {copied === "yes"
            ? "Copied"
            : copied === "no"
              ? "Couldn’t copy, select it below"
              : "Copy code"}
        </button>
      </div>
      {/* both are in the page as it arrives, so the CSS can be read without scripts */}
      <pre
        tabIndex={0}
        aria-label="GSAP code"
        hidden={live && which !== "gsap"}
      >
        <code>{gsap}</code>
      </pre>
      <pre tabIndex={0} aria-label="CSS" hidden={live && which !== "css"}>
        <code>{css}</code>
      </pre>
      <span className="ms-sr" role="status">
        {copied === "yes" ? "Code copied" : ""}
      </span>
    </div>
  );
}

export function Seconds({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="ms-field">
      <span>Lasts</span>
      <span className="ms-num">
        <input
          type="number"
          inputMode="decimal"
          step={0.1}
          min={0.2}
          max={4}
          value={draft ?? String(+value.toFixed(2))}
          onChange={(e) => {
            setDraft(e.target.value);
            const v = parseFloat(e.target.value);
            if (Number.isFinite(v)) onChange(Math.min(4, Math.max(0.2, v)));
          }}
          onBlur={() => setDraft(null)}
        />
        <i>s</i>
      </span>
    </label>
  );
}
