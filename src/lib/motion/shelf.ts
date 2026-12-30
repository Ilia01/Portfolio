import "server-only";
import { randomBytes } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { del, get, head, list, put } from "@vercel/blob";

/** Where recordings are kept so their links work. Blob storage on Vercel, a folder everywhere else. */

export const DAYS = 30;
const MOST = 15e6;
const old = (at: Date) => Date.now() - at.getTime() > DAYS * 864e5;

const folder = process.env.VERCEL ? undefined : process.env.MOTION_SHELF;
const blob = !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
export const open = blob || !!folder;

const name = (id: string) => `sheets/${id}`;
const file = (id: string) => path.join(folder!, id);

/** gsap.com-Jx0c… The site is only there for whoever reads the link, the rest can't be guessed. */
const newId = (url: string) =>
  `${new URL(url).hostname
    .replace(/^www\./, "")
    .replace(/[^a-z0-9.-]/g, "")
    .slice(
      0,
      60,
    )}-${randomBytes(12).toString("base64url").replace(/[-_]/g, "0")}`;
export const isId = (id: string) =>
  /^[a-z0-9.-]{1,60}-[A-Za-z0-9]{16}$/.test(id);

export async function keep(url: string, bytes: Uint8Array) {
  if (!open || bytes.length > MOST) return;
  const id = newId(url);
  if (blob)
    await put(name(id), Buffer.from(bytes), {
      access: "private",
      contentType: "application/octet-stream",
      addRandomSuffix: false,
    });
  else {
    await mkdir(folder!, { recursive: true });
    await writeFile(file(id), bytes);
  }
  return id;
}

/** Whether a link still has something behind it. */
export async function has(id: string) {
  if (!open || !isId(id)) return false;
  try {
    const at = blob
      ? (await head(name(id))).uploadedAt
      : (await stat(file(id))).mtime;
    return !old(at);
  } catch {
    return false;
  }
}

export async function take(id: string): Promise<BodyInit | undefined> {
  if (!(await has(id))) return;
  if (!blob) return new Uint8Array(await readFile(file(id)));
  const r = await get(name(id), { access: "private" });
  return r?.stream ?? undefined;
}

let swept = 0;
/** Throws out what's past its time. Listing costs, so at most once a day. */
export async function sweep() {
  if (!open || Date.now() - swept < 864e5) return;
  swept = Date.now();
  if (blob) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: "sheets/", cursor });
      const gone = page.blobs.filter((b) => old(b.uploadedAt));
      if (gone.length) await del(gone.map((b) => b.url));
      cursor = page.cursor;
    } while (cursor);
  } else
    for (const f of await readdir(folder!).catch(() => []))
      if (old((await stat(file(f))).mtime)) await unlink(file(f));
}
