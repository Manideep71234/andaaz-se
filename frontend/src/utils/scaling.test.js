import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScalePlan,
  formatFriendlyQuantity,
  scaleIngredients,
} from './scaling.js';

test('formatFriendlyQuantity rounds to kitchen fractions', () => {
  assert.equal(formatFriendlyQuantity(0.25, 'tsp'), '1/4');
  assert.equal(formatFriendlyQuantity(0.48, 'cup'), '1/2');
  assert.equal(formatFriendlyQuantity(0.66, 'cup'), '2/3');
  assert.equal(formatFriendlyQuantity(1.52, 'tbsp'), '1 1/2');
  assert.equal(formatFriendlyQuantity(250, 'g'), '250');
});

test('computeScalePlan computes factor for people, portion, and leftovers', () => {
  const plan = computeScalePlan({
    mode: 'people',
    people: 12,
    portionMultiplier: 1.25,
    leftoverPct: 0.2,
    baseServings: 4,
    totalBaseGrams: 1600,
    baseCookTimeMin: 40,
  });
  // (12 * 1.25 * 1.2) / 4 = 18 / 4 = 4.5
  assert.equal(plan.scaleFactor, 4.5);
  assert.equal(plan.totalKg, 7.2);
  // 40 * sqrt(4.5) ~= 85
  assert.equal(plan.scaledCookTimeMin, 85);
  assert.equal(plan.needsBatchNote, true);
  assert.equal(plan.batches, 3);
});

test('computeScalePlan derives servings in target amount mode', () => {
  const plan = computeScalePlan({
    mode: 'target',
    targetAmount: 3.2,
    targetUnit: 'kg',
    baseServings: 4,
    totalBaseGrams: 1600,
    baseCookTimeMin: 40,
  });
  assert.equal(plan.scaleFactor, 2);
  assert.equal(plan.effectiveServings, 8);
  assert.equal(plan.needsBatchNote, false);
  assert.equal(plan.batches, 1);
});

test('scaleIngredients skips low confidence and scales high/medium by factor', () => {
  const ings = [
    { name: 'Carrots', quantity: 1, unit: 'kg', grams_estimate: 1000, confidence: 'high', nutrition: { calories_kcal: 400 } },
    { name: 'Sugar', quantity: 0.5, unit: 'cup', grams_estimate: 100, confidence: 'low', nutrition: { calories_kcal: 380 } },
  ];
  const scaled = scaleIngredients(ings, 4, 2.5, true);
  assert.equal(scaled[0].scaledQuantity, '2 1/2');
  assert.equal(scaled[0].scaledGrams, 2500);
  assert.equal(scaled[0].scaledCalories, 1000);
  assert.equal(scaled[1].scalingSkipped, true);
  assert.equal(scaled[1].scalingNote, 'approx, adjust to taste');
  assert.equal(scaled[1].scaledQuantity, '1/2');
});
