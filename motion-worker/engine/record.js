const fs = require("fs"),
  path = require("path");
const { chromium } = require("playwright-core");
const sharp = require("sharp");
const { pick } = require("./scene"),
  { find, aim } = require("./touch"),
  { filled } = require("./filled");
// inside the site's build this file is somewhere else, the scripts for the page are not
const here = [__dirname, path.join(process.cwd(), "motion-worker/engine")].find(
  (d) => fs.existsSync(path.join(d, "clock.js")),
);
const src = (f) => fs.readFileSync(path.join(here, f), "utf8");

/** elements in the first frame count from here, in the second from twice this */
const INDOORS = 1e5;

/** Goes on at the same speed from beginning to end. */
const ticks = (T, end) => {
  const a = T[0],
    b = T.at(-1);
  if (T.length < 60 || b[0] < end - 30 || b[0] - a[0] < end * 0.5) return false;
  const [m, n] = [T[T.length >> 2], T[(T.length * 3) >> 2]],
    pace = (n[1] - m[1]) / (n[0] - m[0]),
    speeds = [];
  for (let k = 1; k < T.length; k++)
    if (T[k][0] > T[k - 1][0])
      speeds.push((T[k][1] - T[k - 1][1]) / (T[k][0] - T[k - 1][0]));
  return (
    pace !== 0 &&
    speeds.filter((s) => Math.abs(s - pace) < Math.abs(pace) * 0.02).length >
      speeds.length * 0.85
  );
};

/** Runs in the page. Some sites have somebody at the door who only lets people in. */
const doorman = (status) => {
  const body = document.body?.innerText ?? "",
    says = `${document.title}\n${body.slice(0, 1500)}`;
  if (
    document.querySelector(
      '#challenge-form,#challenge-running,#cf-challenge-running,#px-captcha,[class*="cf-turnstile"],script[src*="/cdn-cgi/challenge-platform/h/"],iframe[src*="captcha-delivery"],iframe[src*="_Incapsula_Resource"]',
    ) &&
    body.length < 1500
  )
    return true;
  const refused = [401, 403, 406, 429, 503].includes(status);
  return (
    body.length < 2500 &&
    (refused || body.length < 700) &&
    /just a moment|attention required|access (to this page has been )?denied|verify(ing)? (that )?you('re| are)( not a)?|are you a (robot|human)|unusual traffic|enable javascript and cookies|checking your browser|request (was )?blocked|you have been blocked|pardon our interruption|security check/i.test(
      says,
    )
  );
};

/** Numbers in a canvas can be of any size, so they're measured against how far each of them ever goes. */
const measure = (dump, end) => {
  for (const [k, all] of [dump.tracks, dump.swept ?? {}].flatMap(
    Object.entries,
  )) {
    const [i, prop] = k.split("|"),
      { span, drawn } = dump.els[i];
    if (!drawn || !prop.startsWith("gl.")) continue;
    const unit = span[prop][1] - span[prop][0] || 1;
    (dump.els[i].unit ||= {})[prop] = unit;
    for (const s of all) s[1] /= unit;
  }
  // a clock that a shader reads the time from isn't a movement
  for (const [k, T] of Object.entries(dump.tracks))
    if (/\|gl\./.test(k) && ticks(T, end)) delete dump.tracks[k];
};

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
async function visit(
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
    // how many things to hover and to click, at most
    touch = [3, 2],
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
    // how much of the page there was, how much of it was looked at, and what there was no time for
    const seen = { width, height, page: height, to: height },
      short = [];
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
    p.on("dialog", (d) => d.dismiss().catch(() => {}));
    await p.addInitScript(src("clock.js"));
    await p.addInitScript(src("sampler.js"));
    if (drawings) await p.addInitScript(src("drawings.js"));
    else await p.addInitScript(src("drawn.js"));
    const keep = drawings && { select: drawings, scale: drawingScale };
    onStep({ at: "open" }, 0.05);
    const answer = await p.goto(url, { waitUntil: "load", timeout: 25000 });
    // The clock stands still until the first step, so nothing is missed while the page gets its scripts together.
    await p.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
    const title = await p.title();
    if (await p.evaluate(doorman, answer?.status() ?? 200))
      throw new Error("ROBOTS");
    // From here on it stays on this page. A 204 leaves everything as it is, a refusal would show an error page.
    let onward;
    const cdp = await ctx.newCDPSession(p),
      main = (await cdp.send("Page.getFrameTree")).frameTree.frame.id;
    cdp.on("Fetch.requestPaused", ({ requestId, frameId, request }) => {
      if (frameId === main) onward ??= request.url;
      cdp
        .send(
          ...(frameId === main
            ? ["Fetch.fulfillRequest", { requestId, responseCode: 204 }]
            : ["Fetch.continueRequest", { requestId }]),
        )
        .catch(() => {});
    });
    await cdp.send("Fetch.enable", {
      patterns: [{ resourceType: "Document" }],
    });
    await p.evaluate(async () => {
      await Promise.race([document.fonts.ready, __clock.breathe(3000)]);
      window.__f = 0;
      __clock.seek(0);
      __sample(window.__f++);
    });
    // Frames have a page of their own in them, with its own clock. Those keep up with the one around them.
    const kids = [],
      met = new Set([p.mainFrame()]);
    const adopt = async (f) => {
      for (const frame of p.frames()) {
        if (met.has(frame) || kids.length >= 4) continue;
        met.add(frame);
        try {
          const el = await frame.frameElement(),
            box = await el.boundingBox();
          if (!box || box.width < 60 || box.height < 40) continue;
          const there = await frame.evaluate((f) => {
            if (!window.__sample || !document.body) return false;
            window.__f = f;
            __clock.seek(0);
            __sample(window.__f++);
            return true;
          }, f);
          if (there) kids.push({ frame, el });
        } catch {
          // gone again already
        }
      }
    };
    await adopt(0);
    const run = async (n, still) => {
      const f = await alone(n, still);
      await Promise.all(
        kids.map((kid) =>
          kid.frame
            .evaluate(
              async ([to, dt]) => {
                let rolling = window.__film?.start(to - window.__f);
                for (let k = 0; window.__f < to; k++) {
                  if (rolling && k % __film.every === 0)
                    rolling = __film.step(window.__f, () => __clock.step(dt));
                  else __clock.step(dt);
                  await __clock.breathe(0);
                  __sample(window.__f++);
                }
              },
              [f, 1000 / hz],
            )
            .catch(() => kids.splice(kids.indexOf(kid), 1)),
        ),
      );
      await adopt(f);
      return f;
    };
    const alone = (n, still) =>
      p.evaluate(
        async ([n, still, dt, keep, every]) => {
          let quiet = 0,
            last = -1;
          const film = !keep && window.__film?.start(n);
          let rolling = film;
          for (let k = 0; k < n; k++) {
            if (rolling && k % __film.every === 0)
              rolling = __film.step(window.__f, () => __clock.step(dt));
            else __clock.step(dt);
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
    // how many pictures there may still be of things only a picture can show
    let film = 48;
    /**
     * A shadow, a gradient, a morph, a fold: nothing that can be done to one photo. It's put in every position between
     * the first and the last instead, and photographed in each.
     */
    const poses = async (l, sc) => {
      const looks = l.props.filter((q) => /^(css|attr)\./.test(q)),
        n = Math.min(12, film);
      if (!looks.length || l.part || n < 4 || sc.by === "scroll") return false;
      const got = await p.evaluate(
        async ([i, looks, f0, f1, n]) => {
          const { e } = __els[i],
            all = looks.map((q) => {
              const a = __lookAt(i, q, f0);
              let b = __lookAt(i, q, f1);
              // there and back: as far as it went
              const far = (v) =>
                v.reduce((s, x, k) => s + Math.abs(x - a[k]), 0);
              if (far(b) < 0.02)
                for (let f = f0; f <= f1; f += 4) {
                  const c = __lookAt(i, q, f);
                  if (far(c) > far(b)) b = c;
                }
              return { q, a, b, was: e.getAttribute(q.slice(5)) };
            });
          window.__was = e.getAttribute("style");
          const set = (k, v) => e.style.setProperty(k, v, "important");
          set("transition", "none");
          if (getComputedStyle(e).opacity !== "1") set("opacity", "1");
          window.__pose = (k) => {
            for (const { q, a, b } of all) {
              const v = __lookText(
                i,
                q,
                a.map((x, m) => x + ((b[m] ?? x) - x) * k),
              );
              if (q.startsWith("css.")) set(q.slice(4), v);
              else e.setAttribute(q.slice(5), v);
            }
          };
          window.__unpose = () => {
            for (const { q, was } of all)
              if (q.startsWith("attr.")) e.setAttribute(q.slice(5), was);
            e.offsetWidth;
            if (window.__was === null) e.removeAttribute("style");
            else e.setAttribute("style", window.__was);
            e.classList.remove("mx-on");
          };
          const rects = [];
          for (let k = 0; k < n; k++) {
            __pose(k / (n - 1));
            const r = e.getBoundingClientRect();
            rects.push([r.left, r.top, r.width, r.height]);
          }
          e.classList.add("mx-on");
          return {
            rects,
            ends: all.map(({ q, a, b }) => [q, a, b]),
          };
        },
        [l.i, looks, sc.f0, sc.f1, n],
      );
      const { rects, ends } = got,
        last = rects[n - 1],
        slides =
          looks.every((q) =>
            /\.(left|top|right|bottom|margin.*|inset.*|offset-distance|cx|cy|x|y)$/.test(
              q,
            ),
          ) &&
          rects.every(
            (r) =>
              Math.abs(r[2] - last[2]) < 0.6 && Math.abs(r[3] - last[3]) < 0.6,
          );
      l.look = { p: looks, ends };
      if (slides) {
        l.look.slide = rects.map((r) => [r[0] - last[0], r[1] - last[1]]);
        await p.evaluate(() => __unpose());
        // one photo will do
        return false;
      }
      const room = looks.some((q) => /shadow|outline/.test(q)) ? 90 : 8,
        x = Math.max(0, Math.floor(Math.min(...rects.map((r) => r[0])) - room)),
        y = Math.max(0, Math.floor(Math.min(...rects.map((r) => r[1])) - room)),
        w =
          Math.min(
            width,
            Math.ceil(Math.max(...rects.map((r) => r[0] + r[2])) + room),
          ) - x,
        h =
          Math.min(
            height,
            Math.ceil(Math.max(...rects.map((r) => r[1] + r[3])) + room),
          ) - y;
      if (w < 3 || h < 3 || w * h > width * height * 0.8) {
        await p.evaluate(() => __unpose());
        l.look = undefined;
        return false;
      }
      film -= n;
      l.look.photos = [];
      for (let k = 0; k < n; k++) {
        await p.evaluate((k) => __pose(k), k / (n - 1));
        l.look.photos.push(
          await p.screenshot({
            type: "png",
            omitBackground: true,
            clip: { x, y, width: w, height: h },
          }),
        );
      }
      await p.evaluate(() => __unpose());
      l.rect = { x, y, r: x + w, b: y + h };
      return true;
    };
    /** What moves inside a frame, in the places it has in the window. */
    const indoors = async (kid, n, f0, f1) => {
      try {
        const at = await kid.el.evaluate((e) => {
          const b = e.getBoundingClientRect(),
            up = e.closest("[data-mx]");
          return {
            x: b.x + e.clientLeft,
            y: b.y + e.clientTop,
            width: e.clientWidth,
            height: e.clientHeight,
            up: up ? +up.getAttribute("data-mx") : null,
            path:
              ["#" + CSS.escape(e.id), "." + [...e.classList].join(".")]
                .filter((q) => q.length > 1)
                .find((q) => document.querySelectorAll(q).length === 1) ??
              (e.getAttribute("src")
                ? `iframe[src="${e.getAttribute("src")}"]`
                : "iframe"),
          };
        });
        // whole and in the window, or there's nothing to photograph
        if (
          at.width < 60 ||
          at.x < 0 ||
          at.y < 0 ||
          at.x + at.width > width ||
          at.y + at.height > height
        )
          return [];
        kid.box = at;
        const list = await kid.frame.evaluate(pick, { f0, f1, max: 12 }),
          films = await kid.frame.evaluate(
            ([ids, f0, f1]) => window.__film?.take(ids, f0, f1) ?? [],
            [list.filter((l) => !l.drawn).map((l) => l.i), f0, f1],
          ),
          id = (i) => i + n * INDOORS,
          move = (v) => v && [v[0] + at.x, v[1] + at.y],
          slide = (b) => ({
            x: b.x + at.x,
            r: b.r + at.x,
            y: b.y + at.y,
            b: b.b + at.y,
          }),
          edge = {
            x: at.x,
            y: at.y,
            r: at.x + at.width,
            b: at.y + at.height,
          },
          cut = (a, b) => ({
            x: Math.max(a.x, b.x),
            y: Math.max(a.y, b.y),
            r: Math.min(a.r, b.r),
            b: Math.min(a.b, b.b),
          });
        kid.films = films.map((d) => ({
          ...d,
          i: id(d.i),
          parent: d.parent === null ? at.up : id(d.parent),
          rect: [d.rect[0] + at.x, d.rect[1] + at.y, d.rect[2], d.rect[3]],
          clip: edge,
          frame: at.path,
        }));
        return list.map((l) => ({
          ...l,
          i: id(l.i),
          canvas: l.canvas === undefined ? undefined : id(l.canvas),
          frame: at.path,
          parent: l.parent === null ? at.up : id(l.parent),
          rect: slide(l.rect),
          clip: l.clip ? cut(slide(l.clip), edge) : edge,
          origin: move(l.origin),
          pivot: l.pivot && {
            ...l.pivot,
            origin: move(l.pivot.origin),
            rest: move(l.pivot.rest),
          },
          box: l.box && [l.box[0] + at.x, l.box[1] + at.y, l.box[2], l.box[3]],
          ways: l.ways.map(([sel, m]) => [sel, m.map(id)]),
        }));
      } catch {
        return [];
      }
    };
    /** Films the canvases of a scene that follows the scroll, from a number of places along the way. */
    const along = ({ y, f0, f1, step }) =>
      p.evaluate(
        async ([y, f0, f1, step]) => {
          if (!window.__film?.start(1)) return;
          const n = 16;
          for (let k = 0; k <= n; k++) {
            const f = Math.round(f0 + ((f1 - f0) * k) / n);
            scrollTo({ top: f * step, behavior: "instant" });
            dispatchEvent(new Event("scroll"));
            await __clock.breathe(18);
            for (let t = 0; t < 1200; t += 100) __clock.step(100);
            if (!__film.step(f, () => __clock.step(100))) break;
          }
          scrollTo({ top: y, behavior: "instant" });
          dispatchEvent(new Event("scroll"));
          await __clock.breathe(18);
          for (let t = 0; t < 2000; t += 100) __clock.step(100);
        },
        [y, f0, f1, step],
      );
    const shoot = async (y, f0, f1, more) => {
      const sc = { y, f0, f1, width, height, layers: [], images: {}, ...more };
      scenes.push(sc);
      if (!layers) return;
      await p.evaluate(() => __findSmooth());
      sc.layers = await p.evaluate(pick, {
        f0,
        f1,
        max: maxLayers,
        swept: sc.by === "scroll" ? sc.only : undefined,
        not: sc.not,
      });
      delete sc.only;
      delete sc.not;
      // what's inside a canvas has no picture of its own, the canvas gets filmed as a whole
      sc.things = sc.layers.filter((l) => l.drawn);
      sc.layers = sc.layers.filter((l) => !l.drawn);
      if (sc.who && !sc.layers.length && !sc.things.length) return scenes.pop();
      if (!keep) {
        if (sc.by === "scroll" && sc.things.length) await along(sc);
        sc.drawings = await p.evaluate(
          ([ids, f0, f1]) => window.__film?.take(ids, f0, f1),
          [sc.layers.map((l) => l.i), f0, f1],
        );
      }
      const inside = new Map(),
        dressed = new Set();
      if (!sc.by && !sc.wheel)
        for (const [n, kid] of kids.entries())
          for (const l of await indoors(kid, n + 1, f0, f1)) {
            if (!l.drawn) inside.set(l.i, kid);
            (l.drawn ? sc.things : sc.layers).push(l);
          }
      for (const kid of kids) {
        if (kid.films?.length) {
          (sc.drawings ??= []).push(...kid.films);
          dressed.add(kid);
        }
        kid.films = undefined;
      }
      if (keep) {
        sc.drawings = await p.evaluate(
          (ids) => __takeDrawings(ids),
          sc.layers.map((l) => l.i),
        );
        await p.addStyleTag({
          content: `html.mx-shoot :is(${drawings}){visibility:hidden!important}`,
        });
      }
      const cls = (c, on, where = p) =>
        where.evaluate(
          ([c, on]) => document.documentElement.classList.toggle(c, on),
          [c, on],
        );
      const within = [...new Set([...inside.values(), ...dressed])];
      // what moves in there stays out of every picture but its own
      for (const kid of within) await cls("mx-plate", true, kid.frame);
      await cls("mx-shoot", true);
      await cls("mx-plate", true);
      sc.images.plate = await p.screenshot({ type: "png" });
      await cls("mx-plate", false);
      await cls("mx-solo", true);
      const filmed = new Set(keep ? [] : sc.drawings?.map((d) => d.i));
      for (const l of sc.layers) {
        if (filmed.has(l.i)) continue;
        const kid = inside.get(l.i),
          on = kid?.frame ?? p,
          i = l.i % INDOORS,
          view = kid?.box ?? { x: 0, y: 0, width, height };
        if (kid) {
          await kid.el.evaluate((e) => e.classList.add("mx-on"));
          await cls("mx-plate", false, on);
          await cls("mx-solo", true, on);
        } else if (await poses(l, sc)) continue;
        // slides the page so that a layer lying past the edge of the screen can be photographed
        const { x, y, r, b: end } = l.rect,
          past = (a, b, from, size) =>
            a < from ? from - a : b > from + size ? from + size - b : 0,
          wide = r - x > view.width,
          tall = end - y > view.height,
          dx = wide ? view.x - x : past(x, r, view.x, view.width),
          dy = tall ? view.y - y : past(y, end, view.y, view.height),
          out = dx !== 0 || dy !== 0;
        const k = await on.evaluate(
          ([i, out, whole]) => {
            const root = document.documentElement,
              { e, pseudo } = __els[i],
              set = (k, v) => e.style.setProperty(k, v, "important");
            if (pseudo) {
              e.classList.add(`mx-only${pseudo.replace("::", "-")}`);
              window.__was = e.getAttribute("style");
              return 1;
            }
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
            i,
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
            await on.evaluate(
              ([i, x, y]) =>
                __els[i].e.style.setProperty(
                  "translate",
                  `${x}px ${y}px`,
                  "important",
                ),
              [i, (dx - left) / k, (dy - top) / k],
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
          for (let top = 0; top < H; top += view.height)
            for (let left = 0; left < W; left += view.width)
              parts.push({
                left,
                top,
                input: await photo(
                  left,
                  top,
                  Math.min(view.width, W - left),
                  Math.min(view.height, H - top),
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
        await on.evaluate((i) => {
          const e = __els[i].e;
          if (window.__was === null) e.removeAttribute("style");
          else e.setAttribute("style", window.__was);
          e.classList.remove("mx-on", "mx-only-before", "mx-only-after");
          document.documentElement.classList.remove("mx-out");
        }, i);
        if (kid) {
          await kid.el.evaluate((e) => e.classList.remove("mx-on"));
          await cls("mx-solo", false, on);
          await cls("mx-plate", true, on);
        }
      }
      for (const where of [p, ...within.map((kid) => kid.frame)])
        await where.evaluate(() => {
          document.documentElement.classList.remove(
            "mx-solo",
            "mx-shoot",
            "mx-plate",
          );
          __els.forEach((o) => {
            o.e.removeAttribute("data-mx");
            o.e.classList.remove("mx-has-before", "mx-has-after");
          });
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
    // It was only the doorstep, and what they typed leads somewhere else.
    if (onward && onward.split("#")[0] !== p.url().split("#")[0])
      throw Object.assign(new Error("ONWARD"), { onward });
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
              // scroll-timeline only notices once the browser has drawn, and shows it in the frame after
              if (linked) await __clock.frames(2);
              else await __clock.breathe(12);
            },
            linked = document
              .getAnimations()
              .some((a) => a.timeline && a.timeline !== document.timeline);
          const wait = async (ms) => {
            for (let t = 0; t < ms; t += 100) __clock.step(100);
            await __clock.breathe(0);
          };
          const S = __sweep;
          S.start();
          await go(0);
          // whoever hears about the scroll late still has to catch up, and would look like it moves by itself
          await __clock.frames(3);
          await wait(2500);
          await __clock.frames(2);
          await wait(1200);
          S.restless(true);
          // whatever still moves up here moves by itself
          for (let k = 0; k < 3; k++) {
            await wait(300);
            S.ignore(S.restless());
          }
          const real = __clock.real.now();
          let k = 0;
          // on a slow machine it takes bigger steps, but it always gets to the bottom
          let last = -1,
            skipped = 0;
          for (;;) {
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
            if (k >= n) break;
            const gone = __clock.real.now() - real,
              each = gone / (k + 1 - (skipped += k - last - 1)),
              room = Math.max(1, (late - gone) / each);
            last = k;
            k = Math.min(n, k + Math.min(6, Math.ceil((n - k) / room)));
          }
          return { frames: n + 1, linked: S.done(), pins: S.pins() };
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
          { by: "scroll", at: y / step, step, only: mine.map((l) => l.i) },
        );
      }
      await p.evaluate(async () => {
        scrollTo({ top: 0, behavior: "instant" });
        dispatchEvent(new Event("scroll"));
        await __clock.breathe(30);
        for (let t = 0; t < 1500; t += 100) __clock.step(100);
      });
    };
    /** Hovers and clicks, one thing at a time, and records what comes of it. */
    const hold = () => p.evaluate(() => __clock.hold());
    const settle = (ms) =>
      p.evaluate(async (ms) => {
        await __clock.frames(2);
        for (let t = 0; t < ms; t += 50) __clock.step(50);
        await __clock.frames(1);
      }, ms);
    const hands = async () => {
      const late = () => Date.now() - t0 > budget;
      if (late()) return void (touch.some(Boolean) && short.push("mouse"));
      const list = await p.evaluate(find, { max: 6 });
      if (!list.length) return;
      // somebody else's page: nothing may be sent, and nobody goes anywhere
      const home = p.url();
      await p.route("**/*", (r) =>
        /^(GET|HEAD)$/.test(r.request().method())
          ? r.continue()
          : r.request().isNavigationRequest()
            ? r.fulfill({ status: 204 })
            : r.abort(),
      );
      ctx.on("page", (other) => other !== p && other.close().catch(() => {}));
      const left = { hover: touch[0], click: touch[1] };
      let n = 0;
      for (const [k, how] of list.entries()) {
        if (!left[how]) continue;
        if (late()) {
          short.push("mouse");
          break;
        }
        await p.mouse.move(0, 0);
        const spot = await p.evaluate(aim, k);
        if (!spot) continue;
        onStep(
          { at: how, x: spot.x / width, y: spot.y / height },
          0.84 + 0.01 * Math.min(5, n),
        );
        // it's under the mouse before the click as well, and that has a scene of its own
        if (how === "click") {
          await hold();
          await p.mouse.move(spot.x, spot.y);
          await settle(1200);
        }
        // what's moving already has nothing to do with it
        const from = await p.evaluate(() =>
          Object.fromEntries(
            Object.entries(__tracks).map(([k, T]) => [k, T.length]),
          ),
        );
        await run(3);
        const idle = await run(24),
          not = await p.evaluate(
            ([was, f]) => [
              ...new Set(
                Object.entries(__tracks)
                  .filter(
                    ([k, T]) =>
                      T.length > (was[k] ?? 0) && T[T.length - 1][0] > f,
                  )
                  .map(([k]) => +k.split("|")[0]),
              ),
            ],
            [from, idle - 20],
          );
        const before = await p.evaluate(() => (__hidden(), __moved())),
          f0 = idle;
        await hold();
        if (how === "hover") await p.mouse.move(spot.x, spot.y);
        else await p.mouse.click(spot.x, spot.y);
        await p.evaluate(async () => {
          await __clock.frames(2);
          await __clock.crossed();
          // held at the very start of whatever has begun
          __sample(window.__f++);
        });
        // a first look, most things don't answer at all
        f = await run(0.25 * hz);
        const answers = (await p.evaluate(() => __moved())) - before > 3;
        if (answers) {
          f = await run(stay * hz, quiet * hz);
          await shoot(spot.scroll, f0, f - 1, { by: how, who: spot.who, not });
          if (scenes.at(-1)?.f0 === f0) {
            left[how]--;
            n++;
            await look(spot.scroll);
          }
        }
        // back to how it was
        if (how === "click" && answers) {
          const open = await p.evaluate(() => __moved());
          await p.keyboard.press("Escape").catch(() => {});
          await run(0.2 * hz);
          const closed = (await p.evaluate(() => __moved())) - open > 3;
          await settle(900);
          const again = !closed && (await p.evaluate(aim, k));
          if (again) {
            await hold();
            await p.mouse.click(again.x, again.y);
          }
          if (p.url() !== home)
            await p.evaluate((u) => history.replaceState(null, "", u), home);
        }
        await p.mouse.move(0, 0);
        await settle(1200);
        f = await run(2);
      }
      await p.unroute("**/*");
    };
    if (stops) {
      const H = await p.evaluate(
        () => document.documentElement.scrollHeight - innerHeight,
      );
      seen.page = Math.max(height, H + height);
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
        if (y <= 0) break;
        if (began - t0 + one * 0.6 > forStops) {
          short.push("scroll");
          break;
        }
        seen.to = Math.min(seen.page, y + height);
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
            let rolling = window.__film?.start(312);
            for (let k = 1; k <= 15; k++) {
              scrollTo({
                top: from + ((y - from) * k) / 15,
                behavior: "instant",
              });
              dispatchEvent(new Event("scroll"));
              await __clock.breathe(18);
              scan.push([window.__f, Math.round(scrollY)]);
              for (let j = 0; j < 3; j++) {
                if (rolling && !j && k % 3 === 0)
                  rolling = __film.step(window.__f, () => __clock.step(dt));
                else __clock.step(dt);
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
        // whatever it lands on has nothing to do with the wheel
        await hold();
        await p.mouse.move(width / 2, height / 2);
        await settle(1200);
        f = await run(3);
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
      if (follow && H > 40 && Date.now() - t0 >= budget) short.push("follow");
      else if (follow && H > 40) {
        onStep({ at: "follow" }, 0.82);
        const far = Math.min(H, (ys.at(-1) ?? 0) + height * 1.5);
        await sweep(far);
      }
    }
    const placesOf = () =>
      p.evaluate(() => {
        const who = new Set(
          [...Object.keys(__tracks), ...Object.keys(window.__swept || {})].map(
            (k) => +k.split("|")[0],
          ),
        );
        return Object.fromEntries([...who].map((i) => [i, __places(i)]));
      });
    // where everything that moved lies on the page, to tell what set it off
    let places = stops && layers ? await placesOf() : {};
    if (stops && layers && touch[0] + touch[1] > 0) {
      await hands();
      places = { ...(await placesOf()), ...places };
    }
    onStep({ at: "timing" }, 0.9);
    const dump = await p.evaluate(() => __dump());
    measure(dump, f);
    // the frames' elements come after the page's own
    for (const [n, kid] of kids.entries()) {
      const more = await kid.frame.evaluate(() => __dump()).catch(() => null),
        first = dump.els.length,
        id = (i) =>
          Math.floor(i / INDOORS) === n + 1 ? first + (i % INDOORS) : i;
      for (const sc of scenes) {
        for (const what of ["layers", "things", "drawings"])
          sc[what] = sc[what]?.filter((l) => more || id(l.i) === l.i);
        for (const l of [...(sc.things ?? []), ...(sc.drawings ?? [])]) {
          l.i = id(l.i);
          if (l.canvas !== undefined) l.canvas = id(l.canvas);
          if (l.parent != null) l.parent = id(l.parent);
          if (l.frame) l.ways = l.ways?.map(([sel, m]) => [sel, m.map(id)]);
        }
        for (const l of sc.layers) {
          if (sc.images[l.i]) {
            const picture = sc.images[l.i];
            delete sc.images[l.i];
            sc.images[id(l.i)] = picture;
          }
          l.i = id(l.i);
          if (l.parent !== null) l.parent = id(l.parent);
          if (l.frame) l.ways = l.ways.map(([sel, m]) => [sel, m.map(id)]);
        }
      }
      if (!more) continue;
      measure(more, f);
      for (const e of more.els)
        dump.els.push({ ...e, up: e.up < 0 ? -1 : e.up + first });
      for (const what of ["tracks", "still"])
        for (const [k, T] of Object.entries(more[what])) {
          const [i, prop] = k.split("|");
          dump[what][`${+i + first}|${prop}`] = T;
        }
    }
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
        tracks: Object.fromEntries(
          Object.entries(dump.swept).map(([k, T]) => [k, filled(T)]),
        ),
        still: dump.sweptStill,
        els: dump.els,
      },
      pace: PACE,
      places,
      kept: !!keep,
      seen: short.length ? { ...seen, short } : seen,
    };
  } finally {
    await b.close();
  }
}
/** Opens the page and watches it. Goes along once if the page sends everybody somewhere else. */
const record = async (url, options = {}) => {
  const began = Date.now();
  try {
    return await visit(url, options);
  } catch (e) {
    if (!/^https?:/.test(e.onward)) throw e;
    const { budget = Infinity } = options;
    return visit(e.onward, {
      ...options,
      budget: budget - (Date.now() - began),
    });
  }
};
module.exports = { record };
