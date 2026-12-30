"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SCENES } from "@/lib/shoti/scenes";
import type { Show } from "@/lib/shoti/show";
import { SoundButton } from "@/components/motion/sound-button";
import { sound } from "@/lib/shoti/sound";
import type { Node } from "@/lib/shoti/stage";

const CAPTIONS = [
  "Shoti starts with flour, | water, salt and yeast.",
  "Pull the dough until | it’s pointy at both ends.",
  "Slap it on the wall | of a hot clay oven.",
  "The ends never | make it home.",
];

/** on the strip that comes up when a scene is over */
const NEXT = [
  "Scroll to shape the dough",
  "Scroll to bake it",
  "Scroll to eat it",
  "Watch it again",
];

const STEAM = [
  "M90 220C50 170 130 130 90 80S100 30 84 10",
  "M210 220C168 166 254 126 212 74S226 26 206 4",
  "M330 220C290 170 370 130 330 80S342 32 326 12",
];

/** One thing in a scene: a picture, a canvas that is drawn on frame by frame, or a group of them. */
function Part({ node }: { node: Node }) {
  const { name, box, art, cel, origin, tilt, sharp, gone, steam, inside } =
      node,
    style = {
      ...(box && {
        "--x": box[0],
        "--y": box[1],
        "--w": box[2],
        "--h": box[3],
      }),
      ...(origin && { transformOrigin: `${origin[0]}% ${origin[1]}%` }),
      ...(tilt !== undefined && { "--tilt": tilt }),
    } as CSSProperties;
  return (
    <div
      className={`${name} ${box ? "art" : "layer"}${gone ? " gone" : ""}`}
      style={style}
    >
      {art && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={tilt === undefined ? undefined : "tilt"}
          src={`/motion/shoti-art/${art}.webp`}
          alt=""
        />
      )}
      {steam && (
        <svg viewBox="0 0 420 230" fill="none" aria-hidden="true">
          {STEAM.map((d) => (
            <path key={d} className="steam" d={d} pathLength={1} />
          ))}
        </svg>
      )}
      {cel && (
        <canvas
          data-cel={cel}
          data-box={box?.join(",")}
          data-sharp={sharp}
          aria-hidden="true"
        />
      )}
      {inside?.map((n, i) => (
        <Part key={i} node={n} />
      ))}
    </div>
  );
}

const Caption = ({ children }: { children: string }) => (
  <p className="caption">
    {children.split(" | ").map((l) => (
      <span key={l} className="line">
        <span className="caption-line">{l}</span>
      </span>
    ))}
  </p>
);

export function Shoti() {
  const root = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(0);
  const next = () =>
    window.scrollTo({
      top: scene === 3 ? 0 : (scene + 1) * 0.75 * window.innerHeight,
      behavior: scene === 3 ? "instant" : "smooth",
    });
  useEffect(() => {
    const el = root.current!,
      still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let off = false,
      show: Show | undefined;
    const which = () =>
      Math.min(3, Math.round(window.scrollY / (window.innerHeight * 0.75)));
    const scroll = () => show?.go(which());
    // the sound joins the scene wherever it has got to
    const join = () => {
      const now = show?.where();
      if (now && sound.on && !document.hidden) sound.play(...now);
      else sound.stop();
    };
    const quiet = sound.listen(join);
    Promise.all([import("gsap"), import("@/lib/shoti/show")]).then(
      ([{ gsap }, { Show }]) => {
        if (off) return;
        show = new Show(
          el,
          gsap,
          still,
          (n) => {
            if (n < 0) return sound.stop();
            setScene(n);
            sound.play(n, 0);
          },
          (name, volume) => sound.hit(name, volume),
        );
        show.go(which());
        delete el.dataset.wait;
        window.addEventListener("scroll", scroll, { passive: true });
        document.addEventListener("visibilitychange", join);
      },
    );
    return () => {
      off = true;
      quiet();
      sound.stop();
      window.removeEventListener("scroll", scroll);
      document.removeEventListener("visibilitychange", join);
      show?.end();
    };
  }, []);

  return (
    <div className="scroller" ref={root} data-wait="">
      <noscript>
        <style>{".sh [data-wait] .scene-1{visibility:visible}"}</style>
      </noscript>
      <div className="stage">
        <i className="unit" />
        {SCENES.map((scene, k) => (
          <section key={scene.name} className={`scene scene-${k + 1}`}>
            {k === 0 && <h1 className="ms-sr">შოთი, shoti</h1>}
            <div className="camera">
              <div className="floor" />
              {scene.nodes.map((n, i) => (
                <Part key={i} node={n} />
              ))}
            </div>
            {scene.over?.map((name) => (
              <div key={name} className="over">
                <canvas data-cel={name} aria-hidden="true" />
              </div>
            ))}
            <Caption>{CAPTIONS[k]}</Caption>
          </section>
        ))}
        <button
          type="button"
          className="next"
          tabIndex={-1}
          data-last={scene === 3 ? "" : undefined}
          onClick={next}
        >
          <span>{NEXT[scene]}</span>
        </button>
        <canvas className="pusher" aria-hidden="true" />
        <canvas className="wipe" aria-hidden="true" />
        <header>
          <strong>Shoti</strong>
          <Link href="/motion#sheet">See how it’s animated</Link>
        </header>
        <SoundButton of={sound} className="sound" />
      </div>
    </div>
  );
}
