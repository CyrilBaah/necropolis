# Necropolis

> Every repo is haunted. See what's buried in yours.

Necropolis is a tech-debt visualizer that scans a public GitHub repository and renders each piece of debt as a grave in a 2D graveyard scene. Click any grave to open its autopsy. Click **Exorcise** to copy the fix to your clipboard and watch it dissolve.

Three pre-cached demo repos work without a token and without hitting any API — useful for judges and reviewers who want to see the full experience immediately.

---

## What it detects

Each finding becomes one entity in the graveyard, with a severity level (1–3) and a Victorian undertaker's epitaph.

| Entity | Signal | Example epitaph |
|---|---|---|
| 💀 **Tombstone** | JS/TS files or named exports that nothing in the repo imports | *"Here lies `src/legacy.ts` — exported to the world, received by none."* |
| 🧟 **Zombie** | Branches and open PRs with no activity for 90+ days | *"Here lies PR #47: 'wip: big refactor' — abandoned 312 days ago, mid-review."* |
| 👻 **Ghost** | `TODO`/`FIXME`/`HACK` comments and `it.skip`/`xit` skipped tests | *"Here lies `src/auth.ts` — 7 deferred promises, none kept."* |
| ⚰️ **Crypt** | npm dependencies that are deprecated or 2+ major versions behind | *"Here lies `request@^2.88.0` — the registry itself has given up on it."* |

A **health score** (0–100) is computed from the full entity list. Each severity-1 finding costs 2 points, severity-2 costs 5, severity-3 costs 10. Exorcising findings projects what the score would be if you shipped those fixes.

---

## Demo repos

Three repos are pre-cached as static fixtures — no token, no network:

| Repo | Why it's interesting |
|---|---|
| `expressjs/express` | Mature project; meaningful zombie branches and outdated deps |
| `facebook/react` | Large, well-maintained; shows truncation and clean dep hygiene |
| `moment/luxon` | Small enough to scan in full, so it shows all four types, including dead code |

---

## Running locally

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Paste any public GitHub URL, or click one of the demo chips. Scans of large repos (500+ files) complete in under a minute.

**Optional — GitHub personal access token**

The unauthenticated GitHub API allows 60 requests per hour. For repos you haven't cached, supply a token to raise the limit to 5,000/hr:

1. Click **"Add a GitHub token"** on the input form, or
2. Set `GITHUB_TOKEN` in a `.env.local` file at the project root:

```
GITHUB_TOKEN=ghp_your_token_here
```

The token is sent only to the GitHub API for the duration of a scan. It is never logged or stored.

---

## Running the scanner from the CLI

```bash
# Scan any public repo
GITHUB_TOKEN=ghp_... npx tsx scripts/run-scan.mts https://github.com/owner/repo

# Bypass the demo fixture cache to fetch live data
GITHUB_TOKEN=ghp_... npx tsx scripts/run-scan.mts --live https://github.com/expressjs/express
```

---

## Tests

```bash
npm test          # run once
npm run test:watch  # watch mode
```

12 test files, 238 tests. The scanner detectors are pure functions and covered by both unit tests and fast-check property-based tests. Key properties verified:

- Health score is always in `[0, 100]`; removing any entity never lowers it
- A file imported by at least one other file is never a tombstone
- A branch active within 90 days is never a zombie
- `detectCrypts` / `detectGhosts` never throw on empty or malformed input
- Entity IDs are stable and collision-resistant across 1,000 generated pairs

---

## Project structure

```
necropolis/
├─ app/
│  ├─ page.tsx               # Home page (Client Component)
│  ├─ layout.tsx             # Root layout
│  ├─ globals.css            # Tailwind v4 @theme tokens + base styles
│  └─ api/scan/route.ts      # POST /api/scan — calls scanRepo, returns JSON
│
├─ components/
│  ├─ AutopsyDrawer.tsx      # Slide-in panel: evidence, epitaph, Exorcise button
│  ├─ Caretaker.tsx          # Fixed bottom-left ghost guide with aria-live speech
│  ├─ ErrorBanner.tsx        # Error messages with contextual recovery actions
│  ├─ HealthGauge.tsx        # Animated score dial; projects post-exorcism score
│  ├─ motion.ts              # useReducedMotion wrapper (safe for SSR)
│  ├─ sound.ts               # Optional ambient sound (off by default)
│  └─ scene/
│     ├─ GraveyardScene.tsx  # SVG graveyard canvas with clickable graves
│     ├─ LandingScene.tsx    # Atmospheric moonlit hill on the landing page
│     ├─ SceneArt.tsx        # Shared SVG primitives (gates, trees, stones)
│     └─ Silhouettes.tsx     # Background treeline silhouettes
│
├─ scanner/                  # Pure detector functions — no I/O, no side effects
│  ├─ index.ts               # scanRepo() entry point
│  ├─ tombstone.ts           # Dead file / dead export detector
│  ├─ zombie.ts              # Stale branch / PR detector
│  ├─ ghost.ts               # TODO comment + skipped-test detector
│  ├─ crypt.ts               # Deprecated / outdated dependency detector
│  ├─ health.ts              # Health score computation
│  ├─ id.ts                  # Deterministic entity ID (SHA-1, 16-char hex)
│  ├─ types.ts               # All shared TypeScript interfaces
│  └─ errors.ts              # Typed error classes (InvalidRepoUrl, RateLimit, …)
│
├─ lib/
│  ├─ github/
│  │  ├─ client.ts           # GitHub REST API fetch wrapper (rate-limit guard)
│  │  ├─ fetcher.ts          # Fetches tree, file contents, branches, PRs, npm info
│  │  ├─ demo-cache.ts       # Checks fixture map before hitting the network
│  │  └─ fixtures/           # Pre-cached RepoData for the three demo repos
│  └─ ui/
│     ├─ graveyard.ts        # Caretaker dialogue, error codes, primary action logic
│     └─ scene.ts            # Grave placement algorithm for the SVG canvas
│
└─ tests/
   ├─ scanner/               # One test file per detector
   └─ lib/                   # Client, fetcher, demo-cache, and UI logic tests
```

---

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript 5, strict mode |
| Styling | Tailwind CSS v4 (CSS-first `@theme` tokens) |
| Animation | Framer Motion 14 |
| Testing | Vitest 5 + fast-check (property-based) |
| Data | GitHub REST API · npm registry API |
| Deployment | Vercel |

---

## Design system

Colors, fonts, and motion all follow `spooky-design.md` in `.kiro/steering/`.

| Token | Hex | Role |
|---|---|---|
| `near-black` | `#0d0f12` | Page background |
| `fog-gray` | `#1e2229` | Surface (cards, panels) |
| `moonlight` | `#7ba7c2` | Primary accent, headings |
| `lantern` | `#c97c2e` | Actions, hover, the Exorcise button |
| `sickly-green` | `#5aad5a` | Critical severity only — intentionally unsettling |
| `muted` | `#8a9099` | Secondary text, metadata |

All text meets WCAG AA contrast. Animations respect `prefers-reduced-motion`. Sound is off by default.

---

## Limitations (hackathon scope)

- Public repositories only
- JavaScript and TypeScript only (no Python, Go, etc.)
- Single `package.json` at the repo root (no monorepos)
- Read-only — no changes are written back to the repo
- No persistence between sessions

---

## Author

**CyrilBaah** · [github.com/CyrilBaah](https://github.com/CyrilBaah)
