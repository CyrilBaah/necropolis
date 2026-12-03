import type {
  SourceFile,
  PackageJson,
  GraveyardEntity,
} from "./types.js";
import { entityId } from "./id.js";

/**
 * Detect dead code: JS/TS files or exports that are never imported.
 *
 * Uses a regex-based heuristic to build an import graph. A file is dead if
 * it's not imported by any other file (and is not an entry point, config, or
 * test file). An export within a file is dead if the export name never appears
 * as an import specifier across the codebase.
 *
 * @param files - List of source files from the repository.
 * @param packageJson - Parsed package.json (or null if none exists). Used to identify entry points.
 * @returns Array of tombstone entities (dead files or dead exports).
 */
export function detectTombstones(
  files: SourceFile[],
  packageJson: PackageJson | null
): GraveyardEntity[] {
  if (!files || files.length === 0) {
    return [];
  }

  // Build a map of normalised file paths for quick lookup.
  const filePaths = new Set(files.map((f) => normalisePath(f.path)));

  // Collect all local imports across the codebase.
  const importGraph = new Map<string, Set<string>>(); // importer -> Set(imported paths)
  const allImportedPaths = new Set<string>();
  const importedSpecifiers = new Map<string, Set<string>>(); // file -> Set(imported names)

  // Imports from tests don't prove production use (steering: product.md),
  // but we remember them so a test-only file can say so in its evidence.
  const testImporters = new Map<string, number>(); // file -> number of test files importing it

  for (const file of files) {
    const imports = extractImports(file.content, file.path, filePaths);
    importGraph.set(file.path, new Set(imports.map((i) => i.path)));
    if (isTestFile(file.path)) {
      for (const path of new Set(imports.map((i) => i.path))) {
        testImporters.set(path, (testImporters.get(path) ?? 0) + 1);
      }
      continue;
    }
    for (const imp of imports) {
      allImportedPaths.add(imp.path);
      if (!importedSpecifiers.has(imp.path)) {
        importedSpecifiers.set(imp.path, new Set());
      }
      const specs = importedSpecifiers.get(imp.path)!;
      // Namespace, dynamic, require and `export *` imports may use any export.
      if (imp.isNamespace) {
        specs.add("*");
      }
      for (const spec of imp.specifiers) {
        specs.add(spec);
      }
    }
  }

  // Identify entry points from package.json
  const entryPoints = new Set<string>();
  for (const p of packageEntryPaths(packageJson)) {
    entryPoints.add(resolveEntryPoint(p));
  }
  // Add common entry point filenames (store normalised, i.e. without extension)
  for (const name of ["index", "main", "app"]) {
    entryPoints.add(name);
    // Also match nested entry points like src/index.ts
    entryPoints.add(`src/${name}`);
  }

  const entities: GraveyardEntity[] = [];

  // Check each file for deadness
  for (const file of files) {
    const normPath = normalisePath(file.path);

    // Only JS/TS source files can be dead code.
    if (!SOURCE_EXT.test(file.path)) {
      continue;
    }

    // Skip entry points, config files, and test files
    if (isExcludedFile(file.path, entryPoints)) {
      continue;
    }

    const isImported = allImportedPaths.has(normPath);

    if (!isImported) {
      // Dead file — report one entity for the entire file
      entities.push({
        id: entityId("tombstone", file.path),
        type: "tombstone",
        title: file.path,
        ref: file.path,
        evidence: [
          {
            label: "Imported by",
            value: testImporters.has(normPath)
              ? `tests only (${testImporters.get(normPath)} ${testImporters.get(normPath) === 1 ? "file" : "files"})`
              : "0 files",
          },
          { label: "Type", value: "Dead file" },
        ],
        severity: 2,
        epitaph: `Here lies ${file.path} — exported to the world, received by none.`,
        remediation: `git rm ${file.path}`,
      });
    } else {
      // File is imported — check for dead exports
      const exports = extractExports(file.content);
      const referencedSpecifiers = importedSpecifiers.get(normPath) || new Set();

      // If any import may use every export, skip dead-export detection
      if (referencedSpecifiers.has("*")) {
        continue;
      }

      for (const { name: exp, commonjs } of exports) {
        if (!referencedSpecifiers.has(exp)) {
          entities.push({
            id: entityId("tombstone", `${file.path}:${exp}`),
            type: "tombstone",
            title: `${exp} (in ${file.path})`,
            ref: `${file.path}:${exp}`,
            evidence: [
              { label: "Export name", value: exp },
              { label: "Imported by", value: "0 files" },
              { label: "Type", value: "Dead export" },
            ],
            severity: 1,
            epitaph: `Here lies ${file.path}:${exp} — exported to the world, received by none.`,
            remediation: commonjs
              ? `Remove exports.${exp} from ${file.path}, or make it a local function`
              : `Remove the export keyword from ${exp} in ${file.path}`,
          });
        }
      }
    }
  }

  return entities;
}

// ---------------------------------------------------------------------------
// Path normalisation
// ---------------------------------------------------------------------------

const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;

function normalisePath(path: string): string {
  // Remove leading ./ and trailing extensions
  return path.replace(/^\.\//, "").replace(SOURCE_EXT, "");
}

function resolveEntryPoint(rawPath: string): string {
  return normalisePath(rawPath.trim());
}

// ---------------------------------------------------------------------------
// package.json entry points
// ---------------------------------------------------------------------------

/**
 * Every path package.json declares as reachable: main, module, types, typings,
 * browser, bin (string or map), exports (any nesting), and source files run by
 * npm scripts.
 */
function packageEntryPaths(pkg: PackageJson | null): string[] {
  if (!pkg || typeof pkg !== "object") {
    return [];
  }
  const paths: string[] = [];
  for (const field of [pkg.main, pkg.module, pkg.types, pkg.typings]) {
    if (typeof field === "string") paths.push(field);
  }
  paths.push(...collectStrings(pkg.browser));
  paths.push(...collectStrings(pkg.bin));
  paths.push(...collectStrings(pkg.exports));
  if (pkg.scripts && typeof pkg.scripts === "object") {
    for (const cmd of Object.values(pkg.scripts)) {
      if (typeof cmd === "string") paths.push(...scriptFilePaths(cmd));
    }
  }
  return paths;
}

/** Recursively collect every string value from a string, array, or object. */
function collectStrings(value: unknown, depth = 0): string[] {
  if (depth > 10) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap((v) => collectStrings(v, depth + 1));
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap((v) => collectStrings(v, depth + 1));
  }
  return [];
}

/** Source file paths mentioned in an npm script, e.g. "tsx tools/seed.ts". */
function scriptFilePaths(command: string): string[] {
  const matches = command.match(/[\w@./-]+\.(?:ts|tsx|js|jsx|mjs|cjs|mts|cts)\b/g);
  return matches ?? [];
}

// ---------------------------------------------------------------------------
// Comment stripping
// ---------------------------------------------------------------------------

/**
 * Remove block and line comments so example code in docs is not parsed as
 * imports or exports. Line comments only match after start-of-line or
 * whitespace, so URLs like "https://x" inside strings are left alone.
 */
function stripComments(content: string): string {
  return content
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|\s)\/\/[^\n]*/g, "$1");
}

// ---------------------------------------------------------------------------
// Import extraction
// ---------------------------------------------------------------------------

interface Import {
  path: string; // normalised path
  specifiers: string[]; // names used from the file ("default" for default imports)
  isNamespace: boolean; // true when any export may be used (import *, export *, import(), require)
}

// Patterns run over the whole file so multi-line statements are matched.
// Import clauses never contain quotes or semicolons, which keeps matches
// from running across statements.
const STATIC_IMPORT = /\bimport\s+([^'";]+?)\s+from\s*['"]([^'"]+)['"]/g;
const SIDE_EFFECT_IMPORT = /\bimport\s*['"]([^'"]+)['"]/g;
const RE_EXPORT = /\bexport\s+(?:type\s+)?(\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g;
const DYNAMIC_IMPORT = /\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g;
/**
 * A require() with what is bound or read from it:
 *   [1] binding: `{ a, b: c }` or an identifier, from `const|let|var X = require(...)`
 *   [2] the specifier
 *   [3] a property read directly off the call: `require('./x').prop`
 */
const REQUIRE =
  /(?:\b(?:const|let|var)\s+(\{[^}]*\}|[A-Za-z_$][\w$]*)\s*=\s*)?\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)(?:\s*\.\s*([A-Za-z_$][\w$]*))?/g;

function extractImports(
  content: string,
  filePath: string,
  allFilePaths: Set<string>
): Import[] {
  const imports: Import[] = [];
  if (typeof content !== "string") {
    return imports;
  }

  content = stripComments(content);

  const add = (raw: string, specifiers: string[], isNamespace: boolean) => {
    const resolved = resolveImportPath(raw, filePath, allFilePaths);
    if (resolved) {
      imports.push({ path: resolved, specifiers, isNamespace });
    }
  };

  for (const m of content.matchAll(STATIC_IMPORT)) {
    const clause = m[1]!;
    add(m[2]!, parseImportClause(clause), /\*\s*as\s+/.test(clause));
  }
  for (const m of content.matchAll(SIDE_EFFECT_IMPORT)) {
    add(m[1]!, [], false);
  }
  for (const m of content.matchAll(RE_EXPORT)) {
    const clause = m[1]!;
    if (clause.startsWith("*")) {
      add(m[2]!, [], true);
    } else {
      add(m[2]!, parseNamedList(clause), false);
    }
  }
  for (const m of content.matchAll(DYNAMIC_IMPORT)) {
    add(m[1]!, [], true);
  }
  for (const m of content.matchAll(REQUIRE)) {
    const [, binding, specifier, property] = m;
    const used = requireUsage(content, binding, property);
    add(specifier!, used ?? [], used === null);
  }

  return imports;
}

/**
 * Names used by an import clause:
 *   "Foo"               -> ["default"]
 *   "{ a, b as c }"     -> ["a", "b"]
 *   "Foo, { a }"        -> ["default", "a"]
 *   "type { A }"        -> ["A"]
 *   "* as ns"           -> [] (namespace handled separately)
 */
function parseImportClause(clause: string): string[] {
  const names: string[] = [];
  const trimmed = clause.trim().replace(/^type\s+/, "");
  const braceIdx = trimmed.indexOf("{");
  const beforeBrace = (braceIdx === -1 ? trimmed : trimmed.slice(0, braceIdx))
    .split(",")[0]!
    .trim();
  if (/^[A-Za-z_$][\w$]*$/.test(beforeBrace)) {
    names.push("default");
  }
  if (braceIdx !== -1) {
    names.push(...parseNamedList(trimmed.slice(braceIdx)));
  }
  return names;
}

/** Parse "{ a, type B, c as d }" into ["a", "B", "c"]. */
function parseNamedList(list: string): string[] {
  const inner = list.match(/\{([^}]*)\}/)?.[1] ?? "";
  return inner
    .replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "")
    .split(",")
    .map((s) => s.trim().replace(/^type\s+/, "").replace(/\s+as\s+.*$/, ""))
    .filter((s) => /^[A-Za-z_$][\w$]*$/.test(s));
}

/**
 * Which exports a require() uses, or null when it may use any of them.
 *   require('./x').a          -> ["a"]
 *   const { a, b: c } = ...   -> ["a", "b"]
 *   const x = require(...)    -> every `x.prop` read, or null if `x` is used whole
 *   require('./x')            -> null
 */
function requireUsage(
  content: string,
  binding: string | undefined,
  property: string | undefined
): string[] | null {
  if (property) {
    return [property];
  }
  if (!binding) {
    return null;
  }
  if (binding.startsWith("{")) {
    const inner = binding.slice(1, -1);
    if (inner.includes("...")) return null;
    return inner
      .split(",")
      .map((part) => part.split(":")[0]!.trim())
      .filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
  }
  // Count uses on code with string literals blanked, so the binding's name
  // inside the require path (e.g. './lib/utils') is not mistaken for a use.
  const code = content.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, '""');
  const escaped = binding.replace(/\$/g, "\\$");
  const props = [
    ...code.matchAll(new RegExp(`(?<![\\w$.])${escaped}\\s*\\.\\s*([A-Za-z_$][\\w$]*)`, "g")),
  ].map((m) => m[1]!);
  const allUses = code.match(new RegExp(`(?<![\\w$.])${escaped}(?![\\w$])`, "g"))?.length ?? 0;
  // No property reads, or uses beyond them (passed whole, spread, re-exported,
  // or a pattern we can't follow): assume every export is used.
  if (props.length === 0 || allUses - 1 > props.length) {
    return null;
  }
  return props;
}

function resolveImportPath(
  rawPath: string,
  importerPath: string,
  allFilePaths: Set<string>
): string | null {
  const candidates: string[] = [];

  if (rawPath.startsWith(".")) {
    const importerDir = importerPath.includes("/")
      ? importerPath.substring(0, importerPath.lastIndexOf("/"))
      : "";
    candidates.push(resolvePath(importerDir, rawPath));
  } else if (rawPath.startsWith("@/") || rawPath.startsWith("~/")) {
    // Common tsconfig path aliases: map to the repo root or src/.
    const rest = rawPath.slice(2);
    candidates.push(rest, `src/${rest}`);
  } else {
    return null;
  }

  for (const candidate of candidates) {
    const normalised = normalisePath(candidate);
    if (allFilePaths.has(normalised)) {
      return normalised;
    }
    // Directory import resolves to its index file.
    if (allFilePaths.has(`${normalised}/index`)) {
      return `${normalised}/index`;
    }
  }

  return null;
}

function resolvePath(base: string, relative: string): string {
  const parts = base.split("/").filter(Boolean);
  const relativeParts = relative.split("/").filter(Boolean);

  for (const part of relativeParts) {
    if (part === "..") {
      parts.pop();
    } else if (part !== ".") {
      parts.push(part);
    }
  }

  return parts.join("/");
}

// ---------------------------------------------------------------------------
// Export extraction
// ---------------------------------------------------------------------------

interface ExportInfo {
  name: string;
  /** True for `exports.name = ...` / `module.exports.name = ...`. */
  commonjs: boolean;
}

function extractExports(content: string): ExportInfo[] {
  const found = new Map<string, ExportInfo>();
  if (typeof content !== "string") {
    return [];
  }
  content = stripComments(content);
  const add = (name: string, commonjs: boolean) => {
    if (!found.has(name)) found.set(name, { name, commonjs });
  };

  // export function name, export const name, export class name, ...
  for (const m of content.matchAll(
    /\bexport\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g
  )) {
    add(m[1]!, false);
  }

  // export default
  if (/\bexport\s+default\b/.test(content)) {
    add("default", false);
  }

  // export { a, b as c } (local, not re-exports — those are handled as imports)
  for (const m of content.matchAll(/\bexport\s+\{([^}]*)\}(?!\s*from)/g)) {
    for (const name of parseNamedList(`{${m[1]}}`)) add(name, false);
  }

  // CommonJS: exports.name = ... / module.exports.name = ...
  // Skip names the module reads back through `exports.name` itself (e.g.
  // express's compileETag returning exports.etag): removing them would break it.
  for (const m of content.matchAll(/^[ \t]*(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=(?!=)/gm)) {
    const name = m[1]!;
    const refs = content.match(new RegExp(`\\bexports\\.${name.replace(/\$/g, "\\$")}(?![\\w$])`, "g"))?.length ?? 0;
    if (refs <= 1) add(name, true);
  }

  return [...found.values()];
}

// ---------------------------------------------------------------------------
// Exclusion rules
// ---------------------------------------------------------------------------

/** Next.js App Router files loaded by the framework, not imported. */
const NEXT_APP_CONVENTION =
  /^(?:src\/)?app\/(?:.*\/)?(?:page|layout|template|loading|error|global-error|not-found|forbidden|unauthorized|default|route|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.(?:tsx?|jsx?|mjs)$/;

/** Next.js Pages Router files. */
const NEXT_PAGES = /^(?:src\/)?pages\/.+\.(?:tsx?|jsx?|mjs)$/;

/** Root-level framework hooks (Next.js middleware/proxy/instrumentation). */
const FRAMEWORK_ROOT_FILES =
  /^(?:src\/)?(?:middleware|proxy|instrumentation|instrumentation-client)\.(?:ts|js|mjs)$/;

/**
 * Directories that hold tests, test support, standalone examples, or
 * benchmarks. Files there are run directly, not imported by the library.
 */
const EXCLUDED_DIRS =
  /(?:^|\/)(?:__tests__|__mocks__|__fixtures__|fixtures|mocks|tests?|e2e|cypress|playwright|examples?|demos?|bench|benchmarks?|docs?)\//;
const EXCLUDED_TOP_LEVEL_DIRS = /^(?:scripts|bin)\//;

/** Test files and test-only directories: never graves, never evidence of use. */
function isTestFile(path: string): boolean {
  const base = path.slice(path.lastIndexOf("/") + 1);
  return (
    /(?:^|\/)(?:__tests__|__mocks__|__fixtures__|fixtures|mocks|tests?|e2e|cypress|playwright)\//.test(path) ||
    /\.(test|spec|setup)\.[^/]+$/.test(base) ||
    /^setupTests\./.test(base)
  );
}

function isExcludedFile(path: string, entryPoints: Set<string>): boolean {
  const norm = normalisePath(path);
  const base = path.slice(path.lastIndexOf("/") + 1);

  // Entry points
  if (entryPoints.has(norm)) {
    return true;
  }

  // Framework convention files
  if (
    NEXT_APP_CONVENTION.test(path) ||
    NEXT_PAGES.test(path) ||
    FRAMEWORK_ROOT_FILES.test(path)
  ) {
    return true;
  }

  // Config files (next.config.ts, eslint.config.mjs, .eslintrc.cjs, ...)
  if (
    /\.(config|rc)\.(ts|js|mjs|cjs|mts|cts|json)$/.test(base) ||
    /\.config[.-][^/]*$/.test(base) ||
    /^\.[\w-]+rc(\.[\w]+)?$/.test(base) ||
    path.startsWith("config/")
  ) {
    return true;
  }

  // Type declarations
  if (/\.d\.[mc]?ts$/.test(base)) {
    return true;
  }

  // Tests, test support, stories, and directly-run scripts
  if (
    EXCLUDED_DIRS.test(path) ||
    EXCLUDED_TOP_LEVEL_DIRS.test(path) ||
    /\.(test|spec|stories|story|setup)\.[^/]+$/.test(base) ||
    /^setupTests\./.test(base)
  ) {
    return true;
  }

  return false;
}
