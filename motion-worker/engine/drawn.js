// Runs in the page. Finds the numbers behind what a canvas shows: the objects of a three.js or Pixi scene, the values
// handed to a shader, or the shapes of a 2D drawing. It also keeps pictures of the canvas while it moves.
(() => {
  const DEG = 180 / Math.PI,
    MOST = 160,
    // more shapes than this is a crowd, and nobody wants a line on the sheet for each
    CROWD = 90,
    small = (c) => c.clientWidth < 60 || c.clientHeight < 40;
  /** Everything found so far, by a name that stays the same from frame to frame. */
  const things = new Map();
  const thing = (canvas, key, about) => {
    let t = things.get(key);
    if (!t) {
      if (things.size >= MOST || !canvas) return null;
      things.set(key, (t = { canvas, ...about, now: {} }));
    }
    return t;
  };
  const near = (v, last) => {
    if (last === undefined) return v;
    while (v - last > 180) v -= 360;
    while (v - last < -180) v += 360;
    return v;
  };
  const turn = (t, p, v) => (t.now[p] = near(v, t.now[p]));

  // three.js tells its browser extension about every scene and renderer it makes, so this answers as the extension
  const scenes = new Set(),
    renderers = new Set(),
    shown = new Map();
  if (!window.__THREE_DEVTOOLS__) {
    const ear = new EventTarget();
    ear.addEventListener("observe", ({ detail: o }) => {
      if (o?.isScene) scenes.add(o);
      else if (o?.domElement || o?.isWebGLRenderer) renderers.add(o);
    });
    window.__THREE_DEVTOOLS__ = ear;
  }
  /** Listens in on a renderer, to know which scene goes on which canvas. */
  const follow = (r) => {
    if (r.__followed || typeof r.render !== "function") return;
    const render = r.render;
    r.__followed = true;
    r.render = function (scene, camera, ...rest) {
      if (!r.getRenderTarget?.() || !shown.has(scene))
        shown.set(scene, { canvas: r.domElement, camera });
      return render.call(this, scene, camera, ...rest);
    };
  };
  const word = (s) => {
    const w = String(s)
      .replace(/[^\p{L}\p{N}]+(.)?/gu, (_, c) => (c ? c.toUpperCase() : ""))
      .replace(/^\d+/, "");
    return w && w[0].toLowerCase() + w.slice(1);
  };
  /** Any value a shader or a material can hold, as numbers with names. */
  const numbers = (v) => {
    if (typeof v === "number") return { value: v };
    if (v?.isColor) return { r: v.r, g: v.g, b: v.b };
    if (v?.isVector2 || v?.isVector3 || v?.isVector4) {
      const o = { x: v.x, y: v.y };
      if (v.z !== undefined) o.z = v.z;
      if (v.w !== undefined) o.w = v.w;
      return o;
    }
    return null;
  };
  const three = () => {
    for (const r of renderers) follow(r);
    let nth = 0;
    for (const scene of scenes) {
      const at =
        shown.get(scene) ??
        (renderers.size === 1 && !shown.size
          ? { canvas: [...renderers][0].domElement }
          : null);
      if (!at?.canvas?.isConnected || small(at.canvas)) continue;
      const count = {},
        materials = new Set(),
        mine = `three${nth++}`;
      let left = 400;
      const one = (o) => {
        if (!left--) return;
        const kind = o.isCamera ? "camera" : word(o.type ?? "object"),
          n = (count[kind] = (count[kind] ?? 0) + 1),
          called = o.name && word(o.name),
          name = called || `${kind}${n > 1 ? n : ""}`,
          key = `${mine}.${o.uuid ?? kind + n}`,
          about = (part) => ({
            by: "three",
            target: `${name}.${part}`,
            kind,
            called: o.name || undefined,
            label: o.name || `${kind}${n > 1 ? ` ${n}` : ""}`,
            part,
          });
        for (const part of ["position", "scale"]) {
          const v = o[part],
            t = v && thing(at.canvas, `${key}.${part}`, about(part));
          if (t) Object.assign(t.now, { x: v.x, y: v.y, z: v.z });
        }
        const r = o.rotation,
          t = r && thing(at.canvas, `${key}.rotation`, about("rotation"));
        if (t) {
          turn(t, "rotateX", r.x * DEG);
          turn(t, "rotateY", r.y * DEG);
          turn(t, "rotate", r.z * DEG);
        }
        if (o.isPerspectiveCamera || o.isOrthographicCamera) {
          const t = thing(at.canvas, `${key}.lens`, about(""));
          if (t) {
            if (o.isPerspectiveCamera) t.now.fov = o.fov;
            t.now.zoom = o.zoom;
          }
        }
        if (o.isLight) {
          const t = thing(at.canvas, `${key}.light`, about(""));
          if (t) t.now.intensity = o.intensity;
        }
        for (const m of [o.material].flat()) {
          if (!m || materials.has(m)) continue;
          materials.add(m);
          const t = thing(at.canvas, `${key}.material`, about("material"));
          if (t)
            for (const p of [
              "opacity",
              "metalness",
              "roughness",
              "size",
              "emissiveIntensity",
              "envMapIntensity",
            ])
              if (typeof m[p] === "number") t.now[p] = m[p];
          if (m.color?.isColor) {
            const t = thing(
              at.canvas,
              `${key}.material.color`,
              about("material.color"),
            );
            if (t) Object.assign(t.now, numbers(m.color));
          }
          for (const [q, u] of Object.entries(m.uniforms ?? {})) {
            const v = numbers(u?.value);
            if (!v) continue;
            const part = `material.uniforms.${q}`,
              t = thing(
                at.canvas,
                `${key}.${part}`,
                about("value" in v ? part : `${part}.value`),
              );
            if (t) {
              t.uniform = q;
              Object.assign(t.now, v);
            }
          }
        }
        for (const c of o.children ?? []) one(c);
      };
      if (at.camera && !at.camera.parent) one(at.camera);
      one(scene);
    }
  };

  // Pixi does the same for its own extension
  const stages = new Map();
  const pixi = (r) => r && !stages.has(r) && stages.set(r, null);
  for (const k of ["__PIXI_APP_INIT__", "__PIXI_RENDERER_INIT__"])
    window[k] ??= (o) => {
      if (o?.stage) stages.set(o, o.stage);
      else pixi(o);
    };
  const readPixi = () => {
    if (window.__PIXI_APP__) stages.set(window.__PIXI_APP__, null);
    let nth = 0;
    const seen = new Set();
    for (const [o] of stages) {
      const r = o.renderer ?? o,
        canvas = r?.canvas ?? r?.view?.canvas ?? r?.view,
        stage = o.stage ?? r?.lastObjectRendered ?? r?._lastObjectRendered;
      if (!canvas?.isConnected || !stage || seen.has(stage) || small(canvas))
        continue;
      seen.add(stage);
      const mine = `pixi${nth++}`,
        count = {};
      let left = 400;
      const one = (c) => {
        if (!left--) return;
        const kind =
            word(
              c.text !== undefined && c.style
                ? "text"
                : c.texture
                  ? "sprite"
                  : c.context || c.geometry
                    ? "graphics"
                    : "container",
            ) || "container",
          n = (count[kind] = (count[kind] ?? 0) + 1),
          called =
            c.label && c.label !== c.constructor?.name ? c.label : c.name,
          name = (called && word(called)) || `${kind}${n > 1 ? n : ""}`,
          key = `${mine}.${c.uid ?? kind + n}`,
          about = (part) => ({
            by: "pixi",
            target: part ? `${name}.${part}` : name,
            kind,
            called: called || undefined,
            label: called || `${kind}${n > 1 ? ` ${n}` : ""}`,
            part,
          });
        const a = thing(canvas, key, about("")),
          b = thing(canvas, `${key}.scale`, about("scale"));
        if (a) {
          Object.assign(a.now, { x: c.x, y: c.y, alpha: c.alpha });
          turn(a, "rotate", c.rotation * DEG);
        }
        if (b) Object.assign(b.now, { x: c.scale.x, y: c.scale.y });
        for (const d of c.children ?? []) one(d);
      };
      for (const c of stage.children ?? []) one(c);
      if (stage.x || stage.y || stage.scale?.x !== 1) one(stage);
    }
  };

  // Anything else that draws in 3D: the values its shaders get, draw by draw.
  const spots = new WeakMap(),
    surfaces = new Map(),
    ids = new WeakMap();
  let programs = 0;
  const surface = (gl) => {
    let s = surfaces.get(gl);
    if (!s)
      surfaces.set(gl, (s = { program: null, held: new Map(), draws: {} }));
    return s;
  };
  const parts = (m) => {
    const x = Math.hypot(m[0], m[1], m[2]),
      y = Math.hypot(m[4], m[5], m[6]),
      z = Math.hypot(m[8], m[9], m[10]);
    if (!x || !y || !z) return null;
    const s = (v) => Math.max(-1, Math.min(1, v));
    return {
      position: { x: m[12], y: m[13], z: m[14] },
      scale: { x, y, z },
      rotation: {
        rotateX: Math.atan2(-m[9] / z, m[10] / z) * DEG,
        rotateY: Math.asin(s(m[8] / z)) * DEG,
        rotate: Math.atan2(-m[4] / y, m[0] / x) * DEG,
      },
    };
  };
  const theirs = (canvas) => {
    for (const r of renderers) if (r.domElement === canvas) return true;
    for (const [o] of stages) {
      const r = o.renderer ?? o;
      if ((r?.canvas ?? r?.view?.canvas ?? r?.view) === canvas) return true;
    }
    return false;
  };
  for (const C of [
    window.WebGLRenderingContext,
    window.WebGL2RenderingContext,
  ]) {
    if (!C) continue;
    const P = C.prototype,
      { getUniformLocation, useProgram } = P;
    P.getUniformLocation = function (program, name) {
      const l = getUniformLocation.call(this, program, name);
      if (l)
        spots.set(l, { program, name: String(name).replace(/\[0\]$/, "") });
      return l;
    };
    P.useProgram = function (program) {
      surface(this).program = program;
      return useProgram.call(this, program);
    };
    const hold = (gl, l, v) => {
      const at = l && spots.get(l);
      if (!at) return;
      const s = surface(gl),
        mine = s.held.get(at.program) ?? new Map();
      s.held.set(at.program, mine.set(at.name, v));
    };
    for (const n of [1, 2, 3, 4]) {
      const one = P[`uniform${n}f`],
        many = P[`uniform${n}fv`];
      P[`uniform${n}f`] = function (l, ...v) {
        hold(this, l, v.slice(0, n));
        return one.call(this, l, ...v);
      };
      P[`uniform${n}fv`] = function (l, v, ...rest) {
        if (v?.length === n) hold(this, l, [...v]);
        return many.call(this, l, v, ...rest);
      };
    }
    const matrix = P.uniformMatrix4fv;
    P.uniformMatrix4fv = function (l, t, v, ...rest) {
      const name = l && spots.get(l)?.name;
      if (
        v?.length === 16 &&
        /model|world|transform/i.test(name) &&
        !/proj|normal|inverse/i.test(name) &&
        Math.abs(v[15] - 1) < 1e-6 &&
        !v[3] &&
        !v[7] &&
        !v[11]
      )
        hold(this, l, { matrix: [...v] });
      return matrix.call(this, l, t, v, ...rest);
    };
    for (const k of [
      "drawArrays",
      "drawElements",
      "drawArraysInstanced",
      "drawElementsInstanced",
    ]) {
      const draw = P[k];
      if (!draw) continue;
      P[k] = function (...a) {
        const s = surface(this),
          p = s.program;
        // several frames can go by before anybody looks, and only the last one counts
        if (s.at !== __clock.t) {
          s.at = __clock.t;
          s.draws = {};
          s.list = null;
        }
        if (p && s.held.has(p)) {
          if (!ids.has(p)) ids.set(p, programs++);
          const id = ids.get(p),
            n = (s.draws[id] = (s.draws[id] ?? 0) + 1);
          if (n <= 24)
            (s.list ||= new Map()).set(`${id}.${n}`, new Map(s.held.get(p)));
        }
        return draw.apply(this, a);
      };
    }
  }
  const AXES = ["x", "y", "z", "w"];
  const shaders = () => {
    let nth = 0;
    for (const [gl, s] of surfaces) {
      const mine = `gl${nth++}`,
        { canvas } = gl;
      if (!s.list) continue;
      const list = s.list;
      s.list = null;
      if (!canvas?.isConnected || small(canvas) || theirs(canvas)) continue;
      for (const [draw, held] of list)
        for (const [name, v] of held) {
          const about = (target) => ({
            by: "gl",
            target,
            kind: "uniform",
            label: name,
            part: "",
            uniform: name,
          });
          if (v.matrix) {
            const all = parts(v.matrix);
            for (const part in all ?? {}) {
              const t = thing(canvas, `${mine}.${draw}.${name}.${part}`, {
                ...about(`${name}.${part}`),
                part,
              });
              if (!t) continue;
              if (part === "rotation")
                for (const p in all[part]) turn(t, p, all[part][p]);
              else Object.assign(t.now, all[part]);
            }
            continue;
          }
          const t = thing(
            canvas,
            `${mine}.${draw}.${name}`,
            about(v.length > 1 ? `uniforms.${name}` : "uniforms"),
          );
          if (!t) continue;
          if (v.length === 1) t.now[name] = v[0];
          else v.forEach((x, k) => (t.now[AXES[k]] = x));
        }
    }
  };

  // 2D: every call that leaves something on the canvas, the first of a kind being the same thing in every frame
  const flat = new Map(),
    ink = new OffscreenCanvas(1, 1).getContext("2d");
  const drawing = (x) => {
    let d = flat.get(x);
    if (!d)
      flat.set(
        x,
        (d = { list: null, box: null, crowd: 0, was: 0, uneven: 0, frames: 0 }),
      );
    return d;
  };
  const colours = new Map();
  const rgba = (s) => {
    if (typeof s !== "string") return null;
    if (!colours.has(s)) {
      if (colours.size > 4000) colours.clear();
      ink.fillStyle = "#000";
      ink.fillStyle = s;
      const v = ink.fillStyle;
      colours.set(
        s,
        v[0] === "#"
          ? [1, 3, 5].map((k) => parseInt(v.slice(k, k + 2), 16)).concat(1)
          : v.match(/[\d.]+/g).map(Number),
      );
    }
    return colours.get(s);
  };
  const D = window.CanvasRenderingContext2D?.prototype;
  if (D) {
    const wrap = (k, before) => {
      const f = D[k];
      if (f)
        D[k] = function (...a) {
          const d = drawing(this);
          if (d.at !== __clock.t) {
            d.at = __clock.t;
            d.list = null;
          }
          if (!d.loose) before(this, d, a);
          return f.apply(this, a);
        };
    };
    const grow = (d, ...points) => {
      const b = (d.box ??= [Infinity, Infinity, -Infinity, -Infinity]);
      for (let k = 0; k < points.length; k += 2) {
        if (points[k] < b[0]) b[0] = points[k];
        if (points[k + 1] < b[1]) b[1] = points[k + 1];
        if (points[k] > b[2]) b[2] = points[k];
        if (points[k + 1] > b[3]) b[3] = points[k + 1];
      }
    };
    const all = (x, [l, t, w, h]) => {
      const m = x.getTransform();
      return (
        Math.abs(m.a * w) >= x.canvas.width * 0.99 &&
        Math.abs(m.d * h) >= x.canvas.height * 0.99 &&
        m.a * l + m.e <= 1 &&
        m.d * t + m.f <= 1
      );
    };
    const mark = (x, d, kind, box, style, text) => {
      if (!box || !x.canvas.isConnected || small(x.canvas)) return;
      const list = (d.list ??= []);
      if (list.length > CROWD) {
        d.crowd++;
        return;
      }
      list.push([kind, box, x.getTransform(), x.globalAlpha, style, text]);
    };
    wrap("clearRect", (x, d, a) => {
      if (all(x, a)) d.list = [];
    });
    wrap("beginPath", (x, d) => (d.box = null));
    wrap("moveTo", (x, d, a) => grow(d, a[0], a[1]));
    wrap("lineTo", (x, d, a) => ((d.line = true), grow(d, a[0], a[1])));
    wrap("quadraticCurveTo", (x, d, a) => grow(d, ...a.slice(0, 4)));
    wrap("bezierCurveTo", (x, d, a) => grow(d, ...a.slice(0, 6)));
    wrap("rect", (x, d, [l, t, w, h]) => grow(d, l, t, l + w, t + h));
    wrap("roundRect", (x, d, [l, t, w, h]) => grow(d, l, t, l + w, t + h));
    wrap("arc", (x, d, [cx, cy, r]) => {
      d.round = !d.box;
      grow(d, cx - r, cy - r, cx + r, cy + r);
    });
    wrap("ellipse", (x, d, [cx, cy, a, b]) => {
      d.round = !d.box;
      grow(d, cx - a, cy - b, cx + a, cy + b);
    });
    const path = (how) => (x, d, a) => {
      if (a[0] instanceof Path2D) return;
      mark(
        x,
        d,
        d.round ? "circle" : how === "stroke" ? "line" : "shape",
        d.box,
        how === "stroke" ? x.strokeStyle : x.fillStyle,
      );
    };
    wrap("fill", path("fill"));
    wrap("stroke", path("stroke"));
    wrap("fillRect", (x, d, a) => {
      if (all(x, a) && x.globalAlpha === 1) d.list = [];
      const [l, t, w, h] = a;
      mark(x, d, "rect", [l, t, l + w, t + h], x.fillStyle);
    });
    wrap("strokeRect", (x, d, [l, t, w, h]) =>
      mark(x, d, "rect", [l, t, l + w, t + h], x.strokeStyle),
    );
    const write = (x, d, [text, l, t]) =>
      mark(
        x,
        d,
        "text",
        [l, t, l, t],
        x.fillStyle,
        String(text).trim().slice(0, 40),
      );
    wrap("fillText", write);
    wrap("strokeText", write);
    wrap("drawImage", (x, d, a) => {
      const [o] = a,
        w = o.videoWidth || o.naturalWidth || o.width || 0,
        h = o.videoHeight || o.naturalHeight || o.height || 0,
        [l, t, W = w, H = h] = a.length > 5 ? a.slice(5) : a.slice(1);
      mark(x, d, "image", [l, t, l + W, t + H]);
    });
  }
  const shapes = () => {
    let nth = 0;
    for (const [x, d] of flat) {
      const mine = `flat${nth++}`,
        { list } = d,
        { canvas } = x;
      if (!list || d.loose) continue;
      d.list = null;
      d.frames++;
      if (list.length !== d.was) d.uneven++;
      d.was = list.length;
      // sparks, rain, a crowd: which one is which can't be told
      if (d.crowd || (d.uneven > 12 && d.uneven > d.frames * 0.2)) {
        d.loose = true;
        for (const [k, t] of things)
          if (t.canvas === canvas) {
            things.delete(k);
            window.__forget(t.i);
          }
        continue;
      }
      if (!canvas.isConnected || small(canvas)) continue;
      const count = {},
        fit = canvas.clientWidth / canvas.width || 1;
      for (const [kind, [l, t, r, b], m, alpha, style, text] of list) {
        const n = (count[kind] = (count[kind] ?? 0) + 1),
          it = thing(canvas, `${mine}.${kind}.${text ?? ""}.${n}`, {
            by: "2d",
            target: `${kind}${n > 1 ? n : ""}`,
            kind,
            label: text ? `“${text}”` : `${kind}${n > 1 ? ` ${n}` : ""}`,
            part: "",
          });
        if (!it) continue;
        const cx = (l + r) / 2,
          cy = (t + b) / 2,
          sx = Math.hypot(m.a, m.b) * fit,
          sy = (Math.hypot(m.c, m.d) || 1) * fit;
        Object.assign(it.now, {
          x: (m.a * cx + m.c * cy + m.e) * fit,
          y: (m.b * cx + m.d * cy + m.f) * fit,
          alpha,
        });
        if (kind === "text") it.now.scale = sx;
        else {
          it.now.width = Math.abs(r - l) * sx;
          it.now.height = Math.abs(b - t) * sy;
        }
        turn(it, "rotate", Math.atan2(m.b, m.a) * DEG);
        const c = rgba(style);
        if (c) it.colour = c;
      }
    }
  };

  /** What everything in a canvas is at right now. */
  window.__drawn = () => {
    try {
      three();
      readPixi();
      shaders();
      shapes();
    } catch {
      // a scene halfway through being built
    }
    return things.values();
  };

  // Pictures of what moves in there. 3D takes the processor long to draw here, so it only gets drawn for those.
  let left = 5000;
  const films = new Map(),
    copy = document.createElement("canvas");
  const canvases = () =>
    [...document.querySelectorAll("canvas")].filter((c) => {
      if (small(c)) return false;
      const r = c.getBoundingClientRect(),
        w = Math.min(r.right, innerWidth) - Math.max(r.left, 0),
        h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      return (
        w > 60 &&
        h > 40 &&
        w * h > r.width * r.height * 0.3 &&
        getComputedStyle(c).visibility !== "hidden"
      );
    });
  window.__film = {
    /** False when there's nothing to film, or no time left for it. */
    start(frames) {
      this.every = 8;
      this.frames = frames;
      this.spent = 0;
      this.n = 0;
      this.dull = 0;
      return left > 0 && canvases().length > 0;
    },
    /** Goes on to the next frame with everything drawn, and keeps what the canvases show then. */
    step(f, go) {
      const began = __clock.real.now();
      __clock.draw(true);
      go();
      __clock.draw(false);
      let fresh = false;
      for (const c of canvases().slice(0, 6)) {
        const fine = Math.min(0.75, 640 / c.clientWidth),
          w = Math.round(c.clientWidth * fine),
          h = Math.round(c.clientHeight * fine);
        let mine = films.get(c);
        if (mine && (mine.w !== w || mine.h !== h)) continue;
        if (!mine) films.set(c, (mine = { w, h, fine, list: [], last: 0 }));
        copy.width = w;
        copy.height = h;
        const x = copy.getContext("2d", { willReadFrequently: true });
        try {
          x.drawImage(c, 0, 0, w, h);
          const px = new Uint32Array(x.getImageData(0, 0, w, h).data.buffer);
          let hash = 7,
            any = false;
          for (let i = 0; i < px.length; i += 3) {
            if (px[i] >>> 24) any = true;
            hash = Math.imul(hash ^ px[i] ^ i, 16777619);
          }
          if (hash === mine.last) continue;
          mine.last = hash;
          fresh = true;
          if (mine.list.length > 60) mine.list.shift();
          mine.list.push({
            f,
            hash,
            box: any ? [0, 0, w, h] : null,
            url: any ? copy.toDataURL("image/webp", 0.8) : undefined,
          });
        } catch {
          // it has a picture from another address in it, and the browser won't let me read that
          films.set(c, { w: 0, h: 0, list: [] });
        }
      }
      const took = __clock.real.now() - began;
      // the first one has every shader to get ready
      if (this.n++) {
        this.spent += took;
        left -= took;
        const each = this.spent / (this.n - 1);
        this.every = Math.max(
          8,
          Math.ceil((each * this.frames) / Math.max(200, Math.min(left, 2200))),
        );
      } else left -= took / 3;
      this.dull = fresh ? 0 : this.dull + 1;
      return left > 0 && this.every < 70;
    },
    /** The pictures of the scene that just ended, for every canvas that changed in it. */
    take(layers, f0, f1) {
      const out = [];
      for (const [c, { list: all, fine }] of films) {
        // what was up when it began counts as well
        const first = all.findLastIndex((d) => d.f <= f0),
          list = all.filter((d, k) => k >= first && d.f <= f1);
        if (list.filter((d) => d.box).length < 3 || !c.isConnected) continue;
        const i = __idOf(c),
          r = c.getBoundingClientRect();
        let parent = null;
        for (let a = __up(c); a && parent === null; a = __up(a))
          if (layers.includes(__idOf(a))) parent = __idOf(a);
        if (!c.hasAttribute("data-mx")) c.setAttribute("data-mx", i);
        out.push({
          i,
          parent,
          about: window.__about?.(c),
          fine,
          rect: [
            r.left + c.clientLeft,
            r.top + c.clientTop,
            c.clientWidth * (r.width / c.offsetWidth || 1),
            c.clientHeight * (r.height / c.offsetHeight || 1),
          ],
          list,
        });
      }
      films.clear();
      return out;
    },
  };
})();
