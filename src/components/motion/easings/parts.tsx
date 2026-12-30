"use client";

import { useEffect, useState } from "react";
import type { Css } from "@/lib/motion/css";
import { curveIn, stroke } from "@/lib/sack/ease/svg";
import { Num } from "../ink/num";
import { Pad } from "../ink/pad";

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

/** Code for GSAP and for CSS, one at a time. */
export function Code({ gsap, css }: { gsap: string; css: string }) {
  const [which, setWhich] = useState(0);
  return (
    <div className="ez-code">
      <Pad
        pages={[
          { label: "GSAP code", code: gsap },
          { label: "CSS code", code: css },
        ]}
        which={which}
      >
        <div role="group" aria-label="Code for">
          {["GSAP", "CSS"].map((name, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={which === i}
              onClick={() => setWhich(i)}
            >
              {name}
            </button>
          ))}
        </div>
      </Pad>
    </div>
  );
}

export const Seconds = (p: {
  value: number;
  onChange: (v: number) => void;
}) => (
  <Num label="Lasts" unit="s" min={0.2} max={4} step={0.1} pull={0.05} {...p} />
);
