import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Users,
  Copy,
  Printer,
  Share2,
  Pencil,
  Check,
  X,
  Eye,
  Lightbulb,
  CheckCircle2,
  Languages,
  Loader2,
  BookHeart,
  ShoppingCart,
} from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import {
  computeScalePlan,
  computeTotalBaseGrams,
  formatRecipeAsText,
  scaleIngredients,
} from '../utils/scaling';
import { computeNutritionForView, formatMacroRange } from '../utils/nutrition';
import ShareCardModal from './ShareCardModal';
import ShoppingListPanel from './ShoppingListPanel';
import CookingPlannerPanel from './CookingPlannerPanel';
import ConfidenceLegend, {
  formatConfidenceSummary,
  getConfidenceMeta,
} from './ConfidenceLegend';

const CONFIDENCE_ORDER = { low: 0, medium: 1, high: 2 };

export default function RecipeCard({
  record,
  onSaveRecipe,
  saving,
  onTranslate,
  translating,
  lang = 'en',
  onLangChange,
}) {
  const translatedHi = record?.translations?.hi;
  const recipe = lang === 'hi' && translatedHi ? translatedHi : record?.recipe;
  const frames = record?.frames || [];

  const [planState, setPlanState] = useState({
    mode: 'people',
    people: recipe?.servings || 4,
    portionMultiplier: 1,
    leftoverPct: 0,
    targetAmount: 1,
    targetUnit: 'kg',
  });
  const [editing, setEditing] = useState(false);
  const [draftIngredients, setDraftIngredients] = useState([]);
  const [cookName, setCookName] = useState(record?.cook_name || record?.recipe?.cook_name || '');
  const [occasion, setOccasion] = useState(record?.occasion || record?.recipe?.occasion || '');
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [toast, setToast] = useState('');

  const totalBaseGrams = useMemo(
    () => computeTotalBaseGrams(recipe?.ingredients || [], recipe?.servings || 4),
    [recipe]
  );

  useEffect(() => {
    const baseServ = record?.recipe?.servings || 4;
    const baseGrams = computeTotalBaseGrams(record?.recipe?.ingredients || [], baseServ);
    setPlanState({
      mode: 'people',
      people: baseServ,
      portionMultiplier: 1,
      leftoverPct: 0,
      targetAmount: Math.max(0.5, Math.round((baseGrams / 1000) * 10) / 10),
      targetUnit: 'kg',
    });
    setCookName(record?.cook_name || record?.recipe?.cook_name || '');
    setOccasion(record?.occasion || record?.recipe?.occasion || '');
    setEditing(false);
  }, [record?.recipe_id, record?.recipe?.servings, record?.cook_name, record?.occasion]);

  const planResult = useMemo(
    () =>
      computeScalePlan({
        ...planState,
        baseServings: recipe?.servings || 4,
        totalBaseGrams,
        baseCookTimeMin: recipe?.cook_time_min || 0,
      }),
    [planState, recipe?.servings, recipe?.cook_time_min, totalBaseGrams]
  );

  const scaledIngredients = useMemo(() => {
    const scaled = scaleIngredients(recipe?.ingredients || [], recipe?.servings || 4, planResult.scaleFactor, true);
    return [...scaled].sort(
      (a, b) => (CONFIDENCE_ORDER[a.confidence] ?? 0) - (CONFIDENCE_ORDER[b.confidence] ?? 0)
    );
  }, [recipe, planResult.scaleFactor]);

  const nutritionSummary = useMemo(
    () => computeNutritionForView(scaledIngredients, recipe?.servings || 4, planResult.scaleFactor),
    [scaledIngredients, recipe?.servings, planResult.scaleFactor]
  );

  const lowCount = useMemo(
    () => (recipe?.ingredients || []).filter((i) => i.confidence === 'low').length,
    [recipe]
  );

  if (!recipe) return null;

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const startEditing = () => {
    setDraftIngredients(recipe.ingredients.map((i) => ({ ...i })));
    setEditing(true);
  };

  const handleDraftChange = (idx, field, value) => {
    setDraftIngredients((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveEdits = async () => {
    const cleaned = draftIngredients.map((item, idx) => {
      const orig = recipe.ingredients[idx];
      const newQty = Number(item.quantity) || 0;
      const origQty = Number(orig?.quantity) || 0;
      let nutrition = item.nutrition;
      if (nutrition && origQty > 0 && newQty !== origQty) {
        const ratio = newQty / origQty;
        nutrition = {
          calories_kcal: Math.round((nutrition.calories_kcal || 0) * ratio * 10) / 10,
          protein_g: Math.round((nutrition.protein_g || 0) * ratio * 10) / 10,
          carbs_g: Math.round((nutrition.carbs_g || 0) * ratio * 10) / 10,
          fat_g: Math.round((nutrition.fat_g || 0) * ratio * 10) / 10,
        };
      }
      return {
        ...item,
        quantity: newQty,
        grams_estimate: Number(item.grams_estimate) || 0,
        nutrition,
      };
    });
    await onSaveRecipe({ ...recipe, ingredients: cleaned }, { cook_name: cookName, occasion });
    setEditing(false);
    showToast('Recipe changes saved!');
  };

  const handleSaveCookbookMeta = async () => {
    await onSaveRecipe(recipe, { cook_name: cookName, occasion });
    showToast('Saved to Family Cookbook!');
  };

  const handleCopyText = async () => {
    const text = formatRecipeAsText(recipe, planResult.effectiveServings, planResult.scaleFactor);
    await navigator.clipboard.writeText(text);
    showToast('Recipe copied to clipboard!');
  };

  const handleShareLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?recipe=${encodeURIComponent(
      record.recipe_id
    )}`;
    await navigator.clipboard.writeText(url);
    showToast('Shareable link copied!');
  };

  const isScaled = Math.abs(planResult.scaleFactor - 1) > 0.01;

  return (
    <article className="print-card overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
      {/* Top Banner */}
      <div className="print-compact border-b border-amber-100 bg-gradient-to-r from-amber-50 via-[#fffaf3] to-orange-50 p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display break-words text-2xl font-bold text-[#292524] sm:text-3xl">
              {recipe.title}
            </h2>
            {record.title_hi && (
              <p className="mt-1 text-base font-medium text-[#9a3412]">{record.title_hi}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-stone-700 sm:gap-4 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#c2410c]" />
                Prep {recipe.prep_time_min}m · Cook {recipe.cook_time_min}m
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#c2410c]" />
                Base {recipe.servings} servings
              </span>
              {lowCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900">
                  Check these: {lowCount}
                </span>
              )}
            </div>
          </div>

          {/* Export & Language actions */}
          <div className="no-print flex flex-wrap items-center gap-2">
            {onTranslate && (
              <button
                type="button"
                disabled={translating}
                onClick={async () => {
                  if (lang === 'en') {
                    if (!record?.translations?.hi) {
                      await onTranslate('hi');
                    }
                    onLangChange?.('hi');
                  } else {
                    onLangChange?.('en');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#9a3412] hover:bg-amber-50 disabled:opacity-60"
              >
                {translating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Languages className="h-3.5 w-3.5" />
                )}
                <span>{lang === 'hi' ? 'English' : 'हिंदी'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Text
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
            <button
              type="button"
              onClick={() => setShoppingOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                shoppingOpen
                  ? 'border-[#c2410c] bg-[#c2410c] text-white'
                  : 'border-amber-300 bg-white text-[#9a3412] hover:bg-amber-50'
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" /> Shopping list
            </button>
            <button
              type="button"
              onClick={() => setShareCardOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100/70 px-3 py-1.5 text-xs font-semibold text-[#9a3412] hover:bg-amber-100"
            >
              <BookHeart className="h-3.5 w-3.5" /> Share Card
            </button>
            <button
              type="button"
              onClick={handleShareLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Share2 className="h-3.5 w-3.5" /> Link
            </button>
          </div>
        </div>

        {toast && (
          <div className="no-print mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
          </div>
        )}

        {/* Family Cookbook Metadata */}
        <div className="no-print mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/80 bg-white/80 p-3">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9a3412]">
            <BookHeart className="h-3.5 w-3.5" /> Cookbook:
          </span>
          <input
            type="text"
            placeholder="Cook's name (e.g. Nani)"
            value={cookName}
            onChange={(e) => setCookName(e.target.value)}
            className="w-40 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs focus:border-[#c2410c] focus:outline-none"
          />
          <select
            aria-label="Occasion"
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs focus:border-[#c2410c] focus:outline-none"
          >
            <option value="">Occasion (optional)</option>
            <option value="Diwali">Diwali</option>
            <option value="Lohri">Lohri</option>
            <option value="Winter">Winter</option>
            <option value="Everyday">Everyday</option>
          </select>
          <button
            type="button"
            onClick={handleSaveCookbookMeta}
            disabled={saving}
            className="rounded-lg bg-[#c2410c] px-3 py-1 text-xs font-semibold text-white hover:bg-[#9a3412] disabled:opacity-60"
          >
            Save Tag
          </button>
        </div>
      </div>

      <div className="print-compact print-compact-space space-y-8 p-5 sm:p-8">
        <CookingPlannerPanel
          planState={planState}
          onChangePlan={setPlanState}
          planResult={planResult}
          totalCalories={nutritionSummary.total?.calories_kcal || 0}
          lang={lang}
        />

        <ShoppingListPanel
          open={shoppingOpen}
          onClose={() => setShoppingOpen(false)}
          title={recipe.title}
          targetServings={planResult.effectiveServings}
          scaledIngredients={scaledIngredients}
        />

        {/* Ingredients + Inline Edit */}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-xl font-bold text-[#292524]">
                {lang === 'hi' ? 'सामग्री' : 'Ingredients'}
              </h3>
              {lowCount > 0 && (
                <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                  {lang === 'hi' ? `इन्हें जांचें: ${lowCount}` : `${lowCount} to check first`}
                </span>
              )}
            </div>

            <div className="no-print flex flex-wrap items-center gap-3">

              {editing ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveEdits}
                    disabled={saving}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" /> Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={startEditing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit Quantities
                </button>
              )}
            </div>
          </div>

          <ConfidenceLegend lang={lang} />
          <p className="mb-3 text-xs font-medium text-stone-600">
            {formatConfidenceSummary(recipe.ingredients, lang)}
          </p>

          <div className="divide-y divide-stone-200 rounded-xl border border-stone-200">
            {(editing ? draftIngredients : scaledIngredients).map((ing, idx) => {
              const meta = getConfidenceMeta(ing.confidence);
              return (
                <div
                  key={`${ing.name}-${idx}`}
                  className="print-avoid-break flex min-w-0 flex-col justify-between gap-2 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 break-words">
                    {editing ? (
                      <div className="grid grid-cols-[5rem_6rem_1fr] gap-2 sm:flex sm:flex-wrap sm:items-center">
                        <input
                          type="number"
                          step="any"
                          aria-label="Quantity"
                          value={ing.quantity}
                          onChange={(e) => handleDraftChange(idx, 'quantity', e.target.value)}
                          className="w-full rounded-lg border border-stone-300 px-2 py-1 text-sm font-semibold sm:w-20"
                        />
                        <input
                          type="text"
                          aria-label="Unit"
                          value={ing.unit}
                          onChange={(e) => handleDraftChange(idx, 'unit', e.target.value)}
                          className="w-full rounded-lg border border-stone-300 px-2 py-1 text-sm sm:w-24"
                        />
                        <input
                          type="text"
                          aria-label="Ingredient name"
                          value={ing.name}
                          onChange={(e) => handleDraftChange(idx, 'name', e.target.value)}
                          className="col-span-3 rounded-lg border border-stone-300 px-2 py-1 text-sm font-medium sm:col-span-1 sm:min-w-[12rem] sm:flex-1"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-base font-bold text-[#c2410c]">
                            {ing.scaledQuantity} {ing.unit}
                          </span>
                          <span className="text-sm font-semibold text-[#292524]">{ing.name}</span>
                          {ing.scaledGrams > 0 && (
                            <span className="text-xs text-stone-500">(~{ing.scaledGrams} g)</span>
                          )}
                          {ing.scaledCalories > 0 && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-[#9a3412]">
                              ~{ing.scaledCalories} kcal
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-stone-600">
                          Heard: <span className="italic">&ldquo;{ing.original_phrase}&rdquo;</span>
                          {ing.note ? ` · ${ing.note}` : ''}
                        </p>
                        {isScaled && ing.scalingSkipped && (
                          <p className="mt-1 text-xs font-medium text-rose-700">
                            {ing.scalingNote}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <span
                    className={`self-start rounded-full border px-2.5 py-0.5 text-[11px] font-semibold sm:self-center ${meta.badge}`}
                  >
                    {lang === 'hi' ? meta.labelHi : meta.labelEn}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Nutrition per serving */}
        {recipe.nutrition_unavailable ? (
          <section className="print-avoid-break rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-600">
            {lang === 'hi'
              ? 'इस लंबी रेसिपी के लिए पोषण अनुमान उपलब्ध नहीं है।'
              : 'Nutrition estimates unavailable for this recipe (retried in compact mode).'}
          </section>
        ) : nutritionSummary.hasNutrition && (
          <section className="print-avoid-break rounded-2xl border border-amber-200 bg-[#fffaf3] p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-[#292524]">
                  {lang === 'hi' ? 'प्रति सर्विंग पोषण' : 'Nutrition per serving'}
                </h3>
                {nutritionSummary.total?.calories_kcal > 0 && (
                  <p className="text-xs font-medium text-[#9a3412]">
                    {lang === 'hi'
                      ? `कुल बैच: ~${nutritionSummary.total.calories_kcal.toLocaleString()} kcal`
                      : `Batch total: ~${nutritionSummary.total.calories_kcal.toLocaleString()} kcal`}
                  </p>
                )}
              </div>
              <span className="text-[11px] text-stone-500">
                {lang === 'hi'
                  ? 'अंदाज़ मात्रा से अनुमानित। चिकित्सीय सलाह नहीं।'
                  : 'Estimated from andaaz quantities. Not medical advice.'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                {
                  key: 'calories_kcal',
                  label: lang === 'hi' ? 'कैलोरी' : 'Calories',
                  unit: 'kcal',
                  maxRef: 800,
                  bar: 'bg-[#c2410c]',
                },
                {
                  key: 'protein_g',
                  label: lang === 'hi' ? 'प्रोटीन' : 'Protein',
                  unit: 'g',
                  maxRef: 30,
                  bar: 'bg-emerald-600',
                },
                {
                  key: 'carbs_g',
                  label: lang === 'hi' ? 'कार्ब्स' : 'Carbs',
                  unit: 'g',
                  maxRef: 80,
                  bar: 'bg-amber-500',
                },
                {
                  key: 'fat_g',
                  label: lang === 'hi' ? 'वसा' : 'Fat',
                  unit: 'g',
                  maxRef: 35,
                  bar: 'bg-rose-500',
                },
              ].map((m) => {
                const stat = nutritionSummary.perServing[m.key];
                const pct = Math.min(100, Math.round(((stat?.mid || 0) / m.maxRef) * 100));
                return (
                  <div key={m.key} className="rounded-xl border border-amber-200/80 bg-white p-3">
                    <p className="text-xs font-medium text-stone-500">{m.label}</p>
                    <p className="mt-0.5 text-sm font-bold text-[#292524]">
                      {formatMacroRange(stat, m.unit)}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div className={`h-full rounded-full ${m.bar}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Steps + Visual Cues + Extracted Frames */}
        <section>
          <h3 className="font-display mb-4 text-xl font-bold text-[#292524]">Method</h3>
          <ol className="space-y-4">
            {(recipe.steps || []).map((step) => {
              const frame =
                step.frame_index !== undefined && frames[step.frame_index]
                  ? frames[step.frame_index]
                  : null;
              return (
                <li
                  key={step.n}
                  className={`print-avoid-break grid min-w-0 grid-cols-1 gap-4 rounded-xl border border-stone-200 bg-[#fffaf3]/50 p-4 ${
                    frame ? 'sm:grid-cols-[1fr_200px]' : ''
                  }`}
                >
                  <div className="min-w-0 break-words">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#c2410c] text-xs font-bold text-white">
                        {step.n}
                      </span>
                      {step.duration_min > 0 && (
                        <span className="rounded-full bg-stone-200/80 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                          ~{step.duration_min} min
                        </span>
                      )}
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#292524]">
                      {step.instruction}
                    </p>
                    {step.visual_cue && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#9a3412]">
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        <span>Visual cue: {step.visual_cue}</span>
                      </div>
                    )}
                  </div>

                  {frame && (
                    <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-900">
                      <img
                        src={resolveMediaUrl(frame.url)}
                        alt={frame.caption || `Step ${step.n} frame`}
                        className="h-32 w-full object-cover"
                      />
                      {frame.caption && (
                        <p className="bg-stone-900 px-2.5 py-1 text-[11px] text-amber-100">
                          {frame.caption}
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        {/* Tips */}
        {recipe.tips?.length > 0 && (
          <section className="print-avoid-break rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#9a3412]">
              <Lightbulb className="h-4 w-4" /> Kitchen Tips
            </h3>
            <ul className="list-inside list-disc space-y-1 text-sm text-stone-700">
              {recipe.tips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ShareCardModal
        open={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        recipe={recipe}
        cookName={cookName}
        occasion={occasion}
        scaledIngredients={scaledIngredients}
        targetServings={planResult.effectiveServings}
      />
    </article>
  );
}
