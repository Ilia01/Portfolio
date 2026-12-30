import { NextResponse } from "next/server";
import { workerFetch, workerReady } from "@/lib/motion/worker";

export const runtime = "nodejs";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!workerReady())
    return NextResponse.json({ code: "off" }, { status: 503 });
  if (!/^[a-f0-9]{32}$/.test(id))
    return NextResponse.json({ error: "No such recording." }, { status: 404 });
  return workerFetch(`/jobs/${id}`);
}
