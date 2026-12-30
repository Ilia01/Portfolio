// Copies the code for a page, puts it on the same page without its own scripts and styles, and records that. What
// moves has to move the same. Takes the kind of code and the page: node test/copy.js react turns
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  { at } = require("../engine/analyse"),
  esbuild = require("esbuild"),
  http = require("http"),
  fs = require("fs"),
  path = require("path");
const here = (f) => path.join(__dirname, f),
  lib = path.join(__dirname, "../../src/lib/motion"),
  [kind = "gsap", page = "turns", out] = process.argv.slice(2),
  spots = page === "spots";
const build = (contents, format = "iife") =>
  esbuild.buildSync({
    stdin: { contents, resolveDir: __dirname, loader: "tsx" },
    bundle: true,
    write: false,
    format,
    jsx: "automatic",
    nodePaths: [here("../node_modules"), here("../../node_modules")],
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "error",
  }).outputFiles[0].text;
const run = (text) => {
  const m = { exports: {} };
  new Function("module", "exports", "require", text)(m, m.exports, require);
  return m.exports;
};
const film = async (html, js) => {
  const s = http.createServer((q, r) => {
    r.setHeader(
      "content-type",
      q.url === "/js" ? "text/javascript" : "text/html",
    );
    r.end(q.url === "/js" ? js : q.url.startsWith("/other") ? "" : html);
  });
  await new Promise((done) => s.listen(0, done));
  const rec = await record(
    `http://localhost:${s.address().port}/${spots ? "" : `?part=${page}`}`,
    { intro: 2.6, layers: true, maxStops: spots ? 1 : 0, touch: [3, 6] },
  );
  s.close();
  if (rec.errors.length) console.log("errors on the page:", rec.errors);
  return rec;
};
/** The page with everything that moves it taken out. */
const bare = (html) =>
  html
    .replace(/transition:[^;]*;/g, "")
    .replace(/animation(-timeline|-range)?:[^;]*;/g, "")
    .replace(/[^{}]*(:hover|\.on|\.open)[^{}]*\{[^}]*\}/g, "")
    .replace(/@keyframes[^{]*\{(\s*[\w%,\s]+\{[^}]*\})*\s*\}/g, "")
    .replace(/@property[^{]*\{[^}]*\}/g, "");
/** Puts a component where the element it was made from is. */
const mount = (code) => {
  const parts = [...code.matchAll(/^\/\/ (.*)\nexport function (\w+)/gm)].map(
    ([, about, name]) => {
      const host = about.match(/^(.*), in its shadow root: /)?.[1];
      return {
        name,
        host,
        selector: about
          .replace(/^.*, in its shadow root: /, "")
          .replace(/, somewhere else on the page.*$/, ""),
        by: about.match(/(hovering over|a click on) (.*) sets/),
      };
    },
  );
  const shell = /whileHover=|onClick=/.test(code) ? parts[0] : undefined,
    nested = shell ? parts.filter((p) => p !== shell && !p.by) : [];
  return `import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { useState, useEffect } from "react";
${code}
const kept = (e) => {
  const props = {};
  for (const { name, value } of e.attributes)
    if (name === "class") props.className = value;
    else if (name === "style") {
      props.style = {};
      for (const k of e.style) props.style[k.replace(/-(\\w)/g, (_, c) => c.toUpperCase())] = e.style.getPropertyValue(k);
    } else props[name] = value;
  return props;
};
const put = (C, sel, host, by, inside = []) => {
  const root = host ? document.querySelector(host).shadowRoot : document;
  if (!root) return;
  [...root.querySelectorAll(sel)].forEach((e, i) => {
    const box = e instanceof SVGElement ? document.createElementNS("http://www.w3.org/2000/svg", "g") : document.createElement("div");
    if (box.style) box.style.display = "contents";
    // what's inside a card takes its cue from the card, so it has to be rendered in it
    const parts = inside.flatMap(([P, q]) => [...document.querySelectorAll(q)].filter((c) => e.contains(c)).map((c, k) => <P key={q + k} i={k} {...kept(c)}>{c.textContent}</P>));
    const props = kept(e), inner = parts.length ? "" : e.innerHTML;
    e.replaceWith(box);
    const One = () => {
      const [on, set] = useState(false);
      useEffect(() => {
        if (!by) return;
        const it = document.querySelector(by[1]);
        if (by[0] === "open") it.addEventListener("click", () => set((v) => !v));
        else { it.addEventListener("mouseenter", () => set(true)); it.addEventListener("mouseleave", () => set(false)); }
      }, []);
      return <C {...props} {...(by && { [by[0]]: on })} {...(inner && { dangerouslySetInnerHTML: { __html: inner } })} i={i}>{parts.length ? parts : undefined}</C>;
    };
    flushSync(() => createRoot(box).render(<One />));
  });
};
${parts
  .filter((p) => !nested.includes(p))
  .map(
    (p) =>
      `put(${p.name}, ${JSON.stringify(p.selector)}, ${JSON.stringify(p.host)}, ${JSON.stringify(p.by && [p.by[1].startsWith("hov") ? "hover" : "open", p.by[2]])}, [${p === shell ? nested.map((q) => `[${q.name}, ${JSON.stringify(q.selector)}]`).join(", ") : ""}]);`,
  )
  .join("\n")}`;
};
(async () => {
  const html = fs.readFileSync(
      here(spots ? "spots.html" : "cases.html"),
      "utf8",
    ),
    writers = run(
      build(
        `export { toGsap } from "${lib}/code"; export { toStyles } from "${lib}/styles"; export { toScript } from "${lib}/waapi"; export { toReact } from "${lib}/react";`,
        "cjs",
      ),
    ),
    write = {
      gsap: "toGsap",
      css: "toStyles",
      waapi: "toScript",
      react: "toReact",
    }[kind];
  const a = await film(
      html,
      build(`import "./${spots ? "spots" : "cases"}.js";`),
    ),
    sheet = await toSheet(a, async (n) => n),
    // what's in a frame or on a canvas has a page or an object of its own, which isn't here
    scenes = sheet.scenes
      .filter((s) => s.by !== "scroll" && !s.y)
      .map((s) => ({
        ...s,
        motions: s.motions.filter((m) => !m.frame && !m.drawn),
      }))
      .filter((s) => s.motions.length),
    codes = scenes.map((s) => writers[write](s.motions, s));
  if (out) fs.writeFileSync(out, codes.join("\n\n/* --- */\n\n"));
  // the page's own script also builds a few things
  const props = spots
    ? `for (const n of ["open", "closed"]) document.querySelector("x-" + n).attachShadow({ mode: "open" }).innerHTML = "<div class='in' style='width:60px;height:60px;background:#246'></div>";`
    : `for (const s of ["turns", "looks", "hands"]) if (s !== "${page}") document.getElementById(s).remove();
${page === "turns" ? `for (const i of "spin tumble edge apart3 mixed mirror over corner middle sole".split(" ")) document.querySelector("#turns").insertAdjacentHTML("beforeend", '<div class="t ' + (i === "corner" ? i : "") + '" data-id="' + i + '"></div>');` : ""}
${page === "hands" ? `document.querySelector(".rows").innerHTML = "<div class=row></div>".repeat(15); document.querySelector(".flips i").dataset.flipId = "auto-1";` : ""}`;
  const more = {
    // a class that a click puts on, the way the note at the top of the code says
    css: scenes
      .filter((s) => s.by === "click")
      .map(
        (s) =>
          `document.querySelector(${JSON.stringify(s.who.selector)}).addEventListener("click", () => document.querySelectorAll(${JSON.stringify(s.motions.map((m) => m.selector).join(", "))}).forEach((e) => e.classList.toggle("open")));`,
      )
      .join("\n"),
    gsap: codes.map((c) => `{\n${c}\n}`).join("\n"),
    waapi: codes.map((c) => `{\n${c}\n}`).join("\n"),
  }[kind];
  const js =
    kind === "react"
      ? // every scene is a file of its own
        (() => {
          const files = codes.map(mount);
          return `{${build(props)}}\n${files.map((f) => `{${build(f)}}`).join("\n")}`;
        })()
      : build(
          `${kind === "gsap" ? `import { gsap } from "gsap"; import { CustomEase } from "gsap/CustomEase"; import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";` : ""}\n${props}\n${more}`,
        );
  const b = await film(
    kind === "css"
      ? bare(html).replace("</style>", `${codes.join("\n")}</style>`)
      : bare(html),
    js,
  );
  if (process.env.SAY)
    for (const x of b.scenes)
      console.log(
        x.by,
        x.who,
        x.layers.map((l) => [b.els[l.i].name, l.props]),
      );
  const named = (rec) => {
    const m = new Map();
    rec.els.forEach((e, i) => {
      const n = e.name;
      if (!m.has(n)) m.set(n, []);
      m.get(n).push(i);
    });
    return m;
  };
  const A = named(a),
    N = named(b);
  let bad = 0,
    n = 0;
  for (const s of scenes) {
    const sa = a.scenes.find(
        (x) => x.by === s.by && x.who?.selector === s.who?.selector,
      ),
      same = b.scenes.filter((x) => x.by === s.by),
      // a component sits in a box of its own here, which changes a selector that counts
      sb =
        same.find((x) => x.who?.selector === s.who?.selector) ??
        same.find((x) =>
          x.layers.some((l) =>
            s.layers.some((q) => b.els[l.i].name === a.els[q.id].name),
          ),
        );
    for (const m of s.motions) {
      if (m.kind !== "tween") continue;
      // a style can't get in there from outside, and the code says that, too
      if (kind === "css" && m.host) continue;
      // no library reaches those, and the code says so
      if (/^(gsap|react)$/.test(kind) && /::(before|after)$/.test(m.selector))
        continue;
      n++;
      const wrong = [];
      if (!sb) wrong.push("the copy doesn't answer to it");
      else
        for (const x of m.members)
          for (const p of Object.keys(x.props)) {
            const { name } = a.els[x.layer],
              i =
                N.get(name)?.[A.get(name).indexOf(x.layer)] ?? N.get(name)?.[0];
            for (const k of [p, ...[...Array(24)].map((_, q) => `${p}:${q}`)]) {
              const T = a.tracks[`${x.layer}|${k}`],
                // a circle's cx is an attribute to one library and a style to the next
                U = [k, k.replace("attr.", "css."), k.replace("css.", "attr.")]
                  .map((q) => b.tracks[`${i}|${q}`])
                  .find(Boolean);
              if (!T) continue;
              const from = T.map((q) => q[1]),
                range = Math.max(...from) - Math.min(...from);
              if (range < 0.01) continue;
              if (!U) {
                wrong.push(`${k} stands still`);
                break;
              }
              let most = 0;
              const end = Math.round((m.start + m.dur) * a.hz) + 4;
              for (let f = Math.round(m.start * a.hz) + 1; f < end; f++) {
                const v = at(T, sa.f0 + f),
                  near = [-2, -1, 0, 1, 2].map((d) => at(U, sb.f0 + f + d));
                if (v >= Math.min(...near) && v <= Math.max(...near)) continue;
                most = Math.max(
                  most,
                  Math.min(...near.map((q) => Math.abs(q - v))),
                );
              }
              if (
                most >
                // Motion mixes colours the way light does, everybody else mixes the numbers
                range *
                  (kind === "react" && /^(backg|color)/.test(p) ? 0.1 : 0.012)
              )
                wrong.push(`${k} off by ${((most / range) * 100).toFixed(1)}%`);
            }
          }
      if (wrong.length) bad++;
      console.log(
        wrong.length ? "WRONG" : "ok   ",
        s.by ?? "time",
        m.host ?? "",
        m.selector,
        [...new Set(wrong)].slice(0, 4).join(", "),
      );
    }
  }
  console.log(
    bad
      ? `${bad} of ${n} wrong`
      : `all ${n} move the same with the ${kind} code`,
  );
  process.exitCode = bad ? 1 : 0;
})();
