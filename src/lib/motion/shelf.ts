import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";

/**
 * Where recordings are kept so their links work: a private S3 bucket (Backblaze B2), or a folder when it runs on my
 * machine. The bucket has a rule of its own that deletes files after 30 days.
 */

const DAYS = 30;
const MOST = 15e6;
const old = (at: Date) => Date.now() - at.getTime() > DAYS * 864e5;

const { MOTION_BUCKET, MOTION_BUCKET_KEY, MOTION_BUCKET_SECRET } = process.env;
const folder = process.env.VERCEL ? undefined : process.env.MOTION_SHELF;
/** MOTION_BUCKET is a full address, https://s3.<region>.backblazeb2.com/<bucket> */
const bucket =
  MOTION_BUCKET && MOTION_BUCKET_KEY && MOTION_BUCKET_SECRET
    ? new AwsClient({
        accessKeyId: MOTION_BUCKET_KEY,
        secretAccessKey: MOTION_BUCKET_SECRET,
        service: "s3",
        region: new URL(MOTION_BUCKET).hostname.split(".")[1] ?? "us-east-1",
      })
    : undefined;

/** Signed first and sent separately: B2 wants to know the size, and a signed Request goes out without one. */
async function ask(
  id: string,
  method: "GET" | "HEAD" | "PUT",
  body?: Uint8Array<ArrayBuffer>,
) {
  const { url, headers } = await bucket!.sign(`${MOTION_BUCKET}/${id}`, {
    method,
    headers: body && { "content-type": "application/octet-stream" },
  });
  const send = () =>
    fetch(url, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  const r = await send();
  // B2 answers 503 when it wants the same thing sent again
  return r.status >= 500 ? send() : r;
}
const file = (id: string) => path.join(folder!, id);

const refusal = async (r: Response) =>
  `the bucket said ${r.status} ${(await r.text()).match(/<Code>(.*?)</)?.[1] ?? ""}`;

/** gsap.com-Jx0c… The site is only there for whoever reads the link, the rest can't be guessed. */
const newId = (url: string) =>
  `${new URL(url).hostname
    .replace(/^www\./, "")
    .replace(/[^a-z0-9.-]/g, "")
    .slice(
      0,
      60,
    )}-${randomBytes(12).toString("base64url").replace(/[-_]/g, "0")}`;
const isId = (id: string) => /^[a-z0-9.-]{1,60}-[A-Za-z0-9]{16}$/.test(id);

/** Keeps a packed recording and answers with its id, or nothing when there's nowhere to keep it. */
export async function keep(url: string, bytes: Uint8Array<ArrayBuffer>) {
  if (!(bucket || folder) || bytes.length > MOST) return;
  const id = newId(url);
  if (bucket) {
    const r = await ask(id, "PUT", bytes);
    if (!r.ok) throw new Error(await refusal(r));
  } else {
    await mkdir(folder!, { recursive: true });
    await writeFile(file(id), bytes);
  }
  return id;
}

/** From the bucket, unless it isn't there or its time is up. */
async function fetched(id: string, method: "GET" | "HEAD") {
  const r = await ask(id, method);
  if (r.status === 404) return;
  if (!r.ok) throw new Error(await refusal(r));
  return old(new Date(r.headers.get("last-modified")!)) ? undefined : r;
}

/** Whether a link still has something behind it. */
export async function has(id: string) {
  if (!isId(id)) return false;
  if (bucket) return !!(await fetched(id, "HEAD"));
  if (!folder) return false;
  return stat(file(id)).then(
    (f) => !old(f.mtime),
    () => false,
  );
}

export async function take(id: string): Promise<BodyInit | undefined> {
  if (!isId(id)) return;
  if (bucket) return (await fetched(id, "GET"))?.body ?? undefined;
  if (await has(id)) return new Uint8Array(await readFile(file(id)));
}
