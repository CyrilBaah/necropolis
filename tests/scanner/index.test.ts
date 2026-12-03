import { describe, it, expect } from "vitest";
import { scanRepo } from "../../scanner/index.js";
import { InvalidRepoUrlError } from "../../scanner/errors.js";

describe("scanRepo", () => {
  it("resolves for a demo repo (facebook/react) without hitting the network", async () => {
    const result = await scanRepo({ repoUrl: "https://github.com/facebook/react" });
    expect(result).toBeDefined();
    expect(result.repo.owner).toBe("facebook");
    expect(result.repo.repo).toBe("react");
    expect(result.healthScore).toBeGreaterThanOrEqual(0);
    expect(result.healthScore).toBeLessThanOrEqual(100);
    expect(result.scannedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/); // ISO 8601
  });

  it("skips dead-code detection when the scan was truncated", async () => {
    // The react fixture exceeds the 500-file cap, so importers of many files
    // were never fetched and tombstones would be false positives.
    const result = await scanRepo({ repoUrl: "https://github.com/facebook/react" });
    expect(result.truncated).toBe(true);
    expect(result.entities.filter((e) => e.type === "tombstone")).toEqual([]);
  });

  it("runs dead-code detection on a complete scan", async () => {
    const result = await scanRepo({ repoUrl: "https://github.com/expressjs/express" });
    expect(result.truncated).toBe(false);
    expect(result.hasPackageJson).toBe(true);
    expect(result.entities.length).toBeGreaterThan(0);
  });

  it("throws InvalidRepoUrlError for a malformed URL", async () => {
    await expect(scanRepo({ repoUrl: "not-a-url" })).rejects.toThrow(
      InvalidRepoUrlError
    );
  });

  it("throws InvalidRepoUrlError when the URL is not from github.com", async () => {
    await expect(
      scanRepo({ repoUrl: "https://gitlab.com/owner/repo" })
    ).rejects.toThrow(InvalidRepoUrlError);
  });

  it("sets scannedAt before fetching begins", async () => {
    const before = new Date();
    const result = await scanRepo({ repoUrl: "https://github.com/facebook/react" });
    const scannedTime = new Date(result.scannedAt);
    const after = new Date();
    // scannedAt should be very close to the start of the call (not the end)
    expect(scannedTime.getTime()).toBeGreaterThanOrEqual(before.getTime() - 100);
    expect(scannedTime.getTime()).toBeLessThanOrEqual(after.getTime());
  });

  it("accepts a URL without a leading protocol", async () => {
    const result = await scanRepo({ repoUrl: "github.com/facebook/react" });
    expect(result.repo.owner).toBe("facebook");
    expect(result.repo.repo).toBe("react");
  });

  it("strips .git suffix from the repo name", async () => {
    const result = await scanRepo({
      repoUrl: "https://github.com/facebook/react.git",
    });
    expect(result.repo.repo).toBe("react");
  });
});

describe("scanRepo — detector wiring", () => {
  it("runs the ghost detector on every fetched file", async () => {
    const { vi } = await import("vitest");
    const cache = await import("../../lib/github/demo-cache.js");
    const spy = vi.spyOn(cache, "fetchRepoDataWithCache").mockResolvedValue({
      files: [
        { path: "src/a.ts", content: "// TODO: finish this" },
        { path: "test/a.test.js", content: "it.skip('later', () => {})" },
        { path: "lib/b.js", content: "fetch('/todo.txt')" },
      ],
      branches: [],
      pullRequests: [],
      packageJson: null,
      npmInfos: [],
      truncated: false,
    });
    const result = await scanRepo({ repoUrl: "https://github.com/o/r" });
    spy.mockRestore();
    const ghosts = result.entities.filter((e) => e.type === "ghost").map((e) => e.ref).sort();
    expect(ghosts).toEqual(["src/a.ts", "test/a.test.js:1"]);
  });
});

describe("scanRepo — failures are never reported as a clean graveyard", () => {
  async function scanWith(rejection: unknown) {
    const { vi } = await import("vitest");
    const cache = await import("../../lib/github/demo-cache.js");
    const spy = vi.spyOn(cache, "fetchRepoDataWithCache").mockRejectedValue(rejection);
    try {
      return await scanRepo({ repoUrl: "https://github.com/o/r" });
    } finally {
      spy.mockRestore();
    }
  }

  it("throws ScanFailedError when GitHub returns a server error", async () => {
    const { GitHubApiError, ScanFailedError } = await import("../../scanner/errors.js");
    await expect(scanWith(new GitHubApiError(502, "Bad Gateway", "https://api.github.com/x"))).rejects.toBeInstanceOf(
      ScanFailedError
    );
  });

  it("throws ScanFailedError on a network failure", async () => {
    const { ScanFailedError } = await import("../../scanner/errors.js");
    await expect(scanWith(new TypeError("fetch failed"))).rejects.toBeInstanceOf(ScanFailedError);
  });

  it("keeps the original error as the cause", async () => {
    const cause = new TypeError("fetch failed");
    await expect(scanWith(cause)).rejects.toMatchObject({ name: "ScanFailedError", cause });
  });

  it("returns an empty graveyard for an empty repository (GitHub 409)", async () => {
    const { GitHubApiError } = await import("../../scanner/errors.js");
    const result = await scanWith(new GitHubApiError(409, "Conflict", "https://api.github.com/x"));
    expect(result.entities).toEqual([]);
    expect(result.healthScore).toBe(100);
  });

  it("still rethrows rate-limit and not-found errors unchanged", async () => {
    const { RateLimitError, RepoNotFoundError } = await import("../../scanner/errors.js");
    await expect(scanWith(new RateLimitError(null))).rejects.toBeInstanceOf(RateLimitError);
    await expect(scanWith(new RepoNotFoundError("o", "r"))).rejects.toBeInstanceOf(RepoNotFoundError);
  });
});
