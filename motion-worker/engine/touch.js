// Runs in the page. Finds what answers to the mouse: rules with :hover in them, elements that listen, buttons that
// open something. One of each kind is enough, ten cards in a row do the same thing.
module.exports.find = ({ max }) => {
  const W = innerWidth,
    H = innerHeight,
    MOVES =
      /transform|translate|scale|rotate|opacity|filter|clip-path|width|height|inset|top|left|margin|background|color|border|shadow|letter-spacing|stroke|flex|grid|gap|mask|padding|position|size|outline|underline|variation|font|column|offset|^--/,
    // whatever these do, it isn't mine to do on somebody's page
    HANDS_OFF =
      /\b(buy|pay|order|check ?out|cart|basket|subscribe|sign|log ?(in|out)|register|delete|remove|accept|agree|allow|reject|decline|cookies?|consent|download|send|submit|share|follow|vote|book|donate|apply|install|call|print|play)\b/i;
  const list = [];
  const deep = (root, f) => {
    for (const e of root.querySelectorAll("*")) {
      f(e);
      const r = __clock.shadow(e);
      if (r) deep(r, f);
    }
  };
  const seen = (e) => {
    const r = e.getBoundingClientRect(),
      s = getComputedStyle(e);
    return (
      r.width >= 14 &&
      r.height >= 10 &&
      r.width * r.height < W * H * 0.6 &&
      r.left > -4 &&
      r.right < W + 4 &&
      s.visibility !== "hidden" &&
      s.pointerEvents !== "none" &&
      +s.opacity > 0.05
    );
  };
  /** Same tag, same classes, same kind of parent. */
  const kind = (e) => {
    const c = (e) =>
      e ? e.tagName + "." + [...e.classList].sort().join(".") : "";
    return c(e) + "<" + c(e.parentElement);
  };
  const add = (e, how, worth) => {
    const old = list.find((l) => l.e === e && l.how === how);
    if (old) old.worth = Math.max(old.worth, worth);
    else if (seen(e)) list.push({ e, how, worth, kind: kind(e) });
  };

  const rules = (all, root) => {
    for (const r of all) {
      if (r.cssRules && !r.selectorText) {
        if (r instanceof CSSMediaRule && !matchMedia(r.conditionText).matches)
          continue;
        rules(r.cssRules, root);
        continue;
      }
      const text = r.selectorText;
      if (!text?.includes(":hover")) {
        if (r.cssRules?.length) nested(r, text, root);
        continue;
      }
      hover(text, r.style, root);
    }
  };
  const hover = (text, style, root) => {
    const what = [...style].filter((p) => MOVES.test(p));
    if (!what.length) return;
    const worth = what.some((p) =>
      /transform|translate|scale|rotate|clip|width|height|inset|filter|opacity/.test(
        p,
      ),
    )
      ? 3
      : 1;
    // a comma inside :is() isn't the end of a selector
    for (const one of text.split(/,(?![^(]*\))/)) {
      const at = one.indexOf(":hover");
      if (at < 0) continue;
      let who = one.slice(0, at).trim();
      if (!who || /[>+~\s(]$/.test(who)) continue;
      who = who.replace(/::?(before|after)$/, "");
      try {
        [...root.querySelectorAll(who)]
          .slice(0, 60)
          .forEach((e) => add(e, "hover", worth));
      } catch {}
    }
  };
  /** Nesting: &:hover inside .card */
  const nested = (r, text, root) => {
    for (const q of r.cssRules) {
      if (!q.selectorText) {
        if (q.cssRules) nested(q, text, root);
        continue;
      }
      const full = q.selectorText.includes("&")
        ? q.selectorText.replace(/&/g, `:is(${text})`)
        : `:is(${text}) ${q.selectorText}`;
      if (full.includes(":hover")) hover(full, q.style, root);
    }
  };
  const sheets = (root) => {
    for (const s of [...root.styleSheets, ...(root.adoptedStyleSheets || [])])
      try {
        rules(s.cssRules, root);
      } catch {
        // from another address, and it doesn't let anyone read it
      }
  };
  sheets(document);
  deep(document, (e) => {
    const r = __clock.shadow(e);
    if (r) sheets(r);
    const on = __clock.listens(e),
      key = Object.keys(e).find((k) => k.startsWith("__reactProps")),
      react = key ? e[key] : {};
    if (
      on.has("enter") ||
      react.onMouseEnter ||
      react.onPointerEnter ||
      react.onMouseOver
    )
      add(e, "hover", 2);
    const box = e.closest("a[href],button,summary,[role=button],[role=tab]");
    if (box && box !== e) return;
    const opens =
      e.matches(
        "summary,[aria-expanded=false],[aria-haspopup],[role=tab][aria-selected=false],[data-state=closed]",
      ) || false;
    if (!opens && !on.has("click") && !react.onClick) return;
    const link = e.closest("a[href]");
    if (link && !/^#|^javascript:/.test(link.getAttribute("href"))) return;
    if (!opens && link) return;
    if (e.closest("form,[contenteditable]") || e.matches("input,select,option"))
      return;
    const says = `${e.innerText || ""} ${e.getAttribute("aria-label") || ""} ${e.id} ${e.getAttribute("class") || ""}`;
    if (HANDS_OFF.test(says.replace(/[-_]/g, " "))) return;
    if (
      e.closest(
        '[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i]',
      )
    )
      return;
    add(e, "click", opens ? 4 : 2);
  });

  const out = [],
    kinds = new Set();
  list.sort((a, b) => b.worth - a.worth);
  for (const l of list) {
    const k = l.how + l.kind;
    if (kinds.has(k)) continue;
    // a card and the link inside it are under the mouse at the same time
    if (
      l.how === "hover" &&
      out.some(
        (o) => o.how === "hover" && (o.e.contains(l.e) || l.e.contains(o.e)),
      )
    )
      continue;
    kinds.add(k);
    out.push(l);
  }
  const hovers = out.filter((l) => l.how === "hover").slice(0, max),
    clicks = out.filter((l) => l.how === "click").slice(0, max);
  window.__touch = [...hovers, ...clicks].map((l) => l.e);
  return [...hovers, ...clicks].map((l) => l.how);
};

/** Brings one of them into the window and says where to point. */
module.exports.aim = async (n) => {
  const e = window.__touch[n];
  window.__at = n;
  if (!e.isConnected) return null;
  const r0 = e.getBoundingClientRect();
  if (r0.top < 60 || r0.bottom > innerHeight - 40) {
    e.scrollIntoView({ block: "center", behavior: "instant" });
    dispatchEvent(new Event("scroll"));
    await __clock.breathe(30);
  }
  for (let t = 0; t < 1500; t += 100) __clock.step(100);
  await __clock.breathe(20);
  const r = e.getBoundingClientRect();
  if (r.bottom < 8 || r.top > innerHeight - 8 || !r.width) return null;
  const top = Math.max(r.top, 0),
    end = Math.min(r.bottom, innerHeight);
  // the middle may be covered by something else
  for (const [a, b] of [
    [0.5, 0.5],
    [0.25, 0.5],
    [0.75, 0.5],
    [0.5, 0.2],
    [0.5, 0.8],
  ]) {
    const x = r.left + r.width * a,
      y = top + (end - top) * b;
    let at = document.elementFromPoint(x, y);
    for (let s; at && (s = __clock.shadow(at));) {
      const inner = s.elementFromPoint(x, y);
      if (!inner || inner === at) break;
      at = inner;
    }
    for (let a = at; a; a = __up(a))
      if (a === e)
        return {
          x,
          y,
          scroll: Math.round(scrollY),
          who: {
            tag: e.tagName.toLowerCase(),
            cls: e.getAttribute("class") || "",
            text: (e.innerText || e.getAttribute("aria-label") || "")
              .trim()
              .split("\n")[0]
              .slice(0, 60),
            svg: e instanceof SVGElement,
            rect: { x: r.left, y: r.top, r: r.right, b: r.bottom },
            selector: (__ways(e).find(([, m]) => m.length === 1) ||
              __ways(e)[0])?.[0],
          },
        };
  }
  return null;
};
