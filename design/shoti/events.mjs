// node design/shoti/events.mjs   writes the sound cues of /motion/shoti into design/shoti/events.json
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const root = new URL("../../", import.meta.url).pathname;
const { buildSync } = createRequire(`${root}motion-worker/package.json`)(
  "esbuild",
);
const js = buildSync({
  entryPoints: [`${root}src/lib/shoti/cues.ts`],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
}).outputFiles[0].text;
const out = { exports: {} };
new Function("module", "exports", "require", js)(
  out,
  out.exports,
  createRequire(import.meta.url),
);
const { fps, scenes } = out.exports.EVENTS;
const row = (c) => `      ${JSON.stringify(c).replace(/([:,])/g, "$1 ")}`;
writeFileSync(
  `${root}design/shoti/events.json`,
  `{\n  "fps": ${fps},\n  "scenes": [\n${scenes
    .map(
      (s) =>
        `    {\n      "name": "${s.name}",\n      "start": ${s.start},\n      "frames": ${s.frames},\n      "cues": [\n${s.cues
          .map((c) => "  " + row(c))
          .join(",\n")}\n      ]\n    }`,
    )
    .join(",\n")}\n  ]\n}\n`,
);
