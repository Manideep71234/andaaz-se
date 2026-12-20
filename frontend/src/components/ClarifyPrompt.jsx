import React, { useEffect, useState } from 'react';
import { HelpCircle, Send, Loader2 } from 'lucide-react';

export default function ClarifyPrompt({ candidates, onClarify, loading }) {
  const [answers, setAnswers] = useState({});

  useEffect(() => {
    setAnswers({});
  }, [candidates]);

  if (!candidates || candidates.length === 0) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = candidates
      .map((c) => ({
        ingredient_name: c.name,
        answer: (answers[c.name] || '').trim(),
      }))
      .filter((a) => a.answer.length > 0);
    if (payload.length === 0) return;
    onClarify(payload);
  };

  return (
    <section className="no-print rounded-2xl border border-rose-200 bg-rose-50/60 p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <div className="flex-1">
          <h3 className="text-sm font-bold text-rose-950">
            Can you clarify? ({candidates.length} low-confidence{' '}
            {candidates.length === 1 ? 'estimate' : 'estimates'})
          </h3>
          <p className="mt-0.5 text-xs text-rose-800">
            Help lock in exact measurements for future cooks. Example: &ldquo;100 g&rdquo; or
            &ldquo;3 tbsp&rdquo;.
          </p>

          <form onSubmit={handleSubmit} className="mt-3 space-y-2.5">
            {candidates.map((cand) => (
              <div
                key={cand.name}
                className="flex flex-col gap-1.5 rounded-xl border border-rose-200/80 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-xs sm:text-sm">
                  <span className="font-semibold text-[#292524]">{cand.name}</span>{' '}
                  <span className="text-stone-500">
                    (said &ldquo;{cand.original_phrase}&rdquo; → guessed {cand.quantity} {cand.unit})
                  </span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. 120 g or 1/2 cup"
                  value={answers[cand.name] || ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [cand.name]: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm focus:border-[#c2410c] focus:outline-none sm:w-48"
                />
              </div>
            ))}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Update with my answer</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
