import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import zlib from 'node:zlib';
import {
  AdjustmentMethod,
  AngleFormat,
  AreaConvertUnit,
  BearingSystem,
  CurveChainageReference,
  DistanceUnit,
  LevellingAdjustmentMethod,
  LevellingClosureStatus,
  LevellingInput,
  LevellingMethod,
  LevellingObservationType,
  LevellingUnit,
  REPORT_TEMPLATES,
  ReportType,
  SavedComputation,
  calculateCoordinateTransformation,
  calculateCoordinates,
  calculateDistanceAndBearing,
  calculateHorizontalCurve,
  calculateLevelling,
  calculatePolygonArea,
  calculateSequentialTraverse,
  calculateTraverseAdjustment,
  decimalToDms,
  exportCompleteReportToCsv,
  exportLevellingAdjustmentCsv,
  exportLevellingChecksCsv,
  exportLevellingFieldBookCsv,
  exportLevellingRlScheduleCsv,
  exportReportTableToCsv,
  generateSurveyReport,
  generateSurveyReportPdfBytes,
  ParameterEstimationMode,
  TransformationMethod,
  TraverseType,
  wcbToQb,
} from './index.ts';
import {
  ReportKeyValueStore,
  duplicateSavedReport,
  loadSavedReports,
  recordReportExport,
  renameSavedReport,
  saveNewReport,
} from '../../data/reportStorage.ts';

function createMemoryStore(): ReportKeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function decodePdfStrings(bytes: Uint8Array): string {
  const latin1 = Buffer.from(bytes).toString('latin1');
  const chunks: string[] = [latin1];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(latin1)) !== null) {
    const rawStream = Buffer.from(match[1], 'latin1');
    try {
      chunks.push(zlib.inflateSync(rawStream).toString('latin1'));
    } catch {
      // Uncompressed or non-zlib stream; latin1 already captures ASCII literals
    }
  }
  return chunks
    .join('\n')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')');
}

function makeStandardTwoSetupInput(
  overrides: Partial<LevellingInput> = {}
): LevellingInput {
  return {
    runName: 'Campus Loop Bench Run',
    method: LevellingMethod.HI,
    unit: LevellingUnit.METRES,
    benchmarkId: 'BM-101',
    benchmarkDescription: 'Concrete brass pin at North Gate',
    startingRl: 100.0,
    knownClosingRl: 100.85,
    closingBenchmarkId: 'BM-102',
    setups: [
      {
        setupId: 'S1',
        backSight: {
          pointId: 'BM-101',
          observationType: LevellingObservationType.BS,
          staffReading: 1.45,
          chainage: 0,
          sightDistance: 25,
        },
        intermediateSights: [
          {
            pointId: 'A1',
            observationType: LevellingObservationType.IS,
            staffReading: 1.2,
            description: 'Curb invert',
            chainage: 20,
            sightDistance: 20,
          },
        ],
        foreSight: {
          pointId: 'TP-1',
          observationType: LevellingObservationType.FS,
          staffReading: 0.95,
          description: 'Turn stone',
          chainage: 50,
          sightDistance: 25,
        },
      },
      {
        setupId: 'S2',
        backSight: {
          pointId: 'TP-1',
          observationType: LevellingObservationType.BS,
          staffReading: 1.65,
          chainage: 50,
          sightDistance: 25,
        },
        intermediateSights: [],
        foreSight: {
          pointId: 'BM-102',
          observationType: LevellingObservationType.FS,
          staffReading: 1.31,
          chainage: 100,
          sightDistance: 25,
        },
      },
    ],
    allowableMisclosureSpec: {
      mode: 'FIXED',
      maxAllowedError: 0.02,
      description: '2nd Order Class I (20 mm fixed)',
    },
    ...overrides,
  };
}

function wrapLevellingComp(
  input: LevellingInput,
  id = 'comp-lev-1',
  projectId = 'proj-lev',
  title = input.runName ?? 'Levelling Run'
): Extract<SavedComputation, { type: 'LEVELLING' }> {
  return {
    id,
    projectId,
    type: 'LEVELLING',
    title,
    createdAt: '2026-11-17T08:00:00.000Z',
    updatedAt: '2026-11-17T08:15:00.000Z',
    input,
    result: calculateLevelling(input),
  };
}

function makeMeta(
  reportTitle: string,
  extra: Partial<Omit<Parameters<typeof generateSurveyReport>[0]['metadata'], 'reportTitle'>> = {}
) {
  return {
    reportTitle,
    reportPreparationDate: extra.reportPreparationDate ?? '',
    units: extra.units ?? '',
    ...extra,
  };
}

describe('Module 12 Phase 4: Levelling Survey Reports & Export Integration', () => {
  it('0. Registers LEVELLING report template and includes LEVELLING in COMBINED_SURVEY', () => {
    const levTemplate = REPORT_TEMPLATES.find((t) => t.reportType === ReportType.LEVELLING);
    const combinedTemplate = REPORT_TEMPLATES.find(
      (t) => t.reportType === ReportType.COMBINED_SURVEY
    );
    assert.ok(levTemplate);
    assert.deepEqual(levTemplate.acceptedTypes, ['LEVELLING']);
    assert.ok(combinedTemplate?.acceptedTypes.includes('LEVELLING'));
  });

  it('1. Generates complete Height of Instrument (HI) levelling report', () => {
    const comp = wrapLevellingComp(makeStandardTwoSetupInput({ method: LevellingMethod.HI }));
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: {
        reportTitle: 'Campus Loop HI Levelling Report',
        projectTitle: 'Main Quadrangle Survey',
        surveyorOrStudentName: 'A. Owusu',
        reportPreparationDate: '2026-11-17',
        units: 'Metres (m)',
      },
      computations: [comp],
    });

    assert.equal(report.reportType, ReportType.LEVELLING);
    assert.ok(report.methodologyItems.some((m) => m.title.includes('Height of Instrument')));
    assert.ok(report.methodologyItems.some((m) => m.title.includes('Turning Point')));
    assert.equal(report.observationTables.length, 2); // Overview + Field Book
    assert.equal(report.resultTables.length, 2); // RL Schedule + Checks/Closure
    assert.equal(report.diagrams.length, 1);
    assert.ok(report.diagrams[0].levellingResult);

    const fieldBook = report.observationTables[1];
    assert.equal(fieldBook.rows.length, 4); // BM-101, A1, TP-1, BM-102
    assert.equal(fieldBook.rows[0][7], '101.4500'); // HI Setup 1
    assert.equal(fieldBook.rows[2][7], '102.1500'); // HI Setup 2 at TP-1
    assert.equal(fieldBook.rows[3][10], '100.8400'); // Unadj RL BM-102
  });

  it('2. Generates complete Rise and Fall levelling report including ΣRise & ΣFall checks', () => {
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({ method: LevellingMethod.RISE_AND_FALL })
    );
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Campus Loop Rise and Fall Report', {
        reportPreparationDate: '2026-11-17',
      }),
      computations: [comp],
    });

    assert.ok(report.methodologyItems.some((m) => m.title.includes('Rise and Fall Levelling Method')));
    const checksTable = report.resultTables[1];
    const metricLabels = checksTable.rows.map((r) => r[0]);
    assert.ok(metricLabels.includes('Sum of Rises (ΣRise)'));
    assert.ok(metricLabels.includes('Sum of Falls (ΣFall)'));
    assert.ok(metricLabels.includes('ΣRise − ΣFall'));
    assert.equal(report.observationTables[1].rows[1][8], '0.250'); // A1 Rise = 1.45 - 1.20
  });

  it('3. Represents each Turning Point once with unified RL and incoming FS / outgoing BS', () => {
    const comp = wrapLevellingComp(makeStandardTwoSetupInput());
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Turning Point Unity Report'),
      computations: [comp],
    });

    const fbRows = report.observationTables[1].rows;
    const tpRows = fbRows.filter((r) => r[1] === 'TP-1');
    assert.equal(tpRows.length, 1);
    assert.equal(tpRows[0][2], 'TP');
    assert.equal(tpRows[0][0], 'S1 → S2');
    assert.equal(tpRows[0][4], '1.650'); // BS S2
    assert.equal(tpRows[0][6], '0.950'); // FS S1
    assert.equal(tpRows[0][10], '100.5000'); // Single unified RL

    const rlRows = report.resultTables[0].rows.filter((r) => r[0] === 'TP-1');
    assert.equal(rlRows.length, 1);
  });

  it('4. Reports open levelling run honestly without known closing RL', () => {
    const input = makeStandardTwoSetupInput({
      knownClosingRl: null,
      closingBenchmarkId: undefined,
      allowableMisclosureSpec: null,
    });
    const comp = wrapLevellingComp(input);
    assert.equal(comp.result.closure.closureStatus, LevellingClosureStatus.OPEN_RUN);

    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Open Run Profile Report'),
      computations: [comp],
    });

    const overviewRows = report.observationTables[0].rows;
    assert.equal(overviewRows[5][1], 'Not supplied');
    assert.equal(overviewRows[6][1], 'Not supplied');

    const checksRows = report.resultTables[1].rows;
    assert.ok(checksRows.some((r) => r[0] === 'Known Closing RL' && r[1] === 'Not supplied'));
    assert.ok(checksRows.some((r) => r[0] === 'Closing Error (Computed − Known)' && r[1] === 'Not applicable'));
    assert.ok(
      report.adjustmentSummaryMetrics.some(
        (m) => m.label.includes('Closing Error') && m.value.includes('Open Run')
      )
    );
  });

  it('5. Reports closed run without tolerance as TOLERANCE_NOT_SPECIFIED and never claims compliance', () => {
    const input = makeStandardTwoSetupInput({
      allowableMisclosureSpec: null,
    });
    const comp = wrapLevellingComp(input);
    assert.equal(comp.result.closure.closureStatus, LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED);

    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Closed No Tolerance Spec Report'),
      computations: [comp],
    });

    const checksRows = report.resultTables[1].rows;
    const statusRow = checksRows.find((r) => r[0] === 'Closure Evaluation Status');
    assert.ok(statusRow);
    assert.ok(statusRow[1].includes('Tolerance Not Specified'));
    assert.equal(statusRow[3], LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED);
    assert.ok(report.warnings.some((w) => w.includes('TOLERANCE_NOT_SPECIFIED')));
    assert.ok(!report.factualSummaryPoints[0].includes('Within Allowable Tolerance'));
  });

  it('6. Reports closed run within tolerance and exact closure accurately', () => {
    // Closing RL = 100.84 -> closingError = 0 -> EXACT_CLOSURE; 100.85 within 0.02 -> WITHIN_TOLERANCE
    const withinComp = wrapLevellingComp(makeStandardTwoSetupInput());
    const withinReport = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Within Tolerance Levelling Report'),
      computations: [withinComp],
    });
    assert.equal(withinComp.result.closure.closureStatus, LevellingClosureStatus.WITHIN_TOLERANCE);
    assert.ok(
      withinReport.resultTables[1].rows.some(
        (r) => r[0] === 'Closure Evaluation Status' && r[1] === 'Within Allowable Tolerance'
      )
    );

    const exactComp = wrapLevellingComp(
      makeStandardTwoSetupInput({ knownClosingRl: 100.84 })
    );
    const exactReport = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Exact Closure Levelling Report'),
      computations: [exactComp],
    });
    assert.equal(exactComp.result.closure.closureStatus, LevellingClosureStatus.EXACT_CLOSURE);
    assert.ok(
      exactReport.resultTables[1].rows.some(
        (r) => r[0] === 'Closure Evaluation Status' && r[1] === 'Exact Closure (Zero Misclosure)'
      )
    );
  });

  it('7. Reports closed run exceeding tolerance with prominent warning', () => {
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({
        allowableMisclosureSpec: {
          mode: 'FIXED',
          maxAllowedError: 0.005,
        },
      })
    );
    assert.equal(comp.result.closure.closureStatus, LevellingClosureStatus.EXCEEDS_TOLERANCE);

    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Exceeded Tolerance Levelling Report'),
      computations: [comp],
    });

    assert.ok(report.warnings.some((w) => w.includes('MISCLOSURE_EXCEEDS_ALLOWABLE')));
    assert.ok(
      report.resultTables[1].rows.some(
        (r) => r[0] === 'Closure Evaluation Status' && r[1] === 'Exceeds Allowable Tolerance'
      )
    );
  });

  it('8. Reports unadjusted levelling run explicitly as not adjusted without zero-correction fabrication', () => {
    const comp = wrapLevellingComp(makeStandardTwoSetupInput({ adjustmentMethod: null }));
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Unadjusted Levelling Run Report'),
      computations: [comp],
    });

    assert.equal(report.adjustmentTables.length, 0);
    assert.ok(
      report.adjustmentSummaryMetrics.some(
        (m) => m.label.includes('Adjustment Status') && m.value === 'Adjustment was not applied'
      )
    );
    assert.ok(report.factualSummaryPoints[0].includes('Adjustment was not applied'));
    assert.equal(report.resultTables[0].rows[3][4], '—'); // Correction column unadjusted dash
    assert.equal(report.resultTables[0].rows[3][5], '—'); // Adjusted RL column unadjusted dash
  });

  it('9. Reports Proportional-to-Distance adjusted levelling run with weights, corrections, and verification', () => {
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({
        adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
      })
    );
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Proportional Adjusted Levelling Report'),
      computations: [comp],
    });

    assert.ok(report.methodologyItems.some((m) => m.title.includes('Levelling Misclosure Adjustment')));
    assert.equal(report.adjustmentTables.length, 1);
    assert.ok(report.adjustmentTables[0].caption.includes('Proportional to Cumulative Distance'));
    // Total correction is +0.0100 m; BM-102 Adjusted RL = 100.8500
    const adjRows = report.adjustmentTables[0].rows;
    assert.equal(adjRows[3][5], '+0.0100');
    assert.equal(adjRows[3][6], '100.8500');
    assert.ok(
      report.adjustmentSummaryMetrics.some(
        (m) => m.label.includes('Adjusted Closing RL') && m.value.includes('VERIFIED')
      )
    );
  });

  it('10. Reports Equal-Station adjusted levelling run accurately', () => {
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({
        adjustmentMethod: LevellingAdjustmentMethod.EQUAL_STATION,
      })
    );
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Equal Station Adjusted Levelling Report'),
      computations: [comp],
    });

    assert.equal(report.adjustmentTables.length, 1);
    assert.ok(report.adjustmentTables[0].caption.includes('Equal Station Distribution'));
    // Setup 1 TP-1 gets 0.5 weight -> +0.0050; Closing gets 1.0 -> +0.0100
    assert.equal(report.adjustmentTables[0].rows[2][5], '+0.0050');
    assert.equal(report.adjustmentTables[0].rows[3][6], '100.8500');
  });

  it('11. Handles missing optional metadata honestly without fabricating values', () => {
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({
        benchmarkDescription: undefined,
        closingBenchmarkId: undefined,
      })
    );
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Sparse Metadata Levelling Report'),
      computations: [comp],
    });

    const crs = report.metadataRows.find((r) => r.field.includes('CRS'));
    assert.equal(crs?.value, 'Not specified');
    assert.equal(crs?.supplied, false);

    const surveyor = report.metadataRows.find((r) => r.field.includes('Surveyor'));
    assert.equal(surveyor?.value, 'Not specified');
    assert.equal(surveyor?.supplied, false);

    const overviewRows = report.observationTables[0].rows;
    assert.equal(overviewRows[3][2], 'Not specified'); // BM description
    assert.equal(overviewRows[5][1], 'Not supplied'); // Closing BM ID
  });

  it('12. Handles missing chainages cleanly (< 2 valid chainages -> profile unavailable without fabrication)', () => {
    const input: LevellingInput = {
      runName: 'No Chainage Run',
      method: LevellingMethod.HI,
      unit: LevellingUnit.FEET,
      benchmarkId: 'BM-A',
      startingRl: 250.0,
      setups: [
        {
          backSight: { pointId: 'BM-A', observationType: LevellingObservationType.BS, staffReading: 4.5 },
          foreSight: { pointId: 'TP-A', observationType: LevellingObservationType.FS, staffReading: 3.1 },
        },
        {
          backSight: { pointId: 'TP-A', observationType: LevellingObservationType.BS, staffReading: 5.2 },
          foreSight: { pointId: 'BM-B', observationType: LevellingObservationType.FS, staffReading: 2.8 },
        },
      ],
    };
    const comp = wrapLevellingComp(input);
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Feet Units Without Chainages Report', {
        units: '',
      }),
      computations: [comp],
    });

    assert.equal(report.metadata.units, 'Feet (ft)');
    assert.ok(report.diagrams[0].disclaimer.includes('unavailable'));
    assert.ok(
      report.warnings.some((w) => w.includes('longitudinal levelling profile diagram is unavailable'))
    );
    assert.ok(
      report.observationTables[0].rows.some(
        (r) => r[0] === 'Total Levelling Length / Chainage Span' && r[1] === 'Not supplied'
      )
    );
  });

  it('13. Preserves chainage 0 as valid while leaving missing chainages unpopulated in partial chainage runs', () => {
    const input = makeStandardTwoSetupInput({
      setups: [
        {
          setupId: 'S1',
          backSight: {
            pointId: 'BM-101',
            observationType: LevellingObservationType.BS,
            staffReading: 1.45,
            chainage: 0, // Valid numeric 0!
          },
          intermediateSights: [
            {
              pointId: 'SPOT-X',
              observationType: LevellingObservationType.IS,
              staffReading: 1.3,
              // No chainage & no sight distance -> must remain null/empty in CSV
            },
          ],
          foreSight: {
            pointId: 'TP-1',
            observationType: LevellingObservationType.FS,
            staffReading: 0.95,
            chainage: 50,
          },
        },
      ],
      knownClosingRl: 100.52,
      closingBenchmarkId: 'TP-1',
      allowableMisclosureSpec: null,
    });
    const comp = wrapLevellingComp(input);
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Partial Chainage Zero Preserved Report'),
      computations: [comp],
    });

    const rlSchedCsv = exportLevellingRlScheduleCsv(report).split('\n');
    // Header + BM-101 (0) + SPOT-X (empty) + TP-1 (50)
    assert.equal(rlSchedCsv[1].split(',')[2], '0');
    assert.equal(rlSchedCsv[2].split(',')[2], '');
    assert.equal(rlSchedCsv[3].split(',')[2], '50');
  });

  it('14. Generates Combined Survey Report mixing Coordinate, Area, Horizontal Curve, and Levelling', () => {
    const coordComp: SavedComputation = {
      id: 'c-1',
      projectId: 'proj-combo',
      type: 'COORDINATE',
      createdAt: '2026-11-17T06:00:00.000Z',
      result: calculateCoordinates({
        startStation: 'ST-1',
        targetStation: 'ST-2',
        startEasting: 500000,
        startNorthing: 800000,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: 60,
        distance: 100,
      }),
    };
    const areaInput = {
      parcelName: 'Plot North',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'P1', easting: 0, northing: 0 },
        { pointId: 'P2', easting: 50, northing: 0 },
        { pointId: 'P3', easting: 50, northing: 40 },
        { pointId: 'P4', easting: 0, northing: 40 },
      ],
    };
    const areaComp: SavedComputation = {
      id: 'a-1',
      projectId: 'proj-combo',
      type: 'AREA',
      createdAt: '2026-11-17T06:10:00.000Z',
      input: areaInput,
      result: calculatePolygonArea(areaInput),
    };
    const hcInput = {
      curveName: 'Curve C-1',
      radius: 180,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 35,
      chainageReference: 'PI' as CurveChainageReference,
      referenceChainage: 500,
    };
    const hcComp: SavedComputation = {
      id: 'hc-1',
      projectId: 'proj-combo',
      type: 'HORIZONTAL_CURVE',
      createdAt: '2026-11-17T06:20:00.000Z',
      input: hcInput,
      result: calculateHorizontalCurve(hcInput),
    };
    const levComp = wrapLevellingComp(
      makeStandardTwoSetupInput({ adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE }),
      'lev-1',
      'proj-combo',
      'Profile Levelling Line A'
    );

    const combined = generateSurveyReport({
      reportType: ReportType.COMBINED_SURVEY,
      metadata: makeMeta('Corridor Engineering Dossier (Modules 1, 10, 11 & 12)'),
      computations: [coordComp, areaComp, hcComp, levComp],
    });

    assert.equal(combined.sourceTraceability.length, 4);
    assert.equal(combined.diagrams.length, 4);
    assert.ok(combined.diagrams.some((d) => Boolean(d.horizontalCurveGeometry)));
    assert.ok(combined.diagrams.some((d) => Boolean(d.levellingResult)));
    assert.ok(combined.factualSummaryPoints.some((s) => s.includes('Levelling')));
  });

  it('15. Paginates long multi-setup Levelling Field Book and RL tables across multiple PDF pages cleanly', () => {
    const setups = Array.from({ length: 18 }, (_, i) => {
      const idx = i + 1;
      const fromId = idx === 1 ? 'BM-START' : `TP-${idx - 1}`;
      const toId = idx === 18 ? 'BM-END' : `TP-${idx}`;
      return {
        setupId: `S${idx}`,
        backSight: {
          pointId: fromId,
          observationType: LevellingObservationType.BS,
          staffReading: 1.5,
          chainage: (idx - 1) * 50,
          sightDistance: 25,
        },
        intermediateSights: [
          {
            pointId: `INT-${idx}`,
            observationType: LevellingObservationType.IS,
            staffReading: 1.25,
            chainage: (idx - 1) * 50 + 25,
            sightDistance: 25,
          },
        ],
        foreSight: {
          pointId: toId,
          observationType: LevellingObservationType.FS,
          staffReading: 1.4,
          chainage: idx * 50,
          sightDistance: 25,
        },
      };
    });
    // 18 setups * (1 BS + 1 IS + 1 FS) = 54 observations -> 37 unified ground points (> 35 rows)
    const longInput: LevellingInput = {
      runName: 'Long Highway Level Run',
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM-START',
      startingRl: 50.0,
      knownClosingRl: 51.82,
      closingBenchmarkId: 'BM-END',
      setups,
      allowableMisclosureSpec: { mode: 'K_SQRT_DIST', coefficientK: 0.012 },
      adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
    };
    const comp = wrapLevellingComp(longInput);
    assert.equal(comp.result.groundPointCount, 37);

    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Long Multi-Page Highway Levelling PDF'),
      computations: [comp],
    });
    const pdfBytes = generateSurveyReportPdfBytes(report);
    const decoded = decodePdfStrings(pdfBytes);

    assert.equal(Buffer.from(pdfBytes.slice(0, 5)).toString('ascii'), '%PDF-');
    assert.ok(decoded.includes('Page 5 of') || decoded.includes('Page 6 of') || decoded.includes('Page 7 of'));
    assert.ok(decoded.includes('BM-START'));
    assert.ok(decoded.includes('BM-END'));
    assert.ok(decoded.includes('Longitudinal Levelling Profile'));
  });

  it('16. Renders PDF Longitudinal Levelling Profile vector diagram AND explicit unavailable notice when chainages missing', () => {
    const validComp = wrapLevellingComp(
      makeStandardTwoSetupInput({ adjustmentMethod: LevellingAdjustmentMethod.EQUAL_STATION })
    );
    const validReport = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('PDF Vector Profile Check'),
      computations: [validComp],
    });
    const validPdf = decodePdfStrings(generateSurveyReportPdfBytes(validReport));
    assert.ok(validPdf.includes('RL (m)'));
    assert.ok(validPdf.includes('Chainage (m: 0.00 to 100.00)'));
    assert.ok(validPdf.includes('Dashed Teal = Adjusted RL'));

    const missingChainInput: LevellingInput = {
      runName: 'Missing Chainages Run',
      method: LevellingMethod.HI,
      benchmarkId: 'BM-0',
      startingRl: 100,
      setups: [
        {
          backSight: { pointId: 'BM-0', observationType: LevellingObservationType.BS, staffReading: 1.5 },
          foreSight: { pointId: 'P-1', observationType: LevellingObservationType.FS, staffReading: 1.2 },
        },
      ],
    };
    const missingReport = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Missing Chainages Notice PDF'),
      computations: [wrapLevellingComp(missingChainInput)],
    });
    const missingPdf = decodePdfStrings(generateSurveyReportPdfBytes(missingReport));
    assert.ok(missingPdf.includes('Longitudinal Levelling Profile Unavailable'));
  });

  it('17. Exports individual Levelling CSVs cleanly (Field Book, RL Schedule, Checks & Closure, Adjustment)', () => {
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({ adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE })
    );
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Individual CSV Export Suite'),
      computations: [comp],
    });

    const fbCsv = exportLevellingFieldBookCsv(report);
    const rlCsv = exportLevellingRlScheduleCsv(report);
    const checksCsv = exportLevellingChecksCsv(report);
    const adjCsv = exportLevellingAdjustmentCsv(report);

    assert.ok(fbCsv.startsWith('Setup(s),Point ID,Role,Description,BS (m),IS (m),FS (m),HI (m)'));
    assert.ok(rlCsv.startsWith('Point ID,Role,Chainage (m),Unadjusted RL (m),Correction (m),Adjusted RL (m)'));
    assert.ok(checksCsv.startsWith('Check / Parameter,Value,Reference / Formula,Units / Status'));
    assert.ok(adjCsv && adjCsv.startsWith('Point ID,Role,Chainage (m),Weight Factor,Unadjusted RL (m)'));
    assert.ok(fbCsv.includes('TP-1,TP,Turn stone,1.65,,0.95,102.15'));
  });

  it('18. Exports complete Levelling report CSV containing metadata and all tables', () => {
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({ adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE })
    );
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Complete Bundle, Section B', {
        projectTitle: 'Canal Rehabilitation',
      }),
      computations: [comp],
    });

    const completeCsv = exportCompleteReportToCsv(report);
    assert.ok(completeCsv.includes('# Report Title,"Complete Bundle, Section B"'));
    assert.ok(completeCsv.includes('Project Title,Canal Rehabilitation'));
    assert.ok(completeCsv.includes('# D. Levelling Computation Overview & Control Parameters'));
    assert.ok(completeCsv.includes('# D. Levelling Field Book & Observations'));
    assert.ok(completeCsv.includes('# E. Reduced Level Schedule'));
    assert.ok(completeCsv.includes('# E. Arithmetic Checks & Closure Evaluation'));
    assert.ok(completeCsv.includes('# F. Levelling Adjustment Schedule'));
  });

  it('19. Formats missing CSV values as empty strings while preserving exact doubles and valid zeros', () => {
    const input: LevellingInput = {
      runName: 'Exact Double Precision Run',
      method: LevellingMethod.HI,
      benchmarkId: 'BM-EXACT',
      startingRl: 100.123456789,
      setups: [
        {
          backSight: {
            pointId: 'BM-EXACT',
            observationType: LevellingObservationType.BS,
            staffReading: 1.234567,
            chainage: 0,
            sightDistance: null,
          },
          foreSight: {
            pointId: 'PT-EXACT',
            observationType: LevellingObservationType.FS,
            staffReading: 0,
            chainage: null,
            sightDistance: null,
          },
        },
      ],
    };
    const comp = wrapLevellingComp(input);
    const report = generateSurveyReport({
      reportType: ReportType.LEVELLING,
      metadata: makeMeta('Exact Precision CSV Verification'),
      computations: [comp],
    });

    const fbCsvLines = exportLevellingFieldBookCsv(report).split('\n');
    const bmCols = fbCsvLines[1].split(',');
    const ptCols = fbCsvLines[2].split(',');

    assert.equal(bmCols[11], '0'); // Actual chainage 0 preserved as "0"
    assert.equal(bmCols[12], ''); // Missing sightDistance is empty "", never "0"
    assert.equal(bmCols[4], '1.234567'); // Exact BS staff reading preserved
    assert.equal(ptCols[6], '0'); // Actual staffReading 0 preserved
    assert.equal(ptCols[11], ''); // Missing chainage is empty "", never "0"

    const rlSchedLines = exportLevellingRlScheduleCsv(report).split('\n');
    const ptRlCols = rlSchedLines[2].split(',');
    // Exact RL = 100.123456789 + 1.234567 - 0 = 101.358023789
    assert.equal(ptRlCols[3], String(comp.result.finalRl));
    assert.equal(ptRlCols[4], ''); // Unadjusted correction empty "", not "0"
    assert.equal(ptRlCols[5], ''); // Unadjusted adjustedRl empty "", not "0"
  });

  it('20. Persists, reloads, renames, duplicates, and records PDF/CSV export events for Levelling reports', () => {
    const store = createMemoryStore();
    const comp = wrapLevellingComp(
      makeStandardTwoSetupInput({ adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE })
    );

    const { saved } = saveNewReport(
      {
        reportType: ReportType.LEVELLING,
        metadata: makeMeta('Levelling Persistence Check', {
          projectTitle: 'Storm Drain Alignment',
          surveyorOrStudentName: 'K. Boateng',
          reportPreparationDate: '2026-11-17',
        }),
        computations: [comp],
      },
      store
    );

    const loaded = loadSavedReports(store);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].reportType, ReportType.LEVELLING);
    assert.ok(loaded[0].generated.diagrams[0].levellingResult);

    const { updated } = renameSavedReport(saved.id, 'Storm Drain Levelling Final', store);
    assert.equal(updated.metadata.reportTitle, 'Storm Drain Levelling Final');
    assert.equal(updated.generated.adjustmentTables[0].rows[3][6], '100.8500');

    const { duplicated } = duplicateSavedReport(saved.id, undefined, store);
    assert.equal(duplicated.duplicatedFromId, saved.id);
    assert.equal(loadSavedReports(store).length, 2);

    const { updated: exp } = recordReportExport(saved.id, 'CSV', 'storm-drain-levelling.csv', store);
    assert.equal(exp?.exportHistory.length, 1);
    assert.equal(exp?.exportHistory[0].format, 'CSV');
  });

  it('21. Verifies zero regressions across existing Modules 1–5, 9, 10, and 11 report types', () => {
    const projectId = 'proj-reg';
    const coordComp: SavedComputation = {
      id: 'r-coord',
      projectId,
      type: 'COORDINATE',
      createdAt: '2026-11-17T01:00:00.000Z',
      result: calculateCoordinates({
        startStation: 'A',
        targetStation: 'B',
        startEasting: 1000,
        startNorthing: 2000,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: 90,
        distance: 50,
      }),
    };
    const bearingComp: SavedComputation = {
      id: 'r-brg',
      projectId,
      type: 'BEARING',
      createdAt: '2026-11-17T01:05:00.000Z',
      result: {
        mode: 'WCB_TO_QB',
        label: 'WCB -> QB',
        inputDisplay: '45.500000°',
        primaryLabel: 'Quadrantal Bearing',
        primaryValue: `N 45° 30' 00.00" E`,
        decimalDegrees: 45.5,
        normalizedWcbDegrees: 45.5,
        normalizedWcbDms: decimalToDms(45.5, 2),
        qb: wcbToQb(45.5),
      },
    };
    const distComp: SavedComputation = {
      id: 'r-dist',
      projectId,
      type: 'DISTANCE',
      createdAt: '2026-11-17T01:10:00.000Z',
      result: calculateDistanceAndBearing({
        pointAName: 'A',
        pointBName: 'B',
        eastingA: 1000,
        northingA: 2000,
        eastingB: 1050,
        northingB: 2000,
      }),
    };
    const travInput = {
      traverseName: 'Seq T1',
      startStation: 'T0',
      startEasting: 500,
      startNorthing: 500,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      legs: [
        { fromStation: 'T0', toStation: 'T1', bearingDecimal: 90, distance: 100 },
        { fromStation: 'T1', toStation: 'T2', bearingDecimal: 0, distance: 100 },
      ],
    };
    const travComp: SavedComputation = {
      id: 'r-trav',
      projectId,
      type: 'TRAVERSE',
      createdAt: '2026-11-17T01:15:00.000Z',
      input: travInput,
      result: calculateSequentialTraverse(travInput),
    };
    const adjInput = {
      projectName: 'Closed Loop Adj',
      traverseType: TraverseType.CLOSED,
      startStation: 'P1',
      startEasting: 1000,
      startNorthing: 1000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      distanceUnit: DistanceUnit.METRES,
      adjustmentMethod: AdjustmentMethod.BOWDITCH,
      hasAngularObservations: false,
      legs: [
        { fromStation: 'P1', toStation: 'P2', bearingDecimal: 90, distance: 100 },
        { fromStation: 'P2', toStation: 'P3', bearingDecimal: 180, distance: 100 },
        { fromStation: 'P3', toStation: 'P4', bearingDecimal: 270, distance: 100 },
        { fromStation: 'P4', toStation: 'P1', bearingDecimal: 0, distance: 100 },
      ],
    };
    const adjComp: SavedComputation = {
      id: 'r-adj',
      projectId,
      type: 'TRAVERSE_ADJUSTMENT',
      createdAt: '2026-11-17T01:20:00.000Z',
      input: adjInput,
      result: calculateTraverseAdjustment(adjInput),
    };
    const xformInput = {
      transformationName: 'Site Shift',
      method: TransformationMethod.TRANSLATION_ONLY,
      estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
      controlPoints: [
        { pointId: 'C1', sourceEasting: 0, sourceNorthing: 0, targetEasting: 10, targetNorthing: 20 },
        { pointId: 'C2', sourceEasting: 100, sourceNorthing: 0, targetEasting: 110, targetNorthing: 20 },
      ],
      additionalPoints: [],
    };
    const xformComp: SavedComputation = {
      id: 'r-xform',
      projectId,
      type: 'TRANSFORMATION',
      createdAt: '2026-11-17T01:25:00.000Z',
      input: xformInput,
      result: calculateCoordinateTransformation(xformInput),
    };
    const areaInput = {
      parcelName: 'Reg Parcel',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: '1', easting: 0, northing: 0 },
        { pointId: '2', easting: 10, northing: 0 },
        { pointId: '3', easting: 10, northing: 10 },
      ],
    };
    const areaComp: SavedComputation = {
      id: 'r-area',
      projectId,
      type: 'AREA',
      createdAt: '2026-11-17T01:30:00.000Z',
      input: areaInput,
      result: calculatePolygonArea(areaInput),
    };
    const hcInput = {
      curveName: 'Reg Curve',
      radius: 200,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 30,
      chainageReference: 'PI' as CurveChainageReference,
      referenceChainage: 1000,
    };
    const hcComp: SavedComputation = {
      id: 'r-hc',
      projectId,
      type: 'HORIZONTAL_CURVE',
      createdAt: '2026-11-17T01:35:00.000Z',
      input: hcInput,
      result: calculateHorizontalCurve(hcInput),
    };

    const cases: Array<[ReportType, SavedComputation[]]> = [
      [ReportType.COORDINATE_COMPUTATION, [coordComp]],
      [ReportType.BEARING_AND_DISTANCE, [bearingComp, distComp]],
      [ReportType.SEQUENTIAL_TRAVERSE, [travComp]],
      [ReportType.TRAVERSE_ADJUSTMENT, [adjComp]],
      [ReportType.COORDINATE_TRANSFORMATION, [xformComp]],
      [ReportType.AREA_COMPUTATION, [areaComp]],
      [ReportType.HORIZONTAL_CURVE, [hcComp]],
    ];

    for (const [rType, comps] of cases) {
      const rep = generateSurveyReport({
        reportType: rType,
        metadata: makeMeta(`Regression ${rType}`),
        computations: comps,
      });
      assert.equal(rep.reportType, rType);
      assert.ok(exportCompleteReportToCsv(rep).length > 40);
      assert.equal(
        Buffer.from(generateSurveyReportPdfBytes(rep).slice(0, 5)).toString('ascii'),
        '%PDF-'
      );
      if (rep.resultTables.length > 0) {
        assert.ok(exportReportTableToCsv(rep.resultTables[0]).length > 10);
      }
    }
  });
});
