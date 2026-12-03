import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  caretakerLine,
  describeError,
  groupGraves,
  pickWorst,
  primaryAction,
  toErrorCode,
  waitPhrase,
  type ErrorCode,
} from "../../lib/ui/graveyard.js";
import type { GraveyardEntity } from "../../scanner/types.js";

function grave(
  id: string,
  severity: 1 | 2 | 3,
  type: GraveyardEntity["type"] = "tombstone"
): GraveyardEntity {
  return {
    id,
    type,
    title: id,
    ref: id,
    evidence: [],
    severity,
    epitaph: `Here lies ${id}`,
    remediation: `fix ${id}`,
  };
}

const repo = { owner: "o", repo: "r", url: "https://github.com/o/r" };

describe("pickWorst", () => {
  it("returns the highest-severity graves first", () => {
    const graves = [grave("a", 1), grave("b", 3), grave("c", 2), grave("d", 3)];
    expect(pickWorst(graves, new Set()).map((g) => g.id)).toEqual(["b", "d", "c"]);
  });

  it("skips banished graves", () => {
    const graves = [grave("a", 3), grave("b", 2), grave("c", 1)];
    expect(pickWorst(graves, new Set(["a"])).map((g) => g.id)).toEqual(["b", "c"]);
  });

  it("does not mutate its input", () => {
    const graves = [grave("a", 1), grave("b", 3)];
    pickWorst(graves, new Set());
    expect(graves.map((g) => g.id)).toEqual(["a", "b"]);
  });

  it("property: never returns more than n or a banished grave", () => {
    const arb = fc.array(
      fc.record({ id: fc.uuid(), severity: fc.constantFrom(1 as const, 2 as const, 3 as const) }),
      { maxLength: 30 }
    );
    fc.assert(
      fc.property(arb, fc.nat(5), (items, n) => {
        const graves = items.map((i) => grave(i.id, i.severity));
        const banished = new Set(graves.filter((_, i) => i % 2 === 0).map((g) => g.id));
        const picked = pickWorst(graves, banished, n);
        return picked.length <= n && picked.every((g) => !banished.has(g.id));
      })
    );
  });
});

describe("groupGraves", () => {
  it("groups in type order, worst first, and drops empty groups", () => {
    const groups = groupGraves([
      grave("g1", 1, "ghost"),
      grave("t1", 1, "tombstone"),
      grave("t2", 3, "tombstone"),
    ]);
    expect(groups.map((g) => g.type)).toEqual(["tombstone", "ghost"]);
    expect(groups[0]!.graves.map((g) => g.id)).toEqual(["t2", "t1"]);
  });
});

describe("primaryAction", () => {
  it("offers to exorcise the 3 worst graves first", () => {
    const graves = [grave("a", 1), grave("b", 2), grave("c", 3), grave("d", 1)];
    const action = primaryAction(graves, new Set());
    expect(action.kind).toBe("exorcise");
    expect(action.label).toBe("Exorcise the 3 worst graves");
  });

  it("uses the real count when fewer than 3 graves exist", () => {
    expect(primaryAction([grave("a", 1), grave("b", 1)], new Set()).label).toBe(
      "Exorcise the 2 worst graves"
    );
    expect(primaryAction([grave("a", 1)], new Set()).label).toBe("Exorcise the worst grave");
  });

  it("offers the next batch after an exorcism", () => {
    const graves = [grave("a", 3), grave("b", 2), grave("c", 1), grave("d", 1)];
    expect(primaryAction(graves, new Set(["a"])).label).toBe("Exorcise the next 3");
    expect(primaryAction(graves, new Set(["a", "b", "c"])).label).toBe("Exorcise the next grave");
  });

  it("suggests scanning another repo when nothing is left", () => {
    expect(primaryAction([], new Set())).toEqual({
      kind: "scan-another",
      label: "Scan another repo",
    });
    expect(primaryAction([grave("a", 1)], new Set(["a"])).kind).toBe("scan-another");
  });
});

describe("caretakerLine", () => {
  it("counts graves and points at the next action", () => {
    const line = caretakerLine({ repo, entities: [grave("a", 1), grave("b", 2)], truncated: false }, new Set());
    expect(line).toContain("2 graves in o/r");
    expect(line).toMatch(/button below/);
  });

  it("explains a truncated scan", () => {
    const line = caretakerLine({ repo, entities: [grave("a", 1)], truncated: true }, new Set());
    expect(line).toContain("first 500 files");
  });

  it("handles an empty graveyard with a next step", () => {
    const line = caretakerLine({ repo, entities: [], truncated: false }, new Set());
    expect(line).toContain("Not a single grave");
    expect(line).toContain("Try another");
  });

  it("tracks progress after exorcisms", () => {
    const graves = [grave("a", 1), grave("b", 1), grave("c", 1)];
    expect(caretakerLine({ repo, entities: graves, truncated: false }, new Set(["a"]))).toContain(
      "1 laid to rest, 2 graves remain"
    );
    expect(
      caretakerLine({ repo, entities: graves, truncated: false }, new Set(["a", "b", "c"]))
    ).toContain("scan another");
  });

  it("never uses exclamation marks", () => {
    const cases = [
      caretakerLine({ repo, entities: [], truncated: true }, new Set()),
      caretakerLine({ repo, entities: [grave("a", 1)], truncated: true }, new Set()),
      caretakerLine({ repo, entities: [grave("a", 1)], truncated: false }, new Set(["a"])),
    ];
    for (const line of cases) expect(line).not.toContain("!");
  });
});

describe("describeError", () => {
  const codes: ErrorCode[] = ["INVALID_URL", "NOT_FOUND", "RATE_LIMIT", "NETWORK", "INTERNAL"];

  it("every error says how to fix it and offers an action", () => {
    for (const code of codes) {
      const copy = describeError(code);
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.fix.length).toBeGreaterThan(0);
      expect(copy.actions.length).toBeGreaterThan(0);
      expect(copy.title + copy.fix).not.toContain("!");
    }
  });

  it("not found covers private repos and offers a token", () => {
    const copy = describeError("NOT_FOUND");
    expect(copy.fix).toMatch(/private/);
    expect(copy.actions).toContain("add-token");
  });

  it("rate limit includes how long to wait", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const copy = describeError("RATE_LIMIT", { resetAt: "2026-01-01T00:12:00Z", now });
    expect(copy.fix).toContain("wait about 12 minutes");
    expect(copy.actions[0]).toBe("add-token");
  });

  it("maps unknown codes to INTERNAL", () => {
    expect(toErrorCode("BAD_REQUEST")).toBe("INTERNAL");
    expect(toErrorCode(undefined)).toBe("INTERNAL");
    expect(toErrorCode("RATE_LIMIT")).toBe("RATE_LIMIT");
  });
});

describe("waitPhrase", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  it("handles missing, past, and far-future reset times", () => {
    expect(waitPhrase(null, now)).toBe("wait up to an hour");
    expect(waitPhrase("garbage", now)).toBe("wait up to an hour");
    expect(waitPhrase("2025-12-31T23:00:00Z", now)).toBe("wait a minute");
    expect(waitPhrase("2026-01-01T05:00:00Z", now)).toBe("wait up to an hour");
  });
});
