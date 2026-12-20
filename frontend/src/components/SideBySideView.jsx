import React, { useState } from 'react';
import { MessageSquareQuote, ArrowRight, Sparkles, Info } from 'lucide-react';
import ConfidenceLegend, { getConfidenceMeta } from './ConfidenceLegend';

export default function SideBySideView({ transcript, ingredients, lang = 'en' }) {
  const [expandedRow, setExpandedRow] = useState(null);
  const isHi = lang === 'hi';

  return (
    <section className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-[#c2410c]">
            <MessageSquareQuote className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold text-[#292524]">
              {isHi ? 'उन्होंने क्या कहा बनाम इसका अर्थ' : 'What she said vs. what it means'}
            </h3>
            <p className="text-xs text-stone-500">
              {isHi
                ? 'बोलचाल के हिंदी/हिंग्लिश वाक्यांशों का सटीक माप में अनुवाद'
                : 'Original Hindi/Hinglish phrases mapped to structured kitchen measurements'}
            </p>
          </div>
        </div>
        <span className="hidden items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#9a3412] sm:inline-flex">
          <Sparkles className="h-3 w-3" /> Andaaz Decoder
        </span>
      </div>

      <ConfidenceLegend lang={lang} />

      {transcript && (
        <div className="mb-4 rounded-xl border border-stone-200 bg-[#fffaf3] p-3.5 sm:p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
            {isHi ? 'पूरा विवरण' : 'Full Narration Transcript'}
          </p>
          <p className="break-words text-sm leading-relaxed text-stone-800">&ldquo;{transcript}&rdquo;</p>
        </div>
      )}

      {/* Column Header Row */}
      <div className="mb-2 hidden grid-cols-[1fr_auto_1.15fr_auto] items-center gap-2 px-3 text-[11px] font-bold uppercase tracking-wider text-stone-500 sm:grid">
        <span>{isHi ? 'उन्होंने कहा' : 'SHE SAID'}</span>
        <span className="w-4" />
        <span>{isHi ? 'इसका अर्थ' : 'WHAT IT MEANS'}</span>
        <span className="text-right">{isHi ? 'कितना सटीक' : 'HOW SURE'}</span>
      </div>

      <div className="space-y-2.5">
        {(ingredients || []).map((ing, idx) => {
          const meta = getConfidenceMeta(ing.confidence);
          const whyText = isHi ? meta.whyHi(ing.original_phrase) : meta.whyEn(ing.original_phrase);
          const isOpen = expandedRow === idx;

          return (
            <div
              key={`${ing.name}-${idx}`}
              className="rounded-xl border border-stone-200 bg-stone-50/50 p-3 transition hover:border-amber-300"
            >
              <div className="grid min-w-0 grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1.15fr_auto]">
                <div className="min-w-0 break-words text-sm">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 sm:hidden">
                    {isHi ? 'उन्होंने कहा: ' : 'SHE SAID: '}
                  </span>
                  <span className="font-medium italic text-stone-800">
                    &ldquo;{ing.original_phrase}&rdquo;
                  </span>
                </div>

                <ArrowRight className="hidden h-4 w-4 text-amber-600 sm:block" />

                <div className="min-w-0 break-words">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 sm:hidden">
                    {isHi ? 'इसका अर्थ: ' : 'WHAT IT MEANS: '}
                  </span>
                  <span className="text-sm font-semibold text-[#292524]">
                    {ing.quantity} {ing.unit}
                  </span>{' '}
                  <span className="text-sm text-stone-700">{ing.name}</span>
                  {ing.grams_estimate > 0 && (
                    <span className="ml-1.5 text-xs text-stone-500">(~{ing.grams_estimate} g)</span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <button
                    type="button"
                    title={whyText}
                    onClick={() => setExpandedRow(isOpen ? null : idx)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                  >
                    <span>{isHi ? meta.labelHi : meta.labelEn}</span>
                    <Info className="h-3 w-3 opacity-75" />
                  </button>
                </div>
              </div>

              {isOpen && (
                <p className="mt-2 rounded-lg border border-amber-200/80 bg-white px-2.5 py-1.5 text-xs text-stone-700">
                  {whyText}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
