import {
  assertFiniteNumber,
  decimalToDms,
  degToRad,
  dmsToDecimal,
  formatDms,
} from './angleMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import { AngleFormat, DmsValue, SurveyValidationError } from './types.ts';

export enum CurveChainageReference {
  PI = 'PI',
  PC = 'PC',
  PT = 'PT',
}

export interface HorizontalCurveDmsInput {
  degrees: number;
  minutes: number;
  seconds: number;
}

export interface HorizontalCurveInput {
  curveName?: string;
  radius: number;
  angleFormat: AngleFormat;
  intersectionAngleDecimal?: number;
  intersectionAngleDms?: HorizontalCurveDmsInput;
  chainageReference?: CurveChainageReference;
  referenceChainage?: number | null;
}

export interface HorizontalCurveChainages {
  referenceStation: CurveChainageReference;
  referenceChainage: number;
  piChainage: number;
  pcChainage: number;
  ptChainage: number;
  tangentDifferenceCheck: number;
  piToPtShortening: number;
  chainageEquationVerified: boolean;
}

export interface HorizontalCurveResult {
  curveName: string;
  radius: number;
  intersectionAngleDegrees: number;
  intersectionAngleRadians: number;
  intersectionAngleDms: DmsValue;
  halfAngleRadians: number;
  tangentLength: number;
  curveLength: number;
  longChord: number;
  externalDistance: number;
  middleOrdinate: number;
  twoTangentMinusCurve: number;
  chainages: HorizontalCurveChainages | null;
  warnings: string[];
}

export interface HorizontalCurveFormatOptions {
  distancePrecision?: number;
  chainagePrecision?: number;
  angleDecimalPrecision?: number;
  dmsSecondsPrecision?: number;
}

export interface HorizontalCurveFormatted {
  radius: string;
  intersectionAngleDecimal: string;
  intersectionAngleDms: string;
  tangentLength: string;
  curveLength: string;
  longChord: string;
  externalDistance: string;
  middleOrdinate: string;
  twoTangentMinusCurve: string;
  pcChainage: string | null;
  piChainage: string | null;
  ptChainage: string | null;
}

const CHAINAGE_VERIFY_TOLERANCE = 1e-8;

function assertPositiveFiniteResult(value: number, label: string, field?: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new SurveyValidationError(
      `${label} could not be computed as a finite positive value for the supplied curve parameters.`,
      field
    );
  }
  return value;
}

function assertFiniteComputed(value: number, label: string, field?: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new SurveyValidationError(
      `${label} overflowed or became non-finite for the supplied curve parameters.`,
      field
    );
  }
  return value;
}

/**
 * Validates curve radius R > 0 and finite.
 */
export function validateCurveRadius(radius: number): number {
  assertFiniteNumber(radius, 'Curve radius (R)', 'radius');
  if (radius <= 0) {
    throw new SurveyValidationError('Curve radius (R) must be greater than 0.', 'radius');
  }
  return radius;
}

/**
 * Validates simple circular curve intersection angle Δ strictly within (0°, 180°)
 * and ensures Δ/2 remains strictly inside (0, π/2) in IEEE-754 Double precision.
 */
export function validateIntersectionAngle(deltaDegrees: number): number {
  assertFiniteNumber(deltaDegrees, 'Intersection angle (Δ)', 'intersectionAngle');
  if (deltaDegrees <= 0 || deltaDegrees >= 180) {
    throw new SurveyValidationError(
      'Intersection angle (Δ) must be strictly greater than 0° and less than 180° for a simple circular curve.',
      'intersectionAngle'
    );
  }
  const halfRad = degToRad(deltaDegrees) / 2;
  const halfCos = Math.cos(halfRad);
  if (!Number.isFinite(halfRad) || halfRad <= 0 || halfRad >= Math.PI / 2 || halfCos <= 0) {
    throw new SurveyValidationError(
      'Intersection angle (Δ) is too close to 0° or 180° to compute finite curve tangents.',
      'intersectionAngle'
    );
  }
  return deltaDegrees;
}

/**
 * Parses an intersection angle supplied either as decimal degrees (e.g. "42.5" or "42.5°")
 * or as DMS text (e.g. `42° 30' 15"`, `42 30 15`, `42d 30m 15s`) and validates 0° < Δ < 180°.
 */
export function parseIntersectionAngleString(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SurveyValidationError('Intersection angle (Δ) is required.', 'intersectionAngle');
  }

  // Try decimal degrees first (e.g. "45", "45.25", "45.25°")
  const decimalCandidate = trimmed.replace(/°$/, '').trim();
  if (/^[+-]?\d+(?:\.\d+)?$/.test(decimalCandidate)) {
    const parsed = Number(decimalCandidate);
    return validateIntersectionAngle(parsed);
  }

  // Try DMS formats: `42° 30' 15.5"`, `42d 30m 15.5s`, or space-separated `42 30 15.5`
  const dmsRegex =
    /^([+-]?\d+)\s*(?:°|d|deg)?\s+(\d+)\s*(?:'|′|m|min)?\s+(\d+(?:\.\d+)?)\s*(?:"|″|s|sec)?$/i;
  const compactDmsRegex =
    /^([+-]?\d+)\s*(?:°|d)\s*(\d+)\s*(?:'|′|m)\s*(\d+(?:\.\d+)?)\s*(?:"|″|s)?$/i;

  const match = trimmed.match(dmsRegex) ?? trimmed.match(compactDmsRegex);
  if (!match) {
    throw new SurveyValidationError(
      'Intersection angle (Δ) must be a valid decimal degree value or DMS angle (e.g. 42.5° or 42° 30\' 00").',
      'intersectionAngle'
    );
  }

  const deg = Number(match[1]);
  const min = Number(match[2]);
  const sec = Number(match[3]);
  const decimal = dmsToDecimal(deg, min, sec, { allowNegative: false });
  return validateIntersectionAngle(decimal);
}

/**
 * Resolves Δ in decimal degrees from a structured HorizontalCurveInput (DECIMAL or DMS).
 */
export function resolveIntersectionAngleDegrees(
  input: Pick<HorizontalCurveInput, 'angleFormat' | 'intersectionAngleDecimal' | 'intersectionAngleDms'>
): number {
  if (input.angleFormat === AngleFormat.DECIMAL) {
    if (input.intersectionAngleDecimal === undefined) {
      throw new SurveyValidationError(
        'Intersection angle (Δ) in decimal degrees is required.',
        'intersectionAngle'
      );
    }
    return validateIntersectionAngle(input.intersectionAngleDecimal);
  }

  if (!input.intersectionAngleDms) {
    throw new SurveyValidationError(
      'Intersection angle (Δ) in DMS format is required.',
      'intersectionAngle'
    );
  }
  const { degrees, minutes, seconds } = input.intersectionAngleDms;
  const dec = dmsToDecimal(degrees, minutes, seconds, { allowNegative: false });
  return validateIntersectionAngle(dec);
}

/**
 * Tangent length: T = R × tan(Δ / 2)
 */
export function calculateTangentLength(radius: number, deltaDegrees: number): number {
  const r = validateCurveRadius(radius);
  const delta = validateIntersectionAngle(deltaDegrees);
  const halfRad = degToRad(delta) / 2;
  return assertPositiveFiniteResult(r * Math.tan(halfRad), 'Tangent length (T)', 'radius');
}

/**
 * Arc (curve) length: L = π × R × Δ / 180
 */
export function calculateCurveLength(radius: number, deltaDegrees: number): number {
  const r = validateCurveRadius(radius);
  const delta = validateIntersectionAngle(deltaDegrees);
  return assertPositiveFiniteResult((Math.PI * r * delta) / 180, 'Curve length (L)', 'radius');
}

/**
 * Long chord: LC = 2R × sin(Δ / 2)
 */
export function calculateLongChord(radius: number, deltaDegrees: number): number {
  const r = validateCurveRadius(radius);
  const delta = validateIntersectionAngle(deltaDegrees);
  const halfRad = degToRad(delta) / 2;
  return assertPositiveFiniteResult(2 * r * Math.sin(halfRad), 'Long chord (LC)', 'radius');
}

/**
 * External distance: E = R × [sec(Δ / 2) − 1]
 * Computed using the cancellation-free identity [2 × sin²(Δ / 4)] / cos(Δ / 2),
 * algebraically identical to sec(Δ / 2) − 1 without precision loss at small angles.
 */
export function calculateExternalDistance(radius: number, deltaDegrees: number): number {
  const r = validateCurveRadius(radius);
  const delta = validateIntersectionAngle(deltaDegrees);
  const halfRad = degToRad(delta) / 2;
  const sinQuarter = Math.sin(halfRad / 2);
  const secMinusOne = (2 * sinQuarter * sinQuarter) / Math.cos(halfRad);
  return assertPositiveFiniteResult(r * secMinusOne, 'External distance (E)', 'radius');
}

/**
 * Middle ordinate: M = R × [1 − cos(Δ / 2)]
 * Computed using the cancellation-free identity 2 × sin²(Δ / 4),
 * algebraically identical to 1 − cos(Δ / 2) without precision loss at small angles.
 */
export function calculateMiddleOrdinate(radius: number, deltaDegrees: number): number {
  const r = validateCurveRadius(radius);
  const delta = validateIntersectionAngle(deltaDegrees);
  const halfRad = degToRad(delta) / 2;
  const sinQuarter = Math.sin(halfRad / 2);
  return assertPositiveFiniteResult(r * (2 * sinQuarter * sinQuarter), 'Middle ordinate (M)', 'radius');
}

/**
 * Computes PC, PI, and PT chainages from any one reference station (PI, PC, or PT)
 * together with Tangent length (T) and Curve length (L).
 *
 * Relationships:
 * - PC = PI − T
 * - PT = PC + L = PI − T + L
 * - PI = PC + T = PT − L + T
 */
export function calculateCurveChainages(params: {
  referenceStation: CurveChainageReference;
  referenceChainage: number;
  tangentLength: number;
  curveLength: number;
}): HorizontalCurveChainages {
  const refStation = params.referenceStation;
  const refChainage = assertFiniteNumber(
    params.referenceChainage,
    'Reference chainage',
    'referenceChainage'
  );
  const t = assertPositiveFiniteResult(params.tangentLength, 'Tangent length (T)', 'tangentLength');
  const l = assertPositiveFiniteResult(params.curveLength, 'Curve length (L)', 'curveLength');

  let piChainage: number;
  let pcChainage: number;
  let ptChainage: number;

  switch (refStation) {
    case CurveChainageReference.PI:
      piChainage = refChainage;
      pcChainage = assertFiniteComputed(piChainage - t, 'PC chainage', 'referenceChainage');
      ptChainage = assertFiniteComputed(pcChainage + l, 'PT chainage', 'referenceChainage');
      break;
    case CurveChainageReference.PC:
      pcChainage = refChainage;
      piChainage = assertFiniteComputed(pcChainage + t, 'PI chainage', 'referenceChainage');
      ptChainage = assertFiniteComputed(pcChainage + l, 'PT chainage', 'referenceChainage');
      break;
    case CurveChainageReference.PT:
      ptChainage = refChainage;
      pcChainage = assertFiniteComputed(ptChainage - l, 'PC chainage', 'referenceChainage');
      piChainage = assertFiniteComputed(pcChainage + t, 'PI chainage', 'referenceChainage');
      break;
  }

  const piToPtShortening = assertFiniteComputed(2 * t - l, 'Tangent excess (2T - L)');
  const tangentDifferenceCheck = assertFiniteComputed(
    piChainage + t - ptChainage,
    'Tangent difference check'
  );

  const pcScale = Math.max(1, Math.abs(pcChainage), Math.abs(ptChainage), Math.abs(piChainage));
  const tol = CHAINAGE_VERIFY_TOLERANCE * pcScale;
  const chainageEquationVerified =
    Math.abs(pcChainage + l - ptChainage) <= tol &&
    Math.abs(piChainage - t - pcChainage) <= tol &&
    Math.abs(tangentDifferenceCheck - piToPtShortening) <= tol;

  return {
    referenceStation: refStation,
    referenceChainage: refChainage,
    piChainage,
    pcChainage,
    ptChainage,
    tangentDifferenceCheck,
    piToPtShortening,
    chainageEquationVerified,
  };
}

/**
 * Computes all simple circular curve elements and optional chainages in full Double precision.
 */
export function calculateHorizontalCurve(input: HorizontalCurveInput): HorizontalCurveResult {
  const curveName = input.curveName?.trim() || 'Simple Circular Curve';
  const radius = validateCurveRadius(input.radius);
  const deltaDegrees = resolveIntersectionAngleDegrees(input);
  const deltaRadians = assertFiniteComputed(degToRad(deltaDegrees), 'Intersection angle (rad)');
  const halfAngleRadians = assertFiniteComputed(deltaRadians / 2, 'Half intersection angle (rad)');

  const tangentLength = calculateTangentLength(radius, deltaDegrees);
  const curveLength = calculateCurveLength(radius, deltaDegrees);
  const longChord = calculateLongChord(radius, deltaDegrees);
  const externalDistance = calculateExternalDistance(radius, deltaDegrees);
  const middleOrdinate = calculateMiddleOrdinate(radius, deltaDegrees);
  const twoTangentMinusCurve = assertFiniteComputed(
    2 * tangentLength - curveLength,
    'Tangent excess (2T - L)'
  );

  let chainages: HorizontalCurveChainages | null = null;
  if (input.referenceChainage !== undefined && input.referenceChainage !== null) {
    chainages = calculateCurveChainages({
      referenceStation: input.chainageReference ?? CurveChainageReference.PI,
      referenceChainage: input.referenceChainage,
      tangentLength,
      curveLength,
    });
  }

  const warnings: string[] = [];
  if (chainages && chainages.pcChainage < 0) {
    warnings.push(
      `Computed PC chainage (${chainages.pcChainage.toFixed(4)} m) is negative because tangent length T exceeds PI chainage.`
    );
  }
  if (deltaDegrees < 0.5) {
    warnings.push(
      'Very small deflection angle (Δ < 0.5°): curve elements M and E are very small relative to R.'
    );
  }
  if (deltaDegrees > 160) {
    warnings.push(
      'Large intersection angle (Δ > 160°): tangent length T and external distance E grow rapidly as Δ approaches 180°.'
    );
  }

  return {
    curveName,
    radius,
    intersectionAngleDegrees: deltaDegrees,
    intersectionAngleRadians: deltaRadians,
    intersectionAngleDms: decimalToDms(deltaDegrees, 2),
    halfAngleRadians,
    tangentLength,
    curveLength,
    longChord,
    externalDistance,
    middleOrdinate,
    twoTangentMinusCurve,
    chainages,
    warnings,
  };
}

/**
 * Formats computed Double results exclusively for UI/report display according to Coordova precision preferences.
 */
export function formatHorizontalCurveResult(
  result: HorizontalCurveResult,
  options?: HorizontalCurveFormatOptions
): HorizontalCurveFormatted {
  const distPrec = options?.distancePrecision ?? 4;
  const chainPrec = options?.chainagePrecision ?? distPrec;
  const anglePrec = options?.angleDecimalPrecision ?? 6;
  const secPrec = options?.dmsSecondsPrecision ?? 2;

  return {
    radius: formatFixedClean(result.radius, distPrec),
    intersectionAngleDecimal: `${formatFixedClean(result.intersectionAngleDegrees, anglePrec)}°`,
    intersectionAngleDms: formatDms(result.intersectionAngleDms, secPrec),
    tangentLength: formatFixedClean(result.tangentLength, distPrec),
    curveLength: formatFixedClean(result.curveLength, distPrec),
    longChord: formatFixedClean(result.longChord, distPrec),
    externalDistance: formatFixedClean(result.externalDistance, distPrec),
    middleOrdinate: formatFixedClean(result.middleOrdinate, distPrec),
    twoTangentMinusCurve: formatFixedClean(result.twoTangentMinusCurve, distPrec),
    pcChainage: result.chainages ? formatFixedClean(result.chainages.pcChainage, chainPrec) : null,
    piChainage: result.chainages ? formatFixedClean(result.chainages.piChainage, chainPrec) : null,
    ptChainage: result.chainages ? formatFixedClean(result.chainages.ptChainage, chainPrec) : null,
  };
}

/**
 * Formats a chainage value in standard engineering station notation (e.g. 1234.5600 -> "1+234.5600").
 */
export function formatChainageStation(chainageMetres: number, decimals = 4): string {
  assertFiniteNumber(chainageMetres, 'Chainage', 'chainage');
  const sign = chainageMetres < 0 ? '-' : '';
  const absVal = Math.abs(chainageMetres);
  const km = Math.floor(absVal / 1000);
  const rem = absVal - km * 1000;
  const remFormatted = formatFixedClean(rem, decimals);
  const [wholePart, fracPart] = remFormatted.split('.');
  const paddedWhole = wholePart.padStart(3, '0');
  const suffix = fracPart !== undefined ? `${paddedWhole}.${fracPart}` : paddedWhole;
  return `${sign}${km}+${suffix}`;
}
