import assert from 'node:assert/strict';
import test from 'node:test';
import { EXERCISES, exerciseById } from '../src/data/exercises.ts';
import { adaptWorkout } from '../src/lib/adapt.ts';
import type { Constraints } from '../src/lib/adapt.ts';
import { defaultConstraints } from '../src/lib/constraints.ts';
import { buildPlan, generateWorkout } from '../src/lib/generator.ts';
import { liveAdapted } from '../src/lib/liveProgression.ts';
import { canLead, describePrescription, isCompound, repRangeFor } from '../src/lib/progression.ts';
import type { Prescription } from '../src/lib/progression.ts';
import { rankedReplacements } from '../src/lib/replacements.ts';
import { planSlots, todayProgram } from '../src/lib/sequence.ts';
import { NO_PICKS, pickConstraints, pickPreview, togglePart } from '../src/lib/switchPick.ts';
import type { MuscleGroup, Profile } from '../src/types.ts';

// #504 (Coach, 2026-12-02): the two pulls that need no bar. The door-frame row fills the row slot
// only; the prone Y-T-W raise is an accessory only. Neither fills the vertical-pull slot.
const KITS = {
  gym: { equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell'], support: ['Bench', 'Rack', 'Pull-up bar', 'Dip bars', 'Box', 'Ab wheel'] },
  home: { equipment: ['Dumbbell'], support: ['Bench'] },
  machines: { equipment: ['Machine', 'Cable'], support: [] },
  kettlebell: { equipment: ['Kettlebell'], support: [] },
  bodyweight: { equipment: [], support: [] },
  bar: { equipment: [], support: ['Pull-up bar'] },
};
const profileOf = (kit: keyof typeof KITS, extra: Partial<Profile> = {}) =>
  ({ goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 3, unit: 'kg', sessionMinutes: 60, ...KITS[kit], exclusions: [], loads: {}, ...extra }) as unknown as Profile;
const door = exerciseById('door-frame-row')!;
const ytw = exerciseById('prone-y-t-w-raise')!;
const REAL_PULLS = new Set(['horizontal_pull', 'vertical_pull', 'pullover']);

test('#504: both need nothing, are bodyweight, and train back', () => {
  for (const exercise of [door, ytw]) {
    assert.deepEqual(exercise.needs, [], exercise.id);
    assert.equal(exercise.equipment, 'Bodyweight', exercise.id);
    assert.equal(exercise.muscles[0], 'Back', exercise.id);
  }
  assert.deepEqual(door.muscles, ['Back', 'Biceps', 'Shoulders']);
  assert.deepEqual(ytw.muscles, ['Back', 'Shoulders']);
});

test('#504: the door-frame row is a row, never a vertical pull, and its instructions name the frame, never the door', () => {
  assert.equal(door.pattern, 'horizontal_pull');
  assert.deepEqual(door.secondaryPatterns, ['elbow_flexion']);
  assert.ok(![door.pattern, ...(door.secondaryPatterns ?? [])].includes('vertical_pull'));
  assert.match(door.instructions, /never the door or handle/);
  assert.deepEqual([repRangeFor(door).min, repRangeFor(door).max], [10, 15]);
});

test('#504: the Y-T-W raise is an accessory: no pull pattern, not compound, never leads, 12-20 reps', () => {
  assert.ok(!REAL_PULLS.has(ytw.pattern) && !(ytw.secondaryPatterns ?? []).some((pattern) => REAL_PULLS.has(pattern)));
  assert.equal(isCompound(ytw), false);
  assert.equal(canLead(ytw), false);
  assert.deepEqual([repRangeFor(ytw).min, repRangeFor(ytw).max], [12, 20]);
});

test('#504: the Y-T-W raise is never offered in place of a real row, pulldown or pull-up; replacing it may offer a real row', () => {
  for (const kit of Object.keys(KITS) as (keyof typeof KITS)[]) {
    const profile = profileOf(kit);
    for (const exercise of EXERCISES.filter((item) => REAL_PULLS.has(item.pattern))) {
      assert.ok(!rankedReplacements(exercise, profile, [], 50).some((item) => item.id === ytw.id), `${kit}: ${exercise.id}`);
    }
  }
  assert.ok(rankedReplacements(ytw, profileOf('bodyweight'), [], 50).some((item) => item.id === door.id));
});

test('#504: where a loaded back row exists, neither no-bar pull is generated', () => {
  for (const kit of ['gym', 'home', 'machines', 'kettlebell'] as const) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
    const profile = profileOf(kit, { daysPerWeek });
    buildPlan(profile).forEach((day, index) => {
      const ids = generateWorkout(profile, day, index, []).exercises.map((exercise) => exercise.exerciseId);
      assert.ok(!ids.includes(door.id) && !ids.includes(ytw.id), `${kit} ${daysPerWeek}d ${day.name}: ${ids.join(',')}`);
    });
  }
});

test('#504: with no gear, the door-frame row carries a pull day; the Y-T-W raise alone never does', () => {
  for (const daysPerWeek of [3, 5, 6]) {
    const profile = profileOf('bodyweight', { daysPerWeek });
    const days = buildPlan(profile).map((day, index) => [day, index] as const).filter(([day]) => /^Pull/.test(day.name));
    assert.ok(days.length > 0, `${daysPerWeek}d has a pull day`);
    for (const [day, index] of days) {
      const session = generateWorkout(profile, day, index, []);
      const ids = session.exercises.map((exercise) => exercise.exerciseId);
      assert.equal(ids[0], door.id, `${daysPerWeek}d ${day.name}: ${ids.join(',')}`);
      assert.ok(ids.every((id) => exerciseById(id)!.pattern !== 'vertical_pull'));
      assert.notEqual(session.feasibility?.status, 'infeasible');
      // Without the door-frame row, the Y-T-W raise does not pass for the day's pull.
      const noRow = profileOf('bodyweight', { daysPerWeek, exclusions: [door.id] });
      assert.equal(generateWorkout(noRow, day, index, []).feasibility?.status, 'infeasible', `${daysPerWeek}d ${day.name} without the row`);
    }
  }
});

test('#504: neither no-bar pull is offered for a pull-up, pulldown or pullover; replacing them may offer a real pull', () => {
  for (const kit of ['bodyweight', 'bar', 'gym', 'home'] as const) {
    const profile = profileOf(kit);
    for (const exercise of EXERCISES.filter((item) => item.pattern === 'vertical_pull' || item.pattern === 'pullover')) {
      const offered = rankedReplacements(exercise, profile, [], 50).map((item) => item.id);
      assert.ok(!offered.includes(door.id) && !offered.includes(ytw.id), `${kit}: ${exercise.id} offers ${offered.join(',')}`);
    }
  }
  // A real row still offers the door-frame row (a row for a row), and replacing it offers real pulls.
  assert.ok(rankedReplacements(exerciseById('dumbbell-row')!, profileOf('home'), [], 50).some((item) => item.id === door.id));
  assert.ok(rankedReplacements(door, profileOf('gym'), [], 50).some((item) => ['horizontal_pull', 'vertical_pull'].includes(item.pattern)));
  assert.ok(rankedReplacements(door, profileOf('bar'), [], 50).some((item) => item.pattern === 'vertical_pull'));
});

test('#504: the Y-T-W raise alone never keeps a day alive: without the door-frame row a no-gear back day is Not enough', () => {
  const noRow = profileOf('bodyweight', { daysPerWeek: 4, exclusions: [door.id] });
  const onGym = profileOf('gym', { daysPerWeek: 4, exclusions: [door.id] });
  const slot = planSlots(buildPlan(noRow))[0];
  const cases: [string, Profile, Constraints['equipment']][] = [['bodyweight kit', noRow, 'home'], ['bodyweight setup', onGym, 'bodyweight'], ['bands setup', onGym, 'bands']];
  for (const [where, profile, equipment] of cases) {
    for (const focus of [['Back'], ['Back', 'Biceps'], ['Back', 'Shoulders']] as MuscleGroup[][]) {
      const extra = { equipment, focus };
      const program = todayProgram(profile, planSlots(buildPlan(profile))[0], [], extra);
      const adapted = adaptWorkout(program, { ...defaultConstraints(profile), ...extra }, profile.exclusions, profile.goal, profile);
      const label = `${where} ${focus.join('+')}`;
      if (focus.includes('Shoulders') && adapted.totalSets > 0) {
        // Shoulders has its own no-gear work: the day lives on that, never on the Y-T-W alone.
        assert.ok(adapted.exercises.some((e) => e.exerciseId !== ytw.id), label);
        continue;
      }
      assert.equal(program.feasibility?.status, 'infeasible', label);
      assert.equal(adapted.totalSets, 0, label);
    }
    const today = { ...defaultConstraints(profile), equipment };
    const next = pickConstraints(togglePart(NO_PICKS, 'Back'), today, slot.focus, profile.sessionMinutes ?? 35);
    const program = todayProgram(profile, slot, [], next);
    const live = liveAdapted(adaptWorkout(program, next, profile.exclusions, profile.goal, profile), profile, []);
    assert.equal(live.exercises.length, 0, `${where} Switch Back`);
    assert.equal(pickPreview(togglePart(NO_PICKS, 'Back'), next, program, live, profile).status, 'none', `${where} Switch Back`);
  }
});

test('#504: at the top of the range the no-bar pulls never say "add external load"', () => {
  const top = (id: string) => describePrescription({
    equipment: 'Bodyweight', weight: 0, reps: 15, sets: 3, basis: 'hold', range: repRangeFor(exerciseById(id)!), increment: 0,
    available: [], typed: [], last: { workoutId: 'w', date: '2026-12-01T09:00:00Z', done: [{ weight: 0, reps: 15 }] },
  } as unknown as Prescription, 'kg', id);
  assert.match(top(door.id), /^Bodyweight movement at the top of the rep range \(15\)\. Lean back further or slow the lowering/);
  assert.match(top(ytw.id), /top of the rep range \(20\)\. Hold the range/);
  for (const id of [door.id, ytw.id]) assert.doesNotMatch(top(id), /external load/);
  assert.match(top('push-up'), /Add external load manually/, 'other bodyweight moves keep their line');
});

test('#504: a no-gear Pull day says the vertical pull is missing, not only the biceps', () => {
  const profile = profileOf('bodyweight');
  const index = buildPlan(profile).findIndex((day) => day.name === 'Pull');
  const reason = generateWorkout(profile, buildPlan(profile)[index], index, []).feasibility?.reason ?? '';
  assert.match(reason, /^Limited session: .* No vertical pull is possible without a pull-up bar\.$/);
  // With a bar, or on a day that is not a back day, it says nothing about a vertical pull.
  const bar = profileOf('bar');
  const barPull = buildPlan(bar).findIndex((day) => day.name === 'Pull');
  assert.doesNotMatch(generateWorkout(bar, buildPlan(bar)[barPull], barPull, []).feasibility?.reason ?? '', /vertical pull/);
  buildPlan(profile).forEach((day, at) => {
    if (day.name !== 'Pull') assert.doesNotMatch(generateWorkout(profile, day, at, []).feasibility?.reason ?? '', /vertical pull/, day.name);
  });
});
