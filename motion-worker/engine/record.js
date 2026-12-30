const fs = require("fs"),
  path = require("path");
const { chromium } = require("playwright-core");
const sharp = require("sharp");
const { pick } = require("./scene");
// inside the site's build this file is somewhere else, the scripts for the page are not
const here = [__dirname, path.join(process.cwd(), "motion-worker/engine")].find(
  (d) => fs.existsSync(path.join(d, "clock.js")),
);
const src = (f) => fs.readFileSync(path.join(here, f), "utf8");

/** Takes the first of these browsers that can really open a page. */
async function open(browsers, options) {
  for (const [i, one] of browsers.entries()) {
    let b;
    try {
      b = await chromium.launch({
        ...options,
        ...one,
        args: [...(options.args || []), ...(one.args || [])],
      });
      const p = await b.newPage();
      await p.evaluate(() => 1);
      await p.close();
      return b;
    } catch (e) {
      await b?.close().catch(() => {});
      if (i === browsers.length - 1) throw e;
      console.error("browser", i, String(e.message).split("\n")[0]);
    }
  }
}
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
    // seconds to watch after each scroll, and how long nothing may move before moving on
    stay = 2.5,
    quiet = 0.4,
    // seconds to leave out after each scroll, while the page changes over
    skip = 0,
    // a selector for canvases whose drawings should be kept one by one
    drawings,
    drawingScale = 0.75,
    prepare,
    // called with what it's doing now, and with a small picture of the page after each part
    onStep = () => {},
    onShot,
    sandbox = false,
    // ways to start the browser, best first
    browsers = [{}],
    // ms after which it stops scrolling further and works with what it has
    budget = Infinity,
    proxy,
    signal,
  } = {},
) {
  signal?.throwIfAborted();
  const t0 = Date.now();
  // everything goes through the guard: loopback too, and no side doors over UDP
  const guarded = proxy && {
    proxy: { server: proxy, bypass: "<-loopback>" },
    args: [
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--disable-quic",
    ],
  };
  const b = await open(browsers, { chromiumSandbox: sandbox, ...guarded });
  signal?.addEventListener("abort", () => b.close().catch(() => {}), {
    once: true,
  });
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
    if (drawings) await p.addInitScript(src("drawings.js"));
    const keep = drawings && { select: drawings, scale: drawingScale };
    onStep({ at: "open" }, 0.05);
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
        async ([n, still, dt, keep, every]) => {
          let quiet = 0,
            last = -1;
          for (let k = 0; k < n; k++) {
            __clock.step(dt);
            await __clock.breathe(0);
            __sample(window.__f++);
            if (keep && k % every === 0) __keepDrawings(window.__f - 1, keep);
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
        [n, still, 1000 / hz, keep, Math.round(hz / 24)],
      );
    const scenes = [];
    const shoot = async (y, f0, f1) => {
      const sc = { y, f0, f1, width, height, layers: [], images: {} };
      scenes.push(sc);
      if (!layers) return;
      sc.layers = await p.evaluate(pick, { f0, f1, max: maxLayers });
      if (keep) {
        sc.drawings = await p.evaluate(
          (ids) => __takeDrawings(ids),
          sc.layers.map((l) => l.i),
        );
        await p.addStyleTag({
          content: `html.mx-shoot :is(${drawings}){visibility:hidden!important}`,
        });
      }
      const cls = (c, on) =>
        p.evaluate(
          ([c, on]) => document.documentElement.classList.toggle(c, on),
          [c, on],
        );
      await cls("mx-shoot", true);
      await cls("mx-plate", true);
      sc.images.plate = await p.screenshot({ type: "png" });
      await cls("mx-plate", false);
      await cls("mx-solo", true);
      for (const l of sc.layers) {
        // slides the page so that a layer lying past the edge of the screen can be photographed
        const { x, y, r, b: end } = l.rect,
          past = (a, b, size) => (a < 0 ? -a : b > size ? size - b : 0),
          wide = r - x > width,
          tall = end - y > height,
          dx = wide ? -x : past(x, r, width),
          dy = tall ? -y : past(y, end, height),
          out = dx !== 0 || dy !== 0;
        const k = await p.evaluate(
          ([i, out]) => {
            const root = document.documentElement,
              e = document.querySelector(`[data-mx="${i}"]`),
              set = (k, v) => e.style.setProperty(k, v, "important");
            e.classList.add("mx-on");
            root.classList.toggle("mx-out", out);
            window.__was = e.getAttribute("style");
            // photographed whole: the recording says how much of it shows, and when
            const s = getComputedStyle(e);
            if (s.opacity !== "1") set("opacity", "1");
            if (parseFloat(s.strokeDashoffset)) set("stroke-dashoffset", "0");
            if (!out) return 1;
            const a = e.getBoundingClientRect();
            set("translate", "100px 0");
            // the layer may sit inside something scaled
            return (e.getBoundingClientRect().x - a.x) / 100 || 1;
          },
          [l.i, out],
        );
        // the layer slides along, the part of the window that is photographed stays
        const photo = async (left, top, w, h) => {
          if (out)
            await p.evaluate(
              ([i, x, y]) =>
                document
                  .querySelector(`[data-mx="${i}"]`)
                  .style.setProperty("translate", `${x}px ${y}px`, "important"),
              [l.i, (dx - left) / k, (dy - top) / k],
            );
          return p.screenshot({
            type: "png",
            omitBackground: true,
            clip: { x: x + dx, y: y + dy, width: w, height: h },
          });
        };
        if (!wide && !tall) sc.images[l.i] = await photo(0, 0, r - x, end - y);
        else {
          // bigger than the window: taken window by window
          const W = Math.round(r - x),
            H = Math.round(end - y),
            parts = [];
          for (let top = 0; top < H; top += height)
            for (let left = 0; left < W; left += width)
              parts.push({
                left,
                top,
                input: await photo(
                  left,
                  top,
                  Math.min(width, W - left),
                  Math.min(height, H - top),
                ),
              });
          sc.images[l.i] = await sharp({
            create: {
              width: W,
              height: H,
              channels: 4,
              background: { r: 0, g: 0, b: 0, alpha: 0 },
            },
          })
            .composite(parts)
            .png()
            .toBuffer();
        }
        await p.evaluate((i) => {
          const e = document.querySelector(`[data-mx="${i}"]`);
          if (window.__was === null) e.removeAttribute("style");
          else e.setAttribute("style", window.__was);
          e.classList.remove("mx-on");
          document.documentElement.classList.remove("mx-out");
        }, l.i);
      }
      await p.evaluate(() => {
        document.documentElement.classList.remove("mx-solo", "mx-shoot");
        document
          .querySelectorAll("[data-mx]")
          .forEach((e) => e.removeAttribute("data-mx"));
      });
    };
    onStep({ at: "watch" }, 0.15);
    const look = async (y) => {
      if (!onShot) return;
      const full = await p.screenshot({ type: "jpeg", quality: 80 });
      onShot(await sharp(full).resize(720).jpeg({ quality: 72 }).toBuffer(), y);
    };
    // an early look, so there's something to see while it loads
    const early = onShot ? Math.min(intro, 1.2) : 0;
    if (early) {
      await run(early * hz);
      await look(0);
    }
    let f = await run((intro - early) * hz);
    await look(0);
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
        if (y <= 0 || Date.now() - t0 > budget) break;
        onStep(
          { at: "scroll", n: k + 1, of: ys.length },
          0.3 + (0.55 * k) / ys.length,
        );
        const f0 = f - 1;
        await p.evaluate(async (y) => {
          scrollTo({ top: y, behavior: "instant" });
          dispatchEvent(new Event("scroll"));
          await __clock.breathe(60);
        }, y);
        f = await run(stay * hz, quiet * hz);
        await look(y);
        await shoot(y, f0 + Math.round(skip * hz), f - 1);
      }
    }
    onStep({ at: "timing" }, 0.9);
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
