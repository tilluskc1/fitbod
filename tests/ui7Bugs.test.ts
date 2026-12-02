import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptWorkout, todayGlance } from '../src/lib/adapt.ts';
import { planSlots, slotProgram } from '../src/lib/sequence.ts';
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
  // #472's no-gear Chest/Triceps variety (push-up, incline-push-up-medium, body-tricep-press) fills
  // this day to 12 sets; it no longer needs the small-day ≈ branch, but still never claims more of
  // the 45 min asked than the timer actually spends.
  assert.equal(adapted.totalSets, 12);
  const { minutes, approx } = todayGlance(adapted, null, false, 'Build Muscle');
  assert.ok(minutes <= 45 && !approx, `promised ${minutes} min for ${adapted.totalSets} sets`);
});

test('UI7-02: a day that fills the requested length shows what it takes, honestly', () => {
  const program = push({ ...base, equipment: ['Dumbbell'], support: ['Bench'] } as Profile);
  const adapted = adaptWorkout(program, { minutes: 45, equipment: 'home' }, [], undefined);
  // #203: asked (45) equals saved/program minutes here, so nothing trims; the timer's honest
  // estimate is shown as-is even when it runs past the ask. The day is 5 exercises, 17 sets, a
  // 47-minute honest estimate (4/14/40 under the #472/#481 hold-out; #490's re-promotion plus review
  // round 1's Shoulders-first upright rows bring it back to #472's 5/17/47, verified against the live
  // generator - docs/review/490-content-safety-pass.md).
  assert.deepEqual(todayGlance(adapted, null, false, 'Build Muscle'), {
    name: 'Push', exercises: 5, sets: 17, minutes: 47, approx: false, adjusted: false,
  });
});

test('UI7-03: a short session trims isolation before a later compound', () => {
  // 60 min: an Intermediate day with a later compound and isolation behind it (#132 honest rest).
  // KNOWN RED (#479): red on main before #490 too, and still red after it. The day's picks
  // (Incline Dumbbell Press, Bent-Arm Dumbbell Pullover, Dumbbell Shoulder Press, Standing Dumbbell
  // Upright Row, Incline Push-Up Close Grip, Decline Dumbbell Triceps Extension) include neither dumbbell-bench-press
  // nor lateral-raise: a promoted entry outranks each built-in in the same unstable, pool-dependent
  // tie-break #479 tracks (#472's bigger pool first exposed it). See #479 for the fix.
  const program = push({ ...base, equipment: ['Dumbbell'], support: ['Bench'], sessionMinutes: 60 } as Profile);
  const ids = program.exercises.map((exercise) => exercise.exerciseId);
  assert.ok(ids.includes('dumbbell-bench-press') && ids.includes('lateral-raise'), ids.join(', '));
  for (const minutes of [15, 20]) {
    const adapted = adaptWorkout(program, { minutes, equipment: 'home' }, [], undefined);
    const kept = adapted.exercises.map((exercise) => exercise.exerciseId);
    const lead = ids[0];
    assert.ok(kept.includes(lead), `${minutes} min dropped the lead ${lead}`);
    if (!kept.includes('dumbbell-bench-press')) {
      assert.ok(!kept.includes('lateral-raise') && !kept.includes('dumbbell-overhead-triceps-extension'),
        `${minutes} min dropped the bench press but kept isolation: ${kept.join(', ')}`);
    }
  }
});
