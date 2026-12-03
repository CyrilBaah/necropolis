import type { EntityType, GraveyardEntity, Severity } from "./types.js";

/**
 * Penalty applied per entity severity level.
 * Severity 1 (minor) = 2 pts, severity 2 (moderate) = 5 pts, severity 3 (critical) = 10 pts.
 */
const PENALTY: Record<Severity, number> = { 1: 2, 2: 5, 3: 10 };

/**
 * Maximum penalty any single entity type can contribute. With four types,
 * a score of 0 requires every kind of debt to be severe, so a large repo with
 * many minor findings of one kind is not scored as a total loss.
 */
const PER_TYPE_CAP = 25;

const ENTITY_TYPES: readonly EntityType[] = ["tombstone", "zombie", "ghost", "crypt"];

/**
 * Compute a repository health score from a list of graveyard entities.
 *
 * Each entity contributes a penalty by severity. Penalties are summed per
 * entity type and each type's total is capped at PER_TYPE_CAP. The score is
 * `100 - sum(cappedPenalties)`, clamped to [0, 100] as an integer.
 *
 * An empty entity list always returns 100. Malformed entities and unknown
 * types are ignored.
 *
 * @param entities - The full list of detected graveyard entities.
 * @returns An integer in the range [0, 100].
 */
export function computeHealthScore(entities: GraveyardEntity[]): number {
  if (!entities || !Array.isArray(entities) || entities.length === 0) {
    return 100;
  }

  const perType = new Map<EntityType, number>();
  for (const entity of entities) {
    if (!entity || typeof entity !== "object") {
      continue;
    }
    if (!ENTITY_TYPES.includes(entity.type)) {
      continue;
    }
    const penalty = PENALTY[entity.severity as Severity] ?? 0;
    perType.set(entity.type, (perType.get(entity.type) ?? 0) + penalty);
  }

  let totalPenalty = 0;
  for (const penalty of perType.values()) {
    totalPenalty += Math.min(PER_TYPE_CAP, penalty);
  }

  return Math.max(0, Math.min(100, 100 - totalPenalty));
}
