import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptWorkout, SETUP_CHOICES } from '../src/lib/adapt.ts';
import { defaultConstraints } from '../src/lib/constraints.ts';
import { buildPlan } from '../src/lib/generator.ts';
import { kitProfile, planSlots, todayProgram } from '../src/lib/sequence.ts';
import type { Goal, MuscleGroup, Profile } from '../src/types.ts';

// #487: built the app's way (todayProgram rebuilds a today-only setup from its kit, #188), a day only
// comes out at 0 sets when the catalog truly has nothing for it: a pull day with no pull-up bar
// (the catalog's only pulls without a load, pull-up and chin-up, need one). Anything else at 0 sets
// is a regression.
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

test('#487: the app path never yields a 0-set day, except a pull day with no pull-up bar', () => {
  const zero: string[] = [];
  let cases = 0;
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
        if (adapted.totalSets > 0) continue;
        const pullDay = PULL_FAMILY.has(name) || name === 'described Back+Biceps';
        const bar = kitProfile(profile, equipment).support.includes('Pull-up bar');
        const label = `${equipment} | ${kit} ${experience} ${goal} ${minutes}m ${daysPerWeek}d ${name}`;
        assert.ok(pullDay && !bar, `0 sets outside the no-bar pull family: ${label}`);
        assert.equal(program.feasibility?.status, 'infeasible', `a 0-set day reads infeasible: ${label}`);
        zero.push(label);
      }
    }
  }
  assert.ok(cases > 5000, `swept ${cases}`);
  // The no-bar pull family is still at 0 today (a catalog gap, not the generator); this pins that it exists.
  assert.ok(zero.some((label) => label.startsWith('bodyweight |')), 'bodyweight Pull days are the known gap');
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
