"use client";

import { motion } from "framer-motion";
import { useSafeReducedMotion } from "./motion";
import { PALETTE, exorcisedLabel, verdict, type Verdict } from "../lib/ui/scene";

interface HealthGaugeProps {
  /** Score now, counting exorcised graves as gone. */
  score: number;
  /** Score the scan found, shown when exorcisms have moved the needle. */
  scannedScore: number;
  exorcised: number;
  total: number;
}

const VERDICT_COLOR: Record<Verdict, string> = {
  Resting: PALETTE.spirit,
  Restless: PALETTE.moon,
  Haunted: PALETTE.lantern,
  Cursed: PALETTE.danger,
};

// Half circle from 180° to 0°, radius 50, centred at (60, 60).
const R = 50;
const ARC = Math.PI * R;

/**
 * Health score as a half-circle gauge with a one-word verdict and an
 * exorcism counter. The needle and arc ease to the new score as graves go.
 */
export function HealthGauge({ score, scannedScore, exorcised, total }: HealthGaugeProps) {
  const reduced = useSafeReducedMotion();
  const v = verdict(score);
  const color = VERDICT_COLOR[v];
  const angle = -90 + (score / 100) * 180;
  const ease = reduced ? { duration: 0 } : { duration: 1.1, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <div
      className="w-[10.5rem] rounded-md border border-moonlight/10 bg-near-black/80 px-3 pb-3 pt-2 shadow-[0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-sm sm:w-[12.5rem]"
      role="group"
      aria-label={`Health ${score} out of 100: ${v}. ${exorcisedLabel(exorcised, total)}.`}
    >
      <svg viewBox="0 0 120 70" className="w-full" aria-hidden="true">
        <path d={`M10 60 A${R} ${R} 0 0 1 110 60`} fill="none" stroke="#2a2731" strokeWidth="9" strokeLinecap="round" />
        <motion.path
          d={`M10 60 A${R} ${R} 0 0 1 110 60`}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={ARC}
          initial={{ strokeDashoffset: ARC }}
          animate={{ strokeDashoffset: ARC * (1 - score / 100) }}
          transition={ease}
        />
        {/* tick marks at the verdict boundaries */}
        {[30, 55, 80].map((t) => {
          const a = Math.PI * (1 - t / 100);
          return (
            <line
              key={t}
              x1={60 + Math.cos(a) * 40}
              y1={60 - Math.sin(a) * 40}
              x2={60 + Math.cos(a) * 35}
              y2={60 - Math.sin(a) * 35}
              stroke="#a79f8c"
              strokeWidth="1.4"
            />
          );
        })}
        <motion.g
          initial={{ rotate: -90 }}
          animate={{ rotate: angle }}
          transition={ease}
          style={{ originX: "60px", originY: "60px", transformBox: "view-box" }}
        >
          <path d="M58.6 60 L60 22 L61.4 60 Z" fill={PALETTE.moon} />
        </motion.g>
        <circle cx="60" cy="60" r="5" fill={PALETTE.moon} />
        <circle cx="60" cy="60" r="2" fill={PALETTE.void} />
      </svg>
      <div className="-mt-1 flex items-baseline justify-between gap-2">
        <p className="font-display text-xl font-semibold leading-none tracking-wide sm:text-2xl" style={{ color }}>
          {v}
        </p>
        <p className="font-body text-sm tabular-nums text-moonlight">
          {score}
          <span className="text-muted">/100</span>
        </p>
      </div>
      <p className="mt-1.5 font-body text-xs tabular-nums text-muted">{exorcisedLabel(exorcised, total)}</p>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-[#2a2731]" aria-hidden="true">
        <div
          className="h-full rounded-full bg-lantern transition-[width] duration-700 ease-out"
          style={{ width: total ? `${(exorcised / total) * 100}%` : "0%" }}
        />
      </div>
      {score !== scannedScore && (
        <p className="mt-1.5 font-body text-[11px] text-muted">Scanned at {scannedScore}. Rises as fixes land.</p>
      )}
    </div>
  );
}
