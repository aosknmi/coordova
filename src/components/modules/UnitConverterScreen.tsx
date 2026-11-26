import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Compass,
  Copy,
  Info,
  Layers,
  MapPin,
  RotateCcw,
  Ruler,
} from 'lucide-react';
import {
  AREA_UNIT_DEFS,
  AngularConvertUnit,
  AreaConvertUnit,
  ConverterCategory,
  CoordinateConversionMode,
  DISTANCE_UNIT_DEFS,
  DistanceConvertUnit,
  GeographicAxis,
  SurveyValidationError,
  convertAngle,
  convertArea,
  convertCoordinateNotation,
  convertDistance,
  convertPlanarCoordinates,
  formatConverterNumber,
  formatDms,
  formatFixedClean,
  parseRequiredInteger,
  parseRequiredNumber,
} from '../../domain/surveying/index.ts';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

const DISTANCE_LIST = Object.values(DISTANCE_UNIT_DEFS);
const AREA_LIST = Object.values(AREA_UNIT_DEFS);

const ANGULAR_OPTIONS: { unit: AngularConvertUnit; name: string; symbol: string; note: string }[] = [
  { unit: AngularConvertUnit.DECIMAL_DEGREES, name: 'Decimal Degrees', symbol: '°', note: '360° = full circle' },
  { unit: AngularConvertUnit.DMS, name: 'Degrees, Minutes, Seconds', symbol: '° \' "', note: 'Sexagesimal DD MM SS' },
  { unit: AngularConvertUnit.RADIANS, name: 'Radians', symbol: 'rad', note: '2π rad = 360°' },
  { unit: AngularConvertUnit.GRADIANS, name: 'Gradians / Gons', symbol: 'gon', note: '400 gon = 360° (exact 0.9°/gon)' },
];

interface UnitConverterScreenProps {
  preferences?: CoordovaPreferences;
  onBack?: () => void;
}

export const UnitConverterScreen: React.FC<UnitConverterScreenProps> = ({
  preferences,
  onBack,
}) => {
  const [category, setCategory] = useState<ConverterCategory>(ConverterCategory.DISTANCE);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [displayDecimals, setDisplayDecimals] = useState<number>(
    preferences?.coordinatePrecision ?? 4
  );

  // Distance state
  const [distInput, setDistInput] = useState('100');
  const [distFrom, setDistFrom] = useState<DistanceConvertUnit>(DistanceConvertUnit.METRES);
  const [distTo, setDistTo] = useState<DistanceConvertUnit>(DistanceConvertUnit.FEET);

  // Area state
  const [areaInput, setAreaInput] = useState('2.5');
  const [areaFrom, setAreaFrom] = useState<AreaConvertUnit>(AreaConvertUnit.HECTARES);
  const [areaTo, setAreaTo] = useState<AreaConvertUnit>(
    preferences?.defaultAreaUnit && preferences.defaultAreaUnit !== AreaConvertUnit.HECTARES
      ? preferences.defaultAreaUnit
      : AreaConvertUnit.ACRES
  );

  // Angular state
  const [angFrom, setAngFrom] = useState<AngularConvertUnit>(AngularConvertUnit.DECIMAL_DEGREES);
  const [angTo, setAngTo] = useState<AngularConvertUnit>(AngularConvertUnit.GRADIANS);
  const [angInput, setAngInput] = useState('45.5025');
  const [angDmsNegative, setAngDmsNegative] = useState(false);
  const [angDmsDeg, setAngDmsDeg] = useState('45');
  const [angDmsMin, setAngDmsMin] = useState('30');
  const [angDmsSec, setAngDmsSec] = useState('09');

  // Coordinate-related state
  const [coordMode, setCoordMode] = useState<CoordinateConversionMode>(
    CoordinateConversionMode.PLANAR_UNITS_PRECISION
  );
  const [planarEasting, setPlanarEasting] = useState('500070.7107');
  const [planarNorthing, setPlanarNorthing] = useState('800070.7107');
  const [planarFrom, setPlanarFrom] = useState<DistanceConvertUnit>(DistanceConvertUnit.METRES);
  const [planarTo, setPlanarTo] = useState<DistanceConvertUnit>(DistanceConvertUnit.FEET);
  const [planarDecimals, setPlanarDecimals] = useState<number>(
    preferences?.coordinatePrecision ?? 4
  );

  useEffect(() => {
    if (preferences?.coordinatePrecision !== undefined) {
      setDisplayDecimals(preferences.coordinatePrecision);
      setPlanarDecimals(preferences.coordinatePrecision);
    }
  }, [preferences?.coordinatePrecision]);

  const [geoAxis, setGeoAxis] = useState<GeographicAxis>(GeographicAxis.LATITUDE);
  const [geoDdInput, setGeoDdInput] = useState('6.524379');
  const [geoDmsNeg, setGeoDmsNeg] = useState(false);
  const [geoDmsDeg, setGeoDmsDeg] = useState('6');
  const [geoDmsMin, setGeoDmsMin] = useState('31');
  const [geoDmsSec, setGeoDmsSec] = useState('27.7644');
  const [geoSecPrecision, setGeoSecPrecision] = useState<number>(4);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in some headless iframes; fail gracefully
    }
  };

  // Pure evaluated outputs
  const distanceEval = useMemo(() => {
    if (category !== ConverterCategory.DISTANCE) return null;
    try {
      const val = parseRequiredNumber(distInput, 'Distance value');
      return { ok: true as const, data: convertDistance(val, distFrom, distTo) };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof SurveyValidationError ? err.message : 'Enter a valid numeric distance.',
      };
    }
  }, [category, distInput, distFrom, distTo]);

  const areaEval = useMemo(() => {
    if (category !== ConverterCategory.AREA) return null;
    try {
      const val = parseRequiredNumber(areaInput, 'Area value');
      return { ok: true as const, data: convertArea(val, areaFrom, areaTo) };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof SurveyValidationError ? err.message : 'Enter a valid numeric area.',
      };
    }
  }, [category, areaInput, areaFrom, areaTo]);

  const angularEval = useMemo(() => {
    if (category !== ConverterCategory.ANGULAR) return null;
    try {
      if (angFrom === AngularConvertUnit.DMS) {
        const d = parseRequiredInteger(angDmsDeg, 'Degrees');
        const m = parseRequiredInteger(angDmsMin, 'Minutes');
        const s = parseRequiredNumber(angDmsSec, 'Seconds');
        return {
          ok: true as const,
          data: convertAngle({
            fromUnit: angFrom,
            toUnit: angTo,
            dms: { degrees: d, minutes: m, seconds: s, isNegative: angDmsNegative || d < 0 },
            dmsSecondsPrecision: Math.min(displayDecimals, 6),
          }),
        };
      }
      const val = parseRequiredNumber(angInput, 'Angle value');
      return {
        ok: true as const,
        data: convertAngle({
          fromUnit: angFrom,
          toUnit: angTo,
          value: val,
          dmsSecondsPrecision: Math.min(displayDecimals, 6),
        }),
      };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof SurveyValidationError ? err.message : 'Enter a valid angle input.',
      };
    }
  }, [category, angFrom, angTo, angInput, angDmsNegative, angDmsDeg, angDmsMin, angDmsSec, displayDecimals]);

  const coordEval = useMemo(() => {
    if (category !== ConverterCategory.COORDINATE_NOTATION) return null;
    try {
      if (coordMode === CoordinateConversionMode.PLANAR_UNITS_PRECISION) {
        const e = parseRequiredNumber(planarEasting, 'Easting');
        const n = parseRequiredNumber(planarNorthing, 'Northing');
        return {
          ok: true as const,
          mode: 'PLANAR' as const,
          data: convertPlanarCoordinates({
            easting: e,
            northing: n,
            fromUnit: planarFrom,
            toUnit: planarTo,
            precisionDecimals: planarDecimals,
          }),
        };
      }
      if (coordMode === CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS) {
        const dd = parseRequiredNumber(geoDdInput, 'Decimal degrees');
        return {
          ok: true as const,
          mode: 'GEO' as const,
          data: convertCoordinateNotation({
            direction: 'DD_TO_DMS',
            axis: geoAxis,
            decimalDegrees: dd,
            secondsPrecision: geoSecPrecision,
          }),
        };
      }
      const d = parseRequiredInteger(geoDmsDeg, 'Degrees');
      const m = parseRequiredInteger(geoDmsMin, 'Minutes');
      const s = parseRequiredNumber(geoDmsSec, 'Seconds');
      return {
        ok: true as const,
        mode: 'GEO' as const,
        data: convertCoordinateNotation({
          direction: 'DMS_TO_DD',
          axis: geoAxis,
          dms: { degrees: d, minutes: m, seconds: s, isNegative: geoDmsNeg || d < 0 },
          secondsPrecision: geoSecPrecision,
        }),
      };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof SurveyValidationError ? err.message : 'Enter valid coordinate values.',
      };
    }
  }, [
    category,
    coordMode,
    planarEasting,
    planarNorthing,
    planarFrom,
    planarTo,
    planarDecimals,
    geoAxis,
    geoDdInput,
    geoDmsNeg,
    geoDmsDeg,
    geoDmsMin,
    geoDmsSec,
    geoSecPrecision,
  ]);

  const handleSwap = () => {
    if (category === ConverterCategory.DISTANCE) {
      setDistFrom(distTo);
      setDistTo(distFrom);
    } else if (category === ConverterCategory.AREA) {
      setAreaFrom(areaTo);
      setAreaTo(areaFrom);
    } else if (category === ConverterCategory.ANGULAR) {
      const prevFrom = angFrom;
      const prevTo = angTo;
      if (angularEval?.ok) {
        if (prevTo === AngularConvertUnit.DMS) {
          const dms = angularEval.data.signedDms;
          setAngDmsNegative(dms.sign < 0);
          setAngDmsDeg(String(dms.degrees));
          setAngDmsMin(String(dms.minutes));
          setAngDmsSec(String(dms.seconds));
        } else if (angularEval.data.signedOutputNumeric !== null) {
          setAngInput(String(angularEval.data.signedOutputNumeric));
        }
      }
      setAngFrom(prevTo);
      setAngTo(prevFrom);
    } else if (coordMode === CoordinateConversionMode.PLANAR_UNITS_PRECISION) {
      setPlanarFrom(planarTo);
      setPlanarTo(planarFrom);
    } else {
      setCoordMode(
        coordMode === CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS
          ? CoordinateConversionMode.GEOGRAPHIC_DMS_TO_DD
          : CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS
      );
    }
  };

  const handleClear = () => {
    if (category === ConverterCategory.DISTANCE) {
      setDistInput('');
    } else if (category === ConverterCategory.AREA) {
      setAreaInput('');
    } else if (category === ConverterCategory.ANGULAR) {
      setAngInput('');
      setAngDmsNegative(false);
      setAngDmsDeg('');
      setAngDmsMin('');
      setAngDmsSec('');
    } else if (coordMode === CoordinateConversionMode.PLANAR_UNITS_PRECISION) {
      setPlanarEasting('');
      setPlanarNorthing('');
    } else {
      setGeoDdInput('');
      setGeoDmsNeg(false);
      setGeoDmsDeg('');
      setGeoDmsMin('');
      setGeoDmsSec('');
    }
  };

  return (
    <ModuleShell
      moduleNumber={7}
      categoryLabel="Survey Utilities"
      title="Surveying Unit Converter"
      description="Exact IEEE-754 double-precision conversions for distance, area, signed & normalized angles, and coordinate notation."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[7]}
      actions={
        <div className="flex items-center gap-2">
          <label
            className="text-xs font-semibold text-slate-500 whitespace-nowrap"
            htmlFor="conv-precision"
          >
            Display Precision
          </label>
          <select
            id="conv-precision"
            value={displayDecimals}
            onChange={(e) => setDisplayDecimals(Number(e.target.value))}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#102B46]"
          >
            <option value={2}>2 decimals</option>
            <option value={3}>3 decimals</option>
            <option value={4}>4 decimals</option>
            <option value={6}>6 decimals</option>
            <option value={8}>8 decimals</option>
          </select>
        </div>
      }
    >

      {/* Category Selector */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            id: ConverterCategory.DISTANCE,
            label: 'Distance',
            sub: 'mm, cm, m, km, in, ft, yd, mi',
            icon: Ruler,
          },
          {
            id: ConverterCategory.AREA,
            label: 'Area',
            sub: 'mm², cm², m², ha, km², ft², yd², ac',
            icon: Layers,
          },
          {
            id: ConverterCategory.ANGULAR,
            label: 'Angular',
            sub: 'Deg, DMS, Radians, Gradians',
            icon: Compass,
          },
          {
            id: ConverterCategory.COORDINATE_NOTATION,
            label: 'Coordinate Notation',
            sub: 'Planar E/N Precision & DD ↔ DMS',
            icon: MapPin,
          },
        ].map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`text-left rounded-2xl border p-4 transition-all ${
                active
                  ? 'bg-[#102B46] text-white border-[#102B46] shadow-sm'
                  : 'bg-white text-[#102B46] border-slate-200 hover:border-[#20B89A]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 ${active ? 'text-[#20B89A]' : 'text-[#18987F]'}`} />
                <span className="text-sm font-bold">{cat.label}</span>
              </div>
              <div className={`text-xs mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                {cat.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Converter Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Input & Controls */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
          {category === ConverterCategory.DISTANCE && (
            <>
              <div>
                <label htmlFor="dist-val" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Distance Value
                </label>
                <input
                  id="dist-val"
                  type="number"
                  step="any"
                  value={distInput}
                  onChange={(e) => setDistInput(e.target.value)}
                  placeholder="Enter distance (e.g. 100 or -12.5)"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums text-[#102B46] focus:outline-none focus:ring-2 focus:ring-[#20B89A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dist-from" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Source Unit
                  </label>
                  <select
                    id="dist-from"
                    value={distFrom}
                    onChange={(e) => setDistFrom(e.target.value as DistanceConvertUnit)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#102B46]"
                  >
                    {DISTANCE_LIST.map((u) => (
                      <option key={u.unit} value={u.unit}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="dist-to" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Target Unit
                  </label>
                  <select
                    id="dist-to"
                    value={distTo}
                    onChange={(e) => setDistTo(e.target.value as DistanceConvertUnit)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#102B46]"
                  >
                    {DISTANCE_LIST.map((u) => (
                      <option key={u.unit} value={u.unit}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {category === ConverterCategory.AREA && (
            <>
              <div>
                <label htmlFor="area-val" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Area Value
                </label>
                <input
                  id="area-val"
                  type="number"
                  step="any"
                  value={areaInput}
                  onChange={(e) => setAreaInput(e.target.value)}
                  placeholder="Enter area (e.g. 2.5 or 43560)"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums text-[#102B46] focus:outline-none focus:ring-2 focus:ring-[#20B89A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="area-from" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Source Unit
                  </label>
                  <select
                    id="area-from"
                    value={areaFrom}
                    onChange={(e) => setAreaFrom(e.target.value as AreaConvertUnit)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#102B46]"
                  >
                    {AREA_LIST.map((u) => (
                      <option key={u.unit} value={u.unit}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="area-to" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Target Unit
                  </label>
                  <select
                    id="area-to"
                    value={areaTo}
                    onChange={(e) => setAreaTo(e.target.value as AreaConvertUnit)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#102B46]"
                  >
                    {AREA_LIST.map((u) => (
                      <option key={u.unit} value={u.unit}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {category === ConverterCategory.ANGULAR && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ang-from" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Source Unit
                  </label>
                  <select
                    id="ang-from"
                    value={angFrom}
                    onChange={(e) => setAngFrom(e.target.value as AngularConvertUnit)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#102B46]"
                  >
                    {ANGULAR_OPTIONS.map((u) => (
                      <option key={u.unit} value={u.unit}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ang-to" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Target Unit
                  </label>
                  <select
                    id="ang-to"
                    value={angTo}
                    onChange={(e) => setAngTo(e.target.value as AngularConvertUnit)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#102B46]"
                  >
                    {ANGULAR_OPTIONS.map((u) => (
                      <option key={u.unit} value={u.unit}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {angFrom === AngularConvertUnit.DMS ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      DMS Components (Signed Angle Allowed)
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B46] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={angDmsNegative}
                        onChange={(e) => setAngDmsNegative(e.target.checked)}
                        className="rounded border-slate-300 text-[#20B89A]"
                      />
                      Negative Sign (−)
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="ang-dms-d" className="block text-xs text-slate-500 mb-1">Deg</label>
                      <input
                        id="ang-dms-d"
                        type="number"
                        value={angDmsDeg}
                        onChange={(e) => setAngDmsDeg(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ang-dms-m" className="block text-xs text-slate-500 mb-1">Min</label>
                      <input
                        id="ang-dms-m"
                        type="number"
                        value={angDmsMin}
                        onChange={(e) => setAngDmsMin(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ang-dms-s" className="block text-xs text-slate-500 mb-1">Sec</label>
                      <input
                        id="ang-dms-s"
                        type="number"
                        step="any"
                        value={angDmsSec}
                        onChange={(e) => setAngDmsSec(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="ang-val" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Angle Value ({ANGULAR_OPTIONS.find((a) => a.unit === angFrom)?.symbol})
                  </label>
                  <input
                    id="ang-val"
                    type="number"
                    step="any"
                    value={angInput}
                    onChange={(e) => setAngInput(e.target.value)}
                    placeholder="Supports negative, zero & boundary angles (e.g. -45, 360, 400)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums text-[#102B46] focus:outline-none focus:ring-2 focus:ring-[#20B89A]"
                  />
                </div>
              )}
            </>
          )}

          {category === ConverterCategory.COORDINATE_NOTATION && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: CoordinateConversionMode.PLANAR_UNITS_PRECISION, label: 'Planar E / N Units' },
                  { id: CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS, label: 'DD → DMS' },
                  { id: CoordinateConversionMode.GEOGRAPHIC_DMS_TO_DD, label: 'DMS → DD' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCoordMode(m.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      coordMode === m.id
                        ? 'bg-[#102B46] text-white border-[#102B46]'
                        : 'bg-[#F8FAFC] text-[#102B46] border-slate-200 hover:border-[#20B89A]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {coordMode === CoordinateConversionMode.PLANAR_UNITS_PRECISION ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="pl-e" className="block text-xs font-semibold text-slate-600 mb-1">
                        Easting (E)
                      </label>
                      <input
                        id="pl-e"
                        type="number"
                        step="any"
                        value={planarEasting}
                        onChange={(e) => setPlanarEasting(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="pl-n" className="block text-xs font-semibold text-slate-600 mb-1">
                        Northing (N)
                      </label>
                      <input
                        id="pl-n"
                        type="number"
                        step="any"
                        value={planarNorthing}
                        onChange={(e) => setPlanarNorthing(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="pl-from" className="block text-xs font-semibold text-slate-600 mb-1">
                        Source Unit
                      </label>
                      <select
                        id="pl-from"
                        value={planarFrom}
                        onChange={(e) => setPlanarFrom(e.target.value as DistanceConvertUnit)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        {DISTANCE_LIST.map((u) => (
                          <option key={u.unit} value={u.unit}>{u.name} ({u.symbol})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pl-to" className="block text-xs font-semibold text-slate-600 mb-1">
                        Target Unit
                      </label>
                      <select
                        id="pl-to"
                        value={planarTo}
                        onChange={(e) => setPlanarTo(e.target.value as DistanceConvertUnit)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        {DISTANCE_LIST.map((u) => (
                          <option key={u.unit} value={u.unit}>{u.name} ({u.symbol})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pl-prec" className="block text-xs font-semibold text-slate-600 mb-1">
                        Decimals
                      </label>
                      <select
                        id="pl-prec"
                        value={planarDecimals}
                        onChange={(e) => setPlanarDecimals(Number(e.target.value))}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        {[0, 2, 3, 4, 5, 6].map((p) => (
                          <option key={p} value={p}>{p} dp</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="geo-axis" className="block text-xs font-semibold text-slate-600 mb-1">
                        Coordinate Axis Validation
                      </label>
                      <select
                        id="geo-axis"
                        value={geoAxis}
                        onChange={(e) => setGeoAxis(e.target.value as GeographicAxis)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value={GeographicAxis.LATITUDE}>Latitude (N/S · ±90°)</option>
                        <option value={GeographicAxis.LONGITUDE}>Longitude (E/W · ±180°)</option>
                        <option value={GeographicAxis.UNSPECIFIED}>Unspecified Signed</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="geo-sec-prec" className="block text-xs font-semibold text-slate-600 mb-1">
                        DMS Seconds Precision
                      </label>
                      <select
                        id="geo-sec-prec"
                        value={geoSecPrecision}
                        onChange={(e) => setGeoSecPrecision(Number(e.target.value))}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                      >
                        {[0, 2, 3, 4, 6].map((p) => (
                          <option key={p} value={p}>{p} decimals</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {coordMode === CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS ? (
                    <div>
                      <label htmlFor="geo-dd" className="block text-xs font-semibold text-slate-600 mb-1">
                        Decimal Degrees Coordinate
                      </label>
                      <input
                        id="geo-dd"
                        type="number"
                        step="any"
                        value={geoDdInput}
                        onChange={(e) => setGeoDdInput(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600">DMS Coordinate</span>
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B46] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={geoDmsNeg}
                            onChange={(e) => setGeoDmsNeg(e.target.checked)}
                          />
                          South / West (−)
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          value={geoDmsDeg}
                          onChange={(e) => setGeoDmsDeg(e.target.value)}
                          placeholder="Deg"
                          className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                        />
                        <input
                          type="number"
                          value={geoDmsMin}
                          onChange={(e) => setGeoDmsMin(e.target.value)}
                          placeholder="Min"
                          className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                        />
                        <input
                          type="number"
                          step="any"
                          value={geoDmsSec}
                          onChange={(e) => setGeoDmsSec(e.target.value)}
                          placeholder="Sec"
                          className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleSwap}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#183B5E]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Swap Units</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#102B46] inline-flex items-center gap-2 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          {/* Useful Examples */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-500">Surveying Examples</div>
            <div className="flex flex-wrap gap-2">
              {category === ConverterCategory.DISTANCE &&
                [
                  { label: '100 ft → m', v: '100', f: DistanceConvertUnit.FEET, t: DistanceConvertUnit.METRES },
                  { label: '1 mi → km', v: '1', f: DistanceConvertUnit.MILES, t: DistanceConvertUnit.KILOMETRES },
                  { label: '125.5 yd → m', v: '125.5', f: DistanceConvertUnit.YARDS, t: DistanceConvertUnit.METRES },
                  { label: '25.4 mm → in', v: '25.4', f: DistanceConvertUnit.MILLIMETRES, t: DistanceConvertUnit.INCHES },
                ].map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => {
                      setDistInput(ex.v);
                      setDistFrom(ex.f);
                      setDistTo(ex.t);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    {ex.label}
                  </button>
                ))}

              {category === ConverterCategory.AREA &&
                [
                  { label: '2.5 ha → ac', v: '2.5', f: AreaConvertUnit.HECTARES, t: AreaConvertUnit.ACRES },
                  { label: '43560 ft² → ac', v: '43560', f: AreaConvertUnit.SQ_FEET, t: AreaConvertUnit.ACRES },
                  { label: '1 km² → ha', v: '1', f: AreaConvertUnit.SQ_KILOMETRES, t: AreaConvertUnit.HECTARES },
                  { label: '5000 m² → yd²', v: '5000', f: AreaConvertUnit.SQ_METRES, t: AreaConvertUnit.SQ_YARDS },
                ].map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => {
                      setAreaInput(ex.v);
                      setAreaFrom(ex.f);
                      setAreaTo(ex.t);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    {ex.label}
                  </button>
                ))}

              {category === ConverterCategory.ANGULAR && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAngFrom(AngularConvertUnit.DECIMAL_DEGREES);
                      setAngTo(AngularConvertUnit.GRADIANS);
                      setAngInput('90');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    90° → gon (100 gon)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAngFrom(AngularConvertUnit.DECIMAL_DEGREES);
                      setAngTo(AngularConvertUnit.GRADIANS);
                      setAngInput('-45');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    −45° signed vs WCB
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAngFrom(AngularConvertUnit.DMS);
                      setAngTo(AngularConvertUnit.RADIANS);
                      setAngDmsNegative(false);
                      setAngDmsDeg('180');
                      setAngDmsMin('0');
                      setAngDmsSec('0');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    180° 00' 00" → rad (π)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAngFrom(AngularConvertUnit.GRADIANS);
                      setAngTo(AngularConvertUnit.DECIMAL_DEGREES);
                      setAngInput('400');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    400 gon boundary
                  </button>
                </>
              )}

              {category === ConverterCategory.COORDINATE_NOTATION && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setCoordMode(CoordinateConversionMode.PLANAR_UNITS_PRECISION);
                      setPlanarEasting('500000');
                      setPlanarNorthing('800000');
                      setPlanarFrom(DistanceConvertUnit.METRES);
                      setPlanarTo(DistanceConvertUnit.FEET);
                      setPlanarDecimals(4);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    500000m, 800000m → ft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCoordMode(CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS);
                      setGeoAxis(GeographicAxis.LATITUDE);
                      setGeoDdInput('6.524379');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#102B46] hover:border-[#20B89A]"
                  >
                    6.524379° Lat → DMS
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Immediate Result & Matrix */}
        <div className="lg:col-span-6 space-y-5">
          {/* Distance Result */}
          {category === ConverterCategory.DISTANCE && distanceEval && (
            distanceEval.ok ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#18987F]">
                      {DISTANCE_UNIT_DEFS[distFrom].name} → {DISTANCE_UNIT_DEFS[distTo].name}
                    </div>
                    <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#102B46] break-all">
                      {formatConverterNumber(distanceEval.data.outputValue, displayDecimals)}{' '}
                      <span className="text-base text-[#18987F]">
                        {DISTANCE_UNIT_DEFS[distTo].symbol}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                      Exact Double: {distanceEval.data.outputValue.toPrecision(15)} {DISTANCE_UNIT_DEFS[distTo].symbol}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'dist',
                        `${formatConverterNumber(distanceEval.data.outputValue, displayDecimals)} ${DISTANCE_UNIT_DEFS[distTo].symbol}`
                      )
                    }
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A] shrink-0"
                  >
                    {copiedId === 'dist' ? <Check className="w-3.5 h-3.5 text-[#18987F]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'dist' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {distanceEval.data.notice && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>{distanceEval.data.notice}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-500 mb-2">All Distance Equivalents</div>
                  <div className="grid grid-cols-2 gap-2">
                    {DISTANCE_LIST.map((u) => (
                      <div key={u.unit} className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2">
                        <div className="text-[11px] text-slate-500">{u.name}</div>
                        <div className="text-xs font-bold font-mono tabular-nums text-[#102B46] mt-0.5 break-all">
                          {formatConverterNumber(distanceEval.data.allUnits[u.unit], displayDecimals)} {u.symbol}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <ErrorPanel message={distanceEval.error} />
            )
          )}

          {/* Area Result */}
          {category === ConverterCategory.AREA && areaEval && (
            areaEval.ok ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#18987F]">
                      {AREA_UNIT_DEFS[areaFrom].name} → {AREA_UNIT_DEFS[areaTo].name}
                    </div>
                    <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#102B46] break-all">
                      {formatConverterNumber(areaEval.data.outputValue, displayDecimals)}{' '}
                      <span className="text-base text-[#18987F]">
                        {AREA_UNIT_DEFS[areaTo].symbol}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                      Exact Double: {areaEval.data.outputValue.toPrecision(15)} {AREA_UNIT_DEFS[areaTo].symbol}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'area',
                        `${formatConverterNumber(areaEval.data.outputValue, displayDecimals)} ${AREA_UNIT_DEFS[areaTo].symbol}`
                      )
                    }
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A] shrink-0"
                  >
                    {copiedId === 'area' ? <Check className="w-3.5 h-3.5 text-[#18987F]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'area' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {areaEval.data.notice && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>{areaEval.data.notice}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-500 mb-2">All Area Equivalents</div>
                  <div className="grid grid-cols-2 gap-2">
                    {AREA_LIST.map((u) => (
                      <div key={u.unit} className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2">
                        <div className="text-[11px] text-slate-500">{u.name}</div>
                        <div className="text-xs font-bold font-mono tabular-nums text-[#102B46] mt-0.5 break-all">
                          {formatConverterNumber(areaEval.data.allUnits[u.unit], displayDecimals)} {u.symbol}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <ErrorPanel message={areaEval.error} />
            )
          )}

          {/* Angular Result */}
          {category === ConverterCategory.ANGULAR && angularEval && (
            angularEval.ok ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#18987F]">
                      Signed Angle Result ({ANGULAR_OPTIONS.find((a) => a.unit === angTo)?.name})
                    </div>
                    <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#102B46] break-all">
                      {angularEval.data.signedOutputFormatted}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('ang', angularEval.data.signedOutputFormatted)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A] shrink-0"
                  >
                    {copiedId === 'ang' ? <Check className="w-3.5 h-3.5 text-[#18987F]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'ang' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {/* Signed vs Normalized WCB Explicit Comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-1.5">
                    <div className="text-xs font-bold text-[#102B46]">Signed Angle (Unwrapped)</div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      Deg: {formatFixedClean(angularEval.data.signedDegrees, 6)}°
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      DMS: {formatDms(angularEval.data.signedDms, Math.min(displayDecimals, 6))}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      Rad: {formatFixedClean(angularEval.data.signedRadians, 8)} rad
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      Gon: {formatFixedClean(angularEval.data.signedGradians, 6)} gon
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F0FDFB] border border-[#20B89A]/40 p-3 space-y-1.5">
                    <div className="text-xs font-bold text-[#18987F]">Normalized WCB [0°, 360°)</div>
                    <div className="text-xs font-mono tabular-nums text-[#102B46]">
                      Deg: {formatFixedClean(angularEval.data.normalizedWcbDegrees, 6)}°
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#102B46]">
                      DMS: {formatDms(angularEval.data.normalizedWcbDms, Math.min(displayDecimals, 6))}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#102B46]">
                      Rad: {formatFixedClean(angularEval.data.normalizedWcbRadians, 8)} rad
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#102B46]">
                      Gon: {formatFixedClean(angularEval.data.normalizedWcbGradians, 6)} gon
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F4F6F9] px-3 py-2 text-xs text-slate-600 flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#102B46] shrink-0 mt-0.5" />
                  <span>
                    Signed angles preserve clockwise/counter-clockwise deflection sign and multi-circle rotations, while Normalized WCB wraps bearings modulo 360° (400 gon / 2π rad) into [0°, 360°).
                  </span>
                </div>
              </div>
            ) : (
              <ErrorPanel message={angularEval.error} />
            )
          )}

          {/* Coordinate Notation & Precision Result */}
          {category === ConverterCategory.COORDINATE_NOTATION && coordEval && (
            coordEval.ok ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                {coordEval.mode === 'PLANAR' ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[#18987F]">
                          Scaled Planar Coordinates ({DISTANCE_UNIT_DEFS[planarTo].symbol} · {coordEval.data.precisionDecimals} dp)
                        </div>
                        <div className="mt-2 space-y-1 font-mono tabular-nums">
                          <div className="text-lg font-bold text-[#102B46]">
                            E: {coordEval.data.formattedEasting} {DISTANCE_UNIT_DEFS[planarTo].symbol}
                          </div>
                          <div className="text-lg font-bold text-[#102B46]">
                            N: {coordEval.data.formattedNorthing} {DISTANCE_UNIT_DEFS[planarTo].symbol}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            'coord-pl',
                            `E ${coordEval.data.formattedEasting} ${DISTANCE_UNIT_DEFS[planarTo].symbol}, N ${coordEval.data.formattedNorthing} ${DISTANCE_UNIT_DEFS[planarTo].symbol}`
                          )
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A]"
                      >
                        {copiedId === 'coord-pl' ? <Check className="w-3.5 h-3.5 text-[#18987F]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === 'coord-pl' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                      <Info className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{coordEval.data.disclaimer}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[#18987F]">
                          Geographic Coordinate Notation
                        </div>
                        <div className="mt-2 space-y-1 font-mono tabular-nums">
                          <div className="text-lg font-bold text-[#102B46]">
                            DMS: {coordEval.data.formattedDmsWithHemisphere}
                          </div>
                          <div className="text-sm font-semibold text-slate-700">
                            Signed DMS: {coordEval.data.formattedDms}
                          </div>
                          <div className="text-sm font-semibold text-slate-700">
                            Decimal: {coordEval.data.formattedDecimal}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            'coord-geo',
                            `${coordEval.data.formattedDmsWithHemisphere} (${coordEval.data.formattedDecimal})`
                          )
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#102B46] inline-flex items-center gap-1.5 hover:border-[#20B89A]"
                      >
                        {copiedId === 'coord-geo' ? <Check className="w-3.5 h-3.5 text-[#18987F]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === 'coord-geo' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                      <Info className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{coordEval.data.disclaimer}</span>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <ErrorPanel message={coordEval.error} />
            )
          )}
        </div>
      </div>
    </ModuleShell>
  );
};

const ErrorPanel: React.FC<{ message: string }> = ({ message }) => (
  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 flex items-start gap-3">
    <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
    <div>
      <div className="text-sm font-bold text-rose-900">Invalid Conversion Input</div>
      <div className="text-xs text-rose-800 mt-1">{message}</div>
    </div>
  </div>
);
