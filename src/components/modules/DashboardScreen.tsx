import React, { useMemo, useRef } from 'react';
import {
  ArrowRight,
  Calculator,
  Clock,
  FileText,
  FolderPlus,
  Layers,
  Wrench,
} from 'lucide-react';
import {
  AppRoute,
  FEATURED_TOOLS,
  ModuleRoute,
  SavedComputation,
  SavedSurveyReport,
  SurveyProject,
  TOOL_MODULES,
  formatDms,
  formatFixedClean,
  reportTypeLabel,
} from '../../domain/surveying/index.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';
import { CoordovaLogo } from '../layout/CoordovaLogo.tsx';
import { getModuleIcon } from '../layout/QuickCalcModal.tsx';

export type { AppRoute };

interface DashboardScreenProps {
  activeProject: SurveyProject;
  projects: SurveyProject[];
  computations: SavedComputation[];
  reports: SavedSurveyReport[];
  preferences: CoordovaPreferences;
  onNavigate: (route: AppRoute) => void;
  onOpenQuickCalc: () => void;
  onCreateNewProjectShortcut: () => void;
  onSelectProject: (projectId: string) => void;
  onLoadComputation: (comp: SavedComputation) => void;
  onOpenReport: (reportId: string) => void;
}

type ActivityItem =
  | {
      kind: 'COMPUTATION';
      id: string;
      timestamp: string;
      projectName: string;
      title: string;
      subtitle: string;
      categoryLabel: string;
      computation: SavedComputation;
    }
  | {
      kind: 'REPORT';
      id: string;
      timestamp: string;
      projectName: string;
      title: string;
      subtitle: string;
      categoryLabel: string;
      report: SavedSurveyReport;
    };

function formatDateCompact(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  activeProject,
  projects,
  computations,
  reports,
  preferences,
  onNavigate,
  onOpenQuickCalc,
  onCreateNewProjectShortcut,
  onSelectProject,
  onLoadComputation,
  onOpenReport,
}) => {
  const recentSectionRef = useRef<HTMLElement | null>(null);
  const coordPrec = preferences.coordinatePrecision;
  const distPrec = preferences.distancePrecision;

  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const activeProjectCompCount = useMemo(
    () => computations.filter((c) => c.projectId === activeProject.id).length,
    [computations, activeProject.id]
  );

  const recentActivity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];

    for (const comp of computations) {
      const projName = projectById.get(comp.projectId)?.name ?? 'Field Project';
      if (comp.type === 'COORDINATE') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.createdAt,
          projectName: projName,
          categoryLabel: 'Coordinate',
          title: `${comp.result.startStation} → ${comp.result.targetStation}`,
          subtitle: `E ${formatFixedClean(comp.result.newEasting, coordPrec)} m · N ${formatFixedClean(
            comp.result.newNorthing,
            coordPrec
          )} m · WCB ${formatDms(comp.result.wcbDms)}`,
          computation: comp,
        });
      } else if (comp.type === 'BEARING') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.createdAt,
          projectName: projName,
          categoryLabel: 'Bearing',
          title: comp.result.label,
          subtitle: `${comp.result.inputDisplay} → ${comp.result.primaryValue}`,
          computation: comp,
        });
      } else if (comp.type === 'DISTANCE') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.createdAt,
          projectName: projName,
          categoryLabel: 'Distance',
          title: `${comp.result.pointAName} ↔ ${comp.result.pointBName}`,
          subtitle: `D ${formatFixedClean(comp.result.distance, distPrec)} m · WCB ${formatDms(
            comp.result.wcbDms
          )}`,
          computation: comp,
        });
      } else if (comp.type === 'TRAVERSE') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.createdAt,
          projectName: projName,
          categoryLabel: 'Traverse',
          title: comp.result.traverseName,
          subtitle: `${comp.result.legs.length} legs · Total ${formatFixedClean(
            comp.result.totalDistanceMetres,
            distPrec
          )} m`,
          computation: comp,
        });
      } else if (comp.type === 'TRAVERSE_ADJUSTMENT') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.createdAt,
          projectName: projName,
          categoryLabel: 'Adjustment',
          title: comp.result.projectName,
          subtitle: `${comp.result.selectedMethod} · ${comp.result.relativePrecision.formatted}`,
          computation: comp,
        });
      } else if (comp.type === 'TRANSFORMATION') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.createdAt,
          projectName: projName,
          categoryLabel: 'Transform',
          title: comp.result.transformationName,
          subtitle: `${comp.result.methodInfo.shortTitle} · ${
            comp.result.accuracy.rmsePlanar === null
              ? `${comp.result.transformedPoints.length} pts`
              : `RMSE ${formatFixedClean(comp.result.accuracy.rmsePlanar, coordPrec)} m`
          }`,
          computation: comp,
        });
      } else if (comp.type === 'AREA') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.createdAt,
          projectName: projName,
          categoryLabel: 'Area',
          title: comp.result.parcelName,
          subtitle: `${formatFixedClean(comp.result.absoluteAreaSqMetres, coordPrec)} m² · ${
            comp.result.vertexCount
          } vertices · P ${formatFixedClean(comp.result.perimeterMetres, distPrec)} m`,
          computation: comp,
        });
      } else if (comp.type === 'HORIZONTAL_CURVE') {
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.updatedAt || comp.createdAt,
          projectName: projName,
          categoryLabel: 'Horiz. Curve',
          title: comp.title?.trim() || comp.result.curveName,
          subtitle: `R ${formatFixedClean(comp.result.radius, distPrec)} m · Δ ${formatDms(
            comp.result.intersectionAngleDms
          )} · L ${formatFixedClean(comp.result.curveLength, distPrec)} m`,
          computation: comp,
        });
      } else if (comp.type === 'LEVELLING') {
        const unitLabel = comp.result.unit === 'FEET' ? 'ft' : 'm';
        const methodLabel = comp.result.method === 'RISE_AND_FALL' ? 'Rise & Fall' : 'HI';
        const closureText =
          comp.result.closure.closureStatus === 'OPEN_RUN'
            ? 'Open Run'
            : `Closure ${comp.result.closure.closureStatus}${
                comp.result.closure.closingError !== null
                  ? ` (${comp.result.closure.closingError >= 0 ? '+' : ''}${formatFixedClean(
                      comp.result.closure.closingError,
                      coordPrec
                    )} ${unitLabel})`
                  : ''
              }`;
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.updatedAt || comp.createdAt,
          projectName: projName,
          categoryLabel: 'Levelling',
          title: comp.title?.trim() || comp.result.runName,
          subtitle: `${methodLabel} · ${comp.result.points.length} pts · Close ${formatFixedClean(
            comp.result.finalRl,
            coordPrec
          )} ${unitLabel} · ${closureText}`,
          computation: comp,
        });
      } else if (comp.type === 'SETTING_OUT') {
        const bearingStr =
          comp.result.isTargetBearingDefined && comp.result.targetBearingDms
            ? `WCB ${formatDms(comp.result.targetBearingDms)}`
            : 'Coincident';
        items.push({
          kind: 'COMPUTATION',
          id: comp.id,
          timestamp: comp.updatedAt || comp.createdAt,
          projectName: projName,
          categoryLabel: 'Setting-Out',
          title:
            comp.title?.trim() ||
            `${comp.result.station.stationId} → ${comp.result.target.pointId}`,
          subtitle: `${comp.uiMode} · D ${formatFixedClean(
            comp.result.horizontalDistance,
            distPrec
          )} m · ${bearingStr}`,
          computation: comp,
        });
      }
    }

    for (const rep of reports) {
      const projName = projectById.get(rep.projectId)?.name ?? 'Field Project';
      items.push({
        kind: 'REPORT',
        id: rep.id,
        timestamp: rep.updatedAt || rep.createdAt,
        projectName: projName,
        categoryLabel: 'Report',
        title: rep.metadata.reportTitle,
        subtitle: `${reportTypeLabel(rep.reportType)} · ${rep.sourceSnapshots.length} source record(s)`,
        report: rep,
      });
    }

    return items
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 6);
  }, [computations, reports, projectById, coordPrec, distPrec]);

  const scrollToRecent = () => {
    recentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const welcomeGreeting = preferences.surveyorName.trim()
    ? `Welcome back, ${preferences.surveyorName.trim()}`
    : 'Welcome to your surveying workspace';

  return (
    <div className="space-y-6">
      {/* A. Header Card */}
      <section className="relative overflow-hidden rounded-2xl bg-[#102B46] text-white p-5 sm:p-7 border border-[#183B5E]">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          aria-hidden="true"
        >
          <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="heroGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#FFFFFF" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#heroGrid)" />
          </svg>
        </div>

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-3">
              <CoordovaLogo className="w-10 h-10 shrink-0" inverted />
              <div>
                <div className="text-xs font-medium text-[#20B89A]">
                  {welcomeGreeting}
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  COORDOVA
                </h1>
              </div>
            </div>
            <p className="text-sm sm:text-base text-slate-200 font-medium">
              Precision in Every Coordinate.
            </p>
          </div>

          {/* Active Project Selector */}
          <div className="bg-white/10 border border-white/15 rounded-xl p-4 sm:min-w-[290px]">
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="text-xs font-medium text-slate-200">Active Survey Project</span>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-semibold text-[#20B89A] hover:text-white transition-colors whitespace-nowrap"
              >
                Manage
              </button>
            </div>
            <select
              aria-label="Select active survey project"
              value={activeProject.id}
              onChange={(e) => onSelectProject(e.target.value)}
              className="w-full min-h-[42px] rounded-lg bg-white text-[#102B46] text-sm font-semibold px-3 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#20B89A]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-300 font-mono tabular-nums">
              <span>{activeProjectCompCount} saved in project</span>
              <span>Offline local</span>
            </div>
          </div>
        </div>
      </section>

      {/* B. Overview Statistics (Actual stored repository counts) */}
      <section aria-labelledby="overview-stats-heading">
        <h2 id="overview-stats-heading" className="sr-only">
          Workspace Overview Statistics
        </h2>
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="text-left bg-white rounded-2xl border border-slate-200/90 p-4 hover:border-[#20B89A] transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">Total Projects</div>
            <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#102B46]">
              {projects.length}
            </div>
            <div className="mt-1 text-[11px] text-[#18987F] font-semibold">
              Local workspace
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="text-left bg-white rounded-2xl border border-slate-200/90 p-4 hover:border-[#20B89A] transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">Total Calculations</div>
            <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#102B46]">
              {computations.length}
            </div>
            <div className="mt-1 text-[11px] text-[#18987F] font-semibold">
              Saved records
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-left bg-white rounded-2xl border border-slate-200/90 p-4 hover:border-[#20B89A] transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">Generated Reports</div>
            <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#102B46]">
              {reports.length}
            </div>
            <div className="mt-1 text-[11px] text-[#18987F] font-semibold">
              PDF &amp; CSV ready
            </div>
          </button>
        </div>
      </section>

      {/* C. Quick Actions */}
      <section aria-labelledby="quick-actions-heading" className="space-y-3">
        <h2 id="quick-actions-heading" className="text-sm font-bold text-[#102B46]">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={onOpenQuickCalc}
            className="min-h-[56px] rounded-xl bg-[#102B46] text-white px-4 py-3 flex items-center gap-3 hover:bg-[#183B5E] transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-[#20B89A]/20 text-[#20B89A] flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold truncate">New Calculation</div>
              <div className="text-[11px] text-slate-300 truncate">Launch any module</div>
            </div>
          </button>

          <button
            type="button"
            onClick={onCreateNewProjectShortcut}
            className="min-h-[56px] rounded-xl bg-white border border-slate-200/90 text-[#102B46] px-4 py-3 flex items-center gap-3 hover:border-[#20B89A] transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-[#E9F8F5] text-[#18987F] flex items-center justify-center shrink-0">
              <FolderPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold truncate">New Project</div>
              <div className="text-[11px] text-slate-500 truncate">Create local job</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="min-h-[56px] rounded-xl bg-white border border-slate-200/90 text-[#102B46] px-4 py-3 flex items-center gap-3 hover:border-[#20B89A] transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-[#E9F8F5] text-[#18987F] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold truncate">View Reports</div>
              <div className="text-[11px] text-slate-500 truncate">PDF &amp; CSV exports</div>
            </div>
          </button>

          <button
            type="button"
            onClick={scrollToRecent}
            className="min-h-[56px] rounded-xl bg-white border border-slate-200/90 text-[#102B46] px-4 py-3 flex items-center gap-3 hover:border-[#20B89A] transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-[#F4F6F9] text-[#102B46] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold truncate">Recent Activity</div>
              <div className="text-[11px] text-slate-500 truncate">Jump to log</div>
            </div>
          </button>
        </div>
      </section>

      {/* D. Featured Tools (Clean 2-column grid) */}
      <section aria-labelledby="featured-tools-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="featured-tools-heading" className="text-base font-bold text-[#102B46]">
              Featured Tools
            </h2>
            <p className="text-xs text-slate-500">
              Frequently used field calculators
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tools')}
            className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#18987F] hover:text-[#102B46] whitespace-nowrap"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>All Tools ({TOOL_MODULES.filter((m) => m.status === 'READY').length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {FEATURED_TOOLS.map((tool) => {
            const Icon = getModuleIcon(tool.id);
            const route = tool.route as ModuleRoute;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onNavigate(route)}
                className="group text-left bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 hover:border-[#20B89A] hover:shadow-sm transition-all flex items-start gap-4"
              >
                <div className="w-11 h-11 rounded-xl bg-[#102B46] text-white flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#18987F]">
                    Module {tool.moduleNumber} · Ready
                  </div>
                  <h3 className="mt-0.5 text-sm sm:text-base font-bold text-[#102B46] group-hover:text-[#18987F] transition-colors">
                    {tool.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {tool.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* E. Recent Activity */}
      <section
        ref={recentSectionRef}
        aria-labelledby="recent-activity-heading"
        className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="recent-activity-heading" className="text-base font-bold text-[#102B46]">
              Recent Activity
            </h2>
            <p className="text-xs text-slate-500">
              Latest saved calculations and reports across local projects
            </p>
          </div>
          {recentActivity.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="min-h-[36px] text-xs font-semibold text-[#18987F] hover:text-[#102B46] whitespace-nowrap"
            >
              View All Projects →
            </button>
          )}
        </div>

        {recentActivity.length === 0 ? (
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-6 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-[#102B46] flex items-center justify-center mx-auto">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#102B46]">No recent surveying activity yet</p>
              <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                Run a Coordinate, Bearing, Distance, Traverse, or Area calculation and save it to your project to build your offline audit trail.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenQuickCalc}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
              >
                Start First Calculation
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tools')}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-[#102B46] text-xs font-semibold hover:border-[#20B89A]"
              >
                Browse Tools Library
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentActivity.map((item) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-[#18987F]">{item.categoryLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{item.projectName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums whitespace-nowrap">
                      {formatDateCompact(item.timestamp)}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#102B46] truncate mt-0.5">
                    {item.title}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600 truncate mt-0.5">
                    {item.subtitle}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (item.kind === 'COMPUTATION') {
                      onLoadComputation(item.computation);
                    } else {
                      onOpenReport(item.report.id);
                    }
                  }}
                  className="self-start sm:self-center min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#102B46] hover:border-[#20B89A] hover:text-[#18987F] transition-colors whitespace-nowrap shrink-0"
                >
                  {item.kind === 'COMPUTATION' ? 'Open in Module' : 'Open Report'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
