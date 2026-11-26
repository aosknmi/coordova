package com.coordova.app.domain.surveying

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.tan

enum class CurveChainageReference(val label: String) {
    PI("Point of Intersection (PI)"),
    PC("Point of Curve (PC)"),
    PT("Point of Tangent (PT)")
}

data class HorizontalCurveInput(
    val curveName: String = "Simple Circular Curve",
    val radius: Double,
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val intersectionAngleDecimal: Double? = null,
    val intersectionAngleDmsDegrees: Int? = null,
    val intersectionAngleDmsMinutes: Int? = null,
    val intersectionAngleDmsSeconds: Double? = null,
    val chainageReference: CurveChainageReference = CurveChainageReference.PI,
    val referenceChainage: Double? = null
)

data class HorizontalCurveChainages(
    val referenceStation: CurveChainageReference,
    val referenceChainage: Double,
    val piChainage: Double,
    val pcChainage: Double,
    val ptChainage: Double,
    val tangentDifferenceCheck: Double,
    val piToPtShortening: Double,
    val chainageEquationVerified: Boolean
)

data class HorizontalCurveResult(
    val curveName: String,
    val radius: Double,
    val intersectionAngleDegrees: Double,
    val intersectionAngleRadians: Double,
    val intersectionAngleDms: DmsValue,
    val halfAngleRadians: Double,
    val tangentLength: Double,
    val curveLength: Double,
    val longChord: Double,
    val externalDistance: Double,
    val middleOrdinate: Double,
    val twoTangentMinusCurve: Double,
    val chainages: HorizontalCurveChainages? = null,
    val warnings: List<String> = emptyList()
)

data class HorizontalCurveFormatted(
    val radius: String,
    val intersectionAngleDecimal: String,
    val intersectionAngleDms: String,
    val tangentLength: String,
    val curveLength: String,
    val longChord: String,
    val externalDistance: String,
    val middleOrdinate: String,
    val twoTangentMinusCurve: String,
    val pcChainage: String?,
    val piChainage: String?,
    val ptChainage: String?
)

object HorizontalCurveMath {
    private const val CHAINAGE_VERIFY_TOLERANCE = 1e-8

    private fun requireFinite(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label must be a valid finite number.")
        }
        return value
    }

    private fun requirePositiveFiniteResult(value: Double, label: String): Double {
        if (!value.isFinite() || value <= 0.0) {
            throw SurveyValidationException(
                "$label could not be computed as a finite positive value for the supplied curve parameters."
            )
        }
        return value
    }

    private fun requireFiniteComputed(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException(
                "$label overflowed or became non-finite for the supplied curve parameters."
            )
        }
        return value
    }

    fun validateCurveRadius(radius: Double): Double {
        requireFinite(radius, "Curve radius (R)")
        if (radius <= 0.0) {
            throw SurveyValidationException("Curve radius (R) must be greater than 0.")
        }
        return radius
    }

    fun validateIntersectionAngle(deltaDegrees: Double): Double {
        requireFinite(deltaDegrees, "Intersection angle (Δ)")
        if (deltaDegrees <= 0.0 || deltaDegrees >= 180.0) {
            throw SurveyValidationException(
                "Intersection angle (Δ) must be strictly greater than 0° and less than 180° for a simple circular curve."
            )
        }
        val halfRad = SurveyMath.degToRad(deltaDegrees) / 2.0
        val halfCos = cos(halfRad)
        if (!halfRad.isFinite() || halfRad <= 0.0 || halfRad >= PI / 2.0 || halfCos <= 0.0) {
            throw SurveyValidationException(
                "Intersection angle (Δ) is too close to 0° or 180° to compute finite curve tangents."
            )
        }
        return deltaDegrees
    }

    fun parseIntersectionAngleString(raw: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            throw SurveyValidationException("Intersection angle (Δ) is required.")
        }

        val decimalCandidate = trimmed.removeSuffix("°").trim()
        if (Regex("""^[+-]?\d+(?:\.\d+)?$""").matches(decimalCandidate)) {
            val parsed = decimalCandidate.toDoubleOrNull()
                ?: throw SurveyValidationException("Intersection angle (Δ) must be a valid number.")
            return validateIntersectionAngle(parsed)
        }

        val dmsRegex = Regex(
            """^([+-]?\d+)\s*(?:°|d|deg)?\s+(\d+)\s*(?:'|′|m|min)?\s+(\d+(?:\.\d+)?)\s*(?:"|″|s|sec)?$""",
            RegexOption.IGNORE_CASE
        )
        val compactDmsRegex = Regex(
            """^([+-]?\d+)\s*(?:°|d)\s*(\d+)\s*(?:'|′|m)\s*(\d+(?:\.\d+)?)\s*(?:"|″|s)?$""",
            RegexOption.IGNORE_CASE
        )

        val match = dmsRegex.matchEntire(trimmed) ?: compactDmsRegex.matchEntire(trimmed)
            ?: throw SurveyValidationException(
                "Intersection angle (Δ) must be a valid decimal degree value or DMS angle (e.g. 42.5° or 42° 30' 00\")."
            )

        val deg = match.groupValues[1].toIntOrNull()
            ?: throw SurveyValidationException("Degrees must be a whole integer in DMS format.")
        val min = match.groupValues[2].toIntOrNull()
            ?: throw SurveyValidationException("Minutes must be a whole integer in DMS format.")
        val sec = match.groupValues[3].toDoubleOrNull()
            ?: throw SurveyValidationException("Seconds must be a valid number.")

        val dec = SurveyMath.dmsToDecimal(deg, min, sec, allowNegative = false)
        return validateIntersectionAngle(dec)
    }

    fun resolveIntersectionAngleDegrees(input: HorizontalCurveInput): Double {
        return when (input.angleFormat) {
            AngleFormat.DECIMAL -> {
                val dec = input.intersectionAngleDecimal
                    ?: throw SurveyValidationException("Intersection angle (Δ) in decimal degrees is required.")
                validateIntersectionAngle(dec)
            }
            AngleFormat.DMS -> {
                val d = input.intersectionAngleDmsDegrees
                    ?: throw SurveyValidationException("Intersection angle degrees are required in DMS format.")
                val m = input.intersectionAngleDmsMinutes
                    ?: throw SurveyValidationException("Intersection angle minutes are required in DMS format.")
                val s = input.intersectionAngleDmsSeconds
                    ?: throw SurveyValidationException("Intersection angle seconds are required in DMS format.")
                val dec = SurveyMath.dmsToDecimal(d, m, s, allowNegative = false)
                validateIntersectionAngle(dec)
            }
        }
    }

    /** Tangent length: T = R × tan(Δ / 2) */
    fun calculateTangentLength(radius: Double, deltaDegrees: Double): Double {
        val r = validateCurveRadius(radius)
        val delta = validateIntersectionAngle(deltaDegrees)
        val halfRad = SurveyMath.degToRad(delta) / 2.0
        return requirePositiveFiniteResult(r * tan(halfRad), "Tangent length (T)")
    }

    /** Curve length: L = π × R × Δ / 180 */
    fun calculateCurveLength(radius: Double, deltaDegrees: Double): Double {
        val r = validateCurveRadius(radius)
        val delta = validateIntersectionAngle(deltaDegrees)
        return requirePositiveFiniteResult((PI * r * delta) / 180.0, "Curve length (L)")
    }

    /** Long chord: LC = 2R × sin(Δ / 2) */
    fun calculateLongChord(radius: Double, deltaDegrees: Double): Double {
        val r = validateCurveRadius(radius)
        val delta = validateIntersectionAngle(deltaDegrees)
        val halfRad = SurveyMath.degToRad(delta) / 2.0
        return requirePositiveFiniteResult(2.0 * r * sin(halfRad), "Long chord (LC)")
    }

    /**
     * External distance: E = R × [sec(Δ / 2) − 1]
     * Computed via [2 × sin²(Δ / 4)] / cos(Δ / 2) to prevent small-angle cancellation.
     */
    fun calculateExternalDistance(radius: Double, deltaDegrees: Double): Double {
        val r = validateCurveRadius(radius)
        val delta = validateIntersectionAngle(deltaDegrees)
        val halfRad = SurveyMath.degToRad(delta) / 2.0
        val sinQuarter = sin(halfRad / 2.0)
        val secMinusOne = (2.0 * sinQuarter * sinQuarter) / cos(halfRad)
        return requirePositiveFiniteResult(r * secMinusOne, "External distance (E)")
    }

    /**
     * Middle ordinate: M = R × [1 − cos(Δ / 2)]
     * Computed via 2 × sin²(Δ / 4) to prevent small-angle cancellation.
     */
    fun calculateMiddleOrdinate(radius: Double, deltaDegrees: Double): Double {
        val r = validateCurveRadius(radius)
        val delta = validateIntersectionAngle(deltaDegrees)
        val halfRad = SurveyMath.degToRad(delta) / 2.0
        val sinQuarter = sin(halfRad / 2.0)
        return requirePositiveFiniteResult(r * (2.0 * sinQuarter * sinQuarter), "Middle ordinate (M)")
    }

    fun calculateCurveChainages(
        referenceStation: CurveChainageReference,
        referenceChainage: Double,
        tangentLength: Double,
        curveLength: Double
    ): HorizontalCurveChainages {
        val refCh = requireFinite(referenceChainage, "Reference chainage")
        val t = requirePositiveFiniteResult(tangentLength, "Tangent length (T)")
        val l = requirePositiveFiniteResult(curveLength, "Curve length (L)")

        val piCh: Double
        val pcCh: Double
        val ptCh: Double

        when (referenceStation) {
            CurveChainageReference.PI -> {
                piCh = refCh
                pcCh = requireFiniteComputed(piCh - t, "PC chainage")
                ptCh = requireFiniteComputed(pcCh + l, "PT chainage")
            }
            CurveChainageReference.PC -> {
                pcCh = refCh
                piCh = requireFiniteComputed(pcCh + t, "PI chainage")
                ptCh = requireFiniteComputed(pcCh + l, "PT chainage")
            }
            CurveChainageReference.PT -> {
                ptCh = refCh
                pcCh = requireFiniteComputed(ptCh - l, "PC chainage")
                piCh = requireFiniteComputed(pcCh + t, "PI chainage")
            }
        }

        val shortening = requireFiniteComputed(2.0 * t - l, "Tangent excess (2T - L)")
        val tangentDiffCheck = requireFiniteComputed(piCh + t - ptCh, "Tangent difference check")

        val scale = max(1.0, max(abs(pcCh), max(abs(ptCh), abs(piCh))))
        val tol = CHAINAGE_VERIFY_TOLERANCE * scale
        val verified =
            abs((pcCh + l) - ptCh) <= tol &&
                abs((piCh - t) - pcCh) <= tol &&
                abs(tangentDiffCheck - shortening) <= tol

        return HorizontalCurveChainages(
            referenceStation = referenceStation,
            referenceChainage = refCh,
            piChainage = piCh,
            pcChainage = pcCh,
            ptChainage = ptCh,
            tangentDifferenceCheck = tangentDiffCheck,
            piToPtShortening = shortening,
            chainageEquationVerified = verified
        )
    }

    fun calculateHorizontalCurve(input: HorizontalCurveInput): HorizontalCurveResult {
        val curveName = input.curveName.trim().ifEmpty { "Simple Circular Curve" }
        val radius = validateCurveRadius(input.radius)
        val deltaDeg = resolveIntersectionAngleDegrees(input)
        val deltaRad = requireFiniteComputed(SurveyMath.degToRad(deltaDeg), "Intersection angle (rad)")
        val halfRad = requireFiniteComputed(deltaRad / 2.0, "Half intersection angle (rad)")

        val tangent = calculateTangentLength(radius, deltaDeg)
        val curveLen = calculateCurveLength(radius, deltaDeg)
        val longChord = calculateLongChord(radius, deltaDeg)
        val extDist = calculateExternalDistance(radius, deltaDeg)
        val midOrd = calculateMiddleOrdinate(radius, deltaDeg)
        val twoTMinusL = requireFiniteComputed(2.0 * tangent - curveLen, "Tangent excess (2T - L)")

        val chainages = input.referenceChainage?.let { refCh ->
            calculateCurveChainages(
                referenceStation = input.chainageReference,
                referenceChainage = refCh,
                tangentLength = tangent,
                curveLength = curveLen
            )
        }

        val warnings = mutableListOf<String>()
        if (chainages != null && chainages.pcChainage < 0.0) {
            warnings += "Computed PC chainage (${SurveyMath.formatFixedClean(chainages.pcChainage, 4)} m) is negative because tangent length T exceeds PI chainage."
        }
        if (deltaDeg < 0.5) {
            warnings += "Very small deflection angle (Δ < 0.5°): curve elements M and E are very small relative to R."
        }
        if (deltaDeg > 160.0) {
            warnings += "Large intersection angle (Δ > 160°): tangent length T and external distance E grow rapidly as Δ approaches 180°."
        }

        return HorizontalCurveResult(
            curveName = curveName,
            radius = radius,
            intersectionAngleDegrees = deltaDeg,
            intersectionAngleRadians = deltaRad,
            intersectionAngleDms = SurveyMath.decimalToDms(deltaDeg, 2),
            halfAngleRadians = halfRad,
            tangentLength = tangent,
            curveLength = curveLen,
            longChord = longChord,
            externalDistance = extDist,
            middleOrdinate = midOrd,
            twoTangentMinusCurve = twoTMinusL,
            chainages = chainages,
            warnings = warnings
        )
    }

    fun formatHorizontalCurveResult(
        result: HorizontalCurveResult,
        distancePrecision: Int = 4,
        chainagePrecision: Int = distancePrecision,
        angleDecimalPrecision: Int = 6,
        dmsSecondsPrecision: Int = 2
    ): HorizontalCurveFormatted {
        return HorizontalCurveFormatted(
            radius = SurveyMath.formatFixedClean(result.radius, distancePrecision),
            intersectionAngleDecimal = "${SurveyMath.formatFixedClean(result.intersectionAngleDegrees, angleDecimalPrecision)}°",
            intersectionAngleDms = result.intersectionAngleDms.formatted(dmsSecondsPrecision),
            tangentLength = SurveyMath.formatFixedClean(result.tangentLength, distancePrecision),
            curveLength = SurveyMath.formatFixedClean(result.curveLength, distancePrecision),
            longChord = SurveyMath.formatFixedClean(result.longChord, distancePrecision),
            externalDistance = SurveyMath.formatFixedClean(result.externalDistance, distancePrecision),
            middleOrdinate = SurveyMath.formatFixedClean(result.middleOrdinate, distancePrecision),
            twoTangentMinusCurve = SurveyMath.formatFixedClean(result.twoTangentMinusCurve, distancePrecision),
            pcChainage = result.chainages?.let { SurveyMath.formatFixedClean(it.pcChainage, chainagePrecision) },
            piChainage = result.chainages?.let { SurveyMath.formatFixedClean(it.piChainage, chainagePrecision) },
            ptChainage = result.chainages?.let { SurveyMath.formatFixedClean(it.ptChainage, chainagePrecision) }
        )
    }

    fun formatChainageStation(chainageMetres: Double, decimals: Int = 4): String {
        requireFinite(chainageMetres, "Chainage")
        val sign = if (chainageMetres < 0.0) "-" else ""
        val absVal = abs(chainageMetres)
        val km = floor(absVal / 1000.0).toLong()
        val rem = absVal - km * 1000.0
        val remFmt = SurveyMath.formatFixedClean(rem, decimals)
        val parts = remFmt.split('.')
        val paddedWhole = parts[0].padStart(3, '0')
        val suffix = if (parts.size > 1) "$paddedWhole.${parts[1]}" else paddedWhole
        return "$sign$km+$suffix"
    }
}
