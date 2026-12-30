// The city page is plain JavaScript with its own bundle, so it shares nothing with the portfolio.
// node tbilisi/build.mjs           once
// node tbilisi/build.mjs --watch   while working on it, next to `npm run dev`
import { context } from "esbuild";

const page = await context({
  entryPoints: ["tbilisi/src/app.js"],
  outfile: "public/tbilisi/app.js",
  bundle: true,
  minify: true,
  format: "esm",
  logLevel: "info",
});

if (process.argv.includes("--watch")) await page.watch();
else {
  await page.rebuild();
  await page.dispose();
}
