import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_NUTRITION, NUTRITION_KEY, logEntry, type NutritionState } from '../src/lib/nutrition.ts';
import { NUTRITION_CORRUPT_KEY, loadNutrition, normaliseNutrition, saveNutrition } from '../src/lib/nutritionStorage.ts';
import { STORAGE_KEY, eraseLocalData } from '../src/lib/storage.ts';

class MemoryStore {
  map = new Map<string, string>();
  failWrites = false;
  get length() { return this.map.size; }
  key(index: number) { return [...this.map.keys()][index] ?? null; }
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) {
    if (this.failWrites) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    this.map.set(key, value);
  }
  removeItem(key: string) { this.map.delete(key); }
}

const TODAY = '2026-12-25';
const NOW = new Date(2026, 11, 25, 12);
const WORKOUT_BLOB = JSON.stringify({ app: 'fitbod-clone', schemaVersion: 2, revision: 7, savedAt: '2026-12-25T10:00:00.000Z', state: { profile: null, plan: [], history: [] } });

const withEntry = (state: NutritionState = EMPTY_NUTRITION) => {
  const change = logEntry(state, { proteinG: 30, kcal: 200, source: 'custom', name: 'Oats' }, NOW);
  assert.ok(change.ok);
  return change.state;
};

test('empty storage reads as empty, off by default', () => {
  const loaded = loadNutrition(new MemoryStore());
  assert.equal(loaded.status, 'empty');
  assert.equal(loaded.state.enabled, false);
  assert.deepEqual(loaded.state.entries, []);
});

test('no storage at all: unavailable, and a save says so', () => {
  assert.equal(loadNutrition(null).status, 'unavailable');
  const saved = saveNutrition(EMPTY_NUTRITION, 0, TODAY, null);
  assert.equal(saved.ok, false);
});

test('save then load round-trips and the revision moves up', () => {
  const store = new MemoryStore();
  const first = saveNutrition({ ...withEntry(), enabled: true }, 0, TODAY, store);
  assert.ok(first.ok);
  assert.equal(first.state.revision, 1);
  const loaded = loadNutrition(store);
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.state.enabled, true);
  assert.equal(loaded.state.entries.length, 1);
  const second = saveNutrition(loaded.state, loaded.state.revision, TODAY, store);
  assert.ok(second.ok && second.state.revision === 2);
});

test('a corrupt blob is kept aside and never blocks', () => {
  const store = new MemoryStore();
  store.setItem(NUTRITION_KEY, '{not json');
  const loaded = loadNutrition(store);
  assert.equal(loaded.status, 'corrupt');
  assert.deepEqual(loaded.state, EMPTY_NUTRITION);
  assert.equal(store.getItem(NUTRITION_CORRUPT_KEY), '{not json');
  const saved = saveNutrition(withEntry(), 0, TODAY, store);
  assert.ok(saved.ok);
  assert.equal(store.getItem(NUTRITION_CORRUPT_KEY), '{not json', 'the copy survives the next save');
});

test('a corrupt blob is not replaced when its copy cannot be kept', () => {
  const store = new MemoryStore();
  store.setItem(NUTRITION_KEY, '[1,2');
  store.failWrites = true;
  const saved = saveNutrition(withEntry(), 0, TODAY, store);
  assert.equal(saved.ok, false);
  assert.equal(store.getItem(NUTRITION_KEY), '[1,2');
});

test('malformed entries and favorites are dropped one by one', () => {
  const state = normaliseNutrition({
    version: 1,
    revision: 3,
    enabled: true,
    goal: 'bogus',
    targetOverride: { kcal: -1, proteinG: 1, carbsG: 1, fatG: 1 },
    entries: [
      { id: 'good', day: TODAY, at: NOW.toISOString(), name: 'Oats', servings: 1, source: 'custom', proteinG: 30, kcal: -50 },
      { id: 'bad-day', day: '25/12', at: NOW.toISOString(), name: 'x', servings: 1 },
      { id: 'bad-servings', day: TODAY, at: NOW.toISOString(), name: 'x', servings: 0 },
      { id: 'good', day: TODAY, at: NOW.toISOString(), name: 'dupe', servings: 1 },
      'junk',
    ],
    favorites: [{ id: 'f', name: 'Bowl', perServing: { proteinG: 'lots', kcal: 500 }, createdAt: 'a', updatedAt: 'a' }, { id: 'nope' }],
  });
  assert.ok(state);
  assert.deepEqual(state.entries.map((entry) => entry.id), ['good']);
  assert.equal(state.entries[0].kcal, undefined, 'a negative value is dropped, not shown');
  assert.equal(state.entries[0].proteinG, 30);
  assert.deepEqual(state.favorites.map((item) => item.perServing), [{ kcal: 500 }]);
  assert.equal(state.goal, undefined);
  assert.equal(state.targetOverride, undefined);
  assert.equal(normaliseNutrition('nope'), null);
});

test('another tab saved a newer revision: the write is refused, not clobbered', () => {
  const store = new MemoryStore();
  const mine = saveNutrition(withEntry(), 0, TODAY, store);
  assert.ok(mine.ok);
  const other = saveNutrition({ ...mine.state, enabled: true }, mine.state.revision, TODAY, store);
  assert.ok(other.ok);
  const stale = saveNutrition({ ...mine.state, enabled: false }, mine.state.revision, TODAY, store);
  assert.equal(stale.ok, false);
  assert.equal(!stale.ok && stale.reason, 'stale');
  assert.equal(loadNutrition(store).state.enabled, true);
});

test('Start over removes the nutrition key and its corrupt copy with the workout record', () => {
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, WORKOUT_BLOB);
  store.setItem(NUTRITION_KEY, JSON.stringify({ ...EMPTY_NUTRITION, enabled: true }));
  store.setItem(NUTRITION_CORRUPT_KEY, 'x');
  store.setItem('other-app', 'keep');
  assert.deepEqual(eraseLocalData(store), { ok: true });
  assert.equal(store.getItem(NUTRITION_KEY), null);
  assert.equal(store.getItem(NUTRITION_CORRUPT_KEY), null);
  assert.equal(store.getItem('other-app'), 'keep');
});

test('nutrition writes leave the workout blob byte-for-byte unchanged', () => {
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, WORKOUT_BLOB);
  let state = loadNutrition(store).state;
  for (let index = 0; index < 5; index += 1) {
    const saved = saveNutrition(withEntry(state), state.revision, TODAY, store);
    assert.ok(saved.ok);
    state = saved.state;
  }
  store.setItem(NUTRITION_KEY, 'garbage');
  loadNutrition(store);
  saveNutrition(withEntry(), 0, TODAY, store);
  assert.equal(store.getItem(STORAGE_KEY), WORKOUT_BLOB);
});

test('a save prunes days older than 400', () => {
  const store = new MemoryStore();
  const old = { id: 'old', day: '2025-01-01', at: '2025-01-01T12:00:00.000Z', name: 'x', servings: 1, source: 'custom' as const, kcal: 5 };
  const saved = saveNutrition({ ...withEntry(), entries: [old, ...withEntry().entries] }, 0, TODAY, store);
  assert.ok(saved.ok);
  assert.equal(saved.state.entries.some((entry) => entry.id === 'old'), false);
});
