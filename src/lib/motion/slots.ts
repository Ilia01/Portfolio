import type { Motion, Prop } from "./types";

/**
 * CSS and element.animate() have one transform for everything. When an element slides on one clock and turns on
 * another, each needs a property of its own, or the last one written wins.
 */

type Own = "translate" | "rotate" | "scale" | "transform";
export type Slot = {
  own?: Own;
  /** something before it left the element where this one starts */
  later: boolean;
};
const TURNS = /^(x|y|z|scale[XY]|rotate[XY]?|skew[XY])$/;
export const isTurn = (p: Prop) => TURNS.test(p);

export function slotsOf(list: Motion[]): Map<Motion, Slot> {
  const out = new Map<Motion, Slot>(),
    lanes = new Map<number, { props: Set<Prop>; all: Motion[] }[]>();
  const sorted = [...list].sort((a, b) => a.start - b.start);
  for (const m of sorted) {
    const props = Object.keys(m.members[0].props) as Prop[],
      layer = m.members[0].layer;
    out.set(m, {
      later: sorted.some(
        (o) =>
          o !== m &&
          o.start < m.start &&
          o.members[0].layer === layer &&
          props.some((p) => p in o.members[0].props),
      ),
    });
    const turns = props.filter(isTurn);
    if (!turns.length) continue;
    const mine = lanes.get(layer) ?? [];
    lanes.set(layer, mine);
    const lane = mine.find((l) => turns.some((p) => l.props.has(p)));
    if (lane) {
      turns.forEach((p) => lane.props.add(p));
      lane.all.push(m);
    } else mine.push({ props: new Set(turns), all: [m] });
  }
  for (const mine of lanes.values()) {
    if (mine.length < 2) continue;
    const free = new Set<Own>(["translate", "rotate", "scale", "transform"]);
    const take = (l: (typeof mine)[number], own: Own) => {
      free.delete(own);
      l.all.forEach((m) => (out.get(m)!.own = own));
    };
    const only = (l: (typeof mine)[number], r: RegExp) =>
      [...l.props].every((p) => r.test(p));
    const rest = mine.filter((l) => {
      for (const [r, own] of [
        [/^[xyz]$/, "translate"],
        [/^rotate$/, "rotate"],
        [/^scale[XY]$/, "scale"],
      ] as const)
        if (only(l, r) && free.has(own)) {
          take(l, own);
          return false;
        }
      return true;
    });
    for (const l of rest) take(l, "transform");
  }
  return out;
}
