# DESIGN.md: Light Mint system

A phone-first design system for focused, single-purpose apps: one screen tells you what to do next, and every number on it is real. Built for Home Strength (this repo) and written to be lifted into another project as-is.

Source of truth in this repo: the `:root` block in `src/index.css`. Approved reference: the Today v7 mockup (https://claude.ai/artifact/22N6X72VCQw3tAEua8sUJ1). Measured values below come from the shipped CSS, not from the mockup.

---

## 1. Principles

1. **One next action per screen.** Each screen has one black primary button. Everything else is a pill, a row or a link.
2. **Calm surface, loud signal.** The page is pale mint and the cards are white. Lime appears only where something is live or ready: the Start button, today's state chip, logged-set ticks. If lime is everywhere it stops meaning anything.
3. **Large thin numbers.** Key figures are big and light (weight 200 to 300). The number carries the screen; the label under it is small and muted.
4. **Honest content beats decoration.** Never show a number the app did not compute or the user did not log. If something is not possible, say so in the state chip and offer the fix, rather than hiding the gap.
5. **Photo for mood, never for data.** One photo hero per screen at most. Today, Plan and other mood screens put it under a dark gradient so white text passes contrast. The workout screen uses the **exercise photo hero** (section 6): no gradient, no text on the photo.

---

## 2. Colour

### Core tokens

| Token | Hex | Use |
|---|---|---|
| `--surface` | `#e6f2f1` | Page background (mint) |
| `--card` | `#ffffff` | Cards, sheets' rows, nav pill |
| `--surface-container-low` | `#f6fbfa` | Sheet background |
| `--surface-container-high` | `#eef7f6` | Icon wells, secondary buttons, tinted cards |
| `--surface-container-highest` | `#dde8e6` | Hairlines, dividers |
| `--on-surface` | `#141a1a` | Body text |
| `--on-surface-muted` | `#3d4847` | Secondary text |
| `--on-surface-variant` (`--muted`) | `#56615f` | Labels, captions, inactive tabs |
| `--outline` | `#8a9896` | Decorative strokes only, never text |
| `--primary` (lime) | `#d6f05c` | Live and ready fills: Start button, Ready chip |
| `--on-primary` | `#1c2406` | Text and icons on lime |
| `--accent-text` | `#4f5d0c` | Accent text on white or mint (lime itself is unreadable there) |
| `--accent-edge` | `#a3b83a` | Decorative lime borders |
| `--btn` | `#121515` | Primary buttons, dark chips |
| `--on-btn` | `#ffffff` | Text on `--btn` |
| `--sky` | `#a3d1e5` | The one blue card (week / streak) |
| `--on-sky` | `#0f2f3c` | Text on sky (navy, not white) |
| `--amber` | `#8a5300` | Warning text |
| `--danger` | `#a03224` | Destructive text and links |

### State colours (a chip on the hero)

| State | Fill | Text | Meaning |
|---|---|---|---|
| Ready | `#d6f05c` | `#1c2406` | Everything the plan needs is available |
| Limited | `#f2c14e` | `#2b1d00` | Runs, but some of the plan is missing |
| Not enough | `#ff9a8c` | `#3a0b05` | Cannot run as planned; offer the fix |

### Measured contrast (WCAG)

| Pair | Ratio | Verdict |
|---|---|---|
| Text on mint | 15.4 : 1 | AAA |
| Muted on white / on mint | 6.4 / 5.6 : 1 | AA |
| Accent text on white | 7.2 : 1 | AAA |
| Text on lime | 12.6 : 1 | AAA |
| White on black button | 18.4 : 1 | AAA |
| Navy on sky | 8.6 : 1 | AAA |
| Limited chip / Not-enough chip | 9.8 / 8.3 : 1 | AAA |
| Danger / amber on white | 7.1 / 6.3 : 1 | AA |
| **Lime as a line on white** | **1.3 : 1** | **Fails. Never use lime for text, icons on white, borders that matter, or focus rings** |
| `--accent-edge` on white | 2.2 : 1 | Decoration only |

Rule: lime is a **fill** with dark text on it. It is never a foreground colour on a light background.

---

## 3. Typography

- **Family:** Outfit variable (200 to 700), self-hosted woff2 with `font-display: swap`. Fallback: `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif`.
- **Base:** 16px, line-height 1.45, antialiased.
- **Headings:** weight 500, line-height 1.12, letter-spacing -0.035em.

| Role | Size | Weight | Tracking | Notes |
|---|---|---|---|---|
| Hero title | 28px | 400 | -0.02em | max 12ch, `text-wrap: balance`, white on photo |
| Greeting name | 28px | 700 | -0.035em | "Alex." with the full stop; "Good morning," above in 15px |
| Card title | 18px | 500 | -0.01em | |
| Big numeral (card) | 38px | 200 | -0.03em | line-height 1, unit in 14px/300 muted |
| Hero numeral (chart card) | 52px | 300 | -0.04em | line-height 0.9 |
| Stat value | 18px | 400 | 0 | label 12px muted under it |
| Body | 15 to 16px | 400 | 0 | |
| Pill / button label | 15 to 16px | 500 to 700 | 0 | primary 700, pills 500 |
| Eyebrow / caption | 12 to 13px | 400 to 500 | 0 | muted |
| Table header | 11px | 500 | uppercase | the only place 11px is allowed |

Use tabular numerals (`font-variant-numeric: tabular-nums`) anywhere numbers update live: timers, set tables, counters.

---

## 4. Shape, space and elevation

- **Radius:** cards and hero 26px (`--radius-card`); sheets 26px top corners; pills and buttons 999px; icon wells 50%; small blocks 5px (16px squares) and 12px (40px squares).
- **Screen padding:** 17px sides, 10px top, 26px bottom. Keep at least 16px at 360 wide.
- **Card padding:** 18px. Hero padding: 20px. Gap between cards: 12px.
- **Touch targets:** 44px minimum height for every pill, row and icon button. Primary buttons 52px.
- **Elevation:** almost none. Cards are flat white on mint; separation comes from colour, not shadow. Two exceptions:
  - Nav pill: `0 10px 30px -12px rgba(20, 40, 40, 0.35)`.
  - Centre action: a 6px ring in the page colour (`box-shadow: 0 0 0 6px var(--surface)`) so it reads as cut out of the nav.
- **Sheet backdrop:** `rgba(20, 26, 26, 0.4)`.

---

## 5. Layout

- **Phone first.** Design at 390×844 and verify at 360×780. Nothing may scroll sideways at 360. On desktop the app sits in a centred 390px phone frame with a soft shadow (`0 30px 80px -30px rgba(30, 60, 58, 0.35)`).
- **Today screen order (top to bottom):** greeting and avatar → controls row (pills) → photo hero with state chip → main content card → coach card → blue week card → stats card → chart card. The sticky bottom area holds the one primary CTA above the nav.
- **Floating nav:** a white pill 72px tall, radius 36px, 16px from the screen edges, 14px above the safe area. Grid `1fr 1fr 92px 1fr 1fr`: two tabs, the centre action, two tabs. Tabs are icon over 12px label; the active tab is ink at weight 600, the others are muted.
- **Centre action:** a 72px lime circle raised 24px above the pill, with a play icon. During a session it becomes Resume and shows a progress ring of logged sets.

---

## 6. Components

**Primary button.** Black pill, full width, 52px, white 16px/700 label, optional trailing arrow icon. One per screen.

**Secondary button.** Pill, 52px, `#eef7f6` fill, 1px `#dde8e6` border, ink 15px/500.

**Text link / destructive link.** No fill. Destructive uses `--danger`, centred, below the buttons.

**Control pill (filter / menu).** White pill, 44px, 0 14px padding, 15px/500 label, leading 16px icon in muted, trailing chevron when it opens a menu. A row of them stays on one line: below 400px wide drop the leading icons and keep the chevrons; let the longest label truncate last. Disabled pills drop to 55% opacity.

**Card.** White, 26px radius, 18px padding, no shadow. Header row: a 38px round icon well (`#eef7f6`) + 18px title on the left; a light 18px number or a 14px muted note on the right.

**Photo hero.** 220px min height, 26px radius. Photo `object-fit: cover`, subject placed right (`object-position: 72% center`). Overlay: a left-to-right dark gradient (0.8 → 0.5 → 0.06) plus a bottom-up one (0.6 → 0) in `rgb(24, 40, 41)`. Content in white: eyebrow 13px, title 28px/400, meta 14px, then the state chip.

**Exercise photo hero (workout logger).** Full width (edge to edge, 390 px at the reference size), aspect ratio 3:2 (390 × 260), bottom corners 26px (`--radius-card`), top corners square to the screen edge. `object-fit: cover`, `object-position: 50% 30%` so the lifter stays in frame. **No dark overlay or gradient** and no text on the photo. The only things on it are two controls, Back and Finish, each a 44px pill filled `--surface-container` with a 1px `--outline-variant` border (they carry their own contrast). No page dots, no pager: switching exercise is the "Exercise N of M" tap-to-jump control under the title (44px tall, opens a list sheet). Alt text names the exercise and the movement. **No photo:** same 3:2 box filled `--surface-container-high`, a 64px barbell icon on `--surface-container-highest`, and the muscle line ("Quads · Glutes · Barbell") in `--on-surface-variant`; never an empty grey box. Loading: the same box in `--surface-container-high` with no spinner; the photo fades in over 150 ms (instant with reduced motion).

**State chip.** Pill 34px tall, 14px/600, leading icon, coloured by state (section 2).

**Dark chip.** `--btn` fill, white 12px/500, 5px 12px padding. For tags such as "Adjusted for today".

**Blue card (#518).** The single `--sky` card per screen, navy text: "This week" label, a streak chip, a 92px ring of kept vs planned days, a headline and line of copy, a Mon–Sun row of 32px day markers that differ by shape (filled check done, outlined planned, dashed missed, tinted rest; today underlined), and a "Planned:" line. A white "Recent weeks" card follows (first week: "How it works"). Today's sets live in the Session card.

**Progress ticks.** A row of equal bars 36px tall, 3px gap, radius 3px: empty `#e6eeec`, done `#c5dd3c`. One bar per planned unit.

**Bottom sheet.** `#f6fbfa`, 26px top radius, 1px top border, 10px 22px padding plus safe area, max 88% height, a 46px drag handle. A title + optional subtitle on the left and a round close button on the right. Focus starts on close, Tab and Shift+Tab wrap inside, everything behind is inert, Escape closes, and focus returns to the control that opened it.

**Option row (inside sheets).** Grid `44px 1fr 22px`, 60px min height, divider between rows. Left: a 44px badge (value or icon). Middle: label + one-line consequence ("≈32 min · 14 sets"). Right: check for the current choice. Rows that cannot work stay visible, greyed, with the reason.

**Set table (logger).** Columns: Set / Previous / Load / Reps / Log. Header 11px uppercase muted. Log is a 44px round check button; when done it fills lime and the row tints lime at 20%. Inputs are tappable cells, never tiny steppers.

**Quick-action pills.** Under an item header: How-to, History, Replace as 44px white pills with a 16px muted icon, 14px/500 label.

**Body map (#302, #366).** Front and back figure of an athletic adult male above the body-part chips: flat-shaded vector, no panel lines or mannequin joints. Body and muscles `--surface-container-highest` with an `--outline` edge; a selected muscle `--primary` with an `--on-primary` hairline; trained recently a deeper teal-grey of the body (`#bdd6d1` two to three days ago, `#8fb8b0` today or yesterday, set on `.bm`), with the legend. At most 220px tall at 390 wide and 200px at 360.

**Empty state.** Dashed 1px border card, centred muted text that says what is missing and the one action that fixes it.

---

## 7. Icons

Material Symbols Outlined, subset to the ligatures you use (keeps the font small). 16px in pills, 18 to 20px in rows, 22px in the nav. Icons are always muted grey or ink, never lime on light backgrounds. Every icon-only button carries an `aria-label`.

---

## 8. Motion

- Sheets rise over 220ms (`cubic-bezier(0.22, 0.61, 0.36, 1)`); the backdrop fades over 160ms.
- The centre action scales on press (`transform 0.15s ease`).
- Progress bars animate width over 400ms.
- `prefers-reduced-motion: reduce` turns off sheet and backdrop animation and the press transition.
- No looping animation, no parallax, no confetti.

---

## 9. Accessibility checklist

- Text contrast at least 4.5:1, large numerals at least 3:1 (all core pairs above pass).
- **Focus ring:** 2px solid `--btn` (`#121515`) with a 3px offset, plus a 2px white inner ring on dark or lime fills. Do not use lime: it measures 1.3:1 on white. In dark mode the ring is `--focus` (`#eef3f2`); the inner ring is `--surface`.
- 44px minimum targets; 8px minimum between adjacent targets.
- Modal sheets trap focus, make the page behind `inert`, close on Escape and return focus to the opener.
- Live numbers (timers, set counts) are announced politely, not on every tick.
- Every chart has a text equivalent ("5 of 21 sets logged"), and a chart with no data says so instead of drawing a fake line.

---

## 10. Voice

- Short, plain, factual. "Push · 45 min · 14 sets", not "Let's crush it!".
- Every limit gets a reason and a fix: "Limited · no calf work. Add Machine".
- Never claim what was not measured: no estimated calories, no invented personal records, no "saved" before the save is confirmed.
- Numbers keep their units next to them: "25 lb each", "≈32 min", "90 s".

---

## 11. Don'ts

- No dark palette of your own: dark mode is the token set in section 14, never a per-screen override or an inverted light screen.
- No gradients on buttons, no glows, no drop shadows on cards.
- No gradient or text over the exercise photo hero. No page dots on it.
- No lime text, lime icons or lime outlines on white or mint.
- No second primary button on a screen.
- No search bar or upsell banner on the home screen.
- No layout that needs a sideways scroll at 360 wide.
- No raw hex values in components: read the tokens.

---

## 12. Drop-in token block

```css
@font-face {
  font-family: 'Outfit';
  font-style: normal;
  font-weight: 200 700;
  font-display: swap;
  src: url('/fonts/outfit-latin-var.woff2') format('woff2');
}

:root {
  color-scheme: light;
  /* Surfaces */
  --surface: #e6f2f1;
  --card: #ffffff;
  --surface-container-low: #f6fbfa;
  --surface-container-high: #eef7f6;
  --surface-container-highest: #dde8e6;
  /* Text */
  --on-surface: #141a1a;
  --on-surface-muted: #3d4847;
  --muted: #56615f;
  --outline: #8a9896;
  /* Accent */
  --primary: #d6f05c;
  --on-primary: #1c2406;
  --accent-text: #4f5d0c;
  --accent-edge: #a3b83a;
  /* Actions */
  --btn: #121515;
  --on-btn: #ffffff;
  /* Feature card */
  --sky: #a3d1e5;
  --on-sky: #0f2f3c;
  /* Status */
  --state-ready: #d6f05c;      --on-state-ready: #1c2406;
  --state-limited: #f2c14e;    --on-state-limited: #2b1d00;
  --state-none: #ff9a8c;       --on-state-none: #3a0b05;
  --amber: #8a5300;
  --danger: #a03224;
  /* Shape */
  --radius-card: 26px;
  --radius-pill: 999px;
  --tap: 44px;
  --tap-primary: 52px;
  /* Elevation */
  --shadow-nav: 0 10px 30px -12px rgba(20, 40, 40, 0.35);
  --scrim: rgba(20, 26, 26, 0.4);
}

body {
  margin: 0;
  background: var(--surface);
  color: var(--on-surface);
  font: 400 16px/1.45 'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
}

h1, h2, h3, h4 { font-weight: 500; line-height: 1.12; letter-spacing: -0.035em; margin: 0; }

:focus-visible { outline: 2px solid var(--btn); outline-offset: 3px; }

.btn-primary {
  min-height: var(--tap-primary); width: 100%;
  border: 0; border-radius: var(--radius-pill);
  background: var(--btn); color: var(--on-btn);
  font-weight: 700; font-size: 16px;
}

.pill {
  min-height: var(--tap); padding: 0 14px;
  border: 0; border-radius: var(--radius-pill);
  background: var(--card); color: var(--on-surface);
  font-weight: 500; font-size: 15px; white-space: nowrap;
}

.card { background: var(--card); border-radius: var(--radius-card); padding: 18px; }
```

### Dark token block (#484)

Below the light `:root` block. The same values sit under `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { … } }` and `:root[data-theme='dark'] { … }`; `src/index.css` is the source of truth.

```css
:root[data-theme='dark'] {
  color-scheme: dark;
  --surface: #13181a;
  --surface-container-lowest: #0f1416;
  --surface-container-low: #1a2123;
  --surface-container: #1f2628;
  --surface-container-high: #262d2f;
  --surface-container-highest: #2c3537;
  --on-surface: #eef3f2;
  --on-surface-muted: #b4c0bd;
  --on-surface-variant: #9daca8;
  --outline: #6f7f7b;
  --outline-variant: #2a3234;
  --accent-text: #c9dc8a;
  --btn: #eef3f2;
  --on-btn: #13181a;
  --focus: #eef3f2;
  --sky: #86bad0;
  --on-sky: #0b2430;
  --bg-deep: #0f1315;
  --bg-outer: #0b0e0f;
  --line-strong: #3a4547;
  --amber: #f0b95a;
  --danger: #ff9a8c;
  --danger-line: #6e2e26;
  --danger-fill: #3a1814;
  --amber-fill: #33270e;
  --shadow-phone: 0 30px 80px -30px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(238, 243, 242, 0.06);
  --glass-fill: rgba(27, 33, 35, 0.72);
  --glass-fill-hover: rgba(35, 42, 44, 0.9);
  --glass-edge: rgba(238, 243, 242, 0.12);
  --glass-shine: inset 0 1px 0 rgba(255, 255, 255, 0.07);
  --glass-lime-fill: linear-gradient(180deg, rgba(214, 240, 92, 0.24), rgba(214, 240, 92, 0.12));
  --glass-lime-edge: #8a9e2f;
  --chart-line: #7fc3df;
  --chart-axis: #3a4547;
  --chart-dot: #5d93ab;
  --chart-dot-latest: #bfe6f5;
  --chart-fill: #7fc3df;
  --chart-fill-opacity: 0.12;
  --chart-empty: #3a4547;
  --tick-empty: #3a4547;
  --chevron: #9daca8;
  --ink-rgb: 238 243 242;
  --ink-tint-rgb: 238 243 242;
  --scrim: rgb(0 0 0 / 0.6);
  --shadow-ink: rgba(0, 0, 0, 0.6);
  --shadow-selection: none;
  --pill-fill: #2a3318;
  --on-accent: #13181a;
  --success: #7fd1a8;
  --bm-earlier: #62867e;
  --bm-recent: #c1eee2;
  --bm-darker-display: none;
  --bm-lighter-display: inline;
}
```

---

## 13. Before you ship a screen

1. One primary button, black.
2. Lime only as a fill with dark text.
3. Checked at 390×844 and 360×780: no sideways scroll, nothing wraps or clips that should not.
4. Every target 44px or more; focus visible with the dark ring.
5. Every number traceable to data or user input; every limit has a reason and a fix.
6. Screenshot light and dark.

---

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
| Progress chart area fill (`:278`) | `#c5f777` at .28 to 0 | `--chart-fill` `#d6f05c` at **.16** (`--chart-fill-opacity`) to 0, as in the approved render |
| `AdaptScreen.tsx:126` literal border | `rgba(…)` light | read `--outline-variant` |
| `<meta name="theme-color">` light | `#e6f2f1` | pair: light `#e6f2f1`, dark **`#13181a`** |
| `manifest.webmanifest` `theme_color` / `background_color` | `#e6f2f1` | **`#13181a`** for both. Fixed, not synced: a dark splash before a light app is a smaller miss than a white flash at night |
| Hero photo scrim, splash text | white on dark scrim | unchanged: white text on a photo stays white in both modes |

#### Sweep rules

- Literals `#ffffff` used as a surface become `--surface-container`; `color: #fff` on a photo scrim stays white; `color: #fff` on a button reads `--on-btn`.
- Faint ink borders and shadows (`rgba(20,26,26,a)`, `rgba(20,40,38,a)`) read `rgb(var(--ink-rgb) / a)` and `rgb(var(--ink-tint-rgb) / a)`; `--ink-rgb` is `20 26 26` light and `238 243 242` dark, `--ink-tint-rgb` is `20 40 38` light and `238 243 242` dark. This replaces the earlier `--outline-faint` idea and keeps light pixel-identical. Surface fades use `color-mix(in srgb, var(--surface) N%, transparent)`.
- Other tokens added with the sweep: `--scrim`, `--shadow-ink`, `--shadow-float`, `--shadow-selection`, `--pill-fill`, `--sky-pill`, `--on-accent`, `--success` (`#1f6b4f` light, `#7fd1a8` dark, 8.48:1 on card), `--chip-limited-*`, `--chip-none-*`.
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
9. **Charts, body map and status chips use their own dark values** (table above); nothing in the app keeps a light-only literal. No raw hex in components: read the tokens.
10. **Both modes are checked** at 360/390/430 px, tablet and desktop, and every UI story screenshots light and dark.

### Contrast exemptions

The empty-chart dashes on Today (`--chart-empty`, about 1.4:1 to 1.6:1) are decoration that marks "no data yet", not information. They are exempt from the 3:1 non-text bar. Every other chart mark (line, dots, axis labels) is checked in `docs/mockups/484-dark-mode/dark-tokens.md`.

