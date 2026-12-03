import { NextRequest, NextResponse } from "next/server";
import { scanRepo } from "../../../scanner/index.js";
import { InvalidRepoUrlError } from "../../../scanner/errors.js";

export const runtime = "nodejs";
// Allow up to 60 s for large repos
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let repoUrl: string;
  let token: string | undefined;

  try {
    const body = (await req.json()) as { repoUrl?: unknown; token?: unknown };
    if (typeof body.repoUrl !== "string" || !body.repoUrl.trim()) {
      return NextResponse.json(
        { error: "INVALID_URL", message: "No repository URL provided." },
        { status: 400 }
      );
    }
    repoUrl = body.repoUrl.trim();
    token =
      typeof body.token === "string" && body.token.trim()
        ? body.token.trim()
        : (process.env["GITHUB_TOKEN"] ?? undefined);
  } catch {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: "Malformed request body." },
      { status: 400 }
    );
  }

  try {
    const result = await scanRepo({ repoUrl, token });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof InvalidRepoUrlError) {
      return NextResponse.json(
        {
          error: "INVALID_URL",
          message: `That doesn't appear to be a GitHub repository URL. Expected https://github.com/{owner}/{repo}.`,
        },
        { status: 400 }
      );
    }

    if (err instanceof Error) {
      if (err.name === "RepoNotFoundError") {
        return NextResponse.json(
          {
            error: "NOT_FOUND",
            message: `That repository could not be found. It may be private, deleted, or misspelled.`,
          },
          { status: 404 }
        );
      }

      if (err.name === "ScanFailedError") {
        console.error("[scan] Scan failed:", err.cause ?? err);
        return NextResponse.json(
          {
            error: "UPSTREAM",
            message: "GitHub stopped answering before the scan finished. Try again in a moment.",
          },
          { status: 502 }
        );
      }

      if (err.name === "RateLimitError") {
        // Send the reset time as ISO so the browser can show it in the
        // viewer's own time zone.
        const resetAt = (err as Error & { resetAt?: Date | null }).resetAt;
        return NextResponse.json(
          {
            error: "RATE_LIMIT",
            message: "The GitHub API rate limit has been reached. Add a personal access token or wait for the limit to reset.",
            resetAt: resetAt instanceof Date && !isNaN(resetAt.getTime()) ? resetAt.toISOString() : null,
          },
          { status: 429 }
        );
      }
    }

    console.error("[scan] Unexpected error:", err);
    return NextResponse.json(
      {
        error: "INTERNAL",
        message: "Something went wrong deep in the catacombs. Try again shortly.",
      },
      { status: 500 }
    );
  }
}
