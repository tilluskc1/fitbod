# #484 Dark mode: final tokens and contrast

Owner: Iris. Direction A (System / Light / Dark), approved by Krishna 2026-12-02. Candidate values from `directions.md` were re-checked; changes from the candidate table: `--on-surface-muted` `#aab7b3` to `#b4c0bd` (6.7:1 on the highest step), `--on-surface-variant` fixed at `#9daca8`, `--accent-text` and `--bm-*` chosen, `--sky` deepened.

Ratios use the WCAG 2.x relative-luminance formula, computed by `tools/contrast.mjs` (re-run it to reproduce). Bar: 4.5:1 text, 3:1 UI and large text. Every row passes.

## 1. Token table

| `:root` token | Light (today) | **Dark (final)** | Note |
|---|---|---|---|
| `--surface` | `#e6f2f1` | **`#13181a`** | Flat near-black; a darkened mint reads muddy. Page background |
| `--surface-container-lowest` | `#ffffff` | **`#0f1416`** | Light's "lowest" is the brightest step; in dark it is the deepest well |
| `--surface-container-low` | `#f6fbfa` | **`#1a2123`** | |
| `--surface-container` | `#ffffff` | **`#1f2628`** | Cards |
| `--surface-container-high` | `#eef7f6` | **`#262d2f`** | Inputs, raised chips |
| `--surface-container-highest` | `#dde8e6` | **`#2c3537`** | Wells, body-map body, toggle tracks |
| `--on-surface` | `#141a1a` | **`#eef3f2`** | Off-white, not `#fff` (less halation) |
| `--on-surface-muted` | `#3d4847` | **`#b4c0bd`** | Left unchanged it would be 1.7:1 on a dark card |
| `--on-surface-variant` | `#56615f` | **`#9daca8`** | |
| `--outline` | `#8a9896` | **`#6f7f7b`** | Control borders, 3.66:1 on card |
| `--outline-variant` | `#dde8e6` | **`#2a3234`** | Hairline dividers (not text tier) |
| `--primary` | `#d6f05c` | `#d6f05c` (unchanged) | Lime is a fill in both modes |
| `--tick-done` | `#c5dd3c` | `#c5dd3c` (unchanged) | |
| `--on-primary` | `#1c2406` | `#1c2406` (unchanged) | Dark text on lime, 12.6:1 |
| `--accent-text` | `#4f5d0c` | **`#c9dc8a`** | Pale lime tint for text (eyebrows, links, "Finish"). Never `#d6f05c` itself |
| `--accent-edge` | `#a3b83a` | `#a3b83a` (unchanged) | 6.94:1 on card |
| `--btn` | `#121515` | **`#eef3f2`** | Primary pill flips to light |
| `--on-btn` | `#ffffff` | **`#13181a`** | Must flip with `--btn` (alone: 1.1:1) |
| `--focus` | `#121515` | **`#eef3f2`** | Ring flips to light, 13.72:1 on card |
| `--sky` | `#a3d1e5` | **`#86bad0`** | Slightly deeper to cut glare as a solid fill |
| `--on-sky` | `#0f2f3c` | **`#0b2430`** | |
| `--bg` | `var(--surface)` | follows `--surface` | Alias, no value of its own |
| `--bg-deep` | `#dfe9e8` | **`#0f1315`** | |
| `--bg-outer` | `#dfe6e5` | **`#0b0e0f`** | Desktop backdrop outside the phone frame |
| `--card` | `var(--surface-container)` | follows | Alias |
| `--card-2` | `var(--surface-container-low)` | follows | Alias |
| `--card-lift` | `var(--surface-container-high)` | follows | Alias |
| `--line` | `var(--outline-variant)` | follows | Alias |
| `--line-strong` | `#c9d6d4` | **`#3a4547`** | |
| `--text` / `--secondary` / `--muted` | aliases of on-surface, -muted, -variant | follow | Aliases |
| `--lime` | `var(--primary)` | follows | Alias |
| `--lime-bright` | `#e2f58a` | `#e2f58a` (unchanged) | Lime family, already light |
| `--lime-ink` | `var(--on-primary)` | follows | Alias |
| `--amber` | `#8a5300` | **`#f0b95a`** | Text/icon colour, 9.2:1 on card |
| `--danger` | `#a03224` | **`#ff9a8c`** | 8.0:1 on card |
| `--danger-line` | `#f1c4bc` | **`#6e2e26`** | Border colour; light fill would glare |
| `--danger-fill` | `#fbe9e5` | **`#3a1814`** | Tint behind danger text |
| `--amber-fill` | `#fdf1d8` | **`#33270e`** | Tint behind amber text |
| `--radius-card` | `26px` | `26px` (unchanged) | |
| `--shadow-phone` | `0 30px 80px -30px rgba(30,60,58,.35)` | **`0 30px 80px -30px rgba(0,0,0,.75), 0 0 0 1px rgba(238,243,242,.06)`** | Hairline ring so the frame still reads on a dark backdrop |
| `--glass-fill` | `rgba(255,255,255,.72)` | **`rgba(27,33,35,.72)`** | |
| `--glass-fill-hover` | `rgba(255,255,255,.9)` | **`rgba(35,42,44,.9)`** | |
| `--glass-edge` | `rgba(20,26,26,.08)` | **`rgba(238,243,242,.12)`** | Inverts: light edge on dark glass |
| `--glass-shine` | `inset 0 1px 0 rgba(255,255,255,.6)` | **`inset 0 1px 0 rgba(255,255,255,.07)`** | |
| `--glass-blur` | `blur(18px) saturate(150%)` | unchanged | |
| `--glass-lime-fill` | lime gradient .55 to .35 | **lime gradient .24 to .12** | Lime wash at the lower alpha stays under the text bar |
| `--glass-lime-edge` | `#a3b83a` | **`#8a9e2f`** | |
| `--glass-glow` | `none` | `none` (unchanged) | |
| `color-scheme` | `light` | **`dark`** | Native controls, scrollbars |

### Tokens that live outside `:root`

| Where | Light | **Dark (final)** |
|---|---|---|
| `.bm --bm-earlier` (trained 2 to 3 days ago) | `#bdd6d1` | **`#62867e`** (3.13:1 on body) |
| `.bm --bm-recent` (trained today or yesterday) | `#8fb8b0` | **`#c1eee2`** (3.17:1 on earlier). Dark legend reads **"Lighter = trained recently"** (light stays "Darker = …") |
| `.plan-chip--limited` bg / text | `#f2c14e` / `#2b1d00` | `#f2c14e` / `#2b1d00` (unchanged; already dark-on-light, 9.8:1) |
| `.plan-chip--none` bg / text | `#ff9a8c` / `#3a0b05` | `#ff9a8c` / `#3a0b05` (unchanged; 8.3:1) |
| Progress chart line (`ProgressScreen.tsx:293`) | `#5c9ab5` | **`#7fc3df`** |
| Chart axis (`ProgressScreen.tsx:284`) | `#dde8e6` | **`#3a4547`** (`--chart-axis`) |
| Today lift chart line (`TodayScreen.tsx:645`) | `#5c9ab5` | **`#7fc3df`** (`--chart-line`, 7.89:1 on card) |
| Today lift chart empty dashes (`TodayScreen.tsx:660`) | `#cfe6ee` | **`#3a4547`** (`--chart-empty`, decorative placeholder, exempt from contrast) |
| Today week ticks (`.t7-ticks i`, index.css ~5074) | `#e6eeec` | **`#3a4547`** (`--tick-empty`) |
| Today Today/Week pill on sky (`.t7-week__toggle`) | `rgba(255,255,255,.5)` / `#fff` | unchanged (`--sky-pill`, `--sky-pill-on`): the sky card stays light, so its pills must not flip |
| Dropdown chevrons (`.select`, index.css ~926) | `#3d4847` | **`#9daca8`** (`--chevron` = `--on-surface-variant`, 6.18:1 on raised card) |
| Unit toggle thumb glow (`.unit-toggle button.on`, ~3832) | current shadow | **`--shadow-selection: none`** (light keeps today's value) |
| Chart dots / latest dot (`:301`) | `#8fb7c7` / `#2f6f88` | **`#5d93ab`** / **`#bfe6f5`** |
| Chart area fill (`:278`) | `#c5f777` at .28 to 0 | `#d6f05c` at **.16** to 0 |
| `AdaptScreen.tsx:126` literal border | `rgba(…)` light | read `--outline-variant` |
| `<meta name="theme-color">` light | `#e6f2f1` | pair: light `#e6f2f1`, dark **`#13181a`** |
| `manifest.webmanifest` `theme_color` / `background_color` | `#e6f2f1` | **`#13181a`** for both. Fixed, not synced: a dark splash before a light app is a smaller miss than a white flash at night |
| Hero photo scrim, splash text | white on dark scrim | unchanged: white text on a photo stays white in both modes |

## 2. Computed contrast

| Pair | Foreground | Background | Dark ratio | Bar | Light ratio (today) | Pass |
|---|---|---|---|---|---|---|
| Body text on page | `--on-surface` #eef3f2 | `--surface` #13181a | **15.97:1** | 4.5:1 | 15.38:1 | PASS |
| Body text on card | `--on-surface` #eef3f2 | `--surface-container` #1f2628 | **13.72:1** | 4.5:1 | 17.61:1 | PASS |
| Body text on raised card | `--on-surface` #eef3f2 | `--surface-container-high` #262d2f | **12.50:1** | 4.5:1 | 16.16:1 | PASS |
| Body text on highest (body-map, wells) | `--on-surface` #eef3f2 | `--surface-container-highest` #2c3537 | **11.21:1** | 4.5:1 | 14.06:1 | PASS |
| Secondary text on page | `--on-surface-muted` #b4c0bd | `--surface` #13181a | **9.56:1** | 4.5:1 | 8.27:1 | PASS |
| Secondary text on card | `--on-surface-muted` #b4c0bd | `--surface-container` #1f2628 | **8.21:1** | 4.5:1 | 9.48:1 | PASS |
| Secondary text on highest | `--on-surface-muted` #b4c0bd | `--surface-container-highest` #2c3537 | **6.71:1** | 4.5:1 | 7.56:1 | PASS |
| Tertiary text on page | `--on-surface-variant` #9daca8 | `--surface` #13181a | **7.59:1** | 4.5:1 | 5.61:1 | PASS |
| Tertiary text on card | `--on-surface-variant` #9daca8 | `--surface-container` #1f2628 | **6.51:1** | 4.5:1 | 6.42:1 | PASS |
| Tertiary text on raised card | `--on-surface-variant` #9daca8 | `--surface-container-high` #262d2f | **5.94:1** | 4.5:1 | 5.89:1 | PASS |
| Tertiary text on highest | `--on-surface-variant` #9daca8 | `--surface-container-highest` #2c3537 | **5.32:1** | 4.5:1 | 5.12:1 | PASS |
| Accent text on page | `--accent-text` #c9dc8a | `--surface` #13181a | **12.01:1** | 4.5:1 | 6.32:1 | PASS |
| Accent text on card | `--accent-text` #c9dc8a | `--surface-container` #1f2628 | **10.31:1** | 4.5:1 | 7.23:1 | PASS |
| Accent text on raised card | `--accent-text` #c9dc8a | `--surface-container-high` #262d2f | **9.40:1** | 4.5:1 | 6.64:1 | PASS |
| Dark text on lime fill (primary button) | `--on-primary` #1c2406 | `--primary` #d6f05c | **12.63:1** | 4.5:1 | 12.63:1 | PASS |
| Dark text on tick-done fill | `--on-primary` #1c2406 | `--tick-done` #c5dd3c | **10.57:1** | 4.5:1 | — | PASS |
| Button text on --btn pill | `--on-btn` #13181a | `--btn` #eef3f2 | **15.97:1** | 4.5:1 | 18.36:1 | PASS |
| Sky chip text on sky fill | `--on-sky` #0b2430 | `--sky` #86bad0 | **7.60:1** | 4.5:1 | 8.58:1 | PASS |
| Amber text on amber fill | `--amber` #f0b95a | `--amber-fill` #33270e | **8.20:1** | 4.5:1 | 5.65:1 | PASS |
| Amber text on card | `--amber` #f0b95a | `--surface-container` #1f2628 | **8.63:1** | 4.5:1 | 6.33:1 | PASS |
| Danger text on danger fill | `--danger` #ff9a8c | `--danger-fill` #3a1814 | **7.76:1** | 4.5:1 | 6.01:1 | PASS |
| Danger text on card | `--danger` #ff9a8c | `--surface-container` #1f2628 | **7.50:1** | 4.5:1 | 7.06:1 | PASS |
| Danger text on page | `--danger` #ff9a8c | `--surface` #13181a | **8.74:1** | 4.5:1 | 6.16:1 | PASS |
| Limited chip text | `--chip-limited-fg` #2b1d00 | `--chip-limited-bg` #f2c14e | **9.79:1** | 4.5:1 | 9.79:1 | PASS |
| "None" chip text | `--chip-none-fg` #3a0b05 | `--chip-none-bg` #ff9a8c | **8.34:1** | 4.5:1 | 8.34:1 | PASS |
| Focus ring vs page (UI) | `--focus` #eef3f2 | `--surface` #13181a | **15.97:1** | 3:1 | 16.03:1 | PASS |
| Focus ring vs card (UI) | `--focus` #eef3f2 | `--surface-container` #1f2628 | **13.72:1** | 3:1 | 18.36:1 | PASS |
| Control outline vs card (UI) | `--outline` #6f7f7b | `--surface-container` #1f2628 | **3.66:1** | 3:1 | 2.99:1 | PASS |
| Control outline vs page (UI) | `--outline` #6f7f7b | `--surface` #13181a | **4.26:1** | 3:1 | 2.61:1 | PASS |
| Accent edge vs card (UI) | `--accent-edge` #a3b83a | `--surface-container` #1f2628 | **6.94:1** | 3:1 | — | PASS |
| Lime fill vs page (UI) | `--primary` #d6f05c | `--surface` #13181a | **14.04:1** | 3:1 | 1.11:1 | PASS |
| Lime fill vs card (UI) | `--primary` #d6f05c | `--surface-container` #1f2628 | **12.06:1** | 3:1 | 1.27:1 | PASS |
| Chart line vs card (UI) | `--chart-line` #7fc3df | `--surface-container` #1f2628 | **7.89:1** | 3:1 | 3.11:1 | PASS |
| Chart dot vs card (UI) | `--chart-dot` #5d93ab | `--surface-container` #1f2628 | **4.56:1** | 3:1 | 2.15:1 | PASS |
| Chart latest dot vs card (UI) | `--chart-dot-latest` #bfe6f5 | `--surface-container` #1f2628 | **11.60:1** | 3:1 | 5.60:1 | PASS |
| Body map: recent vs body (UI) | `--bm-recent` #c1eee2 | `--surface-container-highest` #2c3537 | **9.93:1** | 3:1 | 1.74:1 | PASS |
| Body map: earlier vs body (UI) | `--bm-earlier` #62867e | `--surface-container-highest` #2c3537 | **3.13:1** | 3:1 | 1.22:1 | PASS |
| Body map: recent vs earlier (UI) | `--bm-recent` #c1eee2 | `--bm-earlier` #62867e | **3.17:1** | 3:1 | 1.42:1 | PASS |
| Dropdown chevron vs input (UI) | `--chevron` #9daca8 | `--surface-container-high` #262d2f | **5.94:1** | 3:1 | — | PASS |
| Today chart line vs card (UI) | `--chart-line` #7fc3df | `--surface-container` #1f2628 | **7.89:1** | 3:1 | 3.11:1 | PASS |
| Body map: recent vs card | `--bm-recent` #c1eee2 | `--surface-container` #1f2628 | **12.15:1** | 3:1 | 2.18:1 | PASS |

"Light ratio" shows the same pair in today's light theme for comparison. Every body-map and chart mark now clears 3:1 (the relaxed 1.3:1 bar is gone). Result: 42 pairs, 0 fail.

## 3. Mockups (390×844, light and dark side by side)

Real app on a local dev server, no `src/` changes. Dark = the token set above plus a literal-colour remap of the three stylesheets, which is what the build PR's sweep does. The Appearance row on Settings is injected into the DOM (it does not exist yet).

- `today-light-vs-dark.png`, `today-chart-light-vs-dark.png`, `bodymap-light-vs-dark.png`, `logger-light-vs-dark.png`, `progress-light-vs-dark.png`, `settings-light-vs-dark.png`
- Single frames: `<screen>-light.png`, `<screen>-dark.png`
- Regenerate: `node tools/render.mjs && node tools/sidebyside.mjs`

## 4. Literal colours still in `src/` (outside `:root`)

Audit of `src/index.css` at 56db759: 323 literals (133 distinct) outside `:root`. The build PR's sweep must replace each with the token below. TSX has only the chart literals (already tokenised above) plus `AdaptScreen.tsx:126` `rgba(50,59,48,.6)`.

| Literal (uses) | Token | Dark |
|---|---|---|
| `#ffffff` / `#fff` (25) as surface | `--surface-container` | `#1f2628` |
| `#fff` as button text | `--on-btn` | `#13181a` |
| `#eef7f6` (21) | `--surface-container-high` | `#262d2f` |
| `#f6fbfa` (4) | `--surface-container-low` | `#1a2123` |
| `#3d4847` (21) text | `--on-surface-muted` | `#b4c0bd` |
| `#3d4847` select chevron | `--chevron` | `#9daca8` |
| `#56615f` (18) | `--on-surface-variant` | `#9daca8` |
| `#141a1a` (10) | `--on-surface` | `#eef3f2` |
| `#dde8e6` (11) | `--outline-variant` (hairline) or `--surface-container-highest` (fill) | `#2a3234` / `#2c3537` |
| `#e3eedc` (10) card borders | `--outline-variant` | `#2a3234` |
| `#e8f1ef` (5) photo placeholder | `--surface-container-highest` | `#2c3537` |
| `#d5e2d2` (2) slider track | `--surface-container-highest` | `#2c3537` |
| `#e6eeec` week ticks | `--tick-empty` | `#3a4547` |
| `rgba(20,26,26,.045)` (6) card hairline | `--outline-faint` (new) | `rgba(238,243,242,.08)` |
| `rgba(20,40,38,.1 / .125 / .15 / .225)` (9) borders | `--outline-faint` | `rgba(238,243,242,.08)` |
| `rgba(20,26,26,.4)` (2) backdrop | `--scrim` (new) | `rgba(0,0,0,.6)` |
| `rgba(20,40,40,.35)` (2) tab/dock shadow | `--shadow-float` (new) | `0 10px 30px -12px rgba(0,0,0,.6)` |
| `rgba(230,242,241,.96 / .82 / 0)` (9) sticky fades | `color-mix(in srgb, var(--surface) N%, transparent)` | follows `--surface` |
| `rgba(24,40,41,0 to .6)` (2) photo scrims | unchanged | white text on a photo stays white |
| `rgba(255,255,255,.5)` / `#fff` on sky (3) | `--sky-pill` / `--sky-pill-on` | unchanged |
| `rgba(214,240,92,*)` (5), `#c5dd3c` | `--primary` / `--tick-done` | unchanged |
| `#f2c14e` `#2b1d00` `#ff9a8c` `#3a0b05` (chips) | `--chip-*` | unchanged |
| `#a03224` (2) | `--danger` | `#ff9a8c` |
| `#c9dc8a` (2) | `--accent-text` | already the dark value |
| `rgba(50,59,48,.6)` `AdaptScreen.tsx:126` | `--outline-variant` | `#2a3234` |

Short hex like `#430`, `#380` in the audit are issue numbers in comments, not colours.

**Not verified:** the new tokens `--outline-faint`, `--scrim`, `--shadow-float` are decorative or non-text and have no ratio check; the body map was rendered only in the Switch sheet (the Plan-today sheet uses the same component); light mode is unchanged by every edit above.
