import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AngleFormat,
  AreaConvertUnit,
  BearingSystem,
  CurveChainageReference,
  LevellingMethod,
  LevellingObservationType,
  LevellingUnit,
  SavedComputation,
  SettingOutCoordinateInput,
  SettingOutOrientationMode,
  SettingOutPolarInput,
  TOOL_MODULES,
  calculateHorizontalCurve,
  calculateLevelling,
  calculatePolygonArea,
  calculateSettingOutFromCoordinates,
  calculateSettingOutFromPolar,
  computationDisplayTitle,
} from '../../domain/surveying/index.ts';
import {
  createProject,
  deleteProject,
  deleteSettingOutComputationChecked,
  duplicateSettingOutComputationChecked,
  getSettingOutComputationById,
  loadComputations,
  loadProjects,
  loadSettingOutComputations,
  sanitizeSettingOutRecord,
  saveAreaComputation,
  saveHorizontalCurveComputation,
  saveLevellingComputation,
  saveSettingOutComputationChecked,
  updateSettingOutComputationChecked,
} from '../../data/projectStorage.ts';
import { DEFAULT_PREFERENCES } from '../../data/preferencesStorage.ts';
import { DashboardScreen } from './DashboardScreen.tsx';
import { ProjectsScreen } from './ProjectsScreen.tsx';
import { SettingOutScreen } from './SettingOutScreen.tsx';
import {
  createDraftFromSettingOutRecord,
  evaluateSettingOutDraft,
  filterAndSortSettingOutRecords,
  getSettingOutDraftFingerprint,
} from './settingOutState.ts';

function installLocalStorageShim(options?: { throwOnSet?: boolean }): Map<string, string> {
  const backing = new Map<string, string>();
  const storageShim = {
    getItem(key: string): string | null {
      return backing.has(key) ? backing.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      if (options?.throwOnSet) {
        throw new Error('QuotaExceededError: Storage quota exceeded');
      }
      backing.set(key, String(value));
    },
    removeItem(key: string): void {
      backing.delete(key);
    },
    clear(): void {
      backing.clear();
    },
  };
  (globalThis as unknown as { window: { localStorage: typeof storageShim } }).window = {
    localStorage: storageShim,
  };
  return backing;
}

describe('Module 13 Phase 3 — Setting-Out Persistence & Computation Management', () => {
  let backingStore: Map<string, string>;

  beforeEach(() => {
    backingStore = installLocalStorageShim();
  });

  it('1. Saves Coordinate, Polar (Decimal & DMS), and Orientation stakeout computations to projects', () => {
    const projects = createProject('Pier Construction Grid', 'Zone A');
    const customProj = projects[0];

    const coordInput: SettingOutCoordinateInput = {
      station: {
        stationId: 'STN-A',
        easting: 500000.123456,
        northing: 4500000.987654,
        description: 'Concrete Pillar A',
      },
      target: {
        pointId: 'TP-01',
        easting: 500045.555555,
        northing: 4500078.444444,
        description: 'Pile Centerline',
      },
      orientation: {
        mode: SettingOutOrientationMode.NONE,
      },
    };
    const resCoord = saveSettingOutComputationChecked({
      projectId: customProj.id,
      uiMode: 'COORDINATE',
      input: coordInput,
      title: 'Pier TP-01 Stakeout',
      stationElevation: 142.375,
      notes: 'Prism height 1.500 m',
    });
    assert.equal(resCoord.ok, true);
    assert.ok(resCoord.record);
    assert.equal(resCoord.record.uiMode, 'COORDINATE');
    assert.equal(resCoord.record.stationElevation, 142.375);
    assert.equal(resCoord.record.notes, 'Prism height 1.500 m');

    const polarDmsInput: SettingOutPolarInput = {
      station: {
        stationId: 'STN-B',
        easting: 1000,
        northing: 2000,
      },
      targetPointId: 'STK-DMS',
      angleFormat: AngleFormat.DMS,
      bearingSystem: BearingSystem.WCB,
      bearingDms: { degrees: 45, minutes: 30, seconds: 15.25 },
      horizontalDistance: 85.25,
      orientation: {
        mode: SettingOutOrientationMode.KNOWN_BEARING,
        angleFormat: AngleFormat.DECIMAL,
        bearingSystem: BearingSystem.WCB,
        bearingDecimal: 15.125,
      },
    };
    const resPolar = saveSettingOutComputationChecked({
      projectId: customProj.id,
      uiMode: 'POLAR',
      input: polarDmsInput,
      title: 'Polar DMS Boundary Stake',
      stationElevation: null,
      notes: null,
    });
    assert.equal(resPolar.ok, true);
    assert.ok(resPolar.record);
    assert.equal(resPolar.record.uiMode, 'POLAR');
    assert.equal(resPolar.record.stationElevation, null);
    assert.equal(resPolar.record.notes, null);

    const orientInput: SettingOutCoordinateInput = {
      station: { stationId: 'STN-C', easting: 2000, northing: 3000 },
      target: { pointId: 'TP-205', easting: 2086.6025, northing: 3050 },
      orientation: {
        mode: SettingOutOrientationMode.BACKSIGHT_POINT,
        backsightPointId: 'BS-10',
        backsightEasting: 2000,
        backsightNorthing: 3120,
        backsightDescription: 'Control Monument BS-10',
      },
    };
    const resOrient = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'ORIENTATION',
      input: orientInput,
      title: 'Orientation Check STN-C',
    });
    assert.equal(resOrient.ok, true);
    assert.equal(loadSettingOutComputations(customProj.id).length, 2);
    assert.equal(loadSettingOutComputations('default-field-survey').length, 1);
    assert.equal(loadSettingOutComputations().length, 3);
  });

  it('2. Recalculates authoritative Double-precision results on load even if stored JSON result is tampered', () => {
    const coordInput: SettingOutCoordinateInput = {
      station: { stationId: 'STN-1', easting: 1000, northing: 2000 },
      target: { pointId: 'TP-1', easting: 1030, northing: 2040 },
      orientation: {
        mode: SettingOutOrientationMode.KNOWN_BEARING,
        angleFormat: AngleFormat.DMS,
        bearingSystem: BearingSystem.WCB,
        bearingDms: { degrees: 10, minutes: 0, seconds: 0 },
      },
    };
    const expected = calculateSettingOutFromCoordinates(coordInput);
    const saveRes = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: coordInput,
      title: 'Integrity Test 3-4-5',
    });
    assert.ok(saveRes.record);

    const rawList = JSON.parse(backingStore.get('coordova.computations.v1') || '[]') as Record<string, unknown>[];
    assert.equal(rawList.length, 1);
    rawList[0].result = {
      ...(rawList[0].result as Record<string, unknown>),
      horizontalDistance: 9999.9999,
      deltaE: -1234,
    };
    backingStore.set('coordova.computations.v1', JSON.stringify(rawList));

    const reloaded = getSettingOutComputationById(saveRes.record.id);
    assert.ok(reloaded);
    assert.ok(Math.abs(reloaded.result.horizontalDistance - expected.horizontalDistance) < 1e-12);
    assert.ok(Math.abs(reloaded.result.horizontalDistance - 50.0) < 1e-12);
    assert.equal(reloaded.result.deltaE, 30);
    assert.equal(reloaded.result.deltaN, 40);
    assert.ok(reloaded.result.turn);
    assert.ok(Math.abs(reloaded.result.turn.clockwiseTurnDegrees - expected.turn!.clockwiseTurnDegrees) < 1e-12);
  });

  it('3. Strictly preserves genuine 0 coordinates, 0 elevation, 0 bearing, and 0 distance vs omitted nulls', () => {
    const zeroPolar: SettingOutPolarInput = {
      station: { stationId: 'ORIGIN', easting: 0, northing: 0 },
      targetPointId: 'NORTH-ZERO',
      angleFormat: AngleFormat.DECIMAL,
      bearingSystem: BearingSystem.WCB,
      bearingDecimal: 0,
      horizontalDistance: 0,
      orientation: {
        mode: SettingOutOrientationMode.KNOWN_BEARING,
        angleFormat: AngleFormat.DECIMAL,
        bearingSystem: BearingSystem.WCB,
        bearingDecimal: 0,
      },
    };
    const savedZero = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'POLAR',
      input: zeroPolar,
      title: 'Zero Datum Case',
      stationElevation: 0,
    });
    assert.equal(savedZero.ok, true);
    assert.ok(savedZero.record);
    assert.equal(savedZero.record.stationElevation, 0);

    const draft = createDraftFromSettingOutRecord(savedZero.record);
    assert.equal(draft.stationEasting, '0');
    assert.equal(draft.stationNorthing, '0');
    assert.equal(draft.stationElevation, '0');
    assert.equal(draft.polarDistance, '0');
    assert.equal(draft.polarBearingDecimal, '0');
    assert.equal(draft.orientationBearingDecimal, '0');
    assert.equal(draft.targetEasting, '');
    assert.equal(draft.backsightEasting, '');

    const evaluated = evaluateSettingOutDraft(draft, { strictRequired: true });
    assert.equal(evaluated.errorMessage, null);
    assert.equal(evaluated.stationElevationMetres, 0);
    assert.ok(evaluated.result);
    assert.equal(evaluated.result.isCoincidentZeroDistance, true);

    // Compare against genuinely omitted stationElevation (null -> '')
    const nullElevSaved = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'POLAR',
      input: zeroPolar,
      title: 'Omitted Elev Case',
      stationElevation: null,
    });
    assert.ok(nullElevSaved.record);
    assert.equal(nullElevSaved.record.stationElevation, null);
    const nullDraft = createDraftFromSettingOutRecord(nullElevSaved.record);
    assert.equal(nullDraft.stationElevation, '');
  });

  it('4. Hydrates saved drafts cleanly without cross-mode field leakage', () => {
    const coordRec = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'ORIENTATION',
      input: {
        station: { stationId: 'S1', easting: 500, northing: 600 },
        target: { pointId: 'T1', easting: 550, northing: 650 },
        orientation: {
          mode: SettingOutOrientationMode.BACKSIGHT_POINT,
          backsightPointId: 'BS-9',
          backsightEasting: 500,
          backsightNorthing: 700,
        },
      },
      title: 'Orient Backsight',
    }).record!;

    const coordDraft = createDraftFromSettingOutRecord(coordRec);
    assert.equal(coordDraft.uiMode, 'ORIENTATION');
    assert.equal(coordDraft.targetEasting, '550');
    assert.equal(coordDraft.backsightPointId, 'BS-9');
    assert.equal(coordDraft.polarDistance, '');
    assert.equal(coordDraft.polarBearingDecimal, '');
    assert.equal(coordDraft.orientationBearingDecimal, '');
  });

  it('5. Update preserves ID and createdAt while advancing updatedAt and rejecting missing target', () => {
    const initial = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: {
        station: { stationId: 'S1', easting: 100, northing: 200 },
        target: { pointId: 'T1', easting: 120, northing: 230 },
        orientation: { mode: SettingOutOrientationMode.NONE },
      },
      title: 'Original Anchor',
    }).record!;

    const updated = updateSettingOutComputationChecked(initial.id, {
      projectId: 'default-field-survey',
      uiMode: 'POLAR',
      input: {
        station: { stationId: 'S1', easting: 100, northing: 200 },
        targetPointId: 'T1-REV',
        angleFormat: AngleFormat.DECIMAL,
        bearingSystem: BearingSystem.WCB,
        bearingDecimal: 35.5,
        horizontalDistance: 40,
        orientation: { mode: SettingOutOrientationMode.NONE },
      },
      title: 'Updated Anchor Rev 2',
      stationElevation: 12.5,
      notes: 'Shifted 40 m NE',
    });

    assert.equal(updated.ok, true);
    assert.ok(updated.record);
    assert.equal(updated.record.id, initial.id);
    assert.equal(updated.record.createdAt, initial.createdAt);
    assert.ok(updated.record.updatedAt);
    assert.ok(Date.parse(updated.record.updatedAt) > Date.parse(initial.createdAt));
    assert.equal(updated.record.title, 'Updated Anchor Rev 2');
    assert.equal(updated.record.uiMode, 'POLAR');
    assert.equal(updated.record.notes, 'Shifted 40 m NE');
    assert.equal(loadSettingOutComputations().length, 1);

    const missingUpdate = updateSettingOutComputationChecked('non-existent-id', {
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: {
        station: { stationId: 'S1', easting: 100, northing: 200 },
        target: { pointId: 'T1', easting: 120, northing: 230 },
        orientation: { mode: SettingOutOrientationMode.NONE },
      },
      title: 'Missing',
    });
    assert.equal(missingUpdate.ok, false);
    assert.ok(missingUpdate.error);
  });

  it('6. Duplicate & Save as New produce distinct unique IDs and leave source untouched', () => {
    const src = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: {
        station: { stationId: 'STN-1', easting: 100, northing: 100 },
        target: { pointId: 'PT-A', easting: 150, northing: 150 },
        orientation: { mode: SettingOutOrientationMode.NONE },
      },
      title: 'Footing F-01',
      notes: 'Original footing note',
    }).record!;

    const dup1 = duplicateSettingOutComputationChecked(src.id);
    const dup2 = duplicateSettingOutComputationChecked(src.id);

    assert.equal(dup1.ok, true);
    assert.equal(dup2.ok, true);
    assert.ok(dup1.record && dup2.record);
    assert.notEqual(dup1.record.id, src.id);
    assert.notEqual(dup2.record.id, src.id);
    assert.notEqual(dup1.record.id, dup2.record.id);
    assert.equal(dup1.record.title, 'Copy of Footing F-01');
    assert.equal(dup1.record.notes, 'Original footing note');

    const reloadedSrc = getSettingOutComputationById(src.id);
    assert.ok(reloadedSrc);
    assert.equal(reloadedSrc.title, 'Footing F-01');
  });

  it('7. Delete removes only target record and rejects missing deletion gracefully', () => {
    const first = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: {
        station: { stationId: 'S1', easting: 0, northing: 0 },
        target: { pointId: 'T1', easting: 10, northing: 10 },
        orientation: null,
      },
      title: 'Delete Target',
    }).record!;
    const second = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: {
        station: { stationId: 'S2', easting: 0, northing: 0 },
        target: { pointId: 'T2', easting: 20, northing: 20 },
        orientation: null,
      },
      title: 'Keep Target',
    }).record!;

    const delOk = deleteSettingOutComputationChecked(first.id);
    assert.equal(delOk.ok, true);
    assert.equal(getSettingOutComputationById(first.id), null);
    assert.ok(getSettingOutComputationById(second.id));

    const delMissing = deleteSettingOutComputationChecked('missing-id');
    assert.equal(delMissing.ok, false);
    assert.ok(delMissing.error);
  });

  it('8. Supports project filtering, search across IDs/notes, mode filtering, and sorting', () => {
    const projList = createProject('Highway Interchange', 'M4');
    const projB = projList[0];

    const r1 = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: {
        station: { stationId: 'STN-ALPHA', easting: 100, northing: 100 },
        target: { pointId: 'ABUT-1', easting: 140, northing: 160 },
        orientation: null,
      },
      title: 'Zulu Coordinate Pier',
      notes: 'North abutment bearing pad',
    }).record!;

    const r2 = saveSettingOutComputationChecked({
      projectId: projB.id,
      uiMode: 'POLAR',
      input: {
        station: { stationId: 'STN-BETA', easting: 500, northing: 500 },
        targetPointId: 'CURB-9',
        angleFormat: AngleFormat.DECIMAL,
        bearingSystem: BearingSystem.WCB,
        bearingDecimal: 120,
        horizontalDistance: 25,
        orientation: null,
      },
      title: 'Alpha Polar Curb',
      notes: 'Check prism constant',
    }).record!;

    const r3 = saveSettingOutComputationChecked({
      projectId: projB.id,
      uiMode: 'ORIENTATION',
      input: {
        station: { stationId: 'STN-GAMMA', easting: 800, northing: 800 },
        target: { pointId: 'PIER-C', easting: 850, northing: 850 },
        orientation: {
          mode: SettingOutOrientationMode.BACKSIGHT_POINT,
          backsightPointId: 'BS-MONUMENT',
          backsightEasting: 800,
          backsightNorthing: 900,
        },
      },
      title: 'Bravo Orientation Setup',
    }).record!;

    const all = [r1, r2, r3];
    assert.equal(filterAndSortSettingOutRecords(all, { projectId: projB.id }).length, 2);
    assert.equal(filterAndSortSettingOutRecords(all, { modeFilter: 'POLAR' })[0].id, r2.id);
    assert.equal(filterAndSortSettingOutRecords(all, { query: 'bs-monument' })[0].id, r3.id);
    assert.equal(filterAndSortSettingOutRecords(all, { query: 'abutment bearing' })[0].id, r1.id);

    const alphaSorted = filterAndSortSettingOutRecords(all, { sortBy: 'NAME_ASC' });
    assert.deepEqual(
      alphaSorted.map((x) => x.title),
      ['Alpha Polar Curb', 'Bravo Orientation Setup', 'Zulu Coordinate Pier']
    );

    const draft = createDraftFromSettingOutRecord(r2);
    const cleanFp = getSettingOutDraftFingerprint(draft);
    const dirtyFp = getSettingOutDraftFingerprint({ ...draft, notes: 'Modified note' });
    assert.notEqual(cleanFp, dirtyFp);
  });

  it('9. Handles corrupt JSON, invalid/NaN payloads, legacy missing schemaVersion, and storage write errors safely', () => {
    backingStore.set('coordova.computations.v1', '{not valid json');
    assert.deepEqual(loadComputations(), []);

    // Invalid NaN / missing required fields rejected by sanitizer
    assert.equal(sanitizeSettingOutRecord(null), null);
    assert.equal(sanitizeSettingOutRecord({ id: 'x', type: 'SETTING_OUT', input: {} }), null);
    assert.equal(
      sanitizeSettingOutRecord({
        id: 'x',
        type: 'SETTING_OUT',
        uiMode: 'POLAR',
        input: {
          station: { stationId: 'S', easting: 'NaN', northing: 10 },
          angleFormat: AngleFormat.DECIMAL,
          bearingDecimal: 10,
          horizontalDistance: 50,
        },
      }),
      null
    );

    // Legacy v0 / missing schemaVersion payload upgrades and recalculates cleanly
    const legacyRec = sanitizeSettingOutRecord({
      id: 'legacy-so-1',
      projectId: 'default-field-survey',
      type: 'SETTING_OUT',
      title: 'Legacy Coord Shot',
      createdAt: '2026-01-10T09:00:00.000Z',
      input: {
        station: { stationId: 'S0', easting: 1000, northing: 2000 },
        target: { pointId: 'T0', easting: 1000, northing: 2050 },
        orientation: null,
      },
    });
    assert.ok(legacyRec);
    assert.equal(legacyRec.schemaVersion, 1);
    assert.equal(legacyRec.uiMode, 'COORDINATE');
    assert.equal(legacyRec.result.horizontalDistance, 50);

    // Storage write failure returns { ok: false, error } without crashing
    installLocalStorageShim({ throwOnSet: true });
    const failedWrite = saveSettingOutComputationChecked({
      projectId: 'default-field-survey',
      uiMode: 'COORDINATE',
      input: {
        station: { stationId: 'S1', easting: 10, northing: 20 },
        target: { pointId: 'T1', easting: 30, northing: 40 },
        orientation: null,
      },
      title: 'Quota Overflow Test',
    });
    assert.equal(failedWrite.ok, false);
    assert.ok(failedWrite.error && failedWrite.error.includes('QuotaExceededError'));
  });

  it('10. Integrates SettingOutScreen, ProjectsScreen, and DashboardScreen while activating Module 13 and preserving Modules 1-12', () => {
    const projects = createProject('Bridge Foundations', 'Span 2');
    const bridgeProj = projects[0];
    const polarInput: SettingOutPolarInput = {
      station: { stationId: 'STN-7', easting: 1000, northing: 2000 },
      targetPointId: 'PILE-7A',
      angleFormat: AngleFormat.DECIMAL,
      bearingSystem: BearingSystem.WCB,
      bearingDecimal: 60,
      horizontalDistance: 100,
      orientation: null,
    };
    const savedSo = saveSettingOutComputationChecked({
      projectId: bridgeProj.id,
      uiMode: 'POLAR',
      input: polarInput,
      title: 'Bridge Pile 7A Polar',
    }).record!;

    // Also store Modules 10, 11, 12 computations to confirm coexistence
    saveAreaComputation(
      'default-field-survey',
      {
        parcelName: 'Parcel 10',
        displayUnit: AreaConvertUnit.SQ_METRES,
        vertices: [
          { pointId: 'A', easting: 0, northing: 0 },
          { pointId: 'B', easting: 10, northing: 0 },
          { pointId: 'C', easting: 10, northing: 10 },
        ],
      },
      calculatePolygonArea({
        parcelName: 'Parcel 10',
        displayUnit: AreaConvertUnit.SQ_METRES,
        vertices: [
          { pointId: 'A', easting: 0, northing: 0 },
          { pointId: 'B', easting: 10, northing: 0 },
          { pointId: 'C', easting: 10, northing: 10 },
        ],
      })
    );
    saveHorizontalCurveComputation(
      'default-field-survey',
      {
        curveName: 'Curve 11',
        radius: 200,
        angleFormat: AngleFormat.DECIMAL,
        intersectionAngleDecimal: 25,
        chainageReference: CurveChainageReference.PI,
        referenceChainage: 500,
      },
      calculateHorizontalCurve({
        curveName: 'Curve 11',
        radius: 200,
        angleFormat: AngleFormat.DECIMAL,
        intersectionAngleDecimal: 25,
        chainageReference: CurveChainageReference.PI,
        referenceChainage: 500,
      }),
      'Curve 11'
    );
    saveLevellingComputation(
      'default-field-survey',
      {
        runName: 'Bench Run 12',
        method: LevellingMethod.HI,
        unit: LevellingUnit.METRES,
        benchmarkId: 'BM-1',
        startingRl: 50,
        observations: [
          { pointId: 'BM-1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
          { pointId: 'BM-2', observationType: LevellingObservationType.FS, staffReading: 1.1 },
        ],
      },
      calculateLevelling({
        runName: 'Bench Run 12',
        method: LevellingMethod.HI,
        unit: LevellingUnit.METRES,
        benchmarkId: 'BM-1',
        startingRl: 50,
        observations: [
          { pointId: 'BM-1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
          { pointId: 'BM-2', observationType: LevellingObservationType.FS, staffReading: 1.1 },
        ],
      }),
      'Bench Run 12'
    );

    const allComps = loadComputations();
    const allProjects = loadProjects();
    assert.equal(computationDisplayTitle(savedSo), 'Bridge Pile 7A Polar');

    // SettingOutScreen SSR
    const screenHtml = renderToStaticMarkup(
      React.createElement(SettingOutScreen, {
        preferences: DEFAULT_PREFERENCES,
        projects: allProjects,
        activeProjectId: bridgeProj.id,
        savedComputations: allComps,
        initialLoad: { token: 1, record: savedSo },
        onSaveSettingOut: () => ({ ok: true, computations: allComps, record: savedSo }),
        onUpdateSettingOut: () => ({ ok: true, computations: allComps, record: savedSo }),
        onDuplicateSettingOut: () => ({ ok: true, computations: allComps, record: savedSo }),
        onDeleteSavedSettingOut: () => ({ ok: true }),
      })
    );
    assert.ok(screenHtml.includes('Project Persistence &amp; Computation Management'));
    assert.ok(screenHtml.includes('Saved Setting-Out Computations'));
    assert.ok(screenHtml.includes('Bridge Pile 7A Polar'));

    // ProjectsScreen SSR
    const projectsHtml = renderToStaticMarkup(
      React.createElement(ProjectsScreen, {
        projects: allProjects,
        activeProjectId: bridgeProj.id,
        computations: allComps,
        reports: [],
        preferences: DEFAULT_PREFERENCES,
        onSelectProject: () => {},
        onCreateProject: () => {},
        onUpdateProject: () => {},
        onDeleteProject: () => {},
        onDeleteComputation: () => {},
        onLoadComputation: () => {},
        onOpenReports: () => {},
      })
    );
    assert.ok(projectsHtml.includes('Setting-Out'));
    assert.ok(projectsHtml.includes('Bridge Pile 7A Polar'));

    // DashboardScreen SSR
    const dashHtml = renderToStaticMarkup(
      React.createElement(DashboardScreen, {
        activeProject: bridgeProj,
        projects: allProjects,
        computations: allComps,
        reports: [],
        preferences: DEFAULT_PREFERENCES,
        onNavigate: () => {},
        onOpenQuickCalc: () => {},
        onCreateNewProjectShortcut: () => {},
        onSelectProject: () => {},
        onLoadComputation: () => {},
        onOpenReport: () => {},
      })
    );
    assert.ok(dashHtml.includes('Bridge Pile 7A Polar'));
    assert.ok(dashHtml.includes('Setting-Out'));

    // Module 13 is READY in catalog, while deleting bridgeProj leaves Modules 10-12 intact
    const mod13 = TOOL_MODULES.find((m) => m.moduleNumber === 13);
    assert.ok(mod13);
    assert.equal(mod13.status, 'READY');
    assert.equal(mod13.route, 'setting-out');

    const afterDelete = deleteProject(bridgeProj.id);
    assert.equal(afterDelete.computations.some((c) => c.type === 'SETTING_OUT'), false);
    assert.equal(afterDelete.computations.length, 3);
  });
});
