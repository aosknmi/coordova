import {
  assertFiniteNumber,
  decimalToDms,
  degToRad,
  normalizeWcb,
  radToDeg,
  wcbToQb,
} from './angleMath.ts';
import { DistanceInput, DistanceResult, SurveyValidationError } from './types.ts';

/**
 * Inverse / Join Computation:
 *   ΔE = EB - EA (Departure)
 *   ΔN = NB - NA (Latitude)
 *   Distance = √(ΔE² + ΔN²)
 *   WCB = normalize(atan2(ΔE, ΔN)) in [0°, 360°)
 */
export function calculateDistanceAndBearing(input: DistanceInput): DistanceResult {
  const eastingA = assertFiniteNumber(input.eastingA, 'Point A Easting', 'eastingA');
  const northingA = assertFiniteNumber(input.northingA, 'Point A Northing', 'northingA');
  const eastingB = assertFiniteNumber(input.eastingB, 'Point B Easting', 'eastingB');
  const northingB = assertFiniteNumber(input.northingB, 'Point B Northing', 'northingB');

  const pointAName = (input.pointAName ?? '').trim() || 'Point A';
  const pointBName = (input.pointBName ?? '').trim() || 'Point B';

  const deltaE = eastingB - eastingA;
  const deltaN = northingB - northingA;
  const distance = Math.hypot(deltaE, deltaN);

  if (distance === 0) {
    throw new SurveyValidationError(
      'Point A and Point B have identical coordinates. Bearing is undefined when distance is zero.',
      'coincident'
    );
  }

  const rawRad = Math.atan2(deltaE, deltaN);
  const wcbDegrees = normalizeWcb(radToDeg(rawRad));
  const wcbRadians = degToRad(wcbDegrees);

  return {
    pointAName,
    pointBName,
    eastingA,
    northingA,
    eastingB,
    northingB,
    deltaE,
    deltaN,
    distance,
    wcbDegrees,
    wcbRadians,
    wcbDms: decimalToDms(wcbDegrees, 2),
    qb: wcbToQb(wcbDegrees),
  };
}
