import React, { useEffect, useState } from 'react';
import { AlertCircle, BookmarkCheck, Calculator, RotateCcw } from 'lucide-react';
import {
  DistanceResult,
  SurveyValidationError,
  calculateDistanceAndBearing,
  formatDms,
  formatFixedClean,
  formatQbDecimal,
  formatQbDms,
  formatSignedFixed,
  parseRequiredNumber,
} from '../../domain/surveying/index.ts';
import { VectorPlotSvg } from '../visualizations/VectorPlotSvg.tsx';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface DistanceCalculatorScreenProps {
  initialLoad?: DistanceResult | null;
  preferences?: CoordovaPreferences;
  onBack?: () => void;
  onSaveResult: (result: DistanceResult) => boolean | void;
}

export const DistanceCalculatorScreen: React.FC<DistanceCalculatorScreenProps> = ({
  initialLoad,
  preferences,
  onBack,
  onSaveResult,
}) => {
  const [pointAName, setPointAName] = useState('PT-A');
  const [eastingA, setEastingA] = useState('');
  const [northingA, setNorthingA] = useState('');

  const [pointBName, setPointBName] = useState('PT-B');
  const [eastingB, setEastingB] = useState('');
  const [northingB, setNorthingB] = useState('');

  const [result, setResult] = useState<DistanceResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const coordPrec = preferences?.coordinatePrecision ?? 4;
  const distPrec = preferences?.distancePrecision ?? 4;

  useEffect(() => {
    if (!initialLoad) return;
    setPointAName(initialLoad.pointAName);
    setEastingA(String(initialLoad.eastingA));
    setNorthingA(String(initialLoad.northingA));
    setPointBName(initialLoad.pointBName);
    setEastingB(String(initialLoad.eastingB));
    setNorthingB(String(initialLoad.northingB));
    setResult(initialLoad);
    setErrorMessage(null);
    setSavedNotice(false);
  }, [initialLoad]);

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);

    try {
      const ea = parseRequiredNumber(eastingA, 'Point A Easting', 'eastingA');
      const na = parseRequiredNumber(northingA, 'Point A Northing', 'northingA');
      const eb = parseRequiredNumber(eastingB, 'Point B Easting', 'eastingB');
      const nb = parseRequiredNumber(northingB, 'Point B Northing', 'northingB');

      const computed = calculateDistanceAndBearing({
        pointAName,
        pointBName,
        eastingA: ea,
        northingA: na,
        eastingB: eb,
        northingB: nb,
      });

      setResult(computed);
      setErrorMessage(null);
    } catch (err) {
      setResult(null);
      if (err instanceof SurveyValidationError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to compute distance and bearing. Check coordinate inputs.');
      }
    }
  };

  const handleReset = () => {
    setPointAName('PT-A');
    setEastingA('');
    setNorthingA('');
    setPointBName('PT-B');
    setEastingB('');
    setNorthingB('');
    setResult(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const handleSave = () => {
    if (!result) return;
    const ok = onSaveResult(result);
    if (ok === false) {
      setSavedNotice(false);
      setErrorMessage('Could not save Distance calculation to offline browser storage.');
      return;
    }
    setErrorMessage(null);
    setSavedNotice(true);
  };

  return (
    <ModuleShell
      moduleNumber={3}
      categoryLabel="Basic Surveying Computations"
      title="Distance Calculator"
      description="Calculate horizontal distance, ΔE, ΔN, Whole Circle Bearing, and Quadrantal Bearing from Point A to Point B."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[3]}
    >

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleCalculate}
          noValidate
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
        >
          {/* Point A */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#102B46]">Point A (Origin)</h2>
              <span className="text-xs text-slate-500">Known station</span>
            </div>
            <div>
              <label htmlFor="dist-pa-name" className="block text-xs font-semibold text-[#102B46] mb-1">
                Station Label
              </label>
              <input
                id="dist-pa-name"
                type="text"
                value={pointAName}
                onChange={(e) => setPointAName(e.target.value)}
                placeholder="PT-A"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-medium text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="dist-ea" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Easting EA (m) *
                </label>
                <input
                  id="dist-ea"
                  type="text"
                  inputMode="decimal"
                  value={eastingA}
                  onChange={(e) => setEastingA(e.target.value)}
                  placeholder="e.g. 1250.450"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
              <div>
                <label htmlFor="dist-na" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Northing NA (m) *
                </label>
                <input
                  id="dist-na"
                  type="text"
                  inputMode="decimal"
                  value={northingA}
                  onChange={(e) => setNorthingA(e.target.value)}
                  placeholder="e.g. 3400.120"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Point B */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#102B46]">Point B (Target)</h2>
              <span className="text-xs text-slate-500">Destination station</span>
            </div>
            <div>
              <label htmlFor="dist-pb-name" className="block text-xs font-semibold text-[#102B46] mb-1">
                Station Label
              </label>
              <input
                id="dist-pb-name"
                type="text"
                value={pointBName}
                onChange={(e) => setPointBName(e.target.value)}
                placeholder="PT-B"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-medium text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="dist-eb" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Easting EB (m) *
                </label>
                <input
                  id="dist-eb"
                  type="text"
                  inputMode="decimal"
                  value={eastingB}
                  onChange={(e) => setEastingB(e.target.value)}
                  placeholder="e.g. 1395.820"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
              <div>
                <label htmlFor="dist-nb" className="block text-xs font-semibold text-[#102B46] mb-1">
                  Northing NB (m) *
                </label>
                <input
                  id="dist-nb"
                  type="text"
                  inputMode="decimal"
                  value={northingB}
                  onChange={(e) => setNorthingB(e.target.value)}
                  placeholder="e.g. 3280.600"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 flex items-start gap-2.5 text-sm text-rose-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B46] text-white text-sm font-semibold px-5 py-3 hover:bg-[#183B5E] active:scale-[0.99] transition-all"
            >
              <Calculator className="w-4 h-4" />
              <span>Calculate</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-[#2B3440] text-sm font-semibold px-5 py-3 hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          </div>
        </form>

        {/* Right: Results + SVG Plot */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-[#102B46]">Inverse Join Result</h2>
              {result && (
                <span className="text-xs font-mono text-[#18987F] font-semibold">
                  {result.pointAName} → {result.pointBName}
                </span>
              )}
            </div>

            {!result ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-6 text-center">
                <p className="text-sm font-medium text-[#2B3440]">Awaiting Calculation</p>
                <p className="mt-1 text-xs text-slate-500">
                  Enter coordinates for Point A and Point B, then press Calculate.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#102B46] text-white p-4">
                    <div className="text-xs text-slate-300">Horizontal Distance</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                      {formatFixedClean(result.distance, distPrec)}
                      <span className="text-xs font-normal text-slate-300 ml-1.5">m</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#102B46] text-white p-4">
                    <div className="text-xs text-slate-300">Whole Circle Bearing (WCB)</div>
                    <div className="mt-1 text-xl font-bold font-mono tabular-nums">
                      {formatDms(result.wcbDms)}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#20B89A] mt-0.5">
                      {formatFixedClean(result.wcbDegrees, 6)}°
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-slate-100 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Difference in Easting (ΔE = EB − EA)</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#18987F]">
                      {formatSignedFixed(result.deltaE, coordPrec)} m
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Difference in Northing (ΔN = NB − NA)</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#18987F]">
                      {formatSignedFixed(result.deltaN, coordPrec)} m
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Quadrantal Bearing (QB)</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#102B46] text-right">
                      {formatQbDms(result.qb)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">QB Decimal</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#102B46] text-right">
                      {formatQbDecimal(result.qb, 6)}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={handleSave}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#20B89A] text-white text-sm font-semibold px-4 py-2.5 hover:bg-[#18987F] transition-colors"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  <span>{savedNotice ? 'Saved to Project' : 'Save to Project'}</span>
                </button>
              </div>
            )}
          </div>

          <VectorPlotSvg
            startLabel={result?.pointAName ?? (pointAName || 'PT-A')}
            endLabel={result?.pointBName ?? (pointBName || 'PT-B')}
            startEasting={result?.eastingA ?? 0}
            startNorthing={result?.northingA ?? 0}
            endEasting={result?.eastingB ?? 0}
            endNorthing={result?.northingB ?? 0}
            wcbDegrees={result?.wcbDegrees ?? 0}
            distance={result?.distance ?? 0}
            departure={result?.deltaE ?? 0}
            latitude={result?.deltaN ?? 0}
            hasResult={result !== null}
            coordinatePrecision={coordPrec}
          />
        </div>
      </div>
    </ModuleShell>
  );
};
