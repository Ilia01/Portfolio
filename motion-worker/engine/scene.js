// Runs in the page once a scene has settled. Works out which elements moved, and prepares each one
// to be photographed alone so the interface can replay it with different timing.
module.exports.pick = ({ f0, f1, max, swept }) => {
  const moved = new Map();
  const T = swept ? window.__swept : window.__tracks;
  for (const k in T) {
    const [i, p] = k.split("|");
    if (swept && !swept.includes(+i)) continue;
    const S = T[k];
    let v0,
      lo = Infinity,
      hi = -Infinity;
    for (const [f, v] of S) {
      if (f <= f0) v0 = v;
      else if (f <= f1) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    if (hi === -Infinity) continue;
    if (v0 !== undefined) {
      lo = Math.min(lo, v0);
      hi = Math.max(hi, v0);
    }
    const name = p.split(":")[0],
      enough =
        /^(opacity|dash|brightness|contrast|saturate|grayscale|sepia|invert)$/.test(
          name,
        )
          ? 0.02
          : /^(scale|skew)/.test(name)
            ? 0.003
            : /^(blur|spacing)$/.test(name)
              ? 0.1
              : 0.4;
    if (hi - lo <= enough) continue;
    const props = moved.get(+i) || moved.set(+i, []).get(+i);
    if (!props.includes(name)) props.push(name);
  }
  const W = innerWidth,
    H = innerHeight,
    box = (r) => ({ x: r.left, y: r.top, r: r.right, b: r.bottom }),
    cut = (a, b) => ({
      x: Math.max(a.x, b.x),
      y: Math.max(a.y, b.y),
      r: Math.min(a.r, b.r),
      b: Math.min(a.b, b.b),
    });
  // everything of a big moving thing that was ever in the window, placed where it ends up
  const everSeen = (i, [ox, oy]) => {
    const at = (p, f, none) => {
      let v = none;
      for (const [g, x] of T[i + "|" + p] || []) {
        if (g > f) break;
        v = x;
      }
      return v;
    };
    const end = ["x", "y"].map((p) => at(p, f1, 0)),
      size = ["scaleX", "scaleY"].map((p) => at(p, f1, 1));
    const r = { x: 0, y: 0, r: W, b: H };
    for (let f = f0; f <= f1; f += swept ? 1 : 5) {
      const kx = size[0] / (at("scaleX", f, 1) || 1),
        ky = size[1] / (at("scaleY", f, 1) || 1),
        x = ox + at("x", f, 0) - end[0],
        y = oy + at("y", f, 0) - end[1];
      r.x = Math.min(r.x, ox - x * kx);
      r.r = Math.max(r.r, ox + (W - x) * kx);
      r.y = Math.min(r.y, oy - y * ky);
      r.b = Math.max(r.b, oy + (H - y) * ky);
    }
    return cut(r, { x: -2 * W, y: -H, r: 3 * W, b: 2 * H });
  };
  const cssPath = (e) => {
    if (e.id) return "#" + CSS.escape(e.id);
    const c = [...e.classList]
      .filter((x) => /^[a-z][\w-]*$/i.test(x))
      .slice(0, 2);
    const s = c.length ? "." + c.join(".") : e.tagName.toLowerCase();
    const P = e.parentElement?.closest("[id],[class]");
    const pc =
      P &&
      (P.id
        ? "#" + CSS.escape(P.id)
        : [...P.classList].filter((x) => /^[a-z][\w-]*$/i.test(x))[0]);
    return (pc ? (pc[0] === "#" ? pc : "." + pc) + " " : "") + s;
  };
  const out = [];
  for (const [i, props] of moved) {
    const e = window.__els[i].e;
    if (!e.isConnected) continue;
    const s = getComputedStyle(e);
    if (s.visibility === "hidden" || s.display === "none") continue;
    // a cursor of the site's own only runs after the mouse, and here that's mine
    if (
      s.pointerEvents === "none" &&
      e.closest('[class*="cursor" i],[id*="cursor" i]')
    )
      continue;
    // faded out by now, but it was there: the photo is taken at full strength anyway
    if (
      +s.opacity < 0.02 &&
      !(T[i + "|opacity"] || []).some(([f, v]) => f > f0 && f <= f1 && v > 0.5)
    )
      continue;
    const own = e.getBoundingClientRect();
    let b = box(own);
    if (own.width < 1 || own.height < 1) continue;
    for (const d of e.querySelectorAll("*")) {
      const r = d.getBoundingClientRect();
      if (
        r.width &&
        r.height &&
        !moved.has(window.__els.findIndex((o) => o.e === d))
      )
        b = {
          x: Math.min(b.x, r.left),
          y: Math.min(b.y, r.top),
          r: Math.max(b.r, r.right),
          b: Math.max(b.b, r.bottom),
        };
    }
    b = { x: b.x - 6, y: b.y - 6, r: b.r + 6, b: b.b + 6 };
    // something that ends up partly off the screen was on it before, so its photo needs all of it
    const seen = cut(b, { x: 0, y: 0, r: W, b: H }),
      whole = b.r - b.x <= W * 1.5 && b.b - b.y <= H * 1.5;
    const [ox, oy] = s.transformOrigin.split(" ").map(parseFloat),
      origin = [own.left + ox, own.top + oy];
    if (!whole) b = cut(b, everSeen(i, origin));
    else if (seen.r - seen.x < 3 || seen.b - seen.y < 3) {
      // it, or something it sits in, has to have moved there
      let slid = false;
      for (let a = e; a && !slid; a = a.parentElement) {
        const m = moved.get(window.__els.findIndex((o) => o.e === a));
        slid = !!m && (m.includes("x") || m.includes("y"));
      }
      if (!slid || b.r < -2 * W || b.x > 3 * W || b.b < -2 * H || b.y > 3 * H)
        continue;
    }
    if (b.r - b.x < 3 || b.b - b.y < 3) continue;
    let clip = null;
    for (
      let a = e.parentElement;
      a && a !== document.body;
      a = a.parentElement
    ) {
      const A = window.__els.findIndex((o) => o.e === a);
      if (getComputedStyle(a).overflow !== "visible")
        clip = clip
          ? cut(clip, box(a.getBoundingClientRect()))
          : box(a.getBoundingClientRect());
      if (moved.has(A)) break;
    }
    let wipe = false;
    if (props.includes("dash")) {
      wipe = "right";
      if (e.getPointAtLength) {
        const m = e.getScreenCTM(),
          a = e.getPointAtLength(0).matrixTransform(m),
          z = e.getPointAtLength(e.getTotalLength()).matrixTransform(m),
          dx = z.x - a.x,
          dy = z.y - a.y;
        wipe =
          Math.abs(dy) > Math.abs(dx)
            ? dy < 0
              ? "up"
              : "down"
            : dx < 0
              ? "left"
              : "right";
      }
    }
    const text = ((e.innerText ?? e.textContent) || "")
      .trim()
      .split(/[\n\t]/)[0]
      .replace(/\s+/g, " ")
      .trim();
    out.push({
      i,
      props,
      wipe,
      z: out.length,
      area: (b.r - b.x) * (b.b - b.y),
      rect: b,
      clip,
      origin,
      box: props.some((p) => /^(clip|width|height)$/.test(p))
        ? [own.left, own.top, own.width, own.height]
        : undefined,
      text: text.slice(0, 60),
      tag: e.tagName.toLowerCase(),
      cls: e.getAttribute("class") || "",
      path: cssPath(e),
      up: window.__els[i].up,
      ways: window.__ways(e),
      svg: e instanceof SVGElement,
    });
  }
  let L = out;
  if (L.length > max) {
    const keep = new Set(
      [...L]
        .sort((a, b) => b.area - a.area)
        .slice(0, max)
        .map((l) => l.i),
    );
    L = L.filter((l) => keep.has(l.i));
  }
  const set = new Set(L.map((l) => l.i));
  const idx = new Map(L.map((l) => [window.__els[l.i].e, l.i]));
  for (const l of L) {
    l.parent = null;
    for (let a = window.__els[l.i].e.parentElement; a; a = a.parentElement)
      if (idx.has(a) && set.has(idx.get(a))) {
        l.parent = idx.get(a);
        break;
      }
    window.__els[l.i].e.setAttribute("data-mx", l.i);
  }
  if (!document.getElementById("mx-css")) {
    const st = document.createElement("style");
    st.id = "mx-css";
    st.textContent = `html.mx-plate [data-mx],html.mx-plate [data-mx] *{visibility:hidden!important}html.mx-solo,html.mx-solo body{background:transparent!important}html.mx-solo.mx-out,html.mx-solo.mx-out *{overflow:visible!important}html.mx-solo *,html.mx-solo *::before,html.mx-solo *::after{visibility:hidden!important}html.mx-solo .mx-on,html.mx-solo .mx-on *,html.mx-solo .mx-on::before,html.mx-solo .mx-on::after,html.mx-solo .mx-on *::before,html.mx-solo .mx-on *::after{visibility:visible!important}html.mx-solo .mx-on [data-mx],html.mx-solo .mx-on [data-mx] *,html.mx-solo .mx-on [data-mx]::before,html.mx-solo .mx-on [data-mx]::after{visibility:hidden!important}`;
    document.head.append(st);
  }
  return L;
};
