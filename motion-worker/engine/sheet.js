// Turns a recording into the document the interface draws: scenes, layers and columns of motion.
const sharp = require("sharp");
const { analyse, at: valueAt, tiny, isLook, COLOURS } = require("./analyse");
const { place, between, eachItsOwn } = require("./triggers");
const UTIL =
  /^(flex|grid|block|inline|hidden|absolute|relative|fixed|sticky|static|isolate|group|container|antialiased|uppercase|truncate|border|rounded|shadow|transition|transform|pointer|overflow|tracking|leading|font|text|bg|from|to|via|min|max|w|h|p|m|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|gap|space|items|justify|self|content|col|row|order|z|top|left|right|bottom|inset|opacity|select|cursor|duration|ease|animate|object|aspect|size|scale|translate|origin|will|line|divide|ring|fill|stroke|underline|whitespace|break|basis|grow|shrink|table)(-|$)/;
const TAG = {
  nav: "menu",
  header: "header",
  footer: "footer",
  aside: "side panel",
  form: "form",
  button: "button",
  img: "image",
  video: "video",
  section: "section",
  ul: "list",
  ol: "list",
  li: "list item",
  tr: "table row",
};
const shape = (r) => {
  const w = r.r - r.x,
    h = r.b - r.y;
  return Math.max(w, h) <= 40 && Math.min(w, h) > 4
    ? "dot"
    : Math.min(w, h) <= 4
      ? "line"
      : "box";
};
const rawName = (l) => {
  const c = l.cls
    .split(/\s+/)
    .find(
      (x) =>
        /^[a-z][a-z0-9_-]{3,}$/i.test(x) &&
        !UTIL.test(x) &&
        !/^(backdrop|hero|js|is|has|active|open|visible|loaded|no)(-|$)/.test(
          x.replace(/^hero-/, ""),
        ) &&
        !/__?[a-z0-9]{5,}$|\d{3,}/i.test(x),
    );
  const t =
    l.text.length > 34
      ? l.text.slice(0, 32).replace(/\s\S*$/, "") + "…"
      : l.text;
  const heading = /^(h\d|p|span|a|button|li|th|td|label|em|strong)$/.test(
    l.tag,
  );
  if (l.svg)
    return c ? c.replace(/[-_]+/g, " ") : l.tag === "svg" ? "icon" : "pen line";
  if (heading && t) return t;
  if (TAG[l.tag] && !/^(button|li|section|img)$/.test(l.tag)) return TAG[l.tag];
  if (c) return c.replace(/[-_]+/g, " ");
  return t || TAG[l.tag] || shape(l.rect);
};
const nameOf = (l) => {
  if (l.drawn) {
    const { label, part = "" } = l.drawn,
      // its author's own word for it, spelled the way it is in the shader
      uniform = part.match(/uniforms\.(\w+)/)?.[1];
    if (uniform || l.drawn.kind === "uniform") return uniform ?? label;
    return `${label[0].toUpperCase()}${label.slice(1)}${part ? ` ${part.split(".")[0]}` : ""}`;
  }
  const n = rawName(l.on ? { ...l, text: l.on } : l);
  return /^[a-z]/.test(n) ? n[0].toUpperCase() + n.slice(1) : n;
};
const r3 = (n) => (n === null ? null : +n.toFixed(3));
/** 90 and not 89.996 */
const neat = (n) => {
  const near = Math.round(n * 2) / 2;
  return Math.abs(n - near) < 0.006 ? near : r3(n);
};
/** The same for a number that can be of any size, next to how far it goes. */
const round = (n, unit) => {
  for (let d = 0; d < 7; d++) {
    const r = +n.toFixed(d);
    if (Math.abs(r - n) < unit * 0.006) return r;
  }
  return n;
};
const r3all = (v) => (Array.isArray(v) ? v.map(r3) : r3(v));
/** Packs the drawings of one canvas into a single picture, with a list of when each is shown. */
async function cels(d, sc, hz, n, save) {
  const wide = 2400,
    at = new Map(),
    parts = [];
  let x = 0,
    y = 0,
    tall = 0,
    width = 1;
  const unique = d.list
    .filter((c) => c.url)
    .sort((a, b) => b.box[3] - a.box[3]);
  for (const c of unique) {
    const [, , w, h] = c.box;
    if (x && x + w > wide) {
      x = 0;
      y += tall + 1;
      tall = 0;
    }
    at.set(c.hash, [x, y]);
    parts.push({
      input: Buffer.from(c.url.split(",")[1], "base64"),
      left: x,
      top: y,
    });
    x += w + 1;
    width = Math.max(width, x);
    tall = Math.max(tall, h);
  }
  const sheet = await sharp({
    create: {
      width,
      height: y + tall,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(parts)
    .webp({ quality: 62, alphaQuality: 60, effort: 6 })
    .toBuffer();
  return {
    id: d.i,
    parent: d.parent,
    rect: d.rect.map(r3),
    clip: d.clip ? [d.clip.x, d.clip.y, d.clip.r, d.clip.b].map(r3) : null,
    origin: [0, 0],
    wipe: false,
    init: {},
    end: {},
    fine: d.fine && r3(d.fine),
    img: await save(`${n}-${d.i}.webp`, sheet),
    // seconds, then where it sits in the picture and on the canvas, in picture pixels
    cels: d.list.map((c) => [
      r3((c.f - sc.f0) / hz),
      ...(c.box
        ? [...at.get(c.hash), c.box[2], c.box[3], c.box[0], c.box[1]]
        : []),
    ]),
  };
}

/** Colours have three parts and a strength, and get written the way they're written in code. */
const hex = ([r, g, b, a]) =>
  a < 0.995
    ? `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${+a.toFixed(2)})`
    : "#" +
      [r, g, b]
        .map((x) => Math.round(x).toString(16).padStart(2, "0"))
        .join("");

/** Which way a stagger runs, from the place of each member on the page and its place in time. */
function order(ranks) {
  const n = ranks.length,
    same = (f) => ranks.every((r, i) => Math.abs(r - f(i)) < 0.6),
    mid = (n - 1) / 2;
  if (same((i) => i)) return undefined;
  if (same((i) => n - 1 - i)) return "end";
  const low = Math.min(...ranks.map((_, i) => Math.abs(i - mid)));
  if (same((i) => Math.abs(i - mid) - low)) return "center";
  if (same((i) => mid - Math.abs(i - mid))) return "edges";
  return "custom";
}

/** Movements of the same kind that start one after another are one stagger. */
function staggers(moves, layerOf) {
  const kin = new Map(),
    times = new Map(),
    out = [];
  for (const m of [...moves].sort((a, b) => a.start - b.start)) {
    const l = layerOf.get(m.i);
    if (m.kind !== "tween") {
      out.push([m]);
      continue;
    }
    let like = [
      m.key,
      Object.keys(m.props).sort(),
      m.loop && [m.loop.period.toFixed(1), m.loop.yoyo],
      l.tag,
      l.path,
      l.host,
      l.frame,
      // letters going green are one wave, going white again is the next
      ...Object.entries(m.props)
        .filter(([p]) => COLOURS.test(p))
        .flatMap(([, v]) => v),
    ].join("|");
    const again = `${m.i}|${like}`,
      n = times.get(again) ?? 0;
    times.set(again, n + 1);
    like += "|" + n;
    const list = kin.get(like) || kin.set(like, []).get(like);
    list.push(m);
  }
  for (const list of kin.values()) {
    let run = [],
      step;
    const close = () => {
      if (run.length) out.push(run);
      run = [];
      step = undefined;
    };
    for (const m of list.sort((a, b) => a.start - b.start || a.i - b.i)) {
      const last = run.at(-1);
      if (last) {
        const d = m.start - last.start,
          fits =
            Math.abs(m.dur - run[0].dur) < 0.02 &&
            !run.some((r) => r.i === m.i) &&
            (step === undefined
              ? d < 0.4
              : d < 0.012 ||
                Math.abs(d - step) < 0.015 ||
                (run.length > 3 &&
                  Math.abs(d / step - Math.round(d / step)) < 0.12 &&
                  d < step * 3.2));
        if (!fits) close();
        else if (step === undefined && d >= 0.012) step = d;
      }
      run.push(m);
    }
    close();
  }
  return out;
}

/** The shortest selector that picks these layers and nothing else, or as little else as possible. */
function selector(members, layerOf, places) {
  const first = layerOf.get(members[0]);
  // things in a canvas go by the canvas
  if (first.drawn)
    return selector(
      [first.canvas],
      new Map([[first.canvas, { ...first, drawn: null }]]),
      places,
    );
  const want = new Set(members);
  let best = [Infinity, first.path];
  for (const [sel, ids] of first.ways || []) {
    if (members.some((i) => !ids.includes(i))) continue;
    const extra = ids.filter((i) => !want.has(i)).length;
    if (extra < best[0]) best = [extra, sel];
    if (!extra) break;
  }
  if (best[0] && members.length < 5) {
    // name them one by one
    const each = members.map((i) => places[i]?.[0]?.own && places[i][0].name);
    if (each.every(Boolean)) return { selector: each.join(", ") };
  }
  return { selector: best[1], extra: best[0] || undefined };
}

/** An unusual property the way it's written, "blur(4px)" or "0 0 40px". */
function written(el, p, many) {
  return many.map((v) => {
    let n = 0;
    return el.shape[p].replace(/#/g, () => String(r3(v[n++] ?? 0)));
  });
}

/** Where a layer turns around, and how that's written: a share of its own size, or a place in its SVG. */
function turns({ origin, pivot }, arc) {
  if (!pivot) return { origin: origin.map(r3) };
  const { rest, unit, share, point } = pivot,
    [dx, dy] = arc ?? [0, 0],
    at = arc ? [rest[0] + dx * unit, rest[1] + dy * unit] : origin;
  const part = (v, size) => Math.round((v / (size || 1)) * 1000) / 10;
  if (point)
    return {
      origin: at.map(r3),
      pivot: { svg: [r3(point[0] + dx), r3(point[1] + dy)] },
    };
  const x = part(share[0] + dx, share[2]),
    y = part(share[1] + dy, share[3]);
  return {
    origin: at.map(r3),
    pivot:
      Math.abs(x - 50) > 0.3 || Math.abs(y - 50) > 0.3
        ? { css: `${x}% ${y}%` }
        : undefined,
  };
}
/** What only pictures can show, from the first position to the last. */
function look(l, el) {
  const [p, a, b] = l.look.ends[0],
    [from, to] = written(el, p, [a, b]);
  return {
    p: l.look.p,
    from,
    to,
    slide: l.look.slide?.map((v) => v.map(r3)),
    poses: l.look.photos?.length,
  };
}

/** Merges what one element does at the same time along the same curve. */
function together(list, t0, els) {
  const M = [],
    rounds = new Map();
  for (const a of list)
    if ((a.loop?.moves ?? 1) > 1)
      rounds.set(a.loop.id, [
        ...(rounds.get(a.loop.id) ?? []),
        [a.start.toFixed(2), a.dur.toFixed(2), a.spec],
      ]);
  // of a round with several moves either all of them go together with another one's, or none
  const round = (l) => JSON.stringify((l && rounds.get(l.id)) ?? "");
  for (const a of list) {
    const key = JSON.stringify(a.spec || a.kind),
      start = a.start - t0;
    const m = M.find(
      (m) =>
        m.i === a.i &&
        m.kind === a.kind &&
        m.key === key &&
        !m.loop === !a.loop &&
        round(m.loop) === round(a.loop) &&
        !(a.prop in m.props) &&
        Math.abs(m.start - start) < 0.02 &&
        Math.abs(m.dur - a.dur) < 0.02,
    );
    const value = a.many
        ? COLOURS.test(a.prop)
          ? a.many.map(hex)
          : isLook(a.prop)
            ? written(els[a.i], a.prop, a.many)
            : a.many.map((v) => v.map(r3))
        : a.prop.startsWith("gl.")
          ? [a.from, a.to]
          : [neat(a.from), neat(a.to)],
      keys =
        a.keys &&
        !a.many &&
        a.keys.map((v, n) => r3(n % 2 ? a.from + v * a.range : v));
    if (m) {
      m.props[a.prop] = value;
      if (keys) m.keys[a.prop] = keys;
      m.off[a.prop] = a.off;
      continue;
    }
    M.push({
      i: a.i,
      kind: a.kind,
      key,
      start,
      dur: a.dur,
      ease: a.spec,
      loop: a.loop,
      props: { [a.prop]: value },
      keys: keys && { [a.prop]: keys },
      off: { [a.prop]: a.off },
    });
  }
  // a border, a fill or a stroke without a colour of its own takes the one of the text
  for (const m of M)
    for (const k of ["border", "fill", "stroke"])
      if (m.props.color && String(m.props[k]) === String(m.props.color)) {
        delete m.props[k];
        delete m.off[k];
      }
  return M;
}

async function toSheet(rec, save, { fitFor = Infinity } = {}) {
  const t = Date.now();
  const inTime = new Set(
      rec.scenes
        .filter((s) => s.by !== "scroll")
        .flatMap((sc) => sc.layers.map((l) => l.i)),
    ),
    inScroll = new Set(
      rec.scenes
        .filter((s) => s.by === "scroll")
        .flatMap((sc) => sc.layers.map((l) => l.i)),
    ),
    linked = rec.swept?.linked || {},
    slow = rec.swept && {
      ...rec.swept,
      tracks: Object.fromEntries(
        Object.entries(rec.swept.tracks).filter(([k]) => k in linked),
      ),
    };
  const byScroll = inScroll.size ? analyse(slow, inScroll, fitFor * 0.3) : [];
  let byTime = analyse(rec, inTime, fitFor - (Date.now() - t));
  // Then what's inside canvases. A lot of that never stands still, and it may not take time from everything else.
  const drawn = (scroll) =>
      new Set(
        rec.scenes
          .filter((s) => (s.by === "scroll") === scroll)
          .flatMap((sc) => (sc.things ?? []).map((l) => l.i)),
      ),
    known = (a) => a.kind === "tween",
    real = (a) => {
      const unit = a.prop.startsWith("gl.") && rec.els[a.i].unit[a.prop];
      if (unit) {
        a.from = round(a.from * unit, unit);
        a.to = round(a.to * unit, unit);
      }
      return a;
    },
    left = () => Math.max(1500, fitFor - (Date.now() - t));
  if (slow)
    byScroll.push(
      ...analyse(slow, drawn(true), left() / 2)
        .filter(known)
        .map(real),
    );
  byTime.push(...analyse(rec, drawn(false), left()).filter(known).map(real));

  // What follows the scroll also moved after every jump down the page. That isn't an animation of its own, but it
  // tells how long it takes to catch up.
  const firstJump = rec.scenes.find((s) => s.scan)?.scan[0][0] ?? Infinity,
    follows = new Set(Object.keys(linked).map((k) => k.split(":")[0])),
    lag = new Map();
  byTime = byTime.filter((a) => {
    const k = `${a.i}|${a.prop}`;
    if (!follows.has(k) || a.start * rec.hz < firstJump - 2) return true;
    if (a.kind === "tween" && a.dur > 0.15) {
      const was = lag.get(a.i) || lag.set(a.i, []).get(a.i);
      was.push(a.dur);
    }
    return false;
  });

  const scenes = [];
  for (const [n, sc] of rec.scenes.entries()) {
    const scroll = sc.by === "scroll",
      src = scroll ? slow : rec,
      { hz } = src,
      t0 = sc.f0 / hz,
      t1 = sc.f1 / hz,
      by = new Map([...sc.layers, ...(sc.things ?? [])].map((l) => [l.i, l]));
    const at = (k, f) => valueAt(src.tracks[k], f);
    // a canvas kept drawing by drawing has its place in every one of them
    const placed = new Set(rec.kept ? sc.drawings?.map((d) => d.i) : []);
    let inside = (scroll ? byScroll : byTime).filter(
      (a) =>
        by.has(a.i) &&
        a.start >= t0 - 0.03 - (scroll ? 1 : 0) &&
        a.start < t1 &&
        !(placed.has(a.i) && /^(css\.|width$|height$)/.test(a.prop)),
    );
    // whatever begins long after the mouse did its part, with nothing in between, the page did on its own
    if (sc.by === "hover" || sc.by === "click") {
      let reach = t0;
      inside = inside
        .sort((a, b) => a.start - b.start)
        .filter((a) => {
          if (a.start > reach + 1) return false;
          reach = Math.max(reach, a.loop ? t1 : a.start + (a.dur || 0));
          return true;
        });
    }
    const M = together(
      inside.filter((a) => a.kind !== "jump"),
      t0,
      rec.els,
    );
    // a variable is only worth a line when nothing else tells what it does
    const above = (i, j) => {
      for (let a = i; a >= 0; a = rec.els[a].up) if (a === j) return true;
      return false;
    };
    for (const m of [...M])
      if (
        Object.keys(m.props).every((p) => p.startsWith("css.--")) &&
        M.some(
          (o) =>
            o !== m &&
            above(o.i, m.i) &&
            !Object.keys(o.props).every((p) => p.startsWith("css.--")) &&
            Math.abs(o.start - m.start) < 0.05 &&
            Math.abs(o.dur - m.dur) < 0.1,
        )
      )
        M.splice(M.indexOf(m), 1);

    // what set each of them off, and with that when its time starts to count
    const shift = new Map();
    if (scroll)
      for (const m of M) {
        const y0 = (m.start + t0) * rec.pace,
          y1 = y0 + m.dur * rec.pace,
          chain = rec.places[m.i] || [],
          pinned = chain.find((c) => {
            const p = rec.swept.pins[c.i];
            return p && Math.abs(p[0] * rec.swept.step - y0) < 100;
          });
        const lags = lag.get(m.i)?.sort((a, b) => a - b);
        // the jump itself took a while, too
        const smooth =
          lags && Math.round((lags[lags.length >> 1] - 0.33) * 10) / 10;
        m.on = {
          ...between(chain, pinned, y0, y1, sc.height, m.props.y?.[0] ?? 0),
          scrub: smooth > 0.15 ? smooth : true,
        };
        if (pinned) m.on.pin = true;
      }
    else if (sc.scan) {
      const groups = [],
        rounds = new Map();
      // a stagger was set off once, by its first
      for (const run of staggers(M, by).sort(
        (a, b) => a[0].start - b[0].start,
      )) {
        const F = (m) => Math.round((m.start + t0) * hz),
          chainOf = (m) => rec.places[m.i] || [],
          step = (m) =>
            Math.max(
              1,
              sc.scan.findLastIndex(([f]) => f <= F(m) + 1),
            ),
          chain = chainOf(run[0]);
        let g;
        if (F(run[0]) <= sc.end + 1) {
          const own =
            run.length > 1 &&
            !by.get(run[0].i).drawn &&
            run.every((m) => F(m) <= sc.end + 1) &&
            eachItsOwn(
              run.map((m) => ({
                chain: chainOf(m),
                lo: sc.scan[step(m) - 1][1],
                hi: sc.scan[step(m)][1],
                moved: m.props.y?.[0] ?? 0,
              })),
              sc.height,
            );
          if (own) {
            const on = { each: true, start: own };
            for (const m of run) {
              shift.set(m.i, m.start);
              m.start = 0;
              m.on = on;
            }
            continue;
          }
          const j = step(run[0]);
          g = groups.find((g) => g.j === j);
          if (!g)
            groups.push(
              (g = {
                j,
                at: run[0].start,
                on: place(
                  chain,
                  sc.scan[j - 1][1],
                  sc.scan[j][1],
                  sc.height,
                  run[0].props.y?.[0] ?? 0,
                ),
                all: new Set(),
              }),
            );
          for (const c of chain) g.all.add(c.i);
        } else {
          // waited for something first: it belongs with whatever it's closest to
          const near = groups
            .map((g) => [chain.findIndex((c) => g.all.has(c.i)), g])
            .filter(([d]) => d >= 0)
            .sort((a, b) => a[0] - b[0])[0];
          g = near?.[1] ?? groups.at(-1);
        }
        // the second half of a round goes with the first, however long after it began
        const round = run[0].loop?.id;
        if (round) {
          g = rounds.get(round) ?? g;
          rounds.set(round, g);
        }
        if (!g) continue;
        for (const m of run) {
          m.on = g.on;
          m.start -= g.at;
          if (!shift.has(m.i)) shift.set(m.i, g.at);
        }
      }
    }
    for (const m of M) m.start = Math.max(scroll ? -9 : 0, m.start);

    const G = staggers(M, by)
      .map((run) => {
        const m = run[0],
          members = [...run].sort((a, b) => a.start - b.start || a.i - b.i),
          start = members[0].start;
        let step, from, ranks;
        if (run.length > 1) {
          const gaps = members
            .slice(1)
            .map((x, k) => x.start - members[k].start)
            .filter((d) => d >= 0.012);
          step = gaps.length ? Math.min(...gaps) : 0;
          if (gaps.length) {
            const last = members.at(-1).start - start;
            step = last / Math.max(1, Math.round(last / step));
          }
          const inPage = [...run].sort((a, b) => a.i - b.i);
          ranks = new Map(
            members.map((x) => [
              x.i,
              step ? Math.round((x.start - start) / step) : 0,
            ]),
          );
          from = step ? order(inPage.map((x) => ranks.get(x.i))) : undefined;
        }
        return { ...m, start, step, from, ranks, members };
      })
      .sort((a, b) => a.start - b.start);

    const ends = G.map((g) => {
      const last = g.members.at(-1).start;
      // a loop is worth watching twice
      return g.loop
        ? last + g.loop.period * (g.loop.yoyo ? 1 : 2)
        : last + g.dur;
    });
    const length = scroll
      ? t1 - t0
      : Math.min(t1 - t0, Math.max(0.8, ...ends) + 0.25);
    const layers = sc.layers.map((l) => {
      const o = {
        id: l.i,
        parent: l.parent,
        rect: [
          l.rect.x,
          l.rect.y,
          l.rect.r - l.rect.x,
          l.rect.b - l.rect.y,
        ].map(r3),
        clip: l.clip && [l.clip.x, l.clip.y, l.clip.r, l.clip.b].map(r3),
        ...turns(l, src.pivots?.get(l.i)),
        look: l.look && look(l, rec.els[l.i]),
        box: l.box?.map(r3),
        wipe: l.wipe,
        deep: rec.els[l.i].deep,
        init: {},
        end: {},
      };
      const last = scroll ? Math.round(sc.at) : sc.f1,
        d = shift.get(l.i) ?? 0;
      for (const p of l.props) {
        if (src.pivots?.has(l.i) && /^[xy]$/.test(p)) continue;
        if (
          COLOURS.test(p) ||
          isLook(p) ||
          (scroll && !follows.has(`${l.i}|${p}`))
        )
          continue;
        const many = p === "clip";
        const read = (f) => {
          if (!many) return r3(at(l.i + "|" + p, f) ?? 0);
          const v = [];
          for (let k = 0; k < 24; k++) {
            const key = `${l.i}|clip:${k}`,
              x = at(key, f) ?? src.still?.[key];
            if (x === undefined) break;
            v.push(r3(x));
          }
          return v;
        };
        o.init[p] = read(sc.f0 + 1);
        o.end[p] = read(last);
        if (many) o.shape = rec.els[l.i].shape.clip;
        // whatever an easing doesn't cover is played back from its samples
        const rough =
          !many &&
          inside.some(
            (a) =>
              a.i === l.i &&
              a.prop === p &&
              (a.kind !== "tween" ||
                (a.off || 0) >
                  Math.max(tiny(p) * 2, Math.abs(a.to - a.from) * 0.03)),
          );
        if (rough || !inside.some((a) => a.i === l.i && a.prop === p)) {
          const v = [];
          for (let s = 0; s <= length + 1e-6; s += 1 / 30)
            v.push(read(Math.round((t0 + d + s) * hz)));
          // nothing here, it only moved before or after
          if (rough || v.some((x) => x !== v[0])) (o.raw ||= {})[p] = v;
        }
      }
      // the photo shows it opaque and fully drawn
      if (l.props.includes("opacity")) o.end.opacity = 1;
      if (l.wipe) {
        const seen = (src.tracks[l.i + "|dash"] || [])
          .filter(([f]) => f >= sc.f0 && f <= sc.f1)
          .map(([, v]) => v);
        o.end.dash = r3(Math.max(o.end.dash ?? 0, o.init.dash ?? 0, ...seen));
      }
      return o;
    });
    for (const d of sc.drawings || []) {
      const film = await cels(d, sc, hz, n, save),
        own = layers.find((l) => l.id === d.i);
      // it moves as a whole as well
      if (own)
        Object.assign(own, { img: film.img, cels: film.cels, fine: film.fine });
      else layers.push(film);
    }
    layers.sort((a, b) => a.id - b.id);
    const img = async (k, q) =>
      save(
        `${n}-${k}.webp`,
        await sharp(sc.images[k]).webp({ quality: q }).toBuffer(),
      );
    if (sc.images?.plate) {
      sc.plate = await img("plate", 78);
      for (const l of layers) {
        if (l.cels) continue;
        const { photos } = by.get(l.id).look ?? {};
        if (!photos) {
          l.img = await img(l.id, 84);
          continue;
        }
        // one below the other in a single picture
        const [, , width, height] = l.rect.map(Math.round);
        l.img = await save(
          `${n}-${l.id}.webp`,
          await sharp({
            create: {
              width,
              height: height * photos.length,
              channels: 4,
              background: { r: 0, g: 0, b: 0, alpha: 0 },
            },
          })
            .composite(
              photos.map((input, k) => ({ input, left: 0, top: k * height })),
            )
            .webp({ quality: 80 })
            .toBuffer(),
        );
      }
    }
    const off = (g) => {
      // the biggest miss that could be seen: in px, or what a turn or a stretch adds up to at the edge
      let most = 0;
      for (const m of g.members) {
        const r = by.get(m.i).rect,
          size = Math.max(r.r - r.x, r.b - r.y) / 2;
        for (const [p, v = 0] of Object.entries(m.off))
          most = Math.max(
            most,
            /^(x|y|z|width|height|dash)$/.test(p)
              ? v
              : /^scale/.test(p)
                ? v * size
                : /^(rotate|skew)/.test(p)
                  ? (v / 57.3) * size
                  : 0,
          );
      }
      return +most.toFixed(2);
    };
    scenes.push({
      y: Math.round(sc.y),
      wheel: sc.wheel,
      by: sc.by,
      // what the mouse was on
      who: sc.who && {
        name: nameOf(sc.who),
        selector: sc.who.selector ?? sc.who.tag,
        tag: sc.who.tag,
        rect: [
          sc.who.rect.x,
          sc.who.rect.y,
          sc.who.rect.r - sc.who.rect.x,
          sc.who.rect.b - sc.who.rect.y,
        ].map(r3),
      },
      from: scroll ? Math.round(t0 * rec.pace) : undefined,
      pace: scroll ? rec.pace : undefined,
      width: sc.width,
      height: sc.height,
      length: r3(length),
      plate: sc.plate,
      layers,
      motions: G.map((g, k) => ({
        // once for every element is enough
        ...(by.get(g.i).hidden &&
          G.findIndex((o) => o.i === g.i) === k && {
            hidden: by.get(g.i).hidden,
            shown: by.get(g.i).shown,
          }),
        id: `${n}.${k}`,
        name: nameOf(by.get(g.i)),
        ...selector(
          g.members.map((m) => m.i),
          by,
          rec.places || {},
        ),
        tag: by.get(g.i).tag,
        host: by.get(g.i).host,
        frame: by.get(g.i).frame,
        within: by.get(g.i).within,
        via: rec.els[g.i].via,
        drawn: by.get(g.i).drawn && {
          by: by.get(g.i).drawn.by,
          part: by.get(g.i).drawn.part,
          each: g.members.map((m) => by.get(m.i).drawn.target),
          called: g.members.length === 1 ? by.get(g.i).drawn.called : undefined,
        },
        kind: g.kind === "tween" ? "tween" : "raw",
        loop: g.loop && {
          period: r3(g.loop.period),
          yoyo: g.loop.yoyo,
          wait: r3(g.loop.wait || 0) || undefined,
          moves: g.loop.moves > 1 ? g.loop.moves : undefined,
          times: g.loop.times,
        },
        start: r3(g.start),
        dur: r3(g.dur),
        ease: g.ease,
        step: g.members.length > 1 ? r3(g.step) : undefined,
        from: g.from,
        off:
          g.kind === "tween" && !g.loop && !by.get(g.i).drawn
            ? off(g)
            : undefined,
        on: g.on,
        keys: g.keys,
        members: g.members.map((m) => ({
          layer: by.get(m.i).canvas ?? m.i,
          at: r3(m.start - g.start),
          k: g.from ? g.ranks.get(m.i) : undefined,
          props: Object.fromEntries(
            Object.entries(m.props).map(([p, v]) => [
              p,
              p.startsWith("gl.")
                ? v
                : v.map((x) => (typeof x === "string" ? x : r3all(x))),
            ]),
          ),
        })),
      })),
    });
    // a canvas that moves without a single number behind it still has its pictures
    const { motions } = scenes.at(-1);
    for (const d of sc.drawings ?? []) {
      if (!d.fine || d.list.length < 8) continue;
      if (motions.some((m) => m.drawn && m.members[0].layer === d.i)) continue;
      const [first, last] = [d.list[1].f, d.list.at(-1).f],
        l = d.about;
      motions.push({
        id: `${n}.${motions.length}`,
        name: nameOf(l),
        selector: l.path,
        tag: "canvas",
        kind: "raw",
        frame: d.frame,
        drawn: { by: "film", each: [] },
        start: r3(Math.max(0, (first - sc.f0) / hz)),
        dur: r3(Math.max(0.1, (last - first) / hz)),
        members: [{ layer: d.i, at: 0, props: {} }],
      });
    }
  }
  return {
    url: rec.url,
    title: rec.title,
    seen: rec.seen,
    scenes: scenes.filter((s) => s.motions.length),
  };
}
module.exports = { toSheet };
