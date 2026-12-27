// Weeks are the lifter's local Monday-to-Sunday; pin a zone with a DST change (Sun 1 Nov 2026) nearby.
process.env.TZ = 'America/New_York';

import assert from 'node:assert/strict';
import test from 'node:test';
import type { DayType, WeekPlan, WorkoutRecord } from '../src/types.ts';
import {
  keepThreshold,
  plannedWeekdays,
  weekCard,
  weekDays,
  weekSummary,
  weeklyStreak,
} from '../src/lib/weeklyStreak.ts';

let seq = 0;
/** A session at local `day` `time`: completed with `sets` logged sets unless told otherwise. */
function session(day: string, opts: { time?: string; sets?: number; status?: WorkoutRecord['status']; name?: string } = {}): WorkoutRecord {
  const date = new Date(`${day}T${opts.time ?? '18:00'}:00`).toISOString();
  const sets = opts.sets ?? 3;
  seq += 1;
  return {
    id: `w${seq}`, date, name: opts.name ?? 'Upper A', dayIndex: 0, status: opts.status ?? 'completed',
    completedEarly: false, endedAt: date,
    exercises: [{ exerciseId: 'goblet-squat', name: 'Squat', planned: [{ weight: 10, reps: 8 }, { weight: 10, reps: 8 }, { weight: 10, reps: 8 }],
      performed: Array.from({ length: 3 }, (_, index) => ({ weight: 10, reps: 8, done: index < sets, completedAt: index < sets ? date : null })) }],
  };
}

/** A week plan for the Monday `start`, with these seven day types. */
function plan(start: string, types: DayType[]): WeekPlan {
  const [y, m, d] = start.split('-').map(Number);
  return {
    weekStart: start,
    builtAt: `${start}T08:00:00.000Z`,
    days: types.map((type, index) => {
      const at = new Date(y, m - 1, d + index);
      return { date: `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`, type };
    }),
  };
}

/** Local noon on `day`. */
const noon = (day: string) => new Date(`${day}T12:00:00`);
/** The mockup's plan: Upper A Tue, Lower A Thu, Full Fri. */
const MOCK_TYPES: DayType[] = ['Rest', 'Upper', 'Rest', 'Lower', 'Full', 'Rest', 'Rest'];
const NAMES = ['Upper A', 'Lower A', 'Full'];
/** One week per Monday: kept = Tue and Thu trained, not kept = Tue only. */
function history(mondays: string[], kept: boolean[]): WorkoutRecord[] {
  return mondays.flatMap((monday, index) => {
    const [y, m, d] = monday.split('-').map(Number);
    const day = (offset: number) => {
      const at = new Date(y, m - 1, d + offset);
      return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    };
    return kept[index] ? [session(day(1)), session(day(3))] : [session(day(1))];
  });
}
const SIX_WEEKS = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09'];

test('the keep rule is one fewer than planned, never below one', () => {
  assert.equal(keepThreshold(1), 1);
  assert.equal(keepThreshold(2), 1);
  assert.equal(keepThreshold(3), 2);
  assert.equal(keepThreshold(6), 5);
});

test('weekSummary counts distinct local days, Monday to Sunday, from counted sessions only', () => {
  const history = [
    session('2026-11-16', { time: '07:00' }),
    session('2026-11-16', { time: '19:00', sets: 2 }), // a second session the same day: one day
    session('2026-11-18', { status: 'active' }), // not finished
    session('2026-11-19', { sets: 0 }), // finished with nothing logged
    session('2026-11-22', { time: '23:30' }), // Sunday late: still this week
    session('2026-11-23', { time: '00:30' }), // Monday early: next week
    session('2026-11-15', { time: '23:30' }), // the Sunday before: last week
  ];
  const week = weekSummary(history, '2026-11-16');
  assert.deepEqual(week, { weekStart: '2026-11-16', daysTrained: 2, sessions: 3, sets: 8, trainedDates: ['2026-11-16', '2026-11-22'] });
  // A Date anywhere in the week reads the same week.
  assert.deepEqual(weekSummary(history, noon('2026-11-19')), week);
  // Across the DST change (Sun 1 Nov): the week of Mon 26 Oct ends Sunday night, local time.
  const dst = [session('2026-11-01', { time: '23:30' }), session('2026-11-02', { time: '00:30' })];
  assert.equal(weekSummary(dst, '2026-10-26').daysTrained, 1);
  assert.equal(weekSummary(dst, '2026-11-02').daysTrained, 1);
});

test('planned weekdays are an even pick of the week plan\'s training days', () => {
  const base = plan('2026-11-16', ['Upper', 'Lower', 'Rest', 'Upper', 'Lower', 'Full', 'Rest']);
  assert.deepEqual(plannedWeekdays(base, 3), [0, 3, 5]);
  assert.deepEqual(plannedWeekdays(base, 2), [0, 5]);
  assert.deepEqual(plannedWeekdays(base, 1), [0]);
  assert.deepEqual(plannedWeekdays(base, 5), [0, 1, 3, 4, 5]);
  // More days than training days: Rest days fill in, in order.
  assert.deepEqual(plannedWeekdays(base, 6), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(plannedWeekdays(plan('2026-11-16', MOCK_TYPES), 3), [1, 3, 4]);
  // Every pick is a training day of the Plan screen's week (lesson 33).
  for (let k = 1; k <= 5; k += 1) {
    for (const index of plannedWeekdays(base, k)) assert.notEqual(base.days[index].type, 'Rest');
  }
  // No week plan at all: the first days of the week.
  assert.deepEqual(plannedWeekdays(null, 3), [0, 1, 2]);
});

test('day markers: done, planned, missed and rest; an off-plan day covers the earliest miss', () => {
  const planned = [1, 3, 4]; // Tue, Thu, Fri
  const markers = (history: WorkoutRecord[], day: string) => weekDays(history, noon(day), planned).map((d) => d.marker).join(' ');
  // Wednesday, Tuesday missed.
  assert.equal(markers([], '2026-11-18'), 'rest miss rest plan plan rest rest');
  // Monday trained off plan: it covers Tuesday.
  assert.equal(markers([session('2026-11-16')], '2026-11-18'), 'done rest rest plan plan rest rest');
  // Today planned and untrained stays planned; once trained it is done.
  assert.equal(markers([], '2026-11-19'), 'rest miss rest plan plan rest rest');
  assert.equal(markers([session('2026-11-19')], '2026-11-19'), 'rest miss rest done plan rest rest');
  const today = weekDays([], noon('2026-11-18'), planned).filter((d) => d.today);
  assert.deepEqual(today.map((d) => d.long), ['Wednesday']);
});

test('the streak runs back from last week; this week adds one only once kept', () => {
  const past = history(SIX_WEEKS.slice(0, 5), [true, true, false, true, true]);
  const monday = weeklyStreak(past, noon('2026-11-09'), 3);
  assert.equal(monday.run, 2);
  assert.equal(monday.current, 2);
  assert.equal(monday.best, 2);
  assert.equal(monday.thisWeekKept, false);
  assert.equal(monday.firstWeek, false);
  assert.deepEqual(monday.recent.map((w) => w.kept), [true, true, false, true, true]);

  const kept = weeklyStreak([...past, session('2026-11-10'), session('2026-11-12')], noon('2026-11-13'), 3);
  assert.equal(kept.current, 3);
  assert.equal(kept.best, 3);

  // A lifter who started on 19 Oct: earlier weeks are not missed and never shown.
  const late = weeklyStreak(history(SIX_WEEKS.slice(2, 5), [true, true, true]), noon('2026-11-09'), 3);
  assert.equal(late.recent.length, 3);
  assert.equal(late.run, 3);

  // Only five past weeks show.
  assert.equal(weeklyStreak(history(SIX_WEEKS, [true, true, true, true, true, true]), noon('2026-11-16'), 3).recent.length, 5);
});

test('the first week has nothing missed and no streak', () => {
  const first = weeklyStreak([session('2026-11-17')], noon('2026-11-18'), 3);
  assert.equal(first.firstWeek, true);
  assert.equal(first.current, 0);
  assert.deepEqual(first.recent, []);
  assert.equal(weeklyStreak([], noon('2026-11-18'), 3).firstWeek, true);
});

test('the card reads the mockup\'s copy in each of the five states', () => {
  const week = plan('2026-11-09', MOCK_TYPES);
  const past = history(SIX_WEEKS.slice(0, 5), [true, true, false, true, true]);

  const monday = weekCard({ history: past, now: noon('2026-11-09'), daysPerWeek: 3, week, nextNames: NAMES });
  assert.equal(monday.state, 'active');
  assert.deepEqual(monday.chip, { text: '2 weeks kept', tone: 'streak' });
  // (ISSUE-001) Today is the slot up next, as Plan's strip shows it, so Monday is listed and counted too.
  assert.equal(monday.headline, '4 days planned');
  assert.equal(monday.body, 'Train 2 of 3 to keep your week and your 2-week run.');
  assert.equal(`${monday.listLabel} ${monday.list}`, 'Planned: Upper A Mon · Lower A Tue · Full Thu · Upper A Fri');
  assert.equal(monday.legend, false);
  assert.equal(monday.ring, 0);
  assert.equal(monday.recent?.summary, '2 weeks in a row');
  assert.deepEqual(monday.recent?.weeks.map((w) => w.label), ['W-5', 'W-4', 'W-3', 'W-2', 'W-1', 'Now']);

  const midweek = weekCard({ history: past, now: noon('2026-11-11'), daysPerWeek: 3, week, nextNames: NAMES });
  assert.equal(midweek.headline, 'Tuesday slipped.');
  assert.equal(midweek.body, '2 more days keep your week and your 2-week run.');
  assert.equal(midweek.legend, true);
  assert.equal(midweek.days.map((d) => d.marker).join(' '), 'rest miss plan plan plan rest rest');
  assert.equal(midweek.list, 'Upper A Tue · Upper A Wed · Lower A Thu · Full Fri', 'a missed day takes a plan name too');

  const keptHistory = [...past, session('2026-11-10', { name: 'Upper A' }), session('2026-11-12', { name: 'Lower A' }), session('2026-11-13', { name: 'Full' })];
  const kept = weekCard({ history: keptHistory, now: noon('2026-11-13'), daysPerWeek: 3, week, nextNames: ['Upper A'] });
  assert.equal(kept.state, 'kept');
  assert.equal(kept.headline, 'Week kept.');
  assert.equal(`${kept.body} ${kept.bodyTail}`, '3 of 3 days done. 3 weeks in a row.');
  assert.equal(`${kept.listLabel} ${kept.list}`, 'Done: Upper A Tue · Lower A Thu · Full Fri');
  assert.equal(kept.ring, 1);
  assert.deepEqual(kept.chip, { text: '3 weeks kept', tone: 'streak' });
  assert.equal(kept.recent?.weeks.at(-1)?.kept, true);

  const brokenPast = history(SIX_WEEKS, [true, true, true, true, true, false]);
  const broken = weekCard({ history: brokenPast, now: noon('2026-11-16'), daysPerWeek: 3, week: plan('2026-11-16', MOCK_TYPES), nextNames: NAMES });
  assert.equal(broken.state, 'broken');
  assert.deepEqual(broken.chip, { text: 'Best run: 5 weeks', tone: 'soft' });
  assert.equal(broken.headline, 'A fresh start.');
  assert.equal(broken.body, 'Last week was lighter. Train 2 of 3 days to start a new run.');
  assert.equal(broken.recent?.summary, 'Last week: not kept');
  assert.doesNotMatch([broken.headline, broken.body, broken.chip?.text, broken.recent?.summary].join(' '), /fail|broke|lost|streak/i, 'no shame words');

  const first = weekCard({ history: [], now: noon('2026-11-17'), daysPerWeek: 3, week: plan('2026-11-16', MOCK_TYPES), nextNames: NAMES });
  assert.equal(first.state, 'first');
  assert.equal(first.eyebrow, 'Your first week');
  assert.equal(first.chip, null);
  assert.equal(first.recent, null);
  assert.equal(first.headline, '3 days planned');
  assert.equal(first.body, 'Train 2 of 3 and your run starts. It builds one kept week at a time.');
});

test('singular weeks and days read correctly', () => {
  const one = history(['2026-11-02'], [true]);
  const card = weekCard({ history: [...one, session('2026-11-10')], now: noon('2026-11-11'), daysPerWeek: 3, week: plan('2026-11-09', MOCK_TYPES), nextNames: NAMES });
  assert.deepEqual(card.chip, { text: '1 week kept', tone: 'streak' });
  assert.equal(card.headline, '1 more day keeps your week.');
  assert.equal(card.body, '1 of 3 days done. Your 1-week run is on.');
  assert.equal(card.recent?.summary, '1 week in a row');
  // A first week kept: the run has started, in the singular.
  const firstKept = weekCard({ history: [session('2026-11-10'), session('2026-11-12')], now: noon('2026-11-12'), daysPerWeek: 3, week: plan('2026-11-09', MOCK_TYPES) });
  assert.equal(firstKept.state, 'kept');
  assert.equal(firstKept.bodyTail, 'Your run has started.');
  assert.deepEqual(firstKept.chip, { text: '1 week kept', tone: 'streak' });
});

test('a week that can no longer be kept says so kindly', () => {
  const past = history(SIX_WEEKS.slice(0, 5), [true, true, true, true, true]);
  // Sunday, nothing trained, two days needed: only today is left.
  const card = weekCard({ history: past, now: noon('2026-11-15'), daysPerWeek: 3, week: plan('2026-11-09', MOCK_TYPES) });
  assert.equal(card.headline, 'A lighter week.');
  assert.match(card.body, /^Train when you can\./);
});

test('QA ISSUE-002: a cut-short session today keeps the slot, so the card agrees with Plan\'s strip', async () => {
  const { sequenceLabels } = await import('../src/lib/sequenceLabels.ts');
  const { doneTodayName } = await import('../src/lib/todayDone.ts');
  const week = plan('2026-12-21', ['Rest', 'Rest', 'Rest', 'Rest', 'Upper', 'Upper', 'Upper']);
  const saturday = noon('2026-12-26');
  // One of three sets, on a plan slot: partial, so the plan did not advance and Push is still up next.
  const partial = { ...session('2026-12-26', { time: '10:00', sets: 1, name: 'Push' }), slotSeq: 0 };
  const stillPush = ['Push', 'Pull', 'Legs'];
  const card = weekCard({ history: [partial], now: saturday, daysPerWeek: 3, week, nextNames: stillPush });
  assert.equal(`${card.listLabel} ${card.list}`, 'Planned: Push Sat · Pull Sun');
  const strip = sequenceLabels(stillPush, 5, [4, 5, 6], undefined, doneTodayName([partial], saturday) ?? undefined);
  assert.deepEqual(strip.slice(5), ['Push', 'Pull'], 'Plan\'s strip reads the same days');
  // A full session moved the plan on to Pull: still Push Sat · Pull Sun.
  const full = { ...session('2026-12-26', { time: '10:00', name: 'Push' }), slotSeq: 0 };
  const movedOn = weekCard({ history: [full], now: saturday, daysPerWeek: 3, week, nextNames: ['Pull', 'Legs', 'Push'] });
  assert.equal(movedOn.list, 'Push Sat · Pull Sun');
  // Before any session: unchanged.
  assert.equal(weekCard({ history: [], now: saturday, daysPerWeek: 3, week, nextNames: stillPush }).list, 'Push Sat · Pull Sun');
});
