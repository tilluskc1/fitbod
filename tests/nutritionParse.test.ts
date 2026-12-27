import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, type FavoriteMeal } from '../src/lib/nutrition.ts';
import { NOT_UNDERSTOOD, matchFavorite, parseNutritionLog, proposalParts, type NutritionLogProposal } from '../src/lib/nutritionParse.ts';

const fav = (id: string, name: string, perServing: FavoriteMeal['perServing']): FavoriteMeal => ({
  id, name, servingLabel: '1 serving', perServing, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', useCount: 0,
});
const WHEY = fav('w', 'Whey shake', { proteinG: 25, carbsG: 3, fatG: 2, kcal: 130 });
const BOWL = fav('b', 'Chicken bowl', { proteinG: 45, carbsG: 60, fatG: 20, kcal: 600 });
const EGGS = fav('e', 'Eggs', { proteinG: 6, fatG: 5, kcal: 70 });
const SALAD = fav('s', 'Side salad', { kcal: 120 });
const FAVS = [WHEY, BOWL, EGGS, SALAD];

const proposal = (text: string, favorites: FavoriteMeal[] = FAVS): NutritionLogProposal => {
  const result = parseNutritionLog(text, favorites);
  assert.ok(result && result.kind === 'proposal', `expected a proposal for "${text}", got ${JSON.stringify(result)}`);
  return result;
};
const notUnderstood = (text: string, favorites: FavoriteMeal[] = FAVS) =>
  assert.deepEqual(parseNutritionLog(text, favorites), { kind: 'not-understood', message: NOT_UNDERSTOOD }, text);

test('log <favorite> is one serving of it', () => {
  const p = proposal('log chicken bowl');
  assert.equal(p.name, 'Chicken bowl');
  assert.equal(p.favoriteId, 'b');
  assert.equal(p.servings, 1);
  assert.deepEqual(p.macros, BOWL.perServing);
  assert.equal(proposal('Log Chicken Bowl.').favoriteId, 'b');
  assert.equal(proposal('record chicken bowl!').favoriteId, 'b');
});

test('servings: digits, number words, half, double, a/an, plurals', () => {
  assert.equal(proposal('had 2 chicken bowls').servings, 2);
  assert.equal(proposal('log 2 eggs').servings, 2);
  assert.equal(proposal('log half chicken bowl').servings, 0.5);
  assert.equal(proposal('log half a chicken bowl').servings, 0.5);
  assert.equal(proposal('ate double chicken bowl').servings, 2);
  assert.equal(proposal('had a chicken bowl').servings, 1);
  assert.equal(proposal('ate an egg').favoriteId, 'e');
  const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  words.forEach((word, i) => assert.equal(proposal(`ate ${word} eggs`).servings, i + 1, word));
  assert.deepEqual(proposalParts(proposal('had 2 chicken bowls')), ['90 g protein', '120 g carbs', '40 g fat', '1,200 kcal']);
});

test('no verb: a saved meal by its exact name only', () => {
  assert.equal(proposal('half whey shake').servings, 0.5);
  assert.equal(proposal('half whey shake').favoriteId, 'w');
  assert.equal(proposal('2 chicken bowls').servings, 2);
  assert.equal(proposal('Chicken bowl').servings, 1);
  assert.equal(parseNutritionLog('chicken', FAVS), null, 'no loose match without a verb');
  assert.equal(parseNutritionLog('40g protein', FAVS), null, 'no verb, no saved meal');
  assert.equal(parseNutritionLog('half whey shake', []), null);
});

test('add 25g protein and friends: protein only, no calories invented', () => {
  for (const text of ['add 25g protein', 'log 25 g protein', 'add 25 grams of protein', 'Add 25G Protein!', 'log twenty-five'.replace('twenty-five', '25g protein')]) {
    const p = proposal(text);
    assert.deepEqual(p.macros, { proteinG: 25 }, text);
    assert.equal(p.name, 'Protein');
  }
  assert.deepEqual(proposal('log ten g protein').macros, { proteinG: 10 });
  assert.deepEqual(proposal('log 25.5g protein').macros, { proteinG: 25.5 });
  assert.deepEqual(proposalParts(proposal('add 25g protein')), ['25 g protein']);
  const named = proposal('log 30 g protein greek yogurt');
  assert.equal(named.name, 'Greek yogurt');
  assert.deepEqual(named.macros, { proteinG: 30 });
});

test('kcal: "1,500" is 1500, never 2; calories and cal spellings; optional name', () => {
  const p = proposal('log 1,500 kcal');
  assert.deepEqual(p.macros, { kcal: 1500 });
  assert.equal(p.name, 'Calories');
  assert.deepEqual(proposalParts(p), ['1,500 kcal']);
  const dinner = proposal('log 1,500 kcal dinner');
  assert.deepEqual(dinner.macros, { kcal: 1500 });
  assert.equal(dinner.name, 'Dinner');
  assert.deepEqual(proposal('add 300 calories').macros, { kcal: 300 });
  assert.deepEqual(proposal('log 300 cal snack').macros, { kcal: 300 });
});

test('protein and kcal together, in any order', () => {
  const a = proposal('log 40g protein 300 kcal lunch');
  assert.deepEqual(a.macros, { proteinG: 40, kcal: 300 });
  assert.equal(a.name, 'Lunch');
  assert.deepEqual(proposal('log 300 kcal, 40g protein').macros, { proteinG: 40, kcal: 300 });
  assert.equal(proposal('log 300 kcal and 40g protein').name, 'Quick add');
});

test('shorthand macros: 45p 60c 20f works out kcal from them, marked', () => {
  const p = proposal('log 45p 60c 20f chicken bowl');
  assert.deepEqual(p.macros, { proteinG: 45, carbsG: 60, fatG: 20, kcal: 600 });
  assert.equal(p.kcalFromMacros, true);
  assert.equal(p.name, 'Chicken bowl');
  assert.deepEqual(proposal('log 20 g fat 60 g carbs 45 g protein').macros, { proteinG: 45, carbsG: 60, fatG: 20, kcal: 600 });
  const withKcal = proposal('log 45p 60c 20f 650 kcal');
  assert.deepEqual(withKcal.macros, { proteinG: 45, carbsG: 60, fatG: 20, kcal: 650 });
  assert.equal(withKcal.kcalFromMacros, undefined);
  assert.deepEqual(proposal('log 30p 10c').macros, { proteinG: 30, carbsG: 10 }, 'no fat given: no kcal invented');
});

test('log 40g whey shake: a protein-defined saved meal scales to 40 g', () => {
  const p = proposal('log 40g whey shake');
  assert.equal(p.favoriteId, 'w');
  assert.equal(p.name, 'Whey shake');
  assert.equal(p.servings, 1);
  assert.deepEqual(p.macros, { proteinG: 40, carbsG: 4.8, fatG: 3.2, kcal: 208 });
  assert.equal(proposal('log 40g whey shakes').favoriteId, 'w', 'plural-insensitive');
});

test('log 40g whey shake: no saved meal uses the +40 g shake preset scaled', () => {
  const p = proposal('log 40g whey shake', []);
  assert.equal(p.name, 'Whey shake');
  assert.equal(p.favoriteId, undefined);
  assert.deepEqual(p.macros, { proteinG: 40, carbsG: 3, fatG: 1, kcal: 180 });
  assert.deepEqual(proposal('log 20g shake', []).macros, { proteinG: 20, carbsG: 1.5, fatG: 0.5, kcal: 90 });
  // A saved meal with no protein is not protein-defined: the preset wins.
  const noProtein = [fav('x', 'Whey shake', { kcal: 100 })];
  assert.deepEqual(proposal('log 40g whey shake', noProtein).macros, { proteinG: 40, carbsG: 3, fatG: 1, kcal: 180 });
});

test('ISSUE-001: "log 40 g protein shake" logs the same macros as the +40 g protein shake chip', () => {
  const chip = PRESETS.find((preset) => preset.id === 'shake40')!;
  for (const text of ['log 40 g protein shake', 'log 40g protein shake', 'add 40 grams of protein shake', 'log 40p shake']) {
    const p = proposal(text, []);
    assert.equal(p.name, 'Shake', text);
    assert.deepEqual(p.macros, chip.macros, text);
    assert.deepEqual(proposalParts(p), ['40 g protein', '3 g carbs', '1 g fat', '180 kcal'], text);
  }
  assert.deepEqual(proposal('log 20 g protein shake', []).macros, { proteinG: 20, carbsG: 1.5, fatG: 0.5, kcal: 90 }, 'scaled to the protein said');
  assert.deepEqual(proposal('log 40 g protein whey shake').macros, proposal('log 40g whey shake').macros, 'a saved whey shake wins, as without "protein"');
  // Only protein alone takes the preset: given carbs or kcal are the lifter's own numbers.
  assert.deepEqual(proposal('log 40g protein 200 kcal shake', []).macros, { proteinG: 40, kcal: 200 });
  assert.deepEqual(proposal('log 40 g protein casein', []).macros, { proteinG: 40 }, 'no shake, no saved meal: protein only');
});

test('log 40g <protein food>: protein only, kcal never invented', () => {
  const p = proposal('log 40g casein', []);
  assert.equal(p.name, 'Casein');
  assert.deepEqual(p.macros, { proteinG: 40 });
  assert.deepEqual(proposalParts(p), ['40 g protein']);
});

test("a food's weight is never read as protein", () => {
  const chicken = [fav('c', 'Chicken', { proteinG: 30, kcal: 150 })];
  for (const text of ['log 200 g rice', 'log 5g creatine', 'log 40g tuna', 'log 300g chicken']) notUnderstood(text, chicken);
});

test('negative, zero, NaN, Infinity and absurd values are refused cleanly', () => {
  for (const text of ['log -5g protein', 'add − 5 kcal', 'log minus 5g protein', 'log 0g protein', 'log 0 kcal', 'log NaN g protein',
    'log infinity kcal', 'log 1e400 kcal', 'log 99999 kcal', 'log 5000g protein', 'log 0g whey shake', 'ate 50 eggs', 'had 0 chicken bowls',
    'log 40g protein 50g protein', 'log protein', 'log kcal', 'log eleven eggs', 'ate a dozen eggs', 'log 1.500 kcal']) {
    notUnderstood(text);
  }
});

test('workout, plan, body and question text is null (coach and planner keep it)', () => {
  for (const text of ['log 3 sets of 10', 'add 5 lb', 'add 10 kg', 'log bench press', 'did 3x10 squats', 'add 2 reps', 'log 15 min cardio',
    '30 min, sore legs', 'upper body today', 'short workout', 'how much protein should I eat?', 'is creatine safe?', 'my shoulder hurts',
    'what should I eat after lifting?', 'what should i eat after lifting', 'last bench', 'log my run', 'add an exercise', 'swap squats',
    'log', 'add', '', '   ', 'log mystery burrito', 'add something', 'had a headache', 'had surgery', 'had a cold',
    'had a rough night, go easy', 'had no sleep', 'ate late, keep it light', 'log 40g protein yesterday', 'log 4 egg whites']) {
    assert.equal(parseNutritionLog(text, FAVS), null, text);
  }
});

test('unknown food with an eating verb: not understood, never guessed macros', () => {
  notUnderstood('ate a mystery burrito');
  notUnderstood('I ate a burrito.');
  notUnderstood('had 3 tacos');
  // "had" with no amount or unit is too often not food ("had a sprain"): it goes to the coach, never the food card.
  assert.equal(parseNutritionLog('had pizza', FAVS), null);
  assert.equal(parseNutritionLog('I had a burrito.', FAVS), null);
});

test('pain, medical and recovery phrases reach the coach and planner safety stop (never the food card)', () => {
  for (const text of ['had a tweaked shoulder', 'had a pulled hamstring', 'had a strained back', 'had painful knees', 'had chest tightness',
    'had dizziness', 'had back spasms', 'had a cramp', 'had a stiff neck', 'had covid', 'had a sprain', 'ate something, felt dizzy',
    'had a tweaked shoulder.', 'I had a pulled hamstring!', 'log tweaked knee', 'ate, now nauseous']) {
    assert.equal(parseNutritionLog(text, FAVS), null, text);
  }
});

test('body-area and session phrases reach the planner (never the food card)', () => {
  for (const text of ['had legs', 'had chest', 'had shoulders', 'had a great session', 'had a pr', 'had shoulder issues', 'ate, then legs']) {
    assert.equal(parseNutritionLog(text, FAVS), null, text);
  }
});

test('a saved meal exact name beats workout and body words, but never pain words', () => {
  const named = [fav('l', 'Chicken legs', { kcal: 300 }), fav('r', 'Baby back ribs', { kcal: 500 }), fav('c', 'Core bar', { kcal: 200 }),
    fav('p', 'Pulled pork', { kcal: 400 })];
  assert.equal(proposal('log chicken legs', named).favoriteId, 'l');
  assert.equal(proposal('had 2 baby back ribs', named).servings, 2);
  assert.equal(proposal('ate a core bar', named).favoriteId, 'c');
  assert.equal(parseNutritionLog('had legs', named), null, 'not the exact name: the planner keeps it');
  assert.equal(parseNutritionLog('log pulled pork', named), null, 'a pain word always goes to the safety stop');
  assert.equal(parseNutritionLog('chicken legs', named), null, 'no verb: body words stay with the planner');
});

test('medical words next to food amounts still reach the coach', () => {
  for (const text of ['log 200 kcal and feeling lightheaded', 'log 300 kcal numb', 'had 2 seizures', 'had 2 surgeries', 'had 3 weeks of soreness',
    'had 2 numb fingers']) {
    assert.equal(parseNutritionLog(text, FAVS), null, text);
  }
});

test('a saved meal named like a plan word never takes the plan word', () => {
  const planNamed = [fav('p', 'push', { kcal: 100 }), fav('l', 'legs', { kcal: 100 }), fav('d', 'done', { kcal: 100 })];
  for (const text of ['push', 'legs', 'done', 'Push.', 'two push']) assert.equal(parseNutritionLog(text, planNamed), null, text);
  assert.equal(proposal('whey shake').favoriteId, 'w', 'a plain saved-meal name still proposes');
});

test('saved-meal matching: exact first, then the only loose match', () => {
  assert.equal(matchFavorite('chicken bowls', FAVS)?.id, 'b');
  assert.equal(matchFavorite('chicken', FAVS)?.id, 'b', 'one meal holds every word');
  assert.equal(matchFavorite('salad', FAVS)?.id, 's');
  assert.equal(matchFavorite('bowl', [BOWL, fav('r', 'Rice bowl', { kcal: 400 })]), null, 'two near matches: none');
  assert.equal(matchFavorite('chicken', FAVS, false), null);
  assert.equal(matchFavorite('chicken salad', [fav('c', 'Chicken', { kcal: 150 })]), null, 'more words than the meal: no match');
  notUnderstood('ate chicken salad', [fav('c', 'Chicken', { kcal: 150 })]);
  assert.equal(proposal('log salad').favoriteId, 's');
  assert.deepEqual(proposalParts(proposal('log salad')), ['120 kcal'], 'kcal-only meal shows no 0 g fields');
});
