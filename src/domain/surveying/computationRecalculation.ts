import {
  decimalToDms,
  dmsToDecimal,
  formatDms,
  formatQbDms,
  normalizeWcb,
  qbToWcb,
  validateAndNormalizeWcbInput,
  wcbToQb,
} from './angleMath.ts';
import { calculatePolygonArea } from './areaComputationMath.ts';
import { calculateCoordinates } from './coordinateMath.ts';
import { calculateCoordinateTransformation } from './coordinateTransformationMath.ts';
import { calculateDistanceAndBearing } from './distanceMath.ts';
import { calculateHorizontalCurve } from './horizontalCurveMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import { adjustLevelling, calculateLevelling } from './levellingMath.ts';
import {
  SettingOutCoordinateInput,
  SettingOutPolarInput,
  SettingOutResult,
  calculateSettingOutFromCoordinates,
  calculateSettingOutFromPolar,
} from './settingOutMath.ts';
import { calculateTraverseAdjustment } from './traverseAdjustmentMath.ts';
import { calculateSequentialTraverse } from './traverseMath.ts';
import {
  AngleFormat,
  BearingResult,
  BearingSystem,
  SavedComputation,
  SurveyValidationError,
} from './types.ts';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function recalculateBearingResult(rec: BearingResult): BearingResult {
  if (!rec || typeof rec !== 'object' || !isFiniteNumber(rec.decimalDegrees)) {
    throw new SurveyValidationError('Bearing record is missing finite angular values.');
  }

  if (rec.mode === 'WCB_TO_QB') {
    const rawWcb = rec.inputDms
      ? dmsToDecimal(rec.inputDms.degrees, rec.inputDms.minutes, rec.inputDms.seconds, {
          allowNegative: false,
        })
      : isFiniteNumber(rec.rawInputDecimal)
      ? rec.rawInputDecimal
      : rec.decimalDegrees;
    const wcb = validateAndNormalizeWcbInput(rawWcb);
    const qb = wcbToQb(wcb);
    const wcbDms = decimalToDms(wcb, 2);
    return {
      ...rec,
      decimalDegrees: wcb,
      normalizedWcbDegrees: wcb,
      normalizedWcbDms: wcbDms,
      qb,
      primaryValue: formatQbDms(qb),
    };
  }

  if (rec.mode === 'QB_TO_WCB') {
    let wcb: number;
    if (rec.inputQuadrant && (rec.inputDms || isFiniteNumber(rec.rawInputDecimal))) {
      const rawQb = rec.inputDms
        ? dmsToDecimal(rec.inputDms.degrees, rec.inputDms.minutes, rec.inputDms.seconds, {
            allowNegative: false,
          })
        : (rec.rawInputDecimal as number);
      wcb = qbToWcb(rec.inputQuadrant, rawQb);
    } else {
      const candidate = isFiniteNumber(rec.normalizedWcbDegrees)
        ? rec.normalizedWcbDegrees
        : rec.decimalDegrees;
      wcb = validateAndNormalizeWcbInput(candidate);
    }
    const wcbDms = decimalToDms(wcb, 2);
    const qb = wcbToQb(wcb);
    return {
      ...rec,
      decimalDegrees: wcb,
      normalizedWcbDegrees: wcb,
      normalizedWcbDms: wcbDms,
      qb,
      primaryValue: formatDms(wcbDms),
    };
  }

  if (rec.mode === 'DMS_TO_DD') {
    const dec = rec.inputDms
      ? dmsToDecimal(rec.inputDms.degrees, rec.inputDms.minutes, rec.inputDms.seconds, {
          allowNegative: true,
          isNegative: rec.inputDms.sign < 0,
        })
      : rec.decimalDegrees;
    const normalized = normalizeWcb(dec);
    return {
      ...rec,
      decimalDegrees: dec,
      normalizedWcbDegrees: normalized,
      normalizedWcbDms: decimalToDms(normalized, 2),
      qb: wcbToQb(normalized),
      primaryValue: `${formatFixedClean(dec, 6)}°`,
    };
  }

  if (rec.mode === 'DD_TO_DMS') {
    const dec = isFiniteNumber(rec.rawInputDecimal) ? rec.rawInputDecimal : rec.decimalDegrees;
    const dms = decimalToDms(dec, 2);
    const normalized = normalizeWcb(dec);
    return {
      ...rec,
      decimalDegrees: dec,
      normalizedWcbDegrees: normalized,
      normalizedWcbDms: decimalToDms(normalized, 2),
      qb: wcbToQb(normalized),
      primaryValue: formatDms(dms, 2),
    };
  }

  // NORMALIZE
  const raw = rec.inputDms
    ? dmsToDecimal(rec.inputDms.degrees, rec.inputDms.minutes, rec.inputDms.seconds, {
        allowNegative: true,
        isNegative: rec.inputDms.sign < 0,
      })
    : isFiniteNumber(rec.rawInputDecimal)
    ? rec.rawInputDecimal
    : rec.decimalDegrees;
  const normalized = normalizeWcb(raw);
  return {
    ...rec,
    decimalDegrees: raw,
    normalizedWcbDegrees: normalized,
    normalizedWcbDms: decimalToDms(normalized, 2),
    qb: wcbToQb(normalized),
    primaryValue: `${formatFixedClean(normalized, 6)}°`,
  };
}

/**
 * Deterministically recalculates authoritative Double-precision results from saved inputs
 * across all persisted surveying modules (Modules 1, 2, 3, 4, 5, 9, 10, 11, 12, 13).
 * Throws SurveyValidationError if source inputs are missing or mathematically invalid.
 */
export function recalculateSavedComputation(comp: SavedComputation): SavedComputation {
  switch (comp.type) {
    case 'COORDINATE': {
      const recalculated = calculateCoordinates({
        startStation: comp.result.startStation,
        targetStation: comp.result.targetStation,
        startEasting: comp.result.startEasting,
        startNorthing: comp.result.startNorthing,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: comp.result.wcbDegrees,
        distance: comp.result.distance,
      });
      return {
        ...comp,
        result: recalculated,
      };
    }
    case 'BEARING': {
      return {
        ...comp,
        result: recalculateBearingResult(comp.result),
      };
    }
    case 'DISTANCE': {
      const recalculated = calculateDistanceAndBearing({
        pointAName: comp.result.pointAName,
        pointBName: comp.result.pointBName,
        eastingA: comp.result.eastingA,
        northingA: comp.result.northingA,
        eastingB: comp.result.eastingB,
        northingB: comp.result.northingB,
      });
      return {
        ...comp,
        result: recalculated,
      };
    }
    case 'TRAVERSE': {
      const recalculated = calculateSequentialTraverse(comp.input);
      return {
        ...comp,
        result: recalculated,
      };
    }
    case 'TRAVERSE_ADJUSTMENT': {
      const recalculated = calculateTraverseAdjustment(comp.input);
      return {
        ...comp,
        result: recalculated,
      };
    }
    case 'TRANSFORMATION': {
      const recalculated = calculateCoordinateTransformation(comp.input);
      return {
        ...comp,
        result: recalculated,
      };
    }
    case 'AREA': {
      const recalculated = calculatePolygonArea(comp.input);
      return {
        ...comp,
        result: recalculated,
      };
    }
    case 'HORIZONTAL_CURVE': {
      const recalculated = calculateHorizontalCurve(comp.input);
      const cleanTitle = comp.title?.trim() || recalculated.curveName;
      return {
        ...comp,
        title: cleanTitle,
        input: {
          ...comp.input,
          curveName: cleanTitle,
        },
        result: {
          ...recalculated,
          curveName: cleanTitle,
        },
      };
    }
    case 'LEVELLING': {
      const baseResult = calculateLevelling({
        ...comp.input,
        adjustmentMethod: null,
      });
      let hydratedResult = baseResult;
      if (comp.input.adjustmentMethod) {
        const tol =
          typeof comp.adjustmentTolerance === 'number' &&
          Number.isFinite(comp.adjustmentTolerance) &&
          comp.adjustmentTolerance >= 0
            ? comp.adjustmentTolerance
            : typeof comp.input.arithmeticTolerance === 'number' &&
                Number.isFinite(comp.input.arithmeticTolerance) &&
                comp.input.arithmeticTolerance >= 0
              ? comp.input.arithmeticTolerance
              : 1e-6;
        const adjustment = adjustLevelling(baseResult, comp.input.adjustmentMethod, tol);
        hydratedResult = { ...baseResult, adjustment };
      }
      const cleanTitle =
        comp.title?.trim() ||
        comp.input.runName?.trim() ||
        hydratedResult.runName ||
        'Levelling Computation';
      return {
        ...comp,
        title: cleanTitle,
        input: {
          ...comp.input,
          runName: cleanTitle,
        },
        result: {
          ...hydratedResult,
          runName: cleanTitle,
        },
      };
    }
    case 'SETTING_OUT': {
      const recalculatedResult: SettingOutResult =
        'horizontalDistance' in comp.input
          ? calculateSettingOutFromPolar(comp.input as SettingOutPolarInput)
          : calculateSettingOutFromCoordinates(comp.input as SettingOutCoordinateInput);
      return {
        ...comp,
        result: recalculatedResult,
      };
    }
  }
}
