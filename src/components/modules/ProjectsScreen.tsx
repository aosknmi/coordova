import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Edit3,
  FileText,
  FolderPlus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  SavedComputation,
  SavedSurveyReport,
  SurveyProject,
  formatDms,
  formatFixedClean,
  formatQbDms,
} from '../../domain/surveying/index.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface ProjectsScreenProps {
  projects: SurveyProject[];
  activeProjectId: string;
  computations: SavedComputation[];
  reports: SavedSurveyReport[];
  preferences: CoordovaPreferences;
  openCreateTrigger?: number;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string, location: string) => boolean | void;
  onUpdateProject: (id: string, name: string, location: string) => boolean | void;
  onDeleteProject: (id: string) => boolean | void;
  onDeleteComputation: (id: string) => boolean | void;
  onLoadComputation: (comp: SavedComputation) => void;
  onOpenReports: () => void;
}

type CompFilterType = 'ALL' | SavedComputation['type'];

const COMP_TYPE_FILTERS: { id: CompFilterType; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'COORDINATE', label: 'Coordinate' },
  { id: 'BEARING', label: 'Bearing' },
  { id: 'DISTANCE', label: 'Distance' },
  { id: 'TRAVERSE', label: 'Traverse' },
  { id: 'TRAVERSE_ADJUSTMENT', label: 'Adjustment' },
  { id: 'TRANSFORMATION', label: 'Transform' },
  { id: 'AREA', label: 'Area' },
  { id: 'HORIZONTAL_CURVE', label: 'Horiz. Curve' },
  { id: 'LEVELLING', label: 'Levelling' },
  { id: 'SETTING_OUT', label: 'Setting-Out' },
];

function formatModifiedDate(iso?: string): string {
  if (!iso) return '—';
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

export const ProjectsScreen: React.FC<ProjectsScreenProps> = ({
  projects,
  activeProjectId,
  computations,
  reports,
  preferences,
  openCreateTrigger = 0,
  onSelectProject,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onDeleteComputation,
  onLoadComputation,
  onOpenReports,
}) => {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [projectSearch, setProjectSearch] = useState('');
  const [compSearch, setCompSearch] = useState('');
  const [compTypeFilter, setCompTypeFilter] = useState<CompFilterType>('ALL');

  const [editTarget, setEditTarget] = useState<SurveyProject | null>(null);
  const [editName, setEditName] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SurveyProject | null>(null);
  const [deleteCompTarget, setDeleteCompTarget] = useState<SavedComputation | null>(null);

  useEffect(() => {
    if (openCreateTrigger > 0) {
      setShowCreateForm(true);
    }
  }, [openCreateTrigger]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const coordPrec = preferences.coordinatePrecision;
  const distPrec = preferences.distancePrecision;

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
    );
  }, [projects, projectSearch]);

  const projectComputations = useMemo(
    () => computations.filter((c) => c.projectId === activeProject.id),
    [computations, activeProject.id]
  );

  const filteredComputations = useMemo(() => {
    const q = compSearch.trim().toLowerCase();
    return projectComputations.filter((comp) => {
      if (compTypeFilter !== 'ALL' && comp.type !== compTypeFilter) return false;
      if (!q) return true;
      let text = comp.type.toLowerCase();
      if (comp.type === 'COORDINATE') {
        text += ` ${comp.result.startStation} ${comp.result.targetStation}`;
      } else if (comp.type === 'BEARING') {
        text += ` ${comp.result.label} ${comp.result.primaryValue}`;
      } else if (comp.type === 'DISTANCE') {
        text += ` ${comp.result.pointAName} ${comp.result.pointBName}`;
      } else if (comp.type === 'TRAVERSE') {
        text += ` ${comp.result.traverseName} ${comp.result.startStation}`;
      } else if (comp.type === 'TRAVERSE_ADJUSTMENT') {
        text += ` ${comp.result.projectName} ${comp.result.selectedMethod}`;
      } else if (comp.type === 'TRANSFORMATION') {
        text += ` ${comp.result.transformationName} ${comp.result.methodInfo.shortTitle}`;
      } else if (comp.type === 'HORIZONTAL_CURVE') {
        text += ` ${comp.title || ''} ${comp.result.curveName} ${comp.result.radius} ${comp.result.intersectionAngleDegrees}`;
      } else if (comp.type === 'LEVELLING') {
        text += ` ${comp.title || ''} ${comp.result.runName} ${comp.input.benchmarkId} ${comp.input.closingBenchmarkId || ''} ${comp.result.method} ${comp.result.points.map((p) => p.pointId).join(' ')}`;
      } else if (comp.type === 'SETTING_OUT') {
        text += ` ${comp.title || ''} ${comp.uiMode} ${comp.result.station.stationId} ${comp.result.station.description || ''} ${comp.result.target.pointId} ${comp.result.target.description || ''} ${comp.result.backsightPoint?.pointId || ''} ${comp.notes || ''}`;
      } else {
        text += ` ${comp.result.parcelName}`;
      }
      return text.toLowerCase().includes(q);
    });
  }, [projectComputations, compTypeFilter, compSearch]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Project name is required.');
      return;
    }
    const ok = onCreateProject(name, location);
    if (ok === false) {
      setFormError('Could not save project to offline storage.');
      return;
    }
    setName('');
    setLocation('');
    setFormError(null);
    setShowCreateForm(false);
  };

  const openEditModal = (proj: SurveyProject) => {
    setEditTarget(proj);
    setEditName(proj.name);
    setEditLocation(proj.location);
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editName.trim()) {
      setEditError('Project name cannot be empty.');
      return;
    }
    const ok = onUpdateProject(editTarget.id, editName, editLocation);
    if (ok === false) {
      setEditError('Could not update project in offline storage.');
      return;
    }
    setEditTarget(null);
  };

  const activeProjectReportsCount = reports.filter((r) => r.projectId === activeProject.id).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#18987F]">Offline Local Project Storage</div>
          <h1 className="text-2xl font-bold text-[#102B46] mt-0.5">Projects</h1>
          <p className="text-sm text-slate-600 mt-1">
            Organize survey jobs, inspect saved calculations, and edit or manage project workspaces.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B46] text-white text-sm font-semibold px-5 py-2.5 hover:bg-[#183B5E] transition-colors whitespace-nowrap shrink-0"
        >
          <FolderPlus className="w-4 h-4" />
          <span>{showCreateForm ? 'Hide New Project Form' : 'Create New Project'}</span>
        </button>
      </div>

      {/* Create Project Panel */}
      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#102B46]">Create New Survey Project</h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-[#102B46]"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-name" className="block text-xs font-semibold text-[#102B46] mb-1">
                Project Name *
              </label>
              <input
                id="proj-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Boundary Traverse — Plot 14"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>
            <div>
              <label htmlFor="proj-loc" className="block text-xs font-semibold text-[#102B46] mb-1">
                Site / Datum / Location
              </label>
              <input
                id="proj-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. WGS84 / UTM Zone 31N"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>
          </div>
          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 flex items-center gap-2 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#20B89A] text-white text-sm font-semibold px-5 py-2.5 hover:bg-[#18987F] transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Save Project</span>
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Saved Projects List */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#102B46]">
              Saved Projects ({projects.length})
            </h2>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder="Search projects by name or site..."
              aria-label="Search saved projects"
              className="w-full min-h-[40px] pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
            />
            {projectSearch && (
              <button
                type="button"
                onClick={() => setProjectSearch('')}
                aria-label="Clear project search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#102B46]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {filteredProjects.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-6 text-center space-y-2">
              <p className="text-xs font-semibold text-[#102B46]">
                No projects match &ldquo;{projectSearch}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setProjectSearch('')}
                className="text-xs font-semibold text-[#18987F] hover:underline"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredProjects.map((p) => {
                const count = computations.filter((c) => c.projectId === p.id).length;
                const repCount = reports.filter((r) => r.projectId === p.id).length;
                const isActive = p.id === activeProject.id;
                const lastMod = p.updatedAt || p.createdAt;
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? 'border-[#20B89A] bg-[#E9F8F5]/55'
                        : 'border-slate-200 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#102B46] truncate">
                            {p.name}
                          </span>
                          {isActive && (
                            <span className="text-[11px] font-semibold text-[#18987F] shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 truncate mt-0.5">
                          {p.location}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                          {count} calc · {repCount} reports · Updated {formatModifiedDate(lastMod)}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Edit project ${p.name}`}
                          onClick={() => openEditModal(p)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#102B46] hover:bg-white transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Delete project ${p.name}`}
                            onClick={() => setDeleteTarget(p)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Active Project Computations Log */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#18987F]">Selected Project Workspace</div>
              <h2 className="text-lg font-bold text-[#102B46] truncate">{activeProject.name}</h2>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {activeProject.location} · {projectComputations.length} calculations ·{' '}
                {activeProjectReportsCount} reports
              </p>
            </div>
            {projectComputations.length > 0 && (
              <button
                type="button"
                onClick={onOpenReports}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-[#18987F]" />
                <span>Compile Report</span>
              </button>
            )}
          </div>

          {/* Search & Type Filter */}
          {projectComputations.length > 0 && (
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={compSearch}
                  onChange={(e) => setCompSearch(e.target.value)}
                  placeholder="Filter saved calculations by station, parcel, or traverse name..."
                  aria-label="Filter saved calculations"
                  className="w-full min-h-[40px] pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                />
                {compSearch && (
                  <button
                    type="button"
                    onClick={() => setCompSearch('')}
                    aria-label="Clear calculation filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#102B46]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {COMP_TYPE_FILTERS.map((f) => {
                  const active = compTypeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCompTypeFilter(f.id)}
                      className={`shrink-0 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#102B46] text-white border-[#102B46]'
                          : 'bg-[#F8FAFC] text-slate-600 border-slate-200 hover:border-[#20B89A]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {projectComputations.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-8 text-center">
              <p className="text-sm font-medium text-[#2B3440]">No saved entries in this project.</p>
              <p className="mt-1 text-xs text-slate-500">
                Perform a calculation in any module and select Save to Project to store results offline.
              </p>
            </div>
          ) : filteredComputations.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-6 text-center space-y-2">
              <p className="text-sm font-medium text-[#2B3440]">
                No saved calculations match your current filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCompSearch('');
                  setCompTypeFilter('ALL');
                }}
                className="text-xs font-semibold text-[#18987F] hover:underline"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredComputations.map((comp) => (
                <div
                  key={comp.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    {comp.type === 'COORDINATE' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Coordinate Calculation</span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.result.startStation} → {comp.result.targetStation}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          New E: {formatFixedClean(comp.result.newEasting, coordPrec)} m · New N:{' '}
                          {formatFixedClean(comp.result.newNorthing, coordPrec)} m
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          WCB: {formatDms(comp.result.wcbDms)} · Dist:{' '}
                          {formatFixedClean(comp.result.distance, distPrec)} m
                        </div>
                      </>
                    ) : comp.type === 'BEARING' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Bearing Conversion</span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.result.label}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          {comp.result.inputDisplay} → {comp.result.primaryValue}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          WCB: {formatDms(comp.result.normalizedWcbDms)} · QB: {formatQbDms(comp.result.qb)}
                        </div>
                      </>
                    ) : comp.type === 'DISTANCE' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Distance &amp; Bearing Join</span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.result.pointAName} ↔ {comp.result.pointBName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          Distance: {formatFixedClean(comp.result.distance, distPrec)} m · WCB:{' '}
                          {formatDms(comp.result.wcbDms)}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          QB: {formatQbDms(comp.result.qb)} · ΔE{' '}
                          {formatFixedClean(comp.result.deltaE, coordPrec)} m · ΔN{' '}
                          {formatFixedClean(comp.result.deltaN, coordPrec)} m
                        </div>
                      </>
                    ) : comp.type === 'TRAVERSE' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Sequential Traverse</span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.result.traverseName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          {comp.result.legs.length} legs · Start {comp.result.startStation} · Total{' '}
                          {formatFixedClean(comp.result.totalDistanceMetres, distPrec)} m
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          ΣΔN {formatFixedClean(comp.result.sumLatitude, coordPrec)} m · ΣΔE{' '}
                          {formatFixedClean(comp.result.sumDeparture, coordPrec)} m
                        </div>
                      </>
                    ) : comp.type === 'TRAVERSE_ADJUSTMENT' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Traverse Adjustment</span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.result.projectName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          {comp.result.traverseType} · {comp.result.selectedMethod} ·{' '}
                          {comp.result.relativePrecision.formatted}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          Misclosure e ={' '}
                          {formatFixedClean(comp.result.linearMisclosure.linearMisclosure, coordPrec)} m · P{' '}
                          {formatFixedClean(comp.result.linearMisclosure.totalLengthMetres, distPrec)} m
                        </div>
                      </>
                    ) : comp.type === 'TRANSFORMATION' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Coordinate Transformation</span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.result.transformationName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          {comp.result.methodInfo.shortTitle} · {comp.result.accuracy.controlPointCount} CP ·{' '}
                          s {formatFixedClean(comp.result.parameters.scaleFactor, 6)} · θ{' '}
                          {formatFixedClean(comp.result.parameters.rotationDegrees, 4)}°
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          Planar RMSE:{' '}
                          {comp.result.accuracy.rmsePlanar === null
                            ? 'Direct'
                            : `${formatFixedClean(comp.result.accuracy.rmsePlanar, coordPrec)} m`}{' '}
                          · {comp.result.transformedPoints.length} transformed pts
                        </div>
                      </>
                    ) : comp.type === 'HORIZONTAL_CURVE' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Horizontal Curve</span>
                          <span className="text-[11px] font-normal text-slate-400">
                            · {formatModifiedDate(comp.updatedAt || comp.createdAt)}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.title?.trim() || comp.result.curveName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          R = {formatFixedClean(comp.result.radius, distPrec)} m · Δ ={' '}
                          {formatDms(comp.result.intersectionAngleDms, 2)} · T ={' '}
                          {formatFixedClean(comp.result.tangentLength, distPrec)} m
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          L = {formatFixedClean(comp.result.curveLength, distPrec)} m · LC ={' '}
                          {formatFixedClean(comp.result.longChord, distPrec)} m
                          {comp.result.chainages
                            ? ` · PC ${formatFixedClean(comp.result.chainages.pcChainage, distPrec)} / PT ${formatFixedClean(comp.result.chainages.ptChainage, distPrec)} m`
                            : ''}
                        </div>
                      </>
                    ) : comp.type === 'LEVELLING' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Levelling Computation</span>
                          <span className="text-[11px] font-normal text-slate-400">
                            · {formatModifiedDate(comp.updatedAt || comp.createdAt)}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.title?.trim() || comp.result.runName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          {comp.result.method === 'RISE_AND_FALL' ? 'Rise & Fall' : 'HI'} ·{' '}
                          {comp.result.setups.length} setups · {comp.result.points.length} pts · Start{' '}
                          {formatFixedClean(comp.result.startingRl, coordPrec)} → Closing{' '}
                          {formatFixedClean(comp.result.finalRl, coordPrec)}{' '}
                          {comp.result.unit === 'FEET' ? 'ft' : 'm'}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {comp.result.closure.closureStatus === 'OPEN_RUN'
                            ? 'Open Run (No Known Closing RL)'
                            : `Closure ${comp.result.closure.closureStatus} · e = ${
                                comp.result.closure.closingError !== null
                                  ? `${comp.result.closure.closingError >= 0 ? '+' : ''}${formatFixedClean(
                                      comp.result.closure.closingError,
                                      coordPrec
                                    )} ${comp.result.unit === 'FEET' ? 'ft' : 'm'}`
                                  : '—'
                              }`}
                          {comp.result.adjustment
                            ? ` · Adjusted RL ${formatFixedClean(
                                comp.result.adjustment.adjustedClosingRl,
                                coordPrec
                              )} ${comp.result.unit === 'FEET' ? 'ft' : 'm'}`
                            : ''}
                        </div>
                      </>
                    ) : comp.type === 'SETTING_OUT' ? (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Setting-Out Computation · {comp.uiMode}</span>
                          <span className="text-[11px] font-normal text-slate-400">
                            · {formatModifiedDate(comp.updatedAt || comp.createdAt)}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.title?.trim() ||
                            `${comp.result.station.stationId} → ${comp.result.target.pointId}`}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          {comp.result.station.stationId} → {comp.result.target.pointId} · D{' '}
                          {formatFixedClean(comp.result.horizontalDistance, distPrec)} m ·{' '}
                          {comp.result.isTargetBearingDefined && comp.result.targetBearingDms
                            ? `WCB ${formatDms(comp.result.targetBearingDms, 2)}`
                            : 'Coincident Point'}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          Target E {formatFixedClean(comp.result.target.easting, coordPrec)} m · N{' '}
                          {formatFixedClean(comp.result.target.northing, coordPrec)} m
                          {comp.result.turn
                            ? ` · Turn ${formatDms(comp.result.turn.shortestTurnDms, 2)}`
                            : ''}
                        </div>
                        {comp.notes && (
                          <div className="text-[11px] text-slate-500 truncate">
                            {comp.notes}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#18987F]">
                          <span>Polygon Area Computation</span>
                        </div>
                        <div className="text-sm font-bold text-[#102B46]">
                          {comp.result.parcelName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          Area: {formatFixedClean(comp.result.absoluteAreaSqMetres, coordPrec)} m² (
                          {formatFixedClean(comp.result.convertedAreas.HECTARES, 4)} ha) · Perimeter:{' '}
                          {formatFixedClean(comp.result.perimeterMetres, distPrec)} m
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {comp.result.vertexCount} vertices · {comp.result.orientationDescription}
                          {comp.result.isTopologyValid ? '' : ' · TOPOLOGY WARNING'}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadComputation(comp)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] hover:text-[#18987F] transition-colors"
                    >
                      <span>Load</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete saved computation"
                      onClick={() => setDeleteCompTarget(comp)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Project Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditTarget(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#102B46]">Edit Project</h3>
            <div>
              <label htmlFor="edit-proj-name" className="block text-xs font-semibold text-[#102B46] mb-1">
                Project Name *
              </label>
              <input
                id="edit-proj-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
              />
            </div>
            <div>
              <label htmlFor="edit-proj-loc" className="block text-xs font-semibold text-[#102B46] mb-1">
                Site / Datum Note
              </label>
              <input
                id="edit-proj-loc"
                type="text"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
              />
            </div>
            {editError && (
              <div className="text-xs font-medium text-rose-700">{editError}</div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Project Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#102B46]">Delete Project?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Delete <span className="font-semibold text-[#102B46]">{deleteTarget.name}</span> and its saved computation records? Previously exported PDF/CSV files and saved report snapshots are preserved.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProject(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Delete Project
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Saved Computation Confirmation Modal */}
      {deleteCompTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteCompTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#102B46]">Delete Saved Computation?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Permanently remove this saved <span className="font-semibold text-[#102B46]">{deleteCompTarget.type.replace(/_/g, ' ')}</span> record from <span className="font-semibold text-[#102B46]">{activeProject.name}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteCompTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteComputation(deleteCompTarget.id);
                  setDeleteCompTarget(null);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Delete Computation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
