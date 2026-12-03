"use client";

import { motion } from "framer-motion";
import { useSafeReducedMotion } from "./motion";
import { describeError, type ErrorAction, type ErrorCode } from "../lib/ui/graveyard";

interface ErrorBannerProps {
  code: ErrorCode;
  resetAt?: string | null;
  onAction: (action: ErrorAction) => void;
}

const ACTION_LABEL: Record<ErrorAction, string> = {
  "edit-url": "Edit the URL",
  "add-token": "Add a token",
  "try-demo": "Try a demo graveyard",
  retry: "Try again",
};

/**
 * Error state in the Caretaker's voice: what happened, how to fix it, and
 * buttons that perform the fix. The first action is the primary one.
 */
export function ErrorBanner({ code, resetAt, onAction }: ErrorBannerProps) {
  const reduced = useSafeReducedMotion();
  const copy = describeError(code, { resetAt });

  return (
    <motion.div
      role="alert"
      className="rounded border border-lantern/30 bg-lantern/10 px-5 py-4 font-body"
      initial={reduced ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.2 }}
    >
      <p className="font-display text-base text-lantern">{copy.title}</p>
      <p className="mt-1 text-sm text-white/85">{copy.fix}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {copy.actions.map((action, i) => (
          <button
            key={action}
            type="button"
            onClick={() => onAction(action)}
            className={
              i === 0
                ? "rounded bg-lantern px-3 py-1.5 text-sm font-semibold text-near-black hover:bg-lantern/90"
                : "rounded border border-moonlight/40 px-3 py-1.5 text-sm text-moonlight hover:bg-moonlight/10"
            }
          >
            {ACTION_LABEL[action]}
          </button>
        ))}
      </div>
    </motion.div>
  );
}
