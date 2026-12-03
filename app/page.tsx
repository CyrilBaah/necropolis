"use client";

import { useState, useRef, useId } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { FogLayer } from "../components/FogLayer";
import { HealthScore } from "../components/HealthScore";
import { EntityList } from "../components/EntityList";
import { ErrorBanner } from "../components/ErrorBanner";
import type { ScanResult } from "../scanner/types";

// ---------------------------------------------------------------------------
// Demo repo chips — the three pre-cached repos
// ---------------------------------------------------------------------------
const DEMO_REPOS = [
  { label: "sindresorhus/is",    url: "https://github.com/sindresorhus/is" },
  { label: "expressjs/express",  url: "https://github.com/expressjs/express" },
  { label: "facebook/react",     url: "https://github.com/facebook/react" },
];

// ---------------------------------------------------------------------------
// Error shape returned by the API
// ---------------------------------------------------------------------------
type ApiError = {
  error: "INVALID_URL" | "NOT_FOUND" | "RATE_LIMIT" | "INTERNAL";
  message: string;
};

type PageState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "result"; result: ScanResult }
  | { phase: "error"; code: ApiError["error"] | "NETWORK"; message: string };

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function Home() {
  const [url, setUrl]           = useState("");
  const [token, setToken]       = useState("");
  const [state, setState]       = useState<PageState>({ phase: "idle" });
  const [showToken, setShowToken] = useState(false);
  const reduced                 = useReducedMotion();
  const inputId                 = useId();
  const tokenId                 = useId();
  const resultsRef              = useRef<HTMLDivElement>(null);

  async function handleSubmit(repoUrl: string) {
    const trimmed = repoUrl.trim();
    if (!trimmed) return;

    setState({ phase: "loading" });

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: trimmed, token: token.trim() || undefined }),
      });

      const data = (await res.json()) as ScanResult | ApiError;

      if (!res.ok) {
        const err = data as ApiError;
        setState({ phase: "error", code: err.error, message: err.message });
        return;
      }

      setState({ phase: "result", result: data as ScanResult });

      // Move focus to results for keyboard / screen-reader users
      setTimeout(() => resultsRef.current?.focus(), 100);
    } catch {
      setState({
        phase: "error",
        code: "NETWORK",
        message:
          "The connection failed. Something lurks between here and GitHub — check your network and try again.",
      });
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void handleSubmit(url);
  }

  function handleDemoClick(demoUrl: string) {
    setUrl(demoUrl);
    void handleSubmit(demoUrl);
  }

  const isLoading = state.phase === "loading";

  return (
    <main className="relative min-h-screen flex flex-col items-center px-4 py-16 overflow-x-hidden">
      {/* Atmospheric fog layer */}
      <FogLayer />

      {/* ------------------------------------------------------------------ */}
      {/* Hero                                                                 */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        className="relative z-10 flex flex-col items-center text-center mb-12 max-w-2xl"
        initial={reduced ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      >
        {/* Lantern glow behind the title */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-32 rounded-full blur-3xl -z-10"
          style={{ background: "radial-gradient(ellipse, #c97c2e18 0%, transparent 70%)" }}
        />

        <h1 className="font-display text-6xl md:text-7xl font-bold tracking-wide text-white mb-4">
          Necropolis
        </h1>
        <p className="font-body text-lg text-muted max-w-md leading-relaxed">
          Every repo is haunted. See what&rsquo;s buried in yours.
        </p>
      </motion.div>

      {/* ------------------------------------------------------------------ */}
      {/* Input form                                                           */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        className="relative z-10 w-full max-w-xl"
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
      >
        <form onSubmit={handleFormSubmit} noValidate>
          <div className="flex flex-col gap-3">
            {/* URL input */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor={inputId}
                className="font-body text-xs text-muted uppercase tracking-widest"
              >
                GitHub Repository URL
              </label>
              <div className="flex gap-2">
                <input
                  id={inputId}
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  disabled={isLoading}
                  aria-describedby="url-hint"
                  className="
                    flex-1 rounded bg-fog-gray border border-white/10 px-4 py-3
                    font-mono text-sm text-white placeholder:text-muted/50
                    focus:outline-none focus:border-moonlight
                    disabled:opacity-50 disabled:cursor-not-allowed
                    transition-colors
                  "
                />
                <button
                  type="submit"
                  disabled={isLoading || !url.trim()}
                  aria-label="Summon the graveyard"
                  className="
                    flex-shrink-0 rounded bg-lantern px-5 py-3
                    font-display text-sm font-semibold text-near-black
                    hover:bg-lantern/90 active:bg-lantern/80
                    disabled:opacity-40 disabled:cursor-not-allowed
                    transition-colors whitespace-nowrap
                  "
                >
                  {isLoading ? "Digging…" : "Summon the graveyard"}
                </button>
              </div>
              <p id="url-hint" className="font-body text-xs text-muted">
                Public repos only. No data is stored.
              </p>
            </div>

            {/* Optional token toggle */}
            <div>
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="font-body text-xs text-muted hover:text-moonlight transition-colors underline underline-offset-2"
              >
                {showToken ? "Hide" : "Have a GitHub token?"} (increases rate limit)
              </button>
              <AnimatePresence>
                {showToken && (
                  <motion.div
                    initial={reduced ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="flex flex-col gap-1 mt-2">
                      <label
                        htmlFor={tokenId}
                        className="font-body text-xs text-muted uppercase tracking-widest"
                      >
                        Personal Access Token
                      </label>
                      <input
                        id={tokenId}
                        type="password"
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                        placeholder="ghp_…"
                        autoComplete="off"
                        className="
                          rounded bg-fog-gray border border-white/10 px-4 py-2.5
                          font-mono text-sm text-white placeholder:text-muted/50
                          focus:outline-none focus:border-moonlight
                          transition-colors
                        "
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </form>

        {/* ---------------------------------------------------------------- */}
        {/* Demo chips                                                        */}
        {/* ---------------------------------------------------------------- */}
        <div className="mt-5">
          <p className="font-body text-xs text-muted mb-2 uppercase tracking-widest">
            Try a demo — no token required
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Demo repositories">
            {DEMO_REPOS.map((demo) => (
              <button
                key={demo.url}
                type="button"
                onClick={() => handleDemoClick(demo.url)}
                disabled={isLoading}
                className="
                  rounded-full border border-moonlight/30 bg-moonlight/8 px-4 py-1.5
                  font-mono text-xs text-moonlight
                  hover:bg-moonlight/15 hover:border-moonlight/50
                  disabled:opacity-40 disabled:cursor-not-allowed
                  transition-colors
                "
              >
                {demo.label}
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* ------------------------------------------------------------------ */}
      {/* Results area                                                         */}
      {/* ------------------------------------------------------------------ */}
      <div
        ref={resultsRef}
        tabIndex={-1}
        className="relative z-10 w-full max-w-2xl mt-12 outline-none"
      >
        <AnimatePresence mode="wait">

          {/* Loading */}
          {state.phase === "loading" && (
            <motion.div
              key="loading"
              className="flex flex-col items-center gap-4 py-16 text-center"
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              role="status"
              aria-live="polite"
              aria-label="Scanning repository"
            >
              <Shovel />
              <p className="font-display text-moonlight text-xl">Digging…</p>
              <p className="font-body text-muted text-sm">
                Disturbing the residents. This may take a moment.
              </p>
            </motion.div>
          )}

          {/* Error */}
          {state.phase === "error" && (
            <motion.div
              key="error"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <ErrorBanner code={state.code} message={state.message} />
            </motion.div>
          )}

          {/* Results */}
          {state.phase === "result" && (
            <motion.div
              key="result"
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className="space-y-10"
            >
              {/* Repo header */}
              <div className="text-center">
                <p className="font-body text-xs text-muted uppercase tracking-widest mb-1">
                  Surveying
                </p>
                <h2 className="font-display text-moonlight text-2xl">
                  {state.result.repo.owner}/{state.result.repo.repo}
                </h2>
                {state.result.entities.length > 0 && (
                  <p className="font-body text-muted text-sm mt-1">
                    {state.result.entities.length} restless soul
                    {state.result.entities.length !== 1 ? "s" : ""} found
                  </p>
                )}
              </div>

              {/* Health score dial */}
              <section aria-labelledby="health-heading">
                <h2 id="health-heading" className="sr-only">Health Score</h2>
                <HealthScore
                  score={state.result.healthScore}
                  truncated={state.result.truncated}
                />
              </section>

              {/* Entity list */}
              <section aria-labelledby="entities-heading">
                <h2 id="entities-heading" className="sr-only">Detected Entities</h2>
                <EntityList entities={state.result.entities} />
              </section>
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Shovel animation — loading indicator
// ---------------------------------------------------------------------------
function Shovel() {
  const reduced = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      className="text-5xl select-none"
      animate={reduced ? {} : { rotate: [0, -15, 0, 15, 0] }}
      transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
    >
      ⚒️
    </motion.span>
  );
}
