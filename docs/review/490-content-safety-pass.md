# #490: content/safety pass on the 104 held-out exercises

#472 held 104 promoted free-exercise-db entries out of the catalog (owner's Option A). #490 ran the
content and safety pass on them: **82 kept and re-promoted, 22 dropped** (after Coach review fixes). The catalog goes from 106 to
**188 exercises** (62 built-ins + 44 promoted in #472 + 82 promoted here). Text and tags only, no media.

## Pulley distinction: no new data shape

Single-handle versus two-handle cable moves use the **existing `stations` field**. Two-handle moves
(all flyes and crossovers, alternating cable press) carry `stations: ['cable-crossover']`. Single-handle
cable moves carry the shared `CABLE` list (`cable-stack`, `cable-crossover`). Pulldown and row moves use
`lat-pulldown` / `seated-row`. Machine moves use `smith-machine` and `hack-squat`, both of which already
exist in `src/data/gymItems.ts`. No type, field or stored-data shape changed.

## What changed in the checks

- `needs` re-checked for missing `bench` / `rack` (`rocking-standing-calf-raise` now needs a rack).
- Instructions checked for original wording and for a match with name and pattern; near-duplicates
  against kept and live entries dropped (lesson 53: by instruction substance, not name).
- `INCOMPATIBLE_GROUPS` gained a barbell-bench group, a Smith-bench group, and the upright-row family now
  has four members, so a day never stacks near-identical moves.
- Rebaselined tests were each verified against the live generator (lesson 52). Fixtures were regenerated
  from the final catalog.

## DROPS (22)

| id | reason |
| --- | --- |
| `dumbbell-one-arm-upright-row` | Near-duplicate of the kept `standing-dumbbell-upright-row` (same pull, one arm at a time). Also trims the upright-row family, which carries shoulder-impingement risk. |
| `smith-machine-one-arm-upright-row` | Near-duplicate of the kept `smith-machine-upright-row` (same fixed-track pull, one hand); also trims the upright-row family (shoulder impingement). |
| `lying-triceps-press` | Duplicate of the live `skull-crusher` (lie on a bench, bar lowered by bending elbows only, press back to lockout); the "behind the head" wording is a cue, not a different exercise. |
| `seated-triceps-press` | Near-duplicate of the live `dumbbell-overhead-triceps-extension` (dumbbell overhead, bend elbows behind head, press up); seated and two-dumbbell is a setup detail, not a different exercise. |
| `calf-raise-on-dumbbell` | Safety drop. Standing on a dumbbell laid on its side is an unstable, rolling platform under load; ankle-roll risk with no fixed step. The built-in standing calf raises cover the pattern. |
| `smith-machine-reverse-calf-raises` | Wrong muscle: the movement lifts the toes (tibialis anterior, the shin), not the calf; the catalog has no shin tag, so it would count toward Calves volume incorrectly. Dropped rather than mis-tagged. |
| `leg-over-floor-press` | Duplicate of the live `one-arm-kettlebell-floor-press` — same equipment, pattern, muscles and movement (single-arm kettlebell floor press); the crossed-leg detail is a cue, not a different exercise. |
| `incline-push-up-medium` | Near-duplicate padding between the kept `incline-push-up` (shoulder-width) and `incline-push-up-wide` (well wider) — "slightly wider than shoulder-width" gives no distinct coaching cue from either neighbor. |
| `wide-grip-lat-pulldown` | Duplicate of the live `lat-pulldown`, whose own instructions already specify a grip "wider than shoulder width" — this entry describes the identical exercise under a redundant name. |
| `low-pulley-row-to-neck` | Round 4 itself found this is "the same vertical pull-to-chest-height motion despite its different name" as the rest of the upright-row family — functional duplicate of the kept `upright-cable-row` (same cable equipment, same movement). |
| `push-ups-close-triceps-position` | Duplicate of the live `diamond-push-up` — both are a flat push-up with hands close together under the chest and elbows tracking back; different name, same exercise. |
| `ez-bar-skullcrusher` | Duplicate of the live `skull-crusher`. The catalog's Capability vocabulary has no separate EZ-bar tag — both entries would carry equipment `'Barbell'`/`needs: ['barbell','bench']` and describe the identical lie-on-a-bench, lower-to-forehead motion, so keeping both would be a tag-forced duplicate rather than a real distinction. |
| `barbell-hack-squat` | Safety drop. This is the free-standing barbell version (bar gripped behind the calves, not the sled machine), not the already-kept `hack-squat` machine. Failing a rep means bailing by dropping a loaded bar from behind your own ankles with no rack and no spotter — a real foot/ankle injury path for unsupervised home training. The machine `hack-squat`, kept above, gives the same training effect with the sled carrying the load instead. |
| `barbell-side-split-squat` | Safety drop. A loaded barbell on the back combined with a lateral weight-shift (Cossack-squat-style) has real knee-valgus/balance risk, and because the load sits fixed on the back rather than in the hands, there is no easy way to bail out if balance is lost mid-rep — unlike a dumbbell-loaded lateral lunge. |
| `elevated-back-lunge` | Safety drop. This is a barbell-loaded Bulgarian split squat (rear foot elevated on a bench, bar racked on the back). The rear-foot-elevated balance demand combined with a fixed bar (rather than dumbbells that can simply be dropped) removes the easiest bail-out if balance is lost. The kept `bulgarian-split-squat` (dumbbell) already gives the same training effect with a safe bail-out. |
| `freehand-jump-squat` | Safety drop. A ballistic jump squat trained for sets/reps is a landing-mechanics risk (knee valgus, ACL strain) once fatigue sets in late in a set — exactly the "ballistic move under fatigue" category this review was asked to scrutinize. No in-app coaching exists to correct landing form for an unsupervised home lifter. |
| `barbell-ab-rollout-on-knees` | Safety drop, same family as the already-dropped `barbell-ab-rollout`/`barbell-rollout-from-bench` (round 4: "unsupervised loaded spinal-flexion-under-load movement with real lower-back injury risk for a home lifter training alone with no coach present"). Kneeling instead of standing does not remove that risk. |
| `cable-russian-twists` | Safety drop. Loaded trunk rotation under tension is a well-documented disc-injury mechanism (axial twisting loads the spine differently, and worse, than flexion) — this is the risk category this review was explicitly asked to scrutinize, and there is no in-app coaching on bracing technique for an unsupervised lifter. |
| `rope-crunch` | Duplicate of the live `cable-crunch` — "rope crunch" and "cable crunch" (kneeling, holding the rope/handle by the head, crunching down against resistance) are industry-standard names for the same exercise. |
| `wide-grip-decline-barbell-pullover` | Safety drop (Coach review). A near-straight-arm loaded pullover on a decline bench: a lost grip sends the bar toward the face, with the head low. `bent-arm-barbell-pullover` covers the stimulus. |
| `decline-ez-bar-triceps-extension` | Safety drop (Coach review). Decline bench with the bar behind the head while inverted; flattening it duplicates the live `skull-crusher`. |
| `seated-barbell-twist` | Safety drop, same reasoning as `cable-russian-twists` (loaded lumbar rotation) — and arguably higher risk, since a rigid barbell held across the body during rotation adds momentum and a swinging-load hazard that a cable does not. |
## KEEPS (82)

| id | equipment | needs | stations | pattern |
| --- | --- | --- | --- | --- |
| `alternating-floor-press` | Kettlebell | kettlebell | - | horizontal_push |
| `decline-barbell-bench-press` | Barbell | barbell, bench, rack | - | horizontal_push |
| `wide-grip-barbell-bench-press` | Barbell | barbell, bench, rack | - | horizontal_push |
| `wide-grip-decline-barbell-bench-press` | Barbell | barbell, bench, rack | - | horizontal_push |
| `bent-arm-dumbbell-pullover` | Dumbbell | dumbbell, bench | - | vertical_pull |
| `flat-bench-cable-flyes` | Cable | cable, bench | cable-crossover | horizontal_push (two-handle) |
| `incline-cable-flye` | Cable | cable, bench | cable-crossover | horizontal_push (two-handle) |
| `dumbbell-flyes` | Dumbbell | dumbbell, bench | - | horizontal_push |
| `dumbbell-bench-press-with-neutral-grip` | Dumbbell | dumbbell, bench | - | horizontal_push |
| `smith-machine-bench-press` | Machine | machine, bench | smith-machine | horizontal_push |
| `smith-machine-decline-press` | Machine | machine, bench | smith-machine | horizontal_push |
| `smith-machine-incline-bench-press` | Machine | machine, bench | smith-machine | horizontal_push |
| `incline-push-up` | Bodyweight | - | - | horizontal_push |
| `incline-push-up-wide` | Bodyweight | - | - | horizontal_push |
| `push-up-wide` | Bodyweight | - | - | horizontal_push |
| `alternating-renegade-row` | Kettlebell | kettlebell | - | horizontal_pull |
| `two-arm-kettlebell-row` | Kettlebell | kettlebell | - | horizontal_pull |
| `alternating-kettlebell-row` | Kettlebell | kettlebell | - | horizontal_pull |
| `bent-arm-barbell-pullover` | Barbell | barbell, bench | - | vertical_pull |
| `t-bar-row-with-handle` | Barbell | barbell | - | horizontal_pull |
| `lying-cambered-barbell-row` | Barbell | barbell, bench | - | horizontal_pull |
| `standing-dumbbell-upright-row` | Dumbbell | dumbbell | - | horizontal_pull |
| `one-arm-lat-pulldown` | Cable | cable | lat-pulldown | vertical_pull |
| `straight-arm-pulldown` | Cable | cable | cable-stack, cable-crossover | vertical_pull |
| `v-bar-pulldown` | Cable | cable | lat-pulldown | vertical_pull |
| `upright-cable-row` | Cable | cable | cable-stack, cable-crossover | horizontal_pull |
| `smith-machine-upright-row` | Machine | machine | smith-machine | horizontal_pull |
| `v-bar-pullup` | Bodyweight | pull-up-bar | - | vertical_pull |
| `alternating-cable-shoulder-press` | Cable | cable | cable-crossover | vertical_push (two-handle) |
| `barbell-rear-delt-row` | Barbell | barbell | - | horizontal_pull |
| `upright-barbell-row` | Barbell | barbell | - | horizontal_pull |
| `seated-barbell-military-press` | Barbell | barbell, bench, rack | - | vertical_push |
| `lying-rear-delt-raise` | Dumbbell | dumbbell, bench | - | shoulder_horizontal_abduction |
| `seated-bent-over-rear-delt-raise` | Dumbbell | dumbbell, bench | - | shoulder_horizontal_abduction |
| `dumbbell-rear-delt-raise-head-on-bench` | Dumbbell | dumbbell, bench | - | shoulder_horizontal_abduction |
| `kettlebell-arnold-press` | Kettlebell | kettlebell | - | vertical_push |
| `double-kettlebell-push-press` | Kettlebell | kettlebell | - | vertical_push |
| `one-arm-kettlebell-push-press` | Kettlebell | kettlebell | - | vertical_push |
| `two-arm-kettlebell-military-press` | Kettlebell | kettlebell | - | vertical_push |
| `dumbbell-lying-rear-lateral-raise` | Dumbbell | dumbbell, bench | - | shoulder_abduction |
| `side-laterals-to-front-raise` | Dumbbell | dumbbell | - | shoulder_abduction |
| `smith-machine-overhead-shoulder-press` | Machine | machine, bench | smith-machine | vertical_push |
| `leverage-shoulder-press` | Machine | machine | shoulder-press-machine | vertical_push |
| `reverse-flyes-with-external-rotation` | Dumbbell | dumbbell | - | shoulder_horizontal_abduction |
| `dumbbell-prone-incline-curl` | Dumbbell | dumbbell, bench | - | elbow_flexion |
| `cross-body-hammer-curl` | Dumbbell | dumbbell | - | elbow_flexion |
| `incline-dumbbell-curl` | Dumbbell | dumbbell, bench | - | elbow_flexion |
| `cable-preacher-curl` | Cable | cable, bench | cable-stack, cable-crossover | elbow_flexion |
| `overhead-cable-curl` | Cable | cable | cable-stack, cable-crossover | elbow_flexion |
| `reverse-cable-curl` | Cable | cable | cable-stack, cable-crossover | elbow_flexion |
| `close-grip-ez-bar-curl` | Barbell | barbell | - | elbow_flexion |
| `drag-curl` | Barbell | barbell | - | elbow_flexion |
| `preacher-curl` | Barbell | barbell, bench | - | elbow_flexion |
| `body-tricep-press` | Bodyweight | - | - | elbow_extension |
| `cable-lying-triceps-extension` | Cable | cable, bench | cable-stack, cable-crossover | elbow_extension |
| `cable-incline-triceps-extension` | Cable | cable, bench | cable-stack, cable-crossover | elbow_extension |
| `low-cable-triceps-extension` | Cable | cable | cable-stack, cable-crossover | elbow_extension |
| `incline-barbell-triceps-extension` | Barbell | barbell, bench | - | elbow_extension |
| `dumbbell-tricep-extension-pronated-grip` | Dumbbell | dumbbell | - | elbow_extension |
| `lying-dumbbell-tricep-extension` | Dumbbell | dumbbell, bench | - | elbow_extension |
| `decline-dumbbell-triceps-extension` | Dumbbell | dumbbell, bench | - | elbow_extension |
| `smith-machine-close-grip-bench-press` | Machine | machine, bench | smith-machine | horizontal_push |
| `barbell-lunge` | Barbell | barbell, rack | - | lunge |
| `barbell-walking-lunge` | Barbell | barbell, rack | - | lunge |
| `smith-machine-squat` | Machine | machine | smith-machine | squat |
| `hack-squat` | Machine | machine | hack-squat | squat |
| `dumbbell-rear-lunge` | Dumbbell | dumbbell | - | lunge |
| `dumbbell-squat` | Dumbbell | dumbbell | - | squat |
| `dumbbell-squat-to-bench` | Dumbbell | dumbbell, bench | - | squat |
| `plie-dumbbell-squat` | Dumbbell | dumbbell | - | squat |
| `split-squat-with-dumbbells` | Dumbbell | dumbbell | - | squat |
| `standing-leg-curl` | Machine | machine | leg-curl | knee_flexion |
| `glute-kickback` | Bodyweight | - | - | hip_extension |
| `step-up-with-knee-raise` | Bodyweight | box | - | lunge |
| `barbell-seated-calf-raise` | Barbell | barbell, bench | - | calf_raise |
| `rocking-standing-calf-raise` | Barbell | barbell, rack | - | calf_raise |
| `calf-press-on-leg-press-machine` | Machine | machine | leg-press | calf_raise |
| `3-4-sit-up` | Bodyweight | - | - | core_flexion |
| `cross-body-crunch` | Bodyweight | - | - | core_flexion |
| `crunch-hands-overhead` | Bodyweight | - | - | core_flexion |
| `crunches` | Bodyweight | - | - | core_flexion |
| `cable-reverse-crunch` | Cable | cable | cable-stack, cable-crossover | core_flexion |
## Judgment calls for Coach

1. **`cable-reverse-crunch` (kept).** Posterior pelvic tilt, curling the hips toward the ribs against a
   low cable. Small range and no spinal load beyond the cable. Kept as `core_flexion`; Coach to confirm.
2. **Spinal flexion in general.** Kept: `crunches`, `crunch-hands-overhead`, `cross-body-crunch`,
   `3-4-sit-up`, `cable-reverse-crunch`. Dropped for loaded flexion or rotation: `barbell-ab-rollout-on-knees`,
   `cable-russian-twists`, `seated-barbell-twist`, `rope-crunch` (duplicate). Coach to confirm bodyweight flexion stays.
3. **Smith and hack squat.** `smith-machine-squat` and `hack-squat` are kept; they sit on a fixed track and
   are tagged `smith-machine` / `hack-squat`, so a gym without that station never gets them. The free
   barbell `barbell-hack-squat` was dropped (bar behind the calves, deadlift-like setup).
4. **Kettlebell push presses.** `double-kettlebell-push-press` and `one-arm-kettlebell-push-press` are kept
   as `vertical_push`. They add leg drive overhead under load; a beginner is still gated by the existing
   experience rules. Coach to confirm.
5. **Pullovers.** `bent-arm-dumbbell-pullover` and `bent-arm-barbell-pullover` are kept with Chest, Back and Shoulders listed and a bench in
   `needs`. Shoulder-extension range under load; the barbell versions are the most sensitive. Coach to confirm.
6. **Skullcrushers.** `cable-lying-triceps-extension` is kept
   (elbow-only, rewritten instructions). `ez-bar-skullcrusher` and `lying-triceps-press` were dropped
   as duplicates of the live `skull-crusher`.

## Known red

Resolved: the #478 fix landed as #502 and the #211 sweep is green again (see "Merge with main at 063c65c"
below). Historical note: `tests/todayTalk.test.ts` "#211 sweep" was red because of #478 (the builder can double a muscle while a
second asked muscle gets nothing). It was green on main only because the held-out entries were the ones
that triggered it; removing any single entry just moves the failure to another case. It was
marked `KNOWN RED (#478)` with the new repro cases; this was a generator bug, fixed separately in #502.

## Lesson 54 check (equipment overrides)

Swept 12,000 rows (5 kits x 4 goals x 3 levels x 2-6 days x 30/60 min x each day x saved/home/hotel/
bodyweight/bands) on main 0e15216 and on this catalog. No `feasibility.status` changed in any row.
Under non-saved equipment choices, 269 full-gym rows went from a partial day to `0 of N sets`
(hotel 113, bodyweight 78, bands 78; mostly Legs and Push days) and 299 went the other way. The cause
is the saved day's picks all being barbell/cable/machine and the override filtering instead of
rebuilding the day, not a catalog content problem. Filed as #498, not fixed here.

## E2E changes

`npm run e2e` was green on every script except two that assumed the old pool order, both fixed in the
scripts (no app change): `howto-379` expected the second Today row to have two photographs (now picks the
first row after the lead that does; promoted entries are text-only), and `split-screen-476` typed
"Chest and back today." and expected one superset card (the day now holds a barbell pullover beside the
barbell row, so nothing pairs; it types "Chest and arms today." and accepts one or more cards).

## Review round 1 fixes

An independent review failed the PR at 21bdb0c. Fixes in `src/data/exercises.ts`:

- F1 `barbell-rear-delt-row` muscles -> Back, Shoulders, Biceps (a row, back first).
- F2 `standing-dumbbell-upright-row`, `upright-cable-row`, `smith-machine-upright-row` muscles ->
  Shoulders, Back (same order as `upright-barbell-row`).
- F3 `overhead-cable-curl` rewritten as standing between two high pulleys, arms out at shoulder height,
  curling the handles toward the ears; stations `cable-crossover` only.
- F4 `push-up-wide` joined the `push-up` / `diamond-push-up` incompatible group.
- F5 `lying-dumbbell-tricep-extension` muscles -> Triceps.
- F6 `alternating-cable-shoulder-press` wording: "two cables set at shoulder height".

Rebaselined against the live generator (lesson 52): `tests/generator.test.ts` (kettlebell Push now
takes Incline Push-Up Wide; beginner dumbbell Push is 5 exercises with one triceps-primary move),
`tests/sessionLength.test.ts` (45-minute Push holds 5 exercises, `[5,3,3,3,3]`), `tests/ui7Bugs.test.ts`
UI7-02 (5 exercises, 17 sets, 47 min), `tests/restoreByIdentity250.test.ts` (the #188 test uses Pull,
the only day gym and hotel share; the swap test's day list), `tests/shortSessions229.test.ts`
(three fingerprints, same line counts), `tests/feasibilityStates.test.ts`, and the fixtures
`muscleCap96-main`, `supersets88-main` and `myGym357-main` (regenerated with `WRITE_FIXTURE=1`;
`tests/myGym357.test.ts` gained that writer, as the other two have).

**Product flag (lesson 54):** with `smith-machine-upright-row` Shoulders-first, a Machine-only Pull day
has no pull or biceps exercise, so its `feasibility.status` goes `limited` -> `infeasible` ("Not enough
equipment"), as it was under #472's hold-out. This follows from the reviewer's ordering; if the owner
wants the Smith row to keep a Machine-only Pull day alive, the ordering or the Machine pull catalog must
change.

Still KNOWN RED, same causes: UI7-03 (#479; the day's picks now also include Standing Dumbbell Upright
Row and Decline Dumbbell Triceps Extension, neither of the two asserted ids) and the #211 sweep (#478;
the repro is unchanged: hotel/30min/Chest+Arms+Legs doubles Chest while Glutes is left out).

E2E after round 1: `end-workout` and `old-workout-406` compared the saved sets to the logged ones with
plain `JSON.stringify`, which broke once a paired exercise (`pair`, #88) appeared on that day: same sets,
different key position. Both scripts now compare with a key-order-insensitive `canon` (test change only,
no app change). Full `npm run e2e` is green.

## Coach review fixes

Coach's safety review failed two keeps at 99bd419. Applied:

- Dropped `wide-grip-decline-barbell-pullover` (near-straight-arm loaded pullover on a decline bench; a
  lost grip sends the bar toward the face; `bent-arm-barbell-pullover` covers the stimulus).
- Dropped `decline-ez-bar-triceps-extension` (decline plus bar behind the head while inverted; flattening
  it duplicates the live `skull-crusher`).
- `side-laterals-to-front-raise` muscles -> Shoulders only (was Shoulders, Back).
- `lying-dumbbell-tricep-extension` confirmed Triceps only.

**Final counts: 82 keeps, 22 drops, catalog 188** (62 + 44 + 82).

Merged `origin/main` (b64d0a9), which rewrote UI7-03 to be pool-independent: UI7-03 now passes, so its
KNOWN RED note is gone.

Rebaselined against the live generator (lesson 52): `tests/sessionLength.test.ts` (45 min Push is now 4
exercises `[5,3,3,3]`, 60 min `[5,4,3,4,3,3]`, 75 min ends on Low Cable Triceps Extension),
`tests/restoreByIdentity250.test.ts` (day picks are Bent-Arm Dumbbell Pullover, Standing Dumbbell Upright
Row, Tricep Dumbbell Kickback), `tests/shortSessions229.test.ts` (three fingerprints, same line counts),
the exercise-count asserts in `tests/library431.test.ts`, README and PRODUCT.md, and the fixtures
`muscleCap96-main`, `myGym357-main` and `supersets88-main` (`WRITE_FIXTURE=1`). In `myGym357` 436 of
3600 cases moved: 346 held one of the dropped ids; the other 90 are tie-break shifts (e.g. a Chest+Triceps
described day takes Triceps Pushdown instead of Overhead Triceps Extension), all valid picks, lesson 54.

The #211 sweep was still red at this point (#478); fixed by #502, see "Merge with main at 063c65c". The #498 equipment-override finding is unchanged by this data-only edit.

## Merge with main at 063c65c

Main was merged into this branch at 063c65c. The #478 fix (#502, cover every asked muscle before doubling
under a time cap) landed, so the #211 sweep is green and no test is marked KNOWN RED for it. The merge
rebaselined these snapshot tests: `coreCap`, `generator`, `restoreByIdentity250`, `shortSessions229`,
`supersets88`, `todayTalk`, plus the three `WRITE_FIXTURE=1` fixtures `muscleCap96`, `supersets88` and
`myGym357`.

Coach note: `decline-dumbbell-triceps-extension` is kept (dumbbells can be set down to the sides, unlike the
dropped EZ-bar twin).
