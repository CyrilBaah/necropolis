"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useSafeReducedMotion } from "./motion";

interface CaretakerProps {
  /** What the Caretaker says. Always ends with the next step. */
  line: string | null;
  /** Bubble hidden; the mascot stays and can be clicked to bring it back. */
  collapsed: boolean;
  onToggle: () => void;
  /** Increments on each exorcism; the Caretaker hops for joy. */
  cheer: number;
}

/**
 * The graveyard's resident guide: a small hooded ghost with a lantern, fixed
 * bottom-left. Speech is a real aria-live region and never blocks the scene.
 */
export function Caretaker({ line, collapsed, onToggle, cheer }: CaretakerProps) {
  const reduced = useSafeReducedMotion();
  const open = !!line && !collapsed;

  return (
    <div className="pointer-events-none fixed bottom-3 left-2 z-40 flex items-end gap-1 sm:bottom-5 sm:left-5">
      <button
        type="button"
        onClick={onToggle}
        className="pointer-events-auto flex-shrink-0 rounded-full"
        aria-label={open ? "Hide the Caretaker's advice" : "Ask the Caretaker"}
        aria-expanded={open}
      >
        <CaretakerFigure key={cheer} cheer={cheer > 0} />
      </button>

      <div aria-live="polite" className="min-w-0">
        <AnimatePresence mode="wait">
          {open && (
            <motion.aside
              key={line}
              aria-label="The Caretaker"
              className="pointer-events-auto relative mb-10 w-[min(19rem,calc(100vw-6.5rem))] rounded-md border border-spirit/25 bg-fog-gray/95 px-3.5 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.6)] backdrop-blur-sm sm:mb-14 sm:w-[21rem]"
              initial={reduced ? false : { opacity: 0, x: -10, filter: "blur(4px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: -6, transition: { duration: 0.15 } }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* tail pointing at the ghost */}
              <span
                aria-hidden="true"
                className="absolute -left-[7px] bottom-4 h-3 w-3 rotate-45 border-b border-l border-spirit/25 bg-fog-gray"
              />
              <p className="font-display text-[11px] tracking-[0.18em] text-spirit">THE CARETAKER</p>
              <p className="mt-1 font-body text-[13px] leading-relaxed text-moonlight sm:text-sm">{line}</p>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Original hooded ghost: cream robe, dark hood, glowing blue eyes, amber lantern. */
function CaretakerFigure({ cheer }: { cheer: boolean }) {
  return (
    <span className={`block ${cheer ? "anim-hop" : ""}`}>
      <svg viewBox="0 0 92 112" className="anim-bob h-[76px] w-[62px] sm:h-[100px] sm:w-[82px]" aria-hidden="true">
        <defs>
          <radialGradient id="ct-aura">
            <stop offset="0" stopColor="#4c8df6" stopOpacity="0.45" />
            <stop offset="1" stopColor="#4c8df6" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ct-flame">
            <stop offset="0" stopColor="#ffd9a8" />
            <stop offset="0.5" stopColor="#e8772e" />
            <stop offset="1" stopColor="#e8772e" stopOpacity="0" />
          </radialGradient>
          <filter id="ct-eye" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="1.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <ellipse cx="42" cy="56" rx="42" ry="48" fill="url(#ct-aura)" />
        {/* robe, hem sways */}
        <g className="anim-sway">
          <path
            d="M40 6 C55 8 64 24 64 42 C64 60 69 76 72 94 L64 88 L58 97 L50 89 L42 98 L34 89 L26 97 L19 88 L11 94 C14 76 18 60 18 42 C18 24 26 8 40 6 Z"
            fill="#f3e6c4"
          />
          <path d="M28 60 C30 74 30 84 27 93 M52 62 C55 74 57 84 57 92" stroke="#d8c79f" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
        {/* hood opening */}
        <path d="M40 17 C50 17 55 27 55 37 C55 48 48 53 40 53 C32 53 26 48 26 37 C26 27 31 17 40 17 Z" fill="#0b0b0f" />
        <path d="M40 13 C52 14 58 26 58 37" stroke="#d8c79f" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        {/* eyes */}
        <g className="anim-blink" filter="url(#ct-eye)">
          <ellipse cx="34.5" cy="36" rx="3.1" ry="4.3" fill="#4c8df6" />
          <ellipse cx="46" cy="36" rx="3.1" ry="4.3" fill="#4c8df6" />
          <ellipse cx="35.3" cy="34.6" rx="1" ry="1.3" fill="#cfe0ff" />
          <ellipse cx="46.8" cy="34.6" rx="1" ry="1.3" fill="#cfe0ff" />
        </g>
        {/* sleeve reaching out to the lantern */}
        <path d="M58 52 C66 54 72 58 76 62 C74 66 70 66 66 64 C62 62 59 60 57 59 Z" fill="#f3e6c4" />
        {/* lantern, swinging from the hand */}
        <g className="anim-swing">
          <line x1="75" y1="63" x2="75" y2="70" stroke="#0b0b0f" strokeWidth="1.6" />
          <circle cx="75" cy="80" r="15" fill="url(#ct-flame)" className="anim-flicker" />
          <path d="M70 70 h10 l-1.5 3 h-7 Z" fill="#0b0b0f" />
          <rect x="70.5" y="73" width="9" height="12" rx="1" fill="#e8772e" className="anim-flicker" />
          <path d="M70.5 73 h9 v12 h-9 Z M75 73 v12" stroke="#0b0b0f" strokeWidth="1.3" fill="none" />
          <path d="M69.5 85 h11 l-1.5 3 h-8 Z" fill="#0b0b0f" />
        </g>
      </svg>
    </span>
  );
}
