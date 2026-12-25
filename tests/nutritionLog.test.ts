import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_NUTRITION,
  LIMITS,
  PRESETS,
  addDays,
  copyPreviousDay,
  dayTotals,
  deleteEntry,
  deleteFavorite,
  draftOf,
  entriesOn,
  logEntry,
  logFavorite,
  logPreset,
  macroLine,
  parseAmount,
  prune,
  readMacros,
  recipePerServing,
  removeEntries,
  restoreEntry,
  restoreFavorite,
  saveFavorite,
  showNutritionOffer,
  sortedFavorites,
  updateEntry,
  type NutritionState,
} from '../src/lib/nutrition.ts';
import { dayKey } from '../src/lib/plan.ts';

/** Local noon on Dec 25 2026 (tests run in whatever timezone the machine has; dayKey is local). */
const NOW = new Date(2026, 11, 25, 12, 0, 0);
const TODAY = dayKey(NOW);
const ok = <T extends { ok: boolean }>(change: T) => {
  assert.equal(change.ok, true);
  return change as Extract<T, { ok: true }>;
};

function withBowl(): NutritionState {
  return ok(saveFavorite(EMPTY_NUTRITION, {
    name: 'Chicken bowl', servingLabel: '1 bowl', perServing: { proteinG: 45, carbsG: 60, fatG: 12, kcal: 520 },
  }, NOW)).state;
}

test('one tap on a favorite logs one serving today and moves it up', () => {
  const state = withBowl();
  const id = state.favorites[0].id;
  const logged = ok(logFavorite(state, id, NOW));
  const today = entriesOn(logged.state, TODAY);
  assert.equal(today.length, 1);
  assert.equal(today[0].name, 'Chicken bowl');
  assert.equal(today[0].servings, 1);
  assert.equal(today[0].source, 'favorite');
  assert.deepEqual(dayTotals(today), { proteinG: 45, carbsG: 60, fatG: 12, kcal: 520 });
  assert.equal(logged.state.favorites[0].useCount, 1);
  assert.equal(logFavorite(state, 'missing', NOW).ok, false);
});

test('serving math scales every macro', () => {
  const state = withBowl();
  const logged = ok(logFavorite(state, state.favorites[0].id, NOW));
  const entry = logged.state.entries[0];
  const edited = updateEntry(logged.state, entry.id, { name: entry.name, servings: 1.5, day: TODAY, proteinG: 45, carbsG: 60, fatG: 12, kcal: 520 });
  assert.deepEqual(dayTotals(entriesOn(edited, TODAY)), { proteinG: 67.5, carbsG: 90, fatG: 18, kcal: 780 });
});

test('quick-add presets', () => {
  let state = EMPTY_NUTRITION;
  for (const preset of PRESETS) state = ok(logPreset(state, preset, NOW)).state;
  assert.deepEqual(dayTotals(entriesOn(state, TODAY)), { proteinG: 65, carbsG: 3, fatG: 1, kcal: 430 });
});

test('custom entry: protein only stays protein only; calories only shows macros as —', () => {
  const protein = readMacros({ proteinG: '30', carbsG: '', fatG: '', kcal: '' });
  assert.equal(protein.ok, true);
  if (protein.ok) {
    assert.deepEqual(protein.macros, { proteinG: 30 });
    assert.equal(protein.kcalFromMacros, false);
  }
  const kcal = readMacros({ proteinG: '', carbsG: '', fatG: '', kcal: '300' });
  assert.ok(kcal.ok);
  if (kcal.ok) {
    assert.deepEqual(kcal.macros, { kcal: 300 });
    assert.equal(macroLine(kcal.macros), '— P · — C · — F · 300 kcal');
  }
});

test('kcal from macros when calories are blank', () => {
  const result = readMacros({ proteinG: '40', carbsG: '3', fatG: '1', kcal: '' });
  assert.ok(result.ok);
  if (result.ok) {
    assert.equal(result.macros.kcal, 181);
    assert.equal(result.kcalFromMacros, true);
  }
});

test('custom entry guards: negative, NaN, letters, empty, all zero, too large', () => {
  const blank = { proteinG: '', carbsG: '', fatG: '', kcal: '' };
  for (const draft of [
    blank,
    { ...blank, proteinG: '-5' },
    { ...blank, proteinG: 'NaN' },
    { ...blank, kcal: 'abc' },
    { ...blank, kcal: 'Infinity' },
    { ...blank, kcal: '1e5' },
    { ...blank, proteinG: '0', kcal: '0' },
    { ...blank, fatG: '1001' },
    { ...blank, kcal: '8001' },
    { ...blank, proteinG: '.' },
    { ...blank, proteinG: '1.2.3' },
  ]) {
    assert.equal(readMacros(draft).ok, false, JSON.stringify(draft));
  }
  const comma = readMacros({ ...blank, proteinG: '12,5' });
  assert.ok(comma.ok && comma.macros.proteinG === 12.5);
});

test('a blank name logs as Quick add', () => {
  const logged = ok(logEntry(EMPTY_NUTRITION, { proteinG: 20, source: 'custom', name: '  ' }, NOW));
  assert.equal(logged.entry?.name, 'Quick add');
});

test('edit changes name, servings, macros and day, keeping id and time', () => {
  const logged = ok(logEntry(EMPTY_NUTRITION, { proteinG: 20, source: 'custom', name: 'Eggs' }, NOW));
  const id = logged.entry!.id;
  const yesterday = addDays(TODAY, -1);
  const edited = updateEntry(logged.state, id, { name: 'Three eggs', servings: 2, day: yesterday, proteinG: 18, kcal: 210 });
  const entry = edited.entries[0];
  assert.equal(entry.id, id);
  assert.equal(entry.at, logged.entry!.at);
  assert.equal(entry.name, 'Three eggs');
  assert.equal(entry.day, yesterday);
  assert.equal(entry.servings, 2);
  assert.equal(entry.kcal, 210);
  assert.equal(entriesOn(edited, TODAY).length, 0);
});

test('delete then undo puts the entry back in the same position', () => {
  let state = EMPTY_NUTRITION;
  for (const name of ['A', 'B', 'C']) state = ok(logEntry(state, { proteinG: 10, source: 'custom', name }, NOW)).state;
  const middle = state.entries[1];
  const { state: without, removed } = deleteEntry(state, middle.id);
  assert.deepEqual(without.entries.map((entry) => entry.name), ['A', 'C']);
  assert.ok(removed);
  const back = restoreEntry(without, removed);
  assert.deepEqual(back.entries.map((entry) => entry.name), ['A', 'B', 'C']);
  assert.equal(restoreEntry(back, removed), back, 'undo twice is a no-op');
  assert.equal(deleteEntry(state, 'nope').removed, null);
});

test('copy yesterday: nothing to copy, then a copy with new ids; undo removes only the copies', () => {
  assert.deepEqual(copyPreviousDay(EMPTY_NUTRITION, TODAY, NOW).ids, []);
  const yesterday = new Date(2026, 11, 24, 9, 0, 0);
  let state = ok(logEntry(EMPTY_NUTRITION, { proteinG: 30, kcal: 200, source: 'custom', name: 'Oats' }, yesterday)).state;
  state = ok(logEntry(state, { proteinG: 40, source: 'custom', name: 'Shake' }, new Date(2026, 11, 24, 15, 0, 0))).state;
  state = ok(logEntry(state, { kcal: 100, source: 'custom', name: 'Today snack' }, NOW)).state;
  const copied = copyPreviousDay(state, TODAY, NOW);
  assert.equal(copied.ids.length, 2);
  const today = entriesOn(copied.state, TODAY);
  assert.equal(today.length, 3);
  assert.ok(today.filter((entry) => entry.source === 'copy').every((entry) => !state.entries.some((old) => old.id === entry.id)));
  assert.equal(entriesOn(copied.state, addDays(TODAY, -1)).length, 2, 'yesterday is untouched');
  const undone = removeEntries(copied.state, copied.ids);
  assert.deepEqual(undone.entries, state.entries);
});

test('local-day grouping: 23:59 and 00:01 land on different days', () => {
  const late = new Date(2026, 11, 24, 23, 59, 0);
  const early = new Date(2026, 11, 25, 0, 1, 0);
  let state = ok(logEntry(EMPTY_NUTRITION, { proteinG: 10, source: 'custom' }, late)).state;
  state = ok(logEntry(state, { proteinG: 20, source: 'custom' }, early)).state;
  assert.equal(entriesOn(state, '2026-12-24').length, 1);
  assert.equal(entriesOn(state, '2026-12-25').length, 1);
  assert.equal(entriesOn(state, TODAY).length, 1, 'a new day starts empty, nothing is deleted');
});

test('addDays steps whole local days across DST changes and month ends', () => {
  assert.equal(addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addDays('2026-03-08', -1), '2026-03-07');
  assert.equal(addDays('2026-11-01', 1), '2026-11-02');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('pruning caps: 400 days kept, 200 entries a day, newest kept', () => {
  let state: NutritionState = { ...EMPTY_NUTRITION, entries: [] };
  const entry = (id: string, day: string, at: string) => ({ id, day, at, name: id, servings: 1, source: 'custom' as const, proteinG: 1 });
  const entries = [entry('old', addDays(TODAY, -400), NOW.toISOString()), entry('edge', addDays(TODAY, -399), NOW.toISOString())];
  for (let index = 0; index < LIMITS.entriesPerDay + 5; index += 1) {
    entries.push(entry(`d${index}`, TODAY, new Date(NOW.getTime() + index * 1000).toISOString()));
  }
  state = { ...state, entries };
  const pruned = prune(state, TODAY);
  assert.equal(pruned.entries.some((item) => item.id === 'old'), false);
  assert.equal(pruned.entries.some((item) => item.id === 'edge'), true);
  assert.equal(entriesOn(pruned, TODAY).length, LIMITS.entriesPerDay);
  assert.equal(pruned.entries.some((item) => item.id === 'd0'), false, 'the oldest of the day goes first');
  assert.equal(prune(EMPTY_NUTRITION, TODAY), EMPTY_NUTRITION);
});

test('a day refuses its 201st entry; the 101st favorite is refused', () => {
  const day = TODAY;
  const state: NutritionState = {
    ...EMPTY_NUTRITION,
    entries: Array.from({ length: LIMITS.entriesPerDay }, (_, index) => ({ id: `e${index}`, day, at: NOW.toISOString(), name: 'x', servings: 1, source: 'custom' as const, kcal: 1 })),
  };
  assert.equal(logEntry(state, { kcal: 5, source: 'custom' }, NOW).ok, false);
  let favs = EMPTY_NUTRITION;
  for (let index = 0; index < LIMITS.favorites; index += 1) favs = ok(saveFavorite(favs, { name: `F${index}`, servingLabel: '', perServing: { kcal: 1 } }, NOW)).state;
  assert.equal(saveFavorite(favs, { name: 'one more', servingLabel: '', perServing: { kcal: 1 } }, NOW).ok, false);
  assert.equal(ok(saveFavorite(favs, { id: favs.favorites[0].id, name: 'renamed', servingLabel: '', perServing: { kcal: 2 } }, NOW)).state.favorites[0].name, 'renamed');
});

test('a recipe divides its items by the servings it makes', () => {
  const per = recipePerServing([
    { id: 'a', name: 'Rice', carbsG: 120, proteinG: 10, kcal: 540 },
    { id: 'b', name: 'Chicken', proteinG: 90, fatG: 12, kcal: 470 },
  ], 2);
  assert.deepEqual(per, { proteinG: 50, carbsG: 60, fatG: 6, kcal: 505 });
});

test('favorites sort by use', () => {
  let state = withBowl();
  state = ok(saveFavorite(state, { name: 'Shake', servingLabel: '1 scoop', perServing: { proteinG: 25 } }, NOW)).state;
  state = ok(logFavorite(state, state.favorites[1].id, NOW)).state;
  assert.equal(sortedFavorites(state.favorites)[0].name, 'Shake');
});

test('the one-time offer: 3 workouts, not dismissed, no open workout, not in a check-in week', () => {
  const base = { enabled: false, offerDismissed: undefined, completedWorkouts: 3, workoutOpen: false, checkInShown: false };
  assert.equal(showNutritionOffer(base), true);
  assert.equal(showNutritionOffer({ ...base, completedWorkouts: 2 }), false);
  assert.equal(showNutritionOffer({ ...base, offerDismissed: true }), false);
  assert.equal(showNutritionOffer({ ...base, enabled: true }), false);
  assert.equal(showNutritionOffer({ ...base, workoutOpen: true }), false);
  assert.equal(showNutritionOffer({ ...base, checkInShown: true }), false);
});

test('editing a kcal-from-macros entry works the calories out again (review finding)', () => {
  const first = readMacros({ proteinG: '30', carbsG: '10', fatG: '5', kcal: '' });
  assert.ok(first.ok);
  const logged = ok(logEntry(EMPTY_NUTRITION, { ...first.macros, source: 'custom', kcalFromMacros: true }, NOW));
  // The edit form leaves calories blank for such an entry, so the new protein drives them.
  const again = readMacros({ proteinG: '50', carbsG: '10', fatG: '5', kcal: '' });
  assert.ok(again.ok);
  const edited = updateEntry(logged.state, logged.entry!.id, { name: 'x', servings: 1, day: TODAY, ...again.macros, kcalFromMacros: again.kcalFromMacros });
  assert.equal(edited.entries[0].kcal, 285);
  assert.equal(edited.entries[0].kcalFromMacros, true);
});

test('amounts: thousands commas, decimal comma or point, signs and text (QA P1 #1)', () => {
  assert.equal(parseAmount('1,500'), 1500);
  assert.equal(parseAmount('3,500'), 3500);
  assert.equal(parseAmount(' 12,000.5 '), 12000.5);
  assert.equal(parseAmount('25.5'), 25.5);
  assert.equal(parseAmount('12,5'), 12.5);
  assert.equal(parseAmount('1,50'), 1.5);
  assert.equal(parseAmount(''), null);
  for (const text of ['-5', '-1,500', '+3', 'abc', '1,5,0', '15,00,0', '1.500,5', '1,500,', ',']) {
    assert.equal(parseAmount(text), 'invalid', text);
  }
  const kcal = readMacros({ proteinG: '', carbsG: '', fatG: '', kcal: '1,500' });
  assert.ok(kcal.ok && kcal.macros.kcal === 1500);
});

test('calories are worked out only from protein, carbs and fat together', () => {
  const two = readMacros({ proteinG: '30', carbsG: '20', fatG: '', kcal: '' });
  assert.ok(two.ok);
  if (two.ok) {
    assert.equal(two.macros.kcal, undefined);
    assert.equal(two.kcalFromMacros, false);
  }
});

test('opening a +25 g protein entry and saving it unchanged adds no calories (QA P1 #2)', () => {
  const preset = PRESETS.find((item) => item.id === 'protein25')!;
  const logged = ok(logPreset(EMPTY_NUTRITION, preset, NOW));
  const entry = logged.entry!;
  // What the edit form does on Save with nothing changed.
  const read = readMacros(entry.kcalFromMacros ? { ...draftOf(entry), kcal: '' } : draftOf(entry));
  assert.ok(read.ok);
  if (!read.ok) return;
  const saved = updateEntry(logged.state, entry.id, { name: entry.name, servings: entry.servings, day: entry.day, ...read.macros, kcalFromMacros: read.kcalFromMacros });
  assert.equal(saved.entries[0].kcal, undefined);
  assert.equal(saved.entries[0].kcalFromMacros, undefined);
  assert.deepEqual(dayTotals(entriesOn(saved, TODAY)), { proteinG: 25, carbsG: 0, fatG: 0, kcal: 0 });
  // A custom 25 g protein entry matches the preset.
  const custom = readMacros({ proteinG: '25', carbsG: '', fatG: '', kcal: '' });
  assert.ok(custom.ok);
  if (custom.ok) assert.deepEqual(custom.macros, preset.macros);
});

test('deleting a saved meal can be undone, ingredients and all (QA P1 #4)', () => {
  const items = [{ id: 'i1', name: 'Rice', carbsG: 80, kcal: 320 }, { id: 'i2', name: 'Chicken', proteinG: 45, kcal: 200 }];
  let state = ok(saveFavorite(EMPTY_NUTRITION, { name: 'First', servingLabel: '1', perServing: { kcal: 100 } }, NOW)).state;
  state = ok(saveFavorite(state, { name: 'Bowl', servingLabel: '1 bowl', perServing: recipePerServing(items, 2), items, recipeServings: 2 }, NOW)).state;
  state = ok(saveFavorite(state, { name: 'Last', servingLabel: '1', perServing: { kcal: 100 } }, NOW)).state;
  const bowl = state.favorites[1];
  const deleted = deleteFavorite(state, bowl.id);
  assert.deepEqual(deleted.state.favorites.map((item) => item.name), ['First', 'Last']);
  assert.ok(deleted.removed);
  const restored = restoreFavorite(deleted.state, deleted.removed!);
  assert.deepEqual(restored.favorites, state.favorites);
  assert.deepEqual(restored.favorites[1].items, items);
  assert.equal(restoreFavorite(restored, deleted.removed!), restored, 'a second undo changes nothing');
  assert.equal(deleteFavorite(state, 'missing').removed, null);
});

test('the 100-saved-meal limit refuses a new meal and an undo past it, but allows edits', () => {
  let state = EMPTY_NUTRITION;
  for (let index = 0; index < LIMITS.favorites; index += 1) {
    state = ok(saveFavorite(state, { name: `Meal ${index}`, servingLabel: '1', perServing: { kcal: 100 } }, NOW)).state;
  }
  const refused = saveFavorite(state, { name: 'One more', servingLabel: '1', perServing: { kcal: 100 } }, NOW);
  assert.equal(refused.ok, false);
  assert.equal(refused.state, state);
  const edited = ok(saveFavorite(state, { id: state.favorites[0].id, name: 'Renamed', servingLabel: '1', perServing: { kcal: 90 } }, NOW));
  assert.equal(edited.state.favorites[0].name, 'Renamed');
  const deleted = deleteFavorite(state, state.favorites[0].id);
  const refilled = ok(saveFavorite(deleted.state, { name: 'Newer', servingLabel: '1', perServing: { kcal: 100 } }, NOW)).state;
  assert.equal(restoreFavorite(refilled, deleted.removed!), refilled);
});
