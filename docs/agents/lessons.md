# Lessons

Read this before planning any task. When a review fails, a merge goes wrong, or the owner corrects
something, add one entry here in the same PR as the fix. Keep each entry to: what happened, the rule,
and how to check it. If a rule can be a script or a test, make it one and say where.

## Planning and briefs

1. **Decide the data model before the heuristic.** #188 took five review rounds because progression
   tried to infer "was this session capped?" from planned loads; every inference leaked. Storing the
   setup on each exercise fixed it in one round.
   Rule: if correctness depends on facts the stored data doesn't hold, raise the stored-data question
   at the plan stop, before building. Check: the brief names every fact the logic needs and where it lives.

2. **Write the edge cases into the brief, not into review.** Most fix rounds found cases the brief
   never named (mid-session switch, midnight rollover, legacy records, empty days, keyboard open).
   Rule: every brief lists the edge cases of its area from this file's "Recurring edge cases" below.

3. **Time-box heuristic text parsing.** The "Tell me about today" parser took seven rounds chasing
   phrasings. The chips were always the safety net.
   Rule: one round of parser fixes per review; after that, err toward the safe reading (skip a
   possibly sore area) and stop. Check: the PR says the text reading is best effort.

4. **Don't fix what only moves a metric.** The Deadlift retag (#191) improved an audit's scoring and
   broke real days in two rounds.
   Rule: before changing catalog data or selection, ask "does a lifter see a better workout?" If not, park it.

## My own mistakes (orchestrator)

5. **Never override an owner decision inside a fix round.** I told a builder to keep a second core
   move "when nothing else fits", which broke the approved core cap and cost a round.
   Rule: a fix round may not change an owner-approved rule; ask instead.

6. **Never commit while a check is red.** I chained `commit` after a failing `npm test`.
   Repeated on #271 (2026-11-08): `npm test ...; git commit` in one command pushed f704f2a with one
   stale test red.
   Rule: commit only in a separate step after reading the counts; never put `git commit` in the same
   command as a check. Check: `scripts`/merge helpers stop on
   `# fail` > 0 (see `.scratch/orchestrate/audit-fixes/m.sh` pattern: commit is the merge itself; re-run tests before `git push`).

7. **Push only the ref you mean.** Fast-forwarding stacked PR bases, I moved a PR's own head branch.
   Rule: to mark a stacked PR merged, fast-forward only its **base** branch to its head commit; print
   `git ls-remote` for both refs before and after.

8. **Merge stacked work early.** Long-lived branches diverged: #202 met 22 conflicts against later work.
   Rule: once a PR passes review, ask to merge before stacking more on its neighbours; keep stacks ≤ 2.

9. **When two paths must give the same answer, make them one path.** #229 first aligned the generator's
   cut with today-only trimming (rank, keep flags); the review showed a saved 45 shortened to 30 still gave 3
   exercises, because a trim can only remove what the longer day already has. Building the short day
   through the generator made them equal by construction and deleted the plumbing.
   Rule: prefer one function over two kept in sync; test the claim from every starting point (saved
   45/60/90), not the one that happens to work. Check: `tests/shortSessions229.test.ts`.

10. **Check what already ships before scoping.** #231 was filed as "loop the two frames instead of
   videos", but `Demo.tsx` had looped them as a hard cut since #5, on every list row too. The real work
   was the crossfade, timing and an off-screen pause, not a new feature.
   Rule: before planning, grep `src/` for the feature's nouns and say in the brief what exists. Check:
   the plan stop names the existing component or says none was found.

11. **Write the story, don't ask whether to.** The owner asked for "plan my workout" and I answered with
   two options and "pick one and I'll write the story"; the owner had to ask twice (#236).
   Rule: an owner idea with no open issue becomes a story in the same turn, with the recommended default
   picked and named so the owner can override (AGENTS.md, Autonomy envelope). Check: the reply to an
   owner idea links an issue number.

12. **An e2e must compare values across screens, not count its own clicks.** The #245 e2e passed while
   only matching `\d+ × \d+` and asserting a tap counter the script itself incremented; review 1 failed it.
   Rule: assert the number one surface shows equals the number the next one uses (Today's last load =
   logger's previous; target load = set 1's prefilled weight). Check: `scripts/e2e/second-workout.mjs`.

13. **Test offline as a first-time visitor, through the real worker.** #251: the app went blank offline
   after one visit because JS and CSS were cached only on a second visit; once precached, the scripts
   still missed because hosts answer `Vary: Origin` and module scripts send an Origin header.
   Rule: any service-worker change runs the offline e2e in a fresh browser context (one online visit,
   then offline reload); cache lookups use `ignoreVary`. Check: `scripts/e2e/offline-first-visit.mjs`,
   `tests/offlineShell251.test.ts`.
   Review also caught two PNGs the e2e had written into the repo root and a cache name that wiped viewed
   photos on every deploy. Rule: e2e scripts write screenshots only when `E2E_SHOTS` is set; runtime
   media lives in its own cache that deploys keep. Check: `git status` is clean after `npm run e2e`.

14. **Anchor a nudge on the event that breaks the plan.** #134's "a fresher day is up" offer counted
   recently trained muscles; two review rounds found it flagging the split's own planned order (a
   hinge marks the back; Pull then Legs repeats two areas before Upper).
   Rule: trigger only on the event that breaks the plan (a skip, a described day), then apply the
   heuristic. Check: the planned-order sweep in `tests/recovery134.test.ts` (splits 2-6, 1-3 days done).

15. **Merge only what a review passed.** #236 was merged at WIP 20cc161 without review ("owner: merge
   without review"); a review then found a pain bug, and the fix that passed review (d020980) came after
   the merge, so production carried the bug.
   Rule: merge only a SHA a separate review passed, and name it in the merge commit. Check: before
   pushing main, `git merge-base --is-ancestor <reviewed SHA> <merge commit>` exits 0.

16. **A shrunk viewport is not a phone keyboard.** #256's first e2e "opened the keyboard" with
   `setViewportSize(h - 330)`, which shrinks the layout; iPhone (and Android without
   `interactive-widget=resizes-content`) keeps the layout and covers it, so the pinned bar sat under
   the keyboard and review failed it. Rule: keyboard checks keep the layout height and shrink only the
   visual viewport, and assert the action sits inside the visible band. Check:
   `scripts/e2e/planner-reach.mjs` (fake `visualViewport`), `src/lib/keyboardInset.ts`.
   Round 2: the lifted bar then covered the field the phone had already revealed. The app re-reveals the
   focused field after setting `--kb`; the e2e no longer scrolls for the app and also shifts `offsetTop`.

17. **Carry what the generator added; don't infer it.** #96 failed review three times, each over how the
   "third" exercise was identified (unmarked, then by its position after core).
   Rule: when a later step must undo something the generator added, carry that fact on the in-memory
   object that already flows to it (`Program.thirds`), never infer it from shape or position (lesson 1).
   Check: `tests/muscleCap96.test.ts`, a trim drops exactly `program.thirds`.

18. **"Can I close it?" is a question, not an order.** The owner asked whether they could close their
   chats; I archived the "Photo frame loop" dev chat myself and the owner lost it mid-work (unarchived
   the same turn). Rule: never archive, close or delete a chat, PR, branch or issue unless the owner
   says to do it now; answer the question, say what is safe, and let the owner act. Check: the turn's
   tool calls contain no archive/close/delete the owner did not ask for in that message.
   Exception (owner, 2026-11-09): a dev chat archives itself after it has started the next dev session
   and everything is pushed (AGENTS.md, "Sessions and models"). Nothing else changes.

19. **A dismissal answers one thing, not a flag.** #236 kept "It's only soreness" as a boolean, and
   "Nothing" set it too, so pain typed afterwards built a day. Rule: a safety override stores what it
   answered (the text it saw) and lapses when that changes; only the explicit answer may set it.
   Check: `tests/planToday236.test.ts` (pain stop test).
20. **Two reviewed PRs can each pass and still break each other.** #276's e2e asserted the old
   "skipped for today" message after a logged set; #105, reviewed earlier, made that message say the
   logged set is kept. Each passed alone; the merged result failed e2e. Rule: before each merge, run the
   full suite on the merged result, not only on the branch, and when it fails fix it on the branch and
   re-review at the new SHA. Check: `npm run e2e` on the local `merge/*` branch before pushing `main`.

21. **Apply the product default; the owner overrides, not the dev.** #259's story said toasts last
   "at most 4 s"; the build kept 5 s on the dev's own reading-time argument and left it "for the owner
   to override", which flips the rule. Review flagged it. Rule: a default picked by product ships as
   written; a better idea goes in the issue comment as a question, not in the code. Check: every
   "default picked by product" line in the issue matches the diff, or the issue is parked `needs-info`.

22. **A UI bug report shows the screen.** I filed UI stories from the owner's screenshots as text only;
   the owner had to ask to see what I meant. Rule: every UI story product files carries current-state
   screenshots from `main` at 390x844 (and 360x780 when width matters), shown to the owner in chat and
   linked in the issue body under `docs/product/screens/<story>/`. Check: the issue body has an image
   link and the chat reply sent the file.

23. **A slot is a position, not a search.** #300's first build gave ramp sets to `leadCompoundId` of the
   whole session, so a lead swapped to a fly or push-up before set 1 handed the ramp rows to a lift
   further down; review 1 failed it. Rule: when a rule applies to "the day's lead", read the slot itself
   (the session's first exercise and whether it can lead), never the first match further down. Check:
   `tests/warmUp300.test.ts` (swap to `cable-fly` and `push-up`, push-up-first day).

24. **One "counts as none" rule covers every view of the same records.** #294 hid Progress's zero tiles
   for users whose only record was empty or all-skipped, but Session history still checked
   `sessions.length` and listed a "0 sets" row; review 1 failed it. Rule: when a story defines what counts
   (a finished workout, a logged set), grep every surface that lists or counts those records and use the
   one helper (`finishedWorkouts` in `src/lib/progressTotals.ts`). Check: `tests/progressEmpty294.test.ts`
   renders Overview, Session history and Coach for the same empty-record fixture.

25. **Screenshots on the issue are not screenshots shown.** Prod 3 merged #298 (PR 320) and queued six
   more UI PRs without sending the owner a single image; the shots were only linked on the issues. It
   had also skipped reading this file at start-up, so lesson 22 never applied. Rule: product reads this
   file before its first action. Before it merges a UI story, or reports one as merged, it sends the
   before/after images to the owner in chat (SendUserFile, rendered) with one line per problem it sees.
   A dev chat's report of a UI story isn't passed on without the images. Check: the chat turn that
   reports a UI merge contains a file send of that story's screenshots.

26. **A keystroke is not an edit.** #306's carry decided "which later sets follow set 1" on every
   keystroke and stepper tap, so typing 1, 10, 100 (or stepping reps 8, 7, 6, 5) passed through a
   hand-typed value and took that set along; review 1 failed it. Rule: when an input writes per
   keystroke, decide anything that depends on "the value before" once, at the start of the burst, and
   carry that decision through the burst, even when the first keystroke decides "nobody" (review 2
   found that case still leaked). Check: `tests/carryForward306.test.ts` (review probes) and
   `scripts/e2e/carry-forward.mjs`, which types one key at a time and backspaces (a cleared field
   alone hid the bug); confirm a new e2e step fails on the old code before trusting it.

27. **A removed control takes its tests with it.** #309 replaced the logger's set editor with inputs in
   the row; 19 tests then failed, every one asserting the old panel's markup (pills, Confirm, Skip,
   `Edit weight for set N`) rather than a value the lifter sees.
   Rule: when a UI story removes a control, list the tests and e2e scripts that name it before building
   (`grep -rn "<control text>" tests scripts`), and put that list in the brief; assert the value a cell
   shows, not the element that showed it. Check: `tests/inlineSets309.test.ts` reads cell values by
   accessible name, so the next markup change does not move it.
   Review 1 found the other half: the removed `LoadEntry` wrote the focus value back on a refused
   keystroke, the new cell did not, and only the pure `typedLoad` was tested, so a "not saved" load
   stayed stored. Rule: when a control is replaced, carry over what its handlers *did*, not only what
   it rendered; test the stored value after the keystroke, in the e2e. Check: "review-1" block in
   `scripts/e2e/inline-sets.mjs`.

28. **A refusal undoes the burst, not just the cell.** #309 review 2: set 1 empty, typing 1, 3, 5, 9
   carried 1359 lb to sets 2 to 4; the next 9 was refused and only set 1 went back, so "That load was not
   saved" sat over three sets holding 1359, and set 2 logged it in one tap. The cause was #306's rule that a
   0 is never carried, applied to the fallback too.
   Rule: when an edit fans out, a refusal or an emptied field reverts everything the edit fanned out to (what
   Undo restores), and a typed key past a limit is capped at the field so it never fans out at all. Check:
   `tests/inlineSets309review2.test.ts` and the "review-2" blocks in `scripts/e2e/inline-sets.mjs` (they paste
   to reach the refusal, since typing is capped; each step was run against a469d89 and failed there).

29. **A screenshot waits for the screen to settle.** #307's install-sheet shot was taken while the sheet
   was still sliding in; product had to ask for a reshoot (2026-11-10). Rule: before a shot, wait for every
   finite animation to finish (an endless photo loop never does, so skip it; a Done toast's own 4 s life is
   skipped too). Check: `settle` in `scripts/e2e/notice-kinds.mjs` and the sheet shot in
   `scripts/e2e/install-note.mjs`.

30. **A rule about "a Problem" covers every place a Problem comes from.** #295 review 1: "a Problem
   removes the toast" was built into the one message slot, but a failed save and a tab conflict live in
   their own state, so "Workout saved." showed beside "Not saved." Rule: when a story states a rule
   about a kind of message, grep every state that renders that kind (`notice`, `saveUi`, `conflict`) and
   apply it to each. Check: "toast goes, Problem stays" in `scripts/e2e/notice-kinds.mjs` (it fails on
   c5c05cf).

31. **A rule that stops a carry stops every carry.** #327 review 1: the 10% hold stopped the keystroke carry,
   but logging the held set still ran #182's log carry, so on a "go heavier" day (later sets empty) 80 reached
   every set under "Applied to set 1 only". Apply to all's Undo also used values from before the log, so it
   reversed the reps the log had carried. Rule: when a story says a value "does not carry", grep every path
   that writes later sets (`editSet`, `logSet`, `setRemaining`, Apply to all) and test each from empty and
   prefilled sets; Undo restores what its own action found. Check: steps F and G in
   `scripts/e2e/big-jump.mjs` (both fail at fce9f92) and the "review 1" tests in `tests/bigJump327.test.ts`.

32. **"Fails on main" means the main you were given.** #332: the lesson-26 check ran the new e2e
   steps against `git checkout main -- src/App.tsx`, but the clone's local `main` sat at 9d4285a, older
   than the base beadabe; the steps passed there and looked useless. Against beadabe they failed.
   Rule: run the "fails on old code" check against the named base SHA (`git show <base>:<file>`), never
   a local branch name. Check: the issue comment names the SHA the e2e failed on.

33. **A grouping that later steps must keep is stored, not derived.** #88 reviews 1 and 2 failed on the
   same point: supersets were derived from the session's list, so a swap re-paired exercises nobody touched
   (563 of 4,553 swap-sheet swaps). Walking slots instead of entries (eb2e17c) only moved the leak: skip,
   log the next pair, Return, Replace still re-paired started work, and a swap before set 1 moved another
   pair in 544 of 4,557 options. Storing `WorkoutExercise.pair` at Start fixed it (lesson 1).
   Rule: when a change to one item must leave the others' grouping alone, store the grouping when the
   session starts; a change clears its own group only, and nothing re-derives after start. Raise the
   stored key at the plan stop, not after two reviews. Check: the swap-sheet sweep in
   `tests/supersets88.test.ts` (before and after set 1, 0 untouched pairs moved) and the review 2 repro test.

34. **A product switch is not a test fixture.** #88's older tests set `pairExercises: false` to keep their
   straight-set numbers, so no sweep ever checked a paired described day. Once they ran paired, one did
   fail: a 30-minute "arms, legs, core" day left Glutes out "for time" beside a second Quads move (#211),
   because the cover check timed a partial day whose pairs differ from the final one.
   Rule: when a feature changes the model a test checks (time, sets, order), move the test onto the new
   model; pin the old output only where the feature is off by design (Beginner, over 45, switch Off), and
   say so in the test. Check: `grep -rn "pairExercises" tests` lists only the supersets tests.

35. **A calendar-day e2e pins its clock.** #296 review 2: the switch-picks e2e seeded sessions "26 h" and
   "40 h" ago and asserted "trained yesterday" and "trained 2 days ago"; at some hours (and in some time
   zones) those land on another calendar day, so the suite failed by time of day. Review 1 had also failed
   on a cut label that only the longest text ("trained 2 days ago") showed, which the first e2e never seeded.
   Rule: an e2e that asserts a calendar-day word fixes the page clock (`page.clock.setFixedTime(local noon)`)
   and seeds the longest label it can show. Check: `scripts/e2e/switch-picks.mjs` passes under
   `TZ=Europe/Moscow` and `TZ=Asia/Tokyo`; its 5f58f9c version fails under Moscow.

36. **A change to what today is changes every place that names it.** #296's owner review: after Switch built
   Pull, the hero said "Your Pull Day" while the planner card still said "Planned today · Push", and the
   change's own toast sat on the greeting. Both screens passed review because each e2e looked at the part
   it changed. Rule: a story that changes today's day (or raises a Today toast) asserts every label that
   names the day reads from the same value after the change and after Undo, and that the toast's box meets
   no other text box. Check: `scripts/e2e/switch-picks.mjs` compares hero and badge and the toast's box with
   the greeting at all three sizes; its 9be8b4e version fails those steps.

37. **A new way to save gear changes every reader of the saved kit.** #357 review 1: saving a "My gym" list
   rewrote `equipment` from the ticks, so a gym list without a barbell failed `isGymKit`. The gym then read
   "Home" on four screens and a dumbbell rack stored before #180 capped its loads again. The sheet also
   opened with nothing ticked, so a first save quietly dropped the lifter's Barbell, Rack and Bench.
   Rule: when a story adds a writer of saved gear, grep every reader of that gear (`isGymKit`, `ownedLoads`,
   `savedSetup`, `gearLabel`, `equipmentTitle`) and test each one after the new save. A save never drops
   kit the lifter did not touch. Check: "review 1" tests in `tests/myGym357.test.ts`.
   Review 2 found the same leak through who may save: the row showed for any kit with cables, so a home
   kit could save a list, become a gym and stop reading its own rack. Clear had the mirror leak (the list
   gone, its families kept). Rule: decide who sees a gear writer with the same rule the readers use
   (`isGymKit`); a control the story does not ask for (Clear) is cut, not patched. Check: "review 2" test.
   Review 3: making "has a list" mean "gym" for good then stuck a lifter who moved their chips back to
   home dumbbells. Rule: a new field may widen a reader's rule, never replace the inputs it already reads
   (a list plus barbell, machine or cable). Check: "review 3" test.
   Review 4: the same rule still let a garage barbell keep a home kit a gym. Four reviews moved one
   boolean because each fix widened the old rule a different way. Rule: write the new rule as the old one
   with exactly one input relaxed (here: a list drops the barbell, machines or cables still required),
   and sweep every saved-kit shape (gym, gym without barbell, garage, home with cables, dumbbells only)
   through every reader before the first review. Check: "reviews 3 and 4" test.

38. **A picture of a pick reads what each screen's chips read.** #302 review 1: the body map lit
   `musclesOf(train)` in Plan today, so "My planned day (Push)" lit biceps while Switch's Push lit
   triceps only; and Switch lit `pickedMuscles`, so all six parts pressed (built as Full body) lit no arm
   under a pressed Arms chip. Each e2e only checked a pick it made itself, never a screen's opening state.
   Rule: a display of a selection takes the same value the selection's controls show, on every screen it
   appears, and the e2e checks the opening state (planned default) and the "every chip" state. Check:
   "review 1" tests in `tests/bodyMap302.test.ts` and steps in `scripts/e2e/body-map.mjs` (they fail at 1b4b254).

39. **A figure of a person is judged at phone size, as a lifter sees it.** #302 shipped a blocky line drawing
   (boxes for muscles, rectangles for limbs) that passed review on mapping and tap sizes; the owner called it
   "a shitty robot" (#366). The tap rule had shaped the art: zones 32 units square on a 100-wide figure
   pushed the body into blocks. Rule: draw the figure first in real proportions (8 heads tall, elbow at the
   navel, wrist at the crotch, knee at about 28% from the floor) and fit the rectangles around it; shapes are
   curves, never ellipses or boxes; look at the 390x844 shot at 1x and ask "would a lifter call this a fit
   body?" before any review. Check: `tests/bodyMap302.test.ts` (every control point of every muscle inside
   its own target) and the height cap in `scripts/e2e/body-map.mjs`.

40. **A name prefix is not a type.** #359 review 1: usage events read the day type from the start of the
   day's name, so a picked "Legs + Core" day (named by `customDayName`) counted as Legs, and the "picked
   day" count lost it. Rule: when a label must classify, match the whole label against the known set (or
   carry the fact itself), and sweep every name the generator can produce. Check: the area-combination
   sweep in `tests/events359.test.ts`.

41. **Stored data that names optional catalog data keeps the name when the catalog is missing.** #360 review 1:
   profile validation dropped a saved gym item or a more/less choice for an admin addition whenever the phone
   did not know that addition at load (cache slow or cleared, another tab, a restore, or the exercise since
   unpublished), and the next save made the loss permanent. Loading the cache before the first render only
   narrowed the window. Rule: a stored reference to data that can arrive late or go away (a well-formed
   `add-` id) is kept as stored and skipped by readers; only a malformed or removed built-in value may drop.
   Check: the "review 1" tests in `tests/catalog360.test.ts` (no catalog, load, save, catalog back) and the
   saved-gym step in `scripts/e2e/catalog-additions.mjs`.

42. **A check narrowed for a new layout must still cover the flow it guarded.** #380 review 1: the logger
   redesign made the rest dock appear only while resting, so the 390x500 "clear of the dock" step fell back to
   the window's bottom when no dock was there; that step ran before any set was logged, so "log a set, then
   edit the next one during rest" never ran, and the dock covered the card's Log button. Rule: when a layout
   change makes an e2e check weaker or conditional, add a step that puts the screen into the state the old
   check relied on (here: rest running) and assert there; never let "element missing" pass silently. Check:
   the "rest (#380 review 1)" block in `scripts/e2e/inline-sets.mjs` (it fails on 5e42af9).

43. **A local e2e that passes by a few pixels is not a pass.** #380 fix 2: CI failed big-jump with the typed
   field 30px under the sticky top; locally it cleared by 22px. Two scroll-into-view calls (the card's Log
   button on focus, the heads-up on typing) fought over a band smaller than the card, and a late frame on CI
   ran the Log scroll last. Rule: a band check measures from the real sticky edge (its bottom, plus the
   `elementFromPoint` hit) and the build leaves a margin; when two controls cannot both be visible, decide
   which one wins (here the field being typed) in the code, not by call order. Check: the "keyboard already
   up" case in `scripts/e2e/big-jump.mjs` holds frames until the keys are typed and runs with a 10px taller top.

44. **An exit says what it does to the workout, not only to the plan.** #397: the owner could not end a
   5-day-old empty Push. The empty Finish sheet's way out read "Keep Push for next time" (it did end the
   workout), so it looked like one more skip; Today offered only Resume, and the top chips were disabled with
   a "Finish or discard" heads-up. Rule: a destructive or exit action names the action in its label ("End
   workout", "End and skip to Pull"); what happens to the plan goes after it or in the body. A control that
   cannot act now leads to the step that lets it act (here the Finish sheet), never a dead tap. Check:
   `tests/endWorkout397.test.ts` and `scripts/e2e/end-workout.mjs` (no "for next time", no disabled top chip
   while a session is open).

45. **A browser-only API read at render time needs an SSR guard, not just a try/catch.** #426: `voiceSupported()`
   read `window.SpeechRecognition` directly, called straight from `TodayTalk`'s render body. `tests/oneMinutesModel.test.ts`
   renders `TodayTalk` with `react-dom/server` in Node, where `window` does not exist, so every test touching that
   render crashed with `window is not defined` — a previously-passing, unrelated test broke on an unrelated change.
   Separately, the e2e check's "no voice support" case assumed a plain Chromium page has no `SpeechRecognition`
   constructor; real Chromium ships its own `webkitSpeechRecognition`, so the check passed for the wrong reason
   until both were explicitly deleted. Rule: any new module that reads a browser global (`window`, `navigator`,
   `document`) guards with `typeof window === 'undefined'` before touching it, and its e2e "unsupported" case
   deletes the real constructor rather than assuming it is absent. Check: `src/lib/speech.ts`'s
   `speechRecognitionCtor()` and the `noSupport()` case in `scripts/e2e/voice-plan-426.mjs`.

46. **A confirmation card must read the exact inputs the action builds from, not a simplified stand-in.**
   #426's review: `VoiceSheet`'s "Here's what I heard" card computed its Time/Sore/Train/Gear values with
   `composeTalk(base, finalText, NO_TAPS)`, ignoring any taps/text already sitting in `TodayTalk`'s state
   from an earlier, cancelled chip session — while the real build (`voiceConfirm`) read that leftover state
   via `tapsAfterEdit(taps, text, transcript)`. The card could show one plan and build a different one,
   defeating the card's purpose (catching a misheard word before committing). Rule: when a screen previews
   what another function is about to do, compute the preview with that same function and the same inputs —
   never a default/empty stand-in for state the real action reads. Check: `scripts/e2e/voice-plan-426.mjs`'s
   `staleTaps()` (tap chips, cancel, then speak; the heard-you card and the built summary must agree).

47. **A macOS Chromium text field does not bind plain `Control+a`, `End` or `Home` the way Windows/Linux
   do.** #416: three e2e scripts were red on `main` — `warm-up.mjs` used `press('Control+a')` to select a
   cell's text before typing (a no-op on macOS, where select-all is Cmd+A), and `carry-forward.mjs` /
   `inline-sets.mjs` used `press('End')` to collapse a cell's focus-triggered select-all before backspacing
   or appending (also a no-op on macOS, where Mac text-field key bindings reserve End for scrolling and use
   Cmd+Right for end-of-line). Both left the full value selected, so the next key replaced or deleted the
   whole field instead of editing from a position — not an app bug, a non-portable shortcut in the test
   itself. Every other e2e script already used the cross-platform form. Rule: in a Playwright script, always
   use `ControlOrMeta+A` for select-all and `ControlOrMeta+ArrowRight`/`ArrowLeft` for end/home-of-line in a
   text field; never the bare `Control+`/`End`/`Home` form. Check: a script that types into a `SetCell` after
   a click (which selects the field on focus) proves it replaces rather than appends when run on macOS.

48. **`position: sticky` and `scrollIntoView` need scroll room that exists, and a step's own focus must land
   synchronously.** #439: `planner-reach.mjs` failed at 390×650 because (1) `.today` had no `padding-bottom`
   reserving space for the on-screen-keyboard inset (`--kb`), so once content fit the screen there was no
   scrollable overflow for `.tt-bar`'s `position: sticky; bottom: var(--kb)` or `.tt-say`'s `scrollIntoView`
   to push against — sticky never moves off its static position without real overflow; and (2) `TodayTalk`'s
   `go()` focused the new step's heading via `requestAnimationFrame`, a race that could still be pending when
   a tap (or Playwright's `.focus()`) landed on the step's own text box right after the step opened, so the
   deferred callback fired afterwards and stole focus back. Rule: any flex/scroll area meant to clear a
   keyboard gets its own `padding-bottom: var(--kb, 0px)` (the existing `#309`/`.lg-body` pattern); a step
   change's own-element focus goes in a `useLayoutEffect` keyed on the step, not a `requestAnimationFrame` or
   effect that can still be pending when something else grabs focus next. Check: `scripts/e2e/planner-reach.mjs`
   at 390×650 with the keyboard open.

49. **A new wall-clock-relative progression rule breaks every fixture dated near "now," not just old
   ones.** #462 added `applyComeback`, comparing a lift's last session to the real current date via a
   `now: Date = new Date()` default on `prescribeExercise`. `npm test` immediately went red in 8
   unrelated tests across `effortAware444`, `gearRebuild`, `lbLoadPrecision`, `progression` and the
   36-session rotation in `rangeChangeLoad139` — every fixture whose history ended more than ~10-20 days
   before the real date the suite happened to run on (some fixtures used dates "close to today" when
   written, which drifts further from real `now` every month; others used fixed past dates with a small
   gap between sessions, so a tiny median made the 10-day floor the active threshold against a huge
   real-world gap). None of these were comeback tests — they just called `prescribeExercise`,
   `liveExercises`, `liveAdapted` or `progressionLines` without passing `now`, so the default silently
   picked up whatever day the suite ran on. Rule: before merging any date-aware rule into progression,
   run the full suite, not just the new test file — a passing new test proves nothing about fixtures it
   doesn't touch. Any test exercising 2+ sessions through these functions must pass an explicit `now`
   pinned close to its own fixture's dates; a bare default is only safe for real production calls, where
   "now" and "today" are the same thing by construction. Check: `npm test` clean on the final SHA, not
   just the new test file.

50. **A status comment claiming a fixture was updated is not proof it was.** #395's own "merged" comment
   said "The round-trip fixture now has feedback, a non-null `pausedAt` and a non-zero `pausedMs`," but
   `git log` on `tests/storage.test.ts` and `tests/fixtures/v1-state.json` showed neither file had been
   touched for those fields since the initial commit — the claim was never actually true on `main`. The
   other half of the same issue (the safety-copy-failure fix) really was shipped and later refined by
   `#412`, so the comment read as credible. Rule: before treating an issue as partially or fully done from
   its own comments, check the claim against `git log -- <file>` / the actual diff, not just the prose.
   Check: a comment that names specific fields or behavior gets a one-line `grep`/`git log` check on the
   named file before the issue's remaining scope is trimmed on the strength of that comment alone.

51. **Two `Sheet`s open at once fight over `inert`, and a `getByRole('dialog', ...).click()` just hangs.**
   #477 added a restore-confirm `ConfirmSheet` that could be mounted alongside an already-open `SettingsSheet`
   (both are `Sheet`s). `Sheet`'s own effect marks every DOM sibling outside itself `inert` while open; with
   two `Sheet`s as siblings, each one's effect fights the other's, and whichever loses stays `inert`
   forever — a button inside it resolves in the accessibility tree but Playwright's click retries "element
   is inert" until the 30s timeout, with no assertion failure to point at the cause. `end-workout.mjs` and
   `usage-events.mjs` (restoring a backup from Settings) both hit this. Rule: this codebase renders exactly
   one `Sheet` at a time — a new one `setSheet`s over the old one (e.g. `startOver` replacing `settings`)
   rather than stacking; an independent piece of state (like `pendingRestore`) that can show a `Sheet` while
   another `Sheet`'s `sheet.kind` condition is still true must add `!thatState &&` to the older one's render
   guard. Check: grep the diff for every new `<Sheet`/`<ConfirmSheet` render condition and confirm no other
   `Sheet`-rendering condition can be true at the same time; if two must coexist logically, one guards the
   other out rather than both mounting.

52. **Growing the catalog can expose generator bugs that were never about the data.** #472 (62 → 215
   exercises) turned up two real day-builder gaps that the smaller catalog just never happened to
   trigger: no hard rule that every asked muscle gets covered before any muscle doubles (#478), and the
   seeded shuffle's tie-order between two otherwise-equal exercises depends on the whole candidate
   pool's size, not just those two exercises (#479). Both were confirmed with scripted, exhaustive
   searches against the live generator (every equipment/length/goal/experience combo tried) before
   concluding they were real bugs and not a tagging mistake in the new data.
   Rule: when a data-only change rebaselines existing tests, don't assume every red test is just a
   fuller/different pick — verify each one against the live generator output first. A red test that
   stays red across every variant tried is a generator bug: file it as its own issue, leave the test
   red with a `KNOWN RED (#issue)` comment naming why, and don't fix it inside the data story. Check:
   the PR names which tests were rebaselined (verified fuller/different output) vs. left red-and-linked
   (confirmed unfixable without touching generator logic).

53. **A duplicate-import check that only matches names/tokens misses the real duplicates.** An
   opus-tier review of #472 at `7ff23b8` FAILed the branch's first pass: several promoted entries were
   byte-identical in substance to a built-in or to each other despite differently-worded, even
   opposite-implying names (`straight-arm-dumbbell-pullover`/`bent-arm-dumbbell-pullover` had identical
   instructions despite opposite names; `leg-curl`/`lying-leg-curls`/`standing-leg-curl` were a
   triplicate); a few more had instructions copy-pasted from an unrelated movement pattern (triceps
   extensions reading like pushdowns, upright rows reading like bent-over rows) or a name implying an
   unsafe variant the instructions didn't describe (`wide-grip-rear-pull-up`). None of this was caught
   by id/name dedup, because the duplication was in the instructions text and tagging, not the slug.
   Rule: a promotion/import pass checks instructions text for near-duplicates across the whole set
   (not just ids/names), and spot-reads a sample of instructions against their own name and pattern,
   not just that every field is non-empty.
   Check: the PR lists, per dropped or rewritten entry, which built-in or sibling entry it duplicated
   and how the fix differs it (or why dropping was correct instead).
54. **Dropping duplicate catalog entries reshuffles the generator's pool-order tie-breaks, and the
   side effects can be worse than cosmetic.** Fixing #472's review findings (dropping 11 duplicates,
   rewriting ~24 others) shifted array positions throughout `exercises.ts`, which flipped several
   generator tie-breaks unrelated to the specific entries touched: a Chest slot's pullover pick flipped
   direction depending on profile; a Full Body day started filling two Core-pattern exercises instead
   of the generator's usual one (no hard cap exists outside the named split days); and critically, one
   gym profile's Upper A day lost enough Dumbbell-equipment variety that a hotel/travel equipment
   override now blocks the whole day (`0 of N sets`) where it used to adapt partially. The first two are
   cosmetic rebaselines; the third is a real, user-visible regression in equipment adaptability that a
   pure "does `npm test` pass" check would not surface as a problem, only as a different fingerprint.
   Rule: after any catalog dedup/rewrite, besides rebaselining the red tests, specifically re-check
   every profile/day this story touches under every `EquipmentChoice` (`home`, `hotel`, `bodyweight`,
   etc.), not just the saved setup — a day that fully blocks under a reduced-equipment override is a
   product regression even when every unit test still passes once rebaselined.
   Check: the PR names any day/profile that changed `feasibility.status` (not just its exercise picks)
   under a non-saved equipment choice, and flags it to product rather than silently rebaselining past it.

55. **Re-promoting held-out entries moves the generator's picks even when every kept entry is correct.**
   #490 re-added 84 entries; the #211 sweep (green on main) went red (#478) and 269 saved-gym days
   went from a partial day to `0 of N sets` under hotel/bodyweight/bands (#498).
   Rule: run the equipment-override sweep (saved/home/hotel/bodyweight/bands per profile/day) on main
   and on the branch, and put the row counts in the PR; file generator causes, do not rebaseline past them.
   Check: `docs/review/490-content-safety-pass.md` lists the sweep and its counts.

56. **A timer that starts when the UI opens races anything the device does first.** #506: the voice
   sheet's 2 s silence timer and 5 s stall watchdog started on mount, so on an iPhone they ran out
   behind the permission prompt and before people began talking; Krishna needed 2–3 taps in the gym.
   The fake recognizer in e2e fired nothing on start, so every test passed.
   Rule: a timeout that waits on a browser/device service starts from that service's own "ready"
   event (`onstart`, `onaudiostart`, `loadeddata`), and a slow start offers Try again, never a
   session-long block. Fakes model the real delay.
   Check: the e2e has a slow-start case (ready event a few seconds after the tap) that fails on the old code.

57. **Playwright's installed clock keeps flowing in real time.** #510: the e2e tapped "Rest over" to stop
   the 1 s repeat chime, but `locator.click()` waited for the flashing bar to settle for over a second of
   real time, so the repeat fired first and the test blamed the app.
   Rule: after `page.clock.install()`, a check about a sub-second window acts with `dispatchEvent` or
   `pauseAt`, never an actionability-waiting `click()`, and moves time only with `runFor`.
   Check: `scripts/e2e/rest-cue-510.mjs` taps the bar with `dispatchEvent('click')`.

58. **An instant `isVisible()` after `page.evaluate()` races React.** The #507 slow-start check fired the
   fake `onstart` with `evaluate` and then sampled the prompt once with `isVisible()`. The state update
   lands outside a React event, so the render is scheduled; in WebKit under CI load it had not painted
   yet (~1 in 20 runs) and turned `main` red on 0b91f65.
   Rule: a positive check right after an event fired from `evaluate` waits for the element
   (`locator.waitFor({ timeout })`), never a one-shot `isVisible()`. One-shot is fine only for "still
   showing" or "not showing" checks.
   Check: `scripts/e2e/voice-plan-426.mjs` slow-start waits for the listening prompt; 20 WebKit runs pass.

59. **Hiding an action breaks every e2e that relied on it.** #512 (D3) hid the Today dock once today's
   workout is done. Ten e2e scripts started a second workout on the same day through that dock and went
   red; a first fallback through Plan's View dead-ended because that sheet has no Start. A next-day
   fallback that reloaded the page also dropped notice-kinds' injected `__failSaves` switch.
   Rule: before hiding an action, grep `scripts/e2e/` for every caller and check each flow still has a
   way forward in the app (here a described day brings the dock back). A helper that reloads re-applies
   any `window.__*` switch the test set.
   Check: the full `npm run e2e` passes on the branch before review; `today-done-512.mjs` covers the dock.
60. **Folding rows and shortening copy move e2e ground truth.** #513 folded later planned sets into
   "+N sets" and made the coach line one line. Readers that took every `button.lg-li` read the fold row
   as a set, `onCard` taps on Set 3/4 found nothing, and a keyboard-band check passed on main only
   because a two-line coach line pushed the card below a synthetic 344 px pan. Separately,
   `git stash -- src` with nothing to stash followed by `git stash pop` popped another worktree's
   stash (the stash list is shared across worktrees).
   Rule: row readers exclude `.lg-li--more` and open the fold before reading or tapping a set; a fake
   viewport pan never goes past the focused field's own top. Never pair `git stash` and `git stash pop`
   in one command: check `git stash list` or use `git checkout <ref> -- <path>` to compare.
   Check: `logger-polish-513.mjs` covers the fold; the full `npm run e2e` passes before review.

61. **A sticky bar with a gradient lets the card behind it show through, and a literal colour does not follow a theme.**
   #484: the Today dock faded to transparent, so the "Not backed up yet" card sat half under it with
   text on text, in both themes. A scroll-to-end assertion passed vacuously because the card was far
   above the viewport; raw `#fff` and `rgba(20,26,26,a)` literals ignore a token swap.
   Rule: a sticky bar is solid, with its fade above it; overlap is asserted by comparing the dock's
   pixels with and without the card visible. Colours read tokens (`--ink-rgb` for faint ink); a new
   literal in CSS or SVG needs a token.
   Check: `today-backup-overlap-484.mjs` and `dark-mode-484.mjs`; `DESIGN.md` section 14.

62. **Removing work from a generated day frees slots that something else fills.** Taking the pulling moves off
   the Push day (audit 2026-12-20) first let a four-muscle bodyweight press take the freed slots in a full gym.
   A one-line filter on the pool moves 100+ snapshot cases, so check what fills the gap, not only what left.
   Rule: after a pool filter, print the day for every kit and length (`tests/shipFixAudit.test.ts` sweeps 500+
   Push days for "no pulling, always a triceps move"), and rebaseline the "identical to main" fixtures only
   when every changed case is a day the change was meant to reach. Check: `WRITE_FIXTURE=1` runs, then a diff
   of changed keys shows Push days (and swap lists, for the Replace change) only.
63. **A pinned bar that is reused as a plain button row keeps its z-index.** The coach's answer card reused
   `.tt-bar`, and `position: static` did not drop its `z-index` (a grid item still honours it), so its buttons
   painted over the Today dock. Rule: a modifier that un-pins a bar resets `z-index: auto` too. Check:
   `scripts/e2e/ship-fix.mjs` screenshots the card at 360x780.

64. **Use a different starting day when testing a named workout request.** A Push request tested on
   Push passed even when the parser only read the time. On a today-only Pull day, the same request kept
   the pulling exercises, and the coach's answer used the saved slot's name. Check the generated
   exercise list and compare the answer's day name with the Today hero after a switch.
65. **A rapid second tap can reach a control that the first tap just opened.** In Chromium, the second
   Replace click hit the first substitute, and a second Log click skipped rest. Check that opening Replace
   leaves the exercise list unchanged, picking a substitute leaves the logger out of edit mode, and logging
   leaves the rest clock running.
66. **A number field is tested key by key, and a dated card on more than one weekday.** The 2026-12-20 QA
   found three P1s every `fill`-based e2e and Monday-only check missed: typing 1, 0, 0, 0 kept 100 and
   copied it to later sets; in History, Backspace on a logged 6 snapped back (the store refuses 0), so 8
   saved 68; and Today's first-week card marked pre-signup days missed and disagreed with Plan's strip on
   any day but Monday. Rule: a refused typed key is refused as a whole, a correction box holds a blank
   draft until blur, and the week card reads the strip's rule (today is the slot up next). Check:
   `tests/qaP1.test.ts`, plus `pressSequentially`/Backspace and a Sun, Mon and Wed fixed clock in browser checks.
67. **Open-then-save, thousands commas, an open screen at midnight, and a full list each need their own check.**
   The 2026-12-25 Nutrition QA found four P1s that passed every unit test: "1,500" saved as 2 kcal, saving a
   +25 g protein entry unchanged added 100 kcal, the open sheet stayed on yesterday past midnight, and
   deleting a saved meal showed its Undo only on another screen (and the 100-meal limit dropped the typed
   meal). Rule: an edit saved unchanged stores what it loaded; "1,500" is 1500; a screen showing today
   follows the date; a refused save keeps the form; a delete note shows where the tap was. Check:
   `tests/nutritionLog.test.ts` and the midnight block of `scripts/e2e/nutrition.mjs` (`clock.install` +
   `fastForward` with the sheet open).

## Recurring edge cases (put the relevant ones in every brief)

- **Sessions:** running vs not started; a swap mid-session; finishing early; a session open across midnight; legacy records without newer fields.
- **Gear:** saved setup vs today-only (Travel gym, Bodyweight, Bands); gym kit with a stale stored rack; no-gear profiles (saved setup is bodyweight).
- **Time:** shorter and longer than the saved length; 15/20 min floors; ≈ when under half.
- **Days:** planned vs described; empty days; Limited must name its reason.
- **Data:** older data without a new field; export/restore round trip; validate rejects bad values.
- **Offline:** first visit then offline; a new deploy replacing cached assets; photos never loaded online.
- **Phones:** 390×844 and 360×780; a 650px-tall visible area (iPhone Chrome); keyboard open; iPhone Home Screen app has its own storage.

## Efficiency

- Reviewers should reuse committed sweep tests instead of rewriting sweep scripts each round. When a
  reviewer's probe finds a bug, turn the probe into a test in the fix.
- Briefs should point to this file and `AGENTS.md` instead of repeating global constraints in full.
