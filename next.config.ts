import type { NextConfig } from "next";

const MOTION = [
  { type: "host" as const, value: "motion.iliagoginashvili.com" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  // things the recorder opens by path, which the build can't see
  outputFileTracingIncludes: {
    "/api/motion": [
      "./motion-worker/engine/{clock,sampler,drawings,drawn}.js",
      "./node_modules/playwright-core/{package,browsers}.json",
      "./node_modules/playwright-core/lib/*.{js,wasm}",
      "./node_modules/playwright-core/lib/server/**",
      "./node_modules/@sparticuz/chromium/bin/*",
    ],
  },
  headers: async () => [
    // the picture of the city hardly ever changes, so a second visit needn't ask for it again
    { source: "/tbilisi/p/:path*.webp", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
  ],
  rewrites: async () => ({
    beforeFiles: [
      { source: "/tbilisi", destination: "/tbilisi/index.html" },
      { source: "/", has: MOTION, destination: "/motion" },
      { source: "/shoti", has: MOTION, destination: "/motion/shoti" },
      { source: "/easings", has: MOTION, destination: "/motion/easings" },
      { source: "/r/:id", has: MOTION, destination: "/motion/r/:id" },
    ],
    afterFiles: [],
    // anything else on that host is looked for under /motion, so a wrong address gets the page for it
    fallback: [
      { source: "/:path*", has: MOTION, destination: "/motion/:path*" },
    ],
  }),
};

export default nextConfig;
