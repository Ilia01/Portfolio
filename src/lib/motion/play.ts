import { easeFn } from "./ease";
import { movesOf } from "./inside";
import type {
  Edits,
  Filter,
  Layer,
  Look,
  Loop,
  Motion,
  Plain,
  Prop,
  Scene,
  Value,
  Values,
} from "./types";

export const FPS = 24;
export const RAW_HZ = 30;

/** Moves that make up one round belong together. The first of them stands for all. */
export function roundsOf(list: Motion[]): Map<Motion, Motion[]> {
  const by = new Map<string, Motion[]>();
  for (const m of list) {
    const loop = loopOf(m);
    if ((loop?.moves ?? 1) < 2) continue;
    const key = `${m.members[0].layer}|${loop!.period.toFixed(2)}|${Object.keys(m.members[0].props)}|${m.drawn?.each ?? ""}`;
    by.set(key, [...(by.get(key) ?? []), m]);
  }
  return new Map(
    [...by.values()].map((all) => {
      const sorted = all.sort((a, b) => a.start - b.start);
      return [sorted[0], sorted];
    }),
  );
}

export const loopOf = (m: Motion): Loop | undefined =>
  typeof m.loop === "object" ? m.loop : undefined;

export function withEdit(m: Motion, edits: Edits): Motion {
  const e = edits[m.id];
  if (!e) return m;
  const loop = loopOf(m);
  return {
    ...m,
    ...e,
    // a longer move makes for a longer round
    ...(loop &&
      e.dur && {
        loop: {
          ...loop,
          period: loop.period + (e.dur - m.dur) * (loop.yoyo ? 2 : 1),
        },
      }),
  };
}

/** Offset of each member from the start of its motion, honouring an edited stagger. */
export const offsetOf = (m: Motion, i: number) =>
  m.step !== undefined ? m.step * (m.members[i].k ?? i) : m.members[i].at;

type Turn = { start: number; dur: number; loop?: Loop };
/** When the round that's going on at t began. */
const begun = ({ start, loop }: Turn, t: number) =>
  loop && t > start
    ? start +
      Math.min(
        Math.floor((t - start) / loop.period + 1e-6),
        (loop.times ?? Infinity) - 1,
      ) *
        loop.period
    : start;
/** How far through its duration it is at t, back down again for a yoyo. */
export function runAt(m: Turn, t: number) {
  const x = (t - begun(m, t)) / Math.max(m.dur, 0.001);
  if (!m.loop?.yoyo) return x;
  const back = 1 + (m.loop.wait ?? 0) / Math.max(m.dur, 0.001);
  return x <= back ? Math.min(1, x) : 1 - (x - back);
}

type Span = Turn & {
  from: number[];
  to: number[];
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
      (motions[n].loop && !loopOf(motions[n])?.times) ||
      (motions[n].kind === "raw" && !motions[n].keys)
        ? Infinity
        : motions[n].start +
          motions[n].dur +
          Math.max(
            ...motions[n].members.map((_, i) => offsetOf(motions[n], i)),
          );
    const lane =
      m.kind === "raw"
        ? undefined
        : lanes.find((l) => endOf(l[l.length - 1]) <= m.start + 0.02);
    if (lane) lane.push(i);
    else lanes.push([i]);
  });
  return [...groups.values()].flat();
}

export const isLook = (p: string): p is Look => /^(css|attr)\./.test(p);
/** Every number in something written in CSS. */
export const numbersIn = (s: string) =>
  (s.match(/(?<![\w#.-])-?(\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
/** How far between the two ends of a layer's look a value is, going by the number that changes most. */
function between({ from, to }: NonNullable<Layer["look"]>, v: string) {
  if (v === from) return 0;
  if (v === to) return 1;
  const a = numbersIn(from),
    b = numbersIn(to),
    now = numbersIn(v);
  let k = 0;
  a.forEach((x, i) => {
    if (Math.abs(b[i] - x) > Math.abs(b[k] - a[k])) k = i;
  });
  return a[k] === b[k] ? 0 : (now[k] - a[k]) / (b[k] - a[k]) || 0;
}

/** The point it turns or grows around, for as far as that isn't its middle and it does either. */
export const pivotOf = (layer: Layer | undefined, props: object) =>
  Object.keys(props).some((p) => /^(scale|rotate|skew)/.test(p))
    ? layer?.pivot
    : undefined;

type Shown = Plain | "clip" | "look";
export type Tracks = Map<number, Partial<Record<Shown, Span[]>>>;
/** Colours can't be put on a photo afterwards, so they're only in the code. */
const isShown = (v: Value): v is number | number[] => typeof v !== "string";

export function buildTracks(scene: Scene, edits: Edits): Tracks {
  const map: Tracks = new Map(),
    looks = new Map(scene.layers.map((l) => [l.id, l.look]));
  for (const base of scene.motions) {
    if (base.kind !== "tween" || base.drawn) continue;
    const m = withEdit(base, edits);
    const f = easeFn(m.ease);
    m.members.forEach((member, i) => {
      const entry = map.get(member.layer) ?? {};
      for (const [p, v] of Object.entries(member.props) as [
        Shown,
        [Value, Value],
      ][]) {
        const look = looks.get(member.layer);
        if (look?.p[0] === (p as string)) {
          (entry.look ??= []).push({
            start: m.start + offsetOf(m, i),
            dur: m.dur,
            from: [between(look, String(v[0]))],
            to: [between(look, String(v[1]))],
            loop: loopOf(m),
            f,
          });
          continue;
        }
        if (!isShown(v[0]) || !isShown(v[1])) continue;
        (entry[p] ??= []).push({
          start: m.start + offsetOf(m, i),
          dur: m.dur,
          from: [v[0]].flat(),
          to: [v[1]].flat(),
          loop: loopOf(m),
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

const along = (spans: Span[], t: number): number[] => {
  let now: Span | undefined,
    at = -Infinity;
  for (const s of spans)
    if (t >= s.start && begun(s, t) >= at) {
      now = s;
      at = begun(s, t);
    }
  if (!now) return spans[0].from;
  const e = now.f(runAt(now, t));
  return now.from.map((a, k) => a + (now.to[k] - a) * e);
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
  if (layer.look) v.look = mine?.look ? along(mine.look, t)[0] : 1;
  for (const p of Object.keys(layer.end) as Exclude<Shown, "look">[]) {
    const spans = mine?.[p];
    if (p === "clip") v.clip = spans?.length ? along(spans, t) : layer.end.clip;
    else if (layer.raw?.[p]?.length) {
      const r = layer.raw[p];
      const i = Math.min(t * RAW_HZ, r.length - 1);
      const a = Math.floor(i);
      const b = Math.min(a + 1, r.length - 1);
      v[p] = r[a] + (r[b] - r[a]) * (i - a);
      // edits move it away from the recorded path by as much as they changed the move
      const was = untouched.get(tracks)?.get(layer.id)?.[p];
      if (spans?.length && was) v[p]! += along(spans, t)[0] - along(was, t)[0];
    } else if (spans?.length) v[p] = along(spans, t)[0];
    else v[p] = layer.end[p];
  }
  return v;
}

/**
 * A canvas is filmed as a whole, so changing one of several things on it can't be shown. With only one thing on it the
 * film can be run faster, slower or later until it matches. Says which moment of the recording to show at t.
 */
export function filmFor(scene: Scene, edits: Edits, id: number) {
  const mine = scene.motions.filter(
    (m) => m.drawn && m.members[0].layer === id,
  );
  const [m] = mine;
  if (mine.length !== 1 || !edits[m.id]) return undefined;
  if (m.kind !== "tween" || m.loop || m.members.length > 1) return null;
  const now = withEdit(m, edits),
    was = easeFn(m.ease),
    f = easeFn(now.ease),
    same = JSON.stringify(m.ease) === JSON.stringify(now.ease);
  return (t: number) => {
    const x = (t - now.start) / Math.max(now.dur, 0.001);
    if (x <= 0) return Math.min(t, m.start);
    if (x >= 1) return m.start + m.dur + (t - now.start - now.dur);
    if (same) return m.start + x * m.dur;
    // where the old easing was as far along as the new one is now
    const p = f(x);
    let best = x,
      least = Infinity;
    for (let k = 0; k <= 200; k++) {
      const d = Math.abs(was(k / 200) - p) + Math.abs(k / 200 - x) * 1e-3;
      if (d < least) [least, best] = [d, k / 200];
    }
    return m.start + best * m.dur;
  };
}

/** A background or a camera: about as big as the page itself. */
export const fills = ({ rect: [, , w, h] }: Layer, s: Scene) =>
  w * h > s.width * s.height * 0.7;

const FILTERS: Record<Filter, string> = {
  blur: "px",
  brightness: "",
  contrast: "",
  saturate: "",
  grayscale: "",
  sepia: "",
  invert: "",
  "hue-rotate": "deg",
};
export const isFilter = (p: string): p is Filter => p in FILTERS;
export const filterOf = (v: Partial<Record<Filter, number>>, d = 2) =>
  (Object.keys(FILTERS) as Filter[])
    .filter((p) => v[p] !== undefined)
    .map((p) => `${p}(${+v[p]!.toFixed(d)}${FILTERS[p]})`)
    .join(" ");
/** Puts the numbers back into a clip-path. */
export const shapeOf = (shape: string, v: number[], d = 2) => {
  let i = 0;
  return shape.replace(/#/g, () => String(+(v[i++] ?? 0).toFixed(d)));
};

/** Where something is that's moved by left, a margin or cx, seen from where it ends. */
function slid({ look }: Layer, at = 1): number[] {
  const s = look?.slide;
  if (!s) return [0, 0];
  const n = s.length - 1,
    // an overshoot goes on the same way
    k = Math.min(n - 1, Math.max(0, Math.floor(at * n))),
    e = at * n - k;
  return [0, 1].map((i) => s[k][i] + (s[k + 1][i] - s[k][i]) * e);
}

/** The layer was photographed at rest, so every value is applied relative to where it ended up. */
export function styleAt(layer: Layer, v: Values) {
  const d = (p: Plain) => (v[p] ?? 0) - (layer.end[p] ?? 0);
  const k = (p: Plain) => (v[p] ?? 1) / (layer.end[p] || 1);
  const turn = (name: string, p: Plain) =>
    layer.end[p] === undefined ? "" : ` ${name}(${d(p).toFixed(3)}deg)`;
  const [x, y, w, h] = layer.rect;
  const drawn =
    layer.wipe && layer.end.dash
      ? Math.min(1, Math.max(0, (v.dash ?? 0) / layer.end.dash))
      : 1;
  const box = layer.box;
  let shape = "";
  if (box && v.clip && layer.shape) shape = shapeOf(layer.shape, v.clip);
  // it was photographed at its last size, so a smaller one is that with less of it showing
  else if (box && (v.width !== undefined || v.height !== undefined))
    shape = `inset(0 ${Math.max(0, -d("width")).toFixed(1)}px ${Math.max(0, -d("height")).toFixed(1)}px 0)`;
  const [sx, sy] = slid(layer, v.look);
  return {
    /** which of its pictures is up */
    pose: layer.look?.poses
      ? Math.round(
          Math.min(1, Math.max(0, v.look ?? 1)) * (layer.look.poses - 1),
        )
      : 0,
    transform: `${layer.deep ? `perspective(${layer.deep}px) ` : ""}translate3d(${(d("x") + sx).toFixed(2)}px, ${(d("y") + sy).toFixed(2)}px, ${layer.deep ? d("z").toFixed(2) : 0}px) rotate(${d("rotate").toFixed(3)}deg)${turn("rotateY", "rotateY")}${turn("rotateX", "rotateX")}${turn("skewX", "skewX")}${turn("skewY", "skewY")} scale(${k("scaleX").toFixed(4)}, ${k("scaleY").toFixed(4)})`,
    opacity: String(
      layer.end.opacity === undefined
        ? 1
        : Math.min(1, Math.max(0, k("opacity"))),
    ),
    filter: filterOf(v),
    /** in its own box rather than the whole page */
    shape,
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

const px = (v: number) => `${Math.round(Math.abs(v)).toLocaleString("en")} px`;

/** The movement in words, read from what the first member does. */
export function describe(m: Motion): string {
  const p = m.members[0].props;
  const out: string[] = [];
  const pair = (k: Plain) => p[k] as [number, number] | undefined;
  const delta = (k: Plain) => (pair(k) ? pair(k)![1] - pair(k)![0] : 0);
  const loop = loopOf(m);
  if (m.drawn?.by === "film")
    return "This is drawn on a canvas, and I found no numbers behind it that I can follow. So it plays as pictures.";
  if (m.kind === "raw")
    return m.loop
      ? "Keeps going for as long as the page is open."
      : m.keys
        ? "Goes out and comes back to where it was. No easing does that, so it’s copied point by point."
        : "No easing I know fits this one, so it plays exactly as recorded.";
  if (m.drawn) out.push(...movesOf(m));
  const way: string[] = [];
  if (Math.abs(delta("y")) >= 0.5)
    way.push(`${delta("y") < 0 ? "up" : "down"} ${px(delta("y"))}`);
  if (Math.abs(delta("x")) >= 0.5)
    way.push(`${delta("x") < 0 ? "left" : "right"} ${px(delta("x"))}`);
  if (way.length) out.push(`moves ${way.join(" and ")}`);
  if (!m.drawn && Math.abs(delta("rotate")) >= 0.1)
    out.push(`turns ${+Math.abs(delta("rotate")).toFixed(1)}°`);
  const flip = Math.max(Math.abs(delta("rotateX")), Math.abs(delta("rotateY")));
  if (!m.drawn && flip >= 0.1) out.push(`flips ${+flip.toFixed(1)}°`);
  if (Math.abs(delta("skewX")) + Math.abs(delta("skewY")) >= 0.1)
    out.push(delta("x") || delta("y") ? "straightens out" : "leans over");
  const s = pair("scaleX") ?? pair("scaleY");
  if (s && Math.abs(s[1] - s[0]) > 0.002)
    out.push(
      `${s[1] > s[0] ? "grows" : "shrinks"} from ${Math.round(s[0] * 100)}% to ${Math.round(s[1] * 100)}%`,
    );
  for (const [k, more, less] of [
    ["width", "wider", "narrower"],
    ["height", "taller", "shorter"],
  ] as const)
    if (Math.abs(delta(k)) >= 0.5)
      out.push(`gets ${px(delta(k))} ${delta(k) > 0 ? more : less}`);
  if (p.blur) out.push(delta("blur") < 0 ? "comes into focus" : "blurs");
  if (p.opacity) out.push(delta("opacity") > 0 ? "fades in" : "fades out");
  if (p.dash) out.push(delta("dash") > 0 ? "gets drawn in" : "gets wiped away");
  if (p.clip) out.push("changes its clip-path");
  const looks = (Object.keys(p) as Prop[]).filter(isLook);
  if (looks.length)
    out.push(
      `changes its ${looks
        .slice(0, 3)
        .map((k) => k.slice(k.indexOf(".") + 1))
        .join(" and its ")}`,
    );
  const colour = p.background ?? p.color ?? p.fill ?? p.stroke ?? p.border;
  if (colour && !m.drawn) out.push(`goes from ${colour[0]} to ${colour[1]}`);
  if (p.radius) out.push("changes its corners");
  if (!out.length) return "Hardly moves at all.";
  const text =
    out.length > 1
      ? `${out.slice(0, -1).join(", ")} and ${out.at(-1)}`
      : out[0];
  const n = m.members.length;
  return [
    `${text[0].toUpperCase()}${text.slice(1)}.`,
    n > 1 &&
      (m.on?.each
        ? `There are ${n} of these, each on its own.`
        : m.step === 0
          ? `There are ${n} of these, all at once.`
          : `There are ${n} of these, ${m.from ? { end: "last one first", center: "from the middle out", edges: "from the ends in", custom: "in no order I can name" }[m.from] : "one after another"}.`),
    loop &&
      (loop.times
        ? `Repeats ${loop.times} times.`
        : loop.yoyo
          ? "Goes there and back for as long as the page is open."
          : "Repeats for as long as the page is open."),
    m.via &&
      `It’s a ${m.via}: the browser slides a picture of it from the old place to the new one.`,
    colour &&
      !m.drawn &&
      "The picture above doesn’t show the colour, the code does.",
  ]
    .filter(Boolean)
    .join(" ");
}

const placed = (who: string, s: string) => {
  const [edge, at] = s.split(" "),
    part = edge === "center" ? "middle" : edge,
    where =
      {
        top: "at the top of",
        center: "halfway down",
        bottom: "at the bottom of",
      }[at] ?? `${at} down`;
  return `${who === "its" ? "its" : "the"} ${part}${who === "its" ? "" : ` of ${who}`} is ${where} the window`;
};
/** What sets it off, in words. */
export function cue(m: Motion, scene: Scene): string {
  const { on } = m,
    who = scene.who && `“${scene.who.name}”`;
  if (who)
    return scene.by === "hover"
      ? `Starts when the mouse is on ${who}, and goes back when it leaves.`
      : `Starts with a click on ${who}.`;
  if (!on) return "";
  if (scene.by === "scroll") {
    const y = scene.from! + m.start * scene.pace!;
    return `Follows the scroll from ${Math.round(y)} px to ${Math.round(y + m.dur * scene.pace!)} px${
      typeof on.scrub === "number" ? `, ${on.scrub} s behind it` : ""
    }.${on.pin ? " The page holds still in the meantime." : ""}`;
  }
  if (on.each) return `Each one starts when ${placed("its", on.start!)}.`;
  if (on.trigger) {
    // nobody wants to read a long path in the middle of a sentence, and it's in the code
    const who =
      on.trigger === m.selector
        ? "its"
        : /nth-(child|of-type)/.test(on.trigger)
          ? "something close to it"
          : on.trigger;
    return `Starts when ${placed(who, on.start!)}.`;
  }
  return `Starts once the page is ${on.y} px down.`;
}
