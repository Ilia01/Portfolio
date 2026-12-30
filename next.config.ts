import type { NextConfig } from "next";

const MOTION = [
  { type: "host" as const, value: "motion.iliagoginashvili.com" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  // things the recorder opens by path, which the build can't see
  outputFileTracingIncludes: {
    "/api/motion": [
      "./motion-worker/engine/{clock,sampler,drawings}.js",
      "./node_modules/playwright-core/{package,browsers}.json",
      "./node_modules/playwright-core/lib/*.{js,wasm}",
      "./node_modules/playwright-core/lib/server/**",
      "./node_modules/@sparticuz/chromium/bin/*",
    ],
  },
  rewrites: async () => ({
    beforeFiles: [
      { source: "/", has: MOTION, destination: "/motion" },
      { source: "/shoti", has: MOTION, destination: "/motion/shoti" },
      { source: "/easings", has: MOTION, destination: "/motion/easings" },
      { source: "/r/:id", has: MOTION, destination: "/motion/r/:id" },
    ],
    afterFiles: [],
    fallback: [],
  }),
};

export default nextConfig;
