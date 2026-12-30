import type { Step, Why } from "../src/lib/motion/steps";
import type { Sheet } from "../src/lib/motion/types";

export class Failed extends Error {
  why: Why;
}
export function recordLink(
  link: string,
  options: {
    onStep: (step: Step, progress: number) => void;
    /** a small JPEG of the page, scrolled to y */
    onShot: (jpeg: Buffer, y: number) => void;
    onFile: (name: string, bytes: Buffer) => void | Promise<void>;
    signal?: AbortSignal;
    budget?: number;
    limit?: number;
  },
): Promise<Sheet>;
