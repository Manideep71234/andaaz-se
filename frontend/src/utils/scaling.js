const FRACTION_UNITS = new Set([
  'tsp', 'tbsp', 'cup', 'cups', 'katori', 'kg', 'l', 'liter', 'liters', 'litre', 'litres',
]);

const FRACTIONS = [
  [0.25, '1/4'],
  [1 / 3, '1/3'],
  [0.5, '1/2'],
  [2 / 3, '2/3'],
  [0.75, '3/4'],
];

export function niceRound(val) {
  if (!val || Number.isNaN(val)) return 0;
  if (val < 1) return Math.round(val * 100) / 100;
  if (val < 10) return Math.round(val * 10) / 10;
  return Math.round(val);
}

export function formatFriendlyQuantity(val, unit = '') {
  const num = Number(val);
  if (!num || Number.isNaN(num)) return '0';

  const unitLower = (unit || '').toLowerCase().trim();
  if (FRACTION_UNITS.has(unitLower) && num < 10) {
    const whole = Math.floor(num);
    const frac = num - whole;
    if (frac < 0.12) {
      return whole === 0 ? '1/4' : String(whole);
    }
    if (frac > 0.88) {
      return String(whole + 1);
    }
    let bestSym = '';
    let bestDiff = Infinity;
    for (const [fVal, sym] of FRACTIONS) {
      const diff = Math.abs(frac - fVal);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSym = sym;
      }
    }
    if (bestDiff <= 0.15) {
      return whole > 0 ? `${whole} ${bestSym}` : bestSym;
    }
  }

  return String(niceRound(num));
}

export function computeTotalBaseGrams(ingredients, baseServings = 4) {
  const sum = (ingredients || []).reduce((acc, ing) => acc + Number(ing.grams_estimate || 0), 0);
  if (sum > 0) return sum;
  return Math.max(1, Number(baseServings) || 4) * 250;
}

export function computeScalePlan({
  mode = 'people',
  people = 4,
  portionMultiplier = 1,
  leftoverPct = 0,
  targetAmount = 1,
  targetUnit = 'kg',
  baseServings = 4,
  totalBaseGrams = 1000,
  baseCookTimeMin = 30,
}) {
  const safeBaseServings = Math.max(1, Number(baseServings) || 4);
  const safeBaseGrams = Math.max(100, Number(totalBaseGrams) || 1000);

  let scaleFactor = 1;
  let effectiveServings = safeBaseServings;

  if (mode === 'target') {
    const amt = Math.max(0.1, Number(targetAmount) || 0.1);
    const targetGrams = amt * 1000; // both kg and liters map to ~1000g base
    scaleFactor = Math.max(0.25, targetGrams / safeBaseGrams);
    effectiveServings = Math.max(0.5, Math.round(safeBaseServings * scaleFactor * 10) / 10);
  } else {
    const safePeople = Math.max(1, Number(people) || 1);
    const safePortion = Number(portionMultiplier) || 1;
    const safeLeftover = Math.max(0, Number(leftoverPct) || 0);
    effectiveServings = safePeople * safePortion * (1 + safeLeftover);
    scaleFactor = Math.max(0.25, effectiveServings / safeBaseServings);
  }

  const totalKg = Math.round(((safeBaseGrams * scaleFactor) / 1000) * 10) / 10;
  const scaledCookTimeMin = Math.max(1, Math.round((Number(baseCookTimeMin) || 0) * Math.pow(scaleFactor, 0.5)));
  const batches = scaleFactor > 3 ? Math.max(2, Math.ceil(scaleFactor / 1.5)) : 1;

  return {
    scaleFactor,
    effectiveServings: Math.round(effectiveServings * 10) / 10,
    totalKg,
    scaledCookTimeMin,
    batches,
    needsBatchNote: scaleFactor > 3,
  };
}

export function scaleIngredients(ingredients, baseServings, targetServingsOrFactor, useDirectFactor = false) {
  let factor = 1;
  if (useDirectFactor) {
    factor = Math.max(0.1, Number(targetServingsOrFactor) || 1);
  } else {
    const safeBase = Math.max(1, Number(baseServings) || 1);
    const safeTarget = Math.max(1, Number(targetServingsOrFactor) || 1);
    factor = safeTarget / safeBase;
  }

  return (ingredients || []).map((ing) => {
    const baseCal = Number(ing.nutrition?.calories_kcal || 0);
    if (ing.confidence === 'low') {
      return {
        ...ing,
        scaledQuantity: formatFriendlyQuantity(ing.quantity, ing.unit),
        scaledNumericQuantity: Number(ing.quantity || 0),
        scaledGrams: ing.grams_estimate,
        scaledCalories: Math.round(baseCal),
        scalingSkipped: true,
        scalingNote: 'approx, adjust to taste',
      };
    }
    const rawScaled = Number(ing.quantity || 0) * factor;
    return {
      ...ing,
      scaledQuantity: formatFriendlyQuantity(rawScaled, ing.unit),
      scaledNumericQuantity: niceRound(rawScaled),
      scaledGrams: ing.grams_estimate ? niceRound(Number(ing.grams_estimate) * factor) : 0,
      scaledCalories: Math.round(baseCal * factor),
      scalingSkipped: false,
      scalingNote: null,
    };
  });
}

export function formatRecipeAsText(recipe, targetServings, scaleFactor = null, summaryLine = '') {
  if (!recipe) return '';
  const servings = targetServings || recipe.servings || 4;
  const scaled =
    scaleFactor !== null
      ? scaleIngredients(recipe.ingredients, recipe.servings, scaleFactor, true)
      : scaleIngredients(recipe.ingredients, recipe.servings, servings);

  const lines = [
    `${recipe.title}`,
    summaryLine || `Servings: ${servings} | Prep: ${recipe.prep_time_min} min | Cook: ${recipe.cook_time_min} min`,
    '',
    'INGREDIENTS:',
    ...scaled.map((ing) => {
      const qtyStr = `${ing.scaledQuantity} ${ing.unit}${ing.scaledGrams ? ` (~${ing.scaledGrams}g)` : ''}`;
      const confLabel =
        ing.confidence === 'high' ? 'Exact' : ing.confidence === 'medium' ? 'Estimated' : 'Andaaz (guess)';
      return `- ${ing.name}: ${qtyStr} (said: "${ing.original_phrase}") [${confLabel}]`;
    }),
    '',
    'STEPS:',
    ...(recipe.steps || []).map(
      (s) => `${s.n}. ${s.instruction}${s.duration_min ? ` (${s.duration_min} min)` : ''}${s.visual_cue ? ` [Cue: ${s.visual_cue}]` : ''}`
    ),
  ];

  if (recipe.tips?.length) {
    lines.push('', 'TIPS:', ...recipe.tips.map((t) => `* ${t}`));
  }
  lines.push('', 'Generated with Andaaz Se');
  return lines.join('\n');
}
