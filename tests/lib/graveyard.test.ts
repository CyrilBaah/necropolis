import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  VISIBLE_PER_TYPE,
  caretakerLine,
  daysInactive,
  describeError,
  formatEvidenceValue,
  groupView,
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
  const codes: ErrorCode[] = ["INVALID_URL", "NOT_FOUND", "RATE_LIMIT", "UPSTREAM", "NETWORK", "INTERNAL"];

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

  it("an interrupted scan offers a retry first", () => {
    expect(describeError("UPSTREAM").actions[0]).toBe("retry");
    expect(toErrorCode("UPSTREAM")).toBe("UPSTREAM");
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

function zombie(id: string, days: number, severity: 1 | 2 | 3 = 1): GraveyardEntity {
  return { ...grave(id, severity, "zombie"), evidence: [{ label: "Days inactive", value: String(days) }] };
}

describe("groupView", () => {
  it("shows the 10 oldest zombies and summarises the rest", () => {
    const zombies = Array.from({ length: 50 }, (_, i) => zombie(`pr${i}`, 100 + i));
    const sorted = groupGraves(zombies)[0]!.graves;
    const view = groupView("zombie", sorted, false);
    expect(view.shown).toHaveLength(10);
    expect(view.shown[0]!.id).toBe("pr49");
    expect(view.shown.map(daysInactive)).toEqual([149, 148, 147, 146, 145, 144, 143, 142, 141, 140]);
    expect(view.summary).toBe("and 40 more restless souls");
  });

  it("uses the singular for one hidden zombie and nothing when all fit", () => {
    const eleven = Array.from({ length: 11 }, (_, i) => zombie(`z${i}`, 100 + i));
    expect(groupView("zombie", eleven, false).summary).toBe("and 1 more restless soul");
    expect(groupView("zombie", eleven.slice(0, 10), false).summary).toBeNull();
    expect(groupView("zombie", eleven, true).shown).toHaveLength(11);
  });

  it("property: shown + hidden always equals the group size, and shown never exceeds the limit unless expanded", () => {
    const type = fc.constantFrom("tombstone" as const, "zombie" as const, "ghost" as const, "crypt" as const);
    fc.assert(
      fc.property(type, fc.nat(80), fc.boolean(), (t, count, expanded) => {
        const graves = Array.from({ length: count }, (_, i) => grave(`g${i}`, 1, t));
        const view = groupView(t, graves, expanded);
        const limitOk = expanded || view.shown.length <= VISIBLE_PER_TYPE[t];
        return view.shown.length + view.hiddenCount === count && limitOk && (view.hiddenCount === 0) === (view.summary === null);
      })
    );
  });

  it("property: zombies are shown oldest first within a severity", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 90, max: 2000 }), { maxLength: 40 }), (days) => {
        const graves = groupGraves(days.map((d, i) => zombie(`z${i}`, d)))[0]?.graves ?? [];
        const shown = groupView("zombie", graves, false).shown.map(daysInactive);
        return shown.every((d, i) => i === 0 || shown[i - 1]! >= d);
      })
    );
  });
});

describe("pickWorst — mixes types", () => {
  it("does not let one type fill every slot at the same severity", () => {
    const graves = [
      ...Array.from({ length: 20 }, (_, i) => zombie(`z${i}`, 400 + i, 3)),
      grave("crypt1", 3, "crypt"),
      grave("ghost1", 3, "ghost"),
    ];
    expect(pickWorst(graves, new Set()).map((g) => g.type).sort()).toEqual(["crypt", "ghost", "zombie"]);
  });

  it("still prefers higher severity over variety", () => {
    const graves = [zombie("z1", 400, 3), zombie("z2", 500, 3), grave("c1", 1, "crypt")];
    expect(pickWorst(graves, new Set(), 2).map((g) => g.id)).toEqual(["z2", "z1"]);
  });

  it("property: every picked grave is at least as severe as every unpicked one", () => {
    const arb = fc.array(
      fc.record({
        severity: fc.constantFrom(1 as const, 2 as const, 3 as const),
        type: fc.constantFrom("tombstone" as const, "zombie" as const, "ghost" as const, "crypt" as const),
      }),
      { maxLength: 30 }
    );
    fc.assert(
      fc.property(arb, fc.nat(6), (items, n) => {
        const graves = items.map((it, i) => grave(`g${i}`, it.severity, it.type));
        const picked = pickWorst(graves, new Set(), n);
        const pickedIds = new Set(picked.map((g) => g.id));
        const minPicked = Math.min(...picked.map((g) => g.severity));
        return graves.filter((g) => !pickedIds.has(g.id)).every((g) => picked.length < n || g.severity <= minPicked);
      })
    );
  });
});

describe("formatEvidenceValue", () => {
  it("shows ISO timestamps as a plain date", () => {
    expect(formatEvidenceValue("2025-12-01T16:16:43Z")).toBe("2025-12-01");
    expect(formatEvidenceValue("2025-12-01T16:16:43.000Z")).toBe("2025-12-01");
  });

  it("leaves everything else alone", () => {
    for (const v of ["367", "^7.10.4", "2025-12-01", "update to eslint 9", ""]) {
      expect(formatEvidenceValue(v)).toBe(v);
    }
  });
});
