"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { easeFn } from "@/lib/motion/ease";
import { FAMILIES, MODES, nameOf } from "@/lib/sack/ease";
import { curveIn } from "@/lib/sack/ease/svg";
import { score } from "@/lib/sack/score";

const drawn = new Map<string, string>();
/** the curve as one brush stroke, in a box of 40 by 74 */
const curveOf = (name: string, fn?: (x: number) => number) => {
  let d = drawn.get(name);
  if (!d) {
    d = curveIn(fn ?? easeFn({ t: "named", n: name }), 40, {
      width: 4.6,
      seed: name.length + 3,
      steps: name.startsWith("elastic") || name.startsWith("bounce") ? 60 : 26,
    }).d;
    if (!fn) drawn.set(name, d);
  }
  return d;
};
const Little = ({ d }: { d: string }) => (
  <svg viewBox="0 0 40 74" aria-hidden="true">
    <path d={d} />
  </svg>
);

const ROWS = FAMILIES.filter((f) => f.modes).flatMap((f) =>
  f.levels
    ? [1, 2, 3, 4].map((l) => ({ label: `${f.id}${l}`, f: f.id, l }))
    : [{ label: f.id, f: f.id, l: 2 }],
);

/** Every easing on one sheet, picked by the shape of its curve. */
export function EasePick({
  label,
  value,
  fn,
  first,
  original,
  extra,
  onPick,
  children,
}: {
  label: string;
  /** the name of an easing, or whatever else it is at the moment */
  value: string;
  /** its curve, when the name isn't one of GSAP's */
  fn?: (x: number) => number;
  /** what was measured, when that has no name */
  first?: { label: string; pick: () => void };
  original?: string | null;
  extra?: { label: string; pick: () => void };
  onPick: (name: string) => void;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const d = useMemo(() => (fn ? curveOf("", fn) : curveOf(value)), [fn, value]);
  const shut = useCallback((back = true) => {
    setOpen(false);
    if (back) button.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const el = list.current,
      b = button.current;
    if (!open || !el || !b) return;
    const put = () => {
      const r = b.getBoundingClientRect(),
        w = el.offsetWidth,
        h = el.scrollHeight + 4,
        below = window.innerHeight - r.bottom - 12,
        above = r.top - 12,
        up = below < Math.min(h, 380) && above > below;
      el.style.maxHeight = `${Math.max(180, up ? above : below) - 4}px`;
      el.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left))}px`;
      el.style.top = up ? "auto" : `${r.bottom + 7}px`;
      el.style.bottom = up ? `${window.innerHeight - r.top + 7}px` : "auto";
      return r;
    };
    put();
    const now = el.querySelector<HTMLElement>('[aria-checked="true"]');
    (now ?? el.querySelector<HTMLElement>("button"))?.focus({
      preventScroll: true,
    });
    now?.scrollIntoView({ block: "nearest" });
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!el.contains(t) && !b.contains(t)) shut(false);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("resize", put);
    window.addEventListener("scroll", put, { passive: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("resize", put);
      window.removeEventListener("scroll", put, true);
    };
  }, [open, shut]);
  useEffect(() => {
    if (open) score.hit("paper", 0.35, 0.3);
  }, [open]);

  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      return shut();
    }
    const all = [
        ...list.current!.querySelectorAll<HTMLButtonElement>("button"),
      ],
      at = all.indexOf(document.activeElement as HTMLButtonElement),
      top = all.length - ROWS.length * 3,
      by =
        e.key === "ArrowRight"
          ? 1
          : e.key === "ArrowLeft"
            ? -1
            : e.key === "ArrowDown"
              ? at < top
                ? 1
                : 3
              : e.key === "ArrowUp"
                ? at < top + 3
                  ? at < top
                    ? -1
                    : top - 1 - at
                  : -3
                : 0;
    if (!by) return;
    e.preventDefault();
    all[Math.max(0, Math.min(all.length - 1, at + by))]?.focus();
  };
  const take = (pick: () => void) => () => {
    pick();
    score.hit("scribble", 0.4, 0.3);
    shut();
  };

  return (
    <div className="ms-field ms-ease">
      <span id={`${id}l`}>{label}</span>
      <button
        ref={button}
        type="button"
        id={`${id}b`}
        className="ms-pick"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${id}l ${id}b`}
        onClick={() => setOpen(!open)}
      >
        <Little d={d} />
        <span>{value}</span>
      </button>
      {children}
      {open &&
        createPortal(
          <div
            ref={list}
            className="ms-curves"
            role="dialog"
            aria-label={`${label}: pick a curve`}
            onKeyDown={keys}
          >
            {first && (
              <button
                type="button"
                className="ms-ink"
                onClick={take(first.pick)}
              >
                {first.label}
              </button>
            )}
            {extra && (
              <button
                type="button"
                className="ms-ink"
                onClick={take(extra.pick)}
              >
                {extra.label}
              </button>
            )}
            <button
              type="button"
              className="ms-ink"
              onClick={take(() => onPick("none"))}
            >
              none
            </button>
            <table role="radiogroup" aria-label="Easings">
              <thead>
                <tr>
                  <th />
                  {MODES.map((m) => (
                    <th key={m} scope="col">
                      {m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    {MODES.map((m) => {
                      const name = nameOf(r.f, m, r.l);
                      return (
                        <td key={m}>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={name === value}
                            aria-label={
                              name === original ? `${name}, as recorded` : name
                            }
                            title={name}
                            tabIndex={-1}
                            onClick={take(() => onPick(name))}
                          >
                            <Little d={curveOf(name)} />
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
          document.querySelector(".ms") ?? document.body,
        )}
    </div>
  );
}
