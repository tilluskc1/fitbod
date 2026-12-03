# #553 QA at c63bc0e (baseline main 84ad51c)

**Verdict: PASS at c63bc0e.** Light only (no dark theme in the app). Chromium + WebKit, 390×844 and 360×780. Own script: `qa-script.mjs`; raw numbers: `results.json`. Not pushed, nothing posted.

## Before (84ad51c) → after (c63bc0e), identical in all 4 browser/size combos
| # | Check | Before | After | Result |
|---|---|---|---|---|
| 1a | Name box (w×h) | 61.8×44 | 61.8×44 | ✅ ≥44×44 |
| 1b | Name box bottom vs goal top | 87 vs 84 (overlap 3px) | 84 vs 84 (overlap 0) | ✅ |
| 1c | Name box top y | 43 | 40 | grows upward as designed |
| 1d | Real mouse click goal top +1/+2/+3px opens Start over | no / no / no | no / no / no | ✅ (see note) |
| 1e | Real click name top+1px, bottom−1px, centre opens Start over | yes ×3 | yes ×3 | ✅ |
| 2 | Name text y / goal y / hero y / every `.today` child y | 47 (WK 47.4) / 84 / 184 (172 at 360) / 11 children listed in results.json | identical | ✅ no shift |
| 3 | Settings name box | 45×44 at y 194.3 (390), 186.6 (360) | identical | ✅ |
| 4 | Focus ring (outline 2px, offset 4px) top–bottom | 37–93 | 34–90 | ✅ with a cosmetic note, below |
| 5 | Sideways scroll / page errors / console errors | 0 / 0 | 0 / 0 | ✅ (Today and Settings) |

## Notes
- **1d is not a discriminating test.** On main the goal line already won the tap in the 3px overlap (hit-test and real clicks), so the old overlap was a geometry/audit issue rather than a mis-tap. The fix removes the overlap and doesn't change tap results.
- **Focus ring (cosmetic, not a fail):** the ring is 3px higher, so its top edge now cuts through the lower part of "Good morning," (`head-focus-*.png`). On main it also touched that text (`base-focus-*.png`), just less. Same in WebKit. Iris may want to look; I don't think it blocks.
- WebKit reaches the name button with Option+Tab only (Safari default). The ring itself is the same.

## Not verified
Dark mode (no theme), safe-area insets, real iOS Safari, touch taps on a device (mouse clicks only), 430px and tablet/desktop (not requested), done-day or in-progress Today states.

## Screenshots
`{base,head}-today-{chromium,webkit}-{390x844,360x780}.png`, `{base,head}-settings-*.png`, `{base,head}-focus-chromium-*.png`, `head-focus-webkit-*.png`.
