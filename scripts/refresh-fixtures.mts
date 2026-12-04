/**
 * Refresh the demo-cache fixtures with real data from GitHub.
 *
 * Usage: GITHUB_TOKEN=<token> npx tsx scripts/refresh-fixtures.mts [owner/repo ...]
 *        GITHUB_TOKEN=$(gh auth token) npx tsx scripts/refresh-fixtures.mts moment/luxon
 *
 * With no arguments every demo repo is refreshed; name repos to refresh only those.
 *
 * Fetches each demo repo through the real fetcher (bypassing the cache) and
 * writes lib/github/fixtures/<owner>-<repo>.json. A token is strongly
 * recommended: each repo costs ~500 API requests.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { fetchRepoData } from "../lib/github/fetcher.js";

// [owner, repo, fixture file name] — names must match lib/github/demo-cache.ts.
const DEMO_REPOS = [
  ["facebook", "react", "facebook-react.json"],
  ["moment", "luxon", "moment-luxon.json"],
  ["expressjs", "express", "expressjs-express.json"],
] as const;

const fixturesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../lib/github/fixtures"
);
const token = process.env["GITHUB_TOKEN"];

if (!token) {
  console.warn("No GITHUB_TOKEN set; you will likely hit the 60 requests/hour limit.");
}

const only = new Set(process.argv.slice(2).map((r) => r.toLowerCase()));

for (const [owner, repo, fixture] of DEMO_REPOS) {
  if (only.size > 0 && !only.has(`${owner}/${repo}`.toLowerCase())) continue;
  const start = Date.now();
  const data = await fetchRepoData(owner, repo, token);
  const file = path.join(fixturesDir, fixture);
  const json = JSON.stringify(data);
  writeFileSync(file, json + "\n");
  console.log(
    `${owner}/${repo}: ${data.files.length} files, ${data.branches.length} branches, ` +
      `${data.pullRequests.length} PRs, ${data.npmInfos.length} deps, ` +
      `truncated=${data.truncated}, ${(json.length / 1024).toFixed(0)} KB, ` +
      `${((Date.now() - start) / 1000).toFixed(1)}s`
  );
}
