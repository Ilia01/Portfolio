import type { recordPage } from "./record";
import type { Step } from "./steps";
import type { Sheet } from "./types";

/** A recording that was made earlier, told again the way the recorder told it: steps, pictures, done. */

type Watch = Parameters<typeof recordPage>[1];
export const EXAMPLE = { slug: "portfolio", host: "iliagoginashvili.com" };

/** seconds from the start, what the recorder said, how far along it was */
const STEPS: [number, Step, number][] = [
  [2.2, { at: "camera" }, 0.05],
  [5, { at: "open" }, 0.12],
  [5.6, { at: "watch" }, 0.3],
  [8.1, { at: "scroll", n: 1, of: 1 }, 0.55],
  [10.5, { at: "timing" }, 0.9],
];
/** when each picture comes, and which place on the page it is */
const SHOTS: [number, number][] = [
  [6.4, 0],
  [8.3, 1],
];
const END = 13.8;

const load = (src: string) => {
  const img = new Image();
  img.src = src;
  return img.decode().then(
    () => img,
    () => undefined,
  );
};

/** The page at one place, put back together from the pictures the sheet uses: the plate and every layer where it ends up. */
async function picture(scene: Sheet["scenes"][number]) {
  const k = 720 / scene.width,
    c = document.createElement("canvas");
  c.width = 720;
  c.height = Math.round(scene.height * k);
  const x = c.getContext("2d")!,
    [plate, ...layers] = await Promise.all([
      load(scene.plate),
      ...scene.layers.map((l) => load(l.img)),
    ]);
  x.scale(k, k);
  if (plate) x.drawImage(plate, 0, 0, scene.width, scene.height);
  scene.layers.forEach((l, i) => {
    const img = layers[i],
      [lx, ly, w, h] = l.rect,
      see = l.end.opacity ?? 1;
    if (!img || see < 0.05) return;
    x.save();
    if (l.clip) {
      x.beginPath();
      x.rect(
        l.clip[0],
        l.clip[1],
        l.clip[2] - l.clip[0],
        l.clip[3] - l.clip[1],
      );
      x.clip();
    }
    x.globalAlpha = see;
    x.drawImage(img, lx + (l.end.x ?? 0), ly + (l.end.y ?? 0), w, h);
    x.restore();
  });
  return createImageBitmap(c);
}

/** Tells the example the way a recording is told. Over when the sheet would be ready. */
export async function showExample({ signal, onStep, onShot }: Watch) {
  const began = performance.now(),
    at = (s: number) =>
      new Promise<void>((done, stop) => {
        const end = () => stop(signal.reason);
        if (signal.aborted) return end();
        signal.addEventListener("abort", end, { once: true });
        setTimeout(
          () => {
            signal.removeEventListener("abort", end);
            done();
          },
          Math.max(0, began + s * 1000 - performance.now()),
        );
      });
  // put together while the screen comes down, so nothing waits for them
  const shots = fetch(`/motion/${EXAMPLE.slug}/sheet.json`, { signal })
    .then((r) => r.json() as Promise<Sheet>)
    .then((sheet) =>
      SHOTS.map(([, n]) => {
        const scene = sheet.scenes[n];
        return picture(scene).then((image) => ({ image, y: scene.y }));
      }),
    );
  shots.catch(() => {});
  const said = STEPS.map(([s, step, progress]) =>
    at(s).then(() => onStep(step, progress)),
  );
  const shown = SHOTS.map(([s], i) =>
    at(s)
      .then(() => shots)
      .then((all) => all[i])
      .then(({ image, y }) => {
        if (!signal.aborted) onShot(image, y);
      }),
  );
  await Promise.all([...said, ...shown, at(END)]);
}
