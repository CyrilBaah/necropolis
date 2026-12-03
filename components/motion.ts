"use client";

import { useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";

const noopSubscribe = () => () => {};

/** False on the server and during hydration, true once the client has taken over. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
}

/**
 * Hydration-safe `prefers-reduced-motion`.
 *
 * framer-motion's `useReducedMotion()` is `null` on the server but `true` on the
 * client's first render when the user has Reduce Motion on, so any render
 * output that depends on it (initial styles, conditional elements) makes the
 * server HTML and the hydrating client disagree. This returns `false` until
 * hydration finishes, then the real preference. During that first frame,
 * `<MotionConfig reducedMotion="user">` (see app/page.tsx) still stops
 * framer-motion from animating for users who asked it not to.
 */
export function useSafeReducedMotion(): boolean {
  const reduced = useReducedMotion();
  const hydrated = useHydrated();
  return hydrated && reduced === true;
}
