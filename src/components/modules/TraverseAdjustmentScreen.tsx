import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  Download,
  Import,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  AdjustmentMethod,
  AngleFormat,
  AngularConvention,
  AngularStatus,
  BearingSystem,
  DistanceUnit,
  ObservedAngleInput,
  Quadrant,
  SavedComputation,
  SurveyValidationError,
  TraverseAdjustmentInput,
  TraverseAdjustmentLegInput,
  TraverseAdjustmentResult,
  TraverseInput,
  TraverseType,
  calculateTraverseAdjustment,
  exportAdjustmentScheduleToCsv,
  formatDms,
  formatFixedClean,
  formatQbDms,
  formatSignedFixed,
  parseRequiredInteger,
  parseRequiredNumber,
} from '../../domain/surveying/index.ts';
import { AdjustmentPlotSvg } from '../visualizations/AdjustmentPlotSvg.tsx';
import { ModuleShell } from '../layout/ModuleShell.tsx';
import { MODULE_HELP_DATA } from '../layout/moduleHelpData.ts';
import { CoordovaPreferences } from '../../data/preferencesStorage.ts';

interface EditableAdjustmentLeg {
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

interface EditableObservedAngle {
  id: string;
  station: string;
  angleDecimal: string;
  dmsDeg: string;
  dmsMin: string;
  dmsSec: string;
  weight: string;
}

interface TraverseAdjustmentScreenProps {
  savedTraverses: Array<Extract<SavedComputation, { type: 'TRAVERSE' }>>;
  initialLoad?: { input: TraverseAdjustmentInput; result: TraverseAdjustmentResult } | null;
  preferences?: CoordovaPreferences;
  onBack?: () => void;
  onSaveAdjustment: (input: TraverseAdjustmentInput, result: TraverseAdjustmentResult) => boolean | void;
}

const QUADRANTS: Quadrant[] = [Quadrant.NE, Quadrant.SE, Quadrant.SW, Quadrant.NW];

function createEmptyLeg(fromStation: string, toStation: string): EditableAdjustmentLeg {
  return {
    id: `adj-leg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

function syncObservedAngles(
  traverseType: TraverseType,
  startStation: string,
  legs: EditableAdjustmentLeg[],
  existing: EditableObservedAngle[]
): EditableObservedAngle[] {
  const stationLabels =
    traverseType === TraverseType.CLOSED
      ? [
          startStation.trim() || 'Start',
          ...legs.slice(0, -1).map((l, idx) => l.toStation.trim() || `Stn ${idx + 2}`),
        ]
      : [
          startStation.trim() || 'Start',
          ...legs.map((l, idx) => l.toStation.trim() || `Stn ${idx + 2}`),
        ];

  return stationLabels.map((stn, idx) => {
    const prev = existing[idx];
    if (prev) return { ...prev, station: stn };
    return {
      id: `ang-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      station: stn,
      angleDecimal: '',
      dmsDeg: '',
      dmsMin: '',
      dmsSec: '',
      weight: '',
    };
  });
}

export const TraverseAdjustmentScreen: React.FC<TraverseAdjustmentScreenProps> = ({
  savedTraverses,
  initialLoad,
  preferences,
  onBack,
  onSaveAdjustment,
}) => {
  const coordPrec = preferences?.coordinatePrecision ?? 4;
  const distPrec = preferences?.distancePrecision ?? 4;
  const [projectName, setProjectName] = useState('Boundary Adjustment 01');
  const [traverseType, setTraverseType] = useState<TraverseType>(TraverseType.CLOSED);
  const [startStation, setStartStation] = useState('A');
  const [startEasting, setStartEasting] = useState('1000');
  const [startNorthing, setStartNorthing] = useState('2000');
  const [endControlStation, setEndControlStation] = useState('E');
  const [endControlEasting, setEndControlEasting] = useState('');
  const [endControlNorthing, setEndControlNorthing] = useState('');

  const [bearingSystem, setBearingSystem] = useState<BearingSystem>(
    preferences?.defaultBearingSystem ?? BearingSystem.WCB
  );
  const [angleFormat, setAngleFormat] = useState<AngleFormat>(
    preferences?.defaultAngleFormat ?? AngleFormat.DECIMAL
  );
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(
    preferences?.defaultDistanceUnit ?? DistanceUnit.METRES
  );
  const [adjustmentMethod, setAdjustmentMethod] = useState<AdjustmentMethod>(
    AdjustmentMethod.BOWDITCH
  );

  const [hasAngularObservations, setHasAngularObservations] = useState(false);
  const [angularConvention, setAngularConvention] = useState<AngularConvention>(
    AngularConvention.CLOCKWISE_INTERIOR
  );
  const [openingControlBearingWcb, setOpeningControlBearingWcb] = useState('');
  const [closingControlBearingWcb, setClosingControlBearingWcb] = useState('');

  const [legs, setLegs] = useState<EditableAdjustmentLeg[]>([
    {
      id: 'init-1',
      fromStation: 'A',
      toStation: 'B',
      quadrant: Quadrant.NE,
      bearingDecimal: '0',
      dmsDeg: '0',
      dmsMin: '0',
      dmsSec: '0',
      distance: '100',
    },
    {
      id: 'init-2',
      fromStation: 'B',
      toStation: 'C',
      quadrant: Quadrant.NE,
      bearingDecimal: '90',
      dmsDeg: '90',
      dmsMin: '0',
      dmsSec: '0',
      distance: '200',
    },
    {
      id: 'init-3',
      fromStation: 'C',
      toStation: 'D',
      quadrant: Quadrant.SE,
      bearingDecimal: '180',
      dmsDeg: '180',
      dmsMin: '0',
      dmsSec: '0',
      distance: '100.4',
    },
    {
      id: 'init-4',
      fromStation: 'D',
      toStation: 'A',
      quadrant: Quadrant.NW,
      bearingDecimal: '270',
      dmsDeg: '270',
      dmsMin: '0',
      dmsSec: '0',
      distance: '199.6',
    },
  ]);

  const [observedAngles, setObservedAngles] = useState<EditableObservedAngle[]>(() =>
    syncObservedAngles(TraverseType.CLOSED, 'A', [
      createEmptyLeg('A', 'B'),
      createEmptyLeg('B', 'C'),
      createEmptyLeg('C', 'D'),
      createEmptyLeg('D', 'A'),
    ], [])
  );

  const [selectedImportId, setSelectedImportId] = useState('');
  const [lastInput, setLastInput] = useState<TraverseAdjustmentInput | null>(null);
  const [result, setResult] = useState<TraverseAdjustmentResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!initialLoad) return;
    const { input, result: loadedResult } = initialLoad;
    setProjectName(input.projectName);
    setTraverseType(input.traverseType);
    setStartStation(input.startStation);
    setStartEasting(String(input.startEasting));
    setStartNorthing(String(input.startNorthing));
    setEndControlStation(input.endControlStation ?? '');
    setEndControlEasting(
      input.endControlEasting !== undefined ? String(input.endControlEasting) : ''
    );
    setEndControlNorthing(
      input.endControlNorthing !== undefined ? String(input.endControlNorthing) : ''
    );
    setBearingSystem(input.bearingSystem);
    setAngleFormat(input.angleFormat);
    setDistanceUnit(input.distanceUnit);
    setAdjustmentMethod(input.adjustmentMethod);
    setHasAngularObservations(input.hasAngularObservations);
    setAngularConvention(input.angularConvention ?? AngularConvention.CLOCKWISE_INTERIOR);
    setOpeningControlBearingWcb(
      input.openingControlBearingWcb !== undefined ? String(input.openingControlBearingWcb) : ''
    );
    setClosingControlBearingWcb(
      input.closingControlBearingWcb !== undefined ? String(input.closingControlBearingWcb) : ''
    );

    const mappedLegs: EditableAdjustmentLeg[] = input.legs.map((l, idx) => ({
      id: `loaded-leg-${idx}-${Date.now()}`,
      fromStation: l.fromStation,
      toStation: l.toStation,
      quadrant: l.quadrant ?? Quadrant.NE,
      bearingDecimal: l.bearingDecimal !== undefined ? String(l.bearingDecimal) : '',
      dmsDeg: l.bearingDms ? String(l.bearingDms.degrees) : '',
      dmsMin: l.bearingDms ? String(l.bearingDms.minutes) : '',
      dmsSec: l.bearingDms ? String(l.bearingDms.seconds) : '',
      distance: String(l.distance),
    }));
    setLegs(mappedLegs);

    const mappedAngles: EditableObservedAngle[] = (input.observedAngles ?? []).map((a, idx) => ({
      id: `loaded-ang-${idx}-${Date.now()}`,
      station: a.station,
      angleDecimal: a.angleDecimal !== undefined ? String(a.angleDecimal) : '',
      dmsDeg: a.angleDms ? String(a.angleDms.degrees) : '',
      dmsMin: a.angleDms ? String(a.angleDms.minutes) : '',
      dmsSec: a.angleDms ? String(a.angleDms.seconds) : '',
      weight: a.weight !== undefined && a.weight !== null ? String(a.weight) : '',
    }));
    setObservedAngles(
      syncObservedAngles(input.traverseType, input.startStation, mappedLegs, mappedAngles)
    );

    setLastInput(input);
    setResult(loadedResult);
    setErrorMessage(null);
    setSavedNotice(false);
  }, [initialLoad]);

  const handleTraverseTypeChange = (nextType: TraverseType) => {
    setTraverseType(nextType);
    setObservedAngles((prev) => syncObservedAngles(nextType, startStation, legs, prev));
    setResult(null);
    setErrorMessage(null);
  };

  const handleStartStationChange = (nextStart: string) => {
    setStartStation(nextStart);
    setLegs((prev) => {
      if (prev.length === 0) return prev;
      const updated = [...prev];
      updated[0] = { ...updated[0], fromStation: nextStart };
      setObservedAngles((angPrev) =>
        syncObservedAngles(traverseType, nextStart, updated, angPrev)
      );
      return updated;
    });
  };

  const handleLegChange = (index: number, patch: Partial<EditableAdjustmentLeg>) => {
    setLegs((prev) => {
      const updated = prev.map((l, idx) => (idx === index ? { ...l, ...patch } : l));
      if (patch.toStation !== undefined && index + 1 < updated.length) {
        updated[index + 1] = { ...updated[index + 1], fromStation: patch.toStation };
      }
      if (patch.toStation !== undefined) {
        setObservedAngles((angPrev) =>
          syncObservedAngles(traverseType, startStation, updated, angPrev)
        );
      }
      return updated;
    });
  };

  const handleAddLeg = () => {
    setLegs((prev) => {
      const last = prev[prev.length - 1];
      const nextFrom = last ? last.toStation : startStation;
      const nextTo =
        traverseType === TraverseType.CLOSED ? startStation : `STN-${prev.length + 2}`;
      const nextLegs = [...prev, createEmptyLeg(nextFrom, nextTo)];
      setObservedAngles((angPrev) =>
        syncObservedAngles(traverseType, startStation, nextLegs, angPrev)
      );
      return nextLegs;
    });
    setResult(null);
  };

  const handleRemoveLeg = (index: number) => {
    setLegs((prev) => {
      if (prev.length <= 2) return prev;
      const filtered = prev.filter((_, i) => i !== index);
      const rechained = filtered.map((leg, i) => ({
        ...leg,
        fromStation: i === 0 ? startStation : filtered[i - 1].toStation,
      }));
      setObservedAngles((angPrev) =>
        syncObservedAngles(traverseType, startStation, rechained, angPrev)
      );
      return rechained;
    });
    setResult(null);
  };

  const handleImportSequentialTraverse = () => {
    const found = savedTraverses.find((t) => t.id === selectedImportId);
    if (!found) return;
    const trav: TraverseInput = found.input;
    const closesToStart =
      trav.legs[trav.legs.length - 1]?.toStation.toLowerCase() ===
      trav.startStation.toLowerCase();
    const inferredType = closesToStart ? TraverseType.CLOSED : TraverseType.LINK;

    setProjectName(`${trav.traverseName} — Adjustment`);
    setTraverseType(inferredType);
    setStartStation(trav.startStation);
    setStartEasting(String(trav.startEasting));
    setStartNorthing(String(trav.startNorthing));
    setEndControlStation(
      inferredType === TraverseType.LINK
        ? trav.legs[trav.legs.length - 1]?.toStation ?? ''
        : ''
    );
    setEndControlEasting('');
    setEndControlNorthing('');
    setBearingSystem(trav.bearingSystem);
    setAngleFormat(trav.angleFormat);
    setDistanceUnit(trav.distanceUnit);
    setHasAngularObservations(false);

    const mappedLegs: EditableAdjustmentLeg[] = trav.legs.map((l, idx) => ({
      id: `imp-leg-${idx}-${Date.now()}`,
      fromStation: l.fromStation,
      toStation: l.toStation,
      quadrant: l.quadrant ?? Quadrant.NE,
      bearingDecimal: l.bearingDecimal !== undefined ? String(l.bearingDecimal) : '',
      dmsDeg: l.bearingDms ? String(l.bearingDms.degrees) : '',
      dmsMin: l.bearingDms ? String(l.bearingDms.minutes) : '',
      dmsSec: l.bearingDms ? String(l.bearingDms.seconds) : '',
      distance: String(l.distance),
    }));
    setLegs(mappedLegs);
    setObservedAngles(syncObservedAngles(inferredType, trav.startStation, mappedLegs, []));
    setResult(null);
    setLastInput(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const runAdjustment = (methodOverride?: AdjustmentMethod) => {
    setSavedNotice(false);
    const activeMethod = methodOverride ?? adjustmentMethod;

    try {
      const parsedStartE = parseRequiredNumber(startEasting, 'Starting Easting', 'startEasting');
      const parsedStartN = parseRequiredNumber(startNorthing, 'Starting Northing', 'startNorthing');

      const parsedEndE =
        traverseType === TraverseType.LINK
          ? parseRequiredNumber(endControlEasting, 'Ending Control Easting', 'endControlEasting')
          : undefined;
      const parsedEndN =
        traverseType === TraverseType.LINK
          ? parseRequiredNumber(endControlNorthing, 'Ending Control Northing', 'endControlNorthing')
          : undefined;

      const parsedLegs: TraverseAdjustmentLegInput[] = legs.map((leg, idx) => {
        const legNum = idx + 1;
        const prefix = `Leg ${legNum} (${leg.fromStation.trim() || '?'} → ${
          leg.toStation.trim() || '?'
        })`;
        const dist = parseRequiredNumber(leg.distance, `${prefix} Distance`, `leg-${idx}-distance`);
        if (angleFormat === AngleFormat.DECIMAL) {
          return {
            fromStation: leg.fromStation,
            toStation: leg.toStation,
            quadrant: leg.quadrant,
            bearingDecimal: parseRequiredNumber(
              leg.bearingDecimal,
              `${prefix} Bearing`,
              `leg-${idx}-bearing`
            ),
            distance: dist,
          };
        }
        return {
          fromStation: leg.fromStation,
          toStation: leg.toStation,
          quadrant: leg.quadrant,
          bearingDms: {
            degrees: parseRequiredInteger(leg.dmsDeg, `${prefix} Degrees`),
            minutes: parseRequiredInteger(leg.dmsMin, `${prefix} Minutes`),
            seconds: parseRequiredNumber(leg.dmsSec, `${prefix} Seconds`),
          },
          distance: dist,
        };
      });

      let parsedAngles: ObservedAngleInput[] = [];
      let openWcb: number | undefined;
      let closeWcb: number | undefined;

      if (hasAngularObservations) {
        if (traverseType === TraverseType.LINK) {
          openWcb = parseRequiredNumber(
            openingControlBearingWcb,
            'Opening Control Bearing WCB',
            'openingControlBearingWcb'
          );
          closeWcb = parseRequiredNumber(
            closingControlBearingWcb,
            'Closing Control Bearing WCB',
            'closingControlBearingWcb'
          );
        }

        parsedAngles = observedAngles.map((ang, idx) => {
          const wRaw = ang.weight.trim();
          const weight = wRaw
            ? parseRequiredNumber(wRaw, `Angle ${idx + 1} Weight`, `weight-${idx}`)
            : null;
          if (angleFormat === AngleFormat.DECIMAL) {
            return {
              station: ang.station,
              angleDecimal: parseRequiredNumber(
                ang.angleDecimal,
                `Observed Angle ${idx + 1} (${ang.station})`,
                `angle-${idx}`
              ),
              weight,
            };
          }
          return {
            station: ang.station,
            angleDms: {
              degrees: parseRequiredInteger(ang.dmsDeg, `Angle ${idx + 1} Degrees`),
              minutes: parseRequiredInteger(ang.dmsMin, `Angle ${idx + 1} Minutes`),
              seconds: parseRequiredNumber(ang.dmsSec, `Angle ${idx + 1} Seconds`),
            },
            weight,
          };
        });
      }

      const input: TraverseAdjustmentInput = {
        projectName,
        traverseType,
        startStation,
        startEasting: parsedStartE,
        startNorthing: parsedStartN,
        endControlStation: traverseType === TraverseType.LINK ? endControlStation : undefined,
        endControlEasting: parsedEndE,
        endControlNorthing: parsedEndN,
        bearingSystem,
        angleFormat,
        distanceUnit,
        adjustmentMethod: activeMethod,
        legs: parsedLegs,
        hasAngularObservations,
        angularConvention,
        openingControlBearingWcb: openWcb,
        closingControlBearingWcb: closeWcb,
        observedAngles: parsedAngles,
      };

      const computed = calculateTraverseAdjustment(input);
      setLastInput(input);
      setResult(computed);
      setErrorMessage(null);
    } catch (err) {
      setResult(null);
      setLastInput(null);
      if (err instanceof SurveyValidationError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to adjust traverse. Verify all control coordinates and leg inputs.');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAdjustment();
  };

  const handleMethodSwitch = (method: AdjustmentMethod) => {
    setAdjustmentMethod(method);
    if (result) {
      runAdjustment(method);
    }
  };

  const handleReset = () => {
    setProjectName('');
    setTraverseType(TraverseType.CLOSED);
    setStartStation('A');
    setStartEasting('');
    setStartNorthing('');
    setEndControlStation('');
    setEndControlEasting('');
    setEndControlNorthing('');
    setHasAngularObservations(false);
    setOpeningControlBearingWcb('');
    setClosingControlBearingWcb('');
    const blankLegs = [createEmptyLeg('A', 'B'), createEmptyLeg('B', 'A')];
    setLegs(blankLegs);
    setObservedAngles(syncObservedAngles(TraverseType.CLOSED, 'A', blankLegs, []));
    setLastInput(null);
    setResult(null);
    setErrorMessage(null);
    setSavedNotice(false);
  };

  const handleSave = () => {
    if (!lastInput || !result) return;
    const ok = onSaveAdjustment(lastInput, result);
    if (ok === false) {
      setSavedNotice(false);
      setErrorMessage('Could not save Traverse Adjustment to offline browser storage.');
      return;
    }
    setErrorMessage(null);
    setSavedNotice(true);
  };

  const handleExportCsv = () => {
    if (!result) return;
    const csv = exportAdjustmentScheduleToCsv(result);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const safeName =
      result.projectName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') ||
      'coordova_adjustment';
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}_adjusted_schedule.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const distUnitLabel = distanceUnit === DistanceUnit.KILOMETRES ? 'km' : 'm';

  return (
    <ModuleShell
      moduleNumber={5}
      categoryLabel="Traverse Surveying"
      title="Traverse Adjustment"
      description="Stage 1 angular misclosure & bearing recomputation, Stage 2 linear closure, Bowditch & Transit Rule balancing, and adjusted coordinate schedules."
      onBack={onBack}
      helpItems={MODULE_HELP_DATA[5]}
      actions={
        savedTraverses.length > 0 ? (
          <div className="bg-[#F8FAFC] rounded-xl border border-slate-200 p-2 flex items-center gap-2">
            <select
              aria-label="Select saved sequential traverse to import"
              value={selectedImportId}
              onChange={(e) => setSelectedImportId(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#102B46] focus:outline-none focus:border-[#20B89A]"
            >
              <option value="">Import saved traverse...</option>
              {savedTraverses.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.result.traverseName} ({t.result.legs.length} legs)
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedImportId}
              onClick={handleImportSequentialTraverse}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#20B89A] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold px-3 py-1.5 hover:bg-[#18987F] transition-colors whitespace-nowrap"
            >
              <Import className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
          </div>
        ) : undefined
      }
    >

      {/* Input Form */}
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-bold text-[#102B46]">Project &amp; Control Setup</h2>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label htmlFor="adj-proj" className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Project Name *
              </label>
              <input
                id="adj-proj"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Parcel 14 Closure"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm font-medium text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Traverse Type
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => handleTraverseTypeChange(TraverseType.CLOSED)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    traverseType === TraverseType.CLOSED
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Closed Traverse
                </button>
                <button
                  type="button"
                  onClick={() => handleTraverseTypeChange(TraverseType.LINK)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    traverseType === TraverseType.LINK
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Link Traverse
                </button>
              </div>
            </div>

            <div className="md:col-span-3">
              <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                Adjustment Method
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => handleMethodSwitch(AdjustmentMethod.BOWDITCH)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    adjustmentMethod === AdjustmentMethod.BOWDITCH
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Bowditch
                </button>
                <button
                  type="button"
                  onClick={() => handleMethodSwitch(AdjustmentMethod.TRANSIT)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    adjustmentMethod === AdjustmentMethod.TRANSIT
                      ? 'bg-[#102B46] text-white'
                      : 'text-slate-600 hover:text-[#102B46]'
                  }`}
                >
                  Transit
                </button>
              </div>
            </div>
          </div>

          {/* Starting Control & Link Ending Control */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-3">
              <div className="text-xs font-bold text-[#102B46]">Starting Control Station</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Station *
                  </label>
                  <input
                    type="text"
                    value={startStation}
                    onChange={(e) => handleStartStationChange(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-semibold text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Easting (m) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={startEasting}
                    onChange={(e) => setStartEasting(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Northing (m) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={startNorthing}
                    onChange={(e) => setStartNorthing(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {traverseType === TraverseType.LINK ? (
              <div className="space-y-3">
                <div className="text-xs font-bold text-[#18987F]">
                  Known Ending Control Coordinates (Link Traverse)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      End Station *
                    </label>
                    <input
                      type="text"
                      value={endControlStation}
                      onChange={(e) => setEndControlStation(e.target.value)}
                      placeholder="e.g. BM-2"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-semibold text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      End Easting *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={endControlEasting}
                      onChange={(e) => setEndControlEasting(e.target.value)}
                      placeholder="500200"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      End Northing *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={endControlNorthing}
                      onChange={(e) => setEndControlNorthing(e.target.value)}
                      placeholder="800100"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 text-xs text-slate-600 flex items-center">
                Closed Traverse verifies linear closure against Starting Station{' '}
                <span className="font-semibold text-[#102B46] mx-1">
                  {startStation || 'Start'}
                </span>{' '}
                (final leg must return to starting station).
              </div>
            )}
          </div>

          {/* Bearing Format, Angle Format, Distance Unit */}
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

        {/* Stage 1: Optional Angular Observations */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#102B46]">
                Stage 1: Angular Observations (Optional)
              </h2>
              <p className="text-xs text-slate-500">
                Enable only when field horizontal angles were observed; angular misclosure is never
                fabricated from bearings alone.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[40px]">
              <input
                type="checkbox"
                checked={hasAngularObservations}
                onChange={(e) => setHasAngularObservations(e.target.checked)}
                className="w-4 h-4 accent-[#20B89A] rounded"
              />
              <span className="text-xs font-semibold text-[#102B46]">
                Include Angular Adjustment
              </span>
            </label>
          </div>

          {hasAngularObservations && (
            <div className="space-y-4 pt-3 border-t border-slate-100">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                    Angle Convention
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setAngularConvention(AngularConvention.CLOCKWISE_INTERIOR)}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                        angularConvention === AngularConvention.CLOCKWISE_INTERIOR
                          ? 'bg-[#102B46] text-white'
                          : 'text-slate-600 hover:text-[#102B46]'
                      }`}
                    >
                      Interior (CW)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAngularConvention(AngularConvention.ANGLES_TO_RIGHT)}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                        angularConvention === AngularConvention.ANGLES_TO_RIGHT
                          ? 'bg-[#102B46] text-white'
                          : 'text-slate-600 hover:text-[#102B46]'
                      }`}
                    >
                      Angles to Right
                    </button>
                  </div>
                </div>

                {traverseType === TraverseType.LINK && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#102B46] mb-1.5">
                        Opening Control WCB (°) *
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={openingControlBearingWcb}
                        onChange={(e) => setOpeningControlBearingWcb(e.target.value)}
                        placeholder="e.g. 0.0000"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#102B46] mb-1.5">
                        Closing Control WCB (°) *
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={closingControlBearingWcb}
                        onChange={(e) => setClosingControlBearingWcb(e.target.value)}
                        placeholder="e.g. 90.0000"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 text-sm font-mono tabular-nums text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {observedAngles.map((ang, idx) => (
                  <div
                    key={ang.id}
                    className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 space-y-2"
                  >
                    <div className="text-xs font-bold text-[#102B46]">
                      Station {ang.station}
                    </div>
                    {angleFormat === AngleFormat.DECIMAL ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Observed angle at ${ang.station}`}
                        value={ang.angleDecimal}
                        onChange={(e) =>
                          setObservedAngles((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, angleDecimal: e.target.value } : row
                            )
                          )
                        }
                        placeholder="Angle (°)"
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    ) : (
                      <div className="grid grid-cols-3 gap-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="D"
                          value={ang.dmsDeg}
                          onChange={(e) =>
                            setObservedAngles((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, dmsDeg: e.target.value } : row
                              )
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono tabular-nums"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="M"
                          value={ang.dmsMin}
                          onChange={(e) =>
                            setObservedAngles((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, dmsMin: e.target.value } : row
                              )
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono tabular-nums"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="S"
                          value={ang.dmsSec}
                          onChange={(e) =>
                            setObservedAngles((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, dmsSec: e.target.value } : row
                              )
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono tabular-nums"
                        />
                      </div>
                    )}
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Weight at ${ang.station}`}
                      value={ang.weight}
                      onChange={(e) =>
                        setObservedAngles((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, weight: e.target.value } : row
                          )
                        )
                      }
                      placeholder="Weight (optional)"
                      className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono tabular-nums text-slate-700 focus:border-[#20B89A] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Traverse Legs */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#102B46]">
                Traverse Legs ({legs.length})
              </h2>
              <p className="text-xs text-slate-500">
                Enter observed distances ({distUnitLabel}) and bearings. Leg 1 provides the starting
                bearing when closed-polygon angular adjustment recomputes subsequent legs.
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
            {legs.map((leg, idx) => (
              <div
                key={leg.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#102B46]">Leg {idx + 1}</span>
                  {legs.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveLeg(idx)}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      From
                    </label>
                    <input
                      type="text"
                      value={leg.fromStation}
                      onChange={(e) => handleLegChange(idx, { fromStation: e.target.value })}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      To
                    </label>
                    <input
                      type="text"
                      value={leg.toStation}
                      onChange={(e) => handleLegChange(idx, { toStation: e.target.value })}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                    />
                  </div>

                  {bearingSystem === BearingSystem.QB && (
                    <div className="lg:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Quadrant
                      </label>
                      <select
                        value={leg.quadrant}
                        onChange={(e) =>
                          handleLegChange(idx, { quadrant: e.target.value as Quadrant })
                        }
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      >
                        {QUADRANTS.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {angleFormat === AngleFormat.DECIMAL ? (
                    <div className={bearingSystem === BearingSystem.QB ? 'lg:col-span-3' : 'lg:col-span-5'}>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {bearingSystem === BearingSystem.WCB
                          ? 'WCB (°)'
                          : `QB Angle (${leg.quadrant})`}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={leg.bearingDecimal}
                        onChange={(e) => handleLegChange(idx, { bearingDecimal: e.target.value })}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className={bearingSystem === BearingSystem.QB ? 'lg:col-span-4' : 'lg:col-span-5'}>
                      <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Bearing (D / M / S)
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Deg"
                          value={leg.dmsDeg}
                          onChange={(e) => handleLegChange(idx, { dmsDeg: e.target.value })}
                          className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono tabular-nums"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Min"
                          value={leg.dmsMin}
                          onChange={(e) => handleLegChange(idx, { dmsMin: e.target.value })}
                          className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono tabular-nums"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="Sec"
                          value={leg.dmsSec}
                          onChange={(e) => handleLegChange(idx, { dmsSec: e.target.value })}
                          className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono tabular-nums"
                        />
                      </div>
                    </div>
                  )}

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
                      onChange={(e) => handleLegChange(idx, { distance: e.target.value })}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-[#102B46] focus:border-[#20B89A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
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
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B46] text-white text-sm font-semibold px-5 py-3 hover:bg-[#183B5E] transition-colors"
            >
              <Calculator className="w-4 h-4" />
              <span>Compute Traverse Adjustment</span>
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

      {/* RESULTS DASHBOARD */}
      {result && (
        <div className="space-y-6">
          {result.warnings.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 space-y-1 text-xs text-amber-900">
              {result.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Top Summary + SVG Plot */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[#18987F]">
                    {result.traverseType === TraverseType.CLOSED
                      ? 'Closed Traverse'
                      : 'Link Traverse'}{' '}
                    · {result.bowditch.rows.length || legs.length} legs ·{' '}
                    {result.selectedMethod === AdjustmentMethod.BOWDITCH
                      ? 'Bowditch (Compass) Rule'
                      : 'Transit Rule'}
                  </div>
                  <h2 className="text-lg font-bold text-[#102B46]">{result.projectName}</h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#20B89A] text-white text-xs font-semibold px-3.5 py-2 hover:bg-[#18987F] transition-colors"
                  >
                    <BookmarkCheck className="w-4 h-4" />
                    <span>{savedNotice ? 'Saved' : 'Save Adjustment'}</span>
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

              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#102B46]">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#18987F]" />
                <span>{result.adjustmentStatus}</span>
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <div className="text-[11px] font-sans text-slate-500">Total Length (P)</div>
                  <div className="text-sm font-bold text-[#102B46] mt-0.5">
                    {formatFixedClean(result.linearMisclosure.totalLengthMetres, distPrec)} m
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <div className="text-[11px] font-sans text-slate-500">Σ Lat / Σ Dep</div>
                  <div className="text-xs font-bold text-[#102B46] mt-0.5">
                    {formatSignedFixed(result.linearMisclosure.sumLatitude, coordPrec)} /{' '}
                    {formatSignedFixed(result.linearMisclosure.sumDeparture, coordPrec)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <div className="text-[11px] font-sans text-slate-500">Linear Misclosure (e)</div>
                  <div className="text-sm font-bold text-[#102B46] mt-0.5">
                    {formatFixedClean(result.linearMisclosure.linearMisclosure, coordPrec)} m
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <div className="text-[11px] font-sans text-slate-500">Relative Precision</div>
                  <div className="text-sm font-bold text-[#18987F] mt-0.5">
                    {result.relativePrecision.formatted}
                  </div>
                </div>
              </div>

              {/* Method Comparison: Bowditch vs Transit */}
              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="text-xs font-bold text-[#102B46]">
                  Rule Comparison — Bowditch vs. Transit
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div
                    className={`rounded-xl border p-3.5 ${
                      result.selectedMethod === AdjustmentMethod.BOWDITCH
                        ? 'border-[#20B89A] bg-[#E9F8F5]/40'
                        : 'border-slate-200 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-[#102B46]">
                      <span>Bowditch (Compass) Rule</span>
                      {result.selectedMethod !== AdjustmentMethod.BOWDITCH && (
                        <button
                          type="button"
                          onClick={() => handleMethodSwitch(AdjustmentMethod.BOWDITCH)}
                          className="text-[#18987F] hover:underline font-semibold"
                        >
                          Use Bowditch
                        </button>
                      )}
                    </div>
                    {result.bowditch.applicable ? (
                      <div className="mt-1.5 font-mono tabular-nums text-slate-600 space-y-0.5">
                        <div>
                          End: ({formatFixedClean(result.bowditch.finalAdjustedEasting, coordPrec)},{' '}
                          {formatFixedClean(result.bowditch.finalAdjustedNorthing, coordPrec)})
                        </div>
                        <div>
                          Residual: {formatFixedClean(result.bowditch.residualClosureError, 6)} m (
                          {result.bowditch.closureVerified ? 'Verified' : 'Unverified'})
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1.5 text-rose-700">{result.bowditch.limitationReason}</div>
                    )}
                  </div>

                  <div
                    className={`rounded-xl border p-3.5 ${
                      result.selectedMethod === AdjustmentMethod.TRANSIT
                        ? 'border-[#20B89A] bg-[#E9F8F5]/40'
                        : 'border-slate-200 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-[#102B46]">
                      <span>Transit Rule</span>
                      {result.selectedMethod !== AdjustmentMethod.TRANSIT && (
                        <button
                          type="button"
                          onClick={() => handleMethodSwitch(AdjustmentMethod.TRANSIT)}
                          className="text-[#18987F] hover:underline font-semibold"
                        >
                          Use Transit
                        </button>
                      )}
                    </div>
                    {result.transit.applicable ? (
                      <div className="mt-1.5 font-mono tabular-nums text-slate-600 space-y-0.5">
                        <div>
                          End: ({formatFixedClean(result.transit.finalAdjustedEasting, coordPrec)},{' '}
                          {formatFixedClean(result.transit.finalAdjustedNorthing, coordPrec)})
                        </div>
                        <div>
                          Residual: {formatFixedClean(result.transit.residualClosureError, 6)} m (
                          {result.transit.closureVerified ? 'Verified' : 'Unverified'})
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1.5 text-rose-700">{result.transit.limitationReason}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <AdjustmentPlotSvg
                result={result}
                coordinatePrecision={coordPrec}
                distancePrecision={distPrec}
              />
            </div>
          </div>

          {/* Stage 1 Table B: Angular Corrections (or Not Performed notice) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#102B46]">
                B. Angular Adjustment &amp; Corrections
              </h3>
              {result.angularStage.status === AngularStatus.ADJUSTED && (
                <div className="text-xs font-mono tabular-nums text-[#18987F] font-semibold">
                  Misclosure:{' '}
                  {result.angularStage.angularMisclosureDms
                    ? formatDms(result.angularStage.angularMisclosureDms)
                    : '—'}{' '}
                  ({formatSignedFixed(result.angularStage.angularMisclosureDegrees ?? 0, 6)}°)
                </div>
              )}
            </div>

            {result.angularStage.status === AngularStatus.NOT_PERFORMED ? (
              <p className="text-xs text-slate-600">{result.angularStage.statusMessage}</p>
            ) : (
              <>
                <p className="text-xs text-slate-600">
                  {result.angularStage.statusMessage} Observed Sum:{' '}
                  <span className="font-mono tabular-nums font-semibold">
                    {formatFixedClean(result.angularStage.observedSumDegrees ?? 0, 6)}°
                  </span>{' '}
                  · Theoretical Sum:{' '}
                  <span className="font-mono tabular-nums font-semibold">
                    {formatFixedClean(result.angularStage.theoreticalSumDegrees ?? 0, 6)}°
                  </span>
                </p>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#102B46] text-white">
                        <th className="py-2 px-3">Station</th>
                        <th className="py-2 px-3 text-right">Observed Angle</th>
                        <th className="py-2 px-3 text-right">Weight</th>
                        <th className="py-2 px-3 text-right">Correction (°)</th>
                        <th className="py-2 px-3 text-right">Corrected Angle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {result.angularStage.corrections.map((row) => (
                        <tr key={row.index}>
                          <td className="py-2 px-3 font-sans font-semibold text-[#102B46]">
                            {row.station}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {formatDms(row.observedAngleDms)} ({formatFixedClean(row.observedAngleDegrees, 5)}°)
                          </td>
                          <td className="py-2 px-3 text-right">
                            {row.weight === null ? 'Equal' : formatFixedClean(row.weight, 2)}
                          </td>
                          <td className="py-2 px-3 text-right text-[#18987F]">
                            {formatSignedFixed(row.correctionDegrees, 6)}°
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-[#102B46]">
                            {formatDms(row.correctedAngleDms)} ({formatFixedClean(row.correctedAngleDegrees, 5)}°)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Tables A, C, D & E */}
          {result.activeAdjustment.applicable && (
            <>
              {/* A, C, D: Leg-by-leg breakdown */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3">
                <h3 className="text-sm font-bold text-[#102B46]">
                  A / C / D. Original Observations, Linear Corrections &amp; Adjusted Lat/Dep
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#102B46] text-white">
                        <th className="py-2.5 px-3">Leg</th>
                        <th className="py-2.5 px-3">Effective Bearing</th>
                        <th className="py-2.5 px-3 text-right">Distance (m)</th>
                        <th className="py-2.5 px-3 text-right">Orig Lat (m)</th>
                        <th className="py-2.5 px-3 text-right">Orig Dep (m)</th>
                        <th className="py-2.5 px-3 text-right">C_lat (m)</th>
                        <th className="py-2.5 px-3 text-right">C_dep (m)</th>
                        <th className="py-2.5 px-3 text-right">Adj Lat (m)</th>
                        <th className="py-2.5 px-3 text-right">Adj Dep (m)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {result.activeAdjustment.rows.map((r) => (
                        <tr key={r.legIndex}>
                          <td className="py-2 px-3 font-sans font-semibold text-[#102B46] whitespace-nowrap">
                            {r.fromStation} → {r.toStation}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {formatDms(r.effectiveWcbDms)} ({formatQbDms(r.effectiveQb)})
                          </td>
                          <td className="py-2 px-3 text-right">
                            {formatFixedClean(r.distanceMetres, distPrec)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {formatSignedFixed(r.originalLatitude, coordPrec)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {formatSignedFixed(r.originalDeparture, coordPrec)}
                          </td>
                          <td className="py-2 px-3 text-right text-[#18987F]">
                            {formatSignedFixed(r.latitudeCorrection, coordPrec)}
                          </td>
                          <td className="py-2 px-3 text-right text-[#18987F]">
                            {formatSignedFixed(r.departureCorrection, coordPrec)}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-[#102B46]">
                            {formatSignedFixed(r.adjustedLatitude, coordPrec)}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-[#102B46]">
                            {formatSignedFixed(r.adjustedDeparture, coordPrec)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* E. Complete 10-Column Adjusted Coordinate Schedule */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#102B46]">
                    E. Adjusted Coordinate Schedule ({coordPrec} Decimal Places)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sequential coordinates verified against control target ({result.targetEndStation}:{' '}
                    {formatFixedClean(result.targetEndEasting, coordPrec)},{' '}
                    {formatFixedClean(result.targetEndNorthing, coordPrec)})
                  </p>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#102B46] text-white">
                        <th className="py-2.5 px-3">Station</th>
                        <th className="py-2.5 px-3 text-right">Distance</th>
                        <th className="py-2.5 px-3 text-right">Original Lat</th>
                        <th className="py-2.5 px-3 text-right">Original Dep</th>
                        <th className="py-2.5 px-3 text-right">Lat Corr</th>
                        <th className="py-2.5 px-3 text-right">Dep Corr</th>
                        <th className="py-2.5 px-3 text-right">Adjusted Lat</th>
                        <th className="py-2.5 px-3 text-right">Adjusted Dep</th>
                        <th className="py-2.5 px-3 text-right">Adjusted Easting</th>
                        <th className="py-2.5 px-3 text-right">Adjusted Northing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {result.activeAdjustment.schedule.map((row, idx) => (
                        <tr
                          key={`${row.station}-${idx}`}
                          className={row.isStart ? 'bg-[#F8FAFC]' : 'bg-white'}
                        >
                          <td className="py-2.5 px-3 font-sans font-bold text-[#102B46]">
                            {row.station}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {row.distanceMetres === null
                              ? '—'
                              : formatFixedClean(row.distanceMetres, distPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {row.originalLatitude === null
                              ? '—'
                              : formatSignedFixed(row.originalLatitude, coordPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {row.originalDeparture === null
                              ? '—'
                              : formatSignedFixed(row.originalDeparture, coordPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#18987F]">
                            {row.latitudeCorrection === null
                              ? '—'
                              : formatSignedFixed(row.latitudeCorrection, coordPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#18987F]">
                            {row.departureCorrection === null
                              ? '—'
                              : formatSignedFixed(row.departureCorrection, coordPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {row.adjustedLatitude === null
                              ? '—'
                              : formatSignedFixed(row.adjustedLatitude, coordPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {row.adjustedDeparture === null
                              ? '—'
                              : formatSignedFixed(row.adjustedDeparture, coordPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-[#102B46]">
                            {formatFixedClean(row.adjustedEasting, coordPrec)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-[#102B46]">
                            {formatFixedClean(row.adjustedNorthing, coordPrec)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </ModuleShell>
  );
};
