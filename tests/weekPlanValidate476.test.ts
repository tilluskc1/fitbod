import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_STATE, mergeImport } from '../src/lib/storage.ts';
import { validateState } from '../src/lib/validate.ts';
import type { AppState, WeekPlan } from '../src/types.ts';

// #476 The composed week rotation: one optional field, like installNoteDismissals (#307).
const with_ = (weekPlan?: unknown) =>
  ({ ...EMPTY_STATE, ...(weekPlan === undefined ? {} : { weekPlan }) }) as AppState;

const DAY = (date: string, type: string, extra: Record<string, unknown> = {}) => ({ date, type, ...extra });

const aWeek = (): WeekPlan => ({
  weekStart: '2026-11-30',
  builtAt: '2026-11-30T09:00:00.000Z',
  days: [
    DAY('2026-11-30', 'Upper'),
    DAY('2026-12-01', 'Lower'),
    DAY('2026-12-02', 'Rest'),
    DAY('2026-12-03', 'Upper', { supersets: true }),
    DAY('2026-12-04', 'Lower'),
    DAY('2026-12-05', 'Full'),
    DAY('2026-12-06', 'Abs', { changedByYou: true }),
  ],
}) as unknown as WeekPlan;

test('#476 validate: absent stays absent; null is kept as null; a well-formed week round-trips', () => {
  const none = validateState(with_());
  assert.ok(none.ok);
  assert.equal('weekPlan' in none.state, false);

  const withNull = validateState(with_(null));
  assert.ok(withNull.ok);
  assert.equal(withNull.state.weekPlan, null);

  const week = aWeek();
  const ok = validateState(with_(week));
  assert.ok(ok.ok);
  assert.deepEqual(ok.state.weekPlan, week);
});

test('#476 validate: refuses anything that is not exactly 7 days, an unknown day type, or a bad date', () => {
  const week = aWeek();
  const shortWeek = { ...week, days: week.days.slice(0, 6) };
  const extraDay = { ...week, days: [...week.days, DAY('2026-12-07', 'Rest')] };
  const badType = { ...week, days: [DAY('2026-11-30', 'Shoulders'), ...week.days.slice(1)] };
  const badDate = { ...week, days: [DAY('not-a-date', 'Upper'), ...week.days.slice(1)] };
  const badWeekStart = { ...week, weekStart: 'yesterday' };
  for (const bad of [shortWeek, extraDay, badType, badDate, badWeekStart, 'nope', 42, []]) {
    const result = validateState(with_(bad));
    assert.equal(result.ok, false, `rejects ${JSON.stringify(bad)}`);
    if (!result.ok) assert.match(result.error, /state\.weekPlan/);
  }
});

test('#476 a restore keeps this browser’s own week, never the file’s (not training data a backup carries)', () => {
  const file = with_(aWeek());
  assert.equal('weekPlan' in mergeImport(EMPTY_STATE, file).state, false);
  const localWeek: WeekPlan = { ...aWeek(), weekStart: '2026-12-07' };
  const local = with_(localWeek);
  assert.deepEqual(mergeImport(local, file).state.weekPlan, localWeek);
});
