// (#512, D3) Today knows when the day is done: one pure read of history, the week plan and the open workout.
process.env.TZ = 'America/New_York';

import assert from 'node:assert/strict';
import test from 'node:test';
import type { DayType, WeekPlan, WorkoutRecord } from '../src/types.ts';
import { doneToday } from '../src/lib/todayDone.ts';

let seq = 0;
function session(day: string, opts: { time?: string; sets?: number; of?: number; status?: WorkoutRecord['status']; name?: string } = {}): WorkoutRecord {
  const date = new Date(`${day}T${opts.time ?? '07:00'}:00`).toISOString();
  const of = opts.of ?? 3;
  const sets = opts.sets ?? of;
  seq += 1;
  return {
    id: `w${seq}`, date, name: opts.name ?? 'Upper A', dayIndex: 0, status: opts.status ?? 'completed',
    completedEarly: false, endedAt: date,
    exercises: [{ exerciseId: 'goblet-squat', name: 'Squat', planned: Array.from({ length: of }, () => ({ weight: 10, reps: 8 })),
      performed: Array.from({ length: of }, (_, index) => ({ weight: 10, reps: 8, done: index < sets, completedAt: index < sets ? date : null })) }],
  };
}
function plan(start: string, types: DayType[]): WeekPlan {
  const [y, m, d] = start.split('-').map(Number);
  return {
    weekStart: start, builtAt: `${start}T08:00:00.000Z`,
    days: types.map((type, index) => {
      const at = new Date(y, m - 1, d + index);
      return { date: `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`, type };
    }),
  };
}
// Mon 30 Nov 2026 week; training Mon, Tue, Thu, Sat.
const week = plan('2026-11-30', ['Upper', 'Lower', 'Rest', 'Upper', 'Rest', 'Lower', 'Rest'] as DayType[]);
const monday = new Date('2026-11-30T19:00:00');

test('a finished workout today reads Done with its name, logged sets and the next planned day', () => {
  const done = doneToday({ history: [session('2026-11-30', { of: 23 })], now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: false });
  assert.equal(done?.label, 'Done · Upper A · 23 sets · Next: Lower A Tue');
});

test('sets count only what was logged, and one set is "1 set"', () => {
  const done = doneToday({ history: [session('2026-11-30', { sets: 1, of: 5 })], now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: false });
  assert.equal(done?.label, 'Done · Upper A · 1 set · Next: Lower A Tue');
});

test('no workout today, or one from yesterday, is not done', () => {
  assert.equal(doneToday({ history: [], now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: false }), null);
  assert.equal(doneToday({ history: [session('2026-11-29', { time: '23:30' })], now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: false }), null);
});

test('an open workout wins: never Done while one is open', () => {
  const open = session('2026-11-30', { status: 'active', time: '18:00' });
  assert.equal(doneToday({ history: [session('2026-11-30')], now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: Boolean(open) }), null);
});

test('a completed record with no logged set is not a workout (same rule as the week ring)', () => {
  assert.equal(doneToday({ history: [session('2026-11-30', { sets: 0 })], now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: false }), null);
});

test('two workouts today: the latest one names the chip', () => {
  const history = [session('2026-11-30', { time: '07:00', name: 'Upper A' }), session('2026-11-30', { time: '12:00', name: 'Arms', of: 6 })];
  assert.equal(doneToday({ history, now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: false })?.label, 'Done · Arms · 6 sets · Next: Lower A Tue');
});

test('no planned day left this week: Next names the workout without a weekday', () => {
  const saturday = new Date('2026-12-05T19:00:00');
  const done = doneToday({ history: [session('2026-12-05', { name: 'Lower B', of: 20 })], now: saturday, daysPerWeek: 4, week, nextName: 'Upper A', open: false });
  assert.equal(done?.label, 'Done · Lower B · 20 sets · Next: Upper A');
});

test('no next workout name: the chip stops after the sets', () => {
  const done = doneToday({ history: [session('2026-11-30', { of: 4 })], now: monday, daysPerWeek: 4, week, nextName: '  ', open: false });
  assert.equal(done?.label, 'Done · Upper A · 4 sets');
});

test('(design P1) the hero line says what was logged and when the next day is, in words', () => {
  const done = doneToday({ history: [session('2026-11-30', { of: 23 })], now: monday, daysPerWeek: 4, week, nextName: 'Lower A', open: false });
  assert.equal(done?.line, '23 sets logged. Next: Lower A on Tuesday');
  const saturday = new Date('2026-12-05T19:00:00');
  assert.equal(doneToday({ history: [session('2026-12-05', { name: 'Lower B', of: 20 })], now: saturday, daysPerWeek: 4, week, nextName: 'Upper A', open: false })?.line, '20 sets logged. Next: Upper A');
  assert.equal(doneToday({ history: [session('2026-11-30', { of: 4 })], now: monday, daysPerWeek: 4, week, nextName: '  ', open: false })?.line, '4 sets logged.');
});
