import { decimalToDms, degToRad, radToDeg } from './angleMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import {
  ParameterEstimationMode,
  SurveyValidationError,
  TransformAdditionalPointInput,
  TransformControlPointInput,
  TransformResidualRow,
  TransformationAccuracyStats,
  TransformationInput,
  TransformationMethod,
  TransformationMethodInfo,
  TransformationParameters,
  TransformationResult,
  TransformedPointRow,
} from './types.ts';

export const COORDINATE_TRANSFORMATION_SCOPE_DISCLAIMER =
  '2D planar coordinate transformation only (local/site/grid Cartesian plane). Does NOT perform geodetic datum shifts, ellipsoid conversions, geoid undulation modeling, or map projection reprojections (e.g. Geographic ↔ UTM) unless explicit projection/datum formulas are applied.';

export const TRANSFORMATION_METHOD_INFO: Record<
  TransformationMethod,
  TransformationMethodInfo
> = {
  [TransformationMethod.HELMERT_SIMILARITY]: {
    method: TransformationMethod.HELMERT_SIMILARITY,
    title: '2D Helmert Similarity (Conformal, 4-Parameter)',
    shortTitle: '2D Helmert (Similarity)',
    parameterCount: 4,
    minControlPoints: 2,
    equations: [
      "E' = T_E + a·E − b·N    where a = s·cos(θ), b = s·sin(θ)",
      "N' = T_N + b·E + a·N    with uniform scale s = √(a² + b²) and CCW rotation θ = atan2(b, a)",
    ],
    requiredParametersSummary:
      '4 parameters: Easting shift T_E, Northing shift T_N, uniform scale factor s, and rotation angle θ (or a, b).',
    degreesOfFreedomFormula: 'DOF = 2n − 4 (minimum 2 non-coincident control pairs for exact solution; n ≥ 3 for redundancy).',
    assumptions:
      'Both coordinate systems are orthogonal, isotropic, and planar. Preserves shapes and interior angles while applying uniform scale, rotation, and translation.',
    limitations:
      'Does not model differential Easting/Northing scale distortion or axis shear. With n = 2 points (DOF = 0), fit is exact and cannot detect blunders.',
  },
  [TransformationMethod.AFFINE_2D]: {
    method: TransformationMethod.AFFINE_2D,
    title: '2D Affine Transformation (6-Parameter)',
    shortTitle: '2D Affine (6-Param)',
    parameterCount: 6,
    minControlPoints: 3,
    equations: [
      "E' = a_0 + a_1·E + a_2·N",
      "N' = b_0 + b_1·E + b_2·N",
    ],
    requiredParametersSummary:
      '6 parameters: translations a_0, b_0 and linear coefficients a_1, a_2, b_1, b_2 (capturing s_E, s_N, rotation, and non-orthogonality/shear).',
    degreesOfFreedomFormula: 'DOF = 2n − 6 (minimum 3 non-collinear control pairs; n ≥ 4 for redundancy).',
    assumptions:
      'Maps straight lines to straight lines and parallel lines to parallel lines while allowing independent E/N scales and axis skew (e.g., paper map shrinkage or directional grid distortion).',
    limitations:
      'Requires non-collinear control geometry spanning 2D area. Does not preserve angles or shape similarity, and does not correct non-linear lens or curved earth projection distortion.',
  },
  [TransformationMethod.RIGID_TRANSLATION_ROTATION]: {
    method: TransformationMethod.RIGID_TRANSLATION_ROTATION,
    title: '2D Rigid Euclidean (Translation + Rotation, 3-Parameter)',
    shortTitle: 'Rigid T + R (No Scale)',
    parameterCount: 3,
    minControlPoints: 2,
    equations: [
      "E' = T_E + cos(θ)·E − sin(θ)·N",
      "N' = T_N + sin(θ)·E + cos(θ)·N    (scale fixed at s = 1.00000000 exact)",
    ],
    requiredParametersSummary:
      '3 parameters: Easting translation T_E, Northing translation T_N, and counter-clockwise rotation angle θ (scale locked at 1).',
    degreesOfFreedomFormula: 'DOF = 2n − 3 (minimum 2 distinct control pairs; n ≥ 2 gives DOF ≥ 1).',
    assumptions:
      'Source and target frames share identical linear scale (1:1). Distances and angles remain strictly invariant.',
    limitations:
      'Unsuitable when ground-to-grid scale factors or unit discrepancies exist; residuals will grow proportionally with distance from the centroid.',
  },
  [TransformationMethod.TRANSLATION_ONLY]: {
    method: TransformationMethod.TRANSLATION_ONLY,
    title: '2D Coordinate Translation (Shift Only, 2-Parameter)',
    shortTitle: 'Translation Only',
    parameterCount: 2,
    minControlPoints: 1,
    equations: [
      "E' = E + ΔE",
      "N' = N + ΔN",
    ],
    requiredParametersSummary:
      '2 parameters: constant Easting shift ΔE and Northing shift ΔN (weighted mean shift from control pairs or direct entry).',
    degreesOfFreedomFormula: 'DOF = 2n − 2 (minimum 1 control pair; n ≥ 2 for redundancy).',
    assumptions:
      'Source and target coordinate axes are strictly parallel (θ = 0°) with identical scale (s = 1).',
    limitations:
      'Unsuitable whenever any grid azimuth rotation or scale difference exists between frames.',
  },
  [TransformationMethod.ROTATION_ONLY]: {
    method: TransformationMethod.ROTATION_ONLY,
    title: '2D Coordinate Rotation Around Pivot (1-Parameter)',
    shortTitle: 'Rotation Only',
    parameterCount: 1,
    minControlPoints: 1,
    equations: [
      "E' = E_0 + (E − E_0)·cos(θ) − (N − N_0)·sin(θ)",
      "N' = N_0 + (E − E_0)·sin(θ) + (N − N_0)·cos(θ)",
    ],
    requiredParametersSummary:
      '1 estimated parameter: CCW rotation angle θ around known pivot (E_0, N_0) (default origin (0, 0) or station pivot).',
    degreesOfFreedomFormula: 'DOF = 2n − 1 (minimum 1 non-pivot control pair; estimation solves Procrustes angle around pivot).',
    assumptions:
      'Frames share identical scale (s = 1) and coincide exactly at pivot (E_0, N_0) with pure angular rotation θ.',
    limitations:
      'Unsuitable if an unknown translation exists away from the specified pivot or if scale ≠ 1.',
  },
};

function sanitizeZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-14 ? 0 : value;
}

function validateFinite(value: number, label: string, field?: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new SurveyValidationError(`${label} must be a finite number.`, field);
  }
  return value;
}

function normalizeSignedDegrees(deg: number): number {
  let wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
  if (Object.is(wrapped, -0) || Math.abs(wrapped) < 1e-13) wrapped = 0;
  return wrapped;
}

function formatLinearEq(offset: number, cE: number, cN: number, outName: string): string {
  const cEStr = `${formatFixedClean(cE, 8)}·E`;
  const cNPart =
    cN >= 0
      ? `+ ${formatFixedClean(cN, 8)}·N`
      : `− ${formatFixedClean(Math.abs(cN), 8)}·N`;
  return `${outName} = ${formatFixedClean(offset, 4)} + (${cEStr} ${cNPart})`;
}

interface CovarianceCondition {
  ratio: number | null;
  det: number;
  sumU2: number;
  sumV2: number;
  sumUV: number;
}

function computeCenteredCovariance(
  points: Array<{ u: number; v: number; w: number }>
): CovarianceCondition {
  let sumU2 = 0;
  let sumV2 = 0;
  let sumUV = 0;
  for (const p of points) {
    sumU2 += p.w * p.u * p.u;
    sumV2 += p.w * p.v * p.v;
    sumUV += p.w * p.u * p.v;
  }
  const trace = sumU2 + sumV2;
  const det = sumU2 * sumV2 - sumUV * sumUV;
  if (trace <= 1e-14) {
    return { ratio: 0, det, sumU2, sumV2, sumUV };
  }
  const disc = Math.sqrt(Math.max(0, (sumU2 - sumV2) * (sumU2 - sumV2) + 4 * sumUV * sumUV));
  const lambdaMax = 0.5 * (trace + disc);
  const lambdaMin = Math.max(0, 0.5 * (trace - disc));
  const ratio = lambdaMax > 1e-14 ? lambdaMin / lambdaMax : 0;
  return { ratio, det, sumU2, sumV2, sumUV };
}

function solveHelmertCore(
  pts: Array<{ u: number; v: number; U: number; V: number; w: number }>
): { a: number; b: number; denom: number } {
  let denom = 0;
  let numA = 0;
  let numB = 0;
  for (const p of pts) {
    denom += p.w * (p.u * p.u + p.v * p.v);
    numA += p.w * (p.u * p.U + p.v * p.V);
    numB += p.w * (p.u * p.V - p.v * p.U);
  }
  if (denom <= 1e-12) {
    throw new SurveyValidationError(
      'Degenerate control geometry: all source control points are coincident (zero spread).',
      'controlPoints'
    );
  }
  return { a: numA / denom, b: numB / denom, denom };
}

export function calculateCoordinateTransformation(
  input: TransformationInput
): TransformationResult {
  const name = (input.transformationName ?? '').trim() || 'Coordinate Transformation';
  const method = input.method;
  const info = TRANSFORMATION_METHOD_INFO[method];
  if (!info) {
    throw new SurveyValidationError('Unsupported transformation method.', 'method');
  }
  const estimationMode =
    input.estimationMode ?? ParameterEstimationMode.ESTIMATE_FROM_CONTROL;

  const warnings: string[] = [];

  // Validate control points
  const parsedControls = (input.controlPoints ?? []).map((cp, idx) => {
    const label = cp.pointId.trim() || `CP-${idx + 1}`;
    const srcE = validateFinite(cp.sourceEasting, `${label} Source Easting`, 'controlPoints');
    const srcN = validateFinite(cp.sourceNorthing, `${label} Source Northing`, 'controlPoints');
    const tgtE = validateFinite(cp.targetEasting, `${label} Target Easting`, 'controlPoints');
    const tgtN = validateFinite(cp.targetNorthing, `${label} Target Northing`, 'controlPoints');
    let weight = 1;
    if (cp.weight !== undefined && cp.weight !== null) {
      validateFinite(cp.weight, `${label} Weight`, 'controlPoints');
      if (cp.weight <= 0) {
        throw new SurveyValidationError(
          `Weight for control point "${label}" must be strictly positive (> 0).`,
          'controlPoints'
        );
      }
      weight = cp.weight;
    }
    return {
      pointId: label,
      sourceEasting: srcE,
      sourceNorthing: srcN,
      targetEasting: tgtE,
      targetNorthing: tgtN,
      weight,
    };
  });

  // Validate additional points
  const parsedAdditional = (input.additionalPoints ?? []).map((pt, idx) => {
    const label = pt.pointId.trim() || `PT-${idx + 1}`;
    const srcE = validateFinite(pt.sourceEasting, `${label} Source Easting`, 'additionalPoints');
    const srcN = validateFinite(pt.sourceNorthing, `${label} Source Northing`, 'additionalPoints');
    return { pointId: label, sourceEasting: srcE, sourceNorthing: srcN };
  });

  if (
    estimationMode === ParameterEstimationMode.DIRECT_PARAMETERS &&
    parsedControls.length === 0 &&
    parsedAdditional.length === 0
  ) {
    throw new SurveyValidationError(
      'Enter at least one point to transform or control check point.',
      'additionalPoints'
    );
  }

  // Check duplicate control IDs or near-coincident source points
  const seenIds = new Set<string>();
  for (const cp of parsedControls) {
    const key = cp.pointId.toLowerCase();
    if (seenIds.has(key)) {
      warnings.push(`Duplicate control point ID detected: "${cp.pointId}".`);
    }
    seenIds.add(key);
  }
  for (let i = 0; i < parsedControls.length; i++) {
    for (let j = i + 1; j < parsedControls.length; j++) {
      const dx = parsedControls[i].sourceEasting - parsedControls[j].sourceEasting;
      const dy = parsedControls[i].sourceNorthing - parsedControls[j].sourceNorthing;
      if (Math.hypot(dx, dy) < 0.01) {
        warnings.push(
          `Control points "${parsedControls[i].pointId}" and "${parsedControls[j].pointId}" are nearly coincident (< 0.01 m apart), weakening geometry.`
        );
      }
    }
  }

  let a0 = 0;
  let a1 = 1;
  let a2 = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 1;
  let pivotEasting = validateFinite(input.pivotEasting ?? 0, 'Pivot Easting', 'pivotEasting');
  let pivotNorthing = validateFinite(input.pivotNorthing ?? 0, 'Pivot Northing', 'pivotNorthing');
  let geometryConditionRatio: number | null = null;

  const weightedLeastSquares =
    estimationMode === ParameterEstimationMode.ESTIMATE_FROM_CONTROL &&
    parsedControls.some((c) => Math.abs(c.weight - 1) > 1e-12);

  if (estimationMode === ParameterEstimationMode.ESTIMATE_FROM_CONTROL) {
    if (parsedControls.length < info.minControlPoints) {
      throw new SurveyValidationError(
        `${info.shortTitle} requires at least ${info.minControlPoints} control point pair(s); received ${parsedControls.length}.`,
        'controlPoints'
      );
    }

    const totalWeight = parsedControls.reduce((acc, p) => acc + p.weight, 0);
    const meanSrcE =
      parsedControls.reduce((acc, p) => acc + p.weight * p.sourceEasting, 0) / totalWeight;
    const meanSrcN =
      parsedControls.reduce((acc, p) => acc + p.weight * p.sourceNorthing, 0) / totalWeight;
    const meanTgtE =
      parsedControls.reduce((acc, p) => acc + p.weight * p.targetEasting, 0) / totalWeight;
    const meanTgtN =
      parsedControls.reduce((acc, p) => acc + p.weight * p.targetNorthing, 0) / totalWeight;

    const centered = parsedControls.map((p) => ({
      u: p.sourceEasting - meanSrcE,
      v: p.sourceNorthing - meanSrcN,
      U: p.targetEasting - meanTgtE,
      V: p.targetNorthing - meanTgtN,
      w: p.weight,
    }));

    const cov = computeCenteredCovariance(centered);
    geometryConditionRatio = cov.ratio;

    if (method === TransformationMethod.TRANSLATION_ONLY) {
      a1 = 1;
      a2 = 0;
      b1 = 0;
      b2 = 1;
      a0 = meanTgtE - meanSrcE;
      b0 = meanTgtN - meanSrcN;

      // Suitability check: if >= 2 non-coincident points show rotation or scale mismatch
      if (parsedControls.length >= 2 && cov.sumU2 + cov.sumV2 > 1e-12) {
        const helmertCheck = solveHelmertCore(centered);
        const hRot = Math.abs(normalizeSignedDegrees(radToDeg(Math.atan2(helmertCheck.b, helmertCheck.a))));
        const hScale = Math.hypot(helmertCheck.a, helmertCheck.b);
        if (hRot > 0.05 || Math.abs(hScale - 1) > 0.001) {
          warnings.push(
            `Model suitability notice: Control data exhibits ~${formatFixedClean(
              hRot,
              4
            )}° rotation and scale ${formatFixedClean(
              hScale,
              6
            )}. Pure translation cannot remove rotational/scale discrepancies; consider Rigid T+R or 2D Helmert Similarity.`
          );
        }
      }
    } else if (method === TransformationMethod.ROTATION_ONLY) {
      let cSum = 0;
      let sSum = 0;
      let spreadPivot = 0;
      for (const p of parsedControls) {
        const dx = p.sourceEasting - pivotEasting;
        const dy = p.sourceNorthing - pivotNorthing;
        const dX = p.targetEasting - pivotEasting;
        const dY = p.targetNorthing - pivotNorthing;
        spreadPivot += p.weight * (dx * dx + dy * dy);
        cSum += p.weight * (dx * dX + dy * dY);
        sSum += p.weight * (dx * dY - dy * dX);
      }
      if (spreadPivot <= 1e-12 || Math.hypot(cSum, sSum) <= 1e-12) {
        throw new SurveyValidationError(
          'Degenerate control geometry for Rotation Only: control points coincide with the rotation pivot or collapse vector sums to zero.',
          'controlPoints'
        );
      }
      const thetaRad = Math.atan2(sSum, cSum);
      const cosT = Math.cos(thetaRad);
      const sinT = Math.sin(thetaRad);
      a1 = cosT;
      a2 = -sinT;
      b1 = sinT;
      b2 = cosT;
      a0 = pivotEasting - (cosT * pivotEasting - sinT * pivotNorthing);
      b0 = pivotNorthing - (sinT * pivotEasting + cosT * pivotNorthing);

      // Check if an unmodeled translation shift exists
      if (parsedControls.length >= 2 && cov.sumU2 + cov.sumV2 > 1e-12) {
        const helmertCheck = solveHelmertCore(centered);
        const shiftE =
          meanTgtE - (helmertCheck.a * meanSrcE - helmertCheck.b * meanSrcN) - a0;
        const shiftN =
          meanTgtN - (helmertCheck.b * meanSrcE + helmertCheck.a * meanSrcN) - b0;
        if (Math.hypot(shiftE, shiftN) > 0.05) {
          warnings.push(
            `Model suitability notice: Residual centroid offset (${formatFixedClean(
              Math.hypot(shiftE, shiftN),
              3
            )} m) suggests a translation exists relative to pivot (${formatFixedClean(
              pivotEasting,
              2
            )}, ${formatFixedClean(pivotNorthing, 2)}). Consider Rigid Translation + Rotation.`
          );
        }
      }
    } else if (method === TransformationMethod.RIGID_TRANSLATION_ROTATION) {
      let cSum = 0;
      let sSum = 0;
      let denom = 0;
      for (const p of centered) {
        denom += p.w * (p.u * p.u + p.v * p.v);
        cSum += p.w * (p.u * p.U + p.v * p.V);
        sSum += p.w * (p.u * p.V - p.v * p.U);
      }
      if (denom <= 1e-12 || Math.hypot(cSum, sSum) <= 1e-12) {
        throw new SurveyValidationError(
          'Degenerate control geometry: source or target control coordinates collapse to a single point (rotation is indeterminate).',
          'controlPoints'
        );
      }
      const thetaRad = Math.atan2(sSum, cSum);
      const cosT = Math.cos(thetaRad);
      const sinT = Math.sin(thetaRad);
      a1 = cosT;
      a2 = -sinT;
      b1 = sinT;
      b2 = cosT;
      a0 = meanTgtE - (cosT * meanSrcE - sinT * meanSrcN);
      b0 = meanTgtN - (sinT * meanSrcE + cosT * meanSrcN);

      const impliedScale = Math.hypot(cSum / denom, sSum / denom);
      if (Math.abs(impliedScale - 1) > 0.0005) {
        warnings.push(
          `Scale discrepancy detected (implied Helmert scale s = ${formatFixedClean(
            impliedScale,
            7
          )}, ${formatFixedClean((impliedScale - 1) * 1e6, 1)} ppm). Rigid T+R locks scale = 1.0; consider 2D Helmert Similarity if scale correction is appropriate.`
        );
      }
    } else if (method === TransformationMethod.HELMERT_SIMILARITY) {
      const { a, b } = solveHelmertCore(centered);
      const scale = Math.hypot(a, b);
      if (scale <= 1e-12) {
        throw new SurveyValidationError(
          'Degenerate target control coordinates: all target control points map to a single point (scale ≈ 0).',
          'controlPoints'
        );
      }
      a1 = a;
      a2 = -b;
      b1 = b;
      b2 = a;
      a0 = meanTgtE - (a * meanSrcE - b * meanSrcN);
      b0 = meanTgtN - (b * meanSrcE + a * meanSrcN);

      if (Math.abs(scale - 1) > 0.05) {
        warnings.push(
          `Large scale factor detected (s = ${formatFixedClean(
            scale,
            6
          )}). Verify source and target coordinate units match (e.g., metres vs. feet) or check for mis-entered coordinates.`
        );
      }
    } else if (method === TransformationMethod.AFFINE_2D) {
      if (cov.det <= 0 || (cov.ratio !== null && cov.ratio < 1e-8)) {
        throw new SurveyValidationError(
          'Degenerate (collinear) control point geometry: 2D Affine requires at least 3 non-collinear points spanning both dimensions.',
          'controlPoints'
        );
      }
      let suU = 0;
      let svU = 0;
      let suV = 0;
      let svV = 0;
      for (const p of centered) {
        suU += p.w * p.u * p.U;
        svU += p.w * p.v * p.U;
        suV += p.w * p.u * p.V;
        svV += p.w * p.v * p.V;
      }
      a1 = (cov.sumV2 * suU - cov.sumUV * svU) / cov.det;
      a2 = (-cov.sumUV * suU + cov.sumU2 * svU) / cov.det;
      b1 = (cov.sumV2 * suV - cov.sumUV * svV) / cov.det;
      b2 = (-cov.sumUV * suV + cov.sumU2 * svV) / cov.det;

      a0 = meanTgtE - a1 * meanSrcE - a2 * meanSrcN;
      b0 = meanTgtN - b1 * meanSrcE - b2 * meanSrcN;

      const detAffine = a1 * b2 - a2 * b1;
      if (Math.abs(detAffine) <= 1e-9) {
        throw new SurveyValidationError(
          'Degenerate target geometry: estimated 2D Affine transformation is singular (collapsed target points).',
          'controlPoints'
        );
      }
      if (detAffine < 0) {
        warnings.push(
          'Negative Affine determinant detected (coordinate axis reflection / handedness flip). Verify Easting/Northing column order in source vs. target!'
        );
      }
      if (cov.ratio !== null && cov.ratio < 0.01) {
        warnings.push(
          `Weak/elongated control geometry (eigenvalue spread ratio = ${cov.ratio.toExponential(
            2
          )}). Adding control points across the perpendicular direction improves 2D Affine stability.`
        );
      }
    }
  } else {
    // DIRECT_PARAMETERS mode
    const dp = input.directParameters ?? {};
    if (method === TransformationMethod.TRANSLATION_ONLY) {
      a0 = validateFinite(dp.translationE ?? 0, 'Easting Translation ΔE', 'directParameters');
      b0 = validateFinite(dp.translationN ?? 0, 'Northing Translation ΔN', 'directParameters');
      a1 = 1;
      a2 = 0;
      b1 = 0;
      b2 = 1;
    } else if (method === TransformationMethod.ROTATION_ONLY) {
      const deg = validateFinite(
        dp.rotationAngleDegrees ?? 0,
        'Rotation Angle θ',
        'directParameters'
      );
      pivotEasting = validateFinite(
        dp.pivotEasting ?? pivotEasting,
        'Pivot Easting E₀',
        'directParameters'
      );
      pivotNorthing = validateFinite(
        dp.pivotNorthing ?? pivotNorthing,
        'Pivot Northing N₀',
        'directParameters'
      );
      const rad = degToRad(deg);
      const cosT = Math.cos(rad);
      const sinT = Math.sin(rad);
      a1 = cosT;
      a2 = -sinT;
      b1 = sinT;
      b2 = cosT;
      a0 = pivotEasting - (cosT * pivotEasting - sinT * pivotNorthing);
      b0 = pivotNorthing - (sinT * pivotEasting + cosT * pivotNorthing);
    } else if (method === TransformationMethod.RIGID_TRANSLATION_ROTATION) {
      a0 = validateFinite(dp.translationE ?? 0, 'Easting Shift T_E', 'directParameters');
      b0 = validateFinite(dp.translationN ?? 0, 'Northing Shift T_N', 'directParameters');
      const deg = validateFinite(
        dp.rotationAngleDegrees ?? 0,
        'Rotation Angle θ',
        'directParameters'
      );
      const rad = degToRad(deg);
      a1 = Math.cos(rad);
      a2 = -Math.sin(rad);
      b1 = Math.sin(rad);
      b2 = Math.cos(rad);
    } else if (method === TransformationMethod.HELMERT_SIMILARITY) {
      a0 = validateFinite(dp.translationE ?? 0, 'Easting Shift T_E', 'directParameters');
      b0 = validateFinite(dp.translationN ?? 0, 'Northing Shift T_N', 'directParameters');
      const deg = validateFinite(
        dp.rotationAngleDegrees ?? 0,
        'Rotation Angle θ',
        'directParameters'
      );
      const s = validateFinite(dp.scaleFactor ?? 1, 'Scale Factor s', 'directParameters');
      if (s <= 0) {
        throw new SurveyValidationError('Scale factor s must be positive (> 0).', 'directParameters');
      }
      const rad = degToRad(deg);
      const a = s * Math.cos(rad);
      const b = s * Math.sin(rad);
      a1 = a;
      a2 = -b;
      b1 = b;
      b2 = a;
    } else if (method === TransformationMethod.AFFINE_2D) {
      a0 = validateFinite(dp.affineA0 ?? 0, 'Affine a_0', 'directParameters');
      a1 = validateFinite(dp.affineA1 ?? 1, 'Affine a_1', 'directParameters');
      a2 = validateFinite(dp.affineA2 ?? 0, 'Affine a_2', 'directParameters');
      b0 = validateFinite(dp.affineB0 ?? 0, 'Affine b_0', 'directParameters');
      b1 = validateFinite(dp.affineB1 ?? 0, 'Affine b_1', 'directParameters');
      b2 = validateFinite(dp.affineB2 ?? 1, 'Affine b_2', 'directParameters');
      if (Math.abs(a1 * b2 - a2 * b1) <= 1e-12) {
        throw new SurveyValidationError(
          'Affine matrix (a_1·b_2 − a_2·b_1) cannot be zero (singular transformation).',
          'directParameters'
        );
      }
    }
  }

  // Geometric parameter summary
  const scaleE = Math.hypot(a1, b1);
  const scaleN = Math.hypot(a2, b2);
  const scaleFactor =
    method === TransformationMethod.AFFINE_2D ? 0.5 * (scaleE + scaleN) : scaleE;
  const rotRad = Math.atan2(b1, a1);
  const rotationDegrees = normalizeSignedDegrees(radToDeg(rotRad));
  const rotationDms = decimalToDms(rotationDegrees, 4);

  // Axis orthogonality / shear for Affine
  const axisAngleERad = Math.atan2(b1, a1);
  const axisAngleNRad = Math.atan2(b2, a2);
  let orthoDiff = radToDeg(axisAngleNRad - axisAngleERad) - 90;
  orthoDiff = normalizeSignedDegrees(orthoDiff);
  const shearAngleDegrees = sanitizeZero(orthoDiff);
  const determinant = sanitizeZero(a1 * b2 - a2 * b1);

  const parameters: TransformationParameters = {
    a0: sanitizeZero(a0),
    a1: sanitizeZero(a1),
    a2: sanitizeZero(a2),
    b0: sanitizeZero(b0),
    b1: sanitizeZero(b1),
    b2: sanitizeZero(b2),
    translationE: sanitizeZero(a0),
    translationN: sanitizeZero(b0),
    scaleE: sanitizeZero(scaleE),
    scaleN: sanitizeZero(scaleN),
    scaleFactor: sanitizeZero(scaleFactor),
    rotationDegrees: sanitizeZero(rotationDegrees),
    rotationDms,
    shearAngleDegrees,
    determinant,
    pivotEasting: sanitizeZero(pivotEasting),
    pivotNorthing: sanitizeZero(pivotNorthing),
    equationE: formatLinearEq(a0, a1, a2, "E'"),
    equationN: formatLinearEq(b0, b1, b2, "N'"),
  };

  // Evaluate control-point residuals (v = Computed - Target)
  const residuals: TransformResidualRow[] = parsedControls.map((cp) => {
    const computedE = a0 + a1 * cp.sourceEasting + a2 * cp.sourceNorthing;
    const computedN = b0 + b1 * cp.sourceEasting + b2 * cp.sourceNorthing;
    const resE = sanitizeZero(computedE - cp.targetEasting);
    const resN = sanitizeZero(computedN - cp.targetNorthing);
    const radial = sanitizeZero(Math.hypot(resE, resN));
    return {
      pointId: cp.pointId,
      sourceEasting: cp.sourceEasting,
      sourceNorthing: cp.sourceNorthing,
      targetEasting: cp.targetEasting,
      targetNorthing: cp.targetNorthing,
      computedEasting: computedE,
      computedNorthing: computedN,
      residualEasting: resE,
      residualNorthing: resN,
      radialResidual: radial,
      weight: cp.weight,
    };
  });

  // Transform additional points
  const transformedPoints: TransformedPointRow[] = parsedAdditional.map((pt) => {
    const tE = a0 + a1 * pt.sourceEasting + a2 * pt.sourceNorthing;
    const tN = b0 + b1 * pt.sourceEasting + b2 * pt.sourceNorthing;
    return {
      pointId: pt.pointId,
      sourceEasting: pt.sourceEasting,
      sourceNorthing: pt.sourceNorthing,
      transformedEasting: tE,
      transformedNorthing: tN,
      deltaE: sanitizeZero(tE - pt.sourceEasting),
      deltaN: sanitizeZero(tN - pt.sourceNorthing),
    };
  });

  // Accuracy Statistics
  const n = residuals.length;
  const degreesOfFreedom =
    estimationMode === ParameterEstimationMode.ESTIMATE_FROM_CONTROL
      ? 2 * n - info.parameterCount
      : null;

  let rmseEasting: number | null = null;
  let rmseNorthing: number | null = null;
  let rmsePlanar: number | null = null;
  let sigmaUnitWeight: number | null = null;
  let meanAbsResidualE: number | null = null;
  let meanAbsResidualN: number | null = null;
  let maxRadialResidual: number | null = null;
  let maxResidualPointId: string | null = null;

  if (n > 0) {
    let sumSqE = 0;
    let sumSqN = 0;
    let sumWeightedSq = 0;
    let sumAbsE = 0;
    let sumAbsN = 0;
    let maxR = -1;
    let maxId: string | null = null;

    for (const r of residuals) {
      sumSqE += r.residualEasting * r.residualEasting;
      sumSqN += r.residualNorthing * r.residualNorthing;
      sumWeightedSq +=
        r.weight * (r.residualEasting * r.residualEasting + r.residualNorthing * r.residualNorthing);
      sumAbsE += Math.abs(r.residualEasting);
      sumAbsN += Math.abs(r.residualNorthing);
      if (r.radialResidual > maxR) {
        maxR = r.radialResidual;
        maxId = r.pointId;
      }
    }

    rmseEasting = sanitizeZero(Math.sqrt(sumSqE / n));
    rmseNorthing = sanitizeZero(Math.sqrt(sumSqN / n));
    rmsePlanar = sanitizeZero(Math.sqrt((sumSqE + sumSqN) / n));
    meanAbsResidualE = sanitizeZero(sumAbsE / n);
    meanAbsResidualN = sanitizeZero(sumAbsN / n);
    maxRadialResidual = sanitizeZero(maxR);
    maxResidualPointId = maxId;

    if (degreesOfFreedom !== null && degreesOfFreedom > 0) {
      sigmaUnitWeight = sanitizeZero(Math.sqrt(sumWeightedSq / degreesOfFreedom));
    }

    if (degreesOfFreedom === 0) {
      warnings.push(
        `Zero redundancy (DOF = 0 with ${n} control point(s)): exact algebraic fit produces zero residuals and cannot detect observation blunders.`
      );
    }

    if (
      (degreesOfFreedom === null || degreesOfFreedom > 0) &&
      rmsePlanar > 1e-6 &&
      maxRadialResidual > 2.5 * rmsePlanar &&
      n >= 4
    ) {
      warnings.push(
        `Potential outlier detected at "${maxResidualPointId}": radial residual ${formatFixedClean(
          maxRadialResidual,
          4
        )} m exceeds 2.5 × planar RMSE (${formatFixedClean(rmsePlanar, 4)} m).`
      );
    }
  }

  // Warn if Affine anisotropy is extreme
  if (
    method === TransformationMethod.AFFINE_2D &&
    Math.abs(scaleE - scaleN) / Math.max(scaleE, scaleN) > 0.05
  ) {
    warnings.push(
      `Significant scale anisotropy between E and N axes (s_E = ${formatFixedClean(
        scaleE,
        6
      )}, s_N = ${formatFixedClean(scaleN, 6)}). Confirm target distortion or check control points.`
    );
  }

  const accuracy: TransformationAccuracyStats = {
    controlPointCount: n,
    parameterCount: info.parameterCount,
    degreesOfFreedom,
    weightedLeastSquares,
    rmseEasting,
    rmseNorthing,
    rmsePlanar,
    sigmaUnitWeight,
    meanAbsResidualE,
    meanAbsResidualN,
    maxRadialResidual,
    maxResidualPointId,
    geometryConditionRatio,
  };

  return {
    transformationName: name,
    method,
    methodInfo: info,
    estimationMode,
    parameters,
    residuals,
    transformedPoints,
    accuracy,
    warnings,
    scopeDisclaimer: COORDINATE_TRANSFORMATION_SCOPE_DISCLAIMER,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export interface ParsedCsvControlPoint {
  pointId: string;
  sourceEasting: string;
  sourceNorthing: string;
  targetEasting?: string;
  targetNorthing?: string;
  weight?: string;
}

/**
 * Parses comma-, semicolon-, or tab-separated text lines into control or additional points.
 * Supports optional header line detection.
 */
export function parseTransformationCsv(
  rawText: string,
  mode: 'CONTROL' | 'ADDITIONAL'
): ParsedCsvControlPoint[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) {
    throw new SurveyValidationError('Paste at least one CSV line to import.', 'csv');
  }

  const results: ParsedCsvControlPoint[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const parts = lines[idx].split(/[,;\t]+/).map((p) => p.trim());
    if (idx === 0) {
      // Skip common header rows gracefully
      const joined = parts.join(' ').toLowerCase();
      if (
        joined.includes('easting') ||
        joined.includes('source') ||
        (joined.includes('point') && isNaN(Number(parts[1])))
      ) {
        continue;
      }
    }

    if (mode === 'CONTROL') {
      if (parts.length < 5) {
        throw new SurveyValidationError(
          `Line ${idx + 1}: Control point CSV expects at least 5 columns (PointID, SrcE, SrcN, TgtE, TgtN[, Weight]).`,
          'csv'
        );
      }
      const nums = [parts[1], parts[2], parts[3], parts[4]].map((s) => Number(s));
      if (nums.some((v) => !Number.isFinite(v))) {
        throw new SurveyValidationError(
          `Line ${idx + 1}: Source and Target coordinates must be numeric.`,
          'csv'
        );
      }
      if (parts[5] && !Number.isFinite(Number(parts[5]))) {
        throw new SurveyValidationError(
          `Line ${idx + 1}: Weight must be numeric if supplied.`,
          'csv'
        );
      }
      results.push({
        pointId: parts[0] || `CP-${results.length + 1}`,
        sourceEasting: parts[1],
        sourceNorthing: parts[2],
        targetEasting: parts[3],
        targetNorthing: parts[4],
        weight: parts[5] ?? '',
      });
    } else {
      if (parts.length < 3) {
        throw new SurveyValidationError(
          `Line ${idx + 1}: Point CSV expects at least 3 columns (PointID, SourceE, SourceN).`,
          'csv'
        );
      }
      if (!Number.isFinite(Number(parts[1])) || !Number.isFinite(Number(parts[2]))) {
        throw new SurveyValidationError(
          `Line ${idx + 1}: Coordinates must be numeric.`,
          'csv'
        );
      }
      results.push({
        pointId: parts[0] || `PT-${results.length + 1}`,
        sourceEasting: parts[1],
        sourceNorthing: parts[2],
      });
    }
  }

  if (results.length === 0) {
    throw new SurveyValidationError('No valid data rows found after CSV header.', 'csv');
  }
  return results;
}

export function exportTransformationToCsv(result: TransformationResult): string {
  const lines: string[] = [];
  lines.push('# COORDOVA — Precision in Every Coordinate.');
  lines.push(`# Transformation Name,${escapeCsvCell(result.transformationName)}`);
  lines.push(`# Method,${escapeCsvCell(result.methodInfo.title)}`);
  lines.push(`# Mode,${escapeCsvCell(result.estimationMode)}`);
  lines.push(`# Equation E,${escapeCsvCell(result.parameters.equationE)}`);
  lines.push(`# Equation N,${escapeCsvCell(result.parameters.equationN)}`);
  lines.push(`# Scope Notice,${escapeCsvCell(result.scopeDisclaimer)}`);
  lines.push('');

  lines.push('Parameter,Value,Units');
  lines.push(`Translation T_E / a_0,${formatFixedClean(result.parameters.a0, 6)},m`);
  lines.push(`Translation T_N / b_0,${formatFixedClean(result.parameters.b0, 6)},m`);
  lines.push(`Scale Factor E (s_E),${formatFixedClean(result.parameters.scaleE, 8)},Dimensionless`);
  lines.push(`Scale Factor N (s_N),${formatFixedClean(result.parameters.scaleN, 8)},Dimensionless`);
  lines.push(`Rotation Angle (CCW),${formatFixedClean(result.parameters.rotationDegrees, 6)},Degrees`);
  lines.push(`a_1,${formatFixedClean(result.parameters.a1, 8)},—`);
  lines.push(`a_2,${formatFixedClean(result.parameters.a2, 8)},—`);
  lines.push(`b_1,${formatFixedClean(result.parameters.b1, 8)},—`);
  lines.push(`b_2,${formatFixedClean(result.parameters.b2, 8)},—`);
  lines.push(`Degrees of Freedom,${result.accuracy.degreesOfFreedom ?? 'N/A (Direct)'},—`);
  lines.push(
    `Planar RMSE,${result.accuracy.rmsePlanar === null ? 'N/A' : formatFixedClean(result.accuracy.rmsePlanar, 6)},m`
  );
  lines.push(
    `Easting RMSE,${result.accuracy.rmseEasting === null ? 'N/A' : formatFixedClean(result.accuracy.rmseEasting, 6)},m`
  );
  lines.push(
    `Northing RMSE,${result.accuracy.rmseNorthing === null ? 'N/A' : formatFixedClean(result.accuracy.rmseNorthing, 6)},m`
  );

  if (result.residuals.length > 0) {
    lines.push('');
    lines.push('# Control Point Residuals (v = Computed - Target)');
    lines.push(
      'Point ID,Weight,Source E (m),Source N (m),Target E (m),Target N (m),Computed E (m),Computed N (m),Residual v_E (m),Residual v_N (m),Radial Error (m)'
    );
    for (const r of result.residuals) {
      lines.push(
        [
          escapeCsvCell(r.pointId),
          formatFixedClean(r.weight, 3),
          formatFixedClean(r.sourceEasting, 4),
          formatFixedClean(r.sourceNorthing, 4),
          formatFixedClean(r.targetEasting, 4),
          formatFixedClean(r.targetNorthing, 4),
          formatFixedClean(r.computedEasting, 4),
          formatFixedClean(r.computedNorthing, 4),
          formatFixedClean(r.residualEasting, 5),
          formatFixedClean(r.residualNorthing, 5),
          formatFixedClean(r.radialResidual, 5),
        ].join(',')
      );
    }
  }

  if (result.transformedPoints.length > 0) {
    lines.push('');
    lines.push('# Transformed Additional Points Schedule');
    lines.push(
      'Point ID,Source E (m),Source N (m),Transformed E (m),Transformed N (m),Delta E (m),Delta N (m)'
    );
    for (const pt of result.transformedPoints) {
      lines.push(
        [
          escapeCsvCell(pt.pointId),
          formatFixedClean(pt.sourceEasting, 4),
          formatFixedClean(pt.sourceNorthing, 4),
          formatFixedClean(pt.transformedEasting, 4),
          formatFixedClean(pt.transformedNorthing, 4),
          formatFixedClean(pt.deltaE, 4),
          formatFixedClean(pt.deltaN, 4),
        ].join(',')
      );
    }
  }

  return lines.join('\n');
}
