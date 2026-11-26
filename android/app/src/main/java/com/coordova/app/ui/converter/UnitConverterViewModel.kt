package com.coordova.app.ui.converter

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.domain.surveying.AngularConversionResult
import com.coordova.app.domain.surveying.AngularConvertUnit
import com.coordova.app.domain.surveying.AreaConversionResult
import com.coordova.app.domain.surveying.AreaConvertUnit
import com.coordova.app.domain.surveying.ConverterCategory
import com.coordova.app.domain.surveying.CoordinateConversionMode
import com.coordova.app.domain.surveying.DistanceConversionResult
import com.coordova.app.domain.surveying.DistanceConvertUnit
import com.coordova.app.domain.surveying.GeographicAxis
import com.coordova.app.domain.surveying.GeographicNotationConversionResult
import com.coordova.app.domain.surveying.PlanarCoordinateConversionResult
import com.coordova.app.domain.surveying.SurveyValidationException
import com.coordova.app.domain.surveying.UnitConverter

data class UnitConverterUiState(
    val category: ConverterCategory = ConverterCategory.DISTANCE,
    val displayDecimals: Int = 4,

    // Distance
    val distInput: String = "100",
    val distFrom: DistanceConvertUnit = DistanceConvertUnit.METRES,
    val distTo: DistanceConvertUnit = DistanceConvertUnit.FEET,

    // Area
    val areaInput: String = "2.5",
    val areaFrom: AreaConvertUnit = AreaConvertUnit.HECTARES,
    val areaTo: AreaConvertUnit = AreaConvertUnit.ACRES,

    // Angular
    val angFrom: AngularConvertUnit = AngularConvertUnit.DECIMAL_DEGREES,
    val angTo: AngularConvertUnit = AngularConvertUnit.GRADIANS,
    val angInput: String = "45.5025",
    val angDmsNegative: Boolean = false,
    val angDmsDeg: String = "45",
    val angDmsMin: String = "30",
    val angDmsSec: String = "09",

    // Coordinate Notation & Precision
    val coordMode: CoordinateConversionMode = CoordinateConversionMode.PLANAR_UNITS_PRECISION,
    val planarEasting: String = "500070.7107",
    val planarNorthing: String = "800070.7107",
    val planarFrom: DistanceConvertUnit = DistanceConvertUnit.METRES,
    val planarTo: DistanceConvertUnit = DistanceConvertUnit.FEET,
    val planarDecimals: Int = 4,

    val geoAxis: GeographicAxis = GeographicAxis.LATITUDE,
    val geoDdInput: String = "6.524379",
    val geoDmsNeg: Boolean = false,
    val geoDmsDeg: String = "6",
    val geoDmsMin: String = "31",
    val geoDmsSec: String = "27.7644",
    val geoSecPrecision: Int = 4,

    // Evaluated outputs
    val distanceResult: DistanceConversionResult? = null,
    val areaResult: AreaConversionResult? = null,
    val angularResult: AngularConversionResult? = null,
    val planarResult: PlanarCoordinateConversionResult? = null,
    val geoResult: GeographicNotationConversionResult? = null,
    val errorMessage: String? = null
)

class UnitConverterViewModel : ViewModel() {
    var uiState by mutableStateOf(evaluate(UnitConverterUiState()))
        private set

    fun updateState(transform: (UnitConverterUiState) -> UnitConverterUiState) {
        uiState = evaluate(transform(uiState))
    }

    fun applyDefaults(coordPrecision: Int, @Suppress("UNUSED_PARAMETER") distancePrecision: Int) {
        if (uiState.displayDecimals != coordPrecision || uiState.planarDecimals != coordPrecision) {
            uiState = evaluate(
                uiState.copy(
                    displayDecimals = coordPrecision,
                    planarDecimals = coordPrecision
                )
            )
        }
    }

    fun swapUnits() {
        val s = uiState
        val next = when (s.category) {
            ConverterCategory.DISTANCE -> s.copy(distFrom = s.distTo, distTo = s.distFrom)
            ConverterCategory.AREA -> s.copy(areaFrom = s.areaTo, areaTo = s.areaFrom)
            ConverterCategory.ANGULAR -> {
                val res = s.angularResult
                val withInput = if (res != null) {
                    if (s.angTo == AngularConvertUnit.DMS) {
                        s.copy(
                            angDmsNegative = res.signedDms.sign < 0,
                            angDmsDeg = res.signedDms.degrees.toString(),
                            angDmsMin = res.signedDms.minutes.toString(),
                            angDmsSec = res.signedDms.seconds.toString()
                        )
                    } else if (res.signedOutputNumeric != null) {
                        s.copy(angInput = res.signedOutputNumeric.toString())
                    } else s
                } else s
                withInput.copy(angFrom = s.angTo, angTo = s.angFrom)
            }
            ConverterCategory.COORDINATE_NOTATION -> when (s.coordMode) {
                CoordinateConversionMode.PLANAR_UNITS_PRECISION ->
                    s.copy(planarFrom = s.planarTo, planarTo = s.planarFrom)
                CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS ->
                    s.copy(coordMode = CoordinateConversionMode.GEOGRAPHIC_DMS_TO_DD)
                CoordinateConversionMode.GEOGRAPHIC_DMS_TO_DD ->
                    s.copy(coordMode = CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS)
            }
        }
        uiState = evaluate(next)
    }

    fun clearInputs() {
        val s = uiState
        val next = when (s.category) {
            ConverterCategory.DISTANCE -> s.copy(distInput = "")
            ConverterCategory.AREA -> s.copy(areaInput = "")
            ConverterCategory.ANGULAR -> s.copy(
                angInput = "",
                angDmsNegative = false,
                angDmsDeg = "",
                angDmsMin = "",
                angDmsSec = ""
            )
            ConverterCategory.COORDINATE_NOTATION ->
                if (s.coordMode == CoordinateConversionMode.PLANAR_UNITS_PRECISION) {
                    s.copy(planarEasting = "", planarNorthing = "")
                } else {
                    s.copy(geoDdInput = "", geoDmsNeg = false, geoDmsDeg = "", geoDmsMin = "", geoDmsSec = "")
                }
        }
        uiState = evaluate(next)
    }

    private fun parseRequiredDouble(raw: String, label: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toDoubleOrNull() ?: throw SurveyValidationException("$label must be a valid number.")
    }

    private fun parseRequiredInt(raw: String, label: String): Int {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toIntOrNull() ?: throw SurveyValidationException("$label must be a whole integer.")
    }

    private fun evaluate(state: UnitConverterUiState): UnitConverterUiState {
        return try {
            when (state.category) {
                ConverterCategory.DISTANCE -> {
                    val v = parseRequiredDouble(state.distInput, "Distance value")
                    val res = UnitConverter.convertDistance(v, state.distFrom, state.distTo)
                    state.copy(distanceResult = res, errorMessage = null)
                }
                ConverterCategory.AREA -> {
                    val v = parseRequiredDouble(state.areaInput, "Area value")
                    val res = UnitConverter.convertArea(v, state.areaFrom, state.areaTo)
                    state.copy(areaResult = res, errorMessage = null)
                }
                ConverterCategory.ANGULAR -> {
                    val secPrec = state.displayDecimals.coerceIn(0, 6)
                    val res = if (state.angFrom == AngularConvertUnit.DMS) {
                        val d = parseRequiredInt(state.angDmsDeg, "Degrees")
                        val m = parseRequiredInt(state.angDmsMin, "Minutes")
                        val s = parseRequiredDouble(state.angDmsSec, "Seconds")
                        UnitConverter.convertAngle(
                            fromUnit = state.angFrom,
                            toUnit = state.angTo,
                            dmsDegrees = d,
                            dmsMinutes = m,
                            dmsSeconds = s,
                            dmsIsNegative = state.angDmsNegative || d < 0,
                            secondsPrecision = secPrec
                        )
                    } else {
                        val v = parseRequiredDouble(state.angInput, "Angle value")
                        UnitConverter.convertAngle(
                            fromUnit = state.angFrom,
                            toUnit = state.angTo,
                            value = v,
                            secondsPrecision = secPrec
                        )
                    }
                    state.copy(angularResult = res, errorMessage = null)
                }
                ConverterCategory.COORDINATE_NOTATION -> {
                    when (state.coordMode) {
                        CoordinateConversionMode.PLANAR_UNITS_PRECISION -> {
                            val e = parseRequiredDouble(state.planarEasting, "Easting")
                            val n = parseRequiredDouble(state.planarNorthing, "Northing")
                            val res = UnitConverter.convertPlanarCoordinates(
                                easting = e,
                                northing = n,
                                fromUnit = state.planarFrom,
                                toUnit = state.planarTo,
                                precisionDecimals = state.planarDecimals
                            )
                            state.copy(planarResult = res, geoResult = null, errorMessage = null)
                        }
                        CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS -> {
                            val dd = parseRequiredDouble(state.geoDdInput, "Decimal degrees")
                            val res = UnitConverter.convertCoordinateNotation(
                                direction = state.coordMode,
                                axis = state.geoAxis,
                                decimalDegrees = dd,
                                secondsPrecision = state.geoSecPrecision
                            )
                            state.copy(geoResult = res, planarResult = null, errorMessage = null)
                        }
                        CoordinateConversionMode.GEOGRAPHIC_DMS_TO_DD -> {
                            val d = parseRequiredInt(state.geoDmsDeg, "Degrees")
                            val m = parseRequiredInt(state.geoDmsMin, "Minutes")
                            val s = parseRequiredDouble(state.geoDmsSec, "Seconds")
                            val res = UnitConverter.convertCoordinateNotation(
                                direction = state.coordMode,
                                axis = state.geoAxis,
                                dmsDegrees = d,
                                dmsMinutes = m,
                                dmsSeconds = s,
                                dmsIsNegative = state.geoDmsNeg || d < 0,
                                secondsPrecision = state.geoSecPrecision
                            )
                            state.copy(geoResult = res, planarResult = null, errorMessage = null)
                        }
                    }
                }
            }
        } catch (ex: SurveyValidationException) {
            state.copy(
                distanceResult = null,
                areaResult = null,
                angularResult = null,
                planarResult = null,
                geoResult = null,
                errorMessage = ex.message
            )
        }
    }
}
