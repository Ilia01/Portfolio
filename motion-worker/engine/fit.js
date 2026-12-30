// Finds the easing behind one movement: start, duration, from, to and the curve in between.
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
  ...fam("elastic", (x) => 1 - elOut(1, 0.3)(1 - x)),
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
/** A spring let go at 0 and pulled to 1. w and z are its speed and damping, v how fast it was already going. */
const spring =
  (w, z, v = 0) =>
  (x) => {
    if (x >= 1) return 1;
    const a = z * w;
    if (Math.abs(z - 1) < 1e-4) return 1 - Math.exp(-w * x) * (1 + (w - v) * x);
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z);
      return (
        1 -
        Math.exp(-a * x) *
          (Math.cos(wd * x) + ((a - v) / wd) * Math.sin(wd * x))
      );
    }
    const q = w * Math.sqrt(z * z - 1),
      A = (a + q - v) / (2 * q);
    return 1 - A * Math.exp((q - a) * x) - (1 - A) * Math.exp((-q - a) * x);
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
      let e = i - still;
      const least =
          (Math.max(...v.slice(a, e + 1)) - Math.min(...v.slice(a, e + 1))) *
          0.02,
        d = (k) => Math.abs(v[k + 1] - v[k]),
        /** One step far bigger than the ones next to it: it was put there, and moves from there on. */
        leap = (k, one, two) =>
          d(one) > 0 &&
          d(two) > 0 &&
          d(k) > least &&
          d(k) > 4 * Math.max(d(one), d(two)) &&
          (d(k) > 20 * d(one) || (v[k + 1] - v[k]) * (v[one + 1] - v[one]) < 0);
      if (e - a >= 6 && leap(a, a + 1, a + 2)) {
        S.push({ jump: true, t0: (a + f0) / hz, v: [v[a], v[a + 1]] });
        a++;
      }
      let after;
      if (e - a >= 6 && leap(e - 1, e - 2, e - 3)) {
        after = { jump: true, t0: (e - 1 + f0) / hz, v: [v[e - 1], v[e]] };
        e--;
      }
      if (e - a >= 4)
        S.push({ t0: (a + f0) / hz, t1: (e + f0) / hz, v: v.slice(a, e + 1) });
      else S.push({ jump: true, t0: (a + f0) / hz, v: [v[a], v[e]] });
      if (after) S.push(after);
      a = -1;
      still = 0;
    }
  }
  return S;
}
/**
 * The spring behind a movement. It never quite gets there, libraries stop it once it's close enough, so the last sample
 * says nothing about it.
 */
function asSpring(p, hz, D, idx) {
  const at = idx.filter((i) => i < p.length - 1),
    ok = ([w, z, s, v = 0]) =>
      w > 0.5 &&
      w < 400 &&
      z > 0.02 &&
      z < 6 &&
      Math.abs(s) < 2.5 / hz &&
      Math.abs(v) < 80,
    off = ([w, z, s, v]) => {
      const E = spring(w, z, v);
      return at.map((i) => E(Math.max(0, (i / hz - s) / D)) - p[i]);
    },
    rms = (x) => {
      if (!ok(x)) return 9;
      const r = off(x);
      return Math.sqrt(r.reduce((a, b) => a + b * b, 0) / r.length);
    },
    best = (seeds, st) => {
      let b = [9];
      for (const x of seeds) {
        let r = nm(rms, x, st(x), 160);
        if (r[0] > 0.2) continue;
        const l = lm(off, r[1], ok);
        if (l[0] < r[0]) r = l;
        if (r[0] < b[0]) b = r;
        if (b[0] < 2e-4) break;
      }
      return b;
    };
  // how often it swings past tells how fast it is
  let swings = 0;
  for (let i = 1; i < p.length - 1; i++)
    if ((p[i] - 1) * (p[i - 1] - 1) < 0 && Math.abs(p[i] - p[i - 1]) > 1e-4)
      swings++;
  const seeds = [
    ...(swings ? [[Math.PI * (swings + 0.5), 0.35, 0]] : []),
    ...[
      [8, 0.9],
      [14, 0.5],
      [25, 0.3],
      [12, 0.2],
      [10, 1.6],
    ].map((q) => [...q, 0]),
  ];
  let r = best(seeds, (x) => [x[0] * 0.3, 0.15, 1 / hz]);
  if (r[0] > 4e-4) {
    // something was pushing it when it was let go
    const from = r[0] < 9 ? [r[1], ...seeds] : seeds,
      q = best(
        from.flatMap((x) => [
          [...x, 3],
          [...x, -3],
        ]),
        (x) => [x[0] * 0.3, 0.15, 1 / hz, 2],
      );
    if (q[0] < r[0] * 0.5) r = q;
  }
  if (r[0] === 9) return null;
  const [w, z, s, v = 0] = r[1];
  let spec = { w, z, v },
    miss = r[0],
    start = s;
  // the numbers somebody typed. How heavy it is can't be seen, twice the weight on twice the spring moves the same
  const k = (w / D) ** 2,
    c = (2 * z * w) / D;
  typed: for (const a of [50, 10, 5, 1])
    for (const b of [10, 5, 1, 0.5]) {
      const K = Math.round(k / a) * a,
        C = Math.round(c / b) * b;
      if (!K || !C || Math.abs(K - k) > k * 0.03 || Math.abs(C - c) > c * 0.03)
        continue;
      const W = Math.sqrt(K) * D,
        Z = C / (2 * Math.sqrt(K)),
        q = nm(
          ([s, v]) => rms([W, Z, s, v]),
          [s, v],
          [0.3 / hz, v ? v * 0.05 : 0],
          60,
        );
      if (q[0] < miss * 1.5 + 3e-4) {
        spec = { w: W, z: Z, v: q[1][1] };
        miss = q[0];
        start = q[1][0];
        break typed;
      }
    }
  // A heavy brake hides the stiffness: all that shows is how slowly it creeps in, and many pairs do that alike. So the
  // roundest pair that does it as well is the likely one.
  if (z > 1.2) {
    let least = 9;
    for (const [a, b] of [
      [100, 10],
      [50, 10],
      [50, 5],
      [10, 5],
    ]) {
      if (least < 9) break;
      for (let K = a; K < k * 1.8; K += a) {
        const C = Math.round((c * K) / k / b) * b;
        if (K < k * 0.55 || !C) continue;
        const W = Math.sqrt(K) * D,
          Z = C / (2 * Math.sqrt(K)),
          q = nm(([s]) => rms([W, Z, s, 0]), [start], [0.3 / hz], 40);
        if (q[0] < Math.min(least, r[0] * 1.6 + 1e-3)) {
          least = q[0];
          spec = { w: W, z: Z, v: 0 };
          miss = q[0];
          start = q[1][0];
        }
      }
    }
  }
  return {
    spec: {
      t: "spring",
      w: +spec.w.toFixed(4),
      z: +spec.z.toFixed(4),
      ...(spec.v && { v: +spec.v.toFixed(3) }),
    },
    rms: miss,
    start,
    dur: D,
    E: spring(spec.w, spec.z, spec.v),
  };
}
/** `noise` is how far off the samples themselves can be, as a part of the whole movement: colours come in whole steps. */
function fit(seg, hz, noise = 0) {
  const { v } = seg,
    n = v.length,
    from = v[0],
    to = v[n - 1],
    range = Math.max(...v) - Math.min(...v);
  if (Math.abs(to - from) < range * 0.05)
    return { kind: "returns", start: seg.t0, dur: (n - 1) / hz, from, to };
  const p = v.map((x) => (x - from) / (to - from)),
    D = (n - 1) / hz,
    idx =
      p.length > 70
        ? [...Array(70)].map((_, i) => Math.round((i * (n - 1)) / 69))
        : p.map((_, i) => i);
  // last frame that is still measurably short of its final value: the motion ends after it
  let q1 = n - 1;
  while (q1 > 0 && Math.abs(1 - p[q1]) < 3e-5 + noise * 1.5) q1--;
  const E1 = q1 / hz;
  // every other sample is enough while searching
  const some = idx.length > 40 ? idx.filter((_, i) => i % 2 === 0) : idx;
  const err = (E, s, d, at = idx) => {
    if (
      d < D * 0.5 ||
      d > D * 1.9 ||
      s < -0.5 * D ||
      s > Math.max(0.04, 1.2 / hz) + D * 0.05 ||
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
      rms: b[0],
      start: b[1][0],
      dur: b[1][1],
      E,
    });
  }
  L.sort((a, b) => a.rms - b.rms);
  let best = L[0];
  if (best.rms > 0.0008 + noise) {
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
          rms: r[0],
          start: r[1][0],
          dur: r[1][1],
          E: elOut(r[1][2], r[1][3]),
        });
      }
      const sp = asSpring(p, hz, D, idx);
      if (sp) c.push(sp);
    }
    c.sort((a, b) => a.rms - b.rms);
    // elastic.out is a spring that gets a push, so both fit. The one with less to say about it is right
    const plain =
      c[0].spec.v && c.find((q) => q.spec.t !== "spring" && q.rms < 1.5e-3);
    if (plain) c.unshift(plain);
    if (c[0].rms < best.rms * 0.7 && c[0].rms < best.rms - noise * 0.3)
      best = c[0];
  }
  if (best.rms > (best.spec.t === "named" ? 0.01 : 0.006) + noise)
    return {
      kind: "unexplained",
      start: seg.t0,
      dur: D,
      from,
      to,
      rms: best.rms,
    }; // never present a bad fit as an answer
  best = tidy(best, (E, s, d) => err(E, s, d), hz, noise);
  return {
    kind: "tween",
    start: seg.t0 + best.start,
    dur: best.dur,
    from,
    to,
    spec: best.spec,
    rms: best.rms,
    E: best.E,
  };
}
/** The ones CSS has words for, and the ones everybody copies from the same few pages. */
const KNOWN = [
  [0.25, 0.1, 0.25, 1],
  [0, 0, 0.58, 1],
  [0.42, 0, 1, 1],
  [0.42, 0, 0.58, 1],
  [0.4, 0, 0.2, 1],
  [0.16, 1, 0.3, 1],
  [0.22, 1, 0.36, 1],
  [0.76, 0, 0.24, 1],
];
/** What someone would have typed: 0.8 and not 0.8013, back.out(1.7) and not 1.6978. Only where it fits as well. */
function tidy(b, err, hz, noise) {
  const near = (v, steps) =>
    steps.map((q) => +(Math.round(v / q) * q).toFixed(4));
  // the start may shift by a frame, that's as well as it can be seen anyway
  const settle = (E, s, d) => {
    let best = [9, s];
    for (let k = -8; k <= 8; k++) {
      const q = s + k / 8 / hz,
        e = err(E, q, d);
      if (e < best[0]) best = [e, q];
    }
    return best;
  };
  const enough = (e) => e < b.rms * 1.4 + 4e-4 + noise * 0.2;
  const t = b.spec.t;
  const other =
    t === "bezier"
      ? [
          ...KNOWN.map((p) => ({ t, p })),
          ...[0.05, 0.01].map((q) => ({
            t,
            p: b.spec.p.map((v) => near(v, [q])[0]),
          })),
        ]
      : t === "back"
        ? [0.5, 0.1].map((q) => ({ ...b.spec, s: near(b.spec.s, [q])[0] }))
        : t === "elastic"
          ? [0.1, 0.05].map((q) => ({
              t,
              a: Math.max(1, near(b.spec.a, [q])[0]),
              p: near(b.spec.p, [q])[0] || q,
            }))
          : [];
  for (const spec of other) {
    const E = curve(spec);
    // clearly another curve
    if (KNOWN.includes(spec.p) && err(E, b.start, b.dur) > 0.05 + b.rms)
      continue;
    const r = nm(
      ([s, d]) => err(E, s, d),
      [b.start, b.dur],
      [1 / hz, b.dur * 0.02],
      60,
    );
    if (enough(r[0])) {
      b = { ...b, spec, E, rms: r[0], start: r[1][0], dur: r[1][1] };
      break;
    }
  }
  if (t !== "spring")
    for (const d of near(b.dur, [0.5, 0.1, 0.05, 0.01])) {
      if (!d || Math.abs(d - b.dur) > Math.max(1.5 / hz, b.dur * 0.02))
        continue;
      const [e, s] = settle(b.E, b.start, d);
      if (enough(e)) {
        b = { ...b, dur: d, start: s, rms: e };
        break;
      }
    }
  return b;
}
/**
 * An element that has just been added can be on its way before it's first seen, so where it really came from has to be
 * worked out. Only believed when a common easing leads back to a value somebody would have typed.
 */
function missed(seg, hz, typed) {
  const { v } = seg,
    n = v.length,
    to = v[n - 1],
    range = Math.max(...v) - Math.min(...v),
    D = (n - 1) / hz;
  if (n < 8 || !range) return null;
  // where it has to come from for this curve to fit best, and how well it does then
  const back = (E, late, d) => {
    if (late < 0 || late > 2.5 / hz || d < D * 0.6 || d > D * 2) return [9, 0];
    let a = 0,
      b = 0;
    const left = v.map((_, i) => 1 - E(Math.min(1, (i / hz + late) / d)));
    left.forEach((q, i) => {
      a += (to - v[i]) * q;
      b += q * q;
    });
    const size = a / (b || 1);
    let e = 0;
    left.forEach((q, i) => (e += (to - size * q - v[i]) ** 2));
    return [Math.sqrt(e / n) / range, to - size];
  };
  let best = null;
  for (const spec of [
    ...KNOWN.map((p) => ({ t: "bezier", p })),
    ...Object.keys(NAMED).map((n) => ({ t: "named", n })),
  ]) {
    const E = curve(spec);
    for (const q of [1, 1.3]) {
      const [rms, [late, dur]] = nm(
        ([a, d]) => back(E, a, d)[0],
        [0.8 / hz, D * q],
        [0.5 / hz, D * 0.1],
        90,
      );
      if (rms < (best?.rms ?? 0.0015)) best = { spec, E, rms, late, dur };
    }
  }
  if (!best || best.late < 0.1 / hz) return null;
  const from = back(best.E, best.late, best.dur)[1],
    round = typed(from);
  if (Math.abs(round - from) > Math.abs(to - from) * 0.02) return null;
  const dur = Math.round(best.dur * 20) / 20;
  return {
    kind: "tween",
    start: seg.t0 - best.late,
    dur: Math.abs(dur - best.dur) < best.dur * 0.02 ? dur : best.dur,
    from: round,
    to,
    spec: best.spec,
    rms: best.rms,
    E: best.E,
  };
}
const common = (e) =>
  e.t === "named" ||
  (e.t === "bezier" && KNOWN.some((k) => k.every((q, i) => q === e.p[i])));
/** The function behind a description of an easing. The page has the same one in src/lib/motion/ease.ts */
function curve(e) {
  if (e.t === "named") return NAMED[e.n];
  if (e.t === "bezier") return bez(...e.p);
  if (e.t === "back")
    return e.m === "out"
      ? out(backIn(e.s))
      : e.m === "inOut"
        ? inout(backIn(e.s))
        : backIn(e.s);
  if (e.t === "elastic") return elOut(e.a, e.p);
  if (e.t === "spring") return spring(e.w, e.z, e.v);
  // GSAP counts the resting places, so steps(8) changes 8 times and holds the last one too
  if (e.t === "steps")
    return (x) => Math.min(e.n, Math.floor(x * (e.n + 1) + 1e-6)) / e.n;
  return through(e.p);
}
/** A smooth line through points x0, y0, x1, y1… */
function through(p) {
  const n = p.length / 2,
    X = (i) => p[2 * i],
    Y = (i) => p[2 * i + 1],
    m = [...Array(n)].map((_, i) => {
      const a = Math.max(0, i - 1),
        b = Math.min(n - 1, i + 1);
      return (Y(b) - Y(a)) / (X(b) - X(a));
    });
  return (x) => {
    if (x <= X(0)) return Y(0);
    if (x >= X(n - 1)) return Y(n - 1);
    let i = 0;
    while (x > X(i + 1)) i++;
    const h = X(i + 1) - X(i),
      t = (x - X(i)) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * Y(i) +
      (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * Y(i + 1) +
      (t3 - t2) * h * m[i + 1]
    );
  };
}
/** A curve that has no name, as few points as it takes to stay within `close` of it. */
function trace(v, close = 0.004, most = 22) {
  const n = v.length - 1,
    keep = [0, n],
    at = () => keep.flatMap((i) => [+(i / n).toFixed(4), +v[i].toFixed(4)]);
  for (;;) {
    const f = through(at());
    let worst = 0,
      w = -1;
    for (let i = 1; i < n; i++) {
      const e = Math.abs(f(i / n) - v[i]);
      if (e > worst && !keep.includes(i)) {
        worst = e;
        w = i;
      }
    }
    if (worst <= close || keep.length >= most || w < 0) return at();
    keep.push(w);
    keep.sort((a, b) => a - b);
  }
}
module.exports = {
  fit,
  missed,
  common,
  segments,
  dense,
  curve,
  trace,
  through,
  NAMED,
  bez,
  spring,
  elOut,
  backIn,
  out,
  inout,
};
