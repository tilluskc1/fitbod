# QA #514 (S7 tap targets 44 px): PASS at ae76a42

Reviewed: PR #540, branch work/514-tap-targets, SHA ae76a42 (rebased on main 9637c19, `git merge-base --is-ancestor` confirmed; diff vs 9637c19 is CSS + one e2e script + package.json).
Method: my own Playwright script (`qa-script.mjs`), not Finn's e2e. Ran the same flow against a build of main 9637c19 (`base.json`) and ae76a42 (`head.json`), so shifts are measured, not eyeballed.
Engines/sizes: Chromium and WebKit x 390x844, 360x780, 430x932 (18 screens). Light only (no dark theme in the app).
Flow: onboard (Sam, Build muscle, Intermediate, 3 days, At a gym), Today, Settings sheet, start workout, log all sets, Finish, Progress > Session history > open workout.

## Results (all 6 engine/size combos identical in outcome)

| Check | Before (main) | After (ae76a42) | Result |
|---|---|---|---|
| Name button (Today) | 62x34 | 62x44; text stays at same y (box y 43, was 48, padding 5) | PASS |
| Name button (Settings) | 45x32 | 45x44 | PASS |
| Planner mic | 40x40 | 44x44 | PASS |
| Ask tab action | 72x36 (WebKit 39) | 72x56; top/bottom edge taps hit it | PASS |
| Session slider | 28 tall | 44 tall; row height identical (87.8), keyboard 45->50 works | PASS |
| History inputs | 46x31 | 46x44 | PASS |
| History mark buttons | 22x22 | 44x44; top/bottom taps hit; Unmark click works | PASS |
| Controls under 44x44 (sweep of visible controls on all 3 screens) | not run | none | PASS |
| Sideways scroll | none | none (scrollWidth - clientWidth = 0 everywhere) | PASS |
| Clipped/cut text | none | none | PASS |
| Page errors | none | none | PASS |
| Goal line position/text | y 84, 16 tall | unchanged; centre tap still hits the goal line | PASS |
| Hero/planner card position | y 184 / same | unchanged | PASS |

## Layout shifts measured
- Today: nothing moves except the name's box. Goal line, hero, mic row and Ask stay put (mic centre shifts 2 px because of the bigger circle; fine).
- Settings: slider row height identical; gap above the slider 10 -> 2 px box gap but the 10 px track stays where it was (negative margin works).
- History: set rows 41 -> 54 px tall and 169 -> 191 px wide (17 sets, so about 220 px more scroll per workout). No overflow, no overlap, rows are roomy not cramped (see head-history-*.png).

## Notes (do not fail the ticket)
1. The name box overlaps the plain-text goal line by 3 px (box bottom y 87, goal top y 84). The goal line is not interactive and its text centre still hits the goal. A tap on the top 3 px of the goal line opens Start over. Cosmetic/edge; acceptable as designed in the CSS comment.
2. Slider focus ring now wraps the whole 44 px band (visible in head-settings-*.png after my keyboard test). Looks intentional but is bigger than before. Iris to confirm against the design.
3. History is longer to scroll by design.

## Not tested
Dark mode (app has none), tablet/desktop widths (brief asked phones), real iOS Safari (WebKit via Playwright only; no safe-area emulation), the planner mic on a device with real speech recognition (stubbed on Linux-style WebKit; shown natively on this Mac in both engines, the stub only applies where missing).

## Files
- Screenshots: `head-{today,settings,history}-{chromium,webkit}-{390x844,360x780,430x932}.png`
- Raw numbers: `head.json` (ae76a42), `base.json` (main 9637c19)
- Script: `qa-script.mjs`
