// Records two pages where every movement has a known answer: springs, shadow roots, hovers and clicks on one, and on
// the other everything a recorder that only looks at boxes gets wrong.
const { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet"),
  esbuild = require("esbuild"),
  http = require("http"),
  fs = require("fs"),
  path = require("path");
const at = (f) => path.join(__dirname, f);
const S = (k, c, v) => ({ k, c, v }),
  B = (...p) => ({ p }),
  EASE = B(0.42, 0, 0.58, 1);
// selector, start, duration, easing, what changes from where to where
const WANT = {
  "spots.html": [
    ["time", "s-under", 0.2, null, S(300, 20), { x: [0, 200] }],
    // mass can't be seen: 100 and 12 on a mass of 2 is 50 and 6 on a mass of 1
    ["time", "s-mass", 0.2, null, S(50, 6), { x: [0, 200] }],
    ["time", "s-over", 0.2, null, S(100, 40), { x: [0, 200] }],
    ["time", "s-crit", 0.2, null, S(170, 26), { x: [0, 200] }],
    ["time", "s-vel", 0.2, null, S(200, 18, 900), { x: [0, 200] }],
    ["time", "s-time", 0.2, 0.8, null, { x: [0, 200] }],
    ["time", "css", 0.3, 0.8, B(0.7, 0, 0.2, 1), { x: [0, 180] }],
    ["time", "x-open", 0.3, 0.8, B(0.7, 0, 0.2, 1), { x: [0, 150] }],
    ["time", "x-closed", 0.3, 0.8, B(0.7, 0, 0.2, 1), { x: [0, 120] }],
    // the f in an iframe of this page, and one from another address
    ["time", ".fr", 0.3, 0.9, EASE, { x: [0, 140] }],
    ["time", ".fr2", 0.3, 0.9, B(0, 0, 0.58, 1), { x: [0, 130] }],
    ["time", "#gl", 0.3, 1, "power2.out", { "gl.x": [-0.7, 0.7] }],
    ["time", "#c2d", 0.3, 1, "power2.out", { "gl.x": [30, 250] }],
    ["scroll", ".progress", null, null, "none", { scaleX: [0, 1] }],
    ["scroll", ".view", null, null, "none", { y: [100, 0], opacity: [0, 1] }],
    [
      "hover",
      ".hov",
      0,
      0.4,
      B(0.2, 0.8, 0.2, 1),
      { y: [0, -14], scaleX: [1, 1.05] },
    ],
    ["hover", ".card span", 0, 0.6, B(0, 0, 0.58, 1), { x: [0, 70] }],
    ["click", ".panel", 0, 0.5, EASE, { height: [0, 120] }],
    ["click", ".modal", 0, 0.5, B(0.16, 1, 0.3, 1), { y: [60, 0] }],
  ],
  turns: [
    [
      "time",
      "spin",
      0.3,
      1.2,
      "power2.inOut",
      { x: [0, 200], rotate: [0, 540] },
    ],
    ["time", "tumble", 0.3, 1.2, "none", { rotateY: [-120, 240] }],
    ["time", "edge", 0.3, 1, "sine.inOut", { x: [0, 90], rotateY: [0, 180] }],
    ["time", "apart3", 0.3, 1, B(0, 0, 0.58, 1), { x: [0, 150] }],
    ["time", "apart3", 0.3, 0.7, "none", { rotate: [0, 270] }],
    ["time", "apart3", 0.3, 0.5, B(0.42, 0, 1, 1), { scaleX: [1, 1.5] }],
    ["time", "mixed", 0.3, 0.8, EASE, { x: [0, 120] }],
    ["time", "mirror", 0.3, 0.8, "power1.inOut", { scaleX: [1, -1] }],
    ["time", "over", 0.3, 0.9, EASE, { rotateY: [0, 180] }],
    ["time", ".corner", 0.3, 0.8, "power2.out", { rotate: [0, 45] }, "0% 100%"],
    ["time", "middle", 0.3, 0.8, "power3.out", { rotate: [0, 45] }, ""],
    ["time", "sole", 0.3, 0.8, "power2.in", { rotate: [0, 90] }, "100% 0%"],
    ["time", "hand", 0.3, 0.8, "power2.out", { rotate: [0, 90] }, "50 30"],
  ],
  looks: [
    [
      "time",
      ".masked",
      0.3,
      0.8,
      EASE,
      { "css.mask-size": ["0% 100%", "100% 100%"] },
    ],
    [
      "time",
      ".glass",
      0.3,
      0.8,
      EASE,
      { "css.backdrop-filter": ["blur(0px)", "blur(12px)"] },
    ],
    ["time", ".paint", 0.3, 0.8, EASE, { "css.--part": ["0%", "100%"] }],
    [
      "time",
      ".wipe",
      0.3,
      0.8,
      EASE,
      { "css.background-size": ["0% 100%", "100% 100%"] },
    ],
    [
      "time",
      "shadow",
      0.3,
      0.8,
      EASE,
      {
        "css.box-shadow": [
          "rgba(0, 0, 0, 0) 0px 0px 0px 0px",
          "rgba(0, 0, 0, 0.5) 0px 20px 40px 0px",
        ],
      },
    ],
    [
      "time",
      "clip",
      0.3,
      0.8,
      EASE,
      {
        clip: [
          [0, 0, 100, 0],
          [0, 0, 0, 0],
        ],
      },
    ],
    [
      "time",
      "morph",
      0.3,
      0.8,
      EASE,
      {
        "css.d": [
          'path("M 0 30 L 100 0 L 200 30 Z")',
          'path("M 0 30 L 100 60 L 200 30 Z")',
        ],
      },
    ],
    ["time", "dot", 0.3, 0.8, "power2.inOut", { "attr.cx": ["10", "190"] }],
    ["time", "left", 0.3, 0.8, EASE, { "css.left": ["0px", "300px"] }],
    ["time", ".under::after", 0.3, 0.8, EASE, { scaleX: [0, 1] }, "0% 50%"],
  ],
  // fifteen rows get pushed down as well, and none of them may be in here
  hands: [
    ["hover", "first", 0, 0.3, EASE, { "css.flex-grow": ["1", "3"] }],
    [
      "click",
      ".fold",
      0,
      0.5,
      B(0.4, 0, 0.2, 1),
      { "css.grid-template-rows": ["0fr", "1fr"] },
    ],
    ["click", ".pad", 0, 0.4, "none", { "css.max-height": ["0px", "90px"] }],
    ["click", "auto-1", 0, 0.6, "power2.inOut", { x: [-450, 0] }],
    ["click", ".two > i", 0, 0.25, B(0.25, 0.1, 0.25, 1), { x: [-450, 0] }],
  ],
  // the first four have nothing to do with each other
  groups: [
    ["time", ".bar", 0.2, 0.6, "power2.out", { y: [40, 0] }],
    ["time", ".side", 0.3, 0.6, "power2.out", { y: [40, 0] }],
    ["time", ".hero", 0.37, 0.6, "power2.out", { y: [40, 0] }],
    ["time", ".promo", 0.55, 0.6, "power2.out", { y: [40, 0] }],
    ["time", ".item", 0.3, 0.6, "power3.out", { y: [-120, 0] }, , 5],
    ["time", ".q2", 0.5, 0.1, "power2.out", { x: [0, 40] }],
    ["time", ".q3", 0.5, 0.1, "power3.out", { x: [0, 40] }],
    ["time", ".qc", 0.5, 0.1, "circ.out", { x: [0, 40] }],
  ],
  // twelve boxes that only scroll, and one that does something
  smooth: [
    [
      "time",
      ".real",
      null,
      0.7,
      "power2.out",
      { x: [-60, 0], opacity: [0, 1] },
    ],
  ],
};
// two of these belong to a hover that comes with another one
const FREE = { "spots.html": 2 };
const bundle = (f) =>
  esbuild.buildSync({
    entryPoints: [at(f)],
    bundle: true,
    write: false,
    format: "iife",
  }).outputFiles[0].text;
const near = (a, b) =>
  typeof b === "string"
    ? a === b
    : Array.isArray(b)
      ? b.every((x, i) => Math.abs(a?.[i] - x) < 0.5)
      : Math.abs(a - b) < Math.max(0.01, Math.abs(b) * 0.004);
const eased = (m, e) => {
  if (!e) return true;
  const q = m.ease;
  if (typeof e === "string") return q?.t === "named" && q.n === e;
  if (e.p)
    return (
      q?.t === "bezier" && q.p.every((v, i) => Math.abs(v - e.p[i]) < 0.011)
    );
  const s = q?.t === "spring" && {
    k: (q.w / m.dur) ** 2,
    c: (2 * q.z * q.w) / m.dur,
    v: ((q.v ?? 0) / m.dur) * 200,
  };
  return (
    s &&
    Math.abs(s.k / e.k - 1) < 0.01 &&
    Math.abs(s.c / e.c - 1) < 0.01 &&
    Math.abs(s.v - (e.v ?? 0)) <= (e.v ?? 0) * 0.03 + 1
  );
};
(async () => {
  const asked = process.argv.slice(2),
    pages = asked.length ? asked : Object.keys(WANT);
  let bad = 0,
    n = 0;
  const say = (ok, ...what) => {
    n++;
    if (!ok) bad++;
    console.log(ok ? "ok   " : "WRONG", ...what);
  };
  for (const page of pages) {
    const spots = page === "spots.html",
      html = fs.readFileSync(at(spots ? page : "cases.html")),
      js = bundle(spots ? "spots.js" : "cases.js"),
      other = `<body style="margin:0"><div class="fr2" style="width:60px;height:60px;background:#426"></div><script>document.querySelector('.fr2').animate([{transform:'none'},{transform:'translateX(130px)'}],{duration:900,delay:300,easing:'ease-out',fill:'forwards'})</script>`;
    const server = http.createServer((q, r) => {
      r.setHeader(
        "content-type",
        q.url === "/js" ? "text/javascript" : "text/html",
      );
      r.end(q.url === "/js" ? js : q.url === "/other" ? other : html);
    });
    await new Promise((done) => server.listen(0, done));
    const rec = await record(
      `http://localhost:${server.address().port}/${spots ? "" : `?part=${page}`}`,
      {
        intro: page === "smooth" ? 1 : 2.6,
        layers: true,
        maxStops: 3,
        touch: [3, 6],
      },
    );
    server.close();
    if (rec.errors.length)
      say(false, page, "errors on the page:", rec.errors.join());
    const sheet = await toSheet(rec, async (n) => n),
      all = sheet.scenes.flatMap((s) => s.motions.map((m) => ({ ...m, s })));
    const used = new Set();
    for (const [by, who, start, dur, ease, props, pivot, count] of WANT[page]) {
      const name = /^[a-z]/.test(who) ? `"${who}"` : who,
        like = all.filter(
          (m) =>
            (m.s.by ?? "time") === by &&
            ((m.host ? `"${m.host}"` : m.selector).includes(name) ||
              (who.endsWith(" > i") && m.selector.startsWith(who))) &&
            Object.keys(props).every((p) => p in m.members[0].props),
        ),
        m = like.find((m) => !used.has(m)),
        wrong = [];
      if (!m) {
        say(false, page, by, who, "isn't there");
        continue;
      }
      used.add(m);
      if (start !== null && Math.abs(m.start - start) > 0.012)
        wrong.push(`starts at ${m.start}`);
      if (dur !== null && Math.abs(m.dur - dur) > 0.012)
        wrong.push(`lasts ${m.dur}`);
      if (!eased(m, ease)) wrong.push(JSON.stringify(m.ease));
      for (const [p, [a, b]] of Object.entries(props)) {
        const v = m.members[0].props[p];
        if (!near(v[0], a) || !near(v[1], b))
          wrong.push(`${p} ${v.join(" to ")}`);
      }
      if (m.off > 1) wrong.push(`${m.off} px off`);
      if (pivot !== undefined) {
        const at = m.s.layers.find((l) => l.id === m.members[0].layer).pivot,
          text = at?.css ?? at?.svg?.map((v) => +v.toFixed(1)).join(" ") ?? "";
        if (text !== pivot) wrong.push(`turns around ${text || "its middle"}`);
      }
      if (count && m.members.length !== count)
        wrong.push(`${m.members.length} of them`);
      say(!wrong.length, page, by, who, wrong.join(", "));
    }
    const more = all.filter((m) => !used.has(m));
    if (more.length > (FREE[page] ?? 0))
      say(
        false,
        page,
        "also found",
        more
          .map((m) => `${m.selector} (${Object.keys(m.members[0].props)})`)
          .join(", "),
      );
  }
  console.log(bad ? `${bad} of ${n} wrong` : `all ${n} right`);
  process.exitCode = bad ? 1 : 0;
})();
