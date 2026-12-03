"use client";

import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import type { GraveyardEntity } from "../scanner/types";

interface EntityListProps {
  entities: GraveyardEntity[];
}

const TYPE_META: Record<
  GraveyardEntity["type"],
  { icon: string; label: string; description: string }
> = {
  tombstone: { icon: "💀", label: "Tombstones",  description: "Dead files & exports" },
  zombie:    { icon: "🧟", label: "Zombies",     description: "Stale branches & PRs" },
  ghost:     { icon: "👻", label: "Ghosts",      description: "TODO comments & skipped tests" },
  crypt:     { icon: "⚰️", label: "Crypts",      description: "Deprecated & outdated deps" },
};

const SEVERITY_COLOR: Record<1 | 2 | 3, string> = {
  1: "#7ba7c2",  // moonlight — minor
  2: "#c97c2e",  // amber — moderate
  3: "#5aad5a",  // sickly green — critical
};

const SEVERITY_LABEL: Record<1 | 2 | 3, string> = {
  1: "minor",
  2: "moderate",
  3: "critical",
};

function groupByType(
  entities: GraveyardEntity[]
): Record<GraveyardEntity["type"], GraveyardEntity[]> {
  const groups: Record<string, GraveyardEntity[]> = {
    tombstone: [], zombie: [], ghost: [], crypt: [],
  };
  for (const e of entities) {
    groups[e.type]?.push(e);
  }
  return groups as Record<GraveyardEntity["type"], GraveyardEntity[]>;
}

export function EntityList({ entities }: EntityListProps) {
  const reduced = useReducedMotion();
  const groups = groupByType(entities);
  const order: GraveyardEntity["type"][] = ["tombstone", "zombie", "ghost", "crypt"];

  if (entities.length === 0) {
    return (
      <p className="font-display text-center text-moonlight text-lg py-8">
        The graveyard is quiet. For now.
      </p>
    );
  }

  return (
    <div className="space-y-8" role="list" aria-label="Detected entities">
      {order.map((type) => {
        const group = groups[type];
        if (!group || group.length === 0) return null;
        const meta = TYPE_META[type];

        return (
          <section key={type} aria-labelledby={`group-${type}`}>
            <div className="flex items-baseline gap-2 mb-3 pb-2 border-b border-fog-gray">
              <span aria-hidden="true" className="text-xl">{meta.icon}</span>
              <h2
                id={`group-${type}`}
                className="font-display text-moonlight text-lg"
              >
                {meta.label}
              </h2>
              <span className="font-body text-muted text-sm">
                {meta.description}
              </span>
              <span className="ml-auto font-body text-muted text-sm tabular-nums">
                {group.length}
              </span>
            </div>

            <ul className="space-y-2">
              <AnimatePresence>
                {group.map((entity, i) => (
                  <motion.li
                    key={entity.id}
                    role="listitem"
                    className="rounded bg-fog-gray border border-white/5 px-4 py-3"
                    initial={reduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.25, delay: i * 0.04 }
                    }
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-body text-sm text-white/90 leading-snug">
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-2 flex-shrink-0 relative top-px"
                            style={{ backgroundColor: SEVERITY_COLOR[entity.severity] }}
                            aria-label={`Severity: ${SEVERITY_LABEL[entity.severity]}`}
                          />
                          <span className="font-mono text-xs text-muted">
                            {entity.ref}
                          </span>
                        </p>
                        <p className="font-body text-sm text-white/70 italic mt-1 pl-4">
                          &ldquo;{entity.epitaph}&rdquo;
                        </p>
                        <p className="font-body text-xs text-muted mt-1 pl-4">
                          Fix: {entity.remediation}
                        </p>
                      </div>
                      <span
                        className="flex-shrink-0 font-body text-xs px-2 py-0.5 rounded border mt-0.5"
                        style={{
                          color: SEVERITY_COLOR[entity.severity],
                          borderColor: SEVERITY_COLOR[entity.severity] + "40",
                          backgroundColor: SEVERITY_COLOR[entity.severity] + "12",
                        }}
                      >
                        {SEVERITY_LABEL[entity.severity]}
                      </span>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        );
      })}
    </div>
  );
}
