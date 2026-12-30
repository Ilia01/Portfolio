// Reads the rendered state of the page, one virtual frame at a time. What moved lately, or has just been touched by
// a script, is read on every frame. The rest takes turns.
(() => {
  const TURNS = 4,
    WARM = 40;
  const ids = new WeakMap();
  const els = [];
  let n = 0;
  // ::before and ::after have no element, so they're kept under the one they belong to
  const pseudos = new Map();
  const pseudo = (e, name) => {
    const mine = pseudos.get(e) || pseudos.set(e, {}).get(e);
    if (mine[name] === undefined) {
      mine[name] = els.length;
      els.push({
        e,
        pseudo: name,
        name: `${els[ids.get(e)]?.name ?? ""}${name}`,
        text: "",
        up: ids.get(e) ?? -1,
        hot: 0,
        shape: {},
        looks: new Set(),
      });
    }
    return mine[name];
  };
  window.__idOf = (e) => ids.get(e);
  /** What can't be seen right now, and why. */
  window.__hidden = () => {
    window.__before = new Map();
    els.forEach(({ e, pseudo }, i) => {
      if (pseudo) return;
      const s = getComputedStyle(e);
      window.__before.set(
        i,
        !e.isConnected
          ? "gone"
          : s.display === "none"
            ? "display"
            : s.visibility === "hidden"
              ? "visibility"
              : "",
      );
    });
  };

  /** Read for every element. Everything else only once something is seen to change it. */
  const USUAL =
    /^(transform|translate|rotate|scale|opacity|filter|clip-path|(background-|border-.*|)color|width|height|fill|stroke|stroke-dash.*|letter-spacing|border-.*radius|visibility|display|content-visibility|z-index|pointer-events|cursor|transition.*|animation.*|will-change|overflow.*|position|content|user-select|touch-action|-webkit-.*(highlight|user).*|transform-(origin|box|style)|perspective-origin|-?x|-?y)$/;
  const ATTRS = [
    "d",
    "points",
    "cx",
    "cy",
    "r",
    "rx",
    "ry",
    "x",
    "y",
    "x1",
    "y1",
    "x2",
    "y2",
    "width",
    "height",
    "offset",
    "viewBox",
    "stdDeviation",
    "baseFrequency",
    "scale",
  ];
  const name = (e) => {
    const c = [...e.classList].slice(0, 2).join(".");
    return (
      e.dataset.id ||
      (e.id ? "#" + e.id : e.tagName.toLowerCase() + (c ? "." + c : ""))
    );
  };
  /** The parent, out through a shadow root as well. */
  const up = (e) => e.parentElement || e.getRootNode().host || null;
  window.__up = up;
  const watched = new WeakSet();
  const scan = (root = document.body) => {
    for (const e of root.querySelectorAll("*")) {
      if (
        !ids.has(e) &&
        !/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(e.tagName)
      ) {
        ids.set(e, els.length);
        els.push({
          e,
          name: name(e),
          text: e.childElementCount ? "" : e.textContent.trim().slice(0, 40),
          up: ids.get(up(e)) ?? -1,
          hot: 0,
          // how the parts of a clip-path or a colour are put together again
          shape: {},
          // less usual things that something changes: "css.mask-size", "attr.cx"
          looks: new Set(),
        });
      }
      const inside = __clock.shadow(e);
      if (!inside) continue;
      if (!watched.has(inside)) {
        watched.add(inside);
        watch.observe(inside, WATCH);
      }
      scan(inside);
    }
  };

  // touched by a script since the last frame
  const touched = new Set();
  let everything = true;
  /** What a script has put on an element that isn't read anyway. */
  const written = (e) => {
    const o = els[ids.get(e)];
    if (!o || !e.style) return;
    for (const p of e.style)
      if (!USUAL.test(p) && /\d/.test(e.style.getPropertyValue(p)))
        o.looks.add("css." + p);
  };
  const note = (list) => {
    for (const r of list) {
      if (r.type === "childList") {
        if (r.addedNodes.length) n = 0;
        continue;
      }
      // a class or a variable can change anything below it
      if (ATTRS.includes(r.attributeName)) {
        const i = ids.get(r.target);
        if (i !== undefined && r.target instanceof SVGElement)
          els[i].looks.add("attr." + r.attributeName);
        touched.add(r.target);
        continue;
      }
      if (
        r.attributeName === "class" ||
        r.target.style?.cssText?.includes("--")
      )
        everything = true;
      if (r.attributeName === "style") written(r.target);
      touched.add(r.target);
    }
  };
  const watch = new MutationObserver(note);
  const WATCH = {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["style", "class", "transform", ...ATTRS],
  };
  watch.observe(document, WATCH);

  /** A set of tracks and what each element looked like when it was last read. */
  const book = () => ({ tracks: {}, seen: new Map() });
  const main = book();
  const put = (b, m, i, p, v, f, least = 1e-6) => {
    const l = m.v[p];
    if (l === undefined) {
      m.v[p] = v;
      m.born[p] = f;
      return;
    }
    if (Math.abs(l - v) <= least) return;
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
        ry = Math.asin(Math.max(-1, Math.min(1, -m.m13 / sx))) * DEG;
      let rx = Math.atan2(m.m23 / sy, m.m33 / sz) * DEG,
        rz = Math.atan2(m.m12, m.m11) * DEG;
      // seen exactly from the side the other two turns look the same, so one stays as it was
      if (90 - Math.abs(ry) < 0.02) {
        rx = was.rotateX ?? 0;
        rz =
          ry > 0
            ? rx - Math.atan2(m.m21, m.m22) * DEG
            : Math.atan2(-m.m21, m.m22) * DEG - rx;
      }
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

  const NUMBER =
    /(?<![\w#.-])-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?|(?<=[MLHVCSQTAZmlhvcsqtaz])-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g;
  const length = (v, size) =>
    /%$/.test(v) ? (parseFloat(v) / 100) * size : parseFloat(v) || 0;
  /** Everything that moves an element, in one matrix: translate, rotate and scale go on outside the transform. */
  const whole = (e, s) => {
    const t =
      s.transform === "none" ? null : new DOMMatrixReadOnly(s.transform);
    if (s.translate === "none" && s.scale === "none" && s.rotate === "none")
      return t;
    const m = new DOMMatrix();
    if (s.translate !== "none") {
      const [x, y = "0", z = "0"] = s.translate.split(" ");
      m.translateSelf(
        length(x, e.offsetWidth ?? 0),
        length(y, e.offsetHeight ?? 0),
        parseFloat(z),
      );
    }
    if (s.rotate !== "none") {
      const r = s.rotate.split(" "),
        angle = parseFloat(r.pop()),
        axis =
          { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[r[0]] || r.map(Number);
      if (r.length) m.rotateAxisAngleSelf(...axis, angle);
      else m.rotateSelf(angle);
    }
    if (s.scale !== "none") {
      const [x, y = x, z = 1] = s.scale.split(" ").map(Number);
      m.scaleSelf(x, y, z);
    }
    return t ? m.multiplySelf(t) : m;
  };
  window.__whole = whole;

  /**
   * How much of its content a box shows that opens from 0fr to 1fr. The browser gives the row in px, and halfway those
   * don't even agree with the size of the box.
   */
  const unfolded = (o, name) => {
    const { e } = o;
    const [, way] = name.match(/^grid-template-(rows|columns)$/) || [],
      only = e.firstElementChild;
    if (!way || e.childElementCount !== 1) return "";
    const s = getComputedStyle(only),
      full = way === "rows" ? only.scrollHeight : only.scrollWidth,
      now = only.getBoundingClientRect()[way === "rows" ? "height" : "width"];
    if (s.overflow === "visible" || !full || now > full + 1) return "";
    // a box as high as what's in it opens that far, and shows that share of it in there. In one with a height of its
    // own it's the row that says it
    const box = getComputedStyle(e),
      size = e.getBoundingClientRect(),
      room =
        way === "rows"
          ? size.height -
            [
              "paddingTop",
              "paddingBottom",
              "borderTopWidth",
              "borderBottomWidth",
            ].reduce((n, k) => n + parseFloat(box[k]), 0)
          : Infinity,
      part = room < full + 1 ? room / full : now / Math.min(room, size.width);
    // the first few steps are too small to be seen in the box, but a transition says how far it is
    const { progress } = o.folds?.effect.getComputedTiming() ?? {};
    if (progress === null) o.folds = undefined;
    else if (progress !== undefined) {
      o.way ??= part < 0.02 ? 1 : part > 0.98 ? -1 : 0;
      if (o.way) return `${o.way > 0 ? progress : 1 - progress}fr`;
    }
    o.way = undefined;
    return `${Math.round(part * 1e4) / 1e4}fr`;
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
    const s = getComputedStyle(o.e, o.pseudo);
    let m = b.seen.get(i);
    if (!m) b.seen.set(i, (m = { f, first: f, v: {}, born: {} }));
    m.moved = false;
    const P = (p, v) => put(b, m, i, p, v, f);
    P("opacity", +s.opacity);
    const t = whole(o.e, s);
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
    // while a view transition runs, the element itself is hidden and its picture is what moves
    if (o.crossing) Object.assign(v, o.crossing);
    if (t && !t.is2D) {
      // the last row is the third one divided by the distance, whichever way it's turned
      const w = Math.hypot(t.m14, t.m24, t.m34);
      // GSAP lets the distance itself shrink to nothing on the way, so what it began with counts
      if (w > 1e-5)
        o.deep = Math.max(
          o.deep ?? 0,
          Math.round(Math.hypot(t.m13, t.m23, t.m33) / w),
        );
      else if (o.deep === undefined) {
        // the depth may come from the parent
        const p = up(o.e);
        o.deep =
          (p && parseFloat(getComputedStyle(p).perspective)) || undefined;
      }
    }
    // the browser rounds a matrix, and in space that makes the angles tremble a little
    for (const k in v)
      if (v[k] !== undefined)
        put(b, m, i, k, v[k], f, t && !t.is2D && /^rot/.test(k) ? 5e-4 : 1e-6);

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
      const own = !o.pseudo && o.e.style;
      if (o.wide || own.width) P("width", parseFloat(s.width) || 0);
      if (o.tall || own.height) P("height", parseFloat(s.height) || 0);
    }
    for (const k of o.looks) {
      const [where, name] = [
          k.slice(0, k.indexOf(".")),
          k.slice(k.indexOf(".") + 1),
        ],
        text = (
          where === "css"
            ? unfolded(o, name) || s.getPropertyValue(name)
            : (o.e.getAttribute(name) || "").replace(/(\d)-/g, "$1 -")
        )
          .replace(/rgb\(([^)]*)\)/g, "rgba($1, 1)")
          .trim(),
        // the numbers inside a name or an address aren't values
        numbers = /url\(/.test(text) ? [] : text.match(NUMBER) || [];
      if (!numbers.length || numbers.length > 300) continue;
      const shape = text.replace(NUMBER, "#").replace(/#px/g, "#px");
      if (m.look?.[k] !== shape) {
        for (const q in m.v)
          if (q.startsWith(k + ":")) {
            delete m.v[q];
            delete m.born[q];
          }
        (m.look ||= {})[k] = shape;
      }
      o.shape[k] = shape;
      numbers.forEach((x, n) => P(k + ":" + n, +x));
    }
    m.f = f;
    return m.moved;
  };

  /** Where the pictures of a view transition are, told from where the element is going to be. */
  const cross = (running) => {
    const now = new Set();
    for (const [, part] of running) {
      const [, kind, name] =
        part?.match(/^::view-transition-(group|new)\((.+)\)$/) || [];
      if (!name || name === "root") continue;
      let i = crossed.get(name);
      if (i === undefined) {
        i = els.findIndex(
          (o) =>
            !o.pseudo &&
            o.e.isConnected &&
            getComputedStyle(o.e).viewTransitionName === name,
        );
        crossed.set(name, i);
      }
      if (i < 0) continue;
      now.add(i);
      const o = els[i],
        s = getComputedStyle(document.documentElement, part);
      o.crossing ||= { x: 0, y: 0 };
      if (kind === "group") {
        const t = new DOMMatrixReadOnly(
            s.transform === "none" ? "" : s.transform,
          ),
          r = o.e.getBoundingClientRect(),
          w = parseFloat(s.width) / r.width,
          h = parseFloat(s.height) / r.height;
        Object.assign(o.crossing, {
          x: t.m41 - r.left + ((w - 1) * r.width) / 2,
          y: t.m42 - r.top + ((h - 1) * r.height) / 2,
          scaleX: w,
          scaleY: h,
        });
        o.via = "view transition";
      }
    }
    if (!crossed.size) return;
    for (const i of crossed.values())
      if (i >= 0 && els[i].crossing) {
        if (!now.has(i)) els[i].crossing = undefined;
        // once more after it's over, to see it standing still
        touched.add(els[i].e);
      }
    if (!now.size) crossed.clear();
  };
  const crossed = new Map();

  /** The same for everything inside the canvases. Each thing in there is kept like an element of its own. */
  const inside = (b, f) => {
    for (const t of window.__drawn?.() ?? []) {
      if (!t.canvas.isConnected) continue;
      if (t.i === undefined) {
        // most of it never moves, and doesn't need a place in the list before it does
        const now = JSON.stringify([t.now, t.colour]);
        t.first ??= [f, now, { ...t.now }, t.colour];
        if (t.first[1] === now) {
          t.f = f;
          continue;
        }
        t.i = els.length;
        els.push({
          e: t.canvas,
          drawn: {
            by: t.by,
            target: t.target,
            kind: t.kind,
            called: t.called,
            label: t.label,
            part: t.part,
          },
          name: t.label,
          text: "",
          up: ids.get(t.canvas) ?? -1,
          hot: 0,
          shape: {},
          looks: new Set(),
          span: {},
        });
        const m = { f: t.f ?? f, first: t.first[0], v: {}, born: {} };
        main.seen.set(t.i, m);
        write(main, m, t.i, t.first[2], t.first[3], t.first[0]);
      }
      let m = b.seen.get(t.i);
      if (!m) b.seen.set(t.i, (m = { f, first: f, v: {}, born: {} }));
      write(b, m, t.i, t.now, t.colour, f);
      m.f = f;
    }
  };
  /** It turned out to be one of a crowd. */
  window.__forget = (i) => {
    if (i === undefined) return;
    for (const b of [main, sweep])
      for (const k in b?.tracks) if (k.startsWith(`${i}|`)) delete b.tracks[k];
  };
  const write = (b, m, i, now, colour, f) => {
    const { span } = els[i];
    for (const p in now) {
      const v = now[p];
      if (!Number.isFinite(v)) continue;
      // the names mean something else in here, a position in a scene isn't in px
      const name = /^rotate/.test(p) ? p : `gl.${p}`,
        s = (span[name] ??= [v, v]);
      s[0] = Math.min(s[0], v);
      s[1] = Math.max(s[1], v);
      put(b, m, i, name, v, f, 1e-7);
    }
    colour?.forEach((v, k) => put(b, m, i, `fill:${k}`, v, f));
  };
  const leaps = [];
  let when;
  window.__sample = (f) => {
    if (when !== undefined && __clock.t - when > 20) leaps.push(f);
    when = __clock.t;
    note(watch.takeRecords());
    if (n++ % 10 === 0) scan();
    const heat = (e) => {
      const i = ids.get(e);
      if (i !== undefined) els[i].hot = Math.max(els[i].hot, f + 2);
    };
    const running = __clock.running();
    for (const [e, part, changes, by] of running) {
      if (part?.startsWith("::view-transition")) continue;
      if (!ids.has(e)) continue;
      const i = part ? pseudo(e, part) : ids.get(e),
        o = els[i];
      o.hot = Math.max(o.hot, f + 2);
      if (o.known === changes) continue;
      o.known = changes;
      for (const [p, values] of changes) {
        if (/^grid-template/.test(p)) o.folds = by;
        if (p === "width") o.wide = true;
        else if (p === "height") o.tall = true;
        else if (!USUAL.test(p) && values.some((v) => /\d/.test(v))) {
          o.looks.add("css." + p);
        }
      }
    }
    cross(running);
    touched.forEach(heat);
    touched.clear();
    const all = everything;
    everything = false;
    inside(main, f);
    els.forEach((o, i) => {
      if (!o.e.isConnected || o.drawn) return;
      if (!all && o.hot < f && i % TURNS !== f % TURNS) return;
      if (read(main, o, i, f)) o.hot = f + WARM;
    });
  };
  window.__els = els;
  // boxes that a page slides up instead of scrolling
  window.__smooth = new Set();
  /** Looks for those, once the page stands still somewhere further down. */
  window.__findSmooth = () => {
    if (scrollY < 100) return;
    main.seen.forEach((m, i) => {
      const o = els[i];
      if (
        !o.pseudo &&
        !o.drawn &&
        Math.abs((m.v.y ?? 0) + scrollY) < 3 &&
        main.tracks[i + "|y"]?.length > 4 &&
        o.e.offsetWidth > innerWidth * 0.6 &&
        o.e.offsetHeight > innerHeight * 0.5
      )
        window.__smooth.add(i);
    });
  };
  /** An unusual property as text at a frame, and somewhere between two of those. */
  window.__lookAt = (i, p, f) => {
    const out = [],
      last = main.seen.get(i).v;
    for (let k = 0; last[`${p}:${k}`] !== undefined; k++) {
      const T = main.tracks[`${i}|${p}:${k}`];
      let v = T ? T[0][1] : last[`${p}:${k}`];
      for (const [g, x] of T || []) {
        if (g > f) break;
        v = x;
      }
      out.push(v);
    }
    return out;
  };
  window.__lookText = (i, p, v) => {
    let k = 0;
    return els[i].shape[p].replace(/#/g, () => +(v[k++] ?? 0).toFixed(4));
  };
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
      const deep = new Map(
        [...(window.__drawn?.() ?? [])].map((t) => [
          t.i,
          JSON.stringify([t.now, t.colour]),
        ]),
      );
      for (const i of sweep.who) {
        if (els[i].drawn) {
          now.set(i, deep.get(i));
          if (
            !first &&
            sweep.was.get(i) !== now.get(i) &&
            !sweep.restless.has(i)
          )
            out.push(i);
          continue;
        }
        const s = getComputedStyle(els[i].e, els[i].pseudo);
        now.set(
          i,
          s.transform +
            s.opacity +
            s.translate +
            s.rotate +
            s.scale +
            s.filter +
            s.clipPath,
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
        if (els[i].e.isConnected && !els[i].drawn) read(sweep, els[i], i, k);
      inside(sweep, k);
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
        if (p === "y" && window.__smooth.has(+i)) continue;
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
  // one list for the page and one for every shadow root
  let found = new Map(),
    within = document;
  const books = new Map();
  const matches = (sel) => {
    if (!found.has(sel)) {
      let list = [];
      try {
        list = [...within.querySelectorAll(sel)].map((e) => ids.get(e));
      } catch {}
      found.set(sel, list);
    }
    return found.get(sel);
  };
  /** One step of a path. The only ul in a box is just ul. */
  const step = (a) => {
    const tag = a.tagName.toLowerCase(),
      alike = [...a.parentNode.children].filter((c) => c.tagName === a.tagName);
    return alike.length > 1
      ? `${tag}:nth-of-type(${alike.indexOf(a) + 1})`
      : tag;
  };
  /** Selectors for an element, simple ones first, each with everything else it would pick up. */
  window.__ways = (e, part) => {
    if (part)
      return window
        .__ways(e)
        .map(([sel, m]) => [
          sel + part,
          m.map((i) => pseudos.get(els[i].e)?.[part] ?? -1),
        ]);
    within = e.getRootNode();
    if (!books.has(within)) books.set(within, new Map());
    found = books.get(within);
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
    if (within !== document && matches(tag).length === 1) add(tag);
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
        path.unshift(step(a));
      }
      add(path.join(" > "));
    }
    return out;
  };

  /** Where an element and everything around it lies on the page, before anything moves it. */
  window.__places = (i) => {
    const slides = (a) =>
      [a, ...a.children].some((c) => window.__smooth.has(ids.get(c)));
    const top = (e) => {
      let y = 0;
      for (let a = e; a; a = a.offsetParent) {
        if (getComputedStyle(a).position === "fixed" && !slides(a)) {
          const held = a.closest(".pin-spacer");
          return held ? y + top(held) : null;
        }
        y += a.offsetTop;
      }
      return y;
    };
    const out = [];
    let e = els[i].e;
    const { pseudo: part } = els[i];
    // it has been taken off the page since
    if (!e.isConnected) return out;
    const inside = els[i].e;
    while (e && !(e instanceof HTMLElement)) e = up(e);
    for (; e && e !== document.body && out.length < 7; e = up(e)) {
      if (e.classList.contains("pin-spacer")) continue;
      const y = top(e);
      if (y === null) break;
      out.push({
        i: ids.get(e),
        own: e === inside,
        name: window
          .__ways(e, e === inside && part)
          .find(([, m]) => m.length === 1)?.[0],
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
      pseudo: o.pseudo,
      via: o.via,
      drawn: o.drawn,
      span: o.span,
      svg: o.e instanceof SVGElement,
    })),
    tracks: main.tracks,
    leaps,
    swept: sweep?.tracks,
    still: still(main),
    sweptStill: sweep && still(sweep),
  });
})();
