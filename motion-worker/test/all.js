// Runs every test, four at a time, and says at the end which ones went wrong.
const { spawn } = require("child_process"),
  path = require("path");
const jobs = [
  ["score"],
  ["hard-score"],
  ["rounds"],
  ["replay"],
  ["round-trip", "gsap"],
  ["round-trip", "css"],
  ["spots-score", "spots.html", "turns", "looks"],
  ["spots-score", "hands", "groups", "smooth"],
  ...["gsap", "css", "waapi", "react"].flatMap((kind) =>
    ["turns", "looks", "hands", "spots"].map((page) => ["copy", kind, page]),
  ),
  ...["gsap", "css", "waapi", "react"].map((kind) => ["borrow", kind]),
  ["canvas-score"],
  ["doors"],
  ["guard"],
  ["ease"],
  ["acting"],
].filter((j) => !process.argv[2] || j.join(" ").match(process.argv[2]));
const bad = [];
let next = 0;
const work = async () => {
  while (next < jobs.length) {
    const [file, ...args] = jobs[next++],
      name = [file, ...args].join(" "),
      began = Date.now();
    let said = "";
    const code = await new Promise((done) => {
      const p = spawn("node", [path.join(__dirname, `${file}.js`), ...args]);
      for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (said += d));
      p.on("close", done);
    });
    const last = said.trim().split("\n").at(-1);
    console.log(
      `${code ? "WRONG" : "ok   "} ${name}, ${Math.round((Date.now() - began) / 1000)} s: ${last}`,
    );
    if (code) bad.push([name, said]);
  }
};
Promise.all([work(), work(), work(), work()]).then(() => {
  for (const [name, said] of bad) console.log(`\n${name}\n${said}`);
  process.exitCode = bad.length ? 1 : 0;
});
