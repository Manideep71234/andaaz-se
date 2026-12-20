import React, { useState } from 'react';
import { X, Printer, Copy, CheckCircle2, Quote } from 'lucide-react';
import { getConfidenceMeta } from './ConfidenceLegend';

export function formatWhatsAppShareText(recipe, cookName, occasion, scaledIngredients, targetServings) {
  const quotes = (recipe.ingredients || [])
    .map((i) => i.original_phrase)
    .filter(Boolean)
    .slice(0, 3);

  const lines = [
    `*${recipe.title}*`,
    cookName ? `_Recipe by ${cookName}_${occasion ? ` · ${occasion}` : ''}` : occasion ? `_${occasion}_` : '',
    `Servings: ${targetServings} | Prep: ${recipe.prep_time_min}m · Cook: ${recipe.cook_time_min}m`,
  ].filter(Boolean);

  if (quotes.length > 0) {
    lines.push('', `*In her words:* "${quotes.join('" · "')}"`);
  }

  lines.push(
    '',
    '*Ingredients:*',
    ...(scaledIngredients || []).map(
      (i) =>
        `• ${i.scaledQuantity} ${i.unit} ${i.name} [${getConfidenceMeta(i.confidence).labelEn}]`
    ),
    '',
    '*Steps:*',
    ...(recipe.steps || []).map((s) => `${s.n}. ${s.instruction}`),
    '',
    '_Made with Andaaz Se · अंदाज़ से_'
  );

  return lines.join('\n');
}

export default function ShareCardModal({
  open,
  onClose,
  recipe,
  cookName,
  occasion,
  scaledIngredients,
  targetServings,
}) {
  const [copied, setCopied] = useState(false);

  if (!open || !recipe) return null;

  const quotes = (recipe.ingredients || [])
    .map((i) => i.original_phrase)
    .filter(Boolean)
    .slice(0, 3);

  const handleCopyWhatsApp = async () => {
    const text = formatWhatsAppShareText(recipe, cookName, occasion, scaledIngredients, targetServings);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-amber-200 bg-[#fffaf3] shadow-xl">
        <div className="no-print flex items-center justify-between border-b border-amber-200 bg-white px-5 py-3">
          <span className="text-sm font-bold text-[#292524]">Family Cookbook Share Card</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              {copied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied for WhatsApp!' : 'Copy as text'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Printer className="h-3.5 w-3.5" /> Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share card"
              className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="print-card m-4 rounded-2xl border border-amber-200 bg-white p-6 sm:m-6 sm:p-8">
          <div className="border-b border-amber-100 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {occasion && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-[#9a3412]">
                  {occasion}
                </span>
              )}
              <span className="text-xs font-medium text-stone-500">
                {targetServings} servings · {recipe.prep_time_min + recipe.cook_time_min} min
              </span>
            </div>
            <h2 className="font-display mt-2 text-2xl font-bold text-[#292524]">{recipe.title}</h2>
            <p className="mt-1 text-sm font-semibold text-[#c2410c]">
              {cookName ? `Recipe by ${cookName}` : 'Family Kitchen Recipe'}
            </p>
          </div>

          {quotes.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#9a3412]">
                <Quote className="h-3.5 w-3.5" /> In her words
              </p>
              <div className="flex flex-wrap gap-2">
                {quotes.map((q, idx) => (
                  <span
                    key={idx}
                    className="rounded-full border border-amber-200 bg-white px-2.5 py-0.5 text-xs italic text-stone-700"
                  >
                    &ldquo;{q}&rdquo;
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Ingredients</h3>
              <ul className="mt-2 space-y-1 text-xs text-stone-800 sm:text-sm">
                {(scaledIngredients || []).map((ing, i) => {
                  const meta = getConfidenceMeta(ing.confidence);
                  return (
                    <li key={i} className="flex flex-wrap items-center gap-1.5">
                      <span>
                        <span className="font-semibold text-[#c2410c]">
                          {ing.scaledQuantity} {ing.unit}
                        </span>{' '}
                        {ing.name}
                      </span>
                      <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badge}`}>
                        {meta.labelEn}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Steps</h3>
              <ol className="mt-2 space-y-1.5 text-xs text-stone-800 sm:text-sm">
                {(recipe.steps || []).map((s) => (
                  <li key={s.n}>
                    <span className="font-bold text-[#c2410c]">{s.n}.</span> {s.instruction}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
