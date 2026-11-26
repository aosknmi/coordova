package com.coordova.app.domain.surveying

import java.util.Locale
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

object CoordinateTransformationMath {
    const val SCOPE_DISCLAIMER =
        "2D planar coordinate transformation only (local/site/grid Cartesian plane). Does NOT perform geodetic datum shifts, ellipsoid conversions, geoid undulation modeling, or map projection reprojections (e.g. Geographic <-> UTM) unless explicit projection/datum formulas are applied."

    val METHOD_INFO: Map<TransformationMethod, TransformationMethodInfo> = mapOf(
        TransformationMethod.HELMERT_SIMILARITY to TransformationMethodInfo(
            method = TransformationMethod.HELMERT_SIMILARITY,
            title = "2D Helmert Similarity (Conformal, 4-Parameter)",
            shortTitle = "2D Helmert (Similarity)",
            parameterCount = 4,
            minControlPoints = 2,
            equations = listOf(
                "E' = T_E + a*E - b*N    where a = s*cos(theta), b = s*sin(theta)",
                "N' = T_N + b*E + a*N    with uniform scale s = sqrt(a^2 + b^2) and CCW rotation theta = atan2(b, a)"
            ),
            requiredParametersSummary =
            "4 parameters: Easting shift T_E, Northing shift T_N, uniform scale factor s, and rotation angle theta (or a, b).",
            degreesOfFreedomFormula =
            "DOF = 2n - 4 (minimum 2 non-coincident control pairs for exact solution; n >= 3 for redundancy).",
            assumptions =
            "Both coordinate systems are orthogonal, isotropic, and planar. Preserves shapes and interior angles while applying uniform scale, rotation, and translation.",
            limitations =
            "Does not model differential Easting/Northing scale distortion or axis shear. With n = 2 points (DOF = 0), fit is exact and cannot detect blunders."
        ),
        TransformationMethod.AFFINE_2D to TransformationMethodInfo(
            method = TransformationMethod.AFFINE_2D,
            title = "2D Affine Transformation (6-Parameter)",
            shortTitle = "2D Affine (6-Param)",
            parameterCount = 6,
            minControlPoints = 3,
            equations = listOf(
                "E' = a_0 + a_1*E + a_2*N",
                "N' = b_0 + b_1*E + b_2*N"
            ),
            requiredParametersSummary =
            "6 parameters: translations a_0, b_0 and linear coefficients a_1, a_2, b_1, b_2 (capturing s_E, s_N, rotation, and non-orthogonality/shear).",
            degreesOfFreedomFormula =
            "DOF = 2n - 6 (minimum 3 non-collinear control pairs; n >= 4 for redundancy).",
            assumptions =
            "Maps straight lines to straight lines and parallel lines to parallel lines while allowing independent E/N scales and axis skew (e.g., paper map shrinkage or directional grid distortion).",
            limitations =
            "Requires non-collinear control geometry spanning 2D area. Does not preserve angles or shape similarity, and does not correct non-linear lens or curved earth projection distortion."
        ),
        TransformationMethod.RIGID_TRANSLATION_ROTATION to TransformationMethodInfo(
            method = TransformationMethod.RIGID_TRANSLATION_ROTATION,
            title = "2D Rigid Euclidean (Translation + Rotation, 3-Parameter)",
            shortTitle = "Rigid T + R (No Scale)",
            parameterCount = 3,
            minControlPoints = 2,
            equations = listOf(
                "E' = T_E + cos(theta)*E - sin(theta)*N",
                "N' = T_N + sin(theta)*E + cos(theta)*N    (scale fixed at s = 1.00000000 exact)"
            ),
            requiredParametersSummary =
            "3 parameters: Easting translation T_E, Northing translation T_N, and counter-clockwise rotation angle theta (scale locked at 1).",
            degreesOfFreedomFormula =
            "DOF = 2n - 3 (minimum 2 distinct control pairs; n >= 2 gives DOF >= 1).",
            assumptions =
            "Source and target frames share identical linear scale (1:1). Distances and angles remain strictly invariant.",
            limitations =
            "Unsuitable when ground-to-grid scale factors or unit discrepancies exist; residuals grow proportionally with distance from the centroid."
        ),
        TransformationMethod.TRANSLATION_ONLY to TransformationMethodInfo(
            method = TransformationMethod.TRANSLATION_ONLY,
            title = "2D Coordinate Translation (Shift Only, 2-Parameter)",
            shortTitle = "Translation Only",
            parameterCount = 2,
            minControlPoints = 1,
            equations = listOf(
                "E' = E + dE",
                "N' = N + dN"
            ),
            requiredParametersSummary =
            "2 parameters: constant Easting shift dE and Northing shift dN (weighted mean shift from control pairs or direct entry).",
            degreesOfFreedomFormula =
            "DOF = 2n - 2 (minimum 1 control pair; n >= 2 for redundancy).",
            assumptions =
            "Source and target coordinate axes are strictly parallel (theta = 0 deg) with identical scale (s = 1).",
            limitations =
            "Unsuitable whenever any grid azimuth rotation or scale difference exists between frames."
        ),
        TransformationMethod.ROTATION_ONLY to TransformationMethodInfo(
            method = TransformationMethod.ROTATION_ONLY,
            title = "2D Coordinate Rotation Around Pivot (1-Parameter)",
            shortTitle = "Rotation Only",
            parameterCount = 1,
            minControlPoints = 1,
            equations = listOf(
                "E' = E_0 + (E - E_0)*cos(theta) - (N - N_0)*sin(theta)",
                "N' = N_0 + (E - E_0)*sin(theta) + (N - N_0)*cos(theta)"
            ),
            requiredParametersSummary =
            "1 estimated parameter: CCW rotation angle theta around known pivot (E_0, N_0) (default origin (0, 0) or station pivot).",
            degreesOfFreedomFormula =
            "DOF = 2n - 1 (minimum 1 non-pivot control pair; estimation solves Procrustes angle around pivot).",
            assumptions =
            "Frames share identical scale (s = 1) and coincide exactly at pivot (E_0, N_0) with pure angular rotation theta.",
            limitations =
            "Unsuitable if an unknown translation exists away from the specified pivot or if scale != 1."
        )
    )

    fun methodInfo(method: TransformationMethod): TransformationMethodInfo =
        METHOD_INFO[method] ?: throw SurveyValidationException("Unsupported transformation method.")

    private fun sanitizeZero(value: Double): Double = if (abs(value) < 1e-14) 0.0 else value

    private fun validateFinite(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label must be a finite number.")
        }
        return value
    }

    private fun normalizeSignedDegrees(deg: Double): Double {
        var wrapped = ((deg + 180.0) % 360.0 + 360.0) % 360.0 - 180.0
        if (abs(wrapped) < 1e-13) wrapped = 0.0
        return wrapped
    }

    private fun formatLinearEq(offset: Double, cE: Double, cN: Double, outName: String): String {
        val cEStr = "${SurveyMath.formatFixedClean(cE, 8)}·E"
        val cNPart = if (cN >= 0.0) {
            "+ ${SurveyMath.formatFixedClean(cN, 8)}·N"
        } else {
            "- ${SurveyMath.formatFixedClean(abs(cN), 8)}·N"
        }
        return "$outName = ${SurveyMath.formatFixedClean(offset, 4)} + ($cEStr $cNPart)"
    }

    private data class CenteredPt(
        val u: Double,
        val v: Double,
        val bigU: Double,
        val bigV: Double,
        val w: Double
    )

    private data class CovarianceCondition(
        val ratio: Double?,
        val det: Double,
        val sumU2: Double,
        val sumV2: Double,
        val sumUV: Double
    )

    private data class HelmertAb(val a: Double, val b: Double, val denom: Double)

    private fun computeCenteredCovariance(points: List<CenteredPt>): CovarianceCondition {
        var sumU2 = 0.0
        var sumV2 = 0.0
        var sumUV = 0.0
        for (p in points) {
            sumU2 += p.w * p.u * p.u
            sumV2 += p.w * p.v * p.v
            sumUV += p.w * p.u * p.v
        }
        val trace = sumU2 + sumV2
        val det = sumU2 * sumV2 - sumUV * sumUV
        if (trace <= 1e-14) {
            return CovarianceCondition(0.0, det, sumU2, sumV2, sumUV)
        }
        val disc = sqrt(max(0.0, (sumU2 - sumV2) * (sumU2 - sumV2) + 4.0 * sumUV * sumUV))
        val lambdaMax = 0.5 * (trace + disc)
        val lambdaMin = max(0.0, 0.5 * (trace - disc))
        val ratio = if (lambdaMax > 1e-14) lambdaMin / lambdaMax else 0.0
        return CovarianceCondition(ratio, det, sumU2, sumV2, sumUV)
    }

    private fun solveHelmertCore(pts: List<CenteredPt>): HelmertAb {
        var denom = 0.0
        var numA = 0.0
        var numB = 0.0
        for (p in pts) {
            denom += p.w * (p.u * p.u + p.v * p.v)
            numA += p.w * (p.u * p.bigU + p.v * p.bigV)
            numB += p.w * (p.u * p.bigV - p.v * p.bigU)
        }
        if (denom <= 1e-12) {
            throw SurveyValidationException(
                "Degenerate control geometry: all source control points are coincident (zero spread)."
            )
        }
        return HelmertAb(numA / denom, numB / denom, denom)
    }

    fun calculate(input: TransformationInput): TransformationResult {
        val name = input.transformationName.trim().ifEmpty { "Coordinate Transformation" }
        val method = input.method
        val info = methodInfo(method)
        val estimationMode = input.estimationMode
        val warnings = mutableListOf<String>()

        val parsedControls = input.controlPoints.mapIndexed { idx, cp ->
            val label = cp.pointId.trim().ifEmpty { "CP-${idx + 1}" }
            val srcE = validateFinite(cp.sourceEasting, "$label Source Easting")
            val srcN = validateFinite(cp.sourceNorthing, "$label Source Northing")
            val tgtE = validateFinite(cp.targetEasting, "$label Target Easting")
            val tgtN = validateFinite(cp.targetNorthing, "$label Target Northing")
            val w = cp.weight?.let { rawW ->
                validateFinite(rawW, "$label Weight")
                if (rawW <= 0.0) {
                    throw SurveyValidationException("Weight for control point \"$label\" must be strictly positive (> 0).")
                }
                rawW
            } ?: 1.0
            TransformControlPointInput(label, srcE, srcN, tgtE, tgtN, w)
        }

        val parsedAdditional = input.additionalPoints.mapIndexed { idx, pt ->
            val label = pt.pointId.trim().ifEmpty { "PT-${idx + 1}" }
            val srcE = validateFinite(pt.sourceEasting, "$label Source Easting")
            val srcN = validateFinite(pt.sourceNorthing, "$label Source Northing")
            TransformAdditionalPointInput(label, srcE, srcN)
        }

        if (estimationMode == ParameterEstimationMode.DIRECT_PARAMETERS &&
            parsedControls.isEmpty() &&
            parsedAdditional.isEmpty()
        ) {
            throw SurveyValidationException("Enter at least one point to transform or control check point.")
        }

        val seenIds = mutableSetOf<String>()
        for (cp in parsedControls) {
            val key = cp.pointId.lowercase(Locale.US)
            if (!seenIds.add(key)) {
                warnings.add("Duplicate control point ID detected: \"${cp.pointId}\".")
            }
        }
        for (i in parsedControls.indices) {
            for (j in i + 1 until parsedControls.size) {
                val dx = parsedControls[i].sourceEasting - parsedControls[j].sourceEasting
                val dy = parsedControls[i].sourceNorthing - parsedControls[j].sourceNorthing
                if (hypot(dx, dy) < 0.01) {
                    warnings.add(
                        "Control points \"${parsedControls[i].pointId}\" and \"${parsedControls[j].pointId}\" are nearly coincident (< 0.01 m apart), weakening geometry."
                    )
                }
            }
        }

        var a0 = 0.0
        var a1 = 1.0
        var a2 = 0.0
        var b0 = 0.0
        var b1 = 0.0
        var b2 = 1.0
        var pivotEasting = validateFinite(input.pivotEasting, "Pivot Easting")
        var pivotNorthing = validateFinite(input.pivotNorthing, "Pivot Northing")
        var geometryConditionRatio: Double? = null

        val weightedLeastSquares = estimationMode == ParameterEstimationMode.ESTIMATE_FROM_CONTROL &&
            parsedControls.any { abs((it.weight ?: 1.0) - 1.0) > 1e-12 }

        if (estimationMode == ParameterEstimationMode.ESTIMATE_FROM_CONTROL) {
            if (parsedControls.size < info.minControlPoints) {
                throw SurveyValidationException(
                    "${info.shortTitle} requires at least ${info.minControlPoints} control point pair(s); received ${parsedControls.size}."
                )
            }

            val totalWeight = parsedControls.sumOf { it.weight ?: 1.0 }
            val meanSrcE = parsedControls.sumOf { (it.weight ?: 1.0) * it.sourceEasting } / totalWeight
            val meanSrcN = parsedControls.sumOf { (it.weight ?: 1.0) * it.sourceNorthing } / totalWeight
            val meanTgtE = parsedControls.sumOf { (it.weight ?: 1.0) * it.targetEasting } / totalWeight
            val meanTgtN = parsedControls.sumOf { (it.weight ?: 1.0) * it.targetNorthing } / totalWeight

            val centered = parsedControls.map { p ->
                CenteredPt(
                    u = p.sourceEasting - meanSrcE,
                    v = p.sourceNorthing - meanSrcN,
                    bigU = p.targetEasting - meanTgtE,
                    bigV = p.targetNorthing - meanTgtN,
                    w = p.weight ?: 1.0
                )
            }

            val cov = computeCenteredCovariance(centered)
            geometryConditionRatio = cov.ratio

            when (method) {
                TransformationMethod.TRANSLATION_ONLY -> {
                    a1 = 1.0
                    a2 = 0.0
                    b1 = 0.0
                    b2 = 1.0
                    a0 = meanTgtE - meanSrcE
                    b0 = meanTgtN - meanSrcN

                    if (parsedControls.size >= 2 && cov.sumU2 + cov.sumV2 > 1e-12) {
                        val helmertCheck = solveHelmertCore(centered)
                        val hRot = abs(normalizeSignedDegrees(SurveyMath.radToDeg(atan2(helmertCheck.b, helmertCheck.a))))
                        val hScale = hypot(helmertCheck.a, helmertCheck.b)
                        if (hRot > 0.05 || abs(hScale - 1.0) > 0.001) {
                            warnings.add(
                                "Model suitability notice: Control data exhibits ~${SurveyMath.formatFixedClean(hRot, 4)} deg rotation and scale ${SurveyMath.formatFixedClean(hScale, 6)}. Pure translation cannot remove rotational/scale discrepancies; consider Rigid T+R or 2D Helmert Similarity."
                            )
                        }
                    }
                }

                TransformationMethod.ROTATION_ONLY -> {
                    var cSum = 0.0
                    var sSum = 0.0
                    var spreadPivot = 0.0
                    for (p in parsedControls) {
                        val w = p.weight ?: 1.0
                        val dx = p.sourceEasting - pivotEasting
                        val dy = p.sourceNorthing - pivotNorthing
                        val dX = p.targetEasting - pivotEasting
                        val dY = p.targetNorthing - pivotNorthing
                        spreadPivot += w * (dx * dx + dy * dy)
                        cSum += w * (dx * dX + dy * dY)
                        sSum += w * (dx * dY - dy * dX)
                    }
                    if (spreadPivot <= 1e-12 || hypot(cSum, sSum) <= 1e-12) {
                        throw SurveyValidationException(
                            "Degenerate control geometry for Rotation Only: control points coincide with the rotation pivot or collapse vector sums to zero."
                        )
                    }
                    val thetaRad = atan2(sSum, cSum)
                    val cosT = cos(thetaRad)
                    val sinT = sin(thetaRad)
                    a1 = cosT
                    a2 = -sinT
                    b1 = sinT
                    b2 = cosT
                    a0 = pivotEasting - (cosT * pivotEasting - sinT * pivotNorthing)
                    b0 = pivotNorthing - (sinT * pivotEasting + cosT * pivotNorthing)

                    if (parsedControls.size >= 2 && cov.sumU2 + cov.sumV2 > 1e-12) {
                        val helmertCheck = solveHelmertCore(centered)
                        val shiftE = meanTgtE - (helmertCheck.a * meanSrcE - helmertCheck.b * meanSrcN) - a0
                        val shiftN = meanTgtN - (helmertCheck.b * meanSrcE + helmertCheck.a * meanSrcN) - b0
                        val shiftDist = hypot(shiftE, shiftN)
                        if (shiftDist > 0.05) {
                            warnings.add(
                                "Model suitability notice: Residual centroid offset (${SurveyMath.formatFixedClean(shiftDist, 3)} m) suggests a translation exists relative to pivot (${SurveyMath.formatFixedClean(pivotEasting, 2)}, ${SurveyMath.formatFixedClean(pivotNorthing, 2)}). Consider Rigid Translation + Rotation."
                            )
                        }
                    }
                }

                TransformationMethod.RIGID_TRANSLATION_ROTATION -> {
                    var cSum = 0.0
                    var sSum = 0.0
                    var denom = 0.0
                    for (p in centered) {
                        denom += p.w * (p.u * p.u + p.v * p.v)
                        cSum += p.w * (p.u * p.bigU + p.v * p.bigV)
                        sSum += p.w * (p.u * p.bigV - p.v * p.bigU)
                    }
                    if (denom <= 1e-12 || hypot(cSum, sSum) <= 1e-12) {
                        throw SurveyValidationException(
                            "Degenerate control geometry: source or target control coordinates collapse to a single point (rotation is indeterminate)."
                        )
                    }
                    val thetaRad = atan2(sSum, cSum)
                    val cosT = cos(thetaRad)
                    val sinT = sin(thetaRad)
                    a1 = cosT
                    a2 = -sinT
                    b1 = sinT
                    b2 = cosT
                    a0 = meanTgtE - (cosT * meanSrcE - sinT * meanSrcN)
                    b0 = meanTgtN - (sinT * meanSrcE + cosT * meanSrcN)

                    val impliedScale = hypot(cSum / denom, sSum / denom)
                    if (abs(impliedScale - 1.0) > 0.0005) {
                        warnings.add(
                            "Scale discrepancy detected (implied Helmert scale s = ${SurveyMath.formatFixedClean(impliedScale, 7)}, ${SurveyMath.formatFixedClean((impliedScale - 1.0) * 1e6, 1)} ppm). Rigid T+R locks scale = 1.0; consider 2D Helmert Similarity if scale correction is appropriate."
                        )
                    }
                }

                TransformationMethod.HELMERT_SIMILARITY -> {
                    val helmert = solveHelmertCore(centered)
                    val scale = hypot(helmert.a, helmert.b)
                    if (scale <= 1e-12) {
                        throw SurveyValidationException(
                            "Degenerate target control coordinates: all target control points map to a single point (scale ~ 0)."
                        )
                    }
                    a1 = helmert.a
                    a2 = -helmert.b
                    b1 = helmert.b
                    b2 = helmert.a
                    a0 = meanTgtE - (helmert.a * meanSrcE - helmert.b * meanSrcN)
                    b0 = meanTgtN - (helmert.b * meanSrcE + helmert.a * meanSrcN)

                    if (abs(scale - 1.0) > 0.05) {
                        warnings.add(
                            "Large scale factor detected (s = ${SurveyMath.formatFixedClean(scale, 6)}). Verify source and target coordinate units match (e.g., metres vs. feet) or check for mis-entered coordinates."
                        )
                    }
                }

                TransformationMethod.AFFINE_2D -> {
                    if (cov.det <= 0.0 || (cov.ratio != null && cov.ratio < 1e-8)) {
                        throw SurveyValidationException(
                            "Degenerate (collinear) control point geometry: 2D Affine requires at least 3 non-collinear points spanning both dimensions."
                        )
                    }
                    var suU = 0.0
                    var svU = 0.0
                    var suV = 0.0
                    var svV = 0.0
                    for (p in centered) {
                        suU += p.w * p.u * p.bigU
                        svU += p.w * p.v * p.bigU
                        suV += p.w * p.u * p.bigV
                        svV += p.w * p.v * p.bigV
                    }
                    a1 = (cov.sumV2 * suU - cov.sumUV * svU) / cov.det
                    a2 = (-cov.sumUV * suU + cov.sumU2 * svU) / cov.det
                    b1 = (cov.sumV2 * suV - cov.sumUV * svV) / cov.det
                    b2 = (-cov.sumUV * suV + cov.sumU2 * svV) / cov.det

                    a0 = meanTgtE - a1 * meanSrcE - a2 * meanSrcN
                    b0 = meanTgtN - b1 * meanSrcE - b2 * meanSrcN

                    val detAffine = a1 * b2 - a2 * b1
                    if (abs(detAffine) <= 1e-9) {
                        throw SurveyValidationException(
                            "Degenerate target geometry: estimated 2D Affine transformation is singular (collapsed target points)."
                        )
                    }
                    if (detAffine < 0.0) {
                        warnings.add(
                            "Negative Affine determinant detected (coordinate axis reflection / handedness flip). Verify Easting/Northing column order in source vs. target!"
                        )
                    }
                    if (cov.ratio != null && cov.ratio < 0.01) {
                        warnings.add(
                            "Weak/elongated control geometry (eigenvalue spread ratio = ${"%.2e".format(Locale.US, cov.ratio)}). Adding control points across the perpendicular direction improves 2D Affine stability."
                        )
                    }
                }
            }
        } else {
            val dp = input.directParameters ?: DirectTransformationParameters()
            when (method) {
                TransformationMethod.TRANSLATION_ONLY -> {
                    a0 = validateFinite(dp.translationE ?: 0.0, "Easting Translation dE")
                    b0 = validateFinite(dp.translationN ?: 0.0, "Northing Translation dN")
                    a1 = 1.0
                    a2 = 0.0
                    b1 = 0.0
                    b2 = 1.0
                }

                TransformationMethod.ROTATION_ONLY -> {
                    val deg = validateFinite(dp.rotationAngleDegrees ?: 0.0, "Rotation Angle theta")
                    pivotEasting = validateFinite(dp.pivotEasting ?: pivotEasting, "Pivot Easting E_0")
                    pivotNorthing = validateFinite(dp.pivotNorthing ?: pivotNorthing, "Pivot Northing N_0")
                    val rad = SurveyMath.degToRad(deg)
                    val cosT = cos(rad)
                    val sinT = sin(rad)
                    a1 = cosT
                    a2 = -sinT
                    b1 = sinT
                    b2 = cosT
                    a0 = pivotEasting - (cosT * pivotEasting - sinT * pivotNorthing)
                    b0 = pivotNorthing - (sinT * pivotEasting + cosT * pivotNorthing)
                }

                TransformationMethod.RIGID_TRANSLATION_ROTATION -> {
                    a0 = validateFinite(dp.translationE ?: 0.0, "Easting Shift T_E")
                    b0 = validateFinite(dp.translationN ?: 0.0, "Northing Shift T_N")
                    val deg = validateFinite(dp.rotationAngleDegrees ?: 0.0, "Rotation Angle theta")
                    val rad = SurveyMath.degToRad(deg)
                    a1 = cos(rad)
                    a2 = -sin(rad)
                    b1 = sin(rad)
                    b2 = cos(rad)
                }

                TransformationMethod.HELMERT_SIMILARITY -> {
                    a0 = validateFinite(dp.translationE ?: 0.0, "Easting Shift T_E")
                    b0 = validateFinite(dp.translationN ?: 0.0, "Northing Shift T_N")
                    val deg = validateFinite(dp.rotationAngleDegrees ?: 0.0, "Rotation Angle theta")
                    val s = validateFinite(dp.scaleFactor ?: 1.0, "Scale Factor s")
                    if (s <= 0.0) {
                        throw SurveyValidationException("Scale factor s must be positive (> 0).")
                    }
                    val rad = SurveyMath.degToRad(deg)
                    val a = s * cos(rad)
                    val b = s * sin(rad)
                    a1 = a
                    a2 = -b
                    b1 = b
                    b2 = a
                }

                TransformationMethod.AFFINE_2D -> {
                    a0 = validateFinite(dp.affineA0 ?: 0.0, "Affine a_0")
                    a1 = validateFinite(dp.affineA1 ?: 1.0, "Affine a_1")
                    a2 = validateFinite(dp.affineA2 ?: 0.0, "Affine a_2")
                    b0 = validateFinite(dp.affineB0 ?: 0.0, "Affine b_0")
                    b1 = validateFinite(dp.affineB1 ?: 0.0, "Affine b_1")
                    b2 = validateFinite(dp.affineB2 ?: 1.0, "Affine b_2")
                    if (abs(a1 * b2 - a2 * b1) <= 1e-12) {
                        throw SurveyValidationException(
                            "Affine matrix (a_1*b_2 - a_2*b_1) cannot be zero (singular transformation)."
                        )
                    }
                }
            }
        }

        val scaleE = hypot(a1, b1)
        val scaleN = hypot(a2, b2)
        val scaleFactor = if (method == TransformationMethod.AFFINE_2D) 0.5 * (scaleE + scaleN) else scaleE
        val rotRad = atan2(b1, a1)
        val rotationDegrees = normalizeSignedDegrees(SurveyMath.radToDeg(rotRad))
        val rotationDms = SurveyMath.decimalToDms(rotationDegrees, 4)

        val axisAngleERad = atan2(b1, a1)
        val axisAngleNRad = atan2(b2, a2)
        val shearAngleDegrees = sanitizeZero(
            normalizeSignedDegrees(SurveyMath.radToDeg(axisAngleNRad - axisAngleERad) - 90.0)
        )
        val determinant = sanitizeZero(a1 * b2 - a2 * b1)

        val parameters = TransformationParameters(
            a0 = sanitizeZero(a0),
            a1 = sanitizeZero(a1),
            a2 = sanitizeZero(a2),
            b0 = sanitizeZero(b0),
            b1 = sanitizeZero(b1),
            b2 = sanitizeZero(b2),
            translationE = sanitizeZero(a0),
            translationN = sanitizeZero(b0),
            scaleE = sanitizeZero(scaleE),
            scaleN = sanitizeZero(scaleN),
            scaleFactor = sanitizeZero(scaleFactor),
            rotationDegrees = sanitizeZero(rotationDegrees),
            rotationDms = rotationDms,
            shearAngleDegrees = shearAngleDegrees,
            determinant = determinant,
            pivotEasting = sanitizeZero(pivotEasting),
            pivotNorthing = sanitizeZero(pivotNorthing),
            equationE = formatLinearEq(a0, a1, a2, "E'"),
            equationN = formatLinearEq(b0, b1, b2, "N'")
        )

        val residuals = parsedControls.map { cp ->
            val computedE = a0 + a1 * cp.sourceEasting + a2 * cp.sourceNorthing
            val computedN = b0 + b1 * cp.sourceEasting + b2 * cp.sourceNorthing
            val resE = sanitizeZero(computedE - cp.targetEasting)
            val resN = sanitizeZero(computedN - cp.targetNorthing)
            val radial = sanitizeZero(hypot(resE, resN))
            TransformResidualRow(
                pointId = cp.pointId,
                sourceEasting = cp.sourceEasting,
                sourceNorthing = cp.sourceNorthing,
                targetEasting = cp.targetEasting,
                targetNorthing = cp.targetNorthing,
                computedEasting = computedE,
                computedNorthing = computedN,
                residualEasting = resE,
                residualNorthing = resN,
                radialResidual = radial,
                weight = cp.weight ?: 1.0
            )
        }

        val transformedPoints = parsedAdditional.map { pt ->
            val tE = a0 + a1 * pt.sourceEasting + a2 * pt.sourceNorthing
            val tN = b0 + b1 * pt.sourceEasting + b2 * pt.sourceNorthing
            TransformedPointRow(
                pointId = pt.pointId,
                sourceEasting = pt.sourceEasting,
                sourceNorthing = pt.sourceNorthing,
                transformedEasting = tE,
                transformedNorthing = tN,
                deltaE = sanitizeZero(tE - pt.sourceEasting),
                deltaN = sanitizeZero(tN - pt.sourceNorthing)
            )
        }

        val n = residuals.size
        val dof = if (estimationMode == ParameterEstimationMode.ESTIMATE_FROM_CONTROL) {
            2 * n - info.parameterCount
        } else null

        var rmseEasting: Double? = null
        var rmseNorthing: Double? = null
        var rmsePlanar: Double? = null
        var sigmaUnitWeight: Double? = null
        var meanAbsE: Double? = null
        var meanAbsN: Double? = null
        var maxRadial: Double? = null
        var maxId: String? = null

        if (n > 0) {
            var sumSqE = 0.0
            var sumSqN = 0.0
            var sumWeightedSq = 0.0
            var sumAbsE = 0.0
            var sumAbsN = 0.0
            var maxR = -1.0
            for (r in residuals) {
                sumSqE += r.residualEasting * r.residualEasting
                sumSqN += r.residualNorthing * r.residualNorthing
                sumWeightedSq += r.weight * (r.residualEasting * r.residualEasting + r.residualNorthing * r.residualNorthing)
                sumAbsE += abs(r.residualEasting)
                sumAbsN += abs(r.residualNorthing)
                if (r.radialResidual > maxR) {
                    maxR = r.radialResidual
                    maxId = r.pointId
                }
            }
            rmseEasting = sanitizeZero(sqrt(sumSqE / n))
            rmseNorthing = sanitizeZero(sqrt(sumSqN / n))
            rmsePlanar = sanitizeZero(sqrt((sumSqE + sumSqN) / n))
            meanAbsE = sanitizeZero(sumAbsE / n)
            meanAbsN = sanitizeZero(sumAbsN / n)
            maxRadial = sanitizeZero(maxR)

            if (dof != null && dof > 0) {
                sigmaUnitWeight = sanitizeZero(sqrt(sumWeightedSq / dof))
            }
            if (dof == 0) {
                warnings.add(
                    "Zero redundancy (DOF = 0 with $n control point(s)): exact algebraic fit produces zero residuals and cannot detect observation blunders."
                )
            }
            if ((dof == null || dof > 0) &&
                rmsePlanar > 1e-6 &&
                maxRadial > 2.5 * rmsePlanar &&
                n >= 4
            ) {
                warnings.add(
                    "Potential outlier detected at \"$maxId\": radial residual ${SurveyMath.formatFixedClean(maxRadial, 4)} m exceeds 2.5 x planar RMSE (${SurveyMath.formatFixedClean(rmsePlanar, 4)} m)."
                )
            }
        }

        if (method == TransformationMethod.AFFINE_2D &&
            max(scaleE, scaleN) > 0.0 &&
            abs(scaleE - scaleN) / max(scaleE, scaleN) > 0.05
        ) {
            warnings.add(
                "Significant scale anisotropy between E and N axes (s_E = ${SurveyMath.formatFixedClean(scaleE, 6)}, s_N = ${SurveyMath.formatFixedClean(scaleN, 6)}). Confirm target distortion or check control points."
            )
        }

        return TransformationResult(
            transformationName = name,
            method = method,
            methodInfo = info,
            estimationMode = estimationMode,
            parameters = parameters,
            residuals = residuals,
            transformedPoints = transformedPoints,
            accuracy = TransformationAccuracyStats(
                controlPointCount = n,
                parameterCount = info.parameterCount,
                degreesOfFreedom = dof,
                weightedLeastSquares = weightedLeastSquares,
                rmseEasting = rmseEasting,
                rmseNorthing = rmseNorthing,
                rmsePlanar = rmsePlanar,
                sigmaUnitWeight = sigmaUnitWeight,
                meanAbsResidualE = meanAbsE,
                meanAbsResidualN = meanAbsN,
                maxRadialResidual = maxRadial,
                maxResidualPointId = maxId,
                geometryConditionRatio = geometryConditionRatio
            ),
            warnings = warnings,
            scopeDisclaimer = SCOPE_DISCLAIMER
        )
    }

    fun parseCsv(rawText: String, isControlMode: Boolean): List<ParsedCsvTransformPoint> {
        val lines = rawText.lines()
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.startsWith("#") }
        if (lines.isEmpty()) {
            throw SurveyValidationException("Paste at least one CSV line to import.")
        }

        val results = mutableListOf<ParsedCsvTransformPoint>()
        lines.forEachIndexed { idx, line ->
            val parts = line.split(Regex("[,;\\t]+")).map { it.trim() }
            if (idx == 0) {
                val joined = parts.joinToString(" ").lowercase(Locale.US)
                if (joined.contains("easting") ||
                    joined.contains("source") ||
                    (joined.contains("point") && parts.getOrNull(1)?.toDoubleOrNull() == null)
                ) {
                    return@forEachIndexed
                }
            }
            if (isControlMode) {
                if (parts.size < 5) {
                    throw SurveyValidationException(
                        "Line ${idx + 1}: Control point CSV expects at least 5 columns (PointID, SrcE, SrcN, TgtE, TgtN[, Weight])."
                    )
                }
                val nums = listOf(parts[1], parts[2], parts[3], parts[4]).map { it.toDoubleOrNull() }
                if (nums.any { it == null || !it.isFinite() }) {
                    throw SurveyValidationException("Line ${idx + 1}: Source and Target coordinates must be numeric.")
                }
                val wRaw = parts.getOrNull(5)
                if (!wRaw.isNullOrEmpty() && (wRaw.toDoubleOrNull()?.isFinite() != true)) {
                    throw SurveyValidationException("Line ${idx + 1}: Weight must be numeric if supplied.")
                }
                results.add(
                    ParsedCsvTransformPoint(
                        pointId = parts[0].ifEmpty { "CP-${results.size + 1}" },
                        sourceEasting = parts[1],
                        sourceNorthing = parts[2],
                        targetEasting = parts[3],
                        targetNorthing = parts[4],
                        weight = wRaw
                    )
                )
            } else {
                if (parts.size < 3) {
                    throw SurveyValidationException(
                        "Line ${idx + 1}: Point CSV expects at least 3 columns (PointID, SourceE, SourceN)."
                    )
                }
                val sE = parts[1].toDoubleOrNull()
                val sN = parts[2].toDoubleOrNull()
                if (sE == null || sN == null || !sE.isFinite() || !sN.isFinite()) {
                    throw SurveyValidationException("Line ${idx + 1}: Coordinates must be numeric.")
                }
                results.add(
                    ParsedCsvTransformPoint(
                        pointId = parts[0].ifEmpty { "PT-${results.size + 1}" },
                        sourceEasting = parts[1],
                        sourceNorthing = parts[2]
                    )
                )
            }
        }
        if (results.isEmpty()) {
            throw SurveyValidationException("No valid data rows found after CSV header.")
        }
        return results
    }

    private fun escapeCsvCell(value: String): String {
        return if (value.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) {
            "\"${value.replace("\"", "\"\"")}\""
        } else {
            value
        }
    }

    fun exportToCsv(result: TransformationResult): String {
        val sb = StringBuilder()
        sb.appendLine("# COORDOVA — Precision in Every Coordinate.")
        sb.appendLine("# Transformation Name,${escapeCsvCell(result.transformationName)}")
        sb.appendLine("# Method,${escapeCsvCell(result.methodInfo.title)}")
        sb.appendLine("# Mode,${escapeCsvCell(result.estimationMode.label)}")
        sb.appendLine("# Equation E,${escapeCsvCell(result.parameters.equationE)}")
        sb.appendLine("# Equation N,${escapeCsvCell(result.parameters.equationN)}")
        sb.appendLine("# Scope Notice,${escapeCsvCell(result.scopeDisclaimer)}")
        sb.appendLine()
        sb.appendLine("Parameter,Value,Units")
        sb.appendLine("Translation T_E / a_0,${SurveyMath.formatFixedClean(result.parameters.a0, 6)},m")
        sb.appendLine("Translation T_N / b_0,${SurveyMath.formatFixedClean(result.parameters.b0, 6)},m")
        sb.appendLine("Scale Factor E (s_E),${SurveyMath.formatFixedClean(result.parameters.scaleE, 8)},Dimensionless")
        sb.appendLine("Scale Factor N (s_N),${SurveyMath.formatFixedClean(result.parameters.scaleN, 8)},Dimensionless")
        sb.appendLine("Rotation Angle (CCW),${SurveyMath.formatFixedClean(result.parameters.rotationDegrees, 6)},Degrees")
        sb.appendLine("a_1,${SurveyMath.formatFixedClean(result.parameters.a1, 8)},-")
        sb.appendLine("a_2,${SurveyMath.formatFixedClean(result.parameters.a2, 8)},-")
        sb.appendLine("b_1,${SurveyMath.formatFixedClean(result.parameters.b1, 8)},-")
        sb.appendLine("b_2,${SurveyMath.formatFixedClean(result.parameters.b2, 8)},-")
        sb.appendLine("Degrees of Freedom,${result.accuracy.degreesOfFreedom?.toString() ?: "N/A (Direct)"},-")
        sb.appendLine("Planar RMSE,${result.accuracy.rmsePlanar?.let { SurveyMath.formatFixedClean(it, 6) } ?: "N/A"},m")
        sb.appendLine("Easting RMSE,${result.accuracy.rmseEasting?.let { SurveyMath.formatFixedClean(it, 6) } ?: "N/A"},m")
        sb.appendLine("Northing RMSE,${result.accuracy.rmseNorthing?.let { SurveyMath.formatFixedClean(it, 6) } ?: "N/A"},m")

        if (result.residuals.isNotEmpty()) {
            sb.appendLine()
            sb.appendLine("# Control Point Residuals (v = Computed - Target)")
            sb.appendLine("Point ID,Weight,Source E (m),Source N (m),Target E (m),Target N (m),Computed E (m),Computed N (m),Residual v_E (m),Residual v_N (m),Radial Error (m)")
            for (r in result.residuals) {
                sb.appendLine(
                    listOf(
                        escapeCsvCell(r.pointId),
                        SurveyMath.formatFixedClean(r.weight, 3),
                        SurveyMath.formatFixedClean(r.sourceEasting, 4),
                        SurveyMath.formatFixedClean(r.sourceNorthing, 4),
                        SurveyMath.formatFixedClean(r.targetEasting, 4),
                        SurveyMath.formatFixedClean(r.targetNorthing, 4),
                        SurveyMath.formatFixedClean(r.computedEasting, 4),
                        SurveyMath.formatFixedClean(r.computedNorthing, 4),
                        SurveyMath.formatFixedClean(r.residualEasting, 5),
                        SurveyMath.formatFixedClean(r.residualNorthing, 5),
                        SurveyMath.formatFixedClean(r.radialResidual, 5)
                    ).joinToString(",")
                )
            }
        }

        if (result.transformedPoints.isNotEmpty()) {
            sb.appendLine()
            sb.appendLine("# Transformed Additional Points Schedule")
            sb.appendLine("Point ID,Source E (m),Source N (m),Transformed E (m),Transformed N (m),Delta E (m),Delta N (m)")
            for (pt in result.transformedPoints) {
                sb.appendLine(
                    listOf(
                        escapeCsvCell(pt.pointId),
                        SurveyMath.formatFixedClean(pt.sourceEasting, 4),
                        SurveyMath.formatFixedClean(pt.sourceNorthing, 4),
                        SurveyMath.formatFixedClean(pt.transformedEasting, 4),
                        SurveyMath.formatFixedClean(pt.transformedNorthing, 4),
                        SurveyMath.formatFixedClean(pt.deltaE, 4),
                        SurveyMath.formatFixedClean(pt.deltaN, 4)
                    ).joinToString(",")
                )
            }
        }
        return sb.toString()
    }
}
