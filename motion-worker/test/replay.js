// The preview works out where everything is from the movements. This holds that against what was measured.
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  { at } = require("../engine/analyse"),
  esbuild = require("esbuild"),
  http = require("http"),
  fs = require("fs"),
  path = require("path");
(async () => {
  const built = await esbuild.build({
      stdin: {
        contents: 'export * from "../../src/lib/motion/play";',
        resolveDir: __dirname,
      },
      bundle: true,
      write: false,
      format: "cjs",
    }),
    m = { exports: {} };
  new Function("module", "exports", built.outputFiles[0].text)(m, m.exports);
  const { tracksFor, valuesAt } = m.exports;
  let url = process.argv[2],
    s;
  if (!url) {
    s = http.createServer((q, r) => {
      const f = q.url === "/" ? "hard.html" : "hard.bundle.js";
      r.setHeader(
        "content-type",
        q.url === "/" ? "text/html" : "text/javascript",
      );
      r.end(fs.readFileSync(path.join(__dirname, f)));
    });
    await new Promise((r) => s.listen(0, r));
    url = `http://localhost:${s.address().port}/`;
  }
  const rec = await record(url, {
    intro: 3.5,
    layers: true,
    maxStops: 4,
    maxLayers: 40,
  });
  s?.close();
  const sheet = await toSheet(rec, async (n) => n);
  const LATE = 0.025;
  let bad = 0,
    n = 0,
    worst = 0;
  for (const c of sheet.scenes) {
    const scroll = c.by === "scroll",
      src = scroll ? rec.swept : rec,
      tracks = tracksFor(c, {}),
      sc = rec.scenes.find(
        (x) =>
          (x.by === "scroll") === scroll &&
          Math.round(x.y) === c.y &&
          (x.wheel ?? 0) === (c.wheel ?? 0) &&
          (!scroll || Math.abs(x.f0 - c.from / rec.swept.step) < 1),
      );
    for (const m of c.motions) {
      if (m.kind !== "tween") continue;
      for (const x of m.members)
        for (const p of Object.keys(x.props)) {
          const l = c.layers.find((q) => q.id === x.layer),
            T = src.tracks[`${x.layer}|${p}`];
          if (!l || !T || !(p in l.end) || typeof l.end[p] !== "number")
            continue;
          const starts = m.start + x.at,
            ends = Math.min(starts + m.dur, c.length),
            // in between two samples, and not before the first
            was = (t) => {
              const f = t * src.hz,
                a = Math.floor(f);
              return f < T[0][0]
                ? null
                : at(T, a) + (at(T, a + 1) - at(T, a)) * (f - a);
            },
            off = (shift) => {
              let far = 0;
              for (let k = 0; k <= 24; k++) {
                const t = starts + ((ends - starts) * k) / 24,
                  a = was(t + shift);
                if (a === null || (t + shift) * src.hz > sc.f1) continue;
                let v = valuesAt(l, tracks, t)[p];
                // an elastic fade goes past 1, on the screen it can't
                if (p === "opacity") v = Math.min(1, Math.max(0, v));
                let d = Math.abs(a - v);
                if (/^rotate/.test(p)) d = Math.min(d % 360, 360 - (d % 360));
                far = Math.max(far, d);
              }
              return far;
            };
          // At the top and along the scroll both run on the same clock. Further down everything counts from what set it
          // off, so that moment is looked for first.
          const shifts = [];
          if (c.y && !scroll)
            for (let f = sc.f0; f < sc.f1; f++)
              shifts.push(f / src.hz - starts);
          else
            for (let d = -LATE; d <= LATE + 1e-6; d += LATE / 3)
              shifts.push(sc.f0 / src.hz + (scroll ? 0 : d));
          const near = shifts.reduce((a, b) => (off(b) < off(a) ? b : a)),
            fine = scroll ? [near] : [];
          if (!scroll)
            for (let d = -0.008; d <= 0.008; d += 0.001) fine.push(near + d);
          const best = Math.min(...fine.map(off)),
            size =
              Math.max(...T.map((q) => q[1])) - Math.min(...T.map((q) => q[1]));
          n++;
          worst = Math.max(worst, best / (size || 1));
          if (
            best >
            Math.max(/^(scale|opacity)/.test(p) ? 0.01 : 0.5, size * 0.03)
          ) {
            bad++;
            console.log(
              "WRONG",
              c.by ?? "time",
              c.y,
              rec.els[l.id].name,
              p,
              `+${starts.toFixed(2)}`,
              m.ease?.n || m.ease?.t,
              `${best.toFixed(2)} of ${size.toFixed(2)}`,
            );
          }
        }
    }
  }
  console.log(
    bad
      ? `${bad} of ${n} play back wrong`
      : `all ${n} play back as measured, at most ${(worst * 100).toFixed(1)}% off`,
  );
  process.exitCode = bad ? 1 : 0;
})();
