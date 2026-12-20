import React, { useMemo, useState } from 'react';
import { ShoppingCart, Copy, CheckCircle2, X } from 'lucide-react';
import { formatShoppingListText, groupShoppingList } from '../utils/shoppingList';

export default function ShoppingListPanel({ open, onClose, title, targetServings, scaledIngredients }) {
  const [checked, setChecked] = useState({});
  const [copied, setCopied] = useState(false);

  const grouped = useMemo(() => groupShoppingList(scaledIngredients), [scaledIngredients]);

  if (!open) return null;

  const toggleItem = (key) => {
    setChecked((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopy = async () => {
    const text = formatShoppingListText(title, targetServings, grouped);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <section className="no-print rounded-2xl border border-amber-300 bg-amber-50/70 p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#c2410c] text-white">
            <ShoppingCart className="h-4 w-4" />
          </span>
          <div>
            <h3 className="font-display text-lg font-bold text-[#292524]">
              Smart Shopping List ({targetServings} servings)
            </h3>
            <p className="text-xs text-stone-600">
              Recomputes automatically when servings change
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            {copied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied!' : 'Copy list'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping list"
            className="rounded-lg p-1 text-stone-500 hover:bg-amber-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {grouped.map((group) => (
          <div key={group.category} className="rounded-xl border border-amber-200 bg-white p-3.5">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#9a3412]">
              {group.label}
            </h4>
            <ul className="space-y-2">
              {group.items.map((item, idx) => {
                const key = `${group.category}-${item.name}-${idx}`;
                const isChecked = Boolean(checked[key]);
                return (
                  <li key={key} className="flex items-start gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      id={key}
                      checked={isChecked}
                      onChange={() => toggleItem(key)}
                      className="mt-1 h-4 w-4 rounded border-stone-300 text-[#c2410c] focus:ring-[#c2410c]"
                    />
                    <label
                      htmlFor={key}
                      className={`cursor-pointer select-none ${
                        isChecked ? 'text-stone-400 line-through' : 'text-[#292524]'
                      }`}
                    >
                      <span className="font-semibold">
                        {item.scaledQuantity} {item.unit}
                      </span>{' '}
                      {item.name}
                      {item.confidence === 'low' && (
                        <span className="ml-1.5 inline-block rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-800">
                          Andaaz (guess) — approximate, buy a little extra
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
