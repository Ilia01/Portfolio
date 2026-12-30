import { easeForGsap } from "./ease";
import {
  filterOf,
  isFilter,
  isLook,
  loopOf,
  pivotOf,
  roundsOf,
  shapeOf,
} from "./play";
import { inner, meant, targetsOf } from "./inside";
import type {
  Filter,
  Member,
  Motion,
  Plain,
  Prop,
  Scene,
  Value,
} from "./types";

/** What a value is on an element nobody has touched. */
const REST: Partial<Record<Prop, number>> = {
  x: 0,
  y: 0,
  z: 0,
  scaleX: 1,
  scaleY: 1,
  rotate: 0,
  rotateX: 0,
  rotateY: 0,
  skewX: 0,
  skewY: 0,
  opacity: 1,
  blur: 0,
  brightness: 1,
  contrast: 1,
  saturate: 1,
  grayscale: 0,
  sepia: 0,
  invert: 0,
  "hue-rotate": 0,
};
const NAMES: Partial<Record<Prop, string>> = {
  rotate: "rotation",
  rotateX: "rotationX",
  rotateY: "rotationY",
  clip: "clipPath",
  background: "backgroundColor",
  border: "borderColor",
  radius: "borderRadius",
  spacing: "letterSpacing",
};
export const num = (v: number, d = 2) => String(+v.toFixed(d));
const letter = (n: number): string =>
  (n > 25 ? letter(Math.floor(n / 26) - 1) : "") +
  String.fromCharCode(97 + (n % 26));
export const str = (v: string) => JSON.stringify(v);

type Entry = [key: string, value: string];
/** On one line when it's short, one below the other when it isn't. */
const object = (list: Entry[], pad = "", before = 24): string => {
  const parts = list.map(([k, v]) => `${k}: ${v}`),
    line = `{ ${parts.join(", ")} }`;
  if (pad.length + before + line.length <= 78 && !line.includes("\n"))
    return line;
  return `{\n${parts.map((p) => `${pad}  ${p.replace(/\n/g, "\n  ")},`).join("\n")}\n${pad}}`;
};

/** The same for all of them, or worked out from each one's place on the page. */
function each(values: string[], raw: Value[]): string {
  if (values.every((v) => v === values[0])) return values[0];
  const n = raw as number[],
    by = n[1] - n[0];
  if (
    n.length > 2 &&
    n.every(
      (v, i) => typeof v === "number" && Math.abs(v - n[0] - i * by) < 0.02,
    )
  )
    return `(i) => ${num(n[0])} ${by < 0 ? "-" : "+"} i * ${num(Math.abs(by))}`;
  return `(i) => [${values.join(", ")}][i]`;
}

export type Asked = {
  /** what was recorded, before anyone changed it */
  was?: Motion[];
  /** for one motion rather than the whole scene */
  single?: boolean;
};

export function toGsap(
  motions: Motion[],
  scene: Scene,
  { was, single }: Asked = {},
) {
  const list = motions.filter((m) => m.kind === "tween" || m.keys);
  if (!list.length)
    return "// Nothing here follows an easing, so there is no code to copy.";
  const paths = new Map<string, string>(),
    plugins = new Set<string>(),
    layerOf = new Map(scene.layers.map((l) => [l.id, l]));

  const inPage = (m: Motion) =>
    [...m.members].sort((a, b) => a.layer - b.layer);
  const easeOf = (m: Motion) => {
    const { ease, path } = easeForGsap(m.ease);
    if (!path) return str(ease);
    // GSAP keeps these for the whole page, so two scenes can't have the same one
    if (!paths.has(path))
      paths.set(path, `curve${+m.id.split(".")[0] + 1}${letter(paths.size)}`);
    plugins.add("CustomEase");
    return str(paths.get(path)!);
  };
  const write = (m: Member, p: Prop, side: 0 | 1): string => {
    const v = m.props[p]![side];
    if (p === "clip")
      return str(shapeOf(layerOf.get(m.layer)?.shape ?? "none", v as number[]));
    if (p === "dash") {
      const full = Math.max(...(m.props.dash as number[]));
      return str(`${Math.round(((v as number) / full) * 100)}%`);
    }
    return typeof v === "string" ? str(v) : num(v as number);
  };
  /** Its values at the start or at the end. */
  const values = (m: Motion, side: 0 | 1): Entry[] => {
    if (m.drawn) {
      const all = m.members.map((_, i) => inner(m, i, side));
      return all[0].map(([k], n) => {
        const list = all.map((a) => a[n][1]);
        return [
          k,
          each(
            list,
            list.map((v) => (v.startsWith('"') ? v : +v)),
          ),
        ];
      });
    }
    const all = inPage(m),
      p = all[0].props,
      out: Entry[] = [],
      moves = (Object.keys(p) as Prop[]).filter((k) =>
        all.some((a) => {
          const [from, to] = a.props[k]!;
          return typeof from === "number"
            ? Math.abs((to as number) - from) > 0.001
            : String(from) !== String(to);
        }),
      ),
      same =
        moves.includes("scaleX") &&
        moves.includes("scaleY") &&
        all.every((a) =>
          [0, 1].every(
            (s) =>
              Math.abs(
                (a.props.scaleX![s] as number) - (a.props.scaleY![s] as number),
              ) < 0.002,
          ),
        ),
      filters = moves.filter(isFilter),
      attrs: Entry[] = [];
    for (const k of moves) {
      if (isFilter(k) || (k === "scaleY" && same)) continue;
      if (isLook(k)) {
        const name = k.slice(k.indexOf(".") + 1),
          text = each(
            all.map((a) => {
              const x = String(a.props[k]![side]);
              return /^-?[\d.]+$/.test(x)
                ? x
                : str(name === "d" ? x.replace(/^path\("|"\)$/g, "") : x);
            }),
            all.map((a) => a.props[k]![side]),
          );
        // an SVG has attributes where everything else has CSS
        if (k.startsWith("attr.") || name === "d") attrs.push([name, text]);
        else
          out.push([
            name.startsWith("--")
              ? str(name)
              : name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()),
            text,
          ]);
        continue;
      }
      if (k === "dash") plugins.add("DrawSVGPlugin");
      out.push([
        k === "scaleX" && same
          ? "scale"
          : k === "dash"
            ? "drawSVG"
            : (NAMES[k] ?? k),
        each(
          all.map((a) => write(a, k, side)),
          all.map((a) => a.props[k]![side]),
        ),
      ]);
    }
    if (filters.length) {
      const one = (a: Member) =>
        str(
          filterOf(
            Object.fromEntries(
              filters.map((f) => [f, a.props[f]![side]]),
            ) as Partial<Record<Filter, number>>,
          ),
        );
      const text = all.map(one);
      out.push(["filter", each(text, text)]);
    }
    if (attrs.length) out.push(["attr", object(attrs)]);
    const at = all.map((a) => pivotOf(layerOf.get(a.layer), p));
    if (at[0]?.css) out.push(["transformOrigin", str(at[0].css)]);
    else if (at[0]?.svg)
      out.push([
        "svgOrigin",
        each(
          at.map((q) => str((q?.svg ?? [0, 0]).map((v) => num(v)).join(" "))),
          at.map((q) => String(q?.svg)),
        ),
      ]);
    const deep = layerOf.get(all[0].layer)?.deep;
    if (deep && moves.some((k) => /^(rotate[XY]|z)$/.test(k)))
      out.push(["transformPerspective", num(deep)]);
    return out;
  };

  const timing = (m: Motion, inRound = false): Entry[] => {
    const out: Entry[] = [
        ["duration", num(m.dur, 3)],
        ["ease", easeOf(m)],
      ],
      loop = loopOf(m);
    if (m.step) {
      const n = m.members.length,
        last = Math.max(...m.members.map((a, i) => a.k ?? i)),
        // GSAP spreads `each` over the whole list, even when it starts in the middle and goes both ways
        gap = num(
          m.from === "center" || m.from === "edges"
            ? (m.step * last) / (n - 1)
            : m.step,
          3,
        );
      if (!m.from) out.push(["stagger", gap]);
      else if (m.from === "custom")
        out.push([
          "stagger",
          `(i) => [${inPage(m)
            .map((a) => a.k ?? 0)
            .join(", ")}][i] * ${gap}`,
        ]);
      else
        out.push([
          "stagger",
          object([
            ["each", gap],
            ["from", str(m.from)],
          ]),
        ]);
    }
    if (loop && !inRound) {
      out.push([
        "repeat",
        loop.times ? String(loop.times * (loop.yoyo ? 2 : 1) - 1) : "-1",
      ]);
      if (loop.yoyo) out.push(["yoyo", "true"]);
      if (loop.wait) out.push(["repeatDelay", num(loop.wait, 3)]);
    }
    return out;
  };

  /** What it was left at by the move before this one, on the same element. */
  const before = (m: Motion, p: Prop) =>
    list
      .filter(
        (o) =>
          o !== m &&
          o.start < m.start &&
          o.members[0].layer === m.members[0].layer &&
          o.drawn?.each[0] === m.drawn?.each[0] &&
          o.members[0].props[p],
      )
      .sort((a, b) => b.start - a.start)[0]?.members[0].props[p]![1];
  const close = (a?: Value, b?: Value) =>
    typeof a === "number" && typeof b === "number"
      ? Math.abs(a - b) < 0.01
      : a !== undefined && String(a) === String(b);

  /** One motion as a call, without what it's called on. */
  const calls = (
    m: Motion,
    more: Entry[] = [],
    pad = "",
    inRound = false,
    target?: string,
  ) => {
    const sel =
      target ??
      (m.drawn
        ? targetsOf(m).length > 1
          ? `[${targetsOf(m).join(", ")}]`
          : targetsOf(m)[0]
        : m.host
          ? `document.querySelector(${str(m.host)}).shadowRoot.querySelectorAll(${str(m.selector)})`
          : str(m.selector));
    if (m.keys)
      return (Object.entries(m.keys) as [Plain, number[]][]).map(([p, k]) => {
        const at: Entry[] = [];
        for (let i = 0; i < k.length; i += 2)
          at.push([
            str(`${num(k[i] * 100, 1)}%`),
            object([[NAMES[p] ?? p, num(k[i + 1])]], "", 0),
          ]);
        return `to(${sel}, ${object(
          [
            ["keyframes", object([...at, ["easeEach", str("none")]], pad, 99)],
            ["duration", num(m.dur, 3)],
            ...more,
          ],
          pad,
        )}`;
      });
    const props = m.members[0].props,
      keys = Object.keys(props) as Prop[],
      rest = [...timing(m, inRound), ...more];
    const ends = keys.every(
        (k) =>
          k === "dash" ||
          m.members.every((a) => close(a.props[k]![1], REST[k])),
      ),
      starts = keys.every((k) => {
        const left = before(m, k),
          from = props[k]![0];
        return left !== undefined ? close(left, from) : close(from, REST[k]);
      });
    if (starts)
      return [`to(${sel}, ${object([...values(m, 1), ...rest], pad)}`];
    // before a click or a hover it already looks the way it starts
    if (ends && !scene.who && !keys.some((k) => before(m, k) !== undefined))
      return [`from(${sel}, ${object([...values(m, 0), ...rest], pad)}`];
    return [
      `fromTo(${sel}, ${object(values(m, 0), pad, 60)}, ${object([...values(m, 1), ...rest], pad, 60)}`,
    ];
  };

  const said = new Set<string>();
  const wide = (m: Motion) =>
    m.drawn
      ? meant(m).filter((l) => !said.has(l) && said.add(l))
      : m.hidden === "gone"
        ? [
            `// the click puts ${m.selector} on the page, so this has to run after that`,
          ]
        : /::(before|after)$/.test(m.selector)
          ? [
              `// GSAP can’t reach ${m.selector.match(/::\w+$/)![0]}, so this needs an element of its own. The CSS code works as it is`,
            ]
          : m.frame
            ? [`// this belongs to the page inside ${m.frame}`]
            : m.host
              ? [
                  `// inside ${m.host}. If its shadow root is closed, this has to go in there as well`,
                ]
              : m.extra
                ? [
                    `// this also finds ${m.extra} other${m.extra > 1 ? "s" : ""} that didn’t move like this, so narrow it down`,
                  ]
                : [];

  /** Where a scroll starts and ends, moved along when someone changed it. */
  const triggerOf = (m: Motion, pin: boolean): Entry[] => {
    const on = m.on!,
      out: Entry[] = [],
      old = was?.find((o) => o.id === m.id) ?? m,
      scroll = scene.by === "scroll",
      px = scene.pace ?? 0,
      d = scroll ? Math.round((m.start - old.start) * px) : 0,
      e = scroll ? Math.round((m.start + m.dur - old.start - old.dur) * px) : 0,
      moved = (s: string, by: number) =>
        by ? s.replace(" ", `${by < 0 ? "-=" : "+="}${Math.abs(by)} `) : s;
    if (on.trigger) {
      out.push(
        ["trigger", str(on.trigger)],
        ["start", str(moved(on.start!, d))],
      );
      if (on.end)
        out.push([
          "end",
          str(
            on.end.startsWith("+=")
              ? `+=${+on.end.slice(2) + e - d}`
              : moved(on.end, e),
          ),
        ]);
    } else {
      out.push(["start", String((on.y ?? 0) + d)]);
      if (on.to !== undefined) out.push(["end", String(on.to + e)]);
    }
    if (on.scrub) out.push(["scrub", String(on.scrub)]);
    if (pin) out.push(["pin", "true"]);
    return out;
  };

  // several moves that make up one round belong together
  const rounds = roundsOf(list),
    done = new Set<Motion>();
  const round = (m: Motion, target?: string): string[] | null => {
    const all = [...rounds.values()].find((l) => l.includes(m));
    if (!all) return null;
    all.forEach((o) => done.add(o));
    const first = Math.min(...all.map((o) => o.start)),
      loop = loopOf(m)!;
    return [
      `gsap.timeline(${object([
        ["repeat", loop.times ? String(loop.times - 1) : "-1"],
        ...(loop.wait ? ([["repeatDelay", num(loop.wait, 3)]] as Entry[]) : []),
      ])})`,
      ...all.flatMap((o) =>
        calls(o, [], "  ", true, target).map(
          (c) => `  .${c}, ${num(o.start - first, 3)})`,
        ),
      ),
    ];
  };

  const body: string[] = [];
  let pinned: string | undefined;
  const pinNow = (m: Motion) => {
    const now = !!m.on?.pin && m.on.trigger !== pinned;
    if (now) pinned = m.on!.trigger;
    if (m.on) plugins.add("ScrollTrigger");
    return now;
  };
  const alone = (m: Motion): string[] => {
    if (done.has(m)) return [];
    const r = round(m);
    if (r) return [...wide(m), r.join("\n") + ";"];
    const { on } = m;
    if (on?.each) {
      plugins.add("ScrollTrigger");
      return [
        ...wide(m),
        `gsap.utils.toArray(${str(m.selector)}).forEach((el) => {`,
        ...calls(
          m,
          [
            [
              "scrollTrigger",
              object([
                ["trigger", "el"],
                ["start", str(on.start!)],
              ]),
            ],
          ],
          "  ",
          false,
          "el",
        ).map((c) => `  gsap.${c});`),
        "});",
      ];
    }
    const more: Entry[] = on
      ? [["scrollTrigger", object(triggerOf(m, pinNow(m)), "", 40)]]
      : [];
    // on its own it doesn't need its place in the timeline, only how long it waits
    if (on && scene.by !== "scroll" && m.start > 0.02)
      more.unshift(["delay", num(m.start, 3)]);
    // the scroll says how long it takes
    const call = calls(m, more);
    return [
      ...wide(m),
      ...call.map((c) => {
        const text = `gsap.${c});`;
        return scene.by === "scroll"
          ? text.replace(/duration: [\d.]+,\s*/, "")
          : text;
      }),
    ];
  };

  if (scene.who) {
    // one timeline that runs forwards and back again
    const name = str(scene.who.selector),
      it = scene.who.each ? "it" : undefined;
    const lines = [
      ...new Set(list.flatMap(wide)),
      "const tl = gsap.timeline({ paused: true });",
      ...list
        .filter((m) => m.hidden && m.hidden !== "gone")
        .map(
          (m) =>
            `tl.set(${str(m.selector)}, ${m.hidden === "display" ? `{ display: ${str(m.shown!)} }` : '{ visibility: "visible" }'}, 0);`,
        ),
      ...list.flatMap((m) => {
        if (done.has(m)) return [];
        const r = round(m, it);
        return r
          ? [
              `tl.add(\n${r.map((l) => `  ${l}`).join("\n")},\n  ${num(m.start, 3)},\n);`,
            ]
          : calls(m, [], "", false, it).map(
              (c) => `tl.${c}, ${num(m.start, 3)});`,
            );
      }),
      ...(it ? [] : ["", `const it = document.querySelector(${name});`]),
      ...(scene.by === "hover"
        ? [
            'it.addEventListener("mouseenter", () => tl.play());',
            'it.addEventListener("mouseleave", () => tl.reverse());',
          ]
        : [
            "let open = false;",
            'it.addEventListener("click", () => {',
            "  open = !open;",
            "  if (open) tl.play();",
            "  else tl.reverse();",
            "});",
          ]),
    ];
    body.push(
      ...(it
        ? [
            `document.querySelectorAll(${name}).forEach((it) => {`,
            ...lines.map((l) => l.replace(/^(?=.)/gm, "  ")),
            "});",
          ]
        : lines),
    );
  } else if (single || scene.by === "scroll")
    for (const m of list) body.push(...alone(m), ...(single ? [] : [""]));
  else {
    // one timeline for everything that's set off by the same thing
    const groups = new Map<string, Motion[]>();
    for (const m of list) {
      const key = m.on?.each
        ? m.id
        : JSON.stringify(m.on && [m.on.trigger, m.on.start, m.on.y]);
      groups.set(key, [...(groups.get(key) ?? []), m]);
    }
    let n = 0;
    for (const all of groups.values()) {
      const { on } = all[0];
      if (on?.each || (on && all.length === 1)) {
        body.push(...alone(all[0]), "");
        continue;
      }
      const tl = n++ ? `tl${n}` : "tl";
      if (on) plugins.add("ScrollTrigger");
      body.push(
        `const ${tl} = gsap.timeline(${on ? object([["scrollTrigger", object(triggerOf(all[0], false), "", 50)]]) : ""});`,
      );
      for (const m of all) {
        if (done.has(m)) continue;
        const r = round(m);
        body.push(
          ...wide(m),
          ...(r
            ? [
                `${tl}.add(\n${r.map((l) => `  ${l}`).join("\n")},\n  ${num(m.start, 3)},\n);`,
              ]
            : calls(m).map((c) => `${tl}.${c}, ${num(m.start, 3)});`)),
        );
      }
      body.push("");
    }
  }
  while (body.at(-1) === "") body.pop();
  const head = [
    ...(plugins.size
      ? [`gsap.registerPlugin(${[...plugins].join(", ")});`]
      : []),
    ...[...paths].map(([d, name]) => `CustomEase.create("${name}", "${d}");`),
  ];
  return [...head, ...(head.length ? [""] : []), ...body].join("\n");
}
