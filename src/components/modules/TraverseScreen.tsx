import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  Calculator,
  Download,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  AngleFormat,
  BearingSystem,
  DistanceUnit,
  Quadrant,
  SurveyValidationError,
  TraverseInput,
  TraverseLegInput,
  TraverseResult,
  calculateSequentialTraverse,
  exportTraverseScheduleToCsv,
  formatDms,
  formatFixedClean,
  formatQbDms,
  formatSignedFixed,
  parseRequiredInteger,
  parseRequiredNumber,
} from '../../domain/surveying/index.ts';
import { TraversePlotSvg } from '../visualizations/TraversePlotSvg.tsx';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface EditableTraverseLeg {
  id: string;
  fromStation: string;
  toStation: string;
  quadrant: Quadrant;
  bearingDecimal: string;
  dmsDeg: string;
  dmsMin: string;
  dmsSec: string;
  distance: string;
}

interface TraverseScreenProps {
  initialLoad?: { input: TraverseInput; result: TraverseResult } | null;
  preferences?: CoordovaPreferences;
  onBack?: () => void;
  onSaveTraverse: (input: TraverseInput, result: TraverseResult) => boolean | void;
}

const QUADRANTS: Quadrant[] = [Quadrant.NE, Quadrant.SE, Quadrant.SW, Quadrant.NW];

function createEmptyLeg(fromStation: string, toStation: string): EditableTraverseLeg {
  return {
    id: `leg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fromStation,
    toStation,
    quadrant: Quadrant.NE,
    bearingDecimal: '',
    dmsDeg: '',
    dmsMin: '',
    dmsSec: '',
    distance: '',
  };
}

export const TraverseScreen: React.FC<TraverseScreenProps> = ({
  initialLoad,
  preferences,
  onBack,
  onSaveTraverse,
}) => {
  const [traverseName, setTraverseName] = useState('Boundary Traverse 01');
  const [startStation, setStartStation] = useState('A');
  const [startEasting, setStartEasting] = useState('');
  const [startNorthing, setStartNorthing] = useState('');
  const [bearingSystem, setBearingSystem] = useState<BearingSystem>(
    preferences?.defaultBearingSystem ?? BearingSystem.WCB
  );
  const [angleFormat, setAngleFormat] = useState<AngleFormat>(
    preferences?.defaultAngleFormat ?? AngleFormat.DECIMAL
  );
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(
    preferences?.defaultDistanceUnit ?? DistanceUnit.METRES
  );

  const [legs, setLegs] = useState<EditableTraverseLeg[]>([
    createEmptyLeg('A', 'B'),
    createEmptyLeg('B', 'C'),
  ]);

  const [lastInput, setLastInput] = useState<TraverseInput | null>(null);
  const [result, setResult] = useState<TraverseResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const coordPrec = preferences?.coordinatePrecision ?? 4;
  const distPrec = preferences?.distancePrecision ?? 4;

  useEffect(() => {
    if (!initialLoad) return;
    const { input, result: loadedResult } = initialLoad;
    setTraverseName(input.traverseName);
    setStartStation(input.startStation);
    setStartEasting(String(input.startEasting));
    setStartNorthing(String(input.startNorthing));
    setBearingSystem(input.bearingSystem);
    setAngleFormat(input.angleFormat);
    setDistanceUnit(input.distanceUnit);

    setLegs(
      input.legs.map((leg, idx) => ({
        id: `loaded-${idx}-${Date.now()}`,
        fromStation: leg.fromStation,
        toStation: leg.toStation,
        quadrant: leg.quadrant ?? Quadrant.NE,
        bearingDecimal:
          leg.bearingDecimal !== undefined ? String(leg.bearingDecimal) : '',
        dmsDeg: leg.bearingDms ? String(leg.bearingDms.degrees) : '',
        dmsMin: leg.bearingDms ? String(leg.bearingDms.minutes) : '',
        dmsSec: leg.bearingDms ? String(leg.bearingDms.seconds) : '',
        distance: String(leg.distance),
      }))
    );

    setLastInput(input);
    setResult(loadedResult);
    setErrorMessage(null);
    setSavedNotice(false);
  }, [initialLoad]);

  const handleStartStationChange = (nextStart: string) => {
    setStartStation(nextStart);
    setLegs((prev) => {
      if (prev.length === 0) return prev;
      const updated = [...prev];
      updated[0] = { ...updated[0], fromStation: nextStart };
      return updated;
    });
  };

  const handleLegChange = (
    index: number,
    patch: Partial<EditableTraverseLeg>
  ) => {
    setLegs((prev) => {
      const updated = prev.map((leg, idx) =>
        idx === index ? { ...leg, ...patch } : leg
      );
      if (patch.toStation !== undefined && index + 1 < updated.length) {
        updated[index + 1] = {
          ...updated[index + 1],
          fromStation: patch.toStation,
        };
      }
      return updated;
    });
  };

  const handleAddLeg = () => {
    setLegs((prev) => {
      const last = prev[prev.length - 1];
      const nextFrom = last ? last.toStation : startStation;
      const nextTo = `STN-${prev.length + 2}`;
      return [...prev, createEmptyLeg(nextFrom, nextTo)];
    });
  };

  const handleRemoveLeg = (index: number) => {
    setLegs((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((_, idx) => idx !== index);
      // Re-chain From stations cleanly after removal
      return filtered.map((leg, idx) => ({
        ...leg,
        fromStation: idx === 0 ? startStation : filtered[idx - 1].toStation,
      }));
    });
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);

    try {
      const parsedStartE = parseRequiredNumber(
        startEasting,
        'Starting Easting',
        'startEasting'
      );
      const parsedStartN = parseRequiredNumber(
        startNorthing,
        'Starting Northing',
        'startNorthing'
      );

      const parsedLegs: TraverseLegInput[] = legs.map((leg, idx) => {
        const legNum = idx + 1;
        const labelPrefix = `Leg ${legNum} (${leg.fromStation.trim() || '?'} → ${
          leg.toStation.trim() || '?'
        })`;

        const dist = parseRequiredNumber(
          leg.distance,
          `${labelPrefix} Distance`,
          `leg-${idx}-distance`
        );

        if (angleFormat === AngleFormat.DECIMAL) {
          const bearingDec = parseRequiredNumber(
            leg.bearingDecimal,
            `${labelPrefix} Bearing`,
            `leg-${idx}-bearing`
          );
          return {
            fromStation: leg.fromStation,
            toStation: leg.toStation,
            quadrant: leg.quadrant,
            bearingDecimal: bearingDec,
            distance: dist,
          };
        } else {
          const deg = parseRequiredInteger(
            leg.dmsDeg,
            `${labelPrefix} Degrees`,
            `leg-${idx}-deg`
          );
          const min = parseRequiredInteger(
            leg.dmsMin,
            `${labelPrefix} Minutes`,
            `leg-${idx}-min`
          );
          const sec = parseRequiredNumber(
            leg.dmsSec,
            `${labelPrefix} Seconds`,
            `leg-${idx}-sec`
          );
          return {
            fromStation: leg.fromStation,
            toStation: leg.toStation,
            quadrant: leg.quadrant,
            bearingDms: { degrees: deg, minutes: min, seconds: sec },
            distance: dist,
          };
        }
      });

      const traverseInput: TraverseInput = {
        traverseName,
        startStation,
        startEasting: parsedStartE,
        startNorthing: parsedStartN,
        bearingSystem,
        angleFormat,
        distanceUnit,
        legs: parsedLegs,
      };

      const computed = calculateSequentialTraverse(traverseInput);
      setLastInput(traverseInput);
      setResult(computed);
      setErrorMessage(null);
    } catch (err) {
      setResult(null);
      setLastInput(null);
      if (err instanceof SurveyValidationError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to compute sequential traverse. Verify all leg inputs.');
      }
    }
  };

  const handleReset = () => {
    setTraverseName('');
    setStartStation('A');
    setStartEasting('');
    setStartNorthing('');
    setBearingSystem(BearingSystem.WCB);
    setAngleFormat(AngleFormat.DECIMAL);
    setDistanceUnit(DistanceUnit.METRES);
    setLegs([createEmptyLeg('A', 'B')]);
    setLastInput(null);
    setResult(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const handleSave = () => {
    if (!lastInput || !result) return;
    const ok = onSaveTraverse(lastInput, result);
    if (ok === false) {
      setSavedNotice(false);
      setErrorMessage('Could not save Traverse calculation to offline browser storage.');
      return;
    }
    setErrorMessage(null);
    setSavedNotice(true);
  };

  const handleExportCsv = () => {
    if (!result) return;
    const csv = exportTraverseScheduleToCsv(result);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const safeName =
      result.traverseName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') ||
      'coordova_traverse';
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}_schedule.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const distUnitLabel = distanceUnit === DistanceUnit.KILOMETRES ? 'km' : 'm';

  return (
    <ModuleShell
      moduleNumber={4}
      categoryLabel="Traverse Surveying"
      title="Traverse Computation"
      description="Compute connected traverse legs sequentially, propagating Easting and Northing from each calculated station to the next."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[4]}
    >

      {/* Traverse Setup & Dynamic Legs Form */}
      <form onSubmit={handleCalculate} noValidate className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-bold text-[#102B46]">Traverse Setup &amp; Origin</h2>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label
                htmlFor="trav-name"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Traverse / Project Name *
              </label>
              <input
                id="trav-name"
                type="text"
                value={traverseName}
                onChange={(e) => setTraverseName(e.target.value)}
                placeholder="e.g. Perimeter Traverse Block C"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-medium text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>

            <div>
              <label
                htmlFor="trav-start-stn"
                className="block text-xs font-semibold text-[#102B46] mb-1.5"
              >
                Starting Station *
              </label>
              <input
                id="trav-start-stn"
                type="text"
                value={startStation}
                onChange={(e) => handleStartStationChange(e.target.value)}
                placeholder="e.g. A"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-semibold text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="trav-start-e"
                  className="block text-xs font-semibold text-[#102B46] mb-1.5"
                >
                  Start Easting *
                </label>
                <input
                  id="trav-start-e"
                  type="text"
                  inputMode="decimal"
                  value={startEasting}
                  onChange={(e) => setStartEasting(e.target.value)}
                  placeholder="500000"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
              <div>
                <label
                  htmlFor="trav-start-n"
                  className="block text-xs font-semibold text-[#102B46] mb-1.5"
                >
                  Start Northing *
                </label>
                <input
                  id="trav-start-n"
                  type="text"
                  inputMode="decimal"
                  value={startNorthing}
                  onChange={(e) => setStartNorthing(e.target.value)}
                  placeholder="800000"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
            </div>
          </div>

          {/* Selectors: Bearing System, Angle Format, Distance Unit */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Bearing Format
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => setBearingSystem(BearingSystem.WCB)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    bearingSystem === BearingSystem.WCB
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  WCB (0°–360°)
                </button>
                <button
                  type="button"
                  onClick={() => setBearingSystem(BearingSystem.QB)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    bearingSystem === BearingSystem.QB
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  QB (0°–90°)
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Angle Input
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => setAngleFormat(AngleFormat.DECIMAL)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    angleFormat === AngleFormat.DECIMAL
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Decimal (°)
                </button>
                <button
                  type="button"
                  onClick={() => setAngleFormat(AngleFormat.DMS)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    angleFormat === AngleFormat.DMS
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  DMS (° &apos; &quot;)
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Distance Unit
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => setDistanceUnit(DistanceUnit.METRES)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    distanceUnit === DistanceUnit.METRES
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Metres (m)
                </button>
                <button
                  type="button"
                  onClick={() => setDistanceUnit(DistanceUnit.KILOMETRES)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    distanceUnit === DistanceUnit.KILOMETRES
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Kilometres (km)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Traverse Legs Table */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#102B46]">Traverse Legs</h2>
              <p className="text-xs text-slate-500">
                Each leg calculates its target station using the previous leg&apos;s coordinates.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddLeg}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#20B89A] text-white text-xs font-semibold px-4 py-2 hover:bg-[#18987F] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Leg</span>
            </button>
          </div>

          <div className="space-y-3">
            {legs.map((leg, idx) => {
              const legRes = result?.legs[idx] ?? null;
              return (
                <div
                  key={leg.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#102B46]">
                      Leg {idx + 1}
                    </span>
                    {legs.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove Leg ${idx + 1}`}
                        onClick={() => handleRemoveLeg(idx)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                    {/* From Station */}
                    <div className="lg:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        From Station
                      </label>
                      <input
                        type="text"
                        value={leg.fromStation}
                        onChange={(e) =>
                          handleLegChange(idx, { fromStation: e.target.value })
                        }
                        placeholder="From"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    </div>

                    {/* To Station */}
                    <div className="lg:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        To Station
                      </label>
                      <input
                        type="text"
                        value={leg.toStation}
                        onChange={(e) =>
                          handleLegChange(idx, { toStation: e.target.value })
                        }
                        placeholder="To"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    </div>

                    {/* Quadrant (when QB) */}
                    {bearingSystem === BearingSystem.QB && (
                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Quadrant
                        </label>
                        <select
                          aria-label={`Leg ${idx + 1} Quadrant`}
                          value={leg.quadrant}
                          onChange={(e) =>
                            handleLegChange(idx, {
                              quadrant: e.target.value as Quadrant,
                            })
                          }
                          className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                        >
                          {QUADRANTS.map((q) => (
                            <option key={q} value={q}>
                              {q}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Bearing */}
                    {angleFormat === AngleFormat.DECIMAL ? (
                      <div
                        className={
                          bearingSystem === BearingSystem.QB
                            ? 'lg:col-span-3'
                            : 'lg:col-span-5'
                        }
                      >
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {bearingSystem === BearingSystem.WCB
                            ? 'WCB (0°–360°)'
                            : `QB Angle in ${leg.quadrant} (0°–90°)`}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={leg.bearingDecimal}
                          onChange={(e) =>
                            handleLegChange(idx, { bearingDecimal: e.target.value })
                          }
                          placeholder={
                            bearingSystem === BearingSystem.WCB ? 'e.g. 45.0' : 'e.g. 45.0'
                          }
                          className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div
                        className={
                          bearingSystem === BearingSystem.QB
                            ? 'lg:col-span-4'
                            : 'lg:col-span-5'
                        }
                      >
                        <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Bearing (D° M&apos; S&quot;)
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Leg ${idx + 1} Degrees`}
                            value={leg.dmsDeg}
                            onChange={(e) =>
                              handleLegChange(idx, { dmsDeg: e.target.value })
                            }
                            placeholder="Deg"
                            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                          />
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Leg ${idx + 1} Minutes`}
                            value={leg.dmsMin}
                            onChange={(e) =>
                              handleLegChange(idx, { dmsMin: e.target.value })
                            }
                            placeholder="Min"
                            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Leg ${idx + 1} Seconds`}
                            value={leg.dmsSec}
                            onChange={(e) =>
                              handleLegChange(idx, { dmsSec: e.target.value })
                            }
                            placeholder="Sec"
                            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* Distance */}
                    <div
                      className={
                        bearingSystem === BearingSystem.QB && angleFormat === AngleFormat.DMS
                          ? 'lg:col-span-2'
                          : 'lg:col-span-3'
                      }
                    >
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Distance ({distUnitLabel})
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={leg.distance}
                        onChange={(e) =>
                          handleLegChange(idx, { distance: e.target.value })
                        }
                        placeholder={distUnitLabel === 'km' ? 'e.g. 0.125' : 'e.g. 125.000'}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Per-Leg Computed Breakdown */}
                  {legRes && (
                    <div className="pt-2.5 border-t border-slate-200/70 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-[11px] text-slate-500 font-sans block">
                          Latitude (ΔN)
                        </span>
                        <span className="font-semibold text-[#18987F]">
                          {formatSignedFixed(legRes.latitude, coordPrec)} m
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 font-sans block">
                          Departure (ΔE)
                        </span>
                        <span className="font-semibold text-[#18987F]">
                          {formatSignedFixed(legRes.departure, coordPrec)} m
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 font-sans block">
                          Easting ({legRes.toStation})
                        </span>
                        <span className="font-semibold text-[#102B46]">
                          {formatFixedClean(legRes.resultingEasting, coordPrec)} m
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 font-sans block">
                          Northing ({legRes.toStation})
                        </span>
                        <span className="font-semibold text-[#102B46]">
                          {formatFixedClean(legRes.resultingNorthing, coordPrec)} m
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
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

          {result && result.warnings.length > 0 && (
            <div
              role="status"
              className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 space-y-1 text-xs text-amber-900"
            >
              {result.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B46] text-white text-sm font-semibold px-5 py-3 hover:bg-[#183B5E] active:scale-[0.99] transition-all"
            >
              <Calculator className="w-4 h-4" />
              <span>Calculate Traverse</span>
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
        </div>
      </form>

      {/* Results: Coordinate Schedule + Network Plot */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#102B46]">
                  Coordinate Schedule — {result.traverseName}
                </h2>
                <p className="text-xs text-slate-500">
                  Values displayed to {coordPrec} decimal places (metres); double precision preserved internally
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSave}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#20B89A] text-white text-xs font-semibold px-3.5 py-2 hover:bg-[#18987F] transition-colors"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  <span>{savedNotice ? 'Saved' : 'Save Traverse'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-[#102B46] text-xs font-semibold px-3.5 py-2 hover:bg-slate-50 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#102B46] text-white">
                    <th className="py-2.5 px-3 font-semibold">Station</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Easting (m)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Northing (m)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Latitude (m)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Departure (m)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {result.schedule.map((row, idx) => (
                    <tr
                      key={`${row.station}-${idx}`}
                      className={row.isStart ? 'bg-[#F8FAFC]' : 'bg-white'}
                    >
                      <td className="py-2.5 px-3 font-sans font-bold text-[#102B46]">
                        {row.station}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#102B46] font-medium">
                        {formatFixedClean(row.easting, coordPrec)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#102B46] font-medium">
                        {formatFixedClean(row.northing, coordPrec)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#18987F]">
                        {row.latitude === null ? '—' : formatSignedFixed(row.latitude, coordPrec)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#18987F]">
                        {row.departure === null ? '—' : formatSignedFixed(row.departure, coordPrec)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Leg Bearings Summary */}
            <div className="pt-2">
              <h3 className="text-xs font-bold text-[#102B46] mb-2">Leg Bearing &amp; Distance Summary</h3>
              <div className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                {result.legs.map((leg) => (
                  <div
                    key={leg.legIndex}
                    className="py-2 flex flex-wrap items-center justify-between gap-2 text-slate-600"
                  >
                    <span className="font-sans font-semibold text-[#102B46]">
                      {leg.fromStation} → {leg.toStation}
                    </span>
                    <span>
                      WCB {formatDms(leg.wcbDms)} ({formatQbDms(leg.qb)}) ·{' '}
                      {formatFixedClean(leg.distanceMetres, distPrec)} m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <TraversePlotSvg
              result={result}
              coordinatePrecision={coordPrec}
              distancePrecision={distPrec}
            />
          </div>
        </div>
      )}
    </ModuleShell>
  );
};
