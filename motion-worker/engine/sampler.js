// Reads the rendered state of every element, one virtual frame at a time.
(() => {
  const ids = new WeakMap();
  const els = [];
  const tracks = {};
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
          parent: null,
          last: {},
        });
      }
  };
  const put = (o, i, p, v, f) => {
    const l = o.last[p];
    if (l === undefined) {
      o.last[p] = v;
      (tracks[i + "|" + p] ||= []).push([f, v]);
      return;
    }
    if (Math.abs(l - v) > 1e-6) {
      o.last[p] = v;
      const T = tracks[i + "|" + p];
      if (T[T.length - 1][0] < f - 1) T.push([f - 1, l]);
      T.push([f, v]);
    }
  };
  const px = (s) =>
    s === "none" ? [0, 0] : s.split(" ").map(parseFloat).concat(0).slice(0, 2);
  window.__sample = (f) => {
    if (n++ % 10 === 0) scan();
    els.forEach((o, i) => {
      if (!o.e.isConnected) return;
      const s = getComputedStyle(o.e);
      put(o, i, "opacity", +s.opacity, f);
      let x = 0,
        y = 0,
        sc = 1,
        sy = 1,
        r = 0;
      if (s.transform !== "none") {
        const m = new DOMMatrixReadOnly(s.transform);
        x = m.m41;
        y = m.m42;
        sc = Math.hypot(m.m11, m.m12);
        sy = Math.hypot(m.m21, m.m22);
        r = (Math.atan2(m.m12, m.m11) * 180) / Math.PI;
      }
      if (s.translate !== "none") {
        const [a, b] = px(s.translate);
        x += a;
        y += b;
      }
      if (s.scale !== "none") {
        const a = s.scale.split(" ").map(Number);
        sc *= a[0];
        sy *= a[1] ?? a[0];
      }
      if (s.rotate !== "none") r += parseFloat(s.rotate) || 0;
      const lr = o.last.rotate;
      if (lr !== undefined) {
        while (r - lr > 180) r -= 360;
        while (r - lr < -180) r += 360;
      }
      put(o, i, "x", x, f);
      put(o, i, "y", y, f);
      put(o, i, "scaleX", sc, f);
      put(o, i, "scaleY", sy, f);
      put(o, i, "rotate", r, f);
      if (o.e instanceof SVGElement && s.strokeDasharray !== "none") {
        // how much of the line is drawn, whether by a growing dash or by sliding one dash along
        const dash = s.strokeDasharray.split(/[\s,]+/).map(parseFloat);
        const from = -parseFloat(s.strokeDashoffset) || 0,
          whole = (o.whole ??=
            o.e.pathLength?.baseVal || o.e.getTotalLength?.() || dash[0]);
        const drawn = Math.min(whole, from + dash[0]) - Math.max(0, from);
        put(o, i, "dash", Math.max(0, drawn) || 0, f);
      }
      if (s.clipPath !== "none")
        (s.clipPath.match(/-?[\d.]+/g) || [])
          .slice(0, 8)
          .forEach((v, k) => put(o, i, "clip" + k, +v, f));
    });
  };
  window.__els = els;
  window.__tracks = tracks;
  window.__dump = () => ({
    els: els.map((o) => ({ name: o.name, text: o.text })),
    tracks: Object.fromEntries(
      Object.entries(tracks).filter(([, v]) => v.length > 1),
    ),
  });
})();
