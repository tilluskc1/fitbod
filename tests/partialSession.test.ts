// A slot-linked session under half its sets done is saved but does not move the plan day; Today offers "Train more".
process.env.TZ = 'America/New_York';

import assert from 'node:assert/strict';
import test from 'node:test';
import type { WorkoutRecord } from '../src/types.ts';
import { isPartialSession } from '../src/lib/sequence.ts';
import { doneToday, partialToday } from '../src/lib/todayDone.ts';

function record(done: number, of: number, slotSeq: number | null = 0): WorkoutRecord {
  const date = new Date('2026-11-30T07:00:00').toISOString();
  return {
    id: `p${done}-${of}`, date, name: 'Upper A', dayIndex: 0, status: 'completed', completedEarly: true, endedAt: date, ...(slotSeq === null ? {} : { slotSeq }),
    exercises: [{ exerciseId: 'goblet-squat', name: 'Squat', planned: Array.from({ length: of }, () => ({ weight: 10, reps: 8 })),
      performed: Array.from({ length: of }, (_, i) => ({ weight: 10, reps: 8, done: i < done, completedAt: i < done ? date : null })) }],
  } as WorkoutRecord;
}
const now = new Date('2026-11-30T19:00:00');

test('under half done is partial, half or more is not, and an unlinked session never is', () => {
  assert.equal(isPartialSession(record(2, 6)), true);
  assert.equal(isPartialSession(record(3, 6)), false);
  assert.equal(isPartialSession(record(1, 6, null)), false);
});

test('a partial session today does not read Done and the dock offers Train more', () => {
  const history = [record(2, 6)];
  assert.equal(doneToday({ history, now, daysPerWeek: 3, week: null, nextName: 'Upper A', open: false }), null);
  assert.equal(partialToday(history, now), true);
  assert.equal(partialToday([record(4, 6)], now), false);
});
