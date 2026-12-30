// How long a line is, and where you are after so many metres of it.

export const measure = (pts) => {
  const d = [0]
  for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return d
}
export function along(r, at) {
  const d = Math.min(Math.max(at, 0), r.d[r.d.length - 1])
  let a = 0
  let b = r.d.length - 1
  while (b - a > 1) {
    const m = (a + b) >> 1
    if (r.d[m] > d) b = m
    else a = m
  }
  const t = (d - r.d[a]) / (r.d[b] - r.d[a] || 1)
  return [r.pts[a][0] + (r.pts[b][0] - r.pts[a][0]) * t, r.pts[a][1] + (r.pts[b][1] - r.pts[a][1]) * t]
}
