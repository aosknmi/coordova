package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import kotlin.math.sqrt

class LevellingMathTest {

    @Test
    fun `1_basic HI computation with intermediate sights`() {
        val res = LevellingMath.calculateLevelling(
            LevellingInput(
                runName = "Single Setup HI Test",
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.45, chainage = 0.0),
                    LevellingObservation("P1", LevellingObservationType.IS, 2.12, chainage = 20.0),
                    LevellingObservation("P2", LevellingObservationType.IS, 1.875, chainage = 40.0),
                    LevellingObservation("BM2", LevellingObservationType.FS, 0.92, chainage = 60.0)
                )
            )
        )

        assertEquals(1, res.setupCount)
        assertEquals(4, res.groundPointCount)
        assertEquals(4, res.observationCount)
        assertEquals(100.53, res.finalRl, 1e-12)
        assertEquals(101.45, res.points[0].heightOfInstrument!!, 1e-12)
        assertEquals(99.33, res.points[1].reducedLevel, 1e-12)
        assertEquals(99.575, res.points[2].reducedLevel, 1e-12)
        assertEquals(100.53, res.points[3].reducedLevel, 1e-12)
        assertNull(res.points[1].rise)
        assertNull(res.points[1].fall)
        assertTrue(res.arithmeticCheck.passed)
        assertEquals(0.53, res.arithmeticCheck.bsMinusFs, 1e-12)
        assertEquals(0.53, res.arithmeticCheck.rlDifference, 1e-12)
    }

    @Test
    fun `2_and_3_HI computation with multiple setups and single ground point per turning point`() {
        val res = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                setups = listOf(
                    LevellingSetup(
                        backSight = LevellingObservation("BM1", LevellingObservationType.BS, 1.5, sightDistance = 25.0),
                        intermediateSights = listOf(
                            LevellingObservation("A", LevellingObservationType.IS, 1.8)
                        ),
                        foreSight = LevellingObservation("TP1", LevellingObservationType.FS, 2.1, sightDistance = 25.0)
                    ),
                    LevellingSetup(
                        backSight = LevellingObservation("TP1", LevellingObservationType.BS, 1.2, sightDistance = 30.0),
                        intermediateSights = listOf(
                            LevellingObservation("B", LevellingObservationType.IS, 0.95)
                        ),
                        foreSight = LevellingObservation("TP2", LevellingObservationType.FS, 1.75, sightDistance = 30.0)
                    ),
                    LevellingSetup(
                        backSight = LevellingObservation("TP2", LevellingObservationType.BS, 2.05, sightDistance = 20.0),
                        foreSight = LevellingObservation("BM2", LevellingObservationType.FS, 1.15, sightDistance = 20.0)
                    )
                )
            )
        )

        assertEquals(3, res.setupCount)
        assertEquals(6, res.groundPointCount)
        assertEquals(listOf("BM1", "A", "TP1", "B", "TP2", "BM2"), res.points.map { it.pointId })

        val tp1 = res.points[2]
        assertTrue(tp1.isTurningPoint)
        assertEquals(2.1, tp1.foreSightReading!!, 1e-12)
        assertEquals(1.2, tp1.backSightReading!!, 1e-12)
        assertEquals(99.4, tp1.reducedLevel, 1e-12)
        assertEquals(100.6, tp1.heightOfInstrument!!, 1e-12)

        val tp2 = res.points[4]
        assertTrue(tp2.isTurningPoint)
        assertEquals(98.85, tp2.reducedLevel, 1e-12)
        assertEquals(100.9, tp2.heightOfInstrument!!, 1e-12)

        assertEquals(99.75, res.finalRl, 1e-12)
        assertEquals(150.0, res.totalComputedDistance!!, 1e-12)
        assertTrue(res.arithmeticCheck.passed)
    }

    @Test
    fun `4_5_and_6_Rise and Fall across multiple setups matches HI and skips FS to BS on turning point`() {
        val obs = listOf(
            LevellingObservation("BM1", LevellingObservationType.BS, 1.5),
            LevellingObservation("A", LevellingObservationType.IS, 1.8),
            LevellingObservation("TP1", LevellingObservationType.FS, 2.1),
            LevellingObservation("TP1", LevellingObservationType.BS, 1.2),
            LevellingObservation("B", LevellingObservationType.IS, 0.95),
            LevellingObservation("TP2", LevellingObservationType.FS, 1.75),
            LevellingObservation("TP2", LevellingObservationType.BS, 2.05),
            LevellingObservation("BM2", LevellingObservationType.FS, 1.15)
        )

        val hiRes = LevellingMath.calculateLevelling(
            LevellingInput(method = LevellingMethod.HI, benchmarkId = "BM1", startingRl = 100.0, observations = obs)
        )
        val rfRes = LevellingMath.calculateLevelling(
            LevellingInput(method = LevellingMethod.RISE_AND_FALL, benchmarkId = "BM1", startingRl = 100.0, observations = obs)
        )

        assertEquals(hiRes.groundPointCount, rfRes.groundPointCount)
        for (i in rfRes.points.indices) {
            assertEquals(hiRes.points[i].reducedLevel, rfRes.points[i].reducedLevel, 1e-12)
            assertNull(rfRes.points[i].heightOfInstrument)
        }

        assertEquals(0.3, rfRes.points[1].fall!!, 1e-12)
        assertEquals(0.3, rfRes.points[2].fall!!, 1e-12)
        assertEquals(0.25, rfRes.points[3].rise!!, 1e-12)
        assertEquals(0.8, rfRes.points[4].fall!!, 1e-12)
        assertEquals(0.9, rfRes.points[5].rise!!, 1e-12)

        assertEquals(1.15, rfRes.arithmeticCheck.sumRises!!, 1e-12)
        assertEquals(1.40, rfRes.arithmeticCheck.sumFalls!!, 1e-12)
        assertEquals(-0.25, rfRes.arithmeticCheck.riseMinusFall!!, 1e-12)
        assertEquals(-0.25, rfRes.arithmeticCheck.bsMinusFs, 1e-12)
        assertTrue(rfRes.arithmeticCheck.passed)
    }

    @Test
    fun `7_arithmetic checks verified with custom tolerance`() {
        val res = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.RISE_AND_FALL,
                benchmarkId = "BM-A",
                startingRl = 54.321,
                arithmeticTolerance = 1e-9,
                observations = listOf(
                    LevellingObservation("BM-A", LevellingObservationType.BS, 0.845),
                    LevellingObservation("S1", LevellingObservationType.IS, 1.932),
                    LevellingObservation("S2", LevellingObservationType.IS, 1.932),
                    LevellingObservation("BM-B", LevellingObservationType.FS, 2.418)
                )
            )
        )

        assertEquals(0.845, res.arithmeticCheck.sumBackSights, 1e-12)
        assertEquals(2.418, res.arithmeticCheck.sumForeSights, 1e-12)
        assertEquals(-1.573, res.arithmeticCheck.bsMinusFs, 1e-12)
        assertEquals(0.0, res.arithmeticCheck.sumRises!!, 1e-12)
        assertEquals(1.573, res.arithmeticCheck.sumFalls!!, 1e-12)
        assertEquals(-1.573, res.arithmeticCheck.rlDifference, 1e-12)
        assertTrue(res.arithmeticCheck.residual <= 1e-9)
        assertTrue(res.arithmeticCheck.passed)
    }

    @Test
    fun `8_and_9_closed run loop and signed closing error without assumed tolerance`() {
        val posLoop = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                closingBenchmarkId = "BM1",
                startingRl = 100.0,
                knownClosingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.5),
                    LevellingObservation("TP1", LevellingObservationType.FS, 1.2),
                    LevellingObservation("TP1", LevellingObservationType.BS, 1.3),
                    LevellingObservation("BM1", LevellingObservationType.FS, 1.585)
                )
            )
        )

        assertTrue(posLoop.closure.isClosedRun)
        assertTrue(posLoop.points.last().isClosingPoint)
        assertEquals(100.015, posLoop.closure.computedClosingRl, 1e-12)
        assertEquals(0.015, posLoop.closure.closingError!!, 1e-12)
        assertEquals(0.015, posLoop.closure.absoluteMisclosure!!, 1e-12)
        assertEquals(LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED, posLoop.closure.closureStatus)
        assertNull(posLoop.closure.allowableMisclosure)
        assertNull(posLoop.closure.isWithinTolerance)
        assertTrue(posLoop.warnings.any { it.code == "TOLERANCE_NOT_SPECIFIED" })

        val negErr = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.RISE_AND_FALL,
                benchmarkId = "BM_START",
                closingBenchmarkId = "BM_END",
                startingRl = 50.0,
                knownClosingRl = 50.0,
                observations = listOf(
                    LevellingObservation("BM_START", LevellingObservationType.BS, 1.2),
                    LevellingObservation("BM_END", LevellingObservationType.FS, 1.224)
                )
            )
        )
        assertEquals(-0.024, negErr.closure.closingError!!, 1e-12)
        assertEquals(0.024, negErr.closure.absoluteMisclosure!!, 1e-12)
    }

    @Test
    fun `10_open run emits warning and refuses adjustment`() {
        val openRun = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.4, chainage = 0.0),
                    LevellingObservation("P1", LevellingObservationType.FS, 1.9, chainage = 100.0)
                )
            )
        )

        assertFalse(openRun.closure.isClosedRun)
        assertNull(openRun.closure.closingError)
        assertEquals(LevellingClosureStatus.OPEN_RUN, openRun.closure.closureStatus)
        assertTrue(openRun.warnings.any { it.code == "OPEN_LEVELLING_RUN" })

        assertValidationError {
            LevellingMath.adjustLevelling(openRun, LevellingAdjustmentMethod.EQUAL_STATION)
        }
    }

    @Test
    fun `11_and_14_rejects missing BS FS and invalid observation sequences`() {
        val badInputs = listOf(
            LevellingInput(method = LevellingMethod.HI, benchmarkId = "BM1", startingRl = 100.0, observations = emptyList()),
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.IS, 1.2),
                    LevellingObservation("BM2", LevellingObservationType.FS, 1.4)
                )
            ),
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(LevellingObservation("BM1", LevellingObservationType.BS, 1.2))
            ),
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.2),
                    LevellingObservation("TP1", LevellingObservationType.BS, 1.3),
                    LevellingObservation("BM2", LevellingObservationType.FS, 1.4)
                )
            ),
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.2),
                    LevellingObservation("TP1", LevellingObservationType.FS, 1.3),
                    LevellingObservation("BM2", LevellingObservationType.FS, 1.4)
                )
            ),
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.2),
                    LevellingObservation("TP1", LevellingObservationType.FS, 1.5),
                    LevellingObservation("TP_WRONG", LevellingObservationType.BS, 1.1),
                    LevellingObservation("BM2", LevellingObservationType.FS, 1.6)
                )
            ),
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                closingBenchmarkId = "BM_EXPECTED",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.2),
                    LevellingObservation("BM_ACTUAL", LevellingObservationType.FS, 1.5)
                )
            )
        )

        for (bad in badInputs) {
            assertValidationError { LevellingMath.calculateLevelling(bad) }
        }
    }

    @Test
    fun `12_rejects invalid negative and non-finite readings and warns on zero reading`() {
        for (badReading in listOf(-0.001, -2.5, Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
            assertValidationError {
                LevellingMath.calculateLevelling(
                    LevellingInput(
                        method = LevellingMethod.HI,
                        benchmarkId = "BM1",
                        startingRl = 100.0,
                        observations = listOf(
                            LevellingObservation("BM1", LevellingObservationType.BS, badReading),
                            LevellingObservation("BM2", LevellingObservationType.FS, 1.2)
                        )
                    )
                )
            }
        }

        val zeroOk = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.5),
                    LevellingObservation("BM2", LevellingObservationType.FS, 0.0)
                )
            )
        )
        assertEquals(101.5, zeroOk.finalRl, 1e-12)
        assertTrue(zeroOk.warnings.any { it.code == "ZERO_STAFF_READING" })
    }

    @Test
    fun `13_and_15_rejects invalid duplicate points and invalid distances or chainages`() {
        // Duplicate IS matching BS
        assertValidationError {
            LevellingMath.calculateLevelling(
                LevellingInput(
                    method = LevellingMethod.HI,
                    benchmarkId = "BM1",
                    startingRl = 100.0,
                    observations = listOf(
                        LevellingObservation("BM1", LevellingObservationType.BS, 1.2),
                        LevellingObservation("BM1", LevellingObservationType.IS, 1.4),
                        LevellingObservation("BM2", LevellingObservationType.FS, 1.5)
                    )
                )
            )
        }

        // Decreasing chainage
        assertValidationError {
            LevellingMath.calculateLevelling(
                LevellingInput(
                    method = LevellingMethod.HI,
                    benchmarkId = "BM1",
                    startingRl = 100.0,
                    observations = listOf(
                        LevellingObservation("BM1", LevellingObservationType.BS, 1.2, chainage = 100.0),
                        LevellingObservation("P1", LevellingObservationType.IS, 1.4, chainage = 80.0),
                        LevellingObservation("BM2", LevellingObservationType.FS, 1.5, chainage = 150.0)
                    )
                )
            )
        }

        // Mismatched TP chainages
        assertValidationError {
            LevellingMath.calculateLevelling(
                LevellingInput(
                    method = LevellingMethod.HI,
                    benchmarkId = "BM1",
                    startingRl = 100.0,
                    observations = listOf(
                        LevellingObservation("BM1", LevellingObservationType.BS, 1.2, chainage = 0.0),
                        LevellingObservation("TP1", LevellingObservationType.FS, 1.4, chainage = 100.0),
                        LevellingObservation("TP1", LevellingObservationType.BS, 1.1, chainage = 120.0),
                        LevellingObservation("BM2", LevellingObservationType.FS, 1.5, chainage = 200.0)
                    )
                )
            )
        }
    }

    @Test
    fun `16_configurable allowable misclosure modes`() {
        val baseObs = listOf(
            LevellingObservation("BM1", LevellingObservationType.BS, 1.5, chainage = 0.0),
            LevellingObservation("TP1", LevellingObservationType.FS, 1.3, chainage = 500.0),
            LevellingObservation("TP1", LevellingObservationType.BS, 1.4, chainage = 500.0),
            LevellingObservation("BM2", LevellingObservationType.FS, 1.588, chainage = 1000.0)
        )

        val passDist = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                knownClosingRl = 100.0,
                observations = baseObs,
                allowableMisclosureSpec = AllowableMisclosureSpec.CoefficientSqrtDistance(0.015)
            )
        )
        assertEquals(0.015, passDist.closure.allowableMisclosure!!, 1e-12)
        assertEquals(LevellingClosureStatus.WITHIN_TOLERANCE, passDist.closure.closureStatus)

        val failDist = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                knownClosingRl = 100.0,
                observations = baseObs,
                allowableMisclosureSpec = AllowableMisclosureSpec.CoefficientSqrtDistance(0.010)
            )
        )
        assertEquals(LevellingClosureStatus.EXCEEDS_TOLERANCE, failDist.closure.closureStatus)
        assertTrue(failDist.warnings.any { it.code == "MISCLOSURE_EXCEEDS_ALLOWABLE" })

        val passSetups = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.RISE_AND_FALL,
                benchmarkId = "BM1",
                startingRl = 100.0,
                knownClosingRl = 100.0,
                observations = baseObs,
                allowableMisclosureSpec = AllowableMisclosureSpec.CoefficientSqrtSetups(0.010)
            )
        )
        assertEquals(0.010 * sqrt(2.0), passSetups.closure.allowableMisclosure!!, 1e-12)
        assertEquals(LevellingClosureStatus.WITHIN_TOLERANCE, passSetups.closure.closureStatus)

        val failFixed = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                knownClosingRl = 100.0,
                observations = baseObs,
                allowableMisclosureSpec = AllowableMisclosureSpec.Fixed(0.005)
            )
        )
        assertEquals(LevellingClosureStatus.EXCEEDS_TOLERANCE, failFixed.closure.closureStatus)
    }

    @Test
    fun `17_18_and_19_proportional distance and equal station adjustments verified against known closing RL`() {
        val distAdjRes = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.HI,
                benchmarkId = "BM1",
                startingRl = 100.0,
                knownClosingRl = 100.0,
                adjustmentMethod = LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.4, chainage = 0.0),
                    LevellingObservation("IS1", LevellingObservationType.IS, 1.8),
                    LevellingObservation("TP1", LevellingObservationType.FS, 1.9, chainage = 250.0),
                    LevellingObservation("TP1", LevellingObservationType.BS, 1.2, chainage = 250.0),
                    LevellingObservation("IS2", LevellingObservationType.IS, 1.5, chainage = 400.0),
                    LevellingObservation("TP2", LevellingObservationType.FS, 0.6, chainage = 750.0),
                    LevellingObservation("TP2", LevellingObservationType.BS, 1.1, chainage = 750.0),
                    LevellingObservation("BM2", LevellingObservationType.FS, 1.18, chainage = 1000.0)
                )
            )
        )

        val adj1 = distAdjRes.adjustment!!
        assertTrue(adj1.adjustmentVerified)
        assertEquals(100.0, adj1.adjustedClosingRl, 1e-12)
        assertEquals(-0.005, adj1.points[2].correction, 1e-12)
        assertEquals(-0.008, adj1.points[3].correction, 1e-12)
        assertEquals(-0.015, adj1.points[4].correction, 1e-12)
        assertEquals(-0.020, adj1.points[5].correction, 1e-12)
        assertTrue(adj1.warnings.any { it.code == "IS_ADJUSTED_BY_SETUP_HI" })

        val eqAdjRes = LevellingMath.calculateLevelling(
            LevellingInput(
                method = LevellingMethod.RISE_AND_FALL,
                benchmarkId = "BM1",
                startingRl = 100.0,
                knownClosingRl = 100.0,
                adjustmentMethod = LevellingAdjustmentMethod.EQUAL_STATION,
                observations = listOf(
                    LevellingObservation("BM1", LevellingObservationType.BS, 1.5),
                    LevellingObservation("IS1", LevellingObservationType.IS, 1.7),
                    LevellingObservation("TP1", LevellingObservationType.FS, 1.6),
                    LevellingObservation("TP1", LevellingObservationType.BS, 1.3),
                    LevellingObservation("IS2", LevellingObservationType.IS, 1.45),
                    LevellingObservation("BM2", LevellingObservationType.FS, 1.22)
                )
            )
        )

        val adj2 = eqAdjRes.adjustment!!
        assertTrue(adj2.adjustmentVerified)
        assertEquals(100.0, adj2.adjustedClosingRl, 1e-12)
        assertEquals(0.0, adj2.points[1].correction, 1e-12)
        assertEquals(0.01, adj2.points[2].correction, 1e-12)
        assertEquals(0.01, adj2.points[3].correction, 1e-12)
        assertEquals(0.02, adj2.points[4].correction, 1e-12)
    }

    @Test
    fun `20_double precision overflow guard and display formatting`() {
        val res = LevellingMath.calculateLevelling(
            LevellingInput(
                runName = "Mine Shaft Benchmark",
                method = LevellingMethod.HI,
                unit = LevellingUnit.FEET,
                benchmarkId = "BM-SUB",
                startingRl = -12.34567,
                knownClosingRl = -12.35,
                adjustmentMethod = LevellingAdjustmentMethod.EQUAL_STATION,
                observations = listOf(
                    LevellingObservation("BM-SUB", LevellingObservationType.BS, 4.123456, chainage = 0.0),
                    LevellingObservation("BM-END", LevellingObservationType.FS, 4.131234, chainage = 300.0)
                )
            )
        )

        val expectedFinal = -12.34567 + 4.123456 - 4.131234
        assertEquals(expectedFinal, res.finalRl, 1e-14)
        assertEquals(-12.35, res.adjustment!!.adjustedClosingRl, 1e-13)

        val formatted = LevellingMath.formatLevellingResult(res, rlPrecision = 4, readingPrecision = 3)
        assertEquals("ft", formatted.unitSymbol)
        assertEquals("Height of Instrument (HI)", formatted.methodLabel)
        assertEquals("-12.3457", formatted.startingRl)
        assertEquals("-12.3500", formatted.adjustedClosingRl)
        assertEquals("4.123", formatted.points[0].backSight)
        assertEquals("4.131", formatted.points[1].foreSight)

        assertValidationError {
            LevellingMath.calculateLevelling(
                LevellingInput(
                    method = LevellingMethod.HI,
                    benchmarkId = "BM-MAX",
                    startingRl = Double.MAX_VALUE,
                    observations = listOf(
                        LevellingObservation("BM-MAX", LevellingObservationType.BS, Double.MAX_VALUE),
                        LevellingObservation("BM-END", LevellingObservationType.FS, 1.0)
                    )
                )
            )
        }
    }

    private fun assertValidationError(block: () -> Unit) {
        try {
            block()
            fail("Expected SurveyValidationException")
        } catch (_: SurveyValidationException) {
            // Expected
        }
    }
}
