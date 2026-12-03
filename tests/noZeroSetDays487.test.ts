import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptWorkout, SETUP_CHOICES } from '../src/lib/adapt.ts';
import { defaultConstraints } from '../src/lib/constraints.ts';
import { buildPlan } from '../src/lib/generator.ts';
import { exerciseById } from '../src/data/exercises.ts';
import { kitProfile, planSlots, todayProgram } from '../src/lib/sequence.ts';
import type { Goal, MuscleGroup, Profile } from '../src/types.ts';

// #487: built the app's way (todayProgram rebuilds a today-only setup from its kit, #188), no day comes
// out at 0 sets. #504 closed the last gap, a pull day with no pull-up bar: the door-frame row and the
// prone Y-T-W raise need nothing, so a no-bar pull day trains back (Limited, never Not enough) and the
// vertical-pull slot stays empty rather than faked (Coach, 2026-12-02).
const KITS = {
  gym: { equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell'], support: ['Bench', 'Rack', 'Pull-up bar', 'Dip bars', 'Box', 'Ab wheel'] },
  home: { equipment: ['Dumbbell'], support: ['Bench'] },
  homeBar: { equipment: ['Dumbbell'], support: ['Bench', 'Pull-up bar'] },
  barbellRack: { equipment: ['Barbell'], support: ['Bench', 'Rack'] },
  machines: { equipment: ['Machine', 'Cable'], support: [] },
  kettlebell: { equipment: ['Kettlebell'], support: [] },
  bodyweight: { equipment: [], support: [] },
};
const GOALS: Goal[] = ['Build Muscle', 'Lose Fat', 'Get Stronger', 'General Fitness'];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;
const DESCRIBED: MuscleGroup[][] = [['Chest'], ['Back', 'Biceps'], ['Quads', 'Glutes'], ['Shoulders', 'Triceps']];
const PULL_FAMILY = new Set(['Pull', 'Pull A', 'Pull B']);

test('#487/#504: the app path never yields a 0-set day; a no-bar pull day trains back and is never Not enough', () => {
  const zero: string[] = [];
  let cases = 0;
  let noBarPullDays = 0;
  for (const [kit, gear] of Object.entries(KITS)) for (const experience of LEVELS) for (const goal of GOALS) for (const minutes of [30, 60]) {
    for (const daysPerWeek of [2, 3, 4, 5, 6]) {
      const profile = { goal, experience, daysPerWeek, unit: 'kg', sessionMinutes: minutes, ...gear, exclusions: [], loads: {} } as unknown as Profile;
      const slots = planSlots(buildPlan(profile));
      const days: [string, typeof slots[number], { focus?: MuscleGroup[] }][] = slots.map((slot) => [slot.name, slot, {}]);
      if (daysPerWeek === 4) for (const focus of DESCRIBED) days.push([`described ${focus.join('+')}`, slots[0], { focus }]);
      for (const [name, slot, extra] of days) for (const equipment of SETUP_CHOICES) {
        cases += 1;
        const program = todayProgram(profile, slot, [], { minutes, equipment, ...extra });
        const adapted = adaptWorkout(program, { ...defaultConstraints(profile), minutes, equipment, ...extra }, [], goal, profile);
        const label = `${equipment} | ${kit} ${experience} ${goal} ${minutes}m ${daysPerWeek}d ${name}`;
        if (adapted.totalSets === 0) zero.push(label);
        const pullDay = PULL_FAMILY.has(name) || name === 'described Back+Biceps';
        const today = kitProfile(profile, equipment);
        if (!pullDay || today.support.includes('Pull-up bar') || today.equipment.length > 0) continue;
        noBarPullDays += 1;
        const ids = program.exercises.map((exercise) => exercise.exerciseId);
        assert.notEqual(program.feasibility?.status, 'infeasible', `a no-bar pull day is not Not enough: ${label}`);
        assert.ok(ids.includes('door-frame-row'), `the door-frame row carries the pull: ${label} ${ids.join(',')}`);
        assert.notEqual(ids[0], 'prone-y-t-w-raise', `the Y-T-W raise never leads: ${label}`);
        assert.ok(ids.every((id) => exerciseById(id)!.pattern !== 'vertical_pull'), `no vertical pull is faked: ${label}`);
      }
    }
  }
  assert.ok(cases > 5000, `swept ${cases}`);
  assert.ok(noBarPullDays > 100, `checked ${noBarPullDays} no-gear pull days`);
  assert.deepEqual(zero, [], '0-set days');
});

test('#487: Upper A on a travel gym keeps work when built the app\'s way', () => {
  const gym = { goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 4, unit: 'kg', sessionMinutes: 60,
    equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable'], support: ['Bench', 'Rack', 'Pull-up bar'], exclusions: [], loads: {} } as unknown as Profile;
  const slot = planSlots(buildPlan(gym)).find((item) => item.name === 'Upper A')!;
  for (const equipment of ['hotel', 'bodyweight', 'bands'] as const) {
    const program = todayProgram(gym, slot, [], { equipment });
    const adapted = adaptWorkout(program, { ...defaultConstraints(gym), equipment }, [], gym.goal, gym);
    assert.ok(adapted.totalSets > 0, `${equipment}: ${adapted.totalSets} sets`);
    assert.notEqual(program.feasibility?.status, 'infeasible', equipment);
  }
});
