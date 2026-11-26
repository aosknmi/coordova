import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AdjustmentMethod,
  AngleFormat,
  AngularConvention,
  AngularStatus,
  BearingResult,
  BearingSystem,
  CurveChainageReference,
  DistanceUnit,
  AngularConvertUnit,
  AreaConvertUnit,
  DistanceConvertUnit,
  FORMULA_CATEGORY_INFO,
  FormulaCategory,
  GeographicAxis,
  ParameterEstimationMode,
  Quadrant,
  REPORT_PRECISION_POLICY,
  ReportType,
  SURVEYING_FORMULAS,
  SavedComputation,
  SurveyValidationError,
  TOOL_CATEGORIES,
  TOOL_MODULES,
  FEATURED_TOOLS,
  TRANSFORMATION_METHOD_INFO,
  TransformationMethod,
  TraverseType,
  buildBearingRestoreState,
  calculateAngularCorrections,
  calculateAngularMisclosure,
  calculateBowditchAdjustment,
  calculateCoordinateTransformation,
  calculateCoordinates,
  calculateCurveChainages,
  calculateCurveLength,
  calculateDistanceAndBearing,
  calculateExternalDistance,
  calculateHorizontalCurve,
  calculateLinearMisclosure,
  calculateLongChord,
  calculateMiddleOrdinate,
  calculatePolygonArea,
  calculateRelativePrecision,
  calculateSequentialTraverse,
  calculateTangentLength,
  calculateTransitAdjustment,
  calculateTraverseAdjustment,
  convertAngle,
  convertArea,
  convertCoordinateNotation,
  convertDistance,
  convertPlanarCoordinates,
  decimalToDms,
  degToRad,
  dmsToDecimal,
  exportAdjustmentScheduleToCsv,
  exportCompleteReportToCsv,
  exportPolygonAreaToCsv,
  exportReportTableToCsv,
  exportTransformationToCsv,
  exportTraverseScheduleToCsv,
  formatChainageStation,
  formatConverterNumber,
  formatDms,
  formatFixedClean,
  formatHorizontalCurveResult,
  formatSignedFixed,
  generateSurveyReport,
  generateSurveyReportPdfBytes,
  getFormulaById,
  normalizeWcb,
  parseAreaVerticesCsv,
  parseIntersectionAngleString,
  parseTransformationCsv,
  qbToWcb,
  radToDeg,
  LevellingAdjustmentMethod,
  LevellingClosureStatus,
  LevellingMethod,
  LevellingObservationType,
  LevellingUnit,
  adjustLevelling,
  calculateLevelling,
  formatLevellingResult,
  searchFormulas,
  wcbToQb,
} from './index.ts';
import {
  ReportKeyValueStore,
  createSavedReportObject,
  deleteSavedReport,
  deserializeReports,
  duplicateSavedReport,
  loadSavedReports,
  recordReportExport,
  renameSavedReport,
  saveNewReport,
  serializeReports,
  updateSavedReportMetadata,
} from '../../data/reportStorage.ts';
import {
  FormulaKeyValueStore,
  loadFormulaPrefs,
  recordRecentFormulaAccess,
  toggleFavouriteFormula,
} from '../../data/formulaStorage.ts';

function assertAlmostEqual(actual: number, expected: number, tolerance = 1e-9, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    msg ?? `Expected ${actual} to be within ${tolerance} of ${expected}`
  );
}

describe('Angle Math & Normalization', () => {
  it('converts between degrees and radians accurately', () => {
    assertAlmostEqual(degToRad(0), 0);
    assertAlmostEqual(degToRad(90), Math.PI / 2);
    assertAlmostEqual(degToRad(180), Math.PI);
    assertAlmostEqual(degToRad(270), (3 * Math.PI) / 2);
    assertAlmostEqual(degToRad(360), 2 * Math.PI);
    assertAlmostEqual(radToDeg(Math.PI), 180);
    assertAlmostEqual(radToDeg(Math.PI / 4), 45);
  });

  it('normalizes bearings into [0, 360)', () => {
    assert.equal(normalizeWcb(0), 0);
    assert.equal(normalizeWcb(360), 0);
    assert.equal(normalizeWcb(720), 0);
    assert.equal(normalizeWcb(-45), 315);
    assert.equal(normalizeWcb(-360), 0);
    assert.equal(normalizeWcb(-765), 315);
    assertAlmostEqual(normalizeWcb(405.25), 45.25);
  });

  it('converts DMS to Decimal Degrees including negative and negative-zero degrees', () => {
    const dec = dmsToDecimal(45, 30, 36);
    assertAlmostEqual(dec, 45.51);

    const negDec = dmsToDecimal(-45, 30, 0);
    assertAlmostEqual(negDec, -45.5);

    const negZeroDec = dmsToDecimal(-0, 30, 0);
    assertAlmostEqual(negZeroDec, -0.5);

    const negZeroFlag = dmsToDecimal(0, 30, 0, { allowNegative: true, isNegative: true });
    assertAlmostEqual(negZeroFlag, -0.5);

    const dms = decimalToDms(45.51, 2);
    assert.deepEqual(dms, { sign: 1, degrees: 45, minutes: 30, seconds: 36 });
    assert.equal(formatDms(dms, 2), `45° 30' 36.00"`);
  });

  it('handles DMS rounding carry-over cleanly (no 60 seconds or 60 minutes)', () => {
    const dms = decimalToDms(45 + 59 / 60 + 59.999 / 3600, 2);
    assert.deepEqual(dms, { sign: 1, degrees: 46, minutes: 0, seconds: 0 });
  });

  it('formats signed and unsigned fixed decimals without -0.0000 or +0.0000', () => {
    assert.equal(formatFixedClean(-1e-15, 4), '0.0000');
    assert.equal(formatSignedFixed(1e-15, 4), '0.0000');
    assert.equal(formatSignedFixed(-1e-15, 4), '0.0000');
    assert.equal(formatSignedFixed(70.710678, 3), '+70.711');
    assert.equal(formatSignedFixed(-70.710678, 3), '-70.711');
  });

  it('rejects invalid DMS inputs', () => {
    assert.throws(() => dmsToDecimal(45, 60, 0), SurveyValidationError);
    assert.throws(() => dmsToDecimal(45, -1, 0), SurveyValidationError);
    assert.throws(() => dmsToDecimal(45, 10, 60), SurveyValidationError);
    assert.throws(() => dmsToDecimal(45, 10, -0.5), SurveyValidationError);
    assert.throws(() => dmsToDecimal(45.5, 10, 0), SurveyValidationError);
    assert.throws(() => dmsToDecimal(-0, 30, 0, { allowNegative: false }), SurveyValidationError);
  });
});

describe('Task 4 & Task 5: WCB <-> QB Conversions & Cardinal Boundaries', () => {
  it('verifies N 45° E = 45°, S 45° E = 135°, S 45° W = 225°, N 45° W = 315°', () => {
    // QB -> WCB
    assertAlmostEqual(qbToWcb(Quadrant.NE, 45), 45);
    assertAlmostEqual(qbToWcb(Quadrant.SE, 45), 135);
    assertAlmostEqual(qbToWcb(Quadrant.SW, 45), 225);
    assertAlmostEqual(qbToWcb(Quadrant.NW, 45), 315);

    // WCB -> QB
    const q1 = wcbToQb(45);
    assert.equal(q1.quadrant, Quadrant.NE);
    assert.equal(q1.northSouth, 'N');
    assert.equal(q1.eastWest, 'E');
    assertAlmostEqual(q1.angleDegrees, 45);

    const q2 = wcbToQb(135);
    assert.equal(q2.quadrant, Quadrant.SE);
    assert.equal(q2.northSouth, 'S');
    assert.equal(q2.eastWest, 'E');
    assertAlmostEqual(q2.angleDegrees, 45);

    const q3 = wcbToQb(225);
    assert.equal(q3.quadrant, Quadrant.SW);
    assert.equal(q3.northSouth, 'S');
    assert.equal(q3.eastWest, 'W');
    assertAlmostEqual(q3.angleDegrees, 45);

    const q4 = wcbToQb(315);
    assert.equal(q4.quadrant, Quadrant.NW);
    assert.equal(q4.northSouth, 'N');
    assert.equal(q4.eastWest, 'W');
    assertAlmostEqual(q4.angleDegrees, 45);
  });

  it('handles cardinal boundaries at 0°, 90°, 180°, 270°, and 360°', () => {
    const north = wcbToQb(0);
    assert.equal(north.quadrant, Quadrant.NE);
    assertAlmostEqual(north.angleDegrees, 0);

    const east = wcbToQb(90);
    assert.equal(east.quadrant, Quadrant.NE);
    assertAlmostEqual(east.angleDegrees, 90);

    const south = wcbToQb(180);
    assert.equal(south.quadrant, Quadrant.SE);
    assertAlmostEqual(south.angleDegrees, 0);

    const west = wcbToQb(270);
    assert.equal(west.quadrant, Quadrant.NW);
    assertAlmostEqual(west.angleDegrees, 90);

    const fullCircle = wcbToQb(360);
    assert.equal(fullCircle.quadrant, Quadrant.NE);
    assertAlmostEqual(fullCircle.angleDegrees, 0);

    assertAlmostEqual(qbToWcb(Quadrant.NE, 0), 0);
    assertAlmostEqual(qbToWcb(Quadrant.NE, 90), 90);
    assertAlmostEqual(qbToWcb(Quadrant.SE, 90), 90);
    assertAlmostEqual(qbToWcb(Quadrant.SE, 0), 180);
    assertAlmostEqual(qbToWcb(Quadrant.SW, 0), 180);
    assertAlmostEqual(qbToWcb(Quadrant.SW, 90), 270);
    assertAlmostEqual(qbToWcb(Quadrant.NW, 90), 270);
    assertAlmostEqual(qbToWcb(Quadrant.NW, 0), 0);
  });

  it('rejects invalid QB angles outside [0°, 90°]', () => {
    assert.throws(() => qbToWcb(Quadrant.NE, 90.01), SurveyValidationError);
    assert.throws(() => qbToWcb(Quadrant.SW, -1), SurveyValidationError);
  });
});

describe('Task 2 & Task 5: Forward Coordinate Calculator — All 4 Quadrants & Boundaries', () => {
  const startE = 500000;
  const startN = 800000;
  const dist = 100;

  it('computes exact expected coordinates for 45°, 135°, 225°, 315° from (500000, 800000), D=100m', () => {
    const cases = [
      { bearing: 45, expE: 500070.711, expN: 800070.711, expDepSign: 1, expLatSign: 1 },
      { bearing: 135, expE: 500070.711, expN: 799929.289, expDepSign: 1, expLatSign: -1 },
      { bearing: 225, expE: 499929.289, expN: 799929.289, expDepSign: -1, expLatSign: -1 },
      { bearing: 315, expE: 499929.289, expN: 800070.711, expDepSign: -1, expLatSign: 1 },
    ];

    for (const c of cases) {
      const res = calculateCoordinates({
        startStation: 'CTRL-01',
        targetStation: `TP-${c.bearing}`,
        startEasting: startE,
        startNorthing: startN,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: c.bearing,
        distance: dist,
      });

      assert.equal(Number(res.newEasting.toFixed(3)), c.expE);
      assert.equal(Number(res.newNorthing.toFixed(3)), c.expN);
      assert.equal(Math.sign(res.departure), c.expDepSign);
      assert.equal(Math.sign(res.latitude), c.expLatSign);
    }
  });

  it('computes cardinal boundary cases at 0°, 90°, 180°, 270°, 360° from (500000, 800000), D=100m', () => {
    const boundaries = [
      { bearing: 0, expE: 500000, expN: 800100, normWcb: 0 },
      { bearing: 90, expE: 500100, expN: 800000, normWcb: 90 },
      { bearing: 180, expE: 500000, expN: 799900, normWcb: 180 },
      { bearing: 270, expE: 499900, expN: 800000, normWcb: 270 },
      { bearing: 360, expE: 500000, expN: 800100, normWcb: 0 },
    ];

    for (const b of boundaries) {
      const res = calculateCoordinates({
        startStation: 'CTRL-01',
        startEasting: startE,
        startNorthing: startN,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: b.bearing,
        distance: dist,
      });
      assertAlmostEqual(res.wcbDegrees, b.normWcb, 1e-12);
      assertAlmostEqual(res.newEasting, b.expE, 1e-9);
      assertAlmostEqual(res.newNorthing, b.expN, 1e-9);
    }
  });

  it('computes QB and DMS inputs accurately across quadrants', () => {
    const se = calculateCoordinates({
      startStation: 'S1',
      startEasting: 500,
      startNorthing: 500,
      bearingSystem: BearingSystem.QB,
      angleFormat: AngleFormat.DECIMAL,
      quadrant: Quadrant.SE,
      bearingDecimal: 30,
      distance: 100,
    });
    assertAlmostEqual(se.wcbDegrees, 150);
    assertAlmostEqual(se.departure, 50);
    assertAlmostEqual(se.latitude, -86.60254037844386);

    const sw = calculateCoordinates({
      startStation: 'S1',
      startEasting: 500,
      startNorthing: 500,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DMS,
      bearingDms: { degrees: 210, minutes: 0, seconds: 0 },
      distance: 100,
    });
    assertAlmostEqual(sw.wcbDegrees, 210);
    assertAlmostEqual(sw.departure, -50);
    assertAlmostEqual(sw.latitude, -86.60254037844386);

    const nw = calculateCoordinates({
      startStation: 'S1',
      startEasting: 500,
      startNorthing: 500,
      bearingSystem: BearingSystem.QB,
      angleFormat: AngleFormat.DMS,
      quadrant: Quadrant.NW,
      bearingDms: { degrees: 60, minutes: 0, seconds: 0 },
      distance: 100,
    });
    assertAlmostEqual(nw.wcbDegrees, 300);
    assertAlmostEqual(nw.departure, -86.60254037844386);
    assertAlmostEqual(nw.latitude, 50);
  });

  it('rejects empty station name, negative distance, and out-of-range bearings', () => {
    assert.throws(
      () =>
        calculateCoordinates({
          startStation: '   ',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          bearingDecimal: 45,
          distance: 10,
        }),
      SurveyValidationError
    );

    assert.throws(
      () =>
        calculateCoordinates({
          startStation: 'A1',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          bearingDecimal: 45,
          distance: -5,
        }),
      SurveyValidationError
    );

    assert.throws(
      () =>
        calculateCoordinates({
          startStation: 'A1',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          bearingDecimal: 361,
          distance: 50,
        }),
      SurveyValidationError
    );
  });
});

describe('Task 3 & Task 5: Inverse Coordinate (Distance & Bearing) Calculator', () => {
  it('inverts the four quadrant coordinates back to 45°, 135°, 225°, 315° and 100m distance', () => {
    const delta = 100 * Math.SQRT1_2;
    const inverseCases = [
      { eb: 500000 + delta, nb: 800000 + delta, expWcb: 45, expQuad: Quadrant.NE },
      { eb: 500000 + delta, nb: 800000 - delta, expWcb: 135, expQuad: Quadrant.SE },
      { eb: 500000 - delta, nb: 800000 - delta, expWcb: 225, expQuad: Quadrant.SW },
      { eb: 500000 - delta, nb: 800000 + delta, expWcb: 315, expQuad: Quadrant.NW },
    ];

    for (const ic of inverseCases) {
      const res = calculateDistanceAndBearing({
        eastingA: 500000,
        northingA: 800000,
        eastingB: ic.eb,
        northingB: ic.nb,
      });
      assertAlmostEqual(res.distance, 100, 1e-9);
      assertAlmostEqual(res.wcbDegrees, ic.expWcb, 1e-9);
      assert.equal(res.qb.quadrant, ic.expQuad);
      assertAlmostEqual(res.qb.angleDegrees, 45, 1e-9);
    }
  });

  it('computes cardinal inverse boundaries at 0°, 90°, 180°, 270°', () => {
    const north = calculateDistanceAndBearing({
      eastingA: 500000,
      northingA: 800000,
      eastingB: 500000,
      northingB: 800100,
    });
    assertAlmostEqual(north.wcbDegrees, 0);
    assertAlmostEqual(north.distance, 100);

    const east = calculateDistanceAndBearing({
      eastingA: 500000,
      northingA: 800000,
      eastingB: 500100,
      northingB: 800000,
    });
    assertAlmostEqual(east.wcbDegrees, 90);
    assertAlmostEqual(east.distance, 100);

    const south = calculateDistanceAndBearing({
      eastingA: 500000,
      northingA: 800000,
      eastingB: 500000,
      northingB: 799900,
    });
    assertAlmostEqual(south.wcbDegrees, 180);
    assertAlmostEqual(south.distance, 100);

    const west = calculateDistanceAndBearing({
      eastingA: 500000,
      northingA: 800000,
      eastingB: 499900,
      northingB: 800000,
    });
    assertAlmostEqual(west.wcbDegrees, 270);
    assertAlmostEqual(west.distance, 100);
  });

  it('round-trips arbitrary DMS forward coordinates through inverse calculation', () => {
    const forward = calculateCoordinates({
      startStation: 'STN-A',
      targetStation: 'STN-B',
      startEasting: 354120.55,
      startNorthing: 712480.12,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DMS,
      bearingDms: { degrees: 247, minutes: 18, seconds: 42.5 },
      distance: 184.675,
    });
    const inverse = calculateDistanceAndBearing({
      eastingA: forward.startEasting,
      northingA: forward.startNorthing,
      eastingB: forward.newEasting,
      northingB: forward.newNorthing,
    });
    assertAlmostEqual(inverse.distance, 184.675, 1e-8);
    assertAlmostEqual(inverse.wcbDegrees, forward.wcbDegrees, 1e-8);
  });

  it('throws validation error for coincident points', () => {
    assert.throws(
      () =>
        calculateDistanceAndBearing({
          eastingA: 500000,
          northingA: 800000,
          eastingB: 500000,
          northingB: 800000,
        }),
      SurveyValidationError
    );
  });
});

describe('Module 4: Sequential Traverse Computation', () => {
  it('propagates coordinates sequentially across A -> B -> C -> D -> E with WCB & cardinal bearings', () => {
    const res = calculateSequentialTraverse({
      traverseName: 'Highway Control Run',
      startStation: 'A',
      startEasting: 500000,
      startNorthing: 800000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      legs: [
        { fromStation: 'A', toStation: 'B', bearingDecimal: 45, distance: 100 },
        { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 200 },
        { fromStation: 'C', toStation: 'D', bearingDecimal: 180, distance: 150 },
        { fromStation: 'D', toStation: 'E', bearingDecimal: 270, distance: 100 },
      ],
    });

    const d = 100 * Math.SQRT1_2; // 70.71067811865476
    assert.equal(res.legs.length, 4);
    assert.equal(res.schedule.length, 5);
    assert.equal(res.isClosedLoop, false);
    assertAlmostEqual(res.totalDistanceMetres, 550, 1e-9);

    // Station B
    assertAlmostEqual(res.legs[0].departure, d, 1e-9);
    assertAlmostEqual(res.legs[0].latitude, d, 1e-9);
    assertAlmostEqual(res.legs[0].resultingEasting, 500000 + d, 1e-9);
    assertAlmostEqual(res.legs[0].resultingNorthing, 800000 + d, 1e-9);

    // Station C (must build on B, not A)
    assertAlmostEqual(res.legs[1].departure, 200, 1e-9);
    assertAlmostEqual(res.legs[1].latitude, 0, 1e-9);
    assertAlmostEqual(res.legs[1].resultingEasting, 500200 + d, 1e-9);
    assertAlmostEqual(res.legs[1].resultingNorthing, 800000 + d, 1e-9);

    // Station D (must build on C)
    assertAlmostEqual(res.legs[2].departure, 0, 1e-9);
    assertAlmostEqual(res.legs[2].latitude, -150, 1e-9);
    assertAlmostEqual(res.legs[2].resultingEasting, 500200 + d, 1e-9);
    assertAlmostEqual(res.legs[2].resultingNorthing, 799850 + d, 1e-9);

    // Station E (must build on D)
    assertAlmostEqual(res.legs[3].departure, -100, 1e-9);
    assertAlmostEqual(res.legs[3].latitude, 0, 1e-9);
    assertAlmostEqual(res.legs[3].resultingEasting, 500100 + d, 1e-9);
    assertAlmostEqual(res.legs[3].resultingNorthing, 799850 + d, 1e-9);

    // Schedule check (Station A -> E)
    assert.equal(res.schedule[0].station, 'A');
    assert.equal(res.schedule[0].latitude, null);
    assert.equal(res.schedule[4].station, 'E');
    assertAlmostEqual(res.schedule[4].easting, 500100 + d, 1e-9);
    assertAlmostEqual(res.schedule[4].northing, 799850 + d, 1e-9);
  });

  it('supports closed-loop QB traverse across all 4 quadrants and returns to start with ~0 misclosure', () => {
    const res = calculateSequentialTraverse({
      traverseName: 'Closed Diamond Loop',
      startStation: 'BM-01',
      startEasting: 1000,
      startNorthing: 2000,
      bearingSystem: BearingSystem.QB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      legs: [
        { fromStation: 'BM-01', toStation: 'P2', quadrant: Quadrant.NE, bearingDecimal: 45, distance: 100 },
        { fromStation: 'P2', toStation: 'P3', quadrant: Quadrant.SE, bearingDecimal: 45, distance: 100 },
        { fromStation: 'P3', toStation: 'P4', quadrant: Quadrant.SW, bearingDecimal: 45, distance: 100 },
        { fromStation: 'P4', toStation: 'BM-01', quadrant: Quadrant.NW, bearingDecimal: 45, distance: 100 },
      ],
    });

    assert.equal(res.isClosedLoop, true);
    assertAlmostEqual(res.closingMisclosure, 0, 1e-9);
    assertAlmostEqual(res.sumLatitude, 0, 1e-9);
    assertAlmostEqual(res.sumDeparture, 0, 1e-9);
    assertAlmostEqual(res.schedule[4].easting, 1000, 1e-9);
    assertAlmostEqual(res.schedule[4].northing, 2000, 1e-9);
  });

  it('converts kilometre distances consistently and handles DMS bearings', () => {
    const resKm = calculateSequentialTraverse({
      traverseName: 'Baseline Km',
      startStation: 'S1',
      startEasting: 500000,
      startNorthing: 800000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DMS,
      distanceUnit: DistanceUnit.KILOMETRES,
      legs: [
        {
          fromStation: 'S1',
          toStation: 'S2',
          bearingDms: { degrees: 30, minutes: 0, seconds: 0 },
          distance: 0.25,
        },
      ],
    });

    assertAlmostEqual(resKm.totalDistanceMetres, 250, 1e-9);
    assertAlmostEqual(resKm.legs[0].departure, 125, 1e-9);
    assertAlmostEqual(resKm.legs[0].latitude, 250 * Math.cos(degToRad(30)), 1e-9);
    assertAlmostEqual(resKm.legs[0].resultingEasting, 500125, 1e-9);
  });

  it('emits a warning on zero-distance leg without corrupting coordinates', () => {
    const res = calculateSequentialTraverse({
      traverseName: 'Zero Distance Check',
      startStation: 'A',
      startEasting: 100,
      startNorthing: 200,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      legs: [
        { fromStation: 'A', toStation: 'B', bearingDecimal: 90, distance: 0 },
        { fromStation: 'B', toStation: 'C', bearingDecimal: 0, distance: 50 },
      ],
    });

    assert.equal(res.warnings.length, 1);
    assertAlmostEqual(res.legs[0].resultingEasting, 100, 1e-9);
    assertAlmostEqual(res.legs[0].resultingNorthing, 200, 1e-9);
    assertAlmostEqual(res.legs[1].resultingEasting, 100, 1e-9);
    assertAlmostEqual(res.legs[1].resultingNorthing, 250, 1e-9);
  });

  it('rejects disconnected legs, duplicate intermediate stations, negative distances, and invalid bearings', () => {
    // Disconnected chain
    assert.throws(
      () =>
        calculateSequentialTraverse({
          traverseName: 'Broken Chain',
          startStation: 'A',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          distanceUnit: DistanceUnit.METRES,
          legs: [
            { fromStation: 'A', toStation: 'B', bearingDecimal: 45, distance: 50 },
            { fromStation: 'X', toStation: 'C', bearingDecimal: 90, distance: 50 },
          ],
        }),
      SurveyValidationError
    );

    // Duplicate intermediate station (returning to B instead of start A)
    assert.throws(
      () =>
        calculateSequentialTraverse({
          traverseName: 'Dup Intermediate',
          startStation: 'A',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          distanceUnit: DistanceUnit.METRES,
          legs: [
            { fromStation: 'A', toStation: 'B', bearingDecimal: 45, distance: 50 },
            { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 50 },
            { fromStation: 'C', toStation: 'B', bearingDecimal: 180, distance: 50 },
          ],
        }),
      SurveyValidationError
    );

    // Negative distance
    assert.throws(
      () =>
        calculateSequentialTraverse({
          traverseName: 'Neg Dist',
          startStation: 'A',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          distanceUnit: DistanceUnit.METRES,
          legs: [{ fromStation: 'A', toStation: 'B', bearingDecimal: 45, distance: -10 }],
        }),
      SurveyValidationError
    );

    // Invalid WCB > 360
    assert.throws(
      () =>
        calculateSequentialTraverse({
          traverseName: 'Bad Bearing',
          startStation: 'A',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          distanceUnit: DistanceUnit.METRES,
          legs: [{ fromStation: 'A', toStation: 'B', bearingDecimal: 380, distance: 10 }],
        }),
      SurveyValidationError
    );
  });

  it('exports coordinate schedule to clean 4-decimal CSV', () => {
    const res = calculateSequentialTraverse({
      traverseName: 'CSV Check',
      startStation: 'A',
      startEasting: 500000,
      startNorthing: 800000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      legs: [{ fromStation: 'A', toStation: 'B', bearingDecimal: 90, distance: 125.5 }],
    });

    const csv = exportTraverseScheduleToCsv(res);
    const lines = csv.split('\n');
    assert.equal(lines[0], 'Station,Easting (m),Northing (m),Latitude (m),Departure (m)');
    assert.equal(lines[1], 'A,500000.0000,800000.0000,,');
    assert.equal(lines[2], 'B,500125.5000,800000.0000,0.0000,125.5000');
  });
});

describe('Module 5: Traverse Adjustment (Angular, Linear, Bowditch, Transit)', () => {
  it('1 & 11. Handles a closed traverse with zero linear misclosure without division by zero', () => {
    const res = calculateTraverseAdjustment({
      projectName: 'Exact Square Loop',
      traverseType: TraverseType.CLOSED,
      startStation: 'A',
      startEasting: 1000,
      startNorthing: 2000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      adjustmentMethod: AdjustmentMethod.BOWDITCH,
      hasAngularObservations: false,
      legs: [
        { fromStation: 'A', toStation: 'B', bearingDecimal: 0, distance: 100 },
        { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 100 },
        { fromStation: 'C', toStation: 'D', bearingDecimal: 180, distance: 100 },
        { fromStation: 'D', toStation: 'A', bearingDecimal: 270, distance: 100 },
      ],
    });

    assert.equal(res.angularStage.status, AngularStatus.NOT_PERFORMED);
    assertAlmostEqual(res.linearMisclosure.totalLengthMetres, 400);
    assertAlmostEqual(res.linearMisclosure.linearMisclosure, 0);
    assert.equal(res.relativePrecision.isZeroMisclosure, true);
    assert.equal(res.relativePrecision.denominator, null);
    assert.equal(res.bowditch.applicable, true);
    assert.equal(res.transit.applicable, true);
    assert.equal(res.bowditch.closureVerified, true);
    assertAlmostEqual(res.bowditch.finalAdjustedEasting, 1000);
    assertAlmostEqual(res.bowditch.finalAdjustedNorthing, 2000);
  });

  it('2, 3, 4, 9 & 14. Computes linear misclosure, Bowditch, Transit, and verifies closure on non-zero closed traverse', () => {
    const res = calculateTraverseAdjustment({
      projectName: 'Parcel 14 Perimeter',
      traverseType: TraverseType.CLOSED,
      startStation: 'A',
      startEasting: 1000,
      startNorthing: 2000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      adjustmentMethod: AdjustmentMethod.BOWDITCH,
      hasAngularObservations: false,
      legs: [
        { fromStation: 'A', toStation: 'B', bearingDecimal: 0, distance: 100 },
        { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 200 },
        { fromStation: 'C', toStation: 'D', bearingDecimal: 180, distance: 100.4 },
        { fromStation: 'D', toStation: 'A', bearingDecimal: 270, distance: 199.6 },
      ],
    });

    // Linear Misclosure & Relative Precision
    assertAlmostEqual(res.linearMisclosure.totalLengthMetres, 600);
    assertAlmostEqual(res.linearMisclosure.misclosureLatitude, -0.4);
    assertAlmostEqual(res.linearMisclosure.misclosureDeparture, 0.4);
    assertAlmostEqual(res.linearMisclosure.linearMisclosure, Math.hypot(-0.4, 0.4));
    assertAlmostEqual(
      res.relativePrecision.denominator as number,
      600 / Math.hypot(-0.4, 0.4),
      1e-9
    );

    // Bowditch (Compass) Rule: C_lat = +0.4*(L_i/600), C_dep = -0.4*(L_i/600)
    assert.equal(res.bowditch.applicable, true);
    assertAlmostEqual(res.bowditch.rows[0].latitudeCorrection, 0.4 * (100 / 600));
    assertAlmostEqual(res.bowditch.rows[0].departureCorrection, -0.4 * (100 / 600));
    assertAlmostEqual(res.bowditch.rows[1].latitudeCorrection, 0.4 * (200 / 600));
    assertAlmostEqual(res.bowditch.rows[1].departureCorrection, -0.4 * (200 / 600));
    assertAlmostEqual(res.bowditch.sumLatitudeCorrection, 0.4);
    assertAlmostEqual(res.bowditch.sumDepartureCorrection, -0.4);
    assert.equal(res.bowditch.closureVerified, true);
    assertAlmostEqual(res.bowditch.finalAdjustedEasting, 1000);
    assertAlmostEqual(res.bowditch.finalAdjustedNorthing, 2000);

    // Verify sequential adjusted coordinates (Bowditch Station B & C)
    assertAlmostEqual(res.bowditch.schedule[1].adjustedEasting, 1000 - 0.4 / 6);
    assertAlmostEqual(res.bowditch.schedule[1].adjustedNorthing, 2100 + 0.4 / 6);
    assertAlmostEqual(res.bowditch.schedule[2].adjustedEasting, 1200 - 0.4 * 0.5);
    assertAlmostEqual(res.bowditch.schedule[2].adjustedNorthing, 2100 + 0.4 * 0.5);

    // Transit Rule: sum|Lat| = 200.4, sum|Dep| = 399.6
    assert.equal(res.transit.applicable, true);
    assertAlmostEqual(res.transit.rows[0].latitudeCorrection, 0.4 * (100 / 200.4));
    assertAlmostEqual(res.transit.rows[0].departureCorrection, 0);
    assertAlmostEqual(res.transit.rows[1].latitudeCorrection, 0);
    assertAlmostEqual(res.transit.rows[1].departureCorrection, -0.4 * (200 / 399.6));
    assertAlmostEqual(res.transit.rows[2].latitudeCorrection, 0.4 * (100.4 / 200.4));
    assertAlmostEqual(res.transit.rows[3].departureCorrection, -0.4 * (199.6 / 399.6));
    assertAlmostEqual(res.transit.sumLatitudeCorrection, 0.4);
    assertAlmostEqual(res.transit.sumDepartureCorrection, -0.4);
    assert.equal(res.transit.closureVerified, true);
    assertAlmostEqual(res.transit.finalAdjustedEasting, 1000);
    assertAlmostEqual(res.transit.finalAdjustedNorthing, 2000);
  });

  it('5, 6 & 8. Computes closed polygon angular misclosure, equal corrections, recomputed bearings, and linear adjustment', () => {
    const res = calculateTraverseAdjustment({
      projectName: 'Closed Angular Polygon',
      traverseType: TraverseType.CLOSED,
      startStation: 'A',
      startEasting: 500000,
      startNorthing: 800000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      adjustmentMethod: AdjustmentMethod.BOWDITCH,
      hasAngularObservations: true,
      angularConvention: AngularConvention.CLOCKWISE_INTERIOR,
      observedAngles: [
        { station: 'A', angleDecimal: 90.02 },
        { station: 'B', angleDecimal: 90.02 },
        { station: 'C', angleDecimal: 90.02 },
        { station: 'D', angleDecimal: 90.02 },
      ],
      legs: [
        { fromStation: 'A', toStation: 'B', bearingDecimal: 0, distance: 100 },
        // Intentionally stale/unadjusted input bearings on legs 2-4; stage 1 must recompute from A->B + corrected angles
        { fromStation: 'B', toStation: 'C', bearingDecimal: 89, distance: 100 },
        { fromStation: 'C', toStation: 'D', bearingDecimal: 179, distance: 100 },
        { fromStation: 'D', toStation: 'A', bearingDecimal: 269, distance: 100 },
      ],
    });

    assert.equal(res.angularStage.status, AngularStatus.ADJUSTED);
    assertAlmostEqual(res.angularStage.observedSumDegrees as number, 360.08);
    assertAlmostEqual(res.angularStage.theoreticalSumDegrees as number, 360);
    assertAlmostEqual(res.angularStage.angularMisclosureDegrees as number, 0.08);
    assert.equal(res.angularStage.isWeighted, false);

    for (const row of res.angularStage.corrections) {
      assertAlmostEqual(row.correctionDegrees, -0.02);
      assertAlmostEqual(row.correctedAngleDegrees, 90);
    }

    assertAlmostEqual(res.angularStage.recomputedLegWcbDegrees[0], 0);
    assertAlmostEqual(res.angularStage.recomputedLegWcbDegrees[1], 90);
    assertAlmostEqual(res.angularStage.recomputedLegWcbDegrees[2], 180);
    assertAlmostEqual(res.angularStage.recomputedLegWcbDegrees[3], 270);
    assertAlmostEqual(res.linearMisclosure.linearMisclosure, 0);
  });

  it('7. Applies inverse-weight proportional angular corrections when weights are supplied and rejects partial weights', () => {
    const weighted = calculateAngularCorrections({
      stations: ['A', 'B', 'C'],
      observedAnglesDegrees: [60.02, 60.02, 60.02],
      angularMisclosureDegrees: 0.06,
      weights: [1, 2, 2], // invWeights: [1, 0.5, 0.5], sum = 2 -> shares: [0.5, 0.25, 0.25]
    });

    assert.equal(weighted.isWeighted, true);
    assertAlmostEqual(weighted.rows[0].correctionDegrees, -0.03);
    assertAlmostEqual(weighted.rows[1].correctionDegrees, -0.015);
    assertAlmostEqual(weighted.rows[2].correctionDegrees, -0.015);

    assert.throws(
      () =>
        calculateAngularCorrections({
          stations: ['A', 'B', 'C'],
          observedAnglesDegrees: [60.02, 60.02, 60.02],
          angularMisclosureDegrees: 0.06,
          weights: [1, null, 2],
        }),
      SurveyValidationError
    );
  });

  it('10. Adjusts a Link Traverse against known opening/closing bearings and ending control coordinates', () => {
    const res = calculateTraverseAdjustment({
      projectName: 'Corridor Link Traverse',
      traverseType: TraverseType.LINK,
      startStation: 'BM-1',
      startEasting: 500000,
      startNorthing: 800000,
      endControlStation: 'BM-2',
      endControlEasting: 500200,
      endControlNorthing: 800100,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      adjustmentMethod: AdjustmentMethod.BOWDITCH,
      hasAngularObservations: true,
      angularConvention: AngularConvention.ANGLES_TO_RIGHT,
      openingControlBearingWcb: 0,
      closingControlBearingWcb: 90,
      // Az(RO->BM1)=0 => backsight=180; +270 => Leg1=90; +90 => Leg2=0; +270 => Close=90
      // Add +0.03° total angular error (+0.01° per angle)
      observedAngles: [
        { station: 'BM-1', angleDecimal: 270.01 },
        { station: 'T1', angleDecimal: 90.01 },
        { station: 'BM-2', angleDecimal: 270.01 },
      ],
      legs: [
        { fromStation: 'BM-1', toStation: 'T1', bearingDecimal: 90, distance: 200.2 },
        { fromStation: 'T1', toStation: 'BM-2', bearingDecimal: 0, distance: 99.8 },
      ],
    });

    assert.equal(res.angularStage.status, AngularStatus.ADJUSTED);
    assertAlmostEqual(res.angularStage.angularMisclosureDegrees as number, 0.03);
    assertAlmostEqual(res.angularStage.recomputedLegWcbDegrees[0], 90);
    assertAlmostEqual(res.angularStage.recomputedLegWcbDegrees[1], 0);
    assertAlmostEqual(res.linearMisclosure.misclosureDeparture, 0.2);
    assertAlmostEqual(res.linearMisclosure.misclosureLatitude, -0.2);
    assert.equal(res.bowditch.closureVerified, true);
    assertAlmostEqual(res.bowditch.finalAdjustedEasting, 500200);
    assertAlmostEqual(res.bowditch.finalAdjustedNorthing, 800100);
  });

  it('12. Handles zero denominators safely in Transit Rule and explains mathematical limitation', () => {
    // Purely East-West link traverse with non-zero Latitude misclosure => sum|Lat| = 0
    const res = calculateTraverseAdjustment({
      projectName: 'East-West Baseline Link',
      traverseType: TraverseType.LINK,
      startStation: 'CTRL-W',
      startEasting: 1000,
      startNorthing: 5000,
      endControlStation: 'CTRL-E',
      endControlEasting: 1200,
      endControlNorthing: 5000.2,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      adjustmentMethod: AdjustmentMethod.TRANSIT,
      hasAngularObservations: false,
      legs: [
        { fromStation: 'CTRL-W', toStation: 'TP-1', bearingDecimal: 90, distance: 100 },
        { fromStation: 'TP-1', toStation: 'CTRL-E', bearingDecimal: 90, distance: 100 },
      ],
    });

    assert.equal(res.bowditch.applicable, true);
    assert.equal(res.transit.applicable, false);
    assert.ok(res.transit.limitationReason && res.transit.limitationReason.includes('Σ|Latitude| = 0'));
    assert.equal(res.activeAdjustment.applicable, false);
  });

  it('13. Rejects open traverses marked as closed, incomplete link controls, negative distances, and exports 10-column CSV', () => {
    // Open traverse masquerading as CLOSED
    assert.throws(
      () =>
        calculateTraverseAdjustment({
          projectName: 'Open Run',
          traverseType: TraverseType.CLOSED,
          startStation: 'A',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          distanceUnit: DistanceUnit.METRES,
          adjustmentMethod: AdjustmentMethod.BOWDITCH,
          hasAngularObservations: false,
          legs: [
            { fromStation: 'A', toStation: 'B', bearingDecimal: 45, distance: 50 },
            { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 50 },
          ],
        }),
      SurveyValidationError
    );

    // LINK missing ending coordinates
    assert.throws(
      () =>
        calculateTraverseAdjustment({
          projectName: 'Missing Link End',
          traverseType: TraverseType.LINK,
          startStation: 'A',
          startEasting: 100,
          startNorthing: 200,
          endControlStation: 'C',
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          distanceUnit: DistanceUnit.METRES,
          adjustmentMethod: AdjustmentMethod.BOWDITCH,
          hasAngularObservations: false,
          legs: [
            { fromStation: 'A', toStation: 'B', bearingDecimal: 45, distance: 50 },
            { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 50 },
          ],
        }),
      SurveyValidationError
    );

    // Negative distance
    assert.throws(
      () =>
        calculateTraverseAdjustment({
          projectName: 'Negative Dist',
          traverseType: TraverseType.CLOSED,
          startStation: 'A',
          startEasting: 100,
          startNorthing: 200,
          bearingSystem: BearingSystem.WCB,
          angleFormat: AngleFormat.DECIMAL,
          distanceUnit: DistanceUnit.METRES,
          adjustmentMethod: AdjustmentMethod.BOWDITCH,
          hasAngularObservations: false,
          legs: [
            { fromStation: 'A', toStation: 'B', bearingDecimal: 0, distance: -10 },
            { fromStation: 'B', toStation: 'A', bearingDecimal: 180, distance: 10 },
          ],
        }),
      SurveyValidationError
    );

    // 10-column CSV export check
    const valid = calculateTraverseAdjustment({
      projectName: 'CSV Adjusted',
      traverseType: TraverseType.CLOSED,
      startStation: 'A',
      startEasting: 1000,
      startNorthing: 2000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      adjustmentMethod: AdjustmentMethod.BOWDITCH,
      hasAngularObservations: false,
      legs: [
        { fromStation: 'A', toStation: 'B', bearingDecimal: 0, distance: 100 },
        { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 100 },
        { fromStation: 'C', toStation: 'D', bearingDecimal: 180, distance: 100 },
        { fromStation: 'D', toStation: 'A', bearingDecimal: 270, distance: 100 },
      ],
    });
    const csvLines = exportAdjustmentScheduleToCsv(valid).split('\n');
    assert.equal(csvLines.length, 6);
    assert.ok(csvLines[0].includes('Adjusted Easting (m),Adjusted Northing (m)'));
  });
});

function createMemoryStore(): ReportKeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function buildModule6Fixtures() {
  const coordRes = calculateCoordinates({
    startStation: 'BM-01',
    targetStation: 'TP-01',
    startEasting: 500000,
    startNorthing: 800000,
    bearingSystem: BearingSystem.WCB,
    angleFormat: AngleFormat.DECIMAL,
    bearingDecimal: 45,
    distance: 100,
  });
  const coordComp: SavedComputation = {
    id: 'comp-coord-1',
    projectId: 'proj-alpha',
    type: 'COORDINATE',
    createdAt: '2026-11-10T08:00:00.000Z',
    result: coordRes,
  };

  const distRes = calculateDistanceAndBearing({
    pointAName: 'TP-01',
    pointBName: 'TP-02',
    eastingA: 500070.7107,
    northingA: 800070.7107,
    eastingB: 500270.7107,
    northingB: 800070.7107,
  });
  const distComp: SavedComputation = {
    id: 'comp-dist-1',
    projectId: 'proj-alpha',
    type: 'DISTANCE',
    createdAt: '2026-11-10T08:15:00.000Z',
    result: distRes,
  };

  const bearingComp: SavedComputation = {
    id: 'comp-brg-1',
    projectId: 'proj-alpha',
    type: 'BEARING',
    createdAt: '2026-11-10T08:20:00.000Z',
    result: {
      mode: 'WCB_TO_QB',
      label: 'WCB -> QB',
      inputDisplay: '135.000000°',
      primaryLabel: 'Quadrantal Bearing',
      primaryValue: `S 45° 00' 00.00" E`,
      decimalDegrees: 135,
      normalizedWcbDegrees: 135,
      normalizedWcbDms: { sign: 1, degrees: 135, minutes: 0, seconds: 0 },
      qb: wcbToQb(135),
    },
  };

  const travInput = {
    traverseName: 'Corridor Control Run',
    startStation: 'STN-A',
    startEasting: 1000,
    startNorthing: 2000,
    bearingSystem: BearingSystem.WCB,
    angleFormat: AngleFormat.DECIMAL,
    distanceUnit: DistanceUnit.METRES,
    legs: [
      { fromStation: 'STN-A', toStation: 'STN-B', bearingDecimal: 0, distance: 100 },
      { fromStation: 'STN-B', toStation: 'STN-C', bearingDecimal: 90, distance: 200 },
    ],
  };
  const travComp: SavedComputation = {
    id: 'comp-trav-1',
    projectId: 'proj-alpha',
    type: 'TRAVERSE',
    createdAt: '2026-11-10T09:00:00.000Z',
    input: travInput,
    result: calculateSequentialTraverse(travInput),
  };

  const adjInput = {
    projectName: 'Parcel 14 Closure',
    traverseType: TraverseType.CLOSED,
    startStation: 'A',
    startEasting: 1000,
    startNorthing: 2000,
    bearingSystem: BearingSystem.WCB,
    angleFormat: AngleFormat.DECIMAL,
    distanceUnit: DistanceUnit.METRES,
    adjustmentMethod: AdjustmentMethod.BOWDITCH,
    hasAngularObservations: true,
    angularConvention: AngularConvention.CLOCKWISE_INTERIOR,
    observedAngles: [
      { station: 'A', angleDecimal: 90.02 },
      { station: 'B', angleDecimal: 90.02 },
      { station: 'C', angleDecimal: 90.02 },
      { station: 'D', angleDecimal: 90.02 },
    ],
    legs: [
      { fromStation: 'A', toStation: 'B', bearingDecimal: 0, distance: 100 },
      { fromStation: 'B', toStation: 'C', bearingDecimal: 90, distance: 200 },
      { fromStation: 'C', toStation: 'D', bearingDecimal: 180, distance: 100.4 },
      { fromStation: 'D', toStation: 'A', bearingDecimal: 270, distance: 199.6 },
    ],
  };
  const adjComp: SavedComputation = {
    id: 'comp-adj-1',
    projectId: 'proj-alpha',
    type: 'TRAVERSE_ADJUSTMENT',
    createdAt: '2026-11-10T10:00:00.000Z',
    input: adjInput,
    result: calculateTraverseAdjustment(adjInput),
  };

  return { coordComp, distComp, bearingComp, travComp, adjComp };
}

describe('Module 6: Survey Reports and Document Generation (12 Scenarios)', () => {
  it('1. Coordinate Computation Report generation builds accurate sections and tables', () => {
    const { coordComp } = buildModule6Fixtures();
    const report = generateSurveyReport({
      reportType: ReportType.COORDINATE_COMPUTATION,
      metadata: {
        reportTitle: 'BM-01 Forward Stakeout',
        projectTitle: 'Campus Ring Control',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [coordComp],
      generationDateIso: '2026-11-14T12:00:00.000Z',
    });

    assert.equal(report.reportTitle, 'BM-01 Forward Stakeout');
    assert.equal(report.reportType, ReportType.COORDINATE_COMPUTATION);
    assert.equal(report.observationTables.length, 1);
    assert.equal(report.resultTables.length, 1);
    assert.equal(report.diagrams.length, 1);
    assert.equal(report.diagrams[0].hasAdjustmentOverlay, false);
    assert.equal(report.sourceTraceability[0].computationId, 'comp-coord-1');
  });

  it('2. Sequential Traverse Report generation preserves unadjusted schedule and diagram', () => {
    const { travComp } = buildModule6Fixtures();
    const report = generateSurveyReport({
      reportType: ReportType.SEQUENTIAL_TRAVERSE,
      metadata: {
        reportTitle: 'Corridor Control Traverse Report',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [travComp],
    });

    assert.equal(report.observationTables[0].rows.length, 2);
    assert.equal(report.resultTables[0].rows.length, 3);
    assert.equal(report.adjustmentTables.length, 0);
    assert.equal(report.diagrams[0].unadjustedPoints.length, 3);
    assert.ok(report.methodologyItems.some((m) => m.title.includes('Sequential Traverse')));
  });

  it('3. Traverse Adjustment Report includes angular stage, Bowditch, Transit, and comparison diagram', () => {
    const { adjComp } = buildModule6Fixtures();
    const report = generateSurveyReport({
      reportType: ReportType.TRAVERSE_ADJUSTMENT,
      metadata: {
        reportTitle: 'Parcel 14 Final Adjustment Report',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [adjComp],
    });

    assert.ok(report.adjustmentSummaryMetrics.length >= 8);
    // Angular table + Bowditch table + Transit table = 3 tables
    assert.equal(report.adjustmentTables.length, 3);
    assert.equal(report.adjustmentTables[1].landscapeRecommended, true);
    assert.equal(report.diagrams[0].hasAdjustmentOverlay, true);
    assert.ok(report.methodologyItems.some((m) => m.title.includes('Bowditch')));
    assert.ok(report.methodologyItems.some((m) => m.title.includes('Transit')));
  });

  it('4. Missing optional metadata fields default explicitly to "Not specified" without fabrication', () => {
    const { coordComp } = buildModule6Fixtures();
    const report = generateSurveyReport({
      reportType: ReportType.COORDINATE_COMPUTATION,
      metadata: {
        reportTitle: 'Sparse Field Sheet',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [coordComp],
    });

    const crsRow = report.metadataRows.find((r) => r.field.includes('CRS'));
    const clientRow = report.metadataRows.find((r) => r.field.includes('Client'));
    const dateRow = report.metadataRows.find((r) => r.field === 'Survey Date');
    assert.equal(crsRow?.supplied, false);
    assert.equal(crsRow?.value, 'Not specified');
    assert.equal(clientRow?.supplied, false);
    assert.equal(clientRow?.value, 'Not specified');
    assert.equal(dateRow?.supplied, false);
    assert.equal(dateRow?.value, 'Not specified');
  });

  it('5. Combined Survey Computation Report merges Modules 1–5 from the same project cleanly', () => {
    const { coordComp, bearingComp, distComp, travComp, adjComp } = buildModule6Fixtures();
    const report = generateSurveyReport({
      reportType: ReportType.COMBINED_SURVEY,
      metadata: {
        reportTitle: 'Project Alpha Full Survey Dossier',
        projectTitle: 'Project Alpha',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [coordComp, bearingComp, distComp, travComp, adjComp],
    });

    assert.equal(report.sourceTraceability.length, 5);
    assert.equal(report.observationTables.length, 5);
    assert.equal(report.resultTables.length, 5);
    assert.equal(report.diagrams.length, 4); // Bearing conversions have no map geometry diagram
  });

  it('6. Report data integrity & immutable snapshots isolate saved reports from later source edits', () => {
    const { coordComp } = buildModule6Fixtures();
    const store = createMemoryStore();
    const { saved } = saveNewReport(
      {
        reportType: ReportType.COORDINATE_COMPUTATION,
        metadata: {
          reportTitle: 'Snapshot Integrity Report',
          reportPreparationDate: '2026-11-14',
          units: 'Metres (m) · Degrees / DMS',
        },
        computations: [coordComp],
      },
      store
    );

    // Mutate the original computation object afterwards
    coordComp.result.newEasting = 999999.9999;

    // Saved report snapshot and generated coordinates must remain unchanged
    assert.equal(saved.sourceSnapshots[0].type, 'COORDINATE');
    if (saved.sourceSnapshots[0].type === 'COORDINATE') {
      assertAlmostEqual(saved.sourceSnapshots[0].result.newEasting, 500070.71067811865, 1e-9);
    }
    assert.equal(saved.generated.resultTables[0].rows[0][3], '500070.7107');
  });

  it('7. Decimal precision & clean formatting avoid -0.0000 and maintain 4dp coordinates / 6dp WCB', () => {
    const cardinalCoord = calculateCoordinates({
      startStation: 'P1',
      targetStation: 'P2',
      startEasting: 500000,
      startNorthing: 800000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      bearingDecimal: 180,
      distance: 100,
    });
    const comp: SavedComputation = {
      id: 'comp-card-180',
      projectId: 'proj-alpha',
      type: 'COORDINATE',
      createdAt: '2026-11-14T10:00:00.000Z',
      result: cardinalCoord,
    };

    const report = generateSurveyReport({
      reportType: ReportType.COORDINATE_COMPUTATION,
      metadata: {
        reportTitle: 'Cardinal Formatting Check',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [comp],
    });

    const obsRow = report.observationTables[0].rows[0];
    const resRow = report.resultTables[0].rows[0];
    assert.equal(obsRow[4], '180.000000'); // WCB 6 decimals
    assert.equal(resRow[1], '-100.0000'); // Lat 4 decimals
    assert.equal(resRow[2], '0.0000'); // Clean zero without -0.0000 from Math.sin(PI)
    assert.equal(resRow[3], '500000.0000');
  });

  it('8. CSV exports produce valid per-table and multi-section CSV with explicit units and escaping', () => {
    const { adjComp } = buildModule6Fixtures();
    const report = generateSurveyReport({
      reportType: ReportType.TRAVERSE_ADJUSTMENT,
      metadata: {
        reportTitle: 'Parcel "14", North Wing',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [adjComp],
    });

    const singleCsv = exportReportTableToCsv(report.adjustmentTables[1]);
    assert.ok(singleCsv.startsWith('Station,Distance (m),Unadj. Lat (m),Unadj. Dep (m)'));
    assert.ok(singleCsv.includes('1000.0000'));

    const bundleCsv = exportCompleteReportToCsv(report);
    assert.ok(bundleCsv.includes('# COORDOVA — Precision in Every Coordinate.'));
    assert.ok(bundleCsv.includes('"Parcel ""14"", North Wing"'));
    assert.ok(bundleCsv.includes('# F.'));
  });

  it('9. PDF generation produces valid multi-page %PDF bytes with Portrait Cover + Landscape schedule', () => {
    const { adjComp } = buildModule6Fixtures();
    const report = generateSurveyReport({
      reportType: ReportType.TRAVERSE_ADJUSTMENT,
      metadata: {
        reportTitle: 'PDF Structure Verification',
        projectTitle: 'Campus Control Phase II',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [adjComp],
    });

    const pdfBytes = generateSurveyReportPdfBytes(report);
    assert.ok(pdfBytes instanceof Uint8Array);
    assert.ok(pdfBytes.byteLength > 2000);

    const ascii = Buffer.from(pdfBytes).toString('latin1');
    assert.ok(ascii.startsWith('%PDF-'));
    assert.ok(ascii.includes('%%EOF'));
    // Multi-page check: ensure more than one page object exists in PDF stream
    const pageMatches = ascii.match(/\/Type \/Page\b/g) ?? [];
    assert.ok(pageMatches.length >= 3, `Expected >= 3 PDF pages, got ${pageMatches.length}`);
  });

  it('10. Saved report persistence supports serialize, deserialize/reopen, rename, metadata regeneration, export logs & delete', () => {
    const { coordComp } = buildModule6Fixtures();
    const store = createMemoryStore();
    const { saved } = saveNewReport(
      {
        reportType: ReportType.COORDINATE_COMPUTATION,
        metadata: {
          reportTitle: 'Initial Field Report',
          reportPreparationDate: '2026-11-14',
          units: 'Metres (m) · Degrees / DMS',
        },
        computations: [coordComp],
      },
      store
    );

    // Roundtrip serialization check
    const raw = serializeReports([saved]);
    const restored = deserializeReports(raw);
    assert.equal(restored.length, 1);
    assert.equal(restored[0].id, saved.id);
    assert.equal(restored[0].metadata.reportTitle, 'Initial Field Report');

    // Rename & Metadata regeneration
    const renamed = renameSavedReport(saved.id, 'Final Field Report', store);
    assert.equal(renamed.updated.metadata.reportTitle, 'Final Field Report');

    const regen = updateSavedReportMetadata(
      saved.id,
      { ...renamed.updated.metadata, surveyorOrStudentName: 'Engr. A. Mensah' },
      store
    );
    assert.equal(regen.updated.generated.metadata.surveyorOrStudentName, 'Engr. A. Mensah');

    // Record export history
    const exported = recordReportExport(saved.id, 'PDF', 'final-field-report.pdf', store);
    assert.equal(exported.updated?.exportHistory.length, 1);
    assert.equal(loadSavedReports(store)[0].exportHistory[0].format, 'PDF');

    // Delete
    const afterDelete = deleteSavedReport(saved.id, store);
    assert.equal(afterDelete.length, 0);
  });

  it('11. Duplicating a saved report preserves immutable source snapshots and links duplicatedFromId', () => {
    const { travComp } = buildModule6Fixtures();
    const store = createMemoryStore();
    const { saved } = saveNewReport(
      {
        reportType: ReportType.SEQUENTIAL_TRAVERSE,
        metadata: {
          reportTitle: 'Corridor Baseline Draft',
          reportPreparationDate: '2026-11-14',
          units: 'Metres (m) · Degrees / DMS',
        },
        computations: [travComp],
      },
      store
    );

    const { duplicated, all } = duplicateSavedReport(saved.id, undefined, store);
    assert.equal(all.length, 2);
    assert.notEqual(duplicated.id, saved.id);
    assert.equal(duplicated.duplicatedFromId, saved.id);
    assert.equal(duplicated.metadata.reportTitle, 'Corridor Baseline Draft (Copy)');
    assert.deepEqual(duplicated.sourceComputationIds, saved.sourceComputationIds);
  });

  it('12. Invalid, missing-title, cross-project, or incompatible source computations throw SurveyValidationError', () => {
    const { coordComp, travComp } = buildModule6Fixtures();
    const crossProjectTrav: SavedComputation = { ...travComp, projectId: 'proj-beta' };

    // Empty source computations
    assert.throws(
      () =>
        generateSurveyReport({
          reportType: ReportType.COORDINATE_COMPUTATION,
          metadata: {
            reportTitle: 'No Sources',
            reportPreparationDate: '2026-11-14',
            units: 'Metres (m) · Degrees / DMS',
          },
          computations: [],
        }),
      SurveyValidationError
    );

    // Blank title
    assert.throws(
      () =>
        createSavedReportObject({
          reportType: ReportType.COORDINATE_COMPUTATION,
          metadata: {
            reportTitle: '   ',
            reportPreparationDate: '2026-11-14',
            units: 'Metres (m) · Degrees / DMS',
          },
          computations: [coordComp],
        }),
      SurveyValidationError
    );

    // Incompatible type (Traverse inside Coordinate report)
    assert.throws(
      () =>
        generateSurveyReport({
          reportType: ReportType.COORDINATE_COMPUTATION,
          metadata: {
            reportTitle: 'Mismatched Source',
            reportPreparationDate: '2026-11-14',
            units: 'Metres (m) · Degrees / DMS',
          },
          computations: [travComp],
        }),
      SurveyValidationError
    );

    // Cross-project combined report rejected
    assert.throws(
      () =>
        generateSurveyReport({
          reportType: ReportType.COMBINED_SURVEY,
          metadata: {
            reportTitle: 'Mixed Projects',
            reportPreparationDate: '2026-11-14',
            units: 'Metres (m) · Degrees / DMS',
          },
          computations: [coordComp, crossProjectTrav],
        }),
      SurveyValidationError
    );
  });
});

describe('Module 7: Surveying Unit Converter', () => {
  it('1. Distance conversion uses exact international factors and preserves Double precision on round-trips', () => {
    assertAlmostEqual(
      convertDistance(100, DistanceConvertUnit.FEET, DistanceConvertUnit.METRES).outputValue,
      30.48,
      1e-12
    );
    assertAlmostEqual(
      convertDistance(1, DistanceConvertUnit.INCHES, DistanceConvertUnit.MILLIMETRES).outputValue,
      25.4,
      1e-12
    );
    assertAlmostEqual(
      convertDistance(1, DistanceConvertUnit.YARDS, DistanceConvertUnit.FEET).outputValue,
      3,
      1e-12
    );
    assertAlmostEqual(
      convertDistance(1, DistanceConvertUnit.MILES, DistanceConvertUnit.METRES).outputValue,
      1609.344,
      1e-12
    );
    assertAlmostEqual(
      convertDistance(1, DistanceConvertUnit.MILES, DistanceConvertUnit.FEET).outputValue,
      5280,
      1e-12
    );
    assertAlmostEqual(
      convertDistance(125.75, DistanceConvertUnit.CENTIMETRES, DistanceConvertUnit.KILOMETRES).outputValue,
      0.0012575,
      1e-12
    );

    // Reverse round-trip consistency across all distance units
    const allUnits = Object.values(DistanceConvertUnit);
    for (const u of allUnits) {
      const fwd = convertDistance(123.456789, DistanceConvertUnit.METRES, u);
      const rev = convertDistance(fwd.outputValue, u, DistanceConvertUnit.METRES);
      assertAlmostEqual(rev.outputValue, 123.456789, 1e-11);
    }
  });

  it('2. Area conversion uses exact square-unit and acre/hectare factors and round-trips consistently', () => {
    assertAlmostEqual(
      convertArea(2.5, AreaConvertUnit.HECTARES, AreaConvertUnit.SQ_METRES).outputValue,
      25000,
      1e-9
    );
    assertAlmostEqual(
      convertArea(43560, AreaConvertUnit.SQ_FEET, AreaConvertUnit.ACRES).outputValue,
      1,
      1e-12
    );
    assertAlmostEqual(
      convertArea(4840, AreaConvertUnit.SQ_YARDS, AreaConvertUnit.ACRES).outputValue,
      1,
      1e-12
    );
    assertAlmostEqual(
      convertArea(1, AreaConvertUnit.SQ_KILOMETRES, AreaConvertUnit.HECTARES).outputValue,
      100,
      1e-12
    );
    assertAlmostEqual(
      convertArea(1, AreaConvertUnit.SQ_METRES, AreaConvertUnit.SQ_MILLIMETRES).outputValue,
      1_000_000,
      1e-9
    );
    assertAlmostEqual(
      convertArea(1, AreaConvertUnit.SQ_METRES, AreaConvertUnit.SQ_CENTIMETRES).outputValue,
      10_000,
      1e-9
    );

    const allAreaUnits = Object.values(AreaConvertUnit);
    for (const u of allAreaUnits) {
      const fwd = convertArea(4046.8564224, AreaConvertUnit.SQ_METRES, u);
      const rev = convertArea(fwd.outputValue, u, AreaConvertUnit.SQ_METRES);
      assertAlmostEqual(rev.outputValue, 4046.8564224, 1e-9);
    }
  });

  it('3. Angular conversion handles signed angles, DMS, radians, gradians, and boundary WCB normalization', () => {
    // Negative angle: -45° = -50 gon, while normalized WCB is 315° = 350 gon
    const neg = convertAngle({
      fromUnit: AngularConvertUnit.DECIMAL_DEGREES,
      toUnit: AngularConvertUnit.GRADIANS,
      value: -45,
    });
    assertAlmostEqual(neg.signedDegrees, -45, 1e-12);
    assertAlmostEqual(neg.signedGradians, -50, 1e-12);
    assertAlmostEqual(neg.signedRadians, -Math.PI / 4, 1e-12);
    assertAlmostEqual(neg.normalizedWcbDegrees, 315, 1e-12);
    assertAlmostEqual(neg.normalizedWcbGradians, 350, 1e-12);

    // Negative zero-degree DMS (-0° 30' 00") -> -0.5° signed, 359.5° WCB
    const negZeroDms = convertAngle({
      fromUnit: AngularConvertUnit.DMS,
      toUnit: AngularConvertUnit.DECIMAL_DEGREES,
      dms: { degrees: 0, minutes: 30, seconds: 0, isNegative: true },
    });
    assertAlmostEqual(negZeroDms.signedDegrees, -0.5, 1e-12);
    assertAlmostEqual(negZeroDms.normalizedWcbDegrees, 359.5, 1e-12);

    // Boundary checks: 400 gon = 360° signed, 0° normalized WCB
    const fullGon = convertAngle({
      fromUnit: AngularConvertUnit.GRADIANS,
      toUnit: AngularConvertUnit.DECIMAL_DEGREES,
      value: 400,
    });
    assertAlmostEqual(fullGon.signedDegrees, 360, 1e-12);
    assertAlmostEqual(fullGon.normalizedWcbDegrees, 0, 1e-12);

    // 2*PI rad = 360° signed, 0° normalized WCB; PI/2 rad = 100 gon
    const twoPi = convertAngle({
      fromUnit: AngularConvertUnit.RADIANS,
      toUnit: AngularConvertUnit.GRADIANS,
      value: 2 * Math.PI,
    });
    assertAlmostEqual(twoPi.signedGradians, 400, 1e-10);
    assertAlmostEqual(twoPi.normalizedWcbGradians, 0, 1e-10);

    const quarter = convertAngle({
      fromUnit: AngularConvertUnit.RADIANS,
      toUnit: AngularConvertUnit.DMS,
      value: Math.PI / 2,
    });
    assertAlmostEqual(quarter.signedDegrees, 90, 1e-12);
    assert.deepEqual(quarter.signedDms, { sign: 1, degrees: 90, minutes: 0, seconds: 0 });
  });

  it('4. Handles zero, negative, and very large values cleanly with decimal precision formatting', () => {
    const zeroDist = convertDistance(0, DistanceConvertUnit.MILES, DistanceConvertUnit.MILLIMETRES);
    assert.equal(zeroDist.outputValue, 0);
    assert.equal(zeroDist.notice, undefined);

    const negDist = convertDistance(-25, DistanceConvertUnit.FEET, DistanceConvertUnit.METRES);
    assertAlmostEqual(negDist.outputValue, -7.62, 1e-12);
    assert.ok(negDist.notice);

    const negArea = convertArea(-1.5, AreaConvertUnit.HECTARES, AreaConvertUnit.SQ_METRES);
    assertAlmostEqual(negArea.outputValue, -15000, 1e-9);
    assert.ok(negArea.notice);

    const largeDist = convertDistance(1e9, DistanceConvertUnit.KILOMETRES, DistanceConvertUnit.MILLIMETRES);
    assertAlmostEqual(largeDist.outputValue, 1e15, 1);
    assert.ok(formatConverterNumber(largeDist.outputValue, 4).includes('e+'));
    assert.equal(formatConverterNumber(-0, 4), '0');
  });

  it('5. Coordinate-related planar scaling and geographic notation utilities work without fabricating CRS transforms', () => {
    const planar = convertPlanarCoordinates({
      easting: 500000,
      northing: 800000,
      fromUnit: DistanceConvertUnit.METRES,
      toUnit: DistanceConvertUnit.FEET,
      precisionDecimals: 4,
    });
    assertAlmostEqual(planar.outputEasting, 500000 / 0.3048, 1e-9);
    assertAlmostEqual(planar.outputNorthing, 800000 / 0.3048, 1e-9);
    assert.equal(planar.formattedEasting, (500000 / 0.3048).toFixed(4));
    assert.ok(planar.disclaimer.includes('NOT a Coordinate Reference System'));

    const latDms = convertCoordinateNotation({
      direction: 'DD_TO_DMS',
      axis: GeographicAxis.LATITUDE,
      decimalDegrees: -6.5,
      secondsPrecision: 2,
    });
    assert.equal(latDms.formattedDmsWithHemisphere, `06° 30' 00.00" S`);
    assert.equal(latDms.formattedDms, `-06° 30' 00.00"`);

    const backToDd = convertCoordinateNotation({
      direction: 'DMS_TO_DD',
      axis: GeographicAxis.LATITUDE,
      dms: { degrees: 6, minutes: 30, seconds: 0, isNegative: true },
    });
    assertAlmostEqual(backToDd.decimalDegrees, -6.5, 1e-12);
  });

  it('6. Rejects NaN, Infinity, overflow, fractional DMS, and out-of-bounds geographic coordinates', () => {
    assert.throws(
      () => convertDistance(Number.NaN, DistanceConvertUnit.METRES, DistanceConvertUnit.FEET),
      SurveyValidationError
    );
    assert.throws(
      () => convertArea(Number.POSITIVE_INFINITY, AreaConvertUnit.HECTARES, AreaConvertUnit.ACRES),
      SurveyValidationError
    );
    assert.throws(
      () => convertDistance(Number.MAX_VALUE, DistanceConvertUnit.KILOMETRES, DistanceConvertUnit.MILLIMETRES),
      SurveyValidationError
    );
    assert.throws(
      () =>
        convertAngle({
          fromUnit: AngularConvertUnit.DMS,
          toUnit: AngularConvertUnit.DECIMAL_DEGREES,
          dms: { degrees: 45, minutes: 60, seconds: 0 },
        }),
      SurveyValidationError
    );
    assert.throws(
      () =>
        convertCoordinateNotation({
          direction: 'DD_TO_DMS',
          axis: GeographicAxis.LATITUDE,
          decimalDegrees: 91.5,
        }),
      SurveyValidationError
    );
    assert.throws(
      () =>
        convertCoordinateNotation({
          direction: 'DD_TO_DMS',
          axis: GeographicAxis.LONGITUDE,
          decimalDegrees: -181,
        }),
      SurveyValidationError
    );
  });
});

function createFormulaMemoryStore(): FormulaKeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('Module 8: Surveying Formula Library', () => {
  it('1. Populates all 11 required categories with unique IDs and complete formula entries', () => {
    const allCategories = Object.values(FormulaCategory);
    assert.equal(allCategories.length, 11);
    assert.equal(SURVEYING_FORMULAS.length, 33);

    const seenIds = new Set<string>();
    for (const cat of allCategories) {
      assert.ok(FORMULA_CATEGORY_INFO[cat].title.length > 0);
      assert.ok(FORMULA_CATEGORY_INFO[cat].shortTitle.length > 0);
      const inCat = SURVEYING_FORMULAS.filter((f) => f.category === cat);
      assert.ok(inCat.length >= 2, `Category ${cat} should contain at least 2 entries`);
    }

    const validModules = new Set([
      'coordinate',
      'bearing',
      'distance',
      'traverse',
      'adjustment',
      'reports',
      'converter',
    ]);

    for (const f of SURVEYING_FORMULAS) {
      assert.equal(seenIds.has(f.id), false, `Duplicate id ${f.id}`);
      seenIds.add(f.id);
      assert.ok(f.title.trim().length > 0);
      assert.ok(f.expression.trim().length > 0);
      assert.ok(f.units.trim().length > 0);
      assert.ok(f.whenToUse.trim().length > 0);
      assert.ok(f.assumptionsAndLimitations.trim().length > 0);
      assert.ok(f.variables.length >= 1, `Formula ${f.id} needs variables`);
      for (const v of f.variables) {
        assert.ok(v.symbol.trim().length > 0);
        assert.ok(v.name.trim().length > 0);
        assert.ok(v.definition.trim().length > 0);
        assert.ok(v.units.trim().length > 0);
      }
      assert.ok(f.workedExample.scenario.trim().length > 0);
      assert.ok(f.workedExample.steps.length >= 1);
      assert.ok(f.workedExample.finalResult.trim().length > 0);
      if (f.relatedModule) {
        assert.ok(validModules.has(f.relatedModule));
        assert.ok((f.relatedModuleLabel ?? '').trim().length > 0);
      }
    }
  });

  it('2. Spot-checks mathematical accuracy of worked examples and approximation disclaimers', () => {
    // Latitude & Departure: 100 m @ 45° -> +70.7107 m, +70.7107 m
    const latDep = calculateCoordinates({
      startStation: 'A',
      targetStation: 'B',
      startEasting: 500000,
      startNorthing: 800000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      bearingDecimal: 45,
      distance: 100,
    });
    const latDepFormula = getFormulaById('coord-lat-dep');
    assert.ok(latDepFormula?.workedExample.finalResult.includes(formatFixedClean(latDep.departure, 4)));
    assert.ok(latDepFormula?.workedExample.finalResult.includes(formatFixedClean(latDep.latitude, 4)));

    // Simple circular curve R = 300 m, Δ = 60° -> T = 173.2051 m, Lc = 314.1593 m, C = 300.0000 m
    const r = 300;
    const deltaRad = degToRad(60);
    const tangent = r * Math.tan(deltaRad / 2);
    const curveLen = r * deltaRad;
    const longChord = 2 * r * Math.sin(deltaRad / 2);
    const curveFormula = getFormulaById('curve-elements');
    assert.ok(curveFormula?.workedExample.finalResult.includes(tangent.toFixed(4)));
    assert.ok(curveFormula?.workedExample.finalResult.includes(curveLen.toFixed(4)));
    assert.ok(curveFormula?.workedExample.finalResult.includes(longChord.toFixed(4)));

    // Combined curvature & refraction must explicitly state it is an approximate standard model
    const curvRef = getFormulaById('lvl-curv-ref');
    assert.ok(curvRef?.expression.includes('≈'));
    assert.ok(curvRef?.assumptionsAndLimitations.toLowerCase().includes('approximate'));
  });

  it('3. Supports keyword search across titles, symbols, variables, and category filtering', () => {
    const bowditch = searchFormulas('Bowditch');
    assert.ok(bowditch.some((f) => f.id === 'adj-bowditch'));

    const atan2Matches = searchFormulas('atan2');
    assert.ok(atan2Matches.some((f) => f.id === 'coord-inverse'));

    const photoOnly = searchFormulas('', FormulaCategory.PHOTOGRAMMETRY_GIS);
    assert.equal(photoOnly.length, 3);
    assert.ok(photoOnly.every((f) => f.category === FormulaCategory.PHOTOGRAMMETRY_GIS));

    const mismatched = searchFormulas('GSD', FormulaCategory.LEVELLING);
    assert.equal(mismatched.length, 0);
  });

  it('4. Persists favourites toggling and caps recently accessed MRU list at 10 offline', () => {
    const store = createFormulaMemoryStore();
    assert.deepEqual(loadFormulaPrefs(store), { favouriteIds: [], recentIds: [] });

    const fav1 = toggleFavouriteFormula('coord-lat-dep', store);
    assert.deepEqual(fav1.favouriteIds, ['coord-lat-dep']);

    const fav2 = toggleFavouriteFormula('adj-bowditch', store);
    assert.deepEqual(fav2.favouriteIds, ['adj-bowditch', 'coord-lat-dep']);

    const unfav = toggleFavouriteFormula('coord-lat-dep', store);
    assert.deepEqual(unfav.favouriteIds, ['adj-bowditch']);

    for (const f of SURVEYING_FORMULAS.slice(0, 12)) {
      recordRecentFormulaAccess(f.id, store);
    }
    const afterTwelve = loadFormulaPrefs(store);
    assert.equal(afterTwelve.recentIds.length, 10);

    // Re-opening oldest of the 10 moves it to index 0 without creating duplicates
    const reused = afterTwelve.recentIds[afterTwelve.recentIds.length - 1];
    const promoted = recordRecentFormulaAccess(reused, store);
    assert.equal(promoted.recentIds.length, 10);
    assert.equal(promoted.recentIds[0], reused);
  });
});

describe('Module 9: Coordinate Transformation (6 Comprehensive Suites)', () => {
  it('1. 2D Helmert Similarity solves exact 2-point fit (DOF=0 warning) and large-UTM 4-point least squares cleanly', () => {
    const sTrue = 1.0002;
    const thetaDeg = 15;
    const rad = degToRad(thetaDeg);
    const aTrue = sTrue * Math.cos(rad);
    const bTrue = sTrue * Math.sin(rad);
    const teTrue = 500000;
    const tnTrue = 8000000;

    // Include large UTM-magnitude source coordinates to verify centroid-centering prevents precision loss
    const srcPts = [
      { id: 'BM-1', e: 500100, n: 8000100 },
      { id: 'BM-2', e: 500500, n: 8000100 },
      { id: 'BM-3', e: 500500, n: 8000400 },
      { id: 'BM-4', e: 500100, n: 8000400 },
    ];
    const control4 = srcPts.map((p) => ({
      pointId: p.id,
      sourceEasting: p.e,
      sourceNorthing: p.n,
      targetEasting: teTrue + aTrue * p.e - bTrue * p.n,
      targetNorthing: tnTrue + bTrue * p.e + aTrue * p.n,
    }));

    // Exact 2-point fit => DOF = 0
    const exact2 = calculateCoordinateTransformation({
      transformationName: 'Minimal 2-CP Helmert',
      method: TransformationMethod.HELMERT_SIMILARITY,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: control4.slice(0, 2),
      additionalPoints: [{ pointId: 'CHK-1', sourceEasting: 500300, sourceNorthing: 8000250 }],
    });
    assert.equal(exact2.accuracy.degreesOfFreedom, 0);
    assert.ok(Math.abs(exact2.parameters.scaleFactor - sTrue) < 1e-10);
    assert.ok(Math.abs(exact2.parameters.rotationDegrees - thetaDeg) < 1e-9);
    assert.ok(Math.abs(exact2.accuracy.rmsePlanar ?? 1) < 1e-8);
    assert.ok(exact2.warnings.some((w) => w.includes('DOF = 0')));

    // Verify transformed additional point accuracy
    const chk = exact2.transformedPoints[0];
    assert.ok(Math.abs(chk.transformedEasting - (teTrue + aTrue * 500300 - bTrue * 8000250)) < 1e-7);
    assert.ok(Math.abs(chk.transformedNorthing - (tnTrue + bTrue * 500300 + aTrue * 8000250)) < 1e-7);

    // Weighted vs Unweighted: corrupt BM-4 by +0.40 m and give BM-4 low weight (0.01) vs high weight (100) on BM-1..3
    const noisyWithLowWeight = control4.map((c, idx) =>
      idx === 3
        ? { ...c, targetEasting: c.targetEasting + 0.4, weight: 0.01 }
        : { ...c, weight: 100 }
    );
    const weightedRes = calculateCoordinateTransformation({
      transformationName: 'Weighted UTM Helmert',
      method: TransformationMethod.HELMERT_SIMILARITY,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: noisyWithLowWeight,
      additionalPoints: [],
    });
    assert.equal(weightedRes.accuracy.degreesOfFreedom, 4);
    assert.equal(weightedRes.accuracy.weightedLeastSquares, true);
    // Low-weight outlier barely perturbs estimated scale and receives largest residual
    assert.ok(Math.abs(weightedRes.parameters.scaleFactor - sTrue) < 1e-5);
    assert.equal(weightedRes.accuracy.maxResidualPointId, 'BM-4');
    assert.ok((weightedRes.accuracy.maxRadialResidual ?? 0) > 0.39);
  });

  it('2. 2D Affine Transformation recovers anisotropic scale and shear, and rejects collinear geometry', () => {
    const a0 = 1000;
    const a1 = 1.005;
    const a2 = -0.15;
    const b0 = 2000;
    const b1 = 0.08;
    const b2 = 0.992;

    const pts = [
      { id: 'C1', e: 0, n: 0 },
      { id: 'C2', e: 200, n: 0 },
      { id: 'C3', e: 200, n: 150 },
      { id: 'C4', e: 0, n: 150 },
    ];
    const affineRes = calculateCoordinateTransformation({
      transformationName: 'Scanned Plan Rectification',
      method: TransformationMethod.AFFINE_2D,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: pts.map((p) => ({
        pointId: p.id,
        sourceEasting: p.e,
        sourceNorthing: p.n,
        targetEasting: a0 + a1 * p.e + a2 * p.n,
        targetNorthing: b0 + b1 * p.e + b2 * p.n,
      })),
      additionalPoints: [{ pointId: 'MID', sourceEasting: 100, sourceNorthing: 75 }],
    });

    assert.equal(affineRes.accuracy.degreesOfFreedom, 2);
    assert.ok(Math.abs(affineRes.parameters.a0 - a0) < 1e-9);
    assert.ok(Math.abs(affineRes.parameters.a1 - a1) < 1e-11);
    assert.ok(Math.abs(affineRes.parameters.a2 - a2) < 1e-11);
    assert.ok(Math.abs(affineRes.parameters.b0 - b0) < 1e-9);
    assert.ok(Math.abs(affineRes.parameters.b1 - b1) < 1e-11);
    assert.ok(Math.abs(affineRes.parameters.b2 - b2) < 1e-11);
    assert.ok(Math.abs(affineRes.parameters.scaleE - Math.hypot(a1, b1)) < 1e-10);
    assert.ok(Math.abs(affineRes.parameters.scaleN - Math.hypot(a2, b2)) < 1e-10);
    assert.ok(Math.abs(affineRes.accuracy.rmsePlanar ?? 1) < 1e-9);
    assert.ok(Math.abs(affineRes.transformedPoints[0].transformedEasting - (a0 + a1 * 100 + a2 * 75)) < 1e-9);

    // Collinear 3-point set must fail
    assert.throws(
      () =>
        calculateCoordinateTransformation({
          transformationName: 'Collinear Fail',
          method: TransformationMethod.AFFINE_2D,
          estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
          controlPoints: [
            { pointId: 'L1', sourceEasting: 0, sourceNorthing: 0, targetEasting: 10, targetNorthing: 20 },
            { pointId: 'L2', sourceEasting: 100, sourceNorthing: 50, targetEasting: 110, targetNorthing: 70 },
            { pointId: 'L3', sourceEasting: 200, sourceNorthing: 100, targetEasting: 210, targetNorthing: 120 },
          ],
          additionalPoints: [],
        }),
      SurveyValidationError
    );
  });

  it('3. Independent Rigid T+R, Translation Only, and Rotation Around Pivot work in Least Squares & Direct modes', () => {
    // 3a: Rigid T+R (scale locked = 1, theta = -30 deg)
    const thetaNeg30 = degToRad(-30);
    const te = 1200;
    const tn = -350;
    const rigidPts = [
      { id: 'R1', e: 0, n: 0 },
      { id: 'R2', e: 100, n: 0 },
      { id: 'R3', e: 100, n: 80 },
    ];
    const rigid = calculateCoordinateTransformation({
      transformationName: 'Rigid Site Alignment',
      method: TransformationMethod.RIGID_TRANSLATION_ROTATION,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: rigidPts.map((p) => ({
        pointId: p.id,
        sourceEasting: p.e,
        sourceNorthing: p.n,
        targetEasting: te + Math.cos(thetaNeg30) * p.e - Math.sin(thetaNeg30) * p.n,
        targetNorthing: tn + Math.sin(thetaNeg30) * p.e + Math.cos(thetaNeg30) * p.n,
      })),
      additionalPoints: [],
    });
    assert.equal(rigid.accuracy.degreesOfFreedom, 3);
    assert.ok(Math.abs(rigid.parameters.scaleFactor - 1.0) < 1e-12);
    assert.ok(Math.abs(rigid.parameters.rotationDegrees - -30) < 1e-9);
    assert.ok(Math.abs(rigid.parameters.translationE - te) < 1e-9);
    assert.ok(Math.abs(rigid.accuracy.rmsePlanar ?? 1) < 1e-9);

    // 3b: Translation Only (both LS & Direct)
    const transEst = calculateCoordinateTransformation({
      transformationName: 'Datum Offset',
      method: TransformationMethod.TRANSLATION_ONLY,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: [
        { pointId: 'T1', sourceEasting: 100, sourceNorthing: 200, targetEasting: 550.25, targetNorthing: 74.25 },
        { pointId: 'T2', sourceEasting: 300, sourceNorthing: 500, targetEasting: 750.25, targetNorthing: 374.25 },
      ],
      additionalPoints: [{ pointId: 'P1', sourceEasting: 250, sourceNorthing: 350 }],
    });
    assert.equal(transEst.accuracy.degreesOfFreedom, 2);
    assert.ok(Math.abs(transEst.parameters.translationE - 450.25) < 1e-10);
    assert.ok(Math.abs(transEst.parameters.translationN - -125.75) < 1e-10);
    assert.ok(Math.abs(transEst.transformedPoints[0].transformedEasting - 700.25) < 1e-10);

    // 3c: Rotation Only around pivot (1000, 2000) by +90 deg CCW -> (1100, 2000) maps to (1000, 2100)
    const rotPivot = calculateCoordinateTransformation({
      transformationName: 'Local Baseline Swing',
      method: TransformationMethod.ROTATION_ONLY,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      pivotEasting: 1000,
      pivotNorthing: 2000,
      controlPoints: [
        { pointId: 'BS-1', sourceEasting: 1100, sourceNorthing: 2000, targetEasting: 1000, targetNorthing: 2100 },
      ],
      additionalPoints: [{ pointId: 'SIDE-1', sourceEasting: 1000, sourceNorthing: 2050 }],
    });
    assert.equal(rotPivot.accuracy.degreesOfFreedom, 1);
    assert.ok(Math.abs(rotPivot.parameters.rotationDegrees - 90) < 1e-9);
    // Rotating (1000, 2050) +90 deg CCW around (1000, 2000) gives (950, 2000)
    assert.ok(Math.abs(rotPivot.transformedPoints[0].transformedEasting - 950) < 1e-8);
    assert.ok(Math.abs(rotPivot.transformedPoints[0].transformedNorthing - 2000) < 1e-8);

    // Direct entry for Rotation Only
    const rotDirect = calculateCoordinateTransformation({
      transformationName: 'Direct Pivot Swing',
      method: TransformationMethod.ROTATION_ONLY,
      estimationMode: ParameterEstimationMode.DIRECT_PARAMETERS,
      pivotEasting: 1000,
      pivotNorthing: 2000,
      directParameters: { rotationAngleDegrees: 90, pivotEasting: 1000, pivotNorthing: 2000 },
      controlPoints: [],
      additionalPoints: [{ pointId: 'P-DIR', sourceEasting: 1000, sourceNorthing: 2050 }],
    });
    assert.equal(rotDirect.accuracy.degreesOfFreedom, null);
    assert.ok(Math.abs(rotDirect.transformedPoints[0].transformedEasting - 950) < 1e-8);
  });

  it('4. Validation & Diagnostics catch insufficient control, bad weights, outliers, reflection flips, and suitability mismatches', () => {
    // Insufficient CPs (1 for Helmert, 2 for Affine)
    assert.throws(
      () =>
        calculateCoordinateTransformation({
          transformationName: 'Too Few Helmert',
          method: TransformationMethod.HELMERT_SIMILARITY,
          estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
          controlPoints: [
            { pointId: 'A', sourceEasting: 0, sourceNorthing: 0, targetEasting: 10, targetNorthing: 10 },
          ],
          additionalPoints: [],
        }),
      SurveyValidationError
    );

    assert.throws(
      () =>
        calculateCoordinateTransformation({
          transformationName: 'Too Few Affine',
          method: TransformationMethod.AFFINE_2D,
          estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
          controlPoints: [
            { pointId: 'A', sourceEasting: 0, sourceNorthing: 0, targetEasting: 10, targetNorthing: 10 },
            { pointId: 'B', sourceEasting: 100, sourceNorthing: 0, targetEasting: 110, targetNorthing: 10 },
          ],
          additionalPoints: [],
        }),
      SurveyValidationError
    );

    // Zero or negative weight rejected
    assert.throws(
      () =>
        calculateCoordinateTransformation({
          transformationName: 'Bad Weight',
          method: TransformationMethod.TRANSLATION_ONLY,
          estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
          controlPoints: [
            { pointId: 'A', sourceEasting: 0, sourceNorthing: 0, targetEasting: 10, targetNorthing: 10, weight: 0 },
          ],
          additionalPoints: [],
        }),
      SurveyValidationError
    );

    // Axis reflection warning in Affine (swapped E/N in target)
    const flipped = calculateCoordinateTransformation({
      transformationName: 'Swapped Columns Check',
      method: TransformationMethod.AFFINE_2D,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: [
        { pointId: 'P1', sourceEasting: 0, sourceNorthing: 0, targetEasting: 0, targetNorthing: 0 },
        { pointId: 'P2', sourceEasting: 100, sourceNorthing: 0, targetEasting: 0, targetNorthing: 100 },
        { pointId: 'P3', sourceEasting: 0, sourceNorthing: 100, targetEasting: 100, targetNorthing: 0 },
      ],
      additionalPoints: [],
    });
    assert.ok(flipped.parameters.determinant < 0);
    assert.ok(flipped.warnings.some((w) => w.includes('reflection') || w.includes('handedness')));

    // Explicit scope boundary notice distinguishes planar from geodetic/projection conversions
    assert.ok(flipped.scopeDisclaimer.includes('Does NOT perform geodetic datum shifts'));
    assert.ok(Object.keys(TRANSFORMATION_METHOD_INFO).length === 5);
  });

  it('5. CSV import/export round-trips control pairs, weights, equations, and transformed schedules', () => {
    const rawCsv = [
      'Point ID, Source E, Source N, Target E, Target N, Weight',
      'CTRL-1; 0; 0; 1000; 2000; 2',
      'CTRL-2; 100; 0; 1100; 2000; 1',
      'CTRL-3; 100; 100; 1100; 2100; 1',
    ].join('\n');
    const parsedCtrl = parseTransformationCsv(rawCsv, 'CONTROL');
    assert.equal(parsedCtrl.length, 3);
    assert.equal(parsedCtrl[0].weight, '2');

    const res = calculateCoordinateTransformation({
      transformationName: 'CSV Check',
      method: TransformationMethod.HELMERT_SIMILARITY,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: parsedCtrl.map((c) => ({
        pointId: c.pointId,
        sourceEasting: Number(c.sourceEasting),
        sourceNorthing: Number(c.sourceNorthing),
        targetEasting: Number(c.targetEasting),
        targetNorthing: Number(c.targetNorthing),
        weight: c.weight ? Number(c.weight) : undefined,
      })),
      additionalPoints: [{ pointId: 'X1', sourceEasting: 50, sourceNorthing: 50 }],
    });

    const exported = exportTransformationToCsv(res);
    assert.ok(exported.includes('# Scope Notice'));
    assert.ok(exported.includes('# Control Point Residuals'));
    assert.ok(exported.includes('# Transformed Additional Points Schedule'));
    assert.ok(exported.includes('1050.0000,2050.0000'));
  });

  it('6. Module 6 Survey Reports integration builds COORDINATE_TRANSFORMATION & COMBINED_SURVEY reports cleanly', () => {
    const xformInput = {
      transformationName: 'Site Control Linking',
      method: TransformationMethod.HELMERT_SIMILARITY,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: [
        { pointId: 'CP1', sourceEasting: 100, sourceNorthing: 100, targetEasting: 500070.7248, targetNorthing: 800122.499 },
        { pointId: 'CP2', sourceEasting: 500, sourceNorthing: 100, targetEasting: 500457.1628, targetNorthing: 800226.0468 },
        { pointId: 'CP3', sourceEasting: 500, sourceNorthing: 400, targetEasting: 500379.4988, targetNorthing: 800515.881 },
        { pointId: 'CP4', sourceEasting: 100, sourceNorthing: 400, targetEasting: 499993.0628, targetNorthing: 800412.3338 },
      ],
      additionalPoints: [{ pointId: 'BDY-A', sourceEasting: 250, sourceNorthing: 220 }],
    };
    const xformComp: SavedComputation = {
      id: 'comp-xform-1',
      projectId: 'proj-alpha',
      type: 'TRANSFORMATION',
      createdAt: '2026-11-14T11:00:00.000Z',
      input: xformInput,
      result: calculateCoordinateTransformation(xformInput),
    };

    const singleReport = generateSurveyReport({
      reportType: ReportType.COORDINATE_TRANSFORMATION,
      metadata: {
        reportTitle: 'Site Control Datum Linking Report',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [xformComp],
    });

    assert.equal(singleReport.reportType, ReportType.COORDINATE_TRANSFORMATION);
    assert.equal(singleReport.observationTables.length, 1);
    assert.equal(singleReport.resultTables.length, 2);
    assert.equal(singleReport.adjustmentTables.length, 0);
    assert.ok(singleReport.methodologyItems.some((m) => m.title.includes('2D Helmert')));
    assert.ok(singleReport.warnings.some((w) => w.includes('2D planar coordinate transformation only')));
    assert.ok(singleReport.factualSummaryPoints[0].includes('Site Control Linking'));

    const { coordComp } = buildModule6Fixtures();
    const combined = generateSurveyReport({
      reportType: ReportType.COMBINED_SURVEY,
      metadata: {
        reportTitle: 'Unified Field & Transformation Report',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [coordComp, xformComp],
    });
    assert.equal(combined.sourceTraceability.length, 2);
  });
});

describe('Module 10: Area Computation (Coordinate / Shoelace Method — 6 Scenarios)', () => {
  it('1. Computes exact rectangle area, perimeter, centroid, and CCW (+) vs CW (−) orientation sign flip', () => {
    // 200 m × 150 m rectangle => exact Area = 30,000 m², Perimeter = 700 m, Centroid = (1100, 2075)
    const ccwVerts = [
      { pointId: 'P1', easting: 1000, northing: 2000 },
      { pointId: 'P2', easting: 1200, northing: 2000 },
      { pointId: 'P3', easting: 1200, northing: 2150 },
      { pointId: 'P4', easting: 1000, northing: 2150 },
    ];
    const ccw = calculatePolygonArea({
      parcelName: 'Test Rect CCW',
      displayUnit: AreaConvertUnit.HECTARES,
      vertices: ccwVerts,
    });

    assert.equal(ccw.vertexCount, 4);
    assert.equal(ccw.orientation, 'ANTICLOCKWISE');
    assert.equal(ccw.isTopologyValid, true);
    assert.equal(ccw.isConvex, true);
    assertAlmostEqual(ccw.signedAreaSqMetres, 30000, 1e-9);
    assertAlmostEqual(ccw.absoluteAreaSqMetres, 30000, 1e-9);
    assertAlmostEqual(ccw.absoluteAreaInDisplayUnit, 3.0, 1e-9); // 30,000 m² = 3.0 ha
    assertAlmostEqual(ccw.perimeterMetres, 700, 1e-9);
    assertAlmostEqual(ccw.centroidEasting ?? 0, 1100, 1e-9);
    assertAlmostEqual(ccw.centroidNorthing ?? 0, 2075, 1e-9);
    assert.equal(ccw.edges[3].isClosingEdge, true);

    // Reverse vertex order -> Clockwise (CW) => signed area flips to -30,000 m²
    const cw = calculatePolygonArea({
      parcelName: 'Test Rect CW',
      displayUnit: AreaConvertUnit.HECTARES,
      vertices: [ccwVerts[0], ccwVerts[3], ccwVerts[2], ccwVerts[1]],
    });
    assert.equal(cw.orientation, 'CLOCKWISE');
    assertAlmostEqual(cw.signedAreaSqMetres, -30000, 1e-9);
    assertAlmostEqual(cw.absoluteAreaSqMetres, 30000, 1e-9);
    assertAlmostEqual(cw.signedAreaInDisplayUnit, -3.0, 1e-9);
    assertAlmostEqual(cw.perimeterMetres, 700, 1e-9);
  });

  it('2. Computes concave L-shaped polygon at large UTM magnitude and strips redundant closing repeat cleanly', () => {
    // 100x100 minus 60x60 cutout = 10,000 - 3,600 = 6,400 m², Perimeter = 400 m
    // Large UTM base (500,000 E, 8,000,000 N) verifies origin-shifting avoids precision loss
    const baseE = 500000;
    const baseN = 8000000;
    const lShapeWithExplicitClose = [
      { pointId: 'C1', easting: baseE + 0, northing: baseN + 0 },
      { pointId: 'C2', easting: baseE + 100, northing: baseN + 0 },
      { pointId: 'C3', easting: baseE + 100, northing: baseN + 40 },
      { pointId: 'C4', easting: baseE + 40, northing: baseN + 40 },
      { pointId: 'C5', easting: baseE + 40, northing: baseN + 100 },
      { pointId: 'C6', easting: baseE + 0, northing: baseN + 100 },
      { pointId: 'C1', easting: baseE + 0, northing: baseN + 0 },
    ];

    const res = calculatePolygonArea({
      parcelName: 'UTM L-Parcel',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: lShapeWithExplicitClose,
    });

    assert.equal(res.explicitClosingVertexStripped, true);
    assert.equal(res.vertexCount, 6);
    assert.equal(res.isConvex, false);
    assert.equal(res.isTopologyValid, true);
    assertAlmostEqual(res.absoluteAreaSqMetres, 6400, 1e-9);
    assertAlmostEqual(res.perimeterMetres, 400, 1e-9);
    assert.ok(res.warnings.some((w) => w.includes('automatic boundary closure')));
  });

  it('3. Converts polygon area accurately across all 8 supported area units', () => {
    // Exact 100 m × 100 m = 10,000 m² = 1 ha = 0.01 km²
    const res = calculatePolygonArea({
      parcelName: '1-Hectare Benchmark',
      displayUnit: AreaConvertUnit.ACRES,
      vertices: [
        { pointId: 'A', easting: 0, northing: 0 },
        { pointId: 'B', easting: 100, northing: 0 },
        { pointId: 'C', easting: 100, northing: 100 },
        { pointId: 'D', easting: 0, northing: 100 },
      ],
    });

    assertAlmostEqual(res.convertedAreas[AreaConvertUnit.SQ_METRES], 10000, 1e-9);
    assertAlmostEqual(res.convertedAreas[AreaConvertUnit.HECTARES], 1.0, 1e-12);
    assertAlmostEqual(res.convertedAreas[AreaConvertUnit.SQ_KILOMETRES], 0.01, 1e-12);
    assertAlmostEqual(res.convertedAreas[AreaConvertUnit.SQ_CENTIMETRES], 1e8, 1e-3);
    assertAlmostEqual(res.convertedAreas[AreaConvertUnit.SQ_MILLIMETRES], 1e10, 1e-1);
    assertAlmostEqual(res.convertedAreas[AreaConvertUnit.SQ_FEET], 10000 / (0.3048 * 0.3048), 1e-6);
    assertAlmostEqual(res.convertedAreas[AreaConvertUnit.SQ_YARDS], 10000 / (0.9144 * 0.9144), 1e-6);
    assertAlmostEqual(
      res.convertedAreas[AreaConvertUnit.ACRES],
      10000 / (43560 * 0.3048 * 0.3048),
      1e-9
    );
  });

  it('4. Rejects insufficient vertices, non-finite coordinates, zero-length adjacent edges, and duplicate vertices', () => {
    assert.throws(
      () =>
        calculatePolygonArea({
          parcelName: 'Only 2 Vertices',
          displayUnit: AreaConvertUnit.SQ_METRES,
          vertices: [
            { pointId: 'P1', easting: 0, northing: 0 },
            { pointId: 'P2', easting: 10, northing: 0 },
          ],
        }),
      SurveyValidationError
    );

    assert.throws(
      () =>
        calculatePolygonArea({
          parcelName: 'Non-finite Coord',
          displayUnit: AreaConvertUnit.SQ_METRES,
          vertices: [
            { pointId: 'P1', easting: 0, northing: 0 },
            { pointId: 'P2', easting: Number.NaN, northing: 0 },
            { pointId: 'P3', easting: 10, northing: 10 },
          ],
        }),
      SurveyValidationError
    );

    assert.throws(
      () =>
        calculatePolygonArea({
          parcelName: 'Duplicate Non-Adjacent Vertex',
          displayUnit: AreaConvertUnit.SQ_METRES,
          vertices: [
            { pointId: 'P1', easting: 0, northing: 0 },
            { pointId: 'P2', easting: 50, northing: 0 },
            { pointId: 'P3', easting: 0, northing: 0 },
            { pointId: 'P4', easting: 0, northing: 50 },
          ],
        }),
      SurveyValidationError
    );
  });

  it('5. Detects self-intersecting bow-tie polygons and collinear degenerate zero-area polygons with clear topology warnings', () => {
    // Symmetric bow-tie: (0,0)->(100,100)->(100,0)->(0,100) crosses at (50,50)
    const bowtie = calculatePolygonArea({
      parcelName: 'Bow-Tie Twist',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'P1', easting: 0, northing: 0 },
        { pointId: 'P2', easting: 100, northing: 100 },
        { pointId: 'P3', easting: 100, northing: 0 },
        { pointId: 'P4', easting: 0, northing: 100 },
      ],
    });

    assert.equal(bowtie.hasSelfIntersection, true);
    assert.equal(bowtie.isTopologyValid, false);
    assert.equal(bowtie.selfIntersections.length, 1);
    assert.equal(bowtie.selfIntersections[0].kind, 'PROPER_CROSSING');
    assertAlmostEqual(bowtie.selfIntersections[0].easting, 50, 1e-8);
    assertAlmostEqual(bowtie.selfIntersections[0].northing, 50, 1e-8);
    assert.ok(bowtie.warnings.some((w) => w.includes('Self-intersecting')));

    // Collinear vertices => degenerate zero area
    const collinear = calculatePolygonArea({
      parcelName: 'Collinear Line',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'L1', easting: 0, northing: 0 },
        { pointId: 'L2', easting: 50, northing: 50 },
        { pointId: 'L3', easting: 100, northing: 100 },
      ],
    });
    assert.equal(collinear.isDegenerate, true);
    assert.equal(collinear.isTopologyValid, false);
    assert.equal(collinear.orientation, 'DEGENERATE');
    assertAlmostEqual(collinear.absoluteAreaSqMetres, 0, 1e-9);
    assert.equal(collinear.centroidEasting, null);
    assert.ok(collinear.warnings.some((w) => w.includes('Degenerate')));
  });

  it('6. Supports CSV parse/export round-trip and Module 6 Survey Reports integration', () => {
    const csvInput = [
      'Point ID, Easting, Northing',
      'B1, 100, 100',
      'B2, 200, 100',
      'B3, 200, 250',
      'B4, 100, 250',
    ].join('\n');
    const parsed = parseAreaVerticesCsv(csvInput);
    assert.equal(parsed.length, 4);

    const areaInput = {
      parcelName: 'Survey Lot 7',
      displayUnit: AreaConvertUnit.HECTARES,
      vertices: parsed.map((v) => ({
        pointId: v.pointId,
        easting: Number(v.easting),
        northing: Number(v.northing),
      })),
    };
    const areaRes = calculatePolygonArea(areaInput);
    assertAlmostEqual(areaRes.absoluteAreaSqMetres, 15000, 1e-9);

    const csvExport = exportPolygonAreaToCsv(areaRes);
    assert.ok(csvExport.includes('Absolute Area,15000.0000,m²'));
    assert.ok(csvExport.includes('Yes (Auto-Close)'));

    const areaComp: SavedComputation = {
      id: 'comp-area-1',
      projectId: 'proj-alpha',
      type: 'AREA',
      createdAt: '2026-11-14T12:30:00.000Z',
      input: areaInput,
      result: areaRes,
    };

    const report = generateSurveyReport({
      reportType: ReportType.AREA_COMPUTATION,
      metadata: {
        reportTitle: 'Lot 7 Cadastral Area Report',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m) · Hectares (ha)',
      },
      computations: [areaComp],
    });
    assert.equal(report.reportType, ReportType.AREA_COMPUTATION);
    assert.equal(report.observationTables.length, 1);
    assert.equal(report.resultTables.length, 2);
    assert.equal(report.diagrams.length, 1);
    assert.equal(report.diagrams[0].unadjustedPoints.length, 5); // 4 vertices + closing return
    assert.ok(report.methodologyItems.some((m) => m.title.includes('Shoelace')));
    assert.ok(report.factualSummaryPoints[0].includes('15000.0000 m²'));

    const { coordComp } = buildModule6Fixtures();
    const combined = generateSurveyReport({
      reportType: ReportType.COMBINED_SURVEY,
      metadata: {
        reportTitle: 'Combined Stakeout & Parcel Area Dossier',
        reportPreparationDate: '2026-11-14',
        units: 'Metres (m)',
      },
      computations: [coordComp, areaComp],
    });
    assert.equal(combined.sourceTraceability.length, 2);
  });
});

describe('UI/UX Restructuring: Tools Catalog & Categorized Module Integrity', () => {
  it('1. Defines exactly 5 tool categories and 13 ready modules (1-13) with 0 in development', () => {
    assert.equal(TOOL_CATEGORIES.length, 5);
    assert.equal(TOOL_MODULES.length, 13);

    const ready = TOOL_MODULES.filter((m) => m.status === 'READY');
    const inDev = TOOL_MODULES.filter((m) => m.status === 'IN_DEVELOPMENT');

    assert.equal(ready.length, 13);
    assert.equal(inDev.length, 0);
    assert.deepEqual(
      ready.map((m) => m.moduleNumber),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
    );
    const mod11 = ready.find((m) => m.moduleNumber === 11);
    assert.ok(mod11);
    assert.equal(mod11.id, 'horizontal-curve');
    assert.equal(mod11.route, 'horizontal-curve');
    assert.equal(mod11.status, 'READY');

    const mod12 = ready.find((m) => m.moduleNumber === 12);
    assert.ok(mod12);
    assert.equal(mod12.id, 'levelling');
    assert.equal(mod12.route, 'levelling');
    assert.equal(mod12.status, 'READY');

    const mod13 = ready.find((m) => m.moduleNumber === 13);
    assert.ok(mod13);
    assert.equal(mod13.id, 'setting-out');
    assert.equal(mod13.route, 'setting-out');
    assert.equal(mod13.status, 'READY');
    assert.equal(mod13.title, 'Setting-Out Computation');

    for (const activeMod of ready) {
      assert.ok(activeMod.route !== null);
    }
    assert.equal(FEATURED_TOOLS.length, 4);
  });
});

describe('Post-Restructuring Regression Suite — Bearing Restore & Display Precision', () => {
  it('1. Restores all 5 BearingMode states with exact inputs, quadrants, negative -0°, and unnormalized angles', () => {
    // 1a. WCB_TO_QB (DMS)
    const wcbDmsRec: BearingResult = {
      mode: 'WCB_TO_QB',
      label: 'WCB → QB Conversion',
      inputDisplay: `215° 18' 30.00"`,
      primaryLabel: 'Quadrantal Bearing (QB)',
      primaryValue: `S 35° 18' 30.00" W`,
      decimalDegrees: 215.30833333333334,
      normalizedWcbDegrees: 215.30833333333334,
      normalizedWcbDms: decimalToDms(215.30833333333334, 2),
      qb: wcbToQb(215.30833333333334),
      inputAngleFormat: AngleFormat.DMS,
      rawInputDecimal: 215.30833333333334,
      inputDms: { sign: 1, degrees: 215, minutes: 18, seconds: 30 },
    };
    const wcbDmsRestored = buildBearingRestoreState(wcbDmsRec);
    assert.equal(wcbDmsRestored.mode, 'WCB_TO_QB');
    assert.equal(wcbDmsRestored.inputAngleFormat, AngleFormat.DMS);
    assert.equal(wcbDmsRestored.dmsDeg, '215');
    assert.equal(wcbDmsRestored.dmsMin, '18');
    assert.equal(wcbDmsRestored.dmsSec, '30');

    // 1b. WCB_TO_QB (Decimal)
    const wcbDecRec: BearingResult = {
      mode: 'WCB_TO_QB',
      label: 'WCB → QB Conversion',
      inputDisplay: '132.450000°',
      primaryLabel: 'Quadrantal Bearing (QB)',
      primaryValue: `S 47° 33' 00.00" E`,
      decimalDegrees: 132.45,
      normalizedWcbDegrees: 132.45,
      normalizedWcbDms: decimalToDms(132.45, 2),
      qb: wcbToQb(132.45),
      inputAngleFormat: AngleFormat.DECIMAL,
      rawInputDecimal: 132.45,
    };
    const wcbDecRestored = buildBearingRestoreState(wcbDecRec);
    assert.equal(wcbDecRestored.mode, 'WCB_TO_QB');
    assert.equal(wcbDecRestored.inputAngleFormat, AngleFormat.DECIMAL);
    assert.equal(wcbDecRestored.decimalInput, '132.450000');

    // 1c. QB_TO_WCB cardinal boundary S 90° E (normalizes QB->NE in wcbToQb, must keep SE inputQuadrant)
    const qbBoundaryRec: BearingResult = {
      mode: 'QB_TO_WCB',
      label: 'QB → WCB Conversion',
      inputDisplay: 'S 90.0000° E',
      primaryLabel: 'Whole Circle Bearing (WCB)',
      primaryValue: `90° 00' 00.00"`,
      decimalDegrees: 90,
      normalizedWcbDegrees: 90,
      normalizedWcbDms: decimalToDms(90, 2),
      qb: wcbToQb(90),
      inputAngleFormat: AngleFormat.DECIMAL,
      rawInputDecimal: 90,
      inputQuadrant: Quadrant.SE,
    };
    const qbBoundaryRestored = buildBearingRestoreState(qbBoundaryRec);
    assert.equal(qbBoundaryRestored.mode, 'QB_TO_WCB');
    assert.equal(qbBoundaryRestored.quadrant, Quadrant.SE);
    assert.equal(qbBoundaryRestored.decimalInput, '90.000000');
    assertAlmostEqual(
      qbToWcb(qbBoundaryRestored.quadrant, Number(qbBoundaryRestored.decimalInput)),
      90,
      1e-9
    );

    // 1d. DMS_TO_DD with -0° 30' 15"
    const negZeroDec = dmsToDecimal(0, 30, 15, { allowNegative: true, isNegative: true });
    const dmsToDdRec: BearingResult = {
      mode: 'DMS_TO_DD',
      label: 'DMS → Decimal Conversion',
      inputDisplay: `-0° 30' 15"`,
      primaryLabel: 'Decimal Degrees',
      primaryValue: `${negZeroDec.toFixed(6)}°`,
      decimalDegrees: negZeroDec,
      normalizedWcbDegrees: normalizeWcb(negZeroDec),
      normalizedWcbDms: decimalToDms(normalizeWcb(negZeroDec), 2),
      qb: wcbToQb(normalizeWcb(negZeroDec)),
      inputAngleFormat: AngleFormat.DMS,
      rawInputDecimal: negZeroDec,
      inputDms: { sign: -1, degrees: 0, minutes: 30, seconds: 15 },
    };
    const dmsToDdRestored = buildBearingRestoreState(dmsToDdRec);
    assert.equal(dmsToDdRestored.mode, 'DMS_TO_DD');
    assert.equal(dmsToDdRestored.dmsDeg, '-0');
    assert.equal(dmsToDdRestored.dmsMin, '30');
    assert.equal(dmsToDdRestored.dmsSec, '15');
    const recomputedNeg = dmsToDecimal(
      Math.abs(Number(dmsToDdRestored.dmsDeg)),
      Number(dmsToDdRestored.dmsMin),
      Number(dmsToDdRestored.dmsSec),
      { allowNegative: true, isNegative: dmsToDdRestored.dmsDeg.startsWith('-') }
    );
    assertAlmostEqual(recomputedNeg, -0.5041666667, 1e-9);

    // 1e. DD_TO_DMS
    const ddToDmsRec: BearingResult = {
      mode: 'DD_TO_DMS',
      label: 'Decimal → DMS Conversion',
      inputDisplay: '-15.250000°',
      primaryLabel: 'Degrees, Minutes, Seconds (DMS)',
      primaryValue: `-15° 15' 00.00"`,
      decimalDegrees: -15.25,
      normalizedWcbDegrees: normalizeWcb(-15.25),
      normalizedWcbDms: decimalToDms(normalizeWcb(-15.25), 2),
      qb: wcbToQb(normalizeWcb(-15.25)),
      inputAngleFormat: AngleFormat.DECIMAL,
      rawInputDecimal: -15.25,
    };
    const ddToDmsRestored = buildBearingRestoreState(ddToDmsRec);
    assert.equal(ddToDmsRestored.mode, 'DD_TO_DMS');
    assert.equal(ddToDmsRestored.decimalInput, '-15.250000');

    // 1f. NORMALIZE with raw unnormalized -45.5° and 405.25°
    for (const rawAngle of [-45.5, 405.25]) {
      const norm = normalizeWcb(rawAngle);
      const normRec: BearingResult = {
        mode: 'NORMALIZE',
        label: 'Bearing Normalization (0°–360°)',
        inputDisplay: `${rawAngle.toFixed(6)}°`,
        primaryLabel: 'Normalized Bearing (0° – 360°)',
        primaryValue: `${norm.toFixed(6)}°`,
        decimalDegrees: norm,
        normalizedWcbDegrees: norm,
        normalizedWcbDms: decimalToDms(norm, 2),
        qb: wcbToQb(norm),
        inputAngleFormat: AngleFormat.DECIMAL,
        rawInputDecimal: rawAngle,
      };
      const normRestored = buildBearingRestoreState(normRec);
      assert.equal(normRestored.mode, 'NORMALIZE');
      assert.equal(normRestored.decimalInput, rawAngle.toFixed(6));
      assertAlmostEqual(normalizeWcb(Number(normRestored.decimalInput)), norm, 1e-9);
    }
  });

  it('2. Falls back cleanly for legacy BearingResult records without optional metadata', () => {
    const legacyQb: BearingResult = {
      mode: 'QB_TO_WCB',
      label: 'QB → WCB Conversion',
      inputDisplay: `S 24° 15' 30.00" W`,
      primaryLabel: 'Whole Circle Bearing (WCB)',
      primaryValue: `204° 15' 30.00"`,
      decimalDegrees: 204.25833333333333,
      normalizedWcbDegrees: 204.25833333333333,
      normalizedWcbDms: decimalToDms(204.25833333333333, 2),
      qb: wcbToQb(204.25833333333333),
    };
    const restoredLegacyQb = buildBearingRestoreState(legacyQb, AngleFormat.DECIMAL);
    assert.equal(restoredLegacyQb.mode, 'QB_TO_WCB');
    assert.equal(restoredLegacyQb.inputAngleFormat, AngleFormat.DMS);
    assert.equal(restoredLegacyQb.quadrant, Quadrant.SW);
    assert.equal(restoredLegacyQb.dmsDeg, '24');
    assert.equal(restoredLegacyQb.dmsMin, '15');
    assert.equal(restoredLegacyQb.dmsSec, '30');

    const legacyWcb: BearingResult = {
      mode: 'WCB_TO_QB',
      label: 'WCB → QB Conversion',
      inputDisplay: '312.750000°',
      primaryLabel: 'Quadrantal Bearing (QB)',
      primaryValue: `N 47° 15' 00.00" W`,
      decimalDegrees: 312.75,
      normalizedWcbDegrees: 312.75,
      normalizedWcbDms: decimalToDms(312.75, 2),
      qb: wcbToQb(312.75),
    };
    const restoredLegacyWcb = buildBearingRestoreState(legacyWcb, AngleFormat.DMS);
    assert.equal(restoredLegacyWcb.inputAngleFormat, AngleFormat.DECIMAL);
    assert.equal(restoredLegacyWcb.decimalInput, '312.750000');
  });

  it('3. Display precision formats coordinates (2,3,4,6) & distances (2,3,4) while keeping internal Double math, CSV, and REPORT_PRECISION_POLICY invariant', () => {
    const coordRes = calculateCoordinates({
      startStation: 'BM-01',
      targetStation: 'TP-02',
      startEasting: 500000.123456,
      startNorthing: 800000.654321,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      bearingDecimal: 37.5,
      distance: 123.4567,
    });

    const expectedE = 500000.123456 + 123.4567 * Math.sin(degToRad(37.5));
    const expectedN = 800000.654321 + 123.4567 * Math.cos(degToRad(37.5));

    assert.equal(formatFixedClean(coordRes.newEasting, 2), expectedE.toFixed(2));
    assert.equal(formatFixedClean(coordRes.newEasting, 3), expectedE.toFixed(3));
    assert.equal(formatFixedClean(coordRes.newEasting, 4), expectedE.toFixed(4));
    assert.equal(formatFixedClean(coordRes.newEasting, 6), expectedE.toFixed(6));
    assert.equal(formatSignedFixed(-0.00001, 4), '0.0000');
    assert.equal(formatFixedClean(coordRes.distance, 2), '123.46');
    assert.equal(formatFixedClean(coordRes.distance, 3), '123.457');
    assert.equal(formatFixedClean(coordRes.distance, 4), '123.4567');

    // Internal Double accuracy untouched regardless of display precision
    assertAlmostEqual(coordRes.newEasting, expectedE, 1e-10);
    assertAlmostEqual(coordRes.newNorthing, expectedN, 1e-10);

    // Standardized Module 6 precision policy remains explicit & fixed
    assert.deepEqual(REPORT_PRECISION_POLICY, {
      coordinateDecimals: 4,
      distanceDecimals: 4,
      deltaDecimals: 4,
      wcbDecimalDegreesDecimals: 6,
      dmsSecondsDecimals: 2,
      residualAndRmseDecimals: 5,
      scaleFactorDecimals: 7,
      areaLargeUnitDecimals: 6,
    });

    // Traverse CSV remains strictly 4 decimals for traceability
    const travRes = calculateSequentialTraverse({
      traverseName: 'Precision Check Traverse',
      startStation: 'A',
      startEasting: 1000,
      startNorthing: 2000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      legs: [
        { fromStation: 'A', toStation: 'B', bearingDecimal: 45, distance: 100.1234 },
        { fromStation: 'B', toStation: 'C', bearingDecimal: 135, distance: 50.5678 },
      ],
    });
    const csv = exportTraverseScheduleToCsv(travRes);
    assert.ok(csv.includes('1000.0000,2000.0000'));
    assert.ok(
      csv.includes(`${travRes.schedule[1].easting.toFixed(4)},${travRes.schedule[1].northing.toFixed(4)}`)
    );
  });
});

describe('Module 11: Horizontal Curve Computation — Phase 1 Mathematical Engine', () => {
  it('1. Computes all simple circular curve elements and satisfies fundamental geometric identities', () => {
    const r = 300;
    const delta = 36;
    const halfRad = degToRad(delta) / 2;

    // Pure individual element functions
    assertAlmostEqual(calculateTangentLength(r, delta), r * Math.tan(halfRad), 1e-12);
    assertAlmostEqual(calculateCurveLength(r, delta), (Math.PI * r * delta) / 180, 1e-12);
    assertAlmostEqual(calculateLongChord(r, delta), 2 * r * Math.sin(halfRad), 1e-12);
    assertAlmostEqual(calculateExternalDistance(r, delta), r * (1 / Math.cos(halfRad) - 1), 1e-12);
    assertAlmostEqual(calculateMiddleOrdinate(r, delta), r * (1 - Math.cos(halfRad)), 1e-12);

    // Unified solver against textbook benchmark (R = 300 m, Δ = 36°, PI = 1500.0 m)
    const res = calculateHorizontalCurve({
      curveName: 'Highway Curve C-01',
      radius: r,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: delta,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 1500,
    });

    assertAlmostEqual(res.tangentLength, 97.47590886987189, 1e-10);
    assertAlmostEqual(res.curveLength, 188.49555921538757, 1e-10);
    assertAlmostEqual(res.longChord, 185.41019662496845, 1e-10);
    assertAlmostEqual(res.externalDistance, 15.43866727148016, 1e-10);
    assertAlmostEqual(res.middleOrdinate, 14.68304511145394, 1e-10);

    // Geometric identities
    assertAlmostEqual(Math.hypot(r, res.tangentLength), r + res.externalDistance, 1e-11);
    assertAlmostEqual(Math.hypot(r - res.middleOrdinate, res.longChord / 2), r, 1e-11);
    assertAlmostEqual(res.middleOrdinate, res.externalDistance * Math.cos(halfRad), 1e-12);
    assert.ok(res.longChord < res.curveLength && res.curveLength < 2 * res.tangentLength);

    // Chainages
    assert.ok(res.chainages !== null);
    assertAlmostEqual(res.chainages.piChainage, 1500, 1e-12);
    assertAlmostEqual(res.chainages.pcChainage, 1500 - res.tangentLength, 1e-12);
    assertAlmostEqual(res.chainages.ptChainage, 1500 - res.tangentLength + res.curveLength, 1e-12);
    assertAlmostEqual(res.chainages.piToPtShortening, 2 * res.tangentLength - res.curveLength, 1e-12);
    assert.equal(res.chainages.chainageEquationVerified, true);
    assert.equal(res.warnings.length, 0);
  });

  it('2. Supports DMS input, angle string parsing, closed-form 90° curve, and PC/PT chainage references', () => {
    const res90 = calculateHorizontalCurve({
      curveName: 'Quadrant Curve',
      radius: 100,
      angleFormat: AngleFormat.DMS,
      intersectionAngleDms: { degrees: 90, minutes: 0, seconds: 0 },
      chainageReference: CurveChainageReference.PC,
      referenceChainage: 1000,
    });

    assertAlmostEqual(res90.intersectionAngleDegrees, 90, 1e-12);
    assertAlmostEqual(res90.tangentLength, 100, 1e-12);
    assertAlmostEqual(res90.curveLength, 50 * Math.PI, 1e-12);
    assertAlmostEqual(res90.longChord, 100 * Math.SQRT2, 1e-12);
    assertAlmostEqual(res90.externalDistance, 100 * (Math.SQRT2 - 1), 1e-12);
    assertAlmostEqual(res90.middleOrdinate, 100 * (1 - Math.SQRT1_2), 1e-12);

    assert.ok(res90.chainages !== null);
    assertAlmostEqual(res90.chainages.pcChainage, 1000, 1e-12);
    assertAlmostEqual(res90.chainages.piChainage, 1100, 1e-12);
    assertAlmostEqual(res90.chainages.ptChainage, 1000 + 50 * Math.PI, 1e-12);

    // PT chainage back-computation
    const ptRef = calculateCurveChainages({
      referenceStation: CurveChainageReference.PT,
      referenceChainage: res90.chainages.ptChainage,
      tangentLength: res90.tangentLength,
      curveLength: res90.curveLength,
    });
    assertAlmostEqual(ptRef.pcChainage, 1000, 1e-11);
    assertAlmostEqual(ptRef.piChainage, 1100, 1e-11);

    // String angle parsing across DMS & decimal notations
    const expectedAngle = 42 + 18 / 60 + 30 / 3600;
    assertAlmostEqual(parseIntersectionAngleString(`42° 18' 30"`), expectedAngle, 1e-12);
    assertAlmostEqual(parseIntersectionAngleString('42 18 30'), expectedAngle, 1e-12);
    assertAlmostEqual(parseIntersectionAngleString('42d 18m 30s'), expectedAngle, 1e-12);
    assertAlmostEqual(parseIntersectionAngleString('42.30833333333333°'), expectedAngle, 1e-12);
  });

  it('3. Preserves full Double precision internally and rounds only for display formatting', () => {
    const res = calculateHorizontalCurve({
      radius: 450.25,
      angleFormat: AngleFormat.DMS,
      intersectionAngleDms: { degrees: 42, minutes: 18, seconds: 30 },
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 2400,
    });

    const fmt2 = formatHorizontalCurveResult(res, { distancePrecision: 2 });
    const fmt4 = formatHorizontalCurveResult(res, { distancePrecision: 4 });

    assert.equal(fmt2.radius, '450.25');
    assert.equal(fmt4.radius, '450.2500');
    assert.equal(fmt4.intersectionAngleDms, `42° 18' 30.00"`);
    assert.equal(fmt4.intersectionAngleDecimal, '42.308333°');
    assert.notEqual(res.tangentLength, Number(fmt2.tangentLength));
    assert.equal(formatChainageStation(2400, 4), '2+400.0000');
    assert.equal(formatChainageStation(50.25, 2), '0+050.25');
  });

  it('4. Handles small and large angle boundaries accurately without cancellation or NaN/Infinity', () => {
    // Very small deflection angle Δ = 0.001° (1 - cos would cancel severely without sin^2 identity)
    const tiny = calculateHorizontalCurve({
      radius: 1000,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 0.001,
    });
    const halfTinyRad = degToRad(0.0005);
    assertAlmostEqual(tiny.middleOrdinate, 1000 * ((halfTinyRad * halfTinyRad) / 2), 1e-15);
    assert.ok(tiny.middleOrdinate > 0 && Number.isFinite(tiny.middleOrdinate));
    assert.ok(tiny.externalDistance > tiny.middleOrdinate);
    assert.equal(tiny.chainages, null);
    assert.ok(tiny.warnings.some((w) => w.includes('Δ < 0.5°')));

    // Large deflection angle near 180° boundary (179.999°)
    const wide = calculateHorizontalCurve({
      radius: 250,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 179.999,
    });
    assert.ok(Number.isFinite(wide.tangentLength) && wide.tangentLength > 1e7);
    assert.ok(Number.isFinite(wide.externalDistance) && wide.externalDistance > 1e7);
    assertAlmostEqual(wide.longChord, 500, 1e-7);
    assert.ok(wide.warnings.some((w) => w.includes('Δ > 160°')));

    // Negative PC chainage produces informative warning while keeping equations exact
    const negPc = calculateHorizontalCurve({
      radius: 300,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 60,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 50,
    });
    assert.ok(negPc.chainages !== null && negPc.chainages.pcChainage < 0);
    assert.ok(negPc.warnings.some((w) => w.includes('negative')));
  });

  it('5. Rejects zero/negative radius, invalid angles (<=0° or >=180°), bad DMS, and NaN/Infinity/overflow', () => {
    const invalidCases = [
      { radius: 0, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 30 },
      { radius: -150, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 30 },
      { radius: Number.NaN, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 30 },
      { radius: Number.POSITIVE_INFINITY, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 30 },
      { radius: 200, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: Number.NaN },
      { radius: 200, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: Number.NEGATIVE_INFINITY },
      { radius: 200, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 0 },
      { radius: 200, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: -10 },
      { radius: 200, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 180 },
      { radius: 200, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 210 },
      // Underflow at 180 - 1e-16 where halfRad rounds to PI/2
      { radius: 200, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 180 - 1e-16 },
      // Tangent overflow to Infinity
      { radius: Number.MAX_VALUE, angleFormat: AngleFormat.DECIMAL, intersectionAngleDecimal: 179 },
      // Invalid DMS
      {
        radius: 200,
        angleFormat: AngleFormat.DMS,
        intersectionAngleDms: { degrees: -15, minutes: 0, seconds: 0 },
      },
      {
        radius: 200,
        angleFormat: AngleFormat.DMS,
        intersectionAngleDms: { degrees: 30, minutes: 60, seconds: 0 },
      },
      {
        radius: 200,
        angleFormat: AngleFormat.DMS,
        intersectionAngleDms: { degrees: 30, minutes: 10, seconds: 60 },
      },
      // Non-finite reference chainage
      {
        radius: 200,
        angleFormat: AngleFormat.DECIMAL,
        intersectionAngleDecimal: 30,
        referenceChainage: Number.NaN,
      },
    ];

    for (const bad of invalidCases) {
      assert.throws(() => calculateHorizontalCurve(bad), SurveyValidationError);
    }

    for (const badRaw of ['', '0', '180', '-5', '45.2 abc', '30 65 00']) {
      assert.throws(() => parseIntersectionAngleString(badRaw), SurveyValidationError);
    }
  });
});

// ============================================================================
// MODULE 12 — LEVELLING COMPUTATION (PHASE 1 MATHEMATICAL ENGINE)
// ============================================================================

describe('Module 12: Levelling Computation — Phase 1 Mathematical Engine', () => {
  it('1. Basic HI computation with Intermediate Sights (IS)', () => {
    // BM1 RL = 100.000
    // Setup 1: BS(BM1)=1.450 -> HI = 101.450
    // IS(P1)=2.120 -> RL = 99.330
    // IS(P2)=1.875 -> RL = 99.575
    // FS(BM2)=0.920 -> RL = 100.530
    const res = calculateLevelling({
      runName: 'Single Setup HI Test',
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.45, chainage: 0 },
        { pointId: 'P1', observationType: LevellingObservationType.IS, staffReading: 2.12, chainage: 20 },
        { pointId: 'P2', observationType: LevellingObservationType.IS, staffReading: 1.875, chainage: 40 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 0.92, chainage: 60 },
      ],
    });

    assert.equal(res.setupCount, 1);
    assert.equal(res.groundPointCount, 4);
    assert.equal(res.observationCount, 4);
    assertAlmostEqual(res.finalRl, 100.53, 1e-12);
    assertAlmostEqual(res.points[0].heightOfInstrument!, 101.45, 1e-12);
    assertAlmostEqual(res.points[1].reducedLevel, 99.33, 1e-12);
    assertAlmostEqual(res.points[2].reducedLevel, 99.575, 1e-12);
    assertAlmostEqual(res.points[3].reducedLevel, 100.53, 1e-12);
    assert.equal(res.points[1].rise, null);
    assert.equal(res.points[1].fall, null);
    assert.equal(res.arithmeticCheck.passed, true);
    assertAlmostEqual(res.arithmeticCheck.bsMinusFs, 0.53, 1e-12);
    assertAlmostEqual(res.arithmeticCheck.rlDifference, 0.53, 1e-12);
  });

  it('2 & 3. HI computation with multiple setups and turning points (single ground point per TP)', () => {
    // BM1 (100.000) -> Setup 1: BS(1.500) -> HI=101.500, IS(A=1.800 -> 99.700), FS(TP1=2.100 -> 99.400)
    // Setup 2: BS(TP1=1.200) -> HI=100.600, IS(B=0.950 -> 99.650), FS(TP2=1.750 -> 98.850)
    // Setup 3: BS(TP2=2.050) -> HI=100.900, FS(BM2=1.150 -> 99.750)
    const res = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      setups: [
        {
          backSight: { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5, sightDistance: 25 },
          intermediateSights: [
            { pointId: 'A', observationType: LevellingObservationType.IS, staffReading: 1.8 },
          ],
          foreSight: { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 2.1, sightDistance: 25 },
        },
        {
          backSight: { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.2, sightDistance: 30 },
          intermediateSights: [
            { pointId: 'B', observationType: LevellingObservationType.IS, staffReading: 0.95 },
          ],
          foreSight: { pointId: 'TP2', observationType: LevellingObservationType.FS, staffReading: 1.75, sightDistance: 30 },
        },
        {
          backSight: { pointId: 'TP2', observationType: LevellingObservationType.BS, staffReading: 2.05, sightDistance: 20 },
          foreSight: { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.15, sightDistance: 20 },
        },
      ],
    });

    assert.equal(res.setupCount, 3);
    // Ground points: BM1, A, TP1, B, TP2, BM2 => 6 unique ground points (TPs never double-counted)
    assert.equal(res.groundPointCount, 6);
    assert.equal(res.points.map((p) => p.pointId).join(','), 'BM1,A,TP1,B,TP2,BM2');

    const tp1 = res.points[2];
    assert.equal(tp1.isTurningPoint, true);
    assertAlmostEqual(tp1.foreSightReading!, 2.1, 1e-12);
    assertAlmostEqual(tp1.backSightReading!, 1.2, 1e-12);
    assertAlmostEqual(tp1.reducedLevel, 99.4, 1e-12);
    assertAlmostEqual(tp1.heightOfInstrument!, 100.6, 1e-12); // New HI after BS on TP1

    const tp2 = res.points[4];
    assert.equal(tp2.isTurningPoint, true);
    assertAlmostEqual(tp2.reducedLevel, 98.85, 1e-12);
    assertAlmostEqual(tp2.heightOfInstrument!, 100.9, 1e-12);

    assertAlmostEqual(res.finalRl, 99.75, 1e-12);
    assertAlmostEqual(res.totalComputedDistance!, 150, 1e-12); // 50 + 60 + 40
    assert.equal(res.arithmeticCheck.passed, true);
  });

  it('4, 5 & 6. Rise and Fall computation across single/multiple setups, matching HI exactly and skipping TP FS-to-BS link', () => {
    const commonObs = [
      { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
      { pointId: 'A', observationType: LevellingObservationType.IS, staffReading: 1.8 },   // Fall 0.300 -> 99.700
      { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 2.1 }, // Fall 0.300 -> 99.400
      { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.2 }, // Same TP, NO rise/fall from 2.1 to 1.2!
      { pointId: 'B', observationType: LevellingObservationType.IS, staffReading: 0.95 },  // Rise 0.250 (1.2 - 0.95) -> 99.650
      { pointId: 'TP2', observationType: LevellingObservationType.FS, staffReading: 1.75 },// Fall 0.800 (0.95 - 1.75) -> 98.850
      { pointId: 'TP2', observationType: LevellingObservationType.BS, staffReading: 2.05 },
      { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.15 },// Rise 0.900 (2.05 - 1.15) -> 99.750
    ];

    const hiRes = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      observations: commonObs,
    });
    const rfRes = calculateLevelling({
      method: LevellingMethod.RISE_AND_FALL,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      observations: commonObs,
    });

    assert.equal(rfRes.groundPointCount, hiRes.groundPointCount);
    for (let i = 0; i < rfRes.points.length; i++) {
      assertAlmostEqual(rfRes.points[i].reducedLevel, hiRes.points[i].reducedLevel, 1e-12);
      assert.equal(rfRes.points[i].heightOfInstrument, null);
    }

    // Verify per-point Rise / Fall values:
    assertAlmostEqual(rfRes.points[1].fall!, 0.3, 1e-12); // A (unrounded IEEE-754 Double)
    assert.equal(rfRes.points[1].rise, null);
    assertAlmostEqual(rfRes.points[2].fall!, 0.3, 1e-12); // TP1 computed from previous setup FS (1.8 - 2.1)
    assertAlmostEqual(rfRes.points[3].rise!, 0.25, 1e-12);// B computed from TP1 BS (1.20) - IS (0.95), NOT TP1 FS!
    assertAlmostEqual(rfRes.points[4].fall!, 0.8, 1e-12); // TP2
    assertAlmostEqual(rfRes.points[5].rise!, 0.9, 1e-12); // BM2

    // ΣRise = 0.25 + 0.90 = 1.15, ΣFall = 0.30 + 0.30 + 0.80 = 1.40, ΣRise - ΣFall = -0.25 = Last - First (99.75 - 100.00)
    assertAlmostEqual(rfRes.arithmeticCheck.sumRises!, 1.15, 1e-12);
    assertAlmostEqual(rfRes.arithmeticCheck.sumFalls!, 1.40, 1e-12);
    assertAlmostEqual(rfRes.arithmeticCheck.riseMinusFall!, -0.25, 1e-12);
    assertAlmostEqual(rfRes.arithmeticCheck.bsMinusFs, -0.25, 1e-12);
    assert.equal(rfRes.arithmeticCheck.passed, true);
  });

  it('7. Arithmetic checks verified (ΣBS - ΣFS and ΣRise - ΣFall = Last RL - First RL) with configurable tolerance', () => {
    const res = calculateLevelling({
      method: LevellingMethod.RISE_AND_FALL,
      benchmarkId: 'BM-A',
      startingRl: 54.321,
      arithmeticTolerance: 1e-9,
      observations: [
        { pointId: 'BM-A', observationType: LevellingObservationType.BS, staffReading: 0.845 },
        { pointId: 'S1', observationType: LevellingObservationType.IS, staffReading: 1.932 },
        { pointId: 'S2', observationType: LevellingObservationType.IS, staffReading: 1.932 }, // zero diff
        { pointId: 'BM-B', observationType: LevellingObservationType.FS, staffReading: 2.418 },
      ],
    });

    assertAlmostEqual(res.arithmeticCheck.sumBackSights, 0.845, 1e-12);
    assertAlmostEqual(res.arithmeticCheck.sumForeSights, 2.418, 1e-12);
    assertAlmostEqual(res.arithmeticCheck.bsMinusFs, -1.573, 1e-12);
    assertAlmostEqual(res.arithmeticCheck.sumRises!, 0, 1e-12);
    assertAlmostEqual(res.arithmeticCheck.sumFalls!, 1.573, 1e-12);
    assertAlmostEqual(res.arithmeticCheck.rlDifference, -1.573, 1e-12);
    assert.ok(res.arithmeticCheck.residual <= 1e-9);
    assert.equal(res.arithmeticCheck.passed, true);
  });

  it('8 & 9. Closed levelling run (distinct closing BM and loop back to BM1) and signed closing error', () => {
    // Computed closing RL = 100.000 + (1.500 - 1.485) = 100.015; Known closing RL = 100.000 => Error = +0.015
    const positiveErrLoop = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      closingBenchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
        { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.2 },
        { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.3 },
        { pointId: 'BM1', observationType: LevellingObservationType.FS, staffReading: 1.585 },
      ],
    });

    assert.equal(positiveErrLoop.closure.isClosedRun, true);
    assert.equal(positiveErrLoop.points[positiveErrLoop.points.length - 1].isClosingPoint, true);
    assertAlmostEqual(positiveErrLoop.closure.computedClosingRl, 100.015, 1e-12);
    assertAlmostEqual(positiveErrLoop.closure.closingError!, 0.015, 1e-12);
    assertAlmostEqual(positiveErrLoop.closure.absoluteMisclosure!, 0.015, 1e-12);
    // No allowableMisclosureSpec supplied -> must NOT invent SURCON / standard
    assert.equal(positiveErrLoop.closure.closureStatus, LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED);
    assert.equal(positiveErrLoop.closure.allowableMisclosure, null);
    assert.equal(positiveErrLoop.closure.isWithinTolerance, null);
    assert.ok(positiveErrLoop.warnings.some((w) => w.code === 'TOLERANCE_NOT_SPECIFIED'));

    // Negative closing error: Computed = 50.000 + (1.200 - 1.224) = 49.976; Known = 50.000 => Error = -0.024
    const negativeErr = calculateLevelling({
      method: LevellingMethod.RISE_AND_FALL,
      benchmarkId: 'BM_START',
      closingBenchmarkId: 'BM_END',
      startingRl: 50.0,
      knownClosingRl: 50.0,
      observations: [
        { pointId: 'BM_START', observationType: LevellingObservationType.BS, staffReading: 1.2 },
        { pointId: 'BM_END', observationType: LevellingObservationType.FS, staffReading: 1.224 },
      ],
    });
    assertAlmostEqual(negativeErr.closure.closingError!, -0.024, 1e-12);
    assertAlmostEqual(negativeErr.closure.absoluteMisclosure!, 0.024, 1e-12);
  });

  it('10. Missing closing RL treats run as OPEN_RUN, emits warning, and refuses adjustment', () => {
    const openRun = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.4, chainage: 0 },
        { pointId: 'P1', observationType: LevellingObservationType.FS, staffReading: 1.9, chainage: 100 },
      ],
    });

    assert.equal(openRun.closure.isClosedRun, false);
    assert.equal(openRun.closure.closingError, null);
    assert.equal(openRun.closure.closureStatus, LevellingClosureStatus.OPEN_RUN);
    assert.ok(openRun.warnings.some((w) => w.code === 'OPEN_LEVELLING_RUN'));

    assert.throws(
      () => adjustLevelling(openRun, LevellingAdjustmentMethod.EQUAL_STATION),
      SurveyValidationError
    );
    assert.throws(
      () =>
        calculateLevelling({
          method: LevellingMethod.HI,
          benchmarkId: 'BM1',
          startingRl: 100.0,
          adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
          observations: [
            { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.4, chainage: 0 },
            { pointId: 'P1', observationType: LevellingObservationType.FS, staffReading: 1.9, chainage: 100 },
          ],
        }),
      SurveyValidationError
    );
  });

  it('11 & 14. Rejects missing BS/FS and invalid observation sequences or mismatched turning points', () => {
    const invalidInputs = [
      // Empty observations
      { method: LevellingMethod.HI, benchmarkId: 'BM1', startingRl: 100, observations: [] },
      // Starts with IS
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.IS, staffReading: 1.2 },
          { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.4 },
        ],
      },
      // Starts with FS
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.FS, staffReading: 1.2 },
        ],
      },
      // Missing FS (only BS)
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
        ],
      },
      // Two BS without closing FS
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
          { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.3 },
          { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.4 },
        ],
      },
      // Two FS back-to-back without intervening BS
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
          { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.3 },
          { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.4 },
        ],
      },
      // Ending on IS instead of FS
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
          { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.3 },
          { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.1 },
          { pointId: 'P1', observationType: LevellingObservationType.IS, staffReading: 1.5 },
        ],
      },
      // Turning point mismatch between Setup 1 FS (TP1) and Setup 2 BS (TP_WRONG)
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
          { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.5 },
          { pointId: 'TP_WRONG', observationType: LevellingObservationType.BS, staffReading: 1.1 },
          { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.6 },
        ],
      },
      // First BS pointId != benchmarkId
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        observations: [
          { pointId: 'BM_OTHER', observationType: LevellingObservationType.BS, staffReading: 1.2 },
          { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5 },
        ],
      },
      // Closing benchmark mismatch
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        closingBenchmarkId: 'BM_EXPECTED',
        startingRl: 100,
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
          { pointId: 'BM_ACTUAL', observationType: LevellingObservationType.FS, staffReading: 1.5 },
        ],
      },
      // Structured setup with invalid observationType in intermediateSights
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        setups: [
          {
            backSight: { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
            intermediateSights: [
              { pointId: 'P1', observationType: LevellingObservationType.FS, staffReading: 1.5 },
            ],
            foreSight: { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.6 },
          },
        ],
      },
      // Supplying both setups and observations simultaneously
      {
        method: LevellingMethod.HI,
        benchmarkId: 'BM1',
        startingRl: 100,
        setups: [
          {
            backSight: { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
            foreSight: { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5 },
          },
        ],
        observations: [
          { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
          { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5 },
        ],
      },
    ];

    for (const bad of invalidInputs) {
      assert.throws(() => calculateLevelling(bad), SurveyValidationError);
    }
  });

  it('12. Rejects negative/NaN/Infinity staff readings while allowing 0.000 with ZERO_STAFF_READING warning', () => {
    for (const badReading of [-0.001, -2.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      assert.throws(
        () =>
          calculateLevelling({
            method: LevellingMethod.HI,
            benchmarkId: 'BM1',
            startingRl: 100,
            observations: [
              { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: badReading },
              { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.2 },
            ],
          }),
        SurveyValidationError
      );
    }

    const zeroOk = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 0 },
      ],
    });
    assertAlmostEqual(zeroOk.finalRl, 101.5, 1e-12);
    assert.ok(zeroOk.warnings.some((w) => w.code === 'ZERO_STAFF_READING'));
  });

  it('13. Rejects invalid duplicate point identifiers while allowing valid TP link and closed loop to BM1', () => {
    const duplicateCases = [
      // IS matching BS in same setup
      [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
        { pointId: 'BM1', observationType: LevellingObservationType.IS, staffReading: 1.4 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5 },
      ],
      // IS repeated in Setup 2
      [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
        { pointId: 'P1', observationType: LevellingObservationType.IS, staffReading: 1.4 },
        { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.5 },
        { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.1 },
        { pointId: 'P1', observationType: LevellingObservationType.IS, staffReading: 1.3 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.6 },
      ],
      // Non-final FS returning to BM1 mid-run
      [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
        { pointId: 'BM1', observationType: LevellingObservationType.FS, staffReading: 1.5 },
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.1 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.6 },
      ],
      // TP1 reused later as non-adjacent FS
      [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
        { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.5 },
        { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.1 },
        { pointId: 'TP2', observationType: LevellingObservationType.FS, staffReading: 1.6 },
        { pointId: 'TP2', observationType: LevellingObservationType.BS, staffReading: 1.4 },
        { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.7 },
      ],
    ];

    for (const obs of duplicateCases) {
      assert.throws(
        () =>
          calculateLevelling({
            method: LevellingMethod.HI,
            benchmarkId: 'BM1',
            startingRl: 100,
            observations: obs,
          }),
        SurveyValidationError
      );
    }
  });

  it('15. Rejects negative/non-finite distances, decreasing chainages, and inconsistent TP chainages', () => {
    // Negative sight distance
    assert.throws(
      () =>
        calculateLevelling({
          method: LevellingMethod.HI,
          benchmarkId: 'BM1',
          startingRl: 100,
          observations: [
            { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2, sightDistance: -10 },
            { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5, sightDistance: 20 },
          ],
        }),
      SurveyValidationError
    );

    // Negative totalLevellingLength
    assert.throws(
      () =>
        calculateLevelling({
          method: LevellingMethod.HI,
          benchmarkId: 'BM1',
          startingRl: 100,
          totalLevellingLength: -100,
          observations: [
            { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
            { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5 },
          ],
        }),
      SurveyValidationError
    );

    // Decreasing chainage
    assert.throws(
      () =>
        calculateLevelling({
          method: LevellingMethod.HI,
          benchmarkId: 'BM1',
          startingRl: 100,
          observations: [
            { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2, chainage: 100 },
            { pointId: 'P1', observationType: LevellingObservationType.IS, staffReading: 1.4, chainage: 80 },
            { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5, chainage: 150 },
          ],
        }),
      SurveyValidationError
    );

    // Mismatched chainages on same Turning Point TP1
    assert.throws(
      () =>
        calculateLevelling({
          method: LevellingMethod.HI,
          benchmarkId: 'BM1',
          startingRl: 100,
          observations: [
            { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2, chainage: 0 },
            { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.4, chainage: 100 },
            { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.1, chainage: 120 },
            { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.5, chainage: 200 },
          ],
        }),
      SurveyValidationError
    );
  });

  it('16. Configurable allowable misclosure evaluation (FIXED, K_SQRT_DIST, K_SQRT_SETUPS, and EXACT_CLOSURE)', () => {
    const baseObs = [
      { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5, chainage: 0 },
      { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.3, chainage: 500 },
      { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.4, chainage: 500 },
      { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.588, chainage: 1000 }, // computed RL = 100.012
    ];

    // Computed = 100.012, Known = 100.000 => misclosure = +0.012 m over 1.0 km, 2 setups

    // 1. K_SQRT_DIST with k = 0.015 (allowable = 0.015 * sqrt(1.0) = 0.015 >= 0.012 => WITHIN_TOLERANCE)
    const distPass = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      observations: baseObs,
      allowableMisclosureSpec: { mode: 'K_SQRT_DIST', coefficientK: 0.015 },
    });
    assertAlmostEqual(distPass.closure.allowableMisclosure!, 0.015, 1e-12);
    assert.equal(distPass.closure.isWithinTolerance, true);
    assert.equal(distPass.closure.closureStatus, LevellingClosureStatus.WITHIN_TOLERANCE);

    // 2. K_SQRT_DIST with k = 0.010 (allowable = 0.010 < 0.012 => EXCEEDS_TOLERANCE + warning)
    const distFail = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      observations: baseObs,
      allowableMisclosureSpec: { mode: 'K_SQRT_DIST', coefficientK: 0.010 },
    });
    assertAlmostEqual(distFail.closure.allowableMisclosure!, 0.010, 1e-12);
    assert.equal(distFail.closure.isWithinTolerance, false);
    assert.equal(distFail.closure.closureStatus, LevellingClosureStatus.EXCEEDS_TOLERANCE);
    assert.ok(distFail.warnings.some((w) => w.code === 'MISCLOSURE_EXCEEDS_ALLOWABLE'));

    // 3. K_SQRT_SETUPS with k = 0.010 -> allowable = 0.010 * sqrt(2) ~= 0.014142 > 0.012
    const setupPass = calculateLevelling({
      method: LevellingMethod.RISE_AND_FALL,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      observations: baseObs,
      allowableMisclosureSpec: { mode: 'K_SQRT_SETUPS', coefficientK: 0.010 },
    });
    assertAlmostEqual(setupPass.closure.allowableMisclosure!, 0.010 * Math.sqrt(2), 1e-12);
    assert.equal(setupPass.closure.closureStatus, LevellingClosureStatus.WITHIN_TOLERANCE);

    // 4. FIXED mode failing
    const fixedFail = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      observations: baseObs,
      allowableMisclosureSpec: { mode: 'FIXED', maxAllowedError: 0.005 },
    });
    assert.equal(fixedFail.closure.closureStatus, LevellingClosureStatus.EXCEEDS_TOLERANCE);

    // 5. Exact closure
    const exact = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.012,
      observations: baseObs,
    });
    assert.equal(exact.closure.closureStatus, LevellingClosureStatus.EXACT_CLOSURE);
    assertAlmostEqual(exact.closure.closingError!, 0, 1e-12);

    // 6. Missing distance for K_SQRT_DIST throws SurveyValidationError
    assert.throws(
      () =>
        calculateLevelling({
          method: LevellingMethod.HI,
          benchmarkId: 'BM1',
          startingRl: 100.0,
          knownClosingRl: 100.0,
          allowableMisclosureSpec: { mode: 'K_SQRT_DIST', coefficientK: 0.012 },
          observations: [
            { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
            { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.488 },
          ],
        }),
      SurveyValidationError
    );
  });

  it('17 & 19. Distance-based adjustment (PROPORTIONAL_DISTANCE) with chainages, IS HI fallback, and closing verification', () => {
    // 3 setups, total 1000m, closing error = +0.020 m => totalCorrection = -0.020 m
    // Unadjusted: BM1=100.000 (ch 0), IS1=99.600 (no chainage -> Setup 1 HI anchor dist=0 => corr=0),
    // TP1=99.500 (ch 250 -> corr=-0.005), IS2=99.200 (ch 400 -> corr=-0.008),
    // TP2=100.100 (ch 750 -> corr=-0.015), BM2=100.020 (ch 1000 -> corr=-0.020 => adj 100.000)
    const res = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.4, chainage: 0 },
        { pointId: 'IS1', observationType: LevellingObservationType.IS, staffReading: 1.8 }, // omitted chainage
        { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.9, chainage: 250 },
        { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.2, chainage: 250 },
        { pointId: 'IS2', observationType: LevellingObservationType.IS, staffReading: 1.5, chainage: 400 },
        { pointId: 'TP2', observationType: LevellingObservationType.FS, staffReading: 0.6, chainage: 750 },
        { pointId: 'TP2', observationType: LevellingObservationType.BS, staffReading: 1.1, chainage: 750 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.18, chainage: 1000 },
      ],
    });

    assert.ok(res.adjustment !== null);
    const adj = res.adjustment!;
    assert.equal(adj.method, LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE);
    assertAlmostEqual(adj.totalCorrection, -0.020, 1e-12);
    assertAlmostEqual(adj.totalDistanceUsed!, 1000, 1e-12);
    assert.equal(adj.adjustmentVerified, true);
    assertAlmostEqual(adj.adjustedClosingRl, 100.0, 1e-12);
    assert.ok(adj.warnings.some((w) => w.code === 'IS_ADJUSTED_BY_SETUP_HI'));

    // Unadjusted RLs preserved independently
    assertAlmostEqual(res.points[2].reducedLevel, 99.5, 1e-12); // TP1 unadjusted
    assertAlmostEqual(res.finalRl, 100.02, 1e-12);

    // Adjusted point checks
    assertAlmostEqual(adj.points[0].correction, 0, 1e-12);      // BM1
    assertAlmostEqual(adj.points[1].correction, 0, 1e-12);      // IS1 via Setup 1 HI (dist 0)
    assertAlmostEqual(adj.points[2].correction, -0.005, 1e-12); // TP1 @ 250m
    assertAlmostEqual(adj.points[2].adjustedRl, 99.495, 1e-12);
    assertAlmostEqual(adj.points[3].correction, -0.008, 1e-12); // IS2 @ 400m
    assertAlmostEqual(adj.points[4].correction, -0.015, 1e-12); // TP2 @ 750m
    assertAlmostEqual(adj.points[5].correction, -0.020, 1e-12); // BM2 @ 1000m
    assertAlmostEqual(adj.points[5].adjustedRl, 100.0, 1e-12);

    // Error if proportional distance adjustment is requested when no distances exist
    const noDistClosed = calculateLevelling({
      method: LevellingMethod.HI,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.4 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.42 },
      ],
    });
    assert.throws(
      () => adjustLevelling(noDistClosed, LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE),
      SurveyValidationError
    );
  });

  it('18 & 19. Equal-station adjustment (EQUAL_STATION) across multiple setups and IS verification', () => {
    // 2 setups, knownClosingRl = 100.000, unadjusted = 99.980 => totalCorrection = +0.020 (+0.010 per setup)
    const res = calculateLevelling({
      method: LevellingMethod.RISE_AND_FALL,
      benchmarkId: 'BM1',
      startingRl: 100.0,
      knownClosingRl: 100.0,
      adjustmentMethod: LevellingAdjustmentMethod.EQUAL_STATION,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
        { pointId: 'IS1', observationType: LevellingObservationType.IS, staffReading: 1.7 },   // 99.800 (Setup 1 -> 0/2)
        { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.6 },   // 99.900 (End Setup 1 -> 1/2 = +0.010)
        { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.3 },
        { pointId: 'IS2', observationType: LevellingObservationType.IS, staffReading: 1.45 },  // 99.750 (Setup 2 IS uses Setup 2 HI = TP1 -> 1/2 = +0.010)
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.22 },  // 99.980 (End Setup 2 -> 2/2 = +0.020)
      ],
    });

    const adj = res.adjustment!;
    assert.equal(adj.method, LevellingAdjustmentMethod.EQUAL_STATION);
    assert.equal(adj.setupCountUsed, 2);
    assertAlmostEqual(adj.totalCorrection, 0.02, 1e-12);
    assert.equal(adj.adjustmentVerified, true);
    assertAlmostEqual(adj.adjustedClosingRl, 100.0, 1e-12);

    assertAlmostEqual(adj.points[0].correction, 0, 1e-12);     // BM1
    assertAlmostEqual(adj.points[1].correction, 0, 1e-12);     // IS1 (Setup 1 anchor)
    assertAlmostEqual(adj.points[2].correction, 0.01, 1e-12);  // TP1
    assertAlmostEqual(adj.points[2].adjustedRl, 99.91, 1e-12);
    assertAlmostEqual(adj.points[3].correction, 0.01, 1e-12);  // IS2 (Setup 2 HI anchored at TP1)
    assertAlmostEqual(adj.points[3].adjustedRl, 99.76, 1e-12);
    assertAlmostEqual(adj.points[4].correction, 0.02, 1e-12);  // BM2
    assertAlmostEqual(adj.points[4].adjustedRl, 100.0, 1e-12);
  });

  it('20. Preserves Double precision, handles negative starting RL / Feet / overflow guards, and formats display strings', () => {
    const res = calculateLevelling({
      runName: 'Mine Shaft Benchmark',
      method: LevellingMethod.HI,
      unit: LevellingUnit.FEET,
      benchmarkId: 'BM-SUB',
      startingRl: -12.34567,
      knownClosingRl: -12.35,
      adjustmentMethod: LevellingAdjustmentMethod.EQUAL_STATION,
      observations: [
        { pointId: 'BM-SUB', observationType: LevellingObservationType.BS, staffReading: 4.123456, chainage: 0 },
        { pointId: 'BM-END', observationType: LevellingObservationType.FS, staffReading: 4.131234, chainage: 300 },
      ],
    });

    // Unrounded double precision preserved
    const expectedFinal = -12.34567 + 4.123456 - 4.131234;
    assertAlmostEqual(res.finalRl, expectedFinal, 1e-14);
    assertAlmostEqual(res.adjustment!.adjustedClosingRl, -12.35, 1e-13);

    // Formatting helper
    const formatted = formatLevellingResult(res, { rlPrecision: 4, readingPrecision: 3 });
    assert.equal(formatted.unitSymbol, 'ft');
    assert.equal(formatted.methodLabel, 'Height of Instrument (HI)');
    assert.equal(formatted.startingRl, '-12.3457');
    assert.equal(formatted.adjustedClosingRl, '-12.3500');
    assert.equal(formatted.points[0].backSight, '4.123');
    assert.equal(formatted.points[1].foreSight, '4.131');

    // Overflow guard on huge Double sum
    assert.throws(
      () =>
        calculateLevelling({
          method: LevellingMethod.HI,
          benchmarkId: 'BM-MAX',
          startingRl: Number.MAX_VALUE,
          observations: [
            { pointId: 'BM-MAX', observationType: LevellingObservationType.BS, staffReading: Number.MAX_VALUE },
            { pointId: 'BM-END', observationType: LevellingObservationType.FS, staffReading: 1.0 },
          ],
        }),
      SurveyValidationError
    );
  });
});
