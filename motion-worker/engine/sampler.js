// Reads the rendered state of the page, one virtual frame at a time. What moved lately, or has just been touched by
// a script, is read on every frame. The rest takes turns.
(() => {
  const TURNS = 4,
    WARM = 40;
  const ids = new WeakMap();
  const els = [];
  let n = 0;
  const name = (e) => {
    const c = [...e.classList].slice(0, 2).join(".");
    return (
      e.dataset.id ||
      (e.id ? "#" + e.id : e.tagName.toLowerCase() + (c ? "." + c : ""))
    );
  };
  const scan = () => {
    for (const e of document.body.querySelectorAll("*"))
      if (
        !ids.has(e) &&
        !/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(e.tagName)
      ) {
        ids.set(e, els.length);
        els.push({
          e,
          name: name(e),
          text: e.childElementCount ? "" : e.textContent.trim().slice(0, 40),
          up: ids.get(e.parentElement) ?? -1,
          hot: 0,
          // how the parts of a clip-path or a colour are put together again
          shape: {},
        });
      }
  };

  // touched by a script since the last frame
  const touched = new Set();
  let everything = true;
  const note = (list) => {
    for (const r of list) {
      if (r.type === "childList") {
        if (r.addedNodes.length) n = 0;
        continue;
      }
      // a class or a variable can change anything below it
      if (
        r.attributeName === "class" ||
        r.target.style?.cssText?.includes("--")
      )
        everything = true;
      else touched.add(r.target);
    }
  };
  const watch = new MutationObserver(note);
  watch.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["style", "class", "transform"],
  });

  /** A set of tracks and what each element looked like when it was last read. */
  const book = () => ({ tracks: {}, seen: new Map() });
  const main = book();
  const put = (b, m, i, p, v, f) => {
    const l = m.v[p];
    if (l === undefined) {
      m.v[p] = v;
      m.born[p] = f;
      return;
    }
    if (Math.abs(l - v) <= 1e-6) return;
    m.v[p] = v;
    m.moved = true;
    const T = (b.tracks[i + "|" + p] ||= [[m.born[p] ?? m.first, l]]);
    if (T[T.length - 1][0] < m.f) T.push([m.f, l]);
    T.push([f, v]);
  };

  const DEG = 180 / Math.PI;
  const near = (v, last) => {
    if (last === undefined) return v;
    while (v - last > 180) v -= 360;
    while (v - last < -180) v += 360;
    return v;
  };
  /** Takes a matrix apart the way GSAP puts one together: move, rotate, rotateY, rotateX, skew, scale. */
  const parts = (m, was) => {
    const o = {
      x: m.m41,
      y: m.m42,
      z: m.m43,
      // a whole turn looks like none at all
      rotateX: near(0, was.rotateX),
      rotateY: near(0, was.rotateY),
    };
    let { m11: a, m12: b, m21: c, m22: d } = m;
    if (!m.is2D) {
      const len = (x, y, z) => Math.hypot(x, y, z) || 1e-9,
        sx = len(m.m11, m.m12, m.m13),
        sy = len(m.m21, m.m22, m.m23),
        sz = len(m.m31, m.m32, m.m33),
        ry = Math.asin(Math.max(-1, Math.min(1, -m.m13 / sx))) * DEG,
        rx = Math.atan2(m.m23 / sy, m.m33 / sz) * DEG,
        rz = Math.atan2(m.m12, m.m11) * DEG;
      if (Math.abs(rx) > 0.01 || Math.abs(ry) > 0.01) {
        // every turn in space can be written two ways, the one closer to the last frame is right
        const one = [rz, ry, rx],
          two = [rz + 180, 180 - ry, rx + 180],
          last = [was.rotate ?? 0, was.rotateY ?? 0, was.rotateX ?? 0],
          far = (t) =>
            t.reduce((s, v, i) => s + Math.abs(near(v, last[i]) - last[i]), 0),
          t = far(one) <= far(two) + 1e-6 ? one : two;
        return {
          ...o,
          rotate: near(t[0], last[0]),
          rotateY: near(t[1], last[1]),
          rotateX: near(t[2], last[2]),
          scaleX: sx,
          scaleY: sy,
          skewX: 0,
          skewY: 0,
        };
      }
    }
    const size = Math.hypot(a, b),
      other = Math.hypot(c, d);
    // squashed to nothing: there's no telling which way it's turned
    if (size < 1e-4 || other < 1e-4)
      return {
        ...o,
        scaleX: size,
        scaleY: other,
        rotate:
          size < 1e-4 ? was.rotate : near(Math.atan2(b, a) * DEG, was.rotate),
        skewX: was.skewX ?? 0,
        skewY: was.skewY ?? 0,
      };
    const flat = 1e-5 * (size + other);
    if (Math.abs(c) < flat && Math.abs(b) >= flat && a > 0)
      return {
        ...o,
        rotate: near(0, was.rotate),
        skewX: 0,
        skewY: Math.atan(b / a) * DEG,
        scaleX: a,
        scaleY: d,
      };
    let sx = size,
      sy = (a * d - b * c) / size,
      r = Math.atan2(b, a) * DEG;
    const skew = Math.atan((a * c + b * d) / (a * d - b * c)) * DEG;
    // mirrored left to right, not turned over
    if (sy < 0 && Math.abs(near(r, was.rotate ?? 0) - (was.rotate ?? 0)) > 90) {
      sx = -sx;
      sy = -sy;
      r -= 180;
    }
    return {
      ...o,
      scaleX: sx,
      scaleY: sy,
      rotate: near(r, was.rotate),
      skewX: Math.abs(skew) < 1e-4 ? 0 : skew,
      skewY: 0,
    };
  };

  const FILTERS = {
    blur: 0,
    brightness: 1,
    contrast: 1,
    grayscale: 0,
    saturate: 1,
    sepia: 0,
    invert: 0,
    "hue-rotate": 0,
  };
  const colour = (put, p, s) => {
    const v = s.match(/-?[\d.]+(?:e-?\d+)?/g);
    // only rgb() and rgba(): the numbers of other notations mean something else
    if (!/^rgb/.test(s) || !v) return;
    put(p + ":0", +v[0]);
    put(p + ":1", +v[1]);
    put(p + ":2", +v[2]);
    put(p + ":3", v[3] === undefined ? 1 : +v[3]);
  };
  const read = (b, o, i, f) => {
    const s = getComputedStyle(o.e);
    let m = b.seen.get(i);
    if (!m) b.seen.set(i, (m = { f, first: f, v: {}, born: {} }));
    m.moved = false;
    const P = (p, v) => put(b, m, i, p, v, f);
    P("opacity", +s.opacity);
    const t =
      s.transform === "none" ? null : new DOMMatrixReadOnly(s.transform);
    let v = t
      ? parts(t, m.v)
      : {
          x: 0,
          y: 0,
          z: 0,
          scaleX: 1,
          scaleY: 1,
          rotate: near(0, m.v.rotate),
          rotateX: near(0, m.v.rotateX),
          rotateY: near(0, m.v.rotateY),
          skewX: 0,
          skewY: 0,
        };
    if (s.translate !== "none") {
      const [x = 0, y = 0] = s.translate.split(" ").map(parseFloat);
      v.x += x;
      v.y += y;
    }
    if (s.scale !== "none") {
      const [x, y = x] = s.scale.split(" ").map(Number);
      v.scaleX *= x;
      v.scaleY *= y;
    }
    if (s.rotate !== "none")
      v.rotate = near(v.rotate + (parseFloat(s.rotate) || 0), m.v.rotate);
    if (t && !t.is2D) {
      // the last row is the third one divided by the distance, whichever way it's turned
      const w = Math.hypot(t.m14, t.m24, t.m34);
      // GSAP lets the distance itself shrink to nothing on the way, so what it began with counts
      if (w > 1e-5)
        o.deep = Math.max(
          o.deep ?? 0,
          Math.round(Math.hypot(t.m13, t.m23, t.m33) / w),
        );
    }
    for (const k in v) if (v[k] !== undefined) P(k, v[k]);

    if (o.e instanceof SVGElement && s.strokeDasharray !== "none") {
      // how much of the line is drawn, whether by a growing dash or by sliding one dash along
      const dash = s.strokeDasharray.split(/[\s,]+/).map(parseFloat);
      const from = -parseFloat(s.strokeDashoffset) || 0,
        whole = (o.whole ??=
          o.e.pathLength?.baseVal || o.e.getTotalLength?.() || dash[0]);
      const drawn = Math.min(whole, from + dash[0]) - Math.max(0, from);
      P("dash", Math.max(0, drawn) || 0);
    }

    if (s.filter !== "none" || m.filter) {
      m.filter = true;
      const got = {};
      for (const [, k, x] of s.filter.matchAll(/([a-z-]+)\((-?[\d.e-]+)/g))
        if (k in FILTERS) got[k] = +x;
      for (const k in FILTERS)
        if (k in got || m.v[k] !== undefined) {
          if (m.v[k] === undefined && m.f < f) m.v[k] = FILTERS[k];
          P(k, got[k] ?? FILTERS[k]);
        }
    }

    if (s.clipPath !== "none") {
      let c = s.clipPath;
      const inset = c.match(/^inset\(([^)]*?)( round .*)?\)$/);
      if (inset) {
        const [a, r = a, d = a, l = r] = inset[1].trim().split(/\s+/);
        c = `inset(${a} ${r} ${d} ${l}${inset[2] ?? ""})`;
      }
      const numbers = c.match(/-?[\d.]+(?:e-?\d+)?/g) || [],
        // 0 is written as px even next to a percentage
        shape = c.replace(/-?[\d.]+(?:e-?\d+)?/g, "#").replace(/#px/g, "#%");
      if (/^(inset|polygon|circle|ellipse)/.test(c)) {
        const key = shape + numbers.length;
        // from one kind of shape to another isn't a movement
        if (m.clip !== key) {
          for (const k in m.v)
            if (k.startsWith("clip:")) {
              delete m.v[k];
              delete m.born[k];
            }
          m.clip = key;
        }
        if (/%/.test(c) || !o.shape.clip)
          o.shape.clip = c.replace(/-?[\d.]+(?:e-?\d+)?/g, "#");
        numbers.slice(0, 24).forEach((x, k) => P("clip:" + k, +x));
      }
    }

    colour(P, "background", s.backgroundColor);
    colour(P, "color", s.color);
    if (o.e instanceof SVGElement) {
      colour(P, "fill", s.fill);
      colour(P, "stroke", s.stroke);
    } else {
      colour(P, "border", s.borderTopColor);
      P("radius", parseFloat(s.borderTopLeftRadius) || 0);
      P("spacing", parseFloat(s.letterSpacing) || 0);
      // sizes change with everything around them, only what a script sets counts
      if (o.sized || o.e.style.width) P("width", parseFloat(s.width) || 0);
      if (o.sized || o.e.style.height) P("height", parseFloat(s.height) || 0);
    }
    m.f = f;
    return m.moved;
  };

  window.__sample = (f) => {
    note(watch.takeRecords());
    if (n++ % 10 === 0) scan();
    const heat = (e) => {
      const i = ids.get(e);
      if (i !== undefined) els[i].hot = Math.max(els[i].hot, f + 2);
    };
    touched.forEach(heat);
    touched.clear();
    __clock.targets().forEach(heat);
    if (n % 10 === 1)
      for (const e of __clock.sized())
        if (ids.has(e)) els[ids.get(e)].sized = true;
    const all = everything;
    everything = false;
    els.forEach((o, i) => {
      if (!o.e.isConnected) return;
      if (!all && o.hot < f && i % TURNS !== f % TURNS) return;
      if (read(main, o, i, f)) o.hot = f + WARM;
    });
  };
  window.__els = els;
  window.__tracks = main.tracks;
  /** How much there is in the book, to tell whether anything happened. */
  window.__moved = () => {
    let n = 0;
    for (const k in main.tracks) n += main.tracks[k].length;
    return n;
  };

  // The second look: the same elements, read once for every place the page can be scrolled to.
  let sweep;
  window.__sweep = {
    start() {
      sweep = book();
      window.__swept = sweep.tracks;
      const moved = new Set(
        Object.keys(main.tracks).map((k) => +k.split("|")[0]),
      );
      // on a big page only what has moved before or has been touched by a script
      sweep.who = [...els.keys()].filter(
        (i) =>
          els[i].e.isConnected &&
          (els.length < 1200 || moved.has(i) || els[i].e.hasAttribute("style")),
      );
      sweep.restless = new Set();
      sweep.pins = {};
    },
    /** What moves without any scrolling, compared to a moment ago. */
    restless(first) {
      const now = new Map(),
        out = [];
      for (const i of sweep.who) {
        const s = getComputedStyle(els[i].e);
        now.set(
          i,
          s.transform + s.opacity + s.translate + s.filter + s.clipPath,
        );
        if (!first && sweep.was.get(i) !== now.get(i) && !sweep.restless.has(i))
          out.push(i);
      }
      sweep.was = now;
      return out;
    },
    ignore: (list) => list.forEach((i) => sweep.restless.add(i)),
    read(k) {
      for (const i of sweep.who)
        if (els[i].e.isConnected) read(sweep, els[i], i, k);
      for (const e of document.querySelectorAll(".pin-spacer > *")) {
        const i = ids.get(e);
        if (i !== undefined && getComputedStyle(e).position === "fixed")
          (sweep.pins[i] ||= [k, k])[1] = k;
      }
    },
    /** What follows the scroll: it moves over several places, and stands still when the page does. */
    done() {
      const out = {};
      for (const [k, T] of Object.entries(sweep.tracks)) {
        const [i, p] = k.split("|");
        if (sweep.restless.has(+i) || T.length < 4) continue;
        const v = T.map((x) => x[1]),
          range = Math.max(...v) - Math.min(...v);
        let most = 0,
          steps = 0;
        for (let j = 1; j < T.length; j++) {
          const d = Math.abs(v[j] - v[j - 1]) / range;
          if (d > 1e-4) steps++;
          most = Math.max(most, d / (T[j][0] - T[j - 1][0]));
        }
        if (steps >= 4 && most < 0.6)
          out[k] = [v[1] === v[0] ? T[1][0] : T[0][0], T[T.length - 1][0]];
      }
      return out;
    },
    pins: () => sweep.pins,
  };

  const UTILITY =
    /^(flex|grid|block|inline|hidden|absolute|relative|fixed|sticky|static|container|uppercase|truncate|border|rounded|shadow|transition|transform|pointer|overflow|tracking|leading|font|text|bg|min|max|w|h|p|m|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|gap|space|items|justify|self|content|col|row|order|z|top|left|right|bottom|inset|opacity|select|cursor|duration|ease|object|aspect|size|scale|translate|origin|will|is|has|active|in|open|visible|loaded|show|animated?)(-|$)/;
  const names = (e) => {
    const out = [];
    // ids that are made up on every build don't help anyone
    if (e.id && !/\d{3,}|[:«»]/.test(e.id)) out.push("#" + CSS.escape(e.id));
    for (const c of e.classList)
      if (
        c.length > 1 &&
        !UTILITY.test(c) &&
        /^[a-z][\w-]*$/i.test(c) &&
        !/__?[a-z0-9]{5,}$|\d{3,}/i.test(c)
      )
        out.push("." + c);
    for (const { name, value } of e.attributes)
      if (
        /^data-/.test(name) &&
        !/^data-(mx|v-|react|state|svg|index|scroll|speed)/.test(name)
      )
        if (
          value &&
          value.length < 24 &&
          !/^[\d. -]+$/.test(value) &&
          !/["\\\n]/.test(value)
        )
          out.push(`[${name}="${value}"]`);
        else if (!value) out.push(`[${name}]`);
    return out.slice(0, 5);
  };
  const found = new Map();
  const matches = (sel) => {
    if (!found.has(sel)) {
      let list = [];
      try {
        list = [...document.querySelectorAll(sel)].map((e) => ids.get(e));
      } catch {}
      found.set(sel, list);
    }
    return found.get(sel);
  };
  /** Selectors for an element, simple ones first, each with everything else it would pick up. */
  window.__ways = (e) => {
    const tag = e.tagName.toLowerCase(),
      own = names(e),
      out = [],
      add = (sel) => {
        const m = matches(sel);
        if (m.length && m.length <= 120) out.push([sel, m]);
      };
    own.forEach(add);
    if (own.length > 1) add(own[0] + own[1]);
    if (/^(h[1-6]|nav|header|footer|main|figure|li|svg|path)$/.test(tag))
      add(tag);
    let hops = 0;
    for (
      let a = e.parentElement;
      a && a !== document.body && hops < 4;
      a = a.parentElement
    ) {
      const up = names(a)[0];
      if (!up) continue;
      hops++;
      for (const o of own.length ? own.slice(0, 2) : [tag]) add(`${up} ${o}`);
      if (a === e.parentElement) {
        add(`${up} > *`);
        add(`${up} > ${tag}`);
        add(`${up} > :nth-child(${[...a.children].indexOf(e) + 1})`);
      }
    }
    if (!out.some(([, m]) => m.length === 1)) {
      // the long way round: always right, never pretty
      const path = [];
      let a = e;
      for (; a && a !== document.body; a = a.parentElement) {
        const own = names(a).find((n) => matches(n).length === 1);
        if (own) {
          path.unshift(own);
          break;
        }
        path.unshift(
          `${a.tagName.toLowerCase()}:nth-child(${[...a.parentElement.children].indexOf(a) + 1})`,
        );
      }
      add(path.join(" > "));
    }
    return out;
  };

  /** Where an element and everything around it lies on the page, before anything moves it. */
  window.__places = (i) => {
    const top = (e) => {
      let y = 0;
      for (let a = e; a; a = a.offsetParent) {
        if (getComputedStyle(a).position === "fixed") {
          const held = a.closest(".pin-spacer");
          return held ? y + top(held) : null;
        }
        y += a.offsetTop;
      }
      return y;
    };
    const out = [];
    let e = els[i].e;
    // it has been taken off the page since
    if (!e.isConnected) return out;
    const inside = els[i].e;
    while (e && !(e instanceof HTMLElement)) e = e.parentElement;
    for (; e && e !== document.body && out.length < 7; e = e.parentElement) {
      if (e.classList.contains("pin-spacer")) continue;
      const y = top(e);
      if (y === null) break;
      out.push({
        i: ids.get(e),
        own: e === inside,
        name: window.__ways(e).find(([, m]) => m.length === 1)?.[0],
        top: y,
        height: e.offsetHeight,
      });
    }
    return out;
  };

  /** The parts of a colour or a clip-path that didn't change while the others did. */
  const still = (b) => {
    const out = {};
    for (const k in b.tracks) {
      const [i, p] = k.split("|"),
        [name, part] = p.split(":");
      if (part === undefined) continue;
      const v = b.seen.get(+i)?.v || {};
      for (const q in v)
        if (q.startsWith(name + ":") && !b.tracks[i + "|" + q])
          out[i + "|" + q] = v[q];
    }
    return out;
  };
  window.__dump = () => ({
    els: els.map((o) => ({
      name: o.name,
      text: o.text,
      up: o.up,
      shape: o.shape,
      deep: o.deep,
    })),
    tracks: main.tracks,
    swept: sweep?.tracks,
    still: still(main),
    sweptStill: sweep && still(sweep),
  });
})();
