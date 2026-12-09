import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession, extendRest, logSet, startRest } from '../src/lib/session.ts';
import { captureLogUndo, completesExercise, nextHold, restoredHold, undoLog, undoSecondsLeft, undoShows, UNDO_SET_MS } from '../src/lib/logUndo.ts';
import type { WorkoutRecord } from '../src/types.ts';

const T0 = '2026-01-01T10:00:00.000Z';
const entry = (id: string, sets: number) => ({
  exerciseId: id, name: id,
  planned: Array.from({ length: sets }, () => ({ weight: 60, reps: 5 })),
  performed: Array.from({ length: sets }, () => ({ weight: 60, reps: 5, done: false, completedAt: null as string | null })),
});
const make = (): WorkoutRecord => createSession({ id: 's1', name: 'Push', dayIndex: 0, now: T0, exercises: [entry('bench-press', 2), entry('overhead-press', 1)] });

test('undo puts the set, the carried values and the rest timer back', () => {
  const before = startRest(make(), T0, 100);
  const after = logSet(before, 0, 0, '2026-01-01T10:01:00.000Z', 150);
  const undo = captureLogUndo(before, after, 0, 0, 1000, false)!;
  assert.equal(after.exercises[0].performed[0].done, true);
  const restored = undoLog(after, undo)!;
  assert.deepEqual(restored.exercises, before.exercises);
  assert.equal(restored.restSeconds, 100);
  assert.equal(restored.restStartedAt, T0);
});

test('a set log shows Undo for 8 s and then not', () => {
  const before = make();
  const after = logSet(before, 0, 0, T0, 150);
  const undo = captureLogUndo(before, after, 0, 0, 1000, false)!;
  assert.equal(undoSecondsLeft(undo, 1000), 8);
  assert.equal(undoSecondsLeft(undo, 4500), 5);
  assert.equal(undoShows(undo, after, 1000 + UNDO_SET_MS - 1), true);
  assert.equal(undoShows(undo, after, 1000 + UNDO_SET_MS), false);
});

test('an exercise-done log keeps Undo until Next (no clock)', () => {
  const before = logSet(make(), 0, 0, T0, 150);
  const after = logSet(before, 0, 1, T0, 150);
  assert.equal(completesExercise(before, 0, 1, []), true);
  const undo = captureLogUndo(before, after, 0, 1, 1000, true)!;
  assert.equal(undoSecondsLeft(undo, 1000 + 3_600_000), null);
  assert.equal(undoShows(undo, after, 1000 + 3_600_000), true);
});

test('Undo is gone when something else changed that exercise', () => {
  const before = make();
  const after = logSet(before, 0, 0, T0, 150);
  const undo = captureLogUndo(before, after, 0, 0, 1000, false)!;
  const edited = { ...after, exercises: after.exercises.map((e, i) => i === 0
    ? { ...e, performed: e.performed.map((s, j) => (j === 1 ? { ...s, reps: 9 } : s)) } : e) };
  assert.equal(undoShows(undo, edited, 2000), false);
  assert.equal(undoLog(edited, undo), null);
});

test('Undo after Skip rest still restores the pre-log rest', () => {
  const before = make();
  const after = logSet(before, 0, 0, T0, 150);
  const skipped = { ...after, restStartedAt: null };
  const undo = captureLogUndo(before, after, 0, 0, 1000, false)!;
  assert.equal(undoShows(undo, skipped, 2000), true);
  assert.equal(undoLog(skipped, undo)!.exercises[0].performed[0].done, false);
});

test('Undo is gone for another session, and a tap that logged nothing has none', () => {
  const before = make();
  assert.equal(captureLogUndo(before, before, 0, 0, 1, false), null);
  const after = logSet(before, 0, 0, T0, 150);
  const undo = captureLogUndo(before, after, 0, 0, 1, false)!;
  assert.equal(undoShows(undo, { ...after, id: 'other' }, 2), false);
});

test('completesExercise: last set of a straight exercise, not the middle one, not a pair half', () => {
  const s = make();
  assert.equal(completesExercise(s, 0, 0, []), false);
  assert.equal(completesExercise(s, 1, 0, []), true);
  assert.equal(completesExercise(s, 1, 0, [[0, 1]]), false);
  const half = logSet(logSet(s, 0, 0, T0, 30), 0, 1, T0, 30);
  assert.equal(completesExercise(half, 1, 0, [[0, 1]]), true);
});

test('extendRest before the log is also restored', () => {
  const before = extendRest(startRest(make(), T0, 100), 30);
  const after = logSet(before, 0, 0, T0, 150);
  const restored = undoLog(after, captureLogUndo(before, after, 0, 0, 1, false)!)!;
  assert.equal(restored.restSeconds, 130);
});

test('nextHold: only a completing log holds', () => {
  const before = logSet(make(), 0, 0, T0, 150);
  const after = logSet(before, 0, 1, T0, 150);
  assert.deepEqual(nextHold({ before, after, exerciseIndex: 0, setIndex: 1, pairs: [] }), { sessionId: 's1', exerciseIndex: 0 });
  const first = logSet(make(), 0, 0, T0, 1);
  assert.equal(nextHold({ before: make(), after: first, exerciseIndex: 0, setIndex: 0, pairs: [] }), null);
});

test('a reload while Exercise done is held restores the hold from the stored session (#557)', () => {
  const half = logSet(make(), 0, 0, T0, 150);
  const stamp = '2026-01-01T10:05:00.000Z';
  const done = logSet(half, 0, 1, stamp, 150);
  assert.deepEqual(restoredHold(done, []), { sessionId: 's1', exerciseIndex: 0 });
  assert.equal(restoredHold(half, []), null, 'a half-logged exercise is not held');
  // The stored rest belongs to a later set of another exercise: nothing to hold.
  const moved = logSet(done, 1, 0, '2026-01-01T10:09:00.000Z', 150);
  assert.deepEqual(restoredHold(moved, []), { sessionId: 's1', exerciseIndex: 1 });
  assert.equal(restoredHold(make(), []), null);
  assert.equal(restoredHold(null, []), null);
});
