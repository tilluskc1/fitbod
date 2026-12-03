import assert from 'node:assert/strict';
import test from 'node:test';
import { EXERCISES, exerciseById } from '../src/data/exercises.ts';
import { buildPlan, generateWorkout } from '../src/lib/generator.ts';
import { canLead, isCompound, repRangeFor } from '../src/lib/progression.ts';
import { rankedReplacements } from '../src/lib/replacements.ts';
import type { Profile } from '../src/types.ts';

// #504 (Coach, 2026-12-02): the two pulls that need no bar. The door-frame row fills the row slot
// only; the prone Y-T-W raise is an accessory only. Neither fills the vertical-pull slot.
const KITS = {
  gym: { equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell'], support: ['Bench', 'Rack', 'Pull-up bar', 'Dip bars', 'Box', 'Ab wheel'] },
  home: { equipment: ['Dumbbell'], support: ['Bench'] },
  machines: { equipment: ['Machine', 'Cable'], support: [] },
  kettlebell: { equipment: ['Kettlebell'], support: [] },
  bodyweight: { equipment: [], support: [] },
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
