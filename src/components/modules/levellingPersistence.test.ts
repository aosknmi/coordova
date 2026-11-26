import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AngleFormat,
  AreaConvertUnit,
  CurveChainageReference,
  LevellingAdjustmentMethod,
  LevellingClosureStatus,
  LevellingInput,
  LevellingMethod,
  LevellingObservationType,
  LevellingUnit,
  SavedComputation,
  adjustLevelling,
  calculateHorizontalCurve,
  calculateLevelling,
  calculatePolygonArea,
  computationDisplayTitle,
} from '../../domain/surveying/index.ts';
import {
  createProject,
  deleteLevellingComputation,
  deleteProject,
  getLevellingComputationById,
  loadComputations,
  loadLevellingComputations,
  loadProjects,
  sanitizeLevellingRecord,
  saveAreaComputation,
  saveHorizontalCurveComputation,
  saveLevellingComputation,
  updateLevellingComputation,
} from '../../data/projectStorage.ts';
import { DEFAULT_PREFERENCES } from '../../data/preferencesStorage.ts';
import { DashboardScreen } from './DashboardScreen.tsx';
import { LevellingScreen } from './LevellingScreen.tsx';
import { ProjectsScreen } from './ProjectsScreen.tsx';
import {
  createDraftFromLevellingInput,
  evaluateLevellingDraft,
  getLevellingDraftFingerprint,
} from './levellingState.ts';

function installLocalStorageShim(): Map<string, string> {
  const backing = new Map<string, string>();
  const storageShim = {
    getItem(key: string): string | null {
      return backing.has(key) ? backing.get(key)! : null;
    },
    setItem(key: string, value: string): void {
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

describe('Module 12 Phase 3 — Levelling Project Persistence & Computation Management', () => {
  let backingStore: Map<string, string>;

  beforeEach(() => {
    backingStore = installLocalStorageShim();
  });

  it('1. Saves HI & Rise-and-Fall (open and closed, unadjusted and adjusted) runs to projects', () => {
    const projectsAfterCreate = createProject('Corridor Bench Loop', 'Highway Sector 4');
    const customProject = projectsAfterCreate[0];

    const hiClosedInput: LevellingInput = {
      runName: 'Closed Loop HI',
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM-A',
      benchmarkDescription: 'Main Brass Pin',
      startingRl: 100.0,
      knownClosingRl: 100.5,
      closingBenchmarkId: 'BM-B',
      arithmeticTolerance: 1e-6,
      allowableMisclosureSpec: {
        mode: 'K_SQRT_DIST',
        coefficientK: 0.024,
        distanceInKilometres: null,
      },
      adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
      observations: [
        { pointId: 'BM-A', observationType: LevellingObservationType.BS, staffReading: 1.52, chainage: 0, sightDistance: 40 },
        { pointId: 'TP1', observationType: LevellingObservationType.FS, staffReading: 1.11, chainage: 200, sightDistance: 40 },
        { pointId: 'TP1', observationType: LevellingObservationType.BS, staffReading: 1.635, chainage: 200, sightDistance: 45 },
        { pointId: 'BM-B', observationType: LevellingObservationType.FS, staffReading: 1.53, chainage: 500, sightDistance: 45 },
      ],
    };
    const hiBase = calculateLevelling({ ...hiClosedInput, adjustmentMethod: null });
    const hiAdj = adjustLevelling(hiBase, LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE, 1e-6);
    const hiResult = { ...hiBase, adjustment: hiAdj };

    saveLevellingComputation(customProject.id, hiClosedInput, hiResult, 'Closed Loop HI', 1e-6);

    const rfOpenInput: LevellingInput = {
      runName: 'Open Run R&F',
      method: LevellingMethod.RISE_AND_FALL,
      unit: LevellingUnit.FEET,
      benchmarkId: 'TBM-1',
      startingRl: 250.25,
      knownClosingRl: null,
      observations: [
        { pointId: 'TBM-1', observationType: LevellingObservationType.BS, staffReading: 4.12 },
        { pointId: 'PEG-1', observationType: LevellingObservationType.IS, staffReading: 3.85 },
        { pointId: 'PEG-2', observationType: LevellingObservationType.FS, staffReading: 5.01 },
      ],
    };
    const rfResult = calculateLevelling(rfOpenInput);
    saveLevellingComputation('default-field-survey', rfOpenInput, rfResult, 'Open Run R&F');

    const loadedCustom = loadLevellingComputations(customProject.id);
    const loadedDefault = loadLevellingComputations('default-field-survey');
    assert.equal(loadedCustom.length, 1);
    assert.equal(loadedDefault.length, 1);
    assert.equal(loadedCustom[0].title, 'Closed Loop HI');
    assert.equal(loadedCustom[0].result.adjustment?.method, LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE);
    assert.equal(loadedDefault[0].result.method, LevellingMethod.RISE_AND_FALL);
    assert.equal(loadedDefault[0].result.unit, LevellingUnit.FEET);
    assert.equal(loadedDefault[0].result.closure.closureStatus, LevellingClosureStatus.OPEN_RUN);
    assert.equal(computationDisplayTitle(loadedCustom[0]), 'Closed Loop HI');
  });

  it('2 & 3. Reloads from localStorage with full Double precision and recalculates identically', () => {
    const exactInput: LevellingInput = {
      runName: 'IEEE-754 Precision Run',
      method: LevellingMethod.RISE_AND_FALL,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM-101',
      benchmarkDescription: 'Granite Monument',
      startingRl: 123.4567891234,
      knownClosingRl: 124.0837891234,
      closingBenchmarkId: 'BM-102',
      totalLevellingLength: 412.987654321,
      arithmeticTolerance: 0.0000025,
      allowableMisclosureSpec: {
        mode: 'FIXED',
        maxAllowedError: 0.0123456789,
        description: 'Order 1 Fixed Limit',
      },
      adjustmentMethod: LevellingAdjustmentMethod.EQUAL_STATION,
      observations: [
        {
          pointId: 'BM-101',
          observationType: LevellingObservationType.BS,
          staffReading: 1.5432198765,
          chainage: 0,
          sightDistance: 32.123456789,
          description: 'Start Shot',
        },
        {
          pointId: 'TP-1',
          observationType: LevellingObservationType.FS,
          staffReading: 1.0987654321,
          chainage: 185.654321987,
          sightDistance: 35.5,
          description: 'Turn Plate',
        },
        {
          pointId: 'TP-1',
          observationType: LevellingObservationType.BS,
          staffReading: 1.8765432109,
          chainage: 185.654321987,
          sightDistance: 41.25,
          description: 'Turn Plate BS',
        },
        {
          pointId: 'BM-102',
          observationType: LevellingObservationType.FS,
          staffReading: 1.6939976553,
          chainage: 412.987654321,
          sightDistance: 44.87654321,
          description: 'Closing BM',
        },
      ],
    };

    const baseRes = calculateLevelling({ ...exactInput, adjustmentMethod: null });
    const adj = adjustLevelling(baseRes, LevellingAdjustmentMethod.EQUAL_STATION, 0.000005);
    const fullRes = { ...baseRes, adjustment: adj };

    const comps = saveLevellingComputation(
      'default-field-survey',
      exactInput,
      fullRes,
      'IEEE-754 Precision Run',
      0.000005
    );
    const savedId = comps[0].id;

    // Simulated restart: fresh reads from localStorage
    const reloaded = getLevellingComputationById(savedId);
    assert.ok(reloaded);
    assert.equal(reloaded.input.startingRl, 123.4567891234);
    assert.equal(reloaded.input.knownClosingRl, 124.0837891234);
    assert.equal(reloaded.input.totalLevellingLength, 412.987654321);
    assert.equal(reloaded.input.arithmeticTolerance, 0.0000025);
    assert.equal(reloaded.adjustmentTolerance, 0.000005);
    assert.equal(reloaded.input.observations![0].staffReading, 1.5432198765);
    assert.equal(reloaded.input.observations![0].sightDistance, 32.123456789);
    assert.equal(reloaded.input.observations![1].chainage, 185.654321987);

    const draft = createDraftFromLevellingInput(
      reloaded.input,
      reloaded.title,
      reloaded.adjustmentTolerance
    );
    assert.equal(draft.startingRl, '123.4567891234');
    assert.equal(draft.rows[0].staffReading, '1.5432198765');
    assert.equal(draft.adjustmentTolerance, '0.000005');

    const evaluated = evaluateLevellingDraft(draft, { strictRequired: true });
    assert.equal(evaluated.errorMessage, null);
    assert.ok(evaluated.result);
    assert.ok(Math.abs(evaluated.result.finalRl - fullRes.finalRl) < 1e-12);
    assert.ok(
      Math.abs(
        (evaluated.result.adjustment?.adjustedClosingRl ?? 0) -
          (fullRes.adjustment?.adjustedClosingRl ?? 0)
      ) < 1e-12
    );
  });

  it('4 & 5. Update preserves createdAt & advances updatedAt, while Save as New creates distinct record', async () => {
    const baseInput: LevellingInput = {
      runName: 'Original Run',
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM1',
      startingRl: 100,
      knownClosingRl: 100.4,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.5 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.1 },
      ],
    };
    const res1 = calculateLevelling(baseInput);
    const list1 = saveLevellingComputation('default-field-survey', baseInput, res1, 'Original Run');
    const original = list1[0];
    assert.equal(original.type, 'LEVELLING');

    // Save as New creates a second independent record without touching the original
    const copyInput: LevellingInput = { ...baseInput, runName: 'Copied Run', startingRl: 110 };
    const list2 = saveLevellingComputation(
      'default-field-survey',
      copyInput,
      calculateLevelling(copyInput),
      'Copied Run'
    );
    assert.equal(list2.length, 2);
    assert.notEqual(list2[0].id, original.id);
    assert.equal(getLevellingComputationById(original.id)?.input.startingRl, 100);

    await new Promise((r) => setTimeout(r, 5));

    // Explicit update mutates original only, preserves createdAt, advances updatedAt
    const proj2 = createProject('Secondary Project', 'Site 2')[0];
    const revisedInput: LevellingInput = {
      ...baseInput,
      runName: 'Original Run Revised',
      method: LevellingMethod.RISE_AND_FALL,
      startingRl: 105,
    };
    const list3 = updateLevellingComputation(
      original.id,
      proj2.id,
      revisedInput,
      calculateLevelling(revisedInput),
      'Original Run Revised'
    );
    assert.equal(list3.length, 2);
    const refreshed = list3.find((c) => c.id === original.id);
    assert.ok(refreshed && refreshed.type === 'LEVELLING');
    assert.equal(refreshed.projectId, proj2.id);
    assert.equal(refreshed.createdAt, original.createdAt);
    assert.notEqual(refreshed.updatedAt, original.createdAt);
    assert.equal(refreshed.title, 'Original Run Revised');
    assert.equal(refreshed.result.method, LevellingMethod.RISE_AND_FALL);
    assert.equal(refreshed.input.startingRl, 105);
  });

  it('6 & 7. Multiple levelling runs in one project load & delete independently', () => {
    const project = loadProjects()[0];
    const makeInput = (name: string, bs: number, fs: number): LevellingInput => ({
      runName: name,
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM1',
      startingRl: 50,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: bs },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: fs },
      ],
    });

    const i1 = makeInput('Run Alpha', 1.4, 1.1);
    const i2 = makeInput('Run Beta', 1.6, 1.2);
    const i3 = makeInput('Run Gamma', 1.8, 1.3);
    saveLevellingComputation(project.id, i1, calculateLevelling(i1), 'Run Alpha');
    saveLevellingComputation(project.id, i2, calculateLevelling(i2), 'Run Beta');
    const all = saveLevellingComputation(project.id, i3, calculateLevelling(i3), 'Run Gamma');
    assert.equal(all.length, 3);

    const beta = loadLevellingComputations(project.id).find((c) => c.title === 'Run Beta');
    assert.ok(beta);

    const remaining = deleteLevellingComputation(beta.id);
    assert.equal(remaining.length, 2);
    assert.equal(getLevellingComputationById(beta.id), null);
    assert.equal(loadLevellingComputations(project.id).length, 2);
    assert.equal(loadProjects().length, 1);
  });

  it('8. Malformed LEVELLING records are discarded without corrupting valid or setup-based records', () => {
    const setupBasedRaw = {
      id: 'lvl-setup-legacy',
      projectId: 'default-field-survey',
      type: 'LEVELLING',
      createdAt: '2026-02-01T08:00:00.000Z',
      input: {
        runName: 'Setup-Based Recovery',
        method: 'HI',
        unit: 'METRES',
        benchmarkId: 'BM1',
        startingRl: 100,
        setups: [
          {
            setupId: 'S1',
            backSight: { pointId: 'BM1', observationType: 'BS', staffReading: 1.5 },
            intermediateSights: [],
            foreSight: { pointId: 'BM2', observationType: 'FS', staffReading: 1.2 },
          },
        ],
      },
    };
    const hydratedSetup = sanitizeLevellingRecord(setupBasedRaw);
    assert.ok(hydratedSetup);
    assert.equal(hydratedSetup.title, 'Setup-Based Recovery');
    assert.equal(hydratedSetup.result.finalRl, 100.3);

    assert.equal(sanitizeLevellingRecord(null), null);
    assert.equal(
      sanitizeLevellingRecord({
        id: 'bad-lvl-1',
        projectId: 'default-field-survey',
        type: 'LEVELLING',
        input: {
          benchmarkId: 'BM1',
          method: 'HI',
          startingRl: 100,
          observations: [{ pointId: 'BM1', observationType: 'BS', staffReading: -1.5 }],
        },
      }),
      null
    );

    const validAreaInput = {
      parcelName: 'Keep Area',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'A', easting: 0, northing: 0 },
        { pointId: 'B', easting: 20, northing: 0 },
        { pointId: 'C', easting: 20, northing: 20 },
      ],
    };
    const validArea: SavedComputation = {
      id: 'area-valid-1',
      projectId: 'default-field-survey',
      type: 'AREA',
      createdAt: '2026-02-01T09:00:00.000Z',
      input: validAreaInput,
      result: calculatePolygonArea(validAreaInput),
    };

    backingStore.set(
      'coordova.computations.v1',
      JSON.stringify([
        setupBasedRaw,
        { id: 'corrupt-lvl', type: 'LEVELLING', input: { benchmarkId: '', startingRl: 'NaN' } },
        validArea,
        'garbage-entry',
      ])
    );

    const loaded = loadComputations();
    assert.equal(loaded.length, 2);
    assert.equal(loaded[0].type, 'LEVELLING');
    assert.equal(loaded[1].type, 'AREA');
  });

  it('9. Preserves omitted optional fields (no chainages, sight distances, closing RL, tolerance, or adjustment fabricated)', () => {
    const minimalInput: LevellingInput = {
      runName: 'Minimal Open Run',
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM1',
      startingRl: 75.5,
      knownClosingRl: null,
      allowableMisclosureSpec: null,
      adjustmentMethod: null,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.45, chainage: null, sightDistance: null },
        { pointId: 'ST1', observationType: LevellingObservationType.FS, staffReading: 1.15, chainage: null, sightDistance: null },
      ],
    };
    const res = calculateLevelling(minimalInput);
    const [saved] = saveLevellingComputation('default-field-survey', minimalInput, res, 'Minimal Open Run');
    assert.equal(saved.type, 'LEVELLING');

    const reloaded = getLevellingComputationById(saved.id);
    assert.ok(reloaded);
    assert.equal(reloaded.input.knownClosingRl, null);
    assert.equal(reloaded.input.allowableMisclosureSpec, null);
    assert.equal(reloaded.input.adjustmentMethod, null);
    assert.equal(reloaded.input.observations![0].chainage, null);
    assert.equal(reloaded.input.observations![0].sightDistance, null);
    assert.equal(reloaded.result.closure.closureStatus, LevellingClosureStatus.OPEN_RUN);
    assert.equal(reloaded.result.adjustment, null);
    assert.equal(reloaded.result.points[0].cumulativeDistance, null);

    const draft = createDraftFromLevellingInput(reloaded.input, reloaded.title, reloaded.adjustmentTolerance);
    assert.equal(draft.knownClosingRl, '');
    assert.equal(draft.toleranceMode, 'NONE');
    assert.equal(draft.adjustmentMethod, 'NONE');
    assert.equal(draft.rows[0].chainage, '');
    assert.equal(draft.rows[0].sightDistance, '');
  });

  it('10 & 11. ProjectsScreen, DashboardScreen, and LevellingScreen render LEVELLING persistence & dirty tracking accurately', () => {
    const projA = loadProjects()[0];
    const projB = createProject('West Spur Drainage', 'Zone B')[0];

    const input: LevellingInput = {
      runName: 'Drainage Invert Run',
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM-1',
      startingRl: 100.0,
      knownClosingRl: 100.5,
      observations: [
        { pointId: 'BM-1', observationType: LevellingObservationType.BS, staffReading: 1.5, chainage: 0, sightDistance: 40 },
        { pointId: 'BM-2', observationType: LevellingObservationType.FS, staffReading: 1.0, chainage: 80, sightDistance: 40 },
      ],
    };
    const comps = saveLevellingComputation(projB.id, input, calculateLevelling(input), 'Drainage Invert Run');
    const saved = comps[0] as Extract<SavedComputation, { type: 'LEVELLING' }>;
    const projects = loadProjects();

    // Dirty fingerprint tracking
    const restoredDraft = createDraftFromLevellingInput(saved.input, saved.title, saved.adjustmentTolerance);
    const cleanFp = getLevellingDraftFingerprint(restoredDraft);
    const editedFp = getLevellingDraftFingerprint({ ...restoredDraft, startingRl: '101.0' });
    assert.notEqual(cleanFp, editedFp);

    // ProjectsScreen rendering
    const projHtml = renderToStaticMarkup(
      React.createElement(ProjectsScreen, {
        projects,
        activeProjectId: projB.id,
        computations: comps,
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
    assert.ok(projHtml.includes('Levelling Computation'));
    assert.ok(projHtml.includes('Drainage Invert Run'));
    assert.ok(projHtml.includes('>Levelling<'));

    // DashboardScreen Recent Activity rendering
    const dashHtml = renderToStaticMarkup(
      React.createElement(DashboardScreen, {
        activeProject: projA,
        projects,
        computations: comps,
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
    assert.ok(dashHtml.includes('Drainage Invert Run'));
    assert.ok(dashHtml.includes('>Levelling<'));
    assert.ok(dashHtml.includes('Open in Module'));

    // LevellingScreen persistence UI rendering
    const screenHtml = renderToStaticMarkup(
      React.createElement(LevellingScreen, {
        preferences: DEFAULT_PREFERENCES,
        projects,
        activeProjectId: projB.id,
        savedComputations: comps,
        onSaveLevelling: () => null,
        onUpdateLevelling: () => null,
        onDeleteSavedLevelling: () => {},
      })
    );
    assert.ok(screenHtml.includes('Saved Levelling Runs (1)'));
    assert.ok(screenHtml.includes('Project Persistence &amp; Saved Record'));
    assert.ok(screenHtml.includes('Save to Project'));
  });

  it('12. Project deletion cascades cleanly while preserving Modules 1-11 records in remaining projects', () => {
    const projects = createProject('Temporary Site', 'Sector 9');
    const tempProj = projects[0];

    // Save Module 10 AREA & Module 11 HORIZONTAL_CURVE in default project
    const areaInput = {
      parcelName: 'Parcel 10',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'P1', easting: 0, northing: 0 },
        { pointId: 'P2', easting: 50, northing: 0 },
        { pointId: 'P3', easting: 50, northing: 40 },
      ],
    };
    saveAreaComputation('default-field-survey', areaInput, calculatePolygonArea(areaInput));

    const curveInput = {
      curveName: 'Curve 11',
      radius: 250,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 30,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 1000,
    };
    saveHorizontalCurveComputation(
      'default-field-survey',
      curveInput,
      calculateHorizontalCurve(curveInput),
      'Curve 11'
    );

    // Save Module 12 LEVELLING in tempProj
    const lvlInput: LevellingInput = {
      runName: 'Temp Site Run',
      method: LevellingMethod.HI,
      unit: LevellingUnit.METRES,
      benchmarkId: 'BM1',
      startingRl: 10,
      observations: [
        { pointId: 'BM1', observationType: LevellingObservationType.BS, staffReading: 1.2 },
        { pointId: 'BM2', observationType: LevellingObservationType.FS, staffReading: 1.0 },
      ],
    };
    saveLevellingComputation(tempProj.id, lvlInput, calculateLevelling(lvlInput), 'Temp Site Run');
    assert.equal(loadComputations().length, 3);

    const res = deleteProject(tempProj.id);
    assert.equal(res.projects.length, 1);
    assert.equal(res.computations.length, 2);
    assert.ok(res.computations.some((c) => c.type === 'AREA'));
    assert.ok(res.computations.some((c) => c.type === 'HORIZONTAL_CURVE'));
    assert.equal(res.computations.some((c) => c.type === 'LEVELLING'), false);
  });
});
