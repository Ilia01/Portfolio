// node design/share/card.mjs   writes the share picture and the icons in src/app/motion
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../", import.meta.url).pathname;
const need = createRequire(`${root}motion-worker/package.json`);
const { buildSync } = need("esbuild"),
  { chromium } = need("playwright");
const js = buildSync({
  entryPoints: [`${root}design/share/card.ts`],
  bundle: true,
  write: false,
}).outputFiles[0].text;
const font = readFileSync(`${root}src/app/motion/brush.woff2`, "base64");
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const page = await browser.newPage();
await page.setContent(
  `<style>@font-face{font-family:Brush;font-weight:800;src:url(data:font/woff2;base64,${font})}</style>`,
);
await page.addScriptTag({ content: js });
const put = (name, url) =>
  writeFileSync(
    `${root}src/app/motion/${name}.png`,
    Buffer.from(url.split(",")[1], "base64"),
  );
put("opengraph-image", await page.evaluate(() => window.draw()));
put("icon", await page.evaluate(() => window.icon(64, 0.18)));
put("apple-icon", await page.evaluate(() => window.icon(180, 0)));
await browser.close();
