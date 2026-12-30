import { after } from "next/server";
import { pack } from "@/lib/motion/pack";
import { keep, sweep } from "@/lib/motion/shelf";
import type { Step, Why } from "@/lib/motion/steps";
import { Failed, recordLink } from "../../../../motion-worker/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// a recording takes up to a minute, and there can be a line
export const maxDuration = 300;

const LINE = 3;
const PER_HOUR = 12;
const HOUR = 3_600_000;
const seen = new Map<string, number[]>();

/** Counts per running copy of the function, so it only holds back someone who keeps going. */
function tooMany(who: string) {
  const now = Date.now();
  for (const [k, times] of seen)
    if (!times.some((t) => now - t < HOUR)) seen.delete(k);
  const recent = (seen.get(who) ?? []).filter((t) => now - t < HOUR);
  if (recent.length >= PER_HOUR) return true;
  seen.set(who, [...recent, now]);
  return false;
}

/** One recording at a time: two on the same processor both run out of time. */
type Waiting = { go: () => void; move: (place: number) => void };
let busy = false;
const line: Waiting[] = [];
const shuffle = () => line.forEach((w, i) => w.move(i + 1));
function next() {
  const w = line.shift();
  if (!w) {
    busy = false;
    return;
  }
  shuffle();
  w.go();
}
/** Resolves when it's their turn, false if they left first. */
function turn(signal: AbortSignal, move: (place: number) => void) {
  if (!busy) {
    busy = true;
    return Promise.resolve(true);
  }
  return new Promise<boolean>((done) => {
    const w: Waiting = { go: () => done(true), move };
    line.push(w);
    move(line.length);
    signal.addEventListener("abort", () => {
      const i = line.indexOf(w);
      if (i < 0) return;
      line.splice(i, 1);
      shuffle();
      done(false);
    });
  });
}

const no = (status: number, why: Why) => Response.json({ why }, { status });

/**
 * Records a link and answers one JSON object per line while it works: {step, progress}, {shot, y} for a small
 * picture of the page, {file, data} for each picture of the sheet, then {sheet} or {why}. {id} comes last, once the
 * recording is kept and has a link.
 */
export async function POST(request: Request) {
  const from = request.headers.get("origin");
  if (!from || new URL(from).host !== request.headers.get("host"))
    return no(403, "broke");
  let url: unknown;
  try {
    url = ((await request.json()) as { url?: unknown }).url;
  } catch {}
  if (typeof url !== "string" || url.length > 2000) return no(400, "link");
  if (line.length >= LINE) return no(503, "busy");
  const who =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (tooMany(who)) return no(429, "many");

  const link = url,
    gone = new AbortController();
  request.signal.addEventListener("abort", () => gone.abort());
  const text = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(out) {
      const say = (l: object) => {
        if (!gone.signal.aborted)
          out.enqueue(text.encode(JSON.stringify(l) + "\n"));
      };
      const step = (step: Step, progress: number) => say({ step, progress });
      const mine = await turn(gone.signal, (place) =>
        step({ at: "line", place }, 0.01),
      );
      if (!mine) return;
      const files = new Map<string, Uint8Array>();
      let sheet;
      try {
        sheet = await recordLink(link, {
          signal: gone.signal,
          onStep: step,
          onShot: (jpeg, y) => say({ shot: jpeg.toString("base64"), y }),
          onFile: (file, bytes) => {
            files.set(file, bytes);
            say({ file, data: bytes.toString("base64") });
          },
        });
        say({ sheet });
      } catch (e) {
        say({ why: e instanceof Failed ? e.why : "broke" });
      } finally {
        next();
      }
      try {
        if (sheet?.scenes.length && !gone.signal.aborted)
          say({ id: await keep(sheet.url, pack(sheet, files)) });
      } catch (e) {
        console.error("not kept:", (e as Error).message);
      }
      if (!gone.signal.aborted) out.close();
    },
    cancel: () => gone.abort(),
  });
  after(() => sweep().catch((e) => console.error("sweep:", e.message)));
  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
    },
  });
}
