---
inclusion: always
---

# Necropolis — Product

## What it is

Necropolis is a tech-debt visualizer that presents a GitHub repository as a 2D graveyard. Each piece of technical debt becomes a tombstone, gravestone, or spectral entity in the scene. Developers and maintainers use it to quickly see where the bodies are buried — dead code, forgotten files, stale dependencies, and long-untouched modules — and then act on what they find.

## Who it's for

- **Developers** who want an honest, at-a-glance picture of where debt has accumulated in a codebase.
- **Maintainers and tech leads** who need to prioritize cleanup work and convince others the problem is real.

The audience understands code. They don't need debt explained to them; they need it surfaced clearly and made easy to act on.

## Guiding principles

These come from the Kiroween judges' feedback. When a design or implementation decision is unclear, resolve it in favor of these, in this order.

### 1. Accuracy first: earn trust

One wrong grave makes people doubt every other grave in the yard. A developer who finds a false positive stops trusting the tool, so a missed finding is better than a wrong one. When a detector is unsure, it stays quiet.

- **Never flag entry points as dead code.** A file or export can't be a Tombstone if it is reachable from:
  - `main`, `module`, `types`, `bin` (string or object form), or any path in `exports` (including nested conditional exports) in `package.json`.
  - Framework conventions that are loaded by the runtime rather than imported: e.g. Next.js `app/**/page|layout|route|loading|error|not-found` files, `pages/**`, `middleware.ts`, `instrumentation.ts`.
- **Never flag config files.** `*.config.{js,ts,mjs,cjs}`, `.eslintrc*`, `tailwind.config.*`, `postcss.config.*`, `next.config.*`, `vitest.config.*`, `jest.config.*`, and similar files are loaded by tools, not imported.
- **Never flag tests or test support.** `*.test.*`, `*.spec.*`, `__tests__/`, `tests/`, fixtures, mocks, and setup files are excluded from dead-code detection. They are also not evidence that a symbol is "used" in production code, but they must not become graves themselves.
- **Dependencies referenced outside source count as used.** A package used only in `package.json` `scripts`, a config file, or as a type-only import is not an orphan.
- **Health scores must be fair.** The score must reflect how bad the debt is, not just how big the repo is. A large, well-kept repo shouldn't score 0 because it has many minor findings. Penalties should be capped per entity type and/or normalized by repo size, and severity 3 is reserved for findings a maintainer would agree are serious. If the scan was truncated (file cap hit), say so next to the score.
- **Guard against bad dates.** Missing, unparseable, epoch-zero, or future-dated timestamps must never produce a finding or a nonsense epitaph ("untouched for 56 years"). Skip the item, or show "unknown" without a finding. All date math must be total: no `RangeError`, no `NaN` in the UI.
- **Show the evidence.** Every finding carries the exact signal that produced it, so a developer can check it in seconds and disagree if it's wrong.

### 2. "Scare me, then make it easy"

The graveyard is meant to unsettle, but the next step should always be obvious.

- **The Caretaker** is a guide ghost who welcomes users on arrival, explains the graveyard in one sentence, and always points to the next action. See `spooky-design.md` for voice and behavior.
- **There is always one obvious next action**, surfaced as the primary call to action, e.g. **"Exorcise the 3 worst graves"**. It should be specific (a number, a target) and doable in one click.
- **Error messages are funny, but always say how to fix the problem.** Every error names what went wrong and the exact action that resolves it (add a token, check the URL, try a demo repo, wait N minutes for the rate limit).
- **No dead ends.** Empty states, errors, and the post-exorcism state all point somewhere: scan another repo, try a demo, share the result.

### 3. Outlive the hackathon

Necropolis should keep being useful to maintainers after judging. The hackathon build stays read-only and stateless, but its architecture should not block these follow-ups:

- **GitHub Action: graveyard report on PRs.** A workflow action that runs the scanner on a pull request and posts (or updates) a single comment summarizing the graveyard: health score, change vs. the base branch, new graves introduced by the PR, and graves the PR exorcised. One comment per PR, edited in place, never spammy.
- **README health badge.** A shields-style badge (e.g. `graveyard health: 82`) maintainers can embed in their README, linking back to the full graveyard for that repo.

Implications for today's code: keep the scanner a pure, framework-free module (`scanRepo` in, `ScanResult` out) so it can run inside an Action, in a badge endpoint, or in the web app without changes. Keep entity IDs deterministic so PR-vs-base diffs are possible.

## The four entity types

Each entity type maps one-to-one to a detectable signal in the repository.

| Entity | Signal |
|---|---|
| **Tombstone** | Dead code — JS/TS files or exports that are never imported anywhere in the repo. |
| **Zombie** | Abandoned work — branches and open pull requests with no activity for 90+ days. |
| **Ghost** | Deferred debt — TODO/FIXME/HACK comments and skipped tests. |
| **Crypt** | Rotting dependencies — npm packages that are deprecated or 2+ major versions behind. |

This matches `.kiro/specs/repo-scanner/requirements.md`, which is the source of truth for detector behavior. Stale-file and orphaned-dependency detectors are deferred.

The scene populates one entity per detected item. The more debt, the fuller — and more unsettling — the graveyard.

## The Exorcise flow

When a user clicks an entity in the scene, a panel opens showing:

1. The specific file, symbol, or package the entity represents.
2. Why it was flagged (the exact signal: last-commit date, import count, file size, etc.).
3. A concrete, copy-pasteable remediation action — the shell command or code change needed to remove the debt.

Clicking **Exorcise** copies the remediation to the clipboard and marks the entity as "banished" in the UI (it fades out). The graveyard lightens as debt is acknowledged.

## Out of scope for the hackathon

- Persistence: no database, no user accounts, no saved state between sessions.
- Writing changes back to the repository (read-only throughout).
- Support for languages other than JavaScript and TypeScript.
- Monorepo traversal across multiple `package.json` files.
- CI/CD integration or webhook triggers. (The GitHub Action and README badge are planned post-hackathon work; see "Outlive the hackathon". Don't build them now, but don't block them.)
- Paid tiers, rate-limit handling beyond the demo cache, or any billing logic.
