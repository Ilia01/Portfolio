import { EASE_NAMES } from "./ease";
import type { Ease, Edit, Edits } from "./types";

/** What someone changed, kept in the part of the link after #. It's typed by strangers, so nothing is taken on trust. */

export type View = { edits: Edits; scene: number; motion?: string };

const url64 = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const text = (s: string) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    ),
  );

export function toHash({ edits, scene, motion }: View) {
  const e = Object.entries(edits).filter(([, v]) => Object.keys(v).length);
  if (!e.length && !scene) return "";
  return `#${url64(JSON.stringify([scene, motion ?? 0, e]))}`;
}

const num = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && v >= lo && v <= hi;
function isEase(v: unknown): v is Ease {
  const e = v as Ease | undefined;
  switch (e?.t) {
    case "named":
      return EASE_NAMES.includes(e.n);
    case "bezier":
      return (
        Array.isArray(e.p) &&
        e.p.length === 4 &&
        e.p.every((n, i) => (i % 2 ? num(n, -5, 5) : num(n, 0, 1)))
      );
    case "back":
      return ["in", "out", "inOut"].includes(e.m) && num(e.s, 0, 20);
    case "elastic":
      return num(e.a, 0, 20) && num(e.p, 0.01, 20);
    case "spring":
      return (
        num(e.w, 0.1, 500) &&
        num(e.z, 0.001, 20) &&
        (e.v === undefined || num(e.v, -500, 500))
      );
  }
  return false;
}
function toEdit(v: unknown): Edit {
  const e = (v ?? {}) as Edit,
    out: Edit = {};
  if (num(e.start, 0, 60)) out.start = e.start;
  if (num(e.dur, 0.04, 60)) out.dur = e.dur;
  if (num(e.step, 0, 20)) out.step = e.step;
  if (isEase(e.ease)) out.ease = e.ease;
  return out;
}

export function fromHash(hash: string): View | undefined {
  try {
    const [scene, motion, list] = JSON.parse(text(hash.replace(/^#/, "")));
    return {
      scene: Number.isInteger(scene) && scene > 0 ? scene : 0,
      motion: typeof motion === "string" ? motion : undefined,
      edits: Object.fromEntries(
        (list as [string, unknown][])
          .slice(0, 500)
          .filter(([id]) => typeof id === "string")
          .map(([id, e]) => [id, toEdit(e)]),
      ),
    };
  } catch {
    return undefined;
  }
}
