# Dark mode — directions (issue #484)

Owner: Arlo (Design Director). For: Fit. Stage: reference research + directions,
reviewed by Vera and Rex, before Krishna picks, before any code.

## Correction to the brief

The brief says "no color tokens — every color is hardcoded." Checked
`src/index.css:6-69`: that's wrong for the general case. The app already has a
full semantic token system (`--surface`, `--on-surface`, `--primary`,
`--outline`, `--danger`, `--sky`, plus legacy aliases), explicitly built so
"every screen reads these, not raw hex values" (comment, `index.css:8`). It's
`color-scheme: light` hardcoded at `index.css:75-77`, and no theme-switching
code exists anywhere (`prefers-color-scheme`, `data-theme`, a theme context,
`localStorage` theme key — none found, checked the whole `src/` tree). So the
real gap isn't "invent a token system," it's "add a dark value set for the
tokens that already exist, plus a switch." That changes the effort estimate
a lot — this is a contained job, not a rewrite.

**Revised scope — this was wrong in revision 1.** The three inline-SVG charts
below are real, but "~9 hardcoded values total" badly undercounted the rest.
Both reviewers independently counted the whole of `index.css` past the
`:root` block and found it's not ~9, it's **~240 literal colors** (154 hex +
83 rgba = 237, across 222 non-comment lines — my own recount matches this
exactly; a prior draft of this doc said "237 hex + 83 rgba," which was its
own arithmetic error, now fixed) — most are a token's
own value repeated as a raw hex rather than `var(--token)` (`#eef7f6` appears
21 times outside the token block, `#ffffff` 21 times, `#3d4847` 21 times,
`#56615f` 18 times). Overriding the `:root` tokens for dark mode does nothing
for any of those — they're not reading the token, so they don't move when
the token's dark value does. This makes the real job a **sweep of the whole
sheet**, not a 9-line patch — medium effort, not small. Plus:

- Three inline-SVG charts, hand-rolled (no charting library — checked
  `package.json`), literal hex, bypassing tokens entirely:
  - `src/screens/ProgressScreen.tsx:277-304` — gradient fill, axis line, line
    stroke, dot fills (6 literal hex values).
  - `src/screens/TodayScreen.tsx:623,638` — line stroke, axis stroke.
  - `src/screens/AdaptScreen.tsx:126` — a literal `rgba()` border.
- **Correction: BodyMap does *not* get dark mode for free.** It has its own
  local tokens, not inherited from `:root` — `--bm-earlier: #bdd6d1` and
  `--bm-recent: #8fb8b0` (`index.css:5241-5242`, used at `:5268-5269,5280`
  for "trained 2-3 days ago" / "trained today or yesterday" shading). Those
  need their own dark pair or they'd sit as light teal on a dark body.
- Two more literal-color spots outside `index.css` proper: status chips
  `.plan-chip--limited` (`#f2c14e`/`#2b1d00`) and `.plan-chip--none`
  (`#ff9a8c`/`#3a0b05`), plus `split.css` (6 literals) and `supersets.css`
  (1 literal).
- Two light-only spots outside any CSS file: `<meta name="theme-color"
  content="#e6f2f1">` (`index.html:6`) and `public/manifest.webmanifest`'s
  `background_color`/`theme_color` (both `#e6f2f1`) — the browser chrome and
  OS app-switcher card stay light-mint unless these update with the theme.
- `--btn`/`--focus` (`#121515`, a black pill and black focus ring) need a
  dark-mode pair too — black-on-near-black is invisible, not just low
  contrast.
- The glass tokens (`--glass-fill: rgba(255,255,255,.72)`, `--glass-shine`)
  and `--shadow-phone` need dark values too — a frosted-white sheet would sit
  on a dark screen exactly as wrong as the near-black pill did on a light one.

## What's being added

A dark value set for the token sheet (the real sweep above, not a 9-line
patch), switched by a `data-theme` attribute, a Settings control, and the
light-only spots above updated to match. No new components.

## Direction A — System-default, 3-state override (Recommended)

`data-theme` absent = follow `prefers-color-scheme` (the OS setting) via a
`@media (prefers-color-scheme: dark)` block re-declaring the same token names
with dark values; `data-theme="light"` / `data-theme="dark"` on `<html>`
force one, written by a Settings choice, read on load from `localStorage` so
it survives a refresh. Three states in Settings — **System / Light / Dark** —
not a two-state toggle.

This is the directly-researched answer, not a house style guess: Chrome's own
dark-mode guidance and NN/g's accessibility research both land on "default to
the system setting, and if there's a manual override, make it a real third
option, not a toggle that locks a user out of System once touched."
[developer.chrome.com](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/dark-mode-toggle),
[nngroup.com](https://nngroup.com/articles/dark-mode-users-issues) — a plain
two-state toggle is flagged by multiple sources as a dead end once picked.
[lea.verou.me](https://lea.verou.me/blog/2026/dark-mode-toggles/)

**Where it lives:** Settings already has the exact control pattern to extend
— `.unit-toggle` with `role="group"`/`aria-pressed`, used today for Units
(kg/lb, `Sheets.tsx:1296-1303`) and Pair exercises (On/Off,
`Sheets.tsx:1351-1359`). Same markup, three buttons instead of two:
`System / Light / Dark`, `aria-pressed` on whichever is active. Label goes
**above** the row, not beside it (Units/Pair exercises put the label beside
a 2-button row; a 3-button row plus an inline label risks crowding at 360px)
— one new CSS rule, not a new component. `Onboarding.tsx:125` reuses this
same `.unit-toggle` class for its own 2-button control; the 3-button version
needs its own class or a modifier so Onboarding's layout doesn't shift.

**Switching contract (so it doesn't flash or half-apply):**
- A small inline script in `index.html`, before the stylesheet loads, reads
  the saved choice (or `prefers-color-scheme` if unset) and sets `data-theme`
  on `<html>` before first paint — without it, the page flashes light then
  dark on every load.
- While "System" is active, a `matchMedia` listener follows a live OS change
  (e.g. the phone's auto-dark-at-sunset) without needing a reload.
- Setting `data-theme` updates `color-scheme` (`index.html`'s `light`/`dark`
  for native form controls) and the `theme-color` meta together, in one
  function. **Correction: the manifest is handled separately, and "read once
  at install" overstated it** — a browser can pick up a later
  `manifest.webmanifest` change, but *when* it re-reads it isn't something
  this app controls or can rely on firing in sync with a live in-app toggle.
  So `manifest.webmanifest`'s `theme_color`/`background_color` stay at one
  fixed neutral value that reads acceptably in either mode (not a
  light-only value) — decided once, not kept in sync with the live choice,
  because "in sync" isn't a guarantee available here.
  The actual live mechanism is two `<meta name="theme-color"
  media="(prefers-color-scheme: light|dark)">` tags for the System case,
  **plus an explicit precedence rule**: a browser picks the first *valid,
  matching* `theme-color` tag in document order, not "plain beats
  media-qualified" — so when a forced Light/Dark override is active, the
  switching function inserts a single plain (non-`media`) `theme-color` tag
  *before* the two media-qualified ones in the DOM, and removes it when the
  user picks System again, so the media-qualified pair takes over on its own.
- **Where the choice is stored:** a standalone `localStorage` key, not a new
  `Profile` field — `Profile` is the saved app-data shape (`types.ts`), and a
  display preference isn't data worth round-tripping through backup/restore.
  Adding it to `Profile` would be a stored-data-shape change needing sign-off;
  this direction avoids that question entirely by keeping it local-only.
  **Naming the key:** use `fitbod-clone-v1:theme`, inside the app's existing
  storage prefix. `eraseLocalData()` (`storage.ts:244`) already wipes every
  `fitbod-clone-v1:*` key for "Start over," so this makes the theme choice
  reset along with everything else on a full reset — the same behavior as
  every other local preference, not a special case to explain later.

**Scope — full extension, not partial, and medium-sized, not small.** The
real job is the ~240-literal sweep above (not ~9) plus the three charts, the
two BodyMap tokens, the two status chips, and the `index.html`/manifest
spots — all of it, not a subset. The alternative — leaving any of those
light while the rest of the app goes dark — reads as broken, not as a
deliberate choice. Full extension is the only version of this direction that
doesn't look half-finished; "small" was the wrong estimate in revision 1,
corrected here so whoever scopes the build isn't surprised.

**Color values:** Dark mode is a genuine remap, not an inversion — reuse the
lime `--primary` as the one accent (the research is consistent that a single
energetic accent, lime/electric blue, on a dark base is the native look for
training apps, not a light-mode compromise)
[superdesign.dev](https://superdesign.dev/library/volt-electric-lime-fitness-dashboard-a7544c) —
but `--on-primary` (currently near-black text on lime) stays as-is since lime
stays light regardless of mode; `--surface`/`--surface-container-*` need real
dark values (not just darkened versions of the mint hexes — a flat near-black
family, since the existing palette is "mint," not "dark navy," so darkening
mint reads muddy, not dark); `--btn`/`--focus` (currently near-black,
`#121515`) need a dark-mode pair of their own — black-on-near-black is
invisible, not just low-contrast; `--danger`/`--amber`/`--sky`, their
`-fill` variants, the two `--bm-*` tokens and the two status-chip colors all
need contrast re-checked against a dark surface, not assumed to carry over.
This is a token-value exercise for whoever builds it, not a layout decision
— doesn't change this direction's score, but it's real work, counted in the
scope above.

**Candidate dark values — so the builder isn't picking these cold.** Starting
point, to be contrast-checked (WCAG AA, 4.5:1 text / 3:1 large) against the
actual dark surface once built, not assumed correct from eyeballing:

| Token | Light (today) | Dark candidate | Paired with | Contrast (WCAG, computed) |
| --- | --- | --- | --- | --- |
| `--surface` | `#e6f2f1` | `#13181a` | `--on-surface` `#eef3f2` | **15.97:1** — flat near-black, not a darkened mint (darkened mint reads muddy) |
| `--surface-container-*` | lighter mint steps | `#1b2123` / `#232a2c` | `--on-surface` `#eef3f2` | **13.0–14.5:1** — same near-black family, stepped for card elevation |
| `--on-surface` | near-black text | `#eef3f2` | — (see `--surface` row) | off-white, not pure white (reduces glow/halation on a dark field) |
| `--primary` | `#d6f05c` (lime) | unchanged | `--on-primary` unchanged | lime stays light in both modes, so the pair doesn't need to change |
| `--on-primary` | near-black on lime | unchanged | — (see `--primary` row) | carries over as-is |
| `--outline` | light-mint line | `#30393b` | n/a (divider, not text) | a divider is meant to be low-contrast; it's checked against `--surface` (1.5:1-ish) by design, not against the 4.5:1 text bar |
| `--on-surface-muted` | `#3d4847` | `#aab7b3` | on `--surface-container` `#1b2123` | **7.87:1** — **correction from an earlier draft:** leaving the old value unchanged against the new dark card gives only 1.72:1 (fails AA badly); this lighter gray-green fixes it |
| `--on-surface-variant` | `#56615f` | same family as `--on-surface-muted`, one step lighter | on `--surface-container` | re-check once picked; don't reuse the light-mode hex unchanged (same failure mode as muted above) |
| `--outline-variant` | `#dde8e6` | `#2a3234` | n/a (hairline border) | divider-tier, not text-tier contrast |
| `--btn` / `--focus` | `#121515` | `#eef3f2` | `--on-btn` must flip too, to `#13181a` | **15.97:1 once both flip.** **Correction from an earlier draft:** flipping only `--btn` to light and leaving `--on-btn` at its current white gives **1.12:1** — invisible, the opposite of the fix. Both sides of the pair move. |
| `--danger` / `--amber` | light-mode saturation | same hues, raised lightness | re-pair with dark surface | lift lightness so they don't go muddy on dark, then contrast-check |
| `--sky` | `#a3d1e5` (already light) | **keep or darken, don't raise lightness** | — | **correction from an earlier draft:** `--sky` is already a light fill; "raise lightness" was backwards — the real risk on a dark surface is glare from an already-light fill, so check each usage and darken where it reads as a solid fill rather than a wash |
| `--danger-line` | `#f1c4bc` (light fill) | darken, same reasoning as `--sky` | — | same glare risk as `--sky` — it's a light fill today, not a dark one |
| `--bm-earlier` / `--bm-recent` | `#bdd6d1` / `#8fb8b0` | darker-but-distinct pair, same hue family | n/a | must stay visually distinct from each other and from the dark body |
| `.plan-chip--limited` / `--none` | `#f2c14e`/`#2b1d00`, `#ff9a8c`/`#3a0b05` | same hues, re-paired for dark text/bg | — | chips carry meaning (status), not just decoration — don't let them wash out |
| `--glass-fill` / `--glass-shine` | translucent white | translucent near-black/dark-gray | — | a white frost sheet over a dark screen reads as a lit rectangle, not glass |
| `--glass-fill-hover` | `rgba(255,255,255,.9)` | translucent dark, matching `--glass-fill`'s dark pair | — | same fix as `--glass-fill`, just the hover state |
| `--glass-edge` | `rgba(20,26,26,.08)` — already a dark, near-invisible edge | needs a light-tinted edge instead | — | this one inverts: a near-black 8% edge is invisible on a near-black surface; it needs to go light to stay visible, the opposite direction from `--glass-fill` |
| `--glass-lime-fill` / `--glass-lime-edge` | lime-tinted gradient / `#a3b83a` | likely unchanged or only slightly darker | — | lime-tinted glass over a dark card should still read fine since lime itself doesn't change; verify once built, don't assume |
| `--shadow-phone` | dark shadow on light page | lighter/looser shadow or a subtle border | — | a dark shadow barely shows against a dark page background |

Every ratio above except the dividers/fills is computed with the standard
WCAG relative-luminance formula, not eyeballed — the two "correction" rows
are exactly the two errors Vera caught in the prior draft (`--btn` flipped
alone, `--on-surface-muted` left unchanged), now fixed with the paired value
that actually passes. Values are still starting points for the builder to
re-verify once built, not final hex — naming them here, with their pairs and
ratios, so "define the palette" isn't left as an open question for Krishna's
pick.

## Direction B — Manual-only toggle (not recommended, kept for comparison)

Same full-scope token/chart fix, but skip system detection: just a two-state
Settings toggle (Light/Dark), defaulting to Light, never reading
`prefers-color-scheme`. Marginally less code (no media-query block, no
three-way state), but goes directly against the one consistent finding across
every source checked — don't make users who already set dark mode at the OS
level flip it again per app
[dev.to](https://dev.to/bishoy_bishai/implementing-dark-mode-css-variables-system-preference-and-persistence-2a43),
and a two-state toggle traps a user who wants "System" back once they've
touched it. [lea.verou.me](https://lea.verou.me/blog/2026/dark-mode-toggles/)
Only worth picking if Krishna specifically doesn't want the app auto-following
his phone's OS setting.

## Direction C — Chrome/background only (not recommended, kept for comparison)

Flip the surface/text tokens, leave the three chart files, BodyMap's local
tokens and the status chips as-is. Lower effort on paper, but the ~240-literal
sweep is most of the job either way (skipping the charts/BodyMap/chips saves
maybe a dozen of those ~240 lines, not most of the work), and it ships a
visibly broken result: a light chart card and a light body-map floating in
an otherwise-dark screen. No research source supports partial dark mode as a
deliberate pattern — it reads as a bug, not a
direction. Kept only to show the full-extension cost isn't being padded.

## Reference research (composition only)

- Chrome's dark-mode guidance: default to system, manual override as a
  secondary, separate control.
  [developer.chrome.com](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/dark-mode-toggle)
- NN/g: don't force either mode for users with visual impairments; respect
  the system-wide choice. [nngroup.com](https://nngroup.com/articles/dark-mode-users-issues)
- Lea Verou on why two-state toggles trap users; Chrome's own model uses
  System/Light/Dark for the same reason.
  [lea.verou.me](https://lea.verou.me/blog/2026/dark-mode-toggles/)
- Training-app dark-mode palettes consistently pair a near-black base with
  one energetic accent (lime, electric blue) — composition/approach only, no
  assets or copy taken.
  [superdesign.dev](https://superdesign.dev/library/volt-electric-lime-fitness-dashboard-a7544c)

## Next

To Vera and Rex for a score against the 8.5 bar before this goes to Fit for
Krishna's pick.
