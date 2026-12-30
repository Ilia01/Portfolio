import type { Sheet } from "./types";

/** A recording in one file: how long the index is, the index, then every picture after the other. */

type Index = { sheet: Sheet; files: [name: string, size: number][] };

export function pack(sheet: Sheet, files: Map<string, Uint8Array>) {
  const list = [...files],
    index = new TextEncoder().encode(
      JSON.stringify({
        sheet,
        files: list.map(([name, b]) => [name, b.length]),
      } satisfies Index),
    ),
    out = new Uint8Array(
      4 + index.length + list.reduce((n, [, b]) => n + b.length, 0),
    );
  new DataView(out.buffer).setUint32(0, index.length);
  out.set(index, 4);
  let at = 4 + index.length;
  for (const [, b] of list) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

export function unpack(all: ArrayBuffer): {
  sheet: Sheet;
  files: Map<string, Uint8Array<ArrayBuffer>>;
} {
  const size = new DataView(all).getUint32(0),
    { sheet, files } = JSON.parse(
      new TextDecoder().decode(new Uint8Array(all, 4, size)),
    ) as Index;
  let at = 4 + size;
  const cut = new Map<string, Uint8Array<ArrayBuffer>>();
  for (const [name, n] of files) {
    cut.set(name, new Uint8Array(all, at, n));
    at += n;
  }
  return { sheet, files: cut };
}

/** Swaps the "file:" names in a sheet for addresses that work on the page. */
export function hang(
  sheet: Sheet,
  files: Map<string, Uint8Array<ArrayBuffer>>,
) {
  const urls = new Map<string, string>();
  const url = (name: string) => {
    const b = files.get(name);
    if (!b) return "";
    let u = urls.get(name);
    if (!u) {
      u = URL.createObjectURL(new Blob([b], { type: "image/webp" }));
      urls.set(name, u);
    }
    return u;
  };
  const real = (src: string) =>
    src.startsWith("file:") ? url(src.slice(5)) : src;
  return {
    sheet: {
      ...sheet,
      scenes: sheet.scenes.map((s) => ({
        ...s,
        plate: real(s.plate),
        layers: s.layers.map((l) => ({ ...l, img: real(l.img) })),
      })),
    },
    drop: () => urls.forEach((u) => URL.revokeObjectURL(u)),
  };
}
