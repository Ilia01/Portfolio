// node scripts/sample.js <url to open> <public url> <slug>   writes a built-in recording into ../public/motion/<slug>
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  fs = require("fs"),
  path = require("path");
(async () => {
  const [open, shown, slug] = process.argv.slice(2);
  const dir = path.join(__dirname, "../../public/motion", slug);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const rec = await record(open, { intro: 3.5, layers: true, maxStops: 6 });
  const s = await toSheet(rec, (n, b) => {
    fs.writeFileSync(path.join(dir, n), b);
    return `/motion/${slug}/${n}`;
  });
  s.url = shown;
  fs.writeFileSync(path.join(dir, "sheet.json"), JSON.stringify(s));
  console.log(slug, rec.ms + "ms", rec.errors);
  for (const c of s.scenes)
    console.log(
      ` y${c.y} ${c.length}s layers ${c.layers.length}\n` +
        c.motions
          .map(
            (m) =>
              `   ${m.name} | ${m.kind}${m.loop ? " loop" : ""} +${m.start} ${m.dur}s ${m.ease ? m.ease.n || m.ease.t : ""} x${m.members.length}${m.step ? " step " + m.step : ""} [${Object.keys(m.members[0].props)}]  ${m.selector}`,
          )
          .join("\n"),
    );
})();
