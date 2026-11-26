import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Info,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  COORDINATE_TRANSFORMATION_SCOPE_DISCLAIMER,
  DirectTransformationParameters,
  ParameterEstimationMode,
  SavedComputation,
  SurveyValidationError,
  TRANSFORMATION_METHOD_INFO,
  TransformAdditionalPointInput,
  TransformControlPointInput,
  TransformationInput,
  TransformationMethod,
  TransformationResult,
  calculateCoordinateTransformation,
  exportTransformationToCsv,
  formatDms,
  formatFixedClean,
  formatSignedFixed,
  parseRequiredNumber,
  parseTransformationCsv,
} from '../../domain/surveying/index.ts';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface ControlRowDraft {
  uid: string;
  pointId: string;
  sourceEasting: string;
  sourceNorthing: string;
  targetEasting: string;
  targetNorthing: string;
  weight: string;
}

interface AdditionalRowDraft {
  uid: string;
  pointId: string;
  sourceEasting: string;
  sourceNorthing: string;
}

interface CoordinateTransformScreenProps {
  savedComputations: SavedComputation[];
  initialLoad: {
    input: TransformationInput;
    result: TransformationResult;
  } | null;
  preferences?: CoordovaPreferences;
  onBack?: () => void;
  onSaveTransformation: (
    input: TransformationInput,
    result: TransformationResult
  ) => boolean | void;
}

function makeUid(): string {
  return Math.random().toString(36).slice(2, 9);
}

// Verified 4-point Helmert/Similarity sample:
// True transform: s = 1.000200, theta = +15 deg CCW, TE = 500000, TN = 800000
// Slight realistic +/- 2 mm observation residuals on CP-3 & CP-4
const DEFAULT_CONTROL_ROWS: ControlRowDraft[] = [
  {
    uid: 'cp-1',
    pointId: 'CTRL-01',
    sourceEasting: '100.0000',
    sourceNorthing: '100.0000',
    targetEasting: '500070.7248',
    targetNorthing: '800122.4990',
    weight: '',
  },
  {
    uid: 'cp-2',
    pointId: 'CTRL-02',
    sourceEasting: '500.0000',
    sourceNorthing: '100.0000',
    targetEasting: '500457.1628',
    targetNorthing: '800226.0468',
    weight: '',
  },
  {
    uid: 'cp-3',
    pointId: 'CTRL-03',
    sourceEasting: '500.0000',
    sourceNorthing: '400.0000',
    targetEasting: '500379.4988',
    targetNorthing: '800515.8810',
    weight: '',
  },
  {
    uid: 'cp-4',
    pointId: 'CTRL-04',
    sourceEasting: '100.0000',
    sourceNorthing: '400.0000',
    targetEasting: '499993.0628',
    targetNorthing: '800412.3338',
    weight: '',
  },
];

const DEFAULT_ADDITIONAL_ROWS: AdditionalRowDraft[] = [
  {
    uid: 'pt-1',
    pointId: 'BDY-A',
    sourceEasting: '250.0000',
    sourceNorthing: '220.0000',
  },
  {
    uid: 'pt-2',
    pointId: 'BDY-B',
    sourceEasting: '380.5000',
    sourceNorthing: '310.2500',
  },
];

const METHOD_LIST: TransformationMethod[] = [
  TransformationMethod.HELMERT_SIMILARITY,
  TransformationMethod.AFFINE_2D,
  TransformationMethod.RIGID_TRANSLATION_ROTATION,
  TransformationMethod.TRANSLATION_ONLY,
  TransformationMethod.ROTATION_ONLY,
];

function extractImportableStations(computations: SavedComputation[]) {
  const stations: Array<{ source: string; pointId: string; easting: number; northing: number }> = [];
  for (const c of computations) {
    if (c.type === 'COORDINATE') {
      stations.push({
        source: `Coord (${c.result.startStation}→${c.result.targetStation})`,
        pointId: c.result.targetStation,
        easting: c.result.newEasting,
        northing: c.result.newNorthing,
      });
    } else if (c.type === 'DISTANCE') {
      stations.push(
        {
          source: `Dist (${c.result.pointAName}↔${c.result.pointBName})`,
          pointId: c.result.pointAName,
          easting: c.result.eastingA,
          northing: c.result.northingA,
        },
        {
          source: `Dist (${c.result.pointAName}↔${c.result.pointBName})`,
          pointId: c.result.pointBName,
          easting: c.result.eastingB,
          northing: c.result.northingB,
        }
      );
    } else if (c.type === 'TRAVERSE') {
      for (const row of c.result.schedule) {
        stations.push({
          source: `Traverse: ${c.result.traverseName}`,
          pointId: row.station,
          easting: row.easting,
          northing: row.northing,
        });
      }
    } else if (c.type === 'TRAVERSE_ADJUSTMENT' && c.result.activeAdjustment.applicable) {
      for (const row of c.result.activeAdjustment.schedule) {
        stations.push({
          source: `Adj: ${c.result.projectName}`,
          pointId: row.station,
          easting: row.adjustedEasting,
          northing: row.adjustedNorthing,
        });
      }
    }
  }
  return stations;
}

export const CoordinateTransformScreen: React.FC<CoordinateTransformScreenProps> = ({
  savedComputations,
  initialLoad,
  preferences,
  onBack,
  onSaveTransformation,
}) => {
  const coordPrec = preferences?.coordinatePrecision ?? 4;
  const [transformationName, setTransformationName] = useState('Local Site → Control Grid');
  const [method, setMethod] = useState<TransformationMethod>(
    TransformationMethod.HELMERT_SIMILARITY
  );
  const [estimationMode, setEstimationMode] = useState<ParameterEstimationMode>(
    ParameterEstimationMode.ESTIMATE_FROM_CONTROL
  );
  const [pivotEasting, setPivotEasting] = useState('0');
  const [pivotNorthing, setPivotNorthing] = useState('0');

  // Direct parameters state
  const [dirTransE, setDirTransE] = useState('500000');
  const [dirTransN, setDirTransN] = useState('800000');
  const [dirRotationDeg, setDirRotationDeg] = useState('15');
  const [dirScaleFactor, setDirScaleFactor] = useState('1.0002');
  const [dirA0, setDirA0] = useState('0');
  const [dirA1, setDirA1] = useState('1');
  const [dirA2, setDirA2] = useState('0');
  const [dirB0, setDirB0] = useState('0');
  const [dirB1, setDirB1] = useState('0');
  const [dirB2, setDirB2] = useState('1');

  const [controlRows, setControlRows] = useState<ControlRowDraft[]>(DEFAULT_CONTROL_ROWS);
  const [additionalRows, setAdditionalRows] = useState<AdditionalRowDraft[]>(
    DEFAULT_ADDITIONAL_ROWS
  );

  const [result, setResult] = useState<TransformationResult | null>(null);
  const [lastInput, setLastInput] = useState<TransformationInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // CSV & Project Import UI states
  const [csvModalMode, setCsvModalMode] = useState<'CONTROL' | 'ADDITIONAL' | null>(null);
  const [csvText, setCsvText] = useState('');
  const [csvError, setCsvError] = useState<string | null>(null);
  const [showProjectImport, setShowProjectImport] = useState(false);
  const [showModelDetails, setShowModelDetails] = useState(true);

  const importableStations = useMemo(
    () => extractImportableStations(savedComputations),
    [savedComputations]
  );

  useEffect(() => {
    if (!initialLoad) return;
    const inp = initialLoad.input;
    setTransformationName(inp.transformationName);
    setMethod(inp.method);
    setEstimationMode(inp.estimationMode);
    setPivotEasting(String(inp.pivotEasting ?? 0));
    setPivotNorthing(String(inp.pivotNorthing ?? 0));

    if (inp.directParameters) {
      const dp = inp.directParameters;
      if (dp.translationE !== undefined) setDirTransE(String(dp.translationE));
      if (dp.translationN !== undefined) setDirTransN(String(dp.translationN));
      if (dp.rotationAngleDegrees !== undefined)
        setDirRotationDeg(String(dp.rotationAngleDegrees));
      if (dp.scaleFactor !== undefined) setDirScaleFactor(String(dp.scaleFactor));
      if (dp.affineA0 !== undefined) setDirA0(String(dp.affineA0));
      if (dp.affineA1 !== undefined) setDirA1(String(dp.affineA1));
      if (dp.affineA2 !== undefined) setDirA2(String(dp.affineA2));
      if (dp.affineB0 !== undefined) setDirB0(String(dp.affineB0));
      if (dp.affineB1 !== undefined) setDirB1(String(dp.affineB1));
      if (dp.affineB2 !== undefined) setDirB2(String(dp.affineB2));
    }

    setControlRows(
      inp.controlPoints.map((cp, i) => ({
        uid: `loaded-cp-${i}-${makeUid()}`,
        pointId: cp.pointId,
        sourceEasting: String(cp.sourceEasting),
        sourceNorthing: String(cp.sourceNorthing),
        targetEasting: String(cp.targetEasting),
        targetNorthing: String(cp.targetNorthing),
        weight: cp.weight !== undefined && cp.weight !== null ? String(cp.weight) : '',
      }))
    );
    setAdditionalRows(
      inp.additionalPoints.map((pt, i) => ({
        uid: `loaded-pt-${i}-${makeUid()}`,
        pointId: pt.pointId,
        sourceEasting: String(pt.sourceEasting),
        sourceNorthing: String(pt.sourceNorthing),
      }))
    );
    setResult(initialLoad.result);
    setLastInput(inp);
    setError(null);
    setSavedNotice(false);
  }, [initialLoad]);

  const methodInfo = TRANSFORMATION_METHOD_INFO[method];

  const handleCompute = (e?: React.FormEvent) => {
    e?.preventDefault();
    setSavedNotice(false);
    try {
      const controlPoints: TransformControlPointInput[] = controlRows.map((row, idx) => {
        const label = row.pointId.trim() || `CP-${idx + 1}`;
        const wTrim = row.weight.trim();
        return {
          pointId: label,
          sourceEasting: parseRequiredNumber(row.sourceEasting, `${label} Source Easting`),
          sourceNorthing: parseRequiredNumber(row.sourceNorthing, `${label} Source Northing`),
          targetEasting: parseRequiredNumber(row.targetEasting, `${label} Target Easting`),
          targetNorthing: parseRequiredNumber(row.targetNorthing, `${label} Target Northing`),
          weight: wTrim.length > 0 ? parseRequiredNumber(wTrim, `${label} Weight`) : null,
        };
      });

      const additionalPoints: TransformAdditionalPointInput[] = additionalRows
        .filter(
          (row) =>
            row.pointId.trim() || row.sourceEasting.trim() || row.sourceNorthing.trim()
        )
        .map((row, idx) => {
          const label = row.pointId.trim() || `PT-${idx + 1}`;
          return {
            pointId: label,
            sourceEasting: parseRequiredNumber(row.sourceEasting, `${label} Source Easting`),
            sourceNorthing: parseRequiredNumber(row.sourceNorthing, `${label} Source Northing`),
          };
        });

      const directParameters: DirectTransformationParameters | undefined =
        estimationMode === ParameterEstimationMode.DIRECT_PARAMETERS
          ? {
              translationE: parseRequiredNumber(dirTransE, 'Translation T_E / ΔE'),
              translationN: parseRequiredNumber(dirTransN, 'Translation T_N / ΔN'),
              rotationAngleDegrees: parseRequiredNumber(dirRotationDeg, 'Rotation Angle θ'),
              scaleFactor: parseRequiredNumber(dirScaleFactor, 'Scale Factor s'),
              pivotEasting: parseRequiredNumber(pivotEasting, 'Pivot Easting E₀'),
              pivotNorthing: parseRequiredNumber(pivotNorthing, 'Pivot Northing N₀'),
              affineA0: parseRequiredNumber(dirA0, 'Affine a₀'),
              affineA1: parseRequiredNumber(dirA1, 'Affine a₁'),
              affineA2: parseRequiredNumber(dirA2, 'Affine a₂'),
              affineB0: parseRequiredNumber(dirB0, 'Affine b₀'),
              affineB1: parseRequiredNumber(dirB1, 'Affine b₁'),
              affineB2: parseRequiredNumber(dirB2, 'Affine b₂'),
            }
          : undefined;

      const parsedInput: TransformationInput = {
        transformationName: transformationName.trim() || 'Coordinate Transformation',
        method,
        estimationMode,
        pivotEasting: parseRequiredNumber(pivotEasting || '0', 'Pivot Easting E₀'),
        pivotNorthing: parseRequiredNumber(pivotNorthing || '0', 'Pivot Northing N₀'),
        directParameters,
        controlPoints,
        additionalPoints,
      };

      const computed = calculateCoordinateTransformation(parsedInput);
      setResult(computed);
      setLastInput(parsedInput);
      setError(null);
    } catch (err) {
      if (err instanceof SurveyValidationError) {
        setError(err.message);
      } else {
        setError('Unable to compute transformation. Verify numeric inputs and control geometry.');
      }
      setResult(null);
      setLastInput(null);
    }
  };

  const handleSave = () => {
    if (!result || !lastInput) return;
    const ok = onSaveTransformation(lastInput, result);
    if (ok === false) {
      setSavedNotice(false);
      setError('Could not save Coordinate Transformation to offline browser storage.');
      return;
    }
    setError(null);
    setSavedNotice(true);
  };

  const handleExportCsv = () => {
    if (!result) return;
    const csv = exportTransformationToCsv(result);
    const slug =
      result.transformationName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'coordinate-transformation';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleResetSample = () => {
    setTransformationName('Local Site → Control Grid');
    setMethod(TransformationMethod.HELMERT_SIMILARITY);
    setEstimationMode(ParameterEstimationMode.ESTIMATE_FROM_CONTROL);
    setPivotEasting('0');
    setPivotNorthing('0');
    setControlRows(DEFAULT_CONTROL_ROWS);
    setAdditionalRows(DEFAULT_ADDITIONAL_ROWS);
    setResult(null);
    setLastInput(null);
    setError(null);
    setSavedNotice(false);
  };

  const handleCsvImportSubmit = () => {
    if (!csvModalMode) return;
    try {
      const parsed = parseTransformationCsv(csvText, csvModalMode);
      if (csvModalMode === 'CONTROL') {
        setControlRows(
          parsed.map((p, i) => ({
            uid: `csv-cp-${i}-${makeUid()}`,
            pointId: p.pointId,
            sourceEasting: p.sourceEasting,
            sourceNorthing: p.sourceNorthing,
            targetEasting: p.targetEasting ?? '',
            targetNorthing: p.targetNorthing ?? '',
            weight: p.weight ?? '',
          }))
        );
      } else {
        setAdditionalRows((prev) => [
          ...prev.filter((r) => r.pointId.trim() || r.sourceEasting.trim()),
          ...parsed.map((p, i) => ({
            uid: `csv-pt-${i}-${makeUid()}`,
            pointId: p.pointId,
            sourceEasting: p.sourceEasting,
            sourceNorthing: p.sourceNorthing,
          })),
        ]);
      }
      setCsvModalMode(null);
      setCsvText('');
      setCsvError(null);
    } catch (err) {
      setCsvError(
        err instanceof SurveyValidationError ? err.message : 'Invalid CSV format.'
      );
    }
  };

  const handleCsvFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
        setCsvError(null);
      }
    };
    reader.readAsText(file);
  };

  return (
    <ModuleShell
      moduleNumber={9}
      categoryLabel="Survey Utilities"
      title="Coordinate Transformation"
      description="Estimate 2D Helmert, Affine, Rigid T+R, or independent Translation & Rotation parameters from control pairs, inspect residuals/RMSE, and transform stations."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[9]}
      actions={
        <button
          type="button"
          onClick={handleResetSample}
          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A] transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Load 4-Point Sample</span>
        </button>
      }
    >

      {/* Explicit Coordinate Transformation vs Map Projection Conversion Distinction */}
      <div className="rounded-2xl bg-[#E9F8F5]/75 border border-[#20B89A]/35 p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#18987F] shrink-0 mt-0.5" />
        <div className="text-xs text-[#102B46] leading-relaxed">
          <span className="font-bold">Scope — Coordinate Transformation vs. Map Projection:</span>{' '}
          {COORDINATE_TRANSFORMATION_SCOPE_DISCLAIMER}
        </div>
      </div>

      {/* Configuration & Method Form */}
      <form onSubmit={handleCompute} className="space-y-6">
        <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-6">
              <label
                htmlFor="xform-name"
                className="block text-xs font-semibold text-[#102B46] mb-1"
              >
                Transformation / Job Name
              </label>
              <input
                id="xform-name"
                type="text"
                value={transformationName}
                onChange={(e) => setTransformationName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>

            <div className="lg:col-span-6">
              <div className="text-xs font-semibold text-[#102B46] mb-1">
                Parameter Mode
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEstimationMode(ParameterEstimationMode.ESTIMATE_FROM_CONTROL)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    estimationMode === ParameterEstimationMode.ESTIMATE_FROM_CONTROL
                      ? 'bg-[#102B46] text-white border-[#102B46]'
                      : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#20B89A]'
                  }`}
                >
                  Estimate from Control Pairs
                </button>
                <button
                  type="button"
                  onClick={() => setEstimationMode(ParameterEstimationMode.DIRECT_PARAMETERS)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    estimationMode === ParameterEstimationMode.DIRECT_PARAMETERS
                      ? 'bg-[#102B46] text-white border-[#102B46]'
                      : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#20B89A]'
                  }`}
                >
                  Direct Parameter Input
                </button>
              </div>
            </div>
          </div>

          {/* 5 Transformation Methods Selector */}
          <div>
            <div className="text-xs font-semibold text-[#102B46] mb-2">
              Transformation Model
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {METHOD_LIST.map((m) => {
                const info = TRANSFORMATION_METHOD_INFO[m];
                const active = method === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMethod(m);
                      setError(null);
                    }}
                    className={`text-left rounded-xl border p-3 transition-all ${
                      active
                        ? 'border-[#20B89A] bg-[#E9F8F5]/70 ring-1 ring-[#20B89A]'
                        : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#102B46]">{info.shortTitle}</div>
                    <div className="text-[11px] font-mono text-[#18987F] mt-0.5">
                      {info.parameterCount} params · min {info.minControlPoints} CP
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mathematical Model, DOF, and Assumptions Documentation Card */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#102B46]">
                {methodInfo.title} — Mathematical Model &amp; Assumptions
              </h2>
              <button
                type="button"
                onClick={() => setShowModelDetails((v) => !v)}
                className="text-xs font-semibold text-[#18987F] hover:text-[#102B46]"
              >
                {showModelDetails ? 'Hide details' : 'Show details'}
              </button>
            </div>
            <div className="rounded-lg bg-[#102B46] text-white px-3.5 py-2.5 font-mono text-xs space-y-1 overflow-x-auto">
              {methodInfo.equations.map((eq, idx) => (
                <div key={idx}>{eq}</div>
              ))}
            </div>
            {showModelDetails && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-700 pt-1">
                <div>
                  <span className="font-semibold text-[#102B46]">Required Parameters:</span>{' '}
                  {methodInfo.requiredParametersSummary}
                </div>
                <div>
                  <span className="font-semibold text-[#102B46]">Degrees of Freedom:</span>{' '}
                  {methodInfo.degreesOfFreedomFormula}
                </div>
                <div>
                  <span className="font-semibold text-[#102B46]">Assumptions:</span>{' '}
                  {methodInfo.assumptions}
                </div>
                <div>
                  <span className="font-semibold text-[#102B46]">Limitations:</span>{' '}
                  {methodInfo.limitations}
                </div>
              </div>
            )}
          </div>

          {/* Pivot Point (only for ROTATION_ONLY) */}
          {method === TransformationMethod.ROTATION_ONLY && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[#102B46] mb-1">
                  Rotation Pivot Easting E₀ (m)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={pivotEasting}
                  onChange={(e) => setPivotEasting(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102B46] mb-1">
                  Rotation Pivot Northing N₀ (m)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={pivotNorthing}
                  onChange={(e) => setPivotNorthing(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Direct Parameters Input Form */}
          {estimationMode === ParameterEstimationMode.DIRECT_PARAMETERS && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-[#F8FAFC]/60">
              <div className="text-xs font-bold text-[#102B46]">
                Direct Transformation Parameters ({methodInfo.shortTitle})
              </div>
              {method === TransformationMethod.AFFINE_2D ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    ['a₀ (Shift E)', dirA0, setDirA0],
                    ['a₁ (E coeff)', dirA1, setDirA1],
                    ['a₂ (N coeff)', dirA2, setDirA2],
                    ['b₀ (Shift N)', dirB0, setDirB0],
                    ['b₁ (E coeff)', dirB1, setDirB1],
                    ['b₂ (N coeff)', dirB2, setDirB2],
                  ].map(([lbl, val, setter]) => (
                    <div key={lbl as string}>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {lbl as string}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={val as string}
                        onChange={(e) =>
                          (setter as React.Dispatch<React.SetStateAction<string>>)(e.target.value)
                        }
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {method !== TransformationMethod.ROTATION_ONLY && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Translation T_E / ΔE (m)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={dirTransE}
                          onChange={(e) => setDirTransE(e.target.value)}
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Translation T_N / ΔN (m)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={dirTransN}
                          onChange={(e) => setDirTransN(e.target.value)}
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                        />
                      </div>
                    </>
                  )}
                  {method !== TransformationMethod.TRANSLATION_ONLY && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Rotation θ CCW (°)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={dirRotationDeg}
                        onChange={(e) => setDirRotationDeg(e.target.value)}
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                      />
                    </div>
                  )}
                  {method === TransformationMethod.HELMERT_SIMILARITY && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Scale Factor s
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={dirScaleFactor}
                        onChange={(e) => setDirScaleFactor(e.target.value)}
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Control-Point Pairs Section */}
        <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#102B46]">
                {estimationMode === ParameterEstimationMode.ESTIMATE_FROM_CONTROL
                  ? `Control-Point Pairs (Min ${methodInfo.minControlPoints} required)`
                  : 'Optional Check Control Points (For Residual Evaluation)'}
              </h2>
              <p className="text-xs text-slate-500">
                Enter corresponding Source &amp; Target (Easting, Northing) pairs and optional weights (default 1.0).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCsvModalMode('CONTROL');
                  setCsvText(
                    'CTRL-01, 100, 100, 500070.7248, 800122.4990, 1\nCTRL-02, 500, 100, 500457.1628, 800226.0468, 1\nCTRL-03, 500, 400, 500379.4988, 800515.8810, 1'
                  );
                  setCsvError(null);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setControlRows((prev) => [
                    ...prev,
                    {
                      uid: makeUid(),
                      pointId: `CTRL-0${prev.length + 1}`,
                      sourceEasting: '',
                      sourceNorthing: '',
                      targetEasting: '',
                      targetNorthing: '',
                      weight: '',
                    },
                  ])
                }
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#102B46] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#183B5E]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Control Pair</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-2 font-semibold">Point ID</th>
                  <th className="py-2 px-1.5 font-semibold">Source E (m)</th>
                  <th className="py-2 px-1.5 font-semibold">Source N (m)</th>
                  <th className="py-2 px-1.5 font-semibold">Target E (m)</th>
                  <th className="py-2 px-1.5 font-semibold">Target N (m)</th>
                  <th className="py-2 px-1.5 font-semibold">Weight (Opt)</th>
                  <th className="py-2 pl-1 text-right font-semibold">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {controlRows.map((row) => (
                  <tr key={row.uid}>
                    <td className="py-2 pr-2 min-w-[96px]">
                      <input
                        type="text"
                        value={row.pointId}
                        onChange={(e) =>
                          setControlRows((prev) =>
                            prev.map((r) =>
                              r.uid === row.uid ? { ...r, pointId: e.target.value } : r
                            )
                          )
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#102B46]"
                      />
                    </td>
                    {(
                      [
                        ['sourceEasting', 'Src E'],
                        ['sourceNorthing', 'Src N'],
                        ['targetEasting', 'Tgt E'],
                        ['targetNorthing', 'Tgt N'],
                      ] as const
                    ).map(([field, placeholder]) => (
                      <td key={field} className="py-2 px-1.5 min-w-[120px]">
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder={placeholder}
                          value={row[field]}
                          onChange={(e) =>
                            setControlRows((prev) =>
                              prev.map((r) =>
                                r.uid === row.uid ? { ...r, [field]: e.target.value } : r
                              )
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                        />
                      </td>
                    ))}
                    <td className="py-2 px-1.5 min-w-[82px]">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="1.0"
                        value={row.weight}
                        onChange={(e) =>
                          setControlRows((prev) =>
                            prev.map((r) =>
                              r.uid === row.uid ? { ...r, weight: e.target.value } : r
                            )
                          )
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                      />
                    </td>
                    <td className="py-2 pl-1 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${row.pointId}`}
                        onClick={() =>
                          setControlRows((prev) => prev.filter((r) => r.uid !== row.uid))
                        }
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Additional Points to Transform Section */}
        <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#102B46]">
                Additional Points to Transform
              </h2>
              <p className="text-xs text-slate-500">
                Transform detail points, boundary corners, or stations imported from saved project computations.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {importableStations.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowProjectImport((v) => !v)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#20B89A]/50 bg-[#E9F8F5]/60 text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A]"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#18987F]" />
                  <span>Import from Project ({importableStations.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCsvModalMode('ADDITIONAL');
                  setCsvText('BDY-01, 250.000, 220.000\nBDY-02, 380.500, 310.250');
                  setCsvError(null);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setAdditionalRows((prev) => [
                    ...prev,
                    {
                      uid: makeUid(),
                      pointId: `PT-0${prev.length + 1}`,
                      sourceEasting: '',
                      sourceNorthing: '',
                    },
                  ])
                }
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#102B46] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#183B5E]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Point</span>
              </button>
            </div>
          </div>

          {showProjectImport && importableStations.length > 0 && (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#102B46]">
                  Saved Stations from Modules 1, 3, 4 &amp; 5
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalRows((prev) => [
                      ...prev.filter((r) => r.pointId.trim() || r.sourceEasting.trim()),
                      ...importableStations.map((st, idx) => ({
                        uid: `imp-all-${idx}-${makeUid()}`,
                        pointId: st.pointId,
                        sourceEasting: formatFixedClean(st.easting, Math.max(coordPrec, 4)),
                        sourceNorthing: formatFixedClean(st.northing, Math.max(coordPrec, 4)),
                      })),
                    ]);
                    setShowProjectImport(false);
                  }}
                  className="text-xs font-semibold text-[#18987F] hover:text-[#102B46]"
                >
                  Import All ({importableStations.length})
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {importableStations.map((st, idx) => (
                  <button
                    key={`${st.pointId}-${idx}`}
                    type="button"
                    onClick={() =>
                      setAdditionalRows((prev) => [
                        ...prev.filter((r) => r.pointId.trim() || r.sourceEasting.trim()),
                        {
                          uid: `imp-${idx}-${makeUid()}`,
                          pointId: st.pointId,
                          sourceEasting: formatFixedClean(st.easting, Math.max(coordPrec, 4)),
                          sourceNorthing: formatFixedClean(st.northing, Math.max(coordPrec, 4)),
                        },
                      ])
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-[#102B46] hover:border-[#20B89A]"
                  >
                    + {st.pointId} ({formatFixedClean(st.easting, coordPrec)}, {formatFixedClean(st.northing, coordPrec)})
                  </button>
                ))}
              </div>
            </div>
          )}

          {additionalRows.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-4 text-center text-xs text-slate-500">
              No additional points added. You can still estimate transformation parameters &amp; inspect control residuals, or add points above to transform.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-2 font-semibold">Point ID</th>
                    <th className="py-2 px-1.5 font-semibold">Source Easting (m)</th>
                    <th className="py-2 px-1.5 font-semibold">Source Northing (m)</th>
                    <th className="py-2 pl-1 text-right font-semibold">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {additionalRows.map((row) => (
                    <tr key={row.uid}>
                      <td className="py-2 pr-2 min-w-[110px]">
                        <input
                          type="text"
                          value={row.pointId}
                          onChange={(e) =>
                            setAdditionalRows((prev) =>
                              prev.map((r) =>
                                r.uid === row.uid ? { ...r, pointId: e.target.value } : r
                              )
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#102B46]"
                        />
                      </td>
                      <td className="py-2 px-1.5 min-w-[140px]">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.sourceEasting}
                          onChange={(e) =>
                            setAdditionalRows((prev) =>
                              prev.map((r) =>
                                r.uid === row.uid
                                  ? { ...r, sourceEasting: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                        />
                      </td>
                      <td className="py-2 px-1.5 min-w-[140px]">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.sourceNorthing}
                          onChange={(e) =>
                            setAdditionalRows((prev) =>
                              prev.map((r) =>
                                r.uid === row.uid
                                  ? { ...r, sourceNorthing: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs text-[#102B46]"
                        />
                      </td>
                      <td className="py-2 pl-1 text-right">
                        <button
                          type="button"
                          aria-label={`Remove point ${row.pointId}`}
                          onClick={() =>
                            setAdditionalRows((prev) => prev.filter((r) => r.uid !== row.uid))
                          }
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2.5 text-sm text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#102B46] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#183B5E] transition-colors"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Compute Coordinate Transformation</span>
            </button>
          </div>
        </section>
      </form>

      {/* Computed Results Section */}
      {result && (
        <section className="space-y-6">
          {/* Action & Export Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#18987F]">
                {result.methodInfo.title}
              </div>
              <h2 className="text-lg font-bold text-[#102B46] mt-0.5">
                {result.transformationName}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A]"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#18987F]" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B89A] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#18987F]"
              >
                {savedNotice ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Saved to Project</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save to Project &amp; Reports</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Warnings */}
          {result.warnings.length > 0 && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Geometry &amp; Model Suitability Notices</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-xs text-amber-900">
                {result.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Parameter Estimates & Equations + Accuracy Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-[#102B46] text-white rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="text-xs font-semibold text-[#20B89A] uppercase tracking-wider">
                Transformation Equations &amp; Parameters
              </div>

              <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 font-mono text-xs sm:text-sm space-y-1.5 overflow-x-auto">
                <div>{result.parameters.equationE}</div>
                <div>{result.parameters.equationN}</div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-xs">
                <div className="rounded-xl bg-white/10 p-3">
                  <div className="text-slate-300 text-[11px]">Translation T_E / a₀</div>
                  <div className="text-sm font-bold mt-0.5">
                    {formatFixedClean(result.parameters.a0, coordPrec)} m
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <div className="text-slate-300 text-[11px]">Translation T_N / b₀</div>
                  <div className="text-sm font-bold mt-0.5">
                    {formatFixedClean(result.parameters.b0, coordPrec)} m
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <div className="text-slate-300 text-[11px]">Rotation θ (CCW)</div>
                  <div className="text-sm font-bold mt-0.5">
                    {formatFixedClean(result.parameters.rotationDegrees, 6)}°
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {formatDms(result.parameters.rotationDms)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <div className="text-slate-300 text-[11px]">Scale s_E</div>
                  <div className="text-sm font-bold mt-0.5">
                    {formatFixedClean(result.parameters.scaleE, 7)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <div className="text-slate-300 text-[11px]">Scale s_N</div>
                  <div className="text-sm font-bold mt-0.5">
                    {formatFixedClean(result.parameters.scaleN, 7)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <div className="text-slate-300 text-[11px]">Shear / Ortho Diff</div>
                  <div className="text-sm font-bold mt-0.5">
                    {formatSignedFixed(result.parameters.shearAngleDegrees, 5)}°
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
              <div className="text-xs font-bold text-[#102B46] uppercase tracking-wider">
                Accuracy Statistics &amp; Redundancy
              </div>
              <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
                  <div className="text-slate-500 text-[11px]">Control Pairs / DOF</div>
                  <div className="text-sm font-bold text-[#102B46] mt-0.5">
                    {result.accuracy.controlPointCount} pts ·{' '}
                    {result.accuracy.degreesOfFreedom === null
                      ? 'Direct'
                      : `DOF ${result.accuracy.degreesOfFreedom}`}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
                  <div className="text-slate-500 text-[11px]">Planar RMSE</div>
                  <div className="text-sm font-bold text-[#18987F] mt-0.5">
                    {result.accuracy.rmsePlanar === null
                      ? 'N/A'
                      : `${formatFixedClean(result.accuracy.rmsePlanar, Math.max(coordPrec, 4))} m`}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
                  <div className="text-slate-500 text-[11px]">RMSE Easting</div>
                  <div className="text-sm font-bold text-[#102B46] mt-0.5">
                    {result.accuracy.rmseEasting === null
                      ? 'N/A'
                      : `${formatFixedClean(result.accuracy.rmseEasting, Math.max(coordPrec, 4))} m`}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
                  <div className="text-slate-500 text-[11px]">RMSE Northing</div>
                  <div className="text-sm font-bold text-[#102B46] mt-0.5">
                    {result.accuracy.rmseNorthing === null
                      ? 'N/A'
                      : `${formatFixedClean(result.accuracy.rmseNorthing, Math.max(coordPrec, 4))} m`}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
                  <div className="text-slate-500 text-[11px]">Max Radial Residual</div>
                  <div className="text-sm font-bold text-[#102B46] mt-0.5">
                    {result.accuracy.maxRadialResidual === null
                      ? 'N/A'
                      : `${formatFixedClean(result.accuracy.maxRadialResidual, Math.max(coordPrec, 4))} m (${result.accuracy.maxResidualPointId})`}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
                  <div className="text-slate-500 text-[11px]">Unit Std. Error σ₀</div>
                  <div className="text-sm font-bold text-[#102B46] mt-0.5">
                    {result.accuracy.sigmaUnitWeight === null
                      ? 'DOF ≤ 0'
                      : `${formatFixedClean(result.accuracy.sigmaUnitWeight, Math.max(coordPrec, 4))} m`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Residual Report Table */}
          {result.residuals.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#102B46]">
                  Control-Point Residual Report
                </h3>
                <span className="text-xs font-mono text-slate-500">
                  Residual convention: v = Computed Target − Observed Target
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 font-sans">
                      <th className="py-2 pr-3 font-semibold">Point ID</th>
                      <th className="py-2 px-2 font-semibold">Wt</th>
                      <th className="py-2 px-2 font-semibold">Target E (m)</th>
                      <th className="py-2 px-2 font-semibold">Target N (m)</th>
                      <th className="py-2 px-2 font-semibold">Computed E (m)</th>
                      <th className="py-2 px-2 font-semibold">Computed N (m)</th>
                      <th className="py-2 px-2 font-semibold">v_E (m)</th>
                      <th className="py-2 px-2 font-semibold">v_N (m)</th>
                      <th className="py-2 pl-2 font-semibold">Radial (m)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.residuals.map((row) => (
                      <tr key={row.pointId}>
                        <td className="py-2 pr-3 font-sans font-bold text-[#102B46]">
                          {row.pointId}
                        </td>
                        <td className="py-2 px-2">{formatFixedClean(row.weight, 2)}</td>
                        <td className="py-2 px-2">{formatFixedClean(row.targetEasting, coordPrec)}</td>
                        <td className="py-2 px-2">{formatFixedClean(row.targetNorthing, coordPrec)}</td>
                        <td className="py-2 px-2">{formatFixedClean(row.computedEasting, coordPrec)}</td>
                        <td className="py-2 px-2">{formatFixedClean(row.computedNorthing, coordPrec)}</td>
                        <td className="py-2 px-2">{formatSignedFixed(row.residualEasting, Math.max(coordPrec, 4))}</td>
                        <td className="py-2 px-2">{formatSignedFixed(row.residualNorthing, Math.max(coordPrec, 4))}</td>
                        <td className="py-2 pl-2 font-bold text-[#102B46]">
                          {formatFixedClean(row.radialResidual, Math.max(coordPrec, 4))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Transformed Points Schedule */}
          {result.transformedPoints.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#102B46]">
                  Transformed Coordinate Schedule ({result.transformedPoints.length} points)
                </h3>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="text-xs font-semibold text-[#18987F] inline-flex items-center gap-1 hover:text-[#102B46]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 font-sans">
                      <th className="py-2 pr-3 font-semibold">Point ID</th>
                      <th className="py-2 px-2 font-semibold">Source E (m)</th>
                      <th className="py-2 px-2 font-semibold">Source N (m)</th>
                      <th className="py-2 px-2 font-semibold">Transformed E (m)</th>
                      <th className="py-2 px-2 font-semibold">Transformed N (m)</th>
                      <th className="py-2 px-2 font-semibold">ΔE (m)</th>
                      <th className="py-2 pl-2 font-semibold">ΔN (m)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.transformedPoints.map((pt) => (
                      <tr key={pt.pointId}>
                        <td className="py-2 pr-3 font-sans font-bold text-[#102B46]">
                          {pt.pointId}
                        </td>
                        <td className="py-2 px-2">{formatFixedClean(pt.sourceEasting, coordPrec)}</td>
                        <td className="py-2 px-2">{formatFixedClean(pt.sourceNorthing, coordPrec)}</td>
                        <td className="py-2 px-2 font-bold text-[#18987F]">
                          {formatFixedClean(pt.transformedEasting, coordPrec)}
                        </td>
                        <td className="py-2 px-2 font-bold text-[#18987F]">
                          {formatFixedClean(pt.transformedNorthing, coordPrec)}
                        </td>
                        <td className="py-2 px-2">{formatSignedFixed(pt.deltaE, coordPrec)}</td>
                        <td className="py-2 pl-2">{formatSignedFixed(pt.deltaN, coordPrec)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* CSV Import Modal */}
      {csvModalMode && (
        <div
          className="fixed inset-0 z-50 bg-[#102B46]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setCsvModalMode(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#102B46]">
                {csvModalMode === 'CONTROL'
                  ? 'Import Control-Point Pairs (CSV)'
                  : 'Import Additional Points to Transform (CSV)'}
              </h3>
              <label className="cursor-pointer text-xs font-semibold text-[#18987F] hover:text-[#102B46]">
                Load File
                <input
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleCsvFileUpload(file);
                  }}
                />
              </label>
            </div>
            <p className="text-xs text-slate-600">
              {csvModalMode === 'CONTROL'
                ? 'Columns: PointID, SourceE, SourceN, TargetE, TargetN [, Weight]'
                : 'Columns: PointID, SourceE, SourceN'}
            </p>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] p-3 font-mono text-xs text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
            />
            {csvError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                {csvError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsvModalMode(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCsvImportSubmit}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold"
              >
                Import Rows
              </button>
            </div>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};
