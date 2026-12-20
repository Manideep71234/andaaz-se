import React, { useMemo, useState } from 'react';
import { Clock, Users, Video, Mic, ArrowRight, Sparkles, BookHeart } from 'lucide-react';
import { resolveMediaUrl } from '../api/client';

const OCCASIONS = ['All', 'Diwali', 'Lohri', 'Winter', 'Everyday'];

export default function RecipeLibrary({ recipes, loading, onSelectRecipe, onBackToUpload }) {
  const [occasionFilter, setOccasionFilter] = useState('All');

  const filtered = useMemo(() => {
    if (occasionFilter === 'All') return recipes || [];
    return (recipes || []).filter(
      (r) => (r.occasion || '').toLowerCase() === occasionFilter.toLowerCase()
    );
  }, [recipes, occasionFilter]);

  const groupedByCook = useMemo(() => {
    const groups = new Map();
    for (const r of filtered) {
      const cook = (r.cook_name || '').trim() || 'Family Kitchen';
      if (!groups.has(cook)) {
        groups.set(cook, []);
      }
      groups.get(cook).push(r);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  return (
    <section className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#292524] sm:text-3xl">
            Family Cookbook
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Grouped by cook&apos;s name with festive occasion filters
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToUpload}
          className="rounded-xl bg-[#c2410c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9a3412]"
        >
          + New Recording
        </button>
      </div>

      {/* Occasion Filter */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {OCCASIONS.map((occ) => (
          <button
            key={occ}
            type="button"
            onClick={() => setOccasionFilter(occ)}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
              occasionFilter === occ
                ? 'bg-[#c2410c] text-white'
                : 'border border-amber-200 bg-white text-stone-700 hover:bg-amber-50'
            }`}
          >
            {occ}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-amber-200 bg-white p-5" />
          ))}
        </div>
      ) : groupedByCook.length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-white p-10 text-center">
          <p className="text-sm text-stone-600">
            No recipes match this filter. Upload a clip or try another occasion!
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByCook.map(([cookName, items]) => {
            const groupThumb = items.find((i) => i.thumbnail_url)?.thumbnail_url;
            return (
              <div key={cookName} className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    {groupThumb ? (
                      <img
                        src={resolveMediaUrl(groupThumb)}
                        alt={cookName}
                        className="h-9 w-9 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-[#c2410c]">
                        <BookHeart className="h-4 w-4" />
                      </span>
                    )}
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#292524]">
                        {cookName}&apos;s Collection
                      </h3>
                      <p className="text-xs text-stone-600">
                        {items.length} {items.length === 1 ? 'recipe' : 'recipes'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {items.map((r) => (
                    <button
                      key={r.recipe_id}
                      type="button"
                      onClick={() => onSelectRecipe(r.recipe_id)}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-amber-200 bg-white text-left shadow-sm transition hover:border-[#c2410c] hover:shadow-md"
                    >
                      {r.thumbnail_url ? (
                        <div className="relative h-36 w-full overflow-hidden bg-stone-900">
                          <img
                            src={resolveMediaUrl(r.thumbnail_url)}
                            alt={r.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                            {r.is_sample && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#9a3412]">
                                <Sparkles className="h-3 w-3" /> Sample
                              </span>
                            )}
                            {r.occasion && (
                              <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#292524]">
                                {r.occasion}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-24 w-full items-center justify-between bg-gradient-to-r from-amber-100 to-orange-100 px-5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9a3412]">
                            <Mic className="h-4 w-4" /> Audio Recipe
                          </span>
                          <div className="flex items-center gap-1.5">
                            {r.occasion && (
                              <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#292524]">
                                {r.occasion}
                              </span>
                            )}
                            {r.is_sample && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#9a3412]">
                                <Sparkles className="h-3 w-3" /> Sample
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <h4 className="font-display text-lg font-bold text-[#292524] group-hover:text-[#c2410c]">
                            {r.title}
                          </h4>
                          {r.title_hi && <p className="text-xs text-stone-500">{r.title_hi}</p>}
                        </div>

                        <div className="mt-4 flex items-center justify-between text-xs text-stone-600">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5" /> {r.servings}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />{' '}
                              {(r.prep_time_min || 0) + (r.cook_time_min || 0)}m
                            </span>
                            <span className="inline-flex items-center gap-1">
                              {r.source_type === 'audio' ? (
                                <Mic className="h-3.5 w-3.5" />
                              ) : (
                                <Video className="h-3.5 w-3.5" />
                              )}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#c2410c]">
                            Open <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
