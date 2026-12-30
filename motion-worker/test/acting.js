// On the easings page he has to be exactly where the easing says, on every frame between A and B.
// This builds every performance and reads his place back off the drawing.
const path = require("path"),
  { buildSync } = require("esbuild");
const out = path.join(__dirname, "acting.bundle.js");
buildSync({
  stdin: {
    contents: `export * from "./src/lib/sack/ease";
      export { stageFor } from "./src/lib/sack/ease/stage";
      export { easeFn } from "./src/lib/motion/ease";`,
    resolveDir: path.join(__dirname, "../.."),
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: out,
  logLevel: "error",
});
const { FAMILIES, MODES, nameOf, onFoot, stageFor, easeFn } = require(out);

let worst = ["", 0],
  bad = 0,
  runs = 0,
  frames = 0;
const check = (label, act, ease) => {
  runs++;
  for (let k = 0; k <= act.n; k++) {
    const at = act.anchor(act.lead + k);
    const off = at ? Math.abs(act.back(at) - ease(k / act.n)) : 1;
    frames++;
    if (off > worst[1]) worst = [`${label} frame ${k}`, off];
    if (off > 1e-6) {
      bad++;
      if (bad < 12)
        console.log(`FAIL ${label} frame ${k} is ${off.toFixed(6)} off`);
    }
  }
};
for (const tall of [false, true])
  for (const n of [7, 24, 60])
    for (const f of FAMILIES) {
      for (const mode of f.modes ? MODES : ["inOut"])
        for (const level of f.levels ? [1, 2, 3, 4] : [2]) {
          const name = nameOf(f.id, mode, level),
            ease = easeFn({ t: "named", n: name }),
            stage = stageFor(f.height, tall, 2, f);
          check(
            `${name} ${n}f ${tall ? "tall" : "wide"}`,
            f.build(stage, ease, n, mode, level),
            ease,
          );
        }
      // and curves of the visitor's own, on foot
      for (const p of [
        [0.3, 1.5, 0.6, 1],
        [0.7, -0.6, 0.2, 1.4],
        [0, 0, 1, 1],
      ]) {
        const ease = easeFn({ t: "bezier", p });
        check(
          `cubic-bezier(${p}) ${n}f`,
          onFoot(stageFor("low", tall), ease, n, "out"),
          ease,
        );
      }
    }
console.log(
  `${runs} performances, ${frames} frames, worst is ${worst[0]} at ${worst[1].toExponential(2)}`,
);
process.exit(bad ? 1 : 0);
