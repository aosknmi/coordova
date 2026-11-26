import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  REPORT_TEMPLATES,
  ReportMetadata,
  ReportTable,
  ReportType,
  SavedComputation,
  SavedSurveyReport,
  SurveyProject,
  SurveyValidationError,
  computationDisplayTitle,
  deriveDefaultUnits,
  exportCompleteReportToCsv,
  exportReportTableToCsv,
  exportSettingOutCsv,
  generateSurveyReportPdfBytes,
  reportTypeLabel,
} from '../../domain/surveying/index.ts';
import { ReportDiagramSvg } from '../visualizations/ReportDiagramSvg.tsx';

interface SurveyReportsScreenProps {
  activeProject: SurveyProject;
  projects?: SurveyProject[];
  computations: SavedComputation[];
  reports: SavedSurveyReport[];
  initialReportId?: string | null;
  defaultSurveyorName?: string;
  defaultOrganization?: string;
  onCreateReport: (params: {
    reportType: ReportType;
    metadata: ReportMetadata;
    computations: SavedComputation[];
  }) => SavedSurveyReport;
  onUpdateReportMetadata: (reportId: string, metadata: ReportMetadata) => SavedSurveyReport;
  onRenameReport: (reportId: string, newTitle: string) => SavedSurveyReport;
  onDuplicateReport: (reportId: string) => SavedSurveyReport;
  onDeleteReport: (reportId: string) => boolean | void;
  onRecordExport: (reportId: string, format: 'PDF' | 'CSV', filename: string) => void;
  onOpenModule: (
    route:
      | 'coordinate'
      | 'bearing'
      | 'distance'
      | 'traverse'
      | 'adjustment'
      | 'transformation'
      | 'area'
      | 'horizontal-curve'
      | 'levelling'
      | 'setting-out'
  ) => void;
}

type ReportsView = 'DASHBOARD' | 'BUILDER' | 'PREVIEW';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyMetadata(defaultTitle = '', units = 'Metres (m) · Degrees / DMS'): ReportMetadata {
  return {
    reportTitle: defaultTitle,
    projectTitle: '',
    clientOrOrganization: '',
    surveyLocation: '',
    stateAndCountry: '',
    surveyorOrStudentName: '',
    institutionOrCompany: '',
    projectReferenceNumber: '',
    surveyDate: '',
    reportPreparationDate: todayIsoDate(),
    coordinateReferenceSystem: '',
    units,
    remarks: '',
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function safeFileSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'coordova-report'
  );
}

export const SurveyReportsScreen: React.FC<SurveyReportsScreenProps> = ({
  activeProject,
  projects = [],
  computations,
  reports,
  initialReportId,
  defaultSurveyorName = '',
  defaultOrganization = '',
  onCreateReport,
  onUpdateReportMetadata,
  onRenameReport,
  onDuplicateReport,
  onDeleteReport,
  onRecordExport,
  onOpenModule,
}) => {
  const [view, setView] = useState<ReportsView>('DASHBOARD');
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [reportSearch, setReportSearch] = useState('');
  const [reportTypeFilter, setReportTypeFilter] = useState<ReportType | 'ALL'>('ALL');
  const [reportScope, setReportScope] = useState<'PROJECT' | 'ALL'>('PROJECT');

  // Builder state
  const [reportType, setReportType] = useState<ReportType>(ReportType.TRAVERSE_ADJUSTMENT);
  const [selectedCompIds, setSelectedCompIds] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<ReportMetadata>(() => emptyMetadata());
  const [formError, setFormError] = useState<string | null>(null);

  // Preview / Management UI states
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<SavedSurveyReport | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SavedSurveyReport | null>(null);

  useEffect(() => {
    if (!initialReportId) return;
    if (reports.some((r) => r.id === initialReportId)) {
      setActiveReportId(initialReportId);
      setView('PREVIEW');
    }
  }, [initialReportId, reports]);

  const projectComputations = useMemo(
    () => computations.filter((c) => c.projectId === activeProject.id),
    [computations, activeProject.id]
  );

  const projectReports = useMemo(
    () => reports.filter((r) => r.projectId === activeProject.id),
    [reports, activeProject.id]
  );

  const filteredReports = useMemo(() => {
    const base = reportScope === 'PROJECT' ? projectReports : reports;
    const q = reportSearch.trim().toLowerCase();
    return base.filter((rep) => {
      if (reportTypeFilter !== 'ALL' && rep.reportType !== reportTypeFilter) return false;
      if (!q) return true;
      const haystack = `${rep.metadata.reportTitle} ${reportTypeLabel(rep.reportType)} ${
        rep.metadata.surveyLocation ?? ''
      } ${rep.metadata.clientOrOrganization ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [reportScope, projectReports, reports, reportTypeFilter, reportSearch]);

  const recentReports = useMemo(() => [...reports].slice(0, 5), [reports]);

  const exportHistoryEntries = useMemo(() => {
    const items: Array<{
      id: string;
      reportTitle: string;
      format: 'PDF' | 'CSV';
      filename: string;
      exportedAt: string;
    }> = [];
    reports.forEach((rep) => {
      rep.exportHistory.forEach((ev) => {
        items.push({
          id: ev.id,
          reportTitle: rep.metadata.reportTitle,
          format: ev.format,
          filename: ev.filename,
          exportedAt: ev.exportedAt,
        });
      });
    });
    return items.sort((a, b) => b.exportedAt.localeCompare(a.exportedAt)).slice(0, 10);
  }, [reports]);

  const activeTemplate = useMemo(
    () => REPORT_TEMPLATES.find((t) => t.reportType === reportType) ?? REPORT_TEMPLATES[0],
    [reportType]
  );

  const compatibleComputations = useMemo(
    () =>
      projectComputations.filter((c) => activeTemplate.acceptedTypes.includes(c.type)),
    [projectComputations, activeTemplate]
  );

  const activeReport = useMemo(
    () => reports.find((r) => r.id === activeReportId) ?? null,
    [reports, activeReportId]
  );

  const startNewReport = (templateType: ReportType = ReportType.TRAVERSE_ADJUSTMENT) => {
    const tmpl =
      REPORT_TEMPLATES.find((t) => t.reportType === templateType) ?? REPORT_TEMPLATES[0];
    const matching = projectComputations.filter((c) => tmpl.acceptedTypes.includes(c.type));
    const initialSelection =
      templateType === ReportType.COMBINED_SURVEY
        ? matching.slice(0, 5).map((c) => c.id)
        : matching.length > 0
        ? [matching[0].id]
        : [];
    const chosenComps = projectComputations.filter((c) => initialSelection.includes(c.id));

    setEditingReportId(null);
    setReportType(templateType);
    setSelectedCompIds(initialSelection);
    setMetadata({
      ...emptyMetadata(
        `${activeProject.name} — ${tmpl.title}`,
        chosenComps.length > 0 ? deriveDefaultUnits(chosenComps) : 'Metres (m) · Degrees / DMS'
      ),
      projectTitle: activeProject.name,
      surveyLocation: activeProject.location,
      surveyorOrStudentName: defaultSurveyorName,
      institutionOrCompany: defaultOrganization,
    });
    setFormError(null);
    setStatusNotice(null);
    setView('BUILDER');
  };

  const startEditMetadata = (rep: SavedSurveyReport) => {
    setEditingReportId(rep.id);
    setReportType(rep.reportType);
    setSelectedCompIds(rep.sourceComputationIds);
    setMetadata({ ...rep.metadata });
    setFormError(null);
    setStatusNotice(null);
    setView('BUILDER');
  };

  const handleToggleComputation = (compId: string) => {
    const isMulti =
      reportType === ReportType.COMBINED_SURVEY ||
      reportType === ReportType.BEARING_AND_DISTANCE;

    let nextIds: string[];
    if (isMulti) {
      nextIds = selectedCompIds.includes(compId)
        ? selectedCompIds.filter((id) => id !== compId)
        : [...selectedCompIds, compId];
    } else {
      nextIds = [compId];
    }
    setSelectedCompIds(nextIds);
    const chosen = projectComputations.filter((c) => nextIds.includes(c.id));
    if (chosen.length > 0) {
      setMetadata((prev) => ({
        ...prev,
        units: prev.units.trim() ? prev.units : deriveDefaultUnits(chosen),
      }));
    }
  };

  const handleTemplateSwitch = (nextType: ReportType) => {
    if (editingReportId) return;
    setReportType(nextType);
    const tmpl =
      REPORT_TEMPLATES.find((t) => t.reportType === nextType) ?? REPORT_TEMPLATES[0];
    const matching = projectComputations.filter((c) => tmpl.acceptedTypes.includes(c.type));
    const nextIds =
      nextType === ReportType.COMBINED_SURVEY
        ? matching.slice(0, 5).map((c) => c.id)
        : matching.length > 0
        ? [matching[0].id]
        : [];
    setSelectedCompIds(nextIds);
    setFormError(null);
  };

  const handleSubmitBuilder = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingReportId) {
        const updated = onUpdateReportMetadata(editingReportId, metadata);
        setActiveReportId(updated.id);
        setStatusNotice('Report metadata updated and document regenerated from original snapshots.');
        setFormError(null);
        setView('PREVIEW');
        return;
      }

      const chosenComps = projectComputations.filter((c) => selectedCompIds.includes(c.id));
      const saved = onCreateReport({
        reportType,
        metadata,
        computations: chosenComps,
      });
      setActiveReportId(saved.id);
      setStatusNotice('Survey report generated and saved locally.');
      setFormError(null);
      setView('PREVIEW');
    } catch (err) {
      if (err instanceof SurveyValidationError) {
        setFormError(err.message);
      } else {
        setFormError('Could not generate survey report. Check selected computations and title.');
      }
    }
  };

  const handleExportPdf = (rep: SavedSurveyReport) => {
    try {
      const bytes = generateSurveyReportPdfBytes(rep.generated);
      const filename = `${safeFileSlug(rep.metadata.reportTitle)}.pdf`;
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      triggerDownload(blob, filename);
      onRecordExport(rep.id, 'PDF', filename);
      setStatusNotice(`Exported PDF: ${filename}`);
    } catch {
      setStatusNotice('PDF export encountered an unexpected error.');
    }
  };

  const handleExportCompleteCsv = (rep: SavedSurveyReport) => {
    const csv = exportCompleteReportToCsv(rep.generated);
    const filename = `${safeFileSlug(rep.metadata.reportTitle)}-complete.csv`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, filename);
    onRecordExport(rep.id, 'CSV', filename);
    setStatusNotice(`Exported complete CSV: ${filename}`);
  };

  const handleExportSettingOutFlatCsv = (rep: SavedSurveyReport) => {
    const projectNamesById: Record<string, string> = {
      [activeProject.id]: activeProject.name,
    };
    for (const p of projects) {
      projectNamesById[p.id] = p.name;
    }
    const csv = exportSettingOutCsv(rep.generated, { projectNamesById });
    const filename = `${safeFileSlug(rep.metadata.reportTitle)}-setting-out.csv`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, filename);
    onRecordExport(rep.id, 'CSV', filename);
    setStatusNotice(`Exported Setting-Out CSV: ${filename}`);
  };

  const handleExportSingleTableCsv = (rep: SavedSurveyReport, table: ReportTable) => {
    const csv = exportReportTableToCsv(table);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, table.csvFilename);
    onRecordExport(rep.id, 'CSV', table.csvFilename);
    setStatusNotice(`Exported table CSV: ${table.csvFilename}`);
  };

  const handleSharePdf = async (rep: SavedSurveyReport) => {
    const bytes = generateSurveyReportPdfBytes(rep.generated);
    const filename = `${safeFileSlug(rep.metadata.reportTitle)}.pdf`;
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const file = new File([blob], filename, { type: 'application/pdf' });

    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: rep.metadata.reportTitle,
          text: `COORDOVA Survey Report — ${rep.metadata.reportTitle}`,
          files: [file],
        });
        onRecordExport(rep.id, 'PDF', filename);
        setStatusNotice(`Shared ${filename}`);
        return;
      } catch {
        // User cancelled or share unsupported in iframe -> fall back to download
      }
    }
    triggerDownload(blob, filename);
    onRecordExport(rep.id, 'PDF', filename);
    setStatusNotice(`Downloaded ${filename} (Web Share unavailable in embedded view).`);
  };

  const openPreview = (rep: SavedSurveyReport) => {
    setActiveReportId(rep.id);
    setStatusNotice(null);
    setView('PREVIEW');
  };

  // =========================================================================
  // VIEW 1: SURVEY REPORTS DASHBOARD
  // =========================================================================
  if (view === 'DASHBOARD') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#18987F]">
              Module 6 · Technical Documentation &amp; Export
            </div>
            <h1 className="text-2xl font-bold text-[#102B46] mt-0.5">Survey Reports</h1>
            <p className="text-sm text-slate-600 mt-1">
              Generate, preview, manage, and export multi-page PDF and CSV reports from saved
              computations in <span className="font-semibold text-[#102B46]">{activeProject.name}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => startNewReport()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B46] text-white text-sm font-semibold px-5 py-2.5 hover:bg-[#183B5E] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Report</span>
          </button>
        </div>

        {statusNotice && (
          <div className="rounded-xl bg-[#E9F8F5] border border-[#20B89A]/40 px-4 py-3 text-xs font-medium text-[#102B46] flex items-center justify-between gap-3">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-[#18987F] font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Report Templates */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#102B46]">Report Templates</h2>
            <span className="text-xs text-slate-500">
              {projectComputations.length} saved source computations in active project
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {REPORT_TEMPLATES.map((tmpl) => {
              const availableCount = projectComputations.filter((c) =>
                tmpl.acceptedTypes.includes(c.type)
              ).length;
              return (
                <button
                  key={tmpl.reportType}
                  type="button"
                  onClick={() => startNewReport(tmpl.reportType)}
                  className="text-left bg-white rounded-2xl border border-slate-200/90 p-4 hover:border-[#20B89A] hover:shadow-sm transition-all flex flex-col justify-between min-h-[144px]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#18987F]">Template</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {availableCount} source {availableCount === 1 ? 'record' : 'records'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-[#102B46]">{tmpl.title}</h3>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {tmpl.description}
                    </p>
                  </div>
                  <div className="mt-3 text-xs font-semibold text-[#102B46]">
                    Use template →
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Saved Reports (Active Project) + Recent / Export History */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#102B46]">
                  Saved Reports — {reportScope === 'PROJECT' ? activeProject.name : 'All Projects'}
                </h2>
                <p className="text-xs text-slate-500">
                  Snapshots preserve original computed results offline even if source records change
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-lg self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setReportScope('PROJECT')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    reportScope === 'PROJECT'
                      ? 'bg-white text-[#102B46] shadow-xs'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Active Project ({projectReports.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReportScope('ALL')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    reportScope === 'ALL'
                      ? 'bg-white text-[#102B46] shadow-xs'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  All ({reports.length})
                </button>
              </div>
            </div>

            {reports.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Search reports by title, type, or location..."
                    aria-label="Search saved reports"
                    className="w-full min-h-[40px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                  />
                  {reportSearch && (
                    <button
                      type="button"
                      onClick={() => setReportSearch('')}
                      aria-label="Clear report search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#102B46]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <select
                  aria-label="Filter reports by type"
                  value={reportTypeFilter}
                  onChange={(e) =>
                    setReportTypeFilter(e.target.value as ReportType | 'ALL')
                  }
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                >
                  <option value="ALL">All Report Types</option>
                  {REPORT_TEMPLATES.map((t) => (
                    <option key={t.reportType} value={t.reportType}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(reportScope === 'PROJECT' ? projectReports : reports).length === 0 ? (
              <div className="rounded-xl bg-[#F3F5F7] border border-slate-200/70 p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-[#102B46]">
                  No reports generated for this project yet.
                </p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  {projectComputations.length === 0
                    ? 'Save at least one calculation from Modules 1–5, 9, 10, 11, 12, or 13 first, then create a report.'
                    : 'Select a template above or click Create New Report to compile saved computations.'}
                </p>
                {projectComputations.length === 0 ? (
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenModule('coordinate')}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
                    >
                      Open Coordinate Calc
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('adjustment')}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
                    >
                      Open Traverse Adjustment
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('horizontal-curve')}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
                    >
                      Open Horizontal Curve
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('levelling')}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
                    >
                      Open Levelling
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('setting-out')}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
                    >
                      Open Setting-Out
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startNewReport()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
                  >
                    Create First Report
                  </button>
                )}
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-[#102B46]">
                  No reports match your search or type filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReportSearch('');
                    setReportTypeFilter('ALL');
                  }}
                  className="text-xs font-semibold text-[#18987F] hover:underline"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#18987F]">
                        {reportTypeLabel(rep.reportType)}
                      </div>
                      <button
                        type="button"
                        onClick={() => openPreview(rep)}
                        className="mt-0.5 text-left text-sm font-bold text-[#102B46] hover:text-[#18987F] truncate block max-w-full"
                      >
                        {rep.metadata.reportTitle}
                      </button>
                      <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                        {rep.sourceSnapshots.length} source{' '}
                        {rep.sourceSnapshots.length === 1 ? 'record' : 'records'} · Prepared{' '}
                        {rep.metadata.reportPreparationDate} · {rep.exportHistory.length} exports
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openPreview(rep)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E] whitespace-nowrap"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportPdf(rep)}
                        className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSharePdf(rep)}
                        aria-label={`Share PDF ${rep.metadata.reportTitle}`}
                        className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportCompleteCsv(rep)}
                        aria-label={`Export CSV ${rep.metadata.reportTitle}`}
                        className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Rename ${rep.metadata.reportTitle}`}
                        onClick={() => {
                          setRenameTarget(rep);
                          setRenameDraft(rep.metadata.reportTitle);
                        }}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#102B46]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Duplicate ${rep.metadata.reportTitle}`}
                        onClick={() => {
                          try {
                            const dup = onDuplicateReport(rep.id);
                            setStatusNotice(`Duplicated report as "${dup.metadata.reportTitle}".`);
                          } catch (err) {
                            setStatusNotice(
                              err instanceof SurveyValidationError
                                ? err.message
                                : 'Could not duplicate survey report.'
                            );
                          }
                        }}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#102B46]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${rep.metadata.reportTitle}`}
                        onClick={() => setDeleteTarget(rep)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right Column: Recent Reports & Export History */}
          <div className="lg:col-span-4 space-y-5">
            <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#102B46]">Recent Reports (All Projects)</h2>
              {recentReports.length === 0 ? (
                <p className="text-xs text-slate-500">No saved reports across projects yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentReports.map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => openPreview(rep)}
                      className="w-full py-2.5 text-left hover:text-[#18987F] transition-colors"
                    >
                      <div className="text-xs font-bold text-[#102B46] truncate">
                        {rep.metadata.reportTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {reportTypeLabel(rep.reportType)} · {rep.updatedAt.slice(0, 10)}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#102B46]">Export History</h2>
              {exportHistoryEntries.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Export a report to PDF or CSV to record export history locally.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {exportHistoryEntries.map((ev) => (
                    <div key={ev.id} className="py-2">
                      <div className="font-semibold text-[#102B46] truncate">
                        {ev.format} · {ev.filename}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {ev.reportTitle} · {ev.exportedAt.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                Formats supported: Genuine multi-page PDF &amp; structured CSV. Multi-sheet XLSX
                workbook export is noted as a planned future enhancement.
              </div>
            </section>
          </div>
        </div>

        {/* Rename Modal */}
        {renameTarget && (
          <div
            className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setRenameTarget(null)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-bold text-[#102B46]">Rename Report</h3>
              <div>
                <label htmlFor="rename-input" className="block text-xs font-semibold text-[#102B46] mb-1">
                  New Report Title *
                </label>
                <input
                  id="rename-input"
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      onRenameReport(renameTarget.id, renameDraft);
                      setRenameTarget(null);
                      setStatusNotice('Report renamed and regenerated.');
                    } catch (err) {
                      if (err instanceof SurveyValidationError) {
                        setStatusNotice(err.message);
                      }
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold"
                >
                  Save Name
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteTarget && (
          <div
            className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setDeleteTarget(null)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-bold text-[#102B46]">Delete Saved Report?</h3>
              <p className="text-sm text-slate-600">
                Permanently remove <span className="font-semibold text-[#102B46]">{deleteTarget.metadata.reportTitle}</span>?
                Original source computations in your project remain intact.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = onDeleteReport(deleteTarget.id);
                    setDeleteTarget(null);
                    setStatusNotice(
                      ok === false
                        ? 'Could not delete report from local storage.'
                        : 'Report deleted from local storage.'
                    );
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                >
                  Delete Report
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: REPORT CREATION / METADATA EDITOR BUILDER
  // =========================================================================
  if (view === 'BUILDER') {
    const isMultiSelect =
      reportType === ReportType.COMBINED_SURVEY ||
      reportType === ReportType.BEARING_AND_DISTANCE;

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => setView(editingReportId && activeReport ? 'PREVIEW' : 'DASHBOARD')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18987F] hover:text-[#102B46] mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{editingReportId ? 'Back to Preview' : 'Back to Reports'}</span>
            </button>
            <h1 className="text-2xl font-bold text-[#102B46]">
              {editingReportId ? 'Edit Report Metadata & Regenerate' : 'Create Survey Report'}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Optional metadata is never auto-invented; leave fields blank if not recorded.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmitBuilder} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Report Type & Source Computations */}
          <div className="lg:col-span-5 space-y-5">
            <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#102B46]">1. Report Type</h2>
              <div className="space-y-2">
                {REPORT_TEMPLATES.map((tmpl) => {
                  const selected = reportType === tmpl.reportType;
                  return (
                    <button
                      key={tmpl.reportType}
                      type="button"
                      disabled={Boolean(editingReportId)}
                      onClick={() => handleTemplateSwitch(tmpl.reportType)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors ${
                        selected
                          ? 'border-[#20B89A] bg-[#E9F8F5]/60'
                          : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300'
                      } ${editingReportId ? 'opacity-70 cursor-not-allowed' : ''}`}
                    >
                      <div className="text-xs font-bold text-[#102B46]">{tmpl.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{tmpl.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#102B46]">
                  2. Source Computations ({activeProject.name})
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {selectedCompIds.length} selected
                </span>
              </div>

              {editingReportId ? (
                <div className="rounded-xl bg-[#F3F5F7] p-3 text-xs text-slate-600">
                  Source computation snapshots are locked when editing metadata to preserve audit
                  integrity ({selectedCompIds.length} linked snapshots).
                </div>
              ) : compatibleComputations.length === 0 ? (
                <div className="rounded-xl bg-[#F3F5F7] border border-slate-200/70 p-4 text-center space-y-2.5">
                  <p className="text-xs font-semibold text-[#102B46]">
                    No compatible saved computations found for {activeTemplate.title}.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Run a calculation in Modules 1–5, 9, 10, 11, 12, or 13 and save it to {activeProject.name}.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenModule('coordinate')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Coordinate
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('traverse')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Traverse
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('adjustment')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Adjustment
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('transformation')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Transform
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('area')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Area
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('horizontal-curve')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Horizontal Curve
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('levelling')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Levelling
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('setting-out')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46]"
                    >
                      Setting-Out
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {compatibleComputations.map((comp) => {
                    const checked = selectedCompIds.includes(comp.id);
                    return (
                      <button
                        key={comp.id}
                        type="button"
                        onClick={() => handleToggleComputation(comp.id)}
                        className={`w-full text-left rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                          checked
                            ? 'border-[#102B46] bg-[#102B46]/5'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-[#102B46] border-[#102B46] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#18987F]">
                            {comp.type}
                          </div>
                          <div className="text-xs font-bold text-[#102B46] truncate">
                            {computationDisplayTitle(comp)}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {comp.createdAt.slice(0, 16).replace('T', ' ')}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  <p className="text-[11px] text-slate-500">
                    {isMultiSelect
                      ? 'Select one or more computations from this project.'
                      : 'Select one source computation (or switch to Combined Report for multiple).'}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Right: Project Information Form */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[#102B46]">3. Project Information</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="rep-title" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Report Title *
                </label>
                <input
                  id="rep-title"
                  type="text"
                  value={metadata.reportTitle}
                  onChange={(e) => setMetadata({ ...metadata, reportTitle: e.target.value })}
                  placeholder="e.g. Boundary Traverse Adjustment Report"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-proj-title" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Project Title (optional)
                </label>
                <input
                  id="rep-proj-title"
                  type="text"
                  value={metadata.projectTitle ?? ''}
                  onChange={(e) => setMetadata({ ...metadata, projectTitle: e.target.value })}
                  placeholder="e.g. Parcel 14 Cadastral Survey"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-ref" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Project Reference Number (optional)
                </label>
                <input
                  id="rep-ref"
                  type="text"
                  value={metadata.projectReferenceNumber ?? ''}
                  onChange={(e) =>
                    setMetadata({ ...metadata, projectReferenceNumber: e.target.value })
                  }
                  placeholder="e.g. SRV-2026-014"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-client" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Client / Organization (optional)
                </label>
                <input
                  id="rep-client"
                  type="text"
                  value={metadata.clientOrOrganization ?? ''}
                  onChange={(e) =>
                    setMetadata({ ...metadata, clientOrOrganization: e.target.value })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-surveyor" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Surveyor / Student Name (optional)
                </label>
                <input
                  id="rep-surveyor"
                  type="text"
                  value={metadata.surveyorOrStudentName ?? ''}
                  onChange={(e) =>
                    setMetadata({ ...metadata, surveyorOrStudentName: e.target.value })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-inst" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Institution / Company (optional)
                </label>
                <input
                  id="rep-inst"
                  type="text"
                  value={metadata.institutionOrCompany ?? ''}
                  onChange={(e) =>
                    setMetadata({ ...metadata, institutionOrCompany: e.target.value })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-loc" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Survey Location (optional)
                </label>
                <input
                  id="rep-loc"
                  type="text"
                  value={metadata.surveyLocation ?? ''}
                  onChange={(e) => setMetadata({ ...metadata, surveyLocation: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-state" className="block text-xs font-semibold text-[#102B46] mb-1">
                  State &amp; Country (optional)
                </label>
                <input
                  id="rep-state"
                  type="text"
                  value={metadata.stateAndCountry ?? ''}
                  onChange={(e) => setMetadata({ ...metadata, stateAndCountry: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-sdate" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Survey Date (optional)
                </label>
                <input
                  id="rep-sdate"
                  type="date"
                  value={metadata.surveyDate ?? ''}
                  onChange={(e) => setMetadata({ ...metadata, surveyDate: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-pdate" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Report Preparation Date
                </label>
                <input
                  id="rep-pdate"
                  type="date"
                  value={metadata.reportPreparationDate}
                  onChange={(e) =>
                    setMetadata({ ...metadata, reportPreparationDate: e.target.value })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-crs" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Coordinate Reference System (optional)
                </label>
                <input
                  id="rep-crs"
                  type="text"
                  value={metadata.coordinateReferenceSystem ?? ''}
                  onChange={(e) =>
                    setMetadata({ ...metadata, coordinateReferenceSystem: e.target.value })
                  }
                  placeholder="Leave blank if unknown"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div>
                <label htmlFor="rep-units" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Units
                </label>
                <input
                  id="rep-units"
                  type="text"
                  value={metadata.units}
                  onChange={(e) => setMetadata({ ...metadata, units: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="rep-remarks" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Remarks / Field Observations (optional)
                </label>
                <textarea
                  id="rep-remarks"
                  rows={3}
                  value={metadata.remarks ?? ''}
                  onChange={(e) => setMetadata({ ...metadata, remarks: e.target.value })}
                  placeholder="Enter factual field notes, instrument used, or weather remarks..."
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46]"
                />
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 flex items-start gap-2.5 text-sm text-rose-800"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setView(editingReportId && activeReport ? 'PREVIEW' : 'DASHBOARD')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#252B33]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#102B46] text-white text-sm font-semibold hover:bg-[#183B5E]"
              >
                <FolderPlus className="w-4 h-4" />
                <span>{editingReportId ? 'Save Metadata & Regenerate' : 'Generate & Save Report'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: TECHNICAL DOCUMENT PREVIEW & EXPORT
  // =========================================================================
  if (!activeReport) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-[#102B46]">Report not found.</p>
        <button
          type="button"
          onClick={() => setView('DASHBOARD')}
          className="px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold"
        >
          Return to Reports Dashboard
        </button>
      </div>
    );
  }

  const g = activeReport.generated;

  return (
    <div className="space-y-5">
      {/* Action Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setView('DASHBOARD')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-[#102B46] hover:border-[#20B89A]"
            aria-label="Back to reports dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#18987F]">
              {reportTypeLabel(activeReport.reportType)}
            </div>
            <h1 className="text-base sm:text-lg font-bold text-[#102B46] truncate">
              {g.reportTitle}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => startEditMetadata(activeReport)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Metadata</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const dup = onDuplicateReport(activeReport.id);
              setActiveReportId(dup.id);
              setStatusNotice(`Created duplicate report "${dup.metadata.reportTitle}".`);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>
          {activeReport.reportType === ReportType.SETTING_OUT && (
            <button
              type="button"
              onClick={() => handleExportSettingOutFlatCsv(activeReport)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#20B89A]/50 bg-[#E9F8F5] px-3 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#18987F]" />
              <span>Setting-Out CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleExportCompleteCsv(activeReport)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleSharePdf(activeReport)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportPdf(activeReport)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#102B46] text-white px-4 py-2 text-xs font-semibold hover:bg-[#183B5E] whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="rounded-xl bg-[#E9F8F5] border border-[#20B89A]/40 px-4 py-2.5 text-xs font-medium text-[#102B46]">
          {statusNotice}
        </div>
      )}

      {/* Technical Report Document Canvas */}
      <article className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Section A: Cover Page Band */}
        <header className="bg-[#102B46] text-white p-6 sm:p-8 border-b-4 border-[#20B89A]">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold tracking-wider text-[#20B89A]">
                COORDOVA · Precision in Every Coordinate.
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-white">{g.reportTitle}</h2>
              <p className="mt-1 text-sm text-slate-200">{reportTypeLabel(g.reportType)}</p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-300 sm:text-right space-y-1">
              <div>Report ID: {activeReport.id}</div>
              <div>Prepared: {g.metadata.reportPreparationDate}</div>
              <div>Sources: {g.sourceTraceability.length} linked records</div>
            </div>
          </div>
        </header>

        <div className="p-6 sm:p-8 space-y-8 text-[#252B33]">
          {/* Section B: Project Information */}
          <section className="space-y-3">
            <h3 className="text-base font-bold text-[#102B46] pb-1.5 border-b border-[#20B89A]">
              B. Project Information
            </h3>
            <p className="text-xs text-slate-500">
              User-entered project metadata is strictly separated from computed survey results; optional
              fields left blank are labeled &ldquo;Not specified&rdquo;.
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#102B46] text-white">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold w-1/3">Field</th>
                    <th className="px-3.5 py-2.5 font-semibold">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {g.metadataRows.map((row, rIdx) => (
                    <tr key={row.field} className={rIdx % 2 === 1 ? 'bg-[#F3F5F7]' : 'bg-white'}>
                      <td className="px-3.5 py-2 font-semibold text-[#102B46]">{row.field}</td>
                      <td className={`px-3.5 py-2 ${row.supplied ? 'text-[#252B33]' : 'text-slate-400 italic'}`}>
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section C: Methodology */}
          <section className="space-y-3">
            <h3 className="text-base font-bold text-[#102B46] pb-1.5 border-b border-[#20B89A]">
              C. Computation Methodology
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {g.methodologyItems.map((item) => (
                <div key={item.title} className="rounded-xl bg-[#F3F5F7] border border-slate-200/80 p-4">
                  <div className="text-xs font-bold text-[#102B46]">{item.title}</div>
                  <p className="mt-1 text-xs text-[#252B33] leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Section D: Original Survey Observations */}
          {g.observationTables.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-base font-bold text-[#102B46] pb-1.5 border-b border-[#20B89A]">
                D. Original Survey Observations
              </h3>
              {g.observationTables.map((tbl) => (
                <ReportDataTable
                  key={tbl.id}
                  table={tbl}
                  onExportCsv={() => handleExportSingleTableCsv(activeReport, tbl)}
                />
              ))}
            </section>
          )}

          {/* Section E: Computation Results */}
          {g.resultTables.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-base font-bold text-[#102B46] pb-1.5 border-b border-[#20B89A]">
                E. Computation Results (Unadjusted / Direct)
              </h3>
              {g.resultTables.map((tbl) => (
                <ReportDataTable
                  key={tbl.id}
                  table={tbl}
                  onExportCsv={() => handleExportSingleTableCsv(activeReport, tbl)}
                />
              ))}
            </section>
          )}

          {/* Section F: Adjustment / Checks Results */}
          {(g.adjustmentSummaryMetrics.length > 0 || g.adjustmentTables.length > 0) && (
            <section className="space-y-4">
              <h3 className="text-base font-bold text-[#102B46] pb-1.5 border-b border-[#20B89A]">
                {(() => {
                  const hasLevelling = g.diagrams.some((d) => Boolean(d.levellingResult));
                  const hasSettingOut = g.diagrams.some((d) => Boolean(d.settingOutDiagram));
                  if (g.reportType === ReportType.LEVELLING) {
                    return 'F. Levelling Checks & Adjustment';
                  }
                  if (g.reportType === ReportType.SETTING_OUT) {
                    return 'F. Field Stakeout Guidance';
                  }
                  if (hasLevelling && hasSettingOut) {
                    return 'F. Adjustment, Closure & Field Guidance';
                  }
                  if (hasLevelling) {
                    return 'F. Adjustment & Closure Results';
                  }
                  if (hasSettingOut) {
                    return 'F. Adjustment & Field Stakeout Guidance';
                  }
                  return 'F. Traverse Adjustment Results';
                })()}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {g.adjustmentSummaryMetrics.map((m) => (
                  <div key={m.label} className="rounded-xl bg-[#F3F5F7] border border-slate-200/80 p-3">
                    <div className="text-[11px] text-slate-500">{m.label}</div>
                    <div className="mt-0.5 text-xs font-bold font-mono tabular-nums text-[#102B46]">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>
              {g.adjustmentTables.map((tbl) => (
                <ReportDataTable
                  key={tbl.id}
                  table={tbl}
                  onExportCsv={() => handleExportSingleTableCsv(activeReport, tbl)}
                />
              ))}
            </section>
          )}

          {/* Section G: Survey / Curve Geometry / Levelling Profile / Setting-Out Diagram */}
          {g.diagrams.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-base font-bold text-[#102B46] pb-1.5 border-b border-[#20B89A]">
                {(() => {
                  const hasCurve = g.diagrams.some((d) => Boolean(d.horizontalCurveGeometry));
                  const hasLevelling = g.diagrams.some((d) => Boolean(d.levellingResult));
                  const hasSettingOut = g.diagrams.some((d) => Boolean(d.settingOutDiagram));
                  if (g.reportType === ReportType.HORIZONTAL_CURVE) {
                    return 'G. Horizontal Curve Geometry Diagram';
                  }
                  if (g.reportType === ReportType.LEVELLING) {
                    return 'G. Longitudinal Levelling Profile';
                  }
                  if (g.reportType === ReportType.SETTING_OUT) {
                    return 'G. Setting-Out Schematic Diagram';
                  }
                  if (hasSettingOut) {
                    return 'G. Survey & Setting-Out Diagrams';
                  }
                  if (hasCurve && hasLevelling) {
                    return 'G. Survey, Curve & Levelling Profile Diagrams';
                  }
                  if (hasCurve) {
                    return 'G. Survey & Curve Geometry Diagrams';
                  }
                  if (hasLevelling) {
                    return 'G. Survey & Levelling Profile Diagrams';
                  }
                  return 'G. Traverse Diagram';
                })()}
              </h3>
              <div className="space-y-4">
                {g.diagrams.map((diag, idx) => (
                  <ReportDiagramSvg key={`${diag.title}-${idx}`} diagram={diag} />
                ))}
              </div>
            </section>
          )}

          {/* Section H: Conclusion & Remarks */}
          <section className="space-y-3">
            <h3 className="text-base font-bold text-[#102B46] pb-1.5 border-b border-[#20B89A]">
              H. Conclusion and Remarks
            </h3>
            <div className="rounded-xl bg-[#F3F5F7] border border-slate-200/80 p-4 space-y-2">
              <div className="text-xs font-bold text-[#102B46]">Factual Computation Summary</div>
              <ul className="space-y-1.5 text-xs text-[#252B33]">
                {g.factualSummaryPoints.map((pt, i) => (
                  <li key={i} className="leading-relaxed">
                    • {pt}
                  </li>
                ))}
              </ul>
            </div>

            {g.warnings.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-1.5">
                <div className="text-xs font-bold text-amber-900">Data Integrity Notices</div>
                <ul className="space-y-1 text-xs text-amber-800">
                  {g.warnings.map((w, i) => (
                    <li key={i}>! {w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="text-xs font-bold text-[#102B46]">User Remarks &amp; Observations</div>
              <p className="mt-1 text-xs text-[#252B33] whitespace-pre-line">
                {g.metadata.remarks && g.metadata.remarks.trim().length > 0
                  ? g.metadata.remarks
                  : 'No user remarks entered.'}
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
              <span>COORDOVA · Precision in Every Coordinate.</span>
              <span>
                Traceability: {g.sourceTraceability.map((s) => s.computationId).join(', ')}
              </span>
            </div>
          </section>
        </div>
      </article>
    </div>
  );
};

const ReportDataTable: React.FC<{
  table: ReportTable;
  onExportCsv: () => void;
}> = ({ table, onExportCsv }) => (
  <div className="space-y-2">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="text-xs font-bold text-[#102B46]">
        {table.caption}
        {table.landscapeRecommended && (
          <span className="ml-2 font-normal text-slate-500">(PDF Landscape Page)</span>
        )}
      </div>
      <button
        type="button"
        onClick={onExportCsv}
        className="self-start sm:self-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
      >
        <Download className="w-3 h-3" />
        <span>CSV</span>
      </button>
    </div>
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full text-xs text-left">
        <thead className="bg-[#102B46] text-white">
          <tr>
            {table.columns.map((col) => (
              <th key={col} className="px-3 py-2 font-semibold whitespace-nowrap">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
          {table.rows.map((row, rIdx) => (
            <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-[#F3F5F7]' : 'bg-white'}>
              {row.map((cell, cIdx) => (
                <td
                  key={cIdx}
                  className={`px-3 py-2 whitespace-nowrap ${
                    cIdx === 0 ? 'font-sans font-semibold text-[#102B46]' : 'text-[#252B33]'
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);
