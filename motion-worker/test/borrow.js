// Takes moves from the two built-in recordings, puts them on other elements with the code the site gives for that, and
// records it. They have to do what the picture on the site shows. Takes the kind of code: node test/borrow.js css
const { record } = require("../engine/record"),
  { at } = require("../engine/analyse"),
  { build, run, mount } = require("./code"),
  http = require("http"),
  path = require("path");
const lib = path.join(__dirname, "../../src/lib/motion"),
  [kind = "gsap", only] = process.argv.slice(2),
  which = ["gsap", "css", "react", "waapi"].indexOf(kind),
  N = 3,
  size = { w: 70, h: 40 };
const { borrow, borrowedCode, together, fits, tracksFor, valuesAt } = run(
  build(
    `export * from "${lib}/borrow"; export { tracksFor, valuesAt } from "${lib}/play";`,
    "cjs",
  ),
);
/** Different enough to be worth it: one of each kind of thing that moves, with each kind of easing. */
const picked = () => {
  const out = new Map();
  for (const name of ["shoti", "portfolio"])
    for (const s of require(`../../public/motion/${name}/sheet.json`).scenes)
      for (const m of s.motions) {
        if (s.by === "scroll" || !fits(m) || m.start > 6) continue;
        const all = together(m, s),
          key = `${Object.keys(m.members[0].props)} ${m.ease?.n ?? m.ease?.t} ${!!m.loop} ${all.length > 1}`;
        if (!out.has(key) && all.length < 5) out.set(key, [all, s]);
      }
  return [...out.values()];
};
(async () => {
  const ways = ["left", "below", undefined, undefined],
    tries = picked()
      .map(([all, s], i) => {
        const wish = {
          selector: `.m${i}`,
          when: i % 3 === 2 ? "seen" : "load",
          way: ways[i % 4],
          ...(i % 5 === 4 && { travel: 60, gap: 0.12 }),
        };
        return borrow(all, all, s, Array(N).fill(size), wish);
      })
      .filter((b) => b.to - b.from < 3.4)
      .slice(0, 24)
      .filter((b) => !only || b.selector === only);
  const codes = tries.map((b) => borrowedCode(b)[which]);
  if (only) console.log(codes[0]);
  const html = `<!doctype html><meta charset="utf8"><style>
body{margin:0;height:900px;overflow:hidden}
[data-id]{position:absolute;display:block;width:${size.w}px;height:${size.h}px;background:#246}
${kind === "css" ? codes.join("\n") : ""}</style><body>
${tries
  .map((b, r) =>
    [...Array(N)]
      .map(
        (_, k) =>
          `<div class="${b.selector.slice(1)}" data-id="${b.selector.slice(1)}-${k}" style="--i:${k};left:${40 + (r % 4) * 340 + k * 90}px;top:${60 + (r >> 2) * 110}px"></div>`,
      )
      .join(""),
  )
  .join("\n")}</body>`;
  const js =
    kind === "react"
      ? codes.map((c) => `{${build(mount(c))}}`).join("\n")
      : build(
          {
            css: (kind === "css" ? tries : [])
              .filter((b) => b.when === "seen")
              .map(
                (b, i) =>
                  // the last lines of the code are a comment with the script it needs
                  codes[tries.indexOf(b)].match(/them:\n([\s\S]*)\n\*\//)[1],
              )
              .join("\n"),
            gsap: `import { gsap } from "gsap"; import { CustomEase } from "gsap/CustomEase"; import { ScrollTrigger } from "gsap/ScrollTrigger";\n${codes.map((c) => `{\n${c}\n}`).join("\n")}`,
            waapi: codes.map((c) => `{\n${c}\n}`).join("\n"),
          }[kind],
        );
  const server = http.createServer((q, r) => {
    const script = q.url === "/js";
    r.setHeader("content-type", script ? "text/javascript" : "text/html");
    r.end(script ? js : `${html}<script src="/js"></script>`);
  });
  await new Promise((done) => server.listen(0, done));
  const rec = await record(`http://localhost:${server.address().port}/`, {
    intro: 3.6,
    maxStops: 0,
    touch: [0, 0],
  });
  server.close();
  if (rec.errors.length) console.log("errors on the page:", rec.errors);
  const f0 = rec.scenes[0].f0;
  let bad = rec.errors.length;
  for (const b of tries) {
    const tracks = tracksFor(b.scene, {}),
      wrong = [];
    for (const l of b.scene.layers) {
      const i = rec.els.findIndex(
        (e) => e.name === `${b.selector.slice(1)}-${l.id}`,
      );
      for (const p of Object.keys(l.end)) {
        if (p === "clip") continue;
        const T = rec.tracks[`${i}|${p}`],
          want = [];
        for (let f = 0; f < (b.scene.length + 0.1) * rec.hz; f++)
          want.push(valuesAt(l, tracks, f / rec.hz)[p]);
        const range = Math.max(...want) - Math.min(...want);
        if (range < 0.01) continue;
        if (!T) {
          wrong.push(`${p} stands still`);
          continue;
        }
        // when it's seen, or drawn by React, is a matter of a few frames, but it's the same few all along
        let least = Infinity;
        for (let d = -2; d <= 14 && least > 0.015; d++) {
          let most = 0;
          for (let f = 0; f < want.length; f++) {
            const v = want[f],
              near = [-1, 0, 1].map((k) => at(T, f0 + f + d + k));
            if (v >= Math.min(...near) && v <= Math.max(...near)) continue;
            // one that ends at once, or a round that begins again
            if (Math.abs(v - (want[f - 1] ?? v)) > range * 0.4) continue;
            most = Math.max(
              most,
              Math.min(...near.map((q) => Math.abs(q - v))),
            );
          }
          least = Math.min(least, most / range);
        }
        // a twentieth of a pixel is what rounding the numbers costs
        if (least > (/^[xy]$/.test(p) ? Math.max(0.015, 0.05 / range) : 0.015))
          wrong.push(`${p} off by ${(least * 100).toFixed(1)}%`);
      }
    }
    if (wrong.length) bad++;
    console.log(
      wrong.length ? "WRONG" : "ok   ",
      b.selector,
      b.scene.motions.map((m) => m.name)[0],
      `${b.scene.motions.length} moves, ${b.when}, ${b.travel?.way ?? "in place"}`,
      [...new Set(wrong)].join(", "),
    );
  }
  console.log(
    bad
      ? `${bad} of ${tries.length} wrong`
      : `all ${tries.length} do the same somewhere else with the ${kind} code`,
  );
  process.exitCode = bad ? 1 : 0;
})();
