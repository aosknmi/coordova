import React, { useEffect, useState } from 'react';
import { AlertCircle, BookmarkCheck, Calculator, RotateCcw, ArrowDownToLine } from 'lucide-react';
import {
  AngleFormat,
  BearingSystem,
  CoordinateResult,
  Quadrant,
  SurveyValidationError,
  calculateCoordinates,
  formatDms,
  formatFixedClean,
  formatQbDecimal,
  formatQbDms,
  formatSignedFixed,
  parseRequiredInteger,
  parseRequiredNumber,
} from '../../domain/surveying/index.ts';
import { VectorPlotSvg } from '../visualizations/VectorPlotSvg.tsx';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface CoordinateCalculatorScreenProps {
  initialLoad?: CoordinateResult | null;
  preferences?: CoordovaPreferences;
  onBack?: () => void;
  onSaveResult: (result: CoordinateResult) => boolean | void;
}

const QUADRANTS: { value: Quadrant; label: string }[] = [
  { value: Quadrant.NE, label: 'NE (N..E)' },
  { value: Quadrant.SE, label: 'SE (S..E)' },
  { value: Quadrant.SW, label: 'SW (S..W)' },
  { value: Quadrant.NW, label: 'NW (N..W)' },
];

export const CoordinateCalculatorScreen: React.FC<CoordinateCalculatorScreenProps> = ({
  initialLoad,
  preferences,
  onBack,
  onSaveResult,
}) => {
  const [startStation, setStartStation] = useState('STN-01');
  const [targetStation, setTargetStation] = useState('STN-02');
  const [startEasting, setStartEasting] = useState('');
  const [startNorthing, setStartNorthing] = useState('');
  const [bearingSystem, setBearingSystem] = useState<BearingSystem>(
    preferences?.defaultBearingSystem ?? BearingSystem.WCB
  );
  const [angleFormat, setAngleFormat] = useState<AngleFormat>(
    preferences?.defaultAngleFormat ?? AngleFormat.DECIMAL
  );
  const [quadrant, setQuadrant] = useState<Quadrant>(Quadrant.NE);
  const [bearingDecimal, setBearingDecimal] = useState('');
  const [dmsDeg, setDmsDeg] = useState('');
  const [dmsMin, setDmsMin] = useState('');
  const [dmsSec, setDmsSec] = useState('');
  const [distance, setDistance] = useState('');

  const [result, setResult] = useState<CoordinateResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const coordPrec = preferences?.coordinatePrecision ?? 4;
  const distPrec = preferences?.distancePrecision ?? 4;

  useEffect(() => {
    if (!initialLoad) return;
    setStartStation(initialLoad.startStation);
    setTargetStation(initialLoad.targetStation);
    setStartEasting(String(initialLoad.startEasting));
    setStartNorthing(String(initialLoad.startNorthing));
    setBearingSystem(BearingSystem.WCB);
    setAngleFormat(AngleFormat.DECIMAL);
    setBearingDecimal(String(Number(initialLoad.wcbDegrees.toFixed(6))));
    setDistance(String(initialLoad.distance));
    setResult(initialLoad);
    setErrorMessage(null);
    setSavedNotice(false);
  }, [initialLoad]);

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);

    try {
      const parsedStartE = parseRequiredNumber(startEasting, 'Starting Easting', 'startEasting');
      const parsedStartN = parseRequiredNumber(startNorthing, 'Starting Northing', 'startNorthing');
      const parsedDistance = parseRequiredNumber(distance, 'Distance', 'distance');

      let computed: CoordinateResult;
      if (angleFormat === AngleFormat.DECIMAL) {
        const parsedBearing = parseRequiredNumber(bearingDecimal, 'Bearing value', 'bearing');
        computed = calculateCoordinates({
          startStation,
          targetStation,
          startEasting: parsedStartE,
          startNorthing: parsedStartN,
          bearingSystem,
          angleFormat,
          quadrant,
          bearingDecimal: parsedBearing,
          distance: parsedDistance,
        });
      } else {
        const deg = parseRequiredInteger(dmsDeg, 'Bearing Degrees', 'degrees');
        const min = parseRequiredInteger(dmsMin, 'Bearing Minutes', 'minutes');
        const sec = parseRequiredNumber(dmsSec, 'Bearing Seconds', 'seconds');
        computed = calculateCoordinates({
          startStation,
          targetStation,
          startEasting: parsedStartE,
          startNorthing: parsedStartN,
          bearingSystem,
          angleFormat,
          quadrant,
          bearingDms: { degrees: deg, minutes: min, seconds: sec },
          distance: parsedDistance,
        });
      }

      setResult(computed);
      setErrorMessage(null);
    } catch (err) {
      setResult(null);
      if (err instanceof SurveyValidationError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to compute coordinates. Please verify all numeric inputs.');
      }
    }
  };

  const handleReset = () => {
    setStartStation('');
    setTargetStation('');
    setStartEasting('');
    setStartNorthing('');
    setBearingSystem(BearingSystem.WCB);
    setAngleFormat(AngleFormat.DECIMAL);
    setQuadrant(Quadrant.NE);
    setBearingDecimal('');
    setDmsDeg('');
    setDmsMin('');
    setDmsSec('');
    setDistance('');
    setResult(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const handleChainNextStation = () => {
    if (!result) return;
    setStartStation(result.targetStation);
    setTargetStation('');
    setStartEasting(formatFixedClean(result.newEasting, Math.max(coordPrec, 4)));
    setStartNorthing(formatFixedClean(result.newNorthing, Math.max(coordPrec, 4)));
    setBearingDecimal('');
    setDmsDeg('');
    setDmsMin('');
    setDmsSec('');
    setDistance('');
    setResult(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const handleSave = () => {
    if (!result) return;
    const ok = onSaveResult(result);
    if (ok === false) {
      setSavedNotice(false);
      setErrorMessage('Could not save Coordinate calculation to offline browser storage.');
      return;
    }
    setErrorMessage(null);
    setSavedNotice(true);
  };

  return (
    <ModuleShell
      moduleNumber={1}
      categoryLabel="Basic Surveying Computations"
      title="Coordinate Calculator"
      description="Compute Latitude (ΔN), Departure (ΔE), and new station coordinates from a known point, bearing, and horizontal distance."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[1]}
    >

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleCalculate}
          noValidate
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
        >
          {/* Station Names */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="coord-start-station"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Starting Station Name *
              </label>
              <input
                id="coord-start-station"
                type="text"
                value={startStation}
                onChange={(e) => setStartStation(e.target.value)}
                placeholder="e.g. BM-01"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#102B46] font-medium focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>

            <div>
              <label
                htmlFor="coord-target-station"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Target Station Name
              </label>
              <input
                id="coord-target-station"
                type="text"
                value={targetStation}
                onChange={(e) => setTargetStation(e.target.value)}
                placeholder="e.g. TP-02"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#102B46] font-medium focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>
          </div>

          {/* Starting Easting & Northing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="coord-start-easting"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Starting Easting (m) *
              </label>
              <input
                id="coord-start-easting"
                type="text"
                inputMode="decimal"
                value={startEasting}
                onChange={(e) => setStartEasting(e.target.value)}
                placeholder="e.g. 5000.000"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>

            <div>
              <label
                htmlFor="coord-start-northing"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Starting Northing (m) *
              </label>
              <input
                id="coord-start-northing"
                type="text"
                inputMode="decimal"
                value={startNorthing}
                onChange={(e) => setStartNorthing(e.target.value)}
                placeholder="e.g. 10000.000"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>
          </div>

          {/* Bearing Format Selectors */}
          <div className="space-y-3 pt-1 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  Bearing System
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setBearingSystem(BearingSystem.WCB)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      bearingSystem === BearingSystem.WCB
                        ? 'bg-[#102B46] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    WCB (0°–360°)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBearingSystem(BearingSystem.QB)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      bearingSystem === BearingSystem.QB
                        ? 'bg-[#102B46] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    QB (0°–90°)
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  Angle Format
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setAngleFormat(AngleFormat.DECIMAL)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      angleFormat === AngleFormat.DECIMAL
                        ? 'bg-[#102B46] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    Decimal (°)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAngleFormat(AngleFormat.DMS)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      angleFormat === AngleFormat.DMS
                        ? 'bg-[#102B46] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    DMS (° &apos; &quot;)
                  </button>
                </div>
              </div>
            </div>

            {bearingSystem === BearingSystem.QB && (
              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  Quadrant *
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {QUADRANTS.map((q) => (
                    <button
                      key={q.value}
                      type="button"
                      onClick={() => setQuadrant(q.value)}
                      className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                        quadrant === q.value
                          ? 'bg-[#20B89A] border-[#20B89A] text-white'
                          : 'bg-[#F8FAFC] border-slate-200 text-[#102B46] hover:border-slate-300'
                      }`}
                    >
                      {q.value}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bearing Value Input */}
            {angleFormat === AngleFormat.DECIMAL ? (
              <div>
                <label
                  htmlFor="coord-bearing-decimal"
                  className="block text-xs font-semibold text-[#102B46] mb-1.5"
                >
                  {bearingSystem === BearingSystem.WCB
                    ? 'Whole Circle Bearing (0° – 360°) *'
                    : `Quadrantal Angle in ${quadrant} (0° – 90°) *`}
                </label>
                <input
                  id="coord-bearing-decimal"
                  type="text"
                  inputMode="decimal"
                  value={bearingDecimal}
                  onChange={(e) => setBearingDecimal(e.target.value)}
                  placeholder={bearingSystem === BearingSystem.WCB ? 'e.g. 132.4525' : 'e.g. 47.5475'}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
            ) : (
              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  {bearingSystem === BearingSystem.WCB
                    ? 'Whole Circle Bearing (D° M\' S") *'
                    : `Quadrantal Bearing in ${quadrant} (D° M' S") *`}
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="coord-dms-deg" className="block text-[11px] text-slate-500 mb-1">
                      Degrees (°)
                    </label>
                    <input
                      id="coord-dms-deg"
                      type="text"
                      inputMode="numeric"
                      value={dmsDeg}
                      onChange={(e) => setDmsDeg(e.target.value)}
                      placeholder="0–359"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                    />
                  </div>
                  <div>
                    <label htmlFor="coord-dms-min" className="block text-[11px] text-slate-500 mb-1">
                      Minutes (&apos;)
                    </label>
                    <input
                      id="coord-dms-min"
                      type="text"
                      inputMode="numeric"
                      value={dmsMin}
                      onChange={(e) => setDmsMin(e.target.value)}
                      placeholder="0–59"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                    />
                  </div>
                  <div>
                    <label htmlFor="coord-dms-sec" className="block text-[11px] text-slate-500 mb-1">
                      Seconds (&quot;)
                    </label>
                    <input
                      id="coord-dms-sec"
                      type="text"
                      inputMode="decimal"
                      value={dmsSec}
                      onChange={(e) => setDmsSec(e.target.value)}
                      placeholder="0–59.99"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Distance */}
          <div>
            <label
              htmlFor="coord-distance"
              className="block text-xs font-semibold text-[#102B46] mb-1.5"
            >
              Horizontal Distance (m) *
            </label>
            <input
              id="coord-distance"
              type="text"
              inputMode="decimal"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
              placeholder="e.g. 142.850"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
            />
          </div>

          {/* Validation Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 flex items-start gap-2.5 text-sm text-rose-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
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

        {/* Right: Results + SVG Vector Plot */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-[#102B46]">Computed Coordinates</h2>
              {result && (
                <span className="text-xs font-mono text-[#18987F] font-semibold">
                  {result.startStation} → {result.targetStation}
                </span>
              )}
            </div>

            {!result ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-6 text-center">
                <p className="text-sm font-medium text-[#2B3440]">Awaiting Calculation</p>
                <p className="mt-1 text-xs text-slate-500">
                  Enter starting coordinates, bearing, and distance, then press Calculate.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Highlighted New Coordinates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#102B46] text-white p-4">
                    <div className="text-xs text-slate-300">Calculated Easting ({result.targetStation})</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                      {formatFixedClean(result.newEasting, coordPrec)}
                      <span className="text-xs font-normal text-slate-300 ml-1.5">m</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#102B46] text-white p-4">
                    <div className="text-xs text-slate-300">Calculated Northing ({result.targetStation})</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                      {formatFixedClean(result.newNorthing, coordPrec)}
                      <span className="text-xs font-normal text-slate-300 ml-1.5">m</span>
                    </div>
                  </div>
                </div>

                {/* Detailed Breakdown Table */}
                <dl className="divide-y divide-slate-100 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Starting Coordinates ({result.startStation})</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#102B46] text-right">
                      E {formatFixedClean(result.startEasting, coordPrec)} m, N{' '}
                      {formatFixedClean(result.startNorthing, coordPrec)} m
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Whole Circle Bearing (WCB)</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#102B46] text-right">
                      {formatFixedClean(result.wcbDegrees, 6)}° ({formatDms(result.wcbDms)})
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Quadrantal Bearing (QB)</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#102B46] text-right">
                      {formatQbDms(result.qb)} · {formatQbDecimal(result.qb, 4)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Horizontal Distance</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#102B46]">
                      {formatFixedClean(result.distance, distPrec)} m
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Departure (ΔE = D × sin WCB)</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#18987F]">
                      {formatSignedFixed(result.departure, coordPrec)} m
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Latitude (ΔN = D × cos WCB)</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#18987F]">
                      {formatSignedFixed(result.latitude, coordPrec)} m
                    </dd>
                  </div>
                </dl>

                {/* Save & Chain Actions */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#20B89A] text-white text-sm font-semibold px-4 py-2.5 hover:bg-[#18987F] transition-colors"
                  >
                    <BookmarkCheck className="w-4 h-4" />
                    <span>{savedNotice ? 'Saved to Project' : 'Save to Project'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleChainNextStation}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-[#102B46] text-sm font-semibold px-4 py-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowDownToLine className="w-4 h-4" />
                    <span>Use as Next Start</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <VectorPlotSvg
            startLabel={result?.startStation ?? (startStation || 'Start')}
            endLabel={result?.targetStation ?? (targetStation || 'Target')}
            startEasting={result?.startEasting ?? 0}
            startNorthing={result?.startNorthing ?? 0}
            endEasting={result?.newEasting ?? 0}
            endNorthing={result?.newNorthing ?? 0}
            wcbDegrees={result?.wcbDegrees ?? 0}
            distance={result?.distance ?? 0}
            departure={result?.departure ?? 0}
            latitude={result?.latitude ?? 0}
            hasResult={result !== null}
            coordinatePrecision={coordPrec}
          />
        </div>
      </div>
    </ModuleShell>
  );
};
