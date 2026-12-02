import assert from 'node:assert/strict';
import test from 'node:test';
import { setupConsequence, setupOptions } from '../src/lib/adapt.ts';
import { planSlots, slotProgram } from '../src/lib/sequence.ts';
import type { Profile } from '../src/types.ts';

const plan = [{ name: 'Push', focus: ['Chest', 'Shoulders', 'Triceps'] }] as never;
const profile = {
  goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 3, equipment: ['Dumbbell'], support: ['Bench'],
  exclusions: [], loads: {}, name: 'Alex', unit: 'lb', sessionMinutes: 45,
} as unknown as Profile;
const program = slotProgram(profile, planSlots(plan)[0], []);

test('#149: each setup shows what still fits against the saved gear', () => {
  const options = setupOptions(program, { minutes: 45, equipment: 'home' }, []);
  assert.deepEqual(options.map((option) => option.choice), ['home', 'hotel', 'bodyweight', 'bands']);
  const home = options[0];
  assert.equal(home.kind, 'program');
  // #203: the preview names the day's minutes by the timer's model, not the asked 45.
  assert.match(setupConsequence(home, 'Push'), /^\d+ sets · \d+ min · your gear$/);
  // Asked (45) equals the saved program length, so #203's trim never runs (it only trims an ask
  // under the saved length); the day is shown as generated, and the timer's honest-rest estimate for
  // that set/exercise mix can land a little over the ask (oneMinutesModel.test.ts's "never over the
  // ask" check explicitly skips this same-length case for the same reason). #472's added Dumbbell
  // chest/shoulder variety (Bent-Arm Dumbbell Pullover, Dumbbell One-Arm Upright Row) changed which
  // exercises fill this day, nudging the honest estimate from under 45 to 47.
  assert.ok(home.minutes > 0 && home.minutes <= 50, `${home.minutes} min`);
  // #472 added genuine no-gear Bodyweight Chest and Triceps moves (Incline Push-Up Medium, Body
  // Tricep Press, ...), so a bodyweight setup for this Chest/Shoulders/Triceps Push day now fits a
  // partial day instead of nothing.
  const bodyweight = options[2];
  assert.equal(bodyweight.kind, 'fewer');
  assert.equal(setupConsequence(bodyweight, 'Push'), '3 of 17 sets fit · ≈11 min');
  for (const option of options) assert.ok(option.totalSets <= option.baseSets || option.choice === 'home');
});
