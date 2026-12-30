import { bounce, pipe, rope } from "./air";
import { band } from "./band";
import { cart } from "./cart";
import { expo } from "./expo";
import { belt, onFoot } from "./foot";
import type { Mode } from "./stage";
import type { Build } from "./tools";

export type Family = {
  id: string;
  build: Build;
  /** how much room it needs above the ground */
  height: "low" | "high";
  /** none has one way of going, power has four strengths */
  modes: boolean;
  levels?: boolean;
  /** on a desk: the size of the word, the gap after it and where the run may end */
  type?: number;
  gap?: number;
  xr?: number;
};
export const FAMILIES: Family[] = [
  { id: "none", build: belt, height: "low", modes: false },
  { id: "sine", build: rope, height: "high", modes: true },
  { id: "power", build: cart, height: "low", modes: true, levels: true },
  { id: "expo", build: expo, height: "low", modes: true },
  { id: "circ", build: pipe, height: "high", modes: true },
  { id: "back", build: onFoot, height: "low", modes: true },
  { id: "bounce", build: bounce, height: "high", modes: true },
  // elastic goes a third past the end, so its word is set smaller to leave the room
  {
    id: "elastic",
    build: band,
    height: "low",
    modes: true,
    type: 150,
    gap: 100,
    xr: 1500,
  },
];
export const MODES: Mode[] = ["in", "out", "inOut"];

export const nameOf = (family: string, mode: Mode, level = 2) =>
  family === "none"
    ? "none"
    : `${family}${family === "power" ? level : ""}.${mode}`;

/** Takes a name like power3.out apart. Nothing if no strip has it. */
export function parseName(
  name: string,
): { family: string; mode: Mode; level: number } | null {
  if (name === "none") return { family: "none", mode: "out", level: 2 };
  const m = name.match(/^([a-z]+)([1-4])?\.(in|out|inOut)$/);
  if (!m || !FAMILIES.some((f) => f.id === m[1] && f.modes)) return null;
  if ((m[1] === "power") !== !!m[2]) return null;
  return { family: m[1], mode: m[3] as Mode, level: +(m[2] ?? 2) };
}

export { onFoot };
