import assert from 'node:assert/strict';
import test from 'node:test';
import { addBackExercise, createSession, skipExercise } from '../src/lib/session.ts';

const entry = (id: string, sets: number, pair?: number) => ({
  exerciseId: id, name: id, ...(pair === undefined ? {} : { pair }),
  planned: Array.from({ length: sets }, () => ({ weight: 60, reps: 5 })),
  performed: Array.from({ length: sets }, () => ({ weight: 60, reps: 5, done: false, completedAt: null as string | null })),
});
const make = (exercises = [entry('a', 3), entry('b', 2), entry('c', 4)]) =>
  createSession({ id: 's1', name: 'Push', dayIndex: 0, now: '2026-01-01T10:00:00.000Z', exercises });

test('add back moves a skipped exercise to the end with its sets untouched', () => {
  const skipped = skipExercise(make(), 0);
  const back = addBackExercise(skipped, 0);
  assert.deepEqual(back.exercises.map((item) => item.exerciseId), ['b', 'c', 'a']);
  assert.equal(back.exercises[2].skipped, undefined);
  assert.equal(back.exercises[2].performed.length, 3);
  assert.equal(skipped.exercises[0].skipped, true, 'the input is not changed');
});

test('add back leaves the last exercise where it is, and a live one alone; a skipped pair half returns straight', () => {
  const paired = skipExercise(make([entry('a', 3, 1), entry('b', 3, 1), entry('c', 2)]), 0);
  const back = addBackExercise(paired, 0);
  assert.deepEqual(back.exercises.map((item) => item.exerciseId), ['b', 'c', 'a']);
  assert.ok(back.exercises.every((item) => item.pair === undefined));
  const last = skipExercise(make(), 2);
  assert.deepEqual(addBackExercise(last, 2).exercises.map((item) => item.exerciseId), ['a', 'b', 'c']);
  const live = make();
  assert.equal(addBackExercise(live, 0), live);
});
