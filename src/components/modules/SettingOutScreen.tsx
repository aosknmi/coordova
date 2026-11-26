import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  Check,
  Compass,
  Copy,
  CopyPlus,
  Crosshair,
  Download,
  Eraser,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Navigation,
  RotateCcw,
  Save,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  AngleFormat,
  GeneratedSurveyReport,
  ReportMetadata,
  ReportType,
  SavedComputation,
  SavedSurveyReport,
  SettingOutOrientationMode,
  SettingOutTurnDirection,
  SurveyProject,
  exportSettingOutCsv,
  formatDms,
  formatFixedClean,
  formatSettingOutResult,
  generateSurveyReport,
  generateSurveyReportPdfBytes,
  reportTypeLabel,
} from '../../domain/surveying/index.ts';
import {
  CoordovaPreferences,
  DEFAULT_PREFERENCES,
} from '../../data/preferencesStorage.ts';
import {
  SavedSettingOutRecord,
  SettingOutPersistenceParams,
  SettingOutWriteResult,
} from '../../data/projectStorage.ts';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { ReportDiagramSvg } from '../visualizations/ReportDiagramSvg.tsx';
import { SettingOutDiagramSvg } from '../visualizations/SettingOutDiagramSvg.tsx';
import {
  SettingOutDraft,
  SettingOutModeFilter,
  SettingOutSortOption,
  SettingOutUiMode,
  createClearedSettingOutDraft,
  createDraftFromSettingOutRecord,
  createSampleSettingOutDraft,
  evaluateSettingOutDraft,
  filterAndSortSettingOutRecords,
  getSettingOutDraftFingerprint,
  switchSettingOutOrientationAngleFormat,
  switchSettingOutPolarAngleFormat,
  switchSettingOutUiMode,
} from './settingOutState.ts';

interface SettingOutScreenProps {
  preferences?: CoordovaPreferences;
  initialMode?: SettingOutUiMode;
  projects?: SurveyProject[];
  activeProjectId?: string;
  savedComputations?: SavedComputation[];
  initialLoad?: { token: number; record: SavedSettingOutRecord } | null;
  defaultSurveyorName?: string;
  defaultOrganization?: string;
  onSaveSettingOut?: (
    params: SettingOutPersistenceParams
  ) => SettingOutWriteResult;
  onUpdateSettingOut?: (
    recordId: string,
    params: SettingOutPersistenceParams
  ) => SettingOutWriteResult;
  onDuplicateSettingOut?: (
    recordId: string
  ) => SettingOutWriteResult;
  onDeleteSavedSettingOut?: (
    recordId: string
  ) => { ok: boolean; error?: string } | void;
  onSaveGeneratedReport?: (params: {
    reportType: ReportType;
    metadata: ReportMetadata;
    computations: SavedComputation[];
  }) => SavedSurveyReport;
  onOpenReport?: (reportId: string) => void;
  onRecordExport?: (reportId: string, format: 'PDF' | 'CSV', filename: string) => void;
  onBack?: () => void;
}

const MODE_OPTIONS: {
  id: SettingOutUiMode;
  label: string;
  helper: string;
}[] = [
  {
    id: 'COORDINATE',
    label: 'Coordinate Stakeout',
    helper: 'Station + Target → Bearing & Distance',
  },
  {
    id: 'POLAR',
    label: 'Polar Stakeout',
    helper: 'Station + Bearing + Distance → Target E/N',
  },
  {
    id: 'ORIENTATION',
    label: 'Orientation & Backsight',
    helper: 'Backsight / Reference → Instrument Turn Angle',
  },
];

function formatTurnHeadline(
  shortestTurnFormatted: string | null,
  shortestTurnDms: string | null,
  direction: SettingOutTurnDirection
): string {
  if (!shortestTurnFormatted || !shortestTurnDms) return '—';
  switch (direction) {
    case SettingOutTurnDirection.ZERO:
      return `0.0000° (Aligned)`;
    case SettingOutTurnDirection.STRAIGHT_BACK:
      return `180° Reverse (${shortestTurnDms})`;
    case SettingOutTurnDirection.CLOCKWISE:
      return `Right (CW) ${shortestTurnDms}`;
    case SettingOutTurnDirection.COUNTERCLOCKWISE:
      return `Left (CCW) ${shortestTurnDms}`;
  }
}

interface ActiveSavedBinding {
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  snapshotFingerprint: string;
}

type PendingDiscardAction =
  | { kind: 'LOAD_RECORD'; record: SavedSettingOutRecord }
  | { kind: 'DUPLICATE_STAGED'; record: SavedSettingOutRecord }
  | { kind: 'CLEAR' }
  | { kind: 'SAMPLE' };

function formatTimestampDisplay(iso?: string): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

function uiModeBadgeLabel(mode: SettingOutUiMode): string {
  switch (mode) {
    case 'COORDINATE':
      return 'Coordinate';
    case 'POLAR':
      return 'Polar';
    case 'ORIENTATION':
      return 'Orientation';
  }
}

type PendingUnsavedReportAction = 'PREVIEW' | 'PDF' | 'SHARE_PDF' | 'CSV';

interface SettingOutReportPreviewState {
  report: GeneratedSurveyReport;
  metadata: ReportMetadata;
  sourceComp: SavedSettingOutRecord;
  isUnsavedDraft: boolean;
  savedReportId?: string;
}

function safeFileSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'coordova-setting-out'
  );
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SettingOutScreen: React.FC<SettingOutScreenProps> = ({
  preferences = DEFAULT_PREFERENCES,
  initialMode = 'COORDINATE',
  projects = [],
  activeProjectId,
  savedComputations = [],
  initialLoad = null,
  defaultSurveyorName = '',
  defaultOrganization = '',
  onSaveSettingOut,
  onUpdateSettingOut,
  onDuplicateSettingOut,
  onDeleteSavedSettingOut,
  onSaveGeneratedReport,
  onOpenReport,
  onRecordExport,
  onBack,
}) => {
  const coordPrec = preferences.coordinatePrecision;
  const distPrec = preferences.distancePrecision;

  const fallbackProjectId =
    activeProjectId || projects[0]?.id || 'default-field-survey';

  const [draft, setDraft] = useState<SettingOutDraft>(() =>
    createSampleSettingOutDraft(initialMode, preferences.defaultAngleFormat)
  );
  const [submittedStrict, setSubmittedStrict] = useState(false);

  const [activeRecord, setActiveRecord] = useState<ActiveSavedBinding | null>(null);
  const [saveName, setSaveName] = useState('Primary Foundation Stakeout');
  const [saveProjectId, setSaveProjectId] = useState(fallbackProjectId);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<SettingOutModeFilter>('ALL');
  const [sortBy, setSortBy] = useState<SettingOutSortOption>('UPDATED_DESC');
  const [listScopeProjectId, setListScopeProjectId] = useState<string>('ACTIVE');

  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(
    null
  );
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscardAction | null>(
    null
  );
  const [pendingUnsavedReportAction, setPendingUnsavedReportAction] =
    useState<PendingUnsavedReportAction | null>(null);
  const [reportPreviewState, setReportPreviewState] =
    useState<SettingOutReportPreviewState | null>(null);

  const hasUserEditedRef = useRef(false);
  const lastDefaultFormatRef = useRef<AngleFormat>(preferences.defaultAngleFormat);
  const lastAppliedLoadTokenRef = useRef<number | null>(null);

  useEffect(() => {
    if (!activeRecord && activeProjectId) {
      setSaveProjectId(activeProjectId);
    }
  }, [activeProjectId, activeRecord]);

  const applySavedRecord = (record: SavedSettingOutRecord, noticeText?: string) => {
    const hydrated = createDraftFromSettingOutRecord(
      record,
      preferences.defaultAngleFormat
    );
    hasUserEditedRef.current = true;
    setDraft(hydrated);
    setSubmittedStrict(true);
    const title =
      record.title?.trim() ||
      `${record.result.station.stationId} → ${record.result.target.pointId}`;
    setSaveName(title);
    setSaveProjectId(record.projectId);
    setActiveRecord({
      id: record.id,
      projectId: record.projectId,
      title,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt || record.createdAt,
      snapshotFingerprint: getSettingOutDraftFingerprint(hydrated),
    });
    setSaveError(null);
    setSaveNotice(
      noticeText ?? `Loaded "${title}" and recalculated results via Phase 1 engine.`
    );
  };

  useEffect(() => {
    if (!initialLoad) return;
    if (lastAppliedLoadTokenRef.current === initialLoad.token) return;
    lastAppliedLoadTokenRef.current = initialLoad.token;
    applySavedRecord(initialLoad.record);
  }, [initialLoad]);

  useEffect(() => {
    if (
      !hasUserEditedRef.current &&
      lastDefaultFormatRef.current !== preferences.defaultAngleFormat
    ) {
      lastDefaultFormatRef.current = preferences.defaultAngleFormat;
      setDraft((prev) => {
        const withPolar = switchSettingOutPolarAngleFormat(
          prev,
          preferences.defaultAngleFormat
        );
        return switchSettingOutOrientationAngleFormat(
          withPolar,
          preferences.defaultAngleFormat
        );
      });
    }
  }, [preferences.defaultAngleFormat]);

  const draftFingerprint = useMemo(
    () => getSettingOutDraftFingerprint(draft),
    [draft]
  );

  const hasUnsavedChanges = useMemo(() => {
    if (activeRecord) {
      return (
        draftFingerprint !== activeRecord.snapshotFingerprint ||
        saveName.trim() !== activeRecord.title.trim() ||
        saveProjectId !== activeRecord.projectId
      );
    }
    return hasUserEditedRef.current;
  }, [activeRecord, draftFingerprint, saveName, saveProjectId]);

  const resolveProjectId = (): string => {
    if (projects.length === 0) return saveProjectId || fallbackProjectId;
    if (projects.some((p) => p.id === saveProjectId)) return saveProjectId;
    if (activeProjectId && projects.some((p) => p.id === activeProjectId)) {
      return activeProjectId;
    }
    return projects[0].id;
  };

  const resolveProjectName = (pid: string): string =>
    projects.find((p) => p.id === pid)?.name || 'Active Survey Project';

  const updateDraft = (updater: (prev: SettingOutDraft) => SettingOutDraft) => {
    hasUserEditedRef.current = true;
    setSubmittedStrict(false);
    setSaveError(null);
    setSaveNotice(null);
    setDraft(updater);
  };

  const handleModeChange = (nextMode: SettingOutUiMode) => {
    hasUserEditedRef.current = true;
    setSubmittedStrict(false);
    setSaveError(null);
    setSaveNotice(null);
    setDraft((prev) => switchSettingOutUiMode(prev, nextMode));
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    hasUserEditedRef.current = true;
    setSubmittedStrict(true);
  };

  const executeClear = () => {
    hasUserEditedRef.current = false;
    setSubmittedStrict(false);
    setActiveRecord(null);
    setSaveError(null);
    setSaveNotice(null);
    setSaveName('');
    setDraft((prev) =>
      createClearedSettingOutDraft(prev.uiMode, preferences.defaultAngleFormat)
    );
  };

  const executeLoadSample = () => {
    hasUserEditedRef.current = false;
    lastDefaultFormatRef.current = preferences.defaultAngleFormat;
    setSubmittedStrict(false);
    setActiveRecord(null);
    setSaveError(null);
    setSaveNotice(null);
    setDraft((prev) =>
      createSampleSettingOutDraft(prev.uiMode, preferences.defaultAngleFormat)
    );
  };

  const executeStageDuplicate = (record: SavedSettingOutRecord) => {
    const hydrated = createDraftFromSettingOutRecord(
      record,
      preferences.defaultAngleFormat
    );
    const sourceTitle =
      record.title?.trim() ||
      `${record.result.station.stationId} → ${record.result.target.pointId}`;
    hasUserEditedRef.current = true;
    setDraft(hydrated);
    setSubmittedStrict(true);
    setActiveRecord(null);
    setSaveName(`Copy of ${sourceTitle}`);
    setSaveProjectId(record.projectId);
    setSaveError(null);
    setSaveNotice(
      `Prepared editable copy of "${sourceTitle}". Adjust any fields and click Save to Project.`
    );
  };

  const runWithUnsavedGuard = (action: PendingDiscardAction) => {
    if (hasUnsavedChanges) {
      setPendingDiscard(action);
      return;
    }
    if (action.kind === 'CLEAR') executeClear();
    else if (action.kind === 'SAMPLE') executeLoadSample();
    else if (action.kind === 'LOAD_RECORD') applySavedRecord(action.record);
    else if (action.kind === 'DUPLICATE_STAGED') executeStageDuplicate(action.record);
  };

  const handleConfirmDiscard = () => {
    if (!pendingDiscard) return;
    const action = pendingDiscard;
    setPendingDiscard(null);
    if (action.kind === 'CLEAR') executeClear();
    else if (action.kind === 'SAMPLE') executeLoadSample();
    else if (action.kind === 'LOAD_RECORD') applySavedRecord(action.record);
    else if (action.kind === 'DUPLICATE_STAGED') executeStageDuplicate(action.record);
  };

  const handleClear = () => {
    if (activeRecord && hasUnsavedChanges) {
      runWithUnsavedGuard({ kind: 'CLEAR' });
      return;
    }
    executeClear();
  };

  const handleLoadSample = () => {
    if (activeRecord && hasUnsavedChanges) {
      runWithUnsavedGuard({ kind: 'SAMPLE' });
      return;
    }
    executeLoadSample();
  };

  const evaluation = useMemo(
    () => evaluateSettingOutDraft(draft, { strictRequired: submittedStrict }),
    [draft, submittedStrict]
  );

  const strictEvaluation = useMemo(
    () => evaluateSettingOutDraft(draft, { strictRequired: true }),
    [draft]
  );

  const result = evaluation.result;
  const formatted = useMemo(() => {
    if (!result) return null;
    return formatSettingOutResult(result, {
      coordinatePrecision: coordPrec,
      distancePrecision: distPrec,
      bearingDecimalPrecision: 4,
      dmsSecondsPrecision: 2,
      qbDecimalPrecision: 4,
    });
  }, [result, coordPrec, distPrec]);

  const savedSettingOutRecords = useMemo(
    () =>
      savedComputations.filter(
        (c): c is SavedSettingOutRecord => c.type === 'SETTING_OUT'
      ),
    [savedComputations]
  );

  const effectiveScopeProjectId = useMemo(() => {
    if (listScopeProjectId === 'ALL') return 'ALL';
    if (listScopeProjectId === 'ACTIVE') return resolveProjectId();
    return listScopeProjectId;
  }, [listScopeProjectId, saveProjectId, activeProjectId, projects]);

  const filteredSavedRecords = useMemo(
    () =>
      filterAndSortSettingOutRecords(savedSettingOutRecords, {
        projectId: effectiveScopeProjectId,
        query: searchQuery,
        modeFilter,
        sortBy,
      }),
    [savedSettingOutRecords, effectiveScopeProjectId, searchQuery, modeFilter, sortBy]
  );

  const buildValidatedParams = (): SettingOutPersistenceParams | null => {
    setSubmittedStrict(true);
    const cleanTitle = saveName.trim();
    if (!cleanTitle) {
      setSaveError('Please enter a computation name before saving.');
      setSaveNotice(null);
      return null;
    }
    if (!strictEvaluation.input || !strictEvaluation.result) {
      setSaveError(
        strictEvaluation.errorMessage ||
          'Enter valid station and target/polar inputs before saving.'
      );
      setSaveNotice(null);
      return null;
    }
    return {
      projectId: resolveProjectId(),
      uiMode: draft.uiMode,
      input: strictEvaluation.input,
      title: cleanTitle,
      stationElevation: strictEvaluation.stationElevationMetres,
      notes: draft.notes.trim() || null,
    };
  };

  const handleSaveNew = () => {
    if (!onSaveSettingOut) return;
    const params = buildValidatedParams();
    if (!params) return;

    const writeRes = onSaveSettingOut(params);
    if (!writeRes.ok || !writeRes.record) {
      setSaveError(
        writeRes.error || 'Failed to save Setting-Out computation to local storage.'
      );
      setSaveNotice(null);
      return;
    }

    const saved = writeRes.record;
    const savedTitle = saved.title?.trim() || params.title;
    setActiveRecord({
      id: saved.id,
      projectId: saved.projectId,
      title: savedTitle,
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt || saved.createdAt,
      snapshotFingerprint: draftFingerprint,
    });
    setSaveName(savedTitle);
    setSaveProjectId(saved.projectId);
    setSaveError(null);
    setSaveNotice(
      `Saved "${savedTitle}" to ${resolveProjectName(saved.projectId)}.`
    );
  };

  const handleRequestUpdate = () => {
    if (!activeRecord || !onUpdateSettingOut) return;
    const params = buildValidatedParams();
    if (!params) return;
    setConfirmUpdateOpen(true);
  };

  const handleConfirmUpdate = () => {
    setConfirmUpdateOpen(false);
    if (!activeRecord || !onUpdateSettingOut) return;
    const params = buildValidatedParams();
    if (!params) return;

    const writeRes = onUpdateSettingOut(activeRecord.id, params);
    if (!writeRes.ok || !writeRes.record) {
      setSaveError(
        writeRes.error || 'Failed to update saved Setting-Out computation.'
      );
      setSaveNotice(null);
      return;
    }

    const updated = writeRes.record;
    const updatedTitle = updated.title?.trim() || params.title;
    setActiveRecord({
      id: updated.id,
      projectId: updated.projectId,
      title: updatedTitle,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt || updated.createdAt,
      snapshotFingerprint: draftFingerprint,
    });
    setSaveName(updatedTitle);
    setSaveProjectId(updated.projectId);
    setSaveError(null);
    setSaveNotice(
      `Updated "${updatedTitle}" in ${resolveProjectName(updated.projectId)}.`
    );
  };

  const handleDuplicateRecord = (record: SavedSettingOutRecord) => {
    if (onDuplicateSettingOut) {
      if (hasUnsavedChanges) {
        runWithUnsavedGuard({ kind: 'DUPLICATE_STAGED', record });
        return;
      }
      const dupRes = onDuplicateSettingOut(record.id);
      if (!dupRes.ok || !dupRes.record) {
        setSaveError(dupRes.error || 'Unable to duplicate saved computation.');
        setSaveNotice(null);
        return;
      }
      applySavedRecord(
        dupRes.record,
        `Duplicated "${dupRes.record.title}" with original preserved untouched.`
      );
      return;
    }
    runWithUnsavedGuard({ kind: 'DUPLICATE_STAGED', record });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || !onDeleteSavedSettingOut) return;
    const res = onDeleteSavedSettingOut(deleteTarget.id);
    if (res && res.ok === false) {
      setSaveError(res.error || 'Unable to delete saved Setting-Out computation.');
      setDeleteTarget(null);
      return;
    }
    const deletedTitle = deleteTarget.title;
    const wasActive = activeRecord?.id === deleteTarget.id;
    setDeleteTarget(null);
    if (wasActive) {
      setActiveRecord(null);
      hasUserEditedRef.current = true;
    }
    setSaveError(null);
    setSaveNotice(`Deleted "${deletedTitle}" from project storage.`);
  };

  const projectNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of projects) {
      map[p.id] = p.name;
    }
    return map;
  }, [projects]);

  const buildReportMetadataForRecord = (
    comp: SavedSettingOutRecord,
    isUnsavedDraft: boolean
  ): ReportMetadata => {
    const compTitle =
      comp.title?.trim() ||
      `${comp.result.station.stationId} → ${comp.result.target.pointId}`;
    const projectObj = projects.find((p) => p.id === comp.projectId);
    const baseRemarks = comp.notes?.trim() ?? '';
    const remarks = isUnsavedDraft
      ? [
          'Unsaved workspace draft snapshot (not persisted to a saved project record).',
          baseRemarks,
        ]
          .filter(Boolean)
          .join(' ')
      : baseRemarks;
    return {
      reportTitle: isUnsavedDraft
        ? `${compTitle} — Draft Setting-Out Report`
        : `${compTitle} — Setting-Out Report`,
      projectTitle: projectObj?.name || resolveProjectName(comp.projectId),
      surveyLocation: projectObj?.location || '',
      surveyorOrStudentName: defaultSurveyorName || '',
      institutionOrCompany: defaultOrganization || '',
      reportPreparationDate: new Date().toISOString().slice(0, 10),
      units: 'Metres (m) · Degrees / DMS',
      remarks,
    };
  };

  const buildWorkspaceSnapshotComputation = (): {
    comp: SavedSettingOutRecord;
    isUnsavedDraft: boolean;
  } | null => {
    setSubmittedStrict(true);
    if (!strictEvaluation.input || !strictEvaluation.result) {
      setSaveError(
        strictEvaluation.errorMessage ||
          'Enter valid station and target/polar inputs before generating reports or exports.'
      );
      setSaveNotice(null);
      return null;
    }
    const cleanTitle =
      saveName.trim() ||
      `${strictEvaluation.result.station.stationId} → ${strictEvaluation.result.target.pointId}`;
    const pid = resolveProjectId();
    const nowIso = new Date().toISOString();
    const isUnsavedDraft = !activeRecord || hasUnsavedChanges;

    if (!isUnsavedDraft && activeRecord) {
      const existing = savedSettingOutRecords.find((r) => r.id === activeRecord.id);
      if (existing) {
        return { comp: existing, isUnsavedDraft: false };
      }
    }

    const tempComp: SavedSettingOutRecord = {
      id: activeRecord?.id ?? 'temp-setting-out-draft',
      projectId: pid,
      type: 'SETTING_OUT',
      uiMode: draft.uiMode,
      title: cleanTitle,
      stationElevation: strictEvaluation.stationElevationMetres,
      notes: draft.notes.trim() || null,
      createdAt: activeRecord?.createdAt ?? nowIso,
      updatedAt: nowIso,
      input: strictEvaluation.input,
      result: strictEvaluation.result,
    };
    return { comp: tempComp, isUnsavedDraft };
  };

  const executeReportActionForComputation = async (
    action: PendingUnsavedReportAction,
    comp: SavedSettingOutRecord,
    isUnsavedDraft: boolean
  ) => {
    try {
      const metadata = buildReportMetadataForRecord(comp, isUnsavedDraft);
      const report = generateSurveyReport({
        reportType: ReportType.SETTING_OUT,
        metadata,
        computations: [comp],
      });

      if (action === 'PREVIEW') {
        setReportPreviewState({
          report,
          metadata,
          sourceComp: comp,
          isUnsavedDraft,
        });
        setSaveError(null);
        return;
      }

      if (action === 'CSV') {
        const csv = exportSettingOutCsv([comp], { projectNamesById });
        const filename = `${safeFileSlug(metadata.reportTitle)}-setting-out.csv`;
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        triggerBrowserDownload(blob, filename);
        setSaveError(null);
        setSaveNotice(`Exported Setting-Out CSV: ${filename}`);
        return;
      }

      const bytes = generateSurveyReportPdfBytes(report);
      const filename = `${safeFileSlug(metadata.reportTitle)}.pdf`;
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });

      if (action === 'SHARE_PDF') {
        const file = new File([blob], filename, { type: 'application/pdf' });
        if (
          typeof navigator !== 'undefined' &&
          navigator.share &&
          navigator.canShare?.({ files: [file] })
        ) {
          try {
            await navigator.share({
              title: metadata.reportTitle,
              text: `COORDOVA Setting-Out Report — ${metadata.reportTitle}`,
              files: [file],
            });
            setSaveError(null);
            setSaveNotice(`Shared Setting-Out PDF: ${filename}`);
            return;
          } catch {
            // User cancelled or Web Share unsupported -> fallback download below
          }
        }
      }

      triggerBrowserDownload(blob, filename);
      setSaveError(null);
      setSaveNotice(`Exported Setting-Out PDF: ${filename}`);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Unable to generate Setting-Out report or export.'
      );
      setSaveNotice(null);
    }
  };

  const handleWorkspaceReportAction = (action: PendingUnsavedReportAction) => {
    const built = buildWorkspaceSnapshotComputation();
    if (!built) return;
    if (built.isUnsavedDraft) {
      setPendingUnsavedReportAction(action);
      return;
    }
    void executeReportActionForComputation(action, built.comp, false);
  };

  const handleSaveRecordFirstThenReport = () => {
    const action = pendingUnsavedReportAction;
    if (!action) return;

    const params = buildValidatedParams();
    if (!params) {
      setPendingUnsavedReportAction(null);
      return;
    }

    let persisted: SavedSettingOutRecord | undefined;
    if (activeRecord && onUpdateSettingOut) {
      const res = onUpdateSettingOut(activeRecord.id, params);
      if (!res.ok || !res.record) {
        setSaveError(res.error || 'Failed to update saved Setting-Out computation.');
        setPendingUnsavedReportAction(null);
        return;
      }
      persisted = res.record;
      const updatedTitle = persisted.title?.trim() || params.title;
      setActiveRecord({
        id: persisted.id,
        projectId: persisted.projectId,
        title: updatedTitle,
        createdAt: persisted.createdAt,
        updatedAt: persisted.updatedAt || persisted.createdAt,
        snapshotFingerprint: draftFingerprint,
      });
      setSaveName(updatedTitle);
      setSaveProjectId(persisted.projectId);
    } else if (onSaveSettingOut) {
      const res = onSaveSettingOut(params);
      if (!res.ok || !res.record) {
        setSaveError(res.error || 'Failed to save Setting-Out computation.');
        setPendingUnsavedReportAction(null);
        return;
      }
      persisted = res.record;
      const savedTitle = persisted.title?.trim() || params.title;
      setActiveRecord({
        id: persisted.id,
        projectId: persisted.projectId,
        title: savedTitle,
        createdAt: persisted.createdAt,
        updatedAt: persisted.updatedAt || persisted.createdAt,
        snapshotFingerprint: draftFingerprint,
      });
      setSaveName(savedTitle);
      setSaveProjectId(persisted.projectId);
    }

    setPendingUnsavedReportAction(null);
    if (persisted) {
      void executeReportActionForComputation(action, persisted, false);
    }
  };

  const handleContinueDraftSnapshotReport = () => {
    const action = pendingUnsavedReportAction;
    setPendingUnsavedReportAction(null);
    if (!action) return;
    const built = buildWorkspaceSnapshotComputation();
    if (!built) return;
    void executeReportActionForComputation(action, built.comp, true);
  };

  const handleSavePreviewToReports = () => {
    if (!reportPreviewState || reportPreviewState.isUnsavedDraft || !onSaveGeneratedReport) {
      return;
    }
    try {
      const saved = onSaveGeneratedReport({
        reportType: ReportType.SETTING_OUT,
        metadata: reportPreviewState.metadata,
        computations: [reportPreviewState.sourceComp],
      });
      setReportPreviewState((prev) =>
        prev ? { ...prev, savedReportId: saved.id } : null
      );
      setSaveError(null);
      setSaveNotice(`Saved "${saved.metadata.reportTitle}" to Survey Reports.`);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save Setting-Out report.'
      );
    }
  };

  const handleExportPreviewPdf = () => {
    if (!reportPreviewState) return;
    try {
      const bytes = generateSurveyReportPdfBytes(reportPreviewState.report);
      const filename = `${safeFileSlug(reportPreviewState.report.reportTitle)}.pdf`;
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      triggerBrowserDownload(blob, filename);
      if (reportPreviewState.savedReportId && onRecordExport) {
        onRecordExport(reportPreviewState.savedReportId, 'PDF', filename);
      }
      setSaveNotice(`Exported PDF: ${filename}`);
    } catch {
      setSaveError('PDF export encountered an unexpected error.');
    }
  };

  const handleExportPreviewCsv = () => {
    if (!reportPreviewState) return;
    const csv = exportSettingOutCsv(reportPreviewState.report, { projectNamesById });
    const filename = `${safeFileSlug(reportPreviewState.report.reportTitle)}-setting-out.csv`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerBrowserDownload(blob, filename);
    if (reportPreviewState.savedReportId && onRecordExport) {
      onRecordExport(reportPreviewState.savedReportId, 'CSV', filename);
    }
    setSaveNotice(`Exported Setting-Out CSV: ${filename}`);
  };

  const inputCls =
    'w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20';
  const textInputCls =
    'w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20';

  const orientationOptions: {
    value: SettingOutOrientationMode;
    label: string;
  }[] =
    draft.uiMode === 'ORIENTATION'
      ? [
          {
            value: SettingOutOrientationMode.BACKSIGHT_POINT,
            label: 'Backsight Point',
          },
          {
            value: SettingOutOrientationMode.KNOWN_BEARING,
            label: 'Known Bearing',
          },
        ]
      : [
          { value: SettingOutOrientationMode.NONE, label: 'None' },
          {
            value: SettingOutOrientationMode.KNOWN_BEARING,
            label: 'Known Bearing',
          },
          {
            value: SettingOutOrientationMode.BACKSIGHT_POINT,
            label: 'Backsight Point',
          },
        ];

  return (
    <ModuleShell
      moduleNumber={13}
      categoryLabel="Advanced Surveying"
      title="Setting-Out Computation"
      description="Compute horizontal stakeout bearings, horizontal distances, target coordinates, and instrument turn angles from an occupied station and optional reference orientation or backsight point."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[13]}
    >
      {/* Active Saved Record Status Banner */}
      {activeRecord && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            hasUnsavedChanges
              ? 'bg-amber-50/90 border-amber-200 text-amber-950'
              : 'bg-[#E9F8F5] border-[#20B89A]/40 text-[#102B46]'
          }`}
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                  hasUnsavedChanges
                    ? 'bg-amber-200/80 text-amber-950'
                    : 'bg-white text-[#18987F]'
                }`}
              >
                {hasUnsavedChanges ? 'Unsaved Edits' : 'Saved Record Loaded'}
              </span>
              <span className="font-bold truncate">{activeRecord.title}</span>
            </div>
            <div className="text-[11px] text-slate-600 font-mono tabular-nums">
              Project: {resolveProjectName(activeRecord.projectId)} · Modified{' '}
              {formatTimestampDisplay(activeRecord.updatedAt)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveRecord(null);
              hasUserEditedRef.current = true;
              setSaveName((prev) =>
                prev.trim().startsWith('Copy of ')
                  ? prev
                  : `Copy of ${activeRecord.title}`
              );
              setSaveNotice(
                'Detached into an unlinked copy. Modify fields and click Save to Project.'
              );
            }}
            className="self-start sm:self-center min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] whitespace-nowrap"
          >
            New Unlinked Copy
          </button>
        </div>
      )}

      {/* Mode Selector Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#102B46]">
            <Crosshair className="w-4 h-4 text-[#18987F]" />
            <span>Computation Mode</span>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Double precision · 2D horizontal plane
          </span>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          role="tablist"
          aria-label="Setting-out computation mode"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = draft.uiMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeChange(opt.id)}
                className={`text-left rounded-xl border px-3.5 py-2.5 transition-colors min-h-[56px] ${
                  active
                    ? 'bg-[#102B46] text-white border-[#102B46]'
                    : 'bg-[#F8FAFC] text-[#102B46] border-slate-200 hover:border-[#20B89A]'
                }`}
              >
                <div className="text-xs font-bold whitespace-nowrap">{opt.label}</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    active ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  {opt.helper}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Station, Target/Polar & Orientation Inputs */}
        <form
          onSubmit={handleCalculate}
          noValidate
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
        >
          {/* Section 1: Occupied Station */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h2 className="text-sm font-bold text-[#102B46]">
                1. Occupied Station Setup
              </h2>
              <span className="text-[11px] text-slate-500">Easting / Northing (m)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="so-station-id"
                  className="block text-xs font-semibold text-[#102B46] mb-1"
                >
                  Station ID
                </label>
                <input
                  id="so-station-id"
                  type="text"
                  value={draft.stationId}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, stationId: e.target.value }))
                  }
                  placeholder="STN-1"
                  className={textInputCls}
                />
              </div>
              <div>
                <label
                  htmlFor="so-station-elev"
                  className="block text-xs font-semibold text-[#102B46] mb-1"
                >
                  Elevation (m, Optional)
                </label>
                <input
                  id="so-station-elev"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={draft.stationElevation}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, stationElevation: e.target.value }))
                  }
                  placeholder="Optional"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="so-station-easting"
                  className="block text-xs font-semibold text-[#102B46] mb-1"
                >
                  Station Easting (E) *
                </label>
                <input
                  id="so-station-easting"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={draft.stationEasting}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, stationEasting: e.target.value }))
                  }
                  placeholder="500000.0000"
                  className={inputCls}
                />
              </div>
              <div>
                <label
                  htmlFor="so-station-northing"
                  className="block text-xs font-semibold text-[#102B46] mb-1"
                >
                  Station Northing (N) *
                </label>
                <input
                  id="so-station-northing"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={draft.stationNorthing}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, stationNorthing: e.target.value }))
                  }
                  placeholder="4500000.0000"
                  className={inputCls}
                />
              </div>
            </div>

            {draft.stationElevation.trim() !== '' && (
              <p className="text-[11px] text-slate-600 bg-[#F8FAFC] border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                Elevation noted for station reference only; horizontal setting-out
                bearings and distances are strictly planar (2D).
              </p>
            )}
          </div>

          {/* Section 2: Target Point OR Polar Vector */}
          {(draft.uiMode === 'COORDINATE' || draft.uiMode === 'ORIENTATION') && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#102B46]">
                  {draft.uiMode === 'ORIENTATION'
                    ? '2. Target Design Point'
                    : '2. Target Point to Set Out'}
                </h2>
                <span className="text-[11px] text-slate-500">Inverse join</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="so-target-id"
                    className="block text-xs font-semibold text-[#102B46] mb-1"
                  >
                    Target Point ID
                  </label>
                  <input
                    id="so-target-id"
                    type="text"
                    value={draft.targetPointId}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, targetPointId: e.target.value }))
                    }
                    placeholder="TP-101"
                    className={textInputCls}
                  />
                </div>
                <div>
                  <label
                    htmlFor="so-target-desc"
                    className="block text-xs font-semibold text-[#102B46] mb-1"
                  >
                    Description (Optional)
                  </label>
                  <input
                    id="so-target-desc"
                    type="text"
                    value={draft.targetDescription}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, targetDescription: e.target.value }))
                    }
                    placeholder="Foundation Pile"
                    className={textInputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="so-target-easting"
                    className="block text-xs font-semibold text-[#102B46] mb-1"
                  >
                    Target Easting (E) *
                  </label>
                  <input
                    id="so-target-easting"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={draft.targetEasting}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, targetEasting: e.target.value }))
                    }
                    placeholder="500045.5000"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label
                    htmlFor="so-target-northing"
                    className="block text-xs font-semibold text-[#102B46] mb-1"
                  >
                    Target Northing (N) *
                  </label>
                  <input
                    id="so-target-northing"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={draft.targetNorthing}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, targetNorthing: e.target.value }))
                    }
                    placeholder="4500078.8000"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          )}

          {draft.uiMode === 'POLAR' && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#102B46]">
                  2. Polar Stakeout Vector
                </h2>
                <span className="text-[11px] text-slate-500">WCB clockwise from N</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="so-polar-target-id"
                    className="block text-xs font-semibold text-[#102B46] mb-1"
                  >
                    Target Point ID (Optional)
                  </label>
                  <input
                    id="so-polar-target-id"
                    type="text"
                    value={draft.polarTargetId}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, polarTargetId: e.target.value }))
                    }
                    placeholder="STK-01"
                    className={textInputCls}
                  />
                </div>
                <div>
                  <label
                    htmlFor="so-polar-desc"
                    className="block text-xs font-semibold text-[#102B46] mb-1"
                  >
                    Description (Optional)
                  </label>
                  <input
                    id="so-polar-desc"
                    type="text"
                    value={draft.polarTargetDescription}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        polarTargetDescription: e.target.value,
                      }))
                    }
                    placeholder="Boundary Corner"
                    className={textInputCls}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#102B46]">
                    Stakeout Bearing (WCB, 0°–360°) *
                  </span>
                  <div
                    className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5"
                    role="group"
                    aria-label="Polar bearing angle format"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) =>
                          switchSettingOutPolarAngleFormat(p, AngleFormat.DECIMAL)
                        )
                      }
                      className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        draft.polarAngleFormat === AngleFormat.DECIMAL
                          ? 'bg-[#102B46] text-white'
                          : 'text-slate-600 hover:text-[#102B46]'
                      }`}
                    >
                      Decimal (°)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) =>
                          switchSettingOutPolarAngleFormat(p, AngleFormat.DMS)
                        )
                      }
                      className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        draft.polarAngleFormat === AngleFormat.DMS
                          ? 'bg-[#102B46] text-white'
                          : 'text-slate-600 hover:text-[#102B46]'
                      }`}
                    >
                      DMS (° ′ ″)
                    </button>
                  </div>
                </div>

                {draft.polarAngleFormat === AngleFormat.DECIMAL ? (
                  <div>
                    <label htmlFor="so-polar-bearing-dec" className="sr-only">
                      Stakeout Bearing in Decimal Degrees
                    </label>
                    <input
                      id="so-polar-bearing-dec"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={draft.polarBearingDecimal}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          polarBearingDecimal: e.target.value,
                        }))
                      }
                      placeholder="45.5000"
                      className={inputCls}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor="so-polar-dms-deg"
                        className="block text-[11px] font-medium text-slate-500 mb-1"
                      >
                        Deg (°)
                      </label>
                      <input
                        id="so-polar-dms-deg"
                        type="number"
                        step="1"
                        inputMode="numeric"
                        value={draft.polarDmsDeg}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, polarDmsDeg: e.target.value }))
                        }
                        placeholder="45"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="so-polar-dms-min"
                        className="block text-[11px] font-medium text-slate-500 mb-1"
                      >
                        Min (′)
                      </label>
                      <input
                        id="so-polar-dms-min"
                        type="number"
                        step="1"
                        inputMode="numeric"
                        value={draft.polarDmsMin}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, polarDmsMin: e.target.value }))
                        }
                        placeholder="30"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="so-polar-dms-sec"
                        className="block text-[11px] font-medium text-slate-500 mb-1"
                      >
                        Sec (″)
                      </label>
                      <input
                        id="so-polar-dms-sec"
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={draft.polarDmsSec}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, polarDmsSec: e.target.value }))
                        }
                        placeholder="0.00"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="so-polar-distance"
                  className="block text-xs font-semibold text-[#102B46] mb-1"
                >
                  Horizontal Distance (m) *
                </label>
                <input
                  id="so-polar-distance"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={draft.polarDistance}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, polarDistance: e.target.value }))
                  }
                  placeholder="85.2500"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {/* Section 3: Instrument Orientation / Backsight */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#102B46]">
                {draft.uiMode === 'ORIENTATION'
                  ? '3. Reference Orientation / Backsight *'
                  : '3. Reference Orientation (Optional)'}
              </h2>
              <span className="text-[11px] text-slate-500">For turn angles</span>
            </div>

            <div
              className={`grid gap-2 ${
                orientationOptions.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
              }`}
              role="group"
              aria-label="Reference orientation source"
            >
              {orientationOptions.map((opt) => {
                const active = draft.orientationMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({ ...p, orientationMode: opt.value }))
                    }
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#102B46] text-white border-[#102B46]'
                        : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#20B89A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {draft.orientationMode === SettingOutOrientationMode.NONE && (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                No reference orientation selected. Zero degrees (0°) is never assumed;
                horizontal instrument turn angles are omitted until a backsight or
                known bearing is entered.
              </p>
            )}

            {draft.orientationMode === SettingOutOrientationMode.KNOWN_BEARING && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#102B46]">
                    Reference Bearing (WCB, 0°–360°) *
                  </span>
                  <div
                    className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5"
                    role="group"
                    aria-label="Orientation bearing angle format"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) =>
                          switchSettingOutOrientationAngleFormat(
                            p,
                            AngleFormat.DECIMAL
                          )
                        )
                      }
                      className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        draft.orientationAngleFormat === AngleFormat.DECIMAL
                          ? 'bg-[#102B46] text-white'
                          : 'text-slate-600 hover:text-[#102B46]'
                      }`}
                    >
                      Decimal (°)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) =>
                          switchSettingOutOrientationAngleFormat(p, AngleFormat.DMS)
                        )
                      }
                      className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        draft.orientationAngleFormat === AngleFormat.DMS
                          ? 'bg-[#102B46] text-white'
                          : 'text-slate-600 hover:text-[#102B46]'
                      }`}
                    >
                      DMS (° ′ ″)
                    </button>
                  </div>
                </div>

                {draft.orientationAngleFormat === AngleFormat.DECIMAL ? (
                  <input
                    id="so-orient-bearing-dec"
                    aria-label="Reference Orientation Bearing in Decimal Degrees"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={draft.orientationBearingDecimal}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        orientationBearingDecimal: e.target.value,
                      }))
                    }
                    placeholder="15.0000"
                    className={inputCls}
                  />
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor="so-orient-dms-deg"
                        className="block text-[11px] font-medium text-slate-500 mb-1"
                      >
                        Deg (°)
                      </label>
                      <input
                        id="so-orient-dms-deg"
                        type="number"
                        step="1"
                        inputMode="numeric"
                        value={draft.orientationDmsDeg}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            orientationDmsDeg: e.target.value,
                          }))
                        }
                        placeholder="15"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="so-orient-dms-min"
                        className="block text-[11px] font-medium text-slate-500 mb-1"
                      >
                        Min (′)
                      </label>
                      <input
                        id="so-orient-dms-min"
                        type="number"
                        step="1"
                        inputMode="numeric"
                        value={draft.orientationDmsMin}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            orientationDmsMin: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="so-orient-dms-sec"
                        className="block text-[11px] font-medium text-slate-500 mb-1"
                      >
                        Sec (″)
                      </label>
                      <input
                        id="so-orient-dms-sec"
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={draft.orientationDmsSec}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            orientationDmsSec: e.target.value,
                          }))
                        }
                        placeholder="0.00"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {draft.orientationMode === SettingOutOrientationMode.BACKSIGHT_POINT && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="so-bs-id"
                      className="block text-xs font-semibold text-[#102B46] mb-1"
                    >
                      Backsight ID
                    </label>
                    <input
                      id="so-bs-id"
                      type="text"
                      value={draft.backsightPointId}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          backsightPointId: e.target.value,
                        }))
                      }
                      placeholder="BS-1"
                      className={textInputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="so-bs-desc"
                      className="block text-xs font-semibold text-[#102B46] mb-1"
                    >
                      BS Description (Optional)
                    </label>
                    <input
                      id="so-bs-desc"
                      type="text"
                      value={draft.backsightDescription}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          backsightDescription: e.target.value,
                        }))
                      }
                      placeholder="Control Monument"
                      className={textInputCls}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="so-bs-easting"
                      className="block text-xs font-semibold text-[#102B46] mb-1"
                    >
                      Backsight Easting (E) *
                    </label>
                    <input
                      id="so-bs-easting"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={draft.backsightEasting}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          backsightEasting: e.target.value,
                        }))
                      }
                      placeholder="500000.0000"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="so-bs-northing"
                      className="block text-xs font-semibold text-[#102B46] mb-1"
                    >
                      Backsight Northing (N) *
                    </label>
                    <input
                      id="so-bs-northing"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={draft.backsightNorthing}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          backsightNorthing: e.target.value,
                        }))
                      }
                      placeholder="4500150.0000"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Validation Error Banner */}
          {evaluation.errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{evaluation.errorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="submit"
              className="flex-1 min-w-[130px] min-h-[44px] px-4 py-2.5 rounded-xl bg-[#102B46] text-white hover:bg-[#183B5E] text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
            >
              <Calculator className="w-4 h-4 text-[#20B89A]" />
              <span>Calculate</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 hover:border-slate-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#20B89A]/40 bg-[#E9F8F5] text-[#18987F] hover:bg-[#D4F3EC] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Sample Data</span>
            </button>
          </div>
        </form>

        {/* Right: Results, Field Guidance & Schematic Diagram */}
        <div className="lg:col-span-7 space-y-5">
          {/* Warnings Banner (Coincident / Zero-distance / 180° / 0° Turn) */}
          {result && result.warnings.length > 0 && (
            <div
              role="status"
              className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Engineering Warnings &amp; Edge Conditions</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900/90">
                {result.warnings.map((warn) => (
                  <li key={warn.code}>{warn.message}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Schematic Diagram */}
          <SettingOutDiagramSvg
            result={result}
            distancePrecision={distPrec}
            coordinatePrecision={coordPrec}
          />

          {/* Primary & Secondary Results Card */}
          {result && formatted ? (
            <>
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-base font-bold text-[#102B46]">
                      {result.station.stationId} → {result.target.pointId} Stakeout Summary
                    </h2>
                    <p className="text-xs text-slate-500">
                      Double precision internally · Coords {coordPrec} dp · Distances{' '}
                      {distPrec} dp
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#18987F]">
                    {result.direction.quadrantLabel}
                  </span>
                </div>

                {/* Module 13 Report & Export Actions Bar */}
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => handleWorkspaceReportAction('PREVIEW')}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:border-[#20B89A] text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#18987F]" />
                    <span>Preview Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWorkspaceReportAction('PDF')}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#102B46] hover:bg-[#183B5E] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#20B89A]" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWorkspaceReportAction('SHARE_PDF')}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:border-[#20B89A] text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#18987F]" />
                    <span>Share PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWorkspaceReportAction('CSV')}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#20B89A]/45 bg-[#E9F8F5] hover:bg-[#D4F3EC] text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#18987F]" />
                    <span>Export CSV</span>
                  </button>
                </div>

                {/* Primary Metrics Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#20B89A]/35 bg-[#F8FAFC] p-4">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Horizontal Distance (D)
                    </div>
                    <div className="text-xl font-mono tabular-nums font-bold text-[#102B46] mt-1">
                      {formatted.horizontalDistance}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                      ΔE {formatted.deltaE} · ΔN {formatted.deltaN}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#20B89A]/35 bg-[#F8FAFC] p-4">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Target Bearing (WCB)
                    </div>
                    {result.isTargetBearingDefined &&
                    formatted.targetBearingDms &&
                    formatted.targetBearingDecimal ? (
                      <>
                        <div className="text-xl font-mono tabular-nums font-bold text-[#102B46] mt-1">
                          {formatted.targetBearingDms}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                          {formatted.targetBearingDecimal} · QB {formatted.targetQbDms}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-base font-bold text-amber-800 mt-1">
                          Undefined (Coincident Points)
                        </div>
                        <div className="text-[11px] text-amber-700 mt-1">
                          Station and target share identical coordinates.
                        </div>
                      </>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Horizontal Turn Angle
                    </div>
                    {result.turn ? (
                      <>
                        <div className="text-lg font-mono tabular-nums font-bold text-[#102B46] mt-1">
                          {formatTurnHeadline(
                            formatted.shortestTurnDecimal,
                            formatted.shortestTurnDms,
                            result.turn.shortestTurnDirection
                          )}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                          CW {formatted.clockwiseTurnDms} · CCW{' '}
                          {formatted.counterclockwiseTurnDms}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-sm font-semibold text-slate-700 mt-1">
                          {result.isOrientationSupplied && result.isCoincidentZeroDistance
                            ? 'Undefined (Zero Target Distance)'
                            : 'Orientation Not Supplied'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {result.isOrientationSupplied
                            ? 'Target bearing undefined at zero distance.'
                            : 'Select Known Bearing or Backsight Point (0° never assumed).'}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Target Coordinates ({result.target.pointId})
                    </div>
                    <div className="text-sm font-mono tabular-nums font-bold text-[#102B46] mt-1.5">
                      {formatted.targetCoords}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                      Station: {formatted.stationCoords}
                    </div>
                  </div>
                </div>

                {/* Secondary Reference & Offset Details */}
                <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3 space-y-1">
                    <div className="font-bold text-[#102B46] flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-[#18987F]" />
                      <span>Reference Orientation</span>
                    </div>
                    {result.isOrientationSupplied &&
                    formatted.orientationBearingDecimal &&
                    formatted.orientationBearingDms ? (
                      <div className="font-mono tabular-nums text-slate-700 space-y-0.5">
                        <div>
                          WCB: {formatted.orientationBearingDms} (
                          {formatted.orientationBearingDecimal})
                        </div>
                        {result.backsightPoint && result.backsightDistance !== null && (
                          <div className="text-[11px] text-slate-500">
                            BS {result.backsightPoint.pointId} · Dist{' '}
                            {formatFixedClean(result.backsightDistance, distPrec)} m
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-slate-500">None supplied</div>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3 space-y-1">
                    <div className="font-bold text-[#102B46]">
                      Turn Components &amp; Offsets
                    </div>
                    {result.turn ? (
                      <div className="font-mono tabular-nums text-slate-700 space-y-0.5">
                        <div>
                          CW {formatted.clockwiseTurnDecimal} · CCW{' '}
                          {formatted.counterclockwiseTurnDecimal}
                        </div>
                        {result.turn.alongOrientationMetres !== null &&
                          result.turn.perpendicularOffsetMetres !== null && (
                            <div className="text-[11px] text-slate-500">
                              Along {formatFixedClean(result.turn.alongOrientationMetres, distPrec)}{' '}
                              m · Offset{' '}
                              {formatFixedClean(
                                result.turn.perpendicularOffsetMetres,
                                distPrec
                              )}{' '}
                              m
                            </div>
                          )}
                      </div>
                    ) : (
                      <div className="text-slate-500">
                        Available when orientation and non-zero target are active.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Field Stakeout Guidance Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <Navigation className="w-4 h-4 text-[#18987F]" />
                  <h2 className="text-base font-bold text-[#102B46]">
                    Field Stakeout Guidance
                  </h2>
                </div>

                <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Direction Summary
                    </div>
                    <div className="font-medium text-[#102B46] mt-0.5">
                      {result.guidance.directionSummary}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">
                        Horizontal Distance
                      </div>
                      <div className="font-medium text-[#102B46] mt-0.5">
                        {result.guidance.distanceInstruction}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">
                        Grid Movement (N/S · E/W)
                      </div>
                      <div className="font-medium text-[#102B46] mt-0.5">
                        {result.guidance.northSouthInstruction};{' '}
                        {result.guidance.eastWestInstruction}
                      </div>
                    </div>
                  </div>

                  {result.guidance.turnInstruction && (
                    <div className="rounded-xl bg-[#E9F8F5]/75 border border-[#20B89A]/35 p-3">
                      <div className="text-[11px] font-semibold text-[#18987F]">
                        Instrument Turn Action
                      </div>
                      <div className="font-semibold text-[#102B46] mt-0.5">
                        {result.guidance.turnInstruction}
                      </div>
                      {result.guidance.inOutInstruction && (
                        <div className="text-[11px] text-slate-600 mt-1">
                          {result.guidance.inOutInstruction}
                        </div>
                      )}
                    </div>
                  )}

                  {evaluation.stationElevationMetres !== null && (
                    <div className="text-[11px] text-slate-600 px-1">
                      Station elevation recorded ({formatFixedClean(evaluation.stationElevationMetres, distPrec)} m) for reference only; 3D slope/grade differences are excluded in horizontal setting-out.
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                    <span className="font-semibold text-[#102B46]">Field Verification Note: </span>
                    {result.guidance.disclaimer}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-6 text-center space-y-2">
              <div className="text-sm font-bold text-[#102B46]">
                {evaluation.errorMessage
                  ? 'Check Setting-Out Inputs'
                  : 'Enter Coordinates or Polar Parameters'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {evaluation.errorMessage
                  ? evaluation.errorMessage
                  : 'Provide occupied station coordinates and target coordinates (or polar bearing and horizontal distance) to compute stakeout guidance.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Project Persistence & Save Controls */}
      {(onSaveSettingOut || onUpdateSettingOut || onDeleteSavedSettingOut) && (
        <section
          aria-labelledby="so-persistence-heading"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 id="so-persistence-heading" className="text-sm font-bold text-[#102B46]">
                Project Persistence &amp; Computation Management
              </h2>
              <p className="text-xs text-slate-500">
                Save raw stakeout geometry, orientation references, and notes offline inside a COORDOVA project.
              </p>
            </div>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                activeRecord
                  ? hasUnsavedChanges
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-[#E9F8F5] text-[#18987F]'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {activeRecord
                ? hasUnsavedChanges
                  ? 'Saved Record · Unsaved Edits'
                  : 'Editing Saved Record'
                : 'New Unsaved Draft'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="so-save-name"
                className="block text-xs font-semibold text-[#102B46] mb-1"
              >
                Computation Name *
              </label>
              <input
                id="so-save-name"
                type="text"
                value={saveName}
                onChange={(e) => {
                  setSaveName(e.target.value);
                  setSaveError(null);
                  setSaveNotice(null);
                }}
                placeholder="e.g. Grid C-04 Column Stakeout"
                className={textInputCls}
              />
            </div>

            <div>
              <label
                htmlFor="so-save-project"
                className="block text-xs font-semibold text-[#102B46] mb-1"
              >
                Associated Project
              </label>
              <select
                id="so-save-project"
                value={resolveProjectId()}
                onChange={(e) => {
                  setSaveProjectId(e.target.value);
                  setSaveNotice(null);
                }}
                className={textInputCls}
              >
                {projects.length > 0 ? (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                ) : (
                  <option value="default-field-survey">Field Survey 01</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="so-save-notes"
              className="block text-xs font-semibold text-[#102B46] mb-1"
            >
              Field Notes / Remarks (Optional)
            </label>
            <textarea
              id="so-save-notes"
              rows={2}
              value={draft.notes}
              onChange={(e) => updateDraft((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Optional stakeout peg details, prism constant check, or site instructions..."
              className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
            />
          </div>

          {activeRecord && (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>
                Created:{' '}
                <strong className="text-[#102B46]">
                  {formatTimestampDisplay(activeRecord.createdAt)}
                </strong>
              </span>
              <span>
                Last Modified:{' '}
                <strong className="text-[#102B46]">
                  {formatTimestampDisplay(activeRecord.updatedAt)}
                </strong>
              </span>
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-center gap-2 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          {saveNotice && (
            <div
              role="status"
              className="rounded-xl border border-[#20B89A]/40 bg-[#E9F8F5] px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[#102B46]"
            >
              <Check className="w-4 h-4 text-[#18987F] shrink-0" />
              <span>{saveNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {!activeRecord ? (
              <button
                type="button"
                onClick={handleSaveNew}
                disabled={!strictEvaluation.result}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B89A] text-white hover:bg-[#18987F] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>Save Computation</span>
              </button>
            ) : (
              <>
                {onUpdateSettingOut && (
                  <button
                    type="button"
                    onClick={handleRequestUpdate}
                    disabled={!strictEvaluation.result}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B89A] text-white hover:bg-[#18987F] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span>Update Saved</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveNew}
                  disabled={!strictEvaluation.result}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#102B46] text-white hover:bg-[#183B5E] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <CopyPlus className="w-4 h-4 text-[#20B89A]" />
                  <span>Save as New</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const currentSaved = savedSettingOutRecords.find(
                      (r) => r.id === activeRecord.id
                    );
                    if (currentSaved) {
                      handleDuplicateRecord(currentSaved);
                    }
                  }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-[#102B46] hover:border-[#20B89A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5 text-[#18987F]" />
                  <span>Duplicate</span>
                </button>
                {onDeleteSavedSettingOut && (
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        id: activeRecord.id,
                        title: activeRecord.title,
                      })
                    }
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Project-Scoped Saved Setting-Out Computations Manager */}
      {(onSaveSettingOut || savedSettingOutRecords.length > 0) && (
        <section
          aria-labelledby="so-saved-manager-heading"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2
                id="so-saved-manager-heading"
                className="text-sm font-bold text-[#102B46] flex items-center gap-2"
              >
                <FolderOpen className="w-4 h-4 text-[#18987F]" />
                <span>Saved Setting-Out Computations</span>
              </h2>
              <p className="text-xs text-slate-500">
                Browse, search, filter, duplicate, or reopen saved setting-out jobs with automatic Double-precision recalculation.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="so-list-scope" className="sr-only">
                Project scope
              </label>
              <select
                id="so-list-scope"
                value={listScopeProjectId}
                onChange={(e) => setListScopeProjectId(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#102B46]"
              >
                <option value="ACTIVE">
                  Current Project ({resolveProjectName(resolveProjectId())})
                </option>
                <option value="ALL">All Projects ({savedSettingOutRecords.length})</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, station, target, backsight, or notes..."
                aria-label="Search saved setting-out computations"
                className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear saved search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#102B46]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="md:col-span-4 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'COORDINATE', label: 'Coordinate' },
                  { id: 'POLAR', label: 'Polar' },
                  { id: 'ORIENTATION', label: 'Orientation' },
                ] as { id: SettingOutModeFilter; label: string }[]
              ).map((chip) => {
                const active = modeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setModeFilter(chip.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#102B46] text-white border-[#102B46]'
                        : 'bg-[#F8FAFC] text-slate-600 border-slate-200 hover:border-[#20B89A]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="md:col-span-3">
              <label htmlFor="so-sort-select" className="sr-only">
                Sort saved computations
              </label>
              <select
                id="so-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SettingOutSortOption)}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#102B46]"
              >
                <option value="UPDATED_DESC">Sort: Recently Modified</option>
                <option value="CREATED_DESC">Sort: Newly Created</option>
                <option value="NAME_ASC">Sort: Name (A–Z)</option>
              </select>
            </div>
          </div>

          {filteredSavedRecords.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-6 text-center space-y-1.5">
              <div className="text-xs font-bold text-[#102B46]">
                {savedSettingOutRecords.length === 0
                  ? 'No saved setting-out computations yet'
                  : 'No saved setting-out computations match this filter'}
              </div>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                {savedSettingOutRecords.length === 0
                  ? 'Enter station and target parameters above, compute stakeout guidance, and click Save Computation.'
                  : 'Try clearing the search query, selecting a different computation mode, or switching project scope.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredSavedRecords.map((rec) => {
                const isCurrent = activeRecord?.id === rec.id;
                const recTitle =
                  rec.title?.trim() ||
                  `${rec.result.station.stationId} → ${rec.result.target.pointId}`;
                const bearText =
                  rec.result.isTargetBearingDefined && rec.result.targetBearingDms
                    ? formatDms(rec.result.targetBearingDms, 2)
                    : 'Coincident';
                return (
                  <div
                    key={rec.id}
                    className={`rounded-xl border p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                      isCurrent
                        ? 'border-[#20B89A] bg-[#E9F8F5]/55'
                        : 'border-slate-200 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-bold text-[#18987F]">
                          {uiModeBadgeLabel(rec.uiMode)}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 truncate">
                          {resolveProjectName(rec.projectId)}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-500">
                          {formatTimestampDisplay(rec.updatedAt || rec.createdAt)}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#102B46] truncate">
                        {recTitle}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600">
                        {rec.result.station.stationId} → {rec.result.target.pointId} · D{' '}
                        {formatFixedClean(rec.result.horizontalDistance, distPrec)} m · WCB{' '}
                        {bearText}
                        {rec.result.turn
                          ? ` · Turn ${formatTurnHeadline(
                              formatFixedClean(rec.result.turn.shortestTurnDegrees, 4),
                              formatDms(rec.result.turn.shortestTurnDms, 2),
                              rec.result.turn.shortestTurnDirection
                            )}`
                          : ''}
                      </div>
                      {rec.notes && (
                        <div className="text-[11px] text-slate-500 truncate">
                          Note: {rec.notes}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          runWithUnsavedGuard({ kind: 'LOAD_RECORD', record: rec })
                        }
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] hover:text-[#18987F]"
                      >
                        {isCurrent ? 'Reload' : 'Open'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void executeReportActionForComputation('PREVIEW', rec, false)
                        }
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] inline-flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#18987F]" />
                        <span>Report</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void executeReportActionForComputation('PDF', rec, false)
                        }
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5 text-[#102B46]" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void executeReportActionForComputation('CSV', rec, false)
                        }
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] inline-flex items-center gap-1"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#18987F]" />
                        <span>CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateRecord(rec)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
                      >
                        Duplicate
                      </button>
                      {onDeleteSavedSettingOut && (
                        <button
                          type="button"
                          aria-label={`Delete ${recTitle}`}
                          onClick={() =>
                            setDeleteTarget({ id: rec.id, title: recTitle })
                          }
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Overwrite Confirmation Dialog */}
      {confirmUpdateOpen && activeRecord && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmUpdateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#102B46]">
              Overwrite Saved Setting-Out Computation?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Update <span className="font-semibold text-[#102B46]">{activeRecord.title}</span>{' '}
              in{' '}
              <span className="font-semibold text-[#102B46]">
                {resolveProjectName(resolveProjectId())}
              </span>
              ? This replaces the saved inputs and recalculated results while preserving its original creation record.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmUpdateOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmUpdate}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B89A] text-white text-xs font-semibold hover:bg-[#18987F]"
              >
                Confirm Overwrite
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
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
            <h3 className="text-base font-bold text-[#102B46]">
              Delete Setting-Out Computation?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Permanently remove{' '}
              <span className="font-semibold text-[#102B46]">{deleteTarget.title}</span>{' '}
              from local project storage? Other saved computations and projects remain untouched.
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
                onClick={handleConfirmDelete}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Confirmation Dialog */}
      {pendingDiscard && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDiscard(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#102B46]">
              Discard Unsaved Changes?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your current Setting-Out workspace has unsaved modifications. Continuing will discard those edits and replace the active form.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDiscard(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
              >
                Discard &amp; Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Draft Warning Before Report / Export */}
      {pendingUnsavedReportAction && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingUnsavedReportAction(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#102B46]">
                  Unsaved Setting-Out Changes
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeRecord
                    ? 'Your workspace has unsaved edits relative to the saved record. Save/update first so reports reflect a persisted record, or export a clearly marked unsaved draft snapshot.'
                    : 'This Setting-Out computation has not been saved to a project yet. Save it first for full report traceability, or continue with an unsaved draft snapshot.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingUnsavedReportAction(null)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleContinueDraftSnapshotReport}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#20B89A]/50 bg-[#E9F8F5] text-xs font-semibold text-[#102B46] hover:bg-[#D4F3EC]"
              >
                Continue with Draft Snapshot
              </button>
              {(onSaveSettingOut || (activeRecord && onUpdateSettingOut)) && (
                <button
                  type="button"
                  onClick={handleSaveRecordFirstThenReport}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
                >
                  {activeRecord ? 'Update Saved First' : 'Save Record First'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* In-Module Setting-Out Report Preview Dialog */}
      {reportPreviewState && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/60 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setReportPreviewState(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Preview Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#18987F]">
                    {reportTypeLabel(reportPreviewState.report.reportType)}
                  </span>
                  {reportPreviewState.isUnsavedDraft && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[11px]">
                      Unsaved Draft Snapshot
                    </span>
                  )}
                  {reportPreviewState.savedReportId && (
                    <span className="px-2 py-0.5 rounded-md bg-[#E9F8F5] text-[#18987F] font-bold text-[11px]">
                      Saved to Survey Reports
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#102B46] truncate">
                  {reportPreviewState.report.reportTitle}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportPreviewPdf}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-[#20B89A]" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPreviewCsv}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#20B89A]/45 bg-[#E9F8F5] text-[#102B46] text-xs font-semibold hover:bg-[#D4F3EC] inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#18987F]" />
                  <span>Export CSV</span>
                </button>
                {!reportPreviewState.isUnsavedDraft &&
                  onSaveGeneratedReport &&
                  !reportPreviewState.savedReportId && (
                    <button
                      type="button"
                      onClick={handleSavePreviewToReports}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#20B89A] text-white text-xs font-semibold hover:bg-[#18987F] inline-flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save to Reports</span>
                    </button>
                  )}
                {reportPreviewState.savedReportId && onOpenReport && (
                  <button
                    type="button"
                    onClick={() => {
                      const rid = reportPreviewState.savedReportId;
                      setReportPreviewState(null);
                      if (rid) onOpenReport(rid);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-[#102B46] text-xs font-semibold hover:border-[#20B89A] inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#18987F]" />
                    <span>Open in Reports</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReportPreviewState(null)}
                  aria-label="Close report preview"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-[#102B46]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preview Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 text-xs">
              {/* Section A: Metadata */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-[#102B46]">
                  A. Project &amp; Report Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                  {reportPreviewState.report.metadataRows.map((row) => (
                    <div
                      key={row.field}
                      className="flex justify-between gap-2 py-0.5 border-b border-slate-200/60 last:border-b-0"
                    >
                      <span className="font-semibold text-slate-600">{row.field}</span>
                      <span className="font-mono text-[#102B46] text-right">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section B: Methodology */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-[#102B46]">
                  B. Methodology &amp; References
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {reportPreviewState.report.methodologyItems.map((m) => (
                    <div
                      key={m.title}
                      className="rounded-xl border border-slate-200 p-3 bg-white"
                    >
                      <div className="font-bold text-[#102B46]">{m.title}</div>
                      <p className="text-slate-600 mt-0.5 leading-relaxed">{m.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sections D, E, F Tables */}
              {[
                {
                  code: 'D',
                  heading: 'D. Raw Observations & Field Inputs',
                  tables: reportPreviewState.report.observationTables,
                },
                {
                  code: 'E',
                  heading: 'E. Computed Coordinates & Geometry',
                  tables: reportPreviewState.report.resultTables,
                },
                {
                  code: 'F',
                  heading: 'F. Field Stakeout Guidance',
                  tables: reportPreviewState.report.adjustmentTables,
                },
              ].map((sec) =>
                sec.tables.length > 0 ? (
                  <div key={sec.code} className="space-y-2.5">
                    <h4 className="text-sm font-bold text-[#102B46]">{sec.heading}</h4>
                    {sec.tables.map((tbl) => (
                      <div
                        key={tbl.id}
                        className="rounded-xl border border-slate-200 overflow-hidden"
                      >
                        <div className="px-3 py-2 bg-[#F8FAFC] border-b border-slate-200 font-semibold text-[#102B46]">
                          {tbl.caption}
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-[#102B46] text-white">
                                {tbl.columns.map((col) => (
                                  <th
                                    key={col}
                                    className="px-3 py-2 font-semibold whitespace-nowrap"
                                  >
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {tbl.rows.map((row, idx) => (
                                <tr
                                  key={`${tbl.id}-r-${idx}`}
                                  className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]'}
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={`${tbl.id}-r-${idx}-c-${cIdx}`}
                                      className="px-3 py-2 border-t border-slate-100 font-mono text-[#102B46]"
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
                    ))}
                  </div>
                ) : null
              )}

              {/* Section G: Diagrams */}
              {reportPreviewState.report.diagrams.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold text-[#102B46]">
                    G. Setting-Out Schematic Diagram
                  </h4>
                  {reportPreviewState.report.diagrams.map((diag, idx) => (
                    <ReportDiagramSvg key={`so-prev-diag-${idx}`} diagram={diag} />
                  ))}
                </div>
              )}

              {/* Section H: Summary & Warnings */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-[#102B46]">
                  H. Summary, Warnings &amp; Notes
                </h4>
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {reportPreviewState.report.factualSummaryPoints.map((pt, idx) => (
                      <li key={`sum-${idx}`}>{pt}</li>
                    ))}
                  </ul>
                  {reportPreviewState.report.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900 space-y-1">
                      <div className="font-bold">Warnings &amp; Edge Conditions</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {reportPreviewState.report.warnings.map((w, idx) => (
                          <li key={`warn-${idx}`}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};
