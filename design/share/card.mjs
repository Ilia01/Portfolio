// node design/share/card.mjs   writes src/app/motion/opengraph-image.png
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
const font = readFileSync(`${root}src/app/motion/sheet.woff2`, "base64");
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const page = await browser.newPage();
await page.setContent(
  `<style>@font-face{font-family:Sheet;font-weight:800;src:url(data:font/woff2;base64,${font})}</style>`,
);
await page.addScriptTag({ content: js });
const url = await page.evaluate(() => window.draw());
writeFileSync(
  `${root}src/app/motion/opengraph-image.png`,
  Buffer.from(url.split(",")[1], "base64"),
);
await browser.close();
