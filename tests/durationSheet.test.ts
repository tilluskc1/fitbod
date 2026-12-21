import assert from 'node:assert/strict';
import test from 'node:test';
import { consequence, lengthOptions } from '../src/lib/adapt.ts';
import { planSlots, slotProgram } from '../src/lib/sequence.ts';
import type { Profile } from '../src/types.ts';

const plan = [{ name: 'Push', focus: ['Chest', 'Shoulders', 'Triceps'] }] as never;
const profile = {
  goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 3, equipment: ['Dumbbell'], support: ['Bench'],
  exclusions: [], loads: {}, name: 'Alex', unit: 'lb', sessionMinutes: 45,
} as unknown as Profile;
const program = slotProgram(profile, planSlots(plan)[0], []);

test('#148: every length shows its set count and what it costs, against the default', () => {
  const options = lengthOptions(program, { minutes: 45, equipment: 'home' }, [], 45);
  assert.deepEqual(options.map((option) => option.minutes), [15, 20, 30, 45, 60, 90]);
  const byMin = Object.fromEntries(options.map((option) => [option.minutes, option]));
  assert.equal(byMin[45].kind, 'program');
  assert.match(consequence(byMin[45]), /^\d+ sets\. Your planned workout$/);
  for (const longer of [60, 90]) {
    assert.equal(byMin[longer].kind, 'same', 'longer never adds work');
    assert.equal(byMin[longer].totalSets, byMin[45].totalSets);
    assert.match(consequence(byMin[longer]), /\. Nothing added$/);
  }
  assert.ok(byMin[20].totalSets < byMin[45].totalSets);
  assert.match(consequence(byMin[20]), /^\d+ sets\. (Drops .+|Same exercises, fewer sets)$/);
  assert.ok(byMin[15].totalSets <= byMin[20].totalSets);
});

test('#148: a setup with no possible work says so on every option', () => {
  // Not the module-level Push program: #472 gave Chest and Triceps real no-gear bodyweight moves
  // (Incline Push-Up Medium, Body Tricep Press), so Push itself no longer has nothing to show.
  // Shoulders and Biceps still have no no-gear bodyweight exercise at all.
  const noWork = slotProgram(profile, planSlots([{ name: 'Push', focus: ['Shoulders', 'Biceps'] }] as never)[0], []);
  const options = lengthOptions(noWork, { minutes: 45, equipment: 'bodyweight' }, [], 45);
  for (const option of options) {
    assert.equal(option.kind, 'none');
    assert.equal(consequence(option), 'Nothing fits this setup');
  }
});

// #17: a longer length rebuilds the day at that length, so more time adds real work.
test('#17: with the day rebuilt per length, 60 and 90 min add work and say what they add', () => {
  const at = (minutes: number) => slotProgram({ ...profile, sessionMinutes: minutes }, planSlots(plan)[0], []);
  const options = lengthOptions(program, { minutes: 45, equipment: 'home' }, [], 45, at);
  const byMin = Object.fromEntries(options.map((option) => [option.minutes, option]));
  assert.equal(byMin[60].kind, 'more');
  assert.ok(byMin[60].totalSets > byMin[45].totalSets, `${byMin[60].totalSets} vs ${byMin[45].totalSets}`);
  assert.match(consequence(byMin[60]), /^\d+ sets\. (Adds .+|More sets, same exercises)$/);
  assert.ok(byMin[90].totalSets >= byMin[60].totalSets);
  // Shorter still trims the saved day.
  assert.ok(byMin[30].totalSets < byMin[45].totalSets);
});

test('length lines read as sentences: up to three names, then a count', () => {
  const more = (added: string[]) => consequence({ minutes: 90, totalSets: 32, dropped: [], added, kind: 'more' });
  assert.equal(more(['Hip Thrust', 'Leg Curl', 'Cross-Body Crunch']), '32 sets. Adds Hip Thrust, Leg Curl and Cross-Body Crunch');
  assert.equal(more(['A', 'B', 'C', 'D']), '32 sets. Adds 4 exercises');
  assert.equal(consequence({ minutes: 15, totalSets: 5, dropped: ['Lunge Pass Through'], kind: 'fewer' }), '5 sets. Drops Lunge Pass Through');
});

test('#17: Today builds the day at a longer today-only length and the length sheet gets the rebuild', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  // Since #188 the longer-than-saved rule lives in todayProgram (pinned in gearRebuild.test.ts).
  // Since #193 the sheet passes today's whole day (setup and any described day) at each length.
  assert.match(app, /const program = useMemo\(\(\) => programFor\(constraints\)/);
  assert.match(app, /todayProgram\(profile, slot, state\.history, today\)/);
  // #203 passes the goal so each length is trimmed by the timer's model.
  assert.match(app, /lengthOptions\(defaultProgram, constraints, profile\.exclusions \?\? \[\], profile\.sessionMinutes \?\? 35, \(minutes\) => programFor\(\{ \.\.\.constraints, minutes \}\), profile\.goal, fitPairing\)/);
});

test('back to the saved length or setup restores for a no-gear profile too (savedSetup, #188/#193)', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(app, /minutes === fallback && \(constraints\.equipment === 'home' \|\| constraints\.equipment === savedSetup\(profile\)\)/);
  assert.match(app, /\(choice === 'home' \|\| choice === savedSetup\(profile\)\) && constraints\.minutes === \(profile\.sessionMinutes \?\? 35\)/);
});
