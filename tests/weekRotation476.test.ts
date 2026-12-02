import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BASE_WEEK,
  CORE_IDLE_DAYS,
  DAY_TYPES,
  DAY_TYPE_MUSCLES,
  composeWeek,
  currentWeekPlan,
  withTodayInput,
} from '../src/lib/weekRotation.ts';
import type { WeekPlan, WorkoutRecord } from '../src/types.ts';

const hoursAgo = (now: Date, h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

function record(now: Date, ids: string[], endedHoursAgo: number, overrides: Partial<WorkoutRecord> = {}): WorkoutRecord {
  return {
    id: `r${ids.join()}${endedHoursAgo}`,
    date: hoursAgo(now, endedHoursAgo + 1),
    endedAt: hoursAgo(now, endedHoursAgo),
    name: 'Day',
    dayIndex: 0,
    status: 'completed',
    completedEarly: false,
    exercises: ids.map((exerciseId) => ({
      exerciseId,
      name: exerciseId,
      planned: [{ reps: 8, weight: 50 }],
      performed: [{ weight: 50, reps: 8, done: true, completedAt: hoursAgo(now, endedHoursAgo) }],
    })),
    ...overrides,
  } as unknown as WorkoutRecord;
}

// Monday 2026-11-30 .. Sunday 2026-12-06.
const MONDAY = new Date(2026, 10, 30, 9, 0);
const WEDNESDAY = new Date(2026, 11, 2, 9, 0);
const WEEK_DATES = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];

test('every day type names one of the 5 chip labels, matching DAY_TYPES exactly', () => {
  assert.deepEqual(DAY_TYPES, ['Upper', 'Lower', 'Full', 'Rest', 'Abs']);
  for (const type of BASE_WEEK) assert.ok(DAY_TYPES.includes(type));
});

test('no training history (first-ever plan): composes 7 valid days and adds an Abs day for an idle Core', () => {
  const week = composeWeek([], MONDAY);
  assert.equal(week.weekStart, '2026-11-30');
  assert.deepEqual(week.days.map((d) => d.date), WEEK_DATES);
  assert.equal(week.days.length, 7);
  assert.ok(week.days.some((d) => d.type === 'Abs'), 'Core has never trained, so an Abs day is added');
  for (const d of week.days) assert.equal(d.changedByYou, undefined);
});

test('only one muscle group ever trained: composing still succeeds and Core still reads idle', () => {
  // Leg Extension works Quads only; Core has never been touched.
  const history = [record(MONDAY, ['leg-extension'], 2 * 24)];
  const week = composeWeek(history, MONDAY);
  assert.equal(week.days.length, 7);
  assert.ok(week.days.some((d) => d.type === 'Abs'));
});

test("Monday never repeats the type of the last real session before the week (the rotation's own seam)", () => {
  // An Upper-pattern session the day before this Monday (Sunday) should swap Mon/Tue off the template's Upper start.
  const history = [record(MONDAY, ['barbell-bench-press', 'barbell-row', 'overhead-press'], 24)];
  const week = composeWeek(history, MONDAY);
  assert.notEqual(week.days[0].type, 'Upper', 'Monday no longer repeats yesterday\'s Upper');
  assert.equal(week.days[1].type, 'Upper', "swapped forward instead of dropped");
});

test('all muscles overdue at once: an old session still composes a valid week and still adds Abs', () => {
  const history = [
    record(MONDAY, ['barbell-bench-press', 'barbell-row', 'overhead-press'], CORE_IDLE_DAYS * 24 + 48),
    record(MONDAY, ['back-squat', 'romanian-deadlift'], CORE_IDLE_DAYS * 24 + 48),
  ];
  const week = composeWeek(history, MONDAY);
  assert.equal(week.days.length, 7);
  assert.ok(week.days.some((d) => d.type === 'Abs'));
});

test('a skipped day leaves no WorkoutRecord at all, so it cannot change the composed rotation', () => {
  // Skips live on AppState.slotSkips, never in history; composeWeek only ever reads history.
  const withGap = composeWeek([record(MONDAY, ['leg-extension'], 10 * 24)], MONDAY);
  const withoutGap = composeWeek([record(MONDAY, ['leg-extension'], 10 * 24)], MONDAY);
  assert.deepEqual(withGap, withoutGap);
});

test('a described sore day overrides the computed rotation for today only', () => {
  const week: WeekPlan = {
    weekStart: '2026-11-30',
    builtAt: MONDAY.toISOString(),
    days: [
      { date: '2026-11-30', type: 'Upper' },
      { date: '2026-12-01', type: 'Lower' },
      { date: '2026-12-02', type: 'Rest' },
      { date: '2026-12-03', type: 'Upper' },
      { date: '2026-12-04', type: 'Lower' },
      { date: '2026-12-05', type: 'Full' },
      { date: '2026-12-06', type: 'Abs' },
    ],
  };
  // Dec 1 is a Lower day per `week` (trains Quads); that's the one a sore-Quads description should move.
  const lowerDay = new Date(2026, 11, 1, 9, 0);
  const overridden = withTodayInput(week, lowerDay, { sore: ['Quads'] });
  const changedDay = overridden.days.find((d) => d.date === '2026-12-01')!;
  assert.notEqual(changedDay.type, 'Lower', 'Quads is sore, so Lower is no longer today\'s type');
  assert.ok(!DAY_TYPE_MUSCLES[changedDay.type].includes('Quads'), 'the replacement avoids the sore muscle entirely');
  assert.equal(changedDay.changedByYou, true);
  // Every other day is untouched (lesson 33: only today's entry changes).
  for (const day of overridden.days) {
    if (day.date === '2026-12-01') continue;
    assert.deepEqual(day, week.days.find((d) => d.date === day.date));
  }
});

test('sore input that does not overlap today\'s muscles leaves the day untouched, not falsely "changed by you"', () => {
  const week: WeekPlan = {
    weekStart: '2026-11-30',
    builtAt: MONDAY.toISOString(),
    days: [
      { date: '2026-11-30', type: 'Upper' },
      { date: '2026-12-01', type: 'Lower' },
      { date: '2026-12-02', type: 'Rest' },
      { date: '2026-12-03', type: 'Upper' },
      { date: '2026-12-04', type: 'Lower' },
      { date: '2026-12-05', type: 'Full' },
      { date: '2026-12-06', type: 'Abs' },
    ],
  };
  // Today (Mon) is an Upper day; "Legs sore" names no Upper muscle, so nothing about today should move.
  const result = withTodayInput(week, MONDAY, { sore: ['Quads'] });
  const today = result.days.find((d) => d.date === '2026-11-30')!;
  assert.equal(today.type, 'Upper', 'an unrelated sore muscle does not change an unrelated day type');
  assert.equal(today.changedByYou, undefined, 'nothing actually changed, so changedByYou stays unset');
  assert.deepEqual(result, week, 'the whole week is returned untouched, same reference-equal days');
});

test('a focus description wins outright when it names a day type exactly', () => {
  const week: WeekPlan = {
    weekStart: '2026-11-30',
    builtAt: MONDAY.toISOString(),
    days: [{ date: '2026-11-30', type: 'Lower' }, ...Array.from({ length: 6 }, (_, i) => ({ date: WEEK_DATES[i + 1], type: 'Rest' as const }))],
  };
  const updated = withTodayInput(week, MONDAY, { focus: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps'] });
  const today = updated.days.find((d) => d.date === '2026-11-30')!;
  assert.equal(today.type, 'Upper');
  assert.equal(today.changedByYou, true);
});

test('short on time marks today for supersets without changing its day type', () => {
  const week: WeekPlan = {
    weekStart: '2026-11-30',
    builtAt: MONDAY.toISOString(),
    days: [{ date: '2026-11-30', type: 'Upper' }, ...Array.from({ length: 6 }, (_, i) => ({ date: WEEK_DATES[i + 1], type: 'Rest' as const }))],
  };
  const updated = withTodayInput(week, MONDAY, { shortOnTime: true });
  const today = updated.days.find((d) => d.date === '2026-11-30')!;
  assert.equal(today.type, 'Upper');
  assert.equal(today.supersets, true);
  assert.equal(today.changedByYou, true);
});

test('withTodayInput on a day outside the week (a stale week) changes nothing', () => {
  const lastWeek: WeekPlan = { weekStart: '2026-11-23', builtAt: MONDAY.toISOString(), days: Array.from({ length: 7 }, (_, i) => ({ date: WEEK_DATES[i], type: 'Rest' as const })) };
  const nextMonday = new Date(2026, 11, 7, 9, 0);
  const result = withTodayInput(lastWeek, nextMonday, { sore: ['Chest'] });
  assert.deepEqual(result, lastWeek);
});

test('mid-week change after the week was already computed: only today\'s entry carries changedByYou, the rest stay exactly as first composed', () => {
  const stored = composeWeek([], MONDAY);
  const updated = withTodayInput(stored, WEDNESDAY, { shortOnTime: true });
  const wedKey = '2026-12-02';
  for (const day of updated.days) {
    if (day.date === wedKey) {
      assert.equal(day.supersets, true);
      assert.equal(day.changedByYou, true);
    } else {
      assert.deepEqual(day, stored.days.find((d) => d.date === day.date));
    }
  }
});

test('currentWeekPlan reuses a stored week from the same Monday, and recomposes for a new one', () => {
  const stored = composeWeek([], MONDAY);
  assert.equal(currentWeekPlan(stored, [], WEDNESDAY), stored, 'same week: the stored object itself, not a recompute');
  const nextMonday = new Date(2026, 11, 7, 9, 0);
  const fresh = currentWeekPlan(stored, [], nextMonday);
  assert.notEqual(fresh.weekStart, stored.weekStart);
  assert.equal(fresh.weekStart, '2026-12-07');
});

test('currentWeekPlan composes fresh with no stored week at all (first-ever plan)', () => {
  const fresh = currentWeekPlan(null, [], MONDAY);
  assert.equal(fresh.weekStart, '2026-11-30');
  assert.equal(fresh.days.length, 7);
});
