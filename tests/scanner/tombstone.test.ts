import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { detectTombstones } from "../../scanner/tombstone.js";
import type { SourceFile } from "../../scanner/types.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function file(path: string, content: string): SourceFile {
  return { path, content };
}

function importingFile(importerPath: string, importedPath: string): SourceFile {
  // Build a file that imports the target using a relative path
  const importerDir = importerPath.includes("/")
    ? importerPath.substring(0, importerPath.lastIndexOf("/"))
    : "";
  // Compute relative path from importer to imported
  const importedWithoutExt = importedPath.replace(/\.(ts|tsx|js|jsx)$/, "");
  const rel = importedDir(importerDir, importedWithoutExt);
  return file(importerPath, `import { foo } from "${rel}";`);
}

function importedDir(fromDir: string, toPath: string): string {
  if (!fromDir) return `./${toPath}`;
  // Simple prefix-based relative calculation (sufficient for flat test cases)
  if (toPath.startsWith(fromDir + "/")) {
    return "./" + toPath.slice(fromDir.length + 1);
  }
  return "./" + toPath;
}

// ---------------------------------------------------------------------------
// Unit tests
// ---------------------------------------------------------------------------

describe("detectTombstones", () => {
  it("returns [] for an empty array", () => {
    expect(detectTombstones([], null)).toEqual([]);
  });

  it("flags a file imported by no other file", () => {
    const files = [
      file("src/lonely.ts", 'export const x = 1;'),
      file("src/other.ts", '// no imports'),
    ];
    const result = detectTombstones(files, null);
    const refs = result.map((e) => e.ref);
    expect(refs).toContain("src/lonely.ts");
    expect(refs).toContain("src/other.ts");
  });

  it("does not flag a file that is imported by another file", () => {
    const files = [
      file("src/util.ts", "export function foo() {}"),
      file("src/main.ts", 'import { foo } from "./util";'),
    ];
    const result = detectTombstones(files, null);
    const refs = result.map((e) => e.ref);
    expect(refs).not.toContain("src/util.ts");
  });

  it("does not flag index.ts even if nothing imports it", () => {
    const files = [
      file("index.ts", "export const app = 1;"),
    ];
    const result = detectTombstones(files, null);
    expect(result).toEqual([]);
  });

  it("does not flag test files", () => {
    const files = [
      file("src/util.test.ts", 'it("x", () => {})'),
      file("tests/setup.ts", 'export const x = 1;'),
      file("src/__tests__/foo.ts", "export const y = 2;"),
    ];
    const result = detectTombstones(files, null);
    expect(result).toEqual([]);
  });

  it("does not flag config files", () => {
    const files = [
      file("vite.config.ts", "export default {}"),
      file("jest.config.js", "module.exports = {}"),
    ];
    const result = detectTombstones(files, null);
    expect(result).toEqual([]);
  });

  it("flags a dead export in an otherwise-imported file", () => {
    const files = [
      file("src/util.ts", "export function used() {}\nexport function dead() {}"),
      // importer only imports 'used'
      file("src/main.ts", 'import { used } from "./util";'),
    ];
    const result = detectTombstones(files, null);
    // Should not flag the file itself (it is imported)
    expect(result.every((e) => e.ref !== "src/util.ts")).toBe(true);
    // Should flag the dead export
    expect(result.some((e) => e.ref === "src/util.ts:dead")).toBe(true);
    // Should not flag the used export
    expect(result.every((e) => e.ref !== "src/util.ts:used")).toBe(true);
  });

  it("reports one file-level entity, not per-export, when the file is fully unreferenced", () => {
    const files = [
      file("src/dead.ts", "export function a() {}\nexport function b() {}"),
      file("src/other.ts", "const x = 1;"),
    ];
    const result = detectTombstones(files, null);
    const fileEntities = result.filter((e) => e.ref === "src/dead.ts");
    expect(fileEntities).toHaveLength(1);
    expect(fileEntities[0]!.severity).toBe(2);
  });

  it("assigns severity 2 to dead files and severity 1 to dead exports", () => {
    const files = [
      file("src/util.ts", "export function used() {}\nexport function dead() {}"),
      file("src/main.ts", 'import { used } from "./util";'),
      file("src/orphan.ts", "export const x = 1;"),
      file("src/consumer.ts", "const y = 1;"),
    ];
    const result = detectTombstones(files, null);
    const deadExport = result.find((e) => e.ref === "src/util.ts:dead");
    const deadFile = result.find((e) => e.ref === "src/orphan.ts");
    expect(deadExport?.severity).toBe(1);
    expect(deadFile?.severity).toBe(2);
  });

  it("suppresses dead-export detection when a namespace import is used", () => {
    const files = [
      file("src/util.ts", "export function a() {}\nexport function b() {}"),
      file("src/main.ts", 'import * as util from "./util";'),
    ];
    const result = detectTombstones(files, null);
    // No exports from util.ts should be flagged since namespace import covers everything
    expect(result.some((e) => e.ref === "src/util.ts:a")).toBe(false);
    expect(result.some((e) => e.ref === "src/util.ts:b")).toBe(false);
    // util.ts itself should not be flagged either (it IS imported by main.ts)
    expect(result.some((e) => e.ref === "src/util.ts")).toBe(false);
  });

  it("respects package.json main as an entry point", () => {
    const files = [
      file("dist/index.js", "module.exports = {};"),
    ];
    const result = detectTombstones(files, { main: "./dist/index.js" });
    expect(result).toEqual([]);
  });

  // --- Property-based ---

  it("property: never throws on empty input", () => {
    fc.assert(
      fc.property(fc.constant([] as SourceFile[]), (files) => {
        expect(() => detectTombstones(files, null)).not.toThrow();
      })
    );
  });

  it("property: never throws on arbitrary SourceFile arrays", () => {
    const sourceFileArb = fc.record({
      path: fc.string({ minLength: 1, maxLength: 80 }),
      content: fc.string(),
    });
    fc.assert(
      fc.property(fc.array(sourceFileArb), (files) => {
        expect(() => detectTombstones(files, null)).not.toThrow();
      })
    );
  });

  it("property: a file imported by at least one other file is never a tombstone (file-level)", () => {
    // Build a small synthetic set: one target file imported by one importer
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }).filter((s) => /^[a-z]+$/.test(s)),
        (name) => {
          const targetPath = `src/${name}.ts`;
          const files: SourceFile[] = [
            { path: targetPath, content: "export const x = 1;" },
            { path: "src/importer.ts", content: `import { x } from "./${name}";` },
          ];
          const result = detectTombstones(files, null);
          // The target file must not appear as a file-level tombstone
          return !result.some((e) => e.ref === targetPath && e.severity === 2);
        }
      )
    );
  });
});

// ---------------------------------------------------------------------------
// Accuracy: false-positive guards
// ---------------------------------------------------------------------------

function refsOf(files: SourceFile[], pkg: Parameters<typeof detectTombstones>[1] = null): string[] {
  return detectTombstones(files, pkg).map((e) => e.ref);
}

describe("detectTombstones — framework entry points", () => {
  it("does not flag Next.js App Router convention files", () => {
    const files = [
      file("app/page.tsx", "export default function Page() {}"),
      file("app/layout.tsx", "export const metadata = {};\nexport default function L() {}"),
      file("app/api/scan/route.ts", "export async function POST() {}"),
      file("app/blog/[slug]/page.tsx", "export default function P() {}"),
      file("app/loading.tsx", "export default function L() {}"),
      file("app/error.tsx", "export default function E() {}"),
      file("app/global-error.tsx", "export default function G() {}"),
      file("app/not-found.tsx", "export default function N() {}"),
      file("app/template.tsx", "export default function T() {}"),
      file("app/@modal/default.tsx", "export default function D() {}"),
      file("app/sitemap.ts", "export default function s() {}"),
      file("app/robots.ts", "export default function r() {}"),
      file("app/opengraph-image.tsx", "export default function o() {}"),
      file("src/app/page.tsx", "export default function Page() {}"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("does not flag Next.js Pages Router files", () => {
    const files = [
      file("pages/about.tsx", "export default function About() {}"),
      file("pages/api/hello.ts", "export default function handler() {}"),
      file("src/pages/blog/[id].tsx", "export default function B() {}"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("does not flag middleware, proxy, or instrumentation files", () => {
    const files = [
      file("middleware.ts", "export function middleware() {}"),
      file("src/proxy.ts", "export function proxy() {}"),
      file("instrumentation.ts", "export function register() {}"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("still flags a non-convention file inside app/ that nothing imports", () => {
    const files = [
      file("app/page.tsx", "export default function Page() {}"),
      file("app/components/Unused.tsx", "export function Unused() {}"),
    ];
    expect(refsOf(files)).toEqual(["app/components/Unused.tsx"]);
  });
});

describe("detectTombstones — package.json entry points", () => {
  it("respects bin as a string", () => {
    const files = [file("cli.js", "#!/usr/bin/env node")];
    expect(refsOf(files, { bin: "./cli.js" })).toEqual([]);
  });

  it("respects bin as an object", () => {
    const files = [
      file("bin/necro.js", "require('../lib/run');"),
      file("bin/necro-admin.mjs", "console.log(1);"),
    ];
    expect(
      refsOf(files, { bin: { necro: "bin/necro.js", "necro-admin": "./bin/necro-admin.mjs" } })
    ).toEqual([]);
  });

  it("respects module and types", () => {
    const files = [
      file("src/esm.ts", "export const a = 1;"),
      file("src/types.ts", "export const b = 1;"),
    ];
    expect(refsOf(files, { module: "./src/esm.ts", types: "src/types.ts" })).toEqual([]);
  });

  it("respects deeply nested conditional exports", () => {
    const files = [file("src/node/entry.ts", "export const x = 1;")];
    const pkg = {
      exports: { ".": { node: { import: "./src/node/entry.ts" }, default: "./x.js" } },
    };
    expect(refsOf(files, pkg)).toEqual([]);
  });

  it("does not flag files run by package.json scripts", () => {
    const files = [
      file("tools/seed.ts", "console.log('seed');"),
      file("tools/build.mjs", "console.log('build');"),
    ];
    const pkg = {
      scripts: { seed: "tsx tools/seed.ts", build: "node ./tools/build.mjs --prod && next build" },
    };
    expect(refsOf(files, pkg)).toEqual([]);
  });

  it("does not flag files in top-level scripts/ or bin/ directories", () => {
    const files = [
      file("scripts/migrate.ts", "console.log(1);"),
      file("bin/run.js", "console.log(1);"),
    ];
    expect(refsOf(files)).toEqual([]);
  });
});

describe("detectTombstones — test support and declarations", () => {
  it("does not flag fixtures, mocks, setup files, stories, or e2e tests", () => {
    const files = [
      file("lib/github/fixtures/repo.ts", "export const fixture = {};"),
      file("src/__fixtures__/a.ts", "export const a = 1;"),
      file("src/__mocks__/fs.ts", "export const readFile = () => {};"),
      file("src/mocks/handlers.ts", "export const handlers = [];"),
      file("test/helpers.ts", "export const h = 1;"),
      file("e2e/home.ts", "export const e = 1;"),
      file("vitest.setup.ts", "import '@testing-library/jest-dom';"),
      file("src/setupTests.ts", "export {};"),
      file("src/Button.stories.tsx", "export default {};"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("does not flag .d.ts declaration files", () => {
    const files = [file("src/global.d.ts", "declare module 'x';")];
    expect(refsOf(files)).toEqual([]);
  });

  it("does not flag config files with any config-style name", () => {
    const files = [
      file("next.config.ts", "export default {};"),
      file("tailwind.config.ts", "export default {};"),
      file("postcss.config.js", "module.exports = {};"),
      file("eslint.config.mjs", "export default [];"),
      file(".eslintrc.cjs", "module.exports = {};"),
      file(".prettierrc.js", "module.exports = {};"),
    ];
    expect(refsOf(files)).toEqual([]);
  });
});

describe("detectTombstones — import forms", () => {
  it("counts multi-line named imports", () => {
    const files = [
      file("src/util.ts", "export function a() {}\nexport function b() {}"),
      file("src/main.ts", 'import {\n  a,\n  b,\n} from "./util";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("counts a default import as using the default export", () => {
    const files = [
      file("src/Button.tsx", "export default function Button() {}"),
      file("src/main.ts", 'import Button from "./Button";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("counts default plus named imports together", () => {
    const files = [
      file("src/lib.ts", "export default function x() {}\nexport const y = 1;"),
      file("src/main.ts", 'import x, { y } from "./lib";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("counts type-only imports", () => {
    const files = [
      file("src/t.ts", "export const Kind = 1;"),
      file("src/main.ts", 'import type { Kind } from "./t";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("counts re-exports as imports", () => {
    const files = [
      file("src/a.ts", "export const a = 1;"),
      file("src/b.ts", "export const b = 1;"),
      file("src/index.ts", 'export * from "./a";\nexport { b } from "./b";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("counts dynamic imports and treats every export as used", () => {
    const files = [
      file("src/heavy.ts", "export const a = 1;\nexport const b = 2;"),
      file("src/main.ts", 'const m = await import("./heavy");'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("counts require() and treats every export as used", () => {
    const files = [
      file("src/legacy.js", "export const a = 1;"),
      file("src/main.js", 'const l = require("./legacy");'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("resolves directory imports to index files", () => {
    const files = [
      file("src/components/index.ts", "export const Card = 1;"),
      file("src/main.ts", 'import { Card } from "./components";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("resolves @/ and ~/ path aliases", () => {
    const files = [
      file("lib/github/client.ts", "export const client = 1;"),
      file("src/utils/format.ts", "export const format = 1;"),
      file("app/page.tsx", 'import { client } from "@/lib/github/client";\nimport { format } from "~/utils/format";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("resolves .js specifiers to .ts sources", () => {
    const files = [
      file("scanner/types.ts", "export const T = 1;"),
      file("src/main.ts", 'import { T } from "../scanner/types.js";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("ignores imports and exports that appear only in comments", () => {
    const files = [
      file(
        "src/util.ts",
        "/**\n * export function name() {}\n */\n// export const other = 1;\nexport function used() {}"
      ),
      file("src/main.ts", '// import { gone } from "./gone";\nimport { used } from "./util";'),
      file("src/gone.ts", "export const gone = 1;"),
    ];
    const refs = refsOf(files);
    expect(refs).toEqual(["src/gone.ts"]);
  });

  it("keeps imports on lines that contain a URL string", () => {
    const files = [
      file("src/a.ts", "export const a = 1;"),
      file("src/main.ts", 'const u = "https://x.dev"; import { a } from "./a";'),
    ];
    expect(refsOf(files)).toEqual([]);
  });
});

describe("detectTombstones — real-repo false positives", () => {
  it("only considers JS/TS source files", () => {
    const files = [
      file("LICENSE", "MIT"),
      file("Readme.md", "# hi"),
      file(".gitignore", "node_modules"),
      file("package.json", "{}"),
      file(".github/workflows/ci.yml", "on: push"),
      file("styles/site.css", "body {}"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("does not flag standalone examples, demos, or benchmarks", () => {
    const files = [
      file("examples/mvc/index.js", "module.exports = 1;"),
      file("examples/auth/lib/users.js", "exports.find = () => {};"),
      file("example/app.js", "console.log(1);"),
      file("demo/main.ts", "export const d = 1;"),
      file("bench/recursive-copy/run.js", "console.log(1);"),
      file("benchmarks/parse.ts", "export const b = 1;"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("recognises config files with suffixed names", () => {
    const files = [
      file("babel.config-react-compiler.js", "module.exports = {};"),
      file("jest.config.turbopack.js", "module.exports = {};"),
    ];
    expect(refsOf(files)).toEqual([]);
  });
});

describe("detectTombstones — CommonJS precision", () => {
  it("counts only the property read from require('./x').prop", () => {
    const files = [
      file("lib/utils.js", "exports.used = 1;\nexports.unused = 2;"),
      file("lib/app.js", "var used = require('./utils').used;"),
      file("index.js", "module.exports = require('./lib/app');"),
    ];
    expect(refsOf(files)).toEqual(["lib/utils.js:unused"]);
  });

  it("counts destructured requires", () => {
    const files = [
      file("lib/utils.js", "exports.a = 1;\nexports.b = 2;\nexports.c = 3;"),
      file("index.js", "const { a, b: renamed } = require('./lib/utils');"),
    ];
    expect(refsOf(files)).toEqual(["lib/utils.js:c"]);
  });

  it("counts property reads on a required binding", () => {
    const files = [
      file("lib/utils.js", "exports.a = 1;\nexports.b = 2;"),
      file("index.js", "var utils = require('./lib/utils');\nutils.a();"),
    ];
    expect(refsOf(files)).toEqual(["lib/utils.js:b"]);
  });

  it("treats a binding passed around whole as using every export", () => {
    const files = [
      file("lib/utils.js", "exports.a = 1;\nexports.b = 2;"),
      file("index.js", "var utils = require('./lib/utils');\nregister(utils);"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("does not flag a CommonJS export its own module uses via exports.name", () => {
    // Mirrors express lib/utils.js: compileETag returns exports.etag.
    const files = [
      file(
        "lib/utils.js",
        "exports.etag = gen();\nexports.compileETag = function (v) { return v ? exports.etag : null; };"
      ),
      file("index.js", "var compileETag = require('./lib/utils').compileETag;"),
    ];
    expect(refsOf(files)).toEqual([]);
  });

  it("gives CommonJS dead exports a CommonJS remediation", () => {
    const files = [
      file("lib/utils.js", "exports.used = 1;\nexports.unused = 2;"),
      file("index.js", "var used = require('./lib/utils').used;"),
    ];
    const [grave] = detectTombstones(files, null);
    expect(grave!.remediation).toContain("exports.unused");
  });
});

describe("detectTombstones — tests are not evidence of use", () => {
  it("flags a source file that only tests import", () => {
    const files = [
      file("src/legacy.ts", "export const old = 1;"),
      file("src/old.test.ts", 'import { old } from "./legacy";'),
      file("tests/legacy.spec.ts", 'import { old } from "../src/legacy";'),
    ];
    const result = detectTombstones(files, null);
    expect(result.map((e) => e.ref)).toEqual(["src/legacy.ts"]);
    expect(result[0]!.evidence).toContainEqual({ label: "Imported by", value: "tests only (2 files)" });
  });

  it("flags an export that only tests import", () => {
    const files = [
      file("src/util.ts", "export function used() {}\nexport function testOnly() {}"),
      file("src/main.ts", 'import { used } from "./util";'),
      file("src/util.test.ts", 'import { testOnly, used } from "./util";'),
    ];
    expect(refsOf(files)).toEqual(["src/util.ts:testOnly"]);
  });
});

describe("detectTombstones — properties", () => {
  const name = fc.stringMatching(/^[a-z]{3,8}$/).filter(
    (s) => !["index", "main", "app", "test", "tests", "page", "route", "layout", "proxy"].includes(s)
  );

  it("property: a file required by a non-test source file is never a dead file", () => {
    fc.assert(
      fc.property(fc.uniqueArray(name, { minLength: 2, maxLength: 6 }), (names) => {
        // Chain: index -> names[0] -> names[1] -> ... ; every file is reachable.
        const files: SourceFile[] = [file("index.js", `require('./lib/${names[0]}');`)];
        names.forEach((n, i) => {
          const next = names[i + 1];
          files.push(file(`lib/${n}.js`, next ? `require('./${next}');` : "module.exports = 1;"));
        });
        return detectTombstones(files, null).every((e) => e.evidence.every((x) => x.value !== "Dead file"));
      })
    );
  });

  it("property: an unreferenced source file is always flagged, wherever tests point", () => {
    fc.assert(
      fc.property(name, fc.boolean(), (n, testImportsIt) => {
        const files: SourceFile[] = [
          file(`src/${n}.ts`, "export const x = 1;"),
          file("src/index.ts", "export const y = 1;"),
        ];
        if (testImportsIt) files.push(file(`tests/${n}.test.ts`, `import { x } from "../src/${n}";`));
        return detectTombstones(files, null).some((e) => e.ref === `src/${n}.ts`);
      })
    );
  });

  it("property: excluded locations never produce graves", () => {
    const dir = fc.constantFrom("test", "tests", "examples", "example", "benchmarks", "bench", "docs", "__tests__", "fixtures");
    fc.assert(
      fc.property(dir, name, (d, n) => {
        const files = [file(`${d}/${n}.js`, "exports.x = 1;"), file(`${d}/sub/${n}.ts`, "export const y = 1;")];
        return detectTombstones(files, null).length === 0;
      })
    );
  });
});
