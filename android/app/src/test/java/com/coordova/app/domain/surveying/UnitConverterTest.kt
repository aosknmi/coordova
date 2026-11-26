package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test
import kotlin.math.PI

class UnitConverterTest {

    @Test
    fun distanceExactConversionsAndRoundTrip() {
        val ftToM = UnitConverter.convertDistance(100.0, DistanceConvertUnit.FEET, DistanceConvertUnit.METRES)
        assertEquals(30.48, ftToM.outputValue, 1e-12)

        val inchToMm = UnitConverter.convertDistance(1.0, DistanceConvertUnit.INCHES, DistanceConvertUnit.MILLIMETRES)
        assertEquals(25.4, inchToMm.outputValue, 1e-12)

        val ydToFt = UnitConverter.convertDistance(1.0, DistanceConvertUnit.YARDS, DistanceConvertUnit.FEET)
        assertEquals(3.0, ydToFt.outputValue, 1e-12)

        val miToM = UnitConverter.convertDistance(1.0, DistanceConvertUnit.MILES, DistanceConvertUnit.METRES)
        assertEquals(1609.344, miToM.outputValue, 1e-12)

        val roundTrip = UnitConverter.convertDistance(
            ftToM.outputValue,
            DistanceConvertUnit.METRES,
            DistanceConvertUnit.FEET
        )
        assertEquals(100.0, roundTrip.outputValue, 1e-12)
    }

    @Test
    fun areaExactConversionsZeroAndNegativeValues() {
        val haToM2 = UnitConverter.convertArea(2.5, AreaConvertUnit.HECTARES, AreaConvertUnit.SQ_METRES)
        assertEquals(25000.0, haToM2.outputValue, 1e-9)

        val sqFtToAcre = UnitConverter.convertArea(43560.0, AreaConvertUnit.SQ_FEET, AreaConvertUnit.ACRES)
        assertEquals(1.0, sqFtToAcre.outputValue, 1e-12)

        val sqYdToAcre = UnitConverter.convertArea(4840.0, AreaConvertUnit.SQ_YARDS, AreaConvertUnit.ACRES)
        assertEquals(1.0, sqYdToAcre.outputValue, 1e-12)

        val zero = UnitConverter.convertArea(0.0, AreaConvertUnit.ACRES, AreaConvertUnit.HECTARES)
        assertEquals(0.0, zero.outputValue, 1e-12)

        val neg = UnitConverter.convertArea(-1.0, AreaConvertUnit.HECTARES, AreaConvertUnit.SQ_METRES)
        assertEquals(-10000.0, neg.outputValue, 1e-9)
    }

    @Test
    fun angularSignedVsNormalizedAndBoundaries() {
        val negAngle = UnitConverter.convertAngle(
            fromUnit = AngularConvertUnit.DECIMAL_DEGREES,
            toUnit = AngularConvertUnit.GRADIANS,
            value = -45.0
        )
        assertEquals(-50.0, negAngle.signedGradians, 1e-12)
        assertEquals(315.0, negAngle.normalizedWcbDegrees, 1e-12)
        assertEquals(350.0, negAngle.normalizedWcbGradians, 1e-12)

        val gonBoundary = UnitConverter.convertAngle(
            fromUnit = AngularConvertUnit.GRADIANS,
            toUnit = AngularConvertUnit.DECIMAL_DEGREES,
            value = 400.0
        )
        assertEquals(360.0, gonBoundary.signedDegrees, 1e-12)
        assertEquals(0.0, gonBoundary.normalizedWcbDegrees, 1e-12)

        val radAngle = UnitConverter.convertAngle(
            fromUnit = AngularConvertUnit.RADIANS,
            toUnit = AngularConvertUnit.DMS,
            value = PI
        )
        assertEquals(180.0, radAngle.signedDegrees, 1e-12)
        assertEquals(180, radAngle.signedDms.degrees)

        val negZeroDms = UnitConverter.convertAngle(
            fromUnit = AngularConvertUnit.DMS,
            toUnit = AngularConvertUnit.DECIMAL_DEGREES,
            dmsDegrees = 0,
            dmsMinutes = 30,
            dmsSeconds = 0.0,
            dmsIsNegative = true
        )
        assertEquals(-0.5, negZeroDms.signedDegrees, 1e-12)
        assertEquals(359.5, negZeroDms.normalizedWcbDegrees, 1e-12)
    }

    @Test
    fun coordinatePlanarAndGeographicNotationValidation() {
        val planar = UnitConverter.convertPlanarCoordinates(
            easting = 500000.0,
            northing = 800000.0,
            fromUnit = DistanceConvertUnit.METRES,
            toUnit = DistanceConvertUnit.FEET,
            precisionDecimals = 4
        )
        assertEquals(500000.0 / 0.3048, planar.outputEasting, 1e-9)
        assertEquals(800000.0 / 0.3048, planar.outputNorthing, 1e-9)

        val geo = UnitConverter.convertCoordinateNotation(
            direction = CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS,
            axis = GeographicAxis.LATITUDE,
            decimalDegrees = -6.5,
            secondsPrecision = 2
        )
        assertEquals("06° 30' 00.00\" S", geo.formattedDmsWithHemisphere)

        try {
            UnitConverter.convertCoordinateNotation(
                direction = CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS,
                axis = GeographicAxis.LATITUDE,
                decimalDegrees = 95.0
            )
            fail("Expected latitude out of range error")
        } catch (_: SurveyValidationException) {
            // expected
        }

        try {
            UnitConverter.convertDistance(Double.NaN, DistanceConvertUnit.METRES, DistanceConvertUnit.FEET)
            fail("Expected NaN validation error")
        } catch (_: SurveyValidationException) {
            // expected
        }
    }
}
