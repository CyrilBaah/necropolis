"use client";

import { motion, useReducedMotion } from "framer-motion";

type ErrorCode = "INVALID_URL" | "NOT_FOUND" | "RATE_LIMIT" | "INTERNAL" | "NETWORK";

interface ErrorBannerProps {
  code: ErrorCode;
  message: string;
}

const ERROR_ICON: Record<ErrorCode, string> = {
  INVALID_URL: "⚠️",
  NOT_FOUND:   "🕳️",
  RATE_LIMIT:  "⏳",
  INTERNAL:    "💀",
  NETWORK:     "🌫️",
};

export function ErrorBanner({ code, message }: ErrorBannerProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      role="alert"
      aria-live="assertive"
      className="rounded border border-lantern/30 bg-lantern/10 px-5 py-4 text-sm font-body"
      initial={reduced ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <p className="text-lantern font-medium flex items-center gap-2">
        <span aria-hidden="true">{ERROR_ICON[code]}</span>
        {message}
      </p>
    </motion.div>
  );
}
