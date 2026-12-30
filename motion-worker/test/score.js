const { record } = require("../engine/record");
const { NAMED: N, bez, spring, elOut, backIn, out } = require("../engine/fit"),
  { analyse } = require("../engine/analyse");
const http = require("http"),
  fs = require("fs"),
  path = require("path");
const truth = {
  "g-power2|x": [0.2, 0.8, N["power2.out"]],
  "g-expo|y": [0.3, 1.4, N["expo.inOut"]],
  "g-back|scaleX": [0.5, 0.6, out(backIn(1.7))],
  "g-back3|x": [0.1, 0.9, out(backIn(3))],
  "g-elastic|x": [0.2, 1.5, elOut(1, 0.3)],
  "g-bounce|y": [0.4, 1.1, N["bounce.out"]],
  "g-expoout|x": [0.25, 1.2, N["expo.out"]],
  "g-rot|rotate": [0.2, 1, N["power1.inOut"]],
  "g-circ|opacity": [0.6, 0.7, N["circ.in"]],
  "m-bez|x": [0.25, 0.9, bez(0.16, 1, 0.3, 1)],
  "m-op|opacity": [0.4, 0.5, bez(0.42, 0, 0.58, 1)],
  "m-spring|x": [0.2, null, null],
  "a-quart|x": [0.15, 1, N["power3.out"]],
  "a-sine|y": [0.3, 0.65, N["sine.inOut"]],
  "c-trans|y": [0.35, 0.6, bez(0.34, 1.56, 0.64, 1)],
  "c-key|x": [0.3, 0.85, bez(0, 0, 0.58, 1)],
  "w-api|x": [0.2, 0.75, bez(0.7, 0, 0.2, 1)],
  "st0|y": [0.3, 0.5, N["power3.out"]],
  "st1|y": [0.38, 0.5, N["power3.out"]],
  "st2|y": [0.46, 0.5, N["power3.out"]],
  "st3|opacity": [0.54, 0.5, N["power3.out"]],
};
// moves that follow each other without a pause, in order
const chains = {
  "g-hop|y": [
    [0.3, 0.3, N["power1.out"]],
    [0.6, 0.35, N["power2.in"]],
  ],
  "g-squash|scaleY": [
    [0.25, 1 / 24, (x) => x],
    [0.25 + 1 / 24, 0.625, elOut(1, 0.4)],
  ],
};
(async () => {
  const dir = __dirname;
  const s = http
    .createServer((q, r) => {
      const f = path.join(
        dir,
        q.url === "/" ? "index.html" : path.basename(q.url),
      );
      fs.existsSync(f)
        ? (r.setHeader(
            "content-type",
            f.endsWith("js") ? "text/javascript" : "text/html",
          ),
          r.end(fs.readFileSync(f)))
        : ((r.statusCode = 404), r.end());
    })
    .listen(0);
  const rec = await record(`http://localhost:${s.address().port}/`, {
    stops: false,
  });
  s.close();
  const t = Date.now();
  const A = analyse(rec);
  console.log(
    "record",
    rec.ms + "ms",
    "fit",
    Date.now() - t + "ms",
    "errors",
    rec.errors,
  );
  let bad = 0;
  for (const [k, [st, d, E]] of Object.entries(truth)) {
    const [el, prop] = k.split("|");
    const c = A.filter(
      (a) => el === rec.els[a.i].name && a.prop === prop && a.kind !== "jump",
    );
    const a = c[0];
    if (!a) {
      console.log(k.padEnd(18), "MISSED");
      bad++;
      continue;
    }
    let m = "-";
    if (E && a.E) {
      m = 0;
      for (let x = 0; x <= 1; x += 0.01)
        m = Math.max(m, Math.abs(E(x) - a.E(x)));
      m = (m * 100).toFixed(1) + "%";
    }
    if (
      Math.abs(a.start - st) > 0.02 ||
      (d && Math.abs(a.dur - d) > 0.025) ||
      parseFloat(m) > 1
    ) {
      bad++;
      process.stdout.write("OUT OF TOLERANCE ");
    }
    console.log(
      k.padEnd(18),
      "start",
      a.start.toFixed(3),
      "(" + st + ")",
      " dur",
      a.dur.toFixed(3),
      "(" + d + ")",
      " curve off by",
      m.padEnd(6),
      JSON.stringify(a.spec) || a.kind,
      c.length > 1 ? `[${c.length} segs]` : "",
    );
  }
  for (const [k, moves] of Object.entries(chains)) {
    const [el, prop] = k.split("|"),
      got = A.filter((a) => rec.els[a.i].name === el && a.prop === prop),
      off = moves.some(([st, d, E], i) => {
        const a = got[i];
        if (
          !a?.E ||
          Math.abs(a.start - st) > 0.02 ||
          Math.abs(a.dur - d) > 0.03
        )
          return true;
        for (let x = 0; x <= 1; x += 0.01)
          if (Math.abs(E(x) - a.E(x)) > 0.03) return true;
      });
    if (off || got.length !== moves.length) {
      bad++;
      process.stdout.write("OUT OF TOLERANCE ");
    }
    console.log(
      k.padEnd(18),
      got
        .map(
          (a) =>
            `${a.start.toFixed(3)} +${a.dur.toFixed(3)} ${JSON.stringify(a.spec) || a.kind}`,
        )
        .join(", then "),
    );
  }
  console.log(
    bad
      ? bad + " failed"
      : "all " + Object.keys(truth).length + " within tolerance",
  );
  process.exitCode = bad ? 1 : 0;
})();
