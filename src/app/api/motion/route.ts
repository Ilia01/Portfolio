import { NextResponse } from "next/server";
import { recordLink, Told } from "../../../../motion-worker/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const AT_ONCE = 2;
const PER_HOUR = 12;
const HOUR = 3_600_000;
let running = 0;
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

const no = (status: number, error: string) =>
  NextResponse.json({ error }, { status });

/**
 * Records a link and answers one JSON object per line while it works:
 * {message, progress}, then {file, data} for each picture, then {sheet} or {error}.
 */
export async function POST(request: Request) {
  const from = request.headers.get("origin");
  if (!from || new URL(from).host !== request.headers.get("host"))
    return no(403, "Links can only be recorded from the page itself.");
  let url: unknown;
  try {
    url = ((await request.json()) as { url?: unknown }).url;
  } catch {}
  if (typeof url !== "string" || url.length > 2000)
    return no(
      400,
      "That doesn’t look like a link. It should be something like example.com.",
    );
  if (running >= AT_ONCE)
    return no(
      503,
      "Two people are recording already. Try again in half a minute.",
    );
  const who =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (tooMany(who))
    return no(
      429,
      "You’ve recorded a lot in the last hour. Give it a while and come back.",
    );

  const link = url;
  const gone = new AbortController();
  request.signal.addEventListener("abort", () => gone.abort());
  const text = new TextEncoder();
  running++;
  const body = new ReadableStream<Uint8Array>({
    async start(out) {
      const say = (line: object) => {
        if (!gone.signal.aborted)
          out.enqueue(text.encode(JSON.stringify(line) + "\n"));
      };
      try {
        const sheet = await recordLink(link, {
          signal: gone.signal,
          onProgress: (message, progress) => say({ message, progress }),
          onFile: (file, bytes) =>
            say({ file, data: bytes.toString("base64") }),
        });
        say({ sheet });
      } catch (e) {
        say({
          error:
            e instanceof Told
              ? e.message
              : "Something broke on my side. It might work on a second go.",
        });
      } finally {
        running--;
        if (!gone.signal.aborted) out.close();
      }
    },
    cancel: () => gone.abort(),
  });
  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
    },
  });
}
