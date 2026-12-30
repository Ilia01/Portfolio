// The recorder opens links strangers type, so check it can't be pointed at anything private.
const http = require("http"),
  path = require("path"),
  fs = require("fs"),
  assert = require("assert");
const { isPublic, vet, startGuard } = require("../guard");
const { createServer } = require("../server");
const { chromium } = require("playwright");
const listen = (s) =>
  new Promise((r) => s.listen(0, "127.0.0.1", () => r(s.address().port)));
const token = "test-token-0123456789";
(async () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.31.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:a00:1",
    "64:ff9b::a00:1",
    "2002:7f00:1::",
    "2001:db8::1",
    "nonsense",
  ])
    assert(!isPublic(ip), ip);
  for (const ip of [
    "1.1.1.1",
    "172.15.0.1",
    "172.32.0.1",
    "8.8.8.8",
    "2606:4700::1111",
  ])
    assert(isPublic(ip), ip);
  for (const [h, p] of [
    ["localhost", 80],
    ["printer", 80],
    ["db.internal", 443],
    ["[::1]", 80],
    ["1.1.1.1", 22],
    ["LOCALHOST.", 80],
  ])
    await assert.rejects(vet(h, p), undefined, h);

  let hits = 0;
  const secret = http.createServer((q, r) => {
    hits++;
    r.end("secret");
  });
  const sp = await listen(secret);
  const page = http.createServer((q, r) => {
    if (q.url === "/hop") {
      r.writeHead(302, { location: `http://127.0.0.1:${sp}/` });
      return r.end();
    }
    r.setHeader("content-type", "text/html");
    if (q.url === "/sub")
      return r.end(
        `<img src="http://127.0.0.1:${sp}/x"><iframe src="http://localhost:${sp}/y"></iframe><script>fetch('http://127.0.0.1:${sp}/z',{mode:'no-cors'}).catch(()=>{});try{new WebSocket('ws://127.0.0.1:${sp}/w')}catch{}</script>`,
      );
    const f = q.url === "/" ? "index.html" : path.basename(q.url);
    try {
      const b = fs.readFileSync(path.join(__dirname, f));
      r.setHeader(
        "content-type",
        f.endsWith(".js") ? "text/javascript" : "text/html",
      );
      r.end(b);
    } catch {
      r.writeHead(404).end();
    }
  });
  const pp = await listen(page);
  const trust = [`127.0.0.1:${pp}`];
  const g = await startGuard({ trust });
  const b = await chromium.launch({
    proxy: { server: g.url, bypass: "<-loopback>" },
  });
  const p = await b.newPage();
  const hop = await p.goto(`http://127.0.0.1:${pp}/hop`);
  assert.equal(hop.status(), 403);
  await p.goto(`http://127.0.0.1:${pp}/sub`);
  await p.waitForTimeout(500);
  await b.close();
  g.stop();
  assert.equal(hits, 0, "something private was reached");
  assert(g.refused.length >= 4);

  const s = createServer({ token, trust, sandbox: false, perHour: 2 });
  const base = `http://127.0.0.1:${await listen(s)}`;
  const auth = { authorization: `Bearer ${token}` };
  const post = (url, h = auth) =>
    fetch(base + "/jobs", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ url, visitor: "v" }),
    });
  assert.equal((await post("https://example.com", {})).status, 401);
  for (const u of [
    "file:///etc/passwd",
    "http://169.254.169.254/",
    "http://localhost/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://a:b@1.1.1.1/",
    "nope",
  ])
    assert.equal((await post(u)).status, 400, u);
  const { id } = await (await post(`http://127.0.0.1:${pp}/`)).json();
  let j;
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 400));
    j = await (await fetch(`${base}/jobs/${id}`, { headers: auth })).json();
    if (j.sheet || j.error) break;
  }
  assert.equal(j.state, "done", j.error);
  assert(j.sheet.scenes[0].motions.length > 5);
  const img = await fetch(base + j.sheet.scenes[0].plate);
  assert.equal(img.headers.get("content-type"), "image/webp");
  assert.equal((await fetch(`${base}/files/${id}/..%2fserver.js`)).status, 401);
  await post(`http://127.0.0.1:${pp}/`);
  assert.equal((await post(`http://127.0.0.1:${pp}/`)).status, 429);
  console.log(
    `guard: private addresses refused, nothing leaked; server recorded ${j.sheet.scenes[0].motions.length} motions`,
  );
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
