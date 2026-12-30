"use client";

import {
  useCallback,
  useImperativeHandle,
  useRef,
  type ReactNode,
  type Ref,
} from "react";
import { score } from "@/lib/sack/score";
import { drawn } from "./ink/drawn";

export type HungHandle = {
  /** rolls the picture up, runs the swap while it's out of sight, and lets it down again */
  change: (swap: () => void | Promise<unknown>) => void;
  /** a knock that sets it swinging */
  knock: (force?: number) => void;
};

/** The picture, on a cloth that hangs from a roller. top is whatever goes on above the roller. */
export function Hung({
  ref,
  top,
  children,
}: {
  ref: Ref<HungHandle>;
  top: ReactNode;
  children: ReactNode;
}) {
  const all = useRef<HTMLDivElement>(null);
  const rod = useRef<HTMLDivElement>(null);
  const cloth = useRef<HTMLDivElement>(null);
  const run = useRef(0);
  const swing = useRef<Animation>(undefined);

  const knock = useCallback((force = 1) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    swing.current?.cancel();
    const a = [0, 0.55, -0.4, 0.26, -0.15, 0.07, 0];
    swing.current = all.current!.animate(
      a.map((d) => ({
        transform: `rotate(${d * force}deg)`,
        easing: "cubic-bezier(.45,0,.55,1)",
      })),
      drawn(1700, 2),
    );
  }, []);

  useImperativeHandle(ref, () => ({
    knock,
    async change(swap) {
      const el = cloth.current!,
        r = rod.current!;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        return void swap();
      const id = ++run.current,
        up = "translateY(calc(-100% + 6px))";
      el.getAnimations().forEach((a) => a.cancel());
      r.dataset.turning = "";
      score.hit("snapup", 0.5, 0.4);
      await el
        .animate(
          [
            { transform: "translateY(0)", easing: "ease-out" },
            {
              transform: "translateY(5px)",
              offset: 0.22,
              easing: "cubic-bezier(.6,0,1,.7)",
            },
            { transform: up },
          ],
          { ...drawn(250), fill: "forwards" },
        )
        .finished.catch(() => {});
      if (id !== run.current) return;
      await Promise.race([
        Promise.resolve(swap()),
        new Promise((ok) => setTimeout(ok, 2500)),
      ]);
      // one frame for the new picture to be there
      await new Promise((ok) => requestAnimationFrame(ok));
      if (id !== run.current) return;
      score.hit("unroll", 0.5, 0.4);
      const fall = el.animate(
        [
          { transform: up, easing: "cubic-bezier(.45,.1,.9,.75)" },
          {
            transform: "translateY(0)",
            offset: 0.55,
            easing: "cubic-bezier(.2,.6,.5,1)",
          },
          {
            transform: "translateY(-13px)",
            offset: 0.72,
            easing: "cubic-bezier(.5,0,.8,.5)",
          },
          {
            transform: "translateY(0)",
            offset: 0.86,
            easing: "cubic-bezier(.2,.6,.5,1)",
          },
          { transform: "translateY(-3px)", offset: 0.93 },
          { transform: "translateY(0)" },
        ],
        drawn(560),
      );
      el.getAnimations().forEach((a) => a !== fall && a.cancel());
      setTimeout(() => {
        if (id !== run.current) return;
        delete r.dataset.turning;
        knock();
      }, 310);
    },
  }));

  return (
    <div className="ms-hang" ref={all}>
      {top}
      <div className="ms-rod" ref={rod} aria-hidden="true" />
      <div className="ms-cloth">
        <div ref={cloth}>
          <div className="ms-screen">{children}</div>
          <div className="ms-bar" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
