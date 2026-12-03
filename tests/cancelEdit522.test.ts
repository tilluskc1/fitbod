import assert from 'node:assert/strict';
import test from 'node:test';
import { cancelEdit, createSession, editSet, logSet } from '../src/lib/session.ts';
import { programmedSet } from '../src/lib/prTarget.ts';
import type { WorkoutRecord } from '../src/types.ts';

// S15 (#522 review 1): Cancel on the edit card puts the logged set back exactly as it was when the card
// opened (weight and reps), and every set not yet logged back too, so nothing the edit carried stays.
const NOW = '2026-12-03T10:00:00.000Z';
const BENCH = 'barbell-bench-press';

function bench(): WorkoutRecord {
  const s = createSession({ id: 'w', name: 'Day', dayIndex: 0, now: NOW, exercises: [{
    exerciseId: BENCH, name: 'Bench',
    planned: Array.from({ length: 4 }, () => ({ weight: 22.68, reps: 6 })),
    performed: Array.from({ length: 4 }, () => ({ weight: 22.68, reps: 6, done: false, completedAt: null })),
  }] });
  return logSet(s, 0, 0, NOW);
}
const rows = (s: WorkoutRecord) => s.exercises[0].performed.map(({ weight, reps, done }) => ({ weight, reps, done }));
const snapshot = (s: WorkoutRecord) => s.exercises[0].performed
  .map((set, index) => ({ index, weight: set.weight, reps: set.reps, done: set.done }))
  .filter((set) => !set.done).map(({ index, weight, reps }) => ({ index, weight, reps }));

test('Cancel restores weight and reps of the edited set and undoes what the edit carried', () => {
  const start = bench();
  const opened = snapshot(start);
  let s = editSet(start, 0, 0, { weight: 30 }, NOW).session;
  s = editSet(s, 0, 0, { reps: 7 }, NOW).session;
  assert.notDeepEqual(rows(s), rows(start), 'the edit changed something');
  const back = cancelEdit(s, 0, BENCH, 0, { weight: 22.68, reps: 6 }, opened, NOW);
  assert.deepEqual(rows(back), rows(start));
});

test('Cancel with nothing changed returns the same session', () => {
  const start = bench();
  assert.equal(cancelEdit(start, 0, BENCH, 0, { weight: 22.68, reps: 6 }, snapshot(start), NOW), start);
});

test('Cancel never touches another exercise, or a set logged since', () => {
  const start = bench();
  assert.equal(cancelEdit(start, 0, 'squat', 0, { weight: 10, reps: 1 }, [], NOW), start);
  const logged = logSet(editSet(start, 0, 1, { weight: 40 }, NOW).session, 0, 1, NOW);
  const back = cancelEdit(logged, 0, BENCH, 0, { weight: 22.68, reps: 6 }, [{ index: 1, weight: 22.68, reps: 6 }], NOW);
  assert.equal(back.exercises[0].performed[1].weight, 40, 'a logged set keeps its value');
});

test('the reserved line reads the set as programmed, never the stepped card', () => {
  const planned = [{ weight: 22.68, reps: 4 }, { weight: 22.68, reps: 4 }];
  assert.deepEqual(programmedSet(planned, 1, { weight: 30, reps: 9 }), { weight: 22.68, reps: 4 });
  // A set added past the plan reads like the last planned set.
  assert.deepEqual(programmedSet(planned, 3, { weight: 30, reps: 9 }), { weight: 22.68, reps: 4 });
  // No planned load (a first time): the suggested start, and the planned reps.
  assert.deepEqual(programmedSet([{ weight: 0, reps: 8 }], 0, { weight: 0, reps: 8 }, 20), { weight: 20, reps: 8 });
  // Nothing planned at all: the card's set.
  assert.deepEqual(programmedSet([], 0, { weight: 30, reps: 9 }), { weight: 30, reps: 9 });
});
