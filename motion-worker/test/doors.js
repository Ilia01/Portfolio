// Pages that turn robots away, pages that only sound like it, pages that wait for the network, and pages that try to
// leave while they're being recorded.
const http = require("http"),
  { record } = require("../engine/record"),
  { toSheet } = require("../engine/sheet");

const box = `<style>.it{width:80px;height:80px;background:red;animation:a 1s both}
@keyframes a{from{transform:translateX(-90px)}}
.go{padding:20px;transition:transform .4s}.go:hover{transform:scale(1.2)}</style><div class="it"></div>`;
const came = { x: [-90, 0] };
const PAGES = {
  "/moment": {
    status: 403,
    html: `<title>Just a moment...</title><h1>shop.example</h1><p>Verify you are human by completing the action below.</p>
<div id="challenge-form"></div>`,
    want: "ROBOTS",
  },
  "/cookies": {
    status: 403,
    html: "<title>shop</title><p>Please enable JavaScript and cookies to continue</p>",
    want: "ROBOTS",
  },
  "/denied": {
    status: 403,
    html: "<title>Access Denied</title><h1>Access Denied</h1>You don't have permission to access this.",
    want: "ROBOTS",
  },
  "/article": {
    html:
      "<title>How to verify you are human</title><h1>Security check</h1>" +
      box +
      "<p>A long article about bots and doors. </p>".repeat(60),
    want: { top: came },
  },
  "/lost": {
    status: 404,
    html: "<title>Not found</title><h1>Nothing here</h1>" + box,
    want: { top: came },
  },
  // draws itself once its data is there, which takes longer than the whole movement
  "/slow": {
    html: `<title>Slow</title><div id="root"></div><script>
setTimeout(async () => {
  const { x } = await (await fetch("/data")).json();
  root.innerHTML = '<div style="width:80px;height:80px;background:red"></div>';
  root.firstChild.animate([{ transform: "none" }, { transform: "translateX(" + x + "px)" }],
    { duration: 600, delay: 100, fill: "both", easing: "ease-out" });
}, 300);</script>`,
    want: { top: { x: [0, 240] }, start: 0.4 },
  },
  "/never": {
    html: `<title>Never</title><script>fetch("/nothing")</script>${box}`,
    want: { top: came },
  },
  "/reload": {
    html: `<title>Reload</title>${box}<script>setTimeout(() => location.reload(), 2000)</script><button class="go">Go</button>`,
    want: { top: came, hover: { scaleX: [1, 1.2], scaleY: [1, 1.2] } },
  },
  "/link": {
    html: `<title>Link</title>${box}<button class="go" aria-expanded="false" onclick="this.animate([{ opacity: 1 },
{ opacity: 0.2 }], { duration: 400, fill: 'both' }); setTimeout(() => (location.href = '/lost'), 200)">Menu</button>`,
    want: { top: came, click: { opacity: [1, 0.2] } },
  },
  "/hello": {
    html: `<title>Hello</title><p>One moment</p><script>setTimeout(() => location.replace("/there"), 1000)</script>`,
    want: { top: came, title: "There" },
  },
  "/there": { html: `<title>There</title>${box}` },
};

const same = (a, b) =>
  !!a &&
  Object.keys(b).every((k) =>
    b[k].every(
      (v, i) => Math.abs(a[k]?.[i] - v) < 0.011 * Math.max(1, Math.abs(v)),
    ),
  );

(async () => {
  const s = http.createServer((q, r) => {
    if (q.url === "/nothing") return;
    if (q.url === "/data") return setTimeout(() => r.end('{"x":240}'), 1200);
    const { status = 200, html = "" } = PAGES[q.url] ?? { status: 404 };
    r.writeHead(status, { "content-type": "text/html" }).end(html);
  });
  await new Promise((done) => s.listen(0, "127.0.0.1", done));
  const list = Object.entries(PAGES).filter(([, p]) => p.want),
    wrong = [];
  const work = async () => {
    for (let one; (one = list.shift());) {
      const [path, { want }] = one;
      let got;
      try {
        const rec = await record(
          `http://127.0.0.1:${s.address().port}${path}`,
          {
            intro: 2.5,
            layers: true,
            maxStops: 1,
            touch: [1, 1],
          },
        );
        const sheet = await toSheet(rec, async (name) => name);
        got = { title: sheet.title };
        for (const sc of sheet.scenes) {
          got[sc.by ?? "top"] = sc.motions[0]?.members[0].props;
          if (!sc.by) got.start = sc.motions[0]?.start;
        }
      } catch (e) {
        got = e.message;
      }
      const ok =
        typeof want === "string"
          ? got === want
          : Object.entries(want).every(([k, v]) =>
              typeof v === "object" ? same(got[k], v) : got[k] === v,
            );
      if (!ok) wrong.push(`${path}: ${JSON.stringify(got)}`);
    }
  };
  await Promise.all([work(), work(), work()]);
  s.closeAllConnections();
  s.close();
  console.log(
    wrong.length
      ? wrong.join("\n")
      : `all ${Object.values(PAGES).filter((p) => p.want).length} right`,
  );
  process.exit(wrong.length ? 1 : 0);
})();
