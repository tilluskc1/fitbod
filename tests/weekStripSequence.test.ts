import test from 'node:test';
import assert from 'node:assert/strict';
import { sequenceLabels } from '../src/lib/sequenceLabels.ts';

test('today is the slot the sequence is up to; later planned days carry the next slots', () => {
  // Tuesday today, plan Push/Pull/Legs from Push, planned Mon/Wed/Fri.
  assert.deepEqual(sequenceLabels(['Push', 'Pull', 'Legs'], 1, [0, 2, 4]), [null, 'Push', 'Pull', null, 'Legs', null, null]);
});

test('the sequence wraps and long names are shortened to the first word', () => {
  assert.deepEqual(sequenceLabels(['Full body', 'Upper'], 0, [0, 2, 4]), ['Full', null, 'Upper', null, 'Full', null, null]);
});

test('no plan or no week today gives all dashes', () => {
  assert.deepEqual(sequenceLabels([], 1, [0]), Array(7).fill(null));
  assert.deepEqual(sequenceLabels(['Push'], -1, [0]), Array(7).fill(null));
});

test('a today-only pick labels today but does not enter the rotation', () => {
  assert.deepEqual(sequenceLabels(['Arms', 'Full body'], 0, [0, 2, 4], 'Chest'), ['Chest', null, 'Arms', null, 'Full', null, null]);
  assert.deepEqual(sequenceLabels(['Arms', 'Upper', 'Lower'], 0, [0, 1, 3, 5], 'Chest'), ['Chest', 'Arms', null, 'Upper', null, 'Lower', null]);
});
