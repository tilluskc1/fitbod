import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptWorkout, todayGlance } from '../src/lib/adapt.ts';
import { planSlots, slotProgram } from '../src/lib/sequence.ts';
import { exerciseById } from '../src/data/exercises.ts';
import { isCompound } from '../src/lib/progression.ts';
import type { Profile } from '../src/types.ts';

const plan = [
  { name: 'Push', focus: ['Chest', 'Shoulders', 'Triceps'] },
  { name: 'Pull', focus: ['Back', 'Biceps', 'Core'] },
  { name: 'Legs', focus: ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'] },
] as never;
const base = {
  goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 3, support: [], exclusions: [],
  loads: {}, name: 'Alex', unit: 'lb', sessionMinutes: 45,
} as unknown as Profile;
const push = (profile: Profile) => slotProgram(profile, planSlots(plan)[0], []);

test('UI7-02: a bodyweight day never promises more minutes than its sets actually take', () => {
  const program = push({ ...base, equipment: [] } as Profile);
  const adapted = adaptWorkout(program, { minutes: 45, equipment: 'home' }, [], undefined);
  // Tonight's "ship only zero-finding promoted entries" decision (#472/#481, see
  // docs/review/472-promoted-exercises.md) held out the #472 no-gear Chest/Triceps variety that
  // used to fill this day to 12 sets (Incline Push-Up Medium, Body Tricep Press, both touched by a
  // review finding); with them gone, only Push-Up and the surviving Incline Push-Up Close Grip fill
  // the day, 8 sets. It still never claims more of the 45 min asked than the timer actually spends.
  assert.equal(adapted.totalSets, 8);
  const { minutes, approx } = todayGlance(adapted, null, false, 'Build Muscle');
  assert.ok(minutes <= 45 && !approx, `promised ${minutes} min for ${adapted.totalSets} sets`);
});

test('UI7-02: a day that fills the requested length shows what it takes, honestly', () => {
  const program = push({ ...base, equipment: ['Dumbbell'], support: ['Bench'] } as Profile);
  const adapted = adaptWorkout(program, { minutes: 45, equipment: 'home' }, [], undefined);
  // #203: asked (45) equals saved/program minutes here, so nothing trims; the timer's honest
  // estimate is shown as-is even when it runs past the ask. Tonight's "ship only zero-finding
  // promoted entries" decision (#472/#481, see docs/review/472-promoted-exercises.md) held out the
  // #472 Dumbbell/Kettlebell entry that used to fill a 5th exercise here, so the day is back to 4
  // exercises, 14 sets, a 40-minute honest estimate.
  assert.deepEqual(todayGlance(adapted, null, false, 'Build Muscle'), {
    name: 'Push', exercises: 4, sets: 14, minutes: 40, approx: false, adjusted: false,
  });
});

test('UI7-03: a short session trims isolation before a later compound', () => {
  // 60 min: an Intermediate day with a later compound and isolation behind it (#132 honest rest).
  // The rule under test is the trim order (adapt.ts: isolation first, then other compounds, the
  // lead last), not which exact exercises the generator picks. Pinning 'lateral-raise' tied this
  // test to the catalog size (#479: the seeded tie-break moves when the pool changes), so it now
  // reads the day's own compounds and isolation from the catalog.
  const program = push({ ...base, equipment: ['Dumbbell'], support: ['Bench'], sessionMinutes: 60 } as Profile);
  const ids = program.exercises.map((exercise) => exercise.exerciseId);
  const lead = ids[0];
  const compound = (id: string) => { const e = exerciseById(id); return Boolean(e && isCompound(e)); };
  const laterCompounds = ids.filter((id) => id !== lead && compound(id));
  const isolation = ids.filter((id) => id !== lead && !compound(id));
  // The scenario needs both roles behind the lead, or the test proves nothing.
  assert.ok(laterCompounds.length > 0 && isolation.length > 0, ids.join(', '));
  for (const minutes of [15, 20]) {
    const adapted = adaptWorkout(program, { minutes, equipment: 'home' }, [], undefined);
    const kept = adapted.exercises.map((exercise) => exercise.exerciseId);
    assert.ok(kept.includes(lead), `${minutes} min dropped the lead ${lead}`);
    assert.ok(kept.length < ids.length, `${minutes} min trimmed nothing: ${kept.join(', ')}`);
    if (laterCompounds.some((id) => !kept.includes(id))) {
      const keptIsolation = isolation.filter((id) => kept.includes(id));
      assert.deepEqual(keptIsolation, [], `${minutes} min dropped a compound but kept isolation: ${kept.join(', ')}`);
    }
  }
});
