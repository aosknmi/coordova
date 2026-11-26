import { assertFiniteNumber } from './angleMath.ts';
import { calculateCoordinates } from './coordinateMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import {
  CoordinateScheduleRow,
  DistanceUnit,
  SurveyValidationError,
  TraverseInput,
  TraverseLegResult,
  TraverseResult,
} from './types.ts';

/**
 * Sequential Traverse Computation:
 * Propagates coordinates sequentially from Start Station through each connected leg
 * by reusing `calculateCoordinates`, converting km -> m when needed while preserving
 * full IEEE-754 double precision internally.
 */
export function calculateSequentialTraverse(input: TraverseInput): TraverseResult {
  const traverseName = input.traverseName.trim();
  if (!traverseName) {
    throw new SurveyValidationError('Traverse / project name is required.', 'traverseName');
  }

  const startStation = input.startStation.trim();
  if (!startStation) {
    throw new SurveyValidationError('Starting station name is required.', 'startStation');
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

  if (!input.legs || input.legs.length === 0) {
    throw new SurveyValidationError('Add at least one traverse leg before calculating.', 'legs');
  }

  let currentStation = startStation;
  let currentEasting = startEasting;
  let currentNorthing = startNorthing;

  const visitedStations = new Set<string>([startStation.toLowerCase()]);
  const legResults: TraverseLegResult[] = [];
  const schedule: CoordinateScheduleRow[] = [
    {
      station: startStation,
      easting: startEasting,
      northing: startNorthing,
      latitude: null,
      departure: null,
      isStart: true,
    },
  ];
  const warnings: string[] = [];

  let totalDistanceMetres = 0;
  let sumLatitude = 0;
  let sumDeparture = 0;

  for (let i = 0; i < input.legs.length; i++) {
    const leg = input.legs[i];
    const legNum = i + 1;
    const fromStation = leg.fromStation.trim();
    const toStation = leg.toStation.trim();

    if (!fromStation) {
      throw new SurveyValidationError(
        `Leg ${legNum}: From station name is required.`,
        `leg-${i}-from`
      );
    }
    if (!toStation) {
      throw new SurveyValidationError(
        `Leg ${legNum}: To station name is required.`,
        `leg-${i}-to`
      );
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
    const isClosingToStart = isFinalLeg && toKey === startStation.toLowerCase();

    if (visitedStations.has(toKey) && !isClosingToStart) {
      throw new SurveyValidationError(
        `Leg ${legNum}: Duplicate station identifier "${toStation}". Only the final closing leg may return to "${startStation}".`,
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
        `Leg ${legNum} (${fromStation} → ${toStation}): Distance cannot be negative.`,
        `leg-${i}-distance`
      );
    }

    if (rawDist === 0) {
      warnings.push(
        `Leg ${legNum} (${fromStation} → ${toStation}) has zero distance; coordinates remain unchanged.`
      );
    }

    const distanceMetres =
      input.distanceUnit === DistanceUnit.KILOMETRES ? rawDist * 1000 : rawDist;

    let legCalc;
    try {
      legCalc = calculateCoordinates({
        startStation: fromStation,
        targetStation: toStation,
        startEasting: currentEasting,
        startNorthing: currentNorthing,
        bearingSystem: input.bearingSystem,
        angleFormat: input.angleFormat,
        quadrant: leg.quadrant,
        bearingDecimal: leg.bearingDecimal,
        bearingDms: leg.bearingDms,
        distance: distanceMetres,
      });
    } catch (err) {
      if (err instanceof SurveyValidationError) {
        throw new SurveyValidationError(
          `Leg ${legNum} (${fromStation} → ${toStation}): ${err.message}`,
          `leg-${i}`
        );
      }
      throw err;
    }

    visitedStations.add(toKey);

    legResults.push({
      legIndex: i,
      fromStation,
      toStation,
      wcbDegrees: legCalc.wcbDegrees,
      wcbDms: legCalc.wcbDms,
      qb: legCalc.qb,
      inputDistance: rawDist,
      distanceMetres,
      latitude: legCalc.latitude,
      departure: legCalc.departure,
      resultingEasting: legCalc.newEasting,
      resultingNorthing: legCalc.newNorthing,
    });

    schedule.push({
      station: toStation,
      easting: legCalc.newEasting,
      northing: legCalc.newNorthing,
      latitude: legCalc.latitude,
      departure: legCalc.departure,
      isStart: false,
    });

    totalDistanceMetres += distanceMetres;
    sumLatitude += legCalc.latitude;
    sumDeparture += legCalc.departure;

    currentStation = toStation;
    currentEasting = legCalc.newEasting;
    currentNorthing = legCalc.newNorthing;
  }

  const finalLeg = legResults[legResults.length - 1];
  const isClosedLoop =
    finalLeg.toStation.toLowerCase() === startStation.toLowerCase();
  const closingMisclosure = Math.hypot(
    finalLeg.resultingEasting - startEasting,
    finalLeg.resultingNorthing - startNorthing
  );

  return {
    traverseName,
    startStation,
    startEasting,
    startNorthing,
    bearingSystem: input.bearingSystem,
    angleFormat: input.angleFormat,
    distanceUnit: input.distanceUnit,
    legs: legResults,
    schedule,
    totalDistanceMetres,
    sumLatitude,
    sumDeparture,
    closingMisclosure,
    isClosedLoop,
    warnings,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportTraverseScheduleToCsv(result: TraverseResult): string {
  const header = 'Station,Easting (m),Northing (m),Latitude (m),Departure (m)';
  const rows = result.schedule.map((row) => {
    const station = escapeCsvCell(row.station);
    const easting = formatFixedClean(row.easting, 4);
    const northing = formatFixedClean(row.northing, 4);
    const lat = row.latitude === null ? '' : formatFixedClean(row.latitude, 4);
    const dep = row.departure === null ? '' : formatFixedClean(row.departure, 4);
    return `${station},${easting},${northing},${lat},${dep}`;
  });
  return [header, ...rows].join('\n');
}
