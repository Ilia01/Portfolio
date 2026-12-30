"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { FPS } from "@/lib/sack/kit";
import { score } from "@/lib/sack/score";

type Run = { pushed: boolean; there: boolean };
/** the longest the page stays covered, in ms from the click */
const LONGEST = 1500;

const inside = (to: URL) =>
  to.origin === window.location.origin &&
  (/^\/motion(\/|$)/.test(to.pathname) ||
    (window.location.hostname.startsWith("motion.") &&
      !to.pathname.startsWith("/api/")));

/**
 * Stays on the page from one /motion page to the next. A click on a link to another of them pulls the blind down,
 * the page changes behind it, and it goes up as soon as the new one is there.
 */
export function PageBlind() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const run = useRef<Run>(null);
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (run.current?.pushed) run.current.there = true;
  }, [path]);

  useEffect(() => {
    let kit: typeof import("@/lib/sack/blind") | undefined,
      count = 0,
      raf = 0;
    const wait = window.setTimeout(
      () => import("@/lib/sack/blind").then((m) => (kit = m)),
      400,
    );
    const pull = (href: string) => {
      const c = canvas.current!,
        { Blind, COVER, OPEN } = kit!,
        id = ++count,
        r: Run = (run.current = { pushed: false, there: false });
      c.style.display = "block";
      const blind = new Blind(c),
        began = performance.now();
      let t = 0,
        last = began,
        drawn = -1,
        up = false;
      router.prefetch(href);
      score.touch("unroll", 0.3, 0.3);
      const tick = () => {
        if (id !== count) return;
        const now = performance.now();
        t += (Math.min(100, now - last) / 1000) * FPS;
        last = now;
        if (!up && t >= COVER && !r.pushed) {
          r.pushed = true;
          router.push(href);
        }
        if (
          !up &&
          r.pushed &&
          ((r.there && t >= COVER + 2) || now - began > LONGEST)
        ) {
          up = true;
          t = 0;
          drawn = -1;
          score.hit("snapup", 0.25, 0.3);
        }
        if (up && t >= OPEN) {
          c.style.display = "none";
          run.current = null;
          return;
        }
        const f = Math.floor(t);
        // once it's down there is nothing to redraw
        if (f !== drawn && (up || f <= COVER + 2)) {
          drawn = f;
          blind.draw(f, up);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const click = (e: MouseEvent) => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (!a || (a.target && a.target !== "_self") || a.download) return;
      const to = new URL(a.href, window.location.href);
      if (
        !inside(to) ||
        (to.pathname === window.location.pathname &&
          to.search === window.location.search) ||
        !kit ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      e.preventDefault();
      pull(to.pathname + to.search + to.hash);
    };
    document.addEventListener("click", click, true);
    return () => {
      clearTimeout(wait);
      cancelAnimationFrame(raf);
      count++;
      document.removeEventListener("click", click, true);
    };
  }, [router]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      style={{
        display: "none",
        position: "fixed",
        zIndex: 90,
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
      }}
    />
  );
}
