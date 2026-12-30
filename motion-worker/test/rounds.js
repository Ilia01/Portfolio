// Moves that hang together: loops with uneven halves, loops shorter than a frame fits into, and a landing that squashes
// one after the other. Compares what comes out with what the page was told to do.
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  http = require("http"),
  fs = require("fs"),
  path = require("path");
const gsap = fs.readFileSync(
  path.join(__dirname, "../../node_modules/gsap/dist/gsap.min.js"),
);
const halves = [
    [0.29, 0.29],
    [0.21, 0.37],
    [0.2, 0.44],
  ],
  flames = [0.2, 0.23, 0.26, 0.29, 0.32];
const page = `<!doctype html><style>
div{position:absolute;width:90px;height:90px;background:#246;transform-origin:50% 100%}</style>
${halves.map((_, i) => `<div class="half${i}" style="left:${60 + i * 150}px;top:80px"></div>`).join("")}
${flames.map((_, i) => `<div class="flame${i}" style="left:${60 + i * 150}px;top:260px"></div>`).join("")}
${[0, 1, 2, 3].map((i) => `<div class="land" style="left:${60 + i * 150}px;top:700px"></div>`).join("")}
<script src="/gsap"></script><script>
${JSON.stringify(halves)}.forEach(([a, b], i) =>
  gsap.timeline({ repeat: -1 })
    .to(".half" + i, { scaleX: 0.94, duration: a, ease: "power1.inOut" })
    .to(".half" + i, { scaleX: 1, duration: b, ease: "power2.out" }));
${JSON.stringify(flames)}.forEach((duration, i) =>
  gsap.to(".flame" + i, { scaleY: 1.16, scaleX: 0.93, duration, ease: "sine.inOut", repeat: -1, yoyo: true }));
gsap.timeline()
  .from(".land", { y: -600, duration: 0.25, ease: "power2.in", stagger: 0.2 }, 0)
  .to(".land", { scaleX: 1.1, scaleY: 0.8, duration: 0.1, ease: "none", stagger: 0.2 }, 0.25)
  .to(".land", { scaleX: 1, scaleY: 1, duration: 0.5, ease: "elastic.out(1,0.4)", stagger: 0.2 }, 0.35);
</script>`;
(async () => {
  const server = http.createServer((q, r) => {
    const js = q.url === "/gsap";
    r.setHeader("content-type", js ? "text/javascript" : "text/html");
    r.end(js ? gsap : page);
  });
  await new Promise((done) => server.listen(0, done));
  const rec = await record(`http://localhost:${server.address().port}/`, {
    intro: 4,
    layers: true,
    maxStops: 0,
    touch: [0, 0],
  });
  server.close();
  const { motions } = (await toSheet(rec, async (n) => n)).scenes[0];
  const near = (a, b, by) => Math.abs(a - b) <= by;
  const said = (m) =>
    `${m.start} ${m.dur} ${m.ease?.n ?? m.ease?.t ?? m.kind} ${JSON.stringify(m.members[0].props)} ${JSON.stringify(m.loop ?? "")}`;
  let bad = 0;
  const check = (what, ok, all) => {
    if (!ok) bad++;
    console.log(ok ? "ok   " : "WRONG", what, ok ? "" : all.map(said));
  };
  const of = (sel) => motions.filter((m) => m.selector.includes(sel));
  halves.forEach(([a, b], i) => {
    const all = of(`half${i}`),
      [m, w] = all;
    check(
      `${a} s in, ${b} s out`,
      all.length === 2 &&
        near(m.start, 0, 0.01) &&
        near(m.dur, a, 0.012) &&
        near(w.start, a, 0.012) &&
        near(w.dur, b, 0.012) &&
        m.ease.n === "power1.inOut" &&
        w.ease.n === "power2.out" &&
        near(m.loop.period, a + b, 0.004),
      all,
    );
  });
  flames.forEach((d, i) => {
    const all = of(`flame${i}`),
      [m] = all;
    check(
      `back and forth in ${d} s`,
      all.length === 1 &&
        m.loop?.yoyo &&
        near(m.dur, d, 0.006) &&
        near(m.loop.period, d * 2, 0.006) &&
        m.ease.n === "sine.inOut" &&
        "scaleX" in m.members[0].props &&
        "scaleY" in m.members[0].props,
      all,
    );
  });
  const land = of("land"),
    back = land.at(-1);
  check(
    "falls, squashes and gets up again, one after the other",
    land.length === 3 &&
      land.every((m) => m.members.length === 4 && near(m.step, 0.2, 0.01)) &&
      !land.some((m) => m.loop) &&
      "scaleX" in back.members[0].props &&
      "scaleY" in back.members[0].props &&
      near(back.start, 0.35, 0.02),
    land,
  );
  console.log(bad ? `${bad} wrong` : "all right");
  process.exitCode = bad ? 1 : 0;
})();
