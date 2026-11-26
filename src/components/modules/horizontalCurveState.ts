import {
  AngleFormat,
  CurveChainageReference,
  HorizontalCurveInput,
  HorizontalCurveResult,
  SurveyValidationError,
  calculateHorizontalCurve,
  decimalToDms,
  dmsToDecimal,
  parseRequiredInteger,
  parseRequiredNumber,
} from '../../domain/surveying/index.ts';

export interface HorizontalCurveDraft {
  curveName: string;
  radius: string;
  angleFormat: AngleFormat;
  angleDecimal: string;
  dmsDeg: string;
  dmsMin: string;
  dmsSec: string;
  chainageReference: CurveChainageReference;
  referenceChainage: string;
}

export interface HorizontalCurveEvaluation {
  input: HorizontalCurveInput | null;
  result: HorizontalCurveResult | null;
  errorMessage: string | null;
}

export function createSampleHorizontalCurveDraft(
  defaultAngleFormat: AngleFormat = AngleFormat.DECIMAL
): HorizontalCurveDraft {
  return {
    curveName: 'Highway Curve C-01',
    radius: '300',
    angleFormat: defaultAngleFormat,
    angleDecimal: '36',
    dmsDeg: '36',
    dmsMin: '0',
    dmsSec: '0',
    chainageReference: CurveChainageReference.PI,
    referenceChainage: '1500.0000',
  };
}

export function createClearedHorizontalCurveDraft(
  angleFormat: AngleFormat = AngleFormat.DECIMAL,
  chainageReference: CurveChainageReference = CurveChainageReference.PI
): HorizontalCurveDraft {
  return {
    curveName: '',
    radius: '',
    angleFormat,
    angleDecimal: '',
    dmsDeg: '',
    dmsMin: '',
    dmsSec: '',
    chainageReference,
    referenceChainage: '',
  };
}

/**
 * Restores a HorizontalCurveDraft from a persisted HorizontalCurveInput without rounding
 * or losing Double precision in numeric inputs.
 */
export function createDraftFromHorizontalCurveInput(
  input: HorizontalCurveInput,
  fallbackTitle?: string
): HorizontalCurveDraft {
  const curveName = fallbackTitle?.trim() || input.curveName?.trim() || '';
  const radiusStr = Number.isFinite(input.radius) ? String(input.radius) : '';
  const refStation = input.chainageReference ?? CurveChainageReference.PI;
  const refChainageStr =
    typeof input.referenceChainage === 'number' && Number.isFinite(input.referenceChainage)
      ? String(input.referenceChainage)
      : '';

  if (input.angleFormat === AngleFormat.DMS && input.intersectionAngleDms) {
    const { degrees, minutes, seconds } = input.intersectionAngleDms;
    let decStr = '';
    try {
      const dec = dmsToDecimal(degrees, minutes, seconds, { allowNegative: false });
      decStr = String(dec);
    } catch {
      decStr = '';
    }
    return {
      curveName,
      radius: radiusStr,
      angleFormat: AngleFormat.DMS,
      angleDecimal: decStr,
      dmsDeg: String(degrees),
      dmsMin: String(minutes),
      dmsSec: String(seconds),
      chainageReference: refStation,
      referenceChainage: refChainageStr,
    };
  }

  const decAngle = input.intersectionAngleDecimal;
  let dmsDeg = '';
  let dmsMin = '';
  let dmsSec = '';
  if (typeof decAngle === 'number' && Number.isFinite(decAngle) && decAngle > 0 && decAngle < 180) {
    const dms = decimalToDms(decAngle, 6);
    dmsDeg = String(dms.degrees);
    dmsMin = String(dms.minutes);
    dmsSec = String(Number(dms.seconds.toFixed(6)));
  }

  return {
    curveName,
    radius: radiusStr,
    angleFormat: AngleFormat.DECIMAL,
    angleDecimal:
      typeof decAngle === 'number' && Number.isFinite(decAngle) ? String(decAngle) : '',
    dmsDeg,
    dmsMin,
    dmsSec,
    chainageReference: refStation,
    referenceChainage: refChainageStr,
  };
}

export function isDraftMissingRequiredFields(draft: HorizontalCurveDraft): boolean {
  if (!draft.radius.trim()) return true;
  if (draft.angleFormat === AngleFormat.DECIMAL) {
    return !draft.angleDecimal.trim();
  }
  return !draft.dmsDeg.trim() || !draft.dmsMin.trim() || !draft.dmsSec.trim();
}

export function evaluateHorizontalCurveDraft(
  draft: HorizontalCurveDraft,
  options?: { strictRequired?: boolean }
): HorizontalCurveEvaluation {
  const strict = options?.strictRequired ?? true;
  if (!strict && isDraftMissingRequiredFields(draft)) {
    return { input: null, result: null, errorMessage: null };
  }

  try {
    const radius = parseRequiredNumber(draft.radius, 'Curve radius (R)', 'radius');
    const trimmedRefCh = draft.referenceChainage.trim();
    const referenceChainage = trimmedRefCh
      ? parseRequiredNumber(trimmedRefCh, 'Reference chainage', 'referenceChainage')
      : null;

    if (draft.angleFormat === AngleFormat.DECIMAL) {
      const delta = parseRequiredNumber(
        draft.angleDecimal,
        'Intersection angle (Δ)',
        'intersectionAngle'
      );
      const input: HorizontalCurveInput = {
        curveName: draft.curveName,
        radius,
        angleFormat: AngleFormat.DECIMAL,
        intersectionAngleDecimal: delta,
        chainageReference: draft.chainageReference,
        referenceChainage,
      };
      const result = calculateHorizontalCurve(input);
      return { input, result, errorMessage: null };
    }

    const degrees = parseRequiredInteger(draft.dmsDeg, 'Intersection angle degrees', 'degrees');
    const minutes = parseRequiredInteger(draft.dmsMin, 'Intersection angle minutes', 'minutes');
    const seconds = parseRequiredNumber(draft.dmsSec, 'Intersection angle seconds', 'seconds');
    const input: HorizontalCurveInput = {
      curveName: draft.curveName,
      radius,
      angleFormat: AngleFormat.DMS,
      intersectionAngleDms: { degrees, minutes, seconds },
      chainageReference: draft.chainageReference,
      referenceChainage,
    };
    const result = calculateHorizontalCurve(input);
    return { input, result, errorMessage: null };
  } catch (err) {
    if (err instanceof SurveyValidationError) {
      return { input: null, result: null, errorMessage: err.message };
    }
    return {
      input: null,
      result: null,
      errorMessage: 'Unable to compute horizontal curve. Please verify all numeric inputs.',
    };
  }
}

export function switchHorizontalCurveAngleFormat(
  draft: HorizontalCurveDraft,
  nextFormat: AngleFormat
): HorizontalCurveDraft {
  if (draft.angleFormat === nextFormat) return draft;

  if (nextFormat === AngleFormat.DMS) {
    const raw = Number(draft.angleDecimal.trim());
    if (draft.angleDecimal.trim() && Number.isFinite(raw) && raw > 0 && raw < 180) {
      const dms = decimalToDms(raw, 4);
      const secText = String(Number(dms.seconds.toFixed(4)));
      return {
        ...draft,
        angleFormat: AngleFormat.DMS,
        dmsDeg: String(dms.degrees),
        dmsMin: String(dms.minutes),
        dmsSec: secText,
      };
    }
    return { ...draft, angleFormat: AngleFormat.DMS };
  }

  try {
    if (draft.dmsDeg.trim() && draft.dmsMin.trim() && draft.dmsSec.trim()) {
      const d = Number(draft.dmsDeg.trim());
      const m = Number(draft.dmsMin.trim());
      const s = Number(draft.dmsSec.trim());
      if (Number.isInteger(d) && Number.isInteger(m) && Number.isFinite(s)) {
        const dec = dmsToDecimal(d, m, s, { allowNegative: false });
        return {
          ...draft,
          angleFormat: AngleFormat.DECIMAL,
          angleDecimal: String(Number(dec.toFixed(8))),
        };
      }
    }
  } catch {
    // Preserve previous decimal input if current DMS fields are out of range
  }
  return { ...draft, angleFormat: AngleFormat.DECIMAL };
}
