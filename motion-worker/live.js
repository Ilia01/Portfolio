// Records a link someone typed on the page. Runs in the site's own function on Vercel, see src/app/api/motion.
const { record } = require("./engine/record"),
  { toSheet } = require("./engine/sheet"),
  { startGuard, vet, Refused } = require("./guard");

/** Couldn't be recorded. why is one of the reasons in src/lib/motion/steps.ts */
class Failed extends Error {
  constructor(why) {
    super(why);
    this.why = why;
  }
}

/** Vercel has no browser installed, so it brings a packed one along. Everywhere else Playwright's own is used. */
async function browser() {
  if (!process.env.VERCEL) return [{}];
  const packed = (await import("@sparticuz/chromium")).default;
  const { PATH, HOME, TMPDIR, LD_LIBRARY_PATH, FONTCONFIG_PATH } = process.env;
  const one = {
    executablePath: await packed.executablePath(),
    args: ["--no-zygote", "--font-render-hinting=none"],
    // the page's browser doesn't get to see the site's keys
    env: { PATH, HOME, TMPDIR, LD_LIBRARY_PATH, FONTCONFIG_PATH },
  };
  return [one, { ...one, args: [...one.args, "--single-process"] }];
}

function readLink(text) {
  let u;
  try {
    u = new URL(text);
  } catch {}
  if (!u || !/^https?:$/.test(u.protocol) || u.username || u.password)
    throw new Failed("link");
  return u;
}

/**
 * Opens the link and returns its sheet. Pictures go to onFile as they're made, and the sheet calls them "file:<name>".
 * It has `budget` ms to look around in, and `limit` ms before it gives up.
 */
async function recordLink(
  text,
  {
    onStep,
    onShot,
    onFile,
    signal,
    budget = 40000,
    limit = 66000,
    trust = [],
    upstream = process.env.MOTION_UPSTREAM_PROXY &&
      new URL(process.env.MOTION_UPSTREAM_PROXY),
  },
) {
  const u = readLink(text);
  try {
    const port = +(u.port || (u.protocol === "https:" ? 443 : 80));
    await vet(u.hostname, port, { trust, upstream });
  } catch (e) {
    throw new Failed(
      e instanceof Refused && /private|ports/.test(e.message)
        ? "private"
        : "closed",
    );
  }
  const guard = await startGuard({ trust, upstream });
  const stop = new AbortController();
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    stop.abort();
  }, limit);
  const left = () => stop.abort();
  signal?.addEventListener("abort", left, { once: true });
  try {
    onStep({ at: "camera" }, 0.03);
    const rec = await record(u.href, {
      intro: 3.5,
      layers: true,
      maxStops: 4,
      maxLayers: 28,
      budget,
      browsers: await browser(),
      proxy: guard.url,
      signal: stop.signal,
      onStep,
      onShot,
    });
    const save = async (name, bytes) => {
      await onFile(name, bytes);
      return `file:${name}`;
    };
    return await toSheet(rec, save, { fitFor: 14000 });
  } catch (e) {
    const m = String(e?.message);
    console.error("recording failed:", m.split("\n")[0].slice(0, 200));
    throw new Failed(
      late
        ? "late"
        : /^ROBOTS/.test(m)
          ? "robots"
          : /ERR_|Timeout/.test(m)
            ? "closed"
            : "broke",
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", left);
    guard.stop();
  }
}

module.exports = { recordLink, Failed };
