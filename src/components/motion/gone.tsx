"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { FPS } from "@/lib/sack/kit";
import { score } from "@/lib/sack/score";
import type { GoneKind } from "@/lib/sack/gone";

const TEXT: Record<GoneKind, { title: string; line: string; back: string }> = {
  expired: {
    title: "This recording is gone.",
    line: "I keep a recording for 30 days, and this one’s time is up. Record the page again and you’ll get a new link.",
    back: "Record a page",
  },
  missing: {
    title: "There’s no such page.",
    line: "Maybe the link lost a letter on the way here. Everything there is starts on the front page.",
    back: "Go to the front page",
  },
};

/** A whole page for a link that leads nowhere, with him looking for what should be there. */
export function Gone({ kind }: { kind: GoneKind }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!,
      still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0,
      last = 0,
      t = 0,
      drawn = -1,
      wait = 0,
      off = false,
      scene: import("@/lib/sack/gone").GoneScene | undefined;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      t += Math.min(0.25, (now - last) / 1000);
      last = now;
      const f = Math.floor(t * FPS);
      if (!scene || f === drawn) return;
      for (let i = Math.min(3, f - drawn); i > 0; i--) scene.step();
      drawn = f;
      scene.draw();
    };
    const run = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (still || document.hidden || !scene) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const build = async () => {
      const [{ GoneScene }] = await Promise.all([
        import("@/lib/sack/gone"),
        document.fonts.load("800 60px Sheet"),
      ]);
      if (off) return;
      scene = new GoneScene(c, kind, still, (n, v, p) => score.hit(n, v, p));
      scene.step();
      scene.draw();
      run();
    };
    build();
    const ro = new ResizeObserver(() => {
      clearTimeout(wait);
      wait = window.setTimeout(() => {
        if (
          scene &&
          Math.abs(c.clientWidth - c.width / (window.devicePixelRatio || 1)) > 2
        )
          build();
      }, 150);
    });
    ro.observe(c);
    document.addEventListener("visibilitychange", run);
    return () => {
      off = true;
      cancelAnimationFrame(raf);
      clearTimeout(wait);
      ro.disconnect();
      document.removeEventListener("visibilitychange", run);
    };
  }, [kind]);

  const text = TEXT[kind];
  return (
    <main className="gone">
      <canvas ref={canvas} aria-hidden="true" />
      <header className="op-top">
        <strong>Motion sheet</strong>
        <a href="https://www.iliagoginashvili.com">Ilia Goginashvili</a>
      </header>
      <div className="gone-text">
        <h1>{text.title}</h1>
        <p>{text.line}</p>
        <Link href="/motion">{text.back}</Link>
      </div>
    </main>
  );
}
