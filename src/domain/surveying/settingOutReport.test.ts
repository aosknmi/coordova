import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import zlib from 'node:zlib';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AngleFormat,
  CurveChainageReference,
  LevellingMethod,
  LevellingObservationType,
  LevellingUnit,
  REPORT_TEMPLATES,
  ReportType,
  SETTING_OUT_CSV_HEADERS,
  SavedComputation,
  SettingOutCoordinateInput,
  SettingOutOrientationMode,
  SettingOutPolarInput,
  SurveyProject,
  SurveyValidationError,
  TOOL_MODULES,
  calculateHorizontalCurve,
  calculateLevelling,
  calculateSettingOutFromCoordinates,
  calculateSettingOutFromPolar,
  exportCompleteReportToCsv,
  exportReportTableToCsv,
  exportSettingOutCsv,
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
import { ReportDiagramSvg } from '../../components/visualizations/ReportDiagramSvg.tsx';
import { SettingOutScreen } from '../../components/modules/SettingOutScreen.tsx';
import { SurveyReportsScreen } from '../../components/modules/SurveyReportsScreen.tsx';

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
      // Uncompressed stream
    }
  }
  return chunks
    .join('\n')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')');
}

function makeCoordinateSoComp(options?: {
  id?: string;
  projectId?: string;
  title?: string;
  uiMode?: 'COORDINATE' | 'ORIENTATION';
  stationElevation?: number | null;
  notes?: string | null;
  inputOverrides?: Partial<SettingOutCoordinateInput>;
}): Extract<SavedComputation, { type: 'SETTING_OUT' }> {
  const input: SettingOutCoordinateInput = {
    station: {
      stationId: 'STN-1',
      easting: 500000,
      northing: 4500000,
      description: 'Primary Control Station',
    },
    target: {
      pointId: 'TP-101',
      easting: 500045.5,
      northing: 4500078.8,
      description: 'Foundation Pile P-101',
    },
    orientation: {
      mode: SettingOutOrientationMode.BACKSIGHT_POINT,
      backsightPointId: 'BS-1',
      backsightEasting: 500000,
      backsightNorthing: 4500150,
      backsightDescription: 'North Pillar',
    },
    ...options?.inputOverrides,
  };
  return {
    id: options?.id ?? 'so-coord-1',
    projectId: options?.projectId ?? 'proj-so',
    type: 'SETTING_OUT',
    uiMode: options?.uiMode ?? 'COORDINATE',
    title: options?.title ?? 'Pile P-101 Stakeout',
    stationElevation:
      options?.stationElevation === undefined ? 112.45 : options.stationElevation,
    notes: options?.notes === undefined ? 'Check prism constant -30 mm' : options.notes,
    createdAt: '2026-11-18T08:00:00.000Z',
    updatedAt: '2026-11-18T08:30:00.000Z',
    input,
    result: calculateSettingOutFromCoordinates(input),
  };
}

function makePolarSoComp(options?: {
  id?: string;
  projectId?: string;
  title?: string;
  angleFormat?: AngleFormat;
  inputOverrides?: Partial<SettingOutPolarInput>;
}): Extract<SavedComputation, { type: 'SETTING_OUT' }> {
  const fmt = options?.angleFormat ?? AngleFormat.DMS;
  const input: SettingOutPolarInput = {
    station: {
      stationId: 'STN-2',
      easting: 1000,
      northing: 2000,
    },
    targetPointId: 'STK-45',
    targetDescription: 'Boundary Corner, Lot "A"',
    angleFormat: fmt,
    bearingDecimal: fmt === AngleFormat.DECIMAL ? 45.5 : undefined,
    bearingDms:
      fmt === AngleFormat.DMS
        ? { degrees: 45, minutes: 30, seconds: 15 }
        : undefined,
    horizontalDistance: 85.25,
    orientation: {
      mode: SettingOutOrientationMode.KNOWN_BEARING,
      angleFormat: fmt,
      bearingDecimal: fmt === AngleFormat.DECIMAL ? 15 : undefined,
      bearingDms:
        fmt === AngleFormat.DMS
          ? { degrees: 15, minutes: 0, seconds: 0 }
          : undefined,
    },
    ...options?.inputOverrides,
  };
  return {
    id: options?.id ?? 'so-polar-1',
    projectId: options?.projectId ?? 'proj-so',
    type: 'SETTING_OUT',
    uiMode: 'POLAR',
    title: options?.title ?? 'Boundary Corner Polar',
    stationElevation: null,
    notes: 'Pegged on concrete curb, line 1\nVerify offset',
    createdAt: '2026-11-18T09:00:00.000Z',
    updatedAt: '2026-11-18T09:05:00.000Z',
    input,
    result: calculateSettingOutFromPolar(input),
  };
}

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i += 1) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

describe('Module 13 Phase 4: Setting-Out Reports, PDF & CSV Integration', () => {
  it('0. Registers SETTING_OUT template, includes SETTING_OUT in COMBINED_SURVEY, and activates Module 13', () => {
    const soTemplate = REPORT_TEMPLATES.find(
      (t) => t.reportType === ReportType.SETTING_OUT
    );
    const combinedTemplate = REPORT_TEMPLATES.find(
      (t) => t.reportType === ReportType.COMBINED_SURVEY
    );
    assert.ok(soTemplate);
    assert.deepEqual(soTemplate.acceptedTypes, ['SETTING_OUT']);
    assert.ok(combinedTemplate?.acceptedTypes.includes('SETTING_OUT'));

    const mod13 = TOOL_MODULES.find((m) => m.moduleNumber === 13);
    assert.ok(mod13);
    assert.equal(mod13.status, 'READY');
    assert.equal(mod13.route, 'setting-out');
  });

  it('1. Generates complete Setting-Out report in Coordinate Mode with Sections A–H', () => {
    const comp = makeCoordinateSoComp();
    const report = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'North Wing Pile Setting-Out Report',
        projectTitle: 'Civic Center Foundation',
        surveyorOrStudentName: 'E. Mensah',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m) · Degrees / DMS',
      },
      computations: [comp],
    });

    assert.equal(report.reportType, ReportType.SETTING_OUT);
    assert.equal(report.observationTables.length, 1);
    assert.equal(report.resultTables.length, 1);
    assert.equal(report.adjustmentTables.length, 1);
    assert.equal(report.diagrams.length, 1);
    assert.ok(report.diagrams[0].settingOutDiagram);
    assert.equal(report.observationTables[0].id, 'obs-so-inputs-0');
    assert.equal(report.resultTables[0].id, 'res-so-results-0');
    assert.equal(report.adjustmentTables[0].id, 'guid-so-0');
    assert.ok(report.methodologyItems.some((m) => /Horizontal Setting-Out/i.test(m.title)));
    assert.ok(report.factualSummaryPoints.some((p) => p.includes('STN-1') && p.includes('TP-101')));
    const targetElevRow = report.resultTables[0].rows.find((r) => r[0] === 'Target Elevation');
    assert.ok(targetElevRow);
    assert.match(targetElevRow[1], /Not supported/i);
  });

  it('2. Supports Polar Stakeout (Decimal & DMS) and Orientation & Backsight modes without fabricated optionals', () => {
    const polarDecimal = makePolarSoComp({
      id: 'so-pol-dec',
      angleFormat: AngleFormat.DECIMAL,
    });
    const polarDms = makePolarSoComp({
      id: 'so-pol-dms',
      angleFormat: AngleFormat.DMS,
    });
    const orientMode = makeCoordinateSoComp({
      id: 'so-orient',
      uiMode: 'ORIENTATION',
      stationElevation: null,
      notes: null,
    });

    const repDms = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'Polar DMS Report',
        reportPreparationDate: '2026-11-18',
        units: '',
      },
      computations: [polarDms],
    });
    const inputText = repDms.observationTables[0].rows.map((r) => r.join(' ')).join('\n');
    assert.match(inputText, /Polar Stakeout/);
    assert.match(inputText, /45° 30' 15/);
    const elevRow = repDms.observationTables[0].rows.find(
      (r) => r[0] === 'Station Elevation (Optional)'
    );
    assert.equal(elevRow?.[1], 'Not supplied');
    const clientMeta = repDms.metadataRows.find((r) => r.field === 'Client / Organization');
    assert.equal(clientMeta?.value, 'Not specified');

    const repDec = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'Polar Decimal Report',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [polarDecimal],
    });
    assert.match(
      repDec.observationTables[0].rows.map((r) => r.join(' ')).join('\n'),
      /45\.500000°/
    );

    const repOrient = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'Orientation Report',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [orientMode],
    });
    assert.match(
      repOrient.observationTables[0].rows.map((r) => r.join(' ')).join('\n'),
      /Orientation & Backsight/
    );
  });

  it('3. Handles coincident point, unoriented computation, zero coordinates/elevations, and large/negative coordinates', () => {
    const coincident = makeCoordinateSoComp({
      id: 'so-coinc',
      stationElevation: 0,
      inputOverrides: {
        station: { stationId: 'STN-0', easting: 0, northing: 0 },
        target: { pointId: 'TP-0', easting: 0, northing: 0 },
        orientation: { mode: SettingOutOrientationMode.NONE },
      },
    });
    const repCoinc = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'Zero & Coincident Report',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [coincident],
    });
    const stnElevRow = repCoinc.observationTables[0].rows.find(
      (r) => r[0] === 'Station Elevation (Optional)'
    );
    assert.equal(stnElevRow?.[1], '0.0000'); // 0 preserved, not Not supplied
    const wcbRow = repCoinc.resultTables[0].rows.find((r) => r[0] === 'Target WCB (Decimal)');
    assert.equal(wcbRow?.[1], 'Undefined (Coincident Point)');
    const orientRow = repCoinc.resultTables[0].rows.find(
      (r) => r[0] === 'Reference Orientation WCB'
    );
    assert.equal(orientRow?.[1], 'Not supplied');
    assert.ok(repCoinc.warnings.length > 0);

    const largeNeg = makeCoordinateSoComp({
      id: 'so-large',
      inputOverrides: {
        station: { stationId: 'L-1', easting: -95000000.1234, northing: 99000000.5678 },
        target: { pointId: 'L-2', easting: -95000100.1234, northing: 98999900.5678 },
        orientation: {
          mode: SettingOutOrientationMode.KNOWN_BEARING,
          angleFormat: AngleFormat.DECIMAL,
          bearingDecimal: 0,
        },
      },
    });
    const repLarge = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'Large Negative Coords',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [largeNeg],
    });
    assert.ok(
      Math.abs(repLarge.diagrams[0].settingOutDiagram!.result.horizontalDistance - Math.hypot(-100, -100)) <
        1e-9
    );
  });

  it('4. Always recalculates authoritative results from raw inputs even if saved result was tampered', () => {
    const clean = makeCoordinateSoComp({ id: 'so-tamper' });
    const tampered: typeof clean = {
      ...clean,
      result: {
        ...clean.result,
        horizontalDistance: 99999.999,
        deltaE: -999,
      },
    };
    const report = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'Authoritative Recalc Verification',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [tampered],
    });
    const diagResult = report.diagrams[0].settingOutDiagram!.result;
    assert.ok(Math.abs(diagResult.horizontalDistance - clean.result.horizontalDistance) < 1e-12);
    assert.ok(Math.abs(diagResult.deltaE - clean.result.deltaE) < 1e-12);

    const csv = exportSettingOutCsv([tampered]);
    const rows = parseCsvRows(csv);
    const distIdx = SETTING_OUT_CSV_HEADERS.indexOf('Horizontal Distance (m)');
    assert.equal(rows[1][distIdx], String(clean.result.horizontalDistance));
  });

  it('5. Rejects empty title, duplicate source computation IDs, and incompatible types', () => {
    const comp = makeCoordinateSoComp();
    assert.throws(
      () =>
        generateSurveyReport({
          reportType: ReportType.SETTING_OUT,
          metadata: { reportTitle: '   ', reportPreparationDate: '2026-11-18', units: 'm' },
          computations: [comp],
        }),
      SurveyValidationError
    );
    assert.throws(
      () =>
        generateSurveyReport({
          reportType: ReportType.SETTING_OUT,
          metadata: { reportTitle: 'Dup Check', reportPreparationDate: '2026-11-18', units: 'm' },
          computations: [comp, comp],
        }),
      /Duplicate/i
    );
    assert.throws(
      () =>
        generateSurveyReport({
          reportType: ReportType.LEVELLING,
          metadata: { reportTitle: 'Wrong Type', reportPreparationDate: '2026-11-18', units: 'm' },
          computations: [comp],
        }),
      SurveyValidationError
    );
  });

  it('6. Exports exact 41-column flat CSV with IEEE-754 precision, RFC-4180 escaping, genuine zero, and blank missing/unsupported cells', () => {
    const polarQuoted = makePolarSoComp({ id: 'so-csv-1', projectId: 'proj-so' });
    const zeroUnoriented = makeCoordinateSoComp({
      id: 'so-csv-2',
      projectId: 'proj-so',
      stationElevation: 0,
      notes: null,
      inputOverrides: {
        station: { stationId: 'Z0', easting: 0, northing: 0 },
        target: { pointId: 'Z1', easting: 0, northing: 50 },
        orientation: { mode: SettingOutOrientationMode.NONE },
      },
    });

    const csv = exportSettingOutCsv([polarQuoted, zeroUnoriented], {
      projectNamesById: { 'proj-so': 'Harbor, "Phase 2" Project' },
    });
    const parsed = parseCsvRows(csv);
    assert.equal(parsed.length, 3);
    assert.deepEqual(parsed[0], [...SETTING_OUT_CSV_HEADERS]);
    assert.equal(parsed[0].length, 41);

    const hIdx = (name: (typeof SETTING_OUT_CSV_HEADERS)[number]) =>
      SETTING_OUT_CSV_HEADERS.indexOf(name);

    // Row 1: Polar quoted target description + project name escaping + blank target elevation + blank station elevation
    assert.equal(parsed[1][hIdx('Project Name')], 'Harbor, "Phase 2" Project');
    assert.equal(parsed[1][hIdx('Target Description')], 'Boundary Corner, Lot "A"');
    assert.equal(parsed[1][hIdx('Station Elevation (m)')], '');
    assert.equal(parsed[1][hIdx('Target Elevation (m)')], '');
    assert.equal(parsed[1][hIdx('Notes')], 'Pegged on concrete curb, line 1\nVerify offset');
    assert.equal(
      parsed[1][hIdx('Target Easting (m)')],
      String(polarQuoted.result.target.easting)
    );

    // Row 2: Genuine zeros preserved as "0", unoriented turn columns empty ""
    assert.equal(parsed[2][hIdx('Station Easting (m)')], '0');
    assert.equal(parsed[2][hIdx('Station Northing (m)')], '0');
    assert.equal(parsed[2][hIdx('Station Elevation (m)')], '0');
    assert.equal(parsed[2][hIdx('Target Elevation (m)')], '');
    assert.equal(parsed[2][hIdx('Delta E (m)')], '0');
    assert.equal(parsed[2][hIdx('Clockwise Turn (Dec deg)')], '');
    assert.equal(parsed[2][hIdx('Reference Bearing (Dec deg)')], '');

    // Combined report-based export matches multi-computation CSV array export
    const rep = generateSurveyReport({
      reportType: ReportType.COMBINED_SURVEY,
      metadata: {
        reportTitle: 'CSV Report Parity',
        projectTitle: 'Harbor, "Phase 2" Project',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [polarQuoted, zeroUnoriented],
    });
    const repCsv = parseCsvRows(exportSettingOutCsv(rep));
    assert.deepEqual(repCsv[1], parsed[1]);
    assert.deepEqual(repCsv[2], parsed[2]);
    assert.ok(exportCompleteReportToCsv(rep).includes('Delta E (m),0'));
    assert.ok(
      exportReportTableToCsv(rep.resultTables[0]).includes(
        'Target Elevation (m),,Not supported'
      )
    );
  });

  it('7. Generates valid multi-page Setting-Out PDF with WinAnsi safe schematic labels', () => {
    const c1 = makeCoordinateSoComp({ id: 'pdf-1' });
    const report = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'Single-Point Stakeout PDF Verification',
        projectTitle: 'Interchange Site',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [c1],
    });
    const bytes = generateSurveyReportPdfBytes(report);
    assert.equal(Buffer.from(bytes.slice(0, 5)).toString('ascii'), '%PDF-');
    assert.ok(bytes.length > 3500);
    const text = decodePdfStrings(bytes);
    assert.match(text, /Page 1 of /);
    assert.match(text, /F\. Field Stakeout Guidance/);
    assert.match(text, /G\. Setting-Out Schematic Diagram/);
    assert.match(text, /Schematic diagram .* not to scale/);
    assert.match(text, /STN-1 -> TP-101/);
  });

  it('8. Integrates Setting-Out into Combined Survey Dossier alongside Levelling and Horizontal Curve', () => {
    const projectId = 'proj-dossier';
    const soComp = makeCoordinateSoComp({ id: 'd-so', projectId });
    const levInput = {
      runName: 'BM Check',
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM-1',
      startingRl: 50,
      setups: [
        {
          setupId: 'S1',
          backSight: {
            pointId: 'BM-1',
            observationType: LevellingObservationType.BS,
            staffReading: 1.5,
          },
          intermediateSights: [],
          foreSight: {
            pointId: 'TP-1',
            observationType: LevellingObservationType.FS,
            staffReading: 1.1,
          },
        },
      ],
    };
    const levComp: SavedComputation = {
      id: 'd-lev',
      projectId,
      type: 'LEVELLING',
      createdAt: '2026-11-18T07:00:00.000Z',
      input: levInput,
      result: calculateLevelling(levInput),
    };
    const hcInput = {
      curveName: 'Ramp Curve',
      radius: 150,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 28,
      chainageReference: 'PI' as CurveChainageReference,
      referenceChainage: 500,
    };
    const hcComp: SavedComputation = {
      id: 'd-hc',
      projectId,
      type: 'HORIZONTAL_CURVE',
      createdAt: '2026-11-18T07:30:00.000Z',
      input: hcInput,
      result: calculateHorizontalCurve(hcInput),
    };

    const dossier = generateSurveyReport({
      reportType: ReportType.COMBINED_SURVEY,
      metadata: {
        reportTitle: 'Full Combined Survey Dossier',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [levComp, hcComp, soComp],
    });
    assert.equal(dossier.sourceTraceability.length, 3);
    assert.ok(dossier.diagrams.some((d) => Boolean(d.levellingResult)));
    assert.ok(dossier.diagrams.some((d) => Boolean(d.horizontalCurveGeometry)));
    assert.ok(dossier.diagrams.some((d) => Boolean(d.settingOutDiagram)));
    const pdfText = decodePdfStrings(generateSurveyReportPdfBytes(dossier));
    assert.match(pdfText, /Adjustment, Closure & Field Guidance/);
    assert.match(pdfText, /Survey & Setting-Out Diagrams/);
  });

  it('9. Persists, reloads, renames, duplicates, and records PDF/CSV export events in reportStorage', () => {
    const store = createMemoryStore();
    const comp = makeCoordinateSoComp({ id: 'stor-so-1' });
    const { saved } = saveNewReport(
      {
        reportType: ReportType.SETTING_OUT,
        metadata: {
          reportTitle: 'Saved SO Report',
          reportPreparationDate: '2026-11-18',
          units: 'Metres (m)',
        },
        computations: [comp],
      },
      store
    );
    assert.equal(loadSavedReports(store).length, 1);
    const { updated } = renameSavedReport(saved.id, 'Final SO Report', store);
    assert.equal(updated.metadata.reportTitle, 'Final SO Report');
    const { duplicated } = duplicateSavedReport(saved.id, undefined, store);
    assert.equal(duplicated.duplicatedFromId, saved.id);
    const { updated: afterExp } = recordReportExport(saved.id, 'CSV', 'final-so.csv', store);
    assert.equal(afterExp?.exportHistory.length, 1);
  });

  it('10. Renders Setting-Out report diagrams and UI cleanly in SSR with active Reports shortcut', () => {
    const comp = makeCoordinateSoComp({ id: 'ssr-so-1', projectId: 'p1' });
    const report = generateSurveyReport({
      reportType: ReportType.SETTING_OUT,
      metadata: {
        reportTitle: 'SSR Check Report',
        reportPreparationDate: '2026-11-18',
        units: 'Metres (m)',
      },
      computations: [comp],
    });
    const project: SurveyProject = {
      id: 'p1',
      name: 'SSR Project',
      location: 'Site A',
      createdAt: '2026-11-18T00:00:00.000Z',
    };

    const diagHtml = renderToStaticMarkup(
      React.createElement(ReportDiagramSvg, { diagram: report.diagrams[0] })
    );
    assert.match(diagHtml, /Setting-Out Schematic/);
    assert.match(diagHtml, /Schematic diagram/);

    const screenHtml = renderToStaticMarkup(
      React.createElement(SettingOutScreen, {
        projects: [project],
        activeProjectId: 'p1',
        savedComputations: [comp],
      })
    );
    assert.match(screenHtml, /Preview Report/);
    assert.match(screenHtml, /Export PDF/);
    assert.match(screenHtml, /Export CSV/);

    const reportsEmptyHtml = renderToStaticMarkup(
      React.createElement(SurveyReportsScreen, {
        activeProject: project,
        projects: [project],
        computations: [],
        reports: [],
        onCreateReport: () => {
          throw new Error('unused');
        },
        onUpdateReportMetadata: () => {
          throw new Error('unused');
        },
        onRenameReport: () => {
          throw new Error('unused');
        },
        onDuplicateReport: () => {
          throw new Error('unused');
        },
        onDeleteReport: () => {},
        onRecordExport: () => {},
        onOpenModule: () => {},
      })
    );
    assert.match(reportsEmptyHtml, /Open Setting-Out/i);
    assert.match(reportsEmptyHtml, /12, or 13/);
  });
});
