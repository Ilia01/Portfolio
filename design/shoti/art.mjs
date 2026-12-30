// node design/shoti/art.mjs <NotoSansGeorgian-Black.woff2>   writes the pictures into public/motion/shoti-art
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../", import.meta.url).pathname;
const need = createRequire(`${root}motion-worker/package.json`);
const { buildSync } = need("esbuild"),
  { chromium } = need("playwright");
const js = buildSync({
  entryPoints: [`${root}design/shoti/art.ts`],
  bundle: true,
  write: false,
}).outputFiles[0].text;
const font = readFileSync(process.argv[2]).toString("base64");
const out = `${root}public/motion/shoti-art/`;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const page = await browser.newPage();
await page.setContent(
  `<style>@font-face{font-family:Georgian;font-weight:900;src:url(data:font/woff2;base64,${font})}</style>`,
);
await page.addScriptTag({ content: js });
for (const name of await page.evaluate(() => window.names)) {
  const url = await page.evaluate((n) => window.draw(n), name);
  writeFileSync(`${out}${name}.webp`, Buffer.from(url.split(",")[1], "base64"));
}
await browser.close();
