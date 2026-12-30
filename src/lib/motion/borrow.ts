import { toGsap } from "./code";
import { isFilter, loopOf, offsetOf, RAW_HZ } from "./play";
import { toReact } from "./react";
import { toStyles } from "./styles";
import type { Layer, Motion, Plain, Prop, Scene, Value, Values } from "./types";
import { strays, toScript } from "./waapi";

/**
 * Takes a move from the page it was recorded on and puts it on other elements. Lengths, easings and the order stay as
 * they are. How far it goes is fitted, and what belongs to the old element (its size, its colour) stays behind.
 */

export type When = "load" | "seen" | "hover" | "scroll";
export type Way = "above" | "below" | "left" | "right";
export type Wish = {
  selector: string;
  when?: When;
  /** px, when it shouldn't be what fits */
  travel?: number;
  way?: Way;
  /** seconds from one to the next */
  gap?: number;
};
/** inline: text in a line, which a transform does nothing to */
export type Size = {
  w: number;
  h: number;
  inline?: boolean;
  /** how far it has to go to be out of the window */
  out?: Record<Way, number>;
};

export type Borrowed = {
  /** the scene it makes on the other page, for the code and for playing it */
  scene: Scene;
  selector: string;
  when: When;
  /** what it can be set off by, the most likely first */
  whens: When[];
  /** seconds on the sheet it was taken from where it begins and ends */
  from: number;
  to: number;
  /** how far it went there, how far here, and that against its own size there */
  travel?: {
    was: number;
    now: number;
    own: number;
    tall: boolean;
    way: Way;
    /** it was out of the window there, so it is here */
    outside: boolean;
  };
  /** it ends where the element belongs, rather than taking it away from there */
  arrives: boolean;
  /** what can't come along, in words */
  left: string[];
};

const NONE: Partial<Record<Prop, number>> = {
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
/** these are shares, so they get divided where the others get taken away */
const SHARE = /^(scale[XY]|opacity|brightness|contrast|saturate)$/;
const STAYS: [RegExp, string][] = [
  [/^(background|color|border|fill|stroke)$/, "the colours"],
  [/^(width|height|radius|spacing)$/, "the change in size"],
  [/^dash$/, "the line that gets drawn"],
  [/^(css|attr)\./, "the parts that only fit that element"],
  [/^clip$/, "the shape it’s cut to"],
];
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
/** What a clip-path is made of when it's the same on an element of any size. */
const stretches = (shape?: string) =>
  !!shape && !/#(px|em|rem|vw|vh)/.test(shape) && !/path\(/.test(shape);

/** Everything the thing this belongs to does around the same time, itself included. */
export function together(m: Motion, scene: Scene): Motion[] {
  const layer = m.members[0].layer,
    end = (o: Motion) => (o.loop ? Infinity : o.start + o.dur),
    all = scene.motions
      .filter((o) => o.members[0].layer === layer && fits(o))
      .sort((a, b) => a.start - b.start),
    out = new Set([m]);
  for (let grew = true; grew;) {
    grew = false;
    for (const o of all)
      if (
        !out.has(o) &&
        [...out].some((q) => o.start < end(q) + 0.12 && q.start < end(o) + 0.12)
      ) {
        out.add(o);
        grew = true;
      }
  }
  return all.filter((o) => out.has(o));
}

/** Whether there's anything in it another element could do. */
export const fits = (m: Motion) =>
  !m.drawn &&
  (m.kind === "tween" || !!m.keys) &&
  Object.keys(m.keys ?? m.members[0].props).some((p) => p in NONE);

const WAYS: Record<Way, [number, number]> = {
  above: [0, -1],
  right: [1, 0],
  below: [0, 1],
  left: [-1, 0],
};
const wayOf = (x: number, y: number): Way =>
  Math.abs(x) > Math.abs(y)
    ? x < 0
      ? "left"
      : "right"
    : y < 0
      ? "above"
      : "below";

/** Each one's place in the order, counted in gaps. */
function places(n: number, from: Motion["from"]): number[] {
  const mid = (n - 1) / 2,
    out = Array.from({ length: n }, (_, i) =>
      from === "end"
        ? n - 1 - i
        : from === "center"
          ? Math.abs(i - mid)
          : from === "edges"
            ? mid - Math.abs(i - mid)
            : i,
    ),
    least = Math.min(...out);
  return out.map((v) => v - least);
}

/**
 * `motions` are the moves of one thing, with whatever was changed on the sheet. `was` is the same as it was recorded,
 * so the sheet they came from says when it all starts.
 */
export function borrow(
  motions: Motion[],
  was: Motion[],
  scene: Scene,
  targets: Size[],
  wish: Wish,
): Borrowed {
  const { selector } = wish,
    n = Math.max(1, targets.length),
    layer = scene.layers.find((l) => l.id === motions[0].members[0].layer)!,
    begin = Math.min(...was.map((m) => m.start)),
    moved = scene.by === "scroll",
    mouse = scene.by === "hover" || scene.by === "click",
    left = new Set<string>(),
    // the old name is about something else
    name =
      selector
        .split(/[\s>+~]+/)
        .at(-1)!
        .replace(/[^a-zA-Z0-9]+/g, " ")
        .trim() || "Piece";

  // where each value starts and where it ends up over all of the moves
  const ends = new Map<Prop, [number, number]>(),
    keep = new Map<Motion, Prop[]>();
  for (const m of motions) {
    const mine: Prop[] = [];
    for (const p of Object.keys(m.members[0].props) as Prop[]) {
      const v = m.members[0].props[p]!;
      if (p === "clip" && stretches(layer.shape)) {
        mine.push(p);
        continue;
      }
      if (!(p in NONE) || typeof v[0] !== "number") {
        left.add(STAYS.find(([r]) => r.test(p))?.[1] ?? "the rest of it");
        continue;
      }
      mine.push(p);
      const e = ends.get(p);
      ends.set(p, [e?.[0] ?? v[0], v[1] as number]);
    }
    for (const [p, k] of Object.entries(m.keys ?? {}) as [Plain, number[]][])
      if (p in NONE) ends.set(p, [ends.get(p)?.[0] ?? k[1], k[k.length - 1]]);
    keep.set(m, mine);
  }
  const all = [...ends],
    gone = near(ends.get("opacity")?.[1] ?? 1, 0),
    starts = all.every(([p, [a]]) => near(a, NONE[p]!)),
    // there and back for ever: it belongs where it began
    turns = motions.some((m) => m.loop),
    arrives = !starts && !gone && !turns,
    /** what the element looks like when nothing is going on, in the old page's numbers */
    rest = new Map(
      all.map(([p, [a, b]]) => {
        const v = near(b, NONE[p]!)
          ? b
          : near(a, NONE[p]!)
            ? a
            : arrives
              ? b
              : a;
        return [p, SHARE.test(p) && near(v, 0) ? NONE[p]! : v];
      }),
    ),
    based = (p: Prop, v: number) => {
      const r = rest.get(p) ?? NONE[p]!;
      if (SHARE.test(p)) return v / r;
      return isFilter(p) ? Math.max(0, v - r) : v - r;
    };

  // the furthest it's ever away from where it belongs
  let far: [number, number] = [0, 0];
  const point = (x: number, y: number) => {
    if (Math.hypot(x, y) > Math.hypot(...far)) far = [x, y];
  };
  const spot = (side: 0 | 1, m: Motion) => {
    const v = (p: "x" | "y") => {
      const e = m.members[0].props[p] as [number, number] | undefined;
      return e ? based(p, e[side]) : 0;
    };
    point(v("x"), v("y"));
  };
  for (const m of motions) {
    spot(0, m);
    spot(1, m);
    for (const p of ["x", "y"] as const)
      for (let i = 1; i < (m.keys?.[p]?.length ?? 0); i += 2) {
        const v = based(p, m.keys![p]![i]);
        point(p === "x" ? v : 0, p === "y" ? v : 0);
      }
  }
  const went = Math.hypot(...far),
    way = wayOf(...far),
    tall = way === "above" || way === "below",
    [lx, ly, lw, lh] = layer.rect,
    // its middle is in the window when it's at home, and nothing of it is when it's away. A fade hides that anyway
    visible = !(ends.get("opacity") ?? [1]).some((v) => v < 0.05),
    [mx, my] = [lx + lw / 2, ly + lh / 2 - scene.y],
    outside =
      visible &&
      mx > 0 &&
      mx < scene.width &&
      my > 0 &&
      my < scene.height &&
      (lx + lw + far[0] <= 0 ||
        lx + far[0] >= scene.width ||
        ly + lh + far[1] <= scene.y ||
        ly + far[1] >= scene.y + scene.height),
    // one distance for all of them, so it's the one furthest in that decides
    leave = outside
      ? Math.max(0, ...targets.map((t) => t.out?.[wish.way ?? way] ?? 0))
      : 0,
    own = went / Math.max(1, tall ? lh : lw),
    size = targets[0] && (tall ? targets[0].h : targets[0].w),
    // far enough to be out of the window if it was, otherwise less on something smaller and never further than there
    fit = leave
      ? Math.ceil(leave / 10) * 10
      : Math.min(went, size ? own * size : went),
    travel = wish.travel ?? (fit < 10 ? +fit.toFixed(1) : Math.round(fit)),
    by = went > 0.5 ? travel / went : 1,
    // turned a quarter, a half or not at all, so a curve in its path stays one
    [ax, ay] = WAYS[way],
    [tx, ty] = WAYS[wish.way ?? way],
    cos = ax * tx + ay * ty,
    sin = ax * ty - ay * tx,
    turned = (x: number, y: number): [number, number] => [
      (x * cos - y * sin) * by,
      (x * sin + y * cos) * by,
    ];
  const swapped = Math.abs(sin) > 0.5;

  const gapOf = (m: Motion) => {
    if (m.step !== undefined) return m.step;
    const at = m.members.map((_, i) => offsetOf(m, i));
    return at.length > 1 ? Math.max(...at) / (at.length - 1) : 0;
  };
  const whens: When[] = moved
      ? ["scroll"]
      : mouse && !arrives && !gone
        ? ["hover", "load", "seen"]
        : motions[0].on
          ? ["seen", "load"]
          : ["load", "seen"],
    when = wish.when && whens.includes(wish.when) ? wish.when : whens[0];

  const moves = motions.map((m): Motion => {
    const props: Partial<Record<Prop, [Value, Value]>> = {},
      old = m.members[0].props;
    for (const p of keep.get(m)!) {
      if (p === "x" || p === "y") continue;
      props[p] =
        p === "clip"
          ? old[p]!
          : (old[p]!.map((v) => +based(p, v as number).toFixed(4)) as [
              number,
              number,
            ]);
    }
    if (old.x || old.y) {
      const at = [0, 1].map((s) =>
          turned(
            old.x ? based("x", old.x[s] as number) : 0,
            old.y ? based("y", old.y[s] as number) : 0,
          ),
        ),
        pair = (k: 0 | 1): [number, number] => [
          +at[0][k].toFixed(2),
          +at[1][k].toFixed(2),
        ];
      if (swapped ? old.y : old.x) props.x = pair(0);
      if (swapped ? old.x : old.y) props.y = pair(1);
    }
    const keys: Motion["keys"] = {};
    for (const [p, k] of Object.entries(m.keys ?? {}) as [Plain, number[]][]) {
      if (!(p in NONE)) continue;
      const flat = p === "x" || p === "y",
        to = flat && swapped ? (p === "x" ? "y" : "x") : p;
      keys[to] = k.map((v, i) => {
        if (i % 2 === 0) return v;
        const b = based(p, v);
        if (!flat) return +b.toFixed(4);
        const [x, y] = p === "x" ? turned(b, 0) : turned(0, b);
        return +(to === "x" ? x : y).toFixed(2);
      });
    }
    // each one waits for its own mouse
    const alone = when === "hover",
      gap = alone ? 0 : (wish.gap ?? gapOf(m)),
      order = places(n, m.from),
      loop = loopOf(m);
    return {
      id: m.id,
      name,
      selector,
      kind: m.kind,
      loop,
      start: +Math.max(0, m.start - begin).toFixed(3),
      dur: m.dur,
      ease: m.ease,
      ...(n > 1 && !alone && { step: gap }),
      ...(n > 1 &&
        !alone &&
        /^(end|center|edges)$/.test(m.from ?? "") && { from: m.from }),
      ...(m.keys && { keys }),
      ...(when === "seen" && {
        on: { trigger: selector, start: "top 80%" },
      }),
      ...(when === "scroll" && {
        on: {
          trigger: selector,
          start: "top 80%",
          end: `+=${Math.round(m.dur * (scene.pace ?? 1))}`,
          scrub: m.on?.scrub || true,
        },
      }),
      ...(when === "hover" && { within: "self" as const }),
      members: order.map((k, i) => ({
        layer: i,
        at: +(k * gap).toFixed(4),
        k,
        props: props as Motion["members"][number]["props"],
      })),
    };
  });
  if (moved && motions.some((m) => m.on?.pin))
    left.add("the page holding still for it");

  const shown = new Set<Prop>([
      ...moves.flatMap((m) => [
        ...(Object.keys(m.members[0].props) as Prop[]),
        ...(Object.keys(m.keys ?? {}) as Prop[]),
      ]),
    ]),
    end: Values = {};
  for (const p of shown)
    if (p === "clip") end.clip = layer.end.clip;
    else end[p as Plain] = NONE[p];
  const last = Math.max(
    ...moves.map(
      (m) =>
        m.start +
        (m.loop ? (loopOf(m)?.period ?? m.dur) * 2 : m.dur) +
        Math.max(...m.members.map((a) => a.at)),
    ),
  );
  const layers = Array.from({ length: n }, (_, i): Layer => {
    const { w, h } = targets[i] ?? { w: 200, h: 200 },
      raw: Layer["raw"] = {};
    for (const m of moves)
      for (const [p, k] of Object.entries(m.keys ?? {}) as [Plain, number[]][])
        raw[p] = pointed(k, m.start + m.members[i].at, m.dur, last);
    return {
      id: i,
      parent: null,
      rect: [0, 0, w, h],
      clip: null,
      origin: [w / 2, h / 2],
      ...(layer.pivot?.css && { pivot: { css: layer.pivot.css } }),
      wipe: false,
      ...(shown.has("clip") && { box: [0, 0, w, h], shape: layer.shape }),
      ...(layer.deep && { deep: layer.deep }),
      init: end,
      end,
      ...(Object.keys(raw).length && { raw }),
      img: "",
    };
  });
  return {
    selector,
    when,
    whens,
    arrives,
    from: begin,
    to: begin + last,
    left: [...left],
    travel:
      went > 0.5
        ? {
            was: went,
            now: travel,
            own,
            tall,
            way: wish.way ?? way,
            outside: leave > 0,
          }
        : undefined,
    scene: {
      y: 0,
      width: scene.width,
      height: scene.height,
      length: last,
      plate: "",
      ...(when === "hover" && {
        by: "hover" as const,
        who: {
          name: selector,
          selector,
          rect: [0, 0, 0, 0] as [number, number, number, number],
          each: n > 1,
        },
      }),
      ...(when === "scroll" && {
        by: "scroll" as const,
        from: 0,
        pace: scene.pace,
      }),
      layers,
      motions: moves,
    },
  };
}

/** A list of points as samples, the way the sheet keeps what no easing explains. */
function pointed(k: number[], start: number, dur: number, last: number) {
  const out: number[] = [];
  for (let i = 0; i <= Math.ceil(last * RAW_HZ); i++) {
    const x = Math.min(1, Math.max(0, (i / RAW_HZ - start) / dur));
    let j = 0;
    while (j < k.length - 4 && k[j + 2] < x) j += 2;
    const e = k.length > 2 ? (x - k[j]) / (k[j + 2] - k[j] || 1) : 0;
    out.push(k.length > 2 ? k[j + 1] + (k[j + 3] - k[j + 1]) * e : k[1]);
  }
  return out;
}

const indent = (s: string, by = "  ") => s.replace(/^(?=.)/gm, by);

/** Code for all four, the way it can go into the other page as it is. */
export function borrowedCode({ scene, selector, when }: Borrowed): string[] {
  const list = scene.motions,
    only =
      "This one follows the scroll. ScrollTrigger is what makes that work anywhere on a page, so take the GSAP code.",
    ask = { single: list.length === 1 };
  // easings have one name for the whole page, and there may be more than one move from here on it
  const mark = scene.motions[0].name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    lines = toGsap(list, scene, ask)
      .replace(/"curve(\d+[a-z]+)"/g, `"${mark}-$1"`)
      .split("\n"),
    // the plugins and curves go first, the rest only runs for people who don't mind things moving
    head = lines.filter((l) => /^(gsap\.registerPlugin|CustomEase\.)/.test(l)),
    body = lines
      .filter((l) => !head.includes(l))
      .join("\n")
      .trim(),
    gsap = [
      ...head,
      ...(head.length ? [""] : []),
      'gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {',
      indent(body),
      "});",
    ].join("\n");
  if (when === "scroll")
    return [gsap, `/* ${only} */`, `// ${only}`, `// ${only}`];
  const many = list.some((m) => m.step),
    css = [
      ...(many
        ? [
            `/* each one needs to know its place: style="--i: 0", style="--i: 1" and so on */`,
          ]
        : []),
      "@media (prefers-reduced-motion: no-preference) {",
      indent(
        toStyles(list, scene).replace(
          /^\/\* --i is its place[^\n]*\*\/\n/gm,
          "",
        ),
      ),
      "}",
      ...(when === "seen"
        ? [
            "",
            "/* and this puts .seen on them:",
            `new IntersectionObserver((all) => all.forEach((e) => {`,
            `  if (e.isIntersecting) document.querySelectorAll(${JSON.stringify(selector)}).forEach((el) => el.classList.add("seen"));`,
            `}), { rootMargin: "0px 0px -20% 0px" }).observe(document.querySelector(${JSON.stringify(selector)})${strays(list) ? ".parentElement" : ""});`,
            "*/",
          ]
        : []),
    ].join("\n");
  return [
    gsap,
    css,
    toReact(list, scene),
    [
      'if (matchMedia("(prefers-reduced-motion: no-preference)").matches) {',
      indent(toScript(list, scene, ask)),
      "}",
    ].join("\n"),
  ];
}
