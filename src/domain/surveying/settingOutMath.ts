import {
  assertFiniteNumber,
  decimalToDms,
  degToRad,
  dmsToDecimal,
  formatDms,
  formatQbDecimal,
  formatQbDms,
  normalizeWcb,
  validateAndNormalizeWcbInput,
  wcbToQb,
} from './angleMath.ts';
import { calculateCoordinates } from './coordinateMath.ts';
import { calculateDistanceAndBearing } from './distanceMath.ts';
import { formatFixedClean, formatSignedFixed } from './inputParsers.ts';
import {
  AngleFormat,
  BearingSystem,
  DmsValue,
  Quadrant,
  QuadrantalBearing,
  SurveyValidationError,
} from './types.ts';

export const SETTING_OUT_MAX_COORDINATE_MAGNITUDE = 1e12;
export const SETTING_OUT_MAX_DISTANCE = 1e12;
const ANGLE_ZERO_TOLERANCE = 1e-11;
const DELTA_ZERO_TOLERANCE = 1e-12;

export enum SettingOutMode {
  COORDINATE_INVERSE = 'COORDINATE_INVERSE',
  POLAR_FORWARD = 'POLAR_FORWARD',
}

export enum SettingOutOrientationMode {
  NONE = 'NONE',
  KNOWN_BEARING = 'KNOWN_BEARING',
  BACKSIGHT_POINT = 'BACKSIGHT_POINT',
}

export enum SettingOutCardinalDirection {
  NORTH = 'NORTH',
  NORTHEAST = 'NORTHEAST',
  EAST = 'EAST',
  SOUTHEAST = 'SOUTHEAST',
  SOUTH = 'SOUTH',
  SOUTHWEST = 'SOUTHWEST',
  WEST = 'WEST',
  NORTHWEST = 'NORTHWEST',
  COINCIDENT = 'COINCIDENT',
}

export enum SettingOutTurnDirection {
  ZERO = 'ZERO',
  CLOCKWISE = 'CLOCKWISE',
  COUNTERCLOCKWISE = 'COUNTERCLOCKWISE',
  STRAIGHT_BACK = 'STRAIGHT_BACK',
}

export interface SettingOutDmsInput {
  degrees: number;
  minutes: number;
  seconds: number;
}

export interface SettingOutStation {
  stationId?: string;
  easting: number;
  northing: number;
  description?: string | null;
}

export interface SettingOutTarget {
  pointId?: string;
  easting: number;
  northing: number;
  description?: string | null;
}

export interface SettingOutOrientationInput {
  mode: SettingOutOrientationMode;
  angleFormat?: AngleFormat;
  bearingSystem?: BearingSystem;
  bearingDecimal?: number;
  bearingDms?: SettingOutDmsInput;
  backsightPointId?: string;
  backsightEasting?: number;
  backsightNorthing?: number;
  backsightDescription?: string | null;
}

export interface SettingOutCoordinateInput {
  station: SettingOutStation;
  target: SettingOutTarget;
  orientation?: SettingOutOrientationInput | null;
  rejectCoincidentTarget?: boolean;
}

export interface SettingOutPolarInput {
  station: SettingOutStation;
  targetPointId?: string;
  targetDescription?: string | null;
  angleFormat?: AngleFormat;
  bearingSystem?: BearingSystem;
  bearingDecimal?: number;
  bearingDms?: SettingOutDmsInput;
  horizontalDistance: number;
  orientation?: SettingOutOrientationInput | null;
}

export interface SettingOutWarning {
  code:
    | 'COINCIDENT_STATION_AND_TARGET'
    | 'ZERO_DISTANCE_STAKEOUT'
    | 'OPPOSITE_TURN_180_AMBIGUITY'
    | 'ALIGNED_ZERO_TURN';
  message: string;
}

export interface AngularTurnResult {
  orientationMode: SettingOutOrientationMode;
  referenceLabel: string;
  backsightPoint: SettingOutTarget | null;
  backsightDistance: number | null;
  orientationBearingDegrees: number;
  orientationBearingRadians: number;
  orientationBearingDms: DmsValue;
  orientationQb: QuadrantalBearing;
  targetBearingDegrees: number;
  clockwiseTurnDegrees: number;
  clockwiseTurnDms: DmsValue;
  counterclockwiseTurnDegrees: number;
  counterclockwiseTurnDms: DmsValue;
  shortestTurnDegrees: number;
  shortestTurnDms: DmsValue;
  shortestTurnDirection: SettingOutTurnDirection;
  isAlignedZero: boolean;
  isOpposite180: boolean;
  alongOrientationMetres: number | null;
  perpendicularOffsetMetres: number | null;
}

export interface StakeoutDirection {
  classification: SettingOutCardinalDirection;
  quadrant: Quadrant | null;
  quadrantLabel: string;
  cardinalAxis: 'N' | 'E' | 'S' | 'W' | null;
  isCardinalAxis: boolean;
  northSouthSign: -1 | 0 | 1;
  eastWestSign: -1 | 0 | 1;
  northSouthMove: string;
  eastWestMove: string;
}

export interface SettingOutGuidance {
  directionSummary: string;
  distanceInstruction: string;
  northSouthInstruction: string;
  eastWestInstruction: string;
  turnInstruction: string | null;
  inOutInstruction: string | null;
  disclaimer: string;
}

export interface SettingOutResult {
  mode: SettingOutMode;
  station: {
    stationId: string;
    easting: number;
    northing: number;
    description: string | null;
  };
  target: {
    pointId: string;
    easting: number;
    northing: number;
    description: string | null;
  };
  deltaE: number;
  deltaN: number;
  horizontalDistance: number;
  isZeroDistance: boolean;
  isTargetBearingDefined: boolean;
  isCoincidentZeroDistance: boolean;
  targetBearingDegrees: number | null;
  targetBearingRadians: number | null;
  targetBearingDms: DmsValue | null;
  targetQb: QuadrantalBearing | null;
  direction: StakeoutDirection;
  isOrientationSupplied: boolean;
  orientationMode: SettingOutOrientationMode;
  orientationBearingDegrees: number | null;
  orientationBearingRadians: number | null;
  orientationBearingDms: DmsValue | null;
  orientationQb: QuadrantalBearing | null;
  backsightPoint: SettingOutTarget | null;
  backsightDistance: number | null;
  turn: AngularTurnResult | null;
  guidance: SettingOutGuidance;
  warnings: SettingOutWarning[];
}

export interface SettingOutFormatOptions {
  coordinatePrecision?: number;
  distancePrecision?: number;
  bearingDecimalPrecision?: number;
  dmsSecondsPrecision?: number;
  qbDecimalPrecision?: number;
}

export interface SettingOutFormatted {
  stationCoords: string;
  targetCoords: string;
  deltaE: string;
  deltaN: string;
  horizontalDistance: string;
  targetBearingDecimal: string | null;
  targetBearingDms: string | null;
  targetQbDms: string | null;
  targetQbDecimal: string | null;
  orientationBearingDecimal: string | null;
  orientationBearingDms: string | null;
  clockwiseTurnDecimal: string | null;
  clockwiseTurnDms: string | null;
  counterclockwiseTurnDecimal: string | null;
  counterclockwiseTurnDms: string | null;
  shortestTurnDecimal: string | null;
  shortestTurnDms: string | null;
}

const MATHEMATICAL_GUIDANCE_DISCLAIMER =
  'Mathematical setting-out guidance derived from entered coordinates/polar parameters; verify instrument setup, backsight check, and field tolerances on site before physically marking the point.';

function cleanNegativeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function assertBoundedCoordinate(value: number, label: string, field: string): number {
  const num = assertFiniteNumber(value, label, field);
  if (Math.abs(num) > SETTING_OUT_MAX_COORDINATE_MAGNITUDE) {
    throw new SurveyValidationError(
      `${label} exceeds the safe computational coordinate limit (±${SETTING_OUT_MAX_COORDINATE_MAGNITUDE} m).`,
      field
    );
  }
  return cleanNegativeZero(num);
}

function assertFiniteResult(value: number, label: string, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new SurveyValidationError(
      `${label} overflowed or produced a non-finite value.`,
      field
    );
  }
  return cleanNegativeZero(value);
}

function normalizeStation(station: SettingOutStation): {
  stationId: string;
  easting: number;
  northing: number;
  description: string | null;
} {
  if (!station || typeof station !== 'object') {
    throw new SurveyValidationError('Occupied station data is required.', 'station');
  }
  const stationId = (station.stationId ?? '').trim() || 'STN-1';
  const easting = assertBoundedCoordinate(station.easting, 'Station Easting', 'station.easting');
  const northing = assertBoundedCoordinate(station.northing, 'Station Northing', 'station.northing');
  const desc = station.description?.trim() ? station.description.trim() : null;
  return { stationId, easting, northing, description: desc };
}

function resolveWcbInput(params: {
  angleFormat?: AngleFormat;
  bearingSystem?: BearingSystem;
  bearingDecimal?: number;
  bearingDms?: SettingOutDmsInput;
  labelPrefix: string;
  fieldPrefix: string;
}): number {
  if (
    params.bearingSystem !== undefined &&
    params.bearingSystem !== BearingSystem.WCB
  ) {
    throw new SurveyValidationError(
      `${params.labelPrefix} must use Whole-Circle Bearing (WCB) clockwise from North; Quadrantal Bearing or other azimuth conventions are not supported here.`,
      `${params.fieldPrefix}.bearingSystem`
    );
  }

  const format = params.angleFormat ?? AngleFormat.DECIMAL;
  if (format !== AngleFormat.DECIMAL && format !== AngleFormat.DMS) {
    throw new SurveyValidationError(
      `Unsupported bearing angle format for ${params.labelPrefix}: "${String(format)}".`,
      `${params.fieldPrefix}.angleFormat`
    );
  }

  let decimalDegrees: number;
  if (format === AngleFormat.DECIMAL) {
    if (params.bearingDecimal === undefined || params.bearingDecimal === null) {
      throw new SurveyValidationError(
        `${params.labelPrefix} (decimal degrees) is required.`,
        `${params.fieldPrefix}.bearingDecimal`
      );
    }
    decimalDegrees = assertFiniteNumber(
      params.bearingDecimal,
      params.labelPrefix,
      `${params.fieldPrefix}.bearingDecimal`
    );
  } else {
    const dms = params.bearingDms;
    if (!dms || typeof dms !== 'object') {
      throw new SurveyValidationError(
        `${params.labelPrefix} DMS fields are required.`,
        `${params.fieldPrefix}.bearingDms`
      );
    }
    decimalDegrees = dmsToDecimal(dms.degrees, dms.minutes, dms.seconds, {
      allowNegative: false,
    });
  }

  return cleanNegativeZero(validateAndNormalizeWcbInput(decimalDegrees));
}

export function classifyStakeoutDirection(
  wcbDegrees: number | null,
  deltaE: number,
  deltaN: number,
  distance: number
): StakeoutDirection {
  if (wcbDegrees === null) {
    return {
      classification: SettingOutCardinalDirection.COINCIDENT,
      quadrant: null,
      quadrantLabel: 'Coincident (Zero Distance)',
      cardinalAxis: null,
      isCardinalAxis: false,
      northSouthSign: 0,
      eastWestSign: 0,
      northSouthMove: 'No North/South movement (station and target coincide)',
      eastWestMove: 'No East/West movement (station and target coincide)',
    };
  }

  const wcb = normalizeWcb(wcbDegrees);
  const absDeltaN = Math.abs(deltaN);
  const absDeltaE = Math.abs(deltaE);
  const scaleTol = DELTA_ZERO_TOLERANCE * Math.max(1, distance);

  const nsText =
    distance === 0 || Math.abs(wcb - 90) <= ANGLE_ZERO_TOLERANCE || Math.abs(wcb - 270) <= ANGLE_ZERO_TOLERANCE || absDeltaN <= scaleTol
      ? 'No North/South movement (0 m)'
      : deltaN > 0
      ? `Move ${formatFixedClean(absDeltaN, 4)} m North`
      : `Move ${formatFixedClean(absDeltaN, 4)} m South`;

  const ewText =
    distance === 0 || wcb <= ANGLE_ZERO_TOLERANCE || Math.abs(wcb - 180) <= ANGLE_ZERO_TOLERANCE || absDeltaE <= scaleTol
      ? 'No East/West movement (0 m)'
      : deltaE > 0
      ? `Move ${formatFixedClean(absDeltaE, 4)} m East`
      : `Move ${formatFixedClean(absDeltaE, 4)} m West`;

  if (wcb <= ANGLE_ZERO_TOLERANCE || Math.abs(wcb - 360) <= ANGLE_ZERO_TOLERANCE) {
    return {
      classification: SettingOutCardinalDirection.NORTH,
      quadrant: Quadrant.NE,
      quadrantLabel: 'Due North (0° Cardinal)',
      cardinalAxis: 'N',
      isCardinalAxis: true,
      northSouthSign: distance === 0 ? 0 : 1,
      eastWestSign: 0,
      northSouthMove: nsText,
      eastWestMove: ewText,
    };
  }
  if (Math.abs(wcb - 90) <= ANGLE_ZERO_TOLERANCE) {
    return {
      classification: SettingOutCardinalDirection.EAST,
      quadrant: Quadrant.NE,
      quadrantLabel: 'Due East (90° Cardinal)',
      cardinalAxis: 'E',
      isCardinalAxis: true,
      northSouthSign: 0,
      eastWestSign: distance === 0 ? 0 : 1,
      northSouthMove: nsText,
      eastWestMove: ewText,
    };
  }
  if (Math.abs(wcb - 180) <= ANGLE_ZERO_TOLERANCE) {
    return {
      classification: SettingOutCardinalDirection.SOUTH,
      quadrant: Quadrant.SE,
      quadrantLabel: 'Due South (180° Cardinal)',
      cardinalAxis: 'S',
      isCardinalAxis: true,
      northSouthSign: distance === 0 ? 0 : -1,
      eastWestSign: 0,
      northSouthMove: nsText,
      eastWestMove: ewText,
    };
  }
  if (Math.abs(wcb - 270) <= ANGLE_ZERO_TOLERANCE) {
    return {
      classification: SettingOutCardinalDirection.WEST,
      quadrant: Quadrant.NW,
      quadrantLabel: 'Due West (270° Cardinal)',
      cardinalAxis: 'W',
      isCardinalAxis: true,
      northSouthSign: 0,
      eastWestSign: distance === 0 ? 0 : -1,
      northSouthMove: nsText,
      eastWestMove: ewText,
    };
  }

  if (wcb < 90) {
    return {
      classification: SettingOutCardinalDirection.NORTHEAST,
      quadrant: Quadrant.NE,
      quadrantLabel: 'North-East (NE Quadrant)',
      cardinalAxis: null,
      isCardinalAxis: false,
      northSouthSign: distance === 0 ? 0 : 1,
      eastWestSign: distance === 0 ? 0 : 1,
      northSouthMove: nsText,
      eastWestMove: ewText,
    };
  }
  if (wcb < 180) {
    return {
      classification: SettingOutCardinalDirection.SOUTHEAST,
      quadrant: Quadrant.SE,
      quadrantLabel: 'South-East (SE Quadrant)',
      cardinalAxis: null,
      isCardinalAxis: false,
      northSouthSign: distance === 0 ? 0 : -1,
      eastWestSign: distance === 0 ? 0 : 1,
      northSouthMove: nsText,
      eastWestMove: ewText,
    };
  }
  if (wcb < 270) {
    return {
      classification: SettingOutCardinalDirection.SOUTHWEST,
      quadrant: Quadrant.SW,
      quadrantLabel: 'South-West (SW Quadrant)',
      cardinalAxis: null,
      isCardinalAxis: false,
      northSouthSign: distance === 0 ? 0 : -1,
      eastWestSign: distance === 0 ? 0 : -1,
      northSouthMove: nsText,
      eastWestMove: ewText,
    };
  }
  return {
    classification: SettingOutCardinalDirection.NORTHWEST,
    quadrant: Quadrant.NW,
    quadrantLabel: 'North-West (NW Quadrant)',
    cardinalAxis: null,
    isCardinalAxis: false,
    northSouthSign: distance === 0 ? 0 : 1,
    eastWestSign: distance === 0 ? 0 : -1,
    northSouthMove: nsText,
    eastWestMove: ewText,
  };
}

export function calculateAngularTurn(
  orientationBearingWcb: number,
  targetBearingWcb: number,
  options?: {
    horizontalDistance?: number | null;
    orientationMode?: SettingOutOrientationMode;
    referenceLabel?: string;
    backsightPoint?: SettingOutTarget | null;
    backsightDistance?: number | null;
  }
): AngularTurnResult {
  const orientationDeg = cleanNegativeZero(validateAndNormalizeWcbInput(orientationBearingWcb));
  const targetDeg = cleanNegativeZero(validateAndNormalizeWcbInput(targetBearingWcb));

  let clockwiseTurn = normalizeWcb(targetDeg - orientationDeg);
  let counterclockwiseTurn = normalizeWcb(orientationDeg - targetDeg);

  let shortestTurnDegrees: number;
  let shortestTurnDirection: SettingOutTurnDirection;
  let isAlignedZero = false;
  let isOpposite180 = false;

  if (
    clockwiseTurn <= ANGLE_ZERO_TOLERANCE ||
    counterclockwiseTurn <= ANGLE_ZERO_TOLERANCE
  ) {
    clockwiseTurn = 0;
    counterclockwiseTurn = 0;
    shortestTurnDegrees = 0;
    shortestTurnDirection = SettingOutTurnDirection.ZERO;
    isAlignedZero = true;
  } else if (Math.abs(clockwiseTurn - 180) <= ANGLE_ZERO_TOLERANCE) {
    clockwiseTurn = 180;
    counterclockwiseTurn = 180;
    shortestTurnDegrees = 180;
    shortestTurnDirection = SettingOutTurnDirection.STRAIGHT_BACK;
    isOpposite180 = true;
  } else if (clockwiseTurn < counterclockwiseTurn) {
    shortestTurnDegrees = clockwiseTurn;
    shortestTurnDirection = SettingOutTurnDirection.CLOCKWISE;
  } else {
    shortestTurnDegrees = counterclockwiseTurn;
    shortestTurnDirection = SettingOutTurnDirection.COUNTERCLOCKWISE;
  }

  let alongOrientationMetres: number | null = null;
  let perpendicularOffsetMetres: number | null = null;
  const dist = options?.horizontalDistance;
  if (dist !== undefined && dist !== null) {
    const validDist = assertFiniteNumber(dist, 'Horizontal distance', 'horizontalDistance');
    if (validDist < 0) {
      throw new SurveyValidationError('Horizontal distance cannot be negative.', 'horizontalDistance');
    }
    const turnRad = degToRad(clockwiseTurn);
    alongOrientationMetres = assertFiniteResult(
      isAlignedZero
        ? validDist
        : isOpposite180
        ? -validDist
        : Math.abs(clockwiseTurn - 90) <= ANGLE_ZERO_TOLERANCE ||
          Math.abs(clockwiseTurn - 270) <= ANGLE_ZERO_TOLERANCE
        ? 0
        : validDist * Math.cos(turnRad),
      'Along-orientation component',
      'alongOrientationMetres'
    );
    perpendicularOffsetMetres = assertFiniteResult(
      isAlignedZero || isOpposite180
        ? 0
        : Math.abs(clockwiseTurn - 90) <= ANGLE_ZERO_TOLERANCE
        ? validDist
        : Math.abs(clockwiseTurn - 270) <= ANGLE_ZERO_TOLERANCE
        ? -validDist
        : validDist * Math.sin(turnRad),
      'Perpendicular offset component',
      'perpendicularOffsetMetres'
    );
  }

  return {
    orientationMode: options?.orientationMode ?? SettingOutOrientationMode.KNOWN_BEARING,
    referenceLabel: (options?.referenceLabel ?? '').trim() || 'Reference Orientation',
    backsightPoint: options?.backsightPoint ?? null,
    backsightDistance: options?.backsightDistance ?? null,
    orientationBearingDegrees: orientationDeg,
    orientationBearingRadians: degToRad(orientationDeg),
    orientationBearingDms: decimalToDms(orientationDeg, 2),
    orientationQb: wcbToQb(orientationDeg),
    targetBearingDegrees: targetDeg,
    clockwiseTurnDegrees: clockwiseTurn,
    clockwiseTurnDms: decimalToDms(clockwiseTurn, 2),
    counterclockwiseTurnDegrees: counterclockwiseTurn,
    counterclockwiseTurnDms: decimalToDms(counterclockwiseTurn, 2),
    shortestTurnDegrees,
    shortestTurnDms: decimalToDms(shortestTurnDegrees, 2),
    shortestTurnDirection,
    isAlignedZero,
    isOpposite180,
    alongOrientationMetres,
    perpendicularOffsetMetres,
  };
}

export function resolveSettingOutOrientation(
  station: SettingOutStation,
  orientation: SettingOutOrientationInput | null | undefined
): {
  mode: SettingOutOrientationMode;
  referenceLabel: string;
  orientationBearingDegrees: number;
  orientationBearingRadians: number;
  orientationBearingDms: DmsValue;
  orientationQb: QuadrantalBearing;
  backsightPoint: SettingOutTarget | null;
  backsightDistance: number | null;
} | null {
  if (!orientation || orientation.mode === SettingOutOrientationMode.NONE) {
    return null;
  }

  const stn = normalizeStation(station);

  if (orientation.mode === SettingOutOrientationMode.KNOWN_BEARING) {
    const wcb = resolveWcbInput({
      angleFormat: orientation.angleFormat,
      bearingSystem: orientation.bearingSystem,
      bearingDecimal: orientation.bearingDecimal,
      bearingDms: orientation.bearingDms,
      labelPrefix: 'Orientation bearing',
      fieldPrefix: 'orientation',
    });
    return {
      mode: SettingOutOrientationMode.KNOWN_BEARING,
      referenceLabel: 'Known Reference Bearing',
      orientationBearingDegrees: wcb,
      orientationBearingRadians: degToRad(wcb),
      orientationBearingDms: decimalToDms(wcb, 2),
      orientationQb: wcbToQb(wcb),
      backsightPoint: null,
      backsightDistance: null,
    };
  }

  if (orientation.mode === SettingOutOrientationMode.BACKSIGHT_POINT) {
    if (
      orientation.backsightEasting === undefined ||
      orientation.backsightNorthing === undefined
    ) {
      throw new SurveyValidationError(
        'Backsight point Easting and Northing are required for backsight point orientation.',
        'orientation.backsight'
      );
    }
    const bsE = assertBoundedCoordinate(
      orientation.backsightEasting,
      'Backsight Easting',
      'orientation.backsightEasting'
    );
    const bsN = assertBoundedCoordinate(
      orientation.backsightNorthing,
      'Backsight Northing',
      'orientation.backsightNorthing'
    );
    const bsId = (orientation.backsightPointId ?? '').trim() || 'BS-1';
    const bsDesc = orientation.backsightDescription?.trim()
      ? orientation.backsightDescription.trim()
      : null;

    if (bsE === stn.easting && bsN === stn.northing) {
      throw new SurveyValidationError(
        `Backsight point "${bsId}" has identical coordinates to occupied station "${stn.stationId}". Orientation bearing is undefined when distance is zero.`,
        'orientation.coincidentBacksight'
      );
    }

    const inverse = calculateDistanceAndBearing({
      pointAName: stn.stationId,
      pointBName: bsId,
      eastingA: stn.easting,
      northingA: stn.northing,
      eastingB: bsE,
      northingB: bsN,
    });

    return {
      mode: SettingOutOrientationMode.BACKSIGHT_POINT,
      referenceLabel: bsId,
      orientationBearingDegrees: inverse.wcbDegrees,
      orientationBearingRadians: inverse.wcbRadians,
      orientationBearingDms: inverse.wcbDms,
      orientationQb: inverse.qb,
      backsightPoint: {
        pointId: bsId,
        easting: bsE,
        northing: bsN,
        description: bsDesc,
      },
      backsightDistance: inverse.distance,
    };
  }

  throw new SurveyValidationError(
    `Unsupported setting-out orientation mode: "${String(orientation.mode)}".`,
    'orientation.mode'
  );
}

function buildFieldGuidance(params: {
  stationId: string;
  targetId: string;
  deltaE: number;
  deltaN: number;
  distance: number;
  wcbDegrees: number | null;
  wcbDms: DmsValue | null;
  direction: StakeoutDirection;
  turn: AngularTurnResult | null;
}): SettingOutGuidance {
  const { stationId, targetId, distance, wcbDegrees, wcbDms, direction, turn } = params;

  if (wcbDegrees === null || wcbDms === null) {
    return {
      directionSummary: `${targetId} is coincident with occupied station ${stationId} (horizontal distance = 0 m; bearing is undefined).`,
      distanceInstruction: `Horizontal distance is ${formatFixedClean(0, 4)} m.`,
      northSouthInstruction: direction.northSouthMove,
      eastWestInstruction: direction.eastWestMove,
      turnInstruction: null,
      inOutInstruction: null,
      disclaimer: MATHEMATICAL_GUIDANCE_DISCLAIMER,
    };
  }

  const distFmt = `${formatFixedClean(distance, 4)} m`;
  const wcbFmt = `${formatFixedClean(wcbDegrees, 4)}° (${formatDms(wcbDms)})`;

  const directionSummary =
    distance === 0
      ? `Zero horizontal distance along entered WCB ${wcbFmt} (${direction.quadrantLabel}); computed point coincides with ${stationId}.`
      : `${direction.quadrantLabel} · WCB ${wcbFmt} from ${stationId} to ${targetId}.`;

  const distanceInstruction = `Measure ${distFmt} horizontally from ${stationId} toward ${targetId}.`;

  let turnInstruction: string | null = null;
  let inOutInstruction: string | null = null;

  if (turn) {
    const refText = `${turn.referenceLabel} (${formatFixedClean(turn.orientationBearingDegrees, 4)}°)`;
    if (turn.isAlignedZero) {
      turnInstruction = `Target lies directly along ${refText} — turn 0° 00' 00.00" (0.0000°).`;
    } else if (turn.isOpposite180) {
      turnInstruction = `From ${refText}, turn 180° 00' 00.00" (clockwise or counterclockwise — directly opposite).`;
    } else if (turn.shortestTurnDirection === SettingOutTurnDirection.CLOCKWISE) {
      turnInstruction = `From ${refText}, turn Right (Clockwise) ${formatFixedClean(
        turn.shortestTurnDegrees,
        4
      )}° (${formatDms(turn.shortestTurnDms)}). Full CCW angle: ${formatFixedClean(
        turn.counterclockwiseTurnDegrees,
        4
      )}°.`;
    } else {
      turnInstruction = `From ${refText}, turn Left (Counterclockwise) ${formatFixedClean(
        turn.shortestTurnDegrees,
        4
      )}° (${formatDms(turn.shortestTurnDms)}). Full CW angle: ${formatFixedClean(
        turn.clockwiseTurnDegrees,
        4
      )}°.`;
    }

    if (turn.alongOrientationMetres !== null && turn.perpendicularOffsetMetres !== null) {
      const along = turn.alongOrientationMetres;
      const perp = turn.perpendicularOffsetMetres;
      const alongTol = DELTA_ZERO_TOLERANCE * Math.max(1, distance);
      const alongPhrase =
        Math.abs(along) <= alongTol
          ? '0.0000 m along reference axis (perpendicular)'
          : along > 0
          ? `Out ${formatFixedClean(along, 4)} m forward along orientation line`
          : `Back ${formatFixedClean(Math.abs(along), 4)} m opposite orientation line`;
      const perpPhrase =
        Math.abs(perp) <= alongTol
          ? '0.0000 m lateral offset (on line)'
          : perp > 0
          ? `${formatFixedClean(perp, 4)} m Right of orientation line`
          : `${formatFixedClean(Math.abs(perp), 4)} m Left of orientation line`;
      inOutInstruction = `${alongPhrase}; ${perpPhrase}.`;
    }
  }

  return {
    directionSummary,
    distanceInstruction,
    northSouthInstruction: direction.northSouthMove,
    eastWestInstruction: direction.eastWestMove,
    turnInstruction,
    inOutInstruction,
    disclaimer: MATHEMATICAL_GUIDANCE_DISCLAIMER,
  };
}

export function calculateSettingOutFromCoordinates(
  input: SettingOutCoordinateInput
): SettingOutResult {
  if (!input || typeof input !== 'object') {
    throw new SurveyValidationError('Setting-out coordinate input is required.');
  }

  const stn = normalizeStation(input.station);
  if (!input.target || typeof input.target !== 'object') {
    throw new SurveyValidationError('Target point data is required.', 'target');
  }
  const targetId = (input.target.pointId ?? '').trim() || 'TP-SET';
  const targetE = assertBoundedCoordinate(
    input.target.easting,
    'Target Easting',
    'target.easting'
  );
  const targetN = assertBoundedCoordinate(
    input.target.northing,
    'Target Northing',
    'target.northing'
  );
  const targetDesc = input.target.description?.trim()
    ? input.target.description.trim()
    : null;

  const orientationResolved = resolveSettingOutOrientation(stn, input.orientation);
  const warnings: SettingOutWarning[] = [];

  const isCoincident = targetE === stn.easting && targetN === stn.northing;
  if (isCoincident) {
    if (input.rejectCoincidentTarget) {
      throw new SurveyValidationError(
        `Occupied station "${stn.stationId}" and target "${targetId}" have identical coordinates. Bearing is undefined when horizontal distance is zero.`,
        'coincident'
      );
    }

    warnings.push({
      code: 'COINCIDENT_STATION_AND_TARGET',
      message: `Occupied station "${stn.stationId}" and target "${targetId}" have identical coordinates (ΔE = 0, ΔN = 0, D = 0). Whole-circle bearing is undefined.`,
    });

    const direction = classifyStakeoutDirection(null, 0, 0, 0);
    const guidance = buildFieldGuidance({
      stationId: stn.stationId,
      targetId,
      deltaE: 0,
      deltaN: 0,
      distance: 0,
      wcbDegrees: null,
      wcbDms: null,
      direction,
      turn: null,
    });

    return {
      mode: SettingOutMode.COORDINATE_INVERSE,
      station: stn,
      target: {
        pointId: targetId,
        easting: targetE,
        northing: targetN,
        description: targetDesc,
      },
      deltaE: 0,
      deltaN: 0,
      horizontalDistance: 0,
      isZeroDistance: true,
      isTargetBearingDefined: false,
      isCoincidentZeroDistance: true,
      targetBearingDegrees: null,
      targetBearingRadians: null,
      targetBearingDms: null,
      targetQb: null,
      direction,
      isOrientationSupplied: orientationResolved !== null,
      orientationMode: orientationResolved?.mode ?? SettingOutOrientationMode.NONE,
      orientationBearingDegrees: orientationResolved?.orientationBearingDegrees ?? null,
      orientationBearingRadians: orientationResolved?.orientationBearingRadians ?? null,
      orientationBearingDms: orientationResolved?.orientationBearingDms ?? null,
      orientationQb: orientationResolved?.orientationQb ?? null,
      backsightPoint: orientationResolved?.backsightPoint ?? null,
      backsightDistance: orientationResolved?.backsightDistance ?? null,
      turn: null,
      guidance,
      warnings,
    };
  }

  const inverse = calculateDistanceAndBearing({
    pointAName: stn.stationId,
    pointBName: targetId,
    eastingA: stn.easting,
    northingA: stn.northing,
    eastingB: targetE,
    northingB: targetN,
  });

  const deltaE = assertFiniteResult(inverse.deltaE, 'ΔE', 'deltaE');
  const deltaN = assertFiniteResult(inverse.deltaN, 'ΔN', 'deltaN');
  const distance = assertFiniteResult(inverse.distance, 'Horizontal distance', 'horizontalDistance');

  const direction = classifyStakeoutDirection(inverse.wcbDegrees, deltaE, deltaN, distance);

  const turn = orientationResolved
    ? calculateAngularTurn(orientationResolved.orientationBearingDegrees, inverse.wcbDegrees, {
        horizontalDistance: distance,
        orientationMode: orientationResolved.mode,
        referenceLabel: orientationResolved.referenceLabel,
        backsightPoint: orientationResolved.backsightPoint,
        backsightDistance: orientationResolved.backsightDistance,
      })
    : null;

  if (turn?.isAlignedZero) {
    warnings.push({
      code: 'ALIGNED_ZERO_TURN',
      message: 'Target bearing matches the reference orientation bearing (0° horizontal turn).',
    });
  } else if (turn?.isOpposite180) {
    warnings.push({
      code: 'OPPOSITE_TURN_180_AMBIGUITY',
      message:
        'Target bearing is directly opposite (180°) to the reference orientation; clockwise and counterclockwise turns are equal (180°).',
    });
  }

  const guidance = buildFieldGuidance({
    stationId: stn.stationId,
    targetId,
    deltaE,
    deltaN,
    distance,
    wcbDegrees: inverse.wcbDegrees,
    wcbDms: inverse.wcbDms,
    direction,
    turn,
  });

  return {
    mode: SettingOutMode.COORDINATE_INVERSE,
    station: stn,
    target: {
      pointId: targetId,
      easting: targetE,
      northing: targetN,
      description: targetDesc,
    },
    deltaE,
    deltaN,
    horizontalDistance: distance,
    isZeroDistance: false,
    isTargetBearingDefined: true,
    isCoincidentZeroDistance: false,
    targetBearingDegrees: inverse.wcbDegrees,
    targetBearingRadians: inverse.wcbRadians,
    targetBearingDms: inverse.wcbDms,
    targetQb: inverse.qb,
    direction,
    isOrientationSupplied: orientationResolved !== null,
    orientationMode: orientationResolved?.mode ?? SettingOutOrientationMode.NONE,
    orientationBearingDegrees: orientationResolved?.orientationBearingDegrees ?? null,
    orientationBearingRadians: orientationResolved?.orientationBearingRadians ?? null,
    orientationBearingDms: orientationResolved?.orientationBearingDms ?? null,
    orientationQb: orientationResolved?.orientationQb ?? null,
    backsightPoint: orientationResolved?.backsightPoint ?? null,
    backsightDistance: orientationResolved?.backsightDistance ?? null,
    turn,
    guidance,
    warnings,
  };
}

export function calculateSettingOutFromPolar(
  input: SettingOutPolarInput
): SettingOutResult {
  if (!input || typeof input !== 'object') {
    throw new SurveyValidationError('Polar setting-out input is required.');
  }

  const stn = normalizeStation(input.station);
  const targetId = (input.targetPointId ?? '').trim() || 'TP-SET';
  const targetDesc = input.targetDescription?.trim()
    ? input.targetDescription.trim()
    : null;

  const distance = assertFiniteNumber(
    input.horizontalDistance,
    'Horizontal distance',
    'horizontalDistance'
  );
  if (distance < 0) {
    throw new SurveyValidationError(
      'Horizontal distance cannot be negative.',
      'horizontalDistance'
    );
  }
  if (distance > SETTING_OUT_MAX_DISTANCE) {
    throw new SurveyValidationError(
      `Horizontal distance exceeds the safe computational limit (${SETTING_OUT_MAX_DISTANCE} m).`,
      'horizontalDistance'
    );
  }

  const stakeoutWcb = resolveWcbInput({
    angleFormat: input.angleFormat,
    bearingSystem: input.bearingSystem,
    bearingDecimal: input.bearingDecimal,
    bearingDms: input.bearingDms,
    labelPrefix: 'Stakeout bearing',
    fieldPrefix: 'stakeoutBearing',
  });

  const orientationResolved = resolveSettingOutOrientation(stn, input.orientation);

  const forward = calculateCoordinates({
    startStation: stn.stationId,
    targetStation: targetId,
    startEasting: stn.easting,
    startNorthing: stn.northing,
    bearingSystem: BearingSystem.WCB,
    angleFormat: AngleFormat.DECIMAL,
    bearingDecimal: stakeoutWcb,
    distance: cleanNegativeZero(distance),
  });

  const deltaE = assertFiniteResult(forward.departure, 'ΔE (Departure)', 'deltaE');
  const deltaN = assertFiniteResult(forward.latitude, 'ΔN (Latitude)', 'deltaN');
  const newEasting = assertFiniteResult(forward.newEasting, 'Target Easting', 'target.easting');
  const newNorthing = assertFiniteResult(forward.newNorthing, 'Target Northing', 'target.northing');

  const isZeroDist = distance === 0;
  const warnings: SettingOutWarning[] = [];
  if (isZeroDist) {
    warnings.push({
      code: 'ZERO_DISTANCE_STAKEOUT',
      message: `Horizontal distance is zero; computed target point "${targetId}" coincides with occupied station "${stn.stationId}".`,
    });
  }

  const direction = classifyStakeoutDirection(forward.wcbDegrees, deltaE, deltaN, distance);

  const turn = orientationResolved
    ? calculateAngularTurn(orientationResolved.orientationBearingDegrees, forward.wcbDegrees, {
        horizontalDistance: distance,
        orientationMode: orientationResolved.mode,
        referenceLabel: orientationResolved.referenceLabel,
        backsightPoint: orientationResolved.backsightPoint,
        backsightDistance: orientationResolved.backsightDistance,
      })
    : null;

  if (turn?.isAlignedZero) {
    warnings.push({
      code: 'ALIGNED_ZERO_TURN',
      message: 'Stakeout bearing matches the reference orientation bearing (0° horizontal turn).',
    });
  } else if (turn?.isOpposite180) {
    warnings.push({
      code: 'OPPOSITE_TURN_180_AMBIGUITY',
      message:
        'Stakeout bearing is directly opposite (180°) to the reference orientation; clockwise and counterclockwise turns are equal (180°).',
    });
  }

  const guidance = buildFieldGuidance({
    stationId: stn.stationId,
    targetId,
    deltaE,
    deltaN,
    distance,
    wcbDegrees: forward.wcbDegrees,
    wcbDms: forward.wcbDms,
    direction,
    turn,
  });

  return {
    mode: SettingOutMode.POLAR_FORWARD,
    station: stn,
    target: {
      pointId: targetId,
      easting: newEasting,
      northing: newNorthing,
      description: targetDesc,
    },
    deltaE,
    deltaN,
    horizontalDistance: cleanNegativeZero(distance),
    isZeroDistance: isZeroDist,
    isTargetBearingDefined: true,
    isCoincidentZeroDistance: isZeroDist,
    targetBearingDegrees: forward.wcbDegrees,
    targetBearingRadians: forward.wcbRadians,
    targetBearingDms: forward.wcbDms,
    targetQb: forward.qb,
    direction,
    isOrientationSupplied: orientationResolved !== null,
    orientationMode: orientationResolved?.mode ?? SettingOutOrientationMode.NONE,
    orientationBearingDegrees: orientationResolved?.orientationBearingDegrees ?? null,
    orientationBearingRadians: orientationResolved?.orientationBearingRadians ?? null,
    orientationBearingDms: orientationResolved?.orientationBearingDms ?? null,
    orientationQb: orientationResolved?.orientationQb ?? null,
    backsightPoint: orientationResolved?.backsightPoint ?? null,
    backsightDistance: orientationResolved?.backsightDistance ?? null,
    turn,
    guidance,
    warnings,
  };
}

export function formatSettingOutResult(
  result: SettingOutResult,
  options?: SettingOutFormatOptions
): SettingOutFormatted {
  const coordPrec = options?.coordinatePrecision ?? 4;
  const distPrec = options?.distancePrecision ?? 4;
  const brgDecPrec = options?.bearingDecimalPrecision ?? 4;
  const dmsSecPrec = options?.dmsSecondsPrecision ?? 2;
  const qbDecPrec = options?.qbDecimalPrecision ?? 4;

  return {
    stationCoords: `${formatFixedClean(result.station.easting, coordPrec)} E, ${formatFixedClean(
      result.station.northing,
      coordPrec
    )} N`,
    targetCoords: `${formatFixedClean(result.target.easting, coordPrec)} E, ${formatFixedClean(
      result.target.northing,
      coordPrec
    )} N`,
    deltaE: `${formatSignedFixed(result.deltaE, distPrec)} m`,
    deltaN: `${formatSignedFixed(result.deltaN, distPrec)} m`,
    horizontalDistance: `${formatFixedClean(result.horizontalDistance, distPrec)} m`,
    targetBearingDecimal:
      result.targetBearingDegrees !== null
        ? `${formatFixedClean(result.targetBearingDegrees, brgDecPrec)}°`
        : null,
    targetBearingDms:
      result.targetBearingDms !== null
        ? formatDms(result.targetBearingDms, dmsSecPrec)
        : null,
    targetQbDms:
      result.targetQb !== null ? formatQbDms(result.targetQb, dmsSecPrec) : null,
    targetQbDecimal:
      result.targetQb !== null ? formatQbDecimal(result.targetQb, qbDecPrec) : null,
    orientationBearingDecimal:
      result.orientationBearingDegrees !== null
        ? `${formatFixedClean(result.orientationBearingDegrees, brgDecPrec)}°`
        : null,
    orientationBearingDms:
      result.orientationBearingDms !== null
        ? formatDms(result.orientationBearingDms, dmsSecPrec)
        : null,
    clockwiseTurnDecimal:
      result.turn !== null
        ? `${formatFixedClean(result.turn.clockwiseTurnDegrees, brgDecPrec)}°`
        : null,
    clockwiseTurnDms:
      result.turn !== null ? formatDms(result.turn.clockwiseTurnDms, dmsSecPrec) : null,
    counterclockwiseTurnDecimal:
      result.turn !== null
        ? `${formatFixedClean(result.turn.counterclockwiseTurnDegrees, brgDecPrec)}°`
        : null,
    counterclockwiseTurnDms:
      result.turn !== null
        ? formatDms(result.turn.counterclockwiseTurnDms, dmsSecPrec)
        : null,
    shortestTurnDecimal:
      result.turn !== null
        ? `${formatFixedClean(result.turn.shortestTurnDegrees, brgDecPrec)}°`
        : null,
    shortestTurnDms:
      result.turn !== null ? formatDms(result.turn.shortestTurnDms, dmsSecPrec) : null,
  };
}
