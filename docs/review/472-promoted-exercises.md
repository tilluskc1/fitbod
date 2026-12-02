# #472: promoting free-exercise-db entries into the catalog

165 entries from free-exercise-db (public domain) promoted into `src/data/exercises.ts`, on top of the
original 62. Final catalog: **227 exercises**.

## Equipment breakdown

| Equipment | Count |
| --- | --- |
| Barbell | 52 |
| Dumbbell | 58 |
| Machine | 26 |
| Cable | 40 |
| Bodyweight | 32 |
| Kettlebell | 19 |

Text and tags only (muscles, pattern, equipment, support) — no images or media, matching the owner's
2026-11-23 decision. The original 62 keep their free-exercise-db photo pairs; the 165 promoted entries
use the text-only photo fallback (same as `README.md`/`PRODUCT.md` now state).

Phase 2 (hasaneyldrm/exercises-dataset) stays on hold pending the legal check already flagged in team
memory — not part of this PR.

## Why 23 tests changed

A bigger candidate pool changes what the day-builder picks, even where its logic didn't change. Every
test below was re-verified against the new generator output before its assertion was edited — none
were adjusted to make a failure disappear without checking what the day actually does now.

- **Rebaselined (fuller, correct output):** `sessionLength.test.ts`, `planToday.test.ts`,
  `todayTalk.test.ts:525`, `ui7Bugs.test.ts` (2 of 3 tests), `supersets88.test.ts`,
  `preferences.test.ts`, `restoreByIdentity250.test.ts`, `heavyTopSet.test.ts`, and the data/fixture
  tests (`adminAll377`, `catalogStudio`, `coreCap`, `describedSession`, `describedStatus`,
  `durationSheet`, `feasibilityStates`, `generator`, `gymSheet`, `library431`, `muscleCap96`,
  `myGym357`, `readmeFacts270`, `supersets88Off`) — all fuller/different picks within the same
  day-length/exercise-count envelope, confirmed with debug scripts against the live generator before
  editing any assertion.
- **`shortSessions229.test.ts` ("#12"):** a fingerprint test of every generated 45/60-min day
  (exercises × sets, promised minutes, status), hashed. The catalog growing from 62 → 227 fills
  previously-thin bodyweight/home 45- and 60-minute days properly — that was the literal point of
  #472 — so the fingerprints move. Same line counts (240/720/240), i.e. the same set of
  day/length combinations, just fuller picks within them. Recomputed and committed with the owner's
  2026-12-01 go-ahead (see test's own comment).
- **Left red on purpose, linked to a follow-up issue (not silently skipped):**
  - `tests/todayTalk.test.ts:398` → **#478**. A bigger pool now offers a second Chest exercise before
    every asked muscle (here, Triceps) has one — the generator never had a hard "cover before double"
    rule; it only coincidentally held with the smaller catalog.
  - `tests/ui7Bugs.test.ts:40` → **#479**. The seeded shuffle's tie-order between two otherwise-equal
    exercises is sensitive to the whole pool's size, not just those two exercises; #472 added items
    that shift that tie-break, and two new multi-muscle entries legitimately outrank `lateral-raise`
    for the Chest/Shoulders caps.

  Both are confirmed via exhaustive scripted search (not guesses) to be pre-existing generator gaps
  that the smaller 62-exercise catalog never happened to expose, not bugs in the newly-tagged data.
  Each test carries a `KNOWN RED (#issue)` comment explaining why, per the owner's "visibly-linked
  known-red test is fine, an unexplained one isn't" rule.

## Checks (final SHA, see PR)

- `npm test`: 1237 pass / 2 fail (exactly the two linked above) / 2 skipped.
- `npm run lint`: clean — only pre-existing warnings unrelated to this branch.
- `npm run build`: clean.

## Flagged for a second look

- #478 and #479 (above) — generator gaps, not data issues. Filed as their own issues, not blocking
  this merge per the owner's 2026-12-01 instruction.
- Phase 2 import (hasaneyldrm/exercises-dataset) stays parked on the Lex legal check.
