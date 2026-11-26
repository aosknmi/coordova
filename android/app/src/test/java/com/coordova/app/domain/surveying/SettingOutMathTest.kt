package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class SettingOutMathTest {

    @Test
    fun `1_coordinate inverse cardinal directions north east south west`() {
        val station = SettingOutStation(stationId = "CTRL-1", easting = 1000.0, northing = 2000.0)

        val north = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("P-N", 1000.0, 2050.0))
        )
        assertEquals(SettingOutMode.COORDINATE_INVERSE, north.mode)
        assertEquals(0.0, north.deltaE, 1e-12)
        assertEquals(50.0, north.deltaN, 1e-12)
        assertEquals(50.0, north.horizontalDistance, 1e-12)
        assertEquals(0.0, north.targetBearingDegrees!!, 1e-12)
        assertEquals(SettingOutCardinalDirection.NORTH, north.direction.classification)
        assertEquals("N", north.direction.cardinalAxis)
        assertEquals(1, north.direction.northSouthSign)
        assertEquals(0, north.direction.eastWestSign)

        val east = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("P-E", 1075.25, 2000.0))
        )
        assertEquals(90.0, east.targetBearingDegrees!!, 1e-12)
        assertEquals(75.25, east.horizontalDistance, 1e-12)
        assertEquals(SettingOutCardinalDirection.EAST, east.direction.classification)

        val south = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("P-S", 1000.0, 1920.0))
        )
        assertEquals(180.0, south.targetBearingDegrees!!, 1e-12)
        assertEquals(80.0, south.horizontalDistance, 1e-12)
        assertEquals(SettingOutCardinalDirection.SOUTH, south.direction.classification)
        assertEquals(-1, south.direction.northSouthSign)

        val west = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("P-W", 940.0, 2000.0))
        )
        assertEquals(270.0, west.targetBearingDegrees!!, 1e-12)
        assertEquals(60.0, west.horizontalDistance, 1e-12)
        assertEquals(SettingOutCardinalDirection.WEST, west.direction.classification)
        assertEquals(-1, west.direction.eastWestSign)
    }

    @Test
    fun `2_coordinate inverse all four quadrants coincident points large and negative coordinates`() {
        val station = SettingOutStation("S1", 500.0, 500.0)

        val ne = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("Q1", 530.0, 540.0))
        )
        assertEquals(50.0, ne.horizontalDistance, 1e-12)
        assertEquals(36.86989764584402, ne.targetBearingDegrees!!, 1e-10)
        assertEquals(SettingOutCardinalDirection.NORTHEAST, ne.direction.classification)
        assertEquals(Quadrant.NE, ne.targetQb!!.quadrant)

        val se = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("Q2", 540.0, 470.0))
        )
        assertEquals(126.86989764584402, se.targetBearingDegrees!!, 1e-10)
        assertEquals(SettingOutCardinalDirection.SOUTHEAST, se.direction.classification)

        val sw = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("Q3", 470.0, 460.0))
        )
        assertEquals(216.86989764584402, sw.targetBearingDegrees!!, 1e-10)
        assertEquals(SettingOutCardinalDirection.SOUTHWEST, sw.direction.classification)

        val nw = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(station, SettingOutTarget("Q4", 460.0, 530.0))
        )
        assertEquals(306.86989764584402, nw.targetBearingDegrees!!, 1e-10)
        assertEquals(SettingOutCardinalDirection.NORTHWEST, nw.direction.classification)

        val coincident = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(
                SettingOutStation("BM-1", 2500.5, 4100.25),
                SettingOutTarget("PEG-1", 2500.5, 4100.25)
            )
        )
        assertTrue(coincident.isCoincidentZeroDistance)
        assertFalse(coincident.isTargetBearingDefined)
        assertNull(coincident.targetBearingDegrees)
        assertNull(coincident.turn)
        assertEquals(SettingOutCardinalDirection.COINCIDENT, coincident.direction.classification)
        assertTrue(coincident.warnings.any { it.code == SettingOutWarningCode.COINCIDENT_STATION_AND_TARGET })

        assertValidationError {
            SettingOutMath.calculateSettingOutFromCoordinates(
                SettingOutCoordinateInput(
                    SettingOutStation("BM-1", 2500.5, 4100.25),
                    SettingOutTarget("PEG-1", 2500.5, 4100.25),
                    rejectCoincidentTarget = true
                )
            )
        }

        val large = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(
                SettingOutStation("UTM-S", 543210.123456, 9123456.654321),
                SettingOutTarget("UTM-T", 543250.123456, 9123486.654321)
            )
        )
        assertEquals(50.0, large.horizontalDistance, 1e-9)

        val negative = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(
                SettingOutStation("LOC-0", -500.25, -1200.5),
                SettingOutTarget("LOC-1", -530.25, -1240.5)
            )
        )
        assertEquals(50.0, negative.horizontalDistance, 1e-12)
        assertEquals(SettingOutCardinalDirection.SOUTHWEST, negative.direction.classification)
    }

    @Test
    fun `3_polar forward computation bearings zero distance and invalid inputs`() {
        val station = SettingOutStation("STN-A", 1000.0, 2000.0)

        val polar360 = SettingOutMath.calculateSettingOutFromPolar(
            SettingOutPolarInput(
                station = station,
                targetPointId = "T-360",
                bearingDecimal = 360.0,
                horizontalDistance = 100.0
            )
        )
        assertEquals(0.0, polar360.targetBearingDegrees!!, 1e-12)
        assertEquals(1000.0, polar360.target.easting, 1e-12)
        assertEquals(2100.0, polar360.target.northing, 1e-12)
        assertEquals(SettingOutCardinalDirection.NORTH, polar360.direction.classification)

        val polarDms = SettingOutMath.calculateSettingOutFromPolar(
            SettingOutPolarInput(
                station = station,
                targetPointId = "T-SW",
                angleFormat = AngleFormat.DMS,
                bearingDms = SettingOutDmsInput(215, 30, 0.0),
                horizontalDistance = 125.75
            )
        )
        assertEquals(215.5, polarDms.targetBearingDegrees!!, 1e-12)
        assertEquals(SettingOutCardinalDirection.SOUTHWEST, polarDms.direction.classification)

        val inverseBack = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(
                station = station,
                target = SettingOutTarget("T-SW", polarDms.target.easting, polarDms.target.northing)
            )
        )
        assertEquals(125.75, inverseBack.horizontalDistance, 1e-11)
        assertEquals(215.5, inverseBack.targetBearingDegrees!!, 1e-11)

        val zeroDist = SettingOutMath.calculateSettingOutFromPolar(
            SettingOutPolarInput(
                station = station,
                targetPointId = "T-ZERO",
                bearingDecimal = 45.0,
                horizontalDistance = 0.0
            )
        )
        assertTrue(zeroDist.isZeroDistance)
        assertEquals(1000.0, zeroDist.target.easting, 1e-12)
        assertEquals(2000.0, zeroDist.target.northing, 1e-12)
        assertTrue(zeroDist.warnings.any { it.code == SettingOutWarningCode.ZERO_DISTANCE_STAKEOUT })

        assertValidationError {
            SettingOutMath.calculateSettingOutFromPolar(
                SettingOutPolarInput(station = station, bearingDecimal = 45.0, horizontalDistance = -0.1)
            )
        }
        for (bad in listOf(-1.0, 360.1, 720.0)) {
            assertValidationError {
                SettingOutMath.calculateSettingOutFromPolar(
                    SettingOutPolarInput(station = station, bearingDecimal = bad, horizontalDistance = 10.0)
                )
            }
        }
    }

    @Test
    fun `4_orientation backsight and angular turns wraparound 0 and 180 ambiguity`() {
        val station = SettingOutStation("OCC", 1000.0, 1000.0)

        val withBs = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(
                station = station,
                target = SettingOutTarget("DESIGN-1", 1050.0, 1050.0),
                orientation = SettingOutOrientationInput(
                    mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                    backsightPointId = "BS-CTRL",
                    backsightEasting = 1000.0,
                    backsightNorthing = 1100.0
                )
            )
        )
        assertTrue(withBs.isOrientationSupplied)
        assertEquals(0.0, withBs.orientationBearingDegrees!!, 1e-12)
        assertEquals(100.0, withBs.backsightDistance!!, 1e-12)
        assertNotNull(withBs.turn)
        assertEquals(45.0, withBs.turn!!.clockwiseTurnDegrees, 1e-12)
        assertEquals(315.0, withBs.turn!!.counterclockwiseTurnDegrees, 1e-12)
        assertEquals(SettingOutTurnDirection.CLOCKWISE, withBs.turn!!.shortestTurnDirection)
        assertEquals(50.0, withBs.turn!!.alongOrientationMetres!!, 1e-11)
        assertEquals(50.0, withBs.turn!!.perpendicularOffsetMetres!!, 1e-11)

        val wrapCw = SettingOutMath.calculateAngularTurn(350.0, 10.0, horizontalDistance = 100.0)
        assertEquals(20.0, wrapCw.clockwiseTurnDegrees, 1e-12)
        assertEquals(340.0, wrapCw.counterclockwiseTurnDegrees, 1e-12)
        assertEquals(20.0, wrapCw.shortestTurnDegrees, 1e-12)
        assertEquals(SettingOutTurnDirection.CLOCKWISE, wrapCw.shortestTurnDirection)

        val wrapCcw = SettingOutMath.calculateAngularTurn(10.0, 350.0, horizontalDistance = 100.0)
        assertEquals(340.0, wrapCcw.clockwiseTurnDegrees, 1e-12)
        assertEquals(20.0, wrapCcw.counterclockwiseTurnDegrees, 1e-12)
        assertEquals(SettingOutTurnDirection.COUNTERCLOCKWISE, wrapCcw.shortestTurnDirection)

        val zeroTurn = SettingOutMath.calculateSettingOutFromPolar(
            SettingOutPolarInput(
                station = station,
                bearingDecimal = 0.0,
                horizontalDistance = 80.0,
                orientation = SettingOutOrientationInput(
                    mode = SettingOutOrientationMode.KNOWN_BEARING,
                    bearingDecimal = 360.0
                )
            )
        )
        assertTrue(zeroTurn.turn!!.isAlignedZero)
        assertEquals(SettingOutTurnDirection.ZERO, zeroTurn.turn!!.shortestTurnDirection)
        assertTrue(zeroTurn.warnings.any { it.code == SettingOutWarningCode.ALIGNED_ZERO_TURN })

        val back180 = SettingOutMath.calculateSettingOutFromPolar(
            SettingOutPolarInput(
                station = station,
                bearingDecimal = 225.0,
                horizontalDistance = 60.0,
                orientation = SettingOutOrientationInput(
                    mode = SettingOutOrientationMode.KNOWN_BEARING,
                    bearingDecimal = 45.0
                )
            )
        )
        assertTrue(back180.turn!!.isOpposite180)
        assertEquals(SettingOutTurnDirection.STRAIGHT_BACK, back180.turn!!.shortestTurnDirection)
        assertEquals(180.0, back180.turn!!.shortestTurnDegrees, 1e-12)
        assertTrue(back180.warnings.any { it.code == SettingOutWarningCode.OPPOSITE_TURN_180_AMBIGUITY })

        assertValidationError {
            SettingOutMath.resolveSettingOutOrientation(
                station,
                SettingOutOrientationInput(
                    mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                    backsightPointId = "BS-SAME",
                    backsightEasting = 1000.0,
                    backsightNorthing = 1000.0
                )
            )
        }
    }

    @Test
    fun `5_validation nan infinity overflow unsupported bearing and formatting`() {
        for (bad in listOf(Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
            assertValidationError {
                SettingOutMath.calculateSettingOutFromCoordinates(
                    SettingOutCoordinateInput(
                        SettingOutStation("S", bad, 0.0),
                        SettingOutTarget("T", 10.0, 10.0)
                    )
                )
            }
            assertValidationError {
                SettingOutMath.calculateSettingOutFromPolar(
                    SettingOutPolarInput(
                        SettingOutStation("S", 0.0, 0.0),
                        bearingDecimal = 45.0,
                        horizontalDistance = bad
                    )
                )
            }
        }

        assertValidationError {
            SettingOutMath.calculateSettingOutFromCoordinates(
                SettingOutCoordinateInput(
                    SettingOutStation("S", SettingOutMath.MAX_COORDINATE_MAGNITUDE * 10.0, 0.0),
                    SettingOutTarget("T", 0.0, 0.0)
                )
            )
        }
        assertValidationError {
            SettingOutMath.calculateSettingOutFromPolar(
                SettingOutPolarInput(
                    SettingOutStation("S", 0.0, 0.0),
                    bearingSystem = BearingSystem.QB,
                    bearingDecimal = 45.0,
                    horizontalDistance = 10.0
                )
            )
        }

        val res = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(
                station = SettingOutStation("S1", 1000.123456, 2000.654321),
                target = SettingOutTarget("T1", 1030.123456, 2040.654321)
            )
        )
        assertFalse(res.isOrientationSupplied)
        assertNull(res.turn)
        val formatted = SettingOutMath.formatSettingOutResult(
            res,
            SettingOutFormatOptions(coordinatePrecision = 3, distancePrecision = 2, bearingDecimalPrecision = 2)
        )
        assertEquals("50.00 m", formatted.horizontalDistance)
        assertEquals("+30.00 m", formatted.deltaE)
        assertEquals("+40.00 m", formatted.deltaN)
        assertEquals("36.87°", formatted.targetBearingDecimal)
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
