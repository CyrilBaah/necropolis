"use client";

import { motion } from "framer-motion";
import { useSafeReducedMotion } from "./motion";

/**
 * Slow-drifting fog bands rendered behind all page content.
 * Automatically disabled when the user has requested reduced motion.
 */
export function FogLayer() {
  const reduced = useSafeReducedMotion();

  const bands = [
    { y: "72%", opacity: 0.22, duration: 28, delay: 0 },
    { y: "80%", opacity: 0.14, duration: 36, delay: -8 },
    { y: "60%", opacity: 0.10, duration: 44, delay: -16 },
  ];

  if (reduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {bands.map((band, i) => (
        <motion.div
          key={i}
          className="absolute left-[-20%] h-24 w-[140%] rounded-full blur-3xl"
          style={{
            top: band.y,
            background:
              "linear-gradient(90deg, transparent 0%, #7ba7c220 40%, #7ba7c215 60%, transparent 100%)",
          }}
          animate={{ x: ["0%", "12%", "0%"] }}
          transition={{
            duration: band.duration,
            delay: band.delay,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          initial={{ opacity: band.opacity }}
        />
      ))}
    </div>
  );
}
