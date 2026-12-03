// (#519, S12) The Sunday weekly review. Local Monday-to-Sunday weeks; pin a zone with a DST change nearby.
process.env.TZ = 'America/New_York';

import assert from 'node:assert/strict';
import test from 'node:test';
import type { WorkoutRecord } from '../src/types.ts';
import { weekSummary, weeklyStreak } from '../src/lib/weeklyStreak.ts';
import {
  highVolume, nextWeekPreview, reviewCoachLine, reviewWeeks, showsReviewCard, weekPrs, weekRange, weekReview,
} from '../src/lib/weeklyReview.ts';
import type { CoachLineInput } from '../src/lib/weeklyReview.ts';
import { readReviewedWeeks, REVIEWED_WEEKS_KEY, withReviewedWeek, writeReviewedWeeks } from '../src/lib/reviewedWeeks.ts';

let seq = 0;
/** A completed session at local `day` 18:00: `sets` logged sets of `exerciseId` at `weight` kg × `reps`. */
function session(day: string, opts: { sets?: number; weight?: number; reps?: number; exerciseId?: string; status?: WorkoutRecord['status'] } = {}): WorkoutRecord {
  const date = new Date(`${day}T18:00:00`).toISOString();
  const sets = opts.sets ?? 3;
  seq += 1;
  return {
    id: `w${seq}`, date, name: 'Upper A', dayIndex: 0, status: opts.status ?? 'completed', completedEarly: false, endedAt: date,
    exercises: [{
      exerciseId: opts.exerciseId ?? 'barbell-bench-press', name: 'Bench Press',
      planned: Array.from({ length: Math.max(sets, 1) }, () => ({ weight: opts.weight ?? 60, reps: opts.reps ?? 8 })),
      performed: Array.from({ length: Math.max(sets, 1) }, () => ({ weight: opts.weight ?? 60, reps: opts.reps ?? 8, done: sets > 0, completedAt: sets > 0 ? date : null })),
    }],
  };
}
const noon = (day: string) => new Date(`${day}T12:00:00`);
const base: CoachLineInput = { sessions: 3, planned: 3, sets: 30, prs: 0, firstWeek: false, reducedLoad: false, highVolume: false };

test('rule 1: the first week overrides everything', () => {
  assert.equal(reviewCoachLine({ ...base, firstWeek: true, prs: 2, sessions: 1, sets: 1 }), 'First week logged: 1 session, 1 set. Welcome in.');
  assert.equal(reviewCoachLine({ ...base, firstWeek: true }), 'First week logged: 3 sessions, 30 sets. Welcome in.');
});

test('rule 2: no sessions', () => {
  assert.equal(reviewCoachLine({ ...base, sessions: 0, sets: 0 }), 'No sessions logged this week. Next week starts fresh.');
});

test('rule 3: under half the plan, not zero', () => {
  assert.equal(reviewCoachLine({ ...base, sessions: 1, sets: 21 }), 'A short week: 1 session, 21 sets. Back on plan next week.');
  assert.equal(reviewCoachLine({ ...base, planned: 5, sessions: 2, sets: 1, reducedLoad: true }), 'A short week: 2 sessions, 1 set. Back on plan next week.');
});

test('rule 4: reduced load, at half the plan or more, pluralised', () => {
  assert.equal(reviewCoachLine({ ...base, planned: 2, sessions: 1, sets: 21, reducedLoad: true }), 'A lighter week: 1 session and 21 sets. Rest counts too.');
  assert.equal(reviewCoachLine({ ...base, reducedLoad: true, prs: 2 }), 'A lighter week: 3 sessions and 30 sets. Rest counts too.');
});

test('rule 5: on plan with PRs, plural and singular', () => {
  assert.equal(reviewCoachLine({ ...base, sets: 62, prs: 2 }), 'Strong week: 3 sessions, 62 sets, 2 PRs.');
  assert.equal(reviewCoachLine({ ...base, sessions: 4, prs: 1, highVolume: true }), 'Strong week: 4 sessions, 30 sets, 1 PR.');
});

test('rule 6: on plan, high volume, no PRs', () => {
  assert.equal(reviewCoachLine({ ...base, highVolume: true }), 'Full week: 3 sessions, 30 sets logged.');
});

test('rule 7: on plan, no PRs', () => {
  assert.equal(reviewCoachLine(base), 'On plan: 3 sessions, 30 sets logged.');
  assert.equal(reviewCoachLine({ ...base, planned: 1, sessions: 1, sets: 1 }), 'On plan: 1 session, 1 set logged.');
});

test('gap: half the plan or more, under it, not reduced', () => {
  assert.equal(reviewCoachLine({ ...base, sessions: 2, sets: 20 }), 'This week: 2 sessions, 20 sets logged.');
  assert.equal(reviewCoachLine({ ...base, planned: 4, sessions: 2, sets: 20, prs: 3 }), 'This week: 2 sessions, 20 sets logged.');
});

test('weekSummary: a key names its week\'s Monday; an unparseable key is an empty week, never NaN', () => {
  const history = [session('2026-11-24'), session('2026-11-26')];
  assert.deepEqual(weekSummary(history, '2026-11-26'), weekSummary(history, '2026-11-23'));
  assert.equal(weekSummary(history, '2026-11-29').weekStart, '2026-11-23');
  assert.equal(weekSummary(history, '2026-11-29').sessions, 2);
  for (const bad of ['', 'garbage', '2026-xx-01', 'NaN-NaN-NaN']) {
    const empty = weekSummary(history, bad);
    assert.equal(empty.sessions, 0);
    assert.equal(empty.sets, 0);
    assert.ok(!empty.weekStart.includes('NaN') || empty.weekStart === bad, `weekStart ${empty.weekStart}`);
  }
});

test('one source: the review\'s sets equal weekSummary\'s and the This week card\'s', () => {
  const history = [
    session('2026-11-16', { sets: 5 }), session('2026-11-24', { sets: 4 }), session('2026-11-26', { sets: 3 }),
    session('2026-11-27', { sets: 0 }), session('2026-11-28', { sets: 2, status: 'active' }),
    session('2026-11-30', { sets: 7 }),
  ];
  const sunday = noon('2026-11-29');
  const review = weekReview(history, sunday, 3);
  assert.ok(review);
  assert.equal(review.sets, weekSummary(history, sunday).sets);
  assert.equal(review.sets, weeklyStreak(history, sunday, 3).thisWeek.sets);
  assert.equal(review.sets, 7);
  assert.equal(review.sessions, weeklyStreak(history, sunday, 3).thisWeek.sessions);
  assert.equal(reviewWeeks(history, sunday, 3)[0].sets, review.sets);
});

test('PRs reuse S9\'s New best: heavier or more reps beats every earlier session; a first session is none', () => {
  const history = [
    session('2026-11-17', { weight: 60 }),
    session('2026-11-24', { weight: 62.5 }), // new best
    session('2026-11-25', { weight: 60, exerciseId: 'goblet-squat' }), // first ever: none
    session('2026-11-27', { weight: 62.5, reps: 8 }), // same as best: none
  ];
  assert.equal(weekPrs(history, '2026-11-23'), 1);
  history.push(session('2026-11-28', { weight: 62.5, reps: 9 }), session('2026-11-28', { weight: 65, exerciseId: 'goblet-squat' }));
  assert.equal(weekPrs(history, '2026-11-23'), 3);
  assert.equal(weekPrs(history, '2026-11-16'), 0);
});

test('PRs are judged only against counted earlier sessions (completed with logged work), as S9 is', () => {
  // A completed session with nothing logged is not counted. Read as the "last session" it would block
  // S9's line (no logged set to compare), hiding this week's real best.
  const history = [
    session('2026-11-17', { weight: 60 }),
    session('2026-11-19', { sets: 0, weight: 40 }), // completed, nothing logged: not counted
    session('2026-11-24', { weight: 62.5 }), // new best over 60
  ];
  assert.equal(weekPrs(history, '2026-11-23'), 1);
  // An open (not completed) heavier session does not hide a real best either.
  const withOpen = [session('2026-11-17', { weight: 60 }), session('2026-11-18', { weight: 80, status: 'active' }), session('2026-11-24', { weight: 62.5 })];
  assert.equal(weekPrs(withOpen, '2026-11-23'), 1);
});

test('rule 6 high volume: 1.2 × the average of up to 4 earlier weeks with sessions, at least 2 of them', () => {
  const monday = new Date(2026, 10, 23);
  const two = [session('2026-11-10', { sets: 10 }), session('2026-11-17', { sets: 10 })];
  assert.equal(highVolume(two, monday, 12), true);
  assert.equal(highVolume(two, monday, 11), false);
  assert.equal(highVolume([session('2026-11-17', { sets: 10 })], monday, 30), false);
  // A week five back does not count.
  assert.equal(highVolume([session('2026-10-19', { sets: 1 }), session('2026-11-17', { sets: 10 })], monday, 30), false);
});

test('the Sunday card: Sunday only, not while a workout is open, not once dismissed, not in an empty first week', () => {
  const history = [session('2026-11-17'), session('2026-11-24')];
  assert.equal(showsReviewCard(history, noon('2026-11-29'), { workoutOpen: false, dismissed: [] }), true);
  assert.equal(showsReviewCard(history, noon('2026-11-28'), { workoutOpen: false, dismissed: [] }), false);
  assert.equal(showsReviewCard(history, noon('2026-11-29'), { workoutOpen: true, dismissed: [] }), false);
  assert.equal(showsReviewCard(history, noon('2026-11-29'), { workoutOpen: false, dismissed: ['2026-11-23'] }), false);
  // A later week with no session still reviews (rule 2); a first week with none does not show.
  assert.equal(showsReviewCard(history, noon('2026-12-06'), { workoutOpen: false, dismissed: [] }), true);
  assert.equal(showsReviewCard([], noon('2026-11-29'), { workoutOpen: false, dismissed: [] }), false);
  assert.equal(weekReview(history, noon('2026-12-06'), 3)?.line, 'No sessions logged this week. Next week starts fresh.');
});

test('Progress › Weeks: newest first, from the first trained week, the current week only from its Sunday', () => {
  const history = [session('2026-11-10'), session('2026-11-24'), session('2026-11-26')];
  const sunday = reviewWeeks(history, noon('2026-11-29'), 3).map((week) => week.weekStart);
  assert.deepEqual(sunday, ['2026-11-23', '2026-11-16', '2026-11-09']);
  const saturday = reviewWeeks(history, noon('2026-11-28'), 3).map((week) => week.weekStart);
  assert.deepEqual(saturday, ['2026-11-16', '2026-11-09']);
  assert.deepEqual(reviewWeeks([], noon('2026-11-29'), 3), []);
  const weeks = reviewWeeks(history, noon('2026-11-29'), 3);
  assert.equal(weeks[2].line, 'First week logged: 1 session, 3 sets. Welcome in.');
  assert.equal(weeks[1].line, 'No sessions logged this week. Next week starts fresh.');
  assert.equal(weeks[0].line, 'This week: 2 sessions, 6 sets logged.');
});

test('edge: a Monday session after Sunday\'s review belongs to the new week; last week keeps its numbers', () => {
  const history = [session('2026-11-17'), session('2026-11-24'), session('2026-11-26')];
  const before = weekReview(history, '2026-11-23', 3);
  history.push(session('2026-11-30', { sets: 9 }));
  const monday = noon('2026-11-30');
  const after = reviewWeeks(history, monday, 3);
  assert.deepEqual(after[0], before);
  assert.equal(after.some((week) => week.weekStart === '2026-11-30'), false);
  assert.equal(showsReviewCard(history, monday, { workoutOpen: false, dismissed: ['2026-11-23'] }), false);
  assert.equal(showsReviewCard(history, noon('2026-12-06'), { workoutOpen: false, dismissed: ['2026-11-23'] }), true);
});

test('edge: a Sunday session after dismissing updates Weeks, and the card stays away', () => {
  const history = [session('2026-11-17'), session('2026-11-24')];
  const sunday = noon('2026-11-29');
  assert.equal(reviewWeeks(history, sunday, 3)[0].sessions, 1);
  history.push(session('2026-11-29', { sets: 4 }));
  assert.equal(reviewWeeks(history, sunday, 3)[0].sessions, 2);
  assert.equal(reviewWeeks(history, sunday, 3)[0].sets, 7);
  assert.equal(showsReviewCard(history, sunday, { workoutOpen: false, dismissed: ['2026-11-23'] }), false);
});

test('week range reads like the mockup, across months too', () => {
  assert.equal(weekRange(new Date(2026, 10, 23)), 'Nov 23–29');
  assert.equal(weekRange(new Date(2026, 10, 30)), 'Nov 30–Dec 6');
});

test('next week: S11\'s planned weekdays, named by the plan in turn', () => {
  const next = nextWeekPreview([], noon('2026-11-29'), 3, ['Upper A', 'Lower A', 'Full'], 58);
  assert.equal(next.days, 3);
  assert.equal(next.items.length, 3);
  assert.deepEqual(next.items.map((item) => item.split(' ').slice(0, -1).join(' ')), ['Upper A', 'Lower A', 'Full']);
  assert.equal(next.minutes, 58);
  assert.equal(nextWeekPreview([], noon('2026-11-29'), 2, [], 40).items.length, 2);
});

test('dismissed weeks: device-local, newest 12, unreadable reads as none', () => {
  const data = new Map<string, string>();
  const fake = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
  assert.deepEqual(readReviewedWeeks(fake), []);
  let list: string[] = [];
  for (let week = 1; week <= 15; week += 1) list = withReviewedWeek(list, `2026-01-${String(week).padStart(2, '0')}`, true);
  assert.equal(list.length, 12);
  assert.equal(list[0], '2026-01-15');
  writeReviewedWeeks(list, fake);
  assert.deepEqual(readReviewedWeeks(fake), list);
  assert.deepEqual(withReviewedWeek(list, '2026-01-15', false)[0], '2026-01-14');
  writeReviewedWeeks([], fake);
  assert.equal(data.has(REVIEWED_WEEKS_KEY), false);
  data.set(REVIEWED_WEEKS_KEY, '{nope');
  assert.deepEqual(readReviewedWeeks(fake), []);
  data.set(REVIEWED_WEEKS_KEY, JSON.stringify(['2026-11-23', 5, 'x']));
  assert.deepEqual(readReviewedWeeks(fake), ['2026-11-23']);
});
