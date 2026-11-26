import React, { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';

export interface ModuleHelpItem {
  label: string;
  formula?: string;
  detail: string;
}

interface ModuleShellProps {
  moduleNumber: number;
  categoryLabel: string;
  title: string;
  description: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
  helpTitle?: string;
  helpItems?: ModuleHelpItem[];
  children: React.ReactNode;
}

export const ModuleShell: React.FC<ModuleShellProps> = ({
  moduleNumber,
  categoryLabel,
  title,
  description,
  onBack,
  backLabel = 'Back to Tools',
  actions,
  helpTitle = 'Formula & Sign Convention Reference',
  helpItems,
  children,
}) => {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] hover:text-[#18987F] transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{backLabel}</span>
              </button>
            )}
            <span className="font-semibold text-[#18987F]">
              Module {moduleNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>{categoryLabel}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {helpItems && helpItems.length > 0 && (
              <button
                type="button"
                onClick={() => setHelpOpen((prev) => !prev)}
                aria-expanded={helpOpen}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  helpOpen
                    ? 'bg-[#102B46] border-[#102B46] text-white'
                    : 'bg-[#F8FAFC] border-slate-200 text-[#102B46] hover:border-[#20B89A]'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Formula &amp; Help</span>
                {helpOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#102B46] tracking-tight">
              {title}
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl leading-relaxed">
              {description}
            </p>
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>

        {helpOpen && helpItems && helpItems.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            <div className="text-xs font-bold text-[#102B46]">{helpTitle}</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {helpItems.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 space-y-1.5"
                >
                  <div className="text-xs font-bold text-[#102B46]">{item.label}</div>
                  {item.formula && (
                    <div className="text-xs font-mono text-[#18987F] bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5 overflow-x-auto">
                      {item.formula}
                    </div>
                  )}
                  <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {children}
    </div>
  );
};
