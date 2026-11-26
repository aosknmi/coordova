import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AngleFormat,
  AreaConvertUnit,
  BearingSystem,
  CurveChainageReference,
  DistanceUnit,
  calculateHorizontalCurve,
  formatHorizontalCurveResult,
} from '../../domain/surveying/index.ts';
import { DEFAULT_PREFERENCES, CoordovaPreferences } from '../../data/preferencesStorage.ts';
import { HorizontalCurveScreen } from './HorizontalCurveScreen.tsx';
import { ToolsScreen } from './ToolsScreen.tsx';
import { QuickCalcModal } from '../layout/QuickCalcModal.tsx';
import { HorizontalCurvePlotSvg } from '../visualizations/HorizontalCurvePlotSvg.tsx';
import {
  createClearedHorizontalCurveDraft,
  createSampleHorizontalCurveDraft,
  evaluateHorizontalCurveDraft,
  switchHorizontalCurveAngleFormat,
} from './horizontalCurveState.ts';

describe('Module 11 Phase 2 — Horizontal Curve UI State & Component Rendering', () => {
  it('1. Sample calculation state matches Phase 1 horizontalCurveMath outputs identically', () => {
    const sample = createSampleHorizontalCurveDraft(AngleFormat.DECIMAL);
    const evalRes = evaluateHorizontalCurveDraft(sample);

    assert.equal(evalRes.errorMessage, null);
    assert.ok(evalRes.result);

    const direct = calculateHorizontalCurve({
      curveName: 'Highway Curve C-01',
      radius: 300,
      angleFormat: AngleFormat.DECIMAL,
      intersectionAngleDecimal: 36,
      chainageReference: CurveChainageReference.PI,
      referenceChainage: 1500,
    });

    assert.equal(evalRes.result.tangentLength, direct.tangentLength);
    assert.equal(evalRes.result.curveLength, direct.curveLength);
    assert.equal(evalRes.result.longChord, direct.longChord);
    assert.equal(evalRes.result.externalDistance, direct.externalDistance);
    assert.equal(evalRes.result.middleOrdinate, direct.middleOrdinate);
    assert.equal(evalRes.result.twoTangentMinusCurve, direct.twoTangentMinusCurve);
    assert.deepEqual(evalRes.result.chainages, direct.chainages);
  });

  it('2. Supports PI, PC, PT reference chainages and omitted chainage mode cleanly', () => {
    const base = createSampleHorizontalCurveDraft(AngleFormat.DECIMAL);

    const pcEval = evaluateHorizontalCurveDraft({
      ...base,
      chainageReference: CurveChainageReference.PC,
      referenceChainage: '1000.0',
    });
    assert.equal(pcEval.errorMessage, null);
    assert.ok(pcEval.result?.chainages);
    assert.equal(pcEval.result.chainages.pcChainage, 1000.0);
    assert.equal(
      pcEval.result.chainages.ptChainage,
      1000.0 + pcEval.result.curveLength
    );

    const ptEval = evaluateHorizontalCurveDraft({
      ...base,
      chainageReference: CurveChainageReference.PT,
      referenceChainage: '2000.0',
    });
    assert.equal(ptEval.errorMessage, null);
    assert.ok(ptEval.result?.chainages);
    assert.equal(ptEval.result.chainages.ptChainage, 2000.0);
    assert.equal(
      ptEval.result.chainages.pcChainage,
      2000.0 - ptEval.result.curveLength
    );

    const omittedEval = evaluateHorizontalCurveDraft({
      ...base,
      referenceChainage: '   ',
    });
    assert.equal(omittedEval.errorMessage, null);
    assert.ok(omittedEval.result);
    assert.equal(omittedEval.result.chainages, null);
  });

  it('3. Converts Decimal <-> DMS cleanly on format switch and preserves numerical equivalence', () => {
    const decDraft = {
      ...createSampleHorizontalCurveDraft(AngleFormat.DECIMAL),
      angleDecimal: '42.5',
    };
    const decEval = evaluateHorizontalCurveDraft(decDraft);
    assert.ok(decEval.result);

    const dmsDraft = switchHorizontalCurveAngleFormat(decDraft, AngleFormat.DMS);
    assert.equal(dmsDraft.angleFormat, AngleFormat.DMS);
    assert.equal(dmsDraft.dmsDeg, '42');
    assert.equal(dmsDraft.dmsMin, '30');
    assert.equal(dmsDraft.dmsSec, '0');

    const dmsEval = evaluateHorizontalCurveDraft(dmsDraft);
    assert.equal(dmsEval.errorMessage, null);
    assert.ok(dmsEval.result);
    assert.ok(
      Math.abs(dmsEval.result.tangentLength - decEval.result.tangentLength) < 1e-12
    );
    assert.ok(
      Math.abs(dmsEval.result.curveLength - decEval.result.curveLength) < 1e-12
    );

    const roundTripDec = switchHorizontalCurveAngleFormat(dmsDraft, AngleFormat.DECIMAL);
    assert.equal(roundTripDec.angleFormat, AngleFormat.DECIMAL);
    assert.equal(roundTripDec.angleDecimal, '42.5');
  });

  it('4. Display precision preference formats UI outputs cleanly without altering Double calculations', () => {
    const sample = createSampleHorizontalCurveDraft(AngleFormat.DECIMAL);
    const evalRes = evaluateHorizontalCurveDraft(sample);
    assert.ok(evalRes.result);

    const prefs2: CoordovaPreferences = {
      ...DEFAULT_PREFERENCES,
      defaultDistanceUnit: DistanceUnit.METRES,
      defaultAreaUnit: AreaConvertUnit.SQ_METRES,
      defaultBearingSystem: BearingSystem.WCB,
      distancePrecision: 2,
    };

    const html2 = renderToStaticMarkup(
      React.createElement(HorizontalCurveScreen, { preferences: prefs2 })
    );
    const fmt2 = formatHorizontalCurveResult(evalRes.result, {
      distancePrecision: 2,
      chainagePrecision: 2,
    });

    assert.ok(html2.includes(`${fmt2.tangentLength} m`));
    assert.ok(html2.includes(`${fmt2.curveLength} m`));
    assert.ok(html2.includes('Displayed at 2 decimal places'));
    assert.ok(html2.includes('lg:grid-cols-12'));
    assert.ok(html2.includes('User Input'));
    assert.ok(html2.includes('Computed'));
  });

  it('5. Validation clears stale results and displays explicit errors & engineering warnings', () => {
    const valid = createSampleHorizontalCurveDraft(AngleFormat.DECIMAL);

    // Invalid radius <= 0
    const badRadius = evaluateHorizontalCurveDraft({ ...valid, radius: '0' });
    assert.equal(badRadius.result, null);
    assert.ok(badRadius.errorMessage?.includes('greater than 0'));

    // Invalid angle >= 180
    const badAngle = evaluateHorizontalCurveDraft({ ...valid, angleDecimal: '180' });
    assert.equal(badAngle.result, null);
    assert.ok(badAngle.errorMessage?.includes('180'));

    // Invalid DMS minutes >= 60
    const badDms = evaluateHorizontalCurveDraft({
      ...valid,
      angleFormat: AngleFormat.DMS,
      dmsDeg: '30',
      dmsMin: '65',
      dmsSec: '0',
    });
    assert.equal(badDms.result, null);
    assert.ok(badDms.errorMessage);

    // Engineering warning on negative PC chainage
    const negPc = evaluateHorizontalCurveDraft({
      ...valid,
      radius: '300',
      angleDecimal: '36',
      chainageReference: CurveChainageReference.PI,
      referenceChainage: '50',
    });
    assert.equal(negPc.errorMessage, null);
    assert.ok(negPc.result);
    assert.ok(negPc.result.warnings.length > 0);
    assert.ok(negPc.result.warnings[0].includes('negative'));
  });

  it('6. Cleared draft awaits inputs without error during live typing, but shows required error on Calculate', () => {
    const cleared = createClearedHorizontalCurveDraft(
      AngleFormat.DECIMAL,
      CurveChainageReference.PI
    );

    const liveEval = evaluateHorizontalCurveDraft(cleared, { strictRequired: false });
    assert.equal(liveEval.result, null);
    assert.equal(liveEval.errorMessage, null);

    const submitEval = evaluateHorizontalCurveDraft(cleared, { strictRequired: true });
    assert.equal(submitEval.result, null);
    assert.ok(submitEval.errorMessage?.includes('Curve radius'));
  });

  it('7. Plot SVG renders proportional curve geometry elements and ToolsScreen exposes Module 11 preview cleanly', () => {
    const sample = evaluateHorizontalCurveDraft(
      createSampleHorizontalCurveDraft(AngleFormat.DECIMAL)
    );
    assert.ok(sample.result);

    const svgHtml = renderToStaticMarkup(
      React.createElement(HorizontalCurvePlotSvg, {
        result: sample.result,
        distancePrecision: 4,
      })
    );
    assert.ok(svgHtml.includes('<svg'));
    assert.ok(svgHtml.includes('PC'));
    assert.ok(svgHtml.includes('PT'));
    assert.ok(svgHtml.includes('PI'));
    assert.ok(svgHtml.includes('O (Center)'));
    assert.ok(svgHtml.includes('LC ='));
    assert.ok(svgHtml.includes('T ='));
    assert.ok(svgHtml.includes('L ='));
    assert.ok(svgHtml.includes('R ='));

    // Extreme wide angle Δ = 165° exercises PI apex clamping
    const wideEval = evaluateHorizontalCurveDraft({
      ...createSampleHorizontalCurveDraft(AngleFormat.DECIMAL),
      angleDecimal: '165',
    });
    assert.ok(wideEval.result);
    const wideSvg = renderToStaticMarkup(
      React.createElement(HorizontalCurvePlotSvg, {
        result: wideEval.result,
        distancePrecision: 2,
      })
    );
    assert.ok(wideSvg.includes('PI (apex clamped)'));

    // Empty null plot displays friendly placeholder
    const emptySvg = renderToStaticMarkup(
      React.createElement(HorizontalCurvePlotSvg, {
        result: null,
        distancePrecision: 4,
      })
    );
    assert.ok(emptySvg.includes('Awaiting inputs'));

    // ToolsScreen renders Modules 11, 12 & 13 as Ready with 0 In Development
    const toolsHtml = renderToStaticMarkup(
      React.createElement(ToolsScreen, { onOpenModule: () => {} })
    );
    assert.ok(toolsHtml.includes('13 active · 0 in development'));
    assert.ok(toolsHtml.includes('Module 11 · Ready'));
    assert.ok(!toolsHtml.includes('Module 11 · In Development'));
    assert.ok(!toolsHtml.includes('Open UI preview'));
    assert.ok(toolsHtml.includes('Horizontal Curve Computation'));
    assert.ok(toolsHtml.includes('Module 12 · Ready'));
    assert.ok(toolsHtml.includes('Module 13 · Ready'));
    assert.ok(!toolsHtml.includes('Module 13 · In Development'));
    assert.ok(!toolsHtml.includes('aria-disabled="true"'));

    // QuickCalcModal exposes Module 11 alongside Modules 1-10
    const quickCalcHtml = renderToStaticMarkup(
      React.createElement(QuickCalcModal, {
        open: true,
        onClose: () => {},
        onSelectModule: () => {},
      })
    );
    assert.ok(quickCalcHtml.includes('Module 11'));
    assert.ok(quickCalcHtml.includes('Horizontal Curve Computation'));

    // HorizontalCurveScreen renders clean Advanced Surveying header without preview banner
    const curveScreenHtml = renderToStaticMarkup(
      React.createElement(HorizontalCurveScreen, {
        preferences: DEFAULT_PREFERENCES,
      })
    );
    assert.ok(curveScreenHtml.includes('Advanced Surveying'));
    assert.ok(!curveScreenHtml.includes('In Development Preview'));
  });
});
