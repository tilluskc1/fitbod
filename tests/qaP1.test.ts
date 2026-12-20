import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyCorrection, createSession, editSet, logSet, revertBurst, type CarryResult, type Followers } from '../src/lib/session.ts';
import { correctionRepsBlur, correctionRepsKeystroke, typedReps } from '../src/lib/units.ts';
import { repsCap } from '../src/lib/validate.ts';
import { sequenceLabels } from '../src/lib/sequenceLabels.ts';
import { plannedWeekdays, weekCard } from '../src/lib/weeklyStreak.ts';
import { composeWeek } from '../src/lib/weekRotation.ts';
import { doneTodayName } from '../src/lib/todayDone.ts';
import type { AppState, WorkoutRecord } from '../src/types.ts';

// The three P1s from the 2026-12-20 ship QA (REPORT.md ISSUE-001, -002, -003).
const NOW = '2026-12-20T10:00:00.000Z';
const ID = 'barbell-bench-press';
const CAP = repsCap(false);

function bench(reps = 6, done = false): WorkoutRecord {
  return createSession({ id: 'qa-p1', name: 'Push', dayIndex: 0, now: NOW, exercises: [{
    exerciseId: ID, name: 'Barbell Bench Press',
    planned: Array.from({ length: 5 }, () => ({ weight: 20.412, reps })),
    performed: Array.from({ length: 5 }, () => ({ weight: 20.412, reps, done, completedAt: done ? NOW : null })),
  }] });
}
const repsOf = (s: WorkoutRecord) => s.exercises[0].performed.map((set) => set.reps);

/* ---------------- ISSUE-003: History reps correction ---------------- */

/** The History reps box as ProgressScreen runs it: save per keystroke unless null (a draft), revert on blur. */
function historyBox(state: AppState, keys: string[]): { state: AppState; shown: string } {
  const workout = state.history[0];
  const focused = workout.exercises[0].performed[0].reps;
  let text = String(focused || '');
  const save = (reps: number) => { state = applyCorrection(state, workout.id, 0, 0, { reps }, NOW); };
  for (const key of keys) {
    text = key === 'Backspace' ? text.slice(0, -1) : text + key;
    const next = correctionRepsKeystroke(text, focused, CAP);
    if (next) save(next.reps);
  }
  const revert = correctionRepsBlur(text, focused, CAP);
  if (revert !== null) {
    text = revert ? String(revert) : '';
    save(revert);
  }
  return { state, shown: text };
}
const logged = (): AppState => ({ profile: null, plan: [], history: [{ ...bench(6, true), status: 'completed' }], current: null });
const savedReps = (state: AppState) => state.history[0].exercises[0].performed[0].reps;

test('ISSUE-003: Backspace on a logged 6 leaves a blank draft, so typing 8 saves 8, not 68', () => {
  // The old box was bound to the stored value: a logged set refuses 0, so Backspace snapped back to "6".
  assert.equal(correctionRepsKeystroke('', 6, CAP), null, 'a blank box is a draft, not a save');
  const { state, shown } = historyBox(logged(), ['Backspace', '8']);
  assert.equal(shown, '8');
  assert.equal(savedReps(state), 8);
  assert.notEqual(savedReps(state), 68);
});

test('ISSUE-003: 1000, 101, 12.5, -1, 0 and blank are refused and the box reverts to the saved value', () => {
  for (const typed of ['1000', '101', '12.5', '-1', '0', '']) {
    const keys = ['Backspace', ...typed.split('')];
    const { state, shown } = historyBox(logged(), keys);
    assert.equal(savedReps(state), 6, `${JSON.stringify(typed)}: the stored count stays 6`);
    assert.equal(shown, '6', `${JSON.stringify(typed)}: the box shows 6 again after blur`);
  }
});

test('ISSUE-003: a valid two-digit retype saves the whole number', () => {
  const { state } = historyBox(logged(), ['Backspace', '1', '2']);
  assert.equal(savedReps(state), 12);
});

/* ---------------- ISSUE-002: key-by-key 1000 in the logger and the logged-set editor ---------------- */

/** A keystroke burst as App runs it: followers fixed by the first keystroke, Undo's values merged by set. */
function typeBurst(s: WorkoutRecord, set: number, texts: string[]) {
  let followers: Followers | undefined;
  const previous: CarryResult['previous'] = [];
  const origin = s.exercises[0].performed[set].reps;
  for (const text of texts) {
    const next = typedReps(text, s.exercises[0].performed[set].reps, CAP);
    if (next.refused) {
      // (ISSUE-002) TrainScreen now refuses a typed key as a whole, as a paste: the burst reverts to its origin.
      return { session: revertBurst(s, 0, ID, set, { reps: origin }, previous, NOW), refused: text };
    }
    const result = editSet(s, 0, set, { reps: next.reps }, NOW, followers);
    followers = result.followers;
    for (const p of result.previous) if (!previous.some((q) => q.index === p.index)) previous.push(p);
    s = result.session;
  }
  return { session: s, refused: null };
}

test('ISSUE-002: typing 1, 0, 0, 0 never leaves 100 on set 1 or on any later set', () => {
  const typing = typeBurst(bench(6), 0, ['', '1', '10', '100', '1000']);
  assert.equal(typing.refused, '1000');
  assert.deepEqual(repsOf(typing.session), [6, 6, 6, 6, 6], 'the burst that carried 100 is undone everywhere');
  // Logging set 1 now logs 6, not 100.
  const after = logSet(typing.session, 0, 0, NOW);
  assert.equal(after.exercises[0].performed[0].reps, 6);
  assert.ok(!repsOf(after).includes(100));
});

test('ISSUE-002: the logged-set editor refuses key-by-key 1000 the same way', () => {
  let s = logSet(bench(6), 0, 0, NOW);
  const typing = typeBurst(s, 0, ['', '1', '10', '100', '1000']);
  s = typing.session;
  assert.equal(s.exercises[0].performed[0].done, true);
  assert.deepEqual(repsOf(s), [6, 6, 6, 6, 6]);
});

test('ISSUE-002: valid key-by-key counts still work and carry (8, 12, and 100 when meant)', () => {
  assert.deepEqual(repsOf(typeBurst(bench(6), 0, ['', '8']).session), [8, 8, 8, 8, 8]);
  assert.deepEqual(repsOf(typeBurst(bench(6), 0, ['', '1', '12']).session), [12, 12, 12, 12, 12]);
  assert.deepEqual(repsOf(typeBurst(bench(6), 0, ['', '1', '10', '100']).session), [100, 100, 100, 100, 100]);
});

test('ISSUE-002: the logger cell refuses a typed reps key as a whole, not by ignoring the key', () => {
  const source = readFileSync('src/screens/TrainScreen.tsx', 'utf8');
  const typeReps = source.slice(source.indexOf('const typeReps ='), source.indexOf('// (#371) − and +'));
  assert.match(typeReps, /refuse\(setIndex, key, repsLimitMessage\(holdUnit\), \{ reps: set\.reps \}, false\)/,
    'a typed key past the cap takes the paste path: the burst reverts and nothing is kept');
  // (ISSUE-002) "100" in the reps box takes a smaller size so it is not clipped.
  assert.match(readFileSync('src/index.css', 'utf8'), /\.lg-field--r \.lg-input\[data-len="3"\]/);
});

/* ---------------- ISSUE-001: Today's first-week card agrees with Plan's strip ---------------- */

const NAMES = ['Push', 'Pull', 'Legs'];
const at = (day: string) => new Date(`${day}T10:00:00`);
const finished = (day: string, name: string): WorkoutRecord => {
  const date = new Date(`${day}T10:30:00`).toISOString();
  return {
    id: `w-${day}`, date, name, dayIndex: 0, status: 'completed', completedEarly: false, endedAt: date,
    exercises: [{ exerciseId: ID, name: 'Barbell Bench Press', planned: [{ weight: 20, reps: 6 }],
      performed: [{ weight: 20, reps: 6, done: true, completedAt: date }] }],
  };
};
/** Plan's strip as "Push Wed" items, and the card's list, read the same way. */
function both(history: WorkoutRecord[], now: Date, names: string[]) {
  const week = composeWeek(history, now);
  const todayIndex = (now.getDay() + 6) % 7;
  const short = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const strip = sequenceLabels(names, todayIndex, plannedWeekdays(week, 3), undefined, doneTodayName(history, now) ?? undefined)
    .flatMap((label, index) => (label ? [`${label} ${short[index]}`] : []));
  const card = weekCard({ history, now, daysPerWeek: 3, week, nextNames: names });
  return { strip, card, list: card.list.split(' · ').filter(Boolean) };
}

test('ISSUE-001: a new lifter on Sunday, Monday or Wednesday sees the same days on Today and Plan, none missed', () => {
  for (const [day, expected] of [
    ['2026-12-20', ['Push Sun']],
    ['2026-12-21', ['Push Mon', 'Pull Fri', 'Legs Sun']],
    ['2026-12-23', ['Push Wed', 'Pull Fri', 'Legs Sun']],
  ] as const) {
    const { strip, card, list } = both([], at(day), NAMES);
    assert.equal(card.eyebrow, 'Your first week', day);
    assert.deepEqual(strip, expected, `${day}: Plan's strip`);
    assert.deepEqual(list, expected, `${day}: Today's card matches the strip`);
    assert.equal(card.days.filter((d) => d.marker === 'miss').length, 0, `${day}: nothing before signup is missed`);
    assert.equal(card.legend, false, `${day}: no missed-day legend`);
    assert.equal(card.headline, `${list.length} ${list.length === 1 ? 'day' : 'days'} planned`, `${day}: the count matches the list`);
    assert.ok(list.length <= 3, `${day}: a first week never lists more days than the 3 a week chosen`);
  }
});

test('ISSUE-001: after Sunday\'s workout the card lists Sunday alone, matches the strip, and counts 1', () => {
  // Finishing recomposes the week (Mon, Thu, Sat) and moves the cursor on: the old card listed 4 days under "3 days planned".
  const history = [finished('2026-12-20', 'Push')];
  const { strip, card, list } = both(history, at('2026-12-20'), ['Pull', 'Legs', 'Push']);
  assert.deepEqual(strip, ['Push Sun']);
  assert.deepEqual(list, ['Push Sun']);
  assert.equal(card.headline, '1 day planned');
  assert.equal(card.days.filter((d) => d.marker === 'miss').length, 0);
});

test('ISSUE-001: a first week trained earlier still marks a planned day missed after that first session', () => {
  // Trained Monday, so the account existed then; a planned Wednesday left untrained by Friday is a real miss.
  const week = { weekStart: '2026-12-21', builtAt: '2026-12-21T08:00:00.000Z',
    days: (['Upper', 'Rest', 'Lower', 'Rest', 'Full', 'Rest', 'Rest'] as const).map((type, i) => ({ date: `2026-12-${21 + i}`, type })) };
  const card = weekCard({ history: [finished('2026-12-21', 'Push')], now: at('2026-12-25'), daysPerWeek: 3, week, nextNames: ['Pull', 'Legs', 'Push'] });
  assert.equal(card.state, 'first');
  assert.deepEqual(card.days.filter((d) => d.marker === 'miss').map((d) => d.short), ['Wed']);
});
