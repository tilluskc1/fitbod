import assert from 'node:assert/strict';
import test from 'node:test';
import { daysSinceTrained, muscleRowState, exerciseReasonTag, MAP_MUSCLES } from '../src/lib/muscleStatus.ts';
import type { WorkoutRecord } from '../src/types.ts';

const NOW = new Date(2026, 11, 1, 12, 0); // Tue 2026-12-01, noon local
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

function record(ids: string[], endedHoursAgo: number, overrides: Partial<WorkoutRecord> = {}): WorkoutRecord {
  return {
    id: `r${ids.join()}${endedHoursAgo}`,
    date: hoursAgo(endedHoursAgo + 1),
    endedAt: hoursAgo(endedHoursAgo),
    name: 'Day',
    dayIndex: 0,
    status: 'completed',
    completedEarly: false,
    exercises: ids.map((exerciseId) => ({
      exerciseId,
      name: exerciseId,
      planned: [{ reps: 8, weight: 50 }],
      performed: [{ weight: 50, reps: 8, done: true, completedAt: hoursAgo(endedHoursAgo) }],
    })),
    ...overrides,
  } as unknown as WorkoutRecord;
}

test('no history: every muscle reads null (first-ever plan, #476)', () => {
  const status = daysSinceTrained([], NOW);
  for (const muscle of MAP_MUSCLES) assert.equal(status.get(muscle), null);
});

test('same-day training reads 0, by calendar day not raw hours', () => {
  const status = daysSinceTrained([record(['barbell-bench-press'], 2)], NOW);
  assert.equal(status.get('Chest'), 0);
  // Untouched muscles still read null.
  assert.equal(status.get('Back'), null);
});

test('midnight rollover: trained 20 h ago, but that lands on the previous calendar day, so it reads 1, not 0', () => {
  const status = daysSinceTrained([record(['barbell-bench-press'], 20)], NOW);
  assert.equal(status.get('Chest'), 1);
});

test('only one muscle group ever trained: the rest stay null', () => {
  // Back squat works Quads and Glutes (first two listed, after the closing Core brace is dropped), not Core.
  const status = daysSinceTrained([record(['back-squat'], 6 * 24)], NOW);
  assert.equal(status.get('Quads'), 6);
  assert.equal(status.get('Glutes'), 6);
  assert.equal(status.get('Chest'), null);
  assert.equal(status.get('Core'), null);
});

test('a legacy record missing endedAt falls back to its start date', () => {
  const legacy = record(['barbell-bench-press'], 3 * 24);
  (legacy as { endedAt?: string | null }).endedAt = undefined;
  const status = daysSinceTrained([legacy], NOW);
  assert.equal(status.get('Chest'), 3);
});

test('a legacy record with no readable date at all is skipped, not fatal', () => {
  const broken = record(['barbell-bench-press'], 1);
  (broken as { endedAt?: string | null }).endedAt = undefined;
  (broken as { date: string }).date = 'not-a-date';
  const status = daysSinceTrained([broken], NOW);
  assert.equal(status.get('Chest'), null);
});

test('only done sets count: an unlogged planned exercise never trains its muscle', () => {
  const idle = record(['barbell-bench-press'], 1);
  idle.exercises[0].performed = [{ weight: 50, reps: 8, done: false, completedAt: null }];
  const status = daysSinceTrained([idle], NOW);
  assert.equal(status.get('Chest'), null);
});

test('an active (unfinished) session is not counted', () => {
  const active = record(['barbell-bench-press'], 1, { status: 'active' as WorkoutRecord['status'] });
  const status = daysSinceTrained([active], NOW);
  assert.equal(status.get('Chest'), null);
});

test('all muscles overdue at once: a week-old session still leaves every map row readable', () => {
  const weekAgo = [
    record(['barbell-bench-press', 'barbell-row', 'overhead-press'], 7 * 24),
    record(['back-squat', 'romanian-deadlift', 'plank'], 7 * 24),
  ];
  const status = daysSinceTrained(weekAgo, NOW);
  for (const muscle of MAP_MUSCLES) assert.notEqual(status.get(muscle), null, `${muscle} should have a reading`);
});

test('muscleRowState: an explicit sore read beats everything else', () => {
  assert.equal(muscleRowState('Quads', 1, ['Quads'], false), 'sore');
});

test('muscleRowState: Core overdue only tags once the week composer actually added an Abs day', () => {
  assert.equal(muscleRowState('Core', 9, [], false), 'rested', 'no abs day added yet: plain rested, not overdue');
  assert.equal(muscleRowState('Core', 9, [], true), 'overdue');
  assert.equal(muscleRowState('Core', null, [], true), 'overdue', 'never trained reads overdue too, once added');
});

test('muscleRowState: a freshly trained muscle is Rested', () => {
  assert.equal(muscleRowState('Chest', 3, [], false), 'rested');
});

test('exerciseReasonTag: a rested muscle reads "Rested Xd"', () => {
  const days = new Map([['Chest', 3]]) as ReadonlyMap<string, number | null>;
  assert.deepEqual(exerciseReasonTag('Chest', days as never, [], false), { label: 'Rested 3d', tone: 'rested' });
});

test('exerciseReasonTag: never trained reads "Not trained yet", not "Rested nulld"', () => {
  const days = new Map([['Shoulders', null]]) as ReadonlyMap<string, number | null>;
  assert.deepEqual(exerciseReasonTag('Shoulders', days as never, [], false), { label: 'Not trained yet', tone: 'rested' });
});

test('exerciseReasonTag: an explicit sore read beats the days-since-trained count', () => {
  const days = new Map([['Quads', 1]]) as ReadonlyMap<string, number | null>;
  assert.deepEqual(exerciseReasonTag('Quads', days as never, ['Quads'], false), { label: 'Sore · you said', tone: 'sore' });
});

test('exerciseReasonTag: Core overdue once the week composer added an Abs day, numeral and never-trained alike', () => {
  const nine = new Map([['Core', 9]]) as ReadonlyMap<string, number | null>;
  const never = new Map([['Core', null]]) as ReadonlyMap<string, number | null>;
  assert.deepEqual(exerciseReasonTag('Core', nine as never, [], true), { label: 'Added · core 9d untrained', tone: 'overdue' });
  assert.deepEqual(exerciseReasonTag('Core', never as never, [], true), { label: 'Added · core never trained', tone: 'overdue' });
});

test('exerciseReasonTag: Biceps/Triceps/Calves fold onto the row they ride with, not a missing count', () => {
  const days = new Map([['Back', 2], ['Chest', 5], ['Hamstrings', 7]]) as ReadonlyMap<string, number | null>;
  assert.deepEqual(exerciseReasonTag('Biceps', days as never, [], false), { label: 'Rested 2d', tone: 'rested' }, 'Biceps rides with Back');
  assert.deepEqual(exerciseReasonTag('Triceps', days as never, [], false), { label: 'Rested 5d', tone: 'rested' }, 'Triceps rides with Chest');
  assert.deepEqual(exerciseReasonTag('Calves', days as never, [], false), { label: 'Rested 7d', tone: 'rested' }, 'Calves ride with Hamstrings');
});
