/**
 * On a slow machine the walk down a page skips places. This puts the values back that would have been read there, from
 * the ones around them: a smooth line in the middle of a move, and at either end the place where the move meets the
 * value it rests at.
 */
module.exports.filled = (T) => {
  const out = [],
    rests = (a, b) => !a || !b || a[1] === b[1],
    slope = (a, b) => (b[1] - a[1]) / (b[0] - a[0]);
  T.forEach((a, j) => {
    out.push(a);
    const b = T[j + 1],
      gap = b && b[0] - a[0];
    if (!b || gap <= 1 || a[1] === b[1]) return;
    const before = T[j - 1],
      after = T[j + 2],
      from = rests(before, a),
      to = rests(b, after);
    for (let k = a[0] + 1; k < b[0]; k++) {
      const t = (k - a[0]) / gap;
      let v = a[1] + (b[1] - a[1]) * t;
      if (from !== to) {
        // at the speed it has on the other side of the gap
        const m = from ? slope(b, after) : slope(before, a),
          line = from ? b[1] + m * (k - b[0]) : a[1] + m * (k - a[0]),
          [lo, hi] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
        if (m * (b[1] - a[1]) > 0 && Math.abs(m * gap) >= hi - lo)
          v = Math.min(hi, Math.max(lo, line));
      } else if (!from) {
        const p = ((slope(before, a) + slope(a, b)) / 2) * gap,
          q = ((slope(a, b) + slope(b, after)) / 2) * gap,
          t2 = t * t,
          t3 = t2 * t;
        v =
          (2 * t3 - 3 * t2 + 1) * a[1] +
          (t3 - 2 * t2 + t) * p +
          (3 * t2 - 2 * t3) * b[1] +
          (t3 - t2) * q;
      }
      out.push([k, v]);
    }
  });
  return out;
};
