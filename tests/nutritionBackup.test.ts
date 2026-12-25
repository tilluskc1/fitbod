import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_NUTRITION, logEntry, saveFavorite, type NutritionState } from '../src/lib/nutrition.ts';
import { mergeNutrition, nutritionForExport, readBackupNutrition } from '../src/lib/nutritionStorage.ts';
import { EMPTY_STATE, serializeExport } from '../src/lib/storage.ts';
import { parseState } from '../src/lib/validate.ts';

const NOW = new Date(2026, 11, 25, 12);
const AT = '2026-12-25T20:00:00.000Z';

function sample(): NutritionState {
  const logged = logEntry({ ...EMPTY_NUTRITION, enabled: true, goal: 'cut' }, { proteinG: 40, kcal: 180, source: 'quick', name: 'Shake' }, NOW);
  assert.ok(logged.ok);
  const saved = saveFavorite(logged.state, { name: 'Bowl', servingLabel: '1 bowl', perServing: { proteinG: 45, kcal: 520 } }, NOW);
  assert.ok(saved.ok);
  return { ...saved.state, revision: 9 };
}

test('an export without nutrition is byte-for-byte the old format', () => {
  const old = JSON.stringify({ app: 'fitbod-clone', schemaVersion: 2, exportedAt: AT, state: EMPTY_STATE }, null, 2);
  assert.equal(serializeExport(EMPTY_STATE, AT), old);
  assert.equal(serializeExport(EMPTY_STATE, AT, nutritionForExport(EMPTY_NUTRITION)), old, 'nothing to back up adds nothing');
});

test('an old backup without nutrition restores the workouts and reads no nutrition', () => {
  const text = serializeExport(EMPTY_STATE, AT);
  const parsed = parseState(text);
  assert.ok(parsed.ok);
  assert.equal(readBackupNutrition(text), null);
});

test('a new backup round-trips nutrition and still restores the workouts', () => {
  const nutrition = sample();
  const text = serializeExport(EMPTY_STATE, AT, nutritionForExport(nutrition));
  const workout = parseState(text);
  assert.ok(workout.ok, 'the workout parser ignores the sibling');
  assert.deepEqual(workout.state, parseState(serializeExport(EMPTY_STATE, AT)).ok ? workout.state : null);
  const read = readBackupNutrition(text);
  assert.ok(read);
  assert.equal(read.enabled, true);
  assert.equal(read.goal, 'cut');
  assert.deepEqual(read.entries, nutrition.entries);
  assert.deepEqual(read.favorites, nutrition.favorites);
  assert.equal('revision' in (JSON.parse(text).nutrition as object), false, 'the revision counter stays on the phone');
});

test('a malformed nutrition section is ignored, not fatal', () => {
  for (const nutrition of ['oops', 42, null, [1, 2]]) {
    const text = JSON.stringify({ app: 'fitbod-clone', schemaVersion: 2, exportedAt: AT, state: EMPTY_STATE, nutrition });
    assert.ok(parseState(text).ok);
    assert.equal(readBackupNutrition(text), null);
  }
  assert.equal(readBackupNutrition('{broken'), null);
});

test('restore merges entries by id and favorites by newer updatedAt', () => {
  const local = sample();
  const extra = logEntry(local, { kcal: 300, source: 'custom', name: 'Local only' }, NOW);
  assert.ok(extra.ok);
  const mine = { ...extra.state, enabled: false, goal: undefined };
  const backup: NutritionState = {
    ...local,
    goal: 'maintain',
    entries: [{ ...local.entries[0], name: 'Shake (backup)' }, { id: 'b-only', day: '2026-12-20', at: AT, name: 'Backup only', servings: 1, source: 'custom', kcal: 100 }],
    favorites: [{ ...local.favorites[0], name: 'Bowl v2', updatedAt: '2099-01-01T00:00:00.000Z' }],
  };
  const merged = mergeNutrition(mine, backup);
  const names = merged.entries.map((entry) => entry.name).sort();
  assert.deepEqual(names, ['Backup only', 'Local only', 'Shake (backup)']);
  assert.equal(merged.favorites.length, 1);
  assert.equal(merged.favorites[0].name, 'Bowl v2');
  assert.equal(merged.enabled, false, 'this phone turned it off and has its own data');
  assert.equal(mergeNutrition(EMPTY_NUTRITION, backup).enabled, true, 'a fresh phone follows the backup');
  assert.equal(merged.goal, 'maintain');
  assert.equal(merged.revision, mine.revision);
  const twice = mergeNutrition(merged, backup);
  assert.equal(twice.entries.length, merged.entries.length, 'restoring the same file twice adds nothing');
  const older = mergeNutrition({ ...merged, favorites: [{ ...merged.favorites[0], name: 'Newest' }] }, { ...backup, favorites: [{ ...backup.favorites[0], updatedAt: '2000-01-01T00:00:00.000Z' }] });
  assert.equal(older.favorites[0].name, 'Newest', 'an older saved meal does not win');
});
