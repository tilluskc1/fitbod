import assert from 'node:assert/strict';
import test from 'node:test';
import { goalLine, programWeek } from '../src/lib/goalLine.ts';
import type { WorkoutRecord } from '../src/types.ts';

// S8: "Working toward: build muscle · week 3", Coach's week rule.
function done(date: string, status: WorkoutRecord['status'] = 'completed', logged = true): WorkoutRecord {
  return {
    id: date, name: 'Upper A', dayIndex: 0, date, status, endedAt: date,
    exercises: [{ exerciseId: 'barbell-bench-press', name: 'Bench', planned: [{ weight: 20, reps: 5 }],
      performed: [{ weight: 20, reps: 5, done: logged, completedAt: logged ? date : null }] }],
  } as unknown as WorkoutRecord;
}
const at = (date: string) => new Date(`${date}T12:00:00`);

test('week 1 before any completed workout', () => {
  assert.equal(programWeek([], at('2026-12-02')), 1);
  assert.equal(goalLine('Build Muscle', [], at('2026-12-02')), 'Working toward: build muscle · week 1');
});

test('week N counts whole weeks from the first completed workout', () => {
  const history = [done('2026-11-30T18:00:00'), done('2026-11-18T18:00:00')];
  assert.equal(programWeek(history, at('2026-11-24')), 1);
  assert.equal(programWeek(history, at('2026-11-25')), 2);
  assert.equal(programWeek(history, at('2026-12-02')), 3);
});

test('open or unlogged workouts do not start the count', () => {
  assert.equal(programWeek([done('2026-11-01T18:00:00', 'active'), done('2026-11-02T18:00:00', 'completed', false)], at('2026-12-02')), 1);
});

test('a 4-week gap restarts at week 1, a 3-week deload does not', () => {
  const deload = [done('2026-10-01T18:00:00'), done('2026-10-22T18:00:00'), done('2026-11-01T18:00:00')];
  assert.equal(programWeek(deload, at('2026-11-05')), 6);
  const back = [done('2026-09-01T18:00:00'), done('2026-11-20T18:00:00')];
  assert.equal(programWeek(back, at('2026-12-02')), 2);
  assert.equal(programWeek([done('2026-09-01T18:00:00')], at('2026-12-02')), 1);
});

test('every goal reads in lower case', () => {
  assert.equal(goalLine('Lose Fat', [], at('2026-12-02')), 'Working toward: lose fat · week 1');
  assert.equal(goalLine('Get Stronger', [], at('2026-12-02')), 'Working toward: get stronger · week 1');
  assert.equal(goalLine('General Fitness', [], at('2026-12-02')), 'Working toward: general fitness · week 1');
});
