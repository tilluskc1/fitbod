# Shared story contract (AS-* stories)

Revision AS-2026-11-06-r3. Every `AS-*` issue on Project 11 obeys this file in addition to its own body.

## Product contract
Owner decisions (2026-10-29): Supabase database, Vercel hosting/functions, Gemini Flash-Lite preferred (or an eligible free model during synthetic testing). These decisions supersede historical no-backend/no-accounts/no-cloud restrictions; retain offline logging and portable export. **Status (2026-11-08, #270):** the cloud track is parked until the owner restarts it; until then no shipped feature depends on a server (`PRODUCT.md`, Hard constraints). Program sessions continue in sequence after missed days, without catch-up volume. Finishing shortened work may advance that sequence, but never satisfies an unmet original exercise progression target. Preserve the approved Today v7 light mint design (owner-approved 2026-11-06, #142): https://claude.ai/artifact/22N6X72VCQw3tAEua8sUJ1 version 1794005807-b89c. It replaces the earlier charcoal/lime design. Owner-approved departures from the reference shot: square set-blocks instead of cups, navy text on the blue card, no search or Upgrade on Today, coach / session / lead-lift cards, and a floating white nav pill with a lime Start in the centre.

## Implementation guardrails
Reuse existing session, validation, persistence and training modules. No generator/storage rewrite by default, no UI redesign beyond the approved Today v7 stories (UI7-*), no catalog expansion. Preserve logged actuals and canonical kilograms; distinguish each/total loads and reps/seconds. Never transfer loads between exercise variants, invent weights or exercise IDs, or diagnose pain. New variants need calibration. Relevant regression tests plus existing test/build/lint checks are required; document unavailable checks. Validate touched flows at 390×844 and 360×780.

## Verification and readiness
Reviewed baseline: main at 8ca1b5d2fc5519e60838e7cd137852f933a18f44 on 2026-10-29. All 58 existing Node tests passed in an isolated source copy. Build, lint, browser, physical-device, deployed-build correspondence and live provider checks were not run in this readiness pass. Re-run checks on the implementation branch; this is a specification, not a claim the feature works.
**Readiness means:** the specification can be picked up after its blockers, not that the feature has shipped. Check the current branch and reproduce the relevant path before changing code. Do not import changes from an unrelated public prototype.

## Which checks to run
Applies to every change, not only `AS-*` stories. CI never changes with this rule: the required `checks` status runs all unit tests, lint, build and all four e2e groups on every pull request, and nothing merges until it is green on the final commit. The rule below only sets what the author runs before pushing and whether a QA pass is required. State the class and the reason in the pull request.

**Major revamp** if the change touches any of: shared storage or migration, session, progression, plan generation, the service worker or offline, shared data types (`src/types.ts`), app-wide layout or navigation (bottom nav, rest dock, global styles), a stored data shape, dependencies, build, or CI; or if it is a redesign or a new screen. Size is only a hint: more than about 8 files or 300 changed lines usually means major. Unsure means major. A small fix that grows into any of these becomes major.

**Small fix** (everything else), before pushing:
1. The tests for the touched code and every test that imports it (`grep -l <module> tests/*.test.ts`, then `node --test <files>`), plus a new test that fails without the fix.
2. `npm run lint` and `npm run build`.
3. The related e2e scripts, after the build: `node scripts/e2e/<name>.mjs`. Find them by grepping `scripts/e2e/*.mjs` for the component, screen or visible text, since many are named by issue number. If none covers the change, write "no e2e covers this" in the pull request.
4. Anything visible: look at it at 390×844 and 360×780.

**Major revamp**, before pushing: `npm test`, `npm run lint`, `npm run build`, and all e2e groups (`npm run e2e`, or `npm run build` then `node scripts/e2e/groups.mjs 0` to `3`). Then a QA pass by someone other than the author, each item marked pass or fail in the pull request, at 390×844, 360×780 and 390×650, plus one real iPhone with the app added to the home screen when one is available (say so when not):
1. First run: onboarding, pick equipment, get a plan.
2. Start a workout, log a set, see the rest timer, finish; history shows one record.
3. Reload mid-workout: it resumes with nothing lost.
4. Offline: the installed app still opens and logs.
5. Backup: export, then restore in a clean browser.
6. Every tab (Today, Plan, Progress, Coach) in light and dark mode.
7. At each size: no sideways scroll, no cut-off text, buttons easy to tap, the bottom nav and rest dock cover nothing.
8. Review the CI screenshots for all three sizes (linked in the `checks` comment on the pull request) and call out anything wrong.
