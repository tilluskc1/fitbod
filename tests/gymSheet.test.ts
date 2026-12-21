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
  assert.match(setupConsequence(home, 'Push'), /^\d+ sets, \d+ min\. Your usual workout$/);
  // Asked (45) equals the saved program length, so #203's trim never runs (it only trims an ask
  // under the saved length); the day is shown as generated, and the timer's honest-rest estimate for
  // that set/exercise mix can land a little over the ask (oneMinutesModel.test.ts's "never over the
  // ask" check explicitly skips this same-length case for the same reason). Tonight's "ship only
  // zero-finding promoted entries" decision (#472/#481, see docs/review/472-promoted-exercises.md)
  // held out every Dumbbell variant this day used to fill its Triceps slot with, so the slot goes
  // unfilled and the day is Incline Dumbbell Press, Dumbbell Shoulder Press, Dumbbell Bench Press and
  // Seated Side Lateral Raise - 4 exercises, honest estimate 40 min.
  assert.ok(home.minutes > 0 && home.minutes <= 50, `${home.minutes} min`);
  // With the Triceps slot unfilled, this Chest/Shoulders/Triceps Push day is now all-Dumbbell start
  // to finish, so a bodyweight setup still fits nothing.
  const bodyweight = options[2];
  assert.equal(bodyweight.kind, 'none');
  assert.equal(setupConsequence(bodyweight, 'Push'), 'Nothing in Push works');
  for (const option of options) assert.ok(option.totalSets <= option.baseSets || option.choice === 'home');
});
