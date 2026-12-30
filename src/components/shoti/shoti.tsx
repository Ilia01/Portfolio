"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import * as bowlScene from "@/lib/shoti/scenes/flour";
import * as doughScene from "@/lib/shoti/scenes/dough";
import * as homeScene from "@/lib/shoti/scenes/home";
import * as ovenScene from "@/lib/shoti/scenes/oven";
import type { Show } from "@/lib/shoti/show";
import { sound } from "@/lib/shoti/sound";
import { GROUND } from "@/lib/shoti/stage";

/** Position and size in stage units, measured from the middle of the screen. */
type Box = number[];
const at = ([x, y, w, h]: Box, tilt?: number) =>
  ({ "--x": x, "--y": y, "--w": w, "--h": h, "--tilt": tilt }) as CSSProperties;

function Art({
  name,
  className,
  box,
  tilt,
  inner,
}: {
  name: string;
  className: string;
  box: Box;
  tilt?: number;
  inner?: string;
}) {
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={inner ?? (tilt === undefined ? undefined : "tilt")}
      src={`/motion/shoti-art/${name}.webp`}
      alt=""
    />
  );
  return (
    <div className={`${className} art`} style={at(box, tilt)}>
      {inner ? <span className="tilt">{img}</span> : img}
    </div>
  );
}

/** A canvas that is drawn on frame by frame. Its box says which part of the stage it covers. */
function Cel({
  name,
  className,
  box,
}: {
  name: string;
  className?: string;
  box?: Box;
}) {
  const canvas = (
    <canvas data-cel={name} data-box={box?.join(",")} aria-hidden="true" />
  );
  return box ? (
    <div className={`${className} art`} style={at(box)}>
      {canvas}
    </div>
  ) : (
    <div className="fx">{canvas}</div>
  );
}
/** The sack: room for him to lean, jump and fall over in. */
const Sack = ({ home }: { home: number[] }) => (
  <Cel name="sack" className="sack" box={[home[0], home[1] - 140, 680, 680]} />
);

const Caption = ({ children }: { children: string }) => (
  <p className="caption">
    {children.split(" | ").map((l) => (
      <span key={l} className="line">
        <span className="caption-line">{l}</span>
      </span>
    ))}
  </p>
);

function Sound() {
  const state = useSyncExternalStore(sound.listen, sound.state, () => "off");
  return (
    <button
      type="button"
      className="sound"
      aria-pressed={state === "on"}
      onClick={() => sound.toggle()}
    >
      {state === "on"
        ? "Sound is on"
        : state === "loading"
          ? "Loading sound"
          : "Turn the sound on"}
    </button>
  );
}

export function Shoti() {
  const root = useRef<HTMLDivElement>(null);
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
        show = new Show(el, gsap, still, (n) =>
          n < 0 ? sound.stop() : sound.play(n, 0),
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
        <div className="floor" />
        <section className="scene scene-1">
          <h1 className="ms-sr">შოთი, shoti</h1>
          <div className="title">
            {bowlScene.LETTERS.map((x, i) => (
              <Art
                key={x}
                name={`letter-${i + 1}`}
                className="letter"
                box={[x, -262, 334, 371]}
              />
            ))}
          </div>
          <Art
            name="bowl"
            className="bowl"
            box={[...bowlScene.BOWL, 400, 193]}
          />
          <Art
            name="pile"
            className="flour-pile"
            box={[...bowlScene.PILE, 308, 119]}
          />
          <Sack home={bowlScene.HOME} />
          <Cel name="fx" />
          <Caption>Shoti starts with flour, | water, salt and yeast.</Caption>
        </section>
        <section className="scene scene-2">
          <Cel name="dough" className="dough" box={doughScene.DOUGH_BOX} />
          {doughScene.OTHERS.map(([x, y, tilt], i) => (
            <Art
              key={i}
              name="raw-loaf"
              className="shoti"
              box={[x, y, 440, 167]}
              tilt={tilt}
            />
          ))}
          <Sack home={doughScene.HOME} />
          <Cel name="fx" />
          <Caption>Pull the dough until | it’s pointy at both ends.</Caption>
        </section>
        <section className="scene scene-3">
          <div className="pit">
            <Art name="oven" className="oven" box={ovenScene.OVEN} />
          </div>
          {ovenScene.FIRE.map(([x, k], i) => (
            <div
              key={i}
              className="flame art"
              style={at([x, GROUND - 92 * k, 116 * k, 187 * k])}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="flicker"
                src={`/motion/shoti-art/flame-${(i % 2) + 1}.webp`}
                alt=""
              />
            </div>
          ))}
          <Sack home={ovenScene.HOME} />
          {ovenScene.WALL.map(([x, y, tilt], i) => (
            <Art
              key={i}
              name="raw-loaf"
              className="dough"
              box={[x, y, 270, 103]}
              tilt={tilt}
              inner="splat"
            />
          ))}
          <Cel name="fx" />
          <Caption>Slap it on the wall | of a hot clay oven.</Caption>
        </section>
        <section className="scene scene-4">
          <svg
            className="steams art"
            style={at([-150, -22, 300, 164])}
            viewBox="0 0 420 230"
            fill="none"
            aria-hidden="true"
          >
            {[
              "M90 220C50 170 130 130 90 80S100 30 84 10",
              "M210 220C168 166 254 126 212 74S226 26 206 4",
              "M330 220C290 170 370 130 330 80S342 32 326 12",
            ].map((d) => (
              <path key={d} className="steam" d={d} pathLength={1} />
            ))}
          </svg>
          {homeScene.PILE.map(([x, y, tilt], i) => (
            <Art
              key={i}
              name="loaf"
              className="loaf"
              box={[x, y, ...homeScene.LOAF_SIZE]}
              tilt={tilt}
            />
          ))}
          <Cel name="loaf" className="shoti" box={homeScene.CARRY_BOX} />
          <Sack home={homeScene.HOME} />
          {homeScene.CRUMBS.map(([x, y], i) => (
            <Art key={i} name="crumb" className="crumb" box={[x, y, 26, 23]} />
          ))}
          <Cel name="fx" />
          <Caption>The ends never | make it home.</Caption>
        </section>
        <canvas className="wipe" aria-hidden="true" />
        <header>
          <strong>Shoti</strong>
          <Link href="/motion#sheet">See how it’s animated</Link>
        </header>
        <Sound />
      </div>
    </div>
  );
}
