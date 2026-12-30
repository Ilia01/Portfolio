import type { Motion, Prop } from "./types";

/** Code for what's drawn on a canvas. There are no elements in there, so it moves the objects behind the drawing. */

const DEG = Math.PI / 180;
const num = (v: number, d = 4) => String(+v.toFixed(d));
const TURNS: Record<string, string> = {
  rotateX: "x",
  rotateY: "y",
  rotate: "z",
};

/** The object itself without the part of it that moves: "planet" out of "planet.position". */
const root = (target: string) => target.split(".")[0];
export const targetsOf = (m: Motion) => m.drawn!.each;

/** One value the way the object wants it: [name, value], turned into radians and a radius where that's what it has. */
export function inner(
  m: Motion,
  i: number,
  side: 0 | 1,
): [name: string, value: string][] {
  const { by, each } = m.drawn!,
    p = m.members[i].props,
    out: [string, string][] = [];
  for (const k of Object.keys(p) as Prop[]) {
    const v = p[k]![side];
    if (typeof v === "string") out.push([k, JSON.stringify(v)]);
    else if (k in TURNS)
      out.push([
        by === "pixi" || by === "2d" ? "rotation" : TURNS[k],
        num((v as number) * DEG),
      ]);
    else {
      const name = k.replace("gl.", ""),
        w = p["gl.width"],
        h = p["gl.height"];
      if (/^circle/.test(each[i]) && w && h && String(w) === String(h)) {
        if (name === "width") out.push(["r", num((v as number) / 2)]);
        if (/^(width|height)$/.test(name)) continue;
      }
      out.push([name, num(v as number, digits(p[k] as [number, number]))]);
    }
  }
  return out;
}
/** As many digits as it takes, a shader can move by a thousandth. */
const digits = ([a, b]: [number, number]) =>
  Math.min(6, Math.max(2, 3 - Math.floor(Math.log10(Math.abs(b - a) || 1))));

const nth = (s: string) => {
  const n = +(s.match(/\d+$/)?.[0] ?? 1),
    end =
      n % 100 > 10 && n % 100 < 14
        ? "th"
        : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return n === 1 ? "first" : `${n}${end}`;
};
/** What the names in the code stand for. */
export const meant = (m: Motion): string[] =>
  m.frame
    ? [`// this belongs to the page inside ${m.frame}`, ...names(m)]
    : names(m);
function names(m: Motion): string[] {
  const { by, called, each } = m.drawn!,
    all = [...new Set(each.map(root))],
    on = m.selector;
  if (by === "gl")
    return [
      `// uniforms: an object with what the shader on ${on} gets, handed over on every frame`,
    ];
  if (called && all.length === 1)
    return [
      by === "three"
        ? `const ${all[0]} = scene.getObjectByName(${JSON.stringify(called)});`
        : `const ${all[0]} = app.stage.getChildByLabel(${JSON.stringify(called)}, true);`,
    ];
  return all.map((n) => {
    const kind = n.replace(/\d+$/, "");
    if (kind === "camera") return `// ${n}: the camera of the scene on ${on}`;
    if (by === "three" || by === "pixi")
      return `// ${n}: the ${nth(n)} ${kind} in the scene on ${on}`;
    return `// ${n}: an object with the numbers of the ${nth(n)} ${kind} on ${on}, which is drawn again on every frame`;
  });
}

/** Runs something on every frame with how far along it is. The browser does the timing and the easing. */
export const driver = (
  scroll: boolean,
) => `const drive = (${scroll ? "{ scroll: [from, to], ...timing }" : "timing"}, each) => {
  const move = new Animation(
    new KeyframeEffect(null, null, { fill: "both", ...timing }),
  );
  move.${scroll ? "pause" : "play"}();
  (function frame() {
${
  scroll
    ? `    const far = (scrollY - from) / (to - from);
    move.currentTime = timing.duration * Math.min(1, Math.max(0, far));
`
    : ""
}    const p = move.effect.getComputedTiming().progress;
    if (p !== null) each(p);
    requestAnimationFrame(frame);
  })();
  return move;
};`;

/** "planet.position.y = -4 + 4 * p;", a line for each value */
export function steps(m: Motion, i: number): string[] {
  const to = inner(m, i, 1),
    target = targetsOf(m)[i];
  return inner(m, i, 0).map(([k, a], n) => {
    const b = to[n][1];
    if (a.startsWith('"'))
      return `${target}.${k} = \`color-mix(in srgb, ${JSON.parse(a)}, ${JSON.parse(b)} \${p * 100}%)\`;`;
    const by = +b - +a,
      far = Math.abs(by) === 1 ? "p" : `${num(Math.abs(by), 6)} * p`;
    return `${target}.${k} = ${+a ? `${a} ${by < 0 ? "-" : "+"} ` : by < 0 ? "-" : ""}${far};`;
  });
}

const say = (v: number) => {
  const d = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 2 : 3;
  return String(+v.toFixed(d)).replace("-", "−");
};
/** What one of them does, in words. */
export function movesOf(m: Motion): string[] {
  const p = m.members[0].props,
    { part = "" } = m.drawn!,
    out: string[] = [],
    turns = (["rotateX", "rotateY", "rotate"] as const).filter((k) => p[k]);
  if (turns.length)
    out.push(
      `turns ${turns
        .map((k) => {
          const [a, b] = p[k] as [number, number];
          return `${say(Math.abs(b - a))}°${m.drawn!.by === "three" ? ` around ${TURNS[k]}` : ""}`;
        })
        .join(" and ")}`,
    );
  const rest = (Object.keys(p) as Prop[]).filter((k) => k.startsWith("gl.")),
    ends = (k: Prop) => {
      const [a, b] = p[k] as [number, number];
      return `from ${say(a)} to ${say(b)}`;
    },
    same = rest.every((k) => String(p[k]) === String(p[rest[0]]));
  if (part === "scale" && rest.length > 1 && same)
    out.push(
      `${+(p[rest[0]] as number[])[1] > +(p[rest[0]] as number[])[0] ? "grows" : "shrinks"} ${ends(rest[0])}`,
    );
  else if (rest.length) {
    const uniform = part.match(/uniforms\.(\w+)/)?.[1],
      name = (k: Prop) => {
        const n = k.slice(3);
        if (n === "value") return uniform ?? n;
        return uniform ? `${uniform}.${n}` : n;
      },
      verb = part === "position" || /^gl\.[xy]$/.test(rest[0]) ? "moves" : "";
    if (/^gl\.(width|height)$/.test(rest[0]) && same)
      out.push(`changes its size ${ends(rest[0])}`);
    else
      out.push(
        `${verb ? `${verb} ` : "takes "}${rest.map((k) => `${name(k)} ${ends(k)}`).join(" and ")}`,
      );
  }
  if (p.fill) out.push(`goes from ${p.fill[0]} to ${p.fill[1]}`);
  return out;
}
