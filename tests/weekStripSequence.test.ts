import test from 'node:test';
import assert from 'node:assert/strict';
import { sequenceLabels } from '../src/lib/sequenceLabels.ts';
import type { DayType, WeekPlan, WorkoutRecord } from '../src/types.ts';
import { plannedWeekdays, weekCard } from '../src/lib/weeklyStreak.ts';
import { doneTodayName } from '../src/lib/todayDone.ts';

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

// (batch1-4) Plan's strip and Today's This week card name the planned days from the one sequence
// (nextNames), so a day never reads Push on one and Pull on the other.
const WEEK: WeekPlan = {
  weekStart: '2026-11-09',
  builtAt: '2026-11-09T08:00:00.000Z',
  days: (['Upper', 'Rest', 'Lower', 'Rest', 'Full', 'Rest', 'Rest'] as DayType[]).map((type, index) => ({ date: `2026-11-${String(9 + index).padStart(2, '0')}`, type })),
};
const noon = (day: string) => new Date(`${day}T12:00:00`);
const finished = (day: string, name: string): WorkoutRecord => {
  const date = new Date(`${day}T18:00:00`).toISOString();
  return {
    id: `w-${day}`, date, name, dayIndex: 0, status: 'completed', completedEarly: false, endedAt: date,
    exercises: [{ exerciseId: 'goblet-squat', name: 'Squat', planned: [{ weight: 10, reps: 8 }],
      performed: [{ weight: 10, reps: 8, done: true, completedAt: date }] }],
  };
};
/** The card's name for a weekday ("Pull Fri" gives "Pull"), or undefined. */
const cardName = (list: string, short: string) => list.split(' · ').find((item) => item.endsWith(` ${short}`))?.slice(0, -short.length - 1).split(' ')[0];

test('today planned and untrained, an earlier day missed: card and strip name every planned day alike', () => {
  const now = noon('2026-11-11'); // Wednesday; Monday was missed
  const names = ['Push', 'Pull', 'Legs'];
  const card = weekCard({ history: [], now, daysPerWeek: 3, week: WEEK, nextNames: names });
  const strip = sequenceLabels(names, 2, plannedWeekdays(WEEK, 3));
  assert.equal(strip[2], 'Push');
  assert.equal(cardName(card.list, 'Wed'), strip[2], 'today: the slot Today shows');
  assert.equal(cardName(card.list, 'Fri'), strip[4], 'the next planned day');
});

test('today already done: the rotation starts at the slot up next on both', () => {
  const history = [finished('2026-11-11', 'Push')];
  const now = noon('2026-11-11');
  const names = ['Pull', 'Legs', 'Push']; // the cursor has moved past Push
  assert.equal(doneTodayName(history, now), 'Push');
  const card = weekCard({ history, now, daysPerWeek: 3, week: WEEK, nextNames: names });
  const strip = sequenceLabels(names, 2, plannedWeekdays(WEEK, 3), undefined, doneTodayName(history, now) ?? undefined);
  assert.equal(strip[2], 'Push', 'today reads what was done');
  assert.equal(strip[4], 'Pull');
  assert.equal(cardName(card.list, 'Fri'), strip[4]);
  assert.equal(doneTodayName([], now), null);
});
