"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useSafeReducedMotion } from "./motion";

interface CaretakerProps {
  /** What the Caretaker says. Always ends with the next step. */
  line: string;
  onDismiss: () => void;
}

/**
 * The graveyard's resident guide ghost. Speaks at key moments only, in an
 * aria-live region so screen readers hear each new line.
 */
export function Caretaker({ line, onDismiss }: CaretakerProps) {
  const reduced = useSafeReducedMotion();

  return (
    <div aria-live="polite" className="w-full">
      <AnimatePresence mode="wait">
        <motion.aside
          key={line}
          aria-label="The Caretaker"
          className="flex items-start gap-3 rounded border border-moonlight/15 bg-fog-gray/80 px-4 py-3 backdrop-blur-sm"
          initial={reduced ? false : { opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0 }}
          transition={reduced ? { duration: 0 } : { duration: 0.6, ease: "easeOut" }}
        >
          <Lantern />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xs tracking-widest text-moonlight">The Caretaker</p>
            <p className="mt-1 font-body text-sm leading-relaxed text-white/85">{line}</p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="flex-shrink-0 rounded px-1.5 font-body text-lg leading-none text-muted hover:text-white"
            aria-label="Dismiss the Caretaker"
          >
            ×
          </button>
        </motion.aside>
      </AnimatePresence>
    </div>
  );
}

/** A small ghost holding a lantern; the lantern flickers unless motion is reduced. */
function Lantern() {
  const reduced = useSafeReducedMotion();
  return (
    <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden="true" className="mt-0.5 flex-shrink-0">
      {/* ghost body */}
      <path
        d="M4 38 V16 a11 11 0 0 1 22 0 V38 l-3.5 -3 -3.5 3 -4 -3 -4 3 -3.5 -3 z"
        fill="#1e2229"
        stroke="#7ba7c2"
        strokeOpacity="0.6"
        strokeWidth="1.2"
      />
      <circle cx="11" cy="17" r="1.6" fill="#7ba7c2" />
      <circle cx="19" cy="17" r="1.6" fill="#7ba7c2" />
      {/* lantern */}
      <line x1="28" y1="20" x2="28" y2="24" stroke="#8a9099" strokeWidth="1" />
      <rect x="25" y="24" width="6" height="8" rx="1" fill="none" stroke="#c97c2e" strokeWidth="1" />
      <motion.circle
        cx="28"
        cy="28"
        r="2.2"
        fill="#c97c2e"
        animate={reduced ? { opacity: 0.9 } : { opacity: [0.9, 0.55, 0.85, 0.6, 0.95, 0.7, 0.9] }}
        transition={reduced ? { duration: 0 } : { duration: 3.7, repeat: Infinity, ease: "easeInOut" }}
      />
    </svg>
  );
}
