package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

class HorizontalCurveTest {

    @Test
    fun calculatesTextbookSimpleCurveElementsAndGeometricIdentities() {
        // Known textbook benchmark: R = 300.0 m, Delta = 36 deg, PI Chainage = 1500.0 m
        val r = 300.0
        val delta = 36.0
        val halfRad = Math.toRadians(18.0)

        val res = HorizontalCurveMath.calculateHorizontalCurve(
            HorizontalCurveInput(
                curveName = "Highway Curve C-01",
                radius = r,
                angleFormat = AngleFormat.DECIMAL,
                intersectionAngleDecimal = delta,
                chainageReference = CurveChainageReference.PI,
                referenceChainage = 1500.0
            )
        )

        assertEquals(r * tan(halfRad), res.tangentLength, 1e-12)
        assertEquals(PI * r * delta / 180.0, res.curveLength, 1e-12)
        assertEquals(2.0 * r * sin(halfRad), res.longChord, 1e-12)
        assertEquals(r * (1.0 / cos(halfRad) - 1.0), res.externalDistance, 1e-12)
        assertEquals(r * (1.0 - cos(halfRad)), res.middleOrdinate, 1e-12)

        // Independent numerical values verified to >= 9 decimals
        assertEquals(97.4759088699, res.tangentLength, 1e-9)
        assertEquals(188.4955592154, res.curveLength, 1e-9)
        assertEquals(185.4101966250, res.longChord, 1e-9)
        assertEquals(15.4386672715, res.externalDistance, 1e-9)
        assertEquals(14.6830451115, res.middleOrdinate, 1e-9)

        // Fundamental geometric identities:
        // (R + E)^2 == R^2 + T^2, (R - M)^2 + (LC / 2)^2 == R^2, M == E * cos(Delta/2)
        assertEquals(hypot(r, res.tangentLength), r + res.externalDistance, 1e-11)
        assertEquals(r, hypot(r - res.middleOrdinate, res.longChord / 2.0), 1e-11)
        assertEquals(res.middleOrdinate, res.externalDistance * cos(halfRad), 1e-12)
        assertTrue(res.longChord < res.curveLength && res.curveLength < 2.0 * res.tangentLength)

        val ch = res.chainages
        assertNotNull(ch)
        assertEquals(1500.0, ch!!.piChainage, 1e-12)
        assertEquals(1500.0 - res.tangentLength, ch.pcChainage, 1e-12)
        assertEquals(1500.0 - res.tangentLength + res.curveLength, ch.ptChainage, 1e-12)
        assertEquals(2.0 * res.tangentLength - res.curveLength, ch.piToPtShortening, 1e-12)
        assertTrue(ch.chainageEquationVerified)
        assertTrue(res.warnings.isEmpty())
    }

    @Test
    fun supportsDmsAndStringAngleInputsAndChainageReferenceModes() {
        // 90 deg 00' 00" quadrant curve with R = 100 m gives exact closed-form constants
        val dmsRes = HorizontalCurveMath.calculateHorizontalCurve(
            HorizontalCurveInput(
                curveName = "Quadrant Curve",
                radius = 100.0,
                angleFormat = AngleFormat.DMS,
                intersectionAngleDmsDegrees = 90,
                intersectionAngleDmsMinutes = 0,
                intersectionAngleDmsSeconds = 0.0,
                chainageReference = CurveChainageReference.PC,
                referenceChainage = 1000.0
            )
        )

        assertEquals(90.0, dmsRes.intersectionAngleDegrees, 1e-12)
        assertEquals(100.0, dmsRes.tangentLength, 1e-12)
        assertEquals(50.0 * PI, dmsRes.curveLength, 1e-12)
        assertEquals(100.0 * sqrt(2.0), dmsRes.longChord, 1e-12)
        assertEquals(100.0 * (sqrt(2.0) - 1.0), dmsRes.externalDistance, 1e-12)
        assertEquals(100.0 * (1.0 - sqrt(2.0) / 2.0), dmsRes.middleOrdinate, 1e-12)

        assertEquals(1000.0, dmsRes.chainages!!.pcChainage, 1e-12)
        assertEquals(1100.0, dmsRes.chainages!!.piChainage, 1e-12)
        assertEquals(1000.0 + 50.0 * PI, dmsRes.chainages!!.ptChainage, 1e-12)

        // PT reference round-trip matches PC reference
        val ptRef = HorizontalCurveMath.calculateCurveChainages(
            referenceStation = CurveChainageReference.PT,
            referenceChainage = dmsRes.chainages!!.ptChainage,
            tangentLength = dmsRes.tangentLength,
            curveLength = dmsRes.curveLength
        )
        assertEquals(1000.0, ptRef.pcChainage, 1e-11)
        assertEquals(1100.0, ptRef.piChainage, 1e-11)

        // DMS string parsing
        val parsed1 = HorizontalCurveMath.parseIntersectionAngleString("42° 18' 30\"")
        val parsed2 = HorizontalCurveMath.parseIntersectionAngleString("42 18 30")
        val parsed3 = HorizontalCurveMath.parseIntersectionAngleString("42.30833333333333°")
        assertEquals(42.0 + 18.0 / 60.0 + 30.0 / 3600.0, parsed1, 1e-12)
        assertEquals(parsed1, parsed2, 1e-12)
        assertEquals(parsed1, parsed3, 1e-12)
    }

    @Test
    fun preservesFullDoublePrecisionAndFormatsDisplayPerPreferences() {
        val res = HorizontalCurveMath.calculateHorizontalCurve(
            HorizontalCurveInput(
                radius = 450.25,
                angleFormat = AngleFormat.DMS,
                intersectionAngleDmsDegrees = 42,
                intersectionAngleDmsMinutes = 18,
                intersectionAngleDmsSeconds = 30.0,
                chainageReference = CurveChainageReference.PI,
                referenceChainage = 2400.0
            )
        )

        val fmt2 = HorizontalCurveMath.formatHorizontalCurveResult(res, distancePrecision = 2)
        val fmt4 = HorizontalCurveMath.formatHorizontalCurveResult(res, distancePrecision = 4)

        assertEquals("450.25", fmt2.radius)
        assertEquals("450.2500", fmt4.radius)
        assertEquals("42° 18' 30.00\"", fmt4.intersectionAngleDms)
        assertEquals("42.308333°", fmt4.intersectionAngleDecimal)
        assertFalse(res.tangentLength == fmt2.tangentLength.toDouble())
        assertEquals("2+400.0000", HorizontalCurveMath.formatChainageStation(2400.0, 4))
        assertEquals("0+050.25", HorizontalCurveMath.formatChainageStation(50.25, 2))
    }

    @Test
    fun handlesSmallAndLargeBoundaryAnglesWithoutCancellationOrOverflow() {
        // Very small angle Δ = 0.001 deg (avoiding 1 - cos cancellation)
        val tiny = HorizontalCurveMath.calculateHorizontalCurve(
            HorizontalCurveInput(
                radius = 1000.0,
                angleFormat = AngleFormat.DECIMAL,
                intersectionAngleDecimal = 0.001
            )
        )
        val halfTiny = Math.toRadians(0.0005)
        // Expected M ≈ R * halfTiny^2 / 2 ≈ 3.807718e-8
        assertEquals(1000.0 * (halfTiny * halfTiny / 2.0), tiny.middleOrdinate, 1e-15)
        assertTrue(tiny.middleOrdinate > 0.0)
        assertTrue(tiny.externalDistance > tiny.middleOrdinate)
        assertNull(tiny.chainages)
        assertTrue(tiny.warnings.any { it.contains("Δ < 0.5°") })

        // Large angle near 180 deg boundary (179.999 deg)
        val wide = HorizontalCurveMath.calculateHorizontalCurve(
            HorizontalCurveInput(
                radius = 250.0,
                angleFormat = AngleFormat.DECIMAL,
                intersectionAngleDecimal = 179.999
            )
        )
        assertTrue(wide.tangentLength.isFinite() && wide.tangentLength > 1.0e7)
        assertTrue(wide.externalDistance.isFinite() && wide.externalDistance > 1.0e7)
        assertEquals(500.0, wide.longChord, 1e-7)
        assertTrue(wide.warnings.any { it.contains("Δ > 160°") })

        // Negative PC chainage emits warning without throwing
        val negPc = HorizontalCurveMath.calculateHorizontalCurve(
            HorizontalCurveInput(
                radius = 300.0,
                angleFormat = AngleFormat.DECIMAL,
                intersectionAngleDecimal = 60.0,
                chainageReference = CurveChainageReference.PI,
                referenceChainage = 50.0
            )
        )
        assertTrue(negPc.chainages!!.pcChainage < 0.0)
        assertTrue(negPc.warnings.any { it.contains("negative") })
    }

    @Test
    fun rejectsInvalidRadiusAnglesDmsAndNonFiniteOrOverflowInputs() {
        val badInputs = listOf(
            // Zero and negative radius
            HorizontalCurveInput(radius = 0.0, intersectionAngleDecimal = 30.0),
            HorizontalCurveInput(radius = -250.0, intersectionAngleDecimal = 30.0),
            // Non-finite radius & angle
            HorizontalCurveInput(radius = Double.NaN, intersectionAngleDecimal = 30.0),
            HorizontalCurveInput(radius = Double.POSITIVE_INFINITY, intersectionAngleDecimal = 30.0),
            HorizontalCurveInput(radius = 200.0, intersectionAngleDecimal = Double.NaN),
            HorizontalCurveInput(radius = 200.0, intersectionAngleDecimal = Double.POSITIVE_INFINITY),
            // Out-of-bounds simple curve angles
            HorizontalCurveInput(radius = 200.0, intersectionAngleDecimal = 0.0),
            HorizontalCurveInput(radius = 200.0, intersectionAngleDecimal = -15.0),
            HorizontalCurveInput(radius = 200.0, intersectionAngleDecimal = 180.0),
            HorizontalCurveInput(radius = 200.0, intersectionAngleDecimal = 195.0),
            // Underflow near 180° where halfAngle rounds to PI/2
            HorizontalCurveInput(radius = 200.0, intersectionAngleDecimal = 180.0 - 1e-16),
            // Huge radius causing tangent overflow to Infinity
            HorizontalCurveInput(radius = Double.MAX_VALUE, intersectionAngleDecimal = 179.0),
            // Invalid DMS components
            HorizontalCurveInput(
                radius = 200.0,
                angleFormat = AngleFormat.DMS,
                intersectionAngleDmsDegrees = -10,
                intersectionAngleDmsMinutes = 0,
                intersectionAngleDmsSeconds = 0.0
            ),
            HorizontalCurveInput(
                radius = 200.0,
                angleFormat = AngleFormat.DMS,
                intersectionAngleDmsDegrees = 30,
                intersectionAngleDmsMinutes = 60,
                intersectionAngleDmsSeconds = 0.0
            ),
            HorizontalCurveInput(
                radius = 200.0,
                angleFormat = AngleFormat.DMS,
                intersectionAngleDmsDegrees = 30,
                intersectionAngleDmsMinutes = 0,
                intersectionAngleDmsSeconds = 60.0
            ),
            // Non-finite reference chainage
            HorizontalCurveInput(
                radius = 200.0,
                intersectionAngleDecimal = 30.0,
                referenceChainage = Double.NaN
            )
        )

        badInputs.forEach { bad ->
            try {
                HorizontalCurveMath.calculateHorizontalCurve(bad)
                fail("Expected SurveyValidationException for invalid input: $bad")
            } catch (_: SurveyValidationException) {
                // Expected
            }
        }

        // String parser rejects invalid / out-of-range strings
        val badStrings = listOf("", "0", "180", "-10", "45.5 abc", "30 65 00")
        badStrings.forEach { raw ->
            try {
                HorizontalCurveMath.parseIntersectionAngleString(raw)
                fail("Expected SurveyValidationException for angle string: '$raw'")
            } catch (_: SurveyValidationException) {
                // Expected
            }
        }
    }
}
