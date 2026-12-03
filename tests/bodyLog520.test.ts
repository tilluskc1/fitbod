// (#520, S13) Body weight and measurements: one optional list on AppState (`bodyLog`) and one optional skip
// marker (`bodyPromptSkippedWeek`), added like `weekPlan` (#476): no schemaVersion bump, no migration.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FULL_BODY_A } from '../src/data/flagship.ts';
import { adaptWorkout, toWorkoutExercises } from '../src/lib/adapt.ts';
import {
  checkInCopy, lengthBounds, mergeBodyLogs, numpadKey, readDraft, showCheckIn, startDraft, stepWeight, trend,
  upsertEntry, weightBounds,
} from '../src/lib/bodyLog.ts';
import { buildPlan } from '../src/lib/generator.ts';
import { completeSession, createSession, logSet } from '../src/lib/session.ts';
import { EMPTY_STATE, STORAGE_KEY, loadState, mergeImport, saveState, serializeExport } from '../src/lib/storage.ts';
import { APP_MARKER, SCHEMA_VERSION, parseState, validateState } from '../src/lib/validate.ts';
import type { AppState, BodyEntry, Profile } from '../src/types.ts';

function installStorage(seed: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(seed));
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      get length() { return data.size; },
      clear: () => data.clear(),
      getItem: (key: string) => data.get(key) ?? null,
      key: (index: number) => [...data.keys()][index] ?? null,
      removeItem: (key: string) => { data.delete(key); },
      setItem: (key: string, value: string) => { data.set(key, String(value)); },
    },
    configurable: true,
    writable: true,
  });
  return data;
}

const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

/** A state as main wrote it before S13: profile, plan, history, a week plan, no body fields. */
function preS13State(unit: 'lb' | 'kg' = 'lb'): AppState {
  const profile: Profile = {
    goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 3,
    equipment: ['Barbell', 'Dumbbell'], support: ['Bench', 'Rack'], exclusions: [],
    loads: {}, name: 'Sam', unit, sessionMinutes: 45,
  };
  const adapted = adaptWorkout(FULL_BODY_A, { minutes: 45, equipment: 'gym' }, [], undefined);
  const session = createSession({
    id: 'w1', name: adapted.name, dayIndex: 0, slotId: 'slot-a', slotSeq: 0, planRevision: 0,
    exercises: toWorkoutExercises(adapted), now: '2026-11-24T18:00:00.000Z', durationMin: 45,
  });
  const done = completeSession(logSet(session, 0, 0, '2026-11-24T18:05:00.000Z'), { early: true, now: '2026-11-24T19:00:00.000Z' });
  return {
    profile,
    plan: buildPlan(profile),
    history: [done],
    current: null,
    todayOverride: null,
    planRevision: 0,
    programCursor: { revision: 0, seq: 1 },
    slotSkips: [],
    lastBackupAt: '2026-11-20T09:00:00.000Z',
  };
}

const entry = (id: string, date: string, weightKg: number, extra: Partial<BodyEntry> = {}): BodyEntry => ({ id, date, weightKg, ...extra });
const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0, 0);

test('#520 a pre-S13 saved state loads unchanged: status ok, history intact, no body fields added', () => {
  const state = plain(preS13State());
  installStorage({
    [STORAGE_KEY]: JSON.stringify({ app: APP_MARKER, schemaVersion: SCHEMA_VERSION, revision: 4, savedAt: '2026-11-25T09:00:00.000Z', state }),
  });
  const loaded = loadState();
  assert.equal(loaded.status, 'ok', loaded.error);
  assert.equal(loaded.revision, 4);
  assert.deepEqual(plain(loaded.state.history), state.history);
  assert.deepEqual(plain(loaded.state), state);
  assert.equal('bodyLog' in loaded.state, false);
  assert.equal('bodyPromptSkippedWeek' in loaded.state, false);
});

test('#520 a pre-S13 backup file restores unchanged and merges without inventing a body log', () => {
  const state = plain(preS13State());
  const file = serializeExport(state, '2026-11-25T09:00:00.000Z');
  assert.equal(JSON.parse(file).schemaVersion, SCHEMA_VERSION);
  const parsed = parseState(file);
  assert.ok(parsed.ok, parsed.ok ? '' : parsed.error);
  assert.equal(parsed.migrated, false);
  assert.deepEqual(plain(parsed.state), state);
  const merged = mergeImport(EMPTY_STATE, parsed.state);
  assert.equal(merged.state.history.length, 1);
  assert.equal('bodyLog' in merged.state, false);
  // A browser that already has weigh-ins keeps them when an older backup is restored.
  const mine = [entry('b1', '2026-11-30T08:00:00.000Z', 82.7)];
  assert.deepEqual(mergeImport({ ...EMPTY_STATE, bodyLog: mine }, parsed.state).state.bodyLog, mine);
});

test('#520 backup round-trips the body log and the skip marker', () => {
  const log = [
    entry('b1', '2026-11-23T08:00:00.000Z', 83.9, { waistCm: 86, armCm: 37 }),
    entry('b2', '2026-11-30T08:00:00.000Z', 82.7, { waistCm: 85, chestCm: 102, armCm: 37.5 }),
  ];
  const state: AppState = { ...preS13State(), bodyLog: log, bodyPromptSkippedWeek: '2026-11-30' };
  const parsed = parseState(serializeExport(state));
  assert.ok(parsed.ok, parsed.ok ? '' : parsed.error);
  assert.deepEqual(parsed.state.bodyLog, log);
  assert.equal(parsed.state.bodyPromptSkippedWeek, '2026-11-30');
  // Restored into an empty browser: the entries come back; the skip is this browser's own choice and does not.
  const merged = mergeImport(EMPTY_STATE, parsed.state);
  assert.deepEqual(merged.state.bodyLog, log);
  assert.equal('bodyPromptSkippedWeek' in merged.state, false);
  // And through the real save and load (what a second tab reads).
  installStorage();
  assert.ok(saveState(state, 0).ok);
  const loaded = loadState();
  assert.equal(loaded.status, 'ok', loaded.error);
  assert.deepEqual(loaded.state.bodyLog, log);
});

test('#520 a bad weigh-in never locks history: malformed body data is dropped, the rest loads', () => {
  const ok = entry('b1', '2026-11-30T08:00:00.000Z', 82.7);
  const base = plain(preS13State());
  // One bad and one good entry: history intact, only the good entry kept.
  for (const bad of [
    'nope', 42, null, {}, { ...ok, id: '' }, { ...ok, id: 'x', date: 'yesterday' }, { ...ok, id: 'x', weightKg: '82' },
    { ...ok, id: 'x', weightKg: 29.9 }, { ...ok, id: 'x', weightKg: 300.1 }, { ...ok, id: 'x', weightKg: Number.NaN }, { ...ok, date: '2026-12-01T08:00:00.000Z' },
  ]) {
    const result = validateState({ ...base, bodyLog: [ok, bad] });
    assert.ok(result.ok, `refuses the state over ${JSON.stringify(bad)}`);
    if (result.ok) {
      assert.deepEqual(plain(result.state.history), base.history);
      assert.deepEqual(result.state.bodyLog, [ok]);
    }
  }
  // The same through a real load: status ok, not Recovery.
  installStorage({
    [STORAGE_KEY]: JSON.stringify({ app: APP_MARKER, schemaVersion: SCHEMA_VERSION, revision: 2, savedAt: '2026-12-01T09:00:00.000Z', state: { ...base, bodyLog: [{ id: 'bad', weightKg: 900 }, ok] } }),
  });
  const loaded = loadState();
  assert.equal(loaded.status, 'ok', loaded.error);
  assert.deepEqual(plain(loaded.state.history), base.history);
  assert.deepEqual(loaded.state.bodyLog, [ok]);
  // A non-array body log loads as absent.
  for (const value of ['nope', 42, {}, null]) {
    const result = validateState({ ...base, bodyLog: value });
    assert.ok(result.ok);
    if (result.ok) assert.equal('bodyLog' in result.state, false);
  }
  // A bad optional measurement is dropped; its entry stays.
  const measured = validateState({ ...base, bodyLog: [{ ...ok, waistCm: 9, chestCm: 102, armCm: null }] });
  assert.ok(measured.ok);
  if (measured.ok) assert.deepEqual(measured.state.bodyLog, [{ ...ok, chestCm: 102 }]);
  // A bad skip marker is dropped: the check-in shows again.
  for (const value of ['30-11-2026', 'monday', 7]) {
    const result = validateState({ ...base, bodyPromptSkippedWeek: value });
    assert.ok(result.ok);
    if (result.ok) assert.equal('bodyPromptSkippedWeek' in result.state, false);
  }
  // Bounds are inclusive; an absent measurement stays absent; entries come back oldest first.
  const edges = [entry('b2', '2026-12-01T08:00:00.000Z', 300, { waistCm: 250 }), entry('b1', '2026-11-30T08:00:00.000Z', 30, { armCm: 10 })];
  const result = validateState({ ...EMPTY_STATE, bodyLog: edges });
  assert.ok(result.ok, result.ok ? '' : result.error);
  assert.deepEqual(result.state.bodyLog?.map((item) => item.id), ['b1', 'b2']);
  assert.equal('chestCm' in result.state.bodyLog![0], false);
});

test('#520 one entry per local day: saving again the same day replaces it', () => {
  const morning = entry('a', local(2026, 12, 1, 8).toISOString(), 82.7);
  const evening = entry('b', local(2026, 12, 1, 20).toISOString(), 82.3);
  const tomorrow = entry('c', local(2026, 12, 2, 8).toISOString(), 82.2);
  const log = upsertEntry(upsertEntry(upsertEntry([], morning), tomorrow), evening);
  assert.deepEqual(log.map((item) => item.id), ['b', 'c']);
});

test('#520 restore merge: union by day, the backup winning a shared day', () => {
  const mine = [entry('m1', local(2026, 11, 30).toISOString(), 82.9), entry('m2', local(2026, 12, 1).toISOString(), 82.5)];
  const theirs = [entry('t1', local(2026, 11, 23).toISOString(), 83.4), entry('t2', local(2026, 11, 30, 9).toISOString(), 83.0)];
  assert.deepEqual(mergeBodyLogs(mine, theirs)?.map((item) => item.id), ['t1', 't2', 'm2']);
  assert.equal(mergeBodyLogs(undefined, undefined), undefined);
});

test('#520 the Today check-in: no weigh-in this Monday–Sunday week, not skipped, no workout open', () => {
  const monday = local(2026, 11, 30);
  const sunday = local(2026, 12, 6, 20);
  const lastWeek = [entry('a', local(2026, 11, 24).toISOString(), 82.7)];
  assert.equal(showCheckIn({ log: lastWeek, skippedWeek: undefined, now: monday, workoutOpen: false }), true);
  assert.equal(showCheckIn({ log: lastWeek, skippedWeek: undefined, now: monday, workoutOpen: true }), false);
  assert.equal(showCheckIn({ log: lastWeek, skippedWeek: '2026-11-30', now: sunday, workoutOpen: false }), false);
  // The skip quiets that week only: next Monday it is back.
  assert.equal(showCheckIn({ log: lastWeek, skippedWeek: '2026-11-30', now: local(2026, 12, 7), workoutOpen: false }), true);
  const thisWeek = [...lastWeek, entry('b', local(2026, 12, 3).toISOString(), 82.5)];
  assert.equal(showCheckIn({ log: thisWeek, skippedWeek: undefined, now: sunday, workoutOpen: false }), false);
  assert.equal(showCheckIn({ log: undefined, skippedWeek: undefined, now: monday, workoutOpen: false }), true);
  assert.equal(checkInCopy(lastWeek, monday, 'lb'), 'Add your weight. Waist, chest and arm are optional. Last week: 182.3 lb.');
  assert.equal(checkInCopy(lastWeek, monday, 'kg'), 'Add your weight. Waist, chest and arm are optional. Last week: 82.7 kg.');
  assert.equal(checkInCopy(undefined, monday, 'kg'), 'Add your weight. Waist, chest and arm are optional.');
  assert.match(checkInCopy([entry('old', local(2026, 11, 3).toISOString(), 82.7)], monday, 'kg'), /Last weigh-in Nov 3: 82\.7 kg\.$/);
});

test('#520 the entry sheet: stored in kg and cm, only weight required, empty measurements absent, bounds', () => {
  const lb = readDraft({ weight: '182.4', waist: '33.5', chest: '', arm: '14.5' }, 'lb');
  assert.ok(lb.ok);
  if (lb.ok) {
    assert.equal(Math.round(lb.entry.weightKg * 10) / 10, 82.7);
    assert.equal(lb.entry.waistCm, 85.09);
    assert.equal('chestCm' in lb.entry, false);
    assert.equal(lb.entry.armCm, 36.83);
  }
  const kg = readDraft({ weight: '82,7', waist: '85', chest: '102', arm: '' }, 'kg');
  assert.ok(kg.ok);
  if (kg.ok) assert.deepEqual(kg.entry, { weightKg: 82.7, waistCm: 85, chestCm: 102 });
  assert.deepEqual(readDraft({ weight: '', waist: '85', chest: '', arm: '' }, 'kg'), { ok: false, field: 'weight', message: 'Add your weight to save.' });
  assert.deepEqual(readDraft({ weight: '29.9', waist: '', chest: '', arm: '' }, 'kg'), { ok: false, field: 'weight', message: 'Enter a weight between 30 and 300 kg.' });
  assert.deepEqual(readDraft({ weight: '700', waist: '', chest: '', arm: '' }, 'lb'), { ok: false, field: 'weight', message: 'Enter a weight between 66.2 and 661.3 lb.' });
  const arm = readDraft({ weight: '180', waist: '', chest: '', arm: '120' }, 'lb');
  assert.deepEqual(arm, { ok: false, field: 'arm', message: 'Enter an upper arm between 4 and 98.4 in, or leave it empty.' });
  assert.equal(readDraft({ weight: '1.2.3', waist: '', chest: '', arm: '' }, 'kg').ok, false);
  assert.deepEqual(weightBounds('kg'), { min: 30, max: 300 });
  assert.deepEqual(lengthBounds('kg'), { min: 10, max: 250 });
  // A display-unit change converts the display only: the same stored entry reads in either unit.
  const log = [entry('a', local(2026, 11, 24).toISOString(), 82.7, { waistCm: 85 })];
  assert.equal(startDraft(log, local(2026, 11, 30), 'lb').weight, '182.3');
  assert.equal(startDraft(log, local(2026, 11, 30), 'kg').weight, '82.7');
  // Measurements start empty unless today's entry is being replaced.
  assert.equal(startDraft(log, local(2026, 11, 30), 'kg').waist, '');
  assert.equal(startDraft(log, local(2026, 11, 24, 20), 'kg').waist, '85.0');
  assert.deepEqual(startDraft(undefined, local(2026, 11, 30), 'kg'), { weight: '', waist: '', chest: '', arm: '' });
});

test('#520 stepper and number pad', () => {
  assert.equal(stepWeight(182.4, 'lb', 1), 182.6);
  assert.equal(stepWeight(182.4, 'lb', -1), 182.2);
  assert.equal(stepWeight(82.7, 'kg', 1), 82.8);
  assert.equal(stepWeight(82.7, 'kg', -1), 82.6);
  let text = '182.4';
  text = numpadKey(text, '1', true);
  for (const key of ['8', '1', '.', '8', '9']) text = numpadKey(text, key, false);
  assert.equal(text, '181.8');
  assert.equal(numpadKey('181.8', 'back', false), '181.');
  assert.equal(numpadKey('182.4', 'back', true), '');
  assert.equal(numpadKey('', '.', false), '0.');
  assert.equal(numpadKey('1.5', '.', false), '1.5');
  assert.equal(numpadKey('999', '9', false), '999');
});

test('#520 the Progress trend: latest, change since the first entry, points by entry, a readable label', () => {
  const kgs = [83.9, 83.6, 83.3, 82.8, 83.1, 82.5, 82.7];
  const days = [[10, 20], [10, 27], [11, 3], [11, 10], [11, 17], [11, 24], [12, 1]];
  const log = kgs.map((kg, i) => entry(`b${i}`, local(2026, days[i][0], days[i][1]).toISOString(), kg, i > 3 ? { waistCm: 86 - i * 0.5 } : {}));
  const weight = trend(log, 'weight', 'kg');
  assert.deepEqual(weight.latest, { value: '82.7', date: 'Dec 1' });
  assert.equal(weight.change, '1.2 kg lower than Oct 20 · 7 weigh-ins');
  assert.equal(weight.points.length, 7);
  assert.equal(weight.points[0].x, 12);
  assert.equal(weight.points[6].x, 288);
  assert.deepEqual(weight.axis, ['Oct 20', 'Nov 10', 'Dec 1']);
  assert.equal(weight.ariaLabel, 'Weight, 7 weigh-ins from Oct 20 to Dec 1: 83.9 to 82.7 kilograms, range 82.5 to 83.9');
  assert.deepEqual(weight.available, { weight: true, waist: true, chest: false, arm: false });
  const waist = trend(log, 'waist', 'lb');
  assert.equal(waist.unitLabel, 'in');
  assert.equal(waist.points.length, 3);
  // One entry: no line, no change; the card says what a trend needs.
  const one = trend([log[0]], 'weight', 'lb');
  assert.deepEqual(one.latest, { value: '185.0', date: 'Oct 20' });
  assert.equal(one.change, null);
  assert.equal(one.points.length, 0);
  assert.equal(trend(undefined, 'weight', 'kg').latest, null);
});
