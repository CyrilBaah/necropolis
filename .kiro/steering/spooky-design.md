---
inclusion: always
---

# Necropolis — Visual and Voice System

## Art direction: the paper-cut graveyard

The graveyard scene is the product's main visual. It is a **flat silhouette cut-out illustration**, like a paper-cut Halloween scene, drawn in SVG and CSS. All artwork is original: no copied images, stock art, icon packs or third-party animation files.

- **Moon**: a large glowing cream full moon sitting behind the hill, partly hidden by its crest, with a soft halo.
- **Silhouettes**: dead trees, a crooked mausoleum and bats are solid black cut-outs layered in front of the moon and sky. Depth comes from 2 or 3 flat hill layers, each a step darker, never from gradients on the silhouettes themselves.
- **Film grain**: a subtle, static grain overlay over the whole scene (low opacity) so it feels printed, not rendered.
- **Fog**: soft bands across the hill. **Fog density reflects the health score**: a healthier repo has lighter fog, and the fog thins as graves are exorcised.
- **Simple and reliable over complex.** If a flourish risks layout bugs, hydration mismatches or jank on a mid-range phone, cut it.

### Entities in the scene

After a scan, each finding stands on the hill as a silhouette. **Size and glow scale with severity** (minor, moderate, critical).

| Entity | Debt | Silhouette |
|---|---|---|
| Tombstone | Dead code | A leaning headstone |
| Zombie | Stale branch or PR | A hand reaching up out of a fresh mound |
| Ghost | TODO / skipped test | A floating sheet ghost with glowing eyes |
| Crypt | Outdated or deprecated dependency | A small cobwebbed crypt |

- **Hover or focus** shows the epitaph. **Click** opens the autopsy card in a right-side drawer: *Cause of death* (evidence), then *Exorcism* (the fix), then *How to keep it buried*, with "Copy fix" and "Exorcise" buttons. The graveyard stays visible behind the drawer.
- The graveyard scene is the only view of the results. Every type of grave found gets a fair share of the hill (growing with its count), so many severe crypts can't hide every ghost; within that, the worst graves stand in front. The rest wait their turn, and an exorcised grave is replaced by the next one of the same type. Every grave on the hill is a focusable button with a full accessible name, so the scene itself is keyboard- and screen-reader-usable.
- **Health gauge**: the score is a gauge with a one-word verdict (Resting, Restless, Haunted, Cursed) and a counter, "0 of N exorcised".
- **Empty state**: "No graves here. This repo rests in peace."

## Color palette

| Role | Hex | Usage |
|---|---|---|
| **Void** | `#0B0B0F` | Background, and the base of every silhouette. |
| **Moon** | `#F3E6C4` | The moon, primary text, headings. |
| **Lantern** | `#E8772E` | Primary actions (one per screen), the Caretaker's lantern, moderate severity. |
| **Spirit blue** | `#4C8DF6` | The Caretaker's glow and eyes, focus rings, links. |
| **Danger** | `#8BC34A` | Critical severity only. Sickly; it should feel wrong. |

Secondary text is the moon color at reduced strength (a solid tint, e.g. `#A79F8C`), never a cold gray. Surfaces (drawer, bubbles) are slightly lifted void tones. **All text meets WCAG AA contrast** against its actual background; check every pair before shipping.

Do not introduce new hues outside this palette. Tints and shades of these are fine.

## Typography

- **Gothic display font** (e.g. Cinzel, UnifrakturMaguntia) — headings, entity names, section titles. Evocative. Never used for body copy or data.
- **Clean readable font** (e.g. Inter, Geist) — all body text, labels, file paths, code, metadata. Legibility is non-negotiable here.

Heading hierarchy: `h1` for page-level titles, `h2` for panel titles, `h3` for section labels within a panel. No skipping levels.

## Motion

Interactive motion (drawer, reveals, exorcisms) uses Framer Motion. Ambient loops (fog drift, bats, the Caretaker's bob, lantern flicker) use CSS keyframes, so they cost nothing on the main thread and switch off with one media query.

- **Fog**: slow horizontal drift, loop 20 to 40 seconds.
- **Lantern flicker**: subtle, irregular opacity pulse. Imperfect, not mechanical.
- **Ghosts bob**, bats drift and flap slowly. Never fast, never in the reading path.
- **Grave reveal**: entities rise slightly into view when the graveyard populates (stagger 40 to 80 ms).
- **Drawer**: slides in from the right (about 250 ms, ease-out) and back out on dismiss.
- **Exorcise**: the silhouette flickers, then dissolves upward with a brief scatter of motes. Satisfying, not flashy.

Motion should feel slow and atmospheric, not snappy or modern. If an animation could belong in a fintech dashboard, it doesn't belong here.

**Reduced motion**: under `prefers-reduced-motion: reduce` there is no bobbing, drifting, flapping or flicker. Everything appears in place instantly and the scene stays fully usable.

## Sound

Sound makes exorcising feel like a small ritual: a soft chime on hover, a creak when the autopsy opens, a rising shimmer on exorcise, a bell when a scan completes. While sound is on, a quiet theme loops underneath: a slow D-minor music-box waltz over a low drone, with a distant bell every phrase. It fades in and out, and pauses while the tab is hidden. Everything is synthesized in the browser (Web Audio), with no audio files. **Sound is off by default** behind a clearly labeled toggle and remembered per browser. Music starts only from the user's own click: after a reload with sound saved as on, it waits for the first click or key press. No auto-play.

## Copy voice

Write copy as if a dry, knowing Victorian undertaker is narrating a codebase obituary. Darkly witty, never try-hard. The humor comes from treating mundane tech debt with funeral gravitas — not from pop-culture references or forced puns.

**Tombstone epitaphs follow this pattern:**

> "Here lies `utils/legacy.ts` — untouched since 2023, imported by no one."

The pattern is: file or symbol name, then the exact signal that condemns it, stated plainly. The wit is in the framing, not in obscuring the actual problem. The developer must be able to read the epitaph and immediately know what's wrong.

**Other copy principles:**

- Remediation instructions are plain and direct. No gothic framing for `git rm` commands.
- Empty state (no debt found): "No graves here. This repo rests in peace."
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
- **Visuals**: an original small hooded ghost: a pale cream robe with a tattered hem, a dark hood with two glowing spirit-blue eyes, carrying a lantern-amber lantern. They sit **bottom-left** with a speech bubble, bob gently and blink, and react when a grave is exorcised. Speech uses clean body type (the gothic font is for their name only). Under reduced motion they are still.
- **Points at the scene**: once graves are shown, the Caretaker names where to look and why, e.g. "Start with the crypt on the left; its package is deprecated. Click it to read the autopsy."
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
- **README badge**: label `graveyard`, value is the health score. Badge color uses the palette: spirit blue for healthy, lantern for middling, danger green only for critical.

## Accessibility

- **WCAG AA contrast** for all text against its background. Measure every color combination before shipping. Every palette color used as text on void must pass; adjust lightness if one doesn't.
- **Reduced-motion mode**: when `prefers-reduced-motion: reduce` is set, all Framer Motion animations are disabled or replaced with instant cuts. The scene is still fully usable. Use the hydration-safe `useSafeReducedMotion()` hook (components/motion.ts) for Framer Motion, and the `prefers-reduced-motion` media query for CSS loops.
- **Sound**: off by default with a clearly labeled toggle that controls both effects and music. No auto-play under any circumstances. Nothing is conveyed by sound alone.
- **Focus management**: keyboard navigation must reach every interactive element. The detail panel must trap focus while open and return it to the triggering entity on close.
- **Semantic HTML**: use appropriate landmark elements (`main`, `nav`, `aside`, `section`) and ARIA roles where native semantics fall short. Every grave in the scene is a focusable button with an accessible name (type, ref, severity and epitaph) that opens the autopsy drawer.
