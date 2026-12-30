import { toCss } from "./css";
import { easeFn } from "./ease";
import { filterOf, isFilter, loopOf, shapeOf } from "./play";
import type { Filter, Member, Motion, Prop, Scene } from "./types";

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
const variable = (k: Prop, side: 0 | 1) => `--${k}-${side ? "to" : "from"}`;

function state(motion: Motion, m: Member, side: 0 | 1, scene: Scene): string[] {
  const p = m.props,
    layer = scene.layers.find((l) => l.id === m.layer),
    out: string[] = [],
    v = (k: Prop) => p[k]?.[side] as number | undefined,
    has = (...k: Prop[]) => k.some((q) => p[q]),
    // a number with its unit, or the variable that each one has its own number in
    n = (k: Prop, none = 0, d = 2) =>
      own(motion, k, side)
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
  if (t.length) out.push(`transform: ${t.join(" ")};`);
  const filters = (Object.keys(p) as Prop[]).filter(isFilter);
  if (filters.length)
    out.push(
      `filter: ${filterOf(Object.fromEntries(filters.map((f) => [f, v(f)])) as Partial<Record<Filter, number>>)};`,
    );
  for (const k of Object.keys(p) as Prop[]) {
    if (/^(x|y|z|scale[XY]|rotate[XY]?|skew[XY])$/.test(k) || isFilter(k))
      continue;
    const x = p[k]![side];
    const text = Array.isArray(x)
      ? shapeOf(layer?.shape ?? "none", x)
      : typeof x === "string"
        ? x
        : k === "dash"
          ? num(Math.max(...(p.dash as number[])) - x)
          : n(k, 0, k === "opacity" ? 3 : 2);
    out.push(`${NAMES[k] ?? k}: ${text};`);
  }
  return out;
}

export function toStyles(motions: Motion[], scene: Scene): string {
  const list = motions.filter((m) => m.kind === "tween");
  if (!list.length)
    return "/* Nothing here follows an easing, so there is no code to copy. */";
  const names = new Map<string, number>(),
    scroll = scene.by === "scroll";
  return list
    .map((m) => {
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
        ease =
          m.ease?.t === "steps"
            ? `steps(${m.ease.n + 1}, jump-none)`
            : toCss(easeFn(m.ease)).value,
        body = (l: string[], pad: string) => l.map((x) => pad + x).join("\n");
      const when = (t: number) => `${num((t / whole) * 100, 1)}%`,
        from = body(state(m, first, 0, scene), "    "),
        to = body(state(m, first, 1, scene), "    "),
        turn = m.dur + (loop?.wait ?? 0),
        timed = (css: string) => `    animation-timing-function: ${css};`;
      const frames = [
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
      const rule: string[] = [];
      if (scroll) {
        const y = scene.from! + m.start * scene.pace!;
        rule.push(
          `animation: ${name} ${ease} both;`,
          "animation-timeline: scroll();",
          `animation-range: ${Math.round(y)}px ${Math.round(y + m.dur * scene.pace!)}px;`,
        );
      } else {
        rule.push(
          `animation: ${name} ${num(whole)}s ${waits ? "linear" : ease}${m.start > 0.004 ? ` ${num(m.start)}s` : ""}${count}${loop?.yoyo && !bounces ? " alternate" : ""} both;`,
        );
        if (m.step)
          rule.push(
            `animation-delay: calc(${num(m.start)}s + var(--i) * ${num(m.step, 3)}s);`,
          );
      }
      if (first.props.dash)
        rule.unshift(
          `stroke-dasharray: ${num(Math.max(...(first.props.dash as number[])))};`,
        );
      const notes: string[] = [];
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
        .map((s) => (!scroll && m.on ? `${s}.seen` : s))
        .join(",\n");
      return [...notes, `${sel} {`, body(rule, "  "), "}", ...frames].join(
        "\n",
      );
    })
    .join("\n\n");
}
