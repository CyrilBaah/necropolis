"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { EntityType, GraveyardEntity } from "../scanner/types";
import { formatEvidenceValue } from "../lib/ui/graveyard";
import { SEVERITY_STYLE, keepBuriedAdvice } from "../lib/ui/scene";
import { useSafeReducedMotion } from "./motion";
import { GraveIcon } from "./scene/Silhouettes";

interface AutopsyDrawerProps {
  entity: GraveyardEntity | null;
  onClose: () => void;
  onCopy: (text: string) => Promise<boolean>;
  onExorcise: (entity: GraveyardEntity) => void;
}

const TYPE_LABEL: Record<EntityType, string> = {
  tombstone: "Tombstone · dead code",
  zombie: "Zombie · abandoned branch or PR",
  ghost: "Ghost · TODO or skipped test",
  crypt: "Crypt · outdated dependency",
};

/**
 * The autopsy card: a right-side drawer over the graveyard. Cause of death,
 * then the exorcism, then how to keep it buried. Traps focus while open;
 * Escape or the close button dismisses it.
 */
export function AutopsyDrawer({ entity, onClose, onCopy, onExorcise }: AutopsyDrawerProps) {
  const reduced = useSafeReducedMotion();
  return (
    <AnimatePresence>
      {entity && (
        <>
          {/* Light scrim: the graveyard stays visible, a click outside closes. */}
          <motion.div
            key="scrim"
            aria-hidden="true"
            className="fixed inset-0 z-[45] bg-near-black/35"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.25 }}
            onClick={onClose}
          />
          <motion.div
            key="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="autopsy-title"
            className="fixed inset-y-0 right-0 z-50 flex w-[min(26rem,calc(100vw-2.5rem))] flex-col border-l border-moonlight/10 bg-fog-gray shadow-[-16px_0_48px_rgba(0,0,0,0.6)]"
            initial={reduced ? { opacity: 0 } : { x: "100%" }}
            animate={reduced ? { opacity: 1 } : { x: 0 }}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { x: "100%" }}
            transition={reduced ? { duration: 0 } : { duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <Card key={entity.id} entity={entity} onClose={onClose} onCopy={onCopy} onExorcise={onExorcise} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function Card({
  entity,
  onClose,
  onCopy,
  onExorcise,
}: {
  entity: GraveyardEntity;
  onClose: () => void;
  onCopy: (text: string) => Promise<boolean>;
  onExorcise: (entity: GraveyardEntity) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const sev = SEVERITY_STYLE[entity.severity];

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !root.current) return;
      const items = root.current.querySelectorAll<HTMLElement>("button, [href], [tabindex]:not([tabindex='-1'])");
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!root.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function copy() {
    if (await onCopy(entity.remediation)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div ref={root} className="flex h-full min-h-0 flex-col">
      <header className="flex items-start gap-3 border-b border-moonlight/10 px-5 pb-4 pt-5">
        <GraveIcon type={entity.type} glow={sev.color} />
        <div className="min-w-0 flex-1">
          <p className="font-body text-xs text-muted">{TYPE_LABEL[entity.type]}</p>
          <h2 id="autopsy-title" className="mt-1 break-all font-mono text-sm leading-snug text-moonlight">
            {entity.ref}
          </h2>
          <span
            className="mt-2 inline-block rounded border px-2 py-0.5 font-body text-xs"
            style={{ color: sev.color, borderColor: sev.color + "66", backgroundColor: sev.color + "14" }}
          >
            {sev.label}
          </span>
        </div>
        <button
          ref={closeBtn}
          type="button"
          onClick={onClose}
          aria-label="Close the autopsy"
          className="-mr-1 -mt-1 rounded p-1.5 text-muted transition-colors hover:bg-moonlight/10 hover:text-moonlight"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M4 4 L14 14 M14 4 L4 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <p className="font-body text-[15px] italic leading-relaxed text-moonlight">&ldquo;{entity.epitaph}&rdquo;</p>

        <Section title="Cause of death">
          {entity.evidence.length > 0 ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 font-body text-[13px]">
              {entity.evidence.map((ev) => (
                <div key={ev.label} className="contents">
                  <dt className="text-muted">{ev.label}</dt>
                  <dd className="min-w-0 break-words text-moonlight">{formatEvidenceValue(ev.value)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="font-body text-[13px] text-muted">No further evidence recorded.</p>
          )}
        </Section>

        <Section title="Exorcism">
          <pre className="whitespace-pre-wrap break-all rounded border border-moonlight/10 bg-near-black px-3 py-2.5 font-mono text-xs leading-relaxed text-moonlight">
            {entity.remediation}
          </pre>
        </Section>

        <Section title="How to keep it buried">
          <ul className="space-y-2 font-body text-[13px] leading-relaxed text-moonlight/90">
            {keepBuriedAdvice(entity).map((tip) => (
              <li key={tip} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 flex-shrink-0 rounded-full bg-lantern" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <footer className="flex gap-2 border-t border-moonlight/10 bg-fog-gray px-5 py-4">
        <button
          type="button"
          onClick={copy}
          className="flex-1 rounded border border-moonlight/30 px-3 py-2.5 font-body text-sm text-moonlight transition-colors hover:bg-moonlight/10"
        >
          {copied ? "Copied" : "Copy fix"}
        </button>
        <button
          type="button"
          onClick={() => onExorcise(entity)}
          className="flex-1 rounded bg-lantern px-3 py-2.5 font-display text-sm font-semibold text-near-black shadow-[0_4px_18px_rgba(232,119,46,0.3)] transition-colors hover:bg-[#f08a45]"
        >
          Exorcise
        </button>
      </footer>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h3 className="mb-2.5 font-display text-sm tracking-wide text-lantern">{title}</h3>
      {children}
    </section>
  );
}
