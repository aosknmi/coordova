import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import zlib from 'node:zlib';
import {
  AngleFormat,
  AreaConvertUnit,
  BearingSystem,
  CurveChainageReference,
  ReportType,
  REPORT_TEMPLATES,
  SavedComputation,
  calculateCoordinates,
  calculateHorizontalCurve,
  calculatePolygonArea,
  exportCompleteReportToCsv,
  exportReportTableToCsv,
  generateSurveyReport,
  generateSurveyReportPdfBytes,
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
      // Uncompressed stream or font stream; already included in raw bytes if ASCII
    }
  }
  return chunks
    .join('\n')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')');
}

function makeDecimalCurveComputation(
  id = 'comp-hc-dec-1',
  projectId = 'proj-alpha'
): SavedComputation {
  const input = {
    curveName: 'Bypass Curve BC-01',
    radius: 250,
    angleFormat: AngleFormat.DECIMAL,
    intersectionAngleDecimal: 42.5,
    chainageReference: 'PI' as CurveChainageReference,
    referenceChainage: 1450.25,
  };
  return {
    id,
    projectId,
    type: 'HORIZONTAL_CURVE',
    title: 'Bypass Curve BC-01',
    createdAt: '2026-11-16T08:15:00.000Z',
    updatedAt: '2026-11-16T08:20:00.000Z',
    input,
    result: calculateHorizontalCurve(input),
  };
}

function makeDmsNoChainageCurveComputation(): SavedComputation {
  const input = {
    curveName: 'Ramp R-04 Tight Bend',
    radius: 80,
    angleFormat: AngleFormat.DMS,
    intersectionAngleDms: { degrees: 165, minutes: 30, seconds: 15 },
    chainageReference: 'PI' as CurveChainageReference,
    referenceChainage: null,
  };
  return {
    id: 'comp-hc-dms-wide',
    projectId: 'proj-alpha',
    type: 'HORIZONTAL_CURVE',
    title: 'Ramp R-04 Tight Bend',
    createdAt: '2026-11-16T09:00:00.000Z',
    input,
    result: calculateHorizontalCurve(input),
  };
}

describe('Module 11 Phase 4: Horizontal Curve Report & Export Integration', () => {
  it('1. Registers HORIZONTAL_CURVE template and includes HORIZONTAL_CURVE in COMBINED_SURVEY', () => {
    const hcTemplate = REPORT_TEMPLATES.find((t) => t.reportType === ReportType.HORIZONTAL_CURVE);
    const combinedTemplate = REPORT_TEMPLATES.find(
      (t) => t.reportType === ReportType.COMBINED_SURVEY
    );
    assert.ok(hcTemplate);
    assert.deepEqual(hcTemplate.acceptedTypes, ['HORIZONTAL_CURVE']);
    assert.ok(combinedTemplate?.acceptedTypes.includes('HORIZONTAL_CURVE'));
  });

  it('2. Generates accurate Section C/D/E/G/H report data for Horizontal Curve with chainages', () => {
    const hcComp = makeDecimalCurveComputation();
    const report = generateSurveyReport({
      reportType: ReportType.HORIZONTAL_CURVE,
      metadata: {
        reportTitle: 'North Ring Road — Curve BC-01',
        projectTitle: 'North Ring Highway',
        surveyLocation: 'KM 1+450 Interchange',
        surveyorOrStudentName: 'J. Mensah',
        reportPreparationDate: '2026-11-16',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [hcComp],
      generationDateIso: '2026-11-16T10:00:00.000Z',
    });

    assert.equal(report.reportType, ReportType.HORIZONTAL_CURVE);
    assert.ok(report.methodologyItems.some((m) => m.title.includes('Horizontal Curve Geometry')));
    assert.equal(report.observationTables.length, 1);
    assert.equal(report.resultTables.length, 2); // Elements + Chainages Schedule
    assert.equal(report.diagrams.length, 1);
    assert.ok(report.diagrams[0].horizontalCurveGeometry);
    assert.equal(report.diagrams[0].horizontalCurveGeometry.radius, 250);

    const obsRows = report.observationTables[0].rows;
    assert.equal(obsRows[1][1], '250.0000');
    assert.equal(obsRows[3][1], '42.500000°');
    assert.equal(obsRows[4][1], 'PI');
    assert.equal(obsRows[5][1], '1450.2500');

    const elementRows = report.resultTables[0].rows;
    assert.equal(elementRows[0][2], '250.0000'); // R
    assert.equal(elementRows[3][2], '97.2197'); // T
    assert.equal(elementRows[4][2], '185.4412'); // L
    assert.equal(elementRows[5][2], '181.2190'); // LC
    assert.equal(elementRows[6][2], '18.2381'); // E
    assert.equal(elementRows[7][2], '16.9980'); // M
    assert.equal(elementRows[9][2], 'VALID — No Warnings');

    const chainageRows = report.resultTables[1].rows;
    assert.equal(chainageRows[0][1], '1353.0303'); // PC
    assert.equal(chainageRows[1][1], '1450.2500'); // PI
    assert.equal(chainageRows[2][1], '1538.4716'); // PT
    assert.equal(chainageRows[3][3], 'VERIFIED (|residual| ≤ 1e-8 m)');
  });

  it('3. Handles missing optional metadata, omitted chainages, and wide-angle warnings without fabrication', () => {
    const wideDmsComp = makeDmsNoChainageCurveComputation();
    const report = generateSurveyReport({
      reportType: ReportType.HORIZONTAL_CURVE,
      metadata: {
        reportTitle: 'Sparse DMS Wide Curve Sheet',
        reportPreparationDate: '2026-11-16',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [wideDmsComp],
    });

    const crsRow = report.metadataRows.find((r) => r.field.includes('CRS'));
    assert.equal(crsRow?.value, 'Not specified');
    assert.equal(crsRow?.supplied, false);

    const obsRows = report.observationTables[0].rows;
    assert.equal(obsRows[2][1], 'DMS (° ′ ″)');
    assert.equal(obsRows[3][1], '165° 30\' 15.00"');
    assert.equal(obsRows[4][1], 'Omitted');
    assert.equal(obsRows[5][1], 'Not supplied');

    const chainageRows = report.resultTables[1].rows;
    assert.equal(chainageRows.length, 1);
    assert.equal(chainageRows[0][1], 'Unavailable');
    assert.equal(chainageRows[0][2], 'Not supplied');

    assert.ok(report.warnings.length >= 1);
    assert.ok(report.warnings[0].includes('160'));
    assert.ok(report.diagrams[0].disclaimer.includes('PI apex clamped vertically'));
    assert.ok(report.resultTables[0].rows[9][2].includes('1 Warning'));
  });

  it('4. Combined Survey Report merges Module 1, 10, and 11 computations in one dossier', () => {
    const coordRes = calculateCoordinates({
      startStation: 'BM-01',
      targetStation: 'PI-01',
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
      createdAt: '2026-11-16T08:00:00.000Z',
      result: coordRes,
    };

    const areaInput = {
      parcelName: 'Lot A1',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'P1', easting: 0, northing: 0 },
        { pointId: 'P2', easting: 100, northing: 0 },
        { pointId: 'P3', easting: 100, northing: 50 },
        { pointId: 'P4', easting: 0, northing: 50 },
      ],
    };
    const areaComp: SavedComputation = {
      id: 'comp-area-1',
      projectId: 'proj-alpha',
      type: 'AREA',
      createdAt: '2026-11-16T08:10:00.000Z',
      input: areaInput,
      result: calculatePolygonArea(areaInput),
    };

    const hcComp = makeDecimalCurveComputation('comp-hc-in-combined', 'proj-alpha');
    const combined = generateSurveyReport({
      reportType: ReportType.COMBINED_SURVEY,
      metadata: {
        reportTitle: 'Highway Corridor Multi-Module Report',
        projectTitle: 'Corridor Package B',
        reportPreparationDate: '2026-11-16',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [coordComp, areaComp, hcComp],
    });

    assert.equal(combined.sourceTraceability.length, 3);
    assert.equal(combined.observationTables.length, 3);
    assert.equal(combined.resultTables.length, 5); // 1 coord + 2 area + 2 curve
    assert.equal(combined.diagrams.length, 3);
    assert.ok(combined.diagrams.some((d) => Boolean(d.horizontalCurveGeometry)));
  });

  it('5. Generates genuine multi-page PDF bytes with vector curve diagram & full tabular contents', () => {
    const hcComp = makeDecimalCurveComputation();
    const report = generateSurveyReport({
      reportType: ReportType.HORIZONTAL_CURVE,
      metadata: {
        reportTitle: 'Bypass Curve BC-01 PDF Output',
        projectTitle: 'North Ring Highway',
        reportPreparationDate: '2026-11-16',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [hcComp],
    });

    const pdfBytes = generateSurveyReportPdfBytes(report);
    assert.ok(pdfBytes.length > 3500);
    const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
    const tail = Buffer.from(pdfBytes.slice(pdfBytes.length - 12)).toString('ascii');
    assert.equal(header, '%PDF-');
    assert.ok(tail.includes('%%EOF'));

    const decoded = decodePdfStrings(pdfBytes);
    assert.ok(decoded.includes('COORDOVA'));
    assert.ok(decoded.includes('Horizontal Curve Geometry Diagram'));
    assert.ok(decoded.includes('250.0000'));
    assert.ok(decoded.includes('97.2197'));
    assert.ok(decoded.includes('185.4412'));
    assert.ok(decoded.includes('1353.0303'));
    assert.ok(decoded.includes('PC'));
    assert.ok(decoded.includes('PI'));
    assert.ok(decoded.includes('PT'));

    // Also test clamped wide-angle curve PDF output without chainages
    const wideReport = generateSurveyReport({
      reportType: ReportType.HORIZONTAL_CURVE,
      metadata: {
        reportTitle: 'Wide Curve Clamped PI PDF',
        reportPreparationDate: '2026-11-16',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [makeDmsNoChainageCurveComputation()],
    });
    const widePdfBytes = generateSurveyReportPdfBytes(wideReport);
    const wideDecoded = decodePdfStrings(widePdfBytes);
    assert.ok(wideDecoded.includes('PI (clamped)'));
    assert.ok(wideDecoded.includes('Unavailable'));
  });

  it('6. Exports single-table and complete-report CSVs cleanly for Horizontal Curve records', () => {
    const hcComp = makeDecimalCurveComputation();
    const report = generateSurveyReport({
      reportType: ReportType.HORIZONTAL_CURVE,
      metadata: {
        reportTitle: 'Curve CSV Package, Section 1',
        reportPreparationDate: '2026-11-16',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [hcComp],
    });

    const elementsCsv = exportReportTableToCsv(report.resultTables[0]);
    assert.ok(elementsCsv.startsWith('Curve Element / Metric,Formula / Relation,Computed Value,Units / Status'));
    assert.ok(elementsCsv.includes('Tangent Length (T)'));
    assert.ok(elementsCsv.includes('97.2197'));

    const bundleCsv = exportCompleteReportToCsv(report);
    assert.ok(bundleCsv.includes('"Curve CSV Package, Section 1"'));
    assert.ok(bundleCsv.includes('# D. Horizontal Curve Design Inputs'));
    assert.ok(bundleCsv.includes('# E. Station Chainages Schedule'));
    assert.ok(bundleCsv.includes('1+450.2500'));
  });

  it('7. Persists, reloads, renames, duplicates, and records exports for Horizontal Curve reports', () => {
    const store = createMemoryStore();
    const hcComp = makeDecimalCurveComputation();
    const { saved } = saveNewReport(
      {
        reportType: ReportType.HORIZONTAL_CURVE,
        metadata: {
          reportTitle: 'Curve Storage Integrity Test',
          reportPreparationDate: '2026-11-16',
          units: 'Metres (m) · Degrees / DMS',
        },
        computations: [hcComp],
      },
      store
    );

    const loaded = loadSavedReports(store);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].reportType, ReportType.HORIZONTAL_CURVE);
    assert.ok(loaded[0].generated.diagrams[0].horizontalCurveGeometry);

    const { updated } = renameSavedReport(saved.id, 'Curve BC-01 Final Report', store);
    assert.equal(updated.metadata.reportTitle, 'Curve BC-01 Final Report');
    assert.equal(updated.generated.resultTables[0].rows[3][2], '97.2197');

    const { duplicated } = duplicateSavedReport(saved.id, undefined, store);
    assert.equal(duplicated.duplicatedFromId, saved.id);
    assert.equal(loadSavedReports(store).length, 2);

    const { updated: exported } = recordReportExport(
      saved.id,
      'PDF',
      'curve-bc-01-final-report.pdf',
      store
    );
    assert.equal(exported?.exportHistory.length, 1);
    assert.equal(exported?.exportHistory[0].format, 'PDF');
  });

  it('8. Verifies Phase 5 cross-module workflow: Modules 1, 10, 11 coexist in Combined Report PDF/CSV and reload cleanly', () => {
    const store = createMemoryStore();
    const coordRes = calculateCoordinates({
      startStation: 'CTRL-01',
      targetStation: 'PI-01',
      startEasting: 500000,
      startNorthing: 800000,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DECIMAL,
      bearingDecimal: 45,
      distance: 125,
    });
    const coordComp: SavedComputation = {
      id: 'comp-coord-qa',
      projectId: 'proj-qa',
      type: 'COORDINATE',
      createdAt: '2026-11-16T07:00:00.000Z',
      result: coordRes,
    };

    const areaInput = {
      parcelName: 'Parcel Lot QA-1',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'A', easting: 500000, northing: 800000 },
        { pointId: 'B', easting: 500100, northing: 800000 },
        { pointId: 'C', easting: 500100, northing: 800150 },
        { pointId: 'D', easting: 500000, northing: 800150 },
      ],
    };
    const areaComp: SavedComputation = {
      id: 'comp-area-qa',
      projectId: 'proj-qa',
      type: 'AREA',
      createdAt: '2026-11-16T07:05:00.000Z',
      input: areaInput,
      result: calculatePolygonArea(areaInput),
    };

    const hcComp = makeDecimalCurveComputation('comp-hc-qa', 'proj-qa');

    const { saved } = saveNewReport(
      {
        reportType: ReportType.COMBINED_SURVEY,
        metadata: {
          reportTitle: 'Phase 5 Multi-Module Verification Dossier',
          projectTitle: 'Ring Road QA Corridor',
          surveyorOrStudentName: 'Lead Geomatics Engineer',
          reportPreparationDate: '2026-11-16',
          units: 'Metres (m) · Degrees / DMS',
        },
        computations: [coordComp, areaComp, hcComp],
      },
      store
    );

    const reloaded = loadSavedReports(store);
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].id, saved.id);
    assert.equal(reloaded[0].generated.sourceTraceability.length, 3);

    const pdfBytes = generateSurveyReportPdfBytes(reloaded[0].generated);
    const decodedPdf = decodePdfStrings(pdfBytes);
    assert.ok(decodedPdf.includes('Phase 5 Multi-Module Verification Dossier'));
    assert.ok(decodedPdf.includes('Horizontal Curve'));
    assert.ok(decodedPdf.includes('15000.0000'));
    assert.ok(decodedPdf.includes('97.2197'));

    const completeCsv = exportCompleteReportToCsv(reloaded[0].generated);
    assert.ok(completeCsv.includes('CTRL-01'));
    assert.ok(completeCsv.includes('15000.0000'));
    assert.ok(completeCsv.includes('1353.0303'));
  });
});
