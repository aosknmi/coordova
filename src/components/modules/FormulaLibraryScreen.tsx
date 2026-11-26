import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  Search,
  Star,
  X,
} from 'lucide-react';
import {
  FORMULA_CATEGORY_INFO,
  FormulaCategory,
  SURVEYING_FORMULAS,
  SurveyFormula,
  getFormulaById,
  searchFormulas,
} from '../../domain/surveying/index.ts';
import {
  FormulaLibraryPrefs,
  loadFormulaPrefsChecked,
  recordRecentFormulaAccessChecked,
  toggleFavouriteFormulaChecked,
} from '../../data/formulaStorage.ts';
import { AppRoute } from './DashboardScreen.tsx';

type LibraryViewFilter = 'ALL' | 'FAVOURITES' | 'RECENT';

interface FormulaLibraryScreenProps {
  onNavigate: (route: AppRoute) => void;
  onBack?: () => void;
}

const ALL_CATEGORIES = Object.values(FormulaCategory);

export const FormulaLibraryScreen: React.FC<FormulaLibraryScreenProps> = ({
  onNavigate,
  onBack,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FormulaCategory | null>(null);
  const [viewFilter, setViewFilter] = useState<LibraryViewFilter>('ALL');
  const [prefs, setPrefs] = useState<FormulaLibraryPrefs>(() => loadFormulaPrefsChecked().prefs);
  const [storageError, setStorageError] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const res = loadFormulaPrefsChecked();
    return !res.ok && res.error ? res.error : null;
  });
  const [selectedFormulaId, setSelectedFormulaId] = useState<string>(
    SURVEYING_FORMULAS[0].id
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const categoryCounts = useMemo(() => {
    const counts: Record<FormulaCategory, number> = {
      [FormulaCategory.BASIC_SURVEYING]: 0,
      [FormulaCategory.CHAIN_DISTANCE]: 0,
      [FormulaCategory.BEARINGS_ANGLES]: 0,
      [FormulaCategory.COORDINATE_COMPUTATION]: 0,
      [FormulaCategory.TRAVERSE_COMPUTATION]: 0,
      [FormulaCategory.TRAVERSE_ADJUSTMENT]: 0,
      [FormulaCategory.LEVELLING]: 0,
      [FormulaCategory.AREA_COMPUTATION]: 0,
      [FormulaCategory.CURVES_SETTING_OUT]: 0,
      [FormulaCategory.GEODESY_COORDINATE_SYSTEMS]: 0,
      [FormulaCategory.PHOTOGRAMMETRY_GIS]: 0,
    };
    for (const f of SURVEYING_FORMULAS) {
      counts[f.category] += 1;
    }
    return counts;
  }, []);

  const filteredFormulas = useMemo(() => {
    const base = searchFormulas(searchQuery, selectedCategory);
    if (viewFilter === 'FAVOURITES') {
      const favSet = new Set(prefs.favouriteIds);
      return base.filter((f) => favSet.has(f.id));
    }
    if (viewFilter === 'RECENT') {
      const orderMap = new Map(prefs.recentIds.map((id, idx) => [id, idx]));
      return base
        .filter((f) => orderMap.has(f.id))
        .sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));
    }
    return base;
  }, [searchQuery, selectedCategory, viewFilter, prefs]);

  const selectedFormula: SurveyFormula = useMemo(() => {
    return (
      getFormulaById(selectedFormulaId) ??
      filteredFormulas[0] ??
      SURVEYING_FORMULAS[0]
    );
  }, [selectedFormulaId, filteredFormulas]);

  // Keep detail panel synchronized if filter narrows out current selection
  useEffect(() => {
    if (
      filteredFormulas.length > 0 &&
      !filteredFormulas.some((f) => f.id === selectedFormulaId)
    ) {
      setSelectedFormulaId(filteredFormulas[0].id);
    }
  }, [filteredFormulas, selectedFormulaId]);

  const handleOpenFormula = (formulaId: string) => {
    setSelectedFormulaId(formulaId);
    const res = recordRecentFormulaAccessChecked(formulaId);
    if (res.ok) {
      setPrefs(res.prefs);
      setStorageError(null);
    } else if (res.error) {
      setStorageError(res.error);
    }
  };

  const handleToggleFavourite = (formulaId: string) => {
    const res = toggleFavouriteFormulaChecked(formulaId);
    if (res.ok) {
      setPrefs(res.prefs);
      setStorageError(null);
    } else if (res.error) {
      setStorageError(res.error);
    }
  };

  const handleCopyExpression = async (formula: SurveyFormula) => {
    try {
      await navigator.clipboard.writeText(formula.expression);
      setCopiedId(formula.id);
      setTimeout(() => setCopiedId((prev) => (prev === formula.id ? null : prev)), 1800);
    } catch {
      // Fail gracefully if clipboard API unavailable
    }
  };

  const isSelectedFavourite = prefs.favouriteIds.includes(selectedFormula.id);

  return (
    <div className="space-y-6">
      {storageError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{storageError}</span>
          </span>
          <button
            type="button"
            onClick={() => setStorageError(null)}
            className="text-rose-700 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Header Banner */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-5 sm:p-6">
        {onBack && (
          <div className="mb-3 flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] hover:text-[#18987F] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Tools</span>
            </button>
            <span className="font-semibold text-[#18987F]">Module 8</span>
            <span aria-hidden="true">·</span>
            <span>Survey Utilities</span>
          </div>
        )}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#102B46] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#18987F]">
                Module 8 · Survey Utilities · Offline Reference
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#102B46]">
                Surveying Formula Library
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                {SURVEYING_FORMULAS.length} textbook-verified equations across all 11 surveying
                disciplines with variable definitions, worked arithmetic, and limitations.
              </p>
            </div>
          </div>

          {/* Quick View Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewFilter('ALL')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                viewFilter === 'ALL'
                  ? 'bg-[#102B46] text-white'
                  : 'bg-[#F4F6F9] text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              All ({SURVEYING_FORMULAS.length})
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('FAVOURITES')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                viewFilter === 'FAVOURITES'
                  ? 'bg-[#102B46] text-white'
                  : 'bg-[#F4F6F9] text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              <span>Favourites ({prefs.favouriteIds.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('RECENT')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                viewFilter === 'RECENT'
                  ? 'bg-[#102B46] text-white'
                  : 'bg-[#F4F6F9] text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Recent ({prefs.recentIds.length})</span>
            </button>
          </div>
        </div>

        {/* Search Input + 11 Category Filter Pills */}
        <div className="mt-5 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search formulas, symbols, keywords (e.g. Bowditch, atan2, GSD, curvature, Rankine)..."
              aria-label="Search surveying formulas"
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm text-[#102B46] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#20B89A] focus:ring-2 focus:ring-[#20B89A]/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-[#102B46]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            className="flex items-center gap-2 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Formula categories"
          >
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className={`shrink-0 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                selectedCategory === null
                  ? 'bg-[#20B89A] text-white border-[#20B89A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#20B89A]'
              }`}
            >
              All 11 Categories
            </button>
            {ALL_CATEGORIES.map((cat) => {
              const info = FORMULA_CATEGORY_INFO[cat];
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(active ? null : cat)}
                  className={`shrink-0 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[#20B89A] text-white border-[#20B89A]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#20B89A]'
                  }`}
                >
                  {info.shortTitle} ({categoryCounts[cat]})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Formula Catalog List */}
        <section
          aria-label="Formula catalog"
          className="lg:col-span-5 space-y-2.5 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto lg:pr-1"
        >
          {filteredFormulas.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200/90 p-6 text-center">
              <p className="text-sm font-semibold text-[#102B46]">
                {viewFilter === 'FAVOURITES'
                  ? 'No favourite formulas saved yet.'
                  : viewFilter === 'RECENT'
                    ? 'No recently accessed formulas yet.'
                    : 'No formulas match your search filter.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {viewFilter === 'FAVOURITES'
                  ? 'Tap the star icon on any formula to bookmark it for instant offline field access.'
                  : viewFilter === 'RECENT'
                    ? 'Select any formula from the library to add it to your recently accessed list.'
                    : 'Try clearing the category chip or searching for terms like Bowditch, DMS, Shoelace, or GSD.'}
              </p>
              {(viewFilter !== 'ALL' || selectedCategory || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setViewFilter('ALL');
                    setSelectedCategory(null);
                    setSearchQuery('');
                  }}
                  className="mt-3 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
                >
                  Show All Formulas
                </button>
              )}
            </div>
          ) : (
            filteredFormulas.map((formula) => {
              const isSelected = formula.id === selectedFormula.id;
              const isFav = prefs.favouriteIds.includes(formula.id);
              const catInfo = FORMULA_CATEGORY_INFO[formula.category];

              return (
                <div
                  key={formula.id}
                  onClick={() => handleOpenFormula(formula.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenFormula(formula.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`rounded-2xl border p-4 cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#20B89A] ${
                    isSelected
                      ? 'bg-white border-[#20B89A] ring-2 ring-[#20B89A]/20 shadow-sm'
                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#18987F]">
                        {catInfo.title}
                      </div>
                      <h2 className="text-sm font-bold text-[#102B46] mt-0.5 leading-snug">
                        {formula.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleFavourite(formula.id);
                      }}
                      aria-label={
                        isFav
                          ? `Remove ${formula.title} from favourites`
                          : `Save ${formula.title} to favourites`
                      }
                      className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                        isFav
                          ? 'text-amber-500 bg-amber-50 hover:bg-amber-100'
                          : 'text-slate-400 hover:text-[#102B46] hover:bg-slate-100'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <div className="mt-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200/70 px-3 py-2 font-mono text-xs text-[#102B46] overflow-x-auto whitespace-nowrap">
                    {formula.expression}
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Detailed Formula Specification Inspector */}
        <article
          aria-label="Formula reference sheet"
          className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/90 p-5 sm:p-6 space-y-6"
        >
          {/* Title & Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="text-xs font-semibold text-[#18987F]">
                {FORMULA_CATEGORY_INFO[selectedFormula.category].title}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#102B46] mt-1">
                {selectedFormula.title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleFavourite(selectedFormula.id)}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  isSelectedFavourite
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-[#102B46] hover:border-slate-300'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    isSelectedFavourite ? 'fill-amber-500 text-amber-500' : ''
                  }`}
                />
                <span>{isSelectedFavourite ? 'Saved' : 'Favourite'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopyExpression(selectedFormula)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#183B5E] transition-colors"
              >
                {copiedId === selectedFormula.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#20B89A]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Formula</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Mathematical Expression Callout */}
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Mathematical Expression
            </div>
            <div className="rounded-2xl bg-[#102B46] text-white p-4 sm:p-5 font-mono text-sm sm:text-base leading-relaxed overflow-x-auto">
              {selectedFormula.expression}
            </div>
            <p className="mt-2 text-xs text-slate-600">
              <span className="font-semibold text-[#102B46]">Units:</span>{' '}
              {selectedFormula.units}
            </p>
          </div>

          {/* When to Use */}
          <div>
            <h3 className="text-sm font-bold text-[#102B46]">When to Use</h3>
            <p className="mt-1 text-sm text-slate-700 leading-relaxed">
              {selectedFormula.whenToUse}
            </p>
          </div>

          {/* Variable Definitions Table */}
          <div>
            <h3 className="text-sm font-bold text-[#102B46] mb-2">
              Variable Definitions &amp; Units
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200/90">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#102B46]">
                    <th className="py-2.5 px-3 font-semibold">Symbol</th>
                    <th className="py-2.5 px-3 font-semibold">Variable</th>
                    <th className="py-2.5 px-3 font-semibold">Definition</th>
                    <th className="py-2.5 px-3 font-semibold">Units</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedFormula.variables.map((v) => (
                    <tr key={v.symbol}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#102B46] whitespace-nowrap">
                        {v.symbol}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#102B46]">
                        {v.name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{v.definition}</td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {v.units}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Worked Numerical Example */}
          <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/90 p-4 sm:p-5 space-y-3">
            <div className="text-xs font-semibold text-[#18987F] uppercase tracking-wider">
              Worked Numerical Example
            </div>
            <p className="text-sm font-medium text-[#102B46]">
              {selectedFormula.workedExample.scenario}
            </p>
            <ol className="space-y-1.5 list-decimal list-inside text-sm text-slate-700 font-mono">
              {selectedFormula.workedExample.steps.map((step, idx) => (
                <li key={idx} className="leading-relaxed">
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <div className="rounded-xl bg-white border border-[#20B89A]/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Final Answer
              </span>
              <span className="font-mono text-sm font-bold text-[#102B46]">
                {selectedFormula.workedExample.finalResult}
              </span>
            </div>
          </div>

          {/* Assumptions and Limitations */}
          <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-amber-900">
                Assumptions &amp; Limitations
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-amber-900/90 leading-relaxed">
                {selectedFormula.assumptionsAndLimitations}
              </p>
            </div>
          </div>

          {/* Link to Related Coordova Computation Module */}
          {selectedFormula.relatedModule && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
              <span className="text-xs text-slate-600">
                Compute directly using COORDOVA’s deterministic calculation engine:
              </span>
              <button
                type="button"
                onClick={() => onNavigate(selectedFormula.relatedModule!)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B89A] text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#18987F] transition-colors"
              >
                <span>{selectedFormula.relatedModuleLabel ?? 'Open Related Module'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </article>
      </div>
    </div>
  );
};
