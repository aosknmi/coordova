import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  FileText,
  GitBranch,
  Layers,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import {
  AppRoute,
  ModuleRoute,
  TOOL_CATEGORIES,
  TOOL_MODULES,
  ToolCategoryId,
} from '../../domain/surveying/index.ts';
import { getModuleIcon } from '../layout/QuickCalcModal.tsx';

interface ToolsScreenProps {
  onOpenModule: (route: AppRoute) => void;
}

function getCategoryIcon(categoryId: ToolCategoryId) {
  switch (categoryId) {
    case 'BASIC_SURVEYING':
      return Compass;
    case 'TRAVERSE_SURVEYING':
      return GitBranch;
    case 'SURVEY_DOCUMENTATION':
      return FileText;
    case 'SURVEY_UTILITIES':
      return Wrench;
    case 'ADVANCED_SURVEYING':
      return Layers;
  }
}

export const ToolsScreen: React.FC<ToolsScreenProps> = ({ onOpenModule }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ToolCategoryId | 'ALL'>('ALL');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<ToolCategoryId, boolean>>({
    BASIC_SURVEYING: false,
    TRAVERSE_SURVEYING: false,
    SURVEY_DOCUMENTATION: false,
    SURVEY_UTILITIES: false,
    ADVANCED_SURVEYING: false,
  });

  const activeCount = useMemo(
    () => TOOL_MODULES.filter((m) => m.status === 'READY').length,
    []
  );
  const plannedCount = useMemo(
    () => TOOL_MODULES.filter((m) => m.status === 'IN_DEVELOPMENT').length,
    []
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    return TOOL_CATEGORIES.filter(
      (cat) => selectedCategory === 'ALL' || cat.id === selectedCategory
    )
      .map((cat) => {
        const modules = TOOL_MODULES.filter((mod) => {
          if (mod.categoryId !== cat.id) return false;
          if (!normalizedQuery) return true;
          const haystack = [
            `module ${mod.moduleNumber}`,
            mod.title,
            mod.shortTitle,
            mod.description,
            ...mod.keywords,
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(normalizedQuery);
        });
        return { category: cat, modules };
      })
      .filter((section) => section.modules.length > 0);
  }, [selectedCategory, normalizedQuery]);

  const toggleCategoryCollapse = (id: ToolCategoryId) => {
    setCollapsedCategories((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      {/* Header & Search + Category Filters */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#18987F]">
              Surveying Modules Directory
            </div>
            <h1 className="text-2xl font-bold text-[#102B46] mt-0.5">
              Tools Library
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Browse all surveying computation modules organized by engineering workflow.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500">
            {activeCount} active · {plannedCount} in development
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tools by module, method, or keyword (e.g. Bowditch, Shoelace, Helmert, WCB)..."
            aria-label="Search surveying tools"
            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm text-[#102B46] placeholder:text-slate-400 focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear tools search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#102B46]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter tools by category"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'ALL'}
            onClick={() => setSelectedCategory('ALL')}
            className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              selectedCategory === 'ALL'
                ? 'bg-[#102B46] text-white border-[#102B46]'
                : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#20B89A]'
            }`}
          >
            All Categories ({TOOL_MODULES.length})
          </button>
          {TOOL_CATEGORIES.map((cat) => {
            const count = TOOL_MODULES.filter((m) => m.categoryId === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(active ? 'ALL' : cat.id)}
                className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#20B89A] text-white border-[#20B89A]'
                    : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#20B89A]'
                }`}
              >
                {cat.shortLabel} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Categorized Sections */}
      {filteredSections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-[#102B46]">
            No surveying tools match &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="text-xs text-slate-500">
            Try another keyword or reset the category filter to view all 13 modules.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('ALL');
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSections.map(({ category, modules }) => {
            const CatIcon = getCategoryIcon(category.id);
            const isCollapsed = collapsedCategories[category.id] && !normalizedQuery;
            const readyInCat = modules.filter((m) => m.status === 'READY').length;
            const plannedInCat = modules.filter((m) => m.status === 'IN_DEVELOPMENT').length;

            return (
              <section
                key={category.id}
                className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleCategoryCollapse(category.id)}
                  aria-expanded={!isCollapsed}
                  className="w-full p-4 sm:px-5 sm:py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#F4F6F9] border border-slate-200 text-[#102B46] flex items-center justify-center shrink-0">
                      <CatIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#18987F]">
                        {category.code}
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-[#102B46] truncate">
                        {category.title}
                      </h2>
                      <p className="text-xs text-slate-500 truncate">
                        {category.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="hidden sm:inline text-xs font-mono tabular-nums text-slate-500">
                      {readyInCat} ready
                      {plannedInCat > 0 ? ` · ${plannedInCat} planned` : ''}
                    </span>
                    <span className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500">
                      {isCollapsed ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronUp className="w-4 h-4" />
                      )}
                    </span>
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-1 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {modules.map((mod) => {
                      const ModIcon = getModuleIcon(mod.id);
                      const isReady = mod.status === 'READY' && mod.route !== null;

                      if (!isReady) {
                        return (
                          <div
                            key={mod.id}
                            aria-disabled="true"
                            className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 flex flex-col justify-between min-h-[136px] opacity-85"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="w-9 h-9 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                                  <ModIcon className="w-4 h-4" />
                                </div>
                                <span className="text-[11px] font-semibold text-slate-500">
                                  Module {mod.moduleNumber} · In Development
                                </span>
                              </div>
                              <h3 className="mt-3 text-sm font-bold text-slate-700">
                                {mod.title}
                              </h3>
                              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                                {mod.description}
                              </p>
                            </div>
                            <div className="mt-3 text-[11px] font-medium text-slate-500">
                              Planned module — not yet active
                            </div>
                          </div>
                        );
                      }

                      const route = mod.route as ModuleRoute;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => onOpenModule(route)}
                          className="group text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-[#20B89A] hover:shadow-sm transition-all flex flex-col justify-between min-h-[136px]"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="w-9 h-9 rounded-lg bg-[#102B46] text-white flex items-center justify-center shrink-0">
                                <ModIcon className="w-4 h-4" />
                              </div>
                              <span className="text-[11px] font-semibold text-[#18987F]">
                                Module {mod.moduleNumber} · Ready
                              </span>
                            </div>
                            <h3 className="mt-3 text-sm font-bold text-[#102B46] group-hover:text-[#18987F] transition-colors">
                              {mod.title}
                            </h3>
                            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                              {mod.description}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[#102B46] group-hover:text-[#18987F]">
                            <span>Open module</span>
                            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
