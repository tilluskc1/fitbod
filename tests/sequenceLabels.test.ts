import assert from 'node:assert/strict';
import test from 'node:test';
import { trainedLabels } from '../src/lib/sequenceLabels.ts';
import type { WorkoutRecord } from '../src/types.ts';

// (design P1) Plan and Split's week strips show what was actually trained each day, from history.
const workout = (date: string, name: string, done = 1, status: WorkoutRecord['status'] = 'completed') =>
  ({
    id: `${date}-${name}`, date, name, status, dayIndex: 0, completedEarly: false,
    exercises: [{ exerciseId: 'back-squat', name: 'Back Squat', performed: Array.from({ length: Math.max(done, 1) }, (_, i) => ({ weight: 20, reps: 6, done: i < done })) }],
  }) as unknown as WorkoutRecord;

const dates = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];

test('trainedLabels: each day names its latest counted session, shortened like the strip; empty days are null', () => {
  const history = [
    workout('2026-11-30T08:00:00', 'Push Day'),
    workout('2026-12-02T08:00:00', 'Legs'),
    workout('2026-12-02T18:00:00', 'Pull'),
    workout('2026-12-01T08:00:00', 'Upper A', 0),
    workout('2026-12-03T08:00:00', 'Lower A', 2, 'active'),
  ];
  assert.deepEqual(trainedLabels(history, dates), ['Push', null, 'Pull', null, null, null, null]);
});
