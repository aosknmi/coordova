import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AngleFormat,
  BearingSystem,
  Quadrant,
  SETTING_OUT_MAX_COORDINATE_MAGNITUDE,
  SETTING_OUT_MAX_DISTANCE,
  SettingOutCardinalDirection,
  SettingOutMode,
  SettingOutOrientationMode,
  SettingOutTurnDirection,
  SurveyValidationError,
  calculateAngularTurn,
  calculateSettingOutFromCoordinates,
  calculateSettingOutFromPolar,
  classifyStakeoutDirection,
  formatSettingOutResult,
  resolveSettingOutOrientation,
} from './index.ts';

function assertAlmostEqual(actual: number, expected: number, tolerance = 1e-10, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label ? `${label}: ` : ''}expected ${expected} ± ${tolerance}, got ${actual}`
  );
}

describe('Module 13: Setting-Out Computation — Phase 1 Mathematical Engine', () => {
  describe('1. Coordinate-based inverse setting-out', () => {
    it('computes North, East, South, West cardinal directions accurately with matching guidance', () => {
      const station = { stationId: 'CTRL-1', easting: 1000, northing: 2000 };

      const north = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'P-N', easting: 1000, northing: 2050 },
      });
      assert.equal(north.mode, SettingOutMode.COORDINATE_INVERSE);
      assertAlmostEqual(north.deltaE, 0, 1e-12);
      assertAlmostEqual(north.deltaN, 50, 1e-12);
      assertAlmostEqual(north.horizontalDistance, 50, 1e-12);
      assertAlmostEqual(north.targetBearingDegrees!, 0, 1e-12);
      assert.equal(north.direction.classification, SettingOutCardinalDirection.NORTH);
      assert.equal(north.direction.cardinalAxis, 'N');
      assert.equal(north.direction.northSouthSign, 1);
      assert.equal(north.direction.eastWestSign, 0);
      assert.ok(north.guidance.northSouthInstruction.includes('North'));
      assert.ok(north.guidance.eastWestInstruction.includes('No East/West movement'));

      const east = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'P-E', easting: 1075.25, northing: 2000 },
      });
      assertAlmostEqual(east.targetBearingDegrees!, 90, 1e-12);
      assertAlmostEqual(east.horizontalDistance, 75.25, 1e-12);
      assert.equal(east.direction.classification, SettingOutCardinalDirection.EAST);
      assert.equal(east.direction.cardinalAxis, 'E');
      assert.equal(east.direction.northSouthSign, 0);
      assert.equal(east.direction.eastWestSign, 1);

      const south = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'P-S', easting: 1000, northing: 1920 },
      });
      assertAlmostEqual(south.targetBearingDegrees!, 180, 1e-12);
      assertAlmostEqual(south.horizontalDistance, 80, 1e-12);
      assert.equal(south.direction.classification, SettingOutCardinalDirection.SOUTH);
      assert.equal(south.direction.northSouthSign, -1);
      assert.ok(south.guidance.northSouthInstruction.includes('South'));

      const west = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'P-W', easting: 940, northing: 2000 },
      });
      assertAlmostEqual(west.targetBearingDegrees!, 270, 1e-12);
      assertAlmostEqual(west.horizontalDistance, 60, 1e-12);
      assert.equal(west.direction.classification, SettingOutCardinalDirection.WEST);
      assert.equal(west.direction.eastWestSign, -1);
      assert.ok(west.guidance.eastWestInstruction.includes('West'));
    });

    it('computes all four quadrants (NE, SE, SW, NW) with exact WCB, QB, distance, and deltas', () => {
      const station = { stationId: 'S1', easting: 500, northing: 500 };

      const ne = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'Q1', easting: 530, northing: 540 },
      });
      assertAlmostEqual(ne.deltaE, 30, 1e-12);
      assertAlmostEqual(ne.deltaN, 40, 1e-12);
      assertAlmostEqual(ne.horizontalDistance, 50, 1e-12);
      assertAlmostEqual(ne.targetBearingDegrees!, 36.86989764584402, 1e-10);
      assert.equal(ne.direction.classification, SettingOutCardinalDirection.NORTHEAST);
      assert.equal(ne.targetQb?.quadrant, Quadrant.NE);

      const se = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'Q2', easting: 540, northing: 470 },
      });
      assertAlmostEqual(se.deltaE, 40, 1e-12);
      assertAlmostEqual(se.deltaN, -30, 1e-12);
      assertAlmostEqual(se.horizontalDistance, 50, 1e-12);
      assertAlmostEqual(se.targetBearingDegrees!, 126.86989764584402, 1e-10);
      assert.equal(se.direction.classification, SettingOutCardinalDirection.SOUTHEAST);
      assert.equal(se.targetQb?.quadrant, Quadrant.SE);

      const sw = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'Q3', easting: 470, northing: 460 },
      });
      assertAlmostEqual(sw.deltaE, -30, 1e-12);
      assertAlmostEqual(sw.deltaN, -40, 1e-12);
      assertAlmostEqual(sw.horizontalDistance, 50, 1e-12);
      assertAlmostEqual(sw.targetBearingDegrees!, 216.86989764584402, 1e-10);
      assert.equal(sw.direction.classification, SettingOutCardinalDirection.SOUTHWEST);
      assert.equal(sw.targetQb?.quadrant, Quadrant.SW);

      const nw = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'Q4', easting: 460, northing: 530 },
      });
      assertAlmostEqual(nw.deltaE, -40, 1e-12);
      assertAlmostEqual(nw.deltaN, 30, 1e-12);
      assertAlmostEqual(nw.horizontalDistance, 50, 1e-12);
      assertAlmostEqual(nw.targetBearingDegrees!, 306.86989764584402, 1e-10);
      assert.equal(nw.direction.classification, SettingOutCardinalDirection.NORTHWEST);
      assert.equal(nw.targetQb?.quadrant, Quadrant.NW);
    });

    it('returns undefined bearing state for coincident coordinates without inventing a bearing and optionally rejects', () => {
      const res = calculateSettingOutFromCoordinates({
        station: { stationId: 'BM-1', easting: 2500.5, northing: 4100.25 },
        target: { pointId: 'PEG-1', easting: 2500.5, northing: 4100.25 },
      });

      assert.equal(res.isZeroDistance, true);
      assert.equal(res.isCoincidentZeroDistance, true);
      assert.equal(res.isTargetBearingDefined, false);
      assertAlmostEqual(res.horizontalDistance, 0, 1e-12);
      assertAlmostEqual(res.deltaE, 0, 1e-12);
      assertAlmostEqual(res.deltaN, 0, 1e-12);
      assert.equal(res.targetBearingDegrees, null);
      assert.equal(res.targetBearingDms, null);
      assert.equal(res.targetQb, null);
      assert.equal(res.turn, null);
      assert.equal(res.direction.classification, SettingOutCardinalDirection.COINCIDENT);
      assert.ok(res.warnings.some((w) => w.code === 'COINCIDENT_STATION_AND_TARGET'));
      assert.ok(res.guidance.disclaimer.includes('verify'));

      assert.throws(
        () =>
          calculateSettingOutFromCoordinates({
            station: { stationId: 'BM-1', easting: 2500.5, northing: 4100.25 },
            target: { pointId: 'PEG-1', easting: 2500.5, northing: 4100.25 },
            rejectCoincidentTarget: true,
          }),
        SurveyValidationError
      );
    });

    it('handles large grid and negative coordinates accurately without rounding distortion', () => {
      const large = calculateSettingOutFromCoordinates({
        station: { stationId: 'UTM-S', easting: 543210.123456, northing: 9123456.654321 },
        target: { pointId: 'UTM-T', easting: 543250.123456, northing: 9123486.654321 },
      });
      assertAlmostEqual(large.deltaE, 40.0, 1e-9);
      assertAlmostEqual(large.deltaN, 30.0, 1e-9);
      assertAlmostEqual(large.horizontalDistance, 50.0, 1e-9);

      const neg = calculateSettingOutFromCoordinates({
        station: { stationId: 'LOC-0', easting: -500.25, northing: -1200.5 },
        target: { pointId: 'LOC-1', easting: -530.25, northing: -1240.5 },
      });
      assertAlmostEqual(neg.deltaE, -30, 1e-12);
      assertAlmostEqual(neg.deltaN, -40, 1e-12);
      assertAlmostEqual(neg.horizontalDistance, 50, 1e-12);
      assert.equal(neg.direction.classification, SettingOutCardinalDirection.SOUTHWEST);
    });
  });

  describe('2. Polar forward setting-out', () => {
    it('computes cardinal bearings and 0/360 degree normalization cleanly', () => {
      const station = { stationId: 'STN-A', easting: 1000, northing: 2000 };

      const polar360 = calculateSettingOutFromPolar({
        station,
        targetPointId: 'T-360',
        bearingDecimal: 360,
        horizontalDistance: 100,
      });
      assertAlmostEqual(polar360.targetBearingDegrees!, 0, 1e-12);
      assertAlmostEqual(polar360.target.easting, 1000, 1e-12);
      assertAlmostEqual(polar360.target.northing, 2100, 1e-12);
      assert.equal(polar360.direction.classification, SettingOutCardinalDirection.NORTH);

      const polar90 = calculateSettingOutFromPolar({
        station,
        bearingDecimal: 90,
        horizontalDistance: 50,
      });
      assertAlmostEqual(polar90.target.easting, 1050, 1e-12);
      assertAlmostEqual(polar90.target.northing, 2000, 1e-12);
      assert.equal(polar90.direction.classification, SettingOutCardinalDirection.EAST);
      assert.ok(polar90.guidance.northSouthInstruction.includes('No North/South'));

      const polar180 = calculateSettingOutFromPolar({
        station,
        bearingDecimal: 180,
        horizontalDistance: 25,
      });
      assertAlmostEqual(polar180.target.easting, 1000, 1e-12);
      assertAlmostEqual(polar180.target.northing, 1975, 1e-12);
      assert.equal(polar180.direction.classification, SettingOutCardinalDirection.SOUTH);

      const polar270 = calculateSettingOutFromPolar({
        station,
        bearingDecimal: 270,
        horizontalDistance: 40,
      });
      assertAlmostEqual(polar270.target.easting, 960, 1e-12);
      assertAlmostEqual(polar270.target.northing, 2000, 1e-12);
      assert.equal(polar270.direction.classification, SettingOutCardinalDirection.WEST);
    });

    it('computes quadrant bearings (decimal and DMS) and round-trips against inverse', () => {
      const station = { stationId: 'STN-B', easting: 4500.125, northing: 8200.875 };
      const forward = calculateSettingOutFromPolar({
        station,
        targetPointId: 'PI-4',
        angleFormat: AngleFormat.DMS,
        bearingDms: { degrees: 215, minutes: 30, seconds: 0 },
        horizontalDistance: 125.75,
      });

      assertAlmostEqual(forward.targetBearingDegrees!, 215.5, 1e-12);
      assert.equal(forward.direction.classification, SettingOutCardinalDirection.SOUTHWEST);

      const inverse = calculateSettingOutFromCoordinates({
        station,
        target: {
          pointId: forward.target.pointId,
          easting: forward.target.easting,
          northing: forward.target.northing,
        },
      });
      assertAlmostEqual(inverse.horizontalDistance, 125.75, 1e-11);
      assertAlmostEqual(inverse.targetBearingDegrees!, 215.5, 1e-11);
    });

    it('supports zero distance with explicit target=station warning and rejects negative or invalid bearings/distances', () => {
      const zeroDist = calculateSettingOutFromPolar({
        station: { stationId: 'STN-Z', easting: 300, northing: 400 },
        targetPointId: 'PT-ZERO',
        bearingDecimal: 45,
        horizontalDistance: 0,
      });
      assert.equal(zeroDist.isZeroDistance, true);
      assert.equal(zeroDist.isCoincidentZeroDistance, true);
      assertAlmostEqual(zeroDist.target.easting, 300, 1e-12);
      assertAlmostEqual(zeroDist.target.northing, 400, 1e-12);
      assertAlmostEqual(zeroDist.targetBearingDegrees!, 45, 1e-12);
      assert.ok(zeroDist.warnings.some((w) => w.code === 'ZERO_DISTANCE_STAKEOUT'));

      assert.throws(
        () =>
          calculateSettingOutFromPolar({
            station: { easting: 0, northing: 0 },
            bearingDecimal: 45,
            horizontalDistance: -0.01,
          }),
        SurveyValidationError
      );

      for (const badBearing of [-0.001, -45, 360.001, 400]) {
        assert.throws(
          () =>
            calculateSettingOutFromPolar({
              station: { easting: 0, northing: 0 },
              bearingDecimal: badBearing,
              horizontalDistance: 10,
            }),
          SurveyValidationError
        );
      }
    });
  });

  describe('3. Reference / Backsight orientation and angular turn computation', () => {
    it('computes orientation bearing from backsight coordinates and rejects coincident backsight', () => {
      const station = { stationId: 'OCC', easting: 1000, northing: 1000 };
      const res = calculateSettingOutFromCoordinates({
        station,
        target: { pointId: 'DESIGN-1', easting: 1050, northing: 1050 }, // 45° NE
        orientation: {
          mode: SettingOutOrientationMode.BACKSIGHT_POINT,
          backsightPointId: 'BS-CTRL',
          backsightEasting: 1000,
          backsightNorthing: 1100, // 0° North
        },
      });

      assert.equal(res.isOrientationSupplied, true);
      assert.equal(res.orientationMode, SettingOutOrientationMode.BACKSIGHT_POINT);
      assertAlmostEqual(res.orientationBearingDegrees!, 0, 1e-12);
      assertAlmostEqual(res.backsightDistance!, 100, 1e-12);
      assert.equal(res.backsightPoint?.pointId, 'BS-CTRL');
      assert.ok(res.turn !== null);
      assertAlmostEqual(res.turn!.clockwiseTurnDegrees, 45, 1e-12);
      assertAlmostEqual(res.turn!.counterclockwiseTurnDegrees, 315, 1e-12);
      assertAlmostEqual(res.turn!.shortestTurnDegrees, 45, 1e-12);
      assert.equal(res.turn!.shortestTurnDirection, SettingOutTurnDirection.CLOCKWISE);
      assertAlmostEqual(res.turn!.alongOrientationMetres!, 50, 1e-11);
      assertAlmostEqual(res.turn!.perpendicularOffsetMetres!, 50, 1e-11);
      assert.ok(res.guidance.turnInstruction?.includes('Right (Clockwise)'));
      assert.ok(res.guidance.inOutInstruction?.includes('Right of orientation line'));

      assert.throws(
        () =>
          resolveSettingOutOrientation(station, {
            mode: SettingOutOrientationMode.BACKSIGHT_POINT,
            backsightPointId: 'BS-BAD',
            backsightEasting: 1000,
            backsightNorthing: 1000,
          }),
        SurveyValidationError
      );
    });

    it('handles clockwise, counterclockwise, wraparound across 0/360, 0-degree aligned, and 180-degree opposite turns', () => {
      // Wraparound clockwise: BS = 350°, Target = 10° -> 20° CW
      const wrapCw = calculateAngularTurn(350, 10, { horizontalDistance: 100 });
      assertAlmostEqual(wrapCw.clockwiseTurnDegrees, 20, 1e-12);
      assertAlmostEqual(wrapCw.counterclockwiseTurnDegrees, 340, 1e-12);
      assertAlmostEqual(wrapCw.shortestTurnDegrees, 20, 1e-12);
      assert.equal(wrapCw.shortestTurnDirection, SettingOutTurnDirection.CLOCKWISE);

      // Wraparound counterclockwise: BS = 10°, Target = 350° -> 20° CCW
      const wrapCcw = calculateAngularTurn(10, 350, { horizontalDistance: 100 });
      assertAlmostEqual(wrapCcw.clockwiseTurnDegrees, 340, 1e-12);
      assertAlmostEqual(wrapCcw.counterclockwiseTurnDegrees, 20, 1e-12);
      assertAlmostEqual(wrapCcw.shortestTurnDegrees, 20, 1e-12);
      assert.equal(wrapCcw.shortestTurnDirection, SettingOutTurnDirection.COUNTERCLOCKWISE);

      // Exact 0° turn (360° reference vs 0° target)
      const zeroTurn = calculateSettingOutFromPolar({
        station: { stationId: 'S', easting: 0, northing: 0 },
        bearingDecimal: 0,
        horizontalDistance: 80,
        orientation: {
          mode: SettingOutOrientationMode.KNOWN_BEARING,
          bearingDecimal: 360,
        },
      });
      assert.equal(zeroTurn.turn?.isAlignedZero, true);
      assert.equal(zeroTurn.turn?.shortestTurnDirection, SettingOutTurnDirection.ZERO);
      assertAlmostEqual(zeroTurn.turn!.clockwiseTurnDegrees, 0, 1e-12);
      assertAlmostEqual(zeroTurn.turn!.alongOrientationMetres!, 80, 1e-12);
      assertAlmostEqual(zeroTurn.turn!.perpendicularOffsetMetres!, 0, 1e-12);
      assert.ok(zeroTurn.warnings.some((w) => w.code === 'ALIGNED_ZERO_TURN'));

      // Exact 180° opposite turn ambiguity
      const back180 = calculateSettingOutFromPolar({
        station: { stationId: 'S', easting: 0, northing: 0 },
        bearingDecimal: 225,
        horizontalDistance: 60,
        orientation: {
          mode: SettingOutOrientationMode.KNOWN_BEARING,
          bearingDecimal: 45,
        },
      });
      assert.equal(back180.turn?.isOpposite180, true);
      assert.equal(back180.turn?.shortestTurnDirection, SettingOutTurnDirection.STRAIGHT_BACK);
      assertAlmostEqual(back180.turn!.clockwiseTurnDegrees, 180, 1e-12);
      assertAlmostEqual(back180.turn!.counterclockwiseTurnDegrees, 180, 1e-12);
      assertAlmostEqual(back180.turn!.shortestTurnDegrees, 180, 1e-12);
      assertAlmostEqual(back180.turn!.alongOrientationMetres!, -60, 1e-12);
      assertAlmostEqual(back180.turn!.perpendicularOffsetMetres!, 0, 1e-12);
      assert.ok(back180.warnings.some((w) => w.code === 'OPPOSITE_TURN_180_AMBIGUITY'));
    });

    it('never assumes zero orientation when none is supplied', () => {
      const noOrient = calculateSettingOutFromCoordinates({
        station: { stationId: 'S', easting: 100, northing: 200 },
        target: { pointId: 'T', easting: 150, northing: 280 },
      });
      assert.equal(noOrient.isOrientationSupplied, false);
      assert.equal(noOrient.orientationMode, SettingOutOrientationMode.NONE);
      assert.equal(noOrient.orientationBearingDegrees, null);
      assert.equal(noOrient.turn, null);
      assert.equal(noOrient.guidance.turnInstruction, null);
      assert.equal(noOrient.guidance.inOutInstruction, null);
    });
  });

  describe('4. Validation, overflow guards, and precision formatting', () => {
    it('rejects NaN, Infinity, -Infinity, out-of-bounds coordinates, overflow, and unsupported bearing formats', () => {
      for (const badNum of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        assert.throws(
          () =>
            calculateSettingOutFromCoordinates({
              station: { easting: badNum, northing: 100 },
              target: { easting: 200, northing: 200 },
            }),
          SurveyValidationError
        );
        assert.throws(
          () =>
            calculateSettingOutFromPolar({
              station: { easting: 100, northing: 100 },
              bearingDecimal: 45,
              horizontalDistance: badNum,
            }),
          SurveyValidationError
        );
      }

      // Coordinates / distances exceeding safe limits + overflow guard
      assert.throws(
        () =>
          calculateSettingOutFromCoordinates({
            station: { easting: SETTING_OUT_MAX_COORDINATE_MAGNITUDE * 10, northing: 0 },
            target: { easting: 100, northing: 100 },
          }),
        SurveyValidationError
      );
      assert.throws(
        () =>
          calculateSettingOutFromCoordinates({
            station: { easting: Number.MAX_VALUE, northing: 0 },
            target: { easting: 100, northing: 100 },
          }),
        SurveyValidationError
      );
      assert.throws(
        () =>
          calculateSettingOutFromPolar({
            station: { easting: 0, northing: 0 },
            bearingDecimal: 45,
            horizontalDistance: SETTING_OUT_MAX_DISTANCE * 2,
          }),
        SurveyValidationError
      );

      // Unsupported bearing formats (QB or unknown AngleFormat)
      assert.throws(
        () =>
          calculateSettingOutFromPolar({
            station: { easting: 0, northing: 0 },
            bearingSystem: BearingSystem.QB,
            bearingDecimal: 45,
            horizontalDistance: 50,
          }),
        SurveyValidationError
      );
      assert.throws(
        () =>
          calculateSettingOutFromPolar({
            station: { easting: 0, northing: 0 },
            angleFormat: 'GRAD' as AngleFormat,
            bearingDecimal: 50,
            horizontalDistance: 50,
          }),
        SurveyValidationError
      );
      assert.throws(
        () =>
          resolveSettingOutOrientation(
            { easting: 0, northing: 0 },
            { mode: SettingOutOrientationMode.KNOWN_BEARING }
          ),
        SurveyValidationError
      );
    });

    it('handles near-zero floating point residuals cleanly and formats outputs without altering engine Double precision', () => {
      const dir90 = classifyStakeoutDirection(90, 100, -1.2e-15, 100);
      assert.equal(dir90.classification, SettingOutCardinalDirection.EAST);
      assert.equal(dir90.northSouthSign, 0);

      const res = calculateSettingOutFromCoordinates({
        station: { stationId: 'S1', easting: 1000.123456, northing: 2000.654321 },
        target: { pointId: 'T1', easting: 1030.123456, northing: 2040.654321 },
        orientation: {
          mode: SettingOutOrientationMode.KNOWN_BEARING,
          angleFormat: AngleFormat.DMS,
          bearingDms: { degrees: 15, minutes: 30, seconds: 0 },
        },
      });
      // Exact Double retained internally
      assertAlmostEqual(res.horizontalDistance, 50.0, 1e-12);
      assertAlmostEqual(res.targetBearingDegrees!, 36.86989764584402, 1e-12);

      const formatted = formatSettingOutResult(res, {
        coordinatePrecision: 3,
        distancePrecision: 2,
        bearingDecimalPrecision: 2,
      });
      assert.equal(formatted.horizontalDistance, '50.00 m');
      assert.equal(formatted.deltaE, '+30.00 m');
      assert.equal(formatted.deltaN, '+40.00 m');
      assert.equal(formatted.targetBearingDecimal, '36.87°');
      assert.equal(formatted.orientationBearingDecimal, '15.50°');
    });
  });
});
