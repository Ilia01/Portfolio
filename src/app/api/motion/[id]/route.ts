import { take } from "@/lib/motion/shelf";

export const runtime = "nodejs";

/** A kept recording, packed. */
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const all = await take((await params).id);
  if (!all) return new Response(null, { status: 404 });
  return new Response(all, {
    headers: {
      "content-type": "application/octet-stream",
      // it never changes, but it does go away
      "cache-control": "public, max-age=3600, s-maxage=86400",
      "x-robots-tag": "noindex",
    },
  });
}
