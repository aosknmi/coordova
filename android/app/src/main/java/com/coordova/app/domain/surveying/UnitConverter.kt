package com.coordova.app.domain.surveying

import java.util.Locale
import kotlin.math.abs

enum class ConverterCategory(val label: String) {
    DISTANCE("Distance"),
    AREA("Area"),
    ANGULAR("Angular"),
    COORDINATE_NOTATION("Coordinate")
}

enum class DistanceConvertUnit(
    val title: String,
    val symbol: String,
    val factorToMetre: Double
) {
    MILLIMETRES("Millimetres", "mm", 0.001),
    CENTIMETRES("Centimetres", "cm", 0.01),
    METRES("Metres", "m", 1.0),
    KILOMETRES("Kilometres", "km", 1000.0),
    INCHES("Inches", "in", 0.0254),
    FEET("Feet", "ft", 0.3048),
    YARDS("Yards", "yd", 0.9144),
    MILES("Miles", "mi", 1609.344)
}

enum class AreaConvertUnit(
    val title: String,
    val symbol: String,
    val factorToSqMetre: Double
) {
    SQ_MILLIMETRES("Square millimetres", "mm²", 1e-6),
    SQ_CENTIMETRES("Square centimetres", "cm²", 1e-4),
    SQ_METRES("Square metres", "m²", 1.0),
    HECTARES("Hectares", "ha", 10000.0),
    SQ_KILOMETRES("Square kilometres", "km²", 1000000.0),
    SQ_FEET("Square feet", "ft²", 0.3048 * 0.3048),
    SQ_YARDS("Square yards", "yd²", 0.9144 * 0.9144),
    ACRES("Acres", "ac", 43560.0 * 0.3048 * 0.3048)
}

enum class AngularConvertUnit(val title: String, val symbol: String) {
    DECIMAL_DEGREES("Decimal Degrees", "°"),
    DMS("Degrees, Minutes, Seconds", "° ' \""),
    RADIANS("Radians", "rad"),
    GRADIANS("Gradians / Gons", "gon")
}

enum class CoordinateConversionMode(val label: String) {
    PLANAR_UNITS_PRECISION("Planar E / N Units"),
    GEOGRAPHIC_DD_TO_DMS("DD -> DMS"),
    GEOGRAPHIC_DMS_TO_DD("DMS -> DD")
}

enum class GeographicAxis(val label: String) {
    LATITUDE("Latitude (N/S · ±90°)"),
    LONGITUDE("Longitude (E/W · ±180°)"),
    UNSPECIFIED("Unspecified Signed")
}

data class DistanceConversionResult(
    val inputValue: Double,
    val fromUnit: DistanceConvertUnit,
    val toUnit: DistanceConvertUnit,
    val baseMetres: Double,
    val outputValue: Double,
    val allUnits: Map<DistanceConvertUnit, Double>,
    val notice: String? = null
)

data class AreaConversionResult(
    val inputValue: Double,
    val fromUnit: AreaConvertUnit,
    val toUnit: AreaConvertUnit,
    val baseSqMetres: Double,
    val outputValue: Double,
    val allUnits: Map<AreaConvertUnit, Double>,
    val notice: String? = null
)

data class AngularConversionResult(
    val fromUnit: AngularConvertUnit,
    val toUnit: AngularConvertUnit,
    val signedDegrees: Double,
    val signedDms: DmsValue,
    val signedRadians: Double,
    val signedGradians: Double,
    val signedOutputNumeric: Double?,
    val signedOutputFormatted: String,
    val normalizedWcbDegrees: Double,
    val normalizedWcbDms: DmsValue,
    val normalizedWcbRadians: Double,
    val normalizedWcbGradians: Double,
    val normalizedOutputFormatted: String
)

data class PlanarCoordinateConversionResult(
    val inputEasting: Double,
    val inputNorthing: Double,
    val fromUnit: DistanceConvertUnit,
    val toUnit: DistanceConvertUnit,
    val outputEasting: Double,
    val outputNorthing: Double,
    val formattedEasting: String,
    val formattedNorthing: String,
    val precisionDecimals: Int,
    val disclaimer: String
)

data class GeographicNotationConversionResult(
    val direction: CoordinateConversionMode,
    val axis: GeographicAxis,
    val decimalDegrees: Double,
    val dms: DmsValue,
    val formattedDms: String,
    val formattedDmsWithHemisphere: String,
    val formattedDecimal: String,
    val secondsPrecision: Int,
    val disclaimer: String
)

object UnitConverter {
    private const val DEG_PER_GON = 0.9
    private const val GON_PER_DEG = 10.0 / 9.0

    private fun requireFiniteValue(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label must be a valid finite number.")
        }
        return value
    }

    private fun requireFiniteResult(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label exceeds finite Double precision range.")
        }
        return value
    }

    fun convertDistance(
        value: Double,
        fromUnit: DistanceConvertUnit,
        toUnit: DistanceConvertUnit
    ): DistanceConversionResult {
        requireFiniteValue(value, "Distance value")
        val baseMetres = requireFiniteResult(value * fromUnit.factorToMetre, "Base metre value")
        val output = if (fromUnit == toUnit) {
            value
        } else {
            requireFiniteResult(baseMetres / toUnit.factorToMetre, "Converted distance")
        }
        val all = DistanceConvertUnit.entries.associateWith { u ->
            if (u == fromUnit) value else requireFiniteResult(baseMetres / u.factorToMetre, u.title)
        }
        return DistanceConversionResult(
            inputValue = value,
            fromUnit = fromUnit,
            toUnit = toUnit,
            baseMetres = baseMetres,
            outputValue = output,
            allUnits = all,
            notice = if (value < 0.0) {
                "Negative distance represents a signed offset or delta rather than a positive ground span."
            } else null
        )
    }

    fun convertArea(
        value: Double,
        fromUnit: AreaConvertUnit,
        toUnit: AreaConvertUnit
    ): AreaConversionResult {
        requireFiniteValue(value, "Area value")
        val baseSqM = requireFiniteResult(value * fromUnit.factorToSqMetre, "Base square-metre value")
        val output = if (fromUnit == toUnit) {
            value
        } else {
            requireFiniteResult(baseSqM / toUnit.factorToSqMetre, "Converted area")
        }
        val all = AreaConvertUnit.entries.associateWith { u ->
            if (u == fromUnit) value else requireFiniteResult(baseSqM / u.factorToSqMetre, u.title)
        }
        return AreaConversionResult(
            inputValue = value,
            fromUnit = fromUnit,
            toUnit = toUnit,
            baseSqMetres = baseSqM,
            outputValue = output,
            allUnits = all,
            notice = if (value < 0.0) {
                "Negative area represents a signed area difference rather than a physical parcel area."
            } else null
        )
    }

    fun convertAngle(
        fromUnit: AngularConvertUnit,
        toUnit: AngularConvertUnit,
        value: Double? = null,
        dmsDegrees: Int? = null,
        dmsMinutes: Int? = null,
        dmsSeconds: Double? = null,
        dmsIsNegative: Boolean = false,
        secondsPrecision: Int = 4
    ): AngularConversionResult {
        if (secondsPrecision !in 0..6) {
            throw SurveyValidationException("DMS seconds precision must be between 0 and 6.")
        }

        val signedDegrees = when (fromUnit) {
            AngularConvertUnit.DMS -> {
                val d = dmsDegrees ?: throw SurveyValidationException("Degrees are required.")
                val m = dmsMinutes ?: throw SurveyValidationException("Minutes are required.")
                val s = dmsSeconds ?: throw SurveyValidationException("Seconds are required.")
                SurveyMath.dmsToDecimal(
                    degrees = d,
                    minutes = m,
                    seconds = s,
                    allowNegative = true,
                    isNegative = dmsIsNegative || d < 0
                )
            }
            AngularConvertUnit.DECIMAL_DEGREES -> {
                val v = value ?: throw SurveyValidationException("Angle value is required.")
                requireFiniteValue(v, "Angle in degrees")
            }
            AngularConvertUnit.RADIANS -> {
                val v = value ?: throw SurveyValidationException("Angle in radians is required.")
                requireFiniteValue(v, "Angle in radians")
                SurveyMath.radToDeg(v)
            }
            AngularConvertUnit.GRADIANS -> {
                val v = value ?: throw SurveyValidationException("Angle in gradians is required.")
                requireFiniteValue(v, "Angle in gradians")
                v * DEG_PER_GON
            }
        }
        requireFiniteResult(signedDegrees, "Angle in degrees")

        val signedRadians = if (fromUnit == AngularConvertUnit.RADIANS && value != null) {
            value
        } else {
            requireFiniteResult(SurveyMath.degToRad(signedDegrees), "Angle in radians")
        }
        val signedGradians = if (fromUnit == AngularConvertUnit.GRADIANS && value != null) {
            value
        } else {
            requireFiniteResult(signedDegrees * GON_PER_DEG, "Angle in gradians")
        }
        val signedDms = SurveyMath.decimalToDms(signedDegrees, secondsPrecision)

        val normDeg = SurveyMath.normalizeWcb(signedDegrees)
        val normDms = SurveyMath.decimalToDms(normDeg, secondsPrecision)
        val normRad = SurveyMath.degToRad(normDeg)
        val normGon = normDeg * GON_PER_DEG

        val signedNumeric: Double?
        val signedFormatted: String
        val normFormatted: String

        when (toUnit) {
            AngularConvertUnit.DECIMAL_DEGREES -> {
                signedNumeric = signedDegrees
                signedFormatted = "${SurveyMath.formatFixedClean(signedDegrees, 8)}°"
                normFormatted = "${SurveyMath.formatFixedClean(normDeg, 8)}°"
            }
            AngularConvertUnit.DMS -> {
                signedNumeric = null
                signedFormatted = signedDms.formatted(secondsPrecision)
                normFormatted = normDms.formatted(secondsPrecision)
            }
            AngularConvertUnit.RADIANS -> {
                signedNumeric = signedRadians
                signedFormatted = "${SurveyMath.formatFixedClean(signedRadians, 10)} rad"
                normFormatted = "${SurveyMath.formatFixedClean(normRad, 10)} rad"
            }
            AngularConvertUnit.GRADIANS -> {
                signedNumeric = signedGradians
                signedFormatted = "${SurveyMath.formatFixedClean(signedGradians, 8)} gon"
                normFormatted = "${SurveyMath.formatFixedClean(normGon, 8)} gon"
            }
        }

        return AngularConversionResult(
            fromUnit = fromUnit,
            toUnit = toUnit,
            signedDegrees = signedDegrees,
            signedDms = signedDms,
            signedRadians = signedRadians,
            signedGradians = signedGradians,
            signedOutputNumeric = signedNumeric,
            signedOutputFormatted = signedFormatted,
            normalizedWcbDegrees = normDeg,
            normalizedWcbDms = normDms,
            normalizedWcbRadians = normRad,
            normalizedWcbGradians = normGon,
            normalizedOutputFormatted = normFormatted
        )
    }

    fun convertPlanarCoordinates(
        easting: Double,
        northing: Double,
        fromUnit: DistanceConvertUnit,
        toUnit: DistanceConvertUnit,
        precisionDecimals: Int = 4
    ): PlanarCoordinateConversionResult {
        requireFiniteValue(easting, "Easting")
        requireFiniteValue(northing, "Northing")
        if (precisionDecimals !in 0..8) {
            throw SurveyValidationException("Display precision must be between 0 and 8.")
        }
        val eastRes = convertDistance(easting, fromUnit, toUnit)
        val northRes = convertDistance(northing, fromUnit, toUnit)
        return PlanarCoordinateConversionResult(
            inputEasting = easting,
            inputNorthing = northing,
            fromUnit = fromUnit,
            toUnit = toUnit,
            outputEasting = eastRes.outputValue,
            outputNorthing = northRes.outputValue,
            formattedEasting = SurveyMath.formatFixedClean(eastRes.outputValue, precisionDecimals),
            formattedNorthing = SurveyMath.formatFixedClean(northRes.outputValue, precisionDecimals),
            precisionDecimals = precisionDecimals,
            disclaimer = "Linear unit scaling & display precision only — NOT a Coordinate Reference System (CRS), datum, or projection transformation."
        )
    }

    fun convertCoordinateNotation(
        direction: CoordinateConversionMode,
        axis: GeographicAxis,
        decimalDegrees: Double? = null,
        dmsDegrees: Int? = null,
        dmsMinutes: Int? = null,
        dmsSeconds: Double? = null,
        dmsIsNegative: Boolean = false,
        secondsPrecision: Int = 4,
        decimalPrecision: Int = 7
    ): GeographicNotationConversionResult {
        if (direction == CoordinateConversionMode.PLANAR_UNITS_PRECISION) {
            throw SurveyValidationException("Use convertPlanarCoordinates for planar E/N conversion.")
        }
        if (secondsPrecision !in 0..6) {
            throw SurveyValidationException("Seconds precision must be between 0 and 6.")
        }
        if (decimalPrecision !in 0..10) {
            throw SurveyValidationException("Decimal precision must be between 0 and 10.")
        }
        val dd = if (direction == CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS) {
            val v = decimalDegrees ?: throw SurveyValidationException("Decimal degree coordinate is required.")
            requireFiniteValue(v, "Decimal degrees")
        } else {
            val d = dmsDegrees ?: throw SurveyValidationException("Degrees are required.")
            val m = dmsMinutes ?: throw SurveyValidationException("Minutes are required.")
            val s = dmsSeconds ?: throw SurveyValidationException("Seconds are required.")
            SurveyMath.dmsToDecimal(d, m, s, allowNegative = true, isNegative = dmsIsNegative || d < 0)
        }

        if (axis == GeographicAxis.LATITUDE && (dd < -90.0 || dd > 90.0)) {
            throw SurveyValidationException("Geographic Latitude must be between -90° and +90°.")
        }
        if (axis == GeographicAxis.LONGITUDE && (dd < -180.0 || dd > 180.0)) {
            throw SurveyValidationException("Geographic Longitude must be between -180° and +180°.")
        }

        val dms = SurveyMath.decimalToDms(dd, secondsPrecision)
        val absDmsStr = dms.copy(sign = 1).formatted(secondsPrecision)
        val hemiStr = when (axis) {
            GeographicAxis.LATITUDE -> "$absDmsStr ${if (dms.sign < 0) "S" else "N"}"
            GeographicAxis.LONGITUDE -> "$absDmsStr ${if (dms.sign < 0) "W" else "E"}"
            GeographicAxis.UNSPECIFIED -> dms.formatted(secondsPrecision)
        }

        return GeographicNotationConversionResult(
            direction = direction,
            axis = axis,
            decimalDegrees = dd,
            dms = dms,
            formattedDms = dms.formatted(secondsPrecision),
            formattedDmsWithHemisphere = hemiStr,
            formattedDecimal = "${SurveyMath.formatFixedClean(dd, decimalPrecision)}°",
            secondsPrecision = secondsPrecision,
            disclaimer = "Coordinate notation conversion only (DD <-> DMS within the same CRS/datum). Does not convert geographic coordinates into planar Easting/Northing."
        )
    }

    fun formatConverterNumber(value: Double, maxDecimals: Int = 6): String {
        requireFiniteValue(value, "Value")
        if (abs(value) == 0.0) return "0"
        if (abs(value) >= 1e12 || (abs(value) > 0.0 && abs(value) < 1e-8)) {
            return String.format(Locale.US, "%.6e", value)
        }
        val fixed = SurveyMath.formatFixedClean(value, maxDecimals)
        return if (fixed.contains('.')) fixed.trimEnd('0').trimEnd('.') else fixed
    }
}
