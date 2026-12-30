// Runs in the page once a scene has settled. Works out which elements moved, and prepares each one
// to be photographed alone so the interface can replay it with different timing.
module.exports.pick = ({ f0, f1, max, swept, not }) => {
  const moved = new Map();
  const T = swept ? window.__swept : window.__tracks;
  for (const k in T) {
    const [i, p] = k.split("|");
    if (swept ? !swept.includes(+i) : not?.includes(+i)) continue;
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
    const name = p.split(":")[0];
    // a page that scrolls by sliding one big box: that's the scrolling, not an animation
    if (name === "y" && window.__smooth.has(+i)) continue;
    const { span } = window.__els[i];
    if (span && name.startsWith("gl.")) {
      const [a, b] = span[name];
      if (hi - lo <= Math.max(1e-4, (b - a) * 0.02)) continue;
      const mine = moved.get(+i) || moved.set(+i, []).get(+i);
      if (!mine.includes(name)) mine.push(name);
      continue;
    }
    const enough = /^(css|attr)\./.test(name)
      ? 0.01
      : /^(opacity|dash|brightness|contrast|saturate|grayscale|sepia|invert)$/.test(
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
  /** How an element is turned and stretched, without where it's moved to. */
  const lean = (m) => (m ? [m.m11, m.m12, m.m21, m.m22] : [1, 0, 0, 1]);
  /** Where a ::before or an ::after is. The browser doesn't say, so it's worked out from its style. */
  const boxOf = (e, part, s) => {
    const n = (k) => parseFloat(s[k]) || 0,
      host = e.getBoundingClientRect(),
      more = (a, b) =>
        s.boxSizing === "border-box"
          ? 0
          : n(`padding${a}`) +
            n(`padding${b}`) +
            n(`border${a}Width`) +
            n(`border${b}Width`),
      w = n("width") + more("Left", "Right"),
      h = n("height") + more("Top", "Bottom"),
      own = getComputedStyle(e);
    let x, y;
    if (/absolute|fixed/.test(s.position)) {
      let a = e;
      if (s.position === "absolute")
        while (
          a.parentElement &&
          getComputedStyle(a).position === "static" &&
          getComputedStyle(a).transform === "none"
        )
          a = a.parentElement;
      const r =
        s.position === "fixed"
          ? { left: 0, top: 0 }
          : a.getBoundingClientRect();
      x =
        r.left +
        (s.position === "fixed" ? 0 : a.clientLeft) +
        n("left") +
        n("marginLeft");
      y =
        r.top +
        (s.position === "fixed" ? 0 : a.clientTop) +
        n("top") +
        n("marginTop");
    } else {
      const inner = {
        l: host.left + parseFloat(own.paddingLeft),
        r: host.right - parseFloat(own.paddingRight),
        t: host.top + parseFloat(own.paddingTop),
        b: host.bottom - parseFloat(own.paddingBottom),
      };
      x = part === "::after" && s.display !== "block" ? inner.r - w : inner.l;
      y = part === "::after" && s.display === "block" ? inner.b - h : inner.t;
    }
    const m = window.__whole(e, s),
      [ox, oy] = s.transformOrigin.split(" ").map(parseFloat),
      [a, b, c, d] = lean(m),
      at = [x + ox + (m?.m41 ?? 0), y + oy + (m?.m42 ?? 0)],
      X = [0, w, 0, w].map(
        (u, k) => at[0] + (u - ox) * a + ((k > 1 ? h : 0) - oy) * c,
      ),
      Y = [0, w, 0, w].map(
        (u, k) => at[1] + (u - ox) * b + ((k > 1 ? h : 0) - oy) * d,
      ),
      left = Math.min(...X),
      top = Math.min(...Y),
      right = Math.max(...X),
      bottom = Math.max(...Y);
    return {
      left,
      top,
      right,
      bottom,
      width: right - left,
      height: bottom - top,
      w,
      h,
      at,
    };
  };
  /**
   * The point an element turns around, on the page and the way it's written in CSS. The box around something turned is
   * bigger than the thing, so it's counted back from the middle, which stays the middle.
   */
  const pivotOf = (e, part, s, own) => {
    const [ox, oy] = s.transformOrigin.split(" ").map(parseFloat),
      m = window.__whole(e, s),
      move = [m?.m41 ?? 0, m?.m42 ?? 0];
    if (e instanceof SVGElement && e.ownerSVGElement) {
      const c = e.parentNode.getScreenCTM?.(),
        box =
          s.transformBox === "fill-box"
            ? e.getBBox?.()
            : e.ownerSVGElement.viewBox.baseVal,
        p = new DOMPoint(ox + (box?.x ?? 0), oy + (box?.y ?? 0)),
        q = c ? p.matrixTransform(c) : p,
        unit = c?.a || 1;
      return {
        origin: [q.x + move[0] * unit, q.y + move[1] * unit],
        rest: [q.x, q.y],
        unit,
        point: [p.x, p.y],
      };
    }
    const w = part ? own.w : e.offsetWidth || parseFloat(s.width),
      h = part ? own.h : e.offsetHeight || parseFloat(s.height),
      [a, b, c, d] = lean(m),
      // something around it may be stretched as well
      fit = Math.abs(a * w) + Math.abs(c * h),
      unit = fit > 1 ? own.width / fit : 1,
      dx = w / 2 - ox,
      dy = h / 2 - oy,
      origin = part
        ? own.at
        : [
            (own.left + own.right) / 2 - (a * dx + c * dy) * unit,
            (own.top + own.bottom) / 2 - (b * dx + d * dy) * unit,
          ];
    return {
      origin,
      rest: [origin[0] - move[0] * unit, origin[1] - move[1] * unit],
      unit,
      share: [ox, oy, w, h],
    };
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
  const who = not && window.__touch?.[window.__at],
    holds = (e) => {
      for (let a = e; a; a = __up(a)) if (a === who) return true;
      return false;
    };
  const out = [],
    things = [];
  for (const [i, props] of moved) {
    const { e, pseudo: part, drawn } = window.__els[i];
    if (!e.isConnected) continue;
    if (drawn) {
      const b = box(e.getBoundingClientRect()),
        seen = cut(b, { x: 0, y: 0, r: W, b: H });
      if (things.length < 24 && seen.r - seen.x > 40 && seen.b - seen.y > 40)
        things.push({
          i,
          props,
          drawn,
          canvas: window.__idOf(e),
          rect: b,
          tag: drawn.kind,
          text: drawn.label,
          cls: "",
          path: `${cssPath(e)} ${drawn.by} ${drawn.kind}.${drawn.part}`,
          within: who && holds(e) ? "inside" : undefined,
          ways: window.__ways(e),
        });
      continue;
    }
    const s = getComputedStyle(e, part);
    if (part && s.content === "none") continue;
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
    const own = part ? boxOf(e, part, s) : e.getBoundingClientRect();
    let b = box(own);
    if (own.width < 1 || own.height < 1) continue;
    for (const d of part ? [] : e.querySelectorAll("*")) {
      const r = d.getBoundingClientRect();
      if (r.width && r.height && !moved.has(window.__idOf(d)))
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
    const pivot = pivotOf(e, part, s, own),
      { origin } = pivot;
    if (!whole) b = cut(b, everSeen(i, origin));
    else if (seen.r - seen.x < 3 || seen.b - seen.y < 3) {
      // it, or something it sits in, has to have moved there
      let slid = false;
      for (let a = e; a && !slid; a = __up(a)) {
        const m = moved.get(window.__idOf(a));
        slid = !!m && (m.includes("x") || m.includes("y"));
      }
      if (!slid || b.r < -2 * W || b.x > 3 * W || b.b < -2 * H || b.y > 3 * H)
        continue;
    }
    if (b.r - b.x < 3 || b.b - b.y < 3) continue;
    let clip = null;
    for (let a = part ? e : __up(e); a && a !== document.body; a = __up(a)) {
      const A = window.__idOf(a);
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
    const text = ((part ? "" : (e.innerText ?? e.textContent)) || "")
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
      pivot,
      part,
      // the line under a link goes by the link's name
      on:
        part &&
        (e.innerText ?? e.textContent ?? "")
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 60),
      box: props.some((p) => /^(clip|width|height)$/.test(p))
        ? [own.left, own.top, own.width, own.height]
        : undefined,
      text: text.slice(0, 60),
      tag: e.tagName.toLowerCase(),
      cls: e.getAttribute("class") || "",
      path: cssPath(e) + (part ?? ""),
      up: window.__els[i].up,
      ways: window.__ways(e, part),
      hidden:
        who && !part
          ? (window.__before?.get(i) ?? "gone") || undefined
          : undefined,
      shown: s.display,
      // under the mouse, or part of what is
      within:
        who && (e === who && !part ? "self" : holds(e) ? "inside" : undefined),
      // the element whose shadow root it lives in
      host:
        e.getRootNode() instanceof ShadowRoot
          ? cssPath(e.getRootNode().host)
          : undefined,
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
  const idx = new Map(
    L.filter((l) => !l.part).map((l) => [window.__els[l.i].e, l.i]),
  );
  for (const l of L) {
    l.parent = null;
    const { e } = window.__els[l.i];
    for (let a = l.part ? e : __up(e); a; a = __up(a))
      if (idx.has(a) && set.has(idx.get(a))) {
        l.parent = idx.get(a);
        break;
      }
    if (l.part) e.classList.add(`mx-has${l.part.replace("::", "-")}`);
    else e.setAttribute("data-mx", l.i);
  }
  // everything out of the way but the one that's being photographed
  const text = (on, solo, all) =>
    `${on("mx-plate")} [data-mx],${on("mx-plate")} [data-mx] *{visibility:hidden!important}${solo}${all("*")},${all("*::before")},${all("*::after")}{visibility:hidden!important}${[".mx-on", ".mx-on *", ".mx-on::before", ".mx-on::after", ".mx-on *::before", ".mx-on *::after"].map(all)}{visibility:visible!important}${[".mx-on [data-mx]", ".mx-on [data-mx] *", ".mx-on [data-mx]::before", ".mx-on [data-mx]::after"].map(all)}{visibility:hidden!important}${[
      "before",
      "after",
    ]
      .map(
        (p) =>
          `${on("mx-plate")} .mx-has-${p}::${p},${all(`.mx-has-${p}::${p}`)}{visibility:hidden!important}${all(`.mx-only-${p}::${p}`)}{visibility:visible!important;opacity:1!important}`,
      )
      .join("")}`;
  if (!document.getElementById("mx-css")) {
    const st = document.createElement("style");
    st.id = "mx-css";
    st.textContent = text(
      (c) => `html.${c}`,
      "html.mx-solo,html.mx-solo body{background:transparent!important}html.mx-solo iframe.mx-on{background:none!important;border-color:transparent!important;box-shadow:none!important}html.mx-solo.mx-out,html.mx-solo.mx-out *{overflow:visible!important}",
      (q) => `html.mx-solo ${q}`,
    );
    document.head.append(st);
  }
  // the page's styles stop at a shadow root, so each gets its own
  const dress = (root) => {
    for (const e of root.querySelectorAll("*")) {
      const r = __clock.shadow(e);
      if (!r) continue;
      if (!r.__dressed) {
        r.__dressed = true;
        const s = new CSSStyleSheet();
        s.replaceSync(
          text(
            (c) => `:host-context(html.${c})`,
            ":host-context(html.mx-solo.mx-out) *{overflow:visible!important}",
            (q) => `:host-context(html.mx-solo) ${q}`,
          ) +
            ":host-context(html.mx-solo):host-context(.mx-on) :not([data-mx],[data-mx] *){visibility:visible!important}:host-context(html.mx-plate):host-context([data-mx]) *{visibility:hidden!important}",
        );
        r.adoptedStyleSheets = [...r.adoptedStyleSheets, s];
      }
      dress(r);
    }
  };
  // a canvas that's only there as pictures needs a name as well
  window.__about = (e) => ({
    tag: "canvas",
    text: "canvas",
    cls: e.getAttribute("class") || "",
    path: cssPath(e),
  });
  dress(document);
  return [...L, ...things];
};
