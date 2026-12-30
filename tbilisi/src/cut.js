// The cut through the ground: a line across the map that can move, turn and change shape.
const N = 512
export const LONG = 22000

export function openCut(world) {
  const cut = {
    ax: [1, 0], pp: [0, 1], from: -LONG / 2, len: LONG,
    line: new Float32Array(N + 1), // how far back the cut stands, along the way
    now: null, // the place it turns about, its angle, and its shape from there
    open: 0, seen: -1, version: 0,
    shape(p, turn, prof) {
      const f = new Float32Array(N + 1)
      for (let i = 0; i <= N; i++) f[i] = prof((i / N - 0.5) * LONG)
      return { p, turn, f }
    },
    // the shape between two, so the cut can swing round with the camera
    put(a, b = a, go = 1, round = 1) {
      const p = [a.p[0] + (b.p[0] - a.p[0]) * go, a.p[1] + (b.p[1] - a.p[1]) * go]
      const turn = a.turn + (b.turn - a.turn) * round
      const f = a === b ? a.f : a.f.map((x, i) => x + (b.f[i] - x) * go)
      cut.now = { p, turn, f }
      cut.ax = [Math.cos(turn), Math.sin(turn)]
      cut.pp = [-cut.ax[1], cut.ax[0]]
      cut.from = p[0] * cut.ax[0] + p[1] * cut.ax[1] - LONG / 2
      const c = p[0] * cut.pp[0] + p[1] * cut.pp[1]
      for (let i = 0; i <= N; i++) cut.line[i] = c + f[i]
      cut.seen = -1
    },
    // open 0 to 1: it comes in from the near edge of the map
    draw() {
      if (cut.seen === cut.open) return
      cut.seen = cut.open
      cut.version++
      world.setCut([...cut.ax, ...cut.pp], cut.from, cut.len, (s) => (cut.open < 0.001 ? -1e6 : cut.back(s)))
    },
    back(s) {
      const f = Math.min(N - 0.001, Math.max(0, ((s - cut.from) / cut.len) * N))
      const i = f | 0
      return cut.line[i] + (cut.line[i + 1] - cut.line[i]) * (f - i) - (1 - cut.open) * 9500
    },
    // the edge at a point along the way: across the map, and up
    at(s) {
      const c = cut.back(s)
      const u = cut.ax[0] * s + cut.pp[0] * c
      const v = cut.ax[1] * s + cut.pp[1] * c
      return { u, v, top: world.height(u, v) }
    },
    along: (w) => w[0] * cut.ax[0] + w[1] * cut.ax[1],
    across: (w) => w[0] * cut.pp[0] + w[1] * cut.pp[1],
    gone: (w) => cut.across(w) < cut.back(cut.along(w)),
  }
  return cut
}
