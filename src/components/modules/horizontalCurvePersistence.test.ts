import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AngleFormat,
  CurveChainageReference,
  HorizontalCurveInput,
  SavedComputation,
  calculateHorizontalCurve,
  calculatePolygonArea,
  AreaConvertUnit,
  computationDisplayTitle,
} from '../../domain/surveying/index.ts';
import {
  createProject,
  deleteComputation,
  deleteProject,
  loadComputations,
  loadProjects,
  saveAreaComputation,
  saveHorizontalCurveComputation,
  sanitizeHorizontalCurveRecord,
  updateHorizontalCurveComputation,
} from '../../data/projectStorage.ts';
import { DEFAULT_PREFERENCES } from '../../data/preferencesStorage.ts';
import { createDraftFromHorizontalCurveInput, evaluateHorizontalCurveDraft } from './horizontalCurveState.ts';
import { HorizontalCurveScreen } from './HorizontalCurveScreen.tsx';
import { ProjectsScreen } from './ProjectsScreen.tsx';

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

describe('Module 11 Phase 3 — Horizontal Curve Project Persistence & Integration', () => {
  let backingStore: Map<string, string>;

  beforeEach(() => {
    backingStore = installLocalStorageShim();
  });

  it('1. Saves Decimal & DMS horizontal curves to specified projects and survives simulated restart', () => {
    const projectsAfterCreate = createProject('Highway Corridor Phase II', 'UTM 31N');
    const customProject = projectsAfterCreate[0];
    assert.equal(customProject.name, 'Highway Corridor Phase II');

    const decInput: HorizontalCurveInput = {
      curveName: 'Ramp R-01',
      radius: 312.4567891234,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 41.987654321,
      chainageReference: CurveChainageReference.PC,
      referenceChainage: 1245.67890123,
    };
    const decResult = calculateHorizontalCurve(decInput);

    const dmsInput: HorizontalCurveInput = {
      curveName: 'Bend B-04',
      radius: 485.125,
      angleFormat: AngleFormat.DMS,
      intersectionAngleDms: { degrees: 28, minutes: 42, seconds: 19.375 },
      chainageReference: CurveChainageReference.PT,
      referenceChainage: 3400.25,
    };
    const dmsResult = calculateHorizontalCurve(dmsInput);

    saveHorizontalCurveComputation(customProject.id, decInput, decResult, 'Ramp R-01 Custom');
    saveHorizontalCurveComputation('default-field-survey', dmsInput, dmsResult, 'Bend B-04 DMS');

    // Simulated application restart: read fresh from localStorage
    const reloadedProjects = loadProjects();
    const reloadedComputations = loadComputations();

    assert.equal(reloadedProjects.length, 2);
    assert.equal(reloadedComputations.length, 2);

    const curveA = reloadedComputations.find(
      (c) => c.type === 'HORIZONTAL_CURVE' && c.title === 'Ramp R-01 Custom'
    );
    const curveB = reloadedComputations.find(
      (c) => c.type === 'HORIZONTAL_CURVE' && c.title === 'Bend B-04 DMS'
    );

    assert.ok(curveA && curveA.type === 'HORIZONTAL_CURVE');
    assert.ok(curveB && curveB.type === 'HORIZONTAL_CURVE');
    assert.equal(curveA.projectId, customProject.id);
    assert.equal(curveB.projectId, 'default-field-survey');
    assert.equal(computationDisplayTitle(curveA), 'Ramp R-01 Custom');

    // Exact Double precision preserved on reload
    assert.equal(curveA.input.radius, 312.4567891234);
    assert.equal(curveA.input.intersectionAngleDecimal, 41.987654321);
    assert.equal(curveA.input.referenceChainage, 1245.67890123);
    assert.equal(curveA.input.chainageReference, CurveChainageReference.PC);
    assert.ok(Math.abs(curveA.result.tangentLength - decResult.tangentLength) < 1e-12);

    assert.equal(curveB.input.angleFormat, AngleFormat.DMS);
    assert.deepEqual(curveB.input.intersectionAngleDms, {
      degrees: 28,
      minutes: 42,
      seconds: 19.375,
    });
    assert.equal(curveB.input.chainageReference, CurveChainageReference.PT);
    assert.ok(Math.abs(curveB.result.curveLength - dmsResult.curveLength) < 1e-12);
  });

  it('2. Restores exact full-Double inputs into HorizontalCurveDraft and recalculates identically', () => {
    const exactInput: HorizontalCurveInput = {
      curveName: 'Precision Check C-07',
      radius: 275.987654321,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 36.123456789,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 5120.00012345,
    };
    const expected = calculateHorizontalCurve(exactInput);
    saveHorizontalCurveComputation('default-field-survey', exactInput, expected, 'Precision Check C-07');

    const [saved] = loadComputations();
    assert.ok(saved && saved.type === 'HORIZONTAL_CURVE');

    const restoredDraft = createDraftFromHorizontalCurveInput(saved.input, saved.title);
    assert.equal(restoredDraft.curveName, 'Precision Check C-07');
    assert.equal(restoredDraft.radius, '275.987654321');
    assert.equal(restoredDraft.angleDecimal, '36.123456789');
    assert.equal(restoredDraft.referenceChainage, '5120.00012345');

    const evaluated = evaluateHorizontalCurveDraft(restoredDraft, { strictRequired: true });
    assert.equal(evaluated.errorMessage, null);
    assert.ok(evaluated.result);
    assert.ok(Math.abs(evaluated.result.tangentLength - expected.tangentLength) < 1e-12);
    assert.ok(Math.abs(evaluated.result.curveLength - expected.curveLength) < 1e-12);
    assert.ok(Math.abs(evaluated.result.longChord - expected.longChord) < 1e-12);
  });

  it('3. Prevents accidental overwrite on Save as New and preserves createdAt while updating updatedAt on explicit update', async () => {
    const input1: HorizontalCurveInput = {
      curveName: 'Original Curve',
      radius: 250,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 30,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: null,
    };
    const res1 = calculateHorizontalCurve(input1);
    const list1 = saveHorizontalCurveComputation(
      'default-field-survey',
      input1,
      res1,
      'Original Curve'
    );
    assert.equal(list1.length, 1);
    const original = list1[0];
    assert.equal(original.type, 'HORIZONTAL_CURVE');

    // Explicit "Save as New" creates a separate record instead of overwriting
    const input2: HorizontalCurveInput = { ...input1, radius: 400 };
    const res2 = calculateHorizontalCurve(input2);
    const list2 = saveHorizontalCurveComputation(
      'default-field-survey',
      input2,
      res2,
      'Original Curve (Copy)'
    );
    assert.equal(list2.length, 2);
    assert.notEqual(list2[0].id, original.id);

    // Wait 5ms so updatedAt strictly advances past createdAt
    await new Promise((resolve) => setTimeout(resolve, 5));

    // Explicit update mutates only target record, preserves createdAt, advances updatedAt
    const updatedInput: HorizontalCurveInput = {
      ...input1,
      curveName: 'Original Curve Revised',
      radius: 320,
      referenceChainage: 1800,
    };
    const updatedRes = calculateHorizontalCurve(updatedInput);
    const list3 = updateHorizontalCurveComputation(
      original.id,
      'default-field-survey',
      updatedInput,
      updatedRes,
      'Original Curve Revised'
    );
    assert.equal(list3.length, 2);

    const refreshedOriginal = list3.find((c) => c.id === original.id);
    assert.ok(refreshedOriginal && refreshedOriginal.type === 'HORIZONTAL_CURVE');
    assert.equal(refreshedOriginal.createdAt, original.createdAt);
    assert.notEqual(refreshedOriginal.updatedAt, original.createdAt);
    assert.equal(refreshedOriginal.title, 'Original Curve Revised');
    assert.equal(refreshedOriginal.input.radius, 320);
    assert.equal(refreshedOriginal.result.chainages?.piChainage, 1800);

    // Delete single record leaves the copy intact
    const afterDelete = deleteComputation(original.id);
    assert.equal(afterDelete.length, 1);
    assert.equal(afterDelete[0].id, list2[0].id);
  });

  it('4. Project deletion cascades cleanly while preserving Modules 1-10 records in remaining projects', () => {
    const projects = createProject('Site B', 'Datum 1');
    const siteB = projects[0];

    const areaInput = {
      parcelName: 'Plot A',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'P1', easting: 0, northing: 0 },
        { pointId: 'P2', easting: 100, northing: 0 },
        { pointId: 'P3', easting: 100, northing: 50 },
      ],
    };
    const areaRes = calculatePolygonArea(areaInput);
    saveAreaComputation('default-field-survey', areaInput, areaRes);

    const curveInput: HorizontalCurveInput = {
      curveName: 'Site B Curve',
      radius: 300,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 40,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 1000,
    };
    saveHorizontalCurveComputation(
      siteB.id,
      curveInput,
      calculateHorizontalCurve(curveInput),
      'Site B Curve'
    );

    assert.equal(loadComputations().length, 2);

    const afterProjDelete = deleteProject(siteB.id);
    assert.equal(afterProjDelete.projects.length, 1);
    assert.equal(afterProjDelete.computations.length, 1);
    assert.equal(afterProjDelete.computations[0].type, 'AREA');
  });

  it('5. Legacy and corrupted HORIZONTAL_CURVE records recover safely without affecting other records', () => {
    const legacyRecord = {
      id: 'legacy-hc-1',
      projectId: 'default-field-survey',
      type: 'HORIZONTAL_CURVE',
      createdAt: '2026-01-10T10:00:00.000Z',
      // Missing updatedAt & top-level title; only legacy result & partial input
      input: {
        radius: 300,
        angleFormat: 'DECIMAL',
      },
      result: {
        curveName: 'Legacy Ramp',
        radius: 300,
        intersectionAngleDegrees: 36,
        chainages: {
          referenceStation: 'PC',
          referenceChainage: 2000,
        },
      },
    };

    const hydratedLegacy = sanitizeHorizontalCurveRecord(legacyRecord);
    assert.ok(hydratedLegacy);
    assert.equal(hydratedLegacy.title, 'Legacy Ramp');
    assert.equal(hydratedLegacy.updatedAt, '2026-01-10T10:00:00.000Z');
    assert.equal(hydratedLegacy.input.chainageReference, CurveChainageReference.PC);
    assert.equal(hydratedLegacy.input.referenceChainage, 2000);
    assert.ok(Math.abs(hydratedLegacy.result.tangentLength - 300 * Math.tan((18 * Math.PI) / 180)) < 1e-9);

    // Corrupted records rejected cleanly without breaking loadComputations()
    const corruptedRadius = sanitizeHorizontalCurveRecord({
      id: 'bad-1',
      projectId: 'default-field-survey',
      type: 'HORIZONTAL_CURVE',
      createdAt: '2026-01-10T10:00:00.000Z',
      input: { radius: -50, angleFormat: 'DECIMAL', intersectionAngleDecimal: 30 },
    });
    assert.equal(corruptedRadius, null);

    // Mix valid + corrupted in localStorage directly
    const areaInput = {
      parcelName: 'Keep Parcel',
      displayUnit: AreaConvertUnit.SQ_METRES,
      vertices: [
        { pointId: 'A', easting: 0, northing: 0 },
        { pointId: 'B', easting: 50, northing: 0 },
        { pointId: 'C', easting: 50, northing: 50 },
      ],
    };
    const validArea: SavedComputation = {
      id: 'area-keep',
      projectId: 'default-field-survey',
      type: 'AREA',
      createdAt: '2026-01-10T10:00:00.000Z',
      input: areaInput,
      result: calculatePolygonArea(areaInput),
    };

    backingStore.set(
      'coordova.computations.v1',
      JSON.stringify([
        legacyRecord,
        { id: 'bad-hc', type: 'HORIZONTAL_CURVE', input: { radius: 0 } },
        validArea,
        null,
      ])
    );

    const loaded = loadComputations();
    assert.equal(loaded.length, 2);
    assert.equal(loaded[0].type, 'HORIZONTAL_CURVE');
    assert.equal(loaded[1].type, 'AREA');
  });

  it('6. ProjectsScreen and HorizontalCurveScreen render saved HORIZONTAL_CURVE records and persistence controls', () => {
    const projects = loadProjects();
    const curveInput: HorizontalCurveInput = {
      curveName: 'Interchange Loop C-09',
      radius: 420,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 52.5,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 2450,
    };
    const comps = saveHorizontalCurveComputation(
      projects[0].id,
      curveInput,
      calculateHorizontalCurve(curveInput),
      'Interchange Loop C-09'
    );
    const savedCurve = comps[0];
    assert.equal(savedCurve.type, 'HORIZONTAL_CURVE');

    const projHtml = renderToStaticMarkup(
      React.createElement(ProjectsScreen, {
        projects,
        activeProjectId: projects[0].id,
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

    assert.ok(projHtml.includes('Horiz. Curve'));
    assert.ok(projHtml.includes('Horizontal Curve'));
    assert.ok(projHtml.includes('Interchange Loop C-09'));

    const screenHtml = renderToStaticMarkup(
      React.createElement(HorizontalCurveScreen, {
        preferences: DEFAULT_PREFERENCES,
        projects,
        activeProjectId: projects[0].id,
        savedComputations: comps,
        onSaveCurve: () => null,
        onUpdateCurve: () => null,
        onDeleteSavedCurve: () => {},
      })
    );
    assert.ok(screenHtml.includes('Saved Horizontal Curves (1)'));
    assert.ok(screenHtml.includes('Project Persistence &amp; Saved Record'));
    assert.ok(screenHtml.includes('Save to Project'));
  });
});
