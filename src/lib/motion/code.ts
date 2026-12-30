import { easeForGsap } from "./ease";
import type { Motion, Prop } from "./types";

const REST: Record<Prop, number> = {
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  rotate: 0,
  opacity: 1,
  dash: 0,
};
const GSAP_NAME: Record<Prop, string> = {
  x: "x",
  y: "y",
  scaleX: "scaleX",
  scaleY: "scaleY",
  rotate: "rotation",
  opacity: "opacity",
  dash: "drawSVG",
};
const num = (v: number) => String(+v.toFixed(2));

function vars(m: Motion, side: 0 | 1): string[] {
  const p = m.members[0].props;
  const keys = (Object.keys(p) as Prop[]).filter(
    (k) => Math.abs(p[k]![1] - p[k]![0]) > 0.001,
  );
  const uniform =
    p.scaleX && p.scaleY && Math.abs(p.scaleX[side] - p.scaleY[side]) < 0.002;
  return keys.flatMap((k) => {
    if (k === "scaleY" && uniform) return [];
    if (k === "scaleX" && uniform) return [`scale: ${num(p.scaleX![side])}`];
    if (k === "dash") return [`drawSVG: "${side === 0 ? "0%" : "100%"}"`];
    return [`${GSAP_NAME[k]}: ${num(p[k]![side])}`];
  });
}

export function toGsap(motions: Motion[], single = false): string {
  const list = motions.filter((m) => m.kind === "tween");
  if (!list.length)
    return "// Nothing here follows an easing, so there is no code to copy.";
  const paths = new Map<string, string>();
  const plugins = new Set<string>();
  const body = list.map((m) => {
    const e = easeForGsap(m.ease);
    let ease = e.ease;
    if (e.path) {
      if (!paths.has(e.path)) paths.set(e.path, `ease${paths.size + 1}`);
      ease = paths.get(e.path)!;
      plugins.add("CustomEase");
    }
    const p = m.members[0].props;
    if (p.dash) plugins.add("DrawSVGPlugin");
    const atRest = (Object.keys(p) as Prop[]).every(
      (k) => k === "dash" || Math.abs(p[k]![1] - REST[k]) < 0.01,
    );
    const timing = [
      `duration: ${num(m.dur)}`,
      `ease: "${ease}"`,
      ...(m.step ? [`stagger: ${num(m.step)}`] : []),
    ];
    const sel = JSON.stringify(m.selector);
    const call = atRest
      ? `from(${sel}, { ${[...vars(m, 0), ...timing].join(", ")} }`
      : `fromTo(${sel}, { ${vars(m, 0).join(", ")} }, { ${[...vars(m, 1), ...timing].join(", ")} }`;
    return single ? `gsap.${call});` : `tl.${call}, ${num(m.start)});`;
  });
  const head = [
    ...(plugins.size
      ? [`gsap.registerPlugin(${[...plugins].join(", ")});`]
      : []),
    ...[...paths].map(([d, name]) => `CustomEase.create("${name}", "${d}");`),
  ];
  return [
    ...head,
    ...(head.length ? [""] : []),
    ...(single ? [] : ["const tl = gsap.timeline();"]),
    ...body,
  ].join("\n");
}
