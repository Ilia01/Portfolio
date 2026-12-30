"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { score } from "@/lib/sack/score";
import { drawn } from "./drawn";

type Page = { label: string; code: string };

/** Code on a pad of paper. Copying tears the top page off, and the same code is on the next one. */
export function Pad({
  pages,
  which,
  tall,
  children,
}: {
  pages: Page[];
  /** the page on top */
  which: number;
  tall?: boolean;
  /** the buttons along the top */
  children: ReactNode;
}) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const [live, setLive] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    setLive(true);
    return () => clearTimeout(timer.current);
  }, []);

  const tear = () => {
    const el = box.current,
      text = el?.querySelector<HTMLElement>("pre:not([hidden])");
    if (
      !el ||
      !text ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const off = document.createElement("div"),
      words = text.cloneNode(true) as HTMLElement;
    off.className = "ms-page-of ms-loose";
    off.setAttribute("aria-hidden", "true");
    off.style.top = `${text.offsetTop - 5}px`;
    words.removeAttribute("tabindex");
    off.append(words);
    el.append(off);
    words.scrollTop = text.scrollTop;
    // pulled at one corner until it gives, then it drops
    off.animate(
      [
        { transform: "none", transformOrigin: "0 0", easing: "ease-in" },
        {
          transform: "rotate(2.5deg) translateY(3px)",
          transformOrigin: "0 0",
          offset: 0.18,
          easing: "cubic-bezier(.3,.2,.6,1)",
        },
        {
          transform: "rotate(9deg) translate(26px, 34px)",
          transformOrigin: "0 0",
          offset: 0.42,
          easing: "cubic-bezier(.5,0,.9,.6)",
        },
        {
          transform: "rotate(-7deg) translate(90px, 105vh)",
          transformOrigin: "0 0",
        },
      ],
      drawn(780),
    ).onfinish = () => off.remove();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pages[which].code);
      setCopied("yes");
      score.hit("paper", 0.8, 0.4);
      tear();
    } catch {
      setCopied("no");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(""), 1800);
  };

  return (
    <div className="ms-code" ref={box} data-tall={tall || undefined}>
      <div className="ms-page-of under" aria-hidden="true" />
      <div className="ms-page-of" aria-hidden="true" />
      <div className="ms-code-bar">
        {children}
        <button type="button" className="ms-copy ms-tear" onClick={copy}>
          {copied === "yes"
            ? "Copied"
            : copied === "no"
              ? "Couldn’t copy, select it below"
              : "Copy code"}
        </button>
      </div>
      {/* every page is there from the start, so the code can be read without scripts */}
      {pages.map((p, i) => (
        <pre
          key={p.label}
          tabIndex={0}
          aria-label={p.label}
          hidden={live && i !== which}
        >
          <code>{p.code}</code>
        </pre>
      ))}
      <span className="ms-sr" role="status">
        {copied === "yes" ? "Code copied" : ""}
      </span>
    </div>
  );
}
