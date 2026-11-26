import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  BookmarkCheck,
  Calculator,
  Check,
  CheckCircle2,
  CopyPlus,
  CornerDownRight,
  Eraser,
  FolderOpen,
  Info,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  LevellingAdjustmentMethod,
  LevellingClosureStatus,
  LevellingInput,
  LevellingMethod,
  LevellingObservationType,
  LevellingResult,
  LevellingUnit,
  SavedComputation,
  SurveyProject,
  formatFixedClean,
  formatLevellingResult,
  formatSignedFixed,
} from '../../domain/surveying/index.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';
import { SavedLevellingRecord } from '../../data/projectStorage.ts';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { LevellingProfileSvg } from '../visualizations/LevellingProfileSvg.tsx';
import {
  LevellingAdjustmentMode,
  LevellingDraft,
  LevellingToleranceMode,
  addTurningPointAndSetup,
  appendObservationRow,
  createClearedLevellingDraft,
  createDraftFromLevellingInput,
  createSampleLevellingDraft,
  evaluateLevellingDraft,
  getLevellingDraftFingerprint,
  removeObservationRow,
  updateObservationRow,
} from './levellingState.ts';

interface ActiveSavedLevellingMeta {
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt?: string;
  snapshotFingerprint: string;
}

interface LevellingScreenProps {
  preferences?: CoordovaPreferences;
  projects?: SurveyProject[];
  activeProjectId?: string;
  savedComputations?: SavedComputation[];
  initialLoad?: {
    token: number;
    record: SavedLevellingRecord;
  } | null;
  onSaveLevelling?: (
    projectId: string,
    input: LevellingInput,
    result: LevellingResult,
    computationName: string,
    adjustmentTolerance?: number | null
  ) => SavedLevellingRecord | null;
  onUpdateLevelling?: (
    recordId: string,
    projectId: string,
    input: LevellingInput,
    result: LevellingResult,
    computationName: string,
    adjustmentTolerance?: number | null
  ) => SavedLevellingRecord | null;
  onDeleteSavedLevelling?: (recordId: string) => boolean | void;
  onBack?: () => void;
}

const INPUT_CLASS =
  'w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20';

const NUM_INPUT_CLASS =
  'w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20';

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

export const LevellingScreen: React.FC<LevellingScreenProps> = ({
  preferences,
  projects = [],
  activeProjectId,
  savedComputations = [],
  initialLoad = null,
  onSaveLevelling,
  onUpdateLevelling,
  onDeleteSavedLevelling,
  onBack,
}) => {
  const rlPrecision = preferences?.coordinatePrecision ?? 4;
  const distPrecision = preferences?.distancePrecision ?? 3;

  const [draft, setDraft] = useState<LevellingDraft>(() =>
    createSampleLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES)
  );
  const [submittedStrict, setSubmittedStrict] = useState(true);
  const [isComputing, setIsComputing] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const [activeRecord, setActiveRecord] = useState<ActiveSavedLevellingMeta | null>(null);
  const [saveName, setSaveName] = useState<string>('Road Corridor Bench Run A-B');
  const [saveProjectId, setSaveProjectId] = useState<string>(
    activeProjectId || projects[0]?.id || 'default-field-survey'
  );
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const savedLevellingRuns = useMemo(
    () =>
      savedComputations.filter(
        (c): c is SavedLevellingRecord => c.type === 'LEVELLING'
      ),
    [savedComputations]
  );

  const applyRecordToWorkspace = (record: SavedLevellingRecord) => {
    const restoredTitle =
      record.title?.trim() ||
      record.input.runName?.trim() ||
      record.result.runName ||
      'Levelling Computation';
    const restoredDraft = createDraftFromLevellingInput(
      record.input,
      restoredTitle,
      record.adjustmentTolerance
    );
    setDraft(restoredDraft);
    setSubmittedStrict(true);
    setConfirmClearOpen(false);
    setActiveRecord({
      id: record.id,
      projectId: record.projectId,
      title: restoredTitle,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      snapshotFingerprint: getLevellingDraftFingerprint(restoredDraft),
    });
    setSaveName(restoredTitle);
    setSaveProjectId(
      projects.some((p) => p.id === record.projectId)
        ? record.projectId
        : activeProjectId || projects[0]?.id || record.projectId
    );
    setSaveNotice(null);
    setSaveError(null);
    setConfirmUpdateOpen(false);
    setConfirmDeleteOpen(false);
  };

  useEffect(() => {
    if (!initialLoad) return;
    applyRecordToWorkspace(initialLoad.record);
  }, [initialLoad]);

  useEffect(() => {
    if (!activeRecord && activeProjectId) {
      setSaveProjectId(activeProjectId);
    }
  }, [activeProjectId, activeRecord]);

  const evaluation = useMemo(
    () => evaluateLevellingDraft(draft, { strictRequired: submittedStrict }),
    [draft, submittedStrict]
  );

  const validInput = evaluation.input;
  const result = evaluation.result;
  const formatted = useMemo(() => {
    if (!result) return null;
    return formatLevellingResult(result, {
      rlPrecision,
      readingPrecision: 3,
      distancePrecision: distPrecision,
      correctionPrecision: Math.max(rlPrecision, 4),
    });
  }, [result, rlPrecision, distPrecision]);

  const unitSym = draft.unit === LevellingUnit.FEET ? 'ft' : 'm';
  const isHiMethod = draft.method === LevellingMethod.HI;

  const resolveProjectId = (): string => {
    if (projects.some((p) => p.id === saveProjectId)) return saveProjectId;
    if (activeProjectId && projects.some((p) => p.id === activeProjectId)) {
      return activeProjectId;
    }
    return projects[0]?.id || 'default-field-survey';
  };

  const resolveProjectName = (projId: string): string => {
    return projects.find((p) => p.id === projId)?.name || 'Selected Project';
  };

  const hasUnsavedChanges = useMemo(() => {
    if (!activeRecord) return false;
    return (
      getLevellingDraftFingerprint(draft) !== activeRecord.snapshotFingerprint ||
      (saveName.trim() || draft.runName.trim()) !== activeRecord.title ||
      resolveProjectId() !== activeRecord.projectId
    );
  }, [activeRecord, draft, saveName, saveProjectId, projects, activeProjectId]);

  const updateDraft = (updater: (prev: LevellingDraft) => LevellingDraft) => {
    setConfirmClearOpen(false);
    setSaveNotice(null);
    setSaveError(null);
    setDraft(updater);
  };

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsComputing(true);
    setSubmittedStrict(true);
    setTimeout(() => setIsComputing(false), 120);
  };

  const handleRequestClear = () => {
    if (draft.rows.length === 0) {
      setDraft((prev) => createClearedLevellingDraft(prev.method, prev.unit));
      setSubmittedStrict(false);
      setActiveRecord(null);
      setSaveName('');
      setSaveNotice(null);
      setSaveError(null);
      return;
    }
    setConfirmClearOpen(true);
  };

  const handleConfirmClear = () => {
    setConfirmClearOpen(false);
    setSubmittedStrict(false);
    setActiveRecord(null);
    setSaveName('');
    setSaveNotice(null);
    setSaveError(null);
    setDraft((prev) => createClearedLevellingDraft(prev.method, prev.unit));
  };

  const handleResetSample = () => {
    setConfirmClearOpen(false);
    setSubmittedStrict(true);
    setActiveRecord(null);
    const sample = createSampleLevellingDraft(draft.method, draft.unit);
    setDraft(sample);
    setSaveName(sample.runName);
    setSaveNotice(null);
    setSaveError(null);
  };

  const handleDetachRecord = () => {
    setActiveRecord(null);
    setSaveNotice('Detached from saved record. Saving now will create a new record.');
    setSaveError(null);
  };

  const validateForSave = (): {
    input: LevellingInput;
    result: LevellingResult;
    name: string;
    projectId: string;
    adjustmentTolerance: number | null;
  } | null => {
    setSubmittedStrict(true);
    const strictEval = evaluateLevellingDraft(draft, { strictRequired: true });
    if (!strictEval.input || !strictEval.result) {
      setSaveError(
        strictEval.errorMessage ||
          'Complete a valid levelling computation before saving to a project.'
      );
      setSaveNotice(null);
      return null;
    }
    if (draft.adjustmentMethod !== 'NONE' && strictEval.adjustmentError) {
      setSaveError(strictEval.adjustmentError);
      setSaveNotice(null);
      return null;
    }
    const cleanName = saveName.trim() || draft.runName.trim();
    if (!cleanName) {
      setSaveError('Please enter a computation name before saving to a project.');
      setSaveNotice(null);
      return null;
    }
    const parsedAdjTol =
      draft.adjustmentMethod !== 'NONE' && draft.adjustmentTolerance.trim() !== ''
        ? Number(draft.adjustmentTolerance.trim())
        : null;
    const adjTol =
      parsedAdjTol !== null && Number.isFinite(parsedAdjTol) && parsedAdjTol >= 0
        ? parsedAdjTol
        : null;

    return {
      input: { ...strictEval.input, runName: cleanName },
      result: { ...strictEval.result, runName: cleanName },
      name: cleanName,
      projectId: resolveProjectId(),
      adjustmentTolerance: adjTol,
    };
  };

  const handleSaveAsNew = () => {
    if (!onSaveLevelling) return;
    const payload = validateForSave();
    if (!payload) return;
    const nextDraft = { ...draft, runName: payload.name };
    const created = onSaveLevelling(
      payload.projectId,
      payload.input,
      payload.result,
      payload.name,
      payload.adjustmentTolerance
    );
    if (!created) {
      setSaveNotice(null);
      setSaveError('Could not save Levelling computation to offline storage.');
      return;
    }
    setDraft(nextDraft);
    setActiveRecord({
      id: created.id,
      projectId: created.projectId,
      title: created.title || payload.name,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
      snapshotFingerprint: getLevellingDraftFingerprint(nextDraft),
    });
    setSaveName(created.title || payload.name);
    setSaveProjectId(created.projectId);
    setSaveError(null);
    setSaveNotice(
      `Saved "${payload.name}" as a new computation in ${resolveProjectName(payload.projectId)}.`
    );
  };

  const handleRequestUpdate = () => {
    if (!activeRecord || !onUpdateLevelling) return;
    const payload = validateForSave();
    if (!payload) return;
    setSaveError(null);
    setConfirmUpdateOpen(true);
  };

  const handleConfirmUpdate = () => {
    if (!activeRecord || !onUpdateLevelling) {
      setConfirmUpdateOpen(false);
      return;
    }
    const payload = validateForSave();
    if (!payload) {
      setConfirmUpdateOpen(false);
      return;
    }
    const nextDraft = { ...draft, runName: payload.name };
    const updated = onUpdateLevelling(
      activeRecord.id,
      payload.projectId,
      payload.input,
      payload.result,
      payload.name,
      payload.adjustmentTolerance
    );
    setConfirmUpdateOpen(false);
    if (updated) {
      setDraft(nextDraft);
      setActiveRecord({
        id: updated.id,
        projectId: updated.projectId,
        title: updated.title || payload.name,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
        snapshotFingerprint: getLevellingDraftFingerprint(nextDraft),
      });
      setSaveName(updated.title || payload.name);
      setSaveProjectId(updated.projectId);
      setSaveError(null);
      setSaveNotice(
        `Updated "${payload.name}" in ${resolveProjectName(payload.projectId)}.`
      );
    } else {
      setSaveError('Original saved record could not be found. Save as a new record instead.');
    }
  };

  const handleConfirmDelete = () => {
    if (!activeRecord || !onDeleteSavedLevelling) {
      setConfirmDeleteOpen(false);
      return;
    }
    const deletedTitle = activeRecord.title;
    const ok = onDeleteSavedLevelling(activeRecord.id);
    setConfirmDeleteOpen(false);
    if (ok === false) {
      setSaveNotice(null);
      setSaveError('Could not delete saved levelling computation from offline storage.');
      return;
    }
    setActiveRecord(null);
    setSaveError(null);
    setSaveNotice(`Deleted saved computation "${deletedTitle}".`);
  };

  const closure = result?.closure ?? null;
  const arithmetic = result?.arithmeticCheck ?? null;
  const adjustment = result?.adjustment ?? null;

  return (
    <ModuleShell
      moduleNumber={12}
      categoryLabel="Advanced Surveying"
      title="Levelling Computation"
      description="Reduce differential levelling runs by Height of Instrument (HI) or Rise and Fall, verify arithmetic checks, inspect closing misclosure, and adjust closed runs."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[12]}
    >
      {/* Active Saved Record Banner */}
      {activeRecord && (
        <div className="mb-5 rounded-2xl border border-[#20B89A]/40 bg-[#E9F8F5]/75 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <BookmarkCheck className="w-4 h-4 text-[#18987F] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#102B46] truncate">
                  Loaded Saved Levelling: {activeRecord.title}
                </span>
                <span
                  className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md ${
                    hasUnsavedChanges
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-white text-[#18987F] border border-[#20B89A]/30'
                  }`}
                >
                  {hasUnsavedChanges ? 'Unsaved Edits' : 'Saved Copy Synced'}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Project:{' '}
                <span className="font-semibold text-[#102B46]">
                  {resolveProjectName(activeRecord.projectId)}
                </span>{' '}
                · Created {formatTimestampDisplay(activeRecord.createdAt)}
                {activeRecord.updatedAt && activeRecord.updatedAt !== activeRecord.createdAt
                  ? ` · Modified ${formatTimestampDisplay(activeRecord.updatedAt)}`
                  : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDetachRecord}
            className="min-h-[34px] px-3 py-1 rounded-xl border border-[#20B89A]/40 bg-white text-[11px] font-semibold text-[#102B46] hover:border-[#102B46] whitespace-nowrap shrink-0"
          >
            New Unlinked Copy
          </button>
        </div>
      )}

      {/* Quick Reload Saved Levelling Runs Strip */}
      {savedLevellingRuns.length > 0 && (
        <div className="mb-5 bg-white rounded-2xl border border-slate-200/90 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#102B46]">
              <FolderOpen className="w-4 h-4 text-[#18987F]" />
              <span>Saved Levelling Runs ({savedLevellingRuns.length})</span>
            </div>
            <span className="text-[11px] text-slate-500">
              Tap a record to restore exact observations &amp; settings
            </span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {savedLevellingRuns.slice(0, 12).map((rec) => {
              const isCurrent = activeRecord?.id === rec.id;
              const label = rec.title?.trim() || rec.result.runName;
              const uSym = rec.result.unit === LevellingUnit.FEET ? 'ft' : 'm';
              const methodShort = rec.result.method === LevellingMethod.HI ? 'HI' : 'Rise/Fall';
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => applyRecordToWorkspace(rec)}
                  className={`shrink-0 text-left rounded-xl border px-3 py-2 transition-colors ${
                    isCurrent
                      ? 'border-[#20B89A] bg-[#E9F8F5] text-[#102B46]'
                      : 'border-slate-200 bg-[#F8FAFC] hover:border-[#20B89A] text-[#102B46]'
                  }`}
                >
                  <div className="text-xs font-bold truncate max-w-[200px]">{label}</div>
                  <div className="text-[10.5px] font-mono tabular-nums text-slate-600 mt-0.5">
                    {methodShort} · {rec.result.groundPointCount} pts · Close{' '}
                    {formatFixedClean(rec.result.finalRl, 3)} {uSym} ·{' '}
                    {resolveProjectName(rec.projectId)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <form onSubmit={handleCalculate} noValidate className="space-y-6">
        {/* ================================================================
            SECTION 1: COMPUTATION SETUP
            ================================================================ */}
        <section
          aria-labelledby="levelling-setup-heading"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 id="levelling-setup-heading" className="text-sm font-bold text-[#102B46]">
                1. Computation Setup
              </h2>
              <p className="text-xs text-slate-500">
                Select reduction method, units, starting benchmark, and optional closing target
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Method Selector */}
              <div
                className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5"
                role="group"
                aria-label="Levelling computation method"
              >
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({ ...p, method: LevellingMethod.HI }))
                  }
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    draft.method === LevellingMethod.HI
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Height of Instrument (HI)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({ ...p, method: LevellingMethod.RISE_AND_FALL }))
                  }
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    draft.method === LevellingMethod.RISE_AND_FALL
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Rise &amp; Fall
                </button>
              </div>

              {/* Unit Selector */}
              <div
                className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5"
                role="group"
                aria-label="Levelling linear unit"
              >
                <button
                  type="button"
                  onClick={() => updateDraft((p) => ({ ...p, unit: LevellingUnit.METRES }))}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    draft.unit === LevellingUnit.METRES
                      ? 'bg-[#20B89A] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Metres (m)
                </button>
                <button
                  type="button"
                  onClick={() => updateDraft((p) => ({ ...p, unit: LevellingUnit.FEET }))}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    draft.unit === LevellingUnit.FEET
                      ? 'bg-[#20B89A] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Feet (ft)
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="lvl-run-name" className="block text-xs font-semibold text-[#102B46] mb-1">
                Levelling Run Name (Optional)
              </label>
              <input
                id="lvl-run-name"
                type="text"
                value={draft.runName}
                onChange={(e) => updateDraft((p) => ({ ...p, runName: e.target.value }))}
                placeholder="e.g. Road Corridor Bench Run A-B"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="lvl-bm-id" className="block text-xs font-semibold text-[#102B46] mb-1">
                Starting Benchmark ID *
              </label>
              <input
                id="lvl-bm-id"
                type="text"
                value={draft.benchmarkId}
                onChange={(e) => updateDraft((p) => ({ ...p, benchmarkId: e.target.value }))}
                placeholder="BM1"
                className={INPUT_CLASS}
              />
              {evaluation.fieldErrors.benchmarkId && (
                <p className="mt-1 text-[11px] font-medium text-rose-700">
                  {evaluation.fieldErrors.benchmarkId}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="lvl-start-rl" className="block text-xs font-semibold text-[#102B46] mb-1">
                Starting Reduced Level ({unitSym}) *
              </label>
              <input
                id="lvl-start-rl"
                type="number"
                step="any"
                inputMode="decimal"
                value={draft.startingRl}
                onChange={(e) => updateDraft((p) => ({ ...p, startingRl: e.target.value }))}
                placeholder="e.g. 100.000"
                className={NUM_INPUT_CLASS}
              />
              {evaluation.fieldErrors.startingRl && (
                <p className="mt-1 text-[11px] font-medium text-rose-700">
                  {evaluation.fieldErrors.startingRl}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="lvl-bm-desc" className="block text-xs font-semibold text-[#102B46] mb-1">
                Benchmark Description
              </label>
              <input
                id="lvl-bm-desc"
                type="text"
                value={draft.benchmarkDescription}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, benchmarkDescription: e.target.value }))
                }
                placeholder="e.g. Concrete Beacon"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="lvl-close-id" className="block text-xs font-semibold text-[#102B46] mb-1">
                Closing Benchmark ID (Optional)
              </label>
              <input
                id="lvl-close-id"
                type="text"
                value={draft.closingBenchmarkId}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, closingBenchmarkId: e.target.value }))
                }
                placeholder="e.g. BM2 or BM1"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="lvl-known-close" className="block text-xs font-semibold text-[#102B46] mb-1">
                Known Closing RL ({unitSym}, Optional)
              </label>
              <input
                id="lvl-known-close"
                type="number"
                step="any"
                inputMode="decimal"
                value={draft.knownClosingRl}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, knownClosingRl: e.target.value }))
                }
                placeholder="Leave blank for open run"
                className={NUM_INPUT_CLASS}
              />
              {evaluation.fieldErrors.knownClosingRl && (
                <p className="mt-1 text-[11px] font-medium text-rose-700">
                  {evaluation.fieldErrors.knownClosingRl}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="lvl-total-len" className="block text-xs font-semibold text-[#102B46] mb-1">
                Total Run Length ({unitSym}, Optional)
              </label>
              <input
                id="lvl-total-len"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                value={draft.totalLevellingLength}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, totalLevellingLength: e.target.value }))
                }
                placeholder="Auto from chainages"
                className={NUM_INPUT_CLASS}
              />
              {evaluation.fieldErrors.totalLevellingLength && (
                <p className="mt-1 text-[11px] font-medium text-rose-700">
                  {evaluation.fieldErrors.totalLevellingLength}
                </p>
              )}
            </div>
          </div>

          {/* Allowable Misclosure Specification (explicit, never fabricated) */}
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label htmlFor="lvl-tol-mode" className="block text-xs font-semibold text-[#102B46] mb-1">
                Allowable Misclosure Spec (Optional)
              </label>
              <select
                id="lvl-tol-mode"
                value={draft.toleranceMode}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    toleranceMode: e.target.value as LevellingToleranceMode,
                  }))
                }
                className={INPUT_CLASS}
              >
                <option value="NONE">None — Report Raw Misclosure Only</option>
                <option value="FIXED">Fixed Maximum Error ({unitSym})</option>
                <option value="K_SQRT_DIST">Distance Formula: k × √K (km)</option>
                <option value="K_SQRT_SETUPS">Setup Formula: k × √n (setups)</option>
              </select>
            </div>

            {draft.toleranceMode !== 'NONE' && (
              <div className="md:col-span-3">
                <label htmlFor="lvl-tol-val" className="block text-xs font-semibold text-[#102B46] mb-1">
                  {draft.toleranceMode === 'FIXED'
                    ? `Max Error (${unitSym})`
                    : `Coefficient k (${unitSym})`}
                </label>
                <input
                  id="lvl-tol-val"
                  type="number"
                  step="any"
                  min="0"
                  value={draft.toleranceValue}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, toleranceValue: e.target.value }))
                  }
                  placeholder={draft.toleranceMode === 'FIXED' ? '0.015' : '0.024'}
                  className={NUM_INPUT_CLASS}
                />
                {evaluation.fieldErrors.toleranceValue && (
                  <p className="mt-1 text-[11px] font-medium text-rose-700">
                    {evaluation.fieldErrors.toleranceValue}
                  </p>
                )}
              </div>
            )}

            {draft.toleranceMode === 'K_SQRT_DIST' && (
              <div className="md:col-span-2">
                <label htmlFor="lvl-tol-km" className="block text-xs font-semibold text-[#102B46] mb-1">
                  K (km, Opt.)
                </label>
                <input
                  id="lvl-tol-km"
                  type="number"
                  step="any"
                  min="0"
                  value={draft.toleranceDistKm}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, toleranceDistKm: e.target.value }))
                  }
                  placeholder="Auto"
                  className={NUM_INPUT_CLASS}
                />
                {evaluation.fieldErrors.toleranceDistKm && (
                  <p className="mt-1 text-[11px] font-medium text-rose-700">
                    {evaluation.fieldErrors.toleranceDistKm}
                  </p>
                )}
              </div>
            )}

            <div className={draft.toleranceMode === 'NONE' ? 'md:col-span-4' : 'md:col-span-3'}>
              <label htmlFor="lvl-arith-tol" className="block text-xs font-semibold text-[#102B46] mb-1">
                Arithmetic Check Tolerance ({unitSym})
              </label>
              <input
                id="lvl-arith-tol"
                type="number"
                step="any"
                min="0"
                value={draft.arithmeticTolerance}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, arithmeticTolerance: e.target.value }))
                }
                placeholder="0.000001"
                className={NUM_INPUT_CLASS}
              />
              {evaluation.fieldErrors.arithmeticTolerance && (
                <p className="mt-1 text-[11px] font-medium text-rose-700">
                  {evaluation.fieldErrors.arithmeticTolerance}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 2: DIGITAL LEVELLING FIELD BOOK (EDITABLE)
            ================================================================ */}
        <section
          aria-labelledby="levelling-fieldbook-heading"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 id="levelling-fieldbook-heading" className="text-sm font-bold text-[#102B46]">
                2. Digital Levelling Field Book
              </h2>
              <p className="text-xs text-slate-500">
                Input staff observations (BS / IS / FS) alongside calculated{' '}
                {isHiMethod ? 'Height of Instrument (HI) & RL' : 'Rise, Fall & RL'}. Turning point transitions link setup FS to next BS.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateDraft((p) => appendObservationRow(p, LevellingObservationType.BS))
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#102B46] hover:border-[#20B89A] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-[#18987F]" />
                <span>Add BS</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  updateDraft((p) => appendObservationRow(p, LevellingObservationType.IS))
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#102B46] hover:border-[#20B89A] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-[#18987F]" />
                <span>Add IS</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  updateDraft((p) => appendObservationRow(p, LevellingObservationType.FS))
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#102B46] hover:border-[#20B89A] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-[#18987F]" />
                <span>Add FS</span>
              </button>
              <button
                type="button"
                onClick={() => updateDraft((p) => addTurningPointAndSetup(p))}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#20B89A]/50 bg-[#E9F8F5] text-xs font-semibold text-[#102B46] hover:border-[#18987F] inline-flex items-center gap-1.5"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#18987F]" />
                <span>Turning Point + New Setup</span>
              </button>
            </div>
          </div>

          {/* Empty State */}
          {draft.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-6 text-center space-y-3">
              <div className="text-sm font-bold text-[#102B46]">
                Field Book Has No Observations Yet
              </div>
              <p className="text-xs text-slate-600 max-w-lg mx-auto">
                Start each instrument setup with a Back Sight (BS) on your benchmark, add any Intermediate Sights (IS), and close with a Fore Sight (FS). Use Turning Point + New Setup to link additional setups.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => appendObservationRow(p, LevellingObservationType.BS))
                  }
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E]"
                >
                  Start Setup 1 with BS
                </button>
                <button
                  type="button"
                  onClick={handleResetSample}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
                >
                  Load Sample Run
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Editable Digital Field Book Table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#102B46] text-white">
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Station / Point ID
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Description
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">
                        BS ({unitSym})
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">
                        IS ({unitSym})
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">
                        FS ({unitSym})
                      </th>
                      {isHiMethod ? (
                        <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right bg-[#183B5E]">
                          HI ({unitSym})
                        </th>
                      ) : (
                        <>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right bg-[#183B5E]">
                            Rise ({unitSym})
                          </th>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right bg-[#183B5E]">
                            Fall ({unitSym})
                          </th>
                        </>
                      )}
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right bg-[#183B5E]">
                        RL ({unitSym})
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Remarks &amp; Dist.
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {draft.rows.map((row, idx) => {
                      const meta = evaluation.rowMetas[idx];
                      const computedPt =
                        result && meta?.computedPointIndex !== null && meta?.computedPointIndex !== undefined
                          ? result.points[meta.computedPointIndex]
                          : null;
                      const isTpLinked = Boolean(meta?.isTurningPointFs || meta?.isTurningPointBs);
                      const ptError = evaluation.fieldErrors[`row:${row.id}:pointId`];
                      const readingError = evaluation.fieldErrors[`row:${row.id}:staffReading`];
                      const chError = evaluation.fieldErrors[`row:${row.id}:chainage`];

                      // Calculated values shown per row:
                      // On linked BS of a TP, show the new setup HI (in HI mode) and clear linked TP label;
                      // On FS of a TP, show the computed RL (and Rise/Fall).
                      const showHiValue =
                        isHiMethod && computedPt
                          ? row.observationType === LevellingObservationType.BS
                            ? formatFixedClean(computedPt.heightOfInstrument ?? 0, rlPrecision)
                            : row.observationType === LevellingObservationType.IS && computedPt.heightOfInstrument !== null
                              ? formatFixedClean(computedPt.heightOfInstrument, rlPrecision)
                              : '—'
                          : '—';

                      const showRiseValue =
                        !isHiMethod && computedPt && row.observationType !== LevellingObservationType.BS && computedPt.rise !== null
                          ? formatFixedClean(computedPt.rise, 3)
                          : '—';
                      const showFallValue =
                        !isHiMethod && computedPt && row.observationType !== LevellingObservationType.BS && computedPt.fall !== null
                          ? formatFixedClean(computedPt.fall, 3)
                          : '—';
                      const showRlValue =
                        computedPt
                          ? formatFixedClean(computedPt.reducedLevel, rlPrecision)
                          : '—';

                      return (
                        <tr
                          key={row.id}
                          className={
                            isTpLinked
                              ? 'bg-[#E9F8F5]/55'
                              : idx % 2 === 0
                                ? 'bg-white'
                                : 'bg-[#F8FAFC]/70'
                          }
                        >
                          {/* Station / Point ID */}
                          <td className="p-2 align-top min-w-[130px]">
                            <div className="flex items-center gap-1.5">
                              {meta?.isTurningPointBs && (
                                <CornerDownRight
                                  className="w-3.5 h-3.5 text-[#18987F] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <input
                                type="text"
                                aria-label={`Row ${idx + 1} Point ID`}
                                value={row.pointId}
                                onChange={(e) =>
                                  updateDraft((p) =>
                                    updateObservationRow(p, row.id, { pointId: e.target.value })
                                  )
                                }
                                placeholder="Point ID"
                                className="w-full min-h-[34px] px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                              />
                            </div>
                            <div className="mt-1 flex items-center gap-1">
                              <select
                                aria-label={`Row ${idx + 1} Sight Type`}
                                value={row.observationType}
                                onChange={(e) =>
                                  updateDraft((p) =>
                                    updateObservationRow(p, row.id, {
                                      observationType: e.target.value as LevellingObservationType,
                                    })
                                  )
                                }
                                className="px-1.5 py-0.5 rounded border border-slate-200 bg-[#F8FAFC] text-[10.5px] font-semibold text-[#102B46]"
                              >
                                <option value={LevellingObservationType.BS}>BS</option>
                                <option value={LevellingObservationType.IS}>IS</option>
                                <option value={LevellingObservationType.FS}>FS</option>
                              </select>
                              <span className="text-[10.5px] font-medium text-slate-500">
                                Setup {meta?.setupNumber ?? 1}
                              </span>
                            </div>
                            {ptError && (
                              <div className="text-[10.5px] text-rose-700 mt-0.5">{ptError}</div>
                            )}
                          </td>

                          {/* Description */}
                          <td className="p-2 align-top min-w-[130px]">
                            <input
                              type="text"
                              aria-label={`Row ${idx + 1} Description`}
                              value={row.description}
                              onChange={(e) =>
                                updateDraft((p) =>
                                  updateObservationRow(p, row.id, {
                                    description: e.target.value,
                                  })
                                )
                              }
                              placeholder="Notes"
                              className="w-full min-h-[34px] px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                            />
                          </td>

                          {/* BS Column (input only when type === BS) */}
                          <td className="p-2 align-top min-w-[96px] text-right">
                            {row.observationType === LevellingObservationType.BS ? (
                              <>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  aria-label={`Row ${idx + 1} BS reading`}
                                  value={row.staffReading}
                                  onChange={(e) =>
                                    updateDraft((p) =>
                                      updateObservationRow(p, row.id, {
                                        staffReading: e.target.value,
                                      })
                                    )
                                  }
                                  placeholder="0.000"
                                  className="w-full min-h-[34px] px-2 py-1 rounded-lg border border-[#102B46]/35 bg-white text-right font-mono tabular-nums text-xs text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                                />
                                {readingError && (
                                  <div className="text-[10.5px] text-rose-700 text-left mt-0.5">
                                    {readingError}
                                  </div>
                                )}
                              </>
                            ) : (
                              <span className="inline-block py-2 text-slate-300 font-mono">—</span>
                            )}
                          </td>

                          {/* IS Column */}
                          <td className="p-2 align-top min-w-[96px] text-right">
                            {row.observationType === LevellingObservationType.IS ? (
                              <>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  aria-label={`Row ${idx + 1} IS reading`}
                                  value={row.staffReading}
                                  onChange={(e) =>
                                    updateDraft((p) =>
                                      updateObservationRow(p, row.id, {
                                        staffReading: e.target.value,
                                      })
                                    )
                                  }
                                  placeholder="0.000"
                                  className="w-full min-h-[34px] px-2 py-1 rounded-lg border border-slate-300 bg-white text-right font-mono tabular-nums text-xs text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                                />
                                {readingError && (
                                  <div className="text-[10.5px] text-rose-700 text-left mt-0.5">
                                    {readingError}
                                  </div>
                                )}
                              </>
                            ) : (
                              <span className="inline-block py-2 text-slate-300 font-mono">—</span>
                            )}
                          </td>

                          {/* FS Column */}
                          <td className="p-2 align-top min-w-[96px] text-right">
                            {row.observationType === LevellingObservationType.FS ? (
                              <>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  aria-label={`Row ${idx + 1} FS reading`}
                                  value={row.staffReading}
                                  onChange={(e) =>
                                    updateDraft((p) =>
                                      updateObservationRow(p, row.id, {
                                        staffReading: e.target.value,
                                      })
                                    )
                                  }
                                  placeholder="0.000"
                                  className="w-full min-h-[34px] px-2 py-1 rounded-lg border border-[#18987F]/50 bg-white text-right font-mono tabular-nums text-xs text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                                />
                                {readingError && (
                                  <div className="text-[10.5px] text-rose-700 text-left mt-0.5">
                                    {readingError}
                                  </div>
                                )}
                              </>
                            ) : (
                              <span className="inline-block py-2 text-slate-300 font-mono">—</span>
                            )}
                          </td>

                          {/* Calculated HI OR Rise & Fall */}
                          {isHiMethod ? (
                            <td className="p-2.5 align-top text-right font-mono tabular-nums font-semibold text-[#102B46] bg-slate-50/70 whitespace-nowrap">
                              {showHiValue}
                            </td>
                          ) : (
                            <>
                              <td className="p-2.5 align-top text-right font-mono tabular-nums text-[#18987F] font-semibold bg-slate-50/70 whitespace-nowrap">
                                {showRiseValue}
                              </td>
                              <td className="p-2.5 align-top text-right font-mono tabular-nums text-amber-700 font-semibold bg-slate-50/70 whitespace-nowrap">
                                {showFallValue}
                              </td>
                            </>
                          )}

                          {/* Calculated Reduced Level (RL) */}
                          <td className="p-2.5 align-top text-right font-mono tabular-nums font-bold text-[#102B46] bg-slate-50/90 whitespace-nowrap">
                            {meta?.isTurningPointBs ? (
                              <span className="text-[11px] font-sans font-medium text-[#18987F]">
                                Carried ({showRlValue})
                              </span>
                            ) : (
                              showRlValue
                            )}
                          </td>

                          {/* Remarks + Optional Chainage/Sight Distance + Delete */}
                          <td className="p-2 align-top min-w-[205px]">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="text-[11px] font-medium text-[#102B46]">
                                  {meta?.roleRemark}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    aria-label={`Row ${idx + 1} Chainage`}
                                    value={row.chainage}
                                    onChange={(e) =>
                                      updateDraft((p) =>
                                        updateObservationRow(p, row.id, {
                                          chainage: e.target.value,
                                        })
                                      )
                                    }
                                    placeholder={`Ch (${unitSym})`}
                                    className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-mono tabular-nums text-[#102B46]"
                                  />
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    aria-label={`Row ${idx + 1} Sight Distance`}
                                    value={row.sightDistance}
                                    onChange={(e) =>
                                      updateDraft((p) =>
                                        updateObservationRow(p, row.id, {
                                          sightDistance: e.target.value,
                                        })
                                      )
                                    }
                                    placeholder={`Sight (${unitSym})`}
                                    className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-mono tabular-nums text-[#102B46]"
                                  />
                                </div>
                                {chError && (
                                  <div className="text-[10.5px] text-rose-700">{chError}</div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft((p) => removeObservationRow(p, row.id))
                                }
                                aria-label={`Remove observation ${idx + 1}`}
                                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:border-rose-300 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Row-Card Layout (< md) */}
              <div className="md:hidden space-y-3">
                {draft.rows.map((row, idx) => {
                  const meta = evaluation.rowMetas[idx];
                  const computedPt =
                    result && meta?.computedPointIndex !== null && meta?.computedPointIndex !== undefined
                      ? result.points[meta.computedPointIndex]
                      : null;
                  const isTpLinked = Boolean(meta?.isTurningPointFs || meta?.isTurningPointBs);

                  return (
                    <div
                      key={row.id}
                      className={`rounded-xl border p-3.5 space-y-2.5 ${
                        isTpLinked
                          ? 'border-[#20B89A]/60 bg-[#E9F8F5]/55'
                          : 'border-slate-200 bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-[#102B46]">
                          Row {idx + 1} · Setup {meta?.setupNumber ?? 1} ({row.observationType})
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => removeObservationRow(p, row.id))
                          }
                          aria-label={`Remove observation ${idx + 1}`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-[11px] font-medium text-[#18987F]">
                        {meta?.roleRemark}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Station / Point ID
                          </label>
                          <input
                            type="text"
                            value={row.pointId}
                            onChange={(e) =>
                              updateDraft((p) =>
                                updateObservationRow(p, row.id, { pointId: e.target.value })
                              )
                            }
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Sight Type
                          </label>
                          <select
                            value={row.observationType}
                            onChange={(e) =>
                              updateDraft((p) =>
                                updateObservationRow(p, row.id, {
                                  observationType: e.target.value as LevellingObservationType,
                                })
                              )
                            }
                            className={INPUT_CLASS}
                          >
                            <option value={LevellingObservationType.BS}>BS (Back Sight)</option>
                            <option value={LevellingObservationType.IS}>IS (Interm. Sight)</option>
                            <option value={LevellingObservationType.FS}>FS (Fore Sight)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {row.observationType} Reading ({unitSym})
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={row.staffReading}
                            onChange={(e) =>
                              updateDraft((p) =>
                                updateObservationRow(p, row.id, {
                                  staffReading: e.target.value,
                                })
                              )
                            }
                            className={NUM_INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Chainage ({unitSym})
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={row.chainage}
                            onChange={(e) =>
                              updateDraft((p) =>
                                updateObservationRow(p, row.id, { chainage: e.target.value })
                              )
                            }
                            placeholder="Optional"
                            className={NUM_INPUT_CLASS}
                          />
                        </div>
                      </div>

                      {computedPt && (
                        <div className="pt-2 border-t border-slate-200/80 flex flex-wrap gap-3 text-xs font-mono tabular-nums text-[#102B46]">
                          <span>RL: {formatFixedClean(computedPt.reducedLevel, rlPrecision)} {unitSym}</span>
                          {isHiMethod && computedPt.heightOfInstrument !== null && (
                            <span>HI: {formatFixedClean(computedPt.heightOfInstrument, rlPrecision)}</span>
                          )}
                          {!isHiMethod && computedPt.rise !== null && (
                            <span className="text-[#18987F]">Rise: +{formatFixedClean(computedPt.rise, 3)}</span>
                          )}
                          {!isHiMethod && computedPt.fall !== null && (
                            <span className="text-amber-700">Fall: -{formatFixedClean(computedPt.fall, 3)}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Validation Error Banner */}
          {evaluation.errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <div className="font-bold">Validation Required</div>
                <p className="mt-0.5">{evaluation.errorMessage}</p>
              </div>
            </div>
          )}

          {/* Clear Observations Confirmation Banner */}
          {confirmClearOpen && (
            <div
              role="dialog"
              aria-label="Confirm clear observations"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950"
            >
              <div>
                <div className="font-bold">Clear All Entered Observations?</div>
                <p className="mt-0.5 text-amber-900">
                  This removes all {draft.rows.length} entered field-book rows and clears current computed results.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-[#102B46]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-700 text-white font-semibold hover:bg-rose-800"
                >
                  Confirm Clear
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={isComputing}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold hover:bg-[#183B5E] inline-flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              <Calculator className="w-4 h-4 text-[#20B89A]" />
              <span>{isComputing ? 'Computing...' : 'Compute Reduced Levels'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetSample}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#102B46] hover:border-[#20B89A] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Sample</span>
            </button>
            <button
              type="button"
              onClick={handleRequestClear}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-700 inline-flex items-center gap-1.5"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Clear Observations</span>
            </button>
          </div>
        </section>

        {/* ================================================================
            SECTION 3: COMPUTATION RESULTS & PROFILE
            ================================================================ */}
        {result && formatted && (
          <>
            <section
              aria-labelledby="levelling-results-heading"
              className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 id="levelling-results-heading" className="text-sm font-bold text-[#102B46]">
                    3. Computation Results — {formatted.methodLabel}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {result.setupCount} instrument setup(s) · {result.groundPointCount} unique ground points · {result.observationCount} total staff observations
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#18987F]">
                  {result.totalComputedDistance !== null
                    ? `Total Distance: ${formatFixedClean(result.totalComputedDistance, distPrecision)} ${unitSym}`
                    : 'Cumulative Distance Not Supplied'}
                </span>
              </div>

              {/* KPI Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Starting RL</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                    {formatted.startingRl} {unitSym}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Computed Closing RL</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                    {formatted.finalRl} {unitSym}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Total BS (ΣBS)</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                    {formatted.sumBackSights} {unitSym}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Total FS (ΣFS)</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                    {formatted.sumForeSights} {unitSym}
                  </div>
                </div>
                {!isHiMethod ? (
                  <>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Total Rise (ΣRise)</div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#18987F] mt-0.5">
                        {formatted.sumRises ?? '0.000'} {unitSym}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Total Fall (ΣFall)</div>
                      <div className="text-base font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                        {formatted.sumFalls ?? '0.000'} {unitSym}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Net Elevation Δ</div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                        {formatted.rlDifference} {unitSym}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Ground Points</div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                        {result.groundPointCount} pts
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Unified Ground-Point Reduced Level Schedule (1 row per ground point — TP never duplicated) */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-[#102B46]">
                      <th className="py-2.5 px-3 font-bold">Point ID</th>
                      <th className="py-2.5 px-3 font-bold">Role</th>
                      <th className="py-2.5 px-3 font-bold text-right">BS</th>
                      <th className="py-2.5 px-3 font-bold text-right">IS</th>
                      <th className="py-2.5 px-3 font-bold text-right">FS</th>
                      {isHiMethod ? (
                        <th className="py-2.5 px-3 font-bold text-right">HI ({unitSym})</th>
                      ) : (
                        <>
                          <th className="py-2.5 px-3 font-bold text-right">Rise</th>
                          <th className="py-2.5 px-3 font-bold text-right">Fall</th>
                        </>
                      )}
                      <th className="py-2.5 px-3 font-bold text-right">Unadjusted RL ({unitSym})</th>
                      <th className="py-2.5 px-3 font-bold text-right">Dist. ({unitSym})</th>
                      {adjustment && (
                        <>
                          <th className="py-2.5 px-3 font-bold text-right">Corr. ({unitSym})</th>
                          <th className="py-2.5 px-3 font-bold text-right">Adjusted RL ({unitSym})</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {formatted.points.map((pt, i) => {
                      const rawPt = result.points[i];
                      return (
                        <tr
                          key={`${pt.pointId}-${i}`}
                          className={rawPt.isTurningPoint ? 'bg-[#E9F8F5]/55' : 'bg-white'}
                        >
                          <td className="py-2 px-3 font-bold text-[#102B46]">{pt.pointId}</td>
                          <td className="py-2 px-3 text-slate-600">{pt.roleLabel}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{pt.backSight}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{pt.intermediateSight}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{pt.foreSight}</td>
                          {isHiMethod ? (
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#102B46]">
                              {pt.heightOfInstrument}
                            </td>
                          ) : (
                            <>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#18987F]">
                                {pt.rise}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">
                                {pt.fall}
                              </td>
                            </>
                          )}
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#102B46]">
                            {pt.reducedLevel}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                            {pt.cumulativeDistance}
                          </td>
                          {adjustment && (
                            <>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#18987F]">
                                {pt.correction}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#102B46]">
                                {pt.adjustedRl}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Engine Warnings (non-adjustment general run warnings) */}
              {result.warnings.length > 0 && (
                <div className="space-y-2">
                  {result.warnings.map((w, idx) => (
                    <div
                      key={`${w.code}-${idx}`}
                      className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <div>
                        <span className="font-bold">{w.code}:</span> {w.message}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Optional Longitudinal Levelling Profile */}
            <LevellingProfileSvg result={result} distancePrecision={distPrecision} />

            {/* ================================================================
                SECTION 4: ARITHMETIC CHECKS
                ================================================================ */}
            {arithmetic && (
              <section
                aria-labelledby="levelling-arithmetic-heading"
                className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h2 id="levelling-arithmetic-heading" className="text-sm font-bold text-[#102B46]">
                      4. Arithmetic Checks
                    </h2>
                    <p className="text-xs text-slate-500">
                      Formula: <span className="font-mono font-semibold text-[#102B46]">{arithmetic.primaryCheckFormula}</span>
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      arithmetic.passed ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {arithmetic.passed ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <AlertCircle className="w-4 h-4" />
                    )}
                    <span>{arithmetic.passed ? 'Arithmetic Check Passed' : 'Arithmetic Check Failed'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                    <div className="text-slate-500">ΣBS − ΣFS</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                      {formatted.bsMinusFs} {unitSym}
                    </div>
                  </div>
                  {!isHiMethod && (
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                      <div className="text-slate-500">ΣRise − ΣFall</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                        {formatted.riseMinusFall} {unitSym}
                      </div>
                    </div>
                  )}
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                    <div className="text-slate-500">Last RL − First RL</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                      {formatted.rlDifference} {unitSym}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                    <div className="text-slate-500">Residual / Tolerance</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                      {formatted.arithmeticResidual} / {arithmetic.tolerance}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ================================================================
                SECTION 5: CLOSURE AND ADJUSTMENT
                ================================================================ */}
            {closure && (
              <section
                aria-labelledby="levelling-closure-heading"
                className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h2 id="levelling-closure-heading" className="text-sm font-bold text-[#102B46]">
                      5. Closure &amp; Adjustment
                    </h2>
                    <p className="text-xs text-slate-500">
                      Closing misclosure evaluation and reduced level balancing via Phase 1 adjustLevelling
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#102B46]">
                    Status: {closure.closureStatus}
                  </span>
                </div>

                {/* Closure Diagnostics */}
                {!closure.isClosedRun ? (
                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex items-start gap-2.5 text-xs text-slate-700">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#102B46]" />
                    <div>
                      <div className="font-bold text-[#102B46]">Open Levelling Run</div>
                      <p className="mt-0.5">
                        No known closing Reduced Level was supplied. Misclosure and RL adjustment are unavailable until a known closing benchmark RL is entered.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                        <div className="text-slate-500">Known Closing RL</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                          {formatted.knownClosingRl} {unitSym}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                        <div className="text-slate-500">Closing Error (Comp − Known)</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                          {formatted.closingError} {unitSym}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                        <div className="text-slate-500">Absolute Misclosure</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                          {formatted.absoluteMisclosure} {unitSym}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                        <div className="text-slate-500">Allowable Misclosure</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                          {formatted.allowableMisclosure !== null
                            ? `${formatted.allowableMisclosure} ${unitSym}`
                            : 'Not Specified'}
                        </div>
                      </div>
                    </div>

                    {/* Explicit Status State Banner */}
                    {closure.closureStatus === LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                        <div>
                          <div className="font-bold">Allowable Misclosure Not Specified</div>
                          <p className="mt-0.5">
                            No allowable misclosure specification was supplied; this run is NOT declared compliant with any surveying standard. Select a tolerance mode in Setup to evaluate compliance.
                          </p>
                        </div>
                      </div>
                    )}

                    {(closure.closureStatus === LevellingClosureStatus.EXACT_CLOSURE ||
                      closure.closureStatus === LevellingClosureStatus.WITHIN_TOLERANCE) && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-900">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                        <div>
                          <div className="font-bold">
                            {closure.closureStatus === LevellingClosureStatus.EXACT_CLOSURE
                              ? 'Exact Closure'
                              : 'Within Allowable Misclosure'}
                          </div>
                          {closure.formulaDescription && (
                            <p className="mt-0.5">
                              {closure.formulaDescription} ({closure.parametersUsed})
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {closure.closureStatus === LevellingClosureStatus.EXCEEDS_TOLERANCE && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-900">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <div>
                          <div className="font-bold">Misclosure Exceeds Allowable Limit</div>
                          <p className="mt-0.5">
                            {closure.formulaDescription} ({closure.parametersUsed})
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Adjustment Controls */}
                <div className="pt-3 border-t border-slate-100 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
                    <div>
                      <label htmlFor="lvl-adj-method" className="block text-xs font-semibold text-[#102B46] mb-1">
                        Adjustment Method
                      </label>
                      <select
                        id="lvl-adj-method"
                        value={draft.adjustmentMethod}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            adjustmentMethod: e.target.value as LevellingAdjustmentMode,
                          }))
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="NONE">None (Keep Unadjusted RLs)</option>
                        <option value={LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE}>
                          Proportional to Cumulative Distance
                        </option>
                        <option value={LevellingAdjustmentMethod.EQUAL_STATION}>
                          Equal Station Distribution (Per Setup)
                        </option>
                      </select>
                    </div>

                    {draft.adjustmentMethod !== 'NONE' && (
                      <div>
                        <label htmlFor="lvl-adj-tol" className="block text-xs font-semibold text-[#102B46] mb-1">
                          Closing Verification Tolerance ({unitSym})
                        </label>
                        <input
                          id="lvl-adj-tol"
                          type="number"
                          step="any"
                          min="0"
                          value={draft.adjustmentTolerance}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              adjustmentTolerance: e.target.value,
                            }))
                          }
                          placeholder="0.000001"
                          className={NUM_INPUT_CLASS}
                        />
                      </div>
                    )}
                  </div>

                  {/* Adjustment Refusal / Error (e.g., Open Run or Missing Distances) */}
                  {evaluation.adjustmentError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-900"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                      <div>
                        <div className="font-bold">Adjustment Cannot Be Applied</div>
                        <p className="mt-0.5">{evaluation.adjustmentError}</p>
                      </div>
                    </div>
                  )}

                  {/* Applied Adjustment Results */}
                  {adjustment && (
                    <div className="space-y-4">
                      {adjustment.warnings.map((aw, idx) => (
                        <div
                          key={`${aw.code}-${idx}`}
                          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900"
                        >
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                          <div>
                            <span className="font-bold">{aw.code}:</span> {aw.message}
                          </div>
                        </div>
                      ))}

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                          <div className="text-slate-500">Total Correction</div>
                          <div className="text-sm font-bold font-mono tabular-nums text-[#18987F] mt-0.5">
                            {formatSignedFixed(adjustment.totalCorrection, Math.max(rlPrecision, 4))} {unitSym}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                          <div className="text-slate-500">Adjusted Closing RL</div>
                          <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                            {formatFixedClean(adjustment.adjustedClosingRl, rlPrecision)} {unitSym}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                          <div className="text-slate-500">Post-Adj. Residual</div>
                          <div className="text-sm font-bold font-mono tabular-nums text-[#102B46] mt-0.5">
                            {formatFixedClean(adjustment.residualAfterAdjustment, 6)} {unitSym}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
                          <div className="text-slate-500">Closing Verification</div>
                          <div
                            className={`text-sm font-bold mt-0.5 ${
                              adjustment.adjustmentVerified ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {adjustment.adjustmentVerified ? 'Verified to Known RL' : 'Residual Exceeds Tol.'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </form>

      {/* ================================================================
          SECTION 6: PROJECT PERSISTENCE & SAVED RECORD
          ================================================================ */}
      {(onSaveLevelling || onUpdateLevelling || onDeleteSavedLevelling) && (
        <section
          aria-labelledby="levelling-persistence-heading"
          className="mt-6 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 id="levelling-persistence-heading" className="text-sm font-bold text-[#102B46]">
                6. Project Persistence &amp; Saved Record
              </h2>
              <p className="text-xs text-slate-500">
                Save full-precision setup, observations, tolerance settings, and unadjusted/adjusted RLs offline in any project.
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
                : 'New Computation'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="lvl-save-name"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Computation Name *
              </label>
              <input
                id="lvl-save-name"
                type="text"
                value={saveName}
                onChange={(e) => {
                  setSaveName(e.target.value);
                  setSaveError(null);
                  setSaveNotice(null);
                }}
                placeholder="e.g. Road Corridor Bench Run A-B"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="lvl-save-project"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Associated Project
              </label>
              <select
                id="lvl-save-project"
                value={resolveProjectId()}
                onChange={(e) => {
                  setSaveProjectId(e.target.value);
                  setSaveNotice(null);
                }}
                className={INPUT_CLASS}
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
                  {formatTimestampDisplay(activeRecord.updatedAt || activeRecord.createdAt)}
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
                onClick={handleSaveAsNew}
                disabled={!validInput || !result}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B89A] text-white hover:bg-[#18987F] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>Save to Project</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleSaveAsNew}
                  disabled={!validInput || !result}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#102B46] text-white hover:bg-[#183B5E] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <CopyPlus className="w-4 h-4 text-[#20B89A]" />
                  <span>Save as New</span>
                </button>
                {onUpdateLevelling && (
                  <button
                    type="button"
                    onClick={handleRequestUpdate}
                    disabled={!validInput || !result}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B89A] text-white hover:bg-[#18987F] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span>Update Saved</span>
                  </button>
                )}
                {onDeleteSavedLevelling && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Record</span>
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Overwrite Confirmation Modal */}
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
            <h3 className="text-base font-bold text-[#102B46]">Overwrite Saved Computation?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Update <span className="font-semibold text-[#102B46]">{activeRecord.title}</span> in{' '}
              <span className="font-semibold text-[#102B46]">
                {resolveProjectName(resolveProjectId())}
              </span>
              ? This replaces the previously saved levelling observations and results and updates its modification timestamp. Choose{' '}
              <span className="font-semibold">Save as New</span> if you want to preserve the original record.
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

      {/* Delete Confirmation Modal */}
      {confirmDeleteOpen && activeRecord && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#102B46]">Delete Saved Levelling Run?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Permanently remove <span className="font-semibold text-[#102B46]">{activeRecord.title}</span> from local project storage? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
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
    </ModuleShell>
  );
};
