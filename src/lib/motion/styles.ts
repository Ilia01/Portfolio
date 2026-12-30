import { cssEase, toCss } from "./css";
import { easeFn } from "./ease";
import {
  filterOf,
  isFilter,
  isLook,
  loopOf,
  numbersIn,
  pivotOf,
  roundsOf,
  shapeOf,
} from "./play";
import { slotsOf, type Slot } from "./slots";
import type { Filter, Layer, Member, Motion, Prop, Scene } from "./types";

/** The same motions without a library: keyframes, and the scroll as a timeline where that's what drives them. */

const num = (v: number, d = 2) => String(+v.toFixed(d));
const NAMES: Partial<Record<Prop, string>> = {
  background: "background-color",
  border: "border-color",
  radius: "border-radius",
  spacing: "letter-spacing",
  clip: "clip-path",
  dash: "stroke-dashoffset",
};

/** What each of them has in that place, when they don't all have the same. */
export function own(m: Motion, k: Prop, side: 0 | 1): string[] | null {
  const all = [...m.members]
    .sort((a, b) => a.layer - b.layer)
    .map((a) => a.props[k]?.[side]);
  if (isLook(k))
    return all.every((v) => v === all[0]) ? null : (all as string[]);
  if (typeof all[0] !== "number") return null;
  if (all.every((v) => Math.abs((v as number) - (all[0] as number)) < 0.02))
    return null;
  return (all as number[]).map((v) => num(v, 3) + (UNITS[k] ?? ""));
}
const UNITS: Partial<Record<Prop, string>> = {
  x: "px",
  y: "px",
  z: "px",
  rotate: "deg",
  rotateX: "deg",
  rotateY: "deg",
  skewX: "deg",
  skewY: "deg",
  width: "px",
  height: "px",
  radius: "px",
  spacing: "px",
};
export const variable = (k: Prop, side: 0 | 1) =>
  `--${k.replace(/^(css|attr)\.-*/, "")}-${side ? "to" : "from"}`;
/** An unusual property as a line of CSS. An SVG's cx and r are properties, too, but its points aren't. */
const lookLine = (k: string, v: string) => {
  const [where, name] = [
    k.slice(0, k.indexOf(".")),
    k.slice(k.indexOf(".") + 1),
  ];
  if (where === "css") return `${name}: ${v};`;
  if (name === "d") return `d: path("${v}");`;
  if (/^(cx|cy|r|rx|ry|x|y|width|height)$/.test(name))
    return `${name}: ${v}${/\d$/.test(v) ? "px" : ""};`;
  return `/* ${name} can’t be animated in CSS, it goes to ${v} */`;
};
/** A variable changes at once unless the browser knows what kind of value it holds. */
export function registered(list: Motion[]) {
  const all = new Map<string, [syntax: string, first: string]>();
  for (const m of list)
    for (const [k, v] of Object.entries(m.members[0].props))
      if (k.startsWith("css.--") && numbersIn(String(v![0])).length === 1) {
        const from = String(v![0]),
          kind =
            { "%": "percentage", px: "length", deg: "angle" }[
              from.match(/[a-z%]+$/)?.[0] ?? ""
            ] ?? "number";
        all.set(k.slice(4), [`<${kind}>`, from]);
      }
  return [...all];
}

/** What it looks like at the start or at the end, a line for every property. */
export function state(
  motion: Motion,
  m: Member,
  side: 0 | 1,
  scene: Scene,
  slot?: Slot,
  /** its own number written out, where a variable won't do */
  plain = false,
): string[] {
  const p = m.props,
    layer = scene.layers.find((l) => l.id === m.layer),
    out: string[] = [],
    v = (k: Prop) => p[k]?.[side] as number | undefined,
    has = (...k: Prop[]) => k.some((q) => p[q]),
    // a number with its unit, or the variable that each one has its own number in
    n = (k: Prop, none = 0, d = 2) =>
      !plain && own(motion, k, side)
        ? `var(${variable(k, side)})`
        : num(v(k) ?? none, d) + (UNITS[k] ?? "");
  const t: string[] = [];
  if (has("rotateX", "rotateY", "z") && layer?.deep)
    t.push(`perspective(${layer.deep}px)`);
  if (has("x", "y")) t.push(`translate(${n("x")}, ${n("y")})`);
  if (p.z) t.push(`translateZ(${n("z")})`);
  for (const k of ["rotate", "rotateY", "rotateX", "skewX", "skewY"] as const)
    if (p[k]) t.push(`${k}(${n(k)})`);
  if (has("scaleX", "scaleY")) {
    const x = n("scaleX", 1, 3),
      y = n("scaleY", 1, 3);
    t.push(x === y ? `scale(${x})` : `scale(${x}, ${y})`);
  }
  if (slot?.own === "translate")
    out.push(`translate: ${n("x")} ${n("y")}${p.z ? ` ${n("z")}` : ""};`);
  else if (slot?.own === "rotate") out.push(`rotate: ${n("rotate")};`);
  else if (slot?.own === "scale")
    out.push(`scale: ${n("scaleX", 1, 3)} ${n("scaleY", 1, 3)};`);
  else if (t.length) out.push(`transform: ${t.join(" ")};`);
  const filters = (Object.keys(p) as Prop[]).filter(isFilter);
  if (filters.length)
    out.push(
      `filter: ${filterOf(Object.fromEntries(filters.map((f) => [f, v(f)])) as Partial<Record<Filter, number>>)};`,
    );
  for (const k of Object.keys(p) as Prop[]) {
    if (/^(x|y|z|scale[XY]|rotate[XY]?|skew[XY])$/.test(k) || isFilter(k))
      continue;
    const x = p[k]![side];
    if (isLook(k)) {
      out.push(
        lookLine(
          k,
          !plain && own(motion, k, side)
            ? `var(${variable(k, side)})`
            : String(x),
        ),
      );
      continue;
    }
    const text = Array.isArray(x)
      ? shapeOf(layer?.shape ?? "none", x)
      : typeof x === "string"
        ? x
        : k === "dash"
          ? num(Math.max(...(p.dash as number[])) - x)
          : n(k, 0, k === "opacity" ? 3 : 2);
    out.push(`${NAMES[k] ?? k}: ${text};`);
  }
  if (motion.hidden && motion.hidden !== "gone")
    out.push(
      motion.hidden === "visibility"
        ? `visibility: ${side ? "visible" : "hidden"};`
        : `display: ${side ? motion.shown : "none"};`,
    );
  // the point it turns around never changes, but where this ends up there's no other place to say it
  if (plain) out.push(...around(layer, p));
  return out;
}
const around = (layer: Layer | undefined, props: object) => {
  const at = pivotOf(layer, props);
  if (!at) return [];
  return [
    `transform-origin: ${at.css ?? at.svg!.map((v) => `${num(v)}px`).join(" ")};`,
  ];
};
const known = (list: Motion[]) =>
  registered(list).map(
    ([name, [syntax, first]]) =>
      `@property ${name} {\n  syntax: "${syntax}";\n  inherits: true;\n  initial-value: ${first};\n}`,
  );

export function toStyles(motions: Motion[], scene: Scene): string {
  const all = motions.filter((m) => m.kind === "tween" || m.keys),
    list = all.filter((m) => !m.drawn),
    canvases = [...new Set(all.map((m) => m.drawn && m.selector))].filter(
      Boolean,
    );
  if (canvases.length) {
    const note = `/* CSS doesn’t reach what’s drawn on ${canvases.join(" and ")}. The other three kinds of code do. */`;
    return list.length ? `${note}\n\n${toStyles(list, scene)}` : note;
  }
  if (!list.length)
    return "/* Nothing here follows an easing, so there is no code to copy. */";
  if (scene.who) return touched(list, scene);
  const names = new Map<string, number>(),
    scroll = scene.by === "scroll",
    rounds = roundsOf(list),
    along = new Set([...rounds.values()].flatMap((r) => r.slice(1))),
    slots = slotsOf(list),
    // every animation of an element has to be in the same rule, a second one would replace the first
    rules = new Map<
      string,
      {
        notes: string[];
        rule: string[];
        runs: string[][];
        frames: string[];
        waits: boolean;
      }
    >();
  for (const m of list) {
    if (along.has(m)) continue;
    const slot = slots.get(m)!;
    const plain =
        m.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^[-\d]+|-+$/g, "")
          .slice(0, 24)
          .replace(/-$/, "") || "move",
      n = (names.get(plain) ?? 0) + 1,
      // keyframes belong to the whole page, so the name says which scene they're from
      at = +m.id.split(".")[0],
      name = `${plain}${at || n > 1 ? `-${at + 1}` : ""}${n > 1 ? `-${n}` : ""}`;
    names.set(plain, n);
    const loop = loopOf(m),
      first = [...m.members].sort((a, b) => a.layer - b.layer)[0],
      // the wait between two rounds has to be part of the keyframes
      waits = !!loop && ((loop.moves ?? 1) > 1 || !!loop.wait),
      bounces = waits && loop.yoyo,
      whole = waits ? loop.period : m.dur,
      until = `${num((m.dur / whole) * 100, 1)}%`,
      ease = cssEase(m.ease),
      body = (l: string[], pad: string) => l.map((x) => pad + x).join("\n");
    const when = (t: number) => `${num((t / whole) * 100, 1)}%`,
      from = body(state(m, first, 0, scene, slot), "    "),
      to = body(state(m, first, 1, scene, slot), "    "),
      turn = m.dur + (loop?.wait ?? 0),
      timed = (css: string) => `    animation-timing-function: ${css};`;
    const moves = rounds.get(m) ?? [m],
      points = Object.entries(m.keys ?? {}) as [Prop, number[]][];
    const frames = m.keys
      ? [
          `@keyframes ${name} {`,
          ...pointed(points, (props) =>
            body(state(m, { ...first, props }, 0, scene, slot, true), "    "),
          ),
          "}",
        ]
      : moves.length > 1
        ? [
            `@keyframes ${name} {`,
            ...moves.flatMap((o, i) => {
              const x = [...o.members].sort((a, b) => a.layer - b.layer)[0],
                since = o.start - m.start,
                next = moves[i + 1]?.start ?? m.start + whole;
              return [
                `  ${when(since)} {`,
                timed(cssEase(o.ease)),
                body(state(o, x, 0, scene, slot), "    "),
                "  }",
                ...(next - o.start - o.dur > 0.012 || i === moves.length - 1
                  ? [
                      `  ${when(Math.min(whole, since + o.dur))}${i === moves.length - 1 && since + o.dur < whole - 0.004 ? ", to" : ""} {`,
                      body(state(o, x, 1, scene, slot), "    "),
                      "  }",
                    ]
                  : []),
              ];
            }),
            "}",
          ]
        : [
            `@keyframes ${name} {`,
            "  from {",
            ...(waits ? [timed(ease)] : []),
            from,
            "  }",
            ...(bounces
              ? [
                  `  ${when(m.dur)} {`,
                  to,
                  "  }",
                  `  ${when(turn)} {`,
                  // the same curve, backwards
                  timed(toCss((x) => 1 - easeFn(m.ease)(1 - x)).value),
                  to,
                  "  }",
                  `  ${when(turn + m.dur)}, to {`,
                  from,
                  "  }",
                ]
              : [`  ${waits ? `${until}, to` : "to"} {`, to, "  }"]),
            "}",
          ];
    const count = loop
      ? loop.times
        ? ` ${loop.times * (loop.yoyo && !bounces ? 2 : 1)}`
        : " infinite"
      : "";
    const fill = slot.later ? "forwards" : "both",
      rule: string[] = [];
    let run: string[];
    if (scroll) {
      const y = scene.from! + m.start * scene.pace!;
      run = [
        `${name} ${ease} ${fill}`,
        `${Math.round(y)}px ${Math.round(y + m.dur * scene.pace!)}px`,
      ];
    } else {
      const wait = m.step
        ? ` calc(${num(m.start, 3)}s + var(--i) * ${num(m.step, 3)}s)`
        : m.start > 0.004
          ? ` ${num(m.start, 3)}s`
          : "";
      run = [
        `${name} ${num(whole, 3)}s ${waits || m.keys ? "linear" : ease}${wait}${count}${loop?.yoyo && !bounces ? " alternate" : ""} ${fill}`,
      ];
    }
    if (first.props.dash)
      rule.push(
        `stroke-dasharray: ${num(Math.max(...(first.props.dash as number[])))};`,
      );
    rule.push(
      ...around(
        scene.layers.find((l) => l.id === first.layer),
        first.props,
      ),
    );
    const notes: string[] = m.host
      ? [`/* this has to go inside ${m.host}, into its shadow root */`]
      : m.frame
        ? [`/* this belongs to the page inside ${m.frame} */`]
        : [];
    if (!scroll && m.on)
      notes.push(
        `/* ${m.on.trigger || m.on.each ? "add .seen once it scrolls into view" : `add .seen once the page is ${m.on.y}px down`} */`,
      );
    if (scroll && m.on?.pin)
      notes.push(
        `/* the page holds still for this: position: sticky, in a box ${Math.round(m.dur * scene.pace!)}px taller */`,
      );
    if (m.step && !scroll)
      notes.push(
        m.from
          ? "/* --i is its place in the order they start, from 0 */"
          : "/* --i is its place among them, from 0 */",
      );
    for (const k of Object.keys(first.props) as Prop[])
      for (const side of [0, 1] as const) {
        const list = own(m, k, side);
        if (list)
          notes.push(
            `/* ${variable(k, side)} is different for each: ${list.join(", ")} */`,
          );
      }
    const sel = m.selector
      .split(", ")
      // outside of its shadow root this finds nothing, and there it can't do any harm
      .map((s) => (m.host ? `:host ${s}` : s))
      .join(",\n");
    const same = rules.get(sel);
    if (same) {
      same.notes.push(...notes.filter((n) => !same.notes.includes(n)));
      same.rule.push(...rule);
      same.runs.push(run);
      same.frames.push(...frames);
    } else
      rules.set(sel, {
        notes,
        rule,
        runs: [run],
        frames,
        waits: !scroll && !!m.on,
      });
  }
  const joined = (name: string, all: string[]) =>
    `${name}:${all.length > 1 ? "\n    " : " "}${all.join(",\n    ")};`;
  return [
    ...known(list),
    ...[...rules].map(([sel, { notes, rule, runs, frames, waits }]) =>
      [
        ...notes,
        `${sel} {`,
        ...[
          ...new Set(rule),
          joined(
            "animation",
            runs.map((r) => r[0]),
          ),
          ...(scroll
            ? [
                "animation-timeline: scroll();",
                joined(
                  "animation-range",
                  runs.map((r) => r[1]),
                ),
              ]
            : []),
          // it's already where it starts, and stays there until then
          ...(waits ? ["animation-play-state: paused;"] : []),
        ].map((l) => `  ${l}`),
        "}",
        ...(waits
          ? [
              `${sel.replace(/,\n|$/g, (end) => `.seen${end}`)} {`,
              "  animation-play-state: running;",
              "}",
            ]
          : []),
        ...frames,
      ].join("\n"),
    ),
  ].join("\n\n");
}

/** Keyframes from lists of points. Every one of them needs all of the properties, whenever theirs change. */
function pointed(
  lists: [Prop, number[]][],
  write: (props: Member["props"]) => string,
): string[] {
  const times = [
    ...new Set(lists.flatMap(([, k]) => k.filter((_, i) => i % 2 === 0))),
  ].sort((a, b) => a - b);
  return times.flatMap((t) => {
    const props: Member["props"] = {};
    for (const [p, k] of lists) {
      let i = 0;
      while (i < k.length - 4 && k[i + 2] < t) i += 2;
      const v =
        k.length < 4
          ? k[1]
          : k[i + 1] +
            (k[i + 3] - k[i + 1]) *
              Math.min(1, Math.max(0, (t - k[i]) / (k[i + 2] - k[i] || 1)));
      props[p] = [v, v];
    }
    return [`  ${num(t * 100, 1)}% {`, write(props), "  }"];
  });
}

/** What an element looks like when nobody has done anything to it. */
const plainly =
  /^(transform: (translate\(0px, 0px\)|scale\(1\)|rotate\(0deg\)|[ ])+;|opacity: 1;|translate: 0px 0px;|scale: 1 1;|rotate: 0deg;)$/;

/** Hovering and clicking: a transition there and the same one back. */
function touched(list: Motion[], scene: Scene): string {
  const { selector: who } = scene.who!,
    hover = scene.by === "hover",
    slots = slotsOf(list),
    rules = new Map<
      string,
      {
        sel: string;
        on: string;
        rest: string[];
        then: string[];
        runs: string[];
        notes: string[];
      }
    >();
  for (const m of list) {
    const first = [...m.members].sort((a, b) => a.layer - b.layer)[0],
      slot = slots.get(m)!;
    // only the first move of several, a transition has no second
    if (slot.later) continue;
    const from = state(m, first, 0, scene, slot),
      to = state(m, first, 1, scene, slot),
      ease = cssEase(m.ease),
      wait = m.step
        ? ` calc(${num(m.start, 3)}s + var(--i) * ${num(m.step, 3)}s)`
        : m.start > 0.02
          ? ` ${num(m.start, 3)}s`
          : "",
      sels = m.selector.split(", "),
      on = sels
        .map((s) =>
          !hover
            ? `${s}.open`
            : m.within === "self"
              ? `${who}:hover`
              : m.within === "inside"
                ? s.startsWith(`${who} `) || s.startsWith(`${who}::`)
                  ? `${who}:hover${s.slice(who.length)}`
                  : `${who}:hover :is(${s})`
                : `body:has(${who}:hover) ${s}`,
        )
        .join(",\n"),
      sel = m.within === "self" ? who : sels.join(",\n");
    const r = rules.get(on) ?? {
      sel,
      on,
      rest: [],
      then: [],
      runs: [],
      notes: [],
    };
    rules.set(on, r);
    r.rest.push(
      ...from.filter((l) => !plainly.test(l)),
      ...around(
        scene.layers.find((l) => l.id === first.layer),
        first.props,
      ).filter((l) => !r.rest.includes(l)),
    );
    r.then.push(...to);
    r.runs.push(
      ...to.map((l) => {
        const p = l.split(":")[0];
        return `${p} ${num(m.dur, 3)}s ${p === "display" ? "allow-discrete" : ease}${wait}`;
      }),
    );
    if (m.step && !r.notes.length)
      r.notes.push("/* --i is its place among them, from 0 */");
  }
  return [
    ...known(list),
    ...(hover
      ? []
      : [
          `/* a click on ${who} puts .open on these, and takes it off again */`,
        ]),
    [...rules.values()]
      .map((r) =>
        [
          ...r.notes,
          `${r.sel} {`,
          ...r.rest.map((l) => `  ${l}`),
          `  transition:${r.runs.length > 1 ? "\n    " : " "}${r.runs.join(",\n    ")};`,
          "}",
          `${r.on} {`,
          ...r.then.map((l) => `  ${l}`),
          "}",
        ].join("\n"),
      )
      .join("\n\n"),
  ].join("\n");
}
