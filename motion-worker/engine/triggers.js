// Works out which ScrollTrigger start and end somebody would have written, from where the page was scrolled to when
// a movement began and where things lie on the page.

// how people place things in the window, the usual ones first
const COMMON = [
  [80, 0],
  [100, 0.5],
  [50, 0.6],
  [0, 0.6],
  [75, 0.8],
  [85, 0.8],
  [90, 0.8],
  [70, 0.9],
  [60, 1],
  [20, 1],
  [95, 1.3],
  [65, 1.4],
  [40, 1.4],
  [30, 1.4],
  [25, 1.5],
  [10, 1.6],
];
const WORD = { 0: "top", 50: "center", 100: "bottom" };
const EDGES = [
  ["top", 0, 0],
  ["center", 0.5, 1.6],
  ["bottom", 1, 1.9],
];
const inWindow = (p) => WORD[p] ?? `${p}%`;

/** Everything `lo` to `hi` could mean: which edge of which element was where in the window. */
function* readings(chain, lo, hi, vh, moved) {
  for (const [level, c] of chain.slice(0, 6).entries())
    for (const [edge, part, cost] of EDGES) {
      // a trigger is measured where the animation has put it, not where it ends up
      const y = c.top + part * c.height + (c.own ? moved : 0),
        a = ((y - hi) / vh) * 100,
        b = ((y - lo) / vh) * 100;
      for (const [p, rare] of COMMON)
        if (p >= a - 0.4 && p <= b + 0.4)
          yield {
            c,
            edge,
            p,
            // a trigger is usually something with a name
            cost:
              cost +
              rare +
              level * 0.9 +
              (/nth-child|\*/.test(c.name ?? ":nth-child") ? 2.5 : 0),
          };
    }
}

/** Something that ran on its own once the page got somewhere between lo and hi. */
function place(chain, lo, hi, vh, moved) {
  // the page was scrolled this far when it began, a step late at most
  const best = [...readings(chain, lo, hi, vh, moved)].sort(
    (a, b) => a.cost - b.cost,
  )[0];
  if (best)
    return {
      trigger: best.c.name,
      layer: best.c.i,
      start: `${best.edge} ${inWindow(best.p)}`,
    };
  return { y: Math.round(hi) };
}

/**
 * Several of the same kind that began one after another while the page moved. When each of them began as it got to
 * the same place in the window, it isn't a stagger, each one waits for itself.
 */
function eachItsOwn(list, vh) {
  const tops = list.map((m) => m.chain[0]?.top);
  if (tops.some((t) => t === undefined)) return null;
  if (Math.max(...tops) - Math.min(...tops) < 40) return null;
  let a = -Infinity,
    b = Infinity;
  for (const [k, m] of list.entries()) {
    const y = tops[k] + m.moved;
    a = Math.max(a, ((y - m.hi) / vh) * 100);
    b = Math.min(b, ((y - m.lo) / vh) * 100);
  }
  const p = COMMON.filter(([p]) => p >= a - 0.6 && p <= b + 0.6)[0];
  return p ? `top ${inWindow(p[0])}` : null;
}

/** Something that followed the scroll from y0 to y1. */
function between(chain, pinned, y0, y1, vh, moved) {
  const slack = 5,
    list = pinned ? [pinned, ...chain.filter((c) => c !== pinned)] : chain;
  const starts = [...readings(list, y0 - slack, y0 + slack, vh, moved)],
    ends = [...readings(list, y1 - slack, y1 + slack, vh, moved)];
  let best;
  for (const s of starts)
    for (const e of ends) {
      if (s.c !== e.c) continue;
      const cost = s.cost + e.cost - (e.edge === "bottom" ? 1.4 : 0);
      if (!best || cost < best.cost)
        best = { cost, s, end: `${e.edge} ${inWindow(e.p)}` };
    }
  const far = Math.round(y1 - y0),
    whole = Math.round(far / 50) * 50;
  for (const s of starts) {
    // a set distance, "+=1200"
    const cost = s.cost + (Math.abs(whole - far) < slack ? 2.4 : 5);
    if (!best || cost < best.cost + (pinned && !best.far ? 3 : 0))
      best = {
        cost,
        s,
        far: true,
        end: `+=${Math.abs(whole - far) < slack ? whole : far}`,
      };
  }
  const px = { y: Math.max(0, Math.round(y0)), to: Math.round(y1) };
  if (!best) return px;
  return {
    ...px,
    trigger: best.s.c.name,
    layer: best.s.c.i,
    start: `${best.s.edge} ${inWindow(best.s.p)}`,
    end: best.end,
  };
}
module.exports = { place, between, eachItsOwn };
