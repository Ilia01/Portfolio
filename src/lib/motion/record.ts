import { hang } from "./pack";
import type { Step, Why } from "./steps";
import type { Sheet } from "./types";

type Line = {
  step?: Step;
  progress?: number;
  shot?: string;
  y?: number;
  file?: string;
  data?: string;
  sheet?: Sheet;
  why?: Why;
  id?: string;
};
/** Lets go of the pictures of the recording that's on the page now */
let last = () => {};

export class Failed extends Error {
  constructor(readonly why: Why) {
    super(why);
  }
}
const bytes = (b64: string) =>
  Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export type Recorded = {
  sheet: Sheet;
  /** what its link ends in, once it's been kept */
  id: Promise<string | undefined>;
  settle: () => void;
};

/** Sends a link to the recorder and follows it until the sheet is ready. */
export async function recordPage(
  url: string,
  {
    signal,
    onStep,
    onShot,
  }: {
    signal: AbortSignal;
    onStep: (step: Step, progress: number) => void;
    onShot: (image: ImageBitmap, y: number) => void;
  },
): Promise<Recorded> {
  let r: Response;
  try {
    r = await fetch("/api/motion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new Failed("offline");
  }
  if (!r.ok || !r.body) {
    const { why } = (await r.json().catch(() => ({}))) as Line;
    throw new Failed(why ?? "broke");
  }
  const files = new Map<string, Uint8Array<ArrayBuffer>>(),
    lines = read(r.body);
  for (;;) {
    let line: Line | undefined;
    try {
      line = (await lines.next()).value;
    } catch (e) {
      if (signal.aborted) throw e;
      throw new Failed("offline");
    }
    if (!line) throw new Failed("broke");
    if (line.why) throw new Failed(line.why);
    if (line.step) onStep(line.step, line.progress ?? 0.05);
    if (line.shot)
      createImageBitmap(
        new Blob([bytes(line.shot)], { type: "image/jpeg" }),
      ).then(
        (image) => onShot(image, line.y ?? 0),
        () => {},
      );
    if (line.file && line.data) files.set(line.file, bytes(line.data));
    if (line.sheet) {
      if (!line.sheet.scenes.length) throw new Failed("still");
      const { sheet, drop } = hang(line.sheet, files);
      return {
        sheet,
        id: lines.next().then(
          (l) => l.value?.id,
          () => undefined,
        ),
        // the last recording's pictures can go once this one is up
        settle: () => {
          last();
          last = drop;
        },
      };
    }
  }
}

async function* read(body: ReadableStream<Uint8Array>): AsyncGenerator<Line> {
  const reader = body
    .pipeThrough(new TextDecoderStream() as TransformStream<Uint8Array, string>)
    .getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + value).split("\n");
    rest = lines.pop()!;
    for (const l of lines) yield JSON.parse(l) as Line;
  }
}
