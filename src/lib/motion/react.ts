import { num, str } from "./code";
import { bezierOf, toCss } from "./css";
import { easeFn, springOf } from "./ease";
import { inner, meant, targetsOf } from "./inside";
import { filterOf, isFilter, isLook, loopOf, pivotOf, shapeOf } from "./play";
import type {
  Ease,
  Filter,
  Layer,
  Member,
  Motion,
  Prop,
  Scene,
  Value,
} from "./types";
import { sight, strays } from "./waapi";

/** The same motions as components for Motion, the library that used to be Framer Motion. */

const NAMES: Partial<Record<Prop, string>> = {
  clip: "clipPath",
  background: "backgroundColor",
  border: "borderColor",
  radius: "borderRadius",
  spacing: "letterSpacing",
  dash: "pathLength",
};

/** The curves GSAP has and Motion doesn't, each written out as short as it goes. */
const IN: Record<string, string> = {
  power3: "t ** 4",
  power4: "t ** 5",
  sine: "1 - Math.cos((t * Math.PI) / 2)",
  expo: "2 ** (10 * (t - 1)) * t + t ** 6 * (1 - t)",
  circ: "1 - Math.sqrt(1 - t * t)",
  power1: "t ** 2",
  power2: "t ** 3",
};
const OUT = "const out = (f) => (t) => 1 - f(1 - t);",
  INOUT =
    "const inOut = (f) => (t) => (t < 0.5 ? f(2 * t) / 2 : 1 - f(2 - 2 * t) / 2);",
  BOUNCE = `const bounce = (t) => {
  const n = 7.5625;
  if (t < 1 / 2.75) return n * t * t;
  if (t < 2 / 2.75) return n * (t -= 1.5 / 2.75) * t + 0.75;
  if (t < 2.5 / 2.75) return n * (t -= 2.25 / 2.75) * t + 0.9375;
  return n * (t -= 2.625 / 2.75) * t + 0.984375;
};`;

/** What Motion calls a property. An SVG's own x and y are attrX and attrY, the plain ones move it. */
const nameOf = (p: Prop): string => {
  if (!isLook(p)) return NAMES[p] ?? p;
  const name = p.slice(p.indexOf(".") + 1);
  if (name.startsWith("--")) return str(name);
  if (p.startsWith("attr.") && /^[xy]$/.test(name))
    return `attr${name.toUpperCase()}`;
  return name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
};

type Entry = [string, string];
const object = (list: Entry[], pad: string, before = 0): string => {
  const line = `{ ${list.map(([k, v]) => (k === v ? k : `${k}: ${v}`)).join(", ")} }`;
  if (pad.length + before + line.length <= 78 && !line.includes("\n"))
    return line;
  return `{\n${list
    .map(([k, v]) => `${pad}  ${k === v ? k : `${k}: ${v}`},`)
    .join("\n")}\n${pad}}`;
};

export function toReact(motions: Motion[], scene: Scene): string {
  const every = motions.filter((m) => m.kind === "tween" || m.keys),
    list = every.filter((m) => !m.drawn),
    drawn = every.filter((m) => m.drawn);
  if (!every.length)
    return "// Nothing here follows an easing, so there is no code to copy.";
  const layerOf = new Map(scene.layers.map((l) => [l.id, l])),
    helpers = new Map<string, string>(),
    imports = new Set<string>(list.length ? ["motion"] : []),
    hooks = new Set<string>(),
    names = new Set<string>(),
    scroll = scene.by === "scroll";

  /** A curve as Motion takes it: a word, four numbers or a function. */
  const easeText = (e: Ease | undefined): string => {
    if (!e || (e.t === "named" && e.n === "none")) return '"linear"';
    const p = bezierOf(e);
    if (p) return `[${p.map((v) => num(v, 4)).join(", ")}]`;
    const keep = (name: string, text: string) => {
      let n = name;
      for (let k = 2; helpers.has(n) && helpers.get(n) !== text; k++)
        n = `${name}${k}`;
      helpers.set(n, text);
      return n;
    };
    if (e.t === "named" || e.t === "back") {
      const [family, way] = e.t === "back" ? ["back", e.m] : e.n.split(".");
      if (family === "bounce") {
        helpers.set("bounce", BOUNCE);
        if (way === "out") return "bounce";
        helpers.set("out", OUT);
        if (way === "in") return "out(bounce)";
        helpers.set("inOut", INOUT);
        return "inOut(out(bounce))";
      }
      const text =
        family === "back"
          ? `t * t * (${num((e.t === "back" ? e.s : 1.70158) + 1, 4)} * t - ${num(e.t === "back" ? e.s : 1.70158, 4)})`
          : IN[family];
      if (text) {
        if (way === "in")
          return keep(`${family}In`, `const NAME = (t) => ${text};`);
        helpers.set(way, way === "out" ? OUT : INOUT);
        return keep(
          `${family}${way === "out" ? "Out" : "InOut"}`,
          `const NAME = ${way}((t) => ${text});`,
        );
      }
    }
    if (e.t === "steps")
      return keep(
        `steps${e.n}`,
        `const NAME = (t) => Math.min(${e.n}, Math.floor(t * ${e.n + 1})) / ${e.n};`,
      );
    // drawn from points on it, and read off in between
    const css = toCss(easeFn(e), 0.002).value,
      stops = css
        .replace(/^linear\(|\)$/g, "")
        .split(", ")
        .map((s) => s.split(" ")),
      last = stops.length - 1;
    if (css.startsWith("cubic-bezier"))
      return `[${css.slice(13, -1).replace(/(^| )(-?)\./g, "$1$20.")}]`;
    imports.add("transform");
    const xs = stops.map(([, x], i) =>
        i === 0 ? "0" : i === last ? "1" : num(parseFloat(x) / 100, 4),
      ),
      ys = stops.map(([y]) => num(+y, 3));
    return keep(
      e.t === "spring" ? "springy" : e.t === "elastic" ? "elastic" : "curve",
      `const NAME = transform(\n  [${xs.join(", ")}],\n  [${ys.join(", ")}],\n);`,
    );
  };

  const value = (m: Member, p: Prop, v: Value): string => {
    const layer = layerOf.get(m.layer) as Layer | undefined;
    if (p === "clip")
      return str(shapeOf(layer?.shape ?? "none", v as number[]));
    if (p === "dash")
      return num((v as number) / Math.max(...(m.props.dash as number[]), 1), 3);
    if (isFilter(p))
      return str(filterOf({ [p]: v } as Partial<Record<Filter, number>>));
    if (p === "css.d") return str(String(v).replace(/^path\("|"\)$/g, ""));
    if (isLook(p) && /^-?[\d.]+$/.test(String(v))) return String(v);
    return typeof v === "string" ? str(v) : num(v as number);
  };
  /** One value, or one for each when they aren't the same. */
  let many = false;
  const each = (all: string[]): string => {
    if (all.every((v) => v === all[0])) return all[0];
    many = true;
    const n = all.map(Number),
      by = n[1] - n[0];
    if (n.length > 2 && n.every((v, i) => Math.abs(v - n[0] - i * by) < 0.02))
      return `${num(n[0])} ${by < 0 ? "-" : "+"} i * ${num(Math.abs(by))}`;
    return `[${all.join(", ")}][i]`;
  };
  const inPage = (m: Motion) =>
    [...m.members].sort((a, b) => a.layer - b.layer);
  const nameFor = (m: Motion) => {
    // what the page calls it says more than "box"
    const own = m.selector
      .split(/[ >]+/)
      .at(-1)!
      .match(/=\"?([a-z][\w-]{2,})|[.#]([a-z][\w-]{2,})/i);
    const words = (own?.[1] ?? own?.[2]?.replace(/[-_]+/g, " ") ?? m.name)
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9 ]+/g, " ")
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .map((w) => w[0]?.toUpperCase() + w.slice(1).toLowerCase())
      .join("");
    const plain = /^[A-Z]/.test(words) ? words : "Piece";
    let n = plain;
    for (let k = 2; names.has(n); k++) n = `${plain}${k}`;
    names.add(n);
    return n;
  };
  const tagOf = (m: Motion) =>
    m.tag && /^[a-z][a-z0-9]*$/.test(m.tag) ? m.tag : "div";

  /** What stays the same all along but has to be there: its depth and the point it turns around. */
  const fixed = (group: Motion[], keys: string[], deep?: number): Entry[] => {
    const out: Entry[] = [],
      at = pivotOf(
        layerOf.get(inPage(group[0])[0].layer),
        Object.assign({}, ...group.map((m) => m.members[0].props)),
      );
    if (deep && keys.some((k) => /^(rotate[XY]|z)$/.test(k)))
      out.push(["transformPerspective", num(deep)]);
    if (at?.css) out.push(["transformOrigin", str(at.css)]);
    else if (at?.svg)
      out.push(
        ["transformBox", '"view-box"'],
        ["transformOrigin", str(at.svg.map((v) => `${num(v)}px`).join(" "))],
      );
    return out;
  };
  const styled = (still: Entry[]) =>
    still.length
      ? `      style={{ ...style, ${still.map(([k, v]) => `${k}: ${v}`).join(", ")} }}\n`
      : "";

  /** Everything one element, or one row of them, does. */
  type Part = { key: string; all: { m: Motion; p: Prop }[] };
  const build = (group: Motion[], pad: string, at = pad) => {
    many = false;
    const props = new Map<string, Part>();
    for (const m of group)
      for (const p of Object.keys(m.keys ?? m.members[0].props) as Prop[]) {
        const key = isFilter(p) ? "filter" : nameOf(p),
          part = props.get(key) ?? { key, all: [] };
        // two filters at once are one property
        if (!part.all.some((a) => a.m === m)) part.all.push({ m, p });
        props.set(key, part);
      }
    const X = props.get("scaleX"),
      Y = props.get("scaleY");
    if (
      X &&
      Y &&
      X.all.length === Y.all.length &&
      X.all.every(
        ({ m }, i) =>
          Y.all[i].m === m &&
          !m.keys &&
          m.members.every((a) =>
            ([0, 1] as const).every(
              (s) =>
                Math.abs(
                  (a.props.scaleX![s] as number) -
                    (a.props.scaleY![s] as number),
                ) < 0.002,
            ),
          ),
      )
    ) {
      props.delete("scaleY");
      props.delete("scaleX");
      props.set("scale", { ...X, key: "scale" });
    }
    const start: Entry[] = [],
      end: Entry[] = [],
      timing: [string, Entry[]][] = [];
    for (const part of props.values()) {
      const moves = part.all.sort((a, b) => a.m.start - b.m.start),
        { m, p } = moves[0];
      const text = (o: Motion, side: 0 | 1) =>
        each(
          inPage(o).map((a) => {
            if (part.key !== "filter") return value(a, p, a.props[p]![side]);
            const f = Object.fromEntries(
              (Object.keys(a.props) as Prop[])
                .filter(isFilter)
                .map((k) => [k, a.props[k]![side]]),
            );
            return str(filterOf(f as Partial<Record<Filter, number>>));
          }),
        );
      const t: Entry[] = [],
        loop = loopOf(m);
      const wait = m.step
        ? `${m.start > 0.004 ? `${num(m.start, 3)} + ` : ""}${
            m.from
              ? `[${inPage(m)
                  .map((a) => a.k ?? 0)
                  .join(", ")}][i]`
              : "i"
          } * ${num(m.step, 3)}`
        : m.start > 0.004
          ? num(m.start, 3)
          : "";
      if (m.step) many = true;
      if (m.keys) {
        const k = m.keys[p as keyof typeof m.keys]!,
          vs = k.filter((_, i) => i % 2),
          ts = k.filter((_, i) => i % 2 === 0);
        start.push([part.key, num(vs[0])]);
        end.push([part.key, `[${vs.map((v) => num(v)).join(", ")}]`]);
        t.push(
          ["duration", num(m.dur, 3)],
          ["times", `[${ts.map((v) => num(v, 3)).join(", ")}]`],
          ["ease", '"linear"'],
        );
      } else if (moves.length === 1) {
        start.push([part.key, text(m, 0)]);
        end.push([part.key, text(m, 1)]);
        if (m.ease?.t === "spring" && !loop) {
          const s = springOf(m.ease, m.dur),
            [a, b] = m.members[0].props[p]!;
          t.push(
            ["type", '"spring"'],
            ["stiffness", num(s.stiffness, 1)],
            ["damping", num(s.damping)],
          );
          // here it's in units a second, not against the distance
          if (s.velocity && typeof a === "number")
            t.push(["velocity", num(s.velocity * ((b as number) - a), 1)]);
        } else t.push(["duration", num(m.dur, 3)], ["ease", easeText(m.ease)]);
      } else {
        // one after another: a list of places, and when it gets to each
        const from = moves[0].m.start,
          whole = loop
            ? loop.period - (loop.wait ?? 0)
            : Math.max(...moves.map(({ m }) => m.start + m.dur)) - from,
          vs = [text(moves[0].m, 0)],
          ts = [0],
          es: string[] = [];
        for (const { m: o } of moves) {
          const at = (o.start - from) / whole;
          if (at - ts[ts.length - 1] > 0.002) {
            vs.push(text(o, 0));
            ts.push(at);
            es.push('"linear"');
          }
          vs.push(text(o, 1));
          ts.push(Math.min(1, (o.start + o.dur - from) / whole));
          es.push(easeText(o.ease));
        }
        if (ts[ts.length - 1] < 0.998) {
          vs.push(vs[vs.length - 1]);
          ts.push(1);
          es.push('"linear"');
        }
        start.push([part.key, vs[0]]);
        end.push([part.key, `[${vs.join(", ")}]`]);
        t.push(
          ["duration", num(whole, 3)],
          ["times", `[${ts.map((v) => num(v, 3)).join(", ")}]`],
          ["ease", `[${es.join(", ")}]`],
        );
      }
      if (wait) t.push(["delay", wait]);
      if (loop) {
        t.push([
          "repeat",
          loop.times
            ? String(loop.times * (loop.yoyo ? 2 : 1) - 1)
            : "Infinity",
        ]);
        if (loop.yoyo) t.push(["repeatType", '"reverse"']);
        if (loop.wait) t.push(["repeatDelay", num(loop.wait, 3)]);
      }
      timing.push([part.key, t]);
    }
    for (const { hidden, shown } of group)
      if (hidden === "visibility") {
        start.push(["visibility", '"hidden"']);
        end.push(["visibility", '"visible"']);
      } else if (hidden === "display") {
        start.push(["display", '"none"']);
        end.push(["display", str(shown!)]);
      }
    const deep = layerOf.get(group[0].members[0].layer)?.deep;
    const same = timing.every(([, t]) => String(t) === String(timing[0][1]));
    const transition = same
      ? object(timing[0][1], at, 12)
      : object(
          timing.map(
            ([k, t]) => [k, object(t, `${at}  `, k.length + 2)] as Entry,
          ),
          at,
          90,
        );
    return {
      start: object(start, pad, 9),
      end: object(end, pad, 9),
      ends: end,
      transition,
      still: fixed(
        group,
        timing.map(([k]) => k),
        deep,
      ),
      many: many || group.some((m) => m.members.length > 1 && !!m.step),
    };
  };

  // the same elements belong to the same component, whatever they do
  const groups = new Map<string, Motion[]>();
  for (const m of [...list].sort((a, b) => a.start - b.start)) {
    const key = `${inPage(m).map((a) => a.layer)}|${scroll ? "" : JSON.stringify([m.on?.trigger, m.on?.start, m.on?.y, m.on?.each])}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const out: string[] = [];
  const attrs = (list: string[]) => list.map((l) => `      ${l}`).join("\n");

  if (scroll) {
    imports.add("useScroll");
    imports.add("useTransform");
    for (const group of groups.values()) {
      const m0 = group[0],
        name = nameFor(m0),
        lines: string[] = ["  const { scrollY } = useScroll();"],
        style: Entry[] = [];
      let by = "scrollY";
      const lag = group.find((m) => typeof m.on?.scrub === "number")?.on?.scrub;
      if (typeof lag === "number") {
        imports.add("useSpring");
        by = "smooth";
        lines.push(
          `  const smooth = useSpring(scrollY, { visualDuration: ${num(lag)}, bounce: 0 });`,
        );
      }
      many = false;
      for (const m of group)
        for (const p of Object.keys(m.members[0].props) as Prop[]) {
          const key = isFilter(p) ? "filter" : nameOf(p);
          if (style.some(([k]) => k === key)) continue;
          const y = Math.round(scene.from! + m.start * scene.pace!),
            to = Math.round(y + m.dur * scene.pace!),
            ends = ([0, 1] as const).map((s) =>
              each(inPage(m).map((a) => value(a, p, a.props[p]![s]))),
            ),
            ease = easeText(m.ease);
          let fn = ease;
          if (ease.startsWith("[")) {
            imports.add("cubicBezier");
            fn = `cubicBezier(${ease.slice(1, -1)})`;
          }
          lines.push(
            `  const ${key} = useTransform(${by}, [${y}, ${to}], [${ends.join(", ")}]${ease === '"linear"' ? "" : `, { ease: ${fn} }`});`,
          );
          style.push([key, key]);
        }
      if (m0.on?.pin)
        out.push(
          `// the page holds still for this: position: sticky, in a box ${Math.round(m0.dur * scene.pace!)}px taller`,
        );
      style.push(
        ...fixed(
          group,
          style.map(([k]) => k),
          layerOf.get(m0.members[0].layer)?.deep,
        ),
      );
      out.push(
        `// ${m0.selector}
export function ${name}({ ${many ? "i = 0, " : ""}style, ...props }) {
${lines.join("\n")}
  return <motion.${tagOf(m0)} {...props} style={{ ...style, ${style.map(([k, v]) => (k === v ? k : `${k}: ${v}`)).join(", ")} }} />;
}`,
      );
    }
  } else if (scene.who && list.length) {
    const hover = scene.by === "hover",
      state = hover ? "hover" : "open",
      who = scene.who;
    const self = [...groups.values()].find((g) => g[0].within === "self"),
      others = [...groups.values()].filter((g) => g !== self);
    const inside = others.every((g) => g[0].within === "inside");
    // the thing the mouse is on hands its state down to whatever is inside it
    const shell = self ? build(self, "        ", "          ") : null;
    const piece = (b: ReturnType<typeof build>) =>
      attrs([
        "variants={{",
        `  rest: ${b.start},`,
        `  ${state}: {`,
        ...b.ends.map(([k, v]) => `    ${k}: ${v},`),
        `    transition: ${b.transition},`,
        "  },",
        "}}",
      ]);
    if (hover || self || inside) {
      const tag =
        who.selector === self?.[0].selector
          ? tagOf(self[0])
          : (who.tag ?? "div");
      const name = nameFor(self?.[0] ?? { ...list[0], name: who.name });
      if (hover)
        out.push(
          `// ${who.selector}
export function ${name}(props) {
  return (
    <motion.${tag}
      initial="rest"
      animate="rest"
      whileHover="hover"
${shell ? `${piece(shell)}\n` : ""}      {...props}
    />
  );
}`,
        );
      else {
        hooks.add("useState");
        out.push(
          `// ${who.selector}
export function ${name}(props) {
  const [open, setOpen] = useState(false);
  return (
    <motion.${tag}
      initial="rest"
      animate={open ? "open" : "rest"}
      onClick={() => setOpen(!open)}
${shell ? `${piece(shell)}\n` : ""}      {...props}
    />
  );
}`,
        );
      }
    }
    for (const g of others) {
      const b = build(g, "        ", "          "),
        own = g[0].within !== "inside";
      out.push(
        `// ${g[0].selector}${own ? `, somewhere else on the page: ${hover ? "hovering over" : "a click on"} ${who.selector} sets ${state}` : ""}
export function ${nameFor(g[0])}(${own || b.many ? `{ ${own ? `${state}, ` : ""}${b.many ? "i = 0, " : ""}...props }` : "props"}) {
  return (
    <motion.${tagOf(g[0])}
${own ? `      initial="rest"\n      animate={${state} ? "${state}" : "rest"}\n` : ""}${piece(b)}
      {...props}
    />
  );
}`,
      );
    }
  } else
    for (const group of groups.values()) {
      const m = group[0],
        { on } = m,
        b = build(group, "      "),
        name = nameFor(m),
        lines: string[] = [],
        params = [...(b.many ? ["i = 0"] : [])];
      let when = `animate={${b.end}}`,
        place = false;
      if (
        (on?.each || (on?.trigger && on.trigger === m.selector)) &&
        strays(group)
      ) {
        imports.add("useInView");
        hooks.add("useRef");
        place = true;
        const { margin, part } = sight(on.start!);
        lines.push(
          "  // it starts too far away to be seen itself, so this looks out for its place",
          "  const place = useRef(null);",
          `  const seen = useInView(place, { once: true, margin: ${str(margin)}${part ? `, amount: ${part === 1 ? '"all"' : part}` : ""} });`,
        );
        when = `animate={seen ? ${b.end} : undefined}`;
      } else if (on?.each || (on?.trigger && on.trigger === m.selector)) {
        const { margin, part } = sight(on.start!);
        when = `whileInView={${b.end}}\n      viewport={{ once: true, margin: ${str(margin)}${part ? `, amount: ${part === 1 ? '"all"' : part}` : ""} }}`;
      } else if (on?.trigger) {
        imports.add("useInView");
        const { margin, part } = sight(on.start!);
        params.push("section");
        lines.push(
          `  // section: the ref of ${on.trigger}`,
          `  const seen = useInView(section, { once: true, margin: ${str(margin)}${part ? `, amount: ${part === 1 ? '"all"' : part}` : ""} });`,
        );
        when = `animate={seen ? ${b.end} : undefined}`;
      } else if (on) {
        imports.add("useScroll");
        imports.add("useMotionValueEvent");
        hooks.add("useState");
        lines.push(
          "  const { scrollY } = useScroll();",
          "  const [seen, setSeen] = useState(false);",
          `  useMotionValueEvent(scrollY, "change", (y) => y >= ${on.y} && setSeen(true));`,
        );
        when = `animate={seen ? ${b.end} : undefined}`;
      }
      out.push(
        `// ${m.host ? `${m.host}, in its shadow root: ` : m.frame ? `on the page inside ${m.frame}: ` : ""}${m.selector}
export function ${name}(${params.length ? `{ ${params.join(", ")}, ${b.still.length ? "style, " : ""}...props }` : b.still.length ? "{ style, ...props }" : "props"}) {
${lines.length ? `${lines.join("\n")}\n` : ""}  return (
${place ? "    <div ref={place}>\n" : ""}${`    <motion.${tagOf(m)}
      initial={${b.start}}
      ${when}
      transition={${b.transition}}
${styled(b.still)}      {...props}
    />`.replace(/^/gm, place ? "  " : "")}${place ? "\n    </div>" : ""}
  );
}`,
      );
    }

  // What's on a canvas has no component of its own. These go into whichever one draws it.
  for (const m of drawn) {
    imports.add("animate");
    hooks.add("useEffect");
    const about = meant(m),
      targets = targetsOf(m),
      roots = [...new Set(targets.map((t) => t.split(".")[0]))],
      loop = loopOf(m),
      later = (pad: string, i: number) => {
        const from = inner(m, i, 0),
          to = inner(m, i, 1),
          // it starts from the scroll, or from the mouse, and then nothing waits
          delay = scroll
            ? 0
            : m.start + (m.step ? (m.members[i].k ?? i) * m.step : 0),
          t: Entry[] = [];
        if (m.ease?.t === "spring" && !loop && !scroll) {
          const s = springOf(m.ease, m.dur),
            by = +to[0][1] - +from[0][1];
          t.push(
            ["type", '"spring"'],
            ["stiffness", num(s.stiffness, 1)],
            ["damping", num(s.damping)],
          );
          if (s.velocity && by) t.push(["velocity", num(s.velocity * by, 3)]);
        } else
          t.push(
            ["duration", scroll ? "1" : num(m.dur, 3)],
            ["ease", easeText(m.ease)],
          );
        if (delay > 0.004) t.push(["delay", num(delay, 3)]);
        if (loop) {
          t.push([
            "repeat",
            loop.times
              ? String(loop.times * (loop.yoyo ? 2 : 1) - 1)
              : "Infinity",
          ]);
          if (loop.yoyo) t.push(["repeatType", '"reverse"']);
          if (loop.wait) t.push(["repeatDelay", num(loop.wait, 3)]);
        }
        return `animate(${targets[i]}, ${object(
          from.map(([k, a], n) => [k, `[${a}, ${to[n][1]}]`]),
          pad,
          24,
        )}, ${object(t, pad, 24)})`;
      },
      moves = (pad: string) =>
        `[\n${targets.map((_, i) => `${pad}  ${later(`${pad}  `, i)},`).join("\n")}\n${pad}]`;
    const body: string[] = [];
    if (scroll) {
      imports.add("scroll");
      const y = Math.round(scene.from! + m.start * scene.pace!),
        far = Math.round(m.dur * scene.pace!);
      body.push(
        `    const all = ${moves("    ")};`,
        "    all.forEach((a) => a.pause());",
        "    return scroll((_, { y }) => {",
        `      const p = Math.min(1, Math.max(0, (y.current - ${y}) / ${far}));`,
        "      all.forEach((a) => (a.time = p));",
        "    });",
      );
    } else if (scene.who) {
      const hover = scene.by === "hover";
      imports.add(hover ? "hover" : "press");
      body.push(
        `    const all = ${moves("    ")};`,
        "    all.forEach((a) => a.pause());",
        "    // forwards, and back from wherever it had got to",
        "    const go = (speed) => all.forEach((a) => ((a.speed = speed), a.play()));",
        ...(hover
          ? [
              `    return hover(${str(scene.who.selector)}, () => {`,
              "      go(1);",
              "      return () => go(-1);",
              "    });",
            ]
          : [
              "    let open = false;",
              `    return press(${str(scene.who.selector)}, () => go((open = !open) ? 1 : -1));`,
            ]),
      );
    } else if (m.on?.trigger) {
      imports.add("inView");
      const { margin, part } = sight(m.on.start!);
      body.push(
        `    return inView(${str(m.on.trigger)}, () => {`,
        ...targets.map((_, i) => `      ${later("      ", i)};`),
        `    }, { margin: ${str(margin)}${part ? `, amount: ${part === 1 ? '"all"' : part}` : ""} });`,
      );
    } else
      body.push(
        ...(m.on ? [`    // once the page is ${m.on.y}px down`] : []),
        `    const all = ${moves("    ")};`,
        "    return () => all.forEach((a) => a.stop());",
      );
    // the thing is handed in, so how to get at it is only a note here
    out.push(
      `${about.map((l) => (l.startsWith("//") ? l : `// ${l}`)).join("\n")}
export function use${nameFor({ ...m, selector: "", name: m.name })}(${roots.join(", ")}) {
  useEffect(() => {
${body.join("\n")}
  }, [${roots.join(", ")}]);
}`,
    );
  }

  // out and inOut come before whatever is made with them
  const order = [...helpers].sort(
    ([a], [b]) =>
      +/^(out|inOut|bounce)$/.test(b) - +/^(out|inOut|bounce)$/.test(a),
  );
  return [
    [
      ...(hooks.size
        ? [`import { ${[...hooks].join(", ")} } from "react";`]
        : []),
      `import { ${[...imports].sort((a, b) => +(b === "motion") - +(a === "motion")).join(", ")} } from "motion/react";`,
    ].join("\n"),
    ...(order.length
      ? [order.map(([n, text]) => text.replace("NAME", n)).join("\n")]
      : []),
    ...out,
  ].join("\n\n");
}
