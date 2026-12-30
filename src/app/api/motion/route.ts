import { NextResponse } from "next/server";
import { workerFetch, workerReady } from "@/lib/motion/worker";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!workerReady())
    return NextResponse.json({ code: "off" }, { status: 503 });
  let url: unknown;
  try {
    url = ((await request.json()) as { url?: unknown }).url;
  } catch {
    url = undefined;
  }
  if (typeof url !== "string" || url.length > 2000)
    return NextResponse.json(
      {
        error:
          "That doesn’t look like a link. It should be something like example.com.",
      },
      { status: 400 },
    );
  const visitor =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  return workerFetch("/jobs", {
    method: "POST",
    body: JSON.stringify({ url, visitor }),
  });
}
