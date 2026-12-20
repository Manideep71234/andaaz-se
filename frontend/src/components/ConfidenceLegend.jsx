import React from 'react';

export const CONFIDENCE_META = {
  high: {
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    chip: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    dot: 'bg-emerald-600',
    labelEn: 'Exact',
    labelHi: 'सटीक',
    legendEn: 'Exact amount she said',
    legendHi: 'उन्होंने सटीक मात्रा बताई',
    whyEn: (phrase) => `She said "${phrase}", which gives an exact measure.`,
    whyHi: (phrase) => `उन्होंने "${phrase}" कहा, जो सटीक माप है।`,
  },
  medium: {
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    chip: 'bg-amber-50 text-amber-950 border-amber-300',
    dot: 'bg-amber-500',
    labelEn: 'Estimated',
    labelHi: 'अनुमानित',
    legendEn: 'Reasonable estimate',
    legendHi: 'उचित अनुमान',
    whyEn: (phrase) => `She said "${phrase}", which is a reasonable kitchen estimate.`,
    whyHi: (phrase) => `उन्होंने "${phrase}" कहा, जो रसोई का उचित अनुमान है।`,
  },
  low: {
    badge: 'bg-rose-100 text-rose-900 border-rose-300',
    chip: 'bg-rose-50 text-rose-950 border-rose-300',
    dot: 'bg-rose-600',
    labelEn: 'Andaaz (guess)',
    labelHi: 'अंदाज़ (अनुमान)',
    legendEn: 'Vague amount, we guessed. Adjust to taste.',
    legendHi: 'अस्पष्ट मात्रा, हमने अनुमान लगाया। स्वाद के अनुसार बदलें।',
    whyEn: (phrase) => `She said "${phrase}", which has no exact measure.`,
    whyHi: (phrase) => `उन्होंने "${phrase}" कहा, जिसका कोई सटीक माप नहीं है।`,
  },
};

export function getConfidenceMeta(confidence) {
  return CONFIDENCE_META[confidence] || CONFIDENCE_META.low;
}

export function getConfidenceCounts(ingredients) {
  const counts = { high: 0, medium: 0, low: 0 };
  for (const ing of ingredients || []) {
    const key = ing.confidence === 'high' || ing.confidence === 'medium' ? ing.confidence : 'low';
    counts[key] += 1;
  }
  return counts;
}

export function formatConfidenceSummary(ingredients, lang = 'en') {
  const c = getConfidenceCounts(ingredients);
  if (lang === 'hi') {
    return `${c.high} सटीक, ${c.medium} अनुमानित, ${c.low} अंदाज़ (इन्हें जांचें)`;
  }
  return `${c.high} exact, ${c.medium} estimated, ${c.low} andaaz (check these)`;
}

export default function ConfidenceLegend({ lang = 'en' }) {
  const isHi = lang === 'hi';
  const keys = ['high', 'medium', 'low'];

  return (
    <div className="mb-3 flex flex-wrap gap-1.5 sm:gap-2" aria-label="Confidence legend">
      {keys.map((k) => {
        const meta = CONFIDENCE_META[k];
        return (
          <div
            key={k}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] leading-tight sm:text-xs ${meta.chip}`}
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
            <span className="font-bold">{isHi ? meta.labelHi : meta.labelEn}:</span>
            <span className="break-words">{isHi ? meta.legendHi : meta.legendEn}</span>
          </div>
        );
      })}
    </div>
  );
}
