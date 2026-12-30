// Turns a recording into the document the interface draws: scenes, layers and columns of motion.
const sharp = require("sharp");
const { analyse } = require("./fit");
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
  const n = rawName(l);
  return /^[a-z]/.test(n) ? n[0].toUpperCase() + n.slice(1) : n;
};
const r3 = (n) => +n.toFixed(3);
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
    clip: null,
    origin: [0, 0],
    wipe: false,
    init: {},
    end: {},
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
async function toSheet(rec, save, { fitFor } = {}) {
  const seen = new Set(rec.scenes.flatMap((sc) => sc.layers.map((l) => l.i)));
  const all = analyse(rec, seen, fitFor),
    hz = rec.hz,
    scenes = [];
  for (const [n, sc] of rec.scenes.entries()) {
    const t0 = sc.f0 / hz,
      t1 = sc.f1 / hz,
      by = new Map(sc.layers.map((l) => [l.i, l]));
    const at = (k, f) => {
      let v;
      for (const [g, x] of rec.tracks[k] || []) {
        if (g > f) break;
        v = x;
      }
      return v;
    };
    // 1. one motion per element and curve
    const M = [];
    for (const a of all) {
      if (
        a.start < t0 - 0.03 ||
        a.start >= t1 ||
        !by.has(a.i) ||
        a.kind === "jump" ||
        a.prop.startsWith("clip")
      )
        continue;
      const kind = a.kind === "tween" && !a.repeats ? "tween" : "raw";
      const key = JSON.stringify(a.spec || a.kind);
      const m =
        kind === "tween" &&
        M.find(
          (m) =>
            m.i === a.i &&
            m.kind === "tween" &&
            m.key === key &&
            Math.abs(m.start - Math.max(0, a.start - t0)) < 0.02 &&
            Math.abs(m.dur - a.dur) < 0.02,
        );
      if (m) m.props[a.prop] = [r3(a.from), r3(a.to)];
      else
        M.push({
          i: a.i,
          kind,
          loop: !!a.repeats,
          key,
          start: Math.max(0, a.start - t0),
          dur: a.dur,
          ease: a.spec,
          rms: a.rms,
          props: { [a.prop]: [r3(a.from), r3(a.to)] },
        });
    }
    // raw motion of one element is a single column, played back from its samples
    const raw = new Map();
    const T = [];
    for (const m of M) {
      if (m.kind === "tween") {
        T.push(m);
        continue;
      }
      const r = raw.get(m.i);
      if (r) {
        Object.assign(r.props, m.props);
        r.start = Math.min(r.start, m.start);
        r.dur = Math.max(r.dur, m.start + m.dur - r.start);
        r.loop ||= m.loop;
      } else {
        raw.set(m.i, m);
        T.push(m);
      }
    }
    // 2. staggered siblings become one column
    const G = [];
    for (const m of T.sort((a, b) => a.start - b.start)) {
      const l = by.get(m.i),
        pk = Object.keys(m.props).sort().join();
      const g =
        m.kind === "tween" &&
        G.find((g) => {
          if (
            g.kind !== "tween" ||
            g.path !== l.path ||
            g.pk !== pk ||
            g.key !== m.key ||
            Math.abs(g.dur - m.dur) > 0.02
          )
            return false;
          const last = g.members[g.members.length - 1].at,
            d = m.start - last;
          return g.members.length === 1
            ? d < 0.4
            : Math.abs(d - g.step) < 0.015;
        });
      if (g) {
        if (g.members.length === 1) g.step = m.start - g.members[0].at;
        g.members.push({ layer: m.i, at: m.start, props: m.props });
      } else
        G.push({
          ...m,
          path: l.path,
          pk,
          name: nameOf(l),
          members: [{ layer: m.i, at: m.start, props: m.props }],
        });
    }
    const ends = T.filter((m) => !m.loop).map((m) => m.start + m.dur);
    const length = Math.min(t1 - t0, Math.max(0.8, ...ends) + 0.25);
    const used = new Set(T.map((m) => m.i));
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
        origin: l.origin.map(r3),
        wipe: l.wipe,
        init: {},
        end: {},
      };
      for (const p of l.props) {
        o.init[p] = r3(at(l.i + "|" + p, sc.f0 + 1) ?? 0);
        o.end[p] = r3(at(l.i + "|" + p, sc.f1) ?? 0);
      }
      const jumps = all.some(
        (a) =>
          a.i === l.i && a.kind === "jump" && a.start >= t0 && a.start < t1,
      );
      if (raw.has(l.i) || !used.has(l.i) || jumps) {
        o.raw = {};
        for (const p of l.props) {
          const v = [];
          for (let f = sc.f0; f <= sc.f0 + length * hz; f += 4)
            v.push(r3(at(l.i + "|" + p, f) ?? 0));
          o.raw[p] = v;
        }
      }
      // the photo shows it opaque and fully drawn
      if (l.props.includes("opacity")) o.end.opacity = 1;
      if (l.wipe) {
        const seen = (rec.tracks[l.i + "|dash"] || [])
          .filter(([f]) => f >= sc.f0 && f <= sc.f1)
          .map(([, v]) => v);
        o.end.dash = r3(Math.max(o.end.dash, o.init.dash, ...seen));
      }
      return o;
    });
    for (const d of sc.drawings || [])
      layers.push(await cels(d, sc, hz, n, save));
    layers.sort((a, b) => a.id - b.id);
    const img = async (k, q) =>
      save(
        `${n}-${k}.webp`,
        await sharp(sc.images[k]).webp({ quality: q }).toBuffer(),
      );
    if (sc.images.plate) {
      sc.plate = await img("plate", 78);
      for (const l of layers) if (!l.cels) l.img = await img(l.id, 84);
    }
    scenes.push({
      y: Math.round(sc.y),
      width: sc.width,
      height: sc.height,
      length: r3(length),
      plate: sc.plate,
      layers,
      motions: G.map((g, k) => ({
        id: `${n}.${k}`,
        name: g.name,
        selector: g.path,
        kind: g.kind,
        loop: g.loop || undefined,
        start: r3(g.start),
        dur: r3(g.dur),
        ease: g.ease,
        step: g.members.length > 1 ? r3(g.step) : undefined,
        error: g.rms === undefined ? undefined : r3(g.rms * 100),
        members: g.members.map((m) => ({
          layer: m.layer,
          at: r3(m.at - g.start),
          props: m.props,
        })),
      })),
    });
  }
  return {
    url: rec.url,
    title: rec.title,
    scenes: scenes.filter((s) => s.motions.length),
  };
}
module.exports = { toSheet };
