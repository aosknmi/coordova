import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Download,
  FolderPlus,
  Info,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AREA_UNIT_DEFS,
  AreaConvertUnit,
  AreaVertexInput,
  PolygonAreaInput,
  PolygonAreaResult,
  SavedComputation,
  SurveyValidationError,
  calculatePolygonArea,
  exportPolygonAreaToCsv,
  formatDms,
  formatFixedClean,
  formatSignedFixed,
  parseAreaVerticesCsv,
  parseRequiredNumber,
} from '../../domain/surveying/index.ts';
import { PolygonPlotSvg } from '../visualizations/PolygonPlotSvg.tsx';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface VertexRowDraft {
  uid: string;
  pointId: string;
  easting: string;
  northing: string;
}

interface AreaComputationScreenProps {
  savedComputations: SavedComputation[];
  initialLoad: {
    input: PolygonAreaInput;
    result: PolygonAreaResult;
  } | null;
  preferences?: CoordovaPreferences;
  onBack?: () => void;
  onSaveArea: (input: PolygonAreaInput, result: PolygonAreaResult) => boolean | void;
}

function makeUid(): string {
  return Math.random().toString(36).slice(2, 9);
}

// Verified 5-vertex convex UTM parcel in Anticlockwise (CCW) order
const DEFAULT_VERTICES: VertexRowDraft[] = [
  { uid: 'v-1', pointId: 'B1', easting: '500100.0000', northing: '800200.0000' },
  { uid: 'v-2', pointId: 'B2', easting: '500260.0000', northing: '800200.0000' },
  { uid: 'v-3', pointId: 'B3', easting: '500290.0000', northing: '800310.0000' },
  { uid: 'v-4', pointId: 'B4', easting: '500180.0000', northing: '800370.0000' },
  { uid: 'v-5', pointId: 'B5', easting: '500100.0000', northing: '800330.0000' },
];

const DEFAULT_PARCEL_NAME = 'Parcel Plot 14 — Cadastral Boundary';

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

function buildDefaultResult(displayUnit: AreaConvertUnit = AreaConvertUnit.SQ_METRES): PolygonAreaResult | null {
  try {
    return calculatePolygonArea({
      parcelName: DEFAULT_PARCEL_NAME,
      displayUnit,
      vertices: DEFAULT_VERTICES.map((v) => ({
        pointId: v.pointId,
        easting: Number(v.easting),
        northing: Number(v.northing),
      })),
    });
  } catch {
    return null;
  }
}

export const AreaComputationScreen: React.FC<AreaComputationScreenProps> = ({
  savedComputations,
  initialLoad,
  preferences,
  onBack,
  onSaveArea,
}) => {
  const initialUnit = preferences?.defaultAreaUnit ?? AreaConvertUnit.SQ_METRES;
  const [parcelName, setParcelName] = useState(DEFAULT_PARCEL_NAME);
  const [displayUnit, setDisplayUnit] = useState<AreaConvertUnit>(initialUnit);
  const [rows, setRows] = useState<VertexRowDraft[]>(() => DEFAULT_VERTICES);

  const [lastInput, setLastInput] = useState<PolygonAreaInput | null>(null);
  const [result, setResult] = useState<PolygonAreaResult | null>(() =>
    buildDefaultResult(initialUnit)
  );
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const coordPrec = preferences?.coordinatePrecision ?? 4;
  const distPrec = preferences?.distancePrecision ?? 4;

  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvDraft, setCsvDraft] = useState('');
  const [csvError, setCsvError] = useState<string | null>(null);

  const [showImportPanel, setShowImportPanel] = useState(false);

  useEffect(() => {
    if (!initialLoad) return;
    setParcelName(initialLoad.input.parcelName);
    setDisplayUnit(initialLoad.input.displayUnit ?? AreaConvertUnit.SQ_METRES);
    setRows(
      initialLoad.input.vertices.map((v) => ({
        uid: makeUid(),
        pointId: v.pointId,
        easting: formatFixedClean(v.easting, 4),
        northing: formatFixedClean(v.northing, 4),
      }))
    );
    setLastInput(initialLoad.input);
    setResult(initialLoad.result);
    setError(null);
    setSaveNotice(null);
  }, [initialLoad]);

  // Saved project sources that contain ordered polygon/traverse stations or coordinate points
  const importableSources = useMemo(() => {
    const items: Array<{
      id: string;
      badge: string;
      title: string;
      subtitle: string;
      vertices: Array<{ pointId: string; easting: number; northing: number }>;
    }> = [];

    savedComputations.forEach((comp) => {
      if (comp.type === 'TRAVERSE_ADJUSTMENT' && comp.result.activeAdjustment.applicable) {
        const sched = comp.result.activeAdjustment.schedule;
        if (sched.length >= 3) {
          items.push({
            id: comp.id,
            badge: 'Module 5 · Adjusted Traverse',
            title: comp.result.projectName,
            subtitle: `${sched.length} stations (${comp.result.selectedMethod})`,
            vertices: sched.map((s) => ({
              pointId: s.station,
              easting: s.adjustedEasting,
              northing: s.adjustedNorthing,
            })),
          });
        }
      } else if (comp.type === 'TRAVERSE' && comp.result.schedule.length >= 3) {
        items.push({
          id: comp.id,
          badge: 'Module 4 · Sequential Traverse',
          title: comp.result.traverseName,
          subtitle: `${comp.result.schedule.length} stations`,
          vertices: comp.result.schedule.map((s) => ({
            pointId: s.station,
            easting: s.easting,
            northing: s.northing,
          })),
        });
      } else if (comp.type === 'TRANSFORMATION' && comp.result.transformedPoints.length >= 3) {
        items.push({
          id: comp.id,
          badge: 'Module 9 · Transformed Schedule',
          title: comp.result.transformationName,
          subtitle: `${comp.result.transformedPoints.length} transformed points`,
          vertices: comp.result.transformedPoints.map((pt) => ({
            pointId: pt.pointId,
            easting: pt.transformedEasting,
            northing: pt.transformedNorthing,
          })),
        });
      }
    });

    const coordPts = savedComputations
      .filter(
        (c): c is Extract<SavedComputation, { type: 'COORDINATE' }> => c.type === 'COORDINATE'
      )
      .map((c) => ({
        pointId: c.result.targetStation,
        easting: c.result.newEasting,
        northing: c.result.newNorthing,
      }));
    if (coordPts.length >= 3) {
      items.push({
        id: 'combined-coord-pts',
        badge: 'Module 1 · Coordinate Stations',
        title: 'All Saved Forward Coordinate Targets',
        subtitle: `${coordPts.length} stations in project`,
        vertices: coordPts,
      });
    }

    return items;
  }, [savedComputations]);

  const runComputation = (
    draftRows: VertexRowDraft[] = rows,
    nextUnit: AreaConvertUnit = displayUnit,
    nextName: string = parcelName
  ) => {
    setSaveNotice(null);
    try {
      const vertices: AreaVertexInput[] = draftRows.map((row, idx) => {
        const label = row.pointId.trim() || `P${idx + 1}`;
        return {
          pointId: label,
          easting: parseRequiredNumber(row.easting, `Vertex ${label} Easting`),
          northing: parseRequiredNumber(row.northing, `Vertex ${label} Northing`),
        };
      });

      const input: PolygonAreaInput = {
        parcelName: nextName.trim() || DEFAULT_PARCEL_NAME,
        displayUnit: nextUnit,
        vertices,
      };
      const computed = calculatePolygonArea(input);
      setLastInput(input);
      setResult(computed);
      setError(null);
    } catch (err) {
      if (err instanceof SurveyValidationError) {
        setError(err.message);
      } else {
        setError('Unable to compute polygon area. Verify all coordinates.');
      }
    }
  };

  const handleCalculateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runComputation();
  };

  const handleUnitChange = (nextUnit: AreaConvertUnit) => {
    setDisplayUnit(nextUnit);
    runComputation(rows, nextUnit, parcelName);
  };

  const handleReverseOrder = () => {
    if (rows.length < 2) return;
    // Reverse traversal order keeping Start vertex P1 anchored if desired, or full sequence reversal.
    // Reversing [v0, ...rest.reverse()] keeps P1 as start and flips polygon traversal CW <-> CCW cleanly!
    const [first, ...rest] = rows;
    const reversed = [first, ...rest.reverse()];
    setRows(reversed);
    runComputation(reversed, displayUnit, parcelName);
  };

  const handleAddVertex = () => {
    const nextIdx = rows.length + 1;
    const last = rows[rows.length - 1];
    const nextRow: VertexRowDraft = {
      uid: makeUid(),
      pointId: `B${nextIdx}`,
      easting: last ? last.easting : '500100.0000',
      northing: last ? last.northing : '800200.0000',
    };
    setRows([...rows, nextRow]);
  };

  const handleMoveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const updated = [...rows];
    const [moved] = updated.splice(index, 1);
    updated.splice(target, 0, moved);
    setRows(updated);
    runComputation(updated, displayUnit, parcelName);
  };

  const handleDeleteRow = (uid: string) => {
    if (rows.length <= 3) return;
    const updated = rows.filter((r) => r.uid !== uid);
    setRows(updated);
    runComputation(updated, displayUnit, parcelName);
  };

  const handleRowChange = (uid: string, field: keyof Omit<VertexRowDraft, 'uid'>, value: string) => {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, [field]: value } : r)));
  };

  const handleImportCsv = () => {
    setCsvError(null);
    try {
      const parsed = parseAreaVerticesCsv(csvDraft);
      const nextRows: VertexRowDraft[] = parsed.map((v) => ({
        uid: makeUid(),
        pointId: v.pointId,
        easting: v.easting,
        northing: v.northing,
      }));
      setRows(nextRows);
      setShowCsvPanel(false);
      setCsvDraft('');
      runComputation(nextRows, displayUnit, parcelName);
    } catch (err) {
      if (err instanceof SurveyValidationError) {
        setCsvError(err.message);
      } else {
        setCsvError('Failed to parse CSV vertices.');
      }
    }
  };

  const handleImportProjectSource = (source: (typeof importableSources)[number]) => {
    const nextRows: VertexRowDraft[] = source.vertices.map((v) => ({
      uid: makeUid(),
      pointId: v.pointId,
      easting: formatFixedClean(v.easting, 4),
      northing: formatFixedClean(v.northing, 4),
    }));
    const nextName = `${source.title} — Parcel Area`;
    setParcelName(nextName);
    setRows(nextRows);
    setShowImportPanel(false);
    runComputation(nextRows, displayUnit, nextName);
  };

  const handleResetSample = () => {
    const fresh = DEFAULT_VERTICES.map((v) => ({ ...v, uid: makeUid() }));
    setParcelName(DEFAULT_PARCEL_NAME);
    setDisplayUnit(AreaConvertUnit.SQ_METRES);
    setRows(fresh);
    setError(null);
    setSaveNotice(null);
    runComputation(fresh, AreaConvertUnit.SQ_METRES, DEFAULT_PARCEL_NAME);
  };

  const handleSave = () => {
    if (!result) return;
    const inputToSave: PolygonAreaInput = lastInput ?? {
      parcelName: result.parcelName,
      displayUnit: result.displayUnit,
      vertices: result.vertices,
    };
    const ok = onSaveArea(inputToSave, result);
    if (ok === false) {
      setSaveNotice(null);
      setError('Could not save Polygon Area calculation to offline browser storage.');
      return;
    }
    setError(null);
    setSaveNotice(`Saved "${result.parcelName}" to active project & reports.`);
  };

  const handleExportCsv = () => {
    if (!result) return;
    const csv = exportPolygonAreaToCsv(result);
    const slug =
      result.parcelName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'parcel-area';
    triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${slug}-area.csv`);
  };

  const activeUnitDef = AREA_UNIT_DEFS[displayUnit];
  const displayDecimals =
    displayUnit === AreaConvertUnit.SQ_KILOMETRES ||
    displayUnit === AreaConvertUnit.HECTARES ||
    displayUnit === AreaConvertUnit.ACRES
      ? 6
      : 4;

  return (
    <ModuleShell
      moduleNumber={10}
      categoryLabel="Advanced Surveying"
      title="Area Computation"
      description="Compute planar parcel area, signed orientation (CW / CCW), perimeter, centroid, and multi-unit conversions from ordered Easting/Northing coordinates."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[10]}
      actions={
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetSample}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Sample Parcel</span>
          </button>
          {result && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#102B46] text-white px-4 py-2 text-xs font-semibold hover:bg-[#183B5E] transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save to Project</span>
              </button>
            </>
          )}
        </div>
      }
    >

      {saveNotice && (
        <div className="rounded-xl bg-[#E9F8F5] border border-[#20B89A]/40 px-4 py-3 text-xs font-medium text-[#102B46] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 text-[#18987F]" />
            <span>{saveNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="text-[#18987F] font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Coordinate Schedule Editor */}
        <form
          onSubmit={handleCalculateSubmit}
          noValidate
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="parcel-name" className="block text-xs font-semibold text-[#102B46] mb-1">
                Parcel / Polygon Name
              </label>
              <input
                id="parcel-name"
                type="text"
                value={parcelName}
                onChange={(e) => setParcelName(e.target.value)}
                placeholder="e.g. Lot 14 Boundary"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>

            <div>
              <label htmlFor="area-unit" className="block text-xs font-semibold text-[#102B46] mb-1">
                Primary Display Unit
              </label>
              <select
                id="area-unit"
                value={displayUnit}
                onChange={(e) => handleUnitChange(e.target.value as AreaConvertUnit)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-semibold text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
              >
                {(Object.keys(AREA_UNIT_DEFS) as AreaConvertUnit[]).map((u) => {
                  const def = AREA_UNIT_DEFS[u];
                  return (
                    <option key={u} value={u}>
                      {def.name} ({def.symbol})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Toolbar for Schedule Manipulation & Import */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-xs font-semibold text-[#102B46]">
              Coordinate Schedule ({rows.length} vertices)
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleReverseOrder}
                title="Reverse vertex sequence (flips CW ↔ CCW)"
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#18987F]" />
                <span>Reverse Order</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCsvPanel((v) => !v);
                  setShowImportPanel(false);
                }}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-[#18987F]" />
                <span>Paste CSV</span>
              </button>
              {importableSources.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowImportPanel((v) => !v);
                    setShowCsvPanel(false);
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#102B46] hover:border-[#20B89A] transition-colors"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#18987F]" />
                  <span>From Project</span>
                </button>
              )}
            </div>
          </div>

          {/* CSV Paste Import Drawer */}
          {showCsvPanel && (
            <div className="rounded-xl border border-[#20B89A]/50 bg-[#E9F8F5]/40 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-[#102B46]">
                Paste Coordinates (PointID, Easting, Northing)
              </div>
              <textarea
                rows={4}
                value={csvDraft}
                onChange={(e) => setCsvDraft(e.target.value)}
                placeholder={'P1, 500100.000, 800200.000\nP2, 500260.000, 800200.000\nP3, 500260.000, 800320.000'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-[#102B46] focus:border-[#20B89A] focus:outline-none"
              />
              {csvError && (
                <div className="text-xs text-rose-700 font-medium">{csvError}</div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvPanel(false)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImportCsv}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#102B46] text-white text-xs font-semibold"
                >
                  Load Vertices
                </button>
              </div>
            </div>
          )}

          {/* Import from Project Drawer */}
          {showImportPanel && (
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
              <div className="text-xs font-bold text-[#102B46]">
                Import Vertices from Saved Project Computations
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {importableSources.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => handleImportProjectSource(src)}
                    className="w-full text-left rounded-lg border border-slate-200 bg-white p-2.5 hover:border-[#20B89A] transition-colors"
                  >
                    <div className="text-[11px] font-semibold text-[#18987F]">{src.badge}</div>
                    <div className="text-xs font-bold text-[#102B46]">{src.title}</div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {src.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Dynamic Editable Vertex Schedule */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F3F5F7] text-[11px] font-bold text-[#102B46] border-b border-slate-200">
                  <th className="py-2 px-2.5 w-8">#</th>
                  <th className="py-2 px-2">Vertex ID</th>
                  <th className="py-2 px-2">Easting (m)</th>
                  <th className="py-2 px-2">Northing (m)</th>
                  <th className="py-2 px-2 text-right w-24">Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => (
                  <tr key={row.uid} className="hover:bg-[#F8FAFC]">
                    <td className="py-1.5 px-2.5 text-xs font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        aria-label={`Vertex ${idx + 1} ID`}
                        value={row.pointId}
                        onChange={(e) => handleRowChange(row.uid, 'pointId', e.target.value)}
                        className="w-20 sm:w-24 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="number"
                        step="any"
                        aria-label={`Vertex ${idx + 1} Easting`}
                        value={row.easting}
                        onChange={(e) => handleRowChange(row.uid, 'easting', e.target.value)}
                        className="w-28 sm:w-32 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="number"
                        step="any"
                        aria-label={`Vertex ${idx + 1} Northing`}
                        value={row.northing}
                        onChange={(e) => handleRowChange(row.uid, 'northing', e.target.value)}
                        className="w-28 sm:w-32 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={`Move vertex ${row.pointId} up`}
                          disabled={idx === 0}
                          onClick={() => handleMoveRow(idx, -1)}
                          className="p-1.5 rounded text-slate-500 hover:text-[#102B46] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move vertex ${row.pointId} down`}
                          disabled={idx === rows.length - 1}
                          onClick={() => handleMoveRow(idx, 1)}
                          className="p-1.5 rounded text-slate-500 hover:text-[#102B46] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete vertex ${row.pointId}`}
                          disabled={rows.length <= 3}
                          onClick={() => handleDeleteRow(row.uid)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={handleAddVertex}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#102B46] hover:border-[#20B89A]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Vertex</span>
            </button>
            <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-[#18987F]" />
              <span>
                Boundary closes automatically from{' '}
                <strong className="text-[#102B46]">{rows[rows.length - 1]?.pointId || 'Pn'}</strong>{' '}
                → <strong className="text-[#102B46]">{rows[0]?.pointId || 'P1'}</strong>
              </span>
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-[#102B46] text-white text-sm font-semibold hover:bg-[#183B5E] transition-colors"
          >
            Compute Polygon Area &amp; Perimeter
          </button>
        </form>

        {/* Right Column: Hero Area Metrics + Polygon Plot */}
        <div className="lg:col-span-6 space-y-5">
          {result && (
            <>
              {/* Topology Warning / Notice Banner */}
              {result.warnings.length > 0 && (
                <div
                  role="alert"
                  className={`rounded-2xl border p-4 space-y-1.5 text-xs ${
                    result.isTopologyValid
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        result.isTopologyValid ? 'text-amber-600' : 'text-rose-600'
                      }`}
                    />
                    <span>
                      {result.isTopologyValid
                        ? 'Boundary Input Notice'
                        : 'Polygon Topology Warning — Area May Be Invalid'}
                    </span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1">
                    {result.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Primary Shoelace Output Card */}
              <section className="rounded-2xl bg-[#102B46] text-white p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-[#20B89A]">
                      Coordinate (Shoelace) Result
                    </div>
                    <h2 className="text-lg font-bold text-white mt-0.5">{result.parcelName}</h2>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold ${
                      result.isTopologyValid ? 'text-[#20B89A]' : 'text-rose-300'
                    }`}
                  >
                    {result.isTopologyValid ? 'VALID SIMPLE POLYGON' : 'TOPOLOGY WARNING'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="bg-white/10 rounded-xl p-3.5 border border-white/10">
                    <div className="text-xs text-slate-300">
                      Absolute Area ({activeUnitDef.symbol})
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white mt-1">
                      {formatFixedClean(
                        result.absoluteAreaInDisplayUnit,
                        displayUnit === AreaConvertUnit.SQ_KILOMETRES ||
                          displayUnit === AreaConvertUnit.HECTARES ||
                          displayUnit === AreaConvertUnit.ACRES
                          ? 6
                          : coordPrec
                      )}{' '}
                      <span className="text-sm font-semibold text-[#20B89A]">
                        {activeUnitDef.symbol}
                      </span>
                    </div>
                    {displayUnit !== AreaConvertUnit.SQ_METRES && (
                      <div className="text-xs font-mono tabular-nums text-slate-300 mt-1">
                        {formatFixedClean(result.absoluteAreaSqMetres, coordPrec)} m²
                      </div>
                    )}
                  </div>

                  <div className="bg-white/10 rounded-xl p-3.5 border border-white/10">
                    <div className="text-xs text-slate-300">
                      Signed Area ({activeUnitDef.symbol})
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white mt-1">
                      {formatSignedFixed(
                        result.signedAreaInDisplayUnit,
                        displayUnit === AreaConvertUnit.SQ_KILOMETRES ||
                          displayUnit === AreaConvertUnit.HECTARES ||
                          displayUnit === AreaConvertUnit.ACRES
                          ? 6
                          : coordPrec
                      )}{' '}
                      <span className="text-sm font-semibold text-slate-300">
                        {activeUnitDef.symbol}
                      </span>
                    </div>
                    <div className="text-xs text-[#20B89A] mt-1 font-medium">
                      {result.orientationDescription}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-slate-400 font-sans">Perimeter</div>
                    <div className="text-white font-semibold mt-0.5">
                      {formatFixedClean(result.perimeterMetres, distPrec)} m
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">2 × Signed Area (2A)</div>
                    <div className="text-white font-semibold mt-0.5">
                      {formatSignedFixed(result.twiceSignedAreaSqMetres, coordPrec)} m²
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Centroid E</div>
                    <div className="text-white font-semibold mt-0.5">
                      {result.centroidEasting === null
                        ? 'N/A'
                        : `${formatFixedClean(result.centroidEasting, coordPrec)} m`}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Centroid N</div>
                    <div className="text-white font-semibold mt-0.5">
                      {result.centroidNorthing === null
                        ? 'N/A'
                        : `${formatFixedClean(result.centroidNorthing, coordPrec)} m`}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* Polygon Geometry Visualization */}
          <PolygonPlotSvg result={result} />
        </div>
      </div>

      {/* Bottom Detailed Sections: Multi-Unit Area Conversions & Shoelace Leg Schedule */}
      {result && (
        <div className="space-y-6">
          {/* Converted Area Units */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#102B46]">Area Unit Conversions</h2>
                <p className="text-xs text-slate-500">
                  Exact metric and international surveying equivalents derived from{' '}
                  <span className="font-mono font-semibold text-[#102B46]">
                    {formatFixedClean(result.absoluteAreaSqMetres, coordPrec)} m²
                  </span>
                </p>
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                {result.isConvex ? 'Convex Polygon' : 'Concave / Non-Convex'}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(Object.keys(AREA_UNIT_DEFS) as AreaConvertUnit[]).map((u) => {
                const def = AREA_UNIT_DEFS[u];
                const dec =
                  u === AreaConvertUnit.SQ_KILOMETRES ||
                  u === AreaConvertUnit.HECTARES ||
                  u === AreaConvertUnit.ACRES
                    ? 6
                    : coordPrec;
                const isActive = u === displayUnit;
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => handleUnitChange(u)}
                    className={`text-left rounded-xl border p-3 transition-colors ${
                      isActive
                        ? 'border-[#20B89A] bg-[#E9F8F5]/60'
                        : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#102B46]">{def.name}</span>
                      <span className="font-mono font-bold text-[#18987F]">{def.symbol}</span>
                    </div>
                    <div className="mt-1 text-sm sm:text-base font-bold font-mono tabular-nums text-[#102B46]">
                      {formatFixedClean(result.convertedAreas[u], dec)}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">{def.exactRelation}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Boundary Edge & Shifted Shoelace Breakdown */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#102B46]">
                  Boundary Legs &amp; Coordinate (Shoelace) Schedule
                </h2>
                <p className="text-xs text-slate-500">
                  Origin-shifted cross terms{' '}
                  <span className="font-mono">
                    (uᵢ·vᵢ₊₁ − uᵢ₊₁·vᵢ)
                  </span>{' '}
                  around mean ({formatFixedClean(result.referenceOriginEasting, coordPrec)},{' '}
                  {formatFixedClean(result.referenceOriginNorthing, coordPrec)}) m preserve full double
                  precision.
                </p>
              </div>
              <div className="text-xs font-mono tabular-nums text-[#102B46] font-semibold">
                Σ Length = {formatFixedClean(result.perimeterMetres, distPrec)} m
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F5F7] text-[#102B46] font-bold border-b border-slate-200">
                    <th className="py-2.5 px-3">Edge</th>
                    <th className="py-2.5 px-3">From → To</th>
                    <th className="py-2.5 px-3 text-right">ΔE (m)</th>
                    <th className="py-2.5 px-3 text-right">ΔN (m)</th>
                    <th className="py-2.5 px-3 text-right">Length (m)</th>
                    <th className="py-2.5 px-3">WCB (DMS)</th>
                    <th className="py-2.5 px-3 text-right">Shifted Cross Term (m²)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {result.edges.map((edge) => (
                    <tr
                      key={edge.edgeIndex}
                      className={edge.isClosingEdge ? 'bg-[#E9F8F5]/35' : 'hover:bg-[#F8FAFC]'}
                    >
                      <td className="py-2 px-3 text-slate-600 font-sans font-semibold">
                        {edge.edgeIndex + 1}
                        {edge.isClosingEdge ? ' (Close)' : ''}
                      </td>
                      <td className="py-2 px-3 font-sans font-bold text-[#102B46]">
                        {edge.fromPointId} → {edge.toPointId}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {formatSignedFixed(edge.deltaE, coordPrec)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {formatSignedFixed(edge.deltaN, coordPrec)}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#102B46]">
                        {formatFixedClean(edge.lengthMetres, distPrec)}
                      </td>
                      <td className="py-2 px-3 text-slate-700">{formatDms(edge.wcbDms)}</td>
                      <td className="py-2 px-3 text-right font-semibold text-[#102B46]">
                        {formatSignedFixed(edge.shiftedCrossTerm, coordPrec)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#F3F5F7] border-t border-slate-200 font-mono tabular-nums font-bold text-[#102B46]">
                    <td colSpan={4} className="py-2.5 px-3 font-sans">
                      Totals (Perimeter P &amp; Double Signed Area 2A)
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatFixedClean(result.perimeterMetres, distPrec)} m
                    </td>
                    <td className="py-2.5 px-3 text-right font-sans text-slate-600">
                      Signed A = {formatSignedFixed(result.signedAreaSqMetres, coordPrec)} m²
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#18987F]">
                      2A = {formatSignedFixed(result.twiceSignedAreaSqMetres, coordPrec)} m²
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>
      )}
    </ModuleShell>
  );
};
