// A filtering proxy that every browser request has to pass through. It resolves each name itself,
// refuses anything that isn't a public address, and connects to the exact address it checked, so
// redirects, sub-resources, sockets and DNS that changes its answer are all covered.
const http = require("http"),
  net = require("net"),
  dns = require("dns").promises;

const blocked = new net.BlockList();
for (const [a, n] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
])
  blocked.addSubnet(a, n, "ipv4");
// Only 2000::/3 is public IPv6; these are the parts of it that lead back to IPv4 or nowhere.
const global6 = new net.BlockList();
global6.addSubnet("2000::", 3, "ipv6");
for (const [a, n] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
])
  blocked.addSubnet(a, n, "ipv6");

function isPublic(ip) {
  const v = net.isIP(ip);
  if (v === 4) return !blocked.check(ip, "ipv4");
  if (v === 6) return global6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
  return false;
}
const bare = (h) =>
  h
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
const PORTS = new Set([80, 443]);
class Refused extends Error {}

async function vet(host, port, { trust = [], upstream } = {}) {
  host = bare(host);
  if (trust.includes(`${host}:${port}`)) return host;
  if (!PORTS.has(port))
    throw new Refused("Only ordinary web ports are allowed.");
  if (net.isIP(host)) {
    if (!isPublic(host)) throw new Refused("That address is private.");
    return host;
  }
  if (
    !host.includes(".") ||
    /\.(local|localhost|internal|intranet|lan|home|corp|arpa|test|invalid|onion)$/.test(
      host,
    )
  )
    throw new Refused("That address is private.");
  if (upstream) return host; // the upstream proxy resolves names, and has to refuse private ones itself
  let all;
  try {
    all = await dns.lookup(host, { all: true });
  } catch {
    throw new Refused("That site can’t be found.");
  }
  if (!all.length || !all.every((a) => isPublic(a.address)))
    throw new Refused("That address is private.");
  return all[0].address;
}

/** Starts the proxy on a free local port. maxBytes caps what one recording may download. */
async function startGuard(opts = {}) {
  const { maxBytes = 80e6, upstream } = opts;
  let bytes = 0;
  const refused = [],
    sockets = new Set();
  const count = (s) =>
    s.on("data", (d) => {
      if ((bytes += d.length) > maxBytes) s.destroy();
    });
  const server = http.createServer(async (req, res) => {
    let u;
    try {
      u = new URL(req.url);
      if (u.protocol !== "http:") throw 0;
    } catch {
      res.writeHead(400).end();
      return;
    }
    try {
      const port = +(u.port || 80),
        address = await vet(u.hostname, port, opts);
      const headers = { ...req.headers, host: u.host };
      delete headers["proxy-connection"];
      delete headers["proxy-authorization"];
      const to =
        upstream &&
        address === bare(u.hostname) &&
        !(opts.trust || []).includes(`${address}:${port}`)
          ? { host: upstream.hostname, port: upstream.port, path: u.href }
          : { host: address, port, path: u.pathname + u.search };
      const out = http.request({ ...to, method: req.method, headers }, (r) => {
        count(r);
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
        r.on("error", () => res.destroy());
      });
      out.setTimeout(20000, () => out.destroy());
      out.on("error", () => {
        if (!res.headersSent) res.writeHead(502);
        res.end();
      });
      res.on("close", () => out.destroy());
      req.pipe(out);
    } catch (e) {
      refused.push(u.host);
      res.writeHead(403).end(e instanceof Refused ? e.message : "");
    }
  });
  server.on("connect", async (req, client, head) => {
    client.on("error", () => {});
    const m = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(req.url || "");
    if (!m) return client.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    let address;
    try {
      address = await vet(m[1], +m[2], opts);
    } catch {
      refused.push(req.url);
      return client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    }
    const viaUp =
      upstream && !(opts.trust || []).includes(`${bare(m[1])}:${m[2]}`);
    const out = viaUp
      ? net.connect(+upstream.port, upstream.hostname)
      : net.connect(+m[2], address);
    sockets.add(out);
    out.on("close", () => {
      sockets.delete(out);
      client.destroy();
    });
    out.on("error", () => client.destroy());
    client.on("close", () => out.destroy());
    out.setTimeout(30000, () => out.destroy());
    out.on("connect", () => {
      if (viaUp)
        out.write(`CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\n\r\n`);
      else client.write("HTTP/1.1 200 OK\r\n\r\n");
      if (head.length) out.write(head);
      count(out);
      out.pipe(client);
      client.pipe(out);
    });
  });
  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    refused,
    get bytes() {
      return bytes;
    },
    stop: () => {
      for (const s of sockets) s.destroy();
      server.close();
    },
  };
}
module.exports = { startGuard, vet, isPublic, Refused };
