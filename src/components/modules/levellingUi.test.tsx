import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  LevellingAdjustmentMethod,
  LevellingClosureStatus,
  LevellingMethod,
  LevellingObservationType,
  LevellingUnit,
  calculateLevelling,
  adjustLevelling,
  formatLevellingResult,
} from '../../domain/surveying/index.ts';
import { DEFAULT_PREFERENCES } from '../../data/preferencesStorage.ts';
import { LevellingScreen } from './LevellingScreen.tsx';
import { ToolsScreen } from './ToolsScreen.tsx';
import { QuickCalcModal } from '../layout/QuickCalcModal.tsx';
import { LevellingProfileSvg } from '../visualizations/LevellingProfileSvg.tsx';
import {
  LevellingDraft,
  addTurningPointAndSetup,
  appendObservationRow,
  createClearedLevellingDraft,
  createSampleLevellingDraft,
  evaluateLevellingDraft,
  removeObservationRow,
  updateObservationRow,
} from './levellingState.ts';

describe('Module 12 Phase 2 — Levelling Computation UI State & Component Rendering', () => {
  it('1. Method selection (HI & Rise and Fall) delegates identically to Phase 1 calculateLevelling', () => {
    const hiDraft = createSampleLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES);
    const rfDraft = createSampleLevellingDraft(LevellingMethod.RISE_AND_FALL, LevellingUnit.METRES);

    const hiEval = evaluateLevellingDraft(hiDraft);
    const rfEval = evaluateLevellingDraft(rfDraft);

    assert.equal(hiEval.errorMessage, null);
    assert.equal(rfEval.errorMessage, null);
    assert.ok(hiEval.result);
    assert.ok(rfEval.result);
    assert.ok(hiEval.input);
    assert.ok(rfEval.input);

    const directHi = calculateLevelling(hiEval.input);
    const directRf = calculateLevelling(rfEval.input);

    assert.deepEqual(hiEval.result, directHi);
    assert.deepEqual(rfEval.result, directRf);

    // Same reduced levels and closing RL regardless of HI vs Rise & Fall
    assert.equal(hiEval.result.points.length, rfEval.result.points.length);
    for (let i = 0; i < hiEval.result.points.length; i += 1) {
      assert.ok(
        Math.abs(hiEval.result.points[i].reducedLevel - rfEval.result.points[i].reducedLevel) <
          1e-12
      );
    }
    assert.ok(hiEval.result.arithmeticCheck.passed);
    assert.ok(rfEval.result.arithmeticCheck.passed);
    assert.ok(rfEval.result.arithmeticCheck.sumRises !== null);
    assert.ok(rfEval.result.arithmeticCheck.sumFalls !== null);
  });

  it('2. Observation row addition, editing, removal, and TP + Next Setup keep turning points unified', () => {
    let draft = createClearedLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES);
    draft = {
      ...draft,
      benchmarkId: 'BM-10',
      startingRl: '50.000',
    };

    // Add Turning Point + Next Setup from empty state: auto-creates BM-10 BS, TP1 FS, TP1 BS
    draft = addTurningPointAndSetup(draft);
    assert.equal(draft.rows.length, 3);
    assert.equal(draft.rows[0].observationType, LevellingObservationType.BS);
    assert.equal(draft.rows[0].pointId, 'BM-10');
    assert.equal(draft.rows[1].observationType, LevellingObservationType.FS);
    assert.equal(draft.rows[1].pointId, 'TP1');
    assert.equal(draft.rows[2].observationType, LevellingObservationType.BS);
    assert.equal(draft.rows[2].pointId, 'TP1');

    // Fill readings + final closing FS
    draft = updateObservationRow(draft, draft.rows[0].id, { staffReading: '1.500' });
    draft = updateObservationRow(draft, draft.rows[1].id, { staffReading: '1.000' });
    draft = updateObservationRow(draft, draft.rows[2].id, { staffReading: '2.000' });
    draft = appendObservationRow(draft, LevellingObservationType.IS);
    draft = updateObservationRow(draft, draft.rows[3].id, {
      pointId: 'S1',
      staffReading: '1.250',
    });
    draft = appendObservationRow(draft, LevellingObservationType.FS);
    draft = updateObservationRow(draft, draft.rows[4].id, {
      pointId: 'BM-END',
      staffReading: '1.400',
    });

    const evalRes = evaluateLevellingDraft(draft);
    assert.equal(evalRes.errorMessage, null);
    assert.ok(evalRes.result);
    assert.equal(evalRes.result.setupCount, 2);
    // Unified single ground points: BM-10, TP1, S1, BM-END (4 points, NOT 5)
    assert.equal(evalRes.result.groundPointCount, 4);
    assert.equal(evalRes.result.points.length, 4);
    assert.equal(evalRes.result.points[1].pointId, 'TP1');
    assert.equal(evalRes.result.points[1].isTurningPoint, true);

    // Linked TP rows both map to the same computed point index (1)
    assert.equal(evalRes.rowMetas[1].computedPointIndex, 1);
    assert.equal(evalRes.rowMetas[2].computedPointIndex, 1);

    // Removing the IS row leaves 2 setups, 3 unique points
    const removed = removeObservationRow(draft, draft.rows[3].id);
    const evalRemoved = evaluateLevellingDraft(removed);
    assert.equal(evalRemoved.errorMessage, null);
    assert.equal(evalRemoved.result?.groundPointCount, 3);
  });

  it('3. Field-level and sequence validation reject invalid readings, missing RL, and broken sight sequences', () => {
    const sample = createSampleLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES);

    // Missing starting RL
    const missingStart = evaluateLevellingDraft({ ...sample, startingRl: '' });
    assert.equal(missingStart.result, null);
    assert.ok(missingStart.fieldErrors.startingRl?.includes('required'));

    // Negative staff reading
    const negReadingDraft = updateObservationRow(sample, sample.rows[1].id, {
      staffReading: '-0.250',
    });
    const negEval = evaluateLevellingDraft(negReadingDraft);
    assert.equal(negEval.result, null);
    assert.ok(
      negEval.fieldErrors[`row:${sample.rows[1].id}:staffReading`]?.includes('negative')
    );

    // Unclosed FS at end (removing final FS leaves BS + IS without FS)
    const unclosed = removeObservationRow(sample, sample.rows[sample.rows.length - 1].id);
    const unclosedEval = evaluateLevellingDraft(unclosed);
    assert.equal(unclosedEval.result, null);
    assert.ok(unclosedEval.errorMessage);

    // Empty live cleared draft stays quiet until Calculate (strictRequired: true)
    const cleared = createClearedLevellingDraft();
    const quietLive = evaluateLevellingDraft(cleared, { strictRequired: false });
    assert.equal(quietLive.result, null);
    assert.equal(quietLive.errorMessage, null);

    const strictSubmit = evaluateLevellingDraft(cleared, { strictRequired: true });
    assert.equal(strictSubmit.result, null);
    assert.ok(strictSubmit.errorMessage?.includes('Starting Benchmark RL'));
  });

  it('4. Closure states cover OPEN_RUN, TOLERANCE_NOT_SPECIFIED, WITHIN_TOLERANCE, EXCEEDS_TOLERANCE', () => {
    const base = createSampleLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES);

    // OPEN_RUN when knownClosingRl is blank
    const openEval = evaluateLevellingDraft({ ...base, knownClosingRl: '' });
    assert.equal(openEval.result?.closure.closureStatus, LevellingClosureStatus.OPEN_RUN);
    assert.equal(openEval.result?.closure.isClosedRun, false);

    // TOLERANCE_NOT_SPECIFIED when closed but toleranceMode is NONE
    const noTolEval = evaluateLevellingDraft({ ...base, toleranceMode: 'NONE' });
    assert.equal(
      noTolEval.result?.closure.closureStatus,
      LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED
    );
    assert.equal(noTolEval.result?.closure.isWithinTolerance, null);

    // WITHIN_TOLERANCE on sample (closingError = +0.005 m vs k*sqrt(0.5) ~ 0.01697 m)
    const withinEval = evaluateLevellingDraft(base);
    assert.equal(
      withinEval.result?.closure.closureStatus,
      LevellingClosureStatus.WITHIN_TOLERANCE
    );

    // EXCEEDS_TOLERANCE with tiny fixed limit 0.001 m
    const exceedsEval = evaluateLevellingDraft({
      ...base,
      toleranceMode: 'FIXED',
      toleranceValue: '0.001',
    });
    assert.equal(
      exceedsEval.result?.closure.closureStatus,
      LevellingClosureStatus.EXCEEDS_TOLERANCE
    );
  });

  it('5. Supports PROPORTIONAL_DISTANCE, EQUAL_STATION, IS_ADJUSTED_BY_SETUP_HI warning, and refuses Open-Run adjustment', () => {
    const sample = createSampleLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES);

    // Proportional Distance Adjustment
    const propEval = evaluateLevellingDraft({
      ...sample,
      adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
    });
    assert.equal(propEval.adjustmentError, null);
    assert.ok(propEval.result?.adjustment);
    const directProp = adjustLevelling(
      calculateLevelling(propEval.input!),
      LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
      1e-6
    );
    assert.deepEqual(propEval.result.adjustment, directProp);
    assert.equal(propEval.result.adjustment.adjustmentVerified, true);

    // Equal Station Adjustment
    const equalEval = evaluateLevellingDraft({
      ...sample,
      adjustmentMethod: LevellingAdjustmentMethod.EQUAL_STATION,
    });
    assert.equal(equalEval.adjustmentError, null);
    assert.ok(equalEval.result?.adjustment);
    assert.equal(equalEval.result.adjustment.adjustmentVerified, true);

    // Intermediate Sight without chainage triggers explicit IS_ADJUSTED_BY_SETUP_HI warning
    const noIsChDraft = updateObservationRow(sample, sample.rows[1].id, {
      chainage: '',
      sightDistance: '',
    });
    const isWarnEval = evaluateLevellingDraft({
      ...noIsChDraft,
      adjustmentMethod: LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
    });
    assert.ok(isWarnEval.result?.adjustment);
    assert.ok(
      isWarnEval.result.adjustment.warnings.some(
        (w) => w.code === 'IS_ADJUSTED_BY_SETUP_HI'
      )
    );

    // Open-run adjustment refusal keeps unadjusted RLs visible and returns adjustmentError
    const openAdjEval = evaluateLevellingDraft({
      ...sample,
      knownClosingRl: '',
      adjustmentMethod: LevellingAdjustmentMethod.EQUAL_STATION,
    });
    assert.ok(openAdjEval.result);
    assert.equal(openAdjEval.result.adjustment, null);
    assert.ok(openAdjEval.adjustmentError?.includes('open levelling run'));
  });

  it('6. LevellingScreen renders method-specific field book columns, checks, and responsive mobile cards', () => {
    const htmlHi = renderToStaticMarkup(
      React.createElement(LevellingScreen, { preferences: DEFAULT_PREFERENCES })
    );
    assert.ok(htmlHi.includes('Levelling Computation'));
    assert.ok(htmlHi.includes('Digital Levelling Field Book'));
    assert.ok(htmlHi.includes('Height of Instrument (HI)'));
    assert.ok(htmlHi.includes('HI (m)'));
    assert.ok(htmlHi.includes('Arithmetic Check Passed'));
    assert.ok(htmlHi.includes('md:hidden'));
    assert.ok(htmlHi.includes('Compute Reduced Levels'));
    assert.ok(htmlHi.includes('BM1'));
    assert.ok(htmlHi.includes('TP1'));
    assert.ok(htmlHi.includes('BM2'));

    // Also test formatting parity with Phase 1 formatter
    const sample = evaluateLevellingDraft(
      createSampleLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES)
    );
    assert.ok(sample.result);
    const fmt = formatLevellingResult(sample.result, { rlPrecision: 4 });
    assert.ok(htmlHi.includes(fmt.finalRl));
  });

  it('7. LevellingProfileSvg plots only chainaged stations and degrades honestly when < 2 points have chainages', () => {
    const sample = createSampleLevellingDraft(LevellingMethod.HI, LevellingUnit.METRES);
    // Clear chainages/sight distances from CH+080 and CH+350 -> 4 of 6 ground points? Actually 4 unique stations (BM1, TP1, BM2) vs CH+080/CH+350 omitted
    let partialDraft = updateObservationRow(sample, sample.rows[1].id, {
      chainage: '',
      sightDistance: '',
    });
    partialDraft = updateObservationRow(partialDraft, partialDraft.rows[4].id, {
      chainage: '',
      sightDistance: '',
    });
    const partialEval = evaluateLevellingDraft(partialDraft);
    assert.ok(partialEval.result);

    const partialSvg = renderToStaticMarkup(
      React.createElement(LevellingProfileSvg, {
        result: partialEval.result,
        distancePrecision: 3,
      })
    );
    assert.ok(partialSvg.includes('<svg'));
    assert.ok(partialSvg.includes('omitted'));

    // Clear ALL chainages and sight distances -> unavailable message, never fabricated distances
    let noDistDraft: LevellingDraft = {
      ...partialDraft,
      toleranceMode: 'NONE',
    };
    for (const row of noDistDraft.rows) {
      noDistDraft = updateObservationRow(noDistDraft, row.id, {
        chainage: '',
        sightDistance: '',
      });
    }
    const noDistEval = evaluateLevellingDraft(noDistDraft);
    assert.equal(noDistEval.errorMessage, null);
    assert.ok(noDistEval.result);

    const unavailableHtml = renderToStaticMarkup(
      React.createElement(LevellingProfileSvg, {
        result: noDistEval.result,
        distancePrecision: 3,
      })
    );
    assert.ok(!unavailableHtml.includes('<svg'));
    assert.ok(unavailableHtml.includes('Missing chainages are never fabricated'));
  });

  it('8. ToolsScreen & QuickCalcModal expose Module 12 Levelling Computation as Ready', () => {
    const toolsHtml = renderToStaticMarkup(
      React.createElement(ToolsScreen, { onOpenModule: () => {} })
    );
    assert.ok(toolsHtml.includes('13 active · 0 in development'));
    assert.ok(toolsHtml.includes('Module 12 · Ready'));
    assert.ok(toolsHtml.includes('Levelling Computation'));
    assert.ok(!toolsHtml.includes('Module 12 · In Development'));
    assert.ok(toolsHtml.includes('Module 13 · Ready'));
    assert.ok(!toolsHtml.includes('Module 13 · In Development'));

    const quickCalcHtml = renderToStaticMarkup(
      React.createElement(QuickCalcModal, {
        open: true,
        onClose: () => {},
        onSelectModule: () => {},
      })
    );
    assert.ok(quickCalcHtml.includes('Module 12'));
    assert.ok(quickCalcHtml.includes('Levelling Computation'));
  });
});
