import {
  assertFiniteNumber,
  decimalToDms,
  degToRad,
  dmsToDecimal,
  qbToWcb,
  validateAndNormalizeWcbInput,
  wcbToQb,
} from './angleMath.ts';
import {
  AngleFormat,
  BearingSystem,
  CoordinateInput,
  CoordinateResult,
  SurveyValidationError,
} from './types.ts';

/**
 * Forward Coordinate Computation:
 *   Departure (ΔE) = Distance × sin(WCB)
 *   Latitude  (ΔN) = Distance × cos(WCB)
 *   New Easting    = Starting Easting + Departure
 *   New Northing   = Starting Northing + Latitude
 */
export function calculateCoordinates(input: CoordinateInput): CoordinateResult {
  const startStation = input.startStation.trim();
  if (!startStation) {
    throw new SurveyValidationError('Starting station name is required.', 'startStation');
  }

  const targetStation = (input.targetStation ?? '').trim() || `${startStation}-NEXT`;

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
  const distance = assertFiniteNumber(input.distance, 'Distance', 'distance');

  if (distance < 0) {
    throw new SurveyValidationError('Distance cannot be negative.', 'distance');
  }

  let angleValue: number;
  if (input.angleFormat === AngleFormat.DECIMAL) {
    if (input.bearingDecimal === undefined) {
      throw new SurveyValidationError('Bearing value is required.', 'bearing');
    }
    angleValue = assertFiniteNumber(input.bearingDecimal, 'Bearing value', 'bearing');
  } else {
    if (!input.bearingDms) {
      throw new SurveyValidationError('Bearing DMS fields are required.', 'bearing');
    }
    angleValue = dmsToDecimal(
      input.bearingDms.degrees,
      input.bearingDms.minutes,
      input.bearingDms.seconds,
      { allowNegative: false }
    );
  }

  let wcbDegrees: number;
  if (input.bearingSystem === BearingSystem.WCB) {
    wcbDegrees = validateAndNormalizeWcbInput(angleValue);
  } else {
    if (!input.quadrant) {
      throw new SurveyValidationError(
        'Quadrant (NE, SE, SW, or NW) is required for Quadrantal Bearing.',
        'quadrant'
      );
    }
    wcbDegrees = qbToWcb(input.quadrant, angleValue);
  }

  const wcbRadians = degToRad(wcbDegrees);
  const departure = distance * Math.sin(wcbRadians);
  const latitude = distance * Math.cos(wcbRadians);
  const newEasting = startEasting + departure;
  const newNorthing = startNorthing + latitude;

  return {
    startStation,
    targetStation,
    startEasting,
    startNorthing,
    wcbDegrees,
    wcbRadians,
    wcbDms: decimalToDms(wcbDegrees, 2),
    qb: wcbToQb(wcbDegrees),
    distance,
    departure,
    latitude,
    newEasting,
    newNorthing,
  };
}
