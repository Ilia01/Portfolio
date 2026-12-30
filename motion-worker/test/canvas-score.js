// Records six canvases where every movement is known, then runs the code for them on plain objects and checks that those
// take the same values at the same time.
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  { at } = require("../engine/analyse"),
  { chromium } = require("playwright-core"),
  esbuild = require("esbuild"),
  http = require("http"),
  fs = require("fs"),
  path = require("path");
const here = (f) => path.join(__dirname, f),
  lib = here("../../src/lib/motion");
const SMOOTH = [0.33, 0, 0.67, 1];
// what it's called in code, start, duration, easing, from and to
const WANT = [
  ["planet.position", 0.3, 1.2, "power3.out", { "gl.y": [-4, 0] }],
  ["planet.material", 0.3, 0.6, "none", { "gl.opacity": [0, 1] }],
  ["planet.rotation", 0, 2, "none", { rotateY: [0, 360] }],
  [
    "mesh2.scale,mesh3.scale,mesh4.scale,mesh5.scale",
    0.4,
    0.7,
    "back.out",
    { "gl.x": [0, 1], "gl.y": [0, 1], "gl.z": [0, 1] },
    0.12,
  ],
  [
    "mesh6.material.uniforms.uProgress",
    0.2,
    1.5,
    "power2.inOut",
    { "gl.value": [0, 1] },
  ],
  ["uniforms", 0.4, 1, "power2.out", { "gl.uMix": [0, 1] }],
  ["uniforms.uShift", 0.4, 0.8, SMOOTH, { "gl.x": [-0.4, 0.4] }],
  ["circle", 0.3, 1, "power2.inOut", { "gl.x": [60, 320] }],
  [
    "circle",
    0.5,
    0.6,
    "power1.out",
    { "gl.width": [40, 80], "gl.height": [40, 80] },
  ],
  ["rect", 0.3, 0.9, "back.out", { rotate: [0, 90] }],
  ["rect", 0.3, 0.9, "none", { fill: ["#224466", "#cc8844"] }],
  ["text", 0.6, 0.8, "none", { "gl.alpha": [0, 1] }],
  ["card", 0.3, 1, "expo.out", { "gl.x": [0, 280] }],
  ["card", 0.3, 0.5, "none", { "gl.alpha": [0, 1] }],
];
const serve = async (files) => {
  const s = http.createServer((q, r) => {
    const f = files[q.url.split("?")[0]];
    r.setHeader(
      "content-type",
      q.url.endsWith("js") ? "text/javascript" : "text/html",
    );
    r.statusCode = f === undefined ? 404 : 200;
    r.end(f);
  });
  await new Promise((done) => s.listen(0, done));
  return {
    url: `http://localhost:${s.address().port}/`,
    close: () => s.close(),
  };
};
const build = (contents, format = "iife") =>
  esbuild.buildSync({
    stdin: { contents, resolveDir: __dirname, loader: "tsx" },
    bundle: true,
    write: false,
    minify: true,
    format,
    jsx: "automatic",
    nodePaths: [here("../node_modules"), here("../../node_modules")],
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "error",
  }).outputFiles[0].text;
let bad = 0;
const say = (ok, ...text) => {
  if (!ok) bad++;
  console.log(ok ? "ok   " : "WRONG", ...text);
};
const near = (a, b, by) => Math.abs(a - b) <= by;
(async () => {
  const s = await serve({
    "/": fs.readFileSync(here("canvas.html"), "utf8"),
    "/canvas.bundle.js": build('import "./canvas.js"'),
  });
  const rec = await record(s.url, {
    intro: 3,
    layers: true,
    maxStops: 2,
    touch: [0, 0],
  });
  s.close();
  if (rec.errors.length) say(false, "errors on the page:", rec.errors.join());
  const { scenes } = await toSheet(rec, async (n) => n),
    top = scenes.find((s) => !s.by && !s.y),
    slow = scenes.find((s) => s.by === "scroll"),
    drawn = top.motions.filter((m) => m.drawn && m.drawn.by !== "film");
  for (const [each, start, dur, ease, props, step] of WANT) {
    const m = drawn.find(
      (m) =>
        String(m.drawn.each) === each &&
        String(Object.keys(m.members[0].props)) === String(Object.keys(props)),
    );
    if (!m) {
      say(false, each, "isn't there");
      continue;
    }
    const wrong = [];
    if (!near(m.start, start, 0.012)) wrong.push(`starts at ${m.start}`);
    if (!near(m.dur, dur, 0.015)) wrong.push(`lasts ${m.dur}`);
    if (
      typeof ease === "string"
        ? m.ease?.n !== ease
        : !m.ease?.p?.every((v, k) => near(v, ease[k], 0.04))
    )
      wrong.push(`eases ${JSON.stringify(m.ease)}`);
    if (step && !near(m.step, step, 0.005)) wrong.push(`${m.step} apart`);
    for (const [p, [a, b]] of Object.entries(props)) {
      const [c, d] = m.members[0].props[p];
      if (
        typeof a === "string"
          ? a !== c || b !== d
          : !near(a, c, Math.abs(b - a) * 0.01) ||
            !near(b, d, Math.abs(b - a) * 0.01)
      )
        wrong.push(`${p} from ${c} to ${d}`);
    }
    say(!wrong.length, each, Object.keys(props).join(), wrong.join(", "));
  }
  say(
    drawn.length === WANT.length,
    `${drawn.length} movements, ${WANT.length} expected`,
  );
  const films = top.layers.filter((l) => l.cels?.length > 8);
  say(films.length === 5, `${films.length} of 5 canvases filmed`);
  const crowd = top.motions.filter((m) => m.selector === "#crowd");
  say(
    crowd.length === 1 && crowd[0].drawn.by === "film",
    "a crowd is only pictures",
  );
  const lens = slow?.motions[0],
    z = lens?.members[0].props["gl.z"];
  say(
    lens?.drawn?.each[0] === "camera.position" &&
      near(z[0], 8, 0.05) &&
      near(z[1], 3, 0.05) &&
      near(slow.from + lens.start * slow.pace, 300, 15) &&
      near(slow.from + (lens.start + lens.dur) * slow.pace, 1300, 15),
    "the camera follows the scroll",
  );

  // now the code
  const m = { exports: {} };
  new Function(
    "module",
    "exports",
    build(
      `export { toGsap } from "${lib}/code"; export { toScript } from "${lib}/waapi"; export { toReact } from "${lib}/react"; export { easeFn } from "${lib}/ease"; export { inner } from "${lib}/inside"; export { offsetOf } from "${lib}/play";`,
      "cjs",
    ),
  )(m, m.exports);
  const lb = m.exports;
  // plain objects where a page has its own, and a box for each value that goes as far as the value does
  const all = [],
    put = (scene) =>
      scene.motions.forEach((m) => {
        if (m.kind !== "tween" || !m.drawn) return;
        m.members.forEach((x, i) => {
          const a = lb.inner(m, i, 0),
            b = lb.inner(m, i, 1);
          a.forEach(([k, from], n) => {
            if (!from.startsWith('"'))
              all.push({
                m,
                i,
                path: `${m.drawn.each[i]}.${k}`,
                from,
                to: b[n][1],
              });
          });
        });
      });
  put({ motions: drawn.filter((m) => !m.loop) });
  const objects = (list) => {
    const roots = {};
    for (const { path, from } of list) {
      const parts = path.split("."),
        last = parts.pop();
      let o = roots;
      for (const p of parts) o = o[p] ??= {};
      o[last] ??= +from;
    }
    return roots;
  };
  const page = (list, code, kind) => {
    const roots = objects(list),
      names = Object.keys(roots).filter((n) => !/^(planet|card)$/.test(n));
    const world = `const world = ${JSON.stringify(roots)}; window.world = world;
const scene = { getObjectByName: () => world.planet }, app = { stage: { getChildByLabel: () => world.card } };
const { ${names.join(", ")} } = world;`,
      boxes = `const all = ${JSON.stringify(list.map(({ path, from, to }) => [path, +from, +to]))};
const put = () => { for (const [p, a, b] of all) document.querySelector('[data-id="' + p + '"]').style.transform = "translateX(" + ((p.split(".").reduce((o, k) => o[k], world) - a) / (b - a)) * 400 + "px)"; };`;
    const react =
      kind === "react" &&
      `const One = () => { ${[
        ...code.matchAll(/export function (use\w+)\(([^)]*)\)/g),
      ]
        .map(
          ([, f, args]) =>
            `${f}(${args
              .split(", ")
              .map((a) => `world.${a}`)
              .join(", ")});`,
        )
        .join(" ")} return null; };
createRoot(document.createElement("div")).render(<One />);`;
    return build(
      `${kind === "gsap" ? 'import { gsap } from "gsap"; import { CustomEase } from "gsap/CustomEase"; import { ScrollTrigger } from "gsap/ScrollTrigger";' : ""}
${react ? `import { createRoot } from "react-dom/client";\n${code}` : ""}
${world}
${boxes}
${react || `{\n${code}\n}`}
(function go() { put(); requestAnimationFrame(go); })();`,
    );
  };
  const html = `<!doctype html><body style="margin:0;height:3000px"><canvas id="deep"></canvas>`;
  for (const [kind, write] of [
    ["gsap", lb.toGsap],
    ["waapi", lb.toScript],
    ["react", lb.toReact],
  ]) {
    const list = [...new Map(all.map((a) => [a.path, a])).values()],
      s = await serve({
        "/": `${html}${list.map((l, k) => `<div data-id="${l.path}" style="position:absolute;top:${k * 24}px;width:20px;height:20px;background:#357"></div>`).join("")}<script src="/js"></script>`,
        "/js": page(
          list,
          write(
            drawn.filter((m) => !m.loop),
            top,
          ),
          kind,
        ),
      });
    const copy = await record(s.url, {
      intro: 3,
      layers: true,
      maxStops: 0,
      touch: [0, 0],
    });
    s.close();
    if (copy.errors.length) say(false, kind, copy.errors.join());
    let worst = [0, ""];
    for (const { m, i, path: p } of list) {
      const T = copy.tracks[`${copy.els.findIndex((e) => e.name === p)}|x`],
        ease = lb.easeFn(m.ease),
        start = m.start + lb.offsetOf(m, i);
      if (!T) {
        worst = [1, `${p} stands still`];
        break;
      }
      for (let f = 2; f < 2.6 * copy.hz; f++) {
        const want = [-2, -1, 0, 1, 2].map((d) =>
            ease(Math.min(1, Math.max(0, ((f + d) / copy.hz - start) / m.dur))),
          ),
          v = at(T, copy.scenes[0].f0 + f) / 400,
          off = Math.max(0, v - Math.max(...want), Math.min(...want) - v);
        if (off > worst[0])
          worst = [off, `${p} at ${(f / copy.hz).toFixed(2)} s`];
      }
    }
    say(
      worst[0] < 0.015,
      `${kind} code, ${(worst[0] * 100).toFixed(1)}% off at its worst`,
      worst[0] < 0.015 ? "" : worst[1],
    );
  }
  // and the one that follows the scroll, in a browser that nobody holds back
  const b = await chromium.launch();
  for (const [kind, write] of [
    ["gsap", lb.toGsap],
    ["waapi", lb.toScript],
    ["react", lb.toReact],
  ]) {
    const list = [{ path: "camera.position.z", from: 8, to: 3 }],
      s = await serve({
        "/": `${html}<div data-id="camera.position.z"></div><script src="/js"></script>`,
        "/js": page(list, write(slow.motions, slow), kind),
      }),
      p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(s.url);
    const got = [];
    for (const y of [0, 550, 800, 1500]) {
      await p.evaluate((y) => scrollTo(0, y), y);
      await p.waitForTimeout(250);
      got.push(await p.evaluate(() => +world.camera.position.z.toFixed(2)));
    }
    await p.close();
    s.close();
    say(
      !errors.length &&
        [8, 6.75, 5.5, 3].every((v, k) => near(v, got[k], 0.12)),
      `${kind} code on the scroll:`,
      got.join(", "),
      errors.join(),
    );
  }
  await b.close();
  console.log(bad ? `${bad} wrong` : "all right");
  process.exitCode = bad ? 1 : 0;
})();
