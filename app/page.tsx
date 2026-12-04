"use client";

import { useCallback, useId, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useSafeReducedMotion } from "../components/motion";
import { HealthGauge } from "../components/HealthGauge";
import { ErrorBanner } from "../components/ErrorBanner";
import { Caretaker } from "../components/Caretaker";
import { AutopsyDrawer } from "../components/AutopsyDrawer";
import { GraveyardScene } from "../components/scene/GraveyardScene";
import { LandingScene, LandingStrip } from "../components/scene/LandingScene";
import { play, useMusic, useSound } from "../components/sound";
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
import { sceneCaretakerLine, type PlacedGrave, type SceneLayout } from "../lib/ui/scene";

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
  const [selected, setSelected] = useState<GraveyardEntity | null>(null);
  const [caretakerCollapsed, setCaretakerCollapsed] = useState(false);
  const [cheer, setCheer] = useState(0);
  const [scenePlacement, setScenePlacement] = useState<{ layout: SceneLayout; placed: PlacedGrave[] } | null>(null);
  const [status, setStatus] = useState("");
  const lastUrl = useRef("");
  const trigger = useRef<Element | null>(null);
  const urlInput = useRef<HTMLInputElement>(null);
  const tokenInput = useRef<HTMLInputElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const reduced = useSafeReducedMotion();

  async function scan(repoUrl: string) {
    const trimmed = repoUrl.trim();
    if (!trimmed) return;
    lastUrl.current = trimmed;
    setState({ phase: "loading" });
    setBanished(new Set());
    setSelected(null);
    setScenePlacement(null);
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
      setCaretakerCollapsed(false);
      play("toll");
      window.scrollTo({ top: 0 });
      // Move focus to the results for keyboard and screen-reader users.
      setTimeout(() => resultsHeading.current?.focus(), 100);
    } catch {
      setState({ phase: "error", code: "NETWORK", resetAt: null });
    }
  }

  async function copy(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      play("copy");
      return true;
    } catch {
      setStatus("Your browser wouldn't let me touch the clipboard. Select the fix and copy it by hand.");
      return false;
    }
  }

  const closeDrawer = useCallback(() => {
    setSelected(null);
    const el = trigger.current;
    // Return focus to the grave that opened the drawer, if it is still standing.
    setTimeout(() => {
      if (el && el.isConnected && el instanceof SVGElement) el.focus();
      else resultsHeading.current?.focus();
    }, 50);
  }, []);

  async function exorcise(targets: GraveyardEntity[]) {
    if (targets.length === 0) return;
    const ok = await copy(targets.map((t) => t.remediation).join("\n"));
    setBanished((prev) => new Set([...prev, ...targets.map((t) => t.id)]));
    setCheer((c) => c + 1);
    setCaretakerCollapsed(false);
    play("exorcise");
    if (selected && targets.some((t) => t.id === selected.id)) {
      setSelected(null);
      setTimeout(() => resultsHeading.current?.focus(), 50);
    }
    const n = targets.length;
    setStatus(
      ok
        ? `${n === 1 ? "1 fix" : `${n} fixes`} copied to your clipboard. Paste ${n === 1 ? "it" : "them"} into your terminal or editor.`
        : `${n === 1 ? "1 grave" : `${n} graves`} marked as laid to rest.`
    );
  }

  function openAutopsy(entity: GraveyardEntity, el: Element) {
    trigger.current = el;
    setSelected(entity);
    play("open");
  }

  function scanAnother() {
    setState({ phase: "idle" });
    setUrl("");
    setStatus("");
    setSelected(null);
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

  const onLayout = useCallback((layout: SceneLayout, placed: PlacedGrave[]) => setScenePlacement({ layout, placed }), []);

  const caretakerText =
    state.phase === "idle"
      ? CARETAKER_WELCOME
      : state.phase === "loading"
        ? "Digging. Large repositories take up to a minute; I'll ring the bell when the graves are up."
        : state.phase === "result"
          ? scenePlacement
            ? sceneCaretakerLine(state.result, banished, scenePlacement.placed, scenePlacement.layout)
            : caretakerLine(state.result, banished)
          : null;

  return (
    // reducedMotion="user": framer-motion checks prefers-reduced-motion when an
    // animation runs (not during render), so motion is skipped from the very
    // first frame without making server and client HTML differ.
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden">
        <SoundToggle />

        {state.phase === "result" ? (
          <Results
            result={state.result}
            banished={banished}
            status={status}
            selectedId={selected?.id ?? null}
            headingRef={resultsHeading}
            onSelect={openAutopsy}
            onExorcise={exorcise}
            onCopy={copy}
            onScanAnother={scanAnother}
            onLayout={onLayout}
          />
        ) : (
          <Landing
            state={state}
            url={url}
            token={token}
            showToken={showToken}
            urlInput={urlInput}
            tokenInput={tokenInput}
            onUrl={setUrl}
            onToken={setToken}
            onToggleToken={() => setShowToken((v) => !v)}
            onScan={(u) => void scan(u)}
            onErrorAction={handleErrorAction}
          />
        )}

        <Caretaker
          line={caretakerText}
          collapsed={caretakerCollapsed}
          onToggle={() => setCaretakerCollapsed((c) => !c)}
          cheer={cheer}
        />

        <AutopsyDrawer
          entity={selected}
          onClose={closeDrawer}
          onCopy={copy}
          onExorcise={(e) => void exorcise([e])}
        />
      </div>
    </MotionConfig>
  );
}

// ---------------------------------------------------------------------------
// Landing: title, scan form, demos, over the moonlit hill
// ---------------------------------------------------------------------------

function Landing({
  state,
  url,
  token,
  showToken,
  urlInput,
  tokenInput,
  onUrl,
  onToken,
  onToggleToken,
  onScan,
  onErrorAction,
}: {
  state: Exclude<PageState, { phase: "result" }>;
  url: string;
  token: string;
  showToken: boolean;
  urlInput: React.RefObject<HTMLInputElement | null>;
  tokenInput: React.RefObject<HTMLInputElement | null>;
  onUrl: (v: string) => void;
  onToken: (v: string) => void;
  onToggleToken: () => void;
  onScan: (url: string) => void;
  onErrorAction: (a: ErrorAction) => void;
}) {
  const reduced = useSafeReducedMotion();
  const inputId = useId();
  const tokenId = useId();
  const isLoading = state.phase === "loading";

  return (
    <main className="relative flex min-h-[100svh] flex-col px-4 pb-36 pt-16 sm:px-10 sm:pb-48 sm:pt-24 lg:px-16">
      <LandingScene />

      <motion.div
        className="relative z-10 w-full max-w-md"
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      >
        <h1 className="font-display text-5xl font-bold tracking-wide text-moonlight sm:text-6xl">Necropolis</h1>
        <p className="mt-3 max-w-sm font-body text-lg leading-relaxed text-muted">
          Every repo is haunted. See what&rsquo;s buried in yours.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onScan(url);
          }}
          noValidate
          className="mt-9 flex flex-col gap-1.5"
        >
          <label htmlFor={inputId} className="font-body text-xs font-medium text-muted">
            GitHub repository URL
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={urlInput}
              id={inputId}
              type="url"
              value={url}
              onChange={(e) => onUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              disabled={isLoading}
              aria-describedby="url-hint"
              className="min-w-0 flex-1 rounded border border-moonlight/15 bg-fog-gray/90 px-4 py-3 font-mono text-sm text-moonlight transition-colors placeholder:text-muted focus:border-spirit focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !url.trim()}
              className="flex-shrink-0 whitespace-nowrap rounded bg-lantern px-5 py-3 font-display text-sm font-semibold text-near-black shadow-[0_6px_22px_rgba(232,119,46,0.28)] transition-colors hover:bg-[#f08a45] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isLoading ? "Digging…" : "Summon the graveyard"}
            </button>
          </div>
          <p id="url-hint" className="font-body text-xs text-muted">
            Read-only. Nothing is stored.
          </p>

          <div className="mt-2">
            <button
              type="button"
              onClick={onToggleToken}
              aria-expanded={showToken}
              aria-controls={tokenId}
              className="font-body text-xs text-muted underline underline-offset-4 transition-colors hover:text-moonlight"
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
                    <label htmlFor={tokenId} className="font-body text-xs font-medium text-muted">
                      Personal access token
                    </label>
                    <input
                      ref={tokenInput}
                      id={tokenId}
                      type="password"
                      value={token}
                      onChange={(e) => onToken(e.target.value)}
                      placeholder="ghp_…"
                      autoComplete="off"
                      className="rounded border border-moonlight/15 bg-fog-gray/90 px-4 py-2.5 font-mono text-sm text-moonlight transition-colors placeholder:text-muted focus:border-spirit focus:outline-none"
                    />
                    <p className="font-body text-xs text-muted">Sent only to GitHub for this scan. Never stored.</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </form>

        <div className="mt-7">
          <p className="mb-2 font-body text-xs font-medium text-muted">Or walk a demo graveyard, no token needed</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Demo repositories">
            {DEMO_REPOS.map((demo) => (
              <button
                key={demo.url}
                type="button"
                onClick={() => {
                  onUrl(demo.url);
                  onScan(demo.url);
                }}
                disabled={isLoading}
                className="rounded-full border border-moonlight/20 bg-near-black/60 px-4 py-1.5 font-mono text-xs text-moonlight transition-colors hover:border-lantern/60 hover:text-lantern disabled:cursor-not-allowed disabled:opacity-40"
              >
                {demo.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 min-h-6">
          {state.phase === "loading" && (
            <p role="status" className="flex items-center gap-3 font-body text-sm text-moonlight">
              <Lantern />
              Disturbing the residents…
            </p>
          )}
          {state.phase === "error" && (
            <ErrorBanner code={state.code} resetAt={state.resetAt} onAction={onErrorAction} />
          )}
        </div>
      </motion.div>
      <LandingStrip />
    </main>
  );
}

/** Loading indicator: a flickering lantern (still under reduced motion). */
function Lantern() {
  return (
    <svg width="18" height="24" viewBox="0 0 18 24" aria-hidden="true">
      <path d="M5 3 h8 l-1.5 3 h-5 Z M4 21 h10 l-1.5-2 h-7 Z" fill="#a79f8c" />
      <rect x="5" y="6" width="8" height="13" rx="1" fill="#e8772e" className="anim-flicker" />
      <path d="M9 0 v3" stroke="#a79f8c" strokeWidth="1.5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Results: the graveyard scene, gauge, and the one next action
// ---------------------------------------------------------------------------

function Results({
  result,
  banished,
  status,
  selectedId,
  headingRef,
  onSelect,
  onExorcise,
  onCopy,
  onScanAnother,
  onLayout,
}: {
  result: ScanResult;
  banished: ReadonlySet<string>;
  status: string;
  selectedId: string | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onSelect: (entity: GraveyardEntity, el: Element) => void;
  onExorcise: (targets: GraveyardEntity[]) => void;
  onCopy: (text: string) => Promise<boolean>;
  onScanAnother: () => void;
  onLayout: (layout: SceneLayout, placed: PlacedGrave[]) => void;
}) {
  const reduced = useSafeReducedMotion();
  const action = primaryAction(result.entities, banished);
  const remaining = result.entities.filter((e) => !banished.has(e.id));
  const projected = computeHealthScore(remaining);
  const name = `${result.repo.owner}/${result.repo.repo}`;

  return (
    <motion.main
      className="mx-auto w-full max-w-6xl px-4 pb-48 pt-5 sm:px-6"
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <nav className="flex items-center gap-3 pr-14 sm:pr-28" aria-label="Graveyard">
        <button
          type="button"
          onClick={onScanAnother}
          className="font-display text-lg font-bold tracking-wide text-moonlight transition-colors hover:text-lantern"
        >
          Necropolis
        </button>
      </nav>

      <header className="mb-4 mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div className="min-w-0">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="break-words font-display text-2xl text-moonlight outline-none sm:text-3xl"
          >
            <a href={result.repo.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
              {name}
            </a>
          </h1>
          <ScanNotes result={result} />
        </div>
      </header>

      <GraveyardScene
        entities={result.entities}
        banished={banished}
        score={projected}
        selectedId={selectedId}
        onSelect={onSelect}
        overlay={
          <HealthGauge
            score={projected}
            scannedScore={result.healthScore}
            exorcised={banished.size}
            total={result.entities.length}
          />
        }
        onLayout={onLayout}
        label={`Graveyard of ${name}. Each grave is a button that opens its autopsy.`}
      />

      {/* The one obvious next action */}
      <div className="mt-6 flex flex-col items-center gap-2 text-center">
        <button
          type="button"
          onClick={() => (action.kind === "exorcise" ? onExorcise(action.targets) : onScanAnother())}
          className="rounded bg-lantern px-6 py-3 font-display text-base font-semibold text-near-black shadow-[0_6px_24px_rgba(232,119,46,0.3)] transition-colors hover:bg-[#f08a45]"
        >
          {action.label}
        </button>
        {action.kind === "exorcise" && (
          <p className="font-body text-xs text-muted">
            Copies their fixes to your clipboard. Or click any grave for its autopsy.
          </p>
        )}
        <p role="status" aria-live="polite" className="min-h-5 font-body text-sm text-moonlight">
          {status}
        </p>
      </div>
    </motion.main>
  );
}

function SoundToggle() {
  const [on, setOn] = useSound();
  useMusic(on);
  return (
    <button
      type="button"
      onClick={() => setOn(!on)}
      aria-pressed={on}
      aria-label={on ? "Sound on" : "Sound off"}
      className="fixed right-3 top-4 z-30 flex items-center gap-1.5 rounded border border-moonlight/15 bg-near-black/70 p-2 sm:px-2.5 sm:py-1.5 font-body text-xs text-muted backdrop-blur-sm transition-colors hover:text-moonlight sm:right-5 sm:top-5"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 6 h2.5 l3.5 -3 v10 l-3.5 -3 h-2.5 Z" fill="currentColor" stroke="none" />
        {on ? (
          <path d="M11 5.5 c1.2 1.4 1.2 3.6 0 5 M12.8 3.8 c2.1 2.4 2.1 6 0 8.4" />
        ) : (
          <path d="M11 6 l3.5 4 M14.5 6 l-3.5 4" />
        )}
      </svg>
      <span className="sr-only sm:not-sr-only">{on ? "Sound on" : "Sound off"}</span>
    </button>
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
    <ul className="mt-1 space-y-0.5 font-body text-xs text-muted">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
}
