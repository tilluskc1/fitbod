import assert from 'node:assert/strict';
import test from 'node:test';
import { setCallout, type CalloutInput } from '../src/lib/setCallout.ts';
import type { ExercisePerformance } from '../src/lib/progression.ts';

// S9: the line under Log compares the set just logged with history.
const NOW = new Date('2026-12-02T18:00:00');
const SAT = '2026-11-28T18:00:00';
const lb = (kg: number) => String(Math.round(kg * 2.2046 / 5) * 5);

function session(date: string, done: { weight: number; reps: number }[]): ExercisePerformance {
  return { workoutId: date, workoutName: 'Upper A', date, plannedSets: done.length, plannedWeight: 0, plannedReps: 0, done, lead: false };
}
function input(over: Partial<CalloutInput>): CalloutInput {
  return {
    name: 'Bench Press', set: { weight: 20.41, reps: 6 }, ordinal: 0, earlierToday: [],
    sessions: [session(SAT, [{ weight: 18.14, reps: 6 }]), session('2026-11-01T18:00:00', [{ weight: 22.68, reps: 5 }])],
    showLoad: lb, unitLabel: 'lb', holds: false, prefix: false, now: NOW, ...over,
  };
}

test('no line on the first-ever session of an exercise', () => {
  assert.equal(setCallout(input({ sessions: [] })), null);
});

test('heavier than last time: load delta in the lifter unit', () => {
  assert.deepEqual(setCallout(input({})), { kind: 'load', text: '45 × 6 · last Sat 40 × 6 · +5 lb' });
});

test('new best beats every earlier session', () => {
  const out = setCallout(input({ set: { weight: 22.68, reps: 6 } }));
  assert.deepEqual(out, { kind: 'best', text: 'New best · 50 × 6' });
  assert.equal(setCallout(input({ prefix: true, set: { weight: 22.68, reps: 6 } }))?.text, 'New best on Bench Press · 50 × 6');
});

test('matching a best set earlier today is not another new best', () => {
  const out = setCallout(input({ set: { weight: 22.68, reps: 6 }, ordinal: 1, earlierToday: [{ weight: 22.68, reps: 6 }] }));
  assert.equal(out?.kind, 'load');
});

test('same load, more reps', () => {
  const out = setCallout(input({ set: { weight: 18.14, reps: 8 } }));
  assert.deepEqual(out, { kind: 'reps', text: '40 × 8 · last Sat 40 × 6 · +2 reps' });
});

test('same as last time', () => {
  assert.deepEqual(setCallout(input({ set: { weight: 18.14, reps: 6 } })), { kind: 'same', text: '40 × 6 · same as last Sat' });
});

test('below: lighter, or the same load for fewer reps, with no minus', () => {
  assert.deepEqual(setCallout(input({ set: { weight: 15.88, reps: 6 } })), { kind: 'below', text: '35 × 6 · last Sat 40 × 6' });
  assert.equal(setCallout(input({ set: { weight: 18.14, reps: 4 } }))?.kind, 'below');
  assert.equal(setCallout(input({ set: { weight: 15.88, reps: 10 } }))?.kind, 'below');
});

test('set number N compares with the last session set N, else its last set', () => {
  const sessions = [session(SAT, [{ weight: 18.14, reps: 6 }, { weight: 18.14, reps: 4 }])];
  assert.equal(setCallout(input({ sessions, set: { weight: 18.14, reps: 4 }, ordinal: 1, earlierToday: [{ weight: 18.14, reps: 6 }] }))?.kind, 'same');
  assert.equal(setCallout(input({ sessions, set: { weight: 18.14, reps: 5 }, ordinal: 4, earlierToday: [{ weight: 18.14, reps: 6 }] }))?.kind, 'reps');
});

test('older than six days says last time', () => {
  const out = setCallout(input({ sessions: [session('2026-11-20T18:00:00', [{ weight: 18.14, reps: 6 }]), session('2026-11-01T18:00:00', [{ weight: 22.68, reps: 5 }])] }));
  assert.equal(out?.text, '45 × 6 · last time 40 × 6 · +5 lb');
});

test('bodyweight and timed holds compare reps or seconds', () => {
  const bw = [session(SAT, [{ weight: 0, reps: 10 }]), session('2026-11-01T18:00:00', [{ weight: 0, reps: 14 }])];
  assert.deepEqual(setCallout(input({ name: 'Push-up', sessions: bw, set: { weight: 0, reps: 12 } })),
    { kind: 'reps', text: '12 reps · last Sat 10 reps · +2 reps' });
  const hold = [session(SAT, [{ weight: 0, reps: 30 }]), session('2026-11-01T18:00:00', [{ weight: 0, reps: 60 }])];
  assert.deepEqual(setCallout(input({ name: 'Plank', sessions: hold, holds: true, set: { weight: 0, reps: 45 } })),
    { kind: 'reps', text: '45 sec · last Sat 30 sec · +15 sec' });
});

test('the last set of an exercise names it on the next card', () => {
  assert.equal(setCallout(input({ prefix: true }))?.text, 'Bench Press · 45 × 6 · last Sat 40 × 6 · +5 lb');
});

test('two stored loads that read the same are the same load, never below', () => {
  // 20.41 kg and 20.0 kg both read 45 lb.
  const sessions = [session(SAT, [{ weight: 20.41, reps: 6 }]), session('2026-11-01T18:00:00', [{ weight: 22.68, reps: 5 }])];
  assert.equal(setCallout(input({ sessions, set: { weight: 20.0, reps: 6 } }))?.kind, 'same');
  assert.equal(setCallout(input({ sessions, set: { weight: 20.0, reps: 7 } }))?.kind, 'reps');
});

test('kilograms read in kilograms', () => {
  const kg = (value: number) => String(Math.round(value * 2) / 2);
  const out = setCallout(input({ showLoad: kg, unitLabel: 'kg', set: { weight: 20, reps: 6 } }));
  assert.equal(out?.text, '20 × 6 · last Sat 18 × 6 · +2 kg');
});

test('six days reads the weekday, seven says last time', () => {
  const at = (date: string) => setCallout(input({ sessions: [session(date, [{ weight: 18.14, reps: 6 }]), session('2026-11-01T18:00:00', [{ weight: 22.68, reps: 5 }])] }))?.text;
  assert.equal(at('2026-11-26T09:00:00'), '45 × 6 · last Thu 40 × 6 · +5 lb');
  assert.equal(at('2026-11-25T09:00:00'), '45 × 6 · last time 40 × 6 · +5 lb');
});

test('a heavier set earlier today blocks a new best', () => {
  const out = setCallout(input({ set: { weight: 22.68, reps: 6 }, ordinal: 1, earlierToday: [{ weight: 24.95, reps: 5 }] }));
  assert.equal(out?.kind, 'load');
});

test('prefix on same and below lines', () => {
  assert.equal(setCallout(input({ prefix: true, set: { weight: 18.14, reps: 6 } }))?.text, 'Bench Press · 40 × 6 · same as last Sat');
  assert.equal(setCallout(input({ prefix: true, set: { weight: 15.88, reps: 6 } }))?.text, 'Bench Press · 35 × 6 · last Sat 40 × 6');
});
