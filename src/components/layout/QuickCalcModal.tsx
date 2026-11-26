import React from 'react';
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Compass,
  Crosshair,
  FileText,
  GitBranch,
  Layers,
  MapPin,
  Pentagon,
  Ruler,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import { ModuleRoute, TOOL_MODULES } from '../../domain/surveying/index.ts';

interface QuickCalcModalProps {
  open: boolean;
  onClose: () => void;
  onSelectModule: (route: ModuleRoute) => void;
}

export function getModuleIcon(id: string) {
  switch (id) {
    case 'coordinate':
      return MapPin;
    case 'bearing':
      return Compass;
    case 'distance':
      return Ruler;
    case 'traverse':
      return GitBranch;
    case 'adjustment':
      return SlidersHorizontal;
    case 'reports':
      return FileText;
    case 'converter':
      return ArrowLeftRight;
    case 'formulas':
      return BookOpen;
    case 'transformation':
      return Layers;
    case 'area':
      return Pentagon;
    case 'horizontal-curve':
      return TrendingUp;
    case 'levelling':
      return Activity;
    case 'setting-out':
      return Crosshair;
    default:
      return Compass;
  }
}

export const QuickCalcModal: React.FC<QuickCalcModalProps> = ({
  open,
  onClose,
  onSelectModule,
}) => {
  if (!open) return null;

  const activeModules = TOOL_MODULES.filter(
    (m): m is typeof m & { route: ModuleRoute } => m.status === 'READY' && m.route !== null
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#102B46]/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-calc-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-3" />
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 id="quick-calc-title" className="text-base font-bold text-[#102B46]">
              New Calculation
            </h2>
            <p className="text-xs text-slate-500">
              Launch any active surveying calculator or utility module
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new calculation picker"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-[#102B46]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeModules.map((mod) => {
            const Icon = getModuleIcon(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  onSelectModule(mod.route);
                  onClose();
                }}
                className="group text-left rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-white hover:border-[#20B89A] p-3.5 flex items-center justify-between gap-3 transition-colors min-h-[60px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#102B46] text-white flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Module {mod.moduleNumber}
                    </div>
                    <div className="text-xs font-bold text-[#102B46] truncate">
                      {mod.title}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#18987F] shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
