import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { EXERCISES } from '../src/data/exercises.ts';
import { adaptWorkout, todayGlance } from '../src/lib/adapt.ts';
import { defaultConstraints } from '../src/lib/constraints.ts';
import { buildPlan } from '../src/lib/generator.ts';
import { planSlots, slotProgram } from '../src/lib/sequence.ts';
import type { Profile } from '../src/types.ts';

const base: Profile = {
  name: 'K', goal: 'Build Muscle', experience: 'Beginner', daysPerWeek: 5,
  equipment: ['Dumbbell'], support: [], exclusions: [], loads: { Dumbbell: [10, 15, 18] }, unit: 'kg',
};
const dumbbells = { ...base, daysPerWeek: 3 };
// Dumbbells now have a calf raise (#174); a kettlebell-only Legs day still has no calf work.
const kettlebell: Profile = { ...base, daysPerWeek: 3, equipment: ['Kettlebell'], loads: {} };
const bodyweight = { ...base, equipment: [], loads: {} };
// #504: a bodyweight Pull day rows in a door frame now. With both no-bar back moves excluded it has no
// pull at all, the catalog's one remaining Not enough Pull day.
const NO_BAR_PULLS = ['door-frame-row', 'prone-y-t-w-raise'];
const noBarPulls = { ...bodyweight, exclusions: NO_BAR_PULLS };
const barbell: Profile = { ...base, equipment: ['Barbell'], loads: {} };
const fullGear: Profile = { ...base, equipment: ['Dumbbell', 'Barbell', 'Cable', 'Machine'], support: ['Bench', 'Rack', 'Pull-up bar'] };
// Every curl excluded: Pull loses its biceps exercises, and Allow offers each curl back.
// #472 added Bent Over Two-Dumbbell Row, another back move for this kit: it plans Dumbbell Row 4,
// Bent Over Two-Dumbbell Row 4, Rear Delt Fly 4, Russian Twist 3, about 39 min at honest rest (#132),
// with one core exercise by the split-day cap (#190) and no biceps move for this kit. That is more
// than half of 45 min, so no count gap shows (#67), only the missing biceps.
const noCurls = { ...dumbbells, sessionMinutes: 45, exclusions: EXERCISES.filter((e) => e.pattern === 'elbow_flexion').map((e) => e.id) };

const programFor = (who: Profile, name: string) => {
  const slot = planSlots(buildPlan(who)).find((item) => item.name.startsWith(name));
  assert.ok(slot, name);
  return slotProgram(who, slot, []);
};
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};
/** (#297) Plan's status chip: tone and words, null when Ready. */
const planChipOf = (html: string) => /<span class="plan-chip plan-chip--(\w+)">([^<]+)<\/span>/.exec(html);
const rowStats = (html: string) => plain(html).match(/Today [^·]*?(\d+) exercises? · (\d+) sets?(?: · (≈?\d+) min)?/);

test('slotProgram carries the slot feasibility without padding the session', () => {
  const legs = programFor(kettlebell, 'Legs');
  assert.equal(legs.feasibility?.status, 'limited');
  assert.ok(legs.feasibility?.coverage.some((item) => item.id === 'calf' && !item.satisfied));
  assert.ok(legs.feasibility?.alternatives.some((item) => item.label === 'Add Machine'));

  const pull = programFor(noBarPulls, 'Pull');
  assert.equal(pull.feasibility?.status, 'infeasible');
  assert.equal(pull.exercises.length, 0, 'never invents a workout');

  // #504: no bar is a door-frame row, never a faked vertical pull, and the day says it is Limited.
  const noBar = programFor(bodyweight, 'Pull');
  assert.equal(noBar.feasibility?.status, 'limited');
  assert.equal(noBar.exercises[0].exerciseId, 'door-frame-row');
  assert.ok(!noBar.exercises.some((exercise) => EXERCISES.find((e) => e.id === exercise.exerciseId)?.pattern === 'vertical_pull'));

  const curls = programFor(noCurls, 'Pull');
  assert.ok(curls.feasibility?.alternatives.some((item) => item.kind === 'allow-exercise'));

  const ready = programFor(fullGear, 'Push');
  assert.equal(ready.feasibility?.status, 'ok');
  assert.deepEqual(ready.feasibility?.alternatives, []);
});

async function withServer<T>(run: (load: (path: string) => Promise<Record<string, unknown>>) => Promise<T>) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try { return await run((path) => server.ssrLoadModule(path)); } finally { await server.close(); }
}

function screens(Today: unknown, Plan: unknown, who: Profile, name: string) {
  const program = programFor(who, name);
  const adapted = adaptWorkout(program, defaultConstraints(who), who.exclusions, who.goal);
  const now = new Date('2026-11-04T10:00:00.000Z');
  const today = renderToStaticMarkup(createElement(Today as never, { profile: who, program, adapted,
    equipment: 'home', adjusted: false, history: [], current: null, now, onPreview: noop, onAdjust: noop,
    onWhy: noop, onRestore: noop, onOpenSettings: noop, onOpenExercise: noop, onReviewChange: noop }));
  const planHtml = renderToStaticMarkup(createElement(Plan as never, { profile: who, program, today: todayGlance(adapted, null),
    todayIds: adapted.exercises.map((exercise: { exerciseId: string }) => exercise.exerciseId), history: [],
    unit: 'kg', onOpenSettings: noop, onViewDay: noop, onOpenLibrary: noop }));
  return { today, plan: planHtml, adapted };
}

test('Today and Plan show Limited and Not enough with alternatives, and nothing for Ready', async () => {
  await withServer(async (load) => {
    const { default: Today } = await load('/src/screens/TodayScreen.tsx');
    const { default: Plan } = await load('/src/screens/PlanScreen.tsx');

    // (#297) Today keeps the full FeasibilityNote (line, reason, alternatives); Plan carries a short chip
    // with the same reason words and the honest stats, never the alternative buttons.
    const limited = screens(Today, Plan, kettlebell, 'Legs');
    assert.match(plain(limited.today), /Limited session · no calf work/);
    assert.match(limited.today, /<button[^>]*>Add Machine<\/button>/);
    // #472 added Lunge Pass Through, a Kettlebell hamstring move that now takes one of the day's
    // slots: 12 sets at 34 min, not 13 at 35.
    assert.match(plain(limited.today), /34 min/);
    assert.match(plain(limited.today), /12 sets/);
    assert.deepEqual([...(planChipOf(limited.plan) ?? [])].slice(1), ['limited', 'Limited · no calf work'], 'Plan chip');
    assert.doesNotMatch(limited.plan, /Add Machine|feasibility__alt/, 'Plan shows no alternatives');
    assert.match(plain(limited.plan), /12 sets? · 34 min/);

    const none = screens(Today, Plan, noBarPulls, 'Pull');
    assert.match(plain(none.today), /Not enough equipment · no pulling or biceps curls/);
    assert.match(plain(none.today), /No pull exercise can be performed with the selected equipment and exclusions\./, 'reason is visible');
    assert.match(none.today, /<button[^>]*>Allow Door-Frame Row<\/button>/);
    assert.deepEqual([...(planChipOf(none.plan) ?? [])].slice(1), ['none', 'Not enough equipment'], 'Plan chip');
    assert.doesNotMatch(none.plan, /Allow Door-Frame Row|Add Pull-up bar|feasibility__alt/, 'Plan shows no alternatives');
    // The empty day's own row states no minutes (#200); the header's "usual" line still may.
    assert.equal(rowStats(none.plan)?.[3], undefined, 'no minutes in an empty day row');
    // (#430) The centre button is Ask in every state; Preview is the start, and it is off for an empty day.
    assert.equal(none.adapted.exercises.length, 0, 'an empty workout');
    assert.match(none.today, /<button[^>]*disabled=""[^>]*>Preview workout/);

    const curls = screens(Today, Plan, noCurls, 'Pull');
    assert.match(curls.today, /<button[^>]*>Allow [^<]+<\/button>/);
    assert.match(plain(curls.today), /Limited session · no biceps work 4 exercises fit\. No biceps exercise is possible with these constraints\./, 'reason under the line');
    assert.deepEqual([...(planChipOf(curls.plan) ?? [])].slice(1), ['limited', 'Limited · no biceps work'], 'Plan chip');

    // #472 added enough Kettlebell press/triceps variety that a Kettlebell-only Push day is Ready
    // now. The catalog's only Machine pull move is Smith Machine Upright Row, and #490's review
    // round 1 re-tagged it Shoulders-first like every other upright row (it is a shoulder lift, not
    // a back pull), so a Machine-only Pull day has no pulling or biceps exercise at all: infeasible
    // again, as it was under #472's hold-out, though it still offers the same five alternatives
    // (docs/review/490-content-safety-pass.md, "Review round 1 fixes"). #504: a Machine-only kit has no
    // Back-first loaded row, so the door-frame row fills its Pull day; with both no-bar back moves
    // excluded it is infeasible again and offers them back beside the gear.
    const thinPush: Profile = { ...base, daysPerWeek: 3, equipment: ['Machine'], loads: {}, sessionMinutes: 60, exclusions: NO_BAR_PULLS };
    assert.equal(programFor({ ...thinPush, exclusions: [] }, 'Pull').feasibility?.status, 'limited');
    const push = screens(Today, Plan, thinPush, 'Pull');
    assert.equal(programFor(thinPush, 'Pull').feasibility?.status, 'infeasible');
    assert.equal(programFor(thinPush, 'Pull').feasibility?.alternatives.length, 5);
    assert.equal(programFor(barbell, 'Push').feasibility?.status, 'ok');
    // Today shows three alternative chips and More; Plan shows one chip and no alternatives.
    assert.equal((push.today.match(/class="feasibility__alt"/g) ?? []).length, 3);
    assert.match(push.today, /<button[^>]*>More in Equipment<\/button>/);
    assert.equal((push.plan.match(/feasibility__alt|More in Equipment/g) ?? []).length, 0);
    assert.equal(planChipOf(push.plan)?.[1], 'none');

    const ready = screens(Today, Plan, fullGear, 'Push');
    assert.doesNotMatch(plain(ready.today), /Limited session|Not enough equipment|Add |Allow /);
    assert.equal(planChipOf(ready.plan), null, 'Ready day has no Plan chip');
  });
});

type El = { type: unknown; props: { children?: unknown; onClick?: () => void; [key: string]: unknown } };
const elements = (value: unknown): El[] =>
  Array.isArray(value) ? value.flatMap(elements)
    : value && typeof value === 'object' && 'props' in value
      ? [value as El, ...elements((value as El).props.children)]
      : [];

test('each alternative does what it says; Allow only previews, Confirm saves, Cancel changes nothing', async () => {
  await withServer(async (load) => {
    const { default: FeasibilityNote } = await load('/src/components/ui/FeasibilityNote.tsx');
    const { ConfirmChange } = await load('/src/screens/Sheets.tsx');
    // A day with no pressing move left (every Kettlebell and no-gear press excluded, #472 added
    // enough Kettlebell/bodyweight press variety that excluding just one no longer does it):
    // more than three fixes on offer, one per excluded exercise that would restore the coverage.
    const noPress = EXERCISES.filter((e) => ['horizontal_push', 'vertical_push'].includes(e.pattern) &&
      (e.equipment === 'Kettlebell' || e.equipment === 'Bodyweight')).map((e) => e.id);
    const thin: Profile = { ...base, daysPerWeek: 3, equipment: ['Kettlebell'], loads: {}, sessionMinutes: 60, exclusions: noPress };
    const feasibility = programFor(thin, 'Push').feasibility!;
    let settings = 0;
    const reviews: { title: string; detail: string; patch: { exclusions?: string[] } }[] = [];
    const node = (FeasibilityNote as (p: object) => unknown)({ feasibility, profile: thin,
      onOpenSettings: () => { settings += 1; }, onReviewChange: (change: never) => reviews.push(change) });
    for (const button of elements(node).filter((el) => el.type === 'button')) button.props.onClick?.();
    const shown = feasibility.alternatives.slice(0, 3);
    const allow = shown.filter((a) => a.kind === 'allow-exercise');
    const more = feasibility.alternatives.length > 3 ? 1 : 0;
    assert.equal(more, 1, 'fixture has hidden alternatives');
    assert.equal(settings, shown.length - allow.length + more, 'Add X and More in Equipment open equipment settings');
    assert.equal(reviews.length, allow.length, 'Allow X opens a preview, it saves nothing');
    const [first] = reviews;
    assert.match(first.title, /^Allow .+ again\?$/);
    assert.match(first.detail, /future workouts/);
    assert.deepEqual(first.patch.exclusions, thin.exclusions.filter((id) => id !== allow[0].exerciseId));

    const saved: unknown[] = [];
    let cancelled = 0;
    const confirm = (ConfirmChange as (p: object) => unknown)({ change: first,
      onConfirm: (patch: unknown) => saved.push(patch), onCancel: () => { cancelled += 1; } });
    const [ok, cancel] = elements(confirm).filter((el) => el.type === 'button');
    cancel.props.onClick?.();
    assert.deepEqual(saved, [], 'Cancel changes nothing');
    assert.equal(cancelled, 1);
    ok.props.onClick?.();
    assert.deepEqual(saved, [first.patch], 'Confirm removes only that exclusion');
  });
});

test('an empty Not enough day points to equipment, not Adjust today', async () => {
  await withServer(async (load) => {
    const { default: Today } = await load('/src/screens/TodayScreen.tsx');
    const { default: Plan } = await load('/src/screens/PlanScreen.tsx');
    const { today } = screens(Today, Plan, noBarPulls, 'Pull');
    const empty = today.match(/<div class="empty-state"[\s\S]*?<\/div>/)?.[0] ?? '';
    assert.doesNotMatch(empty, /Adjust today/);
    assert.match(plain(empty), /Your equipment can’t cover pulling or biceps curls yet\. Add gear to fill this day\./);
    assert.match(empty, /<button[^>]*>Edit equipment<\/button>/);
  });
});
