import { num, str } from "./code";
import { cssEase, toCss } from "./css";
import { easeFn } from "./ease";
import { driver, meant, steps, targetsOf } from "./inside";
import { loopOf, roundsOf } from "./play";
import { slotsOf } from "./slots";
import { registered, state } from "./styles";
import type { Member, Motion, Scene } from "./types";

/** The same motions with nothing but the browser: element.animate(). */

const camel = (s: string) =>
  s.startsWith("--")
    ? str(s)
    : s.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
/** "opacity: 0.5;" as a pair */
const pair = (line: string): [string, string] => {
  const at = line.indexOf(":");
  return [camel(line.slice(0, at)), line.slice(at + 1, -1).trim()];
};
/** The page's own words for what lets something start. */
const EDGE: Record<string, number> = { top: 0, center: 0.5, bottom: 1 };
const PLACE: Record<string, number> = { top: 0, center: 50, bottom: 100 };
/** "top 80%" as an IntersectionObserver would have it. */
export function sight(start: string) {
  const [edge, at] = start.split(" "),
    down = PLACE[at] ?? parseFloat(at);
  return {
    margin: `0px 0px ${num(down - 100, 1)}% 0px`,
    part: EDGE[edge] ?? 0,
  };
}

/**
 * Whether something starts so far from its place that it would be seen too late, or never, by whoever watches it.
 * Then the element around it is watched instead.
 */
export const strays = (list: Motion[], trigger = list[0].selector) =>
  list.some(
    (m) =>
      m.selector === trigger &&
      m.members.some(({ props: { x, y } }) =>
        [x, y].some((v) => Math.abs((v?.[0] as number) ?? 0) > 100),
      ),
  );

export function toScript(
  motions: Motion[],
  scene: Scene,
  { single }: { single?: boolean } = {},
): string {
  const some = motions.filter((m) => m.kind === "tween" || m.keys),
    // the rest of a round comes with its first move
    rest = new Set(
      [...roundsOf(some.filter((m) => !m.drawn)).values()].flatMap((r) =>
        r.slice(1),
      ),
    ),
    list = some.filter((m) => !rest.has(m));
  if (!list.length)
    return "// Nothing here follows an easing, so there is no code to copy.";
  const scroll = scene.by === "scroll",
    rounds = roundsOf(some.filter((m) => !m.drawn)),
    slots = slotsOf(list.filter((m) => !m.drawn)),
    easing = (m: Motion) => cssEase(m.ease);

  const said = new Set<string>();
  /** The same for something on a canvas: the browser keeps the time, and the numbers get set on every frame. */
  const within = (m: Motion) => {
    const loop = loopOf(m),
      ease = easing(m),
      delay = m.members.map(
        (a) =>
          (m.start + (m.step ? (a.k ?? m.members.indexOf(a)) * m.step : 0)) *
          1000,
      ),
      timing = (start: string) => {
        const t: string[] = [];
        if (scroll) {
          const y = scene.from! + m.start * scene.pace!;
          t.push(
            `scroll: [${Math.round(y)}, ${Math.round(y + m.dur * scene.pace!)}]`,
            "duration: 1000",
          );
        } else {
          t.push(`duration: ${num(m.dur * 1000, 0)}`);
          if (start !== "0") t.push(`delay: ${start}`);
        }
        if (ease !== "linear") t.push(`easing: ${str(ease)}`);
        // the one before it still holds the value where this one starts
        if (
          list.some(
            (o) =>
              o !== m &&
              o.start < m.start &&
              o.drawn?.each[0] === m.drawn!.each[0] &&
              Object.keys(o.members[0].props).some(
                (p) => p in m.members[0].props,
              ),
          )
        )
          t.push('fill: "forwards"');
        if (loop) {
          t.push(
            `iterations: ${loop.times ? loop.times * (loop.yoyo ? 2 : 1) : "Infinity"}`,
          );
          if (loop.yoyo) t.push('direction: "alternate"');
        }
        return t.join(", ");
      },
      notes = meant(m).filter((l) => !said.has(l) && said.add(l));
    if (loop?.wait)
      notes.push(`// between rounds it also rests for ${num(loop.wait)} s`);
    const each = targetsOf(m).map(
      (_, i) => (pad: string) =>
        `${pad}drive({ ${timing(num(delay[i], 0))} }, (p) => {\n${steps(m, i)
          .map((l) => `${pad}  ${l}`)
          .join("\n")}\n${pad}})`,
    );
    return {
      notes,
      call: (pad: string) =>
        each.map((c) => c(pad)).join(scene.who ? ",\n" : ";\n"),
    };
  };
  const one = (
    m: Motion,
  ): { notes: string[]; call: (pad: string, target?: string) => string } => {
    if (m.drawn) return within(m);
    const inPage = [...m.members].sort((a, b) => a.layer - b.layer),
      slot = slots.get(m)!,
      loop = loopOf(m),
      waits = !!loop && ((loop.moves ?? 1) > 1 || !!loop.wait),
      whole = waits ? loop.period : m.dur,
      ends = ([0, 1] as const).map((side) =>
        inPage.map((x) => state(m, x, side, scene, slot, true).map(pair)),
      );
    let many = false;
    /** One keyframe, with a list where each of them has a value of its own. */
    const frame = (side: 0 | 1, more: string[] = []) => {
      const all = ends[side],
        list = all[0].map(([k], i) => {
          const v = all.map((a) => a[i]?.[1] ?? "");
          if (v.every((x) => x === v[0])) return `${k}: ${str(v[0])}`;
          many = true;
          return `${k}: [${v.map(str).join(", ")}][i]`;
        });
      return `{ ${[...list, ...more].join(", ")} }`;
    };
    const ease = easing(m);
    let frames: string[];
    if (m.keys) {
      const [[p, k]] = Object.entries(m.keys) as [string, number[]][];
      frames = [];
      for (let i = 0; i < k.length; i += 2) {
        const props = { [p]: [k[i + 1], k[i + 1]] } as Member["props"];
        const css = state(m, { ...inPage[0], props }, 0, scene, slot, true).map(
          pair,
        );
        frames.push(
          `{ ${[...css.map(([a, b]) => `${a}: ${str(b)}`), `offset: ${num(k[i], 3)}`].join(", ")} }`,
        );
      }
    } else if ((rounds.get(m)?.length ?? 1) > 1) {
      const all = rounds.get(m)!;
      frames = all.flatMap((o, i) => {
        const x = [...o.members].sort((a, b) => a.layer - b.layer)[0],
          since = o.start - m.start,
          end = Math.min(whole, since + o.dur),
          next = (all[i + 1]?.start ?? m.start + whole) - m.start,
          put = (side: 0 | 1, t: number, more: string[] = []) =>
            `{ ${[
              ...state(o, x, side, scene, slot, true)
                .map(pair)
                .map(([a, b]) => `${a}: ${str(b)}`),
              `offset: ${num(Math.min(1, t / whole), 4)}`,
              ...more,
            ].join(", ")} }`;
        return [
          put(0, since, [`easing: ${str(easing(o))}`]),
          ...(next - end > 0.012 || i === all.length - 1 ? [put(1, end)] : []),
          ...(i === all.length - 1 && whole - end > 0.004
            ? [put(1, whole)]
            : []),
        ];
      });
    } else if (waits) {
      const at = (t: number) => `offset: ${num(Math.min(1, t / whole), 4)}`,
        timed = (e: string) => `easing: ${str(e)}`,
        turn = m.dur + (loop.wait ?? 0);
      frames = [frame(0, [timed(ease)])];
      if (loop.yoyo)
        frames.push(
          frame(1, [at(m.dur)]),
          frame(1, [
            at(turn),
            timed(toCss((x) => 1 - easeFn(m.ease)(1 - x)).value),
          ]),
          frame(0, [at(turn + m.dur)]),
          frame(0),
        );
      else frames.push(frame(1, [at(m.dur)]), frame(1));
    } else frames = [frame(0), frame(1)];

    const time: string[] = [],
      [selector, part] = m.selector.split(/(?=::(?:before|after)$)/);
    if (part) time.push(`pseudoElement: ${str(part)}`);
    if (scroll) {
      const y = scene.from! + m.start * scene.pace!;
      time.push(
        "timeline: new ScrollTimeline()",
        `rangeStart: ${str(`${Math.round(y)}px`)}`,
        `rangeEnd: ${str(`${Math.round(y + m.dur * scene.pace!)}px`)}`,
      );
    } else {
      time.push(`duration: ${num(whole * 1000, 0)}`);
      const start = num(m.start * 1000, 0);
      if (m.step) {
        many = true;
        const place = m.from
          ? `[${inPage.map((a) => a.k ?? 0).join(", ")}][i]`
          : "i";
        time.push(
          `delay: ${start === "0" ? "" : `${start} + `}${place} * ${num(m.step * 1000, 0)}`,
        );
      } else if (start !== "0") time.push(`delay: ${start}`);
    }
    if (!waits && !m.keys && ease !== "linear")
      time.push(`easing: ${str(ease)}`);
    if (loop) {
      time.push(
        `iterations: ${loop.times ? loop.times * (loop.yoyo && !waits ? 2 : 1) : "Infinity"}`,
      );
      if (loop.yoyo && !waits) time.push('direction: "alternate"');
    }
    // the one before it still holds the element where this one starts
    time.push(`fill: ${slot.later ? '"forwards"' : '"both"'}`);

    const notes: string[] =
      m.hidden === "gone"
        ? [
            `// the click puts ${m.selector} on the page, so this has to run after that`,
          ]
        : [];
    if (m.extra)
      notes.push(
        `// this also finds ${m.extra} other${m.extra > 1 ? "s" : ""} that didn’t move like this, so narrow it down`,
      );
    if (scroll && m.on?.pin)
      notes.push(
        `// the page holds still for this: position: sticky, in a box ${Math.round(m.dur * scene.pace!)}px taller`,
      );
    const root = m.host
      ? `document.querySelector(${str(m.host)}).shadowRoot`
      : "document";
    if (m.frame) notes.push(`// this belongs to the page inside ${m.frame}`);
    if (m.host)
      notes.push(
        `// inside ${m.host}. If its shadow root is closed, this has to go in there as well`,
      );
    const call = (pad: string, target?: string) => {
      const inner = (p: string) =>
        `animate(\n${p}  [\n${frames.map((f) => `${p}    ${f},`).join("\n")}\n${p}  ],\n${p}  { ${time.join(", ")} },\n${p})`;
      if (target) return `${pad}${target}.${inner(pad)}`;
      if (m.members.length === 1 && !m.extra)
        return `${pad}${root}.querySelector(${str(selector)}).${inner(pad)}`;
      return `${pad}${root}.querySelectorAll(${str(selector)}).forEach((el${many ? ", i" : ""}) =>\n${pad}  el.${inner(`${pad}  `)},\n${pad})`;
    };
    return { notes, call };
  };

  const known = [
    ...(list.some((m) => m.drawn) ? [driver(scroll)] : []),
    ...registered(list.filter((m) => !m.drawn)).map(
      ([name, [syntax, first]]) =>
        `CSS.registerProperty({ name: ${str(name)}, syntax: ${str(syntax)}, inherits: true, initialValue: ${str(first)} });`,
    ),
  ];
  /** As one or more entries of a list. forEach gives nothing back, and these have to be kept. */
  const kept = (m: Motion, call: (pad: string, target?: string) => string) =>
    (m.members.length === 1 && !m.extra) || m.drawn
      ? `${call("  ")},`
      : `  ...Array.from(${m.host ? `document.querySelector(${str(m.host)}).shadowRoot` : "document"}.querySelectorAll(${str(m.selector)}), (el, i) =>\n${call("    ", "el")},\n  ),`;
  if (scene.who) {
    const all = list.map((m) => ({ m, ...one(m) })),
      name = str(scene.who.selector),
      hover = scene.by === "hover";
    const each = !!scene.who.each;
    const lines = [
      ...new Set(all.flatMap((a) => a.notes)),
      ...(each ? [] : [`const it = document.querySelector(${name});`]),
      "const moves = [",
      ...all.map(({ m, call }) =>
        each ? `${call("  ", "it")},` : kept(m, call),
      ),
      "];",
      "for (const m of moves) m.pause();",
      "// forwards, and back from wherever it had got to",
      "const go = (rate) => moves.forEach((m) => (m.updatePlaybackRate(rate), m.play()));",
      ...(hover
        ? [
            'it.addEventListener("mouseenter", () => go(1));',
            'it.addEventListener("mouseleave", () => go(-1));',
          ]
        : [
            "let open = false;",
            'it.addEventListener("click", () => go((open = !open) ? 1 : -1));',
          ]),
    ];
    return [
      ...known,
      ...(each
        ? [
            `document.querySelectorAll(${name}).forEach((it) => {`,
            ...lines.map((l) => l.replace(/^(?=.)/gm, "  ")),
            "});",
          ]
        : lines),
    ].join("\n");
  }

  // whatever is set off by the same thing goes into the same watcher
  const groups = new Map<string, Motion[]>();
  for (const m of list) {
    const key =
      scroll || !m.on
        ? ""
        : m.on.each
          ? m.id
          : JSON.stringify([m.on.trigger, m.on.start, m.on.y]);
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const out: string[] = known.length ? [known.join("\n")] : [];
  let watching = false,
    waiting = false;
  for (const [key, all] of groups) {
    if (!key) {
      for (const m of all) {
        const { notes, call } = one(m);
        out.push([...notes, `${call("")};`].join("\n"));
      }
      continue;
    }
    const on = all[0].on!;
    if (on.each) {
      const m = all[0],
        { notes, call } = one(m),
        { margin, part } = sight(on.start!);
      watching = true;
      out.push(
        [
          ...notes,
          `document.querySelectorAll(${str(m.selector)}).forEach((el, i) =>`,
          `  seen(el${strays(all) ? ".parentElement" : ""}, ${str(margin)}, ${part}, [`,
          `${call("    ", "el")},`,
          "  ]),",
          ");",
        ].join("\n"),
      );
      continue;
    }
    const parts = all.map(one),
      notes = [...new Set(parts.flatMap((p) => p.notes))],
      body = parts.map((p, i) => kept(all[i], p.call));
    if (on.trigger) {
      const { margin, part } = sight(on.start!);
      watching = true;
      out.push(
        [
          ...notes,
          `seen(document.querySelector(${str(on.trigger)})${strays(all, on.trigger) ? ".parentElement" : ""}, ${str(margin)}, ${part}, [`,
          ...body,
          "]);",
        ].join("\n"),
      );
    } else {
      waiting = true;
      out.push([...notes, `past(${on.y}, [`, ...body, "]);"].join("\n"));
    }
  }
  if (waiting)
    out.unshift(
      `// holds them where they start until the page is this far down
function past(y, moves) {
  for (const m of moves) m.pause();
  addEventListener("scroll", function go() {
    if (scrollY < y) return;
    removeEventListener("scroll", go);
    for (const m of moves) m.play();
  });
}`,
    );
  if (watching)
    out.unshift(
      `// holds them where they start until this much of it is inside the window
function seen(el, rootMargin, threshold, moves) {
  for (const m of moves) m.pause();
  new IntersectionObserver(
    ([e], watch) => {
      // the first look comes at once, and it may be further up already
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      watch.disconnect();
      for (const m of moves) m.play();
    },
    { rootMargin, threshold },
  ).observe(el);
}`,
    );
  return out.join(single ? "\n" : "\n\n");
}
