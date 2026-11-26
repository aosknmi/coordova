package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.tan

class HorizontalCurvePersistenceTest {

    @Test
    fun decimalAndDmsRoundTripPreserveExactDoublePrecision() {
        val decInput = HorizontalCurveInput(
            curveName = "Ramp \"C-01\" \\ Northbound",
            radius = 312.4567891234,
            angleFormat = AngleFormat.DECIMAL,
            intersectionAngleDecimal = 41.987654321,
            chainageReference = CurveChainageReference.PC,
            referenceChainage = 1245.67890123
        )
        val decResult = HorizontalCurveMath.calculateHorizontalCurve(decInput)
        val decJson = HorizontalCurvePersistence.serializePayload(decInput, decResult)
        val restoredDec = HorizontalCurvePersistence.deserializePayload(decJson)

        assertNotNull(restoredDec)
        assertEquals(312.4567891234, restoredDec!!.input.radius, 1e-12)
        assertEquals(AngleFormat.DECIMAL, restoredDec.input.angleFormat)
        assertEquals(41.987654321, restoredDec.input.intersectionAngleDecimal!!, 1e-12)
        assertEquals(CurveChainageReference.PC, restoredDec.input.chainageReference)
        assertEquals(1245.67890123, restoredDec.input.referenceChainage!!, 1e-12)
        assertEquals("Ramp \"C-01\" \\ Northbound", restoredDec.input.curveName)
        assertEquals(decResult.tangentLength, restoredDec.result.tangentLength, 1e-12)
        assertEquals(decResult.curveLength, restoredDec.result.curveLength, 1e-12)

        val dmsInput = HorizontalCurveInput(
            curveName = "Bend B-04",
            radius = 485.125,
            angleFormat = AngleFormat.DMS,
            intersectionAngleDmsDegrees = 28,
            intersectionAngleDmsMinutes = 42,
            intersectionAngleDmsSeconds = 19.375,
            chainageReference = CurveChainageReference.PT,
            referenceChainage = 3400.25
        )
        val dmsResult = HorizontalCurveMath.calculateHorizontalCurve(dmsInput)
        val dmsJson = HorizontalCurvePersistence.serializePayload(dmsInput, dmsResult)
        val restoredDms = HorizontalCurvePersistence.deserializePayload(dmsJson)

        assertNotNull(restoredDms)
        assertEquals(AngleFormat.DMS, restoredDms!!.input.angleFormat)
        assertEquals(28, restoredDms.input.intersectionAngleDmsDegrees)
        assertEquals(42, restoredDms.input.intersectionAngleDmsMinutes)
        assertEquals(19.375, restoredDms.input.intersectionAngleDmsSeconds!!, 1e-12)
        assertEquals(CurveChainageReference.PT, restoredDms.input.chainageReference)
        assertEquals(3400.25, restoredDms.input.referenceChainage!!, 1e-12)
        assertEquals(dmsResult.longChord, restoredDms.result.longChord, 1e-12)
    }

    @Test
    fun omittedChainageSurvivesSerializationRoundTrip() {
        val input = HorizontalCurveInput(
            curveName = "No Chainage Curve",
            radius = 200.0,
            angleFormat = AngleFormat.DECIMAL,
            intersectionAngleDecimal = 25.0,
            chainageReference = CurveChainageReference.PI,
            referenceChainage = null
        )
        val res = HorizontalCurveMath.calculateHorizontalCurve(input)
        val json = HorizontalCurvePersistence.serializePayload(input, res)
        val restored = HorizontalCurvePersistence.deserializePayload(json)

        assertNotNull(restored)
        assertNull(restored!!.input.referenceChainage)
        assertNull(restored.result.chainages)
        assertEquals(res.tangentLength, restored.result.tangentLength, 1e-12)
    }

    @Test
    fun recoversLegacyResultOnlyOrFlatPayloadAndRejectsCorruptedPayloads() {
        val legacyJson = """
            {
              "input": {
                "radius": 300,
                "angleFormat": "DECIMAL"
              },
              "result": {
                "curveName": "Legacy Curve",
                "radius": 300,
                "intersectionAngleDegrees": 36,
                "chainages": {
                  "referenceStation": "PC",
                  "referenceChainage": 2000
                }
              }
            }
        """.trimIndent()

        val recovered = HorizontalCurvePersistence.deserializePayload(legacyJson)
        assertNotNull(recovered)
        assertEquals("Legacy Curve", recovered!!.result.curveName)
        assertEquals(CurveChainageReference.PC, recovered.input.chainageReference)
        assertEquals(2000.0, recovered.input.referenceChainage!!, 1e-12)
        assertTrue(abs(recovered.result.tangentLength - 300.0 * tan(18.0 * PI / 180.0)) < 1e-9)

        assertNull(HorizontalCurvePersistence.deserializePayload(null))
        assertNull(HorizontalCurvePersistence.deserializePayload(""))
        assertNull(HorizontalCurvePersistence.deserializePayload("{malformed"))
        assertNull(
            HorizontalCurvePersistence.deserializePayload(
                """{"input":{"radius":-10,"angleFormat":"DECIMAL","intersectionAngleDecimal":30}}"""
            )
        )
        assertNull(
            HorizontalCurvePersistence.deserializePayload(
                """{"input":{"radius":300,"angleFormat":"DECIMAL","intersectionAngleDecimal":180}}"""
            )
        )
    }

    @Test
    fun formatDoubleExactPreservesPrecisionWithoutTruncation() {
        assertEquals("0", HorizontalCurvePersistence.formatDoubleExact(-0.0))
        assertEquals("300", HorizontalCurvePersistence.formatDoubleExact(300.0))
        assertEquals("312.4567891234", HorizontalCurvePersistence.formatDoubleExact(312.4567891234))
        assertEquals("36.123456789", HorizontalCurvePersistence.formatDoubleExact(36.123456789))
    }
}
