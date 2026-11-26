package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LevellingPersistenceTest {

    @Test
    fun hiAndRiseAndFallRoundTripsPreserveExactDoublePrecisionAndAdjustment() {
        val hiInput = LevellingInput(
            runName = "Highway \"North\" \\ Loop 01",
            method = LevellingMethod.HI,
            unit = LevellingUnit.METRES,
            benchmarkId = "BM-101",
            benchmarkDescription = "Granite Benchmark",
            startingRl = 123.4567891234,
            knownClosingRl = 124.0837891234,
            closingBenchmarkId = "BM-102",
            totalLevellingLength = 412.987654321,
            observations = listOf(
                LevellingObservation("BM-101", LevellingObservationType.BS, 1.5432198765, "Start", sightDistance = 32.123456789, chainage = 0.0),
                LevellingObservation("TP-1", LevellingObservationType.FS, 1.0987654321, "Turn 1", sightDistance = 35.5, chainage = 185.654321987),
                LevellingObservation("TP-1", LevellingObservationType.BS, 1.8765432109, "Turn 1 BS", sightDistance = 41.25, chainage = 185.654321987),
                LevellingObservation("BM-102", LevellingObservationType.FS, 1.6939976553, "Close BM", sightDistance = 44.87654321, chainage = 412.987654321)
            ),
            arithmeticTolerance = 0.0000025,
            allowableMisclosureSpec = AllowableMisclosureSpec.CoefficientSqrtDistance(
                coefficientK = 0.024,
                distanceInKilometres = null,
                description = "Standard Class"
            ),
            adjustmentMethod = LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
        )

        val baseRes = LevellingMath.calculateLevelling(hiInput.copy(adjustmentMethod = null))
        val adj = LevellingMath.adjustLevelling(baseRes, LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE, 0.000005)
        val fullRes = baseRes.copy(adjustment = adj)

        val json = LevellingPersistence.serializePayload(hiInput, fullRes, adjustmentTolerance = 0.000005)
        val restored = LevellingPersistence.deserializePayload(json)

        assertNotNull(restored)
        assertEquals("Highway \"North\" \\ Loop 01", restored!!.input.runName)
        assertEquals(LevellingMethod.HI, restored.input.method)
        assertEquals(123.4567891234, restored.input.startingRl, 1e-12)
        assertEquals(124.0837891234, restored.input.knownClosingRl!!, 1e-12)
        assertEquals(412.987654321, restored.input.totalLevellingLength!!, 1e-12)
        assertEquals(0.0000025, restored.input.arithmeticTolerance, 1e-12)
        assertEquals(0.000005, restored.adjustmentTolerance!!, 1e-12)
        assertEquals(1.5432198765, restored.input.observations!![0].staffReading, 1e-12)
        assertEquals(32.123456789, restored.input.observations!![0].sightDistance!!, 1e-12)
        assertEquals(185.654321987, restored.input.observations!![1].chainage!!, 1e-12)
        assertNotNull(restored.result.adjustment)
        assertEquals(LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE, restored.result.adjustment!!.method)
        assertEquals(fullRes.finalRl, restored.result.finalRl, 1e-12)
        assertEquals(adj.adjustedClosingRl, restored.result.adjustment!!.adjustedClosingRl, 1e-12)
    }

    @Test
    fun omittedOptionalFieldsStayNullWithoutFabrication() {
        val openInput = LevellingInput(
            runName = "Minimal Open Feet Run",
            method = LevellingMethod.RISE_AND_FALL,
            unit = LevellingUnit.FEET,
            benchmarkId = "TBM-1",
            startingRl = 250.25,
            knownClosingRl = null,
            observations = listOf(
                LevellingObservation("TBM-1", LevellingObservationType.BS, 4.12, sightDistance = null, chainage = null),
                LevellingObservation("ST-1", LevellingObservationType.IS, 3.85, sightDistance = null, chainage = null),
                LevellingObservation("ST-2", LevellingObservationType.FS, 5.01, sightDistance = null, chainage = null)
            ),
            allowableMisclosureSpec = null,
            adjustmentMethod = null
        )
        val res = LevellingMath.calculateLevelling(openInput)
        val json = LevellingPersistence.serializePayload(openInput, res)
        val restored = LevellingPersistence.deserializePayload(json)

        assertNotNull(restored)
        assertEquals(LevellingMethod.RISE_AND_FALL, restored!!.input.method)
        assertEquals(LevellingUnit.FEET, restored.input.unit)
        assertNull(restored.input.knownClosingRl)
        assertNull(restored.input.allowableMisclosureSpec)
        assertNull(restored.input.adjustmentMethod)
        assertNull(restored.input.observations!![0].chainage)
        assertNull(restored.input.observations!![0].sightDistance)
        assertNull(restored.result.points[0].cumulativeDistance)
        assertNull(restored.result.adjustment)
        assertEquals(LevellingClosureStatus.OPEN_RUN, restored.result.closure.closureStatus)
    }

    @Test
    fun recoversSetupBasedPayloadsAndRejectsCorruptedJson() {
        val setupJson = """
            {
              "input": {
                "runName": "Setup Run",
                "method": "HI",
                "unit": "METRES",
                "benchmarkId": "BM1",
                "startingRl": 100.0,
                "setups": [
                  {
                    "setupId": "S1",
                    "backSight": { "pointId": "BM1", "observationType": "BS", "staffReading": 1.5 },
                    "intermediateSights": [],
                    "foreSight": { "pointId": "BM2", "observationType": "FS", "staffReading": 1.2 }
                  }
                ]
              }
            }
        """.trimIndent()

        val recovered = LevellingPersistence.deserializePayload(setupJson)
        assertNotNull(recovered)
        assertEquals("Setup Run", recovered!!.result.runName)
        assertEquals(100.3, recovered.result.finalRl, 1e-12)

        assertNull(LevellingPersistence.deserializePayload(null))
        assertNull(LevellingPersistence.deserializePayload(""))
        assertNull(LevellingPersistence.deserializePayload("{corrupt"))
        assertNull(
            LevellingPersistence.deserializePayload(
                """{"input":{"benchmarkId":"BM1","method":"HI","startingRl":100,"observations":[{"pointId":"BM1","observationType":"BS","staffReading":-1.0}]}}"""
            )
        )
    }

    @Test
    fun formatDoubleExactAndSummaryProduceDeterministicCleanStrings() {
        assertEquals("0", LevellingPersistence.formatDoubleExact(-0.0))
        assertEquals("123.4567891234", LevellingPersistence.formatDoubleExact(123.4567891234))

        val input = LevellingInput(
            runName = "Sample",
            method = LevellingMethod.HI,
            benchmarkId = "BM1",
            startingRl = 100.0,
            knownClosingRl = 100.5,
            observations = listOf(
                LevellingObservation("BM1", LevellingObservationType.BS, 1.5, chainage = 0.0),
                LevellingObservation("BM2", LevellingObservationType.FS, 1.0, chainage = 100.0)
            )
        )
        val summary = LevellingPersistence.formatLevellingSummary(LevellingMath.calculateLevelling(input))
        assertTrue(summary.contains("HI"))
        assertTrue(summary.contains("1 setups"))
        assertTrue(summary.contains("2 pts"))
        assertTrue(summary.contains("EXACT_CLOSURE"))
    }
}
