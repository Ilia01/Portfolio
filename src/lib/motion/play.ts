import { easeFn } from "./ease";
import type { Edits, Layer, Motion, Prop, Scene, Values } from "./types";

export const FPS = 24;
export const RAW_HZ = 30;

export const withEdit = (m: Motion, edits: Edits): Motion =>
  edits[m.id] ? { ...m, ...edits[m.id] } : m;

/** Offset of each member from the start of its motion, honouring an edited stagger. */
export const offsetOf = (m: Motion, i: number) =>
  m.step !== undefined ? m.step * i : m.members[i].at;

type Span = {
  start: number;
  dur: number;
  from: number;
  to: number;
  f: (x: number) => number;
};
/** Columns of the sheet: one per element, or more when it does several things at once. */
export function lanesOf(motions: Motion[]): number[][] {
  const groups = new Map<number, number[][]>();
  motions.forEach((m, i) => {
    const key = m.members[0].layer,
      lanes = groups.get(key) ?? [];
    groups.set(key, lanes);
    const endOf = (n: number) =>
      motions[n].kind === "raw"
        ? Infinity
        : motions[n].start +
          motions[n].dur +
          offsetOf(motions[n], motions[n].members.length - 1);
    const lane =
      m.kind === "raw"
        ? undefined
        : lanes.find((l) => endOf(l[l.length - 1]) <= m.start + 0.02);
    if (lane) lane.push(i);
    else lanes.push([i]);
  });
  return [...groups.values()].flat();
}

export type Tracks = Map<number, Partial<Record<Prop, Span[]>>>;

export function buildTracks(scene: Scene, edits: Edits): Tracks {
  const map: Tracks = new Map();
  for (const base of scene.motions) {
    if (base.kind !== "tween") continue;
    const m = withEdit(base, edits);
    const f = easeFn(m.ease);
    m.members.forEach((member, i) => {
      const entry = map.get(member.layer) ?? {};
      for (const [p, v] of Object.entries(member.props) as [
        Prop,
        [number, number],
      ][]) {
        (entry[p] ??= []).push({
          start: m.start + offsetOf(m, i),
          dur: m.dur,
          from: v[0],
          to: v[1],
          f,
        });
      }
      map.set(member.layer, entry);
    });
  }
  for (const e of map.values())
    for (const spans of Object.values(e))
      spans.sort((a, b) => a.start - b.start);
  return map;
}

const along = (spans: Span[], t: number) => {
  let x = spans[0].from;
  for (const s of spans)
    if (t >= s.start)
      x =
        s.from + (s.to - s.from) * s.f((t - s.start) / Math.max(s.dur, 0.001));
  return x;
};

const untouched = new WeakMap<Tracks, Tracks>();
/** Tracks for the scene, remembering what was recorded next to what was edited. */
export function tracksFor(scene: Scene, edits: Edits): Tracks {
  const tracks = buildTracks(scene, edits);
  untouched.set(tracks, buildTracks(scene, {}));
  return tracks;
}

export function valuesAt(layer: Layer, tracks: Tracks, t: number): Values {
  const v: Values = {};
  const mine = tracks.get(layer.id);
  for (const p of Object.keys(layer.end) as Prop[]) {
    const spans = mine?.[p];
    if (layer.raw?.[p]?.length) {
      const r = layer.raw[p];
      const i = Math.min(t * RAW_HZ, r.length - 1);
      const a = Math.floor(i);
      const b = Math.min(a + 1, r.length - 1);
      v[p] = r[a] + (r[b] - r[a]) * (i - a);
      // edits move it away from the recorded path by as much as they changed the move
      const was = untouched.get(tracks)?.get(layer.id)?.[p];
      if (spans?.length && was) v[p]! += along(spans, t) - along(was, t);
    } else if (spans?.length) v[p] = along(spans, t);
    else v[p] = layer.end[p];
  }
  return v;
}

/** A background or a camera: about as big as the page itself. */
export const fills = ({ rect: [, , w, h] }: Layer, s: Scene) =>
  w * h > s.width * s.height * 0.7;

/** The layer was photographed at rest, so every value is applied relative to where it ended up. */
export function styleAt(layer: Layer, v: Values) {
  const d = (p: Prop) => (v[p] ?? 0) - (layer.end[p] ?? 0);
  const k = (p: Prop) => (v[p] ?? 1) / (layer.end[p] || 1);
  const [x, y, w, h] = layer.rect;
  const drawn =
    layer.wipe && layer.end.dash
      ? Math.min(1, Math.max(0, (v.dash ?? 0) / layer.end.dash))
      : 1;
  return {
    transform: `translate(${d("x").toFixed(2)}px, ${d("y").toFixed(2)}px) rotate(${d("rotate").toFixed(3)}deg) scale(${k("scaleX").toFixed(4)}, ${k("scaleY").toFixed(4)})`,
    opacity: String(
      layer.end.opacity === undefined
        ? 1
        : Math.min(1, Math.max(0, k("opacity"))),
    ),
    clipPath: layer.wipe
      ? `inset(${[
          y + (layer.wipe === "up" ? h * (1 - drawn) : 0),
          1440 -
            x -
            w +
            (/up|down|left/.test(String(layer.wipe)) ? 0 : w * (1 - drawn)),
          900 - y - h + (layer.wipe === "down" ? h * (1 - drawn) : 0),
          x + (layer.wipe === "left" ? w * (1 - drawn) : 0),
        ]
          .map((v) => `${v.toFixed(1)}px`)
          .join(" ")})`
      : "",
  };
}

const px = (v: number) => `${Math.round(Math.abs(v))} px`;

/** The movement in words, read from what the first member does. */
export function describe(m: Motion): string {
  const p = m.members[0].props;
  const out: string[] = [];
  const delta = (k: Prop) => (p[k] ? p[k][1] - p[k][0] : 0);
  if (m.kind === "raw")
    return m.loop
      ? "Keeps going for as long as the page is open."
      : "No easing I know fits this one, so it plays exactly as recorded.";
  const way: string[] = [];
  if (Math.abs(delta("y")) >= 0.5)
    way.push(`${delta("y") < 0 ? "up" : "down"} ${px(delta("y"))}`);
  if (Math.abs(delta("x")) >= 0.5)
    way.push(`${delta("x") < 0 ? "left" : "right"} ${px(delta("x"))}`);
  if (way.length) out.push(`moves ${way.join(" and ")}`);
  if (Math.abs(delta("rotate")) >= 0.1)
    out.push(`turns ${+Math.abs(delta("rotate")).toFixed(1)}°`);
  const s = p.scaleX ?? p.scaleY;
  if (s && Math.abs(s[1] - s[0]) > 0.002)
    out.push(
      `${s[1] > s[0] ? "grows" : "shrinks"} from ${Math.round(s[0] * 100)}% to ${Math.round(s[1] * 100)}%`,
    );
  if (p.opacity) out.push(delta("opacity") > 0 ? "fades in" : "fades out");
  if (p.dash) out.push("gets drawn in");
  if (!out.length) return "Hardly moves at all.";
  const text =
    out.length > 1
      ? `${out.slice(0, -1).join(", ")} and ${out.at(-1)}`
      : out[0];
  const n = m.members.length;
  return `${text[0].toUpperCase()}${text.slice(1)}.${n > 1 ? ` There are ${n} of these, one after another.` : ""}`;
}
