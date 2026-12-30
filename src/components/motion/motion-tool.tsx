"use client";

import Link from "next/link";
import type { Hold } from "@/lib/sack/helper";
import { score, type SoundName } from "@/lib/sack/score";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  borrow,
  fits,
  together,
  type Size,
  type Wish,
} from "@/lib/motion/borrow";
import { harmless, LAYOUTS, type Mine } from "@/lib/motion/mine";
import { fills, FPS, lanesOf, offsetOf, withEdit } from "@/lib/motion/play";
import { fromHash, toHash } from "@/lib/motion/hash";
import type { Recorded } from "@/lib/motion/record";
import { seenSays } from "@/lib/motion/says";
import type { Edit, Edits, Motion, Scene, Sheet } from "@/lib/motion/types";
import { Acting, Drawings, toMove, type ActingHandle } from "./acting";
import { Column, progressAt, xFor } from "./column";
import { FlourWipe, type WipeHandle } from "./flour-wipe";
import { Goodbye } from "./goodbye";
import { Hand } from "./helper";
import { Hung, type HungHandle } from "./hung";
import { Inspector } from "./inspector";
import { Legend } from "./legend";
import { Opening, type OpeningHandle } from "./opening";
import { CopyLink } from "./copy-link";
import { Yours } from "./yours";
import { Stage, type StageHandle } from "./stage";

const SAMPLES = [
  { slug: "shoti", label: "How shoti is made" },
  { slug: "portfolio", label: "My portfolio" },
];
const SPEEDS = [1, 0.5, 0.25];

/** So nothing pops in once the flour clears. */
const pictures = (s: Scene) =>
  Promise.all(
    [s.plate, ...s.layers.map((l) => l.img)].map((src) => {
      const i = new Image();
      i.src = src;
      return i.decode().catch(() => {});
    }),
  );

/** Opens on the biggest thing that travels furthest: it makes the clearest trail. */
const furthest = (s: Scene) =>
  s.motions.reduce<[Motion | undefined, number]>(
    (best, m) => {
      if (m.kind !== "tween") return best;
      const l = s.layers.find((l) => l.id === m.members[0].layer)!;
      if (fills(l, s)) return best;
      const p = m.members[0].props;
      const d = (k: "x" | "y" | "rotate") =>
        Math.abs(Number(p[k]?.[1] ?? 0) - Number(p[k]?.[0] ?? 0));
      const [, , w, h] = l.rect;
      const score =
        (d("x") * 2 + d("y") + d("rotate") * 4) *
        Math.min(400, Math.sqrt(w * h));
      return score > best[1] ? [m, score] : best;
    },
    [s.motions[0], -1],
  )[0]?.id ?? "";

/** What a place on the sheet is called: seconds, or how far down the page. */
const say = (s: Scene, t: number) =>
  s.by === "scroll"
    ? `${Math.round(s.from! + t * s.pace!)} px`
    : `${t.toFixed(2)} s`;
const nameOf = (s: Scene) =>
  s.by === "scroll"
    ? `${s.from} to ${Math.round(s.from! + s.length * s.pace!)} px`
    : s.wheel
      ? `${["One", "Two", "Three"][s.wheel - 1]} down`
      : s.who
        ? s.who.name
        : s.y === 0
          ? "Top"
          : `${s.y} px`;
const GROUPS = [
  ["Scrolled to", undefined],
  ["While scrolling", "scroll"],
  ["Mouse on", "hover"],
  ["Click on", "click"],
] as const;
/** The numbers down the side: frames, or px in a scene the scroll drives. */
const rowName = (s: Scene, f: number) =>
  s.by === "scroll"
    ? f % 4
      ? ""
      : Math.round(s.from! + (f / FPS) * s.pace!)
    : f % FPS === 0
      ? `${f / FPS} s`
      : f % 2 === 0
        ? f
        : "";
/** height of one frame on the sheet, in pixels */
const row = 20;

/** kept: the id in the link this sheet was opened from. Without one it's the front page, film and all. */
export function MotionTool({ first, kept }: { first: Sheet; kept?: string }) {
  const [sheet, setSheet] = useState(first);
  const [id, setId] = useState(kept);
  const [sample, setSample] = useState(kept ? "" : "shoti");
  const [index, setIndex] = useState(0);
  const [edits, setEdits] = useState<Edits>({});
  const scene = sheet.scenes[index];
  const [selectedId, setSelected] = useState(() => furthest(scene));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [trails, setTrails] = useState(true);
  const [narrow, setNarrow] = useState(false);
  const [open, setOpen] = useState(false);
  const [room, setRoom] = useState(0);
  /** the recording's page in the picture, or another one with the same move on it */
  const [yours, setYours] = useState(false);
  const [mine, setMine] = useState<Mine>({
    layout: "cards",
    html: "",
    selector: LAYOUTS.cards.selector,
    narrow: false,
  });
  const [wish, setWish] = useState<Omit<Wish, "selector">>({});
  const [just, setJust] = useState(false);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [held, setHeld] = useState<{
    which: Hold;
    key: number;
    done?: boolean;
  } | null>(null);

  const grabs = useRef(0);

  const lanes = useMemo(() => lanesOf(scene.motions), [scene]);
  const colW = narrow
    ? 74
    : Math.min(150, Math.max(92, Math.floor(room / lanes.length)));
  const motions = useMemo(
    () => scene.motions.map((m) => withEdit(m, edits)),
    [scene, edits],
  );
  const longest = Math.max(
    scene.length,
    ...motions
      .filter((m) => m.kind === "tween")
      .map(
        (m) =>
          m.start +
          m.dur +
          Math.max(...m.members.map((_, i) => offsetOf(m, i))) +
          0.1,
      ),
  );
  const rows = Math.ceil(longest * FPS);
  const sayHere = useCallback((t: number) => say(scene, t), [scene]);
  const at = Math.max(
    0,
    motions.findIndex((m) => m.id === selectedId),
  );
  const selected = motions[at];
  const move = useMemo(
    () =>
      toMove(
        selected,
        scene.layers.find((l) => l.id === selected.members[0].layer),
      ),
    [selected, scene],
  );

  const recorded = useMemo(
    () =>
      toMove(
        scene.motions[at],
        scene.layers.find((l) => l.id === selected.members[0].layer),
      ),
    [scene, at, selected],
  );

  const chain = useMemo(() => {
    const m = scene.motions[at];
    return yours && fits(m) ? together(m, scene) : [];
  }, [yours, scene, at]);
  const borrowed = useMemo(() => {
    const was = just ? [scene.motions[at]] : chain;
    return chain.length
      ? borrow(
          was.map((m) => withEdit(m, edits)),
          was,
          scene,
          sizes,
          { ...wish, selector: mine.selector },
        )
      : undefined;
  }, [chain, just, scene, at, edits, sizes, wish, mine.selector]);
  const other = useMemo(
    () =>
      mine.layout === "own"
        ? yours
          ? harmless(mine.html)
          : ""
        : LAYOUTS[mine.layout].html,
    [mine.layout, mine.html, yours],
  );
  const resize = useCallback(
    (s: Size[]) =>
      setSizes((was) => (JSON.stringify(was) === JSON.stringify(s) ? was : s)),
    [],
  );
  // another move goes its own way, and as far as fits
  useEffect(() => {
    setWish(({ when }) => ({ when }));
    setJust(false);
  }, [selectedId, scene]);
  useEffect(
    () =>
      setWish(({ travel, ...rest }) =>
        travel === undefined ? { ...rest } : rest,
      ),
    [mine.layout, mine.selector, mine.narrow],
  );

  const stage = useRef<StageHandle>(null);
  const body = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLOutputElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const heads = useRef<HTMLDivElement>(null);
  const roll = useRef<HTMLDivElement>(null);
  const pencil = useRef<HTMLElement>(null);
  /** where on the pencil it was picked up */
  const grabbed = useRef<number | null>(null);
  const view = useRef<HTMLDivElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const acting = useRef<ActingHandle>(null);
  const opening = useRef<OpeningHandle>(null);
  const hung = useRef<HungHandle>(null);
  const flourAll = useRef<WipeHandle>(null);
  const started = useRef(false);
  const latest = useRef(0);
  /** shown: time on screen. target: where the scrollbar says it should be. */
  const T = useRef({
    shown: 0,
    /** how far down the window the pencil lies, as a share of its height. 0 is where it starts out */
    reading: 0,
    target: 0,
    playing: false,
    follow: true,
    last: 0,
    raf: 0,
    scrollBy: 0,
    heard: 0,
    wait: 0,
    /** a scene that hasn't played by itself yet. Scrolling leaves it alone until then */
    fresh: true,
  });
  /** only the part of the sheet the borrowed move is on gets played */
  const span: [number, number] | undefined = borrowed && [
    borrowed.from,
    borrowed.to + 0.25,
  ];
  const live = useRef({ motions, lanes, rows, speed, scene, colW, span });
  live.current = { motions, lanes, rows, speed, scene, colW, span };

  const paint = useCallback(() => {
    const t = T.current.shown;
    const { motions, lanes, scene, colW } = live.current;
    stage.current?.seek(t);
    acting.current?.seek(t);
    // with sound on, each motion plays a note when it starts
    const s = T.current;
    if (s.playing && score.on)
      motions.forEach((m, i) => {
        if (m.kind === "tween" && m.start >= s.heard && m.start < t)
          score.hit(
            `note${i % 6}` as SoundName,
            0.55,
            (i / motions.length) * 1.2 - 0.9,
          );
      });
    s.heard = t;
    if (line.current)
      line.current.style.transform = `translateY(${t * FPS * row}px)`;
    // it rolls, a side to every row
    if (pencil.current)
      pencil.current.style.backgroundPositionY = `${-(Math.floor(t * FPS) % 4) * 22}px`;
    if (clock.current) clock.current.textContent = say(scene, t);
    const kids = marks.current?.children;
    if (kids)
      lanes.forEach((lane, i) => {
        const k = kids[i] as HTMLElement | undefined;
        const m = lane.reduce(
          (up, n) => (motions[n].start <= t ? motions[n] : up),
          motions[lane[0]],
        );
        if (k)
          k.style.transform = `translateX(${
            i * colW +
            xFor(
              progressAt(
                m,
                scene.layers.find((l) => l.id === m.members[0].layer),
                t,
              ),
              colW,
            )
          }px)`;
      });
  }, []);

  /** Scroll position picks the frame: the row at the reading height is the one shown. */
  const readScroll = useCallback(() => {
    const el = body.current;
    if (!el) return 0;
    const reading =
      window.innerHeight *
      (T.current.reading || (window.innerWidth < 900 ? 0.66 : 0.52));
    const max = live.current.rows / FPS;
    return Math.min(
      max,
      Math.max(0, (reading - el.getBoundingClientRect().top) / (FPS * row)),
    );
  }, []);

  const tick = useCallback(
    (now: number) => {
      const s = T.current;
      const dt = Math.max(0, Math.min(0.05, (now - s.last) / 1000));
      s.last = now;
      if (s.playing && now >= s.wait) {
        const max = live.current.span?.[1] ?? live.current.rows / FPS;
        s.shown = Math.min(max, s.shown + dt * live.current.speed);
        if (s.follow && body.current) {
          const gap = s.shown - readScroll();
          if (gap > 0) {
            s.scrollBy = performance.now();
            window.scrollBy({ top: gap * FPS * row, behavior: "instant" });
          }
        }
        if (s.shown >= max) {
          s.playing = false;
          s.target = s.shown;
          setPlaying(false);
        }
      } else if (!s.playing) {
        const d = s.target - s.shown;
        s.shown =
          Math.abs(d) < 0.002 ? s.target : s.shown + d * Math.min(1, dt * 16);
      }
      paint();
      s.raf =
        s.playing || s.shown !== s.target ? requestAnimationFrame(tick) : 0;
    },
    [paint, readScroll],
  );

  const wake = useCallback(() => {
    const s = T.current;
    if (!s.raf) {
      s.last = performance.now();
      s.raf = requestAnimationFrame(tick);
    }
  }, [tick]);

  const stop = useCallback(() => {
    const s = T.current;
    if (!s.playing) return;
    s.playing = false;
    s.target = s.shown;
    setPlaying(false);
  }, []);

  const play = useCallback(
    (follow = true) => {
      const s = T.current;
      const { span } = live.current,
        max = span?.[1] ?? live.current.rows / FPS;
      // the move that was borrowed is short, and nobody wants to scroll along with it
      if (span) follow = false;
      if (s.shown >= max - 0.02 || !follow) s.shown = span?.[0] ?? 0;
      s.wait = 0;
      s.fresh = false;
      if (follow && desk.current && s.shown === 0) {
        // scroll the preview into its pinned position before the clock starts
        const off = desk.current.getBoundingClientRect().top;
        if (Math.abs(off) > 2) {
          s.wait = performance.now() + 460;
          s.scrollBy = s.wait;
          window.scrollBy({ top: off, behavior: "smooth" });
        }
      }
      s.playing = true;
      s.follow = follow;
      setPlaying(true);
      if (follow) hung.current?.knock(0.5);
      wake();
    },
    [wake],
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const set = () => setNarrow(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  // On phones the column heads stick just below the pinned preview, whatever its height.
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      desk.current?.style.setProperty(
        "--view-h",
        `${view.current?.offsetHeight ?? 0}px`,
      );
      setRoom(scroller.current?.clientWidth ?? 0);
    });
    // the edit bar on phones belongs to the desk, and leaves with it
    const near = new IntersectionObserver(
      ([e]) => desk.current?.toggleAttribute("data-near", e.isIntersecting),
      { rootMargin: "-35% 0px -35% 0px" },
    );
    if (desk.current) near.observe(desk.current);
    if (view.current) ro.observe(view.current);
    if (scroller.current) ro.observe(scroller.current);
    return () => {
      ro.disconnect();
      near.disconnect();
    };
  }, []);

  useEffect(() => {
    const s = T.current;
    const onScroll = () => {
      // the paper comes off the roller, or goes back on
      if (roll.current)
        roll.current.style.backgroundPositionY = `${(Math.floor(window.scrollY / 9) % 4) * 33.334}%`;
      if (performance.now() - s.scrollBy < 120) return;
      if (s.fresh || (s.playing && !s.follow)) return;
      if (s.playing) stop();
      s.target = readScroll();
      wake();
    };
    // scrolling or touching stops playback
    const onHand = () => {
      if (s.playing && s.follow) {
        s.scrollBy = 0;
        stop();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const box = desk.current?.getBoundingClientRect();
      if (
        !box ||
        box.top > window.innerHeight * 0.7 ||
        box.bottom < window.innerHeight * 0.3
      )
        return;
      if (
        e.code !== "Space" ||
        (e.target as HTMLElement).closest(
          "input,select,button,a,pre,[role=slider]",
        )
      )
        return;
      e.preventDefault();
      if (s.playing) stop();
      else play();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onHand, { passive: true });
    window.addEventListener("touchmove", onHand, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onHand);
      window.removeEventListener("touchmove", onHand);
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, [play, readScroll, stop, wake]);

  // Each new scene plays once on its own, when it can be seen. With reduced motion it rests on its last frame.
  useEffect(() => {
    const s = T.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      s.shown = s.target = live.current.rows / FPS;
      paint();
      return;
    }
    s.shown = s.target = s.heard = 0;
    s.fresh = true;
    paint();
    let id: ReturnType<typeof setTimeout>;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        id = setTimeout(
          () => {
            if (!s.playing) play(false);
          },
          started.current ? 700 : 500,
        );
        started.current = true;
      },
      { threshold: 0.35 },
    );
    if (view.current) io.observe(view.current);
    return () => {
      io.disconnect();
      clearTimeout(id);
    };
  }, [scene, paint, play]);

  useEffect(paint, [paint, motions, colW]);

  /** He goes down to help with whatever is dragged. Fingers on a phone cover him, so there he stays where he is. */
  const hold = useCallback((which: Hold | null) => {
    if (
      which &&
      window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 899px)")
        .matches
    )
      return;
    const key = which ? ++grabs.current : 0;
    setHeld((h) => (which ? { which, key } : h && { ...h, done: true }));
  }, []);

  const edit = useCallback(
    (id: string, e: Edit) =>
      setEdits((all) => ({ ...all, [id]: { ...all[id], ...e } })),
    [],
  );
  const reset = (id: string) =>
    setEdits((all) =>
      Object.fromEntries(Object.entries(all).filter(([k]) => k !== id)),
    );

  // a link can bring someone's changes along
  useEffect(() => {
    const view = kept && fromHash(window.location.hash);
    if (!view) return;
    const i = first.scenes[view.scene] ? view.scene : 0,
      { motions } = first.scenes[i];
    setIndex(i);
    setEdits(view.edits);
    setSelected(
      motions.some((m) => m.id === view.motion)
        ? view.motion!
        : furthest(first.scenes[i]),
    );
  }, [kept, first]);

  const load = useCallback((s: Sheet, slug: string) => {
    T.current.playing = false;
    setPlaying(false);
    setSheet(s);
    setSample(slug);
    setId(undefined);
    setIndex(0);
    setEdits({});
    setSelected(furthest(s.scenes[0]));
  }, []);
  /** A sheet arrives in a cloud of flour, already scrolled into place. */
  const bring = useCallback(
    (s: Sheet, slug: string, id?: Promise<string | undefined>) =>
      new Promise<void>((covered) => {
        flourAll.current?.run(async () => {
          covered();
          load(s, slug);
          const mine = ++latest.current;
          id?.then((id) => mine === latest.current && setId(id));
          document
            .getElementById("sheet")
            ?.scrollIntoView({ behavior: "instant", block: "start" });
          await pictures(s.scenes[0]);
        }, [0.86, 0.02]);
      }),
    [load],
  );
  const arrive = useCallback(
    ({ sheet, id }: Recorded) => bring(sheet, "", id),
    [bring],
  );
  const example = useCallback(async () => {
    const r = await fetch("/motion/portfolio/sheet.json");
    if (r.ok) await bring((await r.json()) as Sheet, "portfolio");
  }, [bring]);
  const openSample = async (slug: string) => {
    if (slug === sample) return;
    const r = await fetch(`/motion/${slug}/sheet.json`);
    if (!r.ok) return;
    const s = (await r.json()) as Sheet;
    latest.current++;
    hung.current?.change(() => {
      load(s, slug);
      return pictures(s.scenes[0]);
    });
  };
  /** Lays the pencil down at a height in the window. The row under it is the one shown. */
  const put = (y: number) => {
    const s = T.current,
      top = view.current && narrow ? view.current.offsetHeight + 70 : 100;
    if (s.playing) stop();
    s.reading =
      Math.min(window.innerHeight - 40, Math.max(top, y)) / window.innerHeight;
    s.target = readScroll();
    wake();
  };
  const pickUp = (e: React.PointerEvent, from: number) => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    grabbed.current = from;
    score.hit("scribble", 0.3, -0.5);
    put(e.clientY - from);
  };
  const carry = {
    onPointerMove: (e: React.PointerEvent) => {
      if (grabbed.current !== null) put(e.clientY - grabbed.current);
    },
    onPointerUp: () => (grabbed.current = null),
    onPointerCancel: () => (grabbed.current = null),
  };

  /** The clapper is open until the sheet is in view, then it claps once. */
  const slate = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = slate.current!;
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      el.getBoundingClientRect().top < window.innerHeight * 0.5
    )
      return;
    el.dataset.open = "";
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        delete el.dataset.open;
        el.dataset.shut = "";
        setTimeout(() => score.hit("knock", 0.6), 170);
      },
      { rootMargin: "0px 0px -45% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // one quiet sound to a control
  useEffect(() => {
    const press = (e: MouseEvent) => {
      const t = e.target as HTMLElement,
        on = (q: string) => !!t.closest?.(q);
      if (!on("#sheet, .ms-desk")) return;
      if (on(".ms-play")) score.hit("crank", 0.45, 0.3);
      else if (on(".ms-tick")) score.hit("scribble", 0.35, 0.6);
      else if (on('[role="option"]')) score.hit("paper", 0.4, -0.3);
      else if (on('[role="group"] button')) score.hit("tap", 0.4);
    };
    document.addEventListener("click", press);
    return () => document.removeEventListener("click", press);
  }, []);
  const pickScene = (i: number) => {
    if (i === index) return;
    stop();
    hung.current?.change(() => {
      setIndex(i);
      setSelected(furthest(sheet.scenes[i]));
      return pictures(sheet.scenes[i]);
    });
  };

  /** Steps through the moves, column by column. */
  const step = (i: number) => {
    const all = lanes.flat(),
      next = all[(all.indexOf(at) + i + all.length) % all.length],
      n = lanes.findIndex((l) => l.includes(next));
    setSelected(motions[next].id);
    const el = scroller.current;
    if (el) {
      const x = n * colW;
      if (x < el.scrollLeft) el.scrollLeft = x;
      else if (x + colW > el.scrollLeft + el.clientWidth)
        el.scrollLeft = x + colW - el.clientWidth;
    }
  };

  const swap = (on: boolean) => {
    if (on === yours) return;
    stop();
    hung.current?.change(() => {
      setYours(on);
      // so the elements are in their places when the paper comes down, and then it plays
      T.current.fresh = false;
      T.current.target = T.current.shown = on
        ? live.current.rows / FPS
        : T.current.shown;
      return new Promise((ok) => setTimeout(ok, 120));
    });
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setTimeout(() => play(false), 1050);
  };

  const laneAt = lanes.findIndex((l) => l.includes(at));
  const host = sheet.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

  return (
    <>
      <main>
        {!kept && (
          <Opening ref={opening} onSheet={arrive} onExample={example} />
        )}

        <section
          className="ms-slate"
          id="sheet"
          ref={slate}
          aria-labelledby="ms-host"
        >
          <h2
            id="ms-host"
            style={{ "--n": host.length } as React.CSSProperties}
          >
            {host.split(".").map((part, i) => (
              <span key={i}>
                {i ? "." : ""}
                {part}
              </span>
            ))}
          </h2>
          {id && (
            <CopyLink
              id={id}
              hash={() => toHash({ edits, scene: index, motion: selectedId })}
            />
          )}
          {!kept && (
            <div className="ms-cell">
              <span>Recordings</span>
              <div role="group" aria-label="Recordings">
                {SAMPLES.map((s) => (
                  <button
                    key={s.slug}
                    type="button"
                    aria-pressed={sample === s.slug}
                    onClick={() => openSample(s.slug)}
                  >
                    {s.label}
                  </button>
                ))}
                {sample === "shoti" && (
                  <Link href="/motion/shoti">Watch it with sound</Link>
                )}
              </div>
            </div>
          )}
          {GROUPS.map(([group, by]) => {
            const mine = sheet.scenes
              .map((s, i) => [s, i] as const)
              .filter(([s]) => s.by === by);
            return (
              mine.length > 0 && (
                <div className="ms-cell ms-scenes" key={group}>
                  <span>{group}</span>
                  <div role="group" aria-label={group}>
                    {mine.map(([s, i]) => (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={i === index}
                        onClick={() => pickScene(i)}
                      >
                        {nameOf(s)}
                      </button>
                    ))}
                  </div>
                </div>
              )
            );
          })}
          {sheet.seen && (
            <div className="ms-cell ms-seen">
              <span>What I looked at</span>
              <p>{seenSays(sheet.seen)}</p>
            </div>
          )}
        </section>

        <div className="ms-desk" ref={desk}>
          <div className="ms-view" ref={view}>
            <Hung
              ref={hung}
              top={
                <Acting
                  ref={acting}
                  move={move}
                  original={recorded}
                  id={selected.id}
                  label={`The flour sack acting out “${selected.name}” with its timing and easing`}
                  away={!!held}
                />
              }
            >
              {yours ? (
                <Yours
                  ref={stage}
                  html={other}
                  selector={mine.selector}
                  narrow={mine.narrow}
                  borrowed={borrowed}
                  ratio={scene.width / scene.height}
                  label={`“${selected.name}” on another page`}
                  onSizes={resize}
                  onPick={
                    mine.layout === "own"
                      ? (selector) => {
                          setMine((v) => ({ ...v, selector }));
                          setTimeout(() => play(false), 60);
                        }
                      : undefined
                  }
                />
              ) : (
                <Stage
                  ref={stage}
                  scene={scene}
                  edits={edits}
                  selected={selected}
                  trails={trails}
                  label={`${host}, rebuilt from the recording`}
                />
              )}
            </Hung>
            <div className="ms-controls">
              <button
                type="button"
                className="ms-play ms-cranked"
                data-turning={playing || undefined}
                style={{ "--turn": `${1 / speed}s` } as React.CSSProperties}
                onClick={() => (playing ? stop() : play())}
              >
                <i aria-hidden="true" />
                <span>{playing ? "Stop" : "Play"}</span>
              </button>
              <output
                ref={clock}
                aria-label={scene.by === "scroll" ? "Scrolled to" : "Time"}
              >
                {say(scene, 0)}
              </output>
              <div role="group" aria-label="Speed">
                {SPEEDS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={speed === v}
                    onClick={() => setSpeed(v)}
                  >
                    {v === 1 ? "1×" : v === 0.5 ? "½×" : "¼×"}
                  </button>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  className="ms-tick"
                  checked={trails && !yours}
                  disabled={yours}
                  onChange={(e) => setTrails(e.target.checked)}
                />{" "}
                Trail
              </label>
            </div>
            <div className="ms-where" role="group" aria-label="On which page">
              <button
                type="button"
                aria-pressed={!yours}
                onClick={() => swap(false)}
              >
                As recorded
              </button>
              <button
                type="button"
                aria-pressed={yours}
                onClick={() => swap(true)}
              >
                On something of yours
              </button>
            </div>
            <div className="ms-panel" data-open={open || undefined}>
              <button
                type="button"
                className="ms-toggle"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
              >
                <b>{selected.name}</b>
                <span className="ms-ink">{open ? "Close" : "Edit"}</span>
              </button>
              <Inspector
                key={selected.id}
                motion={selected}
                original={scene.motions[at]}
                all={motions}
                scene={scene}
                nth={
                  lanes[laneAt].length > 1
                    ? [lanes[laneAt].indexOf(at) + 1, lanes[laneAt].length]
                    : undefined
                }
                onEdit={(e) => edit(selected.id, e)}
                onReset={() => reset(selected.id)}
                yours={
                  yours
                    ? {
                        borrowed,
                        mine,
                        chain: chain.length,
                        just,
                        inline: sizes.some((s) => s.inline),
                        found: sizes.length,
                        onMine: (v) => setMine((m) => ({ ...m, ...v })),
                        onWish: (v) => setWish((w) => ({ ...w, ...v })),
                        onJust: setJust,
                        onPlay: () => play(false),
                      }
                    : undefined
                }
              />
            </div>
          </div>

          <section className="ms-sheet" aria-label="Exposure sheet">
            <div className="ms-heads">
              <div className="ms-roll" ref={roll} aria-hidden="true" />
              <div className="ms-gutter">
                {scene.by === "scroll" ? "Px down" : "Frame"}
              </div>
              <div className="ms-heads-clip">
                <div
                  ref={heads}
                  role="listbox"
                  aria-label="Motions"
                  aria-orientation="horizontal"
                  tabIndex={0}
                  aria-activedescendant={`ms-h-${laneAt}`}
                  onKeyDown={(e) => {
                    const d =
                      e.key === "ArrowRight"
                        ? 1
                        : e.key === "ArrowLeft"
                          ? -1
                          : 0;
                    if (d) {
                      e.preventDefault();
                      step(d);
                    }
                  }}
                >
                  {lanes.map((lane, i) => {
                    const m = motions[lane[0]];
                    return (
                      <div
                        key={m.id}
                        id={`ms-h-${i}`}
                        role="option"
                        aria-selected={i === laneAt}
                        data-edited={
                          lane.some((n) => edits[motions[n].id]) || undefined
                        }
                        style={{ width: colW }}
                        onClick={() => i !== laneAt && setSelected(m.id)}
                        title={m.name}
                      >
                        <span>{m.name.replace(/\//g, "/\u200b")}</span>
                        {m.members.length > 1 && (
                          <small>×{m.members.length}</small>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div
              className="ms-body-wrap"
              ref={body}
              style={{ height: rows * row }}
            >
              <div
                className="ms-gutter ms-frames"
                aria-hidden="true"
                onPointerDown={(e) => e.pointerType === "mouse" && pickUp(e, 0)}
                onClick={(e) =>
                  (e.nativeEvent as PointerEvent).pointerType !== "mouse" &&
                  put(e.clientY)
                }
                {...carry}
              >
                {Array.from({ length: rows }, (_, f) => (
                  <i key={f} data-second={f % FPS === 0 || undefined}>
                    {rowName(scene, f)}
                  </i>
                ))}
                <Drawings move={move} rows={rows} row={row} />
              </div>
              <div
                className="ms-scroll"
                ref={scroller}
                onScroll={(e) => {
                  const x = -e.currentTarget.scrollLeft;
                  if (heads.current)
                    heads.current.style.transform = `translateX(${x}px)`;
                  if (rail.current)
                    rail.current.style.transform = `translateX(${x}px)`;
                }}
              >
                <div
                  className="ms-cols"
                  style={{ width: Math.max(1, lanes.length) * colW }}
                >
                  {lanes.map((lane, i) => (
                    <div
                      key={lane[0]}
                      className="ms-lane"
                      data-selected={i === laneAt || undefined}
                      style={{ width: colW, height: rows * row }}
                      onPointerDown={(e) => {
                        // picks the move nearest to the finger
                        const f =
                            (e.clientY -
                              e.currentTarget.getBoundingClientRect().top) /
                            (FPS * row),
                          far = (n: number) =>
                            Math.max(
                              motions[n].start - f,
                              f - motions[n].start - motions[n].dur,
                              0,
                            );
                        setSelected(
                          motions[
                            lane.reduce((b, n) => (far(n) < far(b) ? n : b))
                          ].id,
                        );
                      }}
                    >
                      {lane.map((n, k) => (
                        <Column
                          key={motions[n].id}
                          motion={motions[n]}
                          original={scene.motions[n]}
                          layer={scene.layers.find(
                            (l) => l.id === motions[n].members[0].layer,
                          )}
                          width={colW}
                          row={row}
                          rows={rows}
                          selected={n === at}
                          later={k > 0}
                          until={
                            k < lane.length - 1
                              ? motions[lane[k + 1]].start
                              : undefined
                          }
                          say={sayHere}
                          onSelect={() => setSelected(motions[n].id)}
                          onEdit={(e) => edit(motions[n].id, e)}
                          onHold={hold}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              {held && (
                <div className="ms-hands" aria-hidden="true">
                  <Hand
                    key={held.key}
                    hold={held.which}
                    side={laneAt > lanes.length / 2 ? -1 : 1}
                    done={!!held.done}
                    onGone={() =>
                      setHeld((h) => (h?.key === held.key ? null : h))
                    }
                    x={
                      (laneAt + 0.5) * colW -
                      (scroller.current?.scrollLeft ?? 0)
                    }
                    y={
                      (selected.start +
                        (held.which === "end" ? selected.dur : 0)) *
                      FPS *
                      row
                    }
                  />
                </div>
              )}
              <div className="ms-line" ref={line} aria-hidden="true">
                <i
                  className="ms-pencil"
                  ref={pencil}
                  onPointerDown={(e) =>
                    pickUp(
                      e,
                      e.clientY - line.current!.getBoundingClientRect().top,
                    )
                  }
                  {...carry}
                />
                <div className="ms-line-clip">
                  <div ref={rail}>
                    <div ref={marks}>
                      {lanes.map((l) => (
                        <b key={l[0]} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <section className="ms-notes" aria-labelledby="ms-reading">
          <h2 id="ms-reading">How to read this</h2>
          <Legend />
          <div>
            <p>
              <b>The rows</b> Each row is one frame, 24 to the second, and each
              column is one thing on the page that moves. Animators used to plan
              their films on paper like this. They called it an exposure sheet.
              Scroll down it and the page moves along with you.
            </p>
            <p>
              <b>The dots</b> A dot on the left hasn’t started yet, and one on
              the right has arrived. If there’s a big gap between two dots, that
              part was moving fast. Where they bunch up, it was slowing down.
              You can drag a column to start it earlier or later, or pull on one
              end to change how long it takes.
            </p>
            <p>
              <b>Where the numbers come from</b> I open the page in a browser
              where I control the clock, move time forward a tiny step at a
              time, and measure where everything is. Then I creep down the page
              to see what follows the scroll. To check myself I take the code
              from a test page, run only that, and record it again. Both have to
              move the same, give or take a pixel. I hover over a few things and
              click on a couple, too. Video doesn’t work, and I don’t drag
              anything. The window is 1,440 px wide, so I never see what only
              happens on a phone.
            </p>
            <p>
              <b>The easings</b> If a name like power3.out doesn’t tell you
              much, <Link href="/motion/easings">he acts them all out</Link> on
              a page of their own, with the code for GSAP and for CSS.
            </p>
          </div>
        </section>
      </main>
      <footer className="ms-foot">
        <Goodbye />
        {kept ? (
          <Link href="/motion">Record a page yourself</Link>
        ) : (
          <button type="button" onClick={() => opening.current?.replay()}>
            Watch the film again
          </button>
        )}
        <Link href="/motion/easings">Every easing, acted out</Link>
        <a href="https://www.iliagoginashvili.com">Back to my portfolio</a>
      </footer>
      <FlourWipe ref={flourAll} className="ms-flour-all" />
    </>
  );
}
