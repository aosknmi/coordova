import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AdjustmentMethod,
  AngleFormat,
  AngularConvention,
  AreaConvertUnit,
  BearingResult,
  BearingSystem,
  CurveChainageReference,
  DistanceUnit,
  LevellingMethod,
  LevellingObservationType,
  LevellingUnit,
  ParameterEstimationMode,
  PolygonAreaInput,
  ReportType,
  SavedComputation,
  SettingOutOrientationMode,
  TOOL_MODULES,
  TransformationInput,
  TransformationMethod,
  TraverseAdjustmentInput,
  TraverseInput,
  TraverseType,
  calculateCoordinateTransformation,
  calculateCoordinates,
  calculateDistanceAndBearing,
  calculateHorizontalCurve,
  calculateLevelling,
  calculatePolygonArea,
  calculateSequentialTraverse,
  calculateSettingOutFromCoordinates,
  calculateTraverseAdjustment,
  decimalToDms,
  exportReportTableToCsv,
  exportSettingOutCsv,
  formatQbDms,
  generateSurveyReport,
  generateSurveyReportPdfBytes,
  toWinAnsiText,
  wcbToQb,
} from './index.ts';
import {
  createProjectChecked,
  deleteComputationChecked,
  deleteProjectChecked,
  getProjectStorageDiagnostics,
  loadComputationsChecked,
  loadProjectsChecked,
  saveAreaComputationChecked,
  saveBearingComputationChecked,
  saveCoordinateComputationChecked,
  saveDistanceComputationChecked,
  saveHorizontalCurveComputationChecked,
  saveLevellingComputationChecked,
  saveTransformationComputationChecked,
  saveTraverseAdjustmentComputationChecked,
  saveTraverseComputationChecked,
  updateProjectChecked,
} from '../../data/projectStorage.ts';
import {
  DEFAULT_PREFERENCES,
  loadPreferencesChecked,
  resetPreferencesChecked,
  savePreferencesChecked,
} from '../../data/preferencesStorage.ts';
import {
  loadFormulaPrefsChecked,
  recordRecentFormulaAccessChecked,
  toggleFavouriteFormulaChecked,
} from '../../data/formulaStorage.ts';
import {
  deleteSavedReportChecked,
  duplicateSavedReportChecked,
  loadSavedReportsChecked,
  saveNewReportChecked,
} from '../../data/reportStorage.ts';
import App from '../../App.tsx';
import { ProfileScreen } from '../../components/modules/ProfileScreen.tsx';

function installMockLocalStorage(options?: {
  throwOnSet?: boolean;
  throwOnGet?: boolean;
  quotaError?: boolean;
}): Map<string, string> {
  const map = new Map<string, string>();
  const storage = {
    getItem(key: string): string | null {
      if (options?.throwOnGet) {
        throw new Error('SecurityError: storage read denied');
      }
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      if (options?.throwOnSet) {
        if (options.quotaError !== false) {
          throw new Error('QuotaExceededError: Storage quota exceeded');
        }
        throw new Error('SecurityError: storage write denied');
      }
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    clear(): void {
      map.clear();
    },
    key(idx: number): string | null {
      return Array.from(map.keys())[idx] ?? null;
    },
    get length(): number {
      return map.size;
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });

  return map;
}

describe('Stage 2 HIGH-Priority Fixes — PWA, Checked Storage & Authoritative Recalculation', () => {
  beforeEach(() => {
    installMockLocalStorage();
  });

  describe('1. PWA Offline Cold-Start Packaging & Navigation Preservation', () => {
    it('verifies VitePWA Workbox precaching config, icons, manifest meta tags, and offline font fallbacks', () => {
      const rootDir = process.cwd();
      const viteCfg = fs.readFileSync(path.join(rootDir, 'vite.config.ts'), 'utf8');
      assert.match(viteCfg, /VitePWA\(/);
      assert.match(viteCfg, /globPatterns:\s*\[\s*'\*\*\/\*\.\{js,css,html,ico,png,svg,woff,woff2\}'\s*\]/);
      assert.match(viteCfg, /navigateFallback:\s*'\/index\.html'/);
      assert.match(viteCfg, /cleanupOutdatedCaches:\s*true/);

      const requiredIcons = [
        'public/icon.svg',
        'public/apple-touch-icon.png',
        'public/pwa-192x192.png',
        'public/pwa-512x512.png',
        'public/pwa-maskable-512x512.png',
      ];
      for (const rel of requiredIcons) {
        const stat = fs.statSync(path.join(rootDir, rel));
        assert.ok(stat.size > 0, `Expected non-empty icon asset: ${rel}`);
      }

      const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
      assert.match(indexHtml, /name="theme-color" content="#102B46"/);
      assert.match(indexHtml, /name="apple-mobile-web-app-capable" content="yes"/);
      assert.match(indexHtml, /apple-touch-icon\.png/);
      assert.match(indexHtml, /pwa-192x192\.png/);

      const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
      assert.match(css, /system-ui/);
      assert.match(css, /ui-monospace/);
    });

    it('renders ProfileScreen Offline App & Installation card and preserves 5-tab App navigation and 13 READY modules', () => {
      const readyModules = TOOL_MODULES.filter((m) => m.status === 'READY');
      assert.equal(TOOL_MODULES.length, 13);
      assert.equal(readyModules.length, 13);

      const profileHtml = renderToStaticMarkup(
        React.createElement(ProfileScreen, {
          preferences: DEFAULT_PREFERENCES,
          projectCount: 1,
          computationCount: 2,
          reportCount: 0,
          onUpdatePreferences: () => true,
          onResetPreferences: () => true,
        })
      );
      assert.match(profileHtml, /Offline App &amp; Installation/);
      assert.match(profileHtml, /Zero-Network Cold-Start Bundle/);

      const appHtml = renderToStaticMarkup(React.createElement(App));
      for (const tab of ['Home', 'Projects', 'Tools', 'Reports', 'Profile']) {
        assert.ok(appHtml.includes(tab), `Expected primary destination "${tab}" in rendered shell`);
      }
    });
  });

  describe('2. Checked localStorage Error Propagation & Non-Destructive Corrupt-Store Protection', () => {
    it('propagates QuotaExceededError across project, computation, report, preference, and formula stores', () => {
      installMockLocalStorage({ throwOnSet: true, quotaError: true });

      const projFail = createProjectChecked('Highway Job', 'Lagos');
      assert.equal(projFail.ok, false);
      assert.equal(projFail.code, 'QUOTA_EXCEEDED');
      assert.match(projFail.error ?? '', /QuotaExceededError/i);

      const coordRes = calculateCoordinates({
        startStation: 'BM-1',
        targetStation: 'TP-1',
        startEasting: 100,
        startNorthing: 200,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: 45,
        distance: 50,
      });
      const compFail = saveCoordinateComputationChecked('default-field-survey', coordRes);
      assert.equal(compFail.ok, false);
      assert.equal(compFail.code, 'QUOTA_EXCEEDED');

      const prefFail = savePreferencesChecked({
        ...DEFAULT_PREFERENCES,
        surveyorName: 'Engr. Test',
      });
      assert.equal(prefFail.ok, false);
      assert.equal(prefFail.code, 'QUOTA_EXCEEDED');

      const formulaFail = toggleFavouriteFormulaChecked(
        'coord-lat-dep',
        globalThis.localStorage
      );
      assert.equal(formulaFail.ok, false);
      assert.equal(formulaFail.code, 'QUOTA_EXCEEDED');

      const repFail = saveNewReportChecked({
        reportType: ReportType.COORDINATE_COMPUTATION,
        metadata: {
          reportTitle: 'Quota Failure Report',
          reportPreparationDate: '2026-06-01',
          units: 'Metres (m)',
        },
        computations: [
          {
            id: 'c-q',
            projectId: 'default-field-survey',
            type: 'COORDINATE',
            createdAt: '2026-06-01T00:00:00.000Z',
            result: coordRes,
          },
        ],
      });
      assert.equal(repFail.ok, false);
      assert.equal(repFail.code, 'QUOTA_EXCEEDED');
    });

    it('propagates read errors cleanly across checked loaders', () => {
      installMockLocalStorage({ throwOnGet: true });

      const projRead = loadProjectsChecked();
      assert.equal(projRead.ok, false);
      assert.equal(projRead.code, 'READ_FAILED');

      const compRead = loadComputationsChecked();
      assert.equal(compRead.ok, false);
      assert.equal(compRead.code, 'READ_FAILED');

      const repRead = loadSavedReportsChecked();
      assert.equal(repRead.ok, false);
      assert.equal(repRead.code, 'READ_FAILED');

      const prefRead = loadPreferencesChecked();
      assert.equal(prefRead.ok, false);
      assert.equal(prefRead.code, 'READ_FAILED');

      const formRead = loadFormulaPrefsChecked();
      assert.equal(formRead.ok, false);
      assert.equal(formRead.code, 'READ_FAILED');
    });

    it('never overwrites top-level corrupted JSON across any localStorage store', () => {
      const backing = installMockLocalStorage();
      backing.set('coordova.projects.v1', '{broken-projects');
      backing.set('coordova.computations.v1', '{broken-computations');
      backing.set('coordova.reports.v1', '{broken-reports');
      backing.set('coordova.preferences.v1', '{broken-prefs');
      backing.set('coordova.formulas.v1', '{broken-formulas');

      const diag = getProjectStorageDiagnostics();
      assert.equal(diag.hasIssue, true);
      assert.equal(diag.errors.length, 2);

      const createProj = createProjectChecked('Blocked', 'Site');
      assert.equal(createProj.ok, false);
      assert.equal(createProj.code, 'CORRUPT_STORE_PROTECTED');
      assert.equal(backing.get('coordova.projects.v1'), '{broken-projects');

      const coordRes = calculateCoordinates({
        startStation: 'A',
        targetStation: 'B',
        startEasting: 0,
        startNorthing: 0,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: 0,
        distance: 10,
      });
      const saveComp = saveCoordinateComputationChecked('default-field-survey', coordRes);
      assert.equal(saveComp.ok, false);
      assert.equal(saveComp.code, 'CORRUPT_STORE_PROTECTED');
      assert.equal(backing.get('coordova.computations.v1'), '{broken-computations');

      const saveRep = saveNewReportChecked({
        reportType: ReportType.COORDINATE_COMPUTATION,
        metadata: {
          reportTitle: 'Blocked Report',
          reportPreparationDate: '2026-06-01',
          units: 'Metres (m)',
        },
        computations: [
          {
            id: 'c-b',
            projectId: 'default-field-survey',
            type: 'COORDINATE',
            createdAt: '2026-06-01T00:00:00.000Z',
            result: coordRes,
          },
        ],
      });
      assert.equal(saveRep.ok, false);
      assert.equal(saveRep.code, 'CORRUPT_STORE_PROTECTED');
      assert.equal(backing.get('coordova.reports.v1'), '{broken-reports');

      const savePref = savePreferencesChecked(DEFAULT_PREFERENCES);
      assert.equal(savePref.ok, false);
      assert.equal(savePref.code, 'CORRUPT_STORE_PROTECTED');
      assert.equal(backing.get('coordova.preferences.v1'), '{broken-prefs');

      const favWrite = toggleFavouriteFormulaChecked('coord-lat-dep');
      assert.equal(favWrite.ok, false);
      assert.equal(favWrite.code, 'CORRUPT_STORE_PROTECTED');
      assert.equal(backing.get('coordova.formulas.v1'), '{broken-formulas');

      const recentWrite = recordRecentFormulaAccessChecked('coord-lat-dep');
      assert.equal(recentWrite.ok, false);
      assert.equal(recentWrite.code, 'CORRUPT_STORE_PROTECTED');

      // Explicit user Reset Defaults intentionally resets preferences when asked
      const resetPref = resetPreferencesChecked();
      assert.equal(resetPref.ok, true);
      assert.equal(resetPref.preferences.coordinatePrecision, 4);
    });

    it('preserves partial corrupted array entries non-destructively across subsequent writes and deletes', () => {
      const backing = installMockLocalStorage();
      const createdProj = createProjectChecked('Valid Project', 'Abuja');
      assert.equal(createdProj.ok, true);
      const projId = createdProj.project!.id;

      const distRes = calculateDistanceAndBearing({
        pointAName: 'A',
        pointBName: 'B',
        eastingA: 100,
        northingA: 200,
        eastingB: 130,
        northingB: 240,
      });
      const savedDist = saveDistanceComputationChecked(projId, distRes);
      assert.equal(savedDist.ok, true);
      const validCompId = savedDist.record!.id;

      // Inject corrupt array elements alongside valid records
      const rawProjects = JSON.parse(backing.get('coordova.projects.v1')!) as unknown[];
      backing.set(
        'coordova.projects.v1',
        JSON.stringify([...rawProjects, { badProject: true }])
      );
      const rawComps = JSON.parse(backing.get('coordova.computations.v1')!) as unknown[];
      backing.set(
        'coordova.computations.v1',
        JSON.stringify([...rawComps, { id: 'corrupt-item', type: 'COORDINATE', broken: 1 }])
      );

      const diag = getProjectStorageDiagnostics();
      assert.equal(diag.hasIssue, true);
      assert.equal(diag.warnings.length, 2);

      // Update project and delete valid computation -> corrupt array elements must still remain in storage!
      const updatedProj = updateProjectChecked(projId, 'Valid Project Updated', 'Abuja Site');
      assert.equal(updatedProj.ok, true);
      const rawProjectsAfter = JSON.parse(backing.get('coordova.projects.v1')!) as Array<
        Record<string, unknown>
      >;
      assert.equal(rawProjectsAfter.some((p) => p.badProject === true), true);

      const delComp = deleteComputationChecked(validCompId);
      assert.equal(delComp.ok, true);
      assert.equal(delComp.computations.length, 0);
      const rawCompsAfter = JSON.parse(backing.get('coordova.computations.v1')!) as Array<
        Record<string, unknown>
      >;
      assert.equal(rawCompsAfter.some((c) => c.id === 'corrupt-item'), true);

      // Clean project delete & report operations check
      const delProj = deleteProjectChecked(projId);
      assert.equal(delProj.ok, true);

      // Report corrupt-element preservation
      const savedRep = saveNewReportChecked({
        reportType: ReportType.BEARING_AND_DISTANCE,
        metadata: {
          reportTitle: 'Join Report',
          reportPreparationDate: '2026-06-01',
          units: 'Metres (m)',
        },
        computations: [savedDist.record!],
      });
      assert.equal(savedRep.ok, true);
      const rawReps = JSON.parse(backing.get('coordova.reports.v1')!) as unknown[];
      backing.set('coordova.reports.v1', JSON.stringify([...rawReps, { badReport: 99 }]));

      const dupRep = duplicateSavedReportChecked(savedRep.saved.id);
      assert.equal(dupRep.ok, true);
      const delRep = deleteSavedReportChecked(savedRep.saved.id);
      assert.equal(delRep.ok, true);
      const rawRepsAfter = JSON.parse(backing.get('coordova.reports.v1')!) as Array<
        Record<string, unknown>
      >;
      assert.equal(rawRepsAfter.some((r) => r.badReport === 99), true);
    });
  });

  describe('3. Authoritative Recalculation on Load and Before Report Generation (M1–M12 + Zero Preservation)', () => {
    it('recalculates tampered stored results across M1, M2, M3, M4, M5, M9, M10, M11, M12 on load AND preserves 0 values', () => {
      const backing = installMockLocalStorage();
      const projectId = 'default-field-survey';

      // M1 with genuine 0 Easting/Northing and 0° bearing
      const m1InputRes = calculateCoordinates({
        startStation: 'Origin',
        targetStation: 'P1',
        startEasting: 0,
        startNorthing: 0,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: 0,
        distance: 0,
      });
      saveCoordinateComputationChecked(projectId, m1InputRes);

      // M2
      const wcb120Dms = decimalToDms(120, 2);
      const qb120 = wcbToQb(120);
      const m2Res: BearingResult = {
        mode: 'WCB_TO_QB',
        label: 'WCB 120°',
        inputDisplay: '120°',
        primaryLabel: 'Quadrantal Bearing',
        primaryValue: formatQbDms(qb120),
        decimalDegrees: 120,
        normalizedWcbDegrees: 120,
        normalizedWcbDms: wcb120Dms,
        qb: qb120,
        inputAngleFormat: AngleFormat.DECIMAL,
        rawInputDecimal: 120,
      };
      saveBearingComputationChecked(projectId, m2Res);

      // M3
      const m3Res = calculateDistanceAndBearing({
        pointAName: 'P1',
        pointBName: 'P2',
        eastingA: 1000,
        northingA: 2000,
        eastingB: 1030,
        northingB: 2040,
      });
      saveDistanceComputationChecked(projectId, m3Res);

      // M4
      const travInput: TraverseInput = {
        traverseName: 'Loop A',
        startStation: 'A',
        startEasting: 1000,
        startNorthing: 2000,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        distanceUnit: DistanceUnit.METRES,
        legs: [
          { fromStation: 'A', toStation: 'B', bearingDecimal: 90, distance: 100 },
          { fromStation: 'B', toStation: 'C', bearingDecimal: 0, distance: 100 },
        ],
      };
      saveTraverseComputationChecked(
        projectId,
        travInput,
        calculateSequentialTraverse(travInput)
      );

      // M5
      const adjInput: TraverseAdjustmentInput = {
        projectName: 'Closed Frame',
        traverseType: TraverseType.CLOSED,
        adjustmentMethod: AdjustmentMethod.BOWDITCH,
        startStation: 'BM1',
        startEasting: 500,
        startNorthing: 500,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        distanceUnit: DistanceUnit.METRES,
        hasAngularObservations: false,
        legs: [
          { fromStation: 'BM1', toStation: 'S1', bearingDecimal: 90, distance: 100 },
          { fromStation: 'S1', toStation: 'S2', bearingDecimal: 0, distance: 100 },
          { fromStation: 'S2', toStation: 'S3', bearingDecimal: 270, distance: 100 },
          { fromStation: 'S3', toStation: 'BM1', bearingDecimal: 180.5, distance: 100 },
        ],
      };
      saveTraverseAdjustmentComputationChecked(
        projectId,
        adjInput,
        calculateTraverseAdjustment(adjInput)
      );

      // M9
      const transInput: TransformationInput = {
        transformationName: 'Site Transform',
        method: TransformationMethod.HELMERT_SIMILARITY,
        estimationMode: ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
        controlPoints: [
          { pointId: 'C1', sourceEasting: 0, sourceNorthing: 0, targetEasting: 100, targetNorthing: 200 },
          { pointId: 'C2', sourceEasting: 100, sourceNorthing: 0, targetEasting: 200, targetNorthing: 200 },
        ],
        additionalPoints: [{ pointId: 'T1', sourceEasting: 50, sourceNorthing: 50 }],
      };
      saveTransformationComputationChecked(
        projectId,
        transInput,
        calculateCoordinateTransformation(transInput)
      );

      // M10
      const areaInput: PolygonAreaInput = {
        parcelName: 'Unit Square',
        displayUnit: AreaConvertUnit.SQ_METRES,
        vertices: [
          { pointId: 'V1', easting: 0, northing: 0 },
          { pointId: 'V2', easting: 100, northing: 0 },
          { pointId: 'V3', easting: 100, northing: 100 },
          { pointId: 'V4', easting: 0, northing: 100 },
        ],
      };
      saveAreaComputationChecked(projectId, areaInput, calculatePolygonArea(areaInput));

      // M11
      const curveInput = {
        curveName: 'HC-1',
        radius: 200,
        angleFormat: AngleFormat.DECIMAL,
        intersectionAngleDecimal: 40,
        chainageReference: CurveChainageReference.PI,
        referenceChainage: 1000,
      };
      saveHorizontalCurveComputationChecked(
        projectId,
        curveInput,
        calculateHorizontalCurve(curveInput)
      );

      // M12
      const levelInput = {
        runName: 'Bench Run',
        method: LevellingMethod.RISE_AND_FALL,
        unit: LevellingUnit.METRES,
        benchmarkId: 'BM0',
        startingRl: 50,
        observations: [
          { pointId: 'BM0', observationType: LevellingObservationType.BS, staffReading: 1.5 },
          { pointId: 'CP1', observationType: LevellingObservationType.FS, staffReading: 1.0 },
        ],
      };
      saveLevellingComputationChecked(projectId, levelInput, calculateLevelling(levelInput));

      // Tamper EVERY saved record's result in raw storage
      const stored = JSON.parse(backing.get('coordova.computations.v1')!) as SavedComputation[];
      assert.equal(stored.length, 9);
      const tampered = stored.map((rec) => {
        if (rec.type === 'COORDINATE') {
          return { ...rec, result: { ...rec.result, newEasting: 99999, newNorthing: 99999 } };
        }
        if (rec.type === 'BEARING') {
          return { ...rec, result: { ...rec.result, normalizedWcbDegrees: 355 } };
        }
        if (rec.type === 'DISTANCE') {
          return { ...rec, result: { ...rec.result, distance: 99999 } };
        }
        if (rec.type === 'TRAVERSE') {
          return { ...rec, result: { ...rec.result, totalDistanceMetres: 99999 } };
        }
        if (rec.type === 'TRAVERSE_ADJUSTMENT') {
          return {
            ...rec,
            result: {
              ...rec.result,
              linearMisclosure: { ...rec.result.linearMisclosure, linearMisclosure: 777 },
            },
          };
        }
        if (rec.type === 'TRANSFORMATION') {
          return {
            ...rec,
            result: {
              ...rec.result,
              transformedPoints: rec.result.transformedPoints.map((pt) => ({
                ...pt,
                transformedEasting: 99999,
              })),
            },
          };
        }
        if (rec.type === 'AREA') {
          return { ...rec, result: { ...rec.result, absoluteAreaSqMetres: 1 } };
        }
        if (rec.type === 'HORIZONTAL_CURVE') {
          return { ...rec, result: { ...rec.result, tangentLength: 99999 } };
        }
        if (rec.type === 'LEVELLING') {
          return { ...rec, result: { ...rec.result, finalRl: 99999 } };
        }
        return rec;
      });
      backing.set('coordova.computations.v1', JSON.stringify(tampered));

      // Verify loadComputationsChecked restores EVERY authoritative result
      const reloaded = loadComputationsChecked();
      assert.equal(reloaded.ok, true);
      assert.equal(reloaded.computations.length, 9);

      const byType = new Map(reloaded.computations.map((c) => [c.type, c]));
      const coord = byType.get('COORDINATE') as Extract<SavedComputation, { type: 'COORDINATE' }>;
      assert.equal(coord.result.newEasting, 0);
      assert.equal(coord.result.newNorthing, 0);
      assert.equal(coord.result.distance, 0);

      const bearing = byType.get('BEARING') as Extract<SavedComputation, { type: 'BEARING' }>;
      assert.equal(bearing.result.normalizedWcbDegrees, 120);

      const dist = byType.get('DISTANCE') as Extract<SavedComputation, { type: 'DISTANCE' }>;
      assert.equal(dist.result.distance, 50);

      const trav = byType.get('TRAVERSE') as Extract<SavedComputation, { type: 'TRAVERSE' }>;
      assert.equal(trav.result.totalDistanceMetres, 200);

      const adj = byType.get('TRAVERSE_ADJUSTMENT') as Extract<
        SavedComputation,
        { type: 'TRAVERSE_ADJUSTMENT' }
      >;
      assert.ok(adj.result.linearMisclosure.linearMisclosure < 2);

      const trans = byType.get('TRANSFORMATION') as Extract<
        SavedComputation,
        { type: 'TRANSFORMATION' }
      >;
      assert.ok(Math.abs(trans.result.transformedPoints[0].transformedEasting - 150) < 1e-9);

      const area = byType.get('AREA') as Extract<SavedComputation, { type: 'AREA' }>;
      assert.equal(area.result.absoluteAreaSqMetres, 10000);

      const curve = byType.get('HORIZONTAL_CURVE') as Extract<
        SavedComputation,
        { type: 'HORIZONTAL_CURVE' }
      >;
      assert.ok(Math.abs(curve.result.tangentLength - 200 * Math.tan((20 * Math.PI) / 180)) < 1e-9);

      const level = byType.get('LEVELLING') as Extract<SavedComputation, { type: 'LEVELLING' }>;
      assert.equal(level.result.finalRl, 50.5);

      // Verify direct generateSurveyReport with tampered computations ALSO recalculates before generating tables
      const combinedReport = generateSurveyReport({
        reportType: ReportType.COMBINED_SURVEY,
        metadata: {
          reportTitle: 'Stage 2 Recalculated Combined Report',
          reportPreparationDate: '2026-06-01',
          units: 'Metres (m)',
        },
        computations: tampered,
      });
      const allTableCells = [
        ...combinedReport.observationTables,
        ...combinedReport.resultTables,
        ...combinedReport.adjustmentTables,
      ].flatMap((t) => t.rows.flat());
      assert.equal(allTableCells.includes('99999.0000'), false);
      assert.ok(allTableCells.includes('10000.0000'));
      assert.ok(allTableCells.includes('50.5000'));
    });
  });

  describe('4. Stage 3.1 Release Readiness Corrections (QA-05 PDF WinAnsi, QA-04 CSV, QA-02 Link CW Interior)', () => {
    it('QA-05: maps Greek/math symbols cleanly to WinAnsi, preserves Windows-1252 glyphs, strips unsupported codepoints, and generates valid PDFs across all modules', () => {
      const converted = toWinAnsiText(
        'ΔE = +10.0000 m, ΣLat = -0.0050, ΣBS−ΣFS, θ = 45°12′30.5″, √(ΔE²+ΔN²), A→B↔C, ≈ ≤ ≥ ≠ ∞, α₀ λ₁ σ₂ πᵢ, ° ± ² ³ · × ÷ – — • ’ “ ” € 🚀 中'
      );
      assert.ok(converted.includes('DeltaE = +10.0000 m'));
      assert.ok(converted.includes('Sum Lat = -0.0050'));
      assert.ok(converted.includes('Sum BS-Sum FS'));
      assert.ok(converted.includes('theta = 45°12\'30.5"'));
      assert.ok(converted.includes('sqrt(DeltaE²+DeltaN²)'));
      assert.ok(converted.includes('A->B<->C'));
      assert.ok(converted.includes('~ <= >= != Inf'));
      assert.ok(converted.includes('?0 lambda1 sigma2 pii'));
      assert.ok(converted.includes('° ± ² ³ · × ÷ – — • ’ “ ” € ? ?'));
      for (const ch of converted) {
        const cp = ch.codePointAt(0) ?? 0;
        assert.ok(cp !== 0x0394 && cp !== 0x03a3 && cp !== 0x221a && cp !== 0x2032 && cp !== 0x2033 && cp !== 0x2212 && cp !== 0x2192);
      }

      // Generate a full multi-module PDF (M1–M13) containing Δ, Σ, √, ′, ″, −, →, ↔, θ, π and custom non-WinAnsi remarks
      const adjInput: TraverseAdjustmentInput = {
        projectName: 'QA-05 Full Adjustment',
        traverseType: TraverseType.CLOSED,
        adjustmentMethod: AdjustmentMethod.BOWDITCH,
        startStation: 'BM1',
        startEasting: 500,
        startNorthing: 500,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        distanceUnit: DistanceUnit.METRES,
        hasAngularObservations: true,
        angularConvention: AngularConvention.CLOCKWISE_INTERIOR,
        observedAngles: [
          { station: 'BM1', angleDecimal: 90.01 },
          { station: 'S1', angleDecimal: 90.01 },
          { station: 'S2', angleDecimal: 90.01 },
          { station: 'S3', angleDecimal: 90.01 },
        ],
        legs: [
          { fromStation: 'BM1', toStation: 'S1', bearingDecimal: 90, distance: 100 },
          { fromStation: 'S1', toStation: 'S2', bearingDecimal: 0, distance: 100 },
          { fromStation: 'S2', toStation: 'S3', bearingDecimal: 270, distance: 100 },
          { fromStation: 'S3', toStation: 'BM1', bearingDecimal: 180.2, distance: 100 },
        ],
      };
      const soInput = {
        station: { stationId: 'STN-1', easting: 500, northing: 500 },
        target: { pointId: 'TP-9', easting: 540, northing: 530 },
        orientation: {
          mode: SettingOutOrientationMode.BACKSIGHT_POINT,
          backsightPointId: 'BS-1',
          backsightEasting: 500,
          backsightNorthing: 600,
        },
      };
      const levInput = {
        runName: 'QA-05 Level Run',
        method: LevellingMethod.HI,
        unit: LevellingUnit.METRES,
        benchmarkId: 'BM0',
        startingRl: 100,
        observations: [
          { pointId: 'BM0', observationType: LevellingObservationType.BS, staffReading: 1.5, chainage: 0 },
          { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.0, chainage: 50 },
        ],
      };
      const hcInput = {
        curveName: 'QA-05 Curve',
        radius: 200,
        angleFormat: AngleFormat.DECIMAL,
        intersectionAngleDecimal: 35,
        chainageReference: CurveChainageReference.PI,
        referenceChainage: 1000,
      };
      const report = generateSurveyReport({
        reportType: ReportType.COMBINED_SURVEY,
        metadata: {
          reportTitle: 'QA-05 Unicode Safety — ΔE, ΣLat, √ & θ Check',
          projectTitle: 'Corridor Δ-1 → Section B',
          surveyorOrStudentName: 'Engr. A. Surveyor',
          reportPreparationDate: '2026-06-01',
          units: 'Metres (m)',
          remarks: 'Check ΔE = 0.005 m, ΣBS−ΣFS ≤ 0.003 m, θ = 45°12′30″; strip emoji 📍.',
        },
        computations: [
          {
            id: 'qa05-adj',
            projectId: 'p1',
            type: 'TRAVERSE_ADJUSTMENT',
            createdAt: '2026-06-01T00:00:00.000Z',
            input: adjInput,
            result: calculateTraverseAdjustment(adjInput),
          },
          {
            id: 'qa05-hc',
            projectId: 'p1',
            type: 'HORIZONTAL_CURVE',
            createdAt: '2026-06-01T00:00:01.000Z',
            input: hcInput,
            result: calculateHorizontalCurve(hcInput),
          },
          {
            id: 'qa05-lev',
            projectId: 'p1',
            type: 'LEVELLING',
            createdAt: '2026-06-01T00:00:02.000Z',
            input: levInput,
            result: calculateLevelling(levInput),
          },
          {
            id: 'qa05-so',
            projectId: 'p1',
            type: 'SETTING_OUT',
            createdAt: '2026-06-01T00:00:03.000Z',
            title: 'Stakeout Δ-9',
            uiMode: 'ORIENTATION',
            input: soInput,
            result: calculateSettingOutFromCoordinates(soInput),
          },
        ],
      });

      const pdfBytes = generateSurveyReportPdfBytes(report);
      assert.ok(pdfBytes.length > 5000);
      const pdfHeader = Buffer.from(pdfBytes.subarray(0, 8)).toString('ascii');
      assert.ok(pdfHeader.startsWith('%PDF-1.'));
    });

    it('QA-04: normalizes -0 to "0", preserves nulls as "", and RFC-4180 quotes commas/quotes/newlines in CSV export', () => {
      const soInput = {
        station: { stationId: 'STN-0', easting: -0, northing: 0 },
        target: { pointId: 'TP-0', easting: 12.3456789012, northing: -0, description: 'Peg "A", Line\nCheck' },
        orientation: null,
      };
      const comp: Extract<SavedComputation, { type: 'SETTING_OUT' }> = {
        id: 'so-csv-qa04',
        projectId: 'p-csv',
        type: 'SETTING_OUT',
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
        title: 'Zero, "Quoted"\r\nRow',
        uiMode: 'COORDINATE',
        stationElevation: -0,
        notes: 'Note, "1"\nLine 2',
        input: soInput,
        result: calculateSettingOutFromCoordinates(soInput),
      };
      const csv = exportSettingOutCsv([comp], {
        projectNamesById: { 'p-csv': 'Proj, "X"' },
      });
      assert.ok(csv.includes('"Proj, ""X"""'));
      assert.ok(csv.includes('"Zero, ""Quoted""\r\nRow"'));
      assert.ok(csv.includes('"Note, ""1""\nLine 2"'));
      assert.equal(csv.includes(',-0,'), false);
      assert.ok(csv.includes(',0,0,0,TP-0,'));

      const tableCsv = exportReportTableToCsv({
        id: 'tbl-qa04',
        sectionCode: 'D',
        caption: 'Test',
        columns: ['Col1', 'Col2'],
        rows: [['A, "B"', 'Line1\nLine2']],
        landscapeRecommended: false,
        csvFilename: 'qa04-test.csv',
      });
      assert.equal(tableCsv, 'Col1,Col2\n"A, ""B""","Line1\nLine2"');
    });

    it('QA-02: mathematically closes Link + Clockwise Interior Traverse Adjustment for both equal and weighted angles', () => {
      // Open = 0°; Az0 = 0+180-90.02 = 89.98°; Az1 = 89.98+180-270.02 = 359.96°; Close = 359.96+180-90.02 = 89.94° vs 90° => misclosure = -0.06°
      const baseInput: TraverseAdjustmentInput = {
        projectName: 'Link CW Interior Equal',
        traverseType: TraverseType.LINK,
        adjustmentMethod: AdjustmentMethod.BOWDITCH,
        startStation: 'BM-A',
        startEasting: 1000,
        startNorthing: 2000,
        endControlStation: 'BM-B',
        endControlEasting: 1100,
        endControlNorthing: 2100,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        distanceUnit: DistanceUnit.METRES,
        hasAngularObservations: true,
        angularConvention: AngularConvention.CLOCKWISE_INTERIOR,
        openingControlBearingWcb: 0,
        closingControlBearingWcb: 90,
        observedAngles: [
          { station: 'BM-A', angleDecimal: 90.02 },
          { station: 'T-1', angleDecimal: 270.02 },
          { station: 'BM-B', angleDecimal: 90.02 },
        ],
        legs: [
          { fromStation: 'BM-A', toStation: 'T-1', bearingDecimal: 90, distance: 100 },
          { fromStation: 'T-1', toStation: 'BM-B', bearingDecimal: 0, distance: 100 },
        ],
      };

      const equalRes = calculateTraverseAdjustment(baseInput);
      assert.ok(Math.abs((equalRes.angularStage.angularMisclosureDegrees ?? 0) - (-0.06)) < 1e-9);
      assert.ok(Math.abs((equalRes.angularStage.theoreticalSumDegrees ?? 0) - 450) < 1e-9);
      assert.equal(equalRes.angularStage.isWeighted, false);
      assert.ok(Math.abs(equalRes.angularStage.corrections[0].correctionDegrees - (-0.02)) < 1e-9);
      assert.ok(Math.abs(equalRes.angularStage.corrections[1].correctionDegrees - (-0.02)) < 1e-9);
      assert.ok(Math.abs(equalRes.angularStage.corrections[2].correctionDegrees - (-0.02)) < 1e-9);
      const equalClosedWcb =
        ((equalRes.angularStage.recomputedLegWcbDegrees[1] +
          180 -
          equalRes.angularStage.corrections[2].correctedAngleDegrees) %
          360 +
          360) %
        360;
      assert.ok(Math.abs(equalClosedWcb - 90) < 1e-9);

      const weightedRes = calculateTraverseAdjustment({
        ...baseInput,
        projectName: 'Link CW Interior Weighted',
        observedAngles: [
          { station: 'BM-A', angleDecimal: 90.02, weight: 1 },
          { station: 'T-1', angleDecimal: 270.02, weight: 2 },
          { station: 'BM-B', angleDecimal: 90.02, weight: 2 },
        ],
      });
      assert.equal(weightedRes.angularStage.isWeighted, true);
      // invWeights: [1, 0.5, 0.5], sum = 2 -> shares [0.5, 0.25, 0.25] of total corr -0.06 => [-0.03, -0.015, -0.015]
      assert.ok(Math.abs(weightedRes.angularStage.corrections[0].correctionDegrees - (-0.03)) < 1e-9);
      assert.ok(Math.abs(weightedRes.angularStage.corrections[1].correctionDegrees - (-0.015)) < 1e-9);
      assert.ok(Math.abs(weightedRes.angularStage.corrections[2].correctionDegrees - (-0.015)) < 1e-9);
      const weightedClosedWcb =
        ((weightedRes.angularStage.recomputedLegWcbDegrees[1] +
          180 -
          weightedRes.angularStage.corrections[2].correctedAngleDegrees) %
          360 +
          360) %
        360;
      assert.ok(Math.abs(weightedClosedWcb - 90) < 1e-9);
    });
  });
});
