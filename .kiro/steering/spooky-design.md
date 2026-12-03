---
inclusion: always
---

# Necropolis — Visual and Voice System

## Color palette

| Role | Usage |
|---|---|
| **Near-black** `#0d0f12` | Primary background. The void the graveyard sits in. |
| **Fog gray** `#1e2229` | Secondary surfaces: panels, cards, overlays. |
| **Moonlight blue** `#7ba7c2` | Primary accent. Active selections, headings, interactive elements. |
| **Lantern amber** `#c97c2e` | Secondary accent. Hover states, warm highlights, the "Exorcise" action. |
| **Sickly green** `#5aad5a` | Danger / high-severity debt only. Use it once; it should feel wrong. |
| **Muted text** `#8a9099` | Secondary text, timestamps, metadata. Never for primary labels. |

Do not introduce new colors outside this palette. If a need can't be met by a tint or opacity variant of an existing color, raise it for review.

## Typography

- **Gothic display font** (e.g. Cinzel, UnifrakturMaguntia) — headings, entity names, section titles. Evocative. Never used for body copy or data.
- **Clean readable font** (e.g. Inter, Geist) — all body text, labels, file paths, code, metadata. Legibility is non-negotiable here.

Heading hierarchy: `h1` for page-level titles, `h2` for panel titles, `h3` for section labels within a panel. No skipping levels.

## Motion

All animation uses Framer Motion.

- **Fog**: slow, horizontal drift across the lower third of the canvas. Loop duration 20–40 seconds. Opacity 0.15–0.35.
- **Lantern flicker**: subtle, irregular opacity pulse on lamp sprites. Never distracting. Keyframes should feel imperfect, not mechanical.
- **Tombstone reveal**: entities fade and rise slightly into view when the graveyard first populates (stagger by 80–120 ms per entity).
- **Panel slide**: the detail panel slides in from the right on entity click (200 ms ease-out). It slides out on dismiss.
- **Banish/Exorcise**: the entity flickers, then dissolves with a brief particle scatter before fading out. Satisfying, not flashy.

Motion should feel slow and atmospheric, not snappy or modern. If an animation could belong in a fintech dashboard, it doesn't belong here.

## Copy voice

Write copy as if a dry, knowing Victorian undertaker is narrating a codebase obituary. Darkly witty, never try-hard. The humor comes from treating mundane tech debt with funeral gravitas — not from pop-culture references or forced puns.

**Tombstone epitaphs follow this pattern:**

> "Here lies `utils/legacy.ts` — untouched since 2023, imported by no one."

The pattern is: file or symbol name, then the exact signal that condemns it, stated plainly. The wit is in the framing, not in obscuring the actual problem. The developer must be able to read the epitaph and immediately know what's wrong.

**Other copy principles:**

- Remediation instructions are plain and direct. No gothic framing for `git rm` commands.
- Empty states (no debt found) should feel like a small, disbelieving victory: "The graveyard is quiet. For now."
- Avoid exclamation marks in flavor copy. The horror is in the understatement.
- Never let the joke hide the fact. If an epitaph or message would be funnier but less accurate, choose accurate.

## "Scare me, then make it easy"

The scene can unsettle; the interface must not confuse. Every screen gives the user a chill and an obvious way forward.

### The Caretaker

The Caretaker is the graveyard's resident guide ghost: an old groundskeeper who has buried a great many codebases and is unsurprised by any of them. They are the narrator of the UI, not a mascot.

- **Welcome**: greets the user on arrival and explains the graveyard in one sentence. Example: "Every stone here marks code your repository has forgotten. Click one to learn how it died."
- **Always points to the next action.** Each Caretaker line ends with what to do next. They never just comment on the scene.
- **Appears at key moments only**: first arrival, after a scan finishes, on errors, on empty states, and after an exorcism. They don't narrate every hover or click.
- **Brief**: one or two sentences per appearance. Dismissible, and stays dismissed for the session.
- **Visuals**: a faint, lantern-carrying figure in fog gray with a moonlight-blue glow; their lantern uses lantern amber. Speech appears in a fog-gray panel with clean body type (the gothic font is for their name only). Follows the motion rules below: drifts in slowly, and appears instantly under reduced motion.
- **Accessible**: Caretaker messages are real text in the DOM, announced via an `aria-live="polite"` region, and never block interaction with the scene.

### One obvious next action

At any moment there is exactly one primary call to action, styled in lantern amber. Everything else is secondary.

| State | Primary action |
|---|---|
| Landing | "Summon the graveyard" (scan a repo), with demo repos one click away |
| Scan complete | "Exorcise the 3 worst graves" (the number reflects the real count, up to 3) |
| After exorcising | "Exorcise the next 3" or, when nothing serious is left, "Scan another repo" |
| Empty graveyard | "Scan another repo" |
| Error | The specific fix (see below) |

The label is specific: a verb, a number, and a target. Never "Get started" or "Learn more".

### Error messages

Errors use the Caretaker's voice at reduced intensity, are a little funny, and **always say how to fix the problem**. Structure: what happened (in voice), then the fix (plain), then a button that performs the fix when possible.

- Rate limited: "The gatekeeper at GitHub has stopped answering for now. Add a personal access token, or wait about 12 minutes." → [Add token] [Try a demo graveyard]
- Repo not found: "We dug where you pointed and found no repository. Check the URL is `https://github.com/owner/repo` and that the repo is public." → [Edit URL]
- No `package.json`: "This plot has no `package.json`, so we can't tell which dependencies are buried. File-level graves are still shown."
- Truncated scan: "This graveyard is too large to walk in one night. We checked the first 500 files; some graves may be missing."

Never show a raw stack trace, HTTP status alone, or "Something went wrong" with no next step.

## Maintainer-facing surfaces (post-hackathon)

The planned GitHub Action PR comment and README badge (see `product.md`) follow the same voice with less atmosphere, since they live inside other people's projects:

- **PR comment**: a one-line Caretaker summary ("This pull request digs 2 new graves and lays 1 to rest."), then a plain table of health score, delta vs. base, and new/removed graves with evidence. One comment per PR, edited in place. No images that fail to load in dark mode.
- **README badge**: label `graveyard`, value is the health score. Badge color uses the palette: moonlight blue for healthy, lantern amber for middling, sickly green only for critical.

## Accessibility

- **WCAG AA contrast** for all text against its background. Measure every color combination before shipping. Moonlight blue on near-black must pass; adjust lightness if it doesn't.
- **Reduced-motion mode**: when `prefers-reduced-motion: reduce` is set, all Framer Motion animations are disabled or replaced with instant cuts. The scene is still fully usable. Use Framer Motion's `useReducedMotion()` hook and test it.
- **Sound**: if any audio is added, it must be off by default with a clearly labeled toggle. No auto-play under any circumstances.
- **Focus management**: keyboard navigation must reach every interactive element. The detail panel must trap focus while open and return it to the triggering entity on close.
- **Semantic HTML**: use appropriate landmark elements (`main`, `nav`, `aside`, `section`) and ARIA roles where native semantics fall short. The canvas entity is not keyboard-navigable by default — provide a parallel list view or screen-reader-accessible representation.
