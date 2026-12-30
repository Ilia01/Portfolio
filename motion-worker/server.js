// POST /jobs {url, visitor} -> {id}      GET /jobs/:id -> {state, message, progress, sheet?}
// GET /files/:id/:name -> the photos a finished sheet points at. Nothing is written to disk.
const http = require("http"),
  crypto = require("crypto");
const { record } = require("./engine/record"),
  { toSheet } = require("./engine/sheet"),
  { startGuard, vet, Refused } = require("./guard");
const n = (k, d) => Number(process.env[k] || d);

function createServer(o = {}) {
  const c = {
    token: process.env.MOTION_WORKER_TOKEN,
    publicUrl: process.env.MOTION_PUBLIC_URL || "",
    sandbox: process.env.MOTION_SANDBOX !== "off",
    atOnce: n("MOTION_AT_ONCE", 1),
    queue: n("MOTION_QUEUE", 8),
    perHour: n("MOTION_PER_HOUR", 12),
    timeout: n("MOTION_TIMEOUT_MS", 75000),
    keep: n("MOTION_KEEP_MS", 30 * 60000),
    maxKept: 40,
    upstream:
      process.env.MOTION_UPSTREAM_PROXY &&
      new URL(process.env.MOTION_UPSTREAM_PROXY),
    trust: [],
    ...o,
  };
  if (!c.token || c.token.length < 16)
    throw new Error(
      "Set MOTION_WORKER_TOKEN to a secret of at least 16 characters.",
    );
  const jobs = new Map(),
    waiting = [],
    seen = new Map();
  let running = 0;
  const secret = crypto
    .createHash("sha256")
    .update(`Bearer ${c.token}`)
    .digest();
  const allowed = (h) =>
    crypto.timingSafeEqual(
      crypto
        .createHash("sha256")
        .update(h || "")
        .digest(),
      secret,
    );
  const send = (res, code, body) => {
    res.writeHead(code, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(body));
  };

  async function work(job) {
    running++;
    job.state = "running";
    const stop = new AbortController();
    const guard = await startGuard({ trust: c.trust, upstream: c.upstream });
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      stop.abort();
    }, c.timeout);
    try {
      const rec = await record(job.url, {
        intro: 3.5,
        layers: true,
        maxStops: 4,
        maxLayers: 28,
        sandbox: c.sandbox,
        proxy: guard.url,
        signal: stop.signal,
        onProgress: (message, progress) =>
          Object.assign(job, { message, progress }),
      });
      job.sheet = await toSheet(rec, (name, b) => {
        job.files.set(name, b);
        return `${c.publicUrl}/files/${job.id}/${name}`;
      });
      job.state = "done";
    } catch (e) {
      const m = String(e?.message);
      job.state = "failed";
      job.files.clear();
      job.error = late
        ? "That page took too long, so I had to stop. A lighter one should work."
        : guard.refused.length && /ERR_|Timeout/.test(m)
          ? "That page can’t be opened from here."
          : /ERR_|Timeout/.test(m)
            ? "The page didn’t open. The link might be wrong, or the site might be blocking robots."
            : "Something on that page broke the recording.";
      console.error("job failed", m.split("\n")[0].slice(0, 200));
    } finally {
      clearTimeout(timer);
      guard.stop();
      running--;
      job.ended = Date.now();
      next();
    }
  }
  const next = () => {
    while (running < c.atOnce && waiting.length) work(waiting.shift());
  };
  const sweep = () => {
    const now = Date.now();
    const old = [...jobs.values()].filter((j) => j.ended);
    for (const [i, j] of old.entries())
      if (now - j.ended > c.keep || i < old.length - c.maxKept)
        jobs.delete(j.id);
    for (const [k, v] of seen)
      if (!v.some((t) => now - t < 36e5)) seen.delete(k);
  };
  const sweeper = setInterval(sweep, 60000);
  sweeper.unref();

  const server = http.createServer(async (req, res) => {
    const path = req.url.split("?")[0];
    const file = /^\/files\/([a-f0-9]{32})\/([\w-]+\.webp)$/.exec(path);
    if (req.method === "GET" && path === "/health")
      return send(res, 200, { ok: true });
    if (req.method === "GET" && file) {
      const b = jobs.get(file[1])?.files.get(file[2]);
      if (!b) return send(res, 404, { error: "Not found." });
      res.writeHead(200, {
        "content-type": "image/webp",
        "cache-control": "private, max-age=1800",
        "x-content-type-options": "nosniff",
        "cross-origin-resource-policy": "cross-origin",
      });
      return res.end(b);
    }
    if (!allowed(req.headers.authorization))
      return send(res, 401, { error: "Not allowed." });
    const one = /^\/jobs\/([a-f0-9]{32})$/.exec(path);
    if (req.method === "GET" && one) {
      const j = jobs.get(one[1]);
      if (!j)
        return send(res, 404, {
          error: "That recording has expired. Record it again.",
        });
      const at = waiting.indexOf(j);
      return send(res, 200, {
        state: j.state,
        message: at >= 0 ? `You’re number ${at + 1} in line` : j.message,
        progress: j.progress,
        error: j.error,
        sheet: j.sheet,
      });
    }
    if (req.method !== "POST" || path !== "/jobs")
      return send(res, 404, { error: "Not found." });
    let raw = "";
    for await (const d of req) {
      raw += d;
      if (raw.length > 4096)
        return send(res, 413, { error: "That link is too long." });
    }
    let url, visitor;
    try {
      ({ url, visitor } = JSON.parse(raw));
      url = new URL(url);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password)
        throw 0;
    } catch {
      return send(res, 400, {
        error:
          "That doesn’t look like a link. It should be something like example.com.",
      });
    }
    try {
      await vet(
        url.hostname,
        +(url.port || (url.protocol === "https:" ? 443 : 80)),
        c,
      );
    } catch (e) {
      return send(res, 400, {
        error:
          e instanceof Refused
            ? e.message
            : "That page can’t be opened from here.",
      });
    }
    const who = String(visitor || "unknown").slice(0, 64),
      recent = (seen.get(who) || []).filter((t) => Date.now() - t < 36e5);
    if (recent.length >= c.perHour)
      return send(res, 429, {
        error:
          "You’ve recorded a lot in the last hour. Give it a while and come back.",
      });
    if (waiting.length >= c.queue)
      return send(res, 503, {
        error:
          "Too many people are recording right now. Try again in a few minutes.",
      });
    seen.set(who, [...recent, Date.now()]);
    const job = {
      id: crypto.randomBytes(16).toString("hex"),
      url: url.href,
      state: "waiting",
      message: "Waiting",
      progress: 0.03,
      files: new Map(),
    };
    jobs.set(job.id, job);
    waiting.push(job);
    next();
    send(res, 202, { id: job.id });
  });
  server.on("close", () => clearInterval(sweeper));
  return server;
}
if (require.main === module) {
  const port = n("PORT", 8790);
  createServer().listen(port, () => console.log(`motion worker on ${port}`));
}
module.exports = { createServer };
