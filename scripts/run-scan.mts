/**
 * CLI runner: scan one or more repos and print a summary.
 * Usage: npx tsx scripts/run-scan.mts <url> [<url> ...]
 *        GITHUB_TOKEN=<token> npx tsx scripts/run-scan.mts <url>
 *
 * Pass --live to bypass the demo fixture cache and always hit the live API.
 */
import { scanRepo } from "../scanner/index.js";
import { fetchRepoData } from "../lib/github/fetcher.js";
import { detectTombstones } from "../scanner/tombstone.js";
import { detectZombies } from "../scanner/zombie.js";
import { detectGhosts } from "../scanner/ghost.js";
import { detectCrypts } from "../scanner/crypt.js";
import { computeHealthScore } from "../scanner/health.js";
import type { GraveyardEntity, ScanResult, RepoMeta } from "../scanner/types.js";

const args = process.argv.slice(2);
const liveFlag = args.includes("--live");
const urls = args.filter((a) => !a.startsWith("--"));

if (urls.length === 0) {
  console.error("Usage: npx tsx scripts/run-scan.mts [--live] <github-url> [<github-url> ...]");
  process.exit(1);
}

const token = process.env["GITHUB_TOKEN"];

function parseOwnerRepo(url: string): { owner: string; repo: string } {
  const match = url.match(/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  if (!match) throw new Error(`Cannot parse URL: ${url}`);
  return { owner: match[1]!, repo: match[2]! };
}

async function scanLive(url: string, tok?: string): Promise<ScanResult> {
  const scannedAt = new Date().toISOString();
  const { owner, repo } = parseOwnerRepo(url);
  const repoMeta: RepoMeta = { owner, repo, url: `https://github.com/${owner}/${repo}` };
  const data = await fetchRepoData(owner, repo, tok);
  const [tombstones, zombies, ghosts, crypts] = await Promise.all([
    Promise.resolve(detectTombstones(data.files, data.packageJson)),
    Promise.resolve(detectZombies(data.branches, data.pullRequests, new Date())),
    Promise.resolve(detectGhosts(data.files)),
    Promise.resolve(detectCrypts(data.packageJson, data.npmInfos)),
  ]);
  const entities = [...tombstones, ...zombies, ...ghosts, ...crypts];
  return {
    repo: repoMeta,
    entities,
    healthScore: computeHealthScore(entities),
    scannedAt,
    truncated: data.truncated,
    hasPackageJson: data.packageJson !== null,
  };
}

function countByType(entities: GraveyardEntity[]) {
  const counts: Record<string, number> = {
    tombstone: 0,
    zombie: 0,
    ghost: 0,
    crypt: 0,
  };
  for (const e of entities) {
    counts[e.type] = (counts[e.type] ?? 0) + 1;
  }
  return counts;
}

function pickEpitaphs(entities: GraveyardEntity[], n = 3): string[] {
  const byType: Record<string, GraveyardEntity[]> = {};
  for (const e of entities) {
    if (!byType[e.type]) byType[e.type] = [];
    byType[e.type]!.push(e);
  }
  const picks: GraveyardEntity[] = [];
  for (const type of ["tombstone", "zombie", "ghost", "crypt"]) {
    const group = byType[type];
    if (group && group.length > 0) {
      const top = group.sort((a, b) => b.severity - a.severity)[0]!;
      picks.push(top);
      if (picks.length >= n) break;
    }
  }
  if (picks.length < n) {
    const pickedIds = new Set(picks.map((e) => e.id));
    const rest = entities
      .filter((e) => !pickedIds.has(e.id))
      .sort((a, b) => b.severity - a.severity);
    for (const e of rest) {
      picks.push(e);
      if (picks.length >= n) break;
    }
  }
  return picks.slice(0, n).map((e) => e.epitaph);
}

for (const url of urls) {
  console.log("\n" + "═".repeat(70));
  console.log(`Scanning: ${url}${liveFlag ? " (live — cache bypassed)" : ""}`);
  console.log("═".repeat(70));

  const start = Date.now();
  try {
    const result = liveFlag
      ? await scanLive(url, token)
      : await scanRepo({ repoUrl: url, token });
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);

    const counts = countByType(result.entities);
    const total = result.entities.length;

    console.log(`\nRepo:         ${result.repo.owner}/${result.repo.repo}`);
    console.log(`Scanned at:   ${result.scannedAt}`);
    console.log(`Duration:     ${elapsed}s`);
    console.log(`Truncated:    ${result.truncated}`);
    console.log(`\nHealth score: ${result.healthScore}/100`);
    console.log(`\nEntities (${total} total):`);
    console.log(`  💀 Tombstone  ${counts["tombstone"]} (dead files / exports)`);
    console.log(`  🧟 Zombie     ${counts["zombie"]} (stale branches / PRs)`);
    console.log(`  👻 Ghost      ${counts["ghost"]} (TODO comments / skipped tests)`);
    console.log(`  ⚰️  Crypt      ${counts["crypt"]} (deprecated / outdated deps)`);

    if (total > 0) {
      const epitaphs = pickEpitaphs(result.entities, 3);
      console.log(`\nEpitaphs:`);
      for (const epitaph of epitaphs) {
        console.log(`  "${epitaph}"`);
      }
    } else {
      console.log('\n  "The graveyard is quiet. For now."');
    }
  } catch (err) {
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.error(`\nFailed after ${elapsed}s: ${(err as Error).message}`);
  }
}
