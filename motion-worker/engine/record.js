const fs = require("fs"),
  path = require("path");
const { chromium } = require("playwright");
const { pick } = require("./scene");
const src = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
// Records a page as a list of scenes: the load, then one per scroll stop.
async function record(
  url,
  {
    width = 1440,
    height = 900,
    intro = 4,
    hz = 120,
    stops = true,
    maxStops = 6,
    layers = false,
    maxLayers = 36,
    prepare,
    onProgress = () => {},
    sandbox = false,
    proxy,
    signal,
  } = {},
) {
  signal?.throwIfAborted();
  // everything goes through the guard: loopback too, and no side doors over UDP
  const guarded = proxy && {
    proxy: { server: proxy, bypass: "<-loopback>" },
    args: [
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--disable-quic",
    ],
  };
  const b = await chromium.launch({ chromiumSandbox: sandbox, ...guarded });
  signal?.addEventListener("abort", () => b.close().catch(() => {}), {
    once: true,
  });
  const t0 = Date.now();
  try {
    const ctx = await b.newContext({
      viewport: { width, height },
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    if (prepare) await prepare(ctx);
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
    p.on("dialog", (d) => d.dismiss().catch(() => {}));
    await p.addInitScript(src("clock.js"));
    await p.addInitScript(src("sampler.js"));
    onProgress("Opening the page", 0.05);
    await p.goto(url, { waitUntil: "load", timeout: 25000 });
    await p.waitForTimeout(400);
    const title = await p.title();
    await p.evaluate(async () => {
      await Promise.race([document.fonts.ready, __clock.breathe(3000)]);
      window.__f = 0;
      __clock.seek(0);
      __sample(window.__f++);
    });
    const run = (n, still) =>
      p.evaluate(
        async ([n, still, dt]) => {
          let quiet = 0,
            last = -1;
          for (let k = 0; k < n; k++) {
            __clock.step(dt);
            await __clock.breathe(0);
            __sample(window.__f++);
            if (still && k % 12 === 11) {
              let s = 0;
              for (const q in __tracks) s += __tracks[q].length;
              if (s === last) {
                if ((quiet += 12) >= still) break;
              } else quiet = 0;
              last = s;
            }
          }
          return window.__f;
        },
        [n, still, 1000 / hz],
      );
    const scenes = [];
    const shoot = async (y, f0, f1) => {
      const sc = { y, f0, f1, width, height, layers: [], images: {} };
      scenes.push(sc);
      if (!layers) return;
      sc.layers = await p.evaluate(pick, { f0, f1, max: maxLayers });
      const cls = (c, on) =>
        p.evaluate(
          ([c, on]) => document.documentElement.classList.toggle(c, on),
          [c, on],
        );
      await cls("mx-plate", true);
      sc.images.plate = await p.screenshot({ type: "png" });
      await cls("mx-plate", false);
      await cls("mx-solo", true);
      for (const l of sc.layers) {
        await p.evaluate((i) => {
          document
            .querySelectorAll(".mx-on")
            .forEach((e) => e.classList.remove("mx-on"));
          document.querySelector(`[data-mx="${i}"]`).classList.add("mx-on");
        }, l.i);
        sc.images[l.i] = await p.screenshot({
          type: "png",
          omitBackground: true,
          clip: {
            x: l.rect.x,
            y: l.rect.y,
            width: l.rect.r - l.rect.x,
            height: l.rect.b - l.rect.y,
          },
        });
      }
      await p.evaluate(() => {
        document.documentElement.classList.remove("mx-solo");
        document
          .querySelectorAll(".mx-on")
          .forEach((e) => e.classList.remove("mx-on"));
        document
          .querySelectorAll("[data-mx]")
          .forEach((e) => e.removeAttribute("data-mx"));
      });
    };
    onProgress("Watching it load", 0.15);
    let f = await run(intro * hz);
    await shoot(0, 0, f - 1);
    if (stops) {
      const H = await p.evaluate(
        () => document.documentElement.scrollHeight - innerHeight,
      );
      const step = Math.max(height * 0.75, 1);
      const ys = [];
      for (let y = step; y < H + step && ys.length < maxStops; y += step)
        ys.push(Math.min(y, H));
      for (const [k, y] of ys.entries()) {
        if (y <= 0) break;
        onProgress(
          `Scrolling down, ${k + 1} of ${ys.length}`,
          0.3 + (0.55 * k) / ys.length,
        );
        const f0 = f - 1;
        await p.evaluate(async (y) => {
          scrollTo({ top: y, behavior: "instant" });
          dispatchEvent(new Event("scroll"));
          await __clock.breathe(60);
        }, y);
        f = await run(2.5 * hz, 0.4 * hz);
        await shoot(y, f0, f - 1);
      }
    }
    onProgress("Working out the timing", 0.9);
    const dump = await p.evaluate(() => __dump());
    return {
      url,
      title,
      errors,
      ms: Date.now() - t0,
      hz,
      frames: f,
      marks: scenes.map((s) => ({ frame: s.f0, y: s.y })),
      scenes,
      ...dump,
    };
  } finally {
    await b.close();
  }
}
module.exports = { record };
