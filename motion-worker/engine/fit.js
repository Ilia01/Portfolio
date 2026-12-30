// Turns a sampled track into: start, duration, from, to, easing.
const P = Math.PI,
  inout = (f) => (x) => (x < 0.5 ? f(2 * x) / 2 : 1 - f(2 - 2 * x) / 2),
  out = (f) => (x) => 1 - f(1 - x);
const fam = (n, f) => ({
  [n + ".in"]: f,
  [n + ".out"]: out(f),
  [n + ".inOut"]: inout(f),
});
const bo = (x) =>
  x < 1 / 2.75
    ? 7.5625 * x * x
    : x < 2 / 2.75
      ? 7.5625 * (x -= 1.5 / 2.75) * x + 0.75
      : x < 2.5 / 2.75
        ? 7.5625 * (x -= 2.25 / 2.75) * x + 0.9375
        : 7.5625 * (x -= 2.625 / 2.75) * x + 0.984375;
const backIn = (s) => (x) => x * x * ((s + 1) * x - s);
const elOut = (a, p) => {
  const p1 = a >= 1 ? a : 1,
    p2 = p / (a < 1 ? a : 1),
    p3 = (p2 / (2 * P)) * (Math.asin(1 / p1) || 0),
    k = (2 * P) / p2;
  return (x) =>
    x === 1 ? 1 : p1 * 2 ** (-10 * x) * Math.sin((x - p3) * k) + 1;
};
const NAMED = {
  none: (x) => x,
  ...fam("power1", (x) => x ** 2),
  ...fam("power2", (x) => x ** 3),
  ...fam("power3", (x) => x ** 4),
  ...fam("power4", (x) => x ** 5),
  ...fam("sine", (x) => (x === 1 ? 1 : 1 - Math.cos((x * P) / 2))),
  ...fam("expo", (x) => 2 ** (10 * (x - 1)) * x + x ** 6 * (1 - x)),
  ...fam("circ", (x) => 1 - Math.sqrt(Math.max(0, 1 - x * x))),
  ...fam("back", backIn(1.70158)),
  ...fam("bounce", (x) => 1 - bo(1 - x)),
  "elastic.out": elOut(1, 0.3),
};
const bez = (a, b, c, d) => (x) => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0,
    hi = 1,
    u = x;
  for (let i = 0; i < 24; i++) {
    const w = 1 - u,
      q = 3 * w * w * u * a + 3 * w * u * u * c + u * u * u - x;
    if (q < 1e-7 && q > -1e-7) break;
    q < 0 ? (lo = u) : (hi = u);
    const g = 3 * w * w * a + 6 * w * u * (c - a) + 3 * u * u * (1 - c),
      n = u - q / g;
    u = n > lo && n < hi ? n : (lo + hi) / 2;
  }
  return 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u * u * d + u ** 3;
};
const spring = (w, z) => (x) => {
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z);
    return (
      1 -
      Math.exp(-z * w * x) *
        (Math.cos(wd * x) + ((z * w) / wd) * Math.sin(wd * x))
    );
  }
  return 1 - Math.exp(-w * x) * (1 + w * x);
};
function nm(f, x0, st, it = 220) {
  const n = x0.length;
  let S = [
    x0,
    ...x0.map((_, i) => x0.map((v, j) => (i === j ? v + st[j] : v))),
  ].map((x) => [f(x), x]);
  for (let k = 0; k < it; k++) {
    S.sort((a, b) => a[0] - b[0]);
    if (S[n][0] - S[0][0] < 1e-9) break;
    const c = x0.map(
        (_, j) => S.slice(0, n).reduce((s, v) => s + v[1][j], 0) / n,
      ),
      at = (q) => c.map((v, j) => v + q * (S[n][1][j] - v));
    const r = at(-1),
      fr = f(r);
    if (fr < S[0][0]) {
      const e = at(-2),
        fe = f(e);
      S[n] = fe < fr ? [fe, e] : [fr, r];
    } else if (fr < S[n - 1][0]) S[n] = [fr, r];
    else {
      const q = at(0.5),
        fq = f(q);
      if (fq < S[n][0]) S[n] = [fq, q];
      else
        S = S.map((v, i) =>
          i ? ((z) => [f(z), z])(v[1].map((w, j) => (w + S[0][1][j]) / 2)) : v,
        );
    }
  }
  return S.sort((a, b) => a[0] - b[0])[0];
}
// Levenberg–Marquardt polish: residuals f(x) -> array, numeric Jacobian
function lm(f, x, ok, it = 40) {
  let r = f(x),
    c = r.reduce((a, b) => a + b * b, 0),
    mu = 1e-3;
  const n = x.length;
  for (let k = 0; k < it && c > 1e-13; k++) {
    const J = x.map((_, j) => {
      const h = 1e-5,
        y = [...x];
      y[j] += h;
      const q = f(y);
      return q.map((v, i) => (v - r[i]) / h);
    });
    const A = J.map((a, i) =>
        J.map(
          (b, j) =>
            a.reduce((s, v, m) => s + v * b[m], 0) * (i === j ? 1 + mu : 1) +
            (i === j ? 1e-12 : 0),
        ),
      ),
      g = J.map((a) => -a.reduce((s, v, m) => s + v * r[m], 0));
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let j = i + 1; j < n; j++)
        if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
      [A[i], A[m]] = [A[m], A[i]];
      [g[i], g[m]] = [g[m], g[i]];
      for (let j = i + 1; j < n; j++) {
        const q = A[j][i] / A[i][i];
        for (let l = i; l < n; l++) A[j][l] -= q * A[i][l];
        g[j] -= q * g[i];
      }
    }
    const d = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--)
      d[i] =
        (g[i] - A[i].reduce((s, v, l) => (l > i ? s + v * d[l] : s), 0)) /
        A[i][i];
    const y = x.map((v, i) => v + d[i]);
    if (d.some((v) => !isFinite(v)) || !ok(y)) {
      mu *= 8;
      if (mu > 1e8) break;
      continue;
    }
    const q = f(y),
      e = q.reduce((a, b) => a + b * b, 0);
    if (e < c) {
      const small = c - e < 1e-15;
      x = y;
      r = q;
      c = e;
      mu = Math.max(mu / 6, 1e-9);
      if (small) break;
    } else {
      mu *= 6;
      if (mu > 1e8) break;
    }
  }
  return [Math.sqrt(c / r.length), x];
}
const dense = (T, last) => {
  const m = new Map(T);
  const o = [];
  let v = T[0][1];
  for (let f = T[0][0]; f <= last; f++) {
    if (m.has(f)) v = m.get(f);
    o.push(v);
  }
  const r = Math.max(...o) - Math.min(...o);
  for (let i = 1; i < o.length - 1; i++)
    if (
      Math.abs(o[i - 1] - o[i + 1]) < r * 0.002 &&
      Math.abs(o[i] - o[i - 1]) > r * 0.2
    )
      o[i] = o[i - 1];
  return { f0: T[0][0], v: o };
};
function segments(T, hz, gap = 5) {
  const { f0, v } = dense(T, T[T.length - 1][0]);
  const S = [];
  let a = -1,
    still = 0;
  for (let i = 1; i <= v.length; i++) {
    const mv = i < v.length && v[i] !== v[i - 1];
    if (mv) {
      if (a < 0) a = i - 1;
      still = 0;
    } else if (a >= 0 && (++still >= gap || i === v.length)) {
      const e = i - still;
      if (e - a >= 4)
        S.push({ t0: (a + f0) / hz, t1: (e + f0) / hz, v: v.slice(a, e + 1) });
      else S.push({ jump: true, t0: (a + f0) / hz, v: [v[a], v[e]] });
      a = -1;
      still = 0;
    }
  }
  return S;
}
function fit(seg, hz) {
  const { v } = seg,
    n = v.length,
    from = v[0],
    to = v[n - 1],
    range = Math.max(...v) - Math.min(...v);
  if (Math.abs(to - from) < range * 0.05)
    return {
      kind: "returns",
      start: seg.t0,
      dur: (n - 1) / hz,
      from,
      to,
      peak: v.reduce(
        (a, b) => (Math.abs(b - from) > Math.abs(a - from) ? b : a),
        from,
      ),
    };
  const p = v.map((x) => (x - from) / (to - from)),
    D = (n - 1) / hz,
    idx =
      p.length > 70
        ? [...Array(70)].map((_, i) => Math.round((i * (n - 1)) / 69))
        : p.map((_, i) => i);
  // last frame that is still measurably short of its final value: the motion ends after it
  let q1 = n - 1;
  while (q1 > 0 && Math.abs(1 - p[q1]) < 3e-5) q1--;
  const E1 = q1 / hz;
  // every other sample is enough while searching
  const some = idx.length > 40 ? idx.filter((_, i) => i % 2 === 0) : idx;
  const err = (E, s, d, at = idx) => {
    if (
      d < D * 0.5 ||
      d > D * 1.9 ||
      s < -0.5 * D ||
      s > 0.04 + D * 0.05 ||
      s + d < E1
    )
      return 9;
    let e = 0;
    for (const i of at) {
      const x = (i / hz - s) / d;
      e += ((x <= 0 ? 0 : x >= 1 ? 1 : E(x)) - p[i]) ** 2;
    }
    return Math.sqrt(e / at.length);
  };
  // a rough look at every named ease first, so only the likely ones get fitted
  const likely = Object.entries(NAMED)
    .map(([k, E]) => {
      let least = 9;
      for (const q of [1, 1.06, 1.15, 1.3, 1.5])
        for (const s of [0, -0.05, -0.12])
          least = Math.min(least, err(E, s * D, q * D, some));
      return [least, k, E];
    })
    .sort((a, b) => a[0] - b[0])
    .slice(0, 6);
  const L = [];
  for (const [, k, E] of likely) {
    if (L.length && L[L.length - 1].rms < 1e-4) break;
    // nothing beats 9 when the movement is over almost before it starts
    let b = [9, [0, D]];
    for (const [s, q] of [
      [0, 1],
      [0, 1.15],
      [-0.12 * D, 1.15],
      [-0.1 * D, 1.25],
    ]) {
      const r = nm(
        ([s, d]) => err(E, s, d),
        [s, D * q],
        [1 / hz, D * 0.05],
        90,
      );
      if (r[0] < b[0]) b = r;
    }
    L.push({
      spec: { t: "named", n: k },
      ease: k,
      rms: b[0],
      start: b[1][0],
      dur: b[1][1],
      E,
    });
  }
  L.sort((a, b) => a.rms - b.rms);
  let best = L[0];
  if (best.rms > 0.0008) {
    // no named ease matches: free cubic-bezier, then back/elastic with parameters, then a spring
    const c = [];
    const clip = ([a, , cc]) => a < 0 || a > 1 || cc < 0 || cc > 1;
    for (const s of [
      [0.25, 0.1, 0.25, 1],
      [0.16, 1, 0.3, 1],
      [0.42, 0, 0.58, 1],
      [0.7, 0, 0.84, 0],
      [0.7, 0, 0.3, 1],
    ]) {
      const g = (x) =>
        clip(x.slice(2)) ? 9 : err(bez(...x.slice(2)), x[0], x[1]);
      const rough = (x) =>
        clip(x.slice(2)) ? 9 : err(bez(...x.slice(2)), x[0], x[1], some);
      let r = nm(
        rough,
        [0, D, ...s],
        [1 / hz, D * 0.05, 0.1, 0.1, 0.1, -0.1],
        160,
      );
      r = [g(r[1]), r[1]];
      {
        const res = (x) => {
          const E = bez(...x.slice(2));
          return idx.map((i) => {
            const u = (i / hz - x[0]) / x[1];
            return (u <= 0 ? 0 : u >= 1 ? 1 : E(u)) - p[i];
          });
        };
        const l = lm(res, r[1], (x) => g(x) < 9);
        if (l[0] < r[0]) r = l;
      }
      if (c.some((q) => q.rms < 2e-5)) break;
      c.push({
        spec: { t: "bezier", p: r[1].slice(2).map((q) => +q.toFixed(3)) },
        ease: `cubic-bezier(${r[1]
          .slice(2)
          .map((q) => +q.toFixed(2))
          .join(", ")})`,
        rms: r[0],
        start: r[1][0],
        dur: r[1][1],
        E: bez(...r[1].slice(2)),
      });
    }
    if (!c.some((q) => q.rms < 3e-4)) {
      for (const [nme, W] of [
        ["in", (f) => f],
        ["out", out],
        ["inOut", inout],
      ]) {
        const r = nm(
          (x) => err(W(backIn(x[2])), x[0], x[1], some),
          [0, D, 2],
          [1 / hz, D * 0.05, 0.6],
        );
        c.push({
          spec: { t: "back", m: nme, s: +r[1][2].toFixed(3) },
          ease: `back.${nme}(${r[1][2].toFixed(2)})`,
          rms: r[0],
          start: r[1][0],
          dur: r[1][1],
          E: W(backIn(r[1][2])),
        });
      }
      for (const q of [0.2, 0.3, 0.5, 0.75]) {
        const r = nm(
          (x) =>
            x[2] < 1 || x[3] < 0.1
              ? 9
              : err(elOut(x[2], x[3]), x[0], x[1], some),
          [0, D, 1.05, q],
          [1 / hz, D * 0.05, 0.2, 0.05],
          300,
        );
        c.push({
          spec: {
            t: "elastic",
            a: +r[1][2].toFixed(3),
            p: +r[1][3].toFixed(3),
          },
          ease: `elastic.out(${r[1][2].toFixed(2)}, ${r[1][3].toFixed(2)})`,
          rms: r[0],
          start: r[1][0],
          dur: r[1][1],
          E: elOut(r[1][2], r[1][3]),
        });
      }
      for (const [w, z] of [
        [8, 0.9],
        [14, 0.5],
        [25, 0.3],
        [12, 0.2],
      ]) {
        const r = nm(
          (x) =>
            x[0] <= 0 || x[1] <= 0.02 || x[1] > 1.3
              ? 9
              : err(spring(x[0], x[1]), x[2], D, some),
          [w, z, 0],
          [w * 0.3, 0.15, 1 / hz],
          300,
        );
        const W = r[1][0] / D,
          Z = r[1][1];
        c.push({
          spec: { t: "spring", w: +r[1][0].toFixed(3), z: +Z.toFixed(3) },
          ease: `spring(stiffness ${(W * W).toFixed(0)}, damping ${(2 * Z * W).toFixed(1)})`,
          rms: r[0],
          start: r[1][2],
          dur: D,
          E: spring(r[1][0], Z),
        });
      }
    }
    c.sort((a, b) => a.rms - b.rms);
    if (c[0].rms < best.rms * 0.7) best = c[0];
  }
  if (best.rms > 0.01)
    return {
      kind: "unexplained",
      start: seg.t0,
      dur: D,
      from,
      to,
      rms: best.rms,
    }; // never present a bad fit as an answer
  return {
    kind: "tween",
    start: seg.t0 + best.start,
    dur: best.dur,
    from,
    to,
    ease: best.ease,
    spec: best.spec,
    rms: best.rms,
    E: best.E,
    alt: L.slice(0, 3).map((l) => [l.ease, +l.rms.toFixed(4)]),
  };
}
const sig = (v) => {
  const f = v[0],
    d = v[v.length - 1] - f;
  if (!d) return null;
  const n = v.length;
  let k = n + ":";
  for (let i = 1; i < 12; i++)
    k += ((v[Math.round((i * (n - 1)) / 12)] - f) / d).toFixed(3) + ",";
  return k;
};
/** Places where one move may end and the next begin: turning points and sudden changes of speed. */
function corners(v, most = 8) {
  const range = Math.max(...v) - Math.min(...v),
    d = v.slice(1).map((x, i) => x - v[i]),
    C = [];
  for (let i = 3; i < v.length - 4; i++) {
    const before = (d[i - 2] + d[i - 3]) / 2,
      after = (d[i + 1] + d[i + 2]) / 2,
      bend = Math.abs(after - before),
      // how much the speed was already changing on either side
      usual =
        Math.abs(d[i - 2] - d[i - 3]) + Math.abs(d[i + 2] - d[i + 1]) + 1e-9;
    const turn = d[i - 1] * d[i] <= 0 && before * after < 0;
    if (turn || bend > usual * 2.5)
      C.push({ i, w: bend / range + (turn ? 0.02 : 0) });
  }
  const kept = [];
  for (const c of C.sort((a, b) => b.w - a.w))
    if (kept.length < most && kept.every((k) => Math.abs(k - c.i) > 3))
      kept.push(c.i);
  return kept.sort((a, b) => a - b);
}
/** Reads a movement that no single easing fits as the fewest moves, one after another, that do fit. */
function split(seg, hz, budget) {
  const { v, t0 } = seg,
    at = [0, ...corners(v), v.length - 1],
    n = at.length;
  if (n < 3 || budget.fits < (n * (n - 1)) / 2) return null;
  const best = Array(n).fill(null);
  best[0] = [];
  for (let b = 1; b < n; b++)
    for (let a = 0; a < b; a++) {
      if (!best[a] || at[b] - at[a] < 4 || (a === 0 && b === n - 1)) continue;
      if (best[b] && best[b].length <= best[a].length + 1) continue;
      const part = { t0: t0 + at[a] / hz, v: v.slice(at[a], at[b] + 1) };
      budget.fits--;
      const r = fit(part, hz);
      if (r.kind === "tween") best[b] = [...best[a], [part, r]];
    }
  const got = best[n - 1],
    long = got && got.map(([p]) => (p.v.length - 1) / hz);
  // many tiny pieces fit anything, and explain nothing
  if (!got || Math.max(...long) < 0.15 || v.length / hz / got.length < 0.1)
    return null;
  return got;
}
/**
 * `only` keeps it to the elements with these numbers. After `ms` it stops looking for easings, and the rest is
 * played back from its samples.
 */
function analyse(rec, only, ms = Infinity) {
  const t0 = Date.now();
  const out = [],
    budget = { fits: 900 },
    cache = new Map();
  for (const [k, T] of Object.entries(rec.tracks)) {
    const [i, prop] = k.split("|");
    if (only && !only.has(+i)) continue;
    const base = { el: rec.els[i].name, text: rec.els[i].text, i: +i, prop },
      S = segments(T, rec.hz),
      known = new Map(),
      loops = [];
    for (let a = 0; a < S.length; a++) {
      const s = S[a];
      if (s.jump) {
        out.push({
          ...base,
          kind: "jump",
          start: s.t0,
          from: s.v[0],
          to: s.v[1],
        });
        continue;
      }
      const key = sig(s.v);
      let r = known.get(s) || (key && cache.get(key));
      if (r)
        r = {
          ...r,
          start: s.t0 + r.lead,
          from: s.v[0],
          to: s.v[s.v.length - 1],
        };
      else {
        r =
          Date.now() - t0 > ms
            ? {
                kind: "unexplained",
                start: s.t0,
                dur: (s.v.length - 1) / rec.hz,
                from: s.v[0],
                to: s.v[s.v.length - 1],
              }
            : fit(s, rec.hz);
        const parts =
          r.kind !== "tween" &&
          Date.now() - t0 < ms &&
          split(s, rec.hz, budget);
        if (parts) {
          S.splice(a--, 1, ...parts.map(([part]) => part));
          for (const [part, q] of parts)
            known.set(part, { ...q, lead: q.start - part.t0 });
          continue;
        }
        if (key) cache.set(key, { ...r, lead: r.start - s.t0 });
      }
      const L = loops.find(
        (l) =>
          Math.abs(l.dur - r.dur) < 0.03 &&
          l.ease === r.ease &&
          Math.abs(l.from - r.from) < l.span * 0.02 &&
          Math.abs(l.to - r.to) < l.span * 0.02,
      );
      if (L) {
        L.repeats = (L.repeats || 1) + 1;
        continue;
      }
      const o = { ...base, ...r, span: Math.max(...s.v) - Math.min(...s.v) };
      delete o.lead;
      loops.push(o);
      out.push(o);
    }
  }
  const by = new Map();
  for (const o of out)
    if (o.kind === "tween") {
      const k = o.i;
      by.has(k) ? by.get(k).push(o) : by.set(k, [o]);
    }
  for (const g of by.values())
    for (const o of g)
      for (const q of g)
        if (
          q !== o &&
          Math.abs(q.start - o.start) < 2 / rec.hz &&
          q.dur > o.dur * 1.01 &&
          q.dur < o.dur * 1.35
        ) {
          let e = 0;
          for (let x = 0; x <= 1.0001; x += 0.02) {
            const t = x * q.dur;
            e = Math.max(
              e,
              Math.abs(q.E(x) - (t >= o.dur ? 1 : o.E(t / o.dur))),
            );
          }
          if (e < 0.012)
            Object.assign(o, {
              start: q.start,
              dur: q.dur,
              ease: q.ease,
              spec: q.spec,
              E: q.E,
            });
        }
  return out.sort((a, b) => a.start - b.start);
}
module.exports = {
  analyse,
  fit,
  segments,
  NAMED,
  bez,
  spring,
  elOut,
  backIn,
  out,
  inout,
};
