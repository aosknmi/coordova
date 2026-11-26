import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AngleFormat,
  SettingOutCoordinateInput,
  SettingOutOrientationMode,
  SettingOutPolarInput,
  TOOL_MODULES,
  calculateSettingOutFromCoordinates,
  calculateSettingOutFromPolar,
  formatSettingOutResult,
} from '../../domain/surveying/index.ts';
import { DEFAULT_PREFERENCES } from '../../data/preferencesStorage.ts';
import { SettingOutScreen } from './SettingOutScreen.tsx';
import { ToolsScreen } from './ToolsScreen.tsx';
import { QuickCalcModal } from '../layout/QuickCalcModal.tsx';
import { SettingOutDiagramSvg } from '../visualizations/SettingOutDiagramSvg.tsx';
import {
  createClearedSettingOutDraft,
  createSampleSettingOutDraft,
  evaluateSettingOutDraft,
  switchSettingOutOrientationAngleFormat,
  switchSettingOutPolarAngleFormat,
  switchSettingOutUiMode,
} from './settingOutState.ts';

describe('Module 13 Phase 2 — Setting-Out UI State, Visualization & Screen Rendering', () => {
  it('1. Coordinate Stakeout delegates identically to Phase 1 calculateSettingOutFromCoordinates', () => {
    const draft = createSampleSettingOutDraft('COORDINATE');
    const evalRes = evaluateSettingOutDraft(draft, { strictRequired: true });

    assert.equal(evalRes.errorMessage, null);
    assert.ok(evalRes.input);
    assert.ok(evalRes.result);

    const direct = calculateSettingOutFromCoordinates(
      evalRes.input as SettingOutCoordinateInput
    );
    assert.deepEqual(evalRes.result, direct);
    assert.equal(evalRes.result.isTargetBearingDefined, true);
    assert.ok(evalRes.result.turn !== null);
  });

  it('2. Polar Stakeout supports Decimal & DMS conversion and delegates identically to Phase 1 calculateSettingOutFromPolar', () => {
    const decDraft = createSampleSettingOutDraft('POLAR', AngleFormat.DECIMAL);
    const decEval = evaluateSettingOutDraft(decDraft, { strictRequired: true });
    assert.equal(decEval.errorMessage, null);
    assert.ok(decEval.result);

    const directPolar = calculateSettingOutFromPolar(
      decEval.input as SettingOutPolarInput
    );
    assert.deepEqual(decEval.result, directPolar);

    // Switch polar & orientation formats to DMS and verify numerical equivalence
    let dmsDraft = switchSettingOutPolarAngleFormat(decDraft, AngleFormat.DMS);
    dmsDraft = switchSettingOutOrientationAngleFormat(dmsDraft, AngleFormat.DMS);
    assert.equal(dmsDraft.polarAngleFormat, AngleFormat.DMS);
    assert.equal(dmsDraft.polarDmsDeg, '45');
    assert.equal(dmsDraft.polarDmsMin, '30');

    const dmsEval = evaluateSettingOutDraft(dmsDraft, { strictRequired: true });
    assert.equal(dmsEval.errorMessage, null);
    assert.ok(dmsEval.result);
    assert.ok(
      Math.abs(
        dmsEval.result.target.easting - decEval.result.target.easting
      ) < 1e-12
    );
    assert.ok(
      Math.abs(
        dmsEval.result.target.northing - decEval.result.target.northing
      ) < 1e-12
    );
  });

  it('3. Orientation / Backsight mode computes turn angles and never assumes 0° orientation', () => {
    const orientDraft = createSampleSettingOutDraft('ORIENTATION');
    const evalRes = evaluateSettingOutDraft(orientDraft, { strictRequired: true });
    assert.equal(evalRes.errorMessage, null);
    assert.ok(evalRes.result);
    assert.equal(evalRes.result.isOrientationSupplied, true);
    assert.ok(evalRes.result.turn !== null);

    // If orientationMode were forced to NONE in ORIENTATION mode, strict evaluation rejects rather than assuming 0°
    const invalidOrient = {
      ...orientDraft,
      orientationMode: SettingOutOrientationMode.NONE,
    };
    const invalidEval = evaluateSettingOutDraft(invalidOrient, {
      strictRequired: true,
    });
    assert.equal(invalidEval.result, null);
    assert.ok(invalidEval.errorMessage?.includes('0° is never assumed'));

    // In COORDINATE mode with NONE orientation, result omits turn rather than assuming 0°
    const noOrientCoord = {
      ...createSampleSettingOutDraft('COORDINATE'),
      orientationMode: SettingOutOrientationMode.NONE,
    };
    const noOrientEval = evaluateSettingOutDraft(noOrientCoord, {
      strictRequired: true,
    });
    assert.equal(noOrientEval.errorMessage, null);
    assert.ok(noOrientEval.result);
    assert.equal(noOrientEval.result.isOrientationSupplied, false);
    assert.equal(noOrientEval.result.turn, null);
    assert.equal(noOrientEval.result.orientationBearingDegrees, null);
  });

  it('4. Mode switching clears/re-evaluates cleanly without carrying stale results', () => {
    let draft = createClearedSettingOutDraft('COORDINATE');
    draft = {
      ...draft,
      stationEasting: '1000',
      stationNorthing: '2000',
      targetEasting: '1100',
      targetNorthing: '2100',
    };
    const coordEval = evaluateSettingOutDraft(draft);
    assert.ok(coordEval.result);

    // Switch to POLAR where distance/bearing are still blank -> result must become null (not stale Coordinate result)
    const switchedToPolar = switchSettingOutUiMode(draft, 'POLAR');
    const polarEval = evaluateSettingOutDraft(switchedToPolar);
    assert.equal(polarEval.result, null);
    assert.equal(polarEval.errorMessage, null);

    // Switch to ORIENTATION -> orientationMode auto-activates BACKSIGHT_POINT (not NONE), backsight blank -> result is null
    const switchedToOrient = switchSettingOutUiMode(draft, 'ORIENTATION');
    assert.equal(
      switchedToOrient.orientationMode,
      SettingOutOrientationMode.BACKSIGHT_POINT
    );
    const orientEval = evaluateSettingOutDraft(switchedToOrient);
    assert.equal(orientEval.result, null);
  });

  it('5. Optional station elevation is validated without altering planar calculations', () => {
    const base = createSampleSettingOutDraft('COORDINATE');
    const withElev = { ...base, stationElevation: '124.567' };
    const baseEval = evaluateSettingOutDraft(base);
    const elevEval = evaluateSettingOutDraft(withElev);

    assert.equal(elevEval.errorMessage, null);
    assert.equal(elevEval.stationElevationMetres, 124.567);
    assert.deepEqual(elevEval.result, baseEval.result);

    const badElev = evaluateSettingOutDraft(
      { ...base, stationElevation: 'NaN' },
      { strictRequired: true }
    );
    assert.equal(badElev.result, null);
    assert.ok(badElev.errorMessage?.includes('Elevation'));
  });

  it('6. Validation handles incomplete fields, negative distance, invalid bearing, non-finite inputs, and coincident backsight', () => {
    const cleared = createClearedSettingOutDraft('COORDINATE');
    const missingStrict = evaluateSettingOutDraft(cleared, { strictRequired: true });
    assert.equal(missingStrict.result, null);
    assert.ok(missingStrict.errorMessage?.includes('required'));

    const polarSample = createSampleSettingOutDraft('POLAR');
    const negDist = evaluateSettingOutDraft(
      { ...polarSample, polarDistance: '-5' },
      { strictRequired: true }
    );
    assert.equal(negDist.result, null);
    assert.ok(negDist.errorMessage?.toLowerCase().includes('negative'));

    const badBearing = evaluateSettingOutDraft(
      { ...polarSample, polarBearingDecimal: '365' },
      { strictRequired: true }
    );
    assert.equal(badBearing.result, null);
    assert.ok(badBearing.errorMessage?.includes('360'));

    const overflowCoord = evaluateSettingOutDraft(
      { ...createSampleSettingOutDraft('COORDINATE'), targetEasting: '1e13' },
      { strictRequired: true }
    );
    assert.equal(overflowCoord.result, null);
    assert.ok(overflowCoord.errorMessage?.includes('limit'));

    const coincidentBs = evaluateSettingOutDraft(
      {
        ...createSampleSettingOutDraft('COORDINATE'),
        backsightEasting: '500000.0000',
        backsightNorthing: '4500000.0000',
      },
      { strictRequired: true }
    );
    assert.equal(coincidentBs.result, null);
    assert.ok(coincidentBs.errorMessage?.includes('Backsight point'));
  });

  it('7. Coincident station & target produces undefined bearing + warning without inventing bearing', () => {
    const draft = {
      ...createSampleSettingOutDraft('COORDINATE'),
      targetEasting: '500000.0000',
      targetNorthing: '4500000.0000',
    };
    const evalRes = evaluateSettingOutDraft(draft, { strictRequired: true });
    assert.equal(evalRes.errorMessage, null);
    assert.ok(evalRes.result);
    assert.equal(evalRes.result.isCoincidentZeroDistance, true);
    assert.equal(evalRes.result.isTargetBearingDefined, false);
    assert.equal(evalRes.result.targetBearingDegrees, null);
    assert.equal(evalRes.result.turn, null);
    assert.ok(
      evalRes.result.warnings.some((w) => w.code === 'COINCIDENT_STATION_AND_TARGET')
    );

    // Zero distance polar stakeout emits ZERO_DISTANCE_STAKEOUT warning while retaining entered bearing
    const zeroPolar = evaluateSettingOutDraft(
      { ...createSampleSettingOutDraft('POLAR'), polarDistance: '0' },
      { strictRequired: true }
    );
    assert.equal(zeroPolar.errorMessage, null);
    assert.ok(zeroPolar.result);
    assert.equal(zeroPolar.result.isZeroDistance, true);
    assert.ok(
      zeroPolar.result.warnings.some((w) => w.code === 'ZERO_DISTANCE_STAKEOUT')
    );
  });

  it('8. Preferences control display formatting without altering internal Double precision', () => {
    const draft = createSampleSettingOutDraft('COORDINATE');
    const evalRes = evaluateSettingOutDraft(draft)!;
    assert.ok(evalRes.result);

    const fmt2 = formatSettingOutResult(evalRes.result, {
      coordinatePrecision: 2,
      distancePrecision: 2,
    });
    const fmt6 = formatSettingOutResult(evalRes.result, {
      coordinatePrecision: 6,
      distancePrecision: 4,
    });

    assert.notEqual(fmt2.stationCoords, fmt6.stationCoords);
    assert.notEqual(fmt2.horizontalDistance, fmt6.horizontalDistance);
    // Double value remains exact regardless of formatting precision
    const expectedDoubleDist = Math.hypot(
      500045.5 - 500000.0,
      4500078.8 - 4500000.0
    );
    assert.ok(Math.abs(evalRes.result.horizontalDistance - expectedDoubleDist) < 1e-12);

    const html2 = renderToStaticMarkup(
      React.createElement(SettingOutScreen, {
        preferences: {
          ...DEFAULT_PREFERENCES,
          coordinatePrecision: 2,
          distancePrecision: 2,
        },
        initialMode: 'COORDINATE',
      })
    );
    assert.ok(html2.includes('500045.50 E, 4500078.80 N'));
  });

  it('9. SettingOutDiagramSvg renders empty, normal, oriented, and coincident states with not-to-scale notice', () => {
    const emptyMarkup = renderToStaticMarkup(
      React.createElement(SettingOutDiagramSvg, { result: null })
    );
    assert.ok(emptyMarkup.includes('Awaiting inputs'));
    assert.ok(emptyMarkup.includes('Schematic diagram — not to scale'));

    const orientedEval = evaluateSettingOutDraft(
      createSampleSettingOutDraft('COORDINATE')
    );
    const orientedMarkup = renderToStaticMarkup(
      React.createElement(SettingOutDiagramSvg, {
        result: orientedEval.result,
        distancePrecision: 4,
        coordinatePrecision: 4,
      })
    );
    assert.ok(orientedMarkup.includes('STN-1'));
    assert.ok(orientedMarkup.includes('TP-101'));
    assert.ok(orientedMarkup.includes('BS-1 (BS)'));
    assert.ok(orientedMarkup.includes('Turn Arc'));
    assert.ok(orientedMarkup.includes('Schematic diagram — not to scale'));

    const coincidentEval = evaluateSettingOutDraft({
      ...createSampleSettingOutDraft('COORDINATE'),
      targetEasting: '500000.0000',
      targetNorthing: '4500000.0000',
    });
    const coincidentMarkup = renderToStaticMarkup(
      React.createElement(SettingOutDiagramSvg, {
        result: coincidentEval.result,
      })
    );
    assert.ok(coincidentMarkup.includes('Coincident (STN-1 = TP-101'));
    assert.ok(coincidentMarkup.includes('Bearing undefined'));
  });

  it('10. SettingOutScreen SSR renders all 3 modes, field guidance, verification disclaimer, and Phase 4 report controls cleanly without persistence leakage', () => {
    const coordHtml = renderToStaticMarkup(
      React.createElement(SettingOutScreen, {
        preferences: DEFAULT_PREFERENCES,
        initialMode: 'COORDINATE',
      })
    );
    assert.ok(coordHtml.includes('Module 13'));
    assert.ok(coordHtml.includes('Coordinate Stakeout'));
    assert.ok(coordHtml.includes('Polar Stakeout'));
    assert.ok(coordHtml.includes('Orientation &amp; Backsight'));
    assert.ok(coordHtml.includes('Field Stakeout Guidance'));
    assert.ok(coordHtml.includes('Field Verification Note'));
    assert.ok(coordHtml.includes('Horizontal Distance (D)'));

    // Persistence save buttons stay hidden when persistence callbacks are omitted; Phase 4 report actions are available
    assert.equal(coordHtml.includes('Save Computation'), false);
    assert.equal(coordHtml.includes('Save to Project'), false);
    assert.ok(coordHtml.includes('Preview Report'));
    assert.ok(coordHtml.includes('Export PDF'));
    assert.ok(coordHtml.includes('Export CSV'));

    const polarHtml = renderToStaticMarkup(
      React.createElement(SettingOutScreen, {
        preferences: { ...DEFAULT_PREFERENCES, defaultAngleFormat: AngleFormat.DMS },
        initialMode: 'POLAR',
      })
    );
    assert.ok(polarHtml.includes('Stakeout Bearing (WCB, 0°–360°)'));
    assert.ok(polarHtml.includes('STK-01'));

    const orientHtml = renderToStaticMarkup(
      React.createElement(SettingOutScreen, {
        preferences: DEFAULT_PREFERENCES,
        initialMode: 'ORIENTATION',
      })
    );
    assert.ok(orientHtml.includes('TP-205'));
    assert.ok(orientHtml.includes('BS-1'));
  });

  it('11. Module 13 is READY and active in ToolsCatalog, ToolsScreen, QuickCalcModal, and SettingOutScreen header', () => {
    const mod13 = TOOL_MODULES.find((m) => m.moduleNumber === 13);
    assert.ok(mod13);
    assert.equal(mod13.status, 'READY');
    assert.equal(mod13.route, 'setting-out');

    const toolsHtml = renderToStaticMarkup(
      React.createElement(ToolsScreen, { onOpenModule: () => {} })
    );
    assert.ok(toolsHtml.includes('13 active · 0 in development'));
    assert.ok(toolsHtml.includes('Module 13 · Ready'));
    assert.equal(toolsHtml.includes('Module 13 · In Development'), false);
    assert.equal(toolsHtml.includes('Planned module — not yet active'), false);

    const quickCalcHtml = renderToStaticMarkup(
      React.createElement(QuickCalcModal, {
        open: true,
        onClose: () => {},
        onSelectModule: () => {},
      })
    );
    assert.ok(quickCalcHtml.includes('Module 13'));
    assert.ok(quickCalcHtml.includes('Setting-Out Computation'));

    const screenHtml = renderToStaticMarkup(
      React.createElement(SettingOutScreen, {
        preferences: DEFAULT_PREFERENCES,
      })
    );
    assert.ok(screenHtml.includes('Advanced Surveying'));
    assert.equal(screenHtml.includes('In Development'), false);
  });
});
