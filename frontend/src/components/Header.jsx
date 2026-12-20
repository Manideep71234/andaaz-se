import React from 'react';
import { Flame, BookOpen, Sparkles } from 'lucide-react';

export default function Header({ activeView, onNavigate, onTrySample }) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-amber-200/80 bg-[#fffaf3]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#c2410c] to-[#d97706] text-white shadow-sm">
            <Flame className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-xl font-bold tracking-tight text-[#292524]">
                Andaaz Se
              </span>
              <span className="text-sm font-medium text-[#b45309]">अंदाज़ से</span>
            </div>
            <p className="hidden text-xs text-stone-600 sm:block">
              Turn Dadi&apos;s kitchen stories into exact, cookable recipes
            </p>
          </div>
        </button>

        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onTrySample}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-[#9a3412] transition hover:bg-amber-100 sm:gap-1.5 sm:px-3 sm:text-sm"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">Try Sample</span>
            <span className="xs:hidden sm:hidden">Sample</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:gap-1.5 sm:px-3 sm:text-sm ${
              activeView === 'library'
                ? 'bg-[#c2410c] text-white'
                : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Library</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
