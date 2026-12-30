import type { Sheet } from "../src/lib/motion/types";

export class Told extends Error {}
export function recordLink(
  link: string,
  options: {
    onProgress: (message: string, progress: number) => void;
    onFile: (name: string, bytes: Buffer) => void | Promise<void>;
    signal?: AbortSignal;
    budget?: number;
    limit?: number;
  },
): Promise<Sheet>;
