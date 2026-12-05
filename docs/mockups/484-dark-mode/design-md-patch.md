# DESIGN.md patch for #484 (dark mode)

Four edits. Do not apply until the build PR; values below are final (see `dark-tokens.md` for every contrast ratio).

## Edit 1: replace `DESIGN.md:191` (section 11, Don'ts)

Delete:

```
- No dark mode in this system (it was tried and rejected; the light mint is the identity).
```

Replace with:

```
- No dark palette of your own: dark mode is the token set in section 14, never a per-screen override or an inverted light screen.
```

## Edit 2: add as new section 14 (after "13. Before you ship a screen")

```markdown
## 14. Dark mode

Dark is a second value set for the same tokens, not a second design. The light mint stays the default identity; dark is what the app shows when the phone is set to dark or when the user chooses it. Layout, spacing, type, copy and components do not change.

### Control

- Settings, Profile card, under Units: a label **Appearance** above one three-button row **System / Light / Dark**. Same `.unit-toggle` pattern as Units and Pair exercises (`role="group"`, `aria-labelledby`, `aria-pressed` on the active button), with a three-button modifier so Onboarding's two-button toggle does not shift. Buttons share the width equally (`flex: 1`), min height 44 px.
- Default: **System**. System follows the phone's setting, including a live change at sunset, with no reload.
- Helper line under the row, 13 px, `--on-surface-variant`: "System follows your phone's setting."
- Light and Dark force one mode. Picking System again hands control back to the phone. It is a real third option, never a one-way toggle.
- The choice is a device preference stored under `fitbod-clone-v1:theme`. It is not part of the profile or the backup, and Start over resets it to System.
- Applied before first paint (no light flash); `theme-color` meta and `color-scheme` update together: light `#e6f2f1`, dark `#13181a`.

### Tokens

Every `:root` token has a dark value; aliases follow their source. Dark values apply under `@media (prefers-color-scheme: dark)` when no `data-theme` is set, and under `[data-theme="dark"]`.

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

#### Tokens that live outside `:root`

| Where | Light | **Dark (final)** |
|---|---|---|
| `.bm --bm-earlier` (trained 2 to 3 days ago) | `#bdd6d1` | **`#62867e`** |
| `.bm --bm-recent` (trained today or yesterday) | `#8fb8b0` | **`#c1eee2`** |
| `.plan-chip--limited` bg / text | `#f2c14e` / `#2b1d00` | `#f2c14e` / `#2b1d00` (unchanged; already dark-on-light, 9.8:1) |
| `.plan-chip--none` bg / text | `#ff9a8c` / `#3a0b05` | `#ff9a8c` / `#3a0b05` (unchanged; 8.3:1) |
| Progress chart line (`ProgressScreen.tsx:293`) | `#5c9ab5` | **`#7fc3df`** |
| Chart axis (`:284`) | `#dde8e6` | **`#3a4547`** (`--chart-axis`) |
| Today lift chart line (`TodayScreen.tsx:645`) | `#5c9ab5` | **`#7fc3df`** (`--chart-line`) |
| Today lift chart empty dashes (`TodayScreen.tsx:660`) | `#cfe6ee` | **`#3a4547`** (`--chart-empty`) |
| Week ticks, empty (`.t7-ticks i`) | `#e6eeec` | **`#3a4547`** (`--tick-empty`) |
| Dropdown chevrons (`.select`) | `#3d4847` | **`#9daca8`** (`--chevron`) |
| `.unit-toggle button.on` glow (~3832) | current shadow | **`--shadow-selection: none`** (light keeps today's value) |
| Chart dots / latest dot (`:301`) | `#8fb7c7` / `#2f6f88` | **`#5d93ab`** / **`#bfe6f5`** |
| Chart area fill (`:278`) | `#c5f777` at .28 to 0 | `#d6f05c` at **.16** to 0 |
| `AdaptScreen.tsx:126` literal border | `rgba(…)` light | read `--outline-variant` |
| `<meta name="theme-color">` light | `#e6f2f1` | pair: light `#e6f2f1`, dark **`#13181a`** |
| `manifest.webmanifest` `theme_color` / `background_color` | `#e6f2f1` | **`#13181a`** for both. Fixed, not synced: a dark splash before a light app is a smaller miss than a white flash at night |
| Hero photo scrim, splash text | white on dark scrim | unchanged: white text on a photo stays white in both modes |

#### Sweep rules

- Literals `#ffffff` used as a surface become `--surface-container`; `color: #fff` on a photo scrim stays white; `color: #fff` on a button reads `--on-btn`.
- ~240 literals in `index.css`, plus `split.css` and `supersets.css`, move to tokens. Overriding `:root` alone moves none of them.

### Rules

1. **Lime stays a fill.** `--primary` is `#d6f05c` in both modes, always with `--on-primary` dark text on it (12.6:1). Lime never becomes text, icon or outline on a dark surface either. Text that was olive (`--accent-text`) becomes the pale tint `#c9dc8a`.
2. **The focus ring flips to light.** `--focus` is `#eef3f2` in dark (13.72:1 on cards). Black on near-black is invisible.
3. **Primary pill flips.** `--btn` becomes off-white with `--on-btn` near-black text. Both move together; moving one alone gives 1.1:1.
4. **Elevation reads by lightness.** Page `--surface`, cards `--surface-container`, raised and inputs `--surface-container-high`, wells `--surface-container-highest`. No drop shadows on cards, as in light.
5. **Text pairs hold 4.5:1, UI and large text 3:1,** checked against the dark surface the text actually sits on, not carried over from light.
6. **White on a photo scrim stays white** (Today hero, splash). It is not a theme colour.
7. **Body-map legend flips with the theme.** Dark shades run lighter = more recent (`--bm-recent` `#c1eee2`, `--bm-earlier` `#62867e`, both 3:1 or better against their neighbour). Legend copy: light "Darker = trained recently", dark "Lighter = trained recently" (`BodyMap.tsx:73`, read from the theme, not hard-coded).
8. **Selection glow is a token.** `.unit-toggle button.on` (index.css ~3832) uses `--shadow-selection`: light keeps today's value, dark is `none` (a lime glow on near-black reads as a smear).
9. **Chart tokens:** `--chart-line` `#7fc3df`, `--chart-empty` `#3a4547`, `--chart-axis` `#3a4547`, `--tick-empty` `#3a4547`, `--chevron` `#9daca8`. Remaining literals and their tokens: `dark-tokens.md` section 4.
7. **Charts, body map and status chips use their own dark values** (table above); nothing in the app keeps a light-only literal. No raw hex in components: read the tokens.
8. **Both modes are checked** at 360/390/430 px, tablet and desktop, and every UI story screenshots light and dark.
```

## Edit 3: DESIGN.md section 12 (drop-in token block)

Add a second block below the light `:root` block, with the dark column of the table above, under `:root[data-theme='dark']` and a matching `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { ... } }`.

## Edit 4: two one-line follow-ups

- Section 9, focus ring (line 172): append "In dark mode the ring is `--focus` (`#eef3f2`); the inner ring is `--surface`."
- Section 13 checklist: append "7. Screenshot light and dark."
