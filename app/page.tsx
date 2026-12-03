"use client";

import { useId, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useSafeReducedMotion } from "../components/motion";
import { FogLayer } from "../components/FogLayer";
import { HealthScore } from "../components/HealthScore";
import { EntityList } from "../components/EntityList";
import { ErrorBanner } from "../components/ErrorBanner";
import { Caretaker } from "../components/Caretaker";
import { computeHealthScore } from "../scanner/health";
import type { GraveyardEntity, ScanResult } from "../scanner/types";
import {
  CARETAKER_WELCOME,
  caretakerLine,
  primaryAction,
  toErrorCode,
  type ErrorAction,
  type ErrorCode,
} from "../lib/ui/graveyard";

// The three pre-cached demo repos (lib/github/demo-cache.ts). No network, no token.
const DEMO_REPOS = [
  { label: "expressjs/express", url: "https://github.com/expressjs/express" },
  { label: "facebook/react", url: "https://github.com/facebook/react" },
  { label: "vercel/next.js", url: "https://github.com/vercel/next.js" },
];

type PageState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "result"; result: ScanResult }
  | { phase: "error"; code: ErrorCode; resetAt: string | null };

export default function Home() {
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [state, setState] = useState<PageState>({ phase: "idle" });
  const [banished, setBanished] = useState<ReadonlySet<string>>(new Set());
  const [caretakerDismissed, setCaretakerDismissed] = useState(false);
  const [status, setStatus] = useState("");
  const lastUrl = useRef("");
  const reduced = useSafeReducedMotion();
  const inputId = useId();
  const tokenId = useId();
  const urlInput = useRef<HTMLInputElement>(null);
  const tokenInput = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  async function scan(repoUrl: string) {
    const trimmed = repoUrl.trim();
    if (!trimmed) return;
    lastUrl.current = trimmed;
    setState({ phase: "loading" });
    setBanished(new Set());
    setStatus("");

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: trimmed, token: token.trim() || undefined }),
      });
      const data = (await res.json()) as ScanResult & { error?: unknown; resetAt?: string | null };

      if (!res.ok) {
        setState({ phase: "error", code: toErrorCode(data.error), resetAt: data.resetAt ?? null });
        return;
      }
      setState({ phase: "result", result: data });
      // Move focus to the results for keyboard and screen-reader users.
      setTimeout(() => resultsRef.current?.focus(), 100);
    } catch {
      setState({ phase: "error", code: "NETWORK", resetAt: null });
    }
  }

  async function copy(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      setStatus("Your browser wouldn't let me touch the clipboard. Select the fix and copy it by hand.");
      return false;
    }
  }

  async function exorcise(targets: GraveyardEntity[]) {
    if (targets.length === 0) return;
    const ok = await copy(targets.map((t) => t.remediation).join("\n"));
    setBanished((prev) => new Set([...prev, ...targets.map((t) => t.id)]));
    const n = targets.length;
    setStatus(
      ok
        ? `${n === 1 ? "1 fix" : `${n} fixes`} copied to your clipboard. Paste ${n === 1 ? "it" : "them"} into your terminal or editor.`
        : `${n === 1 ? "1 grave" : `${n} graves`} marked as laid to rest.`
    );
  }

  function scanAnother() {
    setState({ phase: "idle" });
    setUrl("");
    setStatus("");
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    setTimeout(() => urlInput.current?.focus(), 50);
  }

  function handleErrorAction(action: ErrorAction) {
    switch (action) {
      case "edit-url":
        urlInput.current?.focus();
        urlInput.current?.select();
        break;
      case "add-token":
        setShowToken(true);
        setTimeout(() => tokenInput.current?.focus(), 50);
        break;
      case "try-demo":
        setUrl(DEMO_REPOS[0]!.url);
        void scan(DEMO_REPOS[0]!.url);
        break;
      case "retry":
        void scan(lastUrl.current || url);
        break;
    }
  }

  const isLoading = state.phase === "loading";

  const caretakerText =
    state.phase === "idle"
      ? CARETAKER_WELCOME
      : state.phase === "result"
        ? caretakerLine(state.result, banished)
        : null;

  return (
    // reducedMotion="user": framer-motion checks prefers-reduced-motion when an
    // animation runs (not during render), so motion is skipped from the very
    // first frame without making server and client HTML differ.
    <MotionConfig reducedMotion="user">
    <main className="relative flex min-h-screen flex-col items-center overflow-x-hidden px-4 py-16">
      <FogLayer />

      {/* Hero */}
      <motion.div
        className="relative z-10 mb-10 flex max-w-2xl flex-col items-center text-center"
        initial={reduced ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      >
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-0 -z-10 h-32 w-72 -translate-x-1/2 rounded-full blur-3xl"
          style={{ background: "radial-gradient(ellipse, #c97c2e18 0%, transparent 70%)" }}
        />
        <h1 className="mb-4 font-display text-5xl font-bold tracking-wide text-white sm:text-6xl md:text-7xl">
          Necropolis
        </h1>
        <p className="max-w-md font-body text-lg leading-relaxed text-muted">
          Every repo is haunted. See what&rsquo;s buried in yours.
        </p>
      </motion.div>

      <motion.div
        className="relative z-10 w-full max-w-xl space-y-5"
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
      >
        {/* The Caretaker speaks on arrival and after each scan; not during loading or errors. */}
        {caretakerText && !caretakerDismissed && (
          <Caretaker line={caretakerText} onDismiss={() => setCaretakerDismissed(true)} />
        )}

        {/* Scan form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void scan(url);
          }}
          noValidate
          className="flex flex-col gap-3"
        >
          <div className="flex flex-col gap-1">
            <label htmlFor={inputId} className="font-body text-xs uppercase tracking-widest text-muted">
              GitHub repository URL
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                ref={urlInput}
                id={inputId}
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/owner/repo"
                disabled={isLoading}
                aria-describedby="url-hint"
                className="min-w-0 flex-1 rounded border border-white/10 bg-fog-gray px-4 py-3 font-mono text-sm text-white transition-colors placeholder:text-muted/60 focus:border-moonlight focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isLoading || !url.trim()}
                className="flex-shrink-0 whitespace-nowrap rounded bg-lantern px-5 py-3 font-display text-sm font-semibold text-near-black transition-colors hover:bg-lantern/90 active:bg-lantern/80 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isLoading ? "Digging…" : "Summon the graveyard"}
              </button>
            </div>
            <p id="url-hint" className="font-body text-xs text-muted">
              Read-only. Nothing is stored.
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              aria-expanded={showToken}
              aria-controls={tokenId}
              className="font-body text-xs text-muted underline underline-offset-2 transition-colors hover:text-moonlight"
            >
              {showToken ? "Hide token" : "Add a GitHub token"} (for private repos and higher rate limits)
            </button>
            <AnimatePresence initial={false}>
              {showToken && (
                <motion.div
                  initial={reduced ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="mt-2 flex flex-col gap-1">
                    <label htmlFor={tokenId} className="font-body text-xs uppercase tracking-widest text-muted">
                      Personal access token
                    </label>
                    <input
                      ref={tokenInput}
                      id={tokenId}
                      type="password"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="ghp_…"
                      autoComplete="off"
                      className="rounded border border-white/10 bg-fog-gray px-4 py-2.5 font-mono text-sm text-white transition-colors placeholder:text-muted/60 focus:border-moonlight focus:outline-none"
                    />
                    <p className="font-body text-xs text-muted">
                      Sent only to GitHub for this scan. Never stored.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </form>

        {/* Demo chips */}
        <div>
          <p className="mb-2 font-body text-xs uppercase tracking-widest text-muted">
            Or try a demo graveyard, no token needed
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Demo repositories">
            {DEMO_REPOS.map((demo) => (
              <button
                key={demo.url}
                type="button"
                onClick={() => {
                  setUrl(demo.url);
                  void scan(demo.url);
                }}
                disabled={isLoading}
                className="rounded-full border border-moonlight/30 bg-moonlight/10 px-4 py-1.5 font-mono text-xs text-moonlight transition-colors hover:border-moonlight/60 hover:bg-moonlight/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {demo.label}
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Results */}
      <div ref={resultsRef} tabIndex={-1} className="relative z-10 mt-12 w-full max-w-2xl outline-none">
        <AnimatePresence mode="wait">
          {state.phase === "loading" && (
            <motion.div
              key="loading"
              className="flex flex-col items-center gap-4 py-16 text-center"
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.3 }}
              role="status"
              aria-live="polite"
            >
              <Shovel />
              <p className="font-display text-xl text-moonlight">Digging…</p>
              <p className="font-body text-sm text-muted">Disturbing the residents. Large repos take up to a minute.</p>
            </motion.div>
          )}

          {state.phase === "error" && (
            <motion.div
              key="error"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.25 }}
            >
              <div className="mx-auto max-w-xl">
                <ErrorBanner code={state.code} resetAt={state.resetAt} onAction={handleErrorAction} />
              </div>
            </motion.div>
          )}

          {state.phase === "result" && (
            <Results
              key="result"
              result={state.result}
              banished={banished}
              status={status}
              onExorcise={exorcise}
              onCopy={copy}
              onScanAnother={scanAnother}
            />
          )}
        </AnimatePresence>
      </div>
    </main>
    </MotionConfig>
  );
}

function Results({
  result,
  banished,
  status,
  onExorcise,
  onCopy,
  onScanAnother,
}: {
  result: ScanResult;
  banished: ReadonlySet<string>;
  status: string;
  onExorcise: (targets: GraveyardEntity[]) => void;
  onCopy: (text: string) => Promise<boolean>;
  onScanAnother: () => void;
}) {
  const reduced = useSafeReducedMotion();
  const action = primaryAction(result.entities, banished);
  const marked = new Set(action.kind === "exorcise" ? action.targets.map((t) => t.id) : []);
  const remaining = result.entities.filter((e) => !banished.has(e.id));
  const projected = computeHealthScore(remaining);

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.4 }}
      className="space-y-10"
    >
      <div className="text-center">
        <p className="mb-1 font-body text-xs uppercase tracking-widest text-muted">Surveying</p>
        <h2 className="font-display text-2xl text-moonlight">
          <a
            href={result.repo.url}
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 hover:underline"
          >
            {result.repo.owner}/{result.repo.repo}
          </a>
        </h2>
      </div>

      <section aria-labelledby="health-heading" className="space-y-3">
        <h2 id="health-heading" className="sr-only">
          Health score
        </h2>
        <HealthScore score={result.healthScore} />
        {banished.size > 0 && projected !== result.healthScore && (
          <p className="text-center font-body text-sm text-moonlight">
            Rises to {projected} once the copied fixes land.
          </p>
        )}
        <ScanNotes result={result} />
      </section>

      {/* The one obvious next action */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => (action.kind === "exorcise" ? onExorcise(action.targets) : onScanAnother())}
          className="rounded bg-lantern px-6 py-3 font-display text-base font-semibold text-near-black shadow-[0_0_24px_#c97c2e33] transition-colors hover:bg-lantern/90"
        >
          {action.label}
        </button>
        {action.kind === "exorcise" && (
          <p className="font-body text-xs text-muted">
            Copies their fixes to your clipboard. The marked graves below go first.
          </p>
        )}
        <p role="status" aria-live="polite" className="min-h-5 font-body text-sm text-moonlight">
          {status}
        </p>
      </div>

      {result.entities.length > 0 ? (
        <section aria-labelledby="graves-heading">
          <h2 id="graves-heading" className="sr-only">
            Graves by type
          </h2>
          <EntityList
            entities={result.entities}
            banished={banished}
            marked={marked}
            onExorcise={(e) => onExorcise([e])}
            onCopy={onCopy}
          />
        </section>
      ) : (
        <p className="py-4 text-center font-display text-lg text-moonlight">The graveyard is quiet. For now.</p>
      )}
    </motion.div>
  );
}

/** Plain notes on what the scan could not check, so a clean score is never misleading. */
function ScanNotes({ result }: { result: ScanResult }) {
  const notes: string[] = [];
  if (result.truncated) {
    notes.push(
      "Large repository: only the first 500 files were read, so dead code was not checked. Other findings may be incomplete."
    );
  }
  if (!result.hasPackageJson) {
    notes.push("No root package.json, so dependencies were not checked.");
  }
  if (notes.length === 0) return null;
  return (
    <ul className="mx-auto max-w-md space-y-1 text-center font-body text-xs text-muted">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
}

/** Loading indicator: a swinging pick. Static under reduced motion. */
function Shovel() {
  const reduced = useSafeReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      className="select-none text-5xl"
      animate={reduced ? {} : { rotate: [0, -15, 0, 15, 0] }}
      transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
    >
      ⚒️
    </motion.span>
  );
}
