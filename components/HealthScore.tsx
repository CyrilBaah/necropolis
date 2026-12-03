"use client";

import { motion, useReducedMotion } from "framer-motion";

interface HealthScoreProps {
  score: number;
  truncated: boolean;
}

function scoreLabel(score: number): string {
  if (score >= 80) return "Surprisingly Quiet";
  if (score >= 60) return "Some Unrest";
  if (score >= 40) return "The Dead Stir";
  if (score >= 20) return "Deeply Haunted";
  return "The Abyss Stares Back";
}

function scoreColor(score: number): string {
  if (score >= 60) return "#7ba7c2"; // moonlight
  if (score >= 30) return "#c97c2e"; // lantern amber
  return "#5aad5a";                  // sickly green — it feels wrong, as intended
}

export function HealthScore({ score, truncated }: HealthScoreProps) {
  const reduced = useReducedMotion();
  const color = scoreColor(score);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative flex items-center justify-center">
        <svg width="140" height="140" className="-rotate-90" aria-hidden="true">
          {/* Track */}
          <circle
            cx="70" cy="70" r="58"
            fill="none"
            stroke="#1e2229"
            strokeWidth="10"
          />
          {/* Score arc */}
          <motion.circle
            cx="70" cy="70" r="58"
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 58}`}
            initial={{ strokeDashoffset: 2 * Math.PI * 58 }}
            animate={{
              strokeDashoffset: reduced
                ? (2 * Math.PI * 58) * (1 - score / 100)
                : (2 * Math.PI * 58) * (1 - score / 100),
            }}
            transition={reduced ? { duration: 0 } : { duration: 1.2, ease: "easeOut" }}
          />
        </svg>

        <motion.div
          className="absolute flex flex-col items-center"
          initial={reduced ? false : { opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.6, delay: 0.5 }}
        >
          <span
            className="font-display text-4xl font-bold leading-none"
            style={{ color }}
          >
            {score}
          </span>
          <span className="font-body text-xs text-muted mt-1">/ 100</span>
        </motion.div>
      </div>

      <div className="text-center">
        <p className="font-display text-lg" style={{ color }}>
          {scoreLabel(score)}
        </p>
        {truncated && (
          <p className="font-body text-xs text-muted mt-1">
            Large repository — only the first 500 files were examined.
            Findings may be incomplete.
          </p>
        )}
      </div>
    </div>
  );
}
