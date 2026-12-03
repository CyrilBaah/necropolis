"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useSafeReducedMotion } from "./motion";
import type { EntityType, GraveyardEntity } from "../scanner/types";
import { formatEvidenceValue, groupGraves, groupView } from "../lib/ui/graveyard";

interface EntityListProps {
  entities: GraveyardEntity[];
  /** Ids of graves the user has exorcised; they fade out of the list. */
  banished: ReadonlySet<string>;
  /** Ids of the graves the primary action will exorcise next. */
  marked: ReadonlySet<string>;
  onExorcise: (entity: GraveyardEntity) => void;
  onCopy: (text: string) => Promise<boolean>;
}

const TYPE_META: Record<EntityType, { icon: string; label: string; description: string }> = {
  tombstone: { icon: "🪦", label: "Tombstones", description: "Dead files and exports" },
  zombie: { icon: "🧟", label: "Zombies", description: "Abandoned branches and PRs" },
  ghost: { icon: "👻", label: "Ghosts", description: "TODOs and skipped tests" },
  crypt: { icon: "⚰️", label: "Crypts", description: "Deprecated or outdated dependencies" },
};

const SEVERITY: Record<1 | 2 | 3, { label: string; color: string }> = {
  1: { label: "minor", color: "#7ba7c2" },
  2: { label: "moderate", color: "#c97c2e" },
  3: { label: "critical", color: "#5aad5a" },
};

export function EntityList({ entities, banished, marked, onExorcise, onCopy }: EntityListProps) {
  const groups = groupGraves(entities);
  const [expanded, setExpanded] = useState<Partial<Record<EntityType, boolean>>>({});

  return (
    <div className="space-y-10">
      {groups.map(({ type, graves }) => {
        const meta = TYPE_META[type];
        const alive = graves.filter((g) => !banished.has(g.id));
        const view = groupView(type, alive, expanded[type] ?? false);
        const visible = view.shown;

        return (
          <section key={type} aria-labelledby={`group-${type}`}>
            <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-fog-gray pb-2">
              <span aria-hidden="true" className="text-xl">{meta.icon}</span>
              <h3 id={`group-${type}`} className="font-display text-lg text-moonlight">
                {meta.label}
              </h3>
              <span className="font-body text-sm text-muted">{meta.description}</span>
              <span className="ml-auto font-body text-sm tabular-nums text-muted">
                {alive.length === graves.length
                  ? graves.length
                  : `${alive.length} of ${graves.length} remain`}
              </span>
            </div>

            {alive.length === 0 ? (
              <p className="font-body text-sm italic text-muted">All laid to rest.</p>
            ) : (
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {visible.map((entity, i) => (
                    <Grave
                      key={entity.id}
                      entity={entity}
                      index={i}
                      marked={marked.has(entity.id)}
                      onExorcise={onExorcise}
                      onCopy={onCopy}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            )}

            {view.summary && (
              <p className="mt-3 font-body text-sm text-muted">
                <span className="italic">{view.summary}.</span>{" "}
                <button
                  type="button"
                  onClick={() => setExpanded((e) => ({ ...e, [type]: true }))}
                  className="text-moonlight underline underline-offset-2 hover:text-white"
                >
                  Show all {alive.length}
                </button>
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Grave({
  entity,
  index,
  marked,
  onExorcise,
  onCopy,
}: {
  entity: GraveyardEntity;
  index: number;
  marked: boolean;
  onExorcise: (entity: GraveyardEntity) => void;
  onCopy: (text: string) => Promise<boolean>;
}) {
  const reduced = useSafeReducedMotion();
  const [copied, setCopied] = useState(false);
  const severity = SEVERITY[entity.severity];

  async function copy() {
    if (await onCopy(entity.remediation)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <motion.li
      layout={!reduced}
      className={`rounded border bg-fog-gray px-4 py-3 ${
        marked ? "border-lantern/50" : "border-white/5"
      }`}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        reduced
          ? { opacity: 0, transition: { duration: 0 } }
          : {
              // flicker, then dissolve upward
              opacity: [1, 0.3, 0.8, 0.15, 0],
              y: -10,
              filter: ["blur(0px)", "blur(0px)", "blur(1px)", "blur(3px)", "blur(6px)"],
              transition: { duration: 0.7, ease: "easeOut" },
            }
      }
      transition={reduced ? { duration: 0 } : { duration: 0.3, delay: Math.min(index, 8) * 0.1 }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-all font-mono text-xs text-muted">{entity.ref}</p>
          <p className="mt-1 font-body text-sm italic leading-snug text-white/85">
            &ldquo;{entity.epitaph}&rdquo;
          </p>
        </div>
        <span
          className="flex-shrink-0 rounded border px-2 py-0.5 font-body text-xs"
          style={{
            color: severity.color,
            borderColor: severity.color + "55",
            backgroundColor: severity.color + "14",
          }}
        >
          {severity.label}
        </span>
      </div>

      {entity.evidence.length > 0 && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-body text-xs">
          {entity.evidence.slice(0, 4).map((ev) => (
            <div key={ev.label} className="contents">
              <dt className="text-muted">{ev.label}</dt>
              <dd className="truncate text-white/70" title={ev.value}>
                {formatEvidenceValue(ev.value)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code
          className="w-full truncate rounded bg-near-black px-2 py-1 font-mono text-xs text-white/80 sm:w-auto sm:min-w-0 sm:flex-1"
          title={entity.remediation}
        >
          {entity.remediation}
        </code>
        <button
          type="button"
          onClick={copy}
          className="rounded border border-moonlight/40 px-2.5 py-1 font-body text-xs text-moonlight hover:bg-moonlight/10"
          aria-label={`Copy fix for ${entity.ref}`}
        >
          {copied ? "Copied" : "Copy fix"}
        </button>
        <button
          type="button"
          onClick={() => onExorcise(entity)}
          className="rounded border border-lantern/50 px-2.5 py-1 font-body text-xs text-lantern hover:bg-lantern/10"
          aria-label={`Exorcise ${entity.ref}`}
        >
          Exorcise
        </button>
      </div>
    </motion.li>
  );
}
