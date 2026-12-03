import type { NextConfig } from "next";

const config: NextConfig = {
  // The scanner uses NodeNext-style `.js` import specifiers for `.ts` files.
  // Turbopack has no equivalent of webpack's `extensionAlias`, so the dev and
  // build scripts run with `--webpack` and this hook maps `.js` to `.ts`.
  webpack(webpackConfig) {
    webpackConfig.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
    };
    return webpackConfig;
  },
};

export default config;
