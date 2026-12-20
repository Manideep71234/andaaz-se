const NUT_KEYS = ['calories_kcal', 'protein_g', 'carbs_g', 'fat_g'];

export function computeNutritionForView(scaledIngredients, baseServings, scaleFactor = 1) {
  const safeBase = Math.max(1, Number(baseServings) || 1);
  const factor = Math.max(0.1, Number(scaleFactor) || 1);

  const minPerBase = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  const maxPerBase = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  const midPerBase = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  const totalSum = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };

  let hasNutrition = false;

  for (const ing of scaledIngredients || []) {
    const nut = ing.nutrition;
    if (!nut) continue;
    hasNutrition = true;

    const itemScale = ing.scalingSkipped ? 1 : factor;
    const isLow = ing.confidence === 'low';
    const lo = isLow ? 0.7 : 1.0;
    const hi = isLow ? 1.3 : 1.0;

    for (const k of NUT_KEYS) {
      const baseVal = Number(nut[k] || 0);
      // Per-person stays anchored to base recipe servings
      midPerBase[k] += baseVal;
      minPerBase[k] += baseVal * lo;
      maxPerBase[k] += baseVal * hi;
      // Total scales with the cooking plan
      totalSum[k] += baseVal * itemScale;
    }
  }

  const perServing = {};
  const total = {};
  for (const k of NUT_KEYS) {
    const mid = Math.round(midPerBase[k] / safeBase);
    const min = Math.round(minPerBase[k] / safeBase);
    const max = Math.round(maxPerBase[k] / safeBase);
    perServing[k] = { mid, min, max, isRange: min !== max };
    total[k] = Math.round(totalSum[k]);
  }

  return { hasNutrition, perServing, total };
}

export function formatMacroRange(stat, unit) {
  if (!stat) return `0 ${unit}`;
  if (stat.isRange && stat.min !== stat.max) {
    return `${stat.min}–${stat.max} ${unit}`;
  }
  return `${stat.mid} ${unit}`;
}
