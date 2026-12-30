// Injected before any page script. Replaces the page's clock so time only moves when we step it.
(() => {
  const R = {
    now: performance.now.bind(performance),
    Date,
    raf: requestAnimationFrame.bind(window),
    st: setTimeout.bind(window),
  };
  let t = 0,
    id = 1;
  const base = Date.now();
  let rafs = new Map();
  const timers = new Map();
  performance.now = () => t;
  class VDate extends R.Date {
    constructor(...a) {
      a.length ? super(...a) : super(base + t);
    }
    static now() {
      return base + t;
    }
  }
  window.Date = VDate;
  window.requestAnimationFrame = (f) => (rafs.set(id, f), id++);
  window.cancelAnimationFrame = (i) => rafs.delete(i);
  const add = (f, d, rep, a) => {
    if (typeof f !== "function") return 0;
    timers.set(id, {
      f,
      at: t + Math.max(rep ? 1 : 0, +d || 0),
      rep: rep ? Math.max(1, +d || 0) : 0,
      a,
    });
    return id++;
  };
  window.setTimeout = (f, d, ...a) => add(f, d, false, a);
  window.setInterval = (f, d, ...a) => add(f, d, true, a);
  window.clearTimeout = window.clearInterval = (i) => timers.delete(i);
  const run = (f, ...a) => {
    try {
      f(...a);
    } catch (e) {
      R.st(() => {
        throw e;
      });
    }
  };
  // The network keeps real time. While a page waits for something it has asked for, its clock waits as well, or
  // everything would have moved before there was anything to see.
  const asked = new Set();
  let patience = 6000;
  const waitFor = (over) => {
    const one = { at: R.now(), over };
    asked.add(one);
    return () => asked.delete(one);
  };
  const { fetch } = window;
  if (fetch)
    window.fetch = function (...a) {
      const got = fetch.apply(this, a),
        off = waitFor();
      got.then(off, off);
      return got;
    };
  const { send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.send = function (...a) {
    this.addEventListener("loadend", waitFor(), { once: true });
    return send.apply(this, a);
  };
  const Img = window.Image;
  window.Image = function (...a) {
    const i = new Img(...a);
    waitFor(() => !i.src || i.complete);
    return i;
  };
  window.Image.prototype = Img.prototype;
  /** Until everything the page has asked for is there, but not longer than a second and a half for any of it. */
  const arrive = async () => {
    const waits = () => {
      for (const o of asked)
        if (R.now() - o.at > 1500 || o.over?.()) asked.delete(o);
      return asked.size > 0;
    };
    while (patience > 0 && waits()) {
      const from = R.now();
      await new Promise((r) => R.st(r, 8));
      patience -= R.now() - from;
    }
  };
  // CSS animations, transitions and WAAPI run on the browser's own clock. Each one is frozen the
  // moment it exists and seeked by us; page code still sees a normal running animation.
  const A = Animation.prototype,
    D = (k) => Object.getOwnPropertyDescriptor(A, k),
    ct = D("currentTime"),
    st = D("startTime"),
    ps = D("playState");
  const nat = {
    play: A.play,
    pause: A.pause,
    finish: A.finish,
    cancel: A.cancel,
    animate: Element.prototype.animate,
  };
  const own = new Map();
  const done = new WeakSet();
  const end = (a) => (a.effect ? a.effect.getComputedTiming().endTime : 0);
  // The browser tells an animation is over before it shows that frame, so the page has set what stays by then. Here the
  // browser's own message would come a frame late, and everything would blink. So it's sent on the spot instead.
  const told = new WeakSet(),
    mute = new WeakSet();
  const tell = (a) => {
    told.add(a);
    a.dispatchEvent(
      new AnimationPlaybackEvent("finish", {
        currentTime: ct.get.call(a),
        timelineTime: t,
      }),
    );
  };
  const adopt = (a, at = 0) => {
    if (own.has(a)) return;
    if (!mute.has(a)) {
      mute.add(a);
      a.addEventListener("finish", (e) => {
        if (e.isTrusted && told.delete(a)) e.stopImmediatePropagation();
      });
    }
    own.set(a, { at });
    nat.pause.call(a);
    ct.set.call(a, at);
  };
  const release = (a) => own.delete(a);
  Element.prototype.animate = function (...x) {
    const a = nat.animate.apply(this, x);
    if (!x[1] || !x[1].timeline || x[1].timeline === document.timeline)
      adopt(a);
    return a;
  };
  A.play = function () {
    const o = own.get(this);
    if (o) return;
    const c = ct.get.call(this);
    nat.play.call(this);
    if (this.timeline === document.timeline)
      adopt(this, c == null || c >= end(this) ? 0 : +c);
  };
  A.pause = function () {
    release(this);
    nat.pause.call(this);
  };
  A.cancel = function () {
    release(this);
    nat.cancel.call(this);
  };
  A.finish = function () {
    release(this);
    done.add(this);
    nat.finish.call(this);
  };
  Object.defineProperty(A, "currentTime", {
    configurable: true,
    get() {
      const o = own.get(this);
      return o ? o.at : ct.get.call(this);
    },
    set(v) {
      const o = own.get(this);
      if (o && v != null) o.at = +v;
      ct.set.call(this, v);
    },
  });
  Object.defineProperty(A, "startTime", {
    configurable: true,
    get() {
      const o = own.get(this);
      return o ? t - o.at : st.get.call(this);
    },
    set(v) {
      const o = own.get(this);
      if (o && v != null) {
        o.at = t - v;
        ct.set.call(this, o.at);
      } else if (v != null && this.timeline === document.timeline)
        adopt(this, t - v);
      else st.set.call(this, v);
    },
  });
  Object.defineProperty(A, "playState", {
    configurable: true,
    get() {
      return own.has(this) ? "running" : ps.get.call(this);
    },
  });
  Object.defineProperty(AnimationTimeline.prototype, "currentTime", {
    configurable: true,
    get() {
      return t;
    },
  });
  // closed shadow roots don't show themselves later on, so every one is written down when it's made
  const roots = new Map(),
    attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (o) {
    const r = attach.call(this, o);
    roots.set(this, r);
    return r;
  };
  const shadow = (e) => roots.get(e) || e.shadowRoot;
  // who listens to the mouse
  const heard = new WeakMap(),
    listen = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...a) {
    const kind = /^(mouse|pointer)(enter|over)$/.test(type)
      ? "enter"
      : type === "click"
        ? "click"
        : null;
    if (kind && this instanceof Element) {
      if (!heard.has(this)) heard.set(this, new Set());
      heard.get(this).add(kind);
    }
    return listen.call(this, type, ...a);
  };
  const nobody = new Set();
  const seek = (dt) => {
    const all = document.getAnimations();
    for (const [e, r] of roots)
      if (e.isConnected) all.push(...r.getAnimations());
    for (const a of all)
      if (
        !own.has(a) &&
        !done.has(a) &&
        a.timeline === document.timeline &&
        ps.get.call(a) === "running"
      )
        adopt(a);
    if (dt)
      for (const [a, o] of [...own]) {
        o.at += dt * (a.playbackRate || 1);
        if (o.at >= end(a)) {
          own.delete(a);
          done.add(a);
          try {
            nat.finish.call(a);
            tell(a);
          } catch {}
        } else ct.set.call(a, o.at);
      }
  };
  // 3D is drawn by the processor here, half a second for some frames, and nobody looks while things are being
  // measured. So nothing gets drawn until a picture is taken.
  let drawing = false;
  for (const C of [
    window.WebGLRenderingContext,
    window.WebGL2RenderingContext,
    window.ANGLEInstancedArrays,
  ])
    for (const k of [
      "drawArrays",
      "drawElements",
      "drawArraysInstanced",
      "drawElementsInstanced",
      "drawRangeElements",
      "drawArraysInstancedANGLE",
      "drawElementsInstancedANGLE",
    ]) {
      const f = C?.prototype[k];
      if (f)
        C.prototype[k] = function (...a) {
          if (drawing) return f.apply(this, a);
        };
    }
  let holding = false;
  const hold = () => {
    if (holding) return;
    holding = true;
    (function again() {
      if (!holding) return;
      seek(0);
      R.st(again, 4);
    })();
  };
  hold();
  const drain = () => {
    for (let n = 0; n < 500; n++) {
      let k = null,
        m = null;
      for (const [i, x] of timers)
        if (x.at <= t && (!m || x.at < m.at)) {
          k = i;
          m = x;
        }
      if (!m) return;
      if (m.rep) m.at = t + m.rep;
      else timers.delete(k);
      run(m.f, ...m.a);
    }
  };
  // what each animation changes, by the names CSS has for it
  const names = new WeakMap();
  const variables = (name) => {
    const out = new Map(),
      walk = (rules) => {
        for (const r of rules)
          if (r instanceof CSSKeyframesRule) {
            if (r.name !== name) continue;
            for (const k of r.cssRules)
              for (const p of k.style)
                if (p.startsWith("--"))
                  out.set(p, [
                    ...(out.get(p) ?? []),
                    k.style.getPropertyValue(p).trim(),
                  ]);
          } else if (r.cssRules) walk(r.cssRules);
      };
    for (const s of document.styleSheets)
      try {
        walk(s.cssRules);
      } catch {
        // from another address, and closed
      }
    return out;
  };
  const changes = (a) => {
    if (!names.has(a)) {
      const all = new Map();
      for (const k of a.effect?.getKeyframes?.() ?? [])
        for (const p in k)
          if (!/^(offset|computedOffset|easing|composite)$/.test(p)) {
            const css =
              p === "cssOffset"
                ? "offset"
                : p.startsWith("--")
                  ? p
                  : p.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
            all.set(css, [...(all.get(css) ?? []), String(k[p])]);
          }
      // the browser leaves variables out of what it says about an animation written in CSS
      if (a.animationName)
        for (const [p, v] of variables(a.animationName))
          if (!all.has(p)) all.set(p, v);
      names.set(a, all);
    }
    return names.get(a);
  };
  // a view transition waits for the browser to take its pictures, and only then has something to animate
  let crossing = null;
  const cross = Document.prototype.startViewTransition;
  if (cross)
    Document.prototype.startViewTransition = function (...a) {
      const v = cross.apply(this, a);
      crossing = Promise.race([
        v.ready.catch(() => {}),
        new Promise((r) => R.st(r, 1500)),
      ]);
      return v;
    };
  window.__clock = {
    real: R,
    get t() {
      return t;
    },
    seek,
    step(dt) {
      holding = false;
      t += dt;
      seek(dt);
      drain();
      const q = rafs;
      rafs = new Map();
      for (const f of q.values()) run(f, t);
      seek(0);
    },
    /** Keeps whatever starts from now on where it starts, until the next step. */
    hold,
    shadow,
    listens: (e) => heard.get(e) || nobody,
    draw(on) {
      drawing = on;
    },
    /** What the browser itself is animating right now: the element, ::after or so, what changes, and by what. */
    running: () =>
      [...own.keys()]
        .filter((a) => a.effect?.target)
        .map((a) => [a.effect.target, a.effect.pseudoElement, changes(a), a]),
    crossed: () => crossing,
    breathe: (ms) =>
      new Promise((r) => R.st(r, ms)).then(ms ? undefined : arrive),
    /** Until the browser has really drawn this many frames. */
    frames: (n) =>
      new Promise((r) => {
        const one = () => (n-- ? R.raf(one) : r());
        one();
      }),
  };
})();
