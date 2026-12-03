import { defineConfig } from "vitest/config";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Vite plugin: redirect *.js local imports to their *.ts counterparts.
 *
 * Scanner files use the NodeNext .js import convention, but Vitest runs
 * TypeScript source directly. This plugin intercepts the .js import inside
 * Vite's module runner (which is active when pool = "vmForks") and rewrites
 * it to the real .ts file on disk.
 */
function resolveJsToTs() {
  return {
    name: "resolve-js-to-ts",
    enforce: "pre" as const,
    resolveId(id: string, importer: string | undefined) {
      if (!importer || !id.startsWith(".") || !id.endsWith(".js")) {
        return undefined;
      }
      const dir = path.dirname(importer);
      const base = path.resolve(dir, id.slice(0, -3)); // strip .js
      for (const ext of [".ts", ".tsx"]) {
        if (fs.existsSync(base + ext)) {
          return { id: base + ext };
        }
      }
      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [resolveJsToTs()],
  test: {
    // vmForks runs each test file in a Vite module runner (VM context), which
    // means Vite's resolveId hooks ARE active — unlike the default "forks"
    // pool which uses Node's native resolver and bypasses them.
    pool: "vmForks",
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: { "@": __dirname },
  },
});
