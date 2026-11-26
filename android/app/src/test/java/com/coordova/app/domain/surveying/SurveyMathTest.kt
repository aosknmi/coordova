package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import kotlin.math.SQRT2
import kotlin.math.roundToLong

class SurveyMathTest {
    private fun round3(v: Double): Double = (v * 1000.0).roundToLong() / 1000.0

    @Test
    fun testNormalizeWcbAndBoundaries() {
        assertEquals(0.0, SurveyMath.normalizeWcb(0.0), 1e-9)
        assertEquals(0.0, SurveyMath.normalizeWcb(360.0), 1e-9)
        assertEquals(315.0, SurveyMath.normalizeWcb(-45.0), 1e-9)
        assertEquals(45.25, SurveyMath.normalizeWcb(405.25), 1e-9)
    }

    @Test
    fun testDmsConversionsAndNegativeZero() {
        val dec = SurveyMath.dmsToDecimal(45, 30, 36.0)
        assertEquals(45.51, dec, 1e-9)

        val negZero = SurveyMath.dmsToDecimal(0, 30, 0.0, allowNegative = true, isNegative = true)
        assertEquals(-0.5, negZero, 1e-9)

        val dms = SurveyMath.decimalToDms(45.0 + 59.0 / 60.0 + 59.999 / 3600.0, 2)
        assertEquals(46, dms.degrees)
        assertEquals(0, dms.minutes)
        assertEquals(0.0, dms.seconds, 1e-9)
    }

    @Test
    fun testWcbAndQbAllQuadrantsAndBoundaries() {
        assertEquals(45.0, SurveyMath.qbToWcb(Quadrant.NE, 45.0), 1e-9)
        assertEquals(135.0, SurveyMath.qbToWcb(Quadrant.SE, 45.0), 1e-9)
        assertEquals(225.0, SurveyMath.qbToWcb(Quadrant.SW, 45.0), 1e-9)
        assertEquals(315.0, SurveyMath.qbToWcb(Quadrant.NW, 45.0), 1e-9)

        assertEquals(Quadrant.NE, SurveyMath.wcbToQb(0.0).quadrant)
        assertEquals(0.0, SurveyMath.wcbToQb(0.0).angleDegrees, 1e-9)
        assertEquals(Quadrant.NE, SurveyMath.wcbToQb(90.0).quadrant)
        assertEquals(90.0, SurveyMath.wcbToQb(90.0).angleDegrees, 1e-9)
        assertEquals(Quadrant.SE, SurveyMath.wcbToQb(180.0).quadrant)
        assertEquals(0.0, SurveyMath.wcbToQb(180.0).angleDegrees, 1e-9)
        assertEquals(Quadrant.NW, SurveyMath.wcbToQb(270.0).quadrant)
        assertEquals(90.0, SurveyMath.wcbToQb(270.0).angleDegrees, 1e-9)
        assertEquals(Quadrant.NE, SurveyMath.wcbToQb(360.0).quadrant)
        assertEquals(0.0, SurveyMath.wcbToQb(360.0).angleDegrees, 1e-9)
    }

    @Test
    fun testForwardCoordinatesAllFourQuadrantsFrom500000_800000() {
        val cases = listOf(
            Triple(45.0, 500070.711, 800070.711),
            Triple(135.0, 500070.711, 799929.289),
            Triple(225.0, 499929.289, 799929.289),
            Triple(315.0, 499929.289, 800070.711)
        )
        for ((bearing, expE, expN) in cases) {
            val res = SurveyMath.calculateCoordinates(
                CoordinateInput(
                    startStation = "CTRL-01",
                    targetStation = "TP",
                    startEasting = 500000.0,
                    startNorthing = 800000.0,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    bearingDecimal = bearing,
                    distance = 100.0
                )
            )
            assertEquals(expE, round3(res.newEasting), 1e-9)
            assertEquals(expN, round3(res.newNorthing), 1e-9)
        }
    }

    @Test
    fun testForwardCoordinatesCardinalBoundaries() {
        val boundaries = listOf(
            Triple(0.0, 500000.0, 800100.0),
            Triple(90.0, 500100.0, 800000.0),
            Triple(180.0, 500000.0, 799900.0),
            Triple(270.0, 499900.0, 800000.0),
            Triple(360.0, 500000.0, 800100.0)
        )
        for ((bearing, expE, expN) in boundaries) {
            val res = SurveyMath.calculateCoordinates(
                CoordinateInput(
                    startStation = "CTRL-01",
                    targetStation = "TP",
                    startEasting = 500000.0,
                    startNorthing = 800000.0,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    bearingDecimal = bearing,
                    distance = 100.0
                )
            )
            assertEquals(expE, res.newEasting, 1e-9)
            assertEquals(expN, res.newNorthing, 1e-9)
        }
    }

    @Test
    fun testInverseDistanceAndBearingAllQuadrantsAndBoundaries() {
        val delta = 100.0 / SQRT2
        val q1 = SurveyMath.calculateDistanceAndBearing(
            DistanceInput("A", "B", 500000.0, 800000.0, 500000.0 + delta, 800000.0 + delta)
        )
        assertEquals(100.0, q1.distance, 1e-9)
        assertEquals(45.0, q1.wcbDegrees, 1e-9)

        val q2 = SurveyMath.calculateDistanceAndBearing(
            DistanceInput("A", "B", 500000.0, 800000.0, 500000.0 + delta, 800000.0 - delta)
        )
        assertEquals(100.0, q2.distance, 1e-9)
        assertEquals(135.0, q2.wcbDegrees, 1e-9)

        val q3 = SurveyMath.calculateDistanceAndBearing(
            DistanceInput("A", "B", 500000.0, 800000.0, 500000.0 - delta, 800000.0 - delta)
        )
        assertEquals(100.0, q3.distance, 1e-9)
        assertEquals(225.0, q3.wcbDegrees, 1e-9)

        val q4 = SurveyMath.calculateDistanceAndBearing(
            DistanceInput("A", "B", 500000.0, 800000.0, 500000.0 - delta, 800000.0 + delta)
        )
        assertEquals(100.0, q4.distance, 1e-9)
        assertEquals(315.0, q4.wcbDegrees, 1e-9)

        assertEquals(0.0, SurveyMath.calculateDistanceAndBearing(DistanceInput("A", "B", 500000.0, 800000.0, 500000.0, 800100.0)).wcbDegrees, 1e-9)
        assertEquals(90.0, SurveyMath.calculateDistanceAndBearing(DistanceInput("A", "B", 500000.0, 800000.0, 500100.0, 800000.0)).wcbDegrees, 1e-9)
        assertEquals(180.0, SurveyMath.calculateDistanceAndBearing(DistanceInput("A", "B", 500000.0, 800000.0, 500000.0, 799900.0)).wcbDegrees, 1e-9)
        assertEquals(270.0, SurveyMath.calculateDistanceAndBearing(DistanceInput("A", "B", 500000.0, 800000.0, 499900.0, 800000.0)).wcbDegrees, 1e-9)
    }

    @Test
    fun testInvalidInputsThrowValidationException() {
        assertThrows(SurveyValidationException::class.java) {
            SurveyMath.dmsToDecimal(45, 60, 0.0)
        }
        assertThrows(SurveyValidationException::class.java) {
            SurveyMath.qbToWcb(Quadrant.NE, 95.0)
        }
        assertThrows(SurveyValidationException::class.java) {
            SurveyMath.calculateDistanceAndBearing(DistanceInput("A", "B", 10.0, 20.0, 10.0, 20.0))
        }
    }

    @Test
    fun testSequentialTraversePropagationMultipleLegs() {
        val result = SurveyMath.calculateSequentialTraverse(
            TraverseInput(
                traverseName = "Highway Control Run",
                startStation = "A",
                startEasting = 500000.0,
                startNorthing = 800000.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                distanceUnit = DistanceUnit.METRES,
                legs = listOf(
                    TraverseLegInput("A", "B", bearingDecimal = 45.0, distance = 100.0),
                    TraverseLegInput("B", "C", bearingDecimal = 90.0, distance = 200.0),
                    TraverseLegInput("C", "D", bearingDecimal = 180.0, distance = 150.0),
                    TraverseLegInput("D", "E", bearingDecimal = 270.0, distance = 100.0)
                )
            )
        )

        val d = 100.0 / SQRT2
        assertEquals(4, result.legs.size)
        assertEquals(5, result.schedule.size)
        assertEquals(550.0, result.totalDistanceMetres, 1e-9)
        assertEquals(false, result.isClosedLoop)

        assertEquals(500000.0 + d, result.legs[0].resultingEasting, 1e-9)
        assertEquals(800000.0 + d, result.legs[0].resultingNorthing, 1e-9)

        assertEquals(500200.0 + d, result.legs[1].resultingEasting, 1e-9)
        assertEquals(800000.0 + d, result.legs[1].resultingNorthing, 1e-9)

        assertEquals(500200.0 + d, result.legs[2].resultingEasting, 1e-9)
        assertEquals(799850.0 + d, result.legs[2].resultingNorthing, 1e-9)

        assertEquals(500100.0 + d, result.legs[3].resultingEasting, 1e-9)
        assertEquals(799850.0 + d, result.legs[3].resultingNorthing, 1e-9)
    }

    @Test
    fun testClosedLoopQbTraverseAndKmUnitConversion() {
        val closed = SurveyMath.calculateSequentialTraverse(
            TraverseInput(
                traverseName = "Closed Diamond",
                startStation = "BM-01",
                startEasting = 1000.0,
                startNorthing = 2000.0,
                bearingSystem = BearingSystem.QB,
                angleFormat = AngleFormat.DECIMAL,
                distanceUnit = DistanceUnit.METRES,
                legs = listOf(
                    TraverseLegInput("BM-01", "P2", Quadrant.NE, bearingDecimal = 45.0, distance = 100.0),
                    TraverseLegInput("P2", "P3", Quadrant.SE, bearingDecimal = 45.0, distance = 100.0),
                    TraverseLegInput("P3", "P4", Quadrant.SW, bearingDecimal = 45.0, distance = 100.0),
                    TraverseLegInput("P4", "BM-01", Quadrant.NW, bearingDecimal = 45.0, distance = 100.0)
                )
            )
        )
        assertEquals(true, closed.isClosedLoop)
        assertEquals(0.0, closed.closingMisclosure, 1e-9)
        assertEquals(1000.0, closed.schedule.last().easting, 1e-9)
        assertEquals(2000.0, closed.schedule.last().northing, 1e-9)

        val kmRun = SurveyMath.calculateSequentialTraverse(
            TraverseInput(
                traverseName = "Km DMS Run",
                startStation = "S1",
                startEasting = 500000.0,
                startNorthing = 800000.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DMS,
                distanceUnit = DistanceUnit.KILOMETRES,
                legs = listOf(
                    TraverseLegInput(
                        fromStation = "S1",
                        toStation = "S2",
                        bearingDmsDegrees = 30,
                        bearingDmsMinutes = 0,
                        bearingDmsSeconds = 0.0,
                        distance = 0.25
                    )
                )
            )
        )
        assertEquals(250.0, kmRun.totalDistanceMetres, 1e-9)
        assertEquals(500125.0, kmRun.legs[0].resultingEasting, 1e-9)
    }

    @Test
    fun testTraverseWarningsValidationAndCsvExport() {
        val zeroDist = SurveyMath.calculateSequentialTraverse(
            TraverseInput(
                traverseName = "Zero Dist",
                startStation = "A",
                startEasting = 100.0,
                startNorthing = 200.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                distanceUnit = DistanceUnit.METRES,
                legs = listOf(
                    TraverseLegInput("A", "B", bearingDecimal = 90.0, distance = 0.0),
                    TraverseLegInput("B", "C", bearingDecimal = 0.0, distance = 50.0)
                )
            )
        )
        assertEquals(1, zeroDist.warnings.size)
        assertEquals(100.0, zeroDist.legs[1].resultingEasting, 1e-9)
        assertEquals(250.0, zeroDist.legs[1].resultingNorthing, 1e-9)

        val csv = SurveyMath.exportTraverseScheduleToCsv(zeroDist)
        val lines = csv.split("\n")
        assertEquals("Station,Easting (m),Northing (m),Latitude (m),Departure (m)", lines[0])
        assertEquals("A,100.0000,200.0000,,", lines[1])
        assertEquals("B,100.0000,200.0000,0.0000,0.0000", lines[2])
        assertEquals("C,100.0000,250.0000,50.0000,0.0000", lines[3])

        assertThrows(SurveyValidationException::class.java) {
            SurveyMath.calculateSequentialTraverse(
                TraverseInput(
                    traverseName = "Broken",
                    startStation = "A",
                    startEasting = 100.0,
                    startNorthing = 200.0,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    legs = listOf(
                        TraverseLegInput("A", "B", bearingDecimal = 45.0, distance = 50.0),
                        TraverseLegInput("X", "C", bearingDecimal = 90.0, distance = 50.0)
                    )
                )
            )
        }

        assertThrows(SurveyValidationException::class.java) {
            SurveyMath.calculateSequentialTraverse(
                TraverseInput(
                    traverseName = "Negative Dist",
                    startStation = "A",
                    startEasting = 100.0,
                    startNorthing = 200.0,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    legs = listOf(TraverseLegInput("A", "B", bearingDecimal = 45.0, distance = -5.0))
                )
            )
        }
    }

    @Test
    fun testTraverseAdjustmentZeroMisclosureAndBowditchTransitComparison() {
        val exact = SurveyMath.calculateTraverseAdjustment(
            TraverseAdjustmentInput(
                projectName = "Exact Square",
                traverseType = TraverseType.CLOSED,
                startStation = "A",
                startEasting = 1000.0,
                startNorthing = 2000.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                legs = listOf(
                    TraverseAdjustmentLegInput("A", "B", bearingDecimal = 0.0, distance = 100.0),
                    TraverseAdjustmentLegInput("B", "C", bearingDecimal = 90.0, distance = 100.0),
                    TraverseAdjustmentLegInput("C", "D", bearingDecimal = 180.0, distance = 100.0),
                    TraverseAdjustmentLegInput("D", "A", bearingDecimal = 270.0, distance = 100.0)
                )
            )
        )
        assertEquals(AngularStatus.NOT_PERFORMED, exact.angularStage.status)
        assertEquals(0.0, exact.linearMisclosure.linearMisclosure, 1e-9)
        assertEquals(true, exact.relativePrecision.isZeroMisclosure)
        assertEquals(null, exact.relativePrecision.denominator)
        assertEquals(true, exact.bowditch.closureVerified)

        val nonZero = SurveyMath.calculateTraverseAdjustment(
            TraverseAdjustmentInput(
                projectName = "Parcel 14",
                traverseType = TraverseType.CLOSED,
                startStation = "A",
                startEasting = 1000.0,
                startNorthing = 2000.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                adjustmentMethod = AdjustmentMethod.BOWDITCH,
                legs = listOf(
                    TraverseAdjustmentLegInput("A", "B", bearingDecimal = 0.0, distance = 100.0),
                    TraverseAdjustmentLegInput("B", "C", bearingDecimal = 90.0, distance = 200.0),
                    TraverseAdjustmentLegInput("C", "D", bearingDecimal = 180.0, distance = 100.4),
                    TraverseAdjustmentLegInput("D", "A", bearingDecimal = 270.0, distance = 199.6)
                )
            )
        )
        assertEquals(600.0, nonZero.linearMisclosure.totalLengthMetres, 1e-9)
        assertEquals(-0.4, nonZero.linearMisclosure.misclosureLatitude, 1e-9)
        assertEquals(0.4, nonZero.linearMisclosure.misclosureDeparture, 1e-9)
        assertEquals(0.4 * (100.0 / 600.0), nonZero.bowditch.rows[0].latitudeCorrection, 1e-9)
        assertEquals(-0.4 * (100.0 / 600.0), nonZero.bowditch.rows[0].departureCorrection, 1e-9)
        assertEquals(true, nonZero.bowditch.closureVerified)
        assertEquals(1000.0, nonZero.bowditch.finalAdjustedEasting, 1e-9)
        assertEquals(2000.0, nonZero.bowditch.finalAdjustedNorthing, 1e-9)

        assertEquals(0.4 * (100.0 / 200.4), nonZero.transit.rows[0].latitudeCorrection, 1e-9)
        assertEquals(-0.4 * (200.0 / 399.6), nonZero.transit.rows[1].departureCorrection, 1e-9)
        assertEquals(true, nonZero.transit.closureVerified)
        assertEquals(1000.0, nonZero.transit.finalAdjustedEasting, 1e-9)
        assertEquals(2000.0, nonZero.transit.finalAdjustedNorthing, 1e-9)
    }

    @Test
    fun testAngularAdjustmentEqualWeightedAndLinkTraverse() {
        val poly = SurveyMath.calculateTraverseAdjustment(
            TraverseAdjustmentInput(
                projectName = "Closed Polygon Angular",
                traverseType = TraverseType.CLOSED,
                startStation = "A",
                startEasting = 500000.0,
                startNorthing = 800000.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                hasAngularObservations = true,
                angularConvention = AngularConvention.CLOCKWISE_INTERIOR,
                observedAngles = listOf(
                    ObservedAngleInput("A", 90.02),
                    ObservedAngleInput("B", 90.02),
                    ObservedAngleInput("C", 90.02),
                    ObservedAngleInput("D", 90.02)
                ),
                legs = listOf(
                    TraverseAdjustmentLegInput("A", "B", bearingDecimal = 0.0, distance = 100.0),
                    TraverseAdjustmentLegInput("B", "C", bearingDecimal = 89.0, distance = 100.0),
                    TraverseAdjustmentLegInput("C", "D", bearingDecimal = 179.0, distance = 100.0),
                    TraverseAdjustmentLegInput("D", "A", bearingDecimal = 269.0, distance = 100.0)
                )
            )
        )
        assertEquals(AngularStatus.ADJUSTED, poly.angularStage.status)
        assertEquals(0.08, poly.angularStage.angularMisclosureDegrees!!, 1e-9)
        assertEquals(90.0, poly.angularStage.recomputedLegWcbDegrees[1], 1e-9)
        assertEquals(180.0, poly.angularStage.recomputedLegWcbDegrees[2], 1e-9)
        assertEquals(270.0, poly.angularStage.recomputedLegWcbDegrees[3], 1e-9)
        assertEquals(0.0, poly.linearMisclosure.linearMisclosure, 1e-9)

        val weighted = SurveyMath.calculateAngularCorrections(
            stations = listOf("A", "B", "C"),
            observedAnglesDegrees = listOf(60.02, 60.02, 60.02),
            angularMisclosureDegrees = 0.06,
            weights = listOf(1.0, 2.0, 2.0)
        )
        assertEquals(true, weighted.isWeighted)
        assertEquals(-0.03, weighted.rows[0].correctionDegrees, 1e-9)
        assertEquals(-0.015, weighted.rows[1].correctionDegrees, 1e-9)

        val link = SurveyMath.calculateTraverseAdjustment(
            TraverseAdjustmentInput(
                projectName = "Corridor Link",
                traverseType = TraverseType.LINK,
                startStation = "BM-1",
                startEasting = 500000.0,
                startNorthing = 800000.0,
                endControlStation = "BM-2",
                endControlEasting = 500200.0,
                endControlNorthing = 800100.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                hasAngularObservations = true,
                angularConvention = AngularConvention.ANGLES_TO_RIGHT,
                openingControlBearingWcb = 0.0,
                closingControlBearingWcb = 90.0,
                observedAngles = listOf(
                    ObservedAngleInput("BM-1", 270.01),
                    ObservedAngleInput("T1", 90.01),
                    ObservedAngleInput("BM-2", 270.01)
                ),
                legs = listOf(
                    TraverseAdjustmentLegInput("BM-1", "T1", bearingDecimal = 90.0, distance = 200.2),
                    TraverseAdjustmentLegInput("T1", "BM-2", bearingDecimal = 0.0, distance = 99.8)
                )
            )
        )
        assertEquals(0.03, link.angularStage.angularMisclosureDegrees!!, 1e-9)
        assertEquals(500200.0, link.bowditch.finalAdjustedEasting, 1e-9)
        assertEquals(800100.0, link.bowditch.finalAdjustedNorthing, 1e-9)
    }

    @Test
    fun testTransitZeroDenominatorAndValidationGuards() {
        val ewLink = SurveyMath.calculateTraverseAdjustment(
            TraverseAdjustmentInput(
                projectName = "EW Link",
                traverseType = TraverseType.LINK,
                startStation = "W",
                startEasting = 1000.0,
                startNorthing = 5000.0,
                endControlStation = "E",
                endControlEasting = 1200.0,
                endControlNorthing = 5000.2,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                adjustmentMethod = AdjustmentMethod.TRANSIT,
                legs = listOf(
                    TraverseAdjustmentLegInput("W", "M", bearingDecimal = 90.0, distance = 100.0),
                    TraverseAdjustmentLegInput("M", "E", bearingDecimal = 90.0, distance = 100.0)
                )
            )
        )
        assertEquals(true, ewLink.bowditch.applicable)
        assertEquals(false, ewLink.transit.applicable)

        assertThrows(SurveyValidationException::class.java) {
            SurveyMath.calculateTraverseAdjustment(
                TraverseAdjustmentInput(
                    projectName = "Open Treated As Closed",
                    traverseType = TraverseType.CLOSED,
                    startStation = "A",
                    startEasting = 100.0,
                    startNorthing = 200.0,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    legs = listOf(
                        TraverseAdjustmentLegInput("A", "B", bearingDecimal = 0.0, distance = 50.0),
                        TraverseAdjustmentLegInput("B", "C", bearingDecimal = 90.0, distance = 50.0)
                    )
                )
            )
        }
    }

    @Test
    fun testLinkClockwiseInteriorEqualAndWeightedClosure() {
        val equalInput = TraverseAdjustmentInput(
            projectName = "Link CW Interior Equal",
            traverseType = TraverseType.LINK,
            startStation = "BM-A",
            startEasting = 1000.0,
            startNorthing = 2000.0,
            endControlStation = "BM-B",
            endControlEasting = 1100.0,
            endControlNorthing = 2100.0,
            bearingSystem = BearingSystem.WCB,
            angleFormat = AngleFormat.DECIMAL,
            distanceUnit = DistanceUnit.METRES,
            adjustmentMethod = AdjustmentMethod.BOWDITCH,
            hasAngularObservations = true,
            angularConvention = AngularConvention.CLOCKWISE_INTERIOR,
            openingControlBearingWcb = 0.0,
            closingControlBearingWcb = 90.0,
            observedAngles = listOf(
                ObservedAngleInput("BM-A", angleDecimal = 90.02),
                ObservedAngleInput("T-1", angleDecimal = 270.02),
                ObservedAngleInput("BM-B", angleDecimal = 90.02)
            ),
            legs = listOf(
                TraverseAdjustmentLegInput("BM-A", "T-1", bearingDecimal = 90.0, distance = 100.0),
                TraverseAdjustmentLegInput("T-1", "BM-B", bearingDecimal = 0.0, distance = 100.0)
            )
        )
        val equalRes = SurveyMath.calculateTraverseAdjustment(equalInput)
        assertEquals(-0.06, equalRes.angularStage.angularMisclosureDegrees!!, 1e-9)
        assertEquals(450.0, equalRes.angularStage.theoreticalSumDegrees!!, 1e-9)
        assertEquals(false, equalRes.angularStage.isWeighted)
        assertEquals(-0.02, equalRes.angularStage.corrections[0].correctionDegrees, 1e-9)
        assertEquals(-0.02, equalRes.angularStage.corrections[1].correctionDegrees, 1e-9)
        assertEquals(-0.02, equalRes.angularStage.corrections[2].correctionDegrees, 1e-9)
        val equalClosed = SurveyMath.normalizeWcb(
            equalRes.angularStage.recomputedLegWcbDegrees[1] + 180.0 - equalRes.angularStage.corrections[2].correctedAngleDegrees
        )
        assertEquals(90.0, equalClosed, 1e-9)

        val weightedRes = SurveyMath.calculateTraverseAdjustment(
            equalInput.copy(
                projectName = "Link CW Interior Weighted",
                observedAngles = listOf(
                    ObservedAngleInput("BM-A", angleDecimal = 90.02, weight = 1.0),
                    ObservedAngleInput("T-1", angleDecimal = 270.02, weight = 2.0),
                    ObservedAngleInput("BM-B", angleDecimal = 90.02, weight = 2.0)
                )
            )
        )
        assertEquals(true, weightedRes.angularStage.isWeighted)
        assertEquals(-0.03, weightedRes.angularStage.corrections[0].correctionDegrees, 1e-9)
        assertEquals(-0.015, weightedRes.angularStage.corrections[1].correctionDegrees, 1e-9)
        assertEquals(-0.015, weightedRes.angularStage.corrections[2].correctionDegrees, 1e-9)
        val weightedClosed = SurveyMath.normalizeWcb(
            weightedRes.angularStage.recomputedLegWcbDegrees[1] + 180.0 - weightedRes.angularStage.corrections[2].correctedAngleDegrees
        )
        assertEquals(90.0, weightedClosed, 1e-9)
    }
}
