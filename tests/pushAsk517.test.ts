import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_ASK,
  MAX_ASKS,
  PUSH_ASK_KEY,
  hourLabel,
  parseAskState,
  readAskState,
  recordDenied,
  recordNotNow,
  shouldAsk,
  writeAskState,
  type PushAskState,
} from '../src/lib/pushAsk.ts';
import { cleanPlan, reminderFor } from '../api/_lib/reminders.ts';
import { plannedWeekdays, reminderPlan } from '../src/lib/reminderPlan.ts';
import type { WeekPlan, WorkoutRecord } from '../src/types.ts';

// #517 S10: when Today asks to turn on reminders (Piper-approved policy) and the plan the phone sends.
const DAY = 86_400_000;
const start = new Date('2026-12-02T18:00:00');
const at = (days: number) => new Date(start.getTime() + days * DAY);
const ask = (over: Partial<Parameters<typeof shouldAsk>[0]> = {}) =>
  shouldAsk({ availability: 'off', completedWorkouts: 1, state: EMPTY_ASK, now: start, ...over });

test('#517 never on first open: no finished workout, no card', () => {
  assert.equal(ask({ completedWorkouts: 0 }), false);
});

test('#517 shows after the first finished workout (and on iPhone Safari, for the install steps)', () => {
  assert.equal(ask(), true);
  assert.equal(ask({ availability: 'needs-install' }), true);
});

test('#517 not known yet, unsupported, already on or blocked: never', () => {
  for (const availability of [null, 'unsupported', 'on', 'denied'] as const) {
    assert.equal(ask({ availability, completedWorkouts: 9 }), false, String(availability));
  }
});

test('#517 Not now: hidden until BOTH 7 days AND 3 more workouts, whichever is later', () => {
  const state = recordNotNow(EMPTY_ASK, start, 1);
  assert.equal(state.asks.length, 1);
  assert.equal(ask({ state }), false);
  // 7 days, but only 2 more workouts.
  assert.equal(ask({ state, now: at(8), completedWorkouts: 3 }), false);
  // 3 more workouts, but only 6 days.
  assert.equal(ask({ state, now: at(6), completedWorkouts: 4 }), false);
  // Both.
  assert.equal(ask({ state, now: at(7), completedWorkouts: 4 }), true);
});

test('#517 at most 2 asks in total, then Settings only', () => {
  const twice = recordNotNow(recordNotNow(EMPTY_ASK, start, 1), at(7), 4);
  assert.equal(twice.asks.length, MAX_ASKS);
  assert.equal(ask({ state: twice, now: at(60), completedWorkouts: 40 }), false);
  assert.equal(recordNotNow(twice, at(70), 50).asks.length, MAX_ASKS, 'never stores more than two');
});

test('#517 the permission prompt refused: never again', () => {
  const state = recordDenied(EMPTY_ASK);
  assert.equal(ask({ state, now: at(60), completedWorkouts: 40 }), false);
  assert.equal(ask({ state, availability: 'off' }), false);
});

test('#517 stored record: versioned, read back, junk refused', () => {
  const memory = new Map<string, string>();
  const store = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => void memory.set(key, value) };
  assert.deepEqual(readAskState(store), EMPTY_ASK);
  const state: PushAskState = { ...recordNotNow(EMPTY_ASK, start, 1), hour: 6, nudge: false };
  writeAskState(state, store);
  assert.ok(memory.has(PUSH_ASK_KEY));
  assert.deepEqual(readAskState(store), state);
  for (const bad of ['{', 'null', '{"v":2,"asks":[]}', '{"v":1}', '[]']) assert.deepEqual(parseAskState(bad), EMPTY_ASK, bad);
  assert.deepEqual(parseAskState('{"v":1,"asks":[{"at":"nope","workouts":1}],"hour":31,"denied":"yes"}'), EMPTY_ASK);
  const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  assert.deepEqual(readAskState(throwing), EMPTY_ASK);
  writeAskState(state, throwing);
});

test('#517 hour labels', () => {
  assert.deepEqual([0, 7, 12, 18].map(hourLabel), ['12 AM', '7 AM', '12 PM', '6 PM']);
});

// The plan: week rotation days, rest days out, two days back to about two weeks ahead.
const week: WeekPlan = {
  weekStart: '2026-11-30',
  builtAt: '2026-11-30T08:00:00.000Z',
  days: [
    { date: '2026-11-30', type: 'Upper' },
    { date: '2026-12-01', type: 'Lower' },
    { date: '2026-12-02', type: 'Rest' },
    { date: '2026-12-03', type: 'Upper' },
    { date: '2026-12-04', type: 'Lower' },
    { date: '2026-12-05', type: 'Full' },
    { date: '2026-12-06', type: 'Rest' },
  ],
};
const finished = (date: string): WorkoutRecord =>
  ({ id: date, date: `${date}T09:00:00`, endedAt: `${date}T09:45:00`, name: 'Upper A', dayIndex: 0, status: 'completed', completedEarly: false, exercises: [] }) as WorkoutRecord;

test('#517 plan: planned days from 2 days ago to 13 ahead, rest days out, server accepts it', () => {
  const history = [finished('2026-11-30'), finished('2026-11-10')];
  const plan = reminderPlan({ week, history, now: start, minutes: 35 });
  assert.ok(cleanPlan(plan), 'passes the server shape check');
  const dates = plan.days.map((day) => day.date);
  assert.equal(dates[0], '2026-11-30');
  assert.ok(dates.every((date) => date >= '2026-11-30' && date <= '2026-12-15'));
  assert.ok(!dates.includes('2026-12-02') && !dates.includes('2026-12-06'), 'rest days left out');
  assert.deepEqual(plan.days.slice(0, 2), [
    { date: '2026-11-30', title: 'Upper body', minutes: 35 },
    { date: '2026-12-01', title: 'Lower body', minutes: 35 },
  ]);
  assert.ok(dates.some((date) => date > '2026-12-06'), 'next week is planned too');
  assert.deepEqual(plan.done, ['2026-11-10', '2026-11-30']);
  // Yesterday (Lower) was missed and today is a rest day: the server nudges about it.
  assert.equal(reminderFor(plan, '2026-12-02')?.kind, 'missed');
  assert.equal(reminderFor(plan, '2026-12-03')?.title, 'Upper body today · 35 min');
});

test('#517 plan: missed-day nudge off leaves past days out, so no nudge', () => {
  const plan = reminderPlan({ week, history: [], now: start, minutes: 35, nudge: false });
  assert.ok(plan.days.every((day) => day.date >= '2026-12-02'));
  assert.equal(reminderFor(plan, '2026-12-02'), null);
});

test('#517 the Time row names this week’s planned weekdays', () => {
  assert.equal(plannedWeekdays(week), 'Mon · Tue · Thu · Fri · Sat');
});

test('#517 blocked note: the iPhone Settings path on iPhone, the site settings elsewhere', async () => {
  const { blockedNote } = await import('../src/lib/pushAsk.ts');
  assert.match(blockedNote({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', touchPoints: 5 }).path, /Settings › Notifications › Home Strength/);
  assert.match(blockedNote({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130', touchPoints: 5 }).title, /this browser/);
});
