"use client";

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type Ref,
} from "react";
import { archivo } from "@/app/motion/type";
import type { Borrowed, Size } from "@/lib/motion/borrow";
import { find, selectorOf } from "@/lib/motion/mine";
import { styleAt, tracksFor, valuesAt } from "@/lib/motion/play";
import type { StageHandle } from "./stage";

const NO_EDITS = {};

/** The font of this site, for a page that can't see its styles. */
const fonts = () => {
  const out: string[] = [],
    name = archivo.style.fontFamily.split(",")[0].replace(/['"]/g, "");
  for (const s of document.styleSheets) {
    try {
      for (const r of s.cssRules)
        if (
          r instanceof CSSFontFaceRule &&
          r.style.getPropertyValue("font-family").replace(/['"]/g, "") === name
        )
          out.push(
            r.cssText
              .replace(/font-family:[^;]+/, "font-family:Text")
              .replace(
                /url\(["']?([^"')]+)["']?\)/g,
                (_, u) => `url("${new URL(u, s.href ?? location.href)}")`,
              ),
          );
    } catch {
      // somebody else's stylesheet, it isn't in there
    }
  }
  return out.join("\n");
};

/** Another page in the place of the recorded one, with the same move on some of its elements. */
export function Yours({
  ref,
  html,
  selector,
  narrow,
  borrowed,
  ratio,
  label,
  onSizes,
  onPick,
}: {
  ref: Ref<StageHandle>;
  html: string;
  selector: string;
  /** as wide as a phone */
  narrow: boolean;
  borrowed: Borrowed | undefined;
  ratio: number;
  label: string;
  onSizes: (s: Size[]) => void;
  /** set when something on it can be picked */
  onPick?: (selector: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const nodes = useRef<{ el: HTMLElement; own: string; style: string }[]>([]);
  const time = useRef(0);
  const tracks = useMemo(
    () => borrowed && tracksFor(borrowed.scene, NO_EDITS),
    [borrowed],
  );
  const latest = useRef({ selector, onSizes, onPick });
  latest.current = { selector, onSizes, onPick };

  const paint = (t: number) => {
    time.current = t;
    nodes.current.forEach(({ el, own, style }, i) => {
      const l = borrowed?.scene.layers[i];
      el.style.cssText = style;
      if (!l || !tracks) return;
      const s = styleAt(l, valuesAt(l, tracks, t - borrowed.from));
      el.style.transform = own ? `${s.transform} ${own}` : s.transform;
      if (l.pivot?.css) el.style.transformOrigin = l.pivot.css;
      if (l.end.opacity !== undefined) el.style.opacity = s.opacity;
      if (s.filter) el.style.filter = s.filter;
      if (s.shape) el.style.clipPath = s.shape;
    });
  };
  useImperativeHandle(ref, () => ({ seek: paint }));
  useLayoutEffect(() => paint(time.current));

  const measure = useRef(() => {});
  measure.current = () => {
    const d = frame.current?.contentDocument;
    if (!d?.body) return;
    nodes.current.forEach(({ el, style }) => (el.style.cssText = style));
    nodes.current = find(d, latest.current.selector).map((el) => {
      const own = getComputedStyle(el).transform;
      return {
        el,
        own: own === "none" ? "" : own,
        style: el.style.cssText,
      };
    });
    const { innerWidth, innerHeight } = d.defaultView!;
    latest.current.onSizes(
      nodes.current.map(({ el }) => {
        const r = el.getBoundingClientRect();
        return {
          w: Math.round(r.width),
          h: Math.round(r.height),
          out: {
            above: r.bottom,
            below: innerHeight - r.top,
            left: r.right,
            right: innerWidth - r.left,
          },
          ...(getComputedStyle(el).display === "inline" && { inline: true }),
        };
      }),
    );
    paint(time.current);
  };
  // a new selector, or the page got wider
  useEffect(() => measure.current(), [selector, narrow]);

  useLayoutEffect(() => {
    const el = box.current!,
      f = frame.current!;
    const fit = () => {
      const w = narrow ? 390 : 1024,
        h = narrow ? 700 : Math.round(1024 / ratio),
        k = Math.min(el.clientWidth / w, el.clientHeight / h);
      f.style.width = `${w}px`;
      f.style.height = `${h}px`;
      f.style.transform = `translateX(${(el.clientWidth - w * k) / 2}px) scale(${k})`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [narrow, ratio]);

  const ready = () => {
    const d = frame.current?.contentDocument;
    if (!d) return;
    const s = d.createElement("style");
    s.textContent = `${fonts()}
*,*::before,*::after{transition:none!important;animation:none!important}
[data-under-mouse]{outline:3px solid #cf2a1c!important;outline-offset:2px;cursor:pointer}`;
    d.head.append(s);
    const over = (e?: Element) => {
      d.querySelectorAll("[data-under-mouse]").forEach((o) =>
        o.removeAttribute("data-under-mouse"),
      );
      if (e && e !== d.body && e !== d.documentElement)
        find(d, selectorOf(e)).forEach((o) => (o.dataset.underMouse = ""));
    };
    let last: Element | undefined, hit: Element | undefined;
    d.addEventListener("mouseover", (e) => {
      if (latest.current.onPick) over(e.target as Element);
    });
    d.addEventListener("mouseout", () => over());
    d.addEventListener("submit", (e) => e.preventDefault(), true);
    d.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        const pick = latest.current.onPick,
          el = e.target as Element;
        if (!pick || el === d.body || el === d.documentElement) return;
        // the same thing again means whatever is around it
        const up = el === hit && last?.parentElement;
        last = up && up !== d.body ? up : el;
        hit = el;
        over();
        pick(selectorOf(last));
      },
      true,
    );
    measure.current();
    // pictures and fonts can still change how big things are
    d.fonts.ready.then(() => measure.current());
    for (const i of d.images)
      if (!i.complete)
        i.addEventListener("load", () => measure.current(), { once: true });
  };

  return (
    <div
      className="ms-stage ms-yours"
      ref={box}
      style={{ aspectRatio: String(ratio) }}
      data-narrow={narrow || undefined}
    >
      <iframe
        ref={frame}
        title={label}
        srcDoc={html}
        // it can be reached from here, and nothing in it runs
        sandbox="allow-same-origin"
        onLoad={ready}
      />
    </div>
  );
}
