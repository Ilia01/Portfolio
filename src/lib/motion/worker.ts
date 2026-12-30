import { NextResponse } from "next/server";

export const workerReady = () =>
  Boolean(process.env.MOTION_WORKER_URL && process.env.MOTION_WORKER_TOKEN);

export async function workerFetch(path: string, init: RequestInit = {}) {
  try {
    const r = await fetch(new URL(path, process.env.MOTION_WORKER_URL), {
      ...init,
      headers: {
        authorization: `Bearer ${process.env.MOTION_WORKER_TOKEN}`,
        "content-type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    return new NextResponse(r.body, {
      status: r.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return NextResponse.json(
      { error: "The recorder isn't answering. Try again in a minute." },
      { status: 502 },
    );
  }
}
