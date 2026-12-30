import type { Sheet } from "./types";

type Line = {
  message?: string;
  progress?: number;
  file?: string;
  data?: string;
  sheet?: Sheet;
  error?: string;
};

/** Object URLs of the recording that's on the page now */
let shown: string[] = [];

/** Something the visitor should read, as it is. */
export class Refusal extends Error {}

/** Sends a link to the recorder and follows it until the sheet is ready. */
export async function recordPage(
  url: string,
  {
    signal,
    onProgress,
  }: {
    signal: AbortSignal;
    onProgress: (message: string, progress: number) => void;
  },
): Promise<{ sheet: Sheet; settle: () => void }> {
  const r = await fetch("/api/motion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url }),
    signal,
  });
  if (!r.ok || !r.body) {
    const why = (await r.json().catch(() => ({}))) as Line;
    throw new Refusal(why.error ?? "The recorder didn’t accept that link.");
  }
  const files = new Map<string, string>();
  const drop = () => files.forEach((u) => URL.revokeObjectURL(u));
  try {
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop()!;
      for (const l of lines) {
        const line = JSON.parse(l, (_, v) =>
          typeof v === "string" && v.startsWith("file:")
            ? (files.get(v.slice(5)) ?? v)
            : v,
        ) as Line;
        if (line.error) throw new Refusal(line.error);
        if (line.file && line.data) {
          const bytes = Uint8Array.from(atob(line.data), (c) =>
            c.charCodeAt(0),
          );
          files.set(
            line.file,
            URL.createObjectURL(new Blob([bytes], { type: "image/webp" })),
          );
        }
        if (line.message) onProgress(line.message, line.progress ?? 0.05);
        if (line.sheet)
          return {
            sheet: line.sheet,
            // the last recording's pictures can go once this one is up
            settle: () => {
              shown.forEach((u) => URL.revokeObjectURL(u));
              shown = [...files.values()];
            },
          };
      }
    }
    throw new Refusal("The recorder stopped halfway. Try that link once more.");
  } catch (e) {
    drop();
    throw e;
  }
}
