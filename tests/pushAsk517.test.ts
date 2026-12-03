import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_ASK,
  MAX_ASKS,
  PUSH_ASK_KEY,
  hourLabel,
  normalizeAskState,
  parseAskState,
  readAskState,
  recordDenied,
  recordNotNow,
  shouldAsk,
  writeAskState,
  type PushAskState,
} from '../src/lib/pushAsk.ts';
import { cleanPlan, reminderFor } from '../api/_lib/reminders.ts';
import { plannedWeekdayNames, reminderExample, reminderPlan, type ReminderSource } from '../src/lib/reminderPlan.ts';
import { plannedWeekdays } from '../src/lib/weeklyStreak.ts';
import { buildPlan } from '../src/lib/generator.ts';
import { slotAt } from '../src/lib/sequence.ts';
import type { Profile, WeekPlan, WorkoutRecord } from '../src/types.ts';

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

// The plan: names from Today's slot sequence, dates from the week Plan shows, rest days out.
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
const fourDays = buildPlan({ daysPerWeek: 4 } as Profile);
const seeded = (over: Partial<ReminderSource> = {}): ReminderSource => ({
  plan: fourDays,
  planRevision: 0,
  programCursor: { revision: 0, seq: 1 },
  history: [finished('2026-11-30'), finished('2026-11-10')],
  weekPlan: week,
  ...over,
});
/** What Today's header names ("Planned today · …"): App passes `slotAt(...).name` to TodayTalk. */
const header = (state: ReminderSource) => slotAt(state.plan, state.planRevision, state.programCursor)?.name;

test('#517 plan: the title for today is exactly what the Today header shows, for the same saved state', () => {
  const thursday = new Date('2026-12-03T18:00:00');
  for (const seq of [0, 1, 2, 3, 6]) {
    const state = seeded({ programCursor: { revision: 0, seq } });
    const plan = reminderPlan({ state, now: thursday, minutes: 60, daysPerWeek: 5 });
    assert.equal(plan.days.find((day) => day.date === '2026-12-03')?.title, header(state), `seq ${seq}`);
    assert.equal(reminderExample(plan, '2026-12-03'), `${header(state)} today · 60 min`);
  }
  // A cursor from an older plan revision reads as the first slot, on both.
  const stale = seeded({ planRevision: 2, programCursor: { revision: 1, seq: 3 } });
  assert.equal(reminderPlan({ state: stale, now: thursday, minutes: 60, daysPerWeek: 5 }).days.find((day) => day.date === '2026-12-03')?.title, header(stale));
});

test('#517 plan: later training days take the next slots in order; rest days out; server accepts it', () => {
  const state = seeded();
  const plan = reminderPlan({ state, now: start, minutes: 35, daysPerWeek: 5 });
  assert.ok(cleanPlan(plan), 'passes the server shape check');
  const dates = plan.days.map((day) => day.date);
  assert.equal(dates[0], '2026-11-30');
  assert.ok(dates.every((date) => date >= '2026-11-30' && date <= '2026-12-15'));
  assert.ok(!dates.includes('2026-12-02') && !dates.includes('2026-12-06'), 'rest days left out');
  const names = fourDays.map((day) => day.name);
  const up = header(state);
  assert.equal(up, names[1]);
  // Missed days before today name the slot still waiting; from today on, the sequence in order.
  assert.deepEqual(plan.days.slice(0, 2), [
    { date: '2026-11-30', title: up, minutes: 35 },
    { date: '2026-12-01', title: up, minutes: 35 },
  ]);
  assert.deepEqual(plan.days.filter((day) => day.date > '2026-12-02').slice(0, 4).map((day) => day.title), [names[1], names[2], names[3], names[0]]);
  assert.ok(plan.days.every((day) => names.includes(day.title)), 'no rotation day-type words');
  assert.ok(dates.some((date) => date > '2026-12-06'), 'next week is planned too');
  assert.deepEqual(plan.done, ['2026-11-10', '2026-11-30']);
  // Yesterday was missed and today is a rest day: the server nudges about the slot still waiting.
  assert.deepEqual(reminderFor(plan, '2026-12-02'), { ...reminderFor(plan, '2026-12-02')!, kind: 'missed', title: `${up} is still waiting` });
  assert.equal(reminderFor(plan, '2026-12-03')?.title, `${up} today · 35 min`);
});

test('#517 example on a rest day: the next planned day with its weekday', () => {
  const state = seeded();
  const plan = reminderPlan({ state, now: start, minutes: 35, daysPerWeek: 5 });
  assert.equal(reminderExample(plan, '2026-12-02'), `${header(state)} · Thu`);
  assert.equal(reminderExample({ days: [], done: [] }, '2026-12-02'), null);
});

test('#517 plan: no saved plan yet, no planned days; long names fit the server', () => {
  assert.deepEqual(reminderPlan({ state: seeded({ plan: [] }), now: start, minutes: 35, daysPerWeek: 5 }).days, []);
  const long = seeded({ plan: [{ name: 'A very long custom day name that keeps on going', focus: ['Chest'] }], programCursor: null });
  const plan = reminderPlan({ state: long, now: start, minutes: 35, daysPerWeek: 5 });
  assert.ok(cleanPlan(plan));
  assert.ok(plan.days.every((day) => day.title.length <= 40));
});

test('#517 plan: missed-day nudge off leaves past days out, so no nudge', () => {
  const plan = reminderPlan({ state: seeded({ history: [] }), now: start, minutes: 35, daysPerWeek: 5, nudge: false });
  assert.ok(plan.days.every((day) => day.date >= '2026-12-02'));
  assert.equal(reminderFor(plan, '2026-12-02'), null);
});

test('#517 planned days are the This week card\'s pick (#518): daysPerWeek of the week\'s training days', () => {
  assert.equal(plannedWeekdayNames(week, 5), 'Mon · Tue · Thu · Fri · Sat');
  assert.equal(plannedWeekdayNames(week, 4), 'Mon · Tue · Fri · Sat');
  const plan = reminderPlan({ state: seeded(), now: start, minutes: 35, daysPerWeek: 4 });
  const thisWeek = plan.days.filter((day) => day.date <= '2026-12-06').map((day) => new Date(`${day.date}T12:00:00`).getDay());
  const card = plannedWeekdays(week, 4).map((index) => (index + 1) % 7);
  assert.deepEqual(thisWeek, card, 'reminders fall on the same days the This week card plans');
  // Wednesday is not planned and Thursday is not either at 4 days: the example names Friday.
  assert.equal(reminderExample(plan, '2026-12-02'), `${header(seeded())} · Fri`);
});

test('#517 blocked note: the iPhone Settings path on iPhone, the site settings elsewhere', async () => {
  const { blockedNote } = await import('../src/lib/pushAsk.ts');
  assert.match(blockedNote({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', touchPoints: 5 }).path, /Settings › Notifications › Home Strength/);
  assert.match(blockedNote({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130', touchPoints: 5 }).title, /this browser/);
});

// Review fixes (aac328d): a stored date in the future or a workout count above today's (a restore,
// a clock set back) must not hide the card for good.
test('#517 an ask dated in the future counts from now, so the 7 days still run out', () => {
  const ahead = recordNotNow(EMPTY_ASK, at(30), 1);
  const fixed = normalizeAskState(ahead, start, 1);
  assert.equal(fixed.asks[0].at, start.toISOString(), 'future date pulled back to now');
  assert.equal(ask({ state: fixed, now: at(7), completedWorkouts: 4 }), true);
  assert.equal(ask({ state: ahead, now: at(7), completedWorkouts: 4 }), false, 'unfixed, it would wait 30 days');
});

test('#517 more workouts stored than the history holds (Start over, restore): counted from today', () => {
  const before = recordNotNow(EMPTY_ASK, start, 12);
  const fixed = normalizeAskState(before, at(1), 2);
  assert.equal(fixed.asks[0].workouts, 2, 'baseline lowered to the history now');
  assert.equal(ask({ state: fixed, now: at(8), completedWorkouts: 5 }), true, '3 more after the restore');
  assert.equal(ask({ state: before, now: at(8), completedWorkouts: 5 }), false, 'unfixed, never');
});

test('#517 a sound record is returned as is (no re-render loop)', () => {
  const state = recordNotNow(EMPTY_ASK, start, 1);
  // App's clock only ticks in a session, so an ask minutes ahead of it is normal, not a future date.
  const fresh = recordNotNow(EMPTY_ASK, new Date(start.getTime() + 3 * 3_600_000), 1);
  assert.equal(normalizeAskState(fresh, start, 1), fresh);
  assert.equal(normalizeAskState(state, at(2), 3), state);
  assert.equal(normalizeAskState(EMPTY_ASK, start, 0), EMPTY_ASK);
});

// push.ts against a faked browser: Notification, a service worker and PushManager.
function fakeBrowser(permission: NotificationPermission, answer: NotificationPermission = permission) {
  const calls = { getRegistration: 0 };
  const notification = { permission, requestPermission: async () => answer };
  const registration = { pushManager: { getSubscription: async () => ({ endpoint: 'https://push.example/x' }) } };
  const nav = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130', platform: 'Linux', maxTouchPoints: 0, serviceWorker: { getRegistration: async () => { calls.getRegistration += 1; return registration; }, ready: Promise.resolve(registration) } };
  const win = { PushManager: function PushManager() {}, Notification: notification, matchMedia: () => ({ matches: false }) };
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'Notification', { value: notification, configurable: true, writable: true });
  return calls;
}

test('#517 pushAvailability: not granted reads off without looking up a subscription', async () => {
  const { pushAvailability } = await import('../src/lib/push.ts');
  const calls = fakeBrowser('default');
  assert.equal(await pushAvailability(), 'off');
  assert.equal(calls.getRegistration, 0, 'no subscription lookup unless granted');
  fakeBrowser('denied');
  assert.equal(await pushAvailability(), 'denied');
  const granted = fakeBrowser('granted');
  assert.equal(await pushAvailability(), 'on');
  assert.equal(granted.getRegistration, 1);
});

test('#517 enablePush: a prompt closed without an answer is dismissed, not denied', async () => {
  const { enablePush } = await import('../src/lib/push.ts');
  const plan = { days: [], done: [] };
  fakeBrowser('default', 'default');
  assert.equal(await enablePush({ plan }), 'dismissed');
  fakeBrowser('default', 'denied');
  assert.equal(await enablePush({ plan }), 'denied');
});
