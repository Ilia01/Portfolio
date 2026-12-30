// Every named easing against GSAP's own, at 1001 points.
const path = require("path"),
  { buildSync } = require("esbuild"),
  { gsap } = require("gsap");
const out = path.join(__dirname, "ease.bundle.js");
buildSync({
  entryPoints: [path.join(__dirname, "../../src/lib/motion/ease.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: out,
  logLevel: "error",
});
const { EASE_NAMES, easeFn } = require(out);
let worst = ["", 0],
  bad = 0;
for (const n of EASE_NAMES) {
  const mine = easeFn({ t: "named", n }),
    theirs = gsap.parseEase(n);
  let off = 0;
  for (let i = 0; i <= 1000; i++)
    off = Math.max(off, Math.abs(mine(i / 1000) - theirs(i / 1000)));
  if (off > worst[1]) worst = [n, off];
  if (off > 0.001) {
    bad++;
    console.log(`FAIL ${n} is ${off.toFixed(5)} off`);
  }
}
console.log(
  `${EASE_NAMES.length} easings, worst is ${worst[0]} at ${worst[1].toExponential(2)}`,
);
process.exit(bad ? 1 : 0);
