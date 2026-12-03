import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchRepoData } from "../../lib/github/fetcher.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function response(body: unknown) {
  return {
    status: 200,
    ok: true,
    statusText: "OK",
    headers: { get: () => null },
    json: () => Promise.resolve(body),
  };
}

/** Route GitHub and npm API calls for a repo with `jsFiles` JS files plus a root package.json. */
function stubRepo(jsFiles: number) {
  const tree = [
    ...Array.from({ length: jsFiles }, (_, i) => ({
      path: `src/f${i}.ts`,
      type: "blob",
      url: `https://api.github.com/repos/o/r/git/blobs/sha${i}`,
    })),
    { path: "package.json", type: "blob", url: "https://api.github.com/repos/o/r/git/blobs/pkg" },
  ];
  const pkg = JSON.stringify({ name: "r", dependencies: { "left-pad": "^1.0.0" } });

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/trees/")) return response({ tree });
      if (url.endsWith("/git/blobs/pkg")) {
        return response({ content: Buffer.from(pkg).toString("base64"), encoding: "base64" });
      }
      if (url.includes("/git/blobs/")) {
        return response({ content: Buffer.from("export const x = 1;").toString("base64"), encoding: "base64" });
      }
      if (url.includes("registry.npmjs.org")) return response({ version: "1.3.0" });
      if (url.includes("/branches") || url.includes("/pulls")) return response([]);
      return response({ default_branch: "main" });
    })
  );
}

describe("fetchRepoData", () => {
  it("always reads the root package.json, even when the file cap is hit", async () => {
    stubRepo(600);
    const data = await fetchRepoData("o", "r");
    expect(data.truncated).toBe(true);
    expect(data.files.length).toBeLessThanOrEqual(500);
    expect(data.packageJson?.dependencies).toEqual({ "left-pad": "^1.0.0" });
    expect(data.npmInfos.map((n) => n.name)).toEqual(["left-pad"]);
  });

  it("reads package.json in a small repo", async () => {
    stubRepo(3);
    const data = await fetchRepoData("o", "r");
    expect(data.truncated).toBe(false);
    expect(data.packageJson?.name).toBe("r");
  });
});
