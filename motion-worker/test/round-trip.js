// Copies the code for the harder page, runs it on the same page without its own script, and records that. Both
// recordings have to say the same.
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  { at } = require("../engine/analyse"),
  esbuild = require("esbuild"),
  http = require("http"),
  fs = require("fs"),
  path = require("path");
const lib = path.join(__dirname, "../../src/lib/motion"),
  kind = process.argv[2] || "gsap";
const load = async (entry, format = "cjs") =>
  (
    await esbuild.build({
      stdin: { contents: entry, resolveDir: __dirname, loader: "ts" },
      bundle: true,
      write: false,
      format,
      logLevel: "error",
    })
  ).outputFiles[0].text;
const run = (text) => {
  const m = { exports: {} };
  new Function("module", "exports", "require", text)(m, m.exports, require);
  return m.exports;
};
const serve = (html, js) =>
  new Promise((done) => {
    const s = http
      .createServer((q, r) => {
        r.setHeader(
          "content-type",
          q.url === "/" ? "text/html" : "text/javascript",
        );
        r.end(q.url === "/" ? html : js);
      })
      .listen(0, () => done(s));
  });
const sheetOf = async (html, js, scroll) => {
  const s = await serve(html, js);
  const rec = await record(`http://localhost:${s.address().port}/`, {
    intro: 3.5,
    layers: true,
    maxStops: scroll ? 4 : 0,
    maxLayers: 40,
  });
  s.close();
  if (rec.errors.length) console.log("errors on the page:", rec.errors);
  return [await toSheet(rec, async (n) => n), rec];
};
(async () => {
  const html = fs.readFileSync(path.join(__dirname, "hard.html"), "utf8"),
    { toGsap, toStyles, own } = run(
      await load(
        `export { toGsap } from "${lib}/code"; export { toStyles, own } from "${lib}/styles";`,
      ),
    );
  const css = kind === "css",
    [first, a] = await sheetOf(
      html,
      fs.readFileSync(path.join(__dirname, "hard.bundle.js"), "utf8"),
      true,
    );
  const scenes = first.scenes.filter(
    // CSS can't wait for something to scroll into view, or hold the page still
    (s) =>
      !css || !s.motions.some((m) => (s.by === "scroll" ? m.on.pin : m.on)),
  );
  const code = scenes
    .map((s) =>
      css ? toStyles(s.motions, s) : `{\n${toGsap(s.motions, s)}\n}`,
    )
    .join("\n");
  if (process.argv[3]) fs.writeFileSync(process.argv[3], code);
  // elements are counted, so the one that leaves the page and the one that comes later have to be in the copy as well
  const guest = `document.querySelector("#top").appendChild(document.createElement("u"));
    const late = document.body.appendChild(document.createElement("i"));
    late.id = "late";
    late.style.cssText = "position:absolute;left:0;top:0;width:40px;height:40px";`;
  // this one is hidden by the page's own CSS, which somebody copying the code wouldn't have
  const bare = html.replace(/\[data-id="seen"\][^{]*\{[^}]*\}/g, "");
  let b;
  if (css) {
    const place = scenes
      .flatMap((s) => s.motions)
      .flatMap((m) => {
        const inPage = [...m.members].sort((a, b) => a.layer - b.layer);
        const set = (name, list) =>
          `document.querySelectorAll(${JSON.stringify(m.selector)}).forEach((e, i) => e.style.setProperty("${name}", ${JSON.stringify(list)}[i]));`;
        return [
          ...(m.step
            ? [
                set(
                  "--i",
                  inPage.map((x, i) => x.k ?? i),
                ),
              ]
            : []),
          ...Object.keys(m.members[0].props).flatMap((k) =>
            [0, 1].flatMap((side) => {
              const list = own(m, k, side);
              return list ? [set(`--${k}-${side ? "to" : "from"}`, list)] : [];
            }),
          ),
        ];
      });
    [, b] = await sheetOf(
      bare.replace("</style>", `${code}</style>`),
      // GSAP wraps what it pins in one more element
      await load(
        `document.body.appendChild(document.createElement("u"));\n${guest}\n${place.join("\n")}`,
        "iife",
      ),
      true,
    );
  } else
    [, b] = await sheetOf(
      bare,
      await load(
        `import { gsap } from "gsap"; import { ScrollTrigger } from "gsap/ScrollTrigger"; import { CustomEase } from "gsap/CustomEase";\n${guest}\n${code}`,
        "iife",
      ),
      true,
    );
  let bad = 0,
    n = 0;
  // the biggest difference at any moment, in the property's own unit
  const apart = (A, B, k, f0, g0, count, still) => {
    let most = 0;
    for (let f = 0; f <= count; f++) {
      const x = at(A[k], f0 + f),
        y = B[k] ? at(B[k], g0 + f) : still;
      if (y === undefined) return Infinity;
      // a jump may come a frame earlier or later
      const beside = B[k] ? [at(B[k], g0 + f - 1), at(B[k], g0 + f + 1)] : [];
      const all = [y, ...beside];
      // in between two of those is as good as on one
      if (x >= Math.min(...all) && x <= Math.max(...all)) continue;
      most = Math.max(most, Math.min(...all.map((q) => Math.abs(x - q))));
    }
    return most;
  };
  const small = (p) =>
    /^(opacity|scale)/.test(p)
      ? 0.01
      : /^(background|color)/.test(p)
        ? 2.5
        : 1.2;
  for (const s of scenes) {
    const i = first.scenes.indexOf(s),
      from = a.scenes.filter((x) => x.layers.length)[i] ?? a.scenes[i];
    for (const m of s.motions) {
      n++;
      const wrong = [];
      for (const x of m.members)
        for (const p of Object.keys(x.props)) {
          const keys = [p, ...[...Array(24)].map((_, q) => `${p}:${q}`)].map(
            (q) => `${x.layer}|${q}`,
          );
          for (const k of keys) {
            let d;
            if (s.by) {
              if (!a.swept.tracks[k]) continue;
              d = apart(
                a.swept.tracks,
                b.swept.tracks,
                k,
                0,
                0,
                a.swept.frames - 1,
              );
            } else {
              if (!a.tracks[k]) continue;
              // from the moment it started, wherever that was in the recording
              const begun = (r) =>
                  (r.tracks[k]?.find((q) => q[0] > (i ? from.f0 : -1)) ?? [
                    0,
                  ])[0],
                // the original can't be compared with before it was there
                born = a.tracks[k][0][0],
                f0 = i ? begun(a) : born,
                g0 = i ? (b.tracks[k] ? begun(b) : 0) : born;
              d = apart(
                a.tracks,
                b.tracks,
                k,
                f0,
                g0,
                i ? Math.round(m.dur * a.hz) : from.f1 - born,
              );
            }
            // an easing written for CSS may be half a percent off
            const far = Math.abs(x.props[p][1] - x.props[p][0]) || 0;
            if (d > Math.max(small(p), css ? far * 0.0065 : 0))
              wrong.push(
                `${x.layer}|${k.split("|")[1]} off by ${d.toFixed(2)}`,
              );
          }
        }
      if (wrong.length) bad++;
      console.log(
        wrong.length ? "WRONG" : "ok   ",
        m.selector,
        wrong.slice(0, 4).join(", "),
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
