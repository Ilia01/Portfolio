// Records the harder page as a visitor's link would be, and compares the sheet with what test/hard.js says.
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  http = require("http"),
  fs = require("fs"),
  path = require("path");
const near = (a, b, by) => Math.abs(a - b) <= by;
const id = (n) => `[data-id="${n}"]`;
const on = (trigger, start, end, scrub) => ({ trigger, start, end, scrub });
// selector: start, length, easing, from and to, then the rest
const truth = {
  [id("fade")]: [
    0.2,
    1.2,
    "elastic 1 0.5",
    { y: [60, 0], opacity: [0, 1], rotate: [-12, 0] },
  ],
  [id("grow")]: [0.3, 0.8, "back.out", { scaleX: [0, 1], rotate: [90, 0] }],
  [id("yoyo")]: [
    0.1,
    0.5,
    "sine.inOut",
    { y: [0, -40] },
    { loop: { period: 1, yoyo: true } },
  ],
  [id("spin")]: [
    0,
    1.6,
    "none",
    { rotate: [0, 360] },
    { loop: { period: 1.6 } },
  ],
  [id("beat")]: [
    0,
    0.3,
    "power2.out",
    { scaleX: [1, 1.3] },
    { loop: { period: 0.7, wait: 0.4 } },
  ],
  [id("blur")]: [0.25, 0.9, "power2.out", { blur: [20, 0], opacity: [0, 1] }],
  [id("clip")]: [
    0.2,
    1.1,
    "power3.inOut",
    {
      clip: [
        [0, 100, 0, 0],
        [0, 0, 0, 0],
      ],
    },
  ],
  [id("poly")]: [
    0.4,
    1,
    "power4.inOut",
    {
      clip: [
        [0, 100, 100, 100, 100, 100, 0, 100],
        [0, 0, 100, 0, 100, 100, 0, 100],
      ],
    },
  ],
  [id("colour")]: [
    0.3,
    0.7,
    "power1.inOut",
    { background: ["#334455", "#d02020"] },
  ],
  [id("skew")]: [0.15, 1, "power4.out", { y: [120, 0], skewY: [10, 0] }],
  [id("flip")]: [0.3, 1, "power2.out", { rotateX: [-90, 0] }],
  [id("turn")]: [0.2, 1, "power1.inOut", { rotateX: [0, 360] }],
  [id("steps")]: [0.2, 1, "steps 8", { x: [0, 200] }],
  "#late": [0.486, 0.6, "bezier 0.16 1 0.3 1", { y: [24, 0], opacity: [0, 1] }],
  [id("wide")]: [0.3, 0.8, "power2.inOut", { width: [60, 300] }],
  [id("odd")]: [0.2, 1.2, "path", { x: [0, 240] }],
  ".mid": [
    0.2,
    0.6,
    "power2.out",
    { y: [50, 0] },
    { n: 7, step: 0.14, from: "center" },
  ],
  ".back": [
    0.2,
    0.6,
    "power2.out",
    { y: [50, 0] },
    { n: 5, step: 0.05, from: "end" },
  ],
  ".far": [0.3, 0.7, "power3.out", { x: [40, 0] }, { n: 4, step: 0.1 }],
  ".item": [
    0,
    0.6,
    "power2.out",
    { y: [60, 0], opacity: [0, 1] },
    { n: 5, step: 0.1, on: on("#sec2", "top 70%") },
  ],
  ".card": [
    0,
    0.5,
    "power2.out",
    { x: [-90, 0] },
    { n: 4, on: { each: true, start: "top 90%" } },
  ],
  [id("reveal")]: [
    0,
    0.8,
    "power3.out",
    { y: [80, 0], opacity: [0, 1] },
    { on: on(id("reveal"), "top 80%") },
  ],
  [id("seen")]: [
    0,
    0.6,
    "bezier 0.25 0.1 0.25 1",
    { y: [40, 0], opacity: [0, 1] },
  ],
  [id("par")]: [
    null,
    4,
    "none",
    { y: [0, -160] },
    { on: on("#sec1", "top bottom", "bottom top", true) },
  ],
  [id("scrub")]: [
    null,
    1.2,
    "none",
    { x: [-300, 0], opacity: [0, 1] },
    { on: on("#sec1", "top 80%", "top 20%", true) },
  ],
  [id("lag")]: [
    null,
    4,
    "none",
    { rotate: [0, 180] },
    { on: on("#sec1", "top bottom", "bottom top", 1) },
  ],
  [id("track")]: [
    null,
    1200 / 450,
    "none",
    { x: [0, -1200] },
    { on: { ...on("#sec3", "top top", "+=1200", true), pin: true } },
  ],
};
const say = (e) =>
  !e
    ? ""
    : e.t === "named"
      ? e.n
      : [
          e.t,
          ...(e.t === "elastic"
            ? [e.a, e.p]
            : e.t === "steps"
              ? [e.n]
              : e.t === "bezier"
                ? e.p
                : []),
        ].join(" ");
(async () => {
  const s = http
    .createServer((q, r) => {
      const f = path.join(
        __dirname,
        q.url === "/" ? "hard.html" : path.basename(q.url),
      );
      if (!fs.existsSync(f)) return r.writeHead(404).end();
      r.setHeader(
        "content-type",
        f.endsWith("js") ? "text/javascript" : "text/html",
      );
      r.end(fs.readFileSync(f));
    })
    .listen(0);
  const rec = await record(`http://localhost:${s.address().port}/`, {
    intro: 3.5,
    layers: true,
    maxStops: 4,
    maxLayers: 40,
  });
  s.close();
  const t = Date.now(),
    sheet = await toSheet(rec, async (n) => n);
  console.log(`recorded in ${rec.ms} ms, worked out in ${Date.now() - t} ms`);
  // GSAP's `each` of 0.07 from the center puts 0.14 between one pair and the next
  const all = sheet.scenes.flatMap((c) => c.motions);
  let bad = 0;
  for (const [sel, [start, dur, ease, props, more = {}]] of Object.entries(
    truth,
  )) {
    const found = all.filter(
        (m) =>
          m.selector === sel &&
          Object.keys(props).every((p) => p in m.members[0].props),
      ),
      m = found[0],
      wrong = [];
    if (!m) wrong.push("missing");
    else {
      if (found.length > 1) wrong.push(`${found.length} of them`);
      if (start !== null && !near(m.start, start, 0.02))
        wrong.push(`starts at ${m.start}`);
      if (!near(m.dur, dur, 0.02)) wrong.push(`lasts ${m.dur}`);
      if (say(m.ease) !== ease && !(ease === "path" && m.ease.t === "path"))
        wrong.push(say(m.ease));
      for (const [p, v] of Object.entries(props)) {
        const got = m.members[0].props[p];
        if (
          !v.every((x, k) =>
            typeof x === "string"
              ? x === got[k]
              : [x].flat().every((y, j) => near([got[k]].flat()[j], y, 0.02)),
          )
        )
          wrong.push(`${p} ${JSON.stringify(got)}`);
      }
      if (m.members.length !== (more.n ?? 1))
        wrong.push(`${m.members.length} members`);
      if (more.step && !near(m.step, more.step, 0.01))
        wrong.push(`step ${m.step}`);
      if (more.from !== m.from) wrong.push(`from ${m.from}`);
      for (const k of ["loop", "on"])
        for (const [q, v] of Object.entries(more[k] || {}))
          if (
            v !== undefined &&
            !(typeof v === "number"
              ? near(m[k]?.[q], v, 0.02)
              : m[k]?.[q] === v)
          )
            wrong.push(`${k}.${q} ${m[k]?.[q]}`);
      if (!m.loop && !(m.off <= 1.5)) wrong.push(`${m.off} px off`);
    }
    if (wrong.length) bad++;
    console.log(wrong.length ? "WRONG" : "ok   ", sel, wrong.join(", "));
  }
  const deep = sheet.scenes[0].layers.map((l) => l.deep).filter(Boolean);
  if (String(deep) !== "600") {
    bad++;
    console.log("WRONG perspective", deep);
  }
  const extra = all.filter((m) => !(m.selector in truth));
  if (extra.length) {
    bad++;
    console.log("not on the page:", extra.map((m) => m.selector).join(", "));
  }
  console.log(bad ? `${bad} wrong` : `all ${Object.keys(truth).length} right`);
  process.exitCode = bad ? 1 : 0;
})();
