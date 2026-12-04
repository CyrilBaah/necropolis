import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  FOG_MAX,
  FOG_MIN,
  GEOMETRY,
  causePhrase,
  exorcisedLabel,
  fogDensity,
  keepBuriedAdvice,
  layoutScene,
  sceneCapacity,
  sceneCaretakerLine,
  sceneSlots,
  sidePhrase,
  typeQuotas,
  verdict,
  type SceneLayout,
} from "../../lib/ui/scene.js";
import { pickWorst } from "../../lib/ui/graveyard.js";
import type { EntityType, GraveyardEntity } from "../../scanner/types.js";

const TYPES: EntityType[] = ["tombstone", "zombie", "ghost", "crypt"];
const LAYOUTS: SceneLayout[] = ["wide", "narrow"];

function grave(
  id: string,
  severity: 1 | 2 | 3,
  type: EntityType = "tombstone",
  evidence: GraveyardEntity["evidence"] = []
): GraveyardEntity {
  return { id, type, title: id, ref: id, evidence, severity, epitaph: `Here lies ${id}`, remediation: `fix ${id}` };
}

const repo = { owner: "o", repo: "r", url: "https://github.com/o/r" };

const gravesArb = fc
  .array(fc.record({ severity: fc.constantFrom(1, 2, 3) as fc.Arbitrary<1 | 2 | 3>, type: fc.constantFrom(...TYPES) }), {
    maxLength: 60,
  })
  .map((xs) => xs.map((x, i) => grave(`g${i}`, x.severity, x.type)));

describe("verdict", () => {
  it("maps score bands to one word", () => {
    expect(verdict(100)).toBe("Resting");
    expect(verdict(80)).toBe("Resting");
    expect(verdict(79)).toBe("Restless");
    expect(verdict(55)).toBe("Restless");
    expect(verdict(54)).toBe("Haunted");
    expect(verdict(30)).toBe("Haunted");
    expect(verdict(29)).toBe("Cursed");
    expect(verdict(0)).toBe("Cursed");
  });

  it("never gets worse as the score rises", () => {
    const rank = { Cursed: 0, Haunted: 1, Restless: 2, Resting: 3 };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        return rank[verdict(lo)] <= rank[verdict(hi)];
      })
    );
  });
});

describe("fogDensity", () => {
  it("is thickest for a cursed repo and lightest for a resting one", () => {
    expect(fogDensity(0)).toBeCloseTo(FOG_MAX);
    expect(fogDensity(100)).toBeCloseTo(FOG_MIN);
  });

  it("thins as health rises and stays in range, even for bad input", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), fc.double({ noNaN: false }), (a, b) => {
        const da = fogDensity(a);
        expect(da).toBeGreaterThanOrEqual(FOG_MIN - 1e-9);
        expect(da).toBeLessThanOrEqual(FOG_MAX + 1e-9);
        if (Number.isFinite(a) && Number.isFinite(b) && a <= b) {
          expect(fogDensity(b)).toBeLessThanOrEqual(da + 1e-9);
        }
      })
    );
  });
});

describe("exorcisedLabel", () => {
  it("counts exorcisms out of the total", () => {
    expect(exorcisedLabel(0, 55)).toBe("0 of 55 exorcised");
    expect(exorcisedLabel(3, 55)).toBe("3 of 55 exorcised");
  });
});

describe("sceneSlots", () => {
  it.each(LAYOUTS)("gives %s slots inside the scene, on or below the hill crest", (layout) => {
    const g = GEOMETRY[layout];
    const slots = sceneSlots(layout);
    expect(slots).toHaveLength(sceneCapacity(layout));
    for (const s of slots) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(g.width);
      expect(s.y).toBeGreaterThanOrEqual(g.hillY(s.x));
      expect(s.y).toBeLessThanOrEqual(g.height);
    }
    // No two slots share a spot.
    expect(new Set(slots.map((s) => `${s.x},${s.y}`)).size).toBe(slots.length);
  });

  it("fills the front row first", () => {
    const slots = sceneSlots("wide");
    expect(slots[0]!.row).toBe("front");
    expect(slots.at(-1)!.row).toBe("back");
  });
});

describe("layoutScene", () => {
  it("places the worst graves first, front and centre", () => {
    const graves = [grave("a", 1), grave("b", 3), grave("c", 2)];
    const { placed } = layoutScene(graves, new Set(), "wide");
    expect(placed.map((p) => p.entity.id)).toEqual(["b", "c", "a"]);
    expect(placed[0]!.slot.row).toBe("front");
  });

  it("makes critical graves bigger than minor ones in the same row", () => {
    const { placed } = layoutScene([grave("big", 3), grave("small", 1)], new Set(), "wide");
    expect(placed[0]!.scale).toBeGreaterThan(placed[1]!.scale);
  });

  it("never shows exorcised graves, never repeats a grave, and accounts for every alive grave", () => {
    fc.assert(
      fc.property(gravesArb, fc.constantFrom(...LAYOUTS), fc.array(fc.nat(), { maxLength: 40 }), (graves, layout, picks) => {
        const banished = [...new Set(picks.filter(() => graves.length > 0).map((p) => graves[p % graves.length]!.id))];
        const { placed, waiting } = layoutScene(graves, banished, layout);
        const ids = placed.map((p) => p.entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) expect(banished).not.toContain(id);
        expect(placed.length).toBeLessThanOrEqual(sceneCapacity(layout));
        expect(placed.length + waiting).toBe(graves.length - banished.length);
        // The scene is full whenever graves are waiting.
        if (waiting > 0) expect(placed.length).toBe(sceneCapacity(layout));
      })
    );
  });

  it("refills an exorcised slot without moving any other grave", () => {
    fc.assert(
      fc.property(gravesArb, fc.constantFrom(...LAYOUTS), fc.array(fc.nat(), { maxLength: 30 }), (graves, layout, picks) => {
        const banished: string[] = [];
        let before = layoutScene(graves, banished, layout);
        for (const p of picks) {
          if (graves.length === 0) return;
          const id = graves[p % graves.length]!.id;
          if (banished.includes(id)) continue;
          banished.push(id);
          const after = layoutScene(graves, banished, layout);
          const slotOf = (r: typeof after) => new Map(r.placed.map((x) => [x.entity.id, x.slot.index]));
          const was = slotOf(before);
          for (const [gid, slot] of slotOf(after)) {
            if (was.has(gid)) expect(slot).toBe(was.get(gid));
          }
          before = after;
        }
      })
    );
  });

  it("is deterministic", () => {
    fc.assert(
      fc.property(gravesArb, (graves) => {
        expect(layoutScene(graves, [], "wide")).toEqual(layoutScene(graves, [], "wide"));
      })
    );
  });

  it("doesn't let many severe graves of one type crowd out another type", () => {
    const crypts = Array.from({ length: 42 }, (_, i) => grave(`c${i}`, i < 23 ? 3 : 2, "crypt"));
    const ghosts = Array.from({ length: 30 }, (_, i) => grave(`h${i}`, 1, "ghost"));
    const { placed } = layoutScene([...crypts, ...ghosts], new Set(), "wide");
    const shown = placed.filter((p) => p.entity.type === "ghost").length;
    expect(shown).toBeGreaterThanOrEqual(8);
    // The front row still goes to the worst graves.
    expect(placed.filter((p) => p.slot.row === "front").every((p) => p.entity.severity === 3)).toBe(true);
  });

  it("shows every type present, and fills the hill whenever graves wait", () => {
    fc.assert(
      fc.property(gravesArb, fc.constantFrom(...LAYOUTS), (graves, layout) => {
        const { placed } = layoutScene(graves, [], layout);
        const types = new Set(graves.map((g) => g.type));
        for (const t of types) expect(placed.some((p) => p.entity.type === t)).toBe(true);
        const q = typeQuotas(graves, sceneCapacity(layout));
        const sum = [...q.values()].reduce((a, b) => a + b, 0);
        expect(sum).toBe(Math.min(graves.length, sceneCapacity(layout)));
        for (const [t, n] of q) expect(n).toBeLessThanOrEqual(graves.filter((g) => g.type === t).length);
      })
    );
  });

  it("puts tombstones in the front row, ahead of worse graves of other types", () => {
    fc.assert(
      fc.property(gravesArb, fc.constantFrom(...LAYOUTS), (graves, layout) => {
        const { placed } = layoutScene(graves, [], layout);
        const front = placed.filter((p) => p.slot.row === "front");
        const frontSize = sceneSlots(layout).filter((s) => s.row === "front").length;
        const tombs = placed.filter((p) => p.entity.type === "tombstone").length;
        const tombsInFront = front.filter((p) => p.entity.type === "tombstone").length;
        expect(tombsInFront).toBe(Math.min(tombs, frontSize));
      })
    );
  });

  it("refills an exorcised slot with a grave of the same type when one is waiting", () => {
    const ghosts = Array.from({ length: 30 }, (_, i) => grave(`h${i}`, 1, "ghost"));
    const crypts = Array.from({ length: 30 }, (_, i) => grave(`c${i}`, 3, "crypt"));
    const graves = [...ghosts, ...crypts];
    const before = layoutScene(graves, [], "wide");
    const ghost = before.placed.find((p) => p.entity.type === "ghost")!;
    const after = layoutScene(graves, [ghost.entity.id], "wide");
    const refill = after.placed.find((p) => p.slot.index === ghost.slot.index)!;
    expect(refill.entity.type).toBe("ghost");
    expect(refill.entity.id).not.toBe(ghost.entity.id);
  });
});

describe("sidePhrase", () => {
  it("describes where on the hill a grave stands", () => {
    expect(sidePhrase(100, "wide")).toBe("on the left");
    expect(sidePhrase(600, "wide")).toBe("in the middle");
    expect(sidePhrase(1100, "wide")).toBe("on the right");
    expect(sidePhrase(50, "narrow")).toBe("on the left");
  });
});

describe("causePhrase", () => {
  it("names the specific reason", () => {
    expect(causePhrase(grave("c", 3, "crypt", [{ label: "Status", value: "Deprecated" }]))).toBe(
      "its package is deprecated"
    );
    expect(causePhrase(grave("c", 2, "crypt", [{ label: "Major versions behind", value: "1" }]))).toBe(
      "it's 1 major version behind"
    );
    expect(causePhrase(grave("z", 2, "zombie", [{ label: "Days inactive", value: "812" }]))).toBe(
      "it hasn't moved in 812 days"
    );
    expect(causePhrase(grave("t", 1))).toBe("nothing imports it");
  });
});

describe("sceneCaretakerLine", () => {
  it("points at the worst grave, says where and why, and ends with the next step", () => {
    const graves = [
      grave("old", 3, "crypt", [{ label: "Status", value: "Deprecated" }]),
      grave("b", 1),
    ];
    const { placed } = layoutScene(graves, new Set(), "wide");
    const line = sceneCaretakerLine({ entities: graves, truncated: false, repo }, new Set(), placed, "wide");
    expect(line).toBe("Start with the crypt in the middle; its package is deprecated. Click it to read the autopsy.");
  });

  it("always names a grave that is actually on the hill", () => {
    fc.assert(
      fc.property(gravesArb.filter((g) => g.length > 0), fc.constantFrom(...LAYOUTS), fc.nat(), (graves, layout, k) => {
        const banished = new Set(graves.slice(0, k % graves.length).map((g) => g.id));
        const { placed } = layoutScene(graves, banished, layout);
        const next = pickWorst(graves, banished, 1)[0];
        const line = sceneCaretakerLine({ entities: graves, truncated: false, repo }, banished, placed, layout);
        expect(line.length).toBeGreaterThan(0);
        if (next) expect(placed.some((p) => p.entity.id === next.id)).toBe(true);
      })
    );
  });

  it("falls back to the plain line for an empty graveyard", () => {
    const line = sceneCaretakerLine({ entities: [], truncated: false, repo }, new Set(), [], "wide");
    expect(line).toContain("Not a single grave");
  });
});

describe("keepBuriedAdvice", () => {
  it("gives advice for every grave type", () => {
    for (const t of TYPES) expect(keepBuriedAdvice(grave("x", 1, t)).length).toBeGreaterThan(0);
  });

  it("tailors zombie and ghost advice to the finding", () => {
    expect(keepBuriedAdvice(grave("z", 2, "zombie", [{ label: "PR number", value: "4" }])).join(" ")).toMatch(/pull request/i);
    expect(keepBuriedAdvice(grave("z", 2, "zombie", [{ label: "Branch", value: "x" }])).join(" ")).toMatch(/branch/i);
    expect(keepBuriedAdvice(grave("g", 1, "ghost", [{ label: "Code", value: "it.skip(" }])).join(" ")).toMatch(/skipped/i);
  });
});
