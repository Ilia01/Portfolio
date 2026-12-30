"use client";

import { useRef, type ReactNode } from "react";
import { score } from "@/lib/sack/score";

/** The strips at the top of the page. A strip rattles a little when the mouse gets to it. */
export function Reels({ children }: { children: ReactNode }) {
  const on = useRef<Element>(null);
  return (
    <nav
      className="ez-sheet"
      aria-label="All the easings"
      onPointerOver={(e) => {
        const strip = (e.target as Element).closest(".ez-film");
        if (e.pointerType !== "mouse" || strip === on.current) return;
        on.current = strip;
        // the sway is what it goes with, and there is none for anyone who asked for stillness
        if (
          strip &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          score.touch(
            "film",
            0.16,
            (e.clientX / window.innerWidth) * 1.2 - 0.6,
          );
      }}
      onPointerLeave={() => (on.current = null)}
    >
      {children}
    </nav>
  );
}
