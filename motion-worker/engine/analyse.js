// Turns the samples of a whole recording into movements: what moved, from when to when, from where to where, along
// which curve, and whether it repeats.
const {
  fit,
  missed,
  common,
  segments,
  dense,
  curve,
  trace,
  NAMED,
} = require("./fit");

const LIMITS = {
  opacity: [0, 1],
  blur: [0, Infinity],
  grayscale: [0, 1],
  sepia: [0, 1],
  invert: [0, 1],
  brightness: [0, Infinity],
  contrast: [0, Infinity],
  saturate: [0, Infinity],
};
/** Anything that isn't read for every element: "css.mask-size", "attr.cx". */
const isLook = (p) => /^(css|attr)\./.test(p);
const COLOURS = /^(background|color|border|fill|stroke)$/;
/** Position first, looks last: whatever moves an element usually explains how it fades too. */
const ORDER =
  "x y z scaleX scaleY rotate rotateX rotateY skewX skewY width height dash clip blur".split(
    " ",
  );
const rank = (p) => (p === "opacity" ? 99 : (ORDER.indexOf(p) + 50) % 50);
/** Less than this can't be seen. */
const TINY = {
  opacity: 0.015,
  scaleX: 0.002,
  scaleY: 0.002,
  rotate: 0.05,
  rotateX: 0.05,
  rotateY: 0.05,
  skewX: 0.05,
  skewY: 0.05,
  brightness: 0.01,
  contrast: 0.01,
  saturate: 0.01,
  grayscale: 0.01,
  sepia: 0.01,
  invert: 0.01,
  blur: 0.1,
  spacing: 0.05,
};
const tiny = (p) =>
  TINY[p] ?? (isLook(p) ? 0.02 : p.startsWith("gl.") ? 0.012 : 0.4);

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
function split(seg, hz, budget, noise) {
  const { v, t0 } = seg,
    at = [0, ...corners(v), v.length - 1],
    n = at.length;
  if (n < 3 || budget.fits < (n * (n - 1)) / 2) return null;
  const best = Array(n).fill(null);
  best[0] = [];
  const worst = (list) => Math.max(...list.map((r) => r.rms ?? 0));
  for (let b = 1; b < n; b++)
    for (let a = 0; a < b; a++) {
      if (!best[a] || at[b] - at[a] < 4 || (a === 0 && b === n - 1)) continue;
      if (best[b] && best[b].length < best[a].length + 1) continue;
      const part = {
        t0: t0 + at[a] / hz,
        t1: t0 + at[b] / hz,
        v: v.slice(at[a], at[b] + 1),
      };
      budget.fits--;
      const r = fit(part, hz, noise);
      if (r.kind !== "tween") continue;
      const got = [...best[a], r];
      // as few as possible, and out of those the ones that are closest
      if (
        !best[b] ||
        got.length < best[b].length ||
        worst(got) < worst(best[b])
      )
        best[b] = got;
    }
  const got = best[n - 1];
  // many tiny pieces fit anything, and explain nothing
  if (
    !got ||
    Math.max(...got.map((r) => r.dur)) < 0.15 ||
    v.length / hz / got.length < 0.1
  )
    return null;
  return got;
}

/** How long one round takes, in frames, when the samples keep repeating from the start to the end. */
function round(v) {
  const n = v.length,
    range = Math.max(...v) - Math.min(...v);
  const off = (L) => {
    // a value may have jumped back a frame earlier or later, a few samples may disagree
    let sum = 0,
      bad = 0;
    const m = n - L,
      most = 2 + m * 0.03;
    for (let i = 0; i < m; i++) {
      const e = Math.abs(v[i + L] - v[i]) / range;
      if (e > 0.06) {
        if (++bad > most) return 1;
      } else sum += e;
    }
    return sum / m;
  };
  // a spring that dies out repeats itself as well, once it hardly moves
  let end = n;
  while (end > 1 && v[end - 1] === v[end - 2]) end--;
  const lasts = (L) => {
    const one = v.slice(Math.max(0, end - Math.ceil(L)), end);
    return Math.max(...one) - Math.min(...one) > range * 0.7;
  };
  const most = Math.floor(n / 1.45);
  // a round that isn't a whole number of samples long, on a steep part, looks different every time
  const between = (L) => {
    const q = Math.floor(L),
      e = L - q;
    let sum = 0;
    for (let i = 0; i < n - q - 1; i++)
      sum += Math.abs(v[i + q] + (v[i + q + 1] - v[i + q]) * e - v[i]);
    return sum / (n - q - 1) / range;
  };
  for (let L = 10; L <= most; L++) {
    const o = off(L);
    if (o > 0.012) {
      if (o > 0.05 || L > 120) continue;
      let good = null,
        least = 0.012;
      for (let k = -0.5; k <= 1; k += 0.1)
        if (between(L + k) < least) [good, least] = [L + k, between(L + k)];
      if (!good) continue;
      const one = v.slice(0, Math.ceil(good));
      if (
        Math.max(...one) - Math.min(...one) < range * 0.9 ||
        !lasts(good) ||
        n / good < 2.6
      )
        return null;
      return good;
    }
    // the best of the ones around it, then finer over as many rounds as there are
    let best = L;
    for (let q = L + 1; q < L + 6 && q <= most; q++)
      if (off(q) < off(best)) best = q;
    // still for that long, not going round
    const one = v.slice(0, best);
    if (Math.max(...one) - Math.min(...one) < range * 0.9 || !lasts(best))
      return null;
    const times = Math.floor((n * 0.8) / best);
    if (times < 2) return best;
    let far = best * times;
    for (let q = far - times; q <= far + times; q++)
      if (n - q > 10 && off(q) < off(far)) far = q;
    return far / times;
  }
  return null;
}

/** One property of one element, as numbers. A colour or a clip-path is several that move together. */
function gather(tracks, only) {
  const all = new Map();
  for (const [k, T] of Object.entries(tracks)) {
    const [i, p] = k.split("|");
    if (T.length < 2 || (only && !only.has(+i))) continue;
    const [name, part] = p.split(":");
    const el = all.get(+i) || all.set(+i, new Map()).get(+i);
    const one = el.get(name) || el.set(name, { parts: {} }).get(name);
    one.parts[part ?? 0] = T;
    one.many = part !== undefined;
  }
  return all;
}
const at = (T, f) => {
  if (!T) return undefined;
  let lo = 0,
    hi = T.length - 1;
  if (f <= T[0][0]) return T[0][1];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (T[m][0] <= f) lo = m;
    else hi = m - 1;
  }
  return T[lo][1];
};

/**
 * An element that turns or grows around a point of its own choice, but was written down as a turn and a move. That
 * happens to everything in an SVG. Finds the point, counted from the transform-origin, and then the move is gone.
 */
function turningPoints(rec, tracks, only) {
  const out = (rec.pivots ||= new Map()),
    all = new Set(Object.keys(tracks).map((k) => +k.split("|")[0]));
  for (const i of all) {
    if ((only && !only.has(i)) || out.has(i)) continue;
    const T = (p) => tracks[`${i}|${p}`];
    if (
      !(T("x") || T("y")) ||
      !(T("rotate") || T("scaleX") || T("scaleY")) ||
      T("rotateX") ||
      T("rotateY") ||
      T("skewX") ||
      T("skewY")
    )
      continue;
    // a card that slides and grows does just that, only a real arc gives a point away
    const turned = (T("rotate") || [[0, 0]]).map((q) => q[1]);
    if (
      !rec.els?.[i]?.svg &&
      (T("scaleX") ||
        T("scaleY") ||
        Math.max(...turned) - Math.min(...turned) < 5)
    )
      continue;
    const F = [...(T("x") || []), ...(T("y") || [])].map((q) => q[0]),
      from = Math.min(...F),
      to = Math.max(...F);
    // (1 - M) * point = move, at every moment
    let a = 0,
      b = 0,
      c = 0,
      p = 0,
      q = 0;
    const rows = [];
    for (let k = 0; k <= 24; k++) {
      const f = Math.round(from + ((to - from) * k) / 24),
        r = (at(T("rotate"), f) ?? 0) / 57.29578,
        sx = at(T("scaleX"), f) ?? 1,
        sy = at(T("scaleY"), f) ?? 1,
        m = [
          1 - Math.cos(r) * sx,
          Math.sin(r) * sy,
          -Math.sin(r) * sx,
          1 - Math.cos(r) * sy,
        ];
      for (const [u, v, w] of [
        [m[0], m[1], at(T("x"), f) ?? 0],
        [m[2], m[3], at(T("y"), f) ?? 0],
      ]) {
        rows.push([u, v, w]);
        a += u * u;
        b += u * v;
        c += v * v;
        p += u * w;
        q += v * w;
      }
    }
    const det = a * c - b * b;
    if (Math.abs(det) < 1e-6) continue;
    const x = (c * p - b * q) / det,
      y = (a * q - b * p) / det;
    if (
      Math.hypot(x, y) < 3000 &&
      rows.every(([u, v, w]) => Math.abs(u * x + v * y - w) < 0.12)
    )
      out.set(i, [x, y]);
  }
  return out;
}

/**
 * `only` keeps it to the elements with these numbers. After `ms` it stops looking for easings, and the rest is
 * traced point by point.
 */
function analyse(rec, only, ms = Infinity) {
  const began = Date.now(),
    late = () => Date.now() - began > ms,
    { hz, tracks } = rec,
    end = rec.frames - 1,
    budget = { fits: 900 },
    scans = (rec.scenes || []).filter((s) => s.scan).map((s) => s.scan[0][0]),
    shapes = new Map(),
    out = [];

  const pivots = turningPoints(rec, tracks, only);
  for (const [i, props] of gather(tracks, only)) {
    const mine = [];
    const names = [...props.keys()].sort((a, b) => rank(a) - rank(b));
    for (const prop of names) {
      const { parts, many } = props.get(prop);
      // the part that changes most speaks for the others
      const keys = Object.keys(parts);
      const lead = keys
        .map((k) => {
          const v = parts[k].map((x) => x[1]);
          return [Math.max(...v) - Math.min(...v), k];
        })
        .sort((a, b) => b[0] - a[0])[0];
      if (pivots.has(i) && (prop === "x" || prop === "y")) continue;
      if (lead[0] < tiny(prop) && !(many && prop === "clip")) continue;
      const T = parts[lead[1]];
      const colour = COLOURS.test(prop);
      const limits = LIMITS[prop] || [-Infinity, Infinity];
      const { f0, v } = dense(T, Math.min(end, T[T.length - 1][0]));
      const frame = (t) => Math.round(t * hz) - f0;
      const value = (t) => {
        const f = Math.max(0, Math.min(v.length - 1, frame(t)));
        return v[f];
      };
      // something scaled to nothing has no angle yet, so where it came from follows from where it was a moment later
      const origin = (c) => {
        const x = (f0 / hz - c.start) / c.dur;
        if (x <= 0.5 / hz / c.dur || x > 0.4) return value(c.start);
        const e = c.E(x);
        return (v[0] - value(c.start + c.dur) * e) / (1 - e);
      };
      const add = (r) => {
        const o = { i, prop, ...r };
        if (many) {
          // every part at the start and at the end
          const all = (t) => {
            const list = [];
            let count = Math.max(...keys.map(Number)) + 1;
            while (rec.still?.[`${i}|${prop}:${count}`] !== undefined) count++;
            for (let k = 0; k < count; k++)
              list.push(
                parts[k]
                  ? at(parts[k], Math.round(t * hz))
                  : (rec.still?.[`${i}|${prop}:${k}`] ?? null),
              );
            return list;
          };
          o.many = [all(r.start - 1 / hz), all(r.start + r.dur + 1 / hz)];
        }
        // how far the result strays from what was seen, in the property's own unit
        if (r.kind === "tween" && !r.loop && r.spec.t !== "steps") {
          let off = 0;
          const [a, b] = [r.start, r.start + r.dur].map(frame);
          for (let f = Math.max(0, a); f <= b && f < v.length; f++) {
            const x = ((f + f0) / hz - r.start) / r.dur;
            const e = r.E(Math.max(0, Math.min(1, x)));
            const p = Math.min(
              limits[1],
              Math.max(limits[0], r.from + (r.to - r.from) * e),
            );
            // a library plays a spring as a row of short straight lines, so it may be 8 ms early or late
            const by =
              r.spec.t === "spring"
                ? [v[f - 1] ?? v[f], v[f], v[f + 1] ?? v[f]]
                : [v[f]];
            off = Math.max(off, Math.min(...by) - p, p - Math.max(...by));
          }
          o.off = off;
        }
        mine.push(o);
        out.push(o);
      };

      /** One uninterrupted movement, as one or more moves. */
      const explain = (s) => {
        const range = Math.max(...s.v) - Math.min(...s.v),
          noise = colour ? 0.35 / range : prop === "width" ? 0.02 / range : 0;
        if (s.jump)
          return [
            { kind: "jump", start: s.t0, dur: 0, from: s.v[0], to: s.v[1] },
          ];
        const first = s.v[0],
          last = s.v[s.v.length - 1],
          D = (s.v.length - 1) / hz;
        const key =
          range &&
          s.v.length +
            ":" +
            [...Array(12)]
              .map((_, k) =>
                (
                  (s.v[Math.round(((k + 1) * (s.v.length - 1)) / 12)] - first) /
                  range
                ).toFixed(3),
              )
              .join() +
            (first < last);
        const known = shapes.get(key);
        // the same movement somewhere else, further along or bigger
        const scale = (list) =>
          list.map((r) => ({
            ...r,
            start: r.lead + s.t0,
            from: first + r.a * range,
            to: first + r.b * range,
          }));
        if (known) return scale(known);
        let got;
        if (!late()) {
          const r = fit(s, hz, noise);
          got =
            r.kind === "tween" ? [r] : split(s, hz, budget, noise) || undefined;
        }
        if (!got)
          got =
            Math.abs(last - first) > range * 0.05
              ? // a curve of its own
                (() => {
                  const p = trace(s.v.map((x) => (x - first) / (last - first)));
                  const spec = { t: "path", p };
                  return [
                    {
                      kind: "tween",
                      start: s.t0,
                      dur: D,
                      from: first,
                      to: last,
                      spec,
                      E: curve(spec),
                    },
                  ];
                })()
              : // ends where it began, so there's no from and to, only places along the way
                [
                  {
                    kind: "keys",
                    start: s.t0,
                    dur: D,
                    from: first,
                    to: last,
                    keys: trace(
                      s.v.map((x) => (x - first) / range),
                      0.012,
                      14,
                    ),
                    range,
                  },
                ];
        shapes.set(
          key,
          got.map((r) => ({
            ...r,
            lead: r.start - s.t0,
            a: (r.from - first) / range,
            b: (r.to - first) / range,
          })),
        );
        return got;
      };

      const S = segments(T, hz).filter((s) => s.t0 * hz < end);
      if (!S.length) continue;

      // does it go round and round?
      const loop = (k) => {
        const a = Math.round(S[k].t0 * hz) - f0,
          // between two scenes time went by that nobody recorded, and the beat is lost there
          leap =
            (rec.leaps ?? []).find((f) => f > S[k].t0 * hz + 3) ?? Infinity,
          lost = leap - f0 < v.length && leap - f0 - a > hz * 1.2,
          rest = v.slice(a, lost ? leap - f0 : undefined);
        const going =
          (lost && rest.at(-1) !== rest.at(-12)) ||
          f0 + v.length - 1 >= end - hz * 1.5;
        const range = Math.max(...rest) - Math.min(...rest);
        if (rest.length < 24 || range < tiny(prop)) return false;
        // a steady turn never comes back to where it was, the angle just grows
        const turn = /^rotate/.test(prop);
        const speed = (rest[rest.length - 1] - rest[0]) / (rest.length - 1);
        if (
          turn &&
          going &&
          rest.length > hz * 1.2 &&
          Math.abs(rest[rest.length - 1] - rest[0]) > 25 &&
          rest.every(
            (x, n) => Math.abs(x - rest[0] - n * speed) < range * 0.004 + 0.1,
          )
        ) {
          // it had already gone a step when it was first seen
          const first =
              Math.abs(rest[0]) <= Math.abs(speed) * 1.5 ? 0 : rest[0],
            dur = 360 / Math.abs(speed) / hz,
            tidy = Math.round(dur * 20) / 20;
          add({
            kind: "tween",
            start: S[k].t0,
            dur: Math.abs(tidy - dur) < dur * 0.01 ? tidy : +dur.toFixed(2),
            from: first,
            to: first + 360 * Math.sign(speed),
            spec: { t: "named", n: "none" },
            E: NAMED.none,
            loop: { period: dur, id: `${i}.${prop}.${k}` },
          });
          return true;
        }
        const L = round(rest);
        if (!L) return false;
        // a menu that hides on every scroll keeps the beat of the scrolling
        const beats = scans.slice(1).map((x, n) => x - scans[n]);
        if (
          beats.length &&
          beats.filter((b) => Math.abs(b - L) < 4).length * 2 >= beats.length
        )
          return false;
        const rounds = rest.length / L;
        // hiding and coming back twice isn't a loop yet
        if (rounds < 2.6 && !going) return false;
        // one round, without the first frame of the next
        const one = rest.slice(0, Math.max(6, Math.ceil(L)));
        const back =
          one.length > 2 &&
          Math.abs(rest[Math.ceil(L)] - one[one.length - 1]) > range * 0.3;
        const cut = back ? one : rest.slice(0, Math.round(L) + 1);
        const parts = segments(
          cut.map((x, n) => [a + f0 + n, x]),
          hz,
        );
        let moves = parts.flatMap(explain);
        if (moves.length > 6 || !moves.length) return false;
        const period = L / hz;
        // a jump back to the start is how a loop without yoyo begins again
        const real = moves.filter((m) => m.kind !== "jump");
        if (!real.length) return false;
        if (back && real.length === 1 && real[0].kind === "tween") {
          const m = real[0];
          // the last frame before the jump isn't quite the end of the move
          if (Math.abs(m.start + m.dur - S[k].t0 - period) < 2.5 / hz) {
            const x = m.dur / (period - (m.start - S[k].t0));
            m.to = m.from + (m.to - m.from) / Math.min(1, x || 1);
            m.dur = period - (m.start - S[k].t0);
          }
        }
        const [m, w] = real;
        const reversed =
          real.length === 2 &&
          m.kind === "tween" &&
          w.kind === "tween" &&
          Math.abs(m.dur - w.dur) < 0.06 * m.dur + 0.02 &&
          Math.abs(m.to - w.from) < range * 0.02 &&
          Math.abs(m.from - w.to) < range * 0.02 &&
          [0.2, 0.4, 0.6, 0.8].every(
            (x) => Math.abs(m.E(x) - (1 - w.E(1 - x))) < 0.03,
          );
        const start = S[k].t0,
          info = {
            period,
            id: `${i}.${prop}.${k}`,
            times: going ? undefined : Math.round(rounds),
          };
        if (reversed) {
          const wait = w.start - (m.start + m.dur);
          add({
            ...m,
            loop: { ...info, yoyo: true, wait: wait > 0.03 ? wait : 0 },
          });
        } else {
          const last = real[real.length - 1],
            wait = period - (last.start + last.dur - start);
          for (const r of real)
            add({
              ...r,
              loop: {
                ...info,
                moves: real.length,
                wait: wait > 0.03 ? wait : 0,
              },
            });
        }
        return true;
      };

      for (let k = 0; k < S.length; k++) {
        const s = S[k];
        if (k < 3 && !late() && loop(k)) break;

        // several jumps of the same size at the same pace: steps()
        if (s.jump) {
          let n = 1;
          const dv = s.v[1] - s.v[0],
            dt = S[k + 1]?.jump ? S[k + 1].t0 - s.t0 : 0;
          while (
            dt &&
            S[k + n]?.jump &&
            Math.abs(S[k + n].t0 - S[k + n - 1].t0 - dt) < 2.1 / hz &&
            Math.abs(S[k + n].v[1] - S[k + n].v[0] - dv) < Math.abs(dv) * 0.05
          )
            n++;
          if (n >= 3) {
            const each = (S[k + n - 1].t0 - s.t0) / (n - 1),
              dur = Math.round(each * (n + 1) * 100) / 100,
              spec = { t: "steps", n };
            add({
              kind: "tween",
              start: Math.max(
                0,
                Math.round((s.t0 + 0.5 / hz - each) * 100) / 100,
              ),
              dur,
              from: s.v[0],
              to: S[k + n - 1].v[1],
              spec,
              E: curve(spec),
              rms: 0,
            });
            k += n - 1;
            continue;
          }
        }

        // the move that explains another property of this element often explains this one as well
        const twin = mine.find((c) => {
          if (c.kind !== "tween" || c.loop || c.prop === prop) return false;
          if (
            Math.abs(c.start - s.t0) > 3 / hz &&
            !(c.start <= s.t0 && s.t0 < c.start + c.dur * 0.3)
          )
            return false;
          const a = frame(c.start),
            b = frame(c.start + c.dur);
          const from = origin(c),
            to = value(c.start + c.dur),
            range = Math.abs(to - from);
          if (range < tiny(prop)) return false;
          let sum = 0,
            worst = 0;
          for (let f = Math.max(0, a); f <= b; f++) {
            const x = Math.min(
                1,
                Math.max(0, ((f + f0) / hz - c.start) / c.dur),
              ),
              p = Math.min(
                limits[1],
                Math.max(limits[0], from + (to - from) * c.E(x)),
              ),
              e = Math.abs(p - v[Math.min(f, v.length - 1)]) / range;
            sum += e * e;
            worst = Math.max(worst, e);
          }
          const noise = colour ? 0.6 / range : 0;
          return (
            Math.sqrt(sum / (b - Math.max(0, a) + 1)) < 0.006 + noise &&
            worst < 0.04 + noise * 2
          );
        });
        if (twin) {
          const { start, dur, spec, E } = twin;
          add({
            kind: "tween",
            start,
            dur,
            spec,
            E,
            rms: twin.rms,
            from: origin(twin),
            to: value(start + dur),
          });
          // it may only be the first part of this one, and then the rest gets its own turn
          const over = Math.round((start + dur - s.t0) * hz),
            rest = s.v.slice(Math.max(0, over));
          if (
            over > 0 &&
            rest.length > 4 &&
            Math.max(...rest) - Math.min(...rest) > tiny(prop)
          ) {
            S[k--] = { ...s, t0: s.t0 + over / hz, v: rest };
            continue;
          }
          while (S[k + 1] && S[k + 1].t0 < start + dur - 1 / hz) k++;
          continue;
        }
        const got = explain(s);
        // it was moving when it was first seen
        const cut =
          k === 0 && f0 > 2 && !many && !late() && s.t0 * hz < f0 + 0.5;
        const known =
          got.length === 1 &&
          got[0].kind === "tween" &&
          common(got[0].spec) &&
          got[0].rms < 3e-4;
        const whole =
          cut &&
          !(known && got[0].start >= s.t0 - 0.1 / hz) &&
          missed(s, hz, (x) =>
            /^(scale|opacity)/.test(prop)
              ? Math.round(x * 20) / 20
              : Math.round(x),
          );
        for (const r of whole ? [whole] : got) add(r);
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
module.exports = { analyse, at, tiny, isLook, COLOURS };
