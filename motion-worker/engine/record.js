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
/** How far one step of the slow scroll goes, and how many of its pixels count as a second on the sheet. */
const PACE = 450;
const FILTERS =
  /^(blur|brightness|contrast|grayscale|saturate|sepia|invert|hue-rotate)$/;
// Records a page as a list of scenes: the load, one per scroll stop, then whatever follows the scroll.
async function record(
  url,
  {
    width = 1440,
    height = 900,
    intro = 4,
    hz = 120,
    stops = true,
    maxStops = 6,
    // look for what follows the scroll, in at most this many places
    follow = 3,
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
    // draws 3D once, for the picture
    const develop = async () => {
      await p.evaluate(async () => {
        __clock.draw(true);
        __clock.step(0);
        await __clock.breathe(30);
        __clock.draw(false);
      });
    };
    const shoot = async (y, f0, f1, more) => {
      const sc = { y, f0, f1, width, height, layers: [], images: {}, ...more };
      scenes.push(sc);
      if (!layers) return;
      sc.layers = await p.evaluate(pick, {
        f0,
        f1,
        max: maxLayers,
        swept: sc.by === "scroll" ? sc.only : undefined,
      });
      delete sc.only;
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
          ([i, out, whole]) => {
            const root = document.documentElement,
              e = document.querySelector(`[data-mx="${i}"]`),
              set = (k, v) => e.style.setProperty(k, v, "important");
            e.classList.add("mx-on");
            root.classList.toggle("mx-out", out);
            window.__was = e.getAttribute("style");
            // photographed whole: the recording says how much of it shows, and when
            const s = getComputedStyle(e);
            if (s.opacity !== "1") set("opacity", "1");
            for (const k of whole) set(k, "none");
            if (parseFloat(s.strokeDashoffset)) set("stroke-dashoffset", "0");
            if (!out) return 1;
            const a = e.getBoundingClientRect();
            set("translate", "100px 0");
            // the layer may sit inside something scaled
            return (e.getBoundingClientRect().x - a.x) / 100 || 1;
          },
          [
            l.i,
            out,
            [
              l.props.includes("clip") && "clip-path",
              l.props.some((p) => FILTERS.test(p)) && "filter",
            ].filter(Boolean),
          ],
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
    const gl = await p.evaluate(() =>
      [...document.querySelectorAll("canvas")].some(
        (c) => c.width * c.height > 1e4,
      ),
    );
    const look = async (y) => {
      if (gl) await develop();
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
    let swept;
    /** Goes down the page slowly, waiting at every step until things settle, and reads what has changed. */
    const sweep = async (far) => {
      const step = Math.min(90, Math.max(45, Math.ceil(far / 90))),
        n = Math.floor(far / step);
      const found = await p.evaluate(
        async ([step, n, late]) => {
          const go = async (y) => {
            scrollTo({ top: y, behavior: "instant" });
            dispatchEvent(new Event("scroll"));
            await __clock.breathe(12);
          };
          const wait = async (ms) => {
            for (let t = 0; t < ms; t += 100) __clock.step(100);
            await __clock.breathe(0);
          };
          const S = __sweep;
          S.start();
          await go(0);
          await wait(2500);
          S.restless(true);
          // whatever still moves up here moves by itself
          for (let k = 0; k < 3; k++) {
            await wait(300);
            S.ignore(S.restless());
          }
          const real = __clock.real.now();
          let k = 0;
          for (; k <= n; k++) {
            await go(k * step);
            await wait(900);
            S.restless(true);
            for (let j = 0; j < 8; j++) {
              await wait(200);
              const still = S.restless();
              if (!still.length) break;
              if (j === 7) S.ignore(still);
            }
            S.read(k);
            if (__clock.real.now() - real > late) break;
          }
          return { frames: k, linked: S.done(), pins: S.pins() };
        },
        [step, n, Math.max(4000, Math.min(12000, budget - (Date.now() - t0)))],
      );
      swept = { step, hz: PACE / step, ...found };
      const list = Object.entries(found.linked).map(([k, [a, b]]) => ({
        i: +k.split("|")[0],
        a: a * step,
        b: b * step,
      }));
      // as few places to stop at as it takes to see all of them at work
      const each = new Map();
      for (const l of list) {
        const e = each.get(l.i);
        if (e) {
          e.a = Math.min(e.a, l.a);
          e.b = Math.max(e.b, l.b);
        } else each.set(l.i, l);
      }
      let left = [...each.values()];
      for (let k = 0; left.length && k < follow; k++) {
        const fits = (y) =>
          left.filter((l) => {
            const mid = (l.a + l.b) / 2;
            return Math.abs(mid - y) < height * 0.45;
          });
        const best = left
          .map((l) => Math.round(Math.min((l.a + l.b) / 2, far)))
          .map((y) => [fits(y).length, y])
          .sort((a, b) => b[0] - a[0] || a[1] - b[1])[0];
        const mine = fits(best[1]);
        if (!mine.length) break;
        left = left.filter((l) => !mine.includes(l));
        const y = best[1];
        await p.evaluate(async (y) => {
          scrollTo({ top: y, behavior: "instant" });
          dispatchEvent(new Event("scroll"));
          await __clock.breathe(30);
          for (let t = 0; t < 2500; t += 100) __clock.step(100);
          await __clock.breathe(30);
        }, y);
        if (gl) await develop();
        await shoot(
          y,
          Math.floor(Math.min(...mine.map((l) => l.a)) / step),
          Math.min(
            found.frames,
            Math.ceil(Math.max(...mine.map((l) => l.b)) / step),
          ),
          { by: "scroll", at: y / step, only: mine.map((l) => l.i) },
        );
      }
      await p.evaluate(async () => {
        scrollTo({ top: 0, behavior: "instant" });
        dispatchEvent(new Event("scroll"));
        await __clock.breathe(30);
        for (let t = 0; t < 1500; t += 100) __clock.step(100);
      });
    };
    if (stops) {
      const H = await p.evaluate(
        () => document.documentElement.scrollHeight - innerHeight,
      );
      const step = Math.max(height * 0.75, 1);
      const ys = [];
      for (
        let y = step;
        H > 0 && y < H + step && ys.length < maxStops;
        y += step
      )
        ys.push(Math.round(Math.min(y, H)));
      // going down once more to see what follows the scroll takes a while, so some of the time is kept for that
      const forStops = budget - (follow ? Math.min(11000, budget * 0.33) : 0);
      let one = 0;
      for (const [k, y] of ys.entries()) {
        const began = Date.now();
        if (y <= 0 || began - t0 + one * 0.6 > forStops) break;
        onStep(
          { at: "scroll", n: k + 1, of: ys.length },
          0.3 + (0.55 * k) / ys.length,
        );
        // Down in small steps, so it shows at which point each animation is set off. Observers only notice when the
        // browser gets to draw, hence the short breaks.
        const f0 = f - 1;
        const { end, scan } = await p.evaluate(
          async ([y, dt]) => {
            const from = scrollY,
              scan = [];
            for (let k = 1; k <= 15; k++) {
              scrollTo({
                top: from + ((y - from) * k) / 15,
                behavior: "instant",
              });
              dispatchEvent(new Event("scroll"));
              await __clock.breathe(18);
              scan.push([window.__f, Math.round(scrollY)]);
              for (let j = 0; j < 3; j++) {
                __clock.step(dt);
                await __clock.breathe(0);
                __sample(window.__f++);
              }
            }
            return { end: window.__f, scan: [[scan[0][0] - 1, from], ...scan] };
          },
          [y, 1000 / hz],
        );
        f = await run(stay * hz, quiet * hz);
        await look(y);
        await shoot(y, f0 + Math.round(skip * hz), f - 1, { scan, end });
        one = Date.now() - began;
      }
      // Nothing to scroll: some pages take the wheel and move themselves.
      if (H <= 40 && ys.length === 0) {
        await p.mouse.move(width / 2, height / 2);
        for (let k = 0; k < Math.min(3, maxStops); k++) {
          if (Date.now() - t0 > budget) break;
          onStep({ at: "scroll", n: k + 1, of: 3 }, 0.3 + (0.55 * k) / 3);
          const before = await p.evaluate(() => __moved()),
            f0 = f - 1;
          for (let j = 0; j < 6; j++) {
            await p.mouse.wheel(0, 120);
            f = await run(3);
          }
          await p.waitForTimeout(40);
          f = await run(stay * hz, quiet * hz);
          // it doesn't listen, or it has come to its end
          if ((await p.evaluate(() => __moved())) - before < 3) break;
          await look(0);
          await shoot(0, f0, f - 1, { wheel: k + 1 });
        }
      }
      if (follow && H > 40 && Date.now() - t0 < budget) {
        onStep({ at: "follow" }, 0.82);
        const far = Math.min(H, (ys.at(-1) ?? 0) + height * 1.5);
        await sweep(far);
      }
    }
    onStep({ at: "timing" }, 0.9);
    const dump = await p.evaluate(() => __dump());
    // where everything that moved lies on the page, to tell what set it off
    const who = new Set(
      [...Object.keys(dump.tracks), ...Object.keys(swept?.linked || {})].map(
        (k) => +k.split("|")[0],
      ),
    );
    const places =
      stops && layers
        ? await p.evaluate(
            (list) => Object.fromEntries(list.map((i) => [i, __places(i)])),
            [...who],
          )
        : {};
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
      swept: swept && {
        ...swept,
        tracks: dump.swept,
        still: dump.sweptStill,
        els: dump.els,
      },
      pace: PACE,
      places,
    };
  } finally {
    await b.close();
  }
}
module.exports = { record };
