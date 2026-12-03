import assert from 'node:assert/strict';
import test from 'node:test';
import { prTarget, type PrTargetInput } from '../src/lib/prTarget.ts';
import type { ExercisePerformance } from '../src/lib/progression.ts';

// S15 (#522): the reserved line under Log, before the set is logged.
const SAT = '2026-11-28T18:00:00';
const lb = (kg: number) => String(Math.round(kg * 2.2046 / 5) * 5);
const kg = (value: number) => String(Math.round(value * 10) / 10);

function session(date: string, done: { weight: number; reps: number }[]): ExercisePerformance {
  return { workoutId: date, workoutName: 'Upper A', date, plannedSets: done.length, plannedWeight: 0, plannedReps: 0, done, lead: false };
}
// History: last Sat 45 × 6 (x2), a month ago the PR 50 × 5.
function input(over: Partial<PrTargetInput>): PrTargetInput {
  return {
    set: { weight: 22.68, reps: 6 }, earlierToday: [], deload: false, pulledBack: false,
    sessions: [session(SAT, [{ weight: 20.41, reps: 6 }, { weight: 20.41, reps: 6 }]), session('2026-11-01T18:00:00', [{ weight: 22.68, reps: 5 }])],
    showLoad: lb, unitLabel: 'lb', holds: false, ...over,
  };
}

test('beats the PR at the same load: rep delta, singular', () => {
  assert.deepEqual(prTarget(input({})), { kind: 'beat', text: 'Log 50 × 6 to beat your PR by 1 rep' });
});

test('beats the PR at the same load: rep delta, plural', () => {
  assert.equal(prTarget(input({ set: { weight: 22.68, reps: 8 } })).text, 'Log 50 × 8 to beat your PR by 3 reps');
});

test('beats the PR on load: load delta in lb', () => {
  assert.deepEqual(prTarget(input({ set: { weight: 24.95, reps: 3 } })), { kind: 'beat', text: 'Log 55 × 3 to beat your PR by 5 lb' });
});

test('beats the PR on load: load delta in kg', () => {
  const out = prTarget(input({ set: { weight: 25, reps: 3 }, showLoad: kg, unitLabel: 'kg' }));
  assert.deepEqual(out, { kind: 'beat', text: 'Log 25 × 3 to beat your PR by 2.3 kg' });
});

test('condition 1: no completed past session gives the plain line', () => {
  assert.deepEqual(prTarget(input({ sessions: [] })), { kind: 'plain', text: 'Planned 50 lb × 6 reps' });
  assert.equal(prTarget(input({ sessions: [session(SAT, [])] })).kind, 'plain');
});

test('condition 2: a set that does not beat the PR is plain', () => {
  assert.equal(prTarget(input({ set: { weight: 22.68, reps: 5 } })).kind, 'plain');
  assert.equal(prTarget(input({ set: { weight: 20.41, reps: 12 } })).kind, 'plain');
});

test('condition 2: a PR beaten earlier today raises the bar', () => {
  const out = prTarget(input({ earlierToday: [{ weight: 22.68, reps: 6 }] }));
  assert.equal(out.kind, 'plain');
});

test('condition 3: a deload week is plain', () => {
  assert.deepEqual(prTarget(input({ deload: true })), { kind: 'plain', text: 'Planned 50 lb × 6 reps' });
});

test('condition 4: an earlier set below its matched prior set is plain', () => {
  // Set 1 today 45 × 5 against last Sat set 1 45 × 6.
  assert.equal(prTarget(input({ earlierToday: [{ weight: 20.41, reps: 5 }] })).kind, 'plain');
  // Lighter than the matched set.
  assert.equal(prTarget(input({ earlierToday: [{ weight: 18.14, reps: 8 }] })).kind, 'plain');
  // Past the last session's set count, it matches that session's last set.
  assert.equal(prTarget(input({ earlierToday: [{ weight: 20.41, reps: 6 }, { weight: 20.41, reps: 6 }, { weight: 20.41, reps: 5 }] })).kind, 'plain');
  // Meeting the matched set keeps the target.
  assert.equal(prTarget(input({ earlierToday: [{ weight: 20.41, reps: 6 }] })).kind, 'beat');
});

test('condition 5: pulled back for soreness or the time budget is plain', () => {
  assert.equal(prTarget(input({ pulledBack: true })).kind, 'plain');
});

test('the plain line has no beat or PR words', () => {
  for (const over of [{ sessions: [] }, { deload: true }, { pulledBack: true }, { set: { weight: 18.14, reps: 1 } }]) {
    const text = prTarget(input(over)).text;
    assert.doesNotMatch(text, /beat|PR/);
  }
  assert.equal(prTarget(input({ sessions: [], set: { weight: 18.14, reps: 1 } })).text, 'Planned 40 lb × 1 rep');
});

test('holds count seconds', () => {
  const sessions = [session(SAT, [{ weight: 0, reps: 30 }])];
  assert.deepEqual(prTarget(input({ sessions, set: { weight: 0, reps: 40 }, holds: true, noWeight: true })), { kind: 'beat', text: 'Log 40 sec to beat your PR by 10 sec' });
});

test('bodyweight reps', () => {
  const sessions = [session(SAT, [{ weight: 0, reps: 10 }])];
  assert.deepEqual(prTarget(input({ sessions, set: { weight: 0, reps: 11 }, noWeight: true })), { kind: 'beat', text: 'Log 11 reps to beat your PR by 1 rep' });
  assert.equal(prTarget(input({ sessions: [], set: { weight: 0, reps: 11 }, noWeight: true })).text, 'Planned 11 reps');
});
