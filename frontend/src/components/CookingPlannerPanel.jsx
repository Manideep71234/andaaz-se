import React from 'react';
import { Minus, Plus, Users, Scale, Clock, Flame, AlertCircle } from 'lucide-react';

const PORTIONS = [
  { key: 'small', mult: 0.75, en: 'Small (0.75x)', hi: 'छोटी (0.75x)', descEn: 'small portions', descHi: 'छोटे हिस्से' },
  { key: 'regular', mult: 1, en: 'Regular (1x)', hi: 'सामान्य (1x)', descEn: 'regular portions', descHi: 'सामान्य हिस्से' },
  { key: 'large', mult: 1.25, en: 'Large (1.25x)', hi: 'बड़ी (1.25x)', descEn: 'large portions', descHi: 'बड़े हिस्से' },
];

const LEFTOVERS = [
  { val: 0, label: '0%' },
  { val: 0.1, label: '+10%' },
  { val: 0.2, label: '+20%' },
];

export default function CookingPlannerPanel({
  planState,
  onChangePlan,
  planResult,
  totalCalories,
  lang = 'en',
}) {
  const isHi = lang === 'hi';
  const portionObj = PORTIONS.find((p) => p.mult === planState.portionMultiplier) || PORTIONS[1];

  const summaryLine =
    planState.mode === 'target'
      ? isHi
        ? `लगभग ${planState.targetAmount} ${planState.targetUnit} (~${planResult.effectiveServings} सर्विंग): कुल ~${totalCalories.toLocaleString()} kcal${planResult.needsBatchNote ? `, ${planResult.batches} बैच` : ''}`
        : `Making ${planState.targetAmount} ${planState.targetUnit} (~${planResult.effectiveServings} servings): about ${planResult.totalKg} kg, ~${totalCalories.toLocaleString()} kcal total${planResult.needsBatchNote ? `, ${planResult.batches} batches` : ''}`
      : isHi
        ? `${planState.people} लोगों के लिए (${portionObj.descHi}): लगभग ${planResult.totalKg} kg, कुल ~${totalCalories.toLocaleString()} kcal${planResult.needsBatchNote ? `, ${planResult.batches} बैच` : ''}`
        : `Cooking for ${planState.people} people (${portionObj.descEn}): about ${planResult.totalKg} kg, ~${totalCalories.toLocaleString()} kcal total${planResult.needsBatchNote ? `, ${planResult.batches} batches` : ''}`;

  return (
    <section className="print-avoid-break rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#c2410c] text-white">
            <Scale className="h-3.5 w-3.5" />
          </span>
          <h3 className="font-display text-base font-bold text-[#292524] sm:text-lg">
            {isHi ? 'मेरी कुकिंग की योजना बनाएं' : 'Plan my cooking'}
          </h3>
        </div>

        <div className="no-print inline-flex rounded-lg border border-amber-200 bg-white p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => onChangePlan({ ...planState, mode: 'people' })}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
              planState.mode === 'people' ? 'bg-[#c2410c] text-white' : 'text-stone-600'
            }`}
          >
            <Users className="h-3 w-3" />
            <span>{isHi ? 'लोगों के लिए' : 'For people'}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangePlan({ ...planState, mode: 'target' })}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
              planState.mode === 'target' ? 'bg-[#c2410c] text-white' : 'text-stone-600'
            }`}
          >
            <Scale className="h-3 w-3" />
            <span>{isHi ? 'लक्ष्य मात्रा' : 'Make a target amount'}</span>
          </button>
        </div>
      </div>

      {planState.mode === 'people' ? (
        <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* People stepper + typed input */}
          <div className="rounded-xl border border-amber-200/80 bg-white p-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              {isHi ? 'लोगों की संख्या' : 'Number of people'}
            </label>
            <div className="mt-1.5 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Decrease people"
                onClick={() =>
                  onChangePlan({ ...planState, people: Math.max(1, Number(planState.people || 1) - 1) })
                }
                className="rounded-lg border border-stone-200 p-1.5 text-stone-700 hover:bg-amber-50"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={100}
                aria-label="Number of people"
                value={planState.people}
                onChange={(e) =>
                  onChangePlan({ ...planState, people: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-16 rounded-lg border border-stone-300 px-2 py-1 text-center text-sm font-bold text-[#c2410c]"
              />
              <button
                type="button"
                aria-label="Increase people"
                onClick={() =>
                  onChangePlan({ ...planState, people: Math.min(100, Number(planState.people || 1) + 1) })
                }
                className="rounded-lg border border-stone-200 p-1.5 text-stone-700 hover:bg-amber-50"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Portion size */}
          <div className="rounded-xl border border-amber-200/80 bg-white p-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              {isHi ? 'हिस्से का आकार' : 'Portion size'}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {PORTIONS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onChangePlan({ ...planState, portionMultiplier: p.mult })}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    planState.portionMultiplier === p.mult
                      ? 'bg-[#c2410c] text-white'
                      : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-amber-50'
                  }`}
                >
                  {isHi ? p.hi : p.en}
                </button>
              ))}
            </div>
          </div>

          {/* Extra for leftovers */}
          <div className="rounded-xl border border-amber-200/80 bg-white p-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              {isHi ? 'बचे हुए भोजन के लिए अतिरिक्त' : 'Extra for leftovers'}
            </span>
            <div className="mt-1.5 flex gap-1.5">
              {LEFTOVERS.map((l) => (
                <button
                  key={l.val}
                  type="button"
                  onClick={() => onChangePlan({ ...planState, leftoverPct: l.val })}
                  className={`flex-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    planState.leftoverPct === l.val
                      ? 'bg-[#c2410c] text-white'
                      : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-amber-50'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-amber-200/80 bg-white p-3">
          <label className="text-xs font-semibold text-stone-700">
            {isHi ? 'कुल लक्ष्य मात्रा:' : 'Target total yield:'}
          </label>
          <input
            type="number"
            step="0.1"
            min="0.2"
            max="50"
            aria-label="Target yield amount"
            value={planState.targetAmount}
            onChange={(e) =>
              onChangePlan({ ...planState, targetAmount: Math.max(0.1, Number(e.target.value) || 0.1) })
            }
            className="w-24 rounded-lg border border-stone-300 px-2.5 py-1 text-sm font-bold text-[#c2410c]"
          />
          <select
            aria-label="Target unit"
            value={planState.targetUnit}
            onChange={(e) => onChangePlan({ ...planState, targetUnit: e.target.value })}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-sm font-medium"
          >
            <option value="kg">kg</option>
            <option value="liters">liters</option>
          </select>
          <span className="text-xs text-stone-500">
            {isHi
              ? `(~${planResult.effectiveServings} सर्विंग के बराबर)`
              : `(derives ~${planResult.effectiveServings} servings)`}
          </span>
        </div>
      )}

      {/* Live Summary Line + Cook Time + Batch Note */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm">
        <p className="font-semibold text-[#292524]">
          <Flame className="mr-1.5 inline h-4 w-4 text-[#c2410c]" />
          {summaryLine}
        </p>
        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
          <Clock className="h-3.5 w-3.5 text-[#c2410c]" />
          {isHi ? `अनुमानित पकाने का समय: ~${planResult.scaledCookTimeMin} min` : `Est. cook time: ~${planResult.scaledCookTimeMin} min`}
        </span>
      </div>

      {planResult.needsBatchNote && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100/80 px-3 py-1.5 text-xs font-semibold text-[#9a3412]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {isHi
            ? `${planResult.batches} बैच में पकाएं या बड़ा पैन इस्तेमाल करें`
            : `Cook in ${planResult.batches} batches or use a bigger pan`}
        </p>
      )}
    </section>
  );
}
