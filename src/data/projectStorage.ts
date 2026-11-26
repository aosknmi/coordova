import {
  AllowableMisclosureSpec,
  AngleFormat,
  BearingResult,
  BearingSystem,
  CoordinateResult,
  CurveChainageReference,
  DistanceResult,
  HorizontalCurveInput,
  HorizontalCurveResult,
  LevellingAdjustmentMethod,
  LevellingInput,
  LevellingMethod,
  LevellingObservation,
  LevellingObservationType,
  LevellingResult,
  LevellingSetup,
  LevellingUnit,
  PolygonAreaInput,
  PolygonAreaResult,
  SavedComputation,
  SettingOutCoordinateInput,
  SettingOutOrientationInput,
  SettingOutOrientationMode,
  SettingOutPolarInput,
  SettingOutResult,
  SettingOutSavedMode,
  SurveyProject,
  TransformationInput,
  TransformationResult,
  TraverseAdjustmentInput,
  TraverseAdjustmentResult,
  TraverseInput,
  TraverseResult,
  adjustLevelling,
  calculateHorizontalCurve,
  calculateLevelling,
  calculateSettingOutFromCoordinates,
  calculateSettingOutFromPolar,
  computationDisplayTitle,
  recalculateSavedComputation,
} from '../domain/surveying/index.ts';
import {
  StorageErrorCode,
  StorageWriteStatus,
  getBrowserLocalStorage,
  readJsonStoreChecked,
  writeJsonStoreChecked,
} from './storageUtils.ts';

const PROJECTS_KEY = 'coordova.projects.v1';
const COMPUTATIONS_KEY = 'coordova.computations.v1';
const ACTIVE_PROJECT_KEY = 'coordova.activeProjectId.v1';

const DEFAULT_PROJECT: SurveyProject = {
  id: 'default-field-survey',
  name: 'Field Survey 01',
  location: 'Local Offline Storage',
  createdAt: new Date('2026-01-01T00:00:00.000Z').toISOString(),
};

export interface ComputationWriteResult<T extends SavedComputation = SavedComputation> {
  ok: boolean;
  code: StorageErrorCode;
  computations: SavedComputation[];
  record: T | null;
  error?: string;
}

export interface ProjectsReadResult {
  ok: boolean;
  code: StorageErrorCode;
  projects: SurveyProject[];
  corruptedEntries: unknown[];
  error?: string;
}

export interface ProjectsWriteResult {
  ok: boolean;
  code: StorageErrorCode;
  projects: SurveyProject[];
  activeProjectId?: string;
  project?: SurveyProject;
  error?: string;
}

export interface ComputationsReadResult {
  ok: boolean;
  code: StorageErrorCode;
  computations: SavedComputation[];
  corruptedEntries: unknown[];
  error?: string;
  warning?: string;
}

export interface ProjectStorageDiagnostics {
  hasIssue: boolean;
  errors: string[];
  warnings: string[];
}

function isValidProjectObject(raw: unknown): raw is SurveyProject {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const p = raw as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0
  );
}

let idSequenceCounter = 0;

function createUniqueComputationId(
  existing: Array<{ id: string }>,
  prefix = 'comp'
): string {
  const existingIds = new Set(existing.map((c) => c.id));
  let candidate = '';
  do {
    idSequenceCounter += 1;
    const rand = Math.random().toString(36).slice(2, 7);
    candidate = `${prefix}-${Date.now()}-${idSequenceCounter}-${rand}`;
  } while (existingIds.has(candidate));
  return candidate;
}

export type SavedCoordinateRecord = Extract<SavedComputation, { type: 'COORDINATE' }>;
export type SavedBearingRecord = Extract<SavedComputation, { type: 'BEARING' }>;
export type SavedDistanceRecord = Extract<SavedComputation, { type: 'DISTANCE' }>;
export type SavedTraverseRecord = Extract<SavedComputation, { type: 'TRAVERSE' }>;
export type SavedTraverseAdjustmentRecord = Extract<
  SavedComputation,
  { type: 'TRAVERSE_ADJUSTMENT' }
>;
export type SavedTransformationRecord = Extract<SavedComputation, { type: 'TRANSFORMATION' }>;
export type SavedAreaRecord = Extract<SavedComputation, { type: 'AREA' }>;

export type SavedHorizontalCurveRecord = Extract<
  SavedComputation,
  { type: 'HORIZONTAL_CURVE' }
>;

export type SavedLevellingRecord = Extract<
  SavedComputation,
  { type: 'LEVELLING' }
>;

export type SavedSettingOutRecord = Extract<
  SavedComputation,
  { type: 'SETTING_OUT' }
>;

function isFinitePositive(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isNonNegativeFinite(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function isValidChainageRef(val: unknown): val is CurveChainageReference {
  return (
    val === CurveChainageReference.PI ||
    val === CurveChainageReference.PC ||
    val === CurveChainageReference.PT
  );
}

function resolveRecordProjectId(obj: Record<string, unknown>): string {
  return typeof obj.projectId === 'string' && obj.projectId.trim()
    ? obj.projectId.trim()
    : DEFAULT_PROJECT.id;
}

function resolveRecordCreatedAt(obj: Record<string, unknown>): string {
  return typeof obj.createdAt === 'string' && obj.createdAt.trim()
    ? obj.createdAt
    : new Date().toISOString();
}

export function sanitizeCoordinateRecord(raw: unknown): SavedCoordinateRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'COORDINATE' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }
  const r = obj.result && typeof obj.result === 'object' ? (obj.result as CoordinateResult) : null;
  if (!r || typeof r.startStation !== 'string' || !r.startStation.trim()) return null;
  if (
    !isFiniteNumber(r.startEasting) ||
    !isFiniteNumber(r.startNorthing) ||
    !isFiniteNumber(r.wcbDegrees) ||
    !isFiniteNumber(r.distance)
  ) {
    return null;
  }
  try {
    const base: SavedCoordinateRecord = {
      id: obj.id.trim(),
      projectId: resolveRecordProjectId(obj),
      type: 'COORDINATE',
      createdAt: resolveRecordCreatedAt(obj),
      result: r,
    };
    return recalculateSavedComputation(base) as SavedCoordinateRecord;
  } catch {
    return null;
  }
}

export function sanitizeBearingRecord(raw: unknown): SavedBearingRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'BEARING' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }
  const r = obj.result && typeof obj.result === 'object' ? (obj.result as BearingResult) : null;
  if (!r || typeof r.mode !== 'string' || !isFiniteNumber(r.decimalDegrees)) return null;
  try {
    const base: SavedBearingRecord = {
      id: obj.id.trim(),
      projectId: resolveRecordProjectId(obj),
      type: 'BEARING',
      createdAt: resolveRecordCreatedAt(obj),
      result: r,
    };
    return recalculateSavedComputation(base) as SavedBearingRecord;
  } catch {
    return null;
  }
}

export function sanitizeDistanceRecord(raw: unknown): SavedDistanceRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'DISTANCE' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }
  const r = obj.result && typeof obj.result === 'object' ? (obj.result as DistanceResult) : null;
  if (
    !r ||
    !isFiniteNumber(r.eastingA) ||
    !isFiniteNumber(r.northingA) ||
    !isFiniteNumber(r.eastingB) ||
    !isFiniteNumber(r.northingB)
  ) {
    return null;
  }
  try {
    const base: SavedDistanceRecord = {
      id: obj.id.trim(),
      projectId: resolveRecordProjectId(obj),
      type: 'DISTANCE',
      createdAt: resolveRecordCreatedAt(obj),
      result: r,
    };
    return recalculateSavedComputation(base) as SavedDistanceRecord;
  } catch {
    return null;
  }
}

export function sanitizeTraverseRecord(raw: unknown): SavedTraverseRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'TRAVERSE' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }
  const inp = obj.input && typeof obj.input === 'object' ? (obj.input as TraverseInput) : null;
  if (!inp || !Array.isArray(inp.legs)) return null;
  try {
    const base: SavedTraverseRecord = {
      id: obj.id.trim(),
      projectId: resolveRecordProjectId(obj),
      type: 'TRAVERSE',
      createdAt: resolveRecordCreatedAt(obj),
      input: inp,
      result: obj.result as TraverseResult,
    };
    return recalculateSavedComputation(base) as SavedTraverseRecord;
  } catch {
    return null;
  }
}

export function sanitizeTraverseAdjustmentRecord(
  raw: unknown
): SavedTraverseAdjustmentRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'TRAVERSE_ADJUSTMENT' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }
  const inp =
    obj.input && typeof obj.input === 'object'
      ? (obj.input as TraverseAdjustmentInput)
      : null;
  if (!inp || !Array.isArray(inp.legs)) return null;
  try {
    const base: SavedTraverseAdjustmentRecord = {
      id: obj.id.trim(),
      projectId: resolveRecordProjectId(obj),
      type: 'TRAVERSE_ADJUSTMENT',
      createdAt: resolveRecordCreatedAt(obj),
      input: inp,
      result: obj.result as TraverseAdjustmentResult,
    };
    return recalculateSavedComputation(base) as SavedTraverseAdjustmentRecord;
  } catch {
    return null;
  }
}

export function sanitizeTransformationRecord(raw: unknown): SavedTransformationRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'TRANSFORMATION' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }
  const inp =
    obj.input && typeof obj.input === 'object' ? (obj.input as TransformationInput) : null;
  if (!inp || !Array.isArray(inp.controlPoints)) return null;
  try {
    const base: SavedTransformationRecord = {
      id: obj.id.trim(),
      projectId: resolveRecordProjectId(obj),
      type: 'TRANSFORMATION',
      createdAt: resolveRecordCreatedAt(obj),
      input: inp,
      result: obj.result as TransformationResult,
    };
    return recalculateSavedComputation(base) as SavedTransformationRecord;
  } catch {
    return null;
  }
}

export function sanitizeAreaRecord(raw: unknown): SavedAreaRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'AREA' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }
  const inp =
    obj.input && typeof obj.input === 'object' ? (obj.input as PolygonAreaInput) : null;
  if (!inp || !Array.isArray(inp.vertices)) return null;
  try {
    const base: SavedAreaRecord = {
      id: obj.id.trim(),
      projectId: resolveRecordProjectId(obj),
      type: 'AREA',
      createdAt: resolveRecordCreatedAt(obj),
      input: inp,
      result: obj.result as PolygonAreaResult,
    };
    return recalculateSavedComputation(base) as SavedAreaRecord;
  } catch {
    return null;
  }
}

/**
 * Safely normalizes, validates, and recalculates a raw/legacy HORIZONTAL_CURVE record
 * without mutating or rejecting valid Modules 1–10 records.
 */
export function sanitizeHorizontalCurveRecord(
  raw: unknown
): SavedHorizontalCurveRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'HORIZONTAL_CURVE' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }

  const rawProjectId = resolveRecordProjectId(obj);
  const createdAt = resolveRecordCreatedAt(obj);
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
      ? obj.updatedAt
      : createdAt;

  const rawInput =
    obj.input && typeof obj.input === 'object'
      ? (obj.input as Record<string, unknown>)
      : null;
  const rawResult =
    obj.result && typeof obj.result === 'object'
      ? (obj.result as Record<string, unknown>)
      : null;

  const fallbackName =
    (typeof obj.title === 'string' && obj.title.trim()) ||
    (rawInput && typeof rawInput.curveName === 'string' && rawInput.curveName.trim()) ||
    (rawResult && typeof rawResult.curveName === 'string' && rawResult.curveName.trim()) ||
    'Simple Circular Curve';

  // Extract radius from input or legacy result fallback
  const radius = isFinitePositive(rawInput?.radius)
    ? rawInput.radius
    : isFinitePositive(rawResult?.radius)
    ? rawResult.radius
    : null;
  if (radius === null) return null;

  const parsedFormat =
    rawInput?.angleFormat === AngleFormat.DMS ? AngleFormat.DMS : AngleFormat.DECIMAL;

  let normalizedInput: HorizontalCurveInput;
  if (
    parsedFormat === AngleFormat.DMS &&
    rawInput?.intersectionAngleDms &&
    typeof rawInput.intersectionAngleDms === 'object'
  ) {
    const dmsObj = rawInput.intersectionAngleDms as Record<string, unknown>;
    const degrees = Number(dmsObj.degrees);
    const minutes = Number(dmsObj.minutes);
    const seconds = Number(dmsObj.seconds);
    if (
      !Number.isInteger(degrees) ||
      !Number.isInteger(minutes) ||
      !Number.isFinite(seconds)
    ) {
      const decFallback = rawResult?.intersectionAngleDegrees;
      if (typeof decFallback !== 'number' || !Number.isFinite(decFallback)) {
        return null;
      }
      normalizedInput = {
        curveName: fallbackName,
        radius,
        angleFormat: AngleFormat.DECIMAL,
        intersectionAngleDecimal: decFallback,
      };
    } else {
      normalizedInput = {
        curveName: fallbackName,
        radius,
        angleFormat: AngleFormat.DMS,
        intersectionAngleDms: { degrees, minutes, seconds },
      };
    }
  } else {
    const decAngle =
      typeof rawInput?.intersectionAngleDecimal === 'number' &&
      Number.isFinite(rawInput.intersectionAngleDecimal)
        ? rawInput.intersectionAngleDecimal
        : typeof rawResult?.intersectionAngleDegrees === 'number' &&
          Number.isFinite(rawResult.intersectionAngleDegrees)
        ? rawResult.intersectionAngleDegrees
        : null;
    if (decAngle === null) return null;
    normalizedInput = {
      curveName: fallbackName,
      radius,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: decAngle,
    };
  }

  const rawResultChainages =
    rawResult?.chainages && typeof rawResult.chainages === 'object'
      ? (rawResult.chainages as Record<string, unknown>)
      : null;

  const refStation: CurveChainageReference = isValidChainageRef(rawInput?.chainageReference)
    ? rawInput.chainageReference
    : rawResultChainages && isValidChainageRef(rawResultChainages.referenceStation)
    ? rawResultChainages.referenceStation
    : CurveChainageReference.PI;

  const rawRefChainage =
    typeof rawInput?.referenceChainage === 'number' &&
    Number.isFinite(rawInput.referenceChainage)
      ? rawInput.referenceChainage
      : rawResultChainages &&
        typeof rawResultChainages.referenceChainage === 'number' &&
        Number.isFinite(rawResultChainages.referenceChainage)
      ? rawResultChainages.referenceChainage
      : null;

  normalizedInput.chainageReference = refStation;
  normalizedInput.referenceChainage = rawRefChainage;

  try {
    const hydratedResult = calculateHorizontalCurve(normalizedInput);
    const title =
      (typeof obj.title === 'string' && obj.title.trim()) || hydratedResult.curveName;
    return {
      id: obj.id,
      projectId: rawProjectId,
      type: 'HORIZONTAL_CURVE',
      title,
      createdAt,
      updatedAt,
      input: {
        ...normalizedInput,
        curveName: title,
      },
      result: {
        ...hydratedResult,
        curveName: title,
      },
    };
  } catch {
    return null;
  }
}

function sanitizeLevellingObservation(raw: unknown): LevellingObservation | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const pointId = typeof o.pointId === 'string' ? o.pointId.trim() : '';
  if (!pointId) return null;

  const obsType = o.observationType;
  if (
    obsType !== LevellingObservationType.BS &&
    obsType !== LevellingObservationType.IS &&
    obsType !== LevellingObservationType.FS
  ) {
    return null;
  }

  if (!isNonNegativeFinite(o.staffReading)) return null;

  let sightDistance: number | null = null;
  if (o.sightDistance !== undefined && o.sightDistance !== null) {
    if (!isNonNegativeFinite(o.sightDistance)) return null;
    sightDistance = o.sightDistance;
  }

  let chainage: number | null = null;
  if (o.chainage !== undefined && o.chainage !== null) {
    if (!isNonNegativeFinite(o.chainage)) return null;
    chainage = o.chainage;
  }

  return {
    pointId,
    observationType: obsType,
    staffReading: o.staffReading,
    description: typeof o.description === 'string' && o.description.trim() ? o.description.trim() : undefined,
    setupId: typeof o.setupId === 'string' && o.setupId.trim() ? o.setupId.trim() : undefined,
    sightDistance,
    chainage,
  };
}

function sanitizeAllowableMisclosureSpec(raw: unknown): AllowableMisclosureSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const desc = typeof s.description === 'string' && s.description.trim() ? s.description.trim() : undefined;
  if (s.mode === 'FIXED' && isNonNegativeFinite(s.maxAllowedError)) {
    return {
      mode: 'FIXED',
      maxAllowedError: s.maxAllowedError,
      description: desc,
    };
  }
  if (s.mode === 'K_SQRT_DIST' && isNonNegativeFinite(s.coefficientK)) {
    const distKm =
      s.distanceInKilometres !== undefined && s.distanceInKilometres !== null
        ? isFinitePositive(s.distanceInKilometres)
          ? s.distanceInKilometres
          : null
        : null;
    return {
      mode: 'K_SQRT_DIST',
      coefficientK: s.coefficientK,
      distanceInKilometres: distKm,
      description: desc,
    };
  }
  if (s.mode === 'K_SQRT_SETUPS' && isNonNegativeFinite(s.coefficientK)) {
    return {
      mode: 'K_SQRT_SETUPS',
      coefficientK: s.coefficientK,
      description: desc,
    };
  }
  return null;
}

/**
 * Safely normalizes, validates, and recalculates a stored LEVELLING record
 * via the Phase 1 levelling mathematical engine without altering other records.
 */
export function sanitizeLevellingRecord(raw: unknown): SavedLevellingRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type !== 'LEVELLING' || typeof obj.id !== 'string' || !obj.id.trim()) {
    return null;
  }

  const rawProjectId = resolveRecordProjectId(obj);
  const createdAt = resolveRecordCreatedAt(obj);
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
      ? obj.updatedAt
      : createdAt;

  const rawInput =
    obj.input && typeof obj.input === 'object'
      ? (obj.input as Record<string, unknown>)
      : null;
  if (!rawInput) return null;

  const rawResult =
    obj.result && typeof obj.result === 'object'
      ? (obj.result as Record<string, unknown>)
      : null;

  const benchmarkId =
    typeof rawInput.benchmarkId === 'string' && rawInput.benchmarkId.trim()
      ? rawInput.benchmarkId.trim()
      : '';
  if (!benchmarkId || !isFiniteNumber(rawInput.startingRl)) {
    return null;
  }

  const method =
    rawInput.method === LevellingMethod.RISE_AND_FALL
      ? LevellingMethod.RISE_AND_FALL
      : rawInput.method === LevellingMethod.HI
        ? LevellingMethod.HI
        : null;
  if (!method) return null;

  const unit =
    rawInput.unit === LevellingUnit.FEET ? LevellingUnit.FEET : LevellingUnit.METRES;

  let observations: LevellingObservation[] | undefined;
  let setups: LevellingSetup[] | undefined;

  if (Array.isArray(rawInput.observations) && rawInput.observations.length > 0) {
    const parsedObs: LevellingObservation[] = [];
    for (const item of rawInput.observations) {
      const obs = sanitizeLevellingObservation(item);
      if (!obs) return null;
      parsedObs.push(obs);
    }
    observations = parsedObs;
  } else if (Array.isArray(rawInput.setups) && rawInput.setups.length > 0) {
    const parsedSetups: LevellingSetup[] = [];
    for (const sItem of rawInput.setups) {
      if (!sItem || typeof sItem !== 'object') return null;
      const sObj = sItem as Record<string, unknown>;
      const bs = sanitizeLevellingObservation(sObj.backSight);
      const fs = sanitizeLevellingObservation(sObj.foreSight);
      if (!bs || !fs) return null;
      const isList: LevellingObservation[] = [];
      if (Array.isArray(sObj.intermediateSights)) {
        for (const isRaw of sObj.intermediateSights) {
          const isObs = sanitizeLevellingObservation(isRaw);
          if (!isObs) return null;
          isList.push(isObs);
        }
      }
      const setupDistance =
        sObj.setupDistance !== undefined && sObj.setupDistance !== null
          ? isNonNegativeFinite(sObj.setupDistance)
            ? sObj.setupDistance
            : null
          : null;
      parsedSetups.push({
        setupId: typeof sObj.setupId === 'string' && sObj.setupId.trim() ? sObj.setupId.trim() : undefined,
        backSight: bs,
        intermediateSights: isList,
        foreSight: fs,
        setupDistance,
      });
    }
    setups = parsedSetups;
  } else {
    return null;
  }

  const knownClosingRl =
    rawInput.knownClosingRl !== undefined && rawInput.knownClosingRl !== null
      ? isFiniteNumber(rawInput.knownClosingRl)
        ? rawInput.knownClosingRl
        : null
      : null;

  const totalLevellingLength =
    rawInput.totalLevellingLength !== undefined && rawInput.totalLevellingLength !== null
      ? isNonNegativeFinite(rawInput.totalLevellingLength)
        ? rawInput.totalLevellingLength
        : null
      : null;

  const arithmeticTolerance = isNonNegativeFinite(rawInput.arithmeticTolerance)
    ? rawInput.arithmeticTolerance
    : 1e-6;

  const allowableMisclosureSpec = sanitizeAllowableMisclosureSpec(rawInput.allowableMisclosureSpec);

  const adjMethod =
    rawInput.adjustmentMethod === LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
      ? LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
      : rawInput.adjustmentMethod === LevellingAdjustmentMethod.EQUAL_STATION
        ? LevellingAdjustmentMethod.EQUAL_STATION
        : null;

  const adjTol = isNonNegativeFinite(obj.adjustmentTolerance)
    ? obj.adjustmentTolerance
    : null;

  const fallbackTitle =
    (typeof obj.title === 'string' && obj.title.trim()) ||
    (typeof rawInput.runName === 'string' && rawInput.runName.trim()) ||
    (rawResult && typeof rawResult.runName === 'string' && rawResult.runName.trim()) ||
    'Levelling Computation';

  const normalizedInput: LevellingInput = {
    runName: fallbackTitle,
    method,
    unit,
    benchmarkId,
    benchmarkDescription:
      typeof rawInput.benchmarkDescription === 'string' && rawInput.benchmarkDescription.trim()
        ? rawInput.benchmarkDescription.trim()
        : undefined,
    startingRl: rawInput.startingRl,
    knownClosingRl,
    closingBenchmarkId:
      typeof rawInput.closingBenchmarkId === 'string' && rawInput.closingBenchmarkId.trim()
        ? rawInput.closingBenchmarkId.trim()
        : undefined,
    totalLevellingLength,
    observations,
    setups,
    arithmeticTolerance,
    allowableMisclosureSpec,
    adjustmentMethod: adjMethod,
  };

  try {
    const baseResult = calculateLevelling({ ...normalizedInput, adjustmentMethod: null });
    let hydratedResult: LevellingResult = baseResult;
    let effectiveAdjMethod: LevellingAdjustmentMethod | null = adjMethod;

    if (adjMethod) {
      try {
        const adjustment = adjustLevelling(
          baseResult,
          adjMethod,
          adjTol ?? arithmeticTolerance
        );
        hydratedResult = { ...baseResult, adjustment };
      } catch {
        effectiveAdjMethod = null;
      }
    }

    const title =
      (typeof obj.title === 'string' && obj.title.trim()) ||
      hydratedResult.runName ||
      'Levelling Computation';

    return {
      id: obj.id,
      projectId: rawProjectId,
      type: 'LEVELLING',
      title,
      createdAt,
      updatedAt,
      adjustmentTolerance: adjTol,
      input: {
        ...normalizedInput,
        runName: title,
        adjustmentMethod: effectiveAdjMethod,
      },
      result: {
        ...hydratedResult,
        runName: title,
      },
    };
  } catch {
    return null;
  }
}

export function loadProjectsChecked(): ProjectsReadResult {
  const store = getBrowserLocalStorage();
  const readRes = readJsonStoreChecked<unknown[]>(
    store,
    PROJECTS_KEY,
    [],
    Array.isArray
  );

  if (!readRes.ok) {
    // Do NOT overwrite PROJECTS_KEY when existing JSON is corrupted or unreadable
    return {
      ok: false,
      code: readRes.code,
      projects: [DEFAULT_PROJECT],
      corruptedEntries: [],
      error: readRes.error,
    };
  }

  const valid: SurveyProject[] = [];
  const corruptedEntries: unknown[] = [];
  for (const item of readRes.value) {
    if (isValidProjectObject(item)) {
      valid.push({
        ...item,
        id: item.id.trim(),
        name: item.name.trim(),
        location:
          typeof item.location === 'string' && item.location.trim()
            ? item.location.trim()
            : 'Offline Field Project',
        createdAt:
          typeof item.createdAt === 'string' && item.createdAt.trim()
            ? item.createdAt
            : DEFAULT_PROJECT.createdAt,
      });
    } else {
      corruptedEntries.push(item);
    }
  }

  if (valid.length === 0) {
    if (corruptedEntries.length > 0) {
      // Preserve unreadable entries untouched rather than clobbering user data
      return {
        ok: false,
        code: 'CORRUPT_STORE_PROTECTED',
        projects: [DEFAULT_PROJECT],
        corruptedEntries,
        error: `${corruptedEntries.length} corrupted project entry/entries were found in offline storage and preserved untouched.`,
      };
    }

    const initWrite = writeJsonStoreChecked(store, PROJECTS_KEY, [DEFAULT_PROJECT]);
    if (!initWrite.ok) {
      return {
        ok: false,
        code: initWrite.code,
        projects: [DEFAULT_PROJECT],
        corruptedEntries: [],
        error: initWrite.error,
      };
    }
    return {
      ok: true,
      code: 'OK',
      projects: [DEFAULT_PROJECT],
      corruptedEntries: [],
    };
  }

  return {
    ok: true,
    code: 'OK',
    projects: valid,
    corruptedEntries,
    error:
      corruptedEntries.length > 0
        ? `${corruptedEntries.length} corrupted project entry/entries in offline storage were preserved untouched.`
        : undefined,
  };
}

export function loadProjects(): SurveyProject[] {
  return loadProjectsChecked().projects;
}

function persistProjectsChecked(
  projects: SurveyProject[],
  preservedCorruptEntries: unknown[]
): StorageWriteStatus {
  const store = getBrowserLocalStorage();
  const payload: unknown[] =
    preservedCorruptEntries.length > 0
      ? [...projects, ...preservedCorruptEntries]
      : projects;
  return writeJsonStoreChecked(store, PROJECTS_KEY, payload, {
    protectCorruptStore: true,
    validateExistingRoot: Array.isArray,
  });
}

export function loadActiveProjectId(projects: SurveyProject[]): string {
  const store = getBrowserLocalStorage();
  if (store) {
    try {
      const stored = store.getItem(ACTIVE_PROJECT_KEY);
      if (stored && projects.some((p) => p.id === stored)) {
        return stored;
      }
    } catch {
      // Fall back to first available project in memory
    }
  }
  return projects[0]?.id ?? DEFAULT_PROJECT.id;
}

export function saveActiveProjectIdChecked(projectId: string): StorageWriteStatus {
  const store = getBrowserLocalStorage();
  if (!store) {
    return {
      ok: false,
      code: 'STORAGE_UNAVAILABLE',
      error: 'Offline storage is unavailable; active project selection could not be persisted.',
    };
  }
  try {
    store.setItem(ACTIVE_PROJECT_KEY, projectId);
    return { ok: true, code: 'OK' };
  } catch (err) {
    return {
      ok: false,
      code:
        err instanceof Error && /QuotaExceeded/i.test(`${err.name} ${err.message}`)
          ? 'QUOTA_EXCEEDED'
          : 'WRITE_FAILED',
      error:
        err instanceof Error && err.message.trim()
          ? `Failed to save active project selection (${err.message}).`
          : 'Failed to save active project selection.',
    };
  }
}

export function saveActiveProjectId(projectId: string): void {
  saveActiveProjectIdChecked(projectId);
}

export function createProjectChecked(
  name: string,
  location: string
): ProjectsWriteResult {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      projects: loadProjects(),
      error: 'Project name is required.',
    };
  }
  const readRes = loadProjectsChecked();
  if (!readRes.ok && readRes.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: readRes.code,
      projects: readRes.projects,
      error: readRes.error,
    };
  }
  const nowIso = new Date().toISOString();
  const next: SurveyProject = {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmedName,
    location: location.trim() || 'Offline Field Project',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const updated = [next, ...readRes.projects];
  const writeStatus = persistProjectsChecked(updated, readRes.corruptedEntries);
  if (!writeStatus.ok) {
    return {
      ok: false,
      code: writeStatus.code,
      projects: readRes.projects,
      error: writeStatus.error,
    };
  }
  saveActiveProjectIdChecked(next.id);
  return {
    ok: true,
    code: 'OK',
    projects: updated,
    activeProjectId: next.id,
    project: next,
  };
}

export function createProject(name: string, location: string): SurveyProject[] {
  return createProjectChecked(name, location).projects;
}

export function updateProjectChecked(
  projectId: string,
  name: string,
  location: string
): ProjectsWriteResult {
  const readRes = loadProjectsChecked();
  if (!readRes.ok && readRes.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: readRes.code,
      projects: readRes.projects,
      error: readRes.error,
    };
  }
  const trimmedName = name.trim();
  if (!trimmedName) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      projects: readRes.projects,
      error: 'Project name cannot be empty.',
    };
  }
  const nowIso = new Date().toISOString();
  const updated = readRes.projects.map((p) =>
    p.id === projectId
      ? {
          ...p,
          name: trimmedName,
          location: location.trim() || 'Offline Field Project',
          updatedAt: nowIso,
        }
      : p
  );
  const writeStatus = persistProjectsChecked(updated, readRes.corruptedEntries);
  if (!writeStatus.ok) {
    return {
      ok: false,
      code: writeStatus.code,
      projects: readRes.projects,
      error: writeStatus.error,
    };
  }
  return {
    ok: true,
    code: 'OK',
    projects: updated,
  };
}

export function updateProject(
  projectId: string,
  name: string,
  location: string
): SurveyProject[] {
  return updateProjectChecked(projectId, name, location).projects;
}

function touchProjectTimestamp(projectId: string): StorageWriteStatus {
  const readRes = loadProjectsChecked();
  if (!readRes.ok && readRes.code === 'CORRUPT_STORE_PROTECTED') {
    return { ok: false, code: readRes.code, error: readRes.error };
  }
  const nowIso = new Date().toISOString();
  const updated = readRes.projects.map((p) =>
    p.id === projectId ? { ...p, updatedAt: nowIso } : p
  );
  return persistProjectsChecked(updated, readRes.corruptedEntries);
}

export function deleteProjectChecked(projectId: string): {
  ok: boolean;
  code: StorageErrorCode;
  projects: SurveyProject[];
  computations: SavedComputation[];
  activeProjectId: string;
  error?: string;
} {
  const projRead = loadProjectsChecked();
  const compRead = loadComputationsChecked();
  if (
    (!projRead.ok && projRead.code === 'CORRUPT_STORE_PROTECTED') ||
    (!compRead.ok && compRead.code === 'CORRUPT_STORE_PROTECTED')
  ) {
    return {
      ok: false,
      code: 'CORRUPT_STORE_PROTECTED',
      projects: projRead.projects,
      computations: compRead.computations,
      activeProjectId: loadActiveProjectId(projRead.projects),
      error: projRead.error || compRead.error,
    };
  }

  const filtered = projRead.projects.filter((p) => p.id !== projectId);
  const projects = filtered.length > 0 ? filtered : [DEFAULT_PROJECT];
  const projWrite = persistProjectsChecked(projects, projRead.corruptedEntries);
  if (!projWrite.ok) {
    return {
      ok: false,
      code: projWrite.code,
      projects: projRead.projects,
      computations: compRead.computations,
      activeProjectId: loadActiveProjectId(projRead.projects),
      error: projWrite.error,
    };
  }

  const remainingComps = compRead.computations.filter((c) => c.projectId !== projectId);
  const compWrite = persistComputationsChecked(remainingComps, compRead.corruptedEntries);
  const activeProjectId = projects[0].id;
  saveActiveProjectIdChecked(activeProjectId);

  if (!compWrite.ok) {
    return {
      ok: false,
      code: compWrite.code,
      projects,
      computations: compRead.computations,
      activeProjectId,
      error: compWrite.error,
    };
  }

  return {
    ok: true,
    code: 'OK',
    projects,
    computations: remainingComps,
    activeProjectId,
  };
}

export function deleteProject(projectId: string): {
  projects: SurveyProject[];
  computations: SavedComputation[];
  activeProjectId: string;
} {
  const res = deleteProjectChecked(projectId);
  return {
    projects: res.projects,
    computations: res.computations,
    activeProjectId: res.activeProjectId,
  };
}

export function loadComputationsChecked(): ComputationsReadResult {
  const store = getBrowserLocalStorage();
  const readRes = readJsonStoreChecked<unknown[]>(
    store,
    COMPUTATIONS_KEY,
    [],
    Array.isArray
  );

  if (!readRes.ok) {
    return {
      ok: false,
      code: readRes.code,
      computations: [],
      corruptedEntries: [],
      error: readRes.error,
    };
  }

  const valid: SavedComputation[] = [];
  const corruptedEntries: unknown[] = [];

  for (const item of readRes.value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      corruptedEntries.push(item);
      continue;
    }
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.type !== 'string') {
      corruptedEntries.push(item);
      continue;
    }

    let hydrated: SavedComputation | null = null;
    if (obj.type === 'COORDINATE') {
      hydrated = sanitizeCoordinateRecord(item);
    } else if (obj.type === 'BEARING') {
      hydrated = sanitizeBearingRecord(item);
    } else if (obj.type === 'DISTANCE') {
      hydrated = sanitizeDistanceRecord(item);
    } else if (obj.type === 'TRAVERSE') {
      hydrated = sanitizeTraverseRecord(item);
    } else if (obj.type === 'TRAVERSE_ADJUSTMENT') {
      hydrated = sanitizeTraverseAdjustmentRecord(item);
    } else if (obj.type === 'TRANSFORMATION') {
      hydrated = sanitizeTransformationRecord(item);
    } else if (obj.type === 'AREA') {
      hydrated = sanitizeAreaRecord(item);
    } else if (obj.type === 'HORIZONTAL_CURVE') {
      hydrated = sanitizeHorizontalCurveRecord(item);
    } else if (obj.type === 'LEVELLING') {
      hydrated = sanitizeLevellingRecord(item);
    } else if (obj.type === 'SETTING_OUT') {
      hydrated = sanitizeSettingOutRecord(item);
    }

    if (hydrated) {
      valid.push(hydrated);
    } else {
      corruptedEntries.push(item);
    }
  }

  return {
    ok: true,
    code: 'OK',
    computations: valid,
    corruptedEntries,
    warning:
      corruptedEntries.length > 0
        ? `${corruptedEntries.length} unreadable or invalid saved computation record(s) were skipped during loading and preserved untouched.`
        : undefined,
  };
}

export function loadComputations(): SavedComputation[] {
  return loadComputationsChecked().computations;
}

export function getProjectStorageDiagnostics(): ProjectStorageDiagnostics {
  const projRes = loadProjectsChecked();
  const compRes = loadComputationsChecked();
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!projRes.ok && projRes.error) {
    errors.push(projRes.error);
  } else if (projRes.error) {
    warnings.push(projRes.error);
  }

  if (!compRes.ok && compRes.error) {
    errors.push(compRes.error);
  } else if (compRes.warning) {
    warnings.push(compRes.warning);
  }

  return {
    hasIssue: errors.length > 0 || warnings.length > 0,
    errors,
    warnings,
  };
}

function persistComputationsChecked(
  computations: SavedComputation[],
  preservedCorruptEntries: unknown[]
): StorageWriteStatus {
  const store = getBrowserLocalStorage();
  const payload: unknown[] =
    preservedCorruptEntries.length > 0
      ? [...computations, ...preservedCorruptEntries]
      : computations;
  return writeJsonStoreChecked(store, COMPUTATIONS_KEY, payload, {
    protectCorruptStore: true,
    validateExistingRoot: Array.isArray,
  });
}

function appendCheckedComputation<T extends SavedComputation>(
  buildEntry: (existing: SavedComputation[]) => T
): ComputationWriteResult<T> {
  const readRes = loadComputationsChecked();
  if (!readRes.ok && readRes.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: readRes.code,
      computations: readRes.computations,
      record: null,
      error: readRes.error,
    };
  }

  let entry: T;
  try {
    entry = recalculateSavedComputation(buildEntry(readRes.computations)) as T;
  } catch (err) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      computations: readRes.computations,
      record: null,
      error:
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Invalid computation payload; record not saved.',
    };
  }

  const updated = [entry, ...readRes.computations];
  const writeStatus = persistComputationsChecked(updated, readRes.corruptedEntries);
  if (!writeStatus.ok) {
    return {
      ok: false,
      code: writeStatus.code,
      computations: readRes.computations,
      record: null,
      error: writeStatus.error,
    };
  }

  touchProjectTimestamp(entry.projectId);
  return {
    ok: true,
    code: 'OK',
    computations: updated,
    record: entry,
  };
}

export function saveCoordinateComputationChecked(
  projectId: string,
  result: CoordinateResult
): ComputationWriteResult<SavedCoordinateRecord> {
  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'COORDINATE',
    createdAt: new Date().toISOString(),
    result,
  }));
}

export function saveCoordinateComputation(
  projectId: string,
  result: CoordinateResult
): SavedComputation[] {
  return saveCoordinateComputationChecked(projectId, result).computations;
}

export function saveBearingComputationChecked(
  projectId: string,
  result: BearingResult
): ComputationWriteResult<SavedBearingRecord> {
  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'BEARING',
    createdAt: new Date().toISOString(),
    result,
  }));
}

export function saveBearingComputation(
  projectId: string,
  result: BearingResult
): SavedComputation[] {
  return saveBearingComputationChecked(projectId, result).computations;
}

export function saveDistanceComputationChecked(
  projectId: string,
  result: DistanceResult
): ComputationWriteResult<SavedDistanceRecord> {
  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'DISTANCE',
    createdAt: new Date().toISOString(),
    result,
  }));
}

export function saveDistanceComputation(
  projectId: string,
  result: DistanceResult
): SavedComputation[] {
  return saveDistanceComputationChecked(projectId, result).computations;
}

export function saveTraverseComputationChecked(
  projectId: string,
  input: TraverseInput,
  result: TraverseResult
): ComputationWriteResult<SavedTraverseRecord> {
  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'TRAVERSE',
    createdAt: new Date().toISOString(),
    input,
    result,
  }));
}

export function saveTraverseComputation(
  projectId: string,
  input: TraverseInput,
  result: TraverseResult
): SavedComputation[] {
  return saveTraverseComputationChecked(projectId, input, result).computations;
}

export function saveTraverseAdjustmentComputationChecked(
  projectId: string,
  input: TraverseAdjustmentInput,
  result: TraverseAdjustmentResult
): ComputationWriteResult<SavedTraverseAdjustmentRecord> {
  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'TRAVERSE_ADJUSTMENT',
    createdAt: new Date().toISOString(),
    input,
    result,
  }));
}

export function saveTraverseAdjustmentComputation(
  projectId: string,
  input: TraverseAdjustmentInput,
  result: TraverseAdjustmentResult
): SavedComputation[] {
  return saveTraverseAdjustmentComputationChecked(projectId, input, result).computations;
}

export function saveTransformationComputationChecked(
  projectId: string,
  input: TransformationInput,
  result: TransformationResult
): ComputationWriteResult<SavedTransformationRecord> {
  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'TRANSFORMATION',
    createdAt: new Date().toISOString(),
    input,
    result,
  }));
}

export function saveTransformationComputation(
  projectId: string,
  input: TransformationInput,
  result: TransformationResult
): SavedComputation[] {
  return saveTransformationComputationChecked(projectId, input, result).computations;
}

export function saveAreaComputationChecked(
  projectId: string,
  input: PolygonAreaInput,
  result: PolygonAreaResult
): ComputationWriteResult<SavedAreaRecord> {
  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'AREA',
    createdAt: new Date().toISOString(),
    input,
    result,
  }));
}

export function saveAreaComputation(
  projectId: string,
  input: PolygonAreaInput,
  result: PolygonAreaResult
): SavedComputation[] {
  return saveAreaComputationChecked(projectId, input, result).computations;
}

export function saveHorizontalCurveComputationChecked(
  projectId: string,
  input: HorizontalCurveInput,
  result: HorizontalCurveResult,
  computationName?: string
): ComputationWriteResult<SavedHorizontalCurveRecord> {
  const nowIso = new Date().toISOString();
  const cleanTitle =
    computationName?.trim() ||
    input.curveName?.trim() ||
    result.curveName.trim() ||
    'Simple Circular Curve';

  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId,
    type: 'HORIZONTAL_CURVE',
    title: cleanTitle,
    createdAt: nowIso,
    updatedAt: nowIso,
    input: { ...input, curveName: cleanTitle },
    result: { ...result, curveName: cleanTitle },
  }));
}

export function saveHorizontalCurveComputation(
  projectId: string,
  input: HorizontalCurveInput,
  result: HorizontalCurveResult,
  computationName?: string
): SavedComputation[] {
  return saveHorizontalCurveComputationChecked(projectId, input, result, computationName)
    .computations;
}

export function updateHorizontalCurveComputationChecked(
  recordId: string,
  projectId: string,
  input: HorizontalCurveInput,
  result: HorizontalCurveResult,
  computationName?: string
): ComputationWriteResult<SavedHorizontalCurveRecord> {
  const readRes = loadComputationsChecked();
  if (!readRes.ok && readRes.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: readRes.code,
      computations: readRes.computations,
      record: null,
      error: readRes.error,
    };
  }
  const target = readRes.computations.find(
    (c): c is SavedHorizontalCurveRecord =>
      c.id === recordId && c.type === 'HORIZONTAL_CURVE'
  );
  if (!target) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      computations: readRes.computations,
      record: null,
      error: 'Saved Horizontal Curve record could not be found.',
    };
  }

  const nowIso = new Date().toISOString();
  const cleanTitle =
    computationName?.trim() ||
    input.curveName?.trim() ||
    result.curveName.trim() ||
    target.title ||
    'Simple Circular Curve';

  let updatedRecord: SavedHorizontalCurveRecord;
  try {
    updatedRecord = recalculateSavedComputation({
      id: target.id,
      projectId,
      type: 'HORIZONTAL_CURVE',
      title: cleanTitle,
      createdAt: target.createdAt,
      updatedAt: nowIso,
      input: { ...input, curveName: cleanTitle },
      result: { ...result, curveName: cleanTitle },
    }) as SavedHorizontalCurveRecord;
  } catch (err) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      computations: readRes.computations,
      record: null,
      error: err instanceof Error ? err.message : 'Invalid horizontal curve inputs.',
    };
  }

  const updated = readRes.computations.map((c) => (c.id === recordId ? updatedRecord : c));
  const writeStatus = persistComputationsChecked(updated, readRes.corruptedEntries);
  if (!writeStatus.ok) {
    return {
      ok: false,
      code: writeStatus.code,
      computations: readRes.computations,
      record: null,
      error: writeStatus.error,
    };
  }
  touchProjectTimestamp(projectId);
  return {
    ok: true,
    code: 'OK',
    computations: updated,
    record: updatedRecord,
  };
}

export function updateHorizontalCurveComputation(
  recordId: string,
  projectId: string,
  input: HorizontalCurveInput,
  result: HorizontalCurveResult,
  computationName?: string
): SavedComputation[] {
  return updateHorizontalCurveComputationChecked(
    recordId,
    projectId,
    input,
    result,
    computationName
  ).computations;
}

export function saveLevellingComputationChecked(
  projectId: string,
  input: LevellingInput,
  result: LevellingResult,
  computationName?: string,
  adjustmentTolerance?: number | null
): ComputationWriteResult<SavedLevellingRecord> {
  const nowIso = new Date().toISOString();
  const cleanTitle =
    computationName?.trim() ||
    input.runName?.trim() ||
    result.runName.trim() ||
    'Levelling Computation';

  return appendCheckedComputation((existing) => ({
    id: createUniqueComputationId(existing, 'comp'),
    projectId: projectId.trim() || DEFAULT_PROJECT.id,
    type: 'LEVELLING',
    title: cleanTitle,
    createdAt: nowIso,
    updatedAt: nowIso,
    adjustmentTolerance:
      typeof adjustmentTolerance === 'number' && Number.isFinite(adjustmentTolerance)
        ? adjustmentTolerance
        : result.adjustment?.tolerance ?? null,
    input: { ...input, runName: cleanTitle },
    result: { ...result, runName: cleanTitle },
  }));
}

export function saveLevellingComputation(
  projectId: string,
  input: LevellingInput,
  result: LevellingResult,
  computationName?: string,
  adjustmentTolerance?: number | null
): SavedComputation[] {
  return saveLevellingComputationChecked(
    projectId,
    input,
    result,
    computationName,
    adjustmentTolerance
  ).computations;
}

export function updateLevellingComputationChecked(
  recordId: string,
  projectId: string,
  input: LevellingInput,
  result: LevellingResult,
  computationName?: string,
  adjustmentTolerance?: number | null
): ComputationWriteResult<SavedLevellingRecord> {
  const readRes = loadComputationsChecked();
  if (!readRes.ok && readRes.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: readRes.code,
      computations: readRes.computations,
      record: null,
      error: readRes.error,
    };
  }
  const target = readRes.computations.find(
    (c): c is SavedLevellingRecord =>
      c.id === recordId && c.type === 'LEVELLING'
  );
  if (!target) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      computations: readRes.computations,
      record: null,
      error: 'Saved Levelling record could not be found.',
    };
  }

  const nowIso = new Date().toISOString();
  const cleanTitle =
    computationName?.trim() ||
    input.runName?.trim() ||
    result.runName.trim() ||
    target.title ||
    'Levelling Computation';
  const cleanProjectId = projectId.trim() || target.projectId || DEFAULT_PROJECT.id;

  let updatedRecord: SavedLevellingRecord;
  try {
    updatedRecord = recalculateSavedComputation({
      id: target.id,
      projectId: cleanProjectId,
      type: 'LEVELLING',
      title: cleanTitle,
      createdAt: target.createdAt,
      updatedAt: nowIso,
      adjustmentTolerance:
        typeof adjustmentTolerance === 'number' && Number.isFinite(adjustmentTolerance)
          ? adjustmentTolerance
          : result.adjustment?.tolerance ?? target.adjustmentTolerance ?? null,
      input: { ...input, runName: cleanTitle },
      result: { ...result, runName: cleanTitle },
    }) as SavedLevellingRecord;
  } catch (err) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      computations: readRes.computations,
      record: null,
      error: err instanceof Error ? err.message : 'Invalid levelling inputs.',
    };
  }

  const updated = readRes.computations.map((c) => (c.id === recordId ? updatedRecord : c));
  const writeStatus = persistComputationsChecked(updated, readRes.corruptedEntries);
  if (!writeStatus.ok) {
    return {
      ok: false,
      code: writeStatus.code,
      computations: readRes.computations,
      record: null,
      error: writeStatus.error,
    };
  }
  touchProjectTimestamp(cleanProjectId);
  if (target.projectId !== cleanProjectId) {
    touchProjectTimestamp(target.projectId);
  }
  return {
    ok: true,
    code: 'OK',
    computations: updated,
    record: updatedRecord,
  };
}

export function updateLevellingComputation(
  recordId: string,
  projectId: string,
  input: LevellingInput,
  result: LevellingResult,
  computationName?: string,
  adjustmentTolerance?: number | null
): SavedComputation[] {
  return updateLevellingComputationChecked(
    recordId,
    projectId,
    input,
    result,
    computationName,
    adjustmentTolerance
  ).computations;
}

export function loadLevellingComputations(projectId?: string): SavedLevellingRecord[] {
  const all = loadComputations().filter(
    (c): c is SavedLevellingRecord => c.type === 'LEVELLING'
  );
  if (!projectId) return all;
  return all.filter((c) => c.projectId === projectId);
}

export function getLevellingComputationById(recordId: string): SavedLevellingRecord | null {
  return (
    loadComputations().find(
      (c): c is SavedLevellingRecord => c.id === recordId && c.type === 'LEVELLING'
    ) ?? null
  );
}

export function deleteLevellingComputation(id: string): SavedComputation[] {
  return deleteComputation(id);
}

const SETTING_OUT_SCHEMA_VERSION = 1;

function parseSettingOutOrientationInput(
  raw: unknown
): SettingOutOrientationInput | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const mode = o.mode;
  if (mode === SettingOutOrientationMode.NONE) {
    return { mode: SettingOutOrientationMode.NONE };
  }
  if (mode === SettingOutOrientationMode.KNOWN_BEARING) {
    const angleFormat =
      o.angleFormat === AngleFormat.DMS ? AngleFormat.DMS : AngleFormat.DECIMAL;
    const bearingSystem =
      o.bearingSystem === BearingSystem.WCB ? BearingSystem.WCB : BearingSystem.WCB;
    if (angleFormat === AngleFormat.DMS) {
      if (!o.bearingDms || typeof o.bearingDms !== 'object') return undefined;
      const dms = o.bearingDms as Record<string, unknown>;
      const degrees = dms.degrees;
      const minutes = dms.minutes;
      const seconds = dms.seconds;
      if (
        typeof degrees !== 'number' ||
        !Number.isInteger(degrees) ||
        typeof minutes !== 'number' ||
        !Number.isInteger(minutes) ||
        !isFiniteNumber(seconds)
      ) {
        return undefined;
      }
      return {
        mode: SettingOutOrientationMode.KNOWN_BEARING,
        angleFormat: AngleFormat.DMS,
        bearingSystem,
        bearingDms: { degrees, minutes, seconds },
      };
    }
    if (!isFiniteNumber(o.bearingDecimal)) return undefined;
    return {
      mode: SettingOutOrientationMode.KNOWN_BEARING,
      angleFormat: AngleFormat.DECIMAL,
      bearingSystem,
      bearingDecimal: o.bearingDecimal,
    };
  }
  if (mode === SettingOutOrientationMode.BACKSIGHT_POINT) {
    if (!isFiniteNumber(o.backsightEasting) || !isFiniteNumber(o.backsightNorthing)) {
      return undefined;
    }
    return {
      mode: SettingOutOrientationMode.BACKSIGHT_POINT,
      backsightPointId:
        typeof o.backsightPointId === 'string' ? o.backsightPointId.trim() : '',
      backsightEasting: o.backsightEasting,
      backsightNorthing: o.backsightNorthing,
      backsightDescription:
        typeof o.backsightDescription === 'string' && o.backsightDescription.trim()
          ? o.backsightDescription.trim()
          : null,
    };
  }
  return undefined;
}

function isSettingOutPolarRawInput(obj: Record<string, unknown>): boolean {
  return 'horizontalDistance' in obj && obj.horizontalDistance !== undefined;
}

function normalizeSettingOutInputAndCalculate(
  rawInput: Record<string, unknown>,
  explicitUiMode: SettingOutSavedMode | null
): {
  uiMode: SettingOutSavedMode;
  input: SettingOutCoordinateInput | SettingOutPolarInput;
  result: SettingOutResult;
} | null {
  const rawStation =
    rawInput.station && typeof rawInput.station === 'object'
      ? (rawInput.station as Record<string, unknown>)
      : null;
  if (
    !rawStation ||
    !isFiniteNumber(rawStation.easting) ||
    !isFiniteNumber(rawStation.northing)
  ) {
    return null;
  }

  const station = {
    stationId:
      typeof rawStation.stationId === 'string' ? rawStation.stationId.trim() : '',
    easting: rawStation.easting,
    northing: rawStation.northing,
    description:
      typeof rawStation.description === 'string' && rawStation.description.trim()
        ? rawStation.description.trim()
        : null,
  };

  const orientation = parseSettingOutOrientationInput(rawInput.orientation);
  if (orientation === undefined) return null;

  const isPolar =
    explicitUiMode === 'POLAR' ||
    (explicitUiMode === null && isSettingOutPolarRawInput(rawInput));

  if (isPolar) {
    if (!isFiniteNumber(rawInput.horizontalDistance)) return null;
    const angleFormat =
      rawInput.angleFormat === AngleFormat.DMS ? AngleFormat.DMS : AngleFormat.DECIMAL;
    const bearingSystem =
      rawInput.bearingSystem === BearingSystem.WCB
        ? BearingSystem.WCB
        : BearingSystem.WCB;

    let polarInput: SettingOutPolarInput;
    if (angleFormat === AngleFormat.DMS) {
      if (!rawInput.bearingDms || typeof rawInput.bearingDms !== 'object') return null;
      const dms = rawInput.bearingDms as Record<string, unknown>;
      const degrees = dms.degrees;
      const minutes = dms.minutes;
      const seconds = dms.seconds;
      if (
        typeof degrees !== 'number' ||
        !Number.isInteger(degrees) ||
        typeof minutes !== 'number' ||
        !Number.isInteger(minutes) ||
        !isFiniteNumber(seconds)
      ) {
        return null;
      }
      polarInput = {
        station,
        targetPointId:
          typeof rawInput.targetPointId === 'string' ? rawInput.targetPointId.trim() : '',
        targetDescription:
          typeof rawInput.targetDescription === 'string' && rawInput.targetDescription.trim()
            ? rawInput.targetDescription.trim()
            : null,
        angleFormat: AngleFormat.DMS,
        bearingSystem,
        bearingDms: { degrees, minutes, seconds },
        horizontalDistance: rawInput.horizontalDistance,
        orientation,
      };
    } else {
      if (!isFiniteNumber(rawInput.bearingDecimal)) return null;
      polarInput = {
        station,
        targetPointId:
          typeof rawInput.targetPointId === 'string' ? rawInput.targetPointId.trim() : '',
        targetDescription:
          typeof rawInput.targetDescription === 'string' && rawInput.targetDescription.trim()
            ? rawInput.targetDescription.trim()
            : null,
        angleFormat: AngleFormat.DECIMAL,
        bearingSystem,
        bearingDecimal: rawInput.bearingDecimal,
        horizontalDistance: rawInput.horizontalDistance,
        orientation,
      };
    }

    const result = calculateSettingOutFromPolar(polarInput);
    return {
      uiMode: 'POLAR',
      input: polarInput,
      result,
    };
  }

  const rawTarget =
    rawInput.target && typeof rawInput.target === 'object'
      ? (rawInput.target as Record<string, unknown>)
      : null;
  if (
    !rawTarget ||
    !isFiniteNumber(rawTarget.easting) ||
    !isFiniteNumber(rawTarget.northing)
  ) {
    return null;
  }

  const coordInput: SettingOutCoordinateInput = {
    station,
    target: {
      pointId: typeof rawTarget.pointId === 'string' ? rawTarget.pointId.trim() : '',
      easting: rawTarget.easting,
      northing: rawTarget.northing,
      description:
        typeof rawTarget.description === 'string' && rawTarget.description.trim()
          ? rawTarget.description.trim()
          : null,
    },
    orientation,
    rejectCoincidentTarget: rawInput.rejectCoincidentTarget === true,
  };

  if (
    explicitUiMode === 'ORIENTATION' &&
    (!orientation || orientation.mode === SettingOutOrientationMode.NONE)
  ) {
    return null;
  }

  const result = calculateSettingOutFromCoordinates(coordInput);
  const resolvedMode: SettingOutSavedMode =
    explicitUiMode === 'ORIENTATION' ? 'ORIENTATION' : 'COORDINATE';

  return {
    uiMode: resolvedMode,
    input: coordInput,
    result,
  };
}

/**
 * Safely validates, normalizes legacy/v1 payloads, preserves genuine 0 values vs null optionals,
 * and recalculates authoritative Double-precision SettingOutResult via the Phase 1 engine.
 */
export function sanitizeSettingOutRecord(raw: unknown): SavedSettingOutRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    obj.type !== 'SETTING_OUT' ||
    typeof obj.id !== 'string' ||
    !obj.id.trim()
  ) {
    return null;
  }

  const rawInput =
    obj.input && typeof obj.input === 'object'
      ? (obj.input as Record<string, unknown>)
      : null;
  if (!rawInput) return null;

  let explicitUiMode: SettingOutSavedMode | null = null;
  if (obj.uiMode !== undefined) {
    if (
      obj.uiMode === 'COORDINATE' ||
      obj.uiMode === 'POLAR' ||
      obj.uiMode === 'ORIENTATION'
    ) {
      explicitUiMode = obj.uiMode;
    } else {
      return null;
    }
  }

  let stationElevation: number | null = null;
  if (obj.stationElevation !== undefined && obj.stationElevation !== null) {
    if (!isFiniteNumber(obj.stationElevation)) return null;
    stationElevation = Object.is(obj.stationElevation, -0) ? 0 : obj.stationElevation;
  }

  const schemaVersion =
    typeof obj.schemaVersion === 'number' &&
    Number.isInteger(obj.schemaVersion) &&
    obj.schemaVersion >= 1
      ? obj.schemaVersion
      : SETTING_OUT_SCHEMA_VERSION;

  const projectId = resolveRecordProjectId(obj);
  const createdAt = resolveRecordCreatedAt(obj);
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
      ? obj.updatedAt
      : createdAt;

  const notes =
    typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : null;

  try {
    const computed = normalizeSettingOutInputAndCalculate(rawInput, explicitUiMode);
    if (!computed) return null;

    const cleanTitle =
      (typeof obj.title === 'string' && obj.title.trim()) ||
      `${computed.result.station.stationId} → ${computed.result.target.pointId}`;

    return {
      id: obj.id.trim(),
      projectId,
      type: 'SETTING_OUT',
      schemaVersion,
      title: cleanTitle,
      uiMode: computed.uiMode,
      stationElevation,
      notes,
      createdAt,
      updatedAt,
      input: computed.input,
      result: computed.result,
    };
  } catch {
    return null;
  }
}

export interface SettingOutPersistenceParams {
  projectId: string;
  uiMode: SettingOutSavedMode;
  input: SettingOutCoordinateInput | SettingOutPolarInput;
  title: string;
  stationElevation?: number | null;
  notes?: string | null;
}

export interface SettingOutWriteResult {
  ok: boolean;
  computations: SavedComputation[];
  record: SavedSettingOutRecord | null;
  error?: string;
}

export function saveSettingOutComputationChecked(
  params: SettingOutPersistenceParams
): SettingOutWriteResult {
  const cleanTitle = params.title.trim();
  if (!cleanTitle) {
    return {
      ok: false,
      computations: loadComputations(),
      record: null,
      error: 'Computation name is required before saving.',
    };
  }

  if (
    params.stationElevation !== undefined &&
    params.stationElevation !== null &&
    !isFiniteNumber(params.stationElevation)
  ) {
    return {
      ok: false,
      computations: loadComputations(),
      record: null,
      error: 'Station elevation must be a finite number when supplied.',
    };
  }

  const compRead = loadComputationsChecked();
  if (!compRead.ok && compRead.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      computations: compRead.computations,
      record: null,
      error: compRead.error,
    };
  }

  try {
    const recomputed = normalizeSettingOutInputAndCalculate(
      params.input as unknown as Record<string, unknown>,
      params.uiMode
    );
    if (!recomputed) {
      return {
        ok: false,
        computations: compRead.computations,
        record: null,
        error: 'Invalid Setting-Out inputs. Please verify all required coordinates or polar fields.',
      };
    }

    const existing = compRead.computations;
    const projects = loadProjects();
    const targetProjectId = projects.some((p) => p.id === params.projectId.trim())
      ? params.projectId.trim()
      : projects[0]?.id || DEFAULT_PROJECT.id;

    const nowIso = new Date().toISOString();
    const normalizedElevation =
      typeof params.stationElevation === 'number' && Number.isFinite(params.stationElevation)
        ? Object.is(params.stationElevation, -0)
          ? 0
          : params.stationElevation
        : null;
    const normalizedNotes =
      typeof params.notes === 'string' && params.notes.trim() ? params.notes.trim() : null;

    const entry: SavedSettingOutRecord = {
      id: createUniqueComputationId(existing, 'comp-so'),
      projectId: targetProjectId,
      type: 'SETTING_OUT',
      schemaVersion: SETTING_OUT_SCHEMA_VERSION,
      title: cleanTitle,
      uiMode: recomputed.uiMode,
      stationElevation: normalizedElevation,
      notes: normalizedNotes,
      createdAt: nowIso,
      updatedAt: nowIso,
      input: recomputed.input,
      result: recomputed.result,
    };

    const updated = [entry, ...existing];
    const writeRes = persistComputationsChecked(updated, compRead.corruptedEntries);
    if (!writeRes.ok) {
      return {
        ok: false,
        computations: existing,
        record: null,
        error: writeRes.error || 'Failed to persist Setting-Out computation to local storage.',
      };
    }

    touchProjectTimestamp(targetProjectId);
    return {
      ok: true,
      computations: updated,
      record: entry,
    };
  } catch (err) {
    return {
      ok: false,
      computations: compRead.computations,
      record: null,
      error: err instanceof Error ? err.message : 'Unable to save invalid Setting-Out computation.',
    };
  }
}

export function saveSettingOutComputation(
  params: SettingOutPersistenceParams
): SavedComputation[] {
  return saveSettingOutComputationChecked(params).computations;
}

export function updateSettingOutComputationChecked(
  recordId: string,
  params: SettingOutPersistenceParams
): SettingOutWriteResult {
  const cleanTitle = params.title.trim();
  if (!cleanTitle) {
    return {
      ok: false,
      computations: loadComputations(),
      record: null,
      error: 'Computation name cannot be empty.',
    };
  }

  const compRead = loadComputationsChecked();
  if (!compRead.ok && compRead.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      computations: compRead.computations,
      record: null,
      error: compRead.error,
    };
  }
  const existing = compRead.computations;
  const target = existing.find(
    (c): c is SavedSettingOutRecord => c.id === recordId && c.type === 'SETTING_OUT'
  );
  if (!target) {
    return {
      ok: false,
      computations: existing,
      record: null,
      error: 'Saved Setting-Out computation could not be found. Save as a new record instead.',
    };
  }

  if (
    params.stationElevation !== undefined &&
    params.stationElevation !== null &&
    !isFiniteNumber(params.stationElevation)
  ) {
    return {
      ok: false,
      computations: existing,
      record: null,
      error: 'Station elevation must be a finite number when supplied.',
    };
  }

  try {
    const recomputed = normalizeSettingOutInputAndCalculate(
      params.input as unknown as Record<string, unknown>,
      params.uiMode
    );
    if (!recomputed) {
      return {
        ok: false,
        computations: existing,
        record: null,
        error: 'Invalid Setting-Out inputs. Update cancelled.',
      };
    }

    const projects = loadProjects();
    const targetProjectId = projects.some((p) => p.id === params.projectId.trim())
      ? params.projectId.trim()
      : target.projectId || projects[0]?.id || DEFAULT_PROJECT.id;

    const createdMs = Date.parse(target.createdAt);
    const updatedMs = Number.isFinite(createdMs)
      ? Math.max(Date.now(), createdMs + 1)
      : Date.now();
    const updatedAt = new Date(updatedMs).toISOString();

    const normalizedElevation =
      typeof params.stationElevation === 'number' && Number.isFinite(params.stationElevation)
        ? Object.is(params.stationElevation, -0)
          ? 0
          : params.stationElevation
        : null;
    const normalizedNotes =
      typeof params.notes === 'string' && params.notes.trim() ? params.notes.trim() : null;

    const updatedRecord: SavedSettingOutRecord = {
      id: target.id,
      projectId: targetProjectId,
      type: 'SETTING_OUT',
      schemaVersion: SETTING_OUT_SCHEMA_VERSION,
      title: cleanTitle,
      uiMode: recomputed.uiMode,
      stationElevation: normalizedElevation,
      notes: normalizedNotes,
      createdAt: target.createdAt,
      updatedAt,
      input: recomputed.input,
      result: recomputed.result,
    };

    const updated = existing.map((c) => (c.id === recordId ? updatedRecord : c));
    const writeRes = persistComputationsChecked(updated, compRead.corruptedEntries);
    if (!writeRes.ok) {
      return {
        ok: false,
        computations: existing,
        record: null,
        error: writeRes.error || 'Failed to update Setting-Out computation in local storage.',
      };
    }

    touchProjectTimestamp(targetProjectId);
    if (target.projectId !== targetProjectId) {
      touchProjectTimestamp(target.projectId);
    }

    return {
      ok: true,
      computations: updated,
      record: updatedRecord,
    };
  } catch (err) {
    return {
      ok: false,
      computations: existing,
      record: null,
      error: err instanceof Error ? err.message : 'Unable to update Setting-Out computation.',
    };
  }
}

export function updateSettingOutComputation(
  recordId: string,
  params: SettingOutPersistenceParams
): SavedComputation[] {
  return updateSettingOutComputationChecked(recordId, params).computations;
}

export function duplicateSettingOutComputationChecked(
  recordId: string,
  options?: { title?: string; projectId?: string }
): SettingOutWriteResult {
  const existing = loadComputations();
  const source = existing.find(
    (c): c is SavedSettingOutRecord => c.id === recordId && c.type === 'SETTING_OUT'
  );
  if (!source) {
    return {
      ok: false,
      computations: existing,
      record: null,
      error: 'Source Setting-Out computation could not be found to duplicate.',
    };
  }

  const baseTitle = source.title?.trim() || computationDisplayTitle(source);
  const duplicateTitle = options?.title?.trim() || `Copy of ${baseTitle}`;
  const targetProjectId = options?.projectId?.trim() || source.projectId;

  return saveSettingOutComputationChecked({
    projectId: targetProjectId,
    uiMode: source.uiMode,
    input: JSON.parse(JSON.stringify(source.input)) as
      | SettingOutCoordinateInput
      | SettingOutPolarInput,
    title: duplicateTitle,
    stationElevation: source.stationElevation ?? null,
    notes: source.notes ?? null,
  });
}

export function duplicateSettingOutComputation(
  recordId: string,
  options?: { title?: string; projectId?: string }
): SavedComputation[] {
  return duplicateSettingOutComputationChecked(recordId, options).computations;
}

export function loadSettingOutComputations(projectId?: string): SavedSettingOutRecord[] {
  const all = loadComputations().filter(
    (c): c is SavedSettingOutRecord => c.type === 'SETTING_OUT'
  );
  if (!projectId) return all;
  return all.filter((c) => c.projectId === projectId);
}

export function getSettingOutComputationById(
  recordId: string
): SavedSettingOutRecord | null {
  return (
    loadComputations().find(
      (c): c is SavedSettingOutRecord => c.id === recordId && c.type === 'SETTING_OUT'
    ) ?? null
  );
}

export function deleteSettingOutComputationChecked(recordId: string): {
  ok: boolean;
  computations: SavedComputation[];
  deleted: SavedSettingOutRecord | null;
  error?: string;
} {
  const compRead = loadComputationsChecked();
  if (!compRead.ok && compRead.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      computations: compRead.computations,
      deleted: null,
      error: compRead.error,
    };
  }
  const existing = compRead.computations;
  const target = existing.find(
    (c): c is SavedSettingOutRecord => c.id === recordId && c.type === 'SETTING_OUT'
  );
  if (!target) {
    return {
      ok: false,
      computations: existing,
      deleted: null,
      error: 'Saved Setting-Out computation was not found.',
    };
  }
  const updated = existing.filter((c) => c.id !== recordId);
  const writeRes = persistComputationsChecked(updated, compRead.corruptedEntries);
  if (!writeRes.ok) {
    return {
      ok: false,
      computations: existing,
      deleted: null,
      error: writeRes.error || 'Failed to remove computation from local storage.',
    };
  }
  touchProjectTimestamp(target.projectId);
  return {
    ok: true,
    computations: updated,
    deleted: target,
  };
}

export function deleteSettingOutComputation(id: string): SavedComputation[] {
  return deleteComputation(id);
}

export function deleteComputationChecked(id: string): {
  ok: boolean;
  code: StorageErrorCode;
  computations: SavedComputation[];
  error?: string;
} {
  const compRead = loadComputationsChecked();
  if (!compRead.ok && compRead.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: compRead.code,
      computations: compRead.computations,
      error: compRead.error,
    };
  }
  const existing = compRead.computations;
  const target = existing.find((c) => c.id === id);
  const updated = existing.filter((c) => c.id !== id);
  const writeRes = persistComputationsChecked(updated, compRead.corruptedEntries);
  if (!writeRes.ok) {
    return {
      ok: false,
      code: writeRes.code,
      computations: existing,
      error: writeRes.error,
    };
  }
  if (target) {
    touchProjectTimestamp(target.projectId);
  }
  return {
    ok: true,
    code: 'OK',
    computations: updated,
  };
}

export function deleteComputation(id: string): SavedComputation[] {
  return deleteComputationChecked(id).computations;
}
