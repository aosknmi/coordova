import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, BookmarkCheck, BookmarkPlus, Calculator, RotateCcw } from 'lucide-react';
import {
  AngleFormat,
  BearingMode,
  BearingResult,
  DmsValue,
  Quadrant,
  QuadrantalBearing,
  SurveyValidationError,
  buildBearingRestoreState,
  decimalToDms,
  dmsToDecimal,
  formatDms,
  formatFixedClean,
  formatQbDecimal,
  formatQbDms,
  normalizeWcb,
  parseRequiredInteger,
  parseRequiredNumber,
  qbToWcb,
  validateAndNormalizeWcbInput,
  wcbToQb,
} from '../../domain/surveying/index.ts';
import { CompassRoseSvg } from '../visualizations/CompassRoseSvg.tsx';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface BearingResultState {
  mode: BearingMode;
  primaryLabel: string;
  primaryValue: string;
  secondaryValue?: string;
  wcbForCompass: number | null;
  quadrantForCompass?: Quadrant;
  details: { label: string; value: string }[];
  record: BearingResult;
}

interface BearingCalculatorScreenProps {
  initialLoad?: { token: number; result: BearingResult } | BearingResult | null;
  preferences?: CoordovaPreferences;
  onBack?: () => void;
  onSaveResult?: (result: BearingResult) => boolean | void;
}

const MODE_TABS: { id: BearingMode; label: string }[] = [
  { id: 'WCB_TO_QB', label: 'WCB → QB' },
  { id: 'QB_TO_WCB', label: 'QB → WCB' },
  { id: 'DMS_TO_DD', label: 'DMS → Decimal' },
  { id: 'DD_TO_DMS', label: 'Decimal → DMS' },
  { id: 'NORMALIZE', label: 'Normalize 0°–360°' },
];

const QUADRANTS: Quadrant[] = [Quadrant.NE, Quadrant.SE, Quadrant.SW, Quadrant.NW];

export const BearingCalculatorScreen: React.FC<BearingCalculatorScreenProps> = ({
  initialLoad,
  preferences,
  onBack,
  onSaveResult,
}) => {
  const [mode, setMode] = useState<BearingMode>('WCB_TO_QB');
  const [inputAngleFormat, setInputAngleFormat] = useState<AngleFormat>(
    preferences?.defaultAngleFormat ?? AngleFormat.DECIMAL
  );
  const [quadrant, setQuadrant] = useState<Quadrant>(Quadrant.NE);

  const [decimalInput, setDecimalInput] = useState('');
  const [dmsDeg, setDmsDeg] = useState('');
  const [dmsMin, setDmsMin] = useState('');
  const [dmsSec, setDmsSec] = useState('');

  const [result, setResult] = useState<BearingResultState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const appliedLoadRef = useRef<unknown>(null);

  useEffect(() => {
    if (!initialLoad) {
      appliedLoadRef.current = null;
      return;
    }
    if (appliedLoadRef.current === initialLoad) return;
    appliedLoadRef.current = initialLoad;

    const record = 'token' in initialLoad ? initialLoad.result : initialLoad;
    const restored = buildBearingRestoreState(
      record,
      preferences?.defaultAngleFormat ?? AngleFormat.DECIMAL
    );

    setMode(restored.mode);
    setInputAngleFormat(restored.inputAngleFormat);
    setQuadrant(restored.quadrant);
    setDecimalInput(restored.decimalInput);
    setDmsDeg(restored.dmsDeg);
    setDmsMin(restored.dmsMin);
    setDmsSec(restored.dmsSec);
    setResult({
      mode: restored.mode,
      primaryLabel: restored.primaryLabel,
      primaryValue: restored.primaryValue,
      secondaryValue: restored.secondaryValue,
      wcbForCompass: restored.wcbForCompass,
      quadrantForCompass: restored.quadrantForCompass,
      details: restored.details,
      record,
    });
    setErrorMessage(null);
    setSavedNotice(false);
  }, [initialLoad, preferences?.defaultAngleFormat]);

  const switchMode = (nextMode: BearingMode) => {
    setMode(nextMode);
    setResult(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const handleReset = () => {
    setDecimalInput('');
    setDmsDeg('');
    setDmsMin('');
    setDmsSec('');
    setQuadrant(Quadrant.NE);
    setResult(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);

    try {
      if (mode === 'WCB_TO_QB') {
        const parsedDmsInput: DmsValue | undefined =
          inputAngleFormat === AngleFormat.DMS
            ? {
                sign: 1,
                degrees: parseRequiredInteger(dmsDeg, 'Degrees', 'degrees'),
                minutes: parseRequiredInteger(dmsMin, 'Minutes', 'minutes'),
                seconds: parseRequiredNumber(dmsSec, 'Seconds', 'seconds'),
              }
            : undefined;
        const rawWcb = parsedDmsInput
          ? dmsToDecimal(
              parsedDmsInput.degrees,
              parsedDmsInput.minutes,
              parsedDmsInput.seconds,
              { allowNegative: false }
            )
          : parseRequiredNumber(decimalInput, 'Whole Circle Bearing', 'bearing');

        const wcb = validateAndNormalizeWcbInput(rawWcb);
        const qb: QuadrantalBearing = wcbToQb(wcb);
        const wcbDms: DmsValue = decimalToDms(wcb, 2);
        const primaryValue = formatQbDms(qb);

        setResult({
          mode,
          primaryLabel: 'Quadrantal Bearing (QB)',
          primaryValue,
          secondaryValue: formatQbDecimal(qb, 6),
          wcbForCompass: wcb,
          quadrantForCompass: qb.quadrant,
          details: [
            { label: 'Quadrant', value: qb.quadrant },
            { label: 'Quadrantal Angle (Decimal)', value: `${formatFixedClean(qb.angleDegrees, 6)}°` },
            { label: 'Quadrantal Angle (DMS)', value: formatDms(qb.angleDms) },
            { label: 'Normalized WCB (Decimal)', value: `${formatFixedClean(wcb, 6)}°` },
            { label: 'Normalized WCB (DMS)', value: formatDms(wcbDms) },
          ],
          record: {
            mode,
            label: 'WCB → QB Conversion',
            inputDisplay: parsedDmsInput
              ? formatDms(parsedDmsInput, 2)
              : `${formatFixedClean(rawWcb, 6)}°`,
            primaryLabel: 'Quadrantal Bearing (QB)',
            primaryValue,
            decimalDegrees: wcb,
            normalizedWcbDegrees: wcb,
            normalizedWcbDms: wcbDms,
            qb,
            inputAngleFormat,
            rawInputDecimal: rawWcb,
            inputDms: parsedDmsInput,
          },
        });
      } else if (mode === 'QB_TO_WCB') {
        const parsedDmsInput: DmsValue | undefined =
          inputAngleFormat === AngleFormat.DMS
            ? {
                sign: 1,
                degrees: parseRequiredInteger(dmsDeg, 'Degrees', 'degrees'),
                minutes: parseRequiredInteger(dmsMin, 'Minutes', 'minutes'),
                seconds: parseRequiredNumber(dmsSec, 'Seconds', 'seconds'),
              }
            : undefined;
        const rawQbAngle = parsedDmsInput
          ? dmsToDecimal(
              parsedDmsInput.degrees,
              parsedDmsInput.minutes,
              parsedDmsInput.seconds,
              { allowNegative: false }
            )
          : parseRequiredNumber(decimalInput, 'Quadrantal angle', 'bearing');

        const wcb = qbToWcb(quadrant, rawQbAngle);
        const wcbDms = decimalToDms(wcb, 2);
        const qb = wcbToQb(wcb);
        const primaryValue = formatDms(wcbDms);

        setResult({
          mode,
          primaryLabel: 'Whole Circle Bearing (WCB)',
          primaryValue,
          secondaryValue: `${formatFixedClean(wcb, 6)}°`,
          wcbForCompass: wcb,
          quadrantForCompass: quadrant,
          details: [
            { label: 'Input Quadrant', value: quadrant },
            { label: 'WCB (Decimal Degrees)', value: `${formatFixedClean(wcb, 6)}°` },
            { label: 'WCB (DMS)', value: formatDms(wcbDms) },
            { label: 'Standardized QB', value: formatQbDms(qb) },
          ],
          record: {
            mode,
            label: 'QB → WCB Conversion',
            inputDisplay: parsedDmsInput
              ? `${quadrant[0]} ${formatDms(parsedDmsInput, 2)} ${quadrant[1]}`
              : `${quadrant[0]} ${formatFixedClean(rawQbAngle, 4)}° ${quadrant[1]}`,
            primaryLabel: 'Whole Circle Bearing (WCB)',
            primaryValue,
            decimalDegrees: wcb,
            normalizedWcbDegrees: wcb,
            normalizedWcbDms: wcbDms,
            qb,
            inputAngleFormat,
            rawInputDecimal: rawQbAngle,
            inputDms: parsedDmsInput,
            inputQuadrant: quadrant,
          },
        });
      } else if (mode === 'DMS_TO_DD') {
        const deg = parseRequiredInteger(dmsDeg, 'Degrees', 'degrees');
        const min = parseRequiredInteger(dmsMin, 'Minutes', 'minutes');
        const sec = parseRequiredNumber(dmsSec, 'Seconds', 'seconds');
        const isNeg = deg < 0 || dmsDeg.trim().startsWith('-');
        const dec = dmsToDecimal(deg, min, sec, {
          allowNegative: true,
          isNegative: isNeg,
        });
        const parsedDmsInput: DmsValue = {
          sign: isNeg && (Math.abs(deg) > 0 || min > 0 || sec > 0) ? -1 : 1,
          degrees: Math.abs(deg),
          minutes: min,
          seconds: sec,
        };
        const normalized = normalizeWcb(dec);
        const qb = wcbToQb(normalized);
        const primaryValue = `${formatFixedClean(dec, 6)}°`;

        setResult({
          mode,
          primaryLabel: 'Decimal Degrees',
          primaryValue,
          secondaryValue: `Normalized WCB: ${formatFixedClean(normalized, 6)}°`,
          wcbForCompass: normalized,
          quadrantForCompass: qb.quadrant,
          details: [
            { label: 'Exact Decimal Degrees', value: `${dec.toFixed(8)}°` },
            { label: 'Normalized WCB (0°–360°)', value: `${formatFixedClean(normalized, 6)}°` },
            { label: 'Corresponding QB', value: formatQbDms(qb) },
          ],
          record: {
            mode,
            label: 'DMS → Decimal Conversion',
            inputDisplay: `${parsedDmsInput.sign < 0 ? '-' : ''}${parsedDmsInput.degrees}° ${min}' ${sec}"`,
            primaryLabel: 'Decimal Degrees',
            primaryValue,
            decimalDegrees: dec,
            normalizedWcbDegrees: normalized,
            normalizedWcbDms: decimalToDms(normalized, 2),
            qb,
            inputAngleFormat: AngleFormat.DMS,
            rawInputDecimal: dec,
            inputDms: parsedDmsInput,
          },
        });
      } else if (mode === 'DD_TO_DMS') {
        const dec = parseRequiredNumber(decimalInput, 'Decimal degrees', 'decimalDegrees');
        const dms = decimalToDms(dec, 2);
        const normalized = normalizeWcb(dec);
        const qb = wcbToQb(normalized);
        const primaryValue = formatDms(dms, 2);

        setResult({
          mode,
          primaryLabel: 'Degrees, Minutes, Seconds (DMS)',
          primaryValue,
          secondaryValue: `${formatFixedClean(dec, 6)}°`,
          wcbForCompass: normalized,
          quadrantForCompass: qb.quadrant,
          details: [
            { label: 'Degrees', value: `${dms.sign < 0 ? '-' : ''}${dms.degrees}°` },
            { label: 'Minutes', value: `${dms.minutes}'` },
            { label: 'Seconds', value: `${dms.seconds.toFixed(2)}"` },
            { label: 'Normalized WCB (0°–360°)', value: formatDms(decimalToDms(normalized, 2)) },
            { label: 'Corresponding QB', value: formatQbDms(qb) },
          ],
          record: {
            mode,
            label: 'Decimal → DMS Conversion',
            inputDisplay: `${formatFixedClean(dec, 6)}°`,
            primaryLabel: 'Degrees, Minutes, Seconds (DMS)',
            primaryValue,
            decimalDegrees: dec,
            normalizedWcbDegrees: normalized,
            normalizedWcbDms: decimalToDms(normalized, 2),
            qb,
            inputAngleFormat: AngleFormat.DECIMAL,
            rawInputDecimal: dec,
          },
        });
      } else {
        let parsedDmsInput: DmsValue | undefined;
        let raw: number;
        if (inputAngleFormat === AngleFormat.DMS) {
          const deg = parseRequiredInteger(dmsDeg, 'Degrees', 'degrees');
          const min = parseRequiredInteger(dmsMin, 'Minutes', 'minutes');
          const sec = parseRequiredNumber(dmsSec, 'Seconds', 'seconds');
          const isNeg = deg < 0 || dmsDeg.trim().startsWith('-');
          raw = dmsToDecimal(deg, min, sec, {
            allowNegative: true,
            isNegative: isNeg,
          });
          parsedDmsInput = {
            sign: isNeg && (Math.abs(deg) > 0 || min > 0 || sec > 0) ? -1 : 1,
            degrees: Math.abs(deg),
            minutes: min,
            seconds: sec,
          };
        } else {
          raw = parseRequiredNumber(decimalInput, 'Angle value', 'bearing');
        }

        const normalized = normalizeWcb(raw);
        const normalizedDms = decimalToDms(normalized, 2);
        const qb = wcbToQb(normalized);
        const primaryValue = `${formatFixedClean(normalized, 6)}°`;

        setResult({
          mode,
          primaryLabel: 'Normalized Bearing (0° – 360°)',
          primaryValue,
          secondaryValue: formatDms(normalizedDms, 2),
          wcbForCompass: normalized,
          quadrantForCompass: qb.quadrant,
          details: [
            { label: 'Input Angle', value: `${formatFixedClean(raw, 6)}°` },
            { label: 'Normalized WCB (Decimal)', value: `${formatFixedClean(normalized, 6)}°` },
            { label: 'Normalized WCB (DMS)', value: formatDms(normalizedDms, 2) },
            { label: 'Quadrantal Bearing', value: formatQbDms(qb) },
          ],
          record: {
            mode,
            label: 'Bearing Normalization (0°–360°)',
            inputDisplay: parsedDmsInput
              ? `${parsedDmsInput.sign < 0 ? '-' : ''}${parsedDmsInput.degrees}° ${parsedDmsInput.minutes}' ${parsedDmsInput.seconds}"`
              : `${formatFixedClean(raw, 6)}°`,
            primaryLabel: 'Normalized Bearing (0° – 360°)',
            primaryValue,
            decimalDegrees: normalized,
            normalizedWcbDegrees: normalized,
            normalizedWcbDms: normalizedDms,
            qb,
            inputAngleFormat,
            rawInputDecimal: raw,
            inputDms: parsedDmsInput,
          },
        });
      }

      setErrorMessage(null);
    } catch (err) {
      setResult(null);
      if (err instanceof SurveyValidationError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Invalid bearing input. Please check values and try again.');
      }
    }
  };

  const usesDmsInput =
    mode === 'DMS_TO_DD' ||
    ((mode === 'WCB_TO_QB' || mode === 'QB_TO_WCB' || mode === 'NORMALIZE') &&
      inputAngleFormat === AngleFormat.DMS);

  const showFormatToggle =
    mode === 'WCB_TO_QB' || mode === 'QB_TO_WCB' || mode === 'NORMALIZE';

  return (
    <ModuleShell
      moduleNumber={2}
      categoryLabel="Basic Surveying Computations"
      title="Bearing Calculator"
      description="Convert between Whole Circle Bearings, Quadrantal Bearings, DMS, and Decimal Degrees, or normalize arbitrary azimuths to 0°–360°."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[2]}
    >

      {/* Mode Selector Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200/90">
        {MODE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => switchMode(tab.id)}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === tab.id
                ? 'bg-[#102B46] text-white'
                : 'text-slate-600 hover:bg-[#F4F6F9] hover:text-[#102B46]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleCalculate}
          noValidate
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
        >
          {showFormatToggle && (
            <div>
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Input Angle Format
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => setInputAngleFormat(AngleFormat.DECIMAL)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    inputAngleFormat === AngleFormat.DECIMAL
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Decimal Degrees (°)
                </button>
                <button
                  type="button"
                  onClick={() => setInputAngleFormat(AngleFormat.DMS)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    inputAngleFormat === AngleFormat.DMS
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  DMS (° &apos; &quot;)
                </button>
              </div>
            </div>
          )}

          {mode === 'QB_TO_WCB' && (
            <div>
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Select Quadrant *
              </span>
              <div className="grid grid-cols-4 gap-2">
                {QUADRANTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuadrant(q)}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                      quadrant === q
                        ? 'bg-[#20B89A] border-[#20B89A] text-white'
                        : 'bg-[#F8FAFC] border-slate-200 text-[#102B46] hover:border-slate-300'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {usesDmsInput ? (
            <div>
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                {mode === 'QB_TO_WCB'
                  ? `Quadrantal Bearing in ${quadrant} (0° – 90°) *`
                  : mode === 'WCB_TO_QB'
                  ? 'Whole Circle Bearing (0° – 360°) *'
                  : 'Angle in Degrees, Minutes, Seconds *'}
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="bearing-dms-deg" className="block text-[11px] text-slate-500 mb-1">
                    Degrees (°)
                  </label>
                  <input
                    id="bearing-dms-deg"
                    type="text"
                    inputMode="numeric"
                    value={dmsDeg}
                    onChange={(e) => setDmsDeg(e.target.value)}
                    placeholder={mode === 'QB_TO_WCB' ? '0–90' : 'e.g. 245'}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                  />
                </div>
                <div>
                  <label htmlFor="bearing-dms-min" className="block text-[11px] text-slate-500 mb-1">
                    Minutes (&apos;)
                  </label>
                  <input
                    id="bearing-dms-min"
                    type="text"
                    inputMode="numeric"
                    value={dmsMin}
                    onChange={(e) => setDmsMin(e.target.value)}
                    placeholder="0–59"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                  />
                </div>
                <div>
                  <label htmlFor="bearing-dms-sec" className="block text-[11px] text-slate-500 mb-1">
                    Seconds (&quot;)
                  </label>
                  <input
                    id="bearing-dms-sec"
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
          ) : (
            <div>
              <label
                htmlFor="bearing-decimal-input"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                {mode === 'WCB_TO_QB'
                  ? 'Whole Circle Bearing (0° – 360°) *'
                  : mode === 'QB_TO_WCB'
                  ? `Quadrantal Angle in ${quadrant} (0° – 90°) *`
                  : mode === 'DD_TO_DMS'
                  ? 'Decimal Degrees *'
                  : 'Unnormalized Angle (positive or negative °) *'}
              </label>
              <input
                id="bearing-decimal-input"
                type="text"
                inputMode="decimal"
                value={decimalInput}
                onChange={(e) => setDecimalInput(e.target.value)}
                placeholder={
                  mode === 'NORMALIZE'
                    ? 'e.g. -45.5 or 405.25'
                    : mode === 'QB_TO_WCB'
                    ? 'e.g. 42.375'
                    : 'e.g. 225.755'
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>
          )}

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

        {/* Right: Results + Compass Rose */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-[#102B46]">Conversion Result</h2>
              {result && onSaveResult && (
                <button
                  type="button"
                  onClick={() => {
                    const ok = onSaveResult(result.record);
                    if (ok === false) {
                      setSavedNotice(false);
                      setErrorMessage('Could not save Bearing conversion to offline browser storage.');
                      return;
                    }
                    setErrorMessage(null);
                    setSavedNotice(true);
                  }}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    savedNotice
                      ? 'bg-[#E9F8F5] text-[#18987F] border border-[#20B89A]/40'
                      : 'bg-[#102B46] text-white hover:bg-[#183B5E]'
                  }`}
                >
                  {savedNotice ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>Saved to Project</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save to Project</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {!result ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-6 text-center">
                <p className="text-sm font-medium text-[#2B3440]">Awaiting Conversion</p>
                <p className="mt-1 text-xs text-slate-500">
                  Enter an angle above and press Calculate to inspect converted bearings.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#102B46] text-white p-4">
                  <div className="text-xs text-slate-300">{result.primaryLabel}</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                    {result.primaryValue}
                  </div>
                  {result.secondaryValue && (
                    <div className="mt-1 text-xs font-mono tabular-nums text-[#20B89A]">
                      {result.secondaryValue}
                    </div>
                  )}
                </div>

                <dl className="divide-y divide-slate-100 text-sm">
                  {result.details.map((row) => (
                    <div key={row.label} className="py-2.5 flex items-center justify-between gap-4">
                      <dt className="text-slate-600">{row.label}</dt>
                      <dd className="font-mono tabular-nums font-medium text-[#102B46] text-right">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <CompassRoseSvg
            wcbDegrees={result?.wcbForCompass ?? null}
            quadrant={result?.quadrantForCompass}
          />
        </div>
      </div>
    </ModuleShell>
  );
};
