import {
  assertFiniteNumber,
  decimalToDms,
  dmsToDecimal,
  normalizeWcb,
  qbToWcb,
  wcbToQb,
} from './angleMath.ts';
import { calculateCoordinates } from './coordinateMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import {
  AdjustedCoordinateRow,
  AdjustmentMethod,
  AngleFormat,
  AngularAdjustmentStageResult,
  AngularConvention,
  AngularCorrectionRow,
  AngularStatus,
  BearingSystem,
  DistanceUnit,
  LinearAdjustmentRow,
  LinearMisclosureResult,
  Quadrant,
  RelativePrecisionResult,
  RuleAdjustmentResult,
  SurveyValidationError,
  TraverseAdjustmentInput,
  TraverseAdjustmentResult,
  TraverseType,
} from './types.ts';

const ZERO_TOLERANCE = 1e-12;
const CLOSURE_TOLERANCE = 1e-6;

function resolveLegWcb(
  leg: TraverseAdjustmentInput['legs'][number],
  bearingSystem: BearingSystem,
  angleFormat: AngleFormat,
  legNum: number
): number {
  let angle: number;
  if (angleFormat === AngleFormat.DECIMAL) {
    angle = assertFiniteNumber(
      leg.bearingDecimal ?? NaN,
      `Leg ${legNum} Bearing`,
      `leg-${legNum - 1}-bearing`
    );
  } else {
    if (!leg.bearingDms) {
      throw new SurveyValidationError(
        `Leg ${legNum}: DMS bearing components are required.`,
        `leg-${legNum - 1}-bearing`
      );
    }
    angle = dmsToDecimal(
      leg.bearingDms.degrees,
      leg.bearingDms.minutes,
      leg.bearingDms.seconds,
      { allowNegative: false }
    );
  }

  if (bearingSystem === BearingSystem.WCB) {
    if (angle < 0 || angle > 360) {
      throw new SurveyValidationError(
        `Leg ${legNum}: Whole Circle Bearing must be between 0° and 360°.`,
        `leg-${legNum - 1}-bearing`
      );
    }
    return normalizeWcb(angle);
  }
  return qbToWcb(leg.quadrant ?? Quadrant.NE, angle);
}

/**
 * Wraps an angular difference into (-180°, +180°].
 */
function shortestSignedAngleDelta(computedDeg: number, referenceDeg: number): number {
  let diff = ((computedDeg - referenceDeg + 540) % 360) - 180;
  if (Math.abs(diff) < ZERO_TOLERANCE) diff = 0;
  return diff;
}

/**
 * 1. Calculate Angular Misclosure
 *
 * - Closed polygon: Theoretical Sum = (n - 2) × 180°, Misclosure = Observed Sum - Theoretical Sum.
 * - Link traverse: Propagates clockwise angles from known opening control bearing to known closing
 *   control bearing and computes signed closing angular error.
 */
export function calculateAngularMisclosure(params: {
  traverseType: TraverseType;
  observedAnglesDegrees: number[];
  convention: AngularConvention;
  openingControlBearingWcb?: number;
  closingControlBearingWcb?: number;
}): {
  observedSumDegrees: number;
  theoreticalSumDegrees: number;
  angularMisclosureDegrees: number;
} {
  const {
    traverseType,
    observedAnglesDegrees,
    convention,
    openingControlBearingWcb,
    closingControlBearingWcb,
  } = params;

  const n = observedAnglesDegrees.length;
  if (traverseType === TraverseType.CLOSED && n < 3) {
    throw new SurveyValidationError(
      'Closed polygon angular adjustment requires at least 3 interior angles.',
      'observedAngles'
    );
  }
  if (traverseType === TraverseType.LINK && n < 2) {
    throw new SurveyValidationError(
      'Link traverse angular adjustment requires at least 2 observed angles.',
      'observedAngles'
    );
  }

  for (let i = 0; i < n; i++) {
    const a = assertFiniteNumber(
      observedAnglesDegrees[i],
      `Observed Angle ${i + 1}`,
      `angle-${i}`
    );
    if (a <= 0 || a >= 360) {
      throw new SurveyValidationError(
        `Observed Angle ${i + 1} must be strictly between 0° and 360°.`,
        `angle-${i}`
      );
    }
  }

  const observedSumDegrees = observedAnglesDegrees.reduce((acc, v) => acc + v, 0);

  if (traverseType === TraverseType.CLOSED) {
    const theoreticalSumDegrees = (n - 2) * 180;
    const angularMisclosureDegrees = observedSumDegrees - theoreticalSumDegrees;
    return {
      observedSumDegrees,
      theoreticalSumDegrees,
      angularMisclosureDegrees,
    };
  }

  // LINK traverse angular misclosure using known opening and closing control bearings
  if (openingControlBearingWcb === undefined || !Number.isFinite(openingControlBearingWcb)) {
    throw new SurveyValidationError(
      'Link traverse angular adjustment requires a known Opening Control Bearing.',
      'openingControlBearingWcb'
    );
  }
  if (closingControlBearingWcb === undefined || !Number.isFinite(closingControlBearingWcb)) {
    throw new SurveyValidationError(
      'Link traverse angular adjustment requires a known Closing Control Bearing.',
      'closingControlBearingWcb'
    );
  }

  const openWcb = normalizeWcb(openingControlBearingWcb);
  const closeWcb = normalizeWcb(closingControlBearingWcb);

  let az = openWcb;
  for (let i = 0; i < n; i++) {
    az =
      convention === AngularConvention.CLOCKWISE_INTERIOR
        ? normalizeWcb(az + 180 - observedAnglesDegrees[i])
        : normalizeWcb(az + 180 + observedAnglesDegrees[i]);
  }

  const angularMisclosureDegrees = shortestSignedAngleDelta(az, closeWcb);
  const theoreticalSumDegrees =
    convention === AngularConvention.CLOCKWISE_INTERIOR
      ? observedSumDegrees + angularMisclosureDegrees
      : observedSumDegrees - angularMisclosureDegrees;

  return {
    observedSumDegrees,
    theoreticalSumDegrees,
    angularMisclosureDegrees,
  };
}

/**
 * 2. Calculate Angular Corrections (Equal or Weighted)
 *
 * - Equal weights (no weights supplied): C_i = -misclosure / n
 * - Weighted observations (all weights > 0 supplied): C_i = -misclosure * (1 / w_i) / Σ(1 / w_j)
 *   (Wait: when convention is CLOCKWISE_INTERIOR on a Link traverse where Az_next = Az + 180 - angle,
 *    increasing the angle decreases Az, so sign aligns with theoretical sum; handled cleanly below.)
 */
export function calculateAngularCorrections(params: {
  stations: string[];
  observedAnglesDegrees: number[];
  angularMisclosureDegrees: number;
  weights?: Array<number | null | undefined>;
}): {
  isWeighted: boolean;
  rows: AngularCorrectionRow[];
} {
  const { stations, observedAnglesDegrees, angularMisclosureDegrees, weights } = params;
  const n = observedAnglesDegrees.length;
  if (n === 0 || stations.length !== n) {
    throw new SurveyValidationError(
      'Station labels must match observed angle count.',
      'observedAngles'
    );
  }

  const providedFlags = (weights ?? []).map((w) => w !== null && w !== undefined);
  const anyWeightProvided = providedFlags.some(Boolean);
  const allWeightsProvided = providedFlags.length === n && providedFlags.every(Boolean);

  if (anyWeightProvided && !allWeightsProvided) {
    throw new SurveyValidationError(
      'Supply positive observation weights for all angles or leave all weights blank for equal weighting.',
      'weights'
    );
  }

  let isWeighted = false;
  let invWeights: number[] = [];
  if (allWeightsProvided && weights) {
    isWeighted = true;
    invWeights = weights.map((rawW, i) => {
      const w = assertFiniteNumber(rawW as number, `Angle ${i + 1} Weight`, `weight-${i}`);
      if (w <= 0) {
        throw new SurveyValidationError(
          `Angle ${i + 1} weight must be greater than zero.`,
          `weight-${i}`
        );
      }
      return 1 / w;
    });
  }

  const invWeightSum = invWeights.reduce((acc, v) => acc + v, 0);
  const rows: AngularCorrectionRow[] = observedAnglesDegrees.map((obsDeg, i) => {
    const corr = isWeighted
      ? -angularMisclosureDegrees * (invWeights[i] / invWeightSum)
      : -angularMisclosureDegrees / n;
    const corrected = obsDeg + corr;
    return {
      index: i,
      station: stations[i],
      observedAngleDegrees: obsDeg,
      observedAngleDms: decimalToDms(obsDeg, 2),
      weight: isWeighted && weights ? (weights[i] as number) : null,
      correctionDegrees: corr,
      correctedAngleDegrees: corrected,
      correctedAngleDms: decimalToDms(corrected, 2),
    };
  });

  return { isWeighted, rows };
}

/**
 * 3. Calculate Linear Misclosure
 */
export function calculateLinearMisclosure(params: {
  traverseType: TraverseType;
  startEasting: number;
  startNorthing: number;
  endControlEasting?: number;
  endControlNorthing?: number;
  legs: Array<{ distanceMetres: number; latitude: number; departure: number }>;
}): LinearMisclosureResult {
  const {
    traverseType,
    startEasting,
    startNorthing,
    endControlEasting,
    endControlNorthing,
    legs,
  } = params;

  const totalLengthMetres = legs.reduce((acc, l) => acc + l.distanceMetres, 0);
  const sumLatitude = legs.reduce((acc, l) => acc + l.latitude, 0);
  const sumDeparture = legs.reduce((acc, l) => acc + l.departure, 0);

  const unadjustedEndEasting = startEasting + sumDeparture;
  const unadjustedEndNorthing = startNorthing + sumLatitude;

  let expectedDeltaEast = 0;
  let expectedDeltaNorth = 0;

  if (traverseType === TraverseType.LINK) {
    if (
      endControlEasting === undefined ||
      endControlNorthing === undefined ||
      !Number.isFinite(endControlEasting) ||
      !Number.isFinite(endControlNorthing)
    ) {
      throw new SurveyValidationError(
        'Link traverse requires valid known ending control Easting and Northing.',
        'endControlEasting'
      );
    }
    expectedDeltaEast = endControlEasting - startEasting;
    expectedDeltaNorth = endControlNorthing - startNorthing;
  }

  const misclosureLatitude = sumLatitude - expectedDeltaNorth;
  const misclosureDeparture = sumDeparture - expectedDeltaEast;
  const linearMisclosure = Math.hypot(misclosureLatitude, misclosureDeparture);

  return {
    totalLengthMetres,
    sumLatitude,
    sumDeparture,
    expectedDeltaNorth,
    expectedDeltaEast,
    misclosureLatitude,
    misclosureDeparture,
    linearMisclosure,
    unadjustedEndEasting,
    unadjustedEndNorthing,
  };
}

/**
 * 4. Calculate Relative Precision (1 : N)
 */
export function calculateRelativePrecision(
  totalLengthMetres: number,
  linearMisclosure: number
): RelativePrecisionResult {
  assertFiniteNumber(totalLengthMetres, 'Total traverse length');
  assertFiniteNumber(linearMisclosure, 'Linear misclosure');

  if (linearMisclosure <= ZERO_TOLERANCE) {
    return {
      totalLengthMetres,
      linearMisclosure: 0,
      denominator: null,
      isZeroMisclosure: true,
      formatted: 'Exact (0.0000 m misclosure)',
    };
  }

  const denominator = totalLengthMetres / linearMisclosure;
  const roundedN = Math.round(denominator);
  return {
    totalLengthMetres,
    linearMisclosure,
    denominator,
    isZeroMisclosure: false,
    formatted: `1 : ${roundedN.toLocaleString('en-US')}`,
  };
}

/**
 * 5. Calculate Bowditch (Compass) Rule Adjustment
 */
export function calculateBowditchAdjustment(params: {
  startStation: string;
  startEasting: number;
  startNorthing: number;
  targetEndEasting: number;
  targetEndNorthing: number;
  misclosureLatitude: number;
  misclosureDeparture: number;
  totalLengthMetres: number;
  legs: Array<{
    legIndex: number;
    fromStation: string;
    toStation: string;
    distanceMetres: number;
    effectiveWcbDegrees: number;
    latitude: number;
    departure: number;
  }>;
}): RuleAdjustmentResult {
  const {
    startStation,
    startEasting,
    startNorthing,
    targetEndEasting,
    targetEndNorthing,
    misclosureLatitude,
    misclosureDeparture,
    totalLengthMetres,
    legs,
  } = params;

  if (totalLengthMetres <= ZERO_TOLERANCE) {
    return {
      method: AdjustmentMethod.BOWDITCH,
      applicable: false,
      limitationReason:
        'Bowditch Rule cannot be applied because total traverse perimeter P = 0 (division by zero).',
      rows: [],
      schedule: [],
      sumLatitudeCorrection: 0,
      sumDepartureCorrection: 0,
      sumAdjustedLatitude: 0,
      sumAdjustedDeparture: 0,
      finalAdjustedEasting: startEasting,
      finalAdjustedNorthing: startNorthing,
      residualClosureError: Math.hypot(
        startEasting - targetEndEasting,
        startNorthing - targetEndNorthing
      ),
      closureVerified: false,
    };
  }

  const rows: LinearAdjustmentRow[] = legs.map((leg) => {
    const ratio = leg.distanceMetres / totalLengthMetres;
    const latitudeCorrection = -misclosureLatitude * ratio;
    const departureCorrection = -misclosureDeparture * ratio;
    const adjustedLatitude = leg.latitude + latitudeCorrection;
    const adjustedDeparture = leg.departure + departureCorrection;
    return {
      legIndex: leg.legIndex,
      fromStation: leg.fromStation,
      toStation: leg.toStation,
      distanceMetres: leg.distanceMetres,
      effectiveWcbDegrees: leg.effectiveWcbDegrees,
      effectiveWcbDms: decimalToDms(leg.effectiveWcbDegrees, 2),
      effectiveQb: wcbToQb(leg.effectiveWcbDegrees),
      originalLatitude: leg.latitude,
      originalDeparture: leg.departure,
      latitudeCorrection,
      departureCorrection,
      adjustedLatitude,
      adjustedDeparture,
    };
  });

  return buildRuleResult(
    AdjustmentMethod.BOWDITCH,
    startStation,
    startEasting,
    startNorthing,
    targetEndEasting,
    targetEndNorthing,
    rows
  );
}

/**
 * 6. Calculate Transit Rule Adjustment
 */
export function calculateTransitAdjustment(params: {
  startStation: string;
  startEasting: number;
  startNorthing: number;
  targetEndEasting: number;
  targetEndNorthing: number;
  misclosureLatitude: number;
  misclosureDeparture: number;
  legs: Array<{
    legIndex: number;
    fromStation: string;
    toStation: string;
    distanceMetres: number;
    effectiveWcbDegrees: number;
    latitude: number;
    departure: number;
  }>;
}): RuleAdjustmentResult {
  const {
    startStation,
    startEasting,
    startNorthing,
    targetEndEasting,
    targetEndNorthing,
    misclosureLatitude,
    misclosureDeparture,
    legs,
  } = params;

  const sumAbsLat = legs.reduce((acc, l) => acc + Math.abs(l.latitude), 0);
  const sumAbsDep = legs.reduce((acc, l) => acc + Math.abs(l.departure), 0);

  const zeroLatDenomWithErr =
    sumAbsLat <= ZERO_TOLERANCE && Math.abs(misclosureLatitude) > ZERO_TOLERANCE;
  const zeroDepDenomWithErr =
    sumAbsDep <= ZERO_TOLERANCE && Math.abs(misclosureDeparture) > ZERO_TOLERANCE;
  const bothZeroDenom = sumAbsLat <= ZERO_TOLERANCE && sumAbsDep <= ZERO_TOLERANCE;

  if (zeroLatDenomWithErr || zeroDepDenomWithErr || bothZeroDenom) {
    const reasons: string[] = [];
    if (bothZeroDenom) {
      reasons.push('Σ|Latitude| = 0 and Σ|Departure| = 0 (all legs have zero displacement)');
    } else {
      if (zeroLatDenomWithErr) {
        reasons.push(
          'Σ|Latitude| = 0 while non-zero Latitude misclosure exists (all legs run East–West)'
        );
      }
      if (zeroDepDenomWithErr) {
        reasons.push(
          'Σ|Departure| = 0 while non-zero Departure misclosure exists (all legs run North–South)'
        );
      }
    }
    return {
      method: AdjustmentMethod.TRANSIT,
      applicable: false,
      limitationReason: `Transit Rule cannot be applied safely: ${reasons.join('; ')}. Use Bowditch Rule instead.`,
      rows: [],
      schedule: [],
      sumLatitudeCorrection: 0,
      sumDepartureCorrection: 0,
      sumAdjustedLatitude: 0,
      sumAdjustedDeparture: 0,
      finalAdjustedEasting: startEasting,
      finalAdjustedNorthing: startNorthing,
      residualClosureError: Math.hypot(
        startEasting - targetEndEasting,
        startNorthing - targetEndNorthing
      ),
      closureVerified: false,
    };
  }

  const rows: LinearAdjustmentRow[] = legs.map((leg) => {
    const latitudeCorrection =
      sumAbsLat <= ZERO_TOLERANCE
        ? 0
        : -misclosureLatitude * (Math.abs(leg.latitude) / sumAbsLat);
    const departureCorrection =
      sumAbsDep <= ZERO_TOLERANCE
        ? 0
        : -misclosureDeparture * (Math.abs(leg.departure) / sumAbsDep);
    const adjustedLatitude = leg.latitude + latitudeCorrection;
    const adjustedDeparture = leg.departure + departureCorrection;
    return {
      legIndex: leg.legIndex,
      fromStation: leg.fromStation,
      toStation: leg.toStation,
      distanceMetres: leg.distanceMetres,
      effectiveWcbDegrees: leg.effectiveWcbDegrees,
      effectiveWcbDms: decimalToDms(leg.effectiveWcbDegrees, 2),
      effectiveQb: wcbToQb(leg.effectiveWcbDegrees),
      originalLatitude: leg.latitude,
      originalDeparture: leg.departure,
      latitudeCorrection,
      departureCorrection,
      adjustedLatitude,
      adjustedDeparture,
    };
  });

  return buildRuleResult(
    AdjustmentMethod.TRANSIT,
    startStation,
    startEasting,
    startNorthing,
    targetEndEasting,
    targetEndNorthing,
    rows
  );
}

/**
 * 7. Calculate Adjusted Coordinates Sequentially
 */
export function calculateAdjustedCoordinates(params: {
  startStation: string;
  startEasting: number;
  startNorthing: number;
  rows: LinearAdjustmentRow[];
}): AdjustedCoordinateRow[] {
  const { startStation, startEasting, startNorthing, rows } = params;

  let currentE = startEasting;
  let currentN = startNorthing;

  const schedule: AdjustedCoordinateRow[] = [
    {
      station: startStation,
      distanceMetres: null,
      originalLatitude: null,
      originalDeparture: null,
      latitudeCorrection: null,
      departureCorrection: null,
      adjustedLatitude: null,
      adjustedDeparture: null,
      adjustedEasting: startEasting,
      adjustedNorthing: startNorthing,
      isStart: true,
    },
  ];

  for (const row of rows) {
    currentE += row.adjustedDeparture;
    currentN += row.adjustedLatitude;
    schedule.push({
      station: row.toStation,
      distanceMetres: row.distanceMetres,
      originalLatitude: row.originalLatitude,
      originalDeparture: row.originalDeparture,
      latitudeCorrection: row.latitudeCorrection,
      departureCorrection: row.departureCorrection,
      adjustedLatitude: row.adjustedLatitude,
      adjustedDeparture: row.adjustedDeparture,
      adjustedEasting: currentE,
      adjustedNorthing: currentN,
      isStart: false,
    });
  }

  return schedule;
}

function buildRuleResult(
  method: AdjustmentMethod,
  startStation: string,
  startEasting: number,
  startNorthing: number,
  targetEndEasting: number,
  targetEndNorthing: number,
  rows: LinearAdjustmentRow[]
): RuleAdjustmentResult {
  const schedule = calculateAdjustedCoordinates({
    startStation,
    startEasting,
    startNorthing,
    rows,
  });

  const finalRow = schedule[schedule.length - 1];
  const sumLatitudeCorrection = rows.reduce((acc, r) => acc + r.latitudeCorrection, 0);
  const sumDepartureCorrection = rows.reduce((acc, r) => acc + r.departureCorrection, 0);
  const sumAdjustedLatitude = rows.reduce((acc, r) => acc + r.adjustedLatitude, 0);
  const sumAdjustedDeparture = rows.reduce((acc, r) => acc + r.adjustedDeparture, 0);

  const residualClosureError = Math.hypot(
    finalRow.adjustedEasting - targetEndEasting,
    finalRow.adjustedNorthing - targetEndNorthing
  );

  return {
    method,
    applicable: true,
    limitationReason: null,
    rows,
    schedule,
    sumLatitudeCorrection,
    sumDepartureCorrection,
    sumAdjustedLatitude,
    sumAdjustedDeparture,
    finalAdjustedEasting: finalRow.adjustedEasting,
    finalAdjustedNorthing: finalRow.adjustedNorthing,
    residualClosureError,
    closureVerified: residualClosureError <= CLOSURE_TOLERANCE,
  };
}

/**
 * Full Module 5 Orchestrator: Validates traverse topology, optionally performs Stage 1
 * Angular Adjustment & bearing recomputation, computes Stage 2 Linear Misclosure &
 * Relative Precision, runs Bowditch & Transit Rule comparisons, and verifies closure.
 */
export function calculateTraverseAdjustment(
  input: TraverseAdjustmentInput
): TraverseAdjustmentResult {
  const projectName = input.projectName.trim();
  if (!projectName) {
    throw new SurveyValidationError('Project name is required.', 'projectName');
  }

  const startStation = input.startStation.trim();
  if (!startStation) {
    throw new SurveyValidationError('Starting control station name is required.', 'startStation');
  }

  const startEasting = assertFiniteNumber(
    input.startEasting,
    'Starting Easting',
    'startEasting'
  );
  const startNorthing = assertFiniteNumber(
    input.startNorthing,
    'Starting Northing',
    'startNorthing'
  );

  if (!input.legs || input.legs.length < 2) {
    throw new SurveyValidationError(
      'Traverse adjustment requires at least 2 connected traverse legs.',
      'legs'
    );
  }

  let targetEndStation = startStation;
  let targetEndEasting = startEasting;
  let targetEndNorthing = startNorthing;

  if (input.traverseType === TraverseType.LINK) {
    const endStn = (input.endControlStation ?? '').trim();
    if (!endStn) {
      throw new SurveyValidationError(
        'Link traverse requires an ending control station name.',
        'endControlStation'
      );
    }
    if (endStn.toLowerCase() === startStation.toLowerCase()) {
      throw new SurveyValidationError(
        'Link traverse ending control station must differ from the starting control station (otherwise use Closed Traverse).',
        'endControlStation'
      );
    }
    targetEndStation = endStn;
    targetEndEasting = assertFiniteNumber(
      input.endControlEasting ?? NaN,
      'Ending Control Easting',
      'endControlEasting'
    );
    targetEndNorthing = assertFiniteNumber(
      input.endControlNorthing ?? NaN,
      'Ending Control Northing',
      'endControlNorthing'
    );
  }

  // Validate connectivity, duplicate stations, distances, and bearings
  const visited = new Set<string>([startStation.toLowerCase()]);
  let currentStation = startStation;
  const warnings: string[] = [];

  const parsedLegs = input.legs.map((leg, i) => {
    const legNum = i + 1;
    const fromStation = leg.fromStation.trim();
    const toStation = leg.toStation.trim();

    if (!fromStation) {
      throw new SurveyValidationError(`Leg ${legNum}: From station is required.`, `leg-${i}-from`);
    }
    if (!toStation) {
      throw new SurveyValidationError(`Leg ${legNum}: To station is required.`, `leg-${i}-to`);
    }
    if (fromStation !== currentStation) {
      throw new SurveyValidationError(
        `Leg ${legNum}: From station "${fromStation}" must match sequential station "${currentStation}".`,
        `leg-${i}-from`
      );
    }
    if (fromStation.toLowerCase() === toStation.toLowerCase()) {
      throw new SurveyValidationError(
        `Leg ${legNum}: From and To stations cannot be identical ("${toStation}").`,
        `leg-${i}-to`
      );
    }

    const toKey = toStation.toLowerCase();
    const isFinalLeg = i === input.legs.length - 1;
    const closesToStart = isFinalLeg && toKey === startStation.toLowerCase();

    if (visited.has(toKey) && !closesToStart) {
      throw new SurveyValidationError(
        `Leg ${legNum}: Duplicate station identifier "${toStation}".`,
        `leg-${i}-to`
      );
    }

    const rawDist = assertFiniteNumber(
      leg.distance,
      `Leg ${legNum} (${fromStation} → ${toStation}) Distance`,
      `leg-${i}-distance`
    );
    if (rawDist < 0) {
      throw new SurveyValidationError(
        `Leg ${legNum} (${fromStation} → ${toStation}): Observed distance cannot be negative.`,
        `leg-${i}-distance`
      );
    }
    if (rawDist === 0) {
      warnings.push(
        `Leg ${legNum} (${fromStation} → ${toStation}) has zero observed distance.`
      );
    }

    const distanceMetres =
      input.distanceUnit === DistanceUnit.KILOMETRES ? rawDist * 1000 : rawDist;

    const initialWcbDegrees = resolveLegWcb(leg, input.bearingSystem, input.angleFormat, legNum);

    visited.add(toKey);
    currentStation = toStation;

    return {
      legIndex: i,
      fromStation,
      toStation,
      distanceMetres,
      initialWcbDegrees,
    };
  });

  // Strict closure validation — never treat an open traverse as closed!
  const finalToStation = parsedLegs[parsedLegs.length - 1].toStation;
  if (input.traverseType === TraverseType.CLOSED) {
    if (finalToStation.toLowerCase() !== startStation.toLowerCase()) {
      throw new SurveyValidationError(
        `Closed Traverse must terminate back at starting station "${startStation}" (currently ends at "${finalToStation}"). Select Link Traverse if closing onto a separate control station.`,
        'legs'
      );
    }
  } else {
    if (finalToStation.toLowerCase() !== targetEndStation.toLowerCase()) {
      throw new SurveyValidationError(
        `Link Traverse final leg must terminate at ending control station "${targetEndStation}" (currently ends at "${finalToStation}").`,
        'endControlStation'
      );
    }
  }

  // Stage 1: Optional Angular Adjustment
  let angularStage: AngularAdjustmentStageResult;
  let effectiveWcbs = parsedLegs.map((l) => l.initialWcbDegrees);

  if (!input.hasAngularObservations) {
    angularStage = {
      status: AngularStatus.NOT_PERFORMED,
      statusMessage:
        'Angular observations were not supplied; angular adjustment cannot be performed. Linear adjustment uses the entered leg bearings directly.',
      isWeighted: false,
      convention: null,
      observedSumDegrees: null,
      theoreticalSumDegrees: null,
      angularMisclosureDegrees: null,
      angularMisclosureDms: null,
      corrections: [],
      recomputedLegWcbDegrees: effectiveWcbs,
    };
  } else {
    const convention = input.angularConvention ?? AngularConvention.CLOCKWISE_INTERIOR;
    const expectedAngleCount =
      input.traverseType === TraverseType.CLOSED ? parsedLegs.length : parsedLegs.length + 1;
    const rawAngles = input.observedAngles ?? [];

    if (rawAngles.length !== expectedAngleCount) {
      throw new SurveyValidationError(
        input.traverseType === TraverseType.CLOSED
          ? `Closed polygon angular adjustment requires ${expectedAngleCount} interior angles (one per station).`
          : `Link traverse angular adjustment requires ${expectedAngleCount} observed angles (from Opening Control through Closing Control).`,
        'observedAngles'
      );
    }

    const angleValuesDeg = rawAngles.map((ang, i) => {
      if (input.angleFormat === AngleFormat.DECIMAL) {
        return assertFiniteNumber(
          ang.angleDecimal ?? NaN,
          `Observed Angle ${i + 1} (${ang.station || `Stn ${i + 1}`})`,
          `angle-${i}`
        );
      }
      if (!ang.angleDms) {
        throw new SurveyValidationError(
          `Observed Angle ${i + 1}: DMS degrees, minutes, and seconds are required.`,
          `angle-${i}`
        );
      }
      return dmsToDecimal(
        ang.angleDms.degrees,
        ang.angleDms.minutes,
        ang.angleDms.seconds,
        { allowNegative: false }
      );
    });

    const misclosureInfo = calculateAngularMisclosure({
      traverseType: input.traverseType,
      observedAnglesDegrees: angleValuesDeg,
      convention,
      openingControlBearingWcb: input.openingControlBearingWcb,
      closingControlBearingWcb: input.closingControlBearingWcb,
    });

    // Determine effective misclosure sign for correction when Link + CLOCKWISE_INTERIOR
    const effectiveMisclosureForCorrection =
      input.traverseType === TraverseType.LINK &&
      convention === AngularConvention.CLOCKWISE_INTERIOR
        ? -misclosureInfo.angularMisclosureDegrees
        : misclosureInfo.angularMisclosureDegrees;

    const { isWeighted, rows } = calculateAngularCorrections({
      stations: rawAngles.map((a, i) => a.station.trim() || `Angle ${i + 1}`),
      observedAnglesDegrees: angleValuesDeg,
      angularMisclosureDegrees: effectiveMisclosureForCorrection,
      weights: rawAngles.map((a) => a.weight),
    });

    // Normalize displayed correction sign for Link + CLOCKWISE_INTERIOR so corrected = obs + corr holds
    // Recompute traverse bearings from supplied starting bearing + corrected angles
    const recomputed: number[] = [];
    if (input.traverseType === TraverseType.CLOSED) {
      // Leg 0 uses supplied Leg 1 starting bearing; subsequent legs propagate via corrected angles at stations 1..n-1
      let az = parsedLegs[0].initialWcbDegrees;
      recomputed.push(az);
      for (let i = 1; i < parsedLegs.length; i++) {
        const corrAngle = rows[i].correctedAngleDegrees;
        az =
          convention === AngularConvention.CLOCKWISE_INTERIOR
            ? normalizeWcb(az + 180 - corrAngle)
            : normalizeWcb(az + 180 + corrAngle);
        recomputed.push(az);
      }
    } else {
      let az = normalizeWcb(input.openingControlBearingWcb as number);
      for (let i = 0; i < parsedLegs.length; i++) {
        const corrAngle = rows[i].correctedAngleDegrees;
        az =
          convention === AngularConvention.CLOCKWISE_INTERIOR
            ? normalizeWcb(az + 180 - corrAngle)
            : normalizeWcb(az + 180 + corrAngle);
        recomputed.push(az);
      }
    }

    effectiveWcbs = recomputed;
    angularStage = {
      status: AngularStatus.ADJUSTED,
      statusMessage: isWeighted
        ? 'Angular misclosure balanced using inverse-weight proportional corrections; leg bearings recomputed.'
        : 'Angular misclosure balanced equally across observed angles; leg bearings recomputed.',
      isWeighted,
      convention,
      observedSumDegrees: misclosureInfo.observedSumDegrees,
      theoreticalSumDegrees: misclosureInfo.theoreticalSumDegrees,
      angularMisclosureDegrees: misclosureInfo.angularMisclosureDegrees,
      angularMisclosureDms: decimalToDms(misclosureInfo.angularMisclosureDegrees, 2),
      corrections: rows,
      recomputedLegWcbDegrees: recomputed,
    };
  }

  // Compute unadjusted leg latitudes and departures using effective WCBs via validated calculateCoordinates
  let runningE = startEasting;
  let runningN = startNorthing;
  const computedLegs = parsedLegs.map((leg, idx) => {
    const wcb = effectiveWcbs[idx];
    const calc = calculateCoordinates({
      startStation: leg.fromStation,
      targetStation: leg.toStation,
      startEasting: runningE,
      startNorthing: runningN,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      bearingDecimal: wcb,
      distance: leg.distanceMetres,
    });
    runningE = calc.newEasting;
    runningN = calc.newNorthing;
    return {
      legIndex: leg.legIndex,
      fromStation: leg.fromStation,
      toStation: leg.toStation,
      distanceMetres: leg.distanceMetres,
      effectiveWcbDegrees: calc.wcbDegrees,
      latitude: calc.latitude,
      departure: calc.departure,
    };
  });

  // Stage 2: Linear Misclosure & Relative Precision
  const linearMisclosure = calculateLinearMisclosure({
    traverseType: input.traverseType,
    startEasting,
    startNorthing,
    endControlEasting: targetEndEasting,
    endControlNorthing: targetEndNorthing,
    legs: computedLegs,
  });

  const relativePrecision = calculateRelativePrecision(
    linearMisclosure.totalLengthMetres,
    linearMisclosure.linearMisclosure
  );

  // Stage 3: Bowditch & Transit Adjustments
  const bowditch = calculateBowditchAdjustment({
    startStation,
    startEasting,
    startNorthing,
    targetEndEasting,
    targetEndNorthing,
    misclosureLatitude: linearMisclosure.misclosureLatitude,
    misclosureDeparture: linearMisclosure.misclosureDeparture,
    totalLengthMetres: linearMisclosure.totalLengthMetres,
    legs: computedLegs,
  });

  const transit = calculateTransitAdjustment({
    startStation,
    startEasting,
    startNorthing,
    targetEndEasting,
    targetEndNorthing,
    misclosureLatitude: linearMisclosure.misclosureLatitude,
    misclosureDeparture: linearMisclosure.misclosureDeparture,
    legs: computedLegs,
  });

  const activeAdjustment =
    input.adjustmentMethod === AdjustmentMethod.BOWDITCH ? bowditch : transit;

  let adjustmentStatus: string;
  if (!activeAdjustment.applicable) {
    adjustmentStatus = `Selected ${input.adjustmentMethod} rule cannot be applied: ${activeAdjustment.limitationReason}`;
    warnings.push(adjustmentStatus);
  } else if (relativePrecision.isZeroMisclosure) {
    adjustmentStatus = 'Zero linear misclosure — traverse closes exactly with no coordinate correction needed.';
  } else if (activeAdjustment.closureVerified) {
    adjustmentStatus = `${
      input.adjustmentMethod === AdjustmentMethod.BOWDITCH ? 'Bowditch (Compass)' : 'Transit'
    } adjustment completed; closure verified within numerical tolerance.`;
  } else {
    adjustmentStatus = 'Adjustment completed with residual closure above tolerance.';
  }

  return {
    projectName,
    traverseType: input.traverseType,
    startStation,
    startEasting,
    startNorthing,
    targetEndStation,
    targetEndEasting,
    targetEndNorthing,
    bearingSystem: input.bearingSystem,
    angleFormat: input.angleFormat,
    distanceUnit: input.distanceUnit,
    selectedMethod: input.adjustmentMethod,
    angularStage,
    linearMisclosure,
    relativePrecision,
    bowditch,
    transit,
    activeAdjustment,
    adjustmentStatus,
    warnings,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportAdjustmentScheduleToCsv(result: TraverseAdjustmentResult): string {
  const active = result.activeAdjustment;
  if (!active.applicable) {
    return 'Status,Message\nNot Applicable,' + escapeCsvCell(active.limitationReason ?? '');
  }
  const header =
    'Station,Distance (m),Original Latitude (m),Original Departure (m),Latitude Correction (m),Departure Correction (m),Adjusted Latitude (m),Adjusted Departure (m),Adjusted Easting (m),Adjusted Northing (m)';
  const rows = active.schedule.map((row) =>
    [
      escapeCsvCell(row.station),
      row.distanceMetres === null ? '' : formatFixedClean(row.distanceMetres, 4),
      row.originalLatitude === null ? '' : formatFixedClean(row.originalLatitude, 4),
      row.originalDeparture === null ? '' : formatFixedClean(row.originalDeparture, 4),
      row.latitudeCorrection === null ? '' : formatFixedClean(row.latitudeCorrection, 4),
      row.departureCorrection === null ? '' : formatFixedClean(row.departureCorrection, 4),
      row.adjustedLatitude === null ? '' : formatFixedClean(row.adjustedLatitude, 4),
      row.adjustedDeparture === null ? '' : formatFixedClean(row.adjustedDeparture, 4),
      formatFixedClean(row.adjustedEasting, 4),
      formatFixedClean(row.adjustedNorthing, 4),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}
