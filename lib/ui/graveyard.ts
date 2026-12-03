/**
 * Pure UI logic for the graveyard page: ordering graves, choosing the next
 * action, and turning API errors into Caretaker copy. No React here, so it is
 * unit-tested directly.
 */
import type { EntityType, GraveyardEntity, ScanResult } from "../../scanner/types.js";

export const TYPE_ORDER: readonly EntityType[] = ["tombstone", "zombie", "ghost", "crypt"];

/** Severity descending, then type order, then ref, so the order is stable. */
export function compareGraves(a: GraveyardEntity, b: GraveyardEntity): number {
  return (
    b.severity - a.severity ||
    TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
    a.ref.localeCompare(b.ref)
  );
}

/** The `n` worst graves that have not been banished yet. */
export function pickWorst(
  entities: GraveyardEntity[],
  banished: ReadonlySet<string>,
  n = 3
): GraveyardEntity[] {
  return entities
    .filter((e) => !banished.has(e.id))
    .sort(compareGraves)
    .slice(0, n);
}

/** Entities grouped by type in TYPE_ORDER, each group sorted worst first. */
export function groupGraves(
  entities: GraveyardEntity[]
): Array<{ type: EntityType; graves: GraveyardEntity[] }> {
  return TYPE_ORDER.map((type) => ({
    type,
    graves: entities.filter((e) => e.type === type).sort(compareGraves),
  })).filter((g) => g.graves.length > 0);
}

// ---------------------------------------------------------------------------
// Primary action
// ---------------------------------------------------------------------------

export type PrimaryAction =
  | { kind: "exorcise"; label: string; targets: GraveyardEntity[] }
  | { kind: "scan-another"; label: string };

/**
 * The one obvious next action after a scan. While graves remain it is
 * "Exorcise the N worst graves" (first round) or "Exorcise the next N".
 */
export function primaryAction(
  entities: GraveyardEntity[],
  banished: ReadonlySet<string>
): PrimaryAction {
  const targets = pickWorst(entities, banished, 3);
  if (targets.length === 0) {
    return { kind: "scan-another", label: "Scan another repo" };
  }
  const graves = targets.length === 1 ? "grave" : "graves";
  const label =
    banished.size === 0
      ? targets.length === 1
        ? "Exorcise the worst grave"
        : `Exorcise the ${targets.length} worst ${graves}`
      : `Exorcise the next ${targets.length === 1 ? "grave" : targets.length}`;
  return { kind: "exorcise", label, targets };
}

// ---------------------------------------------------------------------------
// Caretaker
// ---------------------------------------------------------------------------

export const CARETAKER_WELCOME =
  "Every stone here marks code your repository has forgotten. Name a repo, or pick a demo below, and I'll show you where the bodies are buried.";

/** The Caretaker's line for a finished scan. Always ends with the next step. */
export function caretakerLine(
  result: Pick<ScanResult, "entities" | "truncated" | "repo">,
  banished: ReadonlySet<string>
): string {
  const total = result.entities.length;
  const remaining = result.entities.filter((e) => !banished.has(e.id)).length;
  const name = `${result.repo.owner}/${result.repo.repo}`;
  const truncatedNote = result.truncated
    ? " The yard was too large to walk in one night, so I read the first 500 files and left dead code alone rather than guess."
    : "";

  if (total === 0) {
    return `Not a single grave in ${name}. I've buried a great many repositories; this one is unusually tidy. Try another.${truncatedNote}`;
  }
  if (remaining === 0) {
    return `Every grave in ${name} has been laid to rest. Paste the fixes into your repo, then scan another.`;
  }
  if (banished.size === 0) {
    const graves = total === 1 ? "grave" : "graves";
    return `${total} ${graves} in ${name}. Start with the worst; the button below copies their fixes.${truncatedNote}`;
  }
  const left = remaining === 1 ? "1 grave remains" : `${remaining} graves remain`;
  return `${banished.size} laid to rest, ${left}. The next worst are waiting.`;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type ErrorCode =
  | "INVALID_URL"
  | "NOT_FOUND"
  | "RATE_LIMIT"
  | "NETWORK"
  | "INTERNAL";

export type ErrorAction = "edit-url" | "add-token" | "try-demo" | "retry";

export interface ErrorCopy {
  /** What happened, in the Caretaker's voice. */
  title: string;
  /** How to fix it, plainly. */
  fix: string;
  /** Buttons that perform the fix, primary first. */
  actions: ErrorAction[];
}

/** Map an API error code (unknown codes count as INTERNAL) to a known code. */
export function toErrorCode(code: unknown): ErrorCode {
  const known: ErrorCode[] = ["INVALID_URL", "NOT_FOUND", "RATE_LIMIT", "NETWORK", "INTERNAL"];
  return known.includes(code as ErrorCode) ? (code as ErrorCode) : "INTERNAL";
}

/**
 * Funny-but-helpful copy for each error. Every entry says how to fix the
 * problem and offers at least one button that does it.
 *
 * GitHub returns 404 for private repos without a token, so "not found" and
 * "private" share one message.
 */
export function describeError(
  code: ErrorCode,
  opts: { resetAt?: string | null; now?: Date } = {}
): ErrorCopy {
  switch (code) {
    case "INVALID_URL":
      return {
        title: "That address leads nowhere I know.",
        fix: "Paste a GitHub repository URL, like https://github.com/owner/repo.",
        actions: ["edit-url", "try-demo"],
      };
    case "NOT_FOUND":
      return {
        title: "We dug where you pointed and found no repository.",
        fix: "Check the owner and name are spelled right. If the repo is private, add a GitHub token that can read it.",
        actions: ["edit-url", "add-token"],
      };
    case "RATE_LIMIT":
      return {
        title: "GitHub's gatekeeper has stopped answering for now.",
        fix: `Add a personal access token to keep digging, or ${waitPhrase(opts.resetAt, opts.now)}.`,
        actions: ["add-token", "try-demo"],
      };
    case "NETWORK":
      return {
        title: "The lantern went out somewhere between here and GitHub.",
        fix: "Check your connection, then try again.",
        actions: ["retry"],
      };
    case "INTERNAL":
      return {
        title: "Something collapsed in the catacombs.",
        fix: "Try again. If it keeps happening, a demo graveyard will still work.",
        actions: ["retry", "try-demo"],
      };
  }
}

/** "wait about 12 minutes" from an ISO reset time; a safe fallback otherwise. */
export function waitPhrase(resetAt?: string | null, now: Date = new Date()): string {
  const reset = resetAt ? new Date(resetAt).getTime() : NaN;
  if (!Number.isFinite(reset) || !Number.isFinite(now.getTime())) {
    return "wait up to an hour";
  }
  const minutes = Math.ceil((reset - now.getTime()) / 60_000);
  if (minutes <= 1) return "wait a minute";
  if (minutes > 60) return "wait up to an hour";
  return `wait about ${minutes} minutes`;
}
