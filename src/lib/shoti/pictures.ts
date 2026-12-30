/** The pictures in /motion/shoti-art, for drawing on a canvas. */
import type { Ctx } from "./shapes";

const kept = new Map<string, HTMLImageElement>(),
  waiting = new Set<() => void>();

/** Calls back whenever another picture has arrived. Returns how to stop. */
export function whenPictures(f: () => void) {
  waiting.add(f);
  return () => void waiting.delete(f);
}

function picture(name: string) {
  let img = kept.get(name);
  if (!img) {
    img = new Image();
    img.onload = () => waiting.forEach((f) => f());
    img.src = `/motion/shoti-art/${name}.webp`;
    kept.set(name, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Fetches the pictures that get drawn on canvases, so that none is missing the first time it is wanted. */
export const fetchPictures = () =>
  [
    "raw-loaf",
    "loaf",
    "loaf-bitten",
    "loaf-ends",
    "flame-1",
    "flame-2",
    "crumb",
  ].forEach(picture);

/** Draws a picture with its middle at a point, turned and stretched about that point. */
export function stamp(
  x: Ctx,
  name: string,
  [cx, cy, w, h]: number[],
  turn = 0,
  sx = 1,
  sy = 1,
) {
  const img = picture(name);
  if (!img) return;
  x.save();
  x.translate(cx, cy);
  x.rotate(turn);
  x.scale(sx, sy);
  x.drawImage(img, -w / 2, -h / 2, w, h);
  x.restore();
}
