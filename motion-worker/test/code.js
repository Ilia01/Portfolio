// What the tests that run the written code have in common.
const esbuild = require("esbuild"),
  path = require("path");
const here = (f) => path.join(__dirname, f);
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
module.exports = { build, run, mount };
