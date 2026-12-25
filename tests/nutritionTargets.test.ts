import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activityFactor,
  basisLine,
  estimateTargets,
  macrosDisagree,
  nutritionGoalFor,
  readTargets,
  resolveTargets,
  targetDraft,
} from '../src/lib/nutritionTargets.ts';
import { EMPTY_NUTRITION } from '../src/lib/nutrition.ts';
import type { BodyEntry, Profile } from '../src/types.ts';

const weighIn = (date: string, weightKg: number, id = date): BodyEntry => ({ id, date, weightKg });
const profile = (goal: Profile['goal'], daysPerWeek = 4) => ({ goal, daysPerWeek });

test('training goals map to nutrition goals', () => {
  assert.equal(nutritionGoalFor('Lose Fat'), 'cut');
  assert.equal(nutritionGoalFor('Build Muscle'), 'leanBulk');
  assert.equal(nutritionGoalFor('Get Stronger'), 'maintain');
  assert.equal(nutritionGoalFor('General Fitness'), 'maintain');
  assert.equal(nutritionGoalFor(undefined), 'maintain');
});

test('activity factor by training days', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(activityFactor), [28, 28, 30, 30, 32, 32, 32]);
});

test("the spec's worked example: 80 kg, 4 days, cut", () => {
  assert.deepEqual(estimateTargets(80, 'cut', 4), { kcal: 1920, proteinG: 175, fatG: 65, carbsG: 160 });
});

test('maintain and lean bulk round to 10 kcal and 5 g', () => {
  const maintain = estimateTargets(73, 'maintain', 3);
  assert.equal(maintain.kcal, 2190);
  assert.equal(maintain.proteinG % 5, 0);
  assert.equal(maintain.fatG % 5, 0);
  assert.equal(maintain.carbsG % 5, 0);
  const bulk = estimateTargets(73, 'leanBulk', 6);
  assert.equal(bulk.kcal, 2570); // 73 × 32 × 1.1 = 2569.6
  assert.equal(bulk.proteinG, 145); // 146 → 145
});

test('calories never go below the 1,200 floor and carbs never below 0', () => {
  const light = estimateTargets(30, 'cut', 1);
  assert.equal(light.kcal, 1200);
  assert.ok(light.carbsG >= 0);
  for (const kg of [30, 45, 60, 120, 200, 300]) {
    for (const goal of ['cut', 'maintain', 'leanBulk'] as const) {
      const t = estimateTargets(kg, goal, 2);
      assert.ok(t.carbsG >= 0, `${kg} ${goal}`);
      assert.ok(t.fatG * 9 >= t.kcal * 0.2 - 45, `${kg} ${goal} fat floor`);
    }
  }
});

test('no weigh-in and no override: no targets', () => {
  assert.equal(resolveTargets(EMPTY_NUTRITION, profile('Lose Fat'), undefined), null);
  assert.equal(resolveTargets(EMPTY_NUTRITION, profile('Lose Fat'), []), null);
});

test('the estimate follows the latest weigh-in', () => {
  const log = [weighIn('2026-12-01T08:00:00.000Z', 80)];
  const first = resolveTargets(EMPTY_NUTRITION, profile('Lose Fat'), log);
  assert.equal(first?.source, 'estimate');
  assert.equal(first?.targets.kcal, 1920);
  const later = resolveTargets(EMPTY_NUTRITION, profile('Lose Fat'), [...log, weighIn('2026-12-20T08:00:00.000Z', 78)]);
  assert.equal(later?.targets.kcal, 1870); // 78 × 30 × 0.8 = 1872
});

test('a picked goal beats the training goal; a derived one follows it', () => {
  const log = [weighIn('2026-12-01T08:00:00.000Z', 80)];
  const derived = resolveTargets(EMPTY_NUTRITION, profile('Build Muscle'), log);
  assert.equal(derived?.basis?.goal, 'leanBulk');
  assert.equal(derived?.basis?.derived, true);
  const picked = resolveTargets({ goal: 'cut' }, profile('Build Muscle'), log);
  assert.equal(picked?.basis?.goal, 'cut');
  assert.equal(picked?.basis?.derived, false);
});

test('an override wins over the estimate and works without a weigh-in', () => {
  const targetOverride = { kcal: 2500, proteinG: 180, carbsG: 250, fatG: 80 };
  const withWeight = resolveTargets({ targetOverride }, profile('Lose Fat'), [weighIn('2026-12-01T08:00:00.000Z', 80)]);
  assert.equal(withWeight?.source, 'override');
  assert.deepEqual(withWeight?.targets, targetOverride);
  const without = resolveTargets({ targetOverride }, profile('Lose Fat'), undefined);
  assert.deepEqual(without?.targets, targetOverride);
  assert.equal(without?.basis, null);
});

test('basis line in lb and kg', () => {
  const resolved = resolveTargets(EMPTY_NUTRITION, profile('Lose Fat'), [weighIn('2026-12-01T08:00:00.000Z', 80)]);
  assert.ok(resolved?.basis);
  assert.equal(basisLine(resolved.basis, 'kg'), 'Based on 80.0 kg · Lose fat → Cut · 4 days/week');
  assert.equal(basisLine(resolved.basis, 'lb'), 'Based on 176.4 lb · Lose fat → Cut · 4 days/week');
  assert.equal(basisLine({ ...resolved.basis, derived: false }, 'kg'), 'Based on 80.0 kg · Cut · 4 days/week');
});

test('typed targets: bounds, letters, signs and blanks are refused', () => {
  const good = { kcal: '2000', proteinG: '150', carbsG: '200', fatG: '70' };
  assert.deepEqual(readTargets(good), { ok: true, targets: { kcal: 2000, proteinG: 150, carbsG: 200, fatG: 70 } });
  for (const [field, value] of [['kcal', '799'], ['kcal', '8001'], ['proteinG', '1001'], ['fatG', '-5'], ['carbsG', 'abc'], ['kcal', ''], ['proteinG', 'NaN'], ['kcal', '1e3']] as const) {
    const result = readTargets({ ...good, [field]: value });
    assert.equal(result.ok, false, `${field}=${value}`);
    if (!result.ok) assert.equal(result.field, field);
  }
  assert.deepEqual(readTargets({ ...good, kcal: '3,500' }), { ok: true, targets: { kcal: 3500, proteinG: 150, carbsG: 200, fatG: 70 } });
  assert.deepEqual(targetDraft(null), { kcal: '', proteinG: '', carbsG: '', fatG: '' });
});

test('a soft note when macros and calories disagree by more than 10%', () => {
  assert.equal(macrosDisagree({ kcal: 1920, proteinG: 175, carbsG: 160, fatG: 65 }), false);
  assert.equal(macrosDisagree({ kcal: 3000, proteinG: 175, carbsG: 160, fatG: 65 }), true);
});
