import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  Calculator,
  Check,
  CopyPlus,
  Eraser,
  FolderOpen,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  AngleFormat,
  CurveChainageReference,
  HorizontalCurveInput,
  HorizontalCurveResult,
  SavedComputation,
  SurveyProject,
  formatChainageStation,
  formatDms,
  formatFixedClean,
  formatHorizontalCurveResult,
} from '../../domain/surveying/index.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';
import { SavedHorizontalCurveRecord } from '../../data/projectStorage.ts';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { HorizontalCurvePlotSvg } from '../visualizations/HorizontalCurvePlotSvg.tsx';
import {
  HorizontalCurveDraft,
  createClearedHorizontalCurveDraft,
  createDraftFromHorizontalCurveInput,
  createSampleHorizontalCurveDraft,
  evaluateHorizontalCurveDraft,
  switchHorizontalCurveAngleFormat,
} from './horizontalCurveState.ts';

interface ActiveSavedCurveMeta {
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt?: string;
}

interface HorizontalCurveScreenProps {
  preferences?: CoordovaPreferences;
  projects?: SurveyProject[];
  activeProjectId?: string;
  savedComputations?: SavedComputation[];
  initialLoad?: {
    token: number;
    record: SavedHorizontalCurveRecord;
  } | null;
  onSaveCurve?: (
    projectId: string,
    input: HorizontalCurveInput,
    result: HorizontalCurveResult,
    computationName: string
  ) => SavedHorizontalCurveRecord | null;
  onUpdateCurve?: (
    recordId: string,
    projectId: string,
    input: HorizontalCurveInput,
    result: HorizontalCurveResult,
    computationName: string
  ) => SavedHorizontalCurveRecord | null;
  onDeleteSavedCurve?: (recordId: string) => boolean | void;
  onBack?: () => void;
}

const CHAINAGE_REF_OPTIONS: {
  value: CurveChainageReference;
  shortLabel: string;
  helper: string;
}[] = [
  {
    value: CurveChainageReference.PI,
    shortLabel: 'PI (Apex)',
    helper: 'PC = PI − T, PT = PC + L',
  },
  {
    value: CurveChainageReference.PC,
    shortLabel: 'PC (Start)',
    helper: 'PI = PC + T, PT = PC + L',
  },
  {
    value: CurveChainageReference.PT,
    shortLabel: 'PT (End)',
    helper: 'PC = PT − L, PI = PC + T',
  },
];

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

export const HorizontalCurveScreen: React.FC<HorizontalCurveScreenProps> = ({
  preferences,
  projects = [],
  activeProjectId,
  savedComputations = [],
  initialLoad = null,
  onSaveCurve,
  onUpdateCurve,
  onDeleteSavedCurve,
  onBack,
}) => {
  const defaultAngleFormat = preferences?.defaultAngleFormat ?? AngleFormat.DECIMAL;
  const distPrec = preferences?.distancePrecision ?? 4;

  const [draft, setDraft] = useState<HorizontalCurveDraft>(() =>
    createSampleHorizontalCurveDraft(defaultAngleFormat)
  );
  const [submittedStrict, setSubmittedStrict] = useState(false);

  const [activeRecord, setActiveRecord] = useState<ActiveSavedCurveMeta | null>(null);
  const [saveName, setSaveName] = useState<string>('Highway Curve C-01');
  const [saveProjectId, setSaveProjectId] = useState<string>(
    activeProjectId || projects[0]?.id || 'default-field-survey'
  );
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const savedHorizontalCurves = useMemo(
    () =>
      savedComputations.filter(
        (c): c is SavedHorizontalCurveRecord => c.type === 'HORIZONTAL_CURVE'
      ),
    [savedComputations]
  );

  const applyRecordToWorkspace = (record: SavedHorizontalCurveRecord) => {
    const restoredTitle =
      record.title?.trim() ||
      record.input.curveName?.trim() ||
      record.result.curveName ||
      'Simple Circular Curve';
    setDraft(createDraftFromHorizontalCurveInput(record.input, restoredTitle));
    setSubmittedStrict(true);
    setActiveRecord({
      id: record.id,
      projectId: record.projectId,
      title: restoredTitle,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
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
    () => evaluateHorizontalCurveDraft(draft, { strictRequired: submittedStrict }),
    [draft, submittedStrict]
  );

  const validInput = evaluation.input;
  const result = evaluation.result;
  const errorMessage = evaluation.errorMessage;

  const formatted = useMemo(() => {
    if (!result) return null;
    return formatHorizontalCurveResult(result, {
      distancePrecision: distPrec,
      chainagePrecision: distPrec,
      angleDecimalPrecision: 6,
      dmsSecondsPrecision: 2,
    });
  }, [result, distPrec]);

  const updateDraft = (updater: (prev: HorizontalCurveDraft) => HorizontalCurveDraft) => {
    setSubmittedStrict(false);
    setSaveNotice(null);
    setSaveError(null);
    setDraft(updater);
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedStrict(true);
  };

  const handleClear = () => {
    setSubmittedStrict(false);
    setActiveRecord(null);
    setSaveName('');
    setSaveNotice(null);
    setSaveError(null);
    setDraft((prev) =>
      createClearedHorizontalCurveDraft(prev.angleFormat, prev.chainageReference)
    );
  };

  const handleReset = () => {
    setSubmittedStrict(false);
    setActiveRecord(null);
    const sample = createSampleHorizontalCurveDraft(defaultAngleFormat);
    setDraft(sample);
    setSaveName(sample.curveName);
    setSaveNotice(null);
    setSaveError(null);
  };

  const handleDetachRecord = () => {
    setActiveRecord(null);
    setSaveNotice('Detached from saved record. Saving now will create a new record.');
    setSaveError(null);
  };

  const handleAngleFormatChange = (nextFormat: AngleFormat) => {
    setSubmittedStrict(false);
    setSaveNotice(null);
    setDraft((prev) => switchHorizontalCurveAngleFormat(prev, nextFormat));
  };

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

  const validateForSave = (): {
    input: HorizontalCurveInput;
    result: HorizontalCurveResult;
    name: string;
    projectId: string;
  } | null => {
    setSubmittedStrict(true);
    const strictEval = evaluateHorizontalCurveDraft(draft, { strictRequired: true });
    if (!strictEval.input || !strictEval.result) {
      setSaveError(
        strictEval.errorMessage ||
          'Complete a valid horizontal curve computation before saving.'
      );
      setSaveNotice(null);
      return null;
    }
    const cleanName = saveName.trim() || draft.curveName.trim();
    if (!cleanName) {
      setSaveError('Please enter a computation name before saving to a project.');
      setSaveNotice(null);
      return null;
    }
    return {
      input: { ...strictEval.input, curveName: cleanName },
      result: { ...strictEval.result, curveName: cleanName },
      name: cleanName,
      projectId: resolveProjectId(),
    };
  };

  const handleSaveAsNew = () => {
    if (!onSaveCurve) return;
    const payload = validateForSave();
    if (!payload) return;
    const created = onSaveCurve(
      payload.projectId,
      payload.input,
      payload.result,
      payload.name
    );
    if (!created) {
      setSaveNotice(null);
      setSaveError('Could not save Horizontal Curve computation to offline storage.');
      return;
    }
    setActiveRecord({
      id: created.id,
      projectId: created.projectId,
      title: created.title || payload.name,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    });
    setDraft((prev) => ({ ...prev, curveName: payload.name }));
    setSaveError(null);
    setSaveNotice(
      `Saved "${payload.name}" as a new computation in ${resolveProjectName(
        payload.projectId
      )}.`
    );
  };

  const handleRequestUpdate = () => {
    if (!activeRecord || !onUpdateCurve) return;
    const payload = validateForSave();
    if (!payload) return;
    setSaveError(null);
    setConfirmUpdateOpen(true);
  };

  const handleConfirmUpdate = () => {
    if (!activeRecord || !onUpdateCurve) {
      setConfirmUpdateOpen(false);
      return;
    }
    const payload = validateForSave();
    if (!payload) {
      setConfirmUpdateOpen(false);
      return;
    }
    const updated = onUpdateCurve(
      activeRecord.id,
      payload.projectId,
      payload.input,
      payload.result,
      payload.name
    );
    setConfirmUpdateOpen(false);
    if (updated) {
      setActiveRecord({
        id: updated.id,
        projectId: updated.projectId,
        title: updated.title || payload.name,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      });
      setDraft((prev) => ({ ...prev, curveName: payload.name }));
      setSaveError(null);
      setSaveNotice(
        `Updated "${payload.name}" in ${resolveProjectName(payload.projectId)}.`
      );
    } else {
      setSaveError('Original saved record could not be found. Save as a new record instead.');
    }
  };

  const handleConfirmDelete = () => {
    if (!activeRecord || !onDeleteSavedCurve) {
      setConfirmDeleteOpen(false);
      return;
    }
    const deletedTitle = activeRecord.title;
    const ok = onDeleteSavedCurve(activeRecord.id);
    setConfirmDeleteOpen(false);
    if (ok === false) {
      setSaveNotice(null);
      setSaveError('Could not delete saved curve computation from offline storage.');
      return;
    }
    setActiveRecord(null);
    setSaveError(null);
    setSaveNotice(`Deleted saved computation "${deletedTitle}".`);
  };

  const refStation = result?.chainages?.referenceStation ?? null;

  return (
    <ModuleShell
      moduleNumber={11}
      categoryLabel="Advanced Surveying"
      title="Horizontal Curve Computation"
      description="Compute simple circular curve geometric elements (T, L, LC, E, M), PC/PI/PT chainages, and proportional curve geometry from Radius (R) and Intersection Angle (Δ)."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[11]}
    >
      {/* Active Saved Record Banner */}
      {activeRecord && (
        <div className="mb-5 rounded-2xl border border-[#20B89A]/40 bg-[#E9F8F5]/75 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <BookmarkCheck className="w-4 h-4 text-[#18987F] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#102B46] truncate">
                Loaded Saved Curve: {activeRecord.title}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Project: <span className="font-semibold text-[#102B46]">{resolveProjectName(activeRecord.projectId)}</span> · Created{' '}
                {formatTimestampDisplay(activeRecord.createdAt)}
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

      {/* Quick Reload Saved Horizontal Curves Strip */}
      {savedHorizontalCurves.length > 0 && (
        <div className="mb-5 bg-white rounded-2xl border border-slate-200/90 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#102B46]">
              <FolderOpen className="w-4 h-4 text-[#18987F]" />
              <span>Saved Horizontal Curves ({savedHorizontalCurves.length})</span>
            </div>
            <span className="text-[11px] text-slate-500">
              Tap a record to restore exact inputs
            </span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {savedHorizontalCurves.slice(0, 12).map((rec) => {
              const isCurrent = activeRecord?.id === rec.id;
              const label = rec.title?.trim() || rec.result.curveName;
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
                  <div className="text-xs font-bold truncate max-w-[190px]">{label}</div>
                  <div className="text-[10.5px] font-mono tabular-nums text-slate-600 mt-0.5">
                    R {formatFixedClean(rec.result.radius, 2)} m · Δ{' '}
                    {formatFixedClean(rec.result.intersectionAngleDegrees, 2)}° ·{' '}
                    {resolveProjectName(rec.projectId)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleCalculate}
          noValidate
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-[#102B46]">Curve Parameters</h2>
              <p className="text-xs text-slate-500">
                User-supplied design inputs (metres &amp; degrees / DMS)
              </p>
            </div>
            <span className="text-[11px] font-semibold text-[#18987F] bg-[#E9F8F5] px-2.5 py-1 rounded-lg">
              Live Sync
            </span>
          </div>

          {/* Curve Name */}
          <div>
            <label
              htmlFor="hc-curve-name"
              className="block text-xs font-semibold text-[#102B46] mb-1.5"
            >
              Curve Label / Alignment ID (Optional)
            </label>
            <input
              id="hc-curve-name"
              type="text"
              value={draft.curveName}
              onChange={(e) => updateDraft((p) => ({ ...p, curveName: e.target.value }))}
              placeholder="e.g. Highway Curve C-01"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
            />
          </div>

          {/* Radius R */}
          <div>
            <label
              htmlFor="hc-radius"
              className="block text-xs font-semibold text-[#102B46] mb-1.5"
            >
              Curve Radius, R (m) *
            </label>
            <input
              id="hc-radius"
              type="number"
              step="any"
              inputMode="decimal"
              value={draft.radius}
              onChange={(e) => updateDraft((p) => ({ ...p, radius: e.target.value }))}
              placeholder="e.g. 300.0000"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Must be strictly greater than 0 m.
            </p>
          </div>

          {/* Intersection Angle Format Selector + Inputs */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#102B46]">
                Intersection / Deflection Angle, Δ *
              </span>
              <div
                className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5"
                role="group"
                aria-label="Angle format"
              >
                <button
                  type="button"
                  onClick={() => handleAngleFormatChange(AngleFormat.DECIMAL)}
                  className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    draft.angleFormat === AngleFormat.DECIMAL
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Decimal (°)
                </button>
                <button
                  type="button"
                  onClick={() => handleAngleFormatChange(AngleFormat.DMS)}
                  className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    draft.angleFormat === AngleFormat.DMS
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  DMS (° ′ ″)
                </button>
              </div>
            </div>

            {draft.angleFormat === AngleFormat.DECIMAL ? (
              <div>
                <label htmlFor="hc-angle-decimal" className="sr-only">
                  Intersection Angle in Decimal Degrees
                </label>
                <input
                  id="hc-angle-decimal"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={draft.angleDecimal}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, angleDecimal: e.target.value }))
                  }
                  placeholder="e.g. 36.0000"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="hc-dms-deg"
                    className="block text-[11px] font-medium text-slate-500 mb-1"
                  >
                    Degrees (°)
                  </label>
                  <input
                    id="hc-dms-deg"
                    type="number"
                    step="1"
                    inputMode="numeric"
                    value={draft.dmsDeg}
                    onChange={(e) => updateDraft((p) => ({ ...p, dmsDeg: e.target.value }))}
                    placeholder="36"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hc-dms-min"
                    className="block text-[11px] font-medium text-slate-500 mb-1"
                  >
                    Minutes (′)
                  </label>
                  <input
                    id="hc-dms-min"
                    type="number"
                    step="1"
                    inputMode="numeric"
                    value={draft.dmsMin}
                    onChange={(e) => updateDraft((p) => ({ ...p, dmsMin: e.target.value }))}
                    placeholder="0"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hc-dms-sec"
                    className="block text-[11px] font-medium text-slate-500 mb-1"
                  >
                    Seconds (″)
                  </label>
                  <input
                    id="hc-dms-sec"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={draft.dmsSec}
                    onChange={(e) => updateDraft((p) => ({ ...p, dmsSec: e.target.value }))}
                    placeholder="0.00"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
                  />
                </div>
              </div>
            )}
            <p className="text-[11px] text-slate-500">
              Simple circular curves require 0° &lt; Δ &lt; 180°.
            </p>
          </div>

          {/* Optional Chainage Section */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#102B46]">
                Chainage Reference (Optional)
              </span>
              <span className="text-[11px] text-slate-500">Leave blank to omit chainages</span>
            </div>

            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Chainage reference station">
              {CHAINAGE_REF_OPTIONS.map((opt) => {
                const active = draft.chainageReference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({ ...p, chainageReference: opt.value }))
                    }
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#102B46] text-white border-[#102B46]'
                        : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#20B89A]'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="hc-ref-chainage"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                {draft.chainageReference} Reference Chainage (m)
              </label>
              <input
                id="hc-ref-chainage"
                type="number"
                step="any"
                inputMode="decimal"
                value={draft.referenceChainage}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, referenceChainage: e.target.value }))
                }
                placeholder="e.g. 1500.0000 (optional)"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {CHAINAGE_REF_OPTIONS.find((o) => o.value === draft.chainageReference)?.helper}
              </p>
            </div>
          </div>

          {/* Validation Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="submit"
              className="flex-1 min-w-[130px] min-h-[44px] px-4 py-2.5 rounded-xl bg-[#102B46] text-white hover:bg-[#183B5E] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Calculator className="w-4 h-4 text-[#20B89A]" />
              <span>Calculate</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 hover:border-slate-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#20B89A]/40 bg-[#E9F8F5] text-[#18987F] hover:bg-[#D4F3EC] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </form>

        {/* Right: Results & Diagram */}
        <div className="lg:col-span-7 space-y-5">
          {/* Engineering Warnings */}
          {result && result.warnings.length > 0 && (
            <div
              role="status"
              className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Engineering Diagnostics &amp; Warnings</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900/90">
                {result.warnings.map((warn) => (
                  <li key={warn}>{warn}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Curve Geometry Diagram */}
          <HorizontalCurvePlotSvg result={result} distancePrecision={distPrec} />

          {/* Results Card */}
          {result && formatted ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-[#102B46]">{result.curveName}</h2>
                  <p className="text-xs text-slate-500">
                    Full IEEE-754 Double precision internally · Displayed at {distPrec} decimal places
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    User Input
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#E9F8F5] text-[#18987F] border border-[#20B89A]/30">
                    Computed
                  </span>
                </div>
              </div>

              {/* User-Provided Inputs Strip (Distinct from Calculated Outputs) */}
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    Input · Curve Radius (R)
                  </div>
                  <div className="text-sm font-mono tabular-nums font-bold text-[#102B46] mt-0.5">
                    {formatted.radius} m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    Input · Intersection Angle (Δ)
                  </div>
                  <div className="text-sm font-mono tabular-nums font-bold text-[#102B46] mt-0.5">
                    {formatDms(result.intersectionAngleDms, 2)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {formatted.intersectionAngleDecimal}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    Input · Chainage Reference
                  </div>
                  <div className="text-sm font-mono tabular-nums font-bold text-[#102B46] mt-0.5">
                    {result.chainages
                      ? `${result.chainages.referenceStation}: ${formatFixedClean(
                          result.chainages.referenceChainage,
                          distPrec
                        )} m`
                      : 'Omitted'}
                  </div>
                </div>
              </div>

              {/* Calculated Curve Elements Grid */}
              <div>
                <div className="text-xs font-bold text-[#102B46] mb-2.5">
                  Calculated Simple Circular Curve Elements
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-[#20B89A]/30 bg-[#F8FAFC] p-3.5">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Computed · Tangent Length (T)
                    </div>
                    <div className="text-lg font-mono tabular-nums font-bold text-[#102B46] mt-1">
                      {formatted.tangentLength} m
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5">R × tan(Δ/2)</div>
                  </div>

                  <div className="rounded-xl border border-[#20B89A]/30 bg-[#F8FAFC] p-3.5">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Computed · Curve Length (L)
                    </div>
                    <div className="text-lg font-mono tabular-nums font-bold text-[#102B46] mt-1">
                      {formatted.curveLength} m
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5">π × R × Δ / 180</div>
                  </div>

                  <div className="rounded-xl border border-[#20B89A]/30 bg-[#F8FAFC] p-3.5">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Computed · Long Chord (LC)
                    </div>
                    <div className="text-lg font-mono tabular-nums font-bold text-[#102B46] mt-1">
                      {formatted.longChord} m
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5">2R × sin(Δ/2)</div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Computed · External Distance (E)
                    </div>
                    <div className="text-lg font-mono tabular-nums font-bold text-[#102B46] mt-1">
                      {formatted.externalDistance} m
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5">R × [sec(Δ/2) − 1]</div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                    <div className="text-[11px] font-semibold text-[#18987F]">
                      Computed · Middle Ordinate (M)
                    </div>
                    <div className="text-lg font-mono tabular-nums font-bold text-[#102B46] mt-1">
                      {formatted.middleOrdinate} m
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5">R × [1 − cos(Δ/2)]</div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Computed · Tangent Excess (2T − L)
                    </div>
                    <div className="text-lg font-mono tabular-nums font-bold text-[#102B46] mt-1">
                      {formatted.twoTangentMinusCurve} m
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5">(PI + T) − PT check</div>
                  </div>
                </div>
              </div>

              {/* Chainage Schedule */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="text-xs font-bold text-[#102B46]">
                    Station Chainages (PC · PI · PT)
                  </div>
                  {result.chainages && (
                    <span className="text-[11px] font-mono text-[#18987F] font-semibold">
                      {result.chainages.chainageEquationVerified
                        ? '✓ PC + L = PT verified'
                        : 'Check chainage balance'}
                    </span>
                  )}
                </div>

                {result.chainages &&
                formatted.pcChainage &&
                formatted.piChainage &&
                formatted.ptChainage ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        station: CurveChainageReference.PC,
                        title: 'PC Chainage',
                        subtitle: 'Point of Curve',
                        valNum: result.chainages.pcChainage,
                        valStr: formatted.pcChainage,
                      },
                      {
                        station: CurveChainageReference.PI,
                        title: 'PI Chainage',
                        subtitle: 'Point of Intersection',
                        valNum: result.chainages.piChainage,
                        valStr: formatted.piChainage,
                      },
                      {
                        station: CurveChainageReference.PT,
                        title: 'PT Chainage',
                        subtitle: 'Point of Tangent',
                        valNum: result.chainages.ptChainage,
                        valStr: formatted.ptChainage,
                      },
                    ].map((item) => {
                      const isInputRef = refStation === item.station;
                      return (
                        <div
                          key={item.station}
                          className={`rounded-xl border p-3.5 ${
                            isInputRef
                              ? 'border-slate-300 bg-slate-50'
                              : 'border-[#20B89A]/35 bg-[#E9F8F5]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-bold text-[#102B46]">
                              {item.title}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                isInputRef
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-[#20B89A]/20 text-[#18987F]'
                              }`}
                            >
                              {isInputRef ? 'Input' : 'Computed'}
                            </span>
                          </div>
                          <div className="text-base font-mono tabular-nums font-bold text-[#102B46] mt-1">
                            {item.valStr} m
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            Sta. {formatChainageStation(item.valNum, distPrec)} · {item.subtitle}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-3.5 text-xs text-slate-500">
                    No reference chainage provided. Enter an optional PI, PC, or PT chainage to compute station chainages.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-2">
              <p className="text-sm font-bold text-[#102B46]">No curve results computed</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Enter Curve Radius (R) and Intersection Angle (Δ) in Decimal or DMS format, then click Calculate (or click Reset to load the sample curve).
              </p>
            </div>
          )}

          {/* Project Persistence Card */}
          {(onSaveCurve || onUpdateCurve || onDeleteSavedCurve) && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-[#102B46]">
                    Project Persistence &amp; Saved Record
                  </h2>
                  <p className="text-xs text-slate-500">
                    Store full-precision inputs and computed elements offline in any project.
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                    activeRecord
                      ? 'bg-[#E9F8F5] text-[#18987F]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {activeRecord ? 'Editing Saved Record' : 'New Computation'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="hc-save-name"
                    className="block text-xs font-semibold text-[#102B46] mb-1.5"
                  >
                    Computation Name *
                  </label>
                  <input
                    id="hc-save-name"
                    type="text"
                    value={saveName}
                    onChange={(e) => {
                      setSaveName(e.target.value);
                      setSaveError(null);
                      setSaveNotice(null);
                    }}
                    placeholder="e.g. Ramp B-02 Horizontal Curve"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="hc-save-project"
                    className="block text-xs font-semibold text-[#102B46] mb-1.5"
                  >
                    Associated Project
                  </label>
                  <select
                    id="hc-save-project"
                    value={resolveProjectId()}
                    onChange={(e) => {
                      setSaveProjectId(e.target.value);
                      setSaveNotice(null);
                    }}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/20"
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
                    Created: <strong className="text-[#102B46]">{formatTimestampDisplay(activeRecord.createdAt)}</strong>
                  </span>
                  <span>
                    Last Modified: <strong className="text-[#102B46]">{formatTimestampDisplay(activeRecord.updatedAt || activeRecord.createdAt)}</strong>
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
                    {onUpdateCurve && (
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
                    {onDeleteSavedCurve && (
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
            </div>
          )}
        </div>
      </div>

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
              ? This replaces the previously saved parameters and results and updates its modification timestamp. Choose <span className="font-semibold">Save as New</span> if you want to preserve the original record.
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
            <h3 className="text-base font-bold text-[#102B46]">Delete Saved Curve?</h3>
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

