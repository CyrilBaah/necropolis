/**
 * Pure logic for the graveyard scene: where each grave stands on the hill,
 * how thick the fog is, the gauge verdict, and what the Caretaker points at.
 * No React, so it is unit-tested directly.
 */
import type { EntityType, GraveyardEntity, ScanResult, Severity } from "../../scanner/types.js";
import { caretakerLine, daysInactive, pickWorst } from "./graveyard.js";

// ---------------------------------------------------------------------------
// Verdict and fog
// ---------------------------------------------------------------------------

export type Verdict = "Resting" | "Restless" | "Haunted" | "Cursed";

/** One-word verdict for a health score (0 to 100, higher is healthier). */
export function verdict(score: number): Verdict {
  if (score >= 80) return "Resting";
  if (score >= 55) return "Restless";
  if (score >= 30) return "Haunted";
  return "Cursed";
}

export const FOG_MIN = 0.12;
export const FOG_MAX = 0.62;

/**
 * Fog opacity for a health score: a healthier repo has lighter fog.
 * Scores outside 0..100 are clamped.
 */
export function fogDensity(score: number): number {
  const s = Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0;
  return FOG_MAX - (FOG_MAX - FOG_MIN) * (s / 100);
}

/** "0 of 55 exorcised". */
export function exorcisedLabel(exorcised: number, total: number): string {
  return `${exorcised} of ${total} exorcised`;
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export type SceneLayout = "wide" | "narrow";

export interface SceneGeometry {
  width: number;
  height: number;
  /** Ground height of the main hill's crest at x. */
  hillY: (x: number) => number;
  moon: { x: number; y: number; r: number };
}

export const GEOMETRY: Record<SceneLayout, SceneGeometry> = {
  wide: {
    width: 1200,
    height: 640,
    hillY: (x) => 372 + 0.00032 * (x - 600) ** 2,
    moon: { x: 800, y: 320, r: 156 },
  },
  narrow: {
    width: 600,
    height: 700,
    hillY: (x) => 392 + 0.0009 * (x - 300) ** 2,
    moon: { x: 390, y: 330, r: 128 },
  },
};

type Row = "back" | "mid" | "front";

interface RowSpec {
  row: Row;
  count: number;
  /** How far below the crest this row stands. */
  depth: number;
  xMin: number;
  xMax: number;
  /** Size multiplier for distance. */
  scale: number;
}

const ROWS: Record<SceneLayout, RowSpec[]> = {
  // Listed front first: the worst graves take the front row.
  wide: [
    { row: "front", count: 6, depth: 178, xMin: 230, xMax: 970, scale: 1.12 },
    { row: "mid", count: 8, depth: 100, xMin: 150, xMax: 1050, scale: 0.9 },
    { row: "back", count: 10, depth: 30, xMin: 110, xMax: 1090, scale: 0.7 },
  ],
  narrow: [
    { row: "front", count: 3, depth: 205, xMin: 130, xMax: 470, scale: 1.12 },
    { row: "mid", count: 4, depth: 112, xMin: 95, xMax: 505, scale: 0.92 },
    { row: "back", count: 5, depth: 34, xMin: 70, xMax: 530, scale: 0.72 },
  ],
};

export interface Slot {
  index: number;
  row: Row;
  /** Base point the silhouette stands on, in scene units. */
  x: number;
  y: number;
  /** Distance multiplier (front rows are bigger). */
  depthScale: number;
}

/** Number of graves the scene can show at once. */
export function sceneCapacity(layout: SceneLayout): number {
  return ROWS[layout].reduce((n, r) => n + r.count, 0);
}

/** Centre-out order for n positions: middle first, then alternating sides. */
function centreOut(n: number): number[] {
  const mid = (n - 1) / 2;
  return Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b
  );
}

/** Every slot, in fill order: front row centre-out, then mid, then back. */
export function sceneSlots(layout: SceneLayout): Slot[] {
  const g = GEOMETRY[layout];
  const slots: Slot[] = [];
  for (const spec of ROWS[layout]) {
    const step = spec.count > 1 ? (spec.xMax - spec.xMin) / (spec.count - 1) : 0;
    // Stagger rows so graves don't line up in columns.
    const offset = spec.row === "mid" ? step * 0.18 : spec.row === "back" ? -step * 0.12 : 0;
    for (const i of centreOut(spec.count)) {
      const x = Math.round(spec.xMin + step * i + (i === 0 || i === spec.count - 1 ? 0 : offset));
      slots.push({
        index: slots.length,
        row: spec.row,
        x,
        y: Math.round(g.hillY(x) + spec.depth),
        depthScale: spec.scale,
      });
    }
  }
  return slots;
}

/** Severity size multiplier: critical graves are bigger. */
export const SEVERITY_SCALE: Record<Severity, number> = { 1: 0.82, 2: 1, 3: 1.22 };

/** Small stable number in [-1, 1] from an id, for tilt and jitter. */
export function idJitter(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 2001) / 1000 - 1;
}

export interface PlacedGrave {
  entity: GraveyardEntity;
  slot: Slot;
  /** Overall size multiplier (severity times distance). */
  scale: number;
  /** Stable lean in degrees, for tombstones and crypts. */
  tilt: number;
}

export interface SceneLayoutResult {
  placed: PlacedGrave[];
  /** Alive graves that don't fit in the scene right now. */
  waiting: number;
}

/**
 * How many hill slots each grave type gets. Every type present gets a share
 * that grows with its count (by square root), so a type with many minor
 * graves isn't crowded out by a type with a few severe ones, and a small type
 * still shows. A type never gets more slots than it has graves.
 */
export function typeQuotas(entities: GraveyardEntity[], capacity: number): Map<EntityType, number> {
  const count = new Map<EntityType, number>();
  for (const e of entities) count.set(e.type, (count.get(e.type) ?? 0) + 1);
  const quota = new Map<EntityType, number>([...count.keys()].map((t) => [t, 0]));
  for (let given = 0; given < capacity; given++) {
    let best: EntityType | null = null;
    let bestScore = -1;
    for (const [t, n] of count) {
      const q = quota.get(t)!;
      if (q >= n) continue;
      const score = Math.sqrt(n) / (q + 1);
      if (score > bestScore) {
        best = t;
        bestScore = score;
      }
    }
    if (best === null) break;
    quota.set(best, quota.get(best)! + 1);
  }
  return quota;
}

/**
 * Place graves on the hill. Each type gets a fair share of the slots (see
 * typeQuotas) and the worst of each type are chosen. Tombstones take the
 * front row first, since they are short and would hide behind other graves;
 * after them the worst graves stand in front. When a grave is exorcised its slot is refilled by the next
 * worst waiting grave of the same type (or, when that type has none left, the
 * worst waiting grave of any type), and every other grave stays exactly where
 * it was.
 *
 * `banished` must keep the order graves were exorcised in (a JS Set does),
 * so the layout is a pure function of the scan and the exorcism history.
 */
export function layoutScene(
  entities: GraveyardEntity[],
  banished: ReadonlySet<string> | readonly string[],
  layout: SceneLayout
): SceneLayoutResult {
  const order = pickWorst(entities, new Set(), entities.length);
  const slots = sceneSlots(layout);
  const gone = new Set(banished);

  // Split the worst-first order into what starts on the hill and, per type,
  // what waits below.
  const quota = typeQuotas(entities, slots.length);
  const taken = new Map<EntityType, number>();
  const onHill: GraveyardEntity[] = [];
  const waitingByType = new Map<EntityType, GraveyardEntity[]>();
  for (const e of order) {
    const n = taken.get(e.type) ?? 0;
    if (n < (quota.get(e.type) ?? 0)) {
      onHill.push(e);
      taken.set(e.type, n + 1);
    } else {
      const q = waitingByType.get(e.type) ?? [];
      q.push(e);
      waitingByType.set(e.type, q);
    }
  }
  const rank = new Map(order.map((e, i) => [e.id, i]));
  // Stable: tombstones first, everything else keeps its worst-first order.
  onHill.sort((a, b) => Number(b.type === "tombstone") - Number(a.type === "tombstone"));

  const occupant: (GraveyardEntity | null)[] = slots.map((_, i) => onHill[i] ?? null);
  // Graves exorcised so far in the replay. A refill skips these, so a grave
  // exorcised before it ever reached the hill (e.g. by a bulk exorcism) never shows.
  const replayed = new Set<string>();
  const headOf = (type: EntityType): GraveyardEntity | undefined => {
    const q = waitingByType.get(type);
    while (q && q.length > 0 && replayed.has(q[0]!.id)) q.shift();
    return q?.[0];
  };
  const takeNext = (type: EntityType): GraveyardEntity | null => {
    let pick = headOf(type);
    if (!pick) {
      for (const t of waitingByType.keys()) {
        const h = headOf(t);
        if (h && (!pick || rank.get(h.id)! < rank.get(pick.id)!)) pick = h;
      }
    }
    if (!pick) return null;
    waitingByType.get(pick.type)!.shift();
    return pick;
  };

  // Replay exorcisms in order so each refill lands in the slot that was
  // emptied, and no other grave moves.
  for (const id of banished) {
    replayed.add(id);
    const at = occupant.findIndex((e) => e?.id === id);
    if (at !== -1) occupant[at] = takeNext(occupant[at]!.type);
  }

  const placed: PlacedGrave[] = [];
  occupant.forEach((entity, i) => {
    if (!entity || gone.has(entity.id)) return;
    const slot = slots[i]!;
    placed.push({
      entity,
      slot,
      scale: SEVERITY_SCALE[entity.severity] * slot.depthScale,
      tilt: Math.round(idJitter(entity.id) * 7),
    });
  });

  const alive = entities.filter((e) => !gone.has(e.id)).length;
  return { placed, waiting: Math.max(0, alive - placed.length) };
}

// ---------------------------------------------------------------------------
// The Caretaker points at the scene
// ---------------------------------------------------------------------------

export const ENTITY_NOUN: Record<EntityType, string> = {
  tombstone: "tombstone",
  zombie: "zombie hand",
  ghost: "ghost",
  crypt: "crypt",
};

/** Where on the hill a slot sits, as the Caretaker would say it. */
export function sidePhrase(x: number, layout: SceneLayout): string {
  const f = x / GEOMETRY[layout].width;
  if (f < 0.4) return "on the left";
  if (f > 0.6) return "on the right";
  return "in the middle";
}

/** Why this grave goes first, in a few plain words. */
export function causePhrase(e: GraveyardEntity): string {
  const ev = (label: string) => e.evidence.find((x) => x.label === label)?.value;
  switch (e.type) {
    case "crypt":
      if (ev("Status") === "Deprecated") return "its package is deprecated";
      return ev("Major versions behind")
        ? `it's ${ev("Major versions behind")} major ${ev("Major versions behind") === "1" ? "version" : "versions"} behind`
        : "its package is out of date";
    case "zombie": {
      const days = daysInactive(e);
      return days > 0 ? `it hasn't moved in ${days} days` : "it was abandoned";
    }
    case "ghost":
      return ev("Code") ? "a test there has been skipped" : "it's a promise nobody kept";
    case "tombstone":
      return "nothing imports it";
  }
}

/**
 * The Caretaker's line once the scene is shown: where to look and why, then
 * what to do. Falls back to the plain line for empty or finished graveyards.
 */
export function sceneCaretakerLine(
  result: Pick<ScanResult, "entities" | "truncated" | "repo">,
  banished: ReadonlySet<string>,
  placed: PlacedGrave[],
  layout: SceneLayout
): string {
  const next = pickWorst(result.entities, banished, 1)[0];
  const spot = next && placed.find((p) => p.entity.id === next.id);
  if (!next || !spot) return caretakerLine(result, banished);

  const where = `the ${ENTITY_NOUN[next.type]} ${sidePhrase(spot.slot.x, layout)}`;
  const why = causePhrase(next);
  if (banished.size === 0) {
    const truncated = result.truncated ? " I only walked the first 500 files, so dead code went unchecked." : "";
    return `Start with ${where}; ${why}. Click it to read the autopsy.${truncated}`;
  }
  const remaining = result.entities.filter((e) => !banished.has(e.id)).length;
  return `${banished.size} laid to rest, ${remaining} to go. Next, ${where}; ${why}.`;
}

// ---------------------------------------------------------------------------
// Autopsy card: how to keep it buried
// ---------------------------------------------------------------------------

/** Prevention advice for the autopsy card, tailored to the grave. */
export function keepBuriedAdvice(e: GraveyardEntity): string[] {
  const has = (label: string) => e.evidence.some((x) => x.label === label);
  switch (e.type) {
    case "tombstone":
      return [
        "Run a dead-code check in CI (for example knip or ts-prune) so unused files fail the build.",
        "Delete code in the same pull request that stops using it.",
      ];
    case "zombie":
      return has("PR number")
        ? [
            "Close pull requests you've stopped working on; a draft with a note is better than silence.",
            "Add a stale-PR workflow (for example actions/stale) to nudge and close inactive PRs.",
          ]
        : [
            "Turn on \"Automatically delete head branches\" in the repository settings.",
            "Delete feature branches as soon as they merge.",
          ];
    case "ghost":
      return has("Code")
        ? [
            "Fail CI on skipped tests (for example with an ESLint rule like no-disabled-tests).",
            "If a test must stay skipped, link an issue explaining why and when it comes back.",
          ]
        : [
            "Turn TODOs into tracked issues and link the issue in the comment.",
            "Lint for TODO, FIXME and HACK comments without an issue reference.",
          ];
    case "crypt":
      return [
        "Let Renovate or Dependabot open update PRs so versions never drift far.",
        "Run npm outdated and read deprecation warnings before each release.",
      ];
  }
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

export const PALETTE = {
  void: "#0b0b0f",
  moon: "#f3e6c4",
  lantern: "#e8772e",
  spirit: "#4c8df6",
  danger: "#8bc34a",
  muted: "#a79f8c",
} as const;

/** Glow and label colour per severity: minor moonlit, moderate lantern, critical danger. */
export const SEVERITY_STYLE: Record<Severity, { label: string; color: string }> = {
  1: { label: "minor", color: PALETTE.muted },
  2: { label: "moderate", color: PALETTE.lantern },
  3: { label: "critical", color: PALETTE.danger },
};
