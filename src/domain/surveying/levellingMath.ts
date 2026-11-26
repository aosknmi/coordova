import { assertFiniteNumber } from './angleMath.ts';
import { formatFixedClean, formatSignedFixed } from './inputParsers.ts';
import { SurveyValidationError } from './types.ts';

export enum LevellingMethod {
  HI = 'HI',
  RISE_AND_FALL = 'RISE_AND_FALL',
}

export enum LevellingObservationType {
  BS = 'BS',
  IS = 'IS',
  FS = 'FS',
}

export enum LevellingUnit {
  METRES = 'METRES',
  FEET = 'FEET',
}

export enum LevellingClosureStatus {
  OPEN_RUN = 'OPEN_RUN',
  EXACT_CLOSURE = 'EXACT_CLOSURE',
  WITHIN_TOLERANCE = 'WITHIN_TOLERANCE',
  EXCEEDS_TOLERANCE = 'EXCEEDS_TOLERANCE',
  TOLERANCE_NOT_SPECIFIED = 'TOLERANCE_NOT_SPECIFIED',
}

export enum LevellingAdjustmentMethod {
  PROPORTIONAL_DISTANCE = 'PROPORTIONAL_DISTANCE',
  EQUAL_STATION = 'EQUAL_STATION',
}

export type AllowableMisclosureSpec =
  | {
      mode: 'FIXED';
      maxAllowedError: number;
      description?: string;
    }
  | {
      mode: 'K_SQRT_DIST';
      /** Coefficient k in formula: allowable = k × sqrt(K_km), in same linear unit as RL/readings */
      coefficientK: number;
      /** Explicit distance in kilometres; if omitted, uses computed total distance or totalLevellingLength (metres/1000) */
      distanceInKilometres?: number | null;
      description?: string;
    }
  | {
      mode: 'K_SQRT_SETUPS';
      /** Coefficient k in formula: allowable = k × sqrt(n_setups), in same linear unit as RL/readings */
      coefficientK: number;
      description?: string;
    };

export interface LevellingObservation {
  pointId: string;
  observationType: LevellingObservationType;
  staffReading: number;
  description?: string;
  setupId?: string;
  /** Optional instrument-to-staff sight distance (>= 0) */
  sightDistance?: number | null;
  /** Optional cumulative chainage along the levelling run (>= 0, non-decreasing) */
  chainage?: number | null;
}

export interface LevellingSetup {
  setupId?: string;
  backSight: LevellingObservation;
  intermediateSights?: LevellingObservation[];
  foreSight: LevellingObservation;
  /** Optional explicit distance covered between this setup's BS point and FS point (>= 0) */
  setupDistance?: number | null;
}

export interface LevellingInput {
  runName?: string;
  method: LevellingMethod;
  unit?: LevellingUnit;
  benchmarkId: string;
  benchmarkDescription?: string;
  startingRl: number;
  knownClosingRl?: number | null;
  closingBenchmarkId?: string;
  /** Optional explicit total length of levelling run in selected linear unit (>= 0) */
  totalLevellingLength?: number | null;
  /** Structured setup-by-setup input (mutually exclusive with non-empty observations) */
  setups?: LevellingSetup[];
  /** Sequential field-book observation list (mutually exclusive with non-empty setups) */
  observations?: LevellingObservation[];
  /** Numerical comparison tolerance for arithmetic checks and zero-residual verification */
  arithmeticTolerance?: number;
  /** Optional caller-supplied allowable misclosure specification */
  allowableMisclosureSpec?: AllowableMisclosureSpec | null;
  /** Optional adjustment method to run immediately when knownClosingRl is supplied */
  adjustmentMethod?: LevellingAdjustmentMethod | null;
}

export interface LevellingWarning {
  code: string;
  message: string;
  setupId?: string;
  pointId?: string;
}

export interface LevellingPoint {
  pointIndex: number;
  pointId: string;
  description?: string;
  isStartingBenchmark: boolean;
  isTurningPoint: boolean;
  isClosingPoint: boolean;
  setupIds: string[];
  setupIndexCompleted: number;
  backSightReading: number | null;
  intermediateSightReading: number | null;
  foreSightReading: number | null;
  heightOfInstrument: number | null;
  rise: number | null;
  fall: number | null;
  reducedLevel: number;
  cumulativeDistance: number | null;
  sightDistance: number | null;
}

export interface LevellingSetupResult {
  setupIndex: number;
  setupId: string;
  backSightPointId: string;
  foreSightPointId: string;
  backSightReading: number;
  foreSightReading: number;
  intermediateCount: number;
  heightOfInstrument: number | null;
  setupSpanDistance: number | null;
  setupRiseTotal: number | null;
  setupFallTotal: number | null;
  bsMinusFs: number;
}

export interface LevellingArithmeticCheck {
  method: LevellingMethod;
  sumBackSights: number;
  sumForeSights: number;
  bsMinusFs: number;
  sumRises: number | null;
  sumFalls: number | null;
  riseMinusFall: number | null;
  firstRl: number;
  lastRl: number;
  rlDifference: number;
  primaryCheckFormula: string;
  residual: number;
  bsFsResidual: number;
  tolerance: number;
  passed: boolean;
}

export interface LevellingClosureResult {
  isClosedRun: boolean;
  computedClosingRl: number;
  knownClosingRl: number | null;
  closingError: number | null;
  absoluteMisclosure: number | null;
  allowableMisclosure: number | null;
  isWithinTolerance: boolean | null;
  closureStatus: LevellingClosureStatus;
  formulaDescription: string | null;
  parametersUsed: string | null;
  totalLevellingLength: number | null;
}

export interface LevellingAdjustedPoint {
  pointIndex: number;
  pointId: string;
  description?: string;
  isTurningPoint: boolean;
  unadjustedRl: number;
  correction: number;
  adjustedRl: number;
  cumulativeDistance: number | null;
  stationWeightFactor: number;
}

export interface LevellingAdjustmentResult {
  method: LevellingAdjustmentMethod;
  totalCorrection: number;
  totalDistanceUsed: number | null;
  setupCountUsed: number;
  points: LevellingAdjustedPoint[];
  unadjustedClosingRl: number;
  knownClosingRl: number;
  adjustedClosingRl: number;
  residualAfterAdjustment: number;
  adjustmentVerified: boolean;
  tolerance: number;
  warnings: LevellingWarning[];
}

export interface LevellingResult {
  runName: string;
  method: LevellingMethod;
  unit: LevellingUnit;
  benchmarkId: string;
  benchmarkDescription?: string;
  startingRl: number;
  finalRl: number;
  setupCount: number;
  groundPointCount: number;
  observationCount: number;
  totalComputedDistance: number | null;
  totalLevellingLength: number | null;
  setups: LevellingSetupResult[];
  points: LevellingPoint[];
  arithmeticCheck: LevellingArithmeticCheck;
  closure: LevellingClosureResult;
  adjustment: LevellingAdjustmentResult | null;
  warnings: LevellingWarning[];
}

export interface LevellingFormatOptions {
  rlPrecision?: number;
  readingPrecision?: number;
  distancePrecision?: number;
  correctionPrecision?: number;
}

export interface LevellingFormattedPoint {
  pointId: string;
  roleLabel: string;
  backSight: string;
  intermediateSight: string;
  foreSight: string;
  heightOfInstrument: string;
  rise: string;
  fall: string;
  reducedLevel: string;
  cumulativeDistance: string;
  correction: string;
  adjustedRl: string;
}

export interface LevellingFormattedResult {
  runName: string;
  methodLabel: string;
  unitSymbol: string;
  startingRl: string;
  finalRl: string;
  knownClosingRl: string | null;
  closingError: string | null;
  absoluteMisclosure: string | null;
  allowableMisclosure: string | null;
  sumBackSights: string;
  sumForeSights: string;
  bsMinusFs: string;
  sumRises: string | null;
  sumFalls: string | null;
  riseMinusFall: string | null;
  rlDifference: string;
  arithmeticResidual: string;
  adjustedClosingRl: string | null;
  points: LevellingFormattedPoint[];
}

const DEFAULT_ARITHMETIC_TOLERANCE = 1e-6;
const CHAINAGE_EQ_TOLERANCE = 1e-9;

function assertNonEmptyId(value: string, label: string, field?: string): string {
  if (typeof value !== 'string') {
    throw new SurveyValidationError(`${label} is required.`, field);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new SurveyValidationError(`${label} cannot be blank.`, field);
  }
  return trimmed;
}

function assertNonNegativeFinite(value: number, label: string, field?: string): number {
  assertFiniteNumber(value, label, field);
  if (value < 0) {
    throw new SurveyValidationError(`${label} must be finite and non-negative.`, field);
  }
  return value;
}

function assertFiniteComputedValue(value: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new SurveyValidationError(
      `${label} overflowed or produced a non-finite value during levelling computation.`
    );
  }
  return value;
}

function sanitizeOptionalNonNegative(
  value: number | null | undefined,
  label: string,
  field: string
): number | null {
  if (value === undefined || value === null) return null;
  return assertNonNegativeFinite(value, label, field);
}

function sanitizeObservation(
  obs: LevellingObservation,
  expectedType?: LevellingObservationType,
  contextLabel = 'Observation'
): {
  pointId: string;
  observationType: LevellingObservationType;
  staffReading: number;
  description?: string;
  setupId?: string;
  sightDistance: number | null;
  chainage: number | null;
} {
  if (!obs || typeof obs !== 'object') {
    throw new SurveyValidationError(`${contextLabel} must be a valid observation object.`);
  }
  const pointId = assertNonEmptyId(obs.pointId, `${contextLabel} point identifier`, 'pointId');
  const obsType = obs.observationType;
  if (
    obsType !== LevellingObservationType.BS &&
    obsType !== LevellingObservationType.IS &&
    obsType !== LevellingObservationType.FS
  ) {
    throw new SurveyValidationError(
      `${contextLabel} at point "${pointId}" has an invalid observation type.`,
      'observationType'
    );
  }
  if (expectedType && obsType !== expectedType) {
    throw new SurveyValidationError(
      `${contextLabel} at point "${pointId}" must be of type ${expectedType}, but found ${obsType}.`,
      'observationType'
    );
  }
  const staffReading = assertNonNegativeFinite(
    obs.staffReading,
    `Staff reading at point "${pointId}"`,
    'staffReading'
  );
  const sightDistance = sanitizeOptionalNonNegative(
    obs.sightDistance,
    `Sight distance at point "${pointId}"`,
    'sightDistance'
  );
  const chainage = sanitizeOptionalNonNegative(
    obs.chainage,
    `Chainage at point "${pointId}"`,
    'chainage'
  );
  return {
    pointId,
    observationType: obsType,
    staffReading,
    description: obs.description?.trim() || undefined,
    setupId: obs.setupId?.trim() || undefined,
    sightDistance,
    chainage,
  };
}

interface NormalizedSetup {
  setupIndex: number;
  setupId: string;
  backSight: ReturnType<typeof sanitizeObservation>;
  intermediateSights: ReturnType<typeof sanitizeObservation>[];
  foreSight: ReturnType<typeof sanitizeObservation>;
  setupDistance: number | null;
}

function normalizeSetupsFromInput(input: LevellingInput): NormalizedSetup[] {
  const hasSetups = Array.isArray(input.setups) && input.setups.length > 0;
  const hasObservations = Array.isArray(input.observations) && input.observations.length > 0;

  if (hasSetups && hasObservations) {
    throw new SurveyValidationError(
      'Supply either structured setups or sequential observations, not both simultaneously.'
    );
  }
  if (!hasSetups && !hasObservations) {
    throw new SurveyValidationError(
      'At least one instrument setup with Back Sight (BS) and Fore Sight (FS) observations is required.',
      'observations'
    );
  }

  const setups: NormalizedSetup[] = [];

  if (hasSetups) {
    input.setups!.forEach((rawSetup, idx) => {
      const setupNum = idx + 1;
      const defaultId = `Setup ${setupNum}`;
      const setupId = rawSetup.setupId?.trim() || defaultId;
      if (!rawSetup.backSight) {
        throw new SurveyValidationError(
          `${setupId} is missing a required Back Sight (BS) observation.`,
          'setups'
        );
      }
      if (!rawSetup.foreSight) {
        throw new SurveyValidationError(
          `${setupId} is missing a required closing Fore Sight (FS) observation.`,
          'setups'
        );
      }

      const bs = sanitizeObservation(
        rawSetup.backSight,
        LevellingObservationType.BS,
        `${setupId} Back Sight`
      );
      const isList = (rawSetup.intermediateSights ?? []).map((isObs, j) =>
        sanitizeObservation(
          isObs,
          LevellingObservationType.IS,
          `${setupId} Intermediate Sight #${j + 1}`
        )
      );
      const fs = sanitizeObservation(
        rawSetup.foreSight,
        LevellingObservationType.FS,
        `${setupId} Fore Sight`
      );
      const setupDistance = sanitizeOptionalNonNegative(
        rawSetup.setupDistance,
        `${setupId} distance`,
        'setupDistance'
      );

      setups.push({
        setupIndex: idx,
        setupId,
        backSight: bs,
        intermediateSights: isList,
        foreSight: fs,
        setupDistance,
      });
    });
  } else {
    // Parse flat observation sequence into setups strictly
    let currentBs: ReturnType<typeof sanitizeObservation> | null = null;
    let currentIsList: ReturnType<typeof sanitizeObservation>[] = [];
    let setupIndex = 0;

    for (let i = 0; i < input.observations!.length; i += 1) {
      const sanitized = sanitizeObservation(input.observations![i], undefined, `Observation #${i + 1}`);
      if (sanitized.observationType === LevellingObservationType.BS) {
        if (currentBs !== null) {
          throw new SurveyValidationError(
            `Instrument setup ${currentBs.setupId || `Setup ${setupIndex + 1}`} is missing a closing Fore Sight (FS) before starting a new Back Sight (BS) at "${sanitized.pointId}".`,
            'observations'
          );
        }
        currentBs = sanitized;
        currentIsList = [];
      } else if (sanitized.observationType === LevellingObservationType.IS) {
        if (currentBs === null) {
          throw new SurveyValidationError(
            `Intermediate Sight (IS) at point "${sanitized.pointId}" must belong to a valid instrument setup preceded by a Back Sight (BS).`,
            'observations'
          );
        }
        currentIsList.push(sanitized);
      } else {
        // FS closes the active setup
        if (currentBs === null) {
          throw new SurveyValidationError(
            `Fore Sight (FS) at point "${sanitized.pointId}" has no opening Back Sight (BS) or follows an already-closed setup.`,
            'observations'
          );
        }
        const setupId = currentBs.setupId || sanitized.setupId || `Setup ${setupIndex + 1}`;
        setups.push({
          setupIndex,
          setupId,
          backSight: currentBs,
          intermediateSights: currentIsList,
          foreSight: sanitized,
          setupDistance: null,
        });
        setupIndex += 1;
        currentBs = null;
        currentIsList = [];
      }
    }

    if (currentBs !== null) {
      throw new SurveyValidationError(
        `Final instrument setup ${currentBs.setupId || `Setup ${setupIndex + 1}`} is missing a closing Fore Sight (FS).`,
        'observations'
      );
    }
  }

  return setups;
}

function validateSequenceAndTopology(
  setups: NormalizedSetup[],
  benchmarkId: string,
  closingBenchmarkId?: string
): void {
  const firstBs = setups[0].backSight;
  if (firstBs.pointId !== benchmarkId) {
    throw new SurveyValidationError(
      `First Back Sight must reference starting benchmark "${benchmarkId}", but found "${firstBs.pointId}".`,
      'benchmarkId'
    );
  }

  if (closingBenchmarkId !== undefined && closingBenchmarkId.trim()) {
    const expectedClose = closingBenchmarkId.trim();
    const actualClose = setups[setups.length - 1].foreSight.pointId;
    if (actualClose !== expectedClose) {
      throw new SurveyValidationError(
        `Closing Fore Sight must reference "${expectedClose}", but found "${actualClose}".`,
        'closingBenchmarkId'
      );
    }
  }

  const seenGroundPoints = new Set<string>([benchmarkId]);

  for (let i = 0; i < setups.length; i += 1) {
    const setup = setups[i];
    const isFinalSetup = i === setups.length - 1;

    // Turning point link check with previous setup
    if (i > 0) {
      const prevFs = setups[i - 1].foreSight;
      if (setup.backSight.pointId !== prevFs.pointId) {
        throw new SurveyValidationError(
          `Turning point mismatch between ${setups[i - 1].setupId} closing FS ("${prevFs.pointId}") and ${setup.setupId} opening BS ("${setup.backSight.pointId}").`,
          'observations'
        );
      }
      if (
        prevFs.chainage !== null &&
        setup.backSight.chainage !== null &&
        Math.abs(prevFs.chainage - setup.backSight.chainage) > CHAINAGE_EQ_TOLERANCE
      ) {
        throw new SurveyValidationError(
          `Turning point "${prevFs.pointId}" has inconsistent chainages between setups (${prevFs.chainage} vs ${setup.backSight.chainage}).`,
          'chainage'
        );
      }
    }

    // Check IS points inside this setup
    for (const isObs of setup.intermediateSights) {
      if (isObs.pointId === setup.backSight.pointId) {
        throw new SurveyValidationError(
          `Duplicate point identifier "${isObs.pointId}" within ${setup.setupId} (matches Back Sight).`,
          'pointId'
        );
      }
      if (seenGroundPoints.has(isObs.pointId)) {
        throw new SurveyValidationError(
          `Duplicate point identifier "${isObs.pointId}" at Intermediate Sight in ${setup.setupId}.`,
          'pointId'
        );
      }
      seenGroundPoints.add(isObs.pointId);
    }

    // Check FS point
    const fsId = setup.foreSight.pointId;
    const isLoopReturnToStartBm = isFinalSetup && fsId === benchmarkId;
    if (fsId === setup.backSight.pointId && !isLoopReturnToStartBm) {
      throw new SurveyValidationError(
        `Duplicate point identifier "${fsId}" within ${setup.setupId} (Fore Sight cannot match Back Sight unless closing onto starting benchmark).`,
        'pointId'
      );
    }
    if (seenGroundPoints.has(fsId) && !isLoopReturnToStartBm) {
      throw new SurveyValidationError(
        `Duplicate point identifier "${fsId}" at Fore Sight in ${setup.setupId}.`,
        'pointId'
      );
    }
    if (!isLoopReturnToStartBm) {
      seenGroundPoints.add(fsId);
    }
  }
}

function evaluateAllowableMisclosure(
  spec: AllowableMisclosureSpec,
  unit: LevellingUnit,
  setupCount: number,
  computedTotalDistance: number | null,
  explicitTotalLength: number | null
): { allowable: number; formulaDescription: string; parametersUsed: string } {
  const unitSym = unit === LevellingUnit.FEET ? 'ft' : 'm';

  if (spec.mode === 'FIXED') {
    const maxErr = assertNonNegativeFinite(
      spec.maxAllowedError,
      'Allowable maximum error',
      'allowableMisclosureSpec'
    );
    return {
      allowable: maxErr,
      formulaDescription: spec.description?.trim() || `Allowable misclosure = ${maxErr} ${unitSym} (fixed limit)`,
      parametersUsed: `maxAllowedError = ${maxErr} ${unitSym}`,
    };
  }

  if (spec.mode === 'K_SQRT_DIST') {
    const k = assertNonNegativeFinite(spec.coefficientK, 'Allowable misclosure coefficient (k)', 'allowableMisclosureSpec');
    let distKm: number;
    if (spec.distanceInKilometres !== undefined && spec.distanceInKilometres !== null) {
      distKm = assertNonNegativeFinite(spec.distanceInKilometres, 'Levelling distance (km)', 'allowableMisclosureSpec');
      if (distKm <= 0) {
        throw new SurveyValidationError(
          'Levelling distance (km) must be greater than 0 to compute k × √K allowable misclosure.',
          'allowableMisclosureSpec'
        );
      }
    } else {
      const lengthLinear = explicitTotalLength ?? computedTotalDistance;
      if (lengthLinear === null || lengthLinear <= 0) {
        throw new SurveyValidationError(
          'A positive levelling length or cumulative distance is required to evaluate k × √K allowable misclosure.',
          'totalLevellingLength'
        );
      }
      distKm = unit === LevellingUnit.FEET ? (lengthLinear * 0.3048) / 1000 : lengthLinear / 1000;
    }

    const allowable = assertFiniteComputedValue(k * Math.sqrt(distKm), 'Allowable misclosure');
    return {
      allowable,
      formulaDescription:
        spec.description?.trim() || `Allowable misclosure = k × √K (K in km, result in ${unitSym})`,
      parametersUsed: `k = ${k}, K = ${distKm.toFixed(6)} km`,
    };
  }

  // K_SQRT_SETUPS
  const k = assertNonNegativeFinite(spec.coefficientK, 'Allowable misclosure coefficient (k)', 'allowableMisclosureSpec');
  const allowable = assertFiniteComputedValue(k * Math.sqrt(setupCount), 'Allowable misclosure');
  return {
    allowable,
    formulaDescription:
      spec.description?.trim() || `Allowable misclosure = k × √n (n = instrument setups, result in ${unitSym})`,
    parametersUsed: `k = ${k}, n = ${setupCount} setups`,
  };
}

/**
 * Computes a complete levelling run using either Height of Instrument (HI) or Rise and Fall method,
 * performing structural & sequence validation, arithmetic checks, optional closure verification,
 * and optional adjustment.
 */
export function calculateLevelling(input: LevellingInput): LevellingResult {
  const runName = input.runName?.trim() || 'Levelling Computation';
  const unit = input.unit ?? LevellingUnit.METRES;
  const method = input.method;
  if (method !== LevellingMethod.HI && method !== LevellingMethod.RISE_AND_FALL) {
    throw new SurveyValidationError('Invalid levelling computation method.', 'method');
  }

  const benchmarkId = assertNonEmptyId(input.benchmarkId, 'Starting benchmark identifier', 'benchmarkId');
  const startingRl = assertFiniteNumber(input.startingRl, 'Starting benchmark Reduced Level (RL)', 'startingRl');
  const knownClosingRl =
    input.knownClosingRl !== undefined && input.knownClosingRl !== null
      ? assertFiniteNumber(input.knownClosingRl, 'Known closing Reduced Level (RL)', 'knownClosingRl')
      : null;

  const explicitTotalLength = sanitizeOptionalNonNegative(
    input.totalLevellingLength,
    'Total levelling length',
    'totalLevellingLength'
  );

  const arithmeticTolerance =
    input.arithmeticTolerance !== undefined
      ? assertNonNegativeFinite(input.arithmeticTolerance, 'Arithmetic check tolerance', 'arithmeticTolerance')
      : DEFAULT_ARITHMETIC_TOLERANCE;

  const setups = normalizeSetupsFromInput(input);
  validateSequenceAndTopology(setups, benchmarkId, input.closingBenchmarkId);

  const warnings: LevellingWarning[] = [];
  const points: LevellingPoint[] = [];
  const setupResults: LevellingSetupResult[] = [];

  let sumBackSights = 0;
  let sumForeSights = 0;
  let sumRises = 0;
  let sumFalls = 0;
  let observationCount = 0;

  let currentSetupAnchorRl = startingRl;
  let lastChainage: number | null = setups[0].backSight.chainage;
  const startChainageOffset = lastChainage ?? 0;

  // Validate cumulative chainage monotonicity helper
  let sawAnyChainage = setups[0].backSight.chainage !== null;
  let sawMissingChainage = setups[0].backSight.chainage === null;
  let runningSpanDistance = 0;
  let allSetupSpansKnown = true;

  const updateChainageCheck = (ch: number | null, pointId: string): number | null => {
    if (ch === null) {
      sawMissingChainage = true;
      return null;
    }
    sawAnyChainage = true;
    if (lastChainage !== null && ch + CHAINAGE_EQ_TOLERANCE < lastChainage) {
      throw new SurveyValidationError(
        `Chainage at point "${pointId}" (${ch}) cannot decrease below previous chainage (${lastChainage}).`,
        'chainage'
      );
    }
    lastChainage = ch;
    return assertFiniteComputedValue(ch - startChainageOffset, 'Cumulative distance');
  };

  // Starting Benchmark ground point (Point 0)
  const firstBs = setups[0].backSight;
  if (firstBs.staffReading === 0) {
    warnings.push({
      code: 'ZERO_STAFF_READING',
      message: `Staff reading of 0.000 recorded at Back Sight "${firstBs.pointId}".`,
      setupId: setups[0].setupId,
      pointId: firstBs.pointId,
    });
  }
  const firstCumDist =
    firstBs.chainage !== null ? 0 : null;

  points.push({
    pointIndex: 0,
    pointId: benchmarkId,
    description: input.benchmarkDescription?.trim() || firstBs.description,
    isStartingBenchmark: true,
    isTurningPoint: false,
    isClosingPoint: false,
    setupIds: [setups[0].setupId],
    setupIndexCompleted: 0,
    backSightReading: firstBs.staffReading,
    intermediateSightReading: null,
    foreSightReading: null,
    heightOfInstrument:
      method === LevellingMethod.HI
        ? assertFiniteComputedValue(startingRl + firstBs.staffReading, 'Height of Instrument')
        : null,
    rise: null,
    fall: null,
    reducedLevel: startingRl,
    cumulativeDistance: firstCumDist,
    sightDistance: firstBs.sightDistance,
  });

  // Process each setup sequentially
  for (let sIdx = 0; sIdx < setups.length; sIdx += 1) {
    const setup = setups[sIdx];
    const bs = setup.backSight;
    const fs = setup.foreSight;
    const isList = setup.intermediateSights;

    sumBackSights = assertFiniteComputedValue(sumBackSights + bs.staffReading, 'Sum of Back Sights');
    sumForeSights = assertFiniteComputedValue(sumForeSights + fs.staffReading, 'Sum of Fore Sights');
    observationCount += 1 + isList.length + 1;

    if (sIdx > 0 && bs.staffReading === 0) {
      warnings.push({
        code: 'ZERO_STAFF_READING',
        message: `Staff reading of 0.000 recorded at Back Sight "${bs.pointId}".`,
        setupId: setup.setupId,
        pointId: bs.pointId,
      });
    }
    if (fs.staffReading === 0) {
      warnings.push({
        code: 'ZERO_STAFF_READING',
        message: `Staff reading of 0.000 recorded at Fore Sight "${fs.pointId}".`,
        setupId: setup.setupId,
        pointId: fs.pointId,
      });
    }

    // Compute setup span distance if explicitly provided or via BS + FS sight distances
    let setupSpan: number | null = null;
    if (setup.setupDistance !== null) {
      setupSpan = setup.setupDistance;
    } else if (bs.sightDistance !== null && fs.sightDistance !== null) {
      setupSpan = assertFiniteComputedValue(bs.sightDistance + fs.sightDistance, 'Setup span distance');
      const imbalance = Math.abs(bs.sightDistance - fs.sightDistance);
      if (imbalance > 10) {
        warnings.push({
          code: 'UNBALANCED_SIGHT_DISTANCES',
          message: `${setup.setupId}: BS sight (${bs.sightDistance}) and FS sight (${fs.sightDistance}) differ by ${imbalance.toFixed(2)}; verify collimation balance.`,
          setupId: setup.setupId,
        });
      }
    } else if (
      bs.chainage !== null &&
      fs.chainage !== null
    ) {
      setupSpan = assertFiniteComputedValue(fs.chainage - bs.chainage, 'Setup chainage span');
    }

    if (setupSpan !== null) {
      runningSpanDistance = assertFiniteComputedValue(runningSpanDistance + setupSpan, 'Cumulative setup distance');
    } else {
      allSetupSpansKnown = false;
    }

    const setupHi =
      method === LevellingMethod.HI
        ? assertFiniteComputedValue(currentSetupAnchorRl + bs.staffReading, 'Height of Instrument')
        : null;

    // For Rise and Fall: consecutive comparison starts at this setup's BS!
    let prevReadingInSetup = bs.staffReading;
    let prevRlInSetup = currentSetupAnchorRl;
    let setupRiseTotal = 0;
    let setupFallTotal = 0;

    // Process Intermediate Sights (IS)
    for (const isObs of isList) {
      if (isObs.staffReading === 0) {
        warnings.push({
          code: 'ZERO_STAFF_READING',
          message: `Staff reading of 0.000 recorded at Intermediate Sight "${isObs.pointId}".`,
          setupId: setup.setupId,
          pointId: isObs.pointId,
        });
      }

      const cumDist = updateChainageCheck(isObs.chainage, isObs.pointId);
      let riseVal: number | null = null;
      let fallVal: number | null = null;
      let rlVal: number;

      if (method === LevellingMethod.HI) {
        rlVal = assertFiniteComputedValue(setupHi! - isObs.staffReading, 'Intermediate Sight RL');
      } else {
        const diff = assertFiniteComputedValue(prevReadingInSetup - isObs.staffReading, 'Rise/Fall difference');
        if (diff > 0) {
          riseVal = diff;
          sumRises = assertFiniteComputedValue(sumRises + diff, 'Sum of rises');
          setupRiseTotal = assertFiniteComputedValue(setupRiseTotal + diff, 'Setup rise sum');
        } else if (diff < 0) {
          fallVal = -diff;
          sumFalls = assertFiniteComputedValue(sumFalls + -diff, 'Sum of falls');
          setupFallTotal = assertFiniteComputedValue(setupFallTotal + -diff, 'Setup fall sum');
        }
        rlVal = assertFiniteComputedValue(
          prevRlInSetup + (riseVal ?? 0) - (fallVal ?? 0),
          'Intermediate Sight RL'
        );
        prevReadingInSetup = isObs.staffReading;
        prevRlInSetup = rlVal;
      }

      points.push({
        pointIndex: points.length,
        pointId: isObs.pointId,
        description: isObs.description,
        isStartingBenchmark: false,
        isTurningPoint: false,
        isClosingPoint: false,
        setupIds: [setup.setupId],
        setupIndexCompleted: sIdx + 1,
        backSightReading: null,
        intermediateSightReading: isObs.staffReading,
        foreSightReading: null,
        heightOfInstrument: setupHi,
        rise: riseVal,
        fall: fallVal,
        reducedLevel: rlVal,
        cumulativeDistance: cumDist,
        sightDistance: isObs.sightDistance,
      });
    }

    // Process Fore Sight (FS)
    const isFinalSetup = sIdx === setups.length - 1;
    const isTurningPoint = !isFinalSetup;
    const fsChainageEffective =
      fs.chainage ?? (isTurningPoint ? setups[sIdx + 1].backSight.chainage : null);
    let fsCumDist = updateChainageCheck(fsChainageEffective, fs.pointId);
    if (fsCumDist === null && allSetupSpansKnown) {
      fsCumDist = runningSpanDistance;
    }

    let fsRise: number | null = null;
    let fsFall: number | null = null;
    let fsRl: number;

    if (method === LevellingMethod.HI) {
      fsRl = assertFiniteComputedValue(setupHi! - fs.staffReading, 'Fore Sight RL');
    } else {
      const diff = assertFiniteComputedValue(prevReadingInSetup - fs.staffReading, 'Rise/Fall difference');
      if (diff > 0) {
        fsRise = diff;
        sumRises = assertFiniteComputedValue(sumRises + diff, 'Sum of rises');
        setupRiseTotal = assertFiniteComputedValue(setupRiseTotal + diff, 'Setup rise sum');
      } else if (diff < 0) {
        fsFall = -diff;
        sumFalls = assertFiniteComputedValue(sumFalls + -diff, 'Sum of falls');
        setupFallTotal = assertFiniteComputedValue(setupFallTotal + -diff, 'Setup fall sum');
      }
      fsRl = assertFiniteComputedValue(
        prevRlInSetup + (fsRise ?? 0) - (fsFall ?? 0),
        'Fore Sight RL'
      );
    }

    // If turning point, attach next setup's BS & next setup HI onto THIS same ground point row
    const nextBs = isTurningPoint ? setups[sIdx + 1].backSight : null;
    const nextHi =
      isTurningPoint && method === LevellingMethod.HI
        ? assertFiniteComputedValue(fsRl + nextBs!.staffReading, 'Next Height of Instrument')
        : null;

    points.push({
      pointIndex: points.length,
      pointId: fs.pointId,
      description: fs.description || nextBs?.description,
      isStartingBenchmark: false,
      isTurningPoint,
      isClosingPoint: isFinalSetup,
      setupIds: isTurningPoint ? [setup.setupId, setups[sIdx + 1].setupId] : [setup.setupId],
      setupIndexCompleted: sIdx + 1,
      backSightReading: nextBs ? nextBs.staffReading : null,
      intermediateSightReading: null,
      foreSightReading: fs.staffReading,
      heightOfInstrument: isTurningPoint ? nextHi : null,
      rise: fsRise,
      fall: fsFall,
      reducedLevel: fsRl,
      cumulativeDistance: fsCumDist,
      sightDistance: fs.sightDistance,
    });

    setupResults.push({
      setupIndex: sIdx + 1,
      setupId: setup.setupId,
      backSightPointId: bs.pointId,
      foreSightPointId: fs.pointId,
      backSightReading: bs.staffReading,
      foreSightReading: fs.staffReading,
      intermediateCount: isList.length,
      heightOfInstrument: setupHi,
      setupSpanDistance: setupSpan,
      setupRiseTotal: method === LevellingMethod.RISE_AND_FALL ? setupRiseTotal : null,
      setupFallTotal: method === LevellingMethod.RISE_AND_FALL ? setupFallTotal : null,
      bsMinusFs: assertFiniteComputedValue(bs.staffReading - fs.staffReading, 'Setup BS - FS'),
    });

    currentSetupAnchorRl = fsRl;
  }

  // If all setups had explicit spans/sight distances and no chainage was given on Point 0, ensure Point 0 cumulativeDistance is 0
  if (!sawAnyChainage && allSetupSpansKnown) {
    points[0] = { ...points[0], cumulativeDistance: 0 };
  }

  if (sawAnyChainage && sawMissingChainage) {
    warnings.push({
      code: 'PARTIAL_CHAINAGES',
      message: 'Some observations include chainages while others omit them; cumulative distances are only assigned where chainages are continuous.',
    });
  }

  const finalRl = points[points.length - 1].reducedLevel;
  const computedTotalDistance =
    points[points.length - 1].cumulativeDistance !== null
      ? points[points.length - 1].cumulativeDistance
      : allSetupSpansKnown
        ? runningSpanDistance
        : null;

  // Arithmetic Check
  const bsMinusFs = assertFiniteComputedValue(sumBackSights - sumForeSights, 'ΣBS − ΣFS');
  const rlDifference = assertFiniteComputedValue(finalRl - startingRl, 'Last RL − First RL');
  const bsFsResidual = assertFiniteComputedValue(Math.abs(bsMinusFs - rlDifference), 'BS/FS arithmetic residual');
  const riseMinusFall =
    method === LevellingMethod.RISE_AND_FALL
      ? assertFiniteComputedValue(sumRises - sumFalls, 'ΣRise − ΣFall')
      : null;

  const primaryResidual =
    method === LevellingMethod.HI
      ? bsFsResidual
      : assertFiniteComputedValue(Math.abs(riseMinusFall! - rlDifference), 'Rise/Fall arithmetic residual');

  const arithmeticCheck: LevellingArithmeticCheck = {
    method,
    sumBackSights,
    sumForeSights,
    bsMinusFs,
    sumRises: method === LevellingMethod.RISE_AND_FALL ? sumRises : null,
    sumFalls: method === LevellingMethod.RISE_AND_FALL ? sumFalls : null,
    riseMinusFall,
    firstRl: startingRl,
    lastRl: finalRl,
    rlDifference,
    primaryCheckFormula:
      method === LevellingMethod.HI
        ? 'ΣBS − ΣFS = Last RL − First RL'
        : 'ΣRise − ΣFall = Last RL − First RL',
    residual: primaryResidual,
    bsFsResidual,
    tolerance: arithmeticTolerance,
    passed: primaryResidual <= arithmeticTolerance && bsFsResidual <= arithmeticTolerance,
  };

  // Closure Evaluation
  let closure: LevellingClosureResult;
  const effectiveLength = explicitTotalLength ?? computedTotalDistance;

  if (knownClosingRl === null) {
    warnings.push({
      code: 'OPEN_LEVELLING_RUN',
      message: 'No known closing RL provided. Run is treated as an open levelling traverse without misclosure verification.',
    });
    closure = {
      isClosedRun: false,
      computedClosingRl: finalRl,
      knownClosingRl: null,
      closingError: null,
      absoluteMisclosure: null,
      allowableMisclosure: null,
      isWithinTolerance: null,
      closureStatus: LevellingClosureStatus.OPEN_RUN,
      formulaDescription: null,
      parametersUsed: null,
      totalLevellingLength: effectiveLength,
    };
  } else {
    const closingError = assertFiniteComputedValue(finalRl - knownClosingRl, 'Closing error');
    const absMisclosure = Math.abs(closingError);

    if (!input.allowableMisclosureSpec) {
      const isExact = absMisclosure <= arithmeticTolerance;
      if (!isExact) {
        warnings.push({
          code: 'TOLERANCE_NOT_SPECIFIED',
          message:
            'Known closing RL supplied without an allowable misclosure specification; calculated misclosure is reported without assuming a surveying standard.',
        });
      }
      closure = {
        isClosedRun: true,
        computedClosingRl: finalRl,
        knownClosingRl,
        closingError,
        absoluteMisclosure: absMisclosure,
        allowableMisclosure: null,
        isWithinTolerance: null,
        closureStatus: isExact
          ? LevellingClosureStatus.EXACT_CLOSURE
          : LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED,
        formulaDescription: null,
        parametersUsed: null,
        totalLevellingLength: effectiveLength,
      };
    } else {
      const evalTol = evaluateAllowableMisclosure(
        input.allowableMisclosureSpec,
        unit,
        setups.length,
        computedTotalDistance,
        explicitTotalLength
      );
      const isWithin = absMisclosure <= evalTol.allowable + arithmeticTolerance;
      const isExact = absMisclosure <= arithmeticTolerance;
      const status = isExact
        ? LevellingClosureStatus.EXACT_CLOSURE
        : isWithin
          ? LevellingClosureStatus.WITHIN_TOLERANCE
          : LevellingClosureStatus.EXCEEDS_TOLERANCE;

      if (!isWithin) {
        warnings.push({
          code: 'MISCLOSURE_EXCEEDS_ALLOWABLE',
          message: `Absolute misclosure (${absMisclosure.toFixed(6)}) exceeds allowable misclosure (${evalTol.allowable.toFixed(6)}).`,
        });
      }

      closure = {
        isClosedRun: true,
        computedClosingRl: finalRl,
        knownClosingRl,
        closingError,
        absoluteMisclosure: absMisclosure,
        allowableMisclosure: evalTol.allowable,
        isWithinTolerance: isWithin,
        closureStatus: status,
        formulaDescription: evalTol.formulaDescription,
        parametersUsed: evalTol.parametersUsed,
        totalLevellingLength: effectiveLength,
      };
    }
  }

  const baseResult: LevellingResult = {
    runName,
    method,
    unit,
    benchmarkId,
    benchmarkDescription: input.benchmarkDescription?.trim() || undefined,
    startingRl,
    finalRl,
    setupCount: setups.length,
    groundPointCount: points.length,
    observationCount,
    totalComputedDistance: computedTotalDistance,
    totalLevellingLength: effectiveLength,
    setups: setupResults,
    points,
    arithmeticCheck,
    closure,
    adjustment: null,
    warnings,
  };

  if (input.adjustmentMethod !== undefined && input.adjustmentMethod !== null) {
    const adjustment = adjustLevelling(baseResult, input.adjustmentMethod, arithmeticTolerance);
    return {
      ...baseResult,
      adjustment,
    };
  }

  return baseResult;
}

/**
 * Adjusts a closed levelling computation using proportional cumulative distance or equal-station distribution.
 * Refuses adjustment on open levelling runs without a known closing RL.
 */
export function adjustLevelling(
  result: LevellingResult,
  method: LevellingAdjustmentMethod,
  tolerance = DEFAULT_ARITHMETIC_TOLERANCE
): LevellingAdjustmentResult {
  if (
    method !== LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE &&
    method !== LevellingAdjustmentMethod.EQUAL_STATION
  ) {
    throw new SurveyValidationError('Invalid levelling adjustment method.', 'adjustmentMethod');
  }
  const tol = assertNonNegativeFinite(tolerance, 'Adjustment verification tolerance', 'tolerance');

  if (!result.closure.isClosedRun || result.closure.knownClosingRl === null || result.closure.closingError === null) {
    throw new SurveyValidationError(
      'Cannot adjust an open levelling run without a known closing RL.',
      'knownClosingRl'
    );
  }
  if (result.points.length < 2 || result.setupCount < 1) {
    throw new SurveyValidationError('At least one setup and two points are required for levelling adjustment.');
  }

  const knownClosingRl = result.closure.knownClosingRl;
  const unadjustedClosingRl = result.finalRl;
  const totalCorrection = assertFiniteComputedValue(
    knownClosingRl - unadjustedClosingRl,
    'Total closing correction'
  );

  const adjWarnings: LevellingWarning[] = [];
  const adjustedPoints: LevellingAdjustedPoint[] = [];

  if (method === LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE) {
    // Check primary line endpoints (start BM, turning points, closing point) have cumulative distances
    const finalCumDist = result.points[result.points.length - 1].cumulativeDistance;
    if (finalCumDist === null || finalCumDist <= 0) {
      throw new SurveyValidationError(
        'Distance-based adjustment requires positive cumulative distances (chainages, setup distances, or BS/FS sight distances) along the levelling run.',
        'totalLevellingLength'
      );
    }

    const setupAnchorDistBySetupIndex = new Map<number, number>();
    setupAnchorDistBySetupIndex.set(1, 0);
    for (const pt of result.points) {
      if (pt.isTurningPoint) {
        if (pt.cumulativeDistance === null) {
          throw new SurveyValidationError(
            `Turning point "${pt.pointId}" is missing a cumulative distance for proportional adjustment.`,
            'chainage'
          );
        }
        setupAnchorDistBySetupIndex.set(pt.setupIndexCompleted + 1, pt.cumulativeDistance);
      }
    }

    let usedAnchorDistanceForIs = false;

    for (const pt of result.points) {
      let effectiveDist: number;
      if (pt.isStartingBenchmark) {
        effectiveDist = 0;
      } else if (pt.cumulativeDistance !== null) {
        effectiveDist = pt.cumulativeDistance;
      } else {
        // Intermediate sight without explicit line chainage inherits its setup's adjusted HI
        const anchorDist = setupAnchorDistBySetupIndex.get(pt.setupIndexCompleted);
        if (anchorDist === undefined) {
          throw new SurveyValidationError(
            `Point "${pt.pointId}" is missing a cumulative distance for proportional distance adjustment.`,
            'chainage'
          );
        }
        effectiveDist = anchorDist;
        usedAnchorDistanceForIs = true;
      }

      const factor = assertFiniteComputedValue(effectiveDist / finalCumDist, 'Distance weight factor');
      const correction = pt.isStartingBenchmark
        ? 0
        : assertFiniteComputedValue(totalCorrection * factor, 'Point RL correction');
      const adjustedRl = assertFiniteComputedValue(pt.reducedLevel + correction, 'Adjusted RL');

      adjustedPoints.push({
        pointIndex: pt.pointIndex,
        pointId: pt.pointId,
        description: pt.description,
        isTurningPoint: pt.isTurningPoint,
        unadjustedRl: pt.reducedLevel,
        correction,
        adjustedRl,
        cumulativeDistance: pt.cumulativeDistance,
        stationWeightFactor: factor,
      });
    }

    if (usedAnchorDistanceForIs) {
      adjWarnings.push({
        code: 'IS_ADJUSTED_BY_SETUP_HI',
        message:
          'Intermediate sights without explicit line chainages were adjusted via their instrument setup Height of Instrument (HI).',
      });
    }

    const adjustedClosingRl = adjustedPoints[adjustedPoints.length - 1].adjustedRl;
    const residualAfterAdjustment = Math.abs(adjustedClosingRl - knownClosingRl);

    return {
      method,
      totalCorrection,
      totalDistanceUsed: finalCumDist,
      setupCountUsed: result.setupCount,
      points: adjustedPoints,
      unadjustedClosingRl,
      knownClosingRl,
      adjustedClosingRl,
      residualAfterAdjustment,
      adjustmentVerified: residualAfterAdjustment <= tol,
      tolerance: tol,
      warnings: adjWarnings,
    };
  }

  // EQUAL_STATION distribution across instrument setups
  const setupCount = result.setupCount;
  for (const pt of result.points) {
    let stationStep: number;
    if (pt.isStartingBenchmark) {
      stationStep = 0;
    } else if (pt.intermediateSightReading !== null) {
      // IS inside setup k uses adjusted HI from setup k's BS (completed setups = k - 1)
      stationStep = pt.setupIndexCompleted - 1;
    } else {
      // Turning point or final closing point reached at end of setup k
      stationStep = pt.setupIndexCompleted;
    }

    const factor = assertFiniteComputedValue(stationStep / setupCount, 'Equal-station weight factor');
    const correction =
      stationStep === 0
        ? 0
        : assertFiniteComputedValue((totalCorrection * stationStep) / setupCount, 'Station RL correction');
    const adjustedRl = assertFiniteComputedValue(pt.reducedLevel + correction, 'Adjusted RL');

    adjustedPoints.push({
      pointIndex: pt.pointIndex,
      pointId: pt.pointId,
      description: pt.description,
      isTurningPoint: pt.isTurningPoint,
      unadjustedRl: pt.reducedLevel,
      correction,
      adjustedRl,
      cumulativeDistance: pt.cumulativeDistance,
      stationWeightFactor: factor,
    });
  }

  const adjustedClosingRl = adjustedPoints[adjustedPoints.length - 1].adjustedRl;
  const residualAfterAdjustment = Math.abs(adjustedClosingRl - knownClosingRl);

  return {
    method,
    totalCorrection,
    totalDistanceUsed: null,
    setupCountUsed: setupCount,
    points: adjustedPoints,
    unadjustedClosingRl,
    knownClosingRl,
    adjustedClosingRl,
    residualAfterAdjustment,
    adjustmentVerified: residualAfterAdjustment <= tol,
    tolerance: tol,
    warnings: adjWarnings,
  };
}

/**
 * Formats computed IEEE-754 Double levelling results strictly for UI or report presentation.
 */
export function formatLevellingResult(
  result: LevellingResult,
  options?: LevellingFormatOptions
): LevellingFormattedResult {
  const rlPrec = options?.rlPrecision ?? 4;
  const readingPrec = options?.readingPrecision ?? 3;
  const distPrec = options?.distancePrecision ?? 3;
  const corrPrec = options?.correctionPrecision ?? 4;

  const adjByIndex = new Map<number, LevellingAdjustedPoint>();
  if (result.adjustment) {
    for (const ap of result.adjustment.points) {
      adjByIndex.set(ap.pointIndex, ap);
    }
  }

  const points: LevellingFormattedPoint[] = result.points.map((pt) => {
    const roleLabel = pt.isStartingBenchmark
      ? 'Start BM'
      : pt.isTurningPoint
        ? 'TP'
        : pt.isClosingPoint
          ? 'Close'
          : 'IS';
    const adj = adjByIndex.get(pt.pointIndex);
    return {
      pointId: pt.pointId,
      roleLabel,
      backSight: pt.backSightReading !== null ? formatFixedClean(pt.backSightReading, readingPrec) : '—',
      intermediateSight:
        pt.intermediateSightReading !== null ? formatFixedClean(pt.intermediateSightReading, readingPrec) : '—',
      foreSight: pt.foreSightReading !== null ? formatFixedClean(pt.foreSightReading, readingPrec) : '—',
      heightOfInstrument: pt.heightOfInstrument !== null ? formatFixedClean(pt.heightOfInstrument, rlPrec) : '—',
      rise: pt.rise !== null ? formatFixedClean(pt.rise, readingPrec) : '—',
      fall: pt.fall !== null ? formatFixedClean(pt.fall, readingPrec) : '—',
      reducedLevel: formatFixedClean(pt.reducedLevel, rlPrec),
      cumulativeDistance: pt.cumulativeDistance !== null ? formatFixedClean(pt.cumulativeDistance, distPrec) : '—',
      correction: adj ? formatSignedFixed(adj.correction, corrPrec) : '—',
      adjustedRl: adj ? formatFixedClean(adj.adjustedRl, rlPrec) : '—',
    };
  });

  return {
    runName: result.runName,
    methodLabel:
      result.method === LevellingMethod.HI ? 'Height of Instrument (HI)' : 'Rise and Fall',
    unitSymbol: result.unit === LevellingUnit.FEET ? 'ft' : 'm',
    startingRl: formatFixedClean(result.startingRl, rlPrec),
    finalRl: formatFixedClean(result.finalRl, rlPrec),
    knownClosingRl:
      result.closure.knownClosingRl !== null ? formatFixedClean(result.closure.knownClosingRl, rlPrec) : null,
    closingError:
      result.closure.closingError !== null ? formatSignedFixed(result.closure.closingError, rlPrec) : null,
    absoluteMisclosure:
      result.closure.absoluteMisclosure !== null
        ? formatFixedClean(result.closure.absoluteMisclosure, rlPrec)
        : null,
    allowableMisclosure:
      result.closure.allowableMisclosure !== null
        ? formatFixedClean(result.closure.allowableMisclosure, rlPrec)
        : null,
    sumBackSights: formatFixedClean(result.arithmeticCheck.sumBackSights, readingPrec),
    sumForeSights: formatFixedClean(result.arithmeticCheck.sumForeSights, readingPrec),
    bsMinusFs: formatSignedFixed(result.arithmeticCheck.bsMinusFs, rlPrec),
    sumRises:
      result.arithmeticCheck.sumRises !== null ? formatFixedClean(result.arithmeticCheck.sumRises, readingPrec) : null,
    sumFalls:
      result.arithmeticCheck.sumFalls !== null ? formatFixedClean(result.arithmeticCheck.sumFalls, readingPrec) : null,
    riseMinusFall:
      result.arithmeticCheck.riseMinusFall !== null
        ? formatSignedFixed(result.arithmeticCheck.riseMinusFall, rlPrec)
        : null,
    rlDifference: formatSignedFixed(result.arithmeticCheck.rlDifference, rlPrec),
    arithmeticResidual: formatFixedClean(result.arithmeticCheck.residual, 6),
    adjustedClosingRl: result.adjustment
      ? formatFixedClean(result.adjustment.adjustedClosingRl, rlPrec)
      : null,
    points,
  };
}
