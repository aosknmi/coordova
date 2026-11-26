package com.coordova.app.ui.coordinate

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.CoordinateInput
import com.coordova.app.domain.surveying.CoordinateResult
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException

data class CoordinateUiState(
    val startStation: String = "STN-01",
    val targetStation: String = "STN-02",
    val startEasting: String = "",
    val startNorthing: String = "",
    val bearingSystem: BearingSystem = BearingSystem.WCB,
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val quadrant: Quadrant = Quadrant.NE,
    val bearingDecimal: String = "",
    val dmsDegrees: String = "",
    val dmsMinutes: String = "",
    val dmsSeconds: String = "",
    val distance: String = "",
    val result: CoordinateResult? = null,
    val errorMessage: String? = null
)

class CoordinateViewModel : ViewModel() {
    var uiState by mutableStateOf(CoordinateUiState())
        private set

    fun updateState(transform: (CoordinateUiState) -> CoordinateUiState) {
        uiState = transform(uiState)
    }

    fun calculate() {
        try {
            val sE = parseDouble(uiState.startEasting, "Starting Easting")
            val sN = parseDouble(uiState.startNorthing, "Starting Northing")
            val dist = parseDouble(uiState.distance, "Distance")

            val input = if (uiState.angleFormat == AngleFormat.DECIMAL) {
                CoordinateInput(
                    startStation = uiState.startStation,
                    targetStation = uiState.targetStation,
                    startEasting = sE,
                    startNorthing = sN,
                    bearingSystem = uiState.bearingSystem,
                    angleFormat = AngleFormat.DECIMAL,
                    quadrant = uiState.quadrant,
                    bearingDecimal = parseDouble(uiState.bearingDecimal, "Bearing value"),
                    distance = dist
                )
            } else {
                CoordinateInput(
                    startStation = uiState.startStation,
                    targetStation = uiState.targetStation,
                    startEasting = sE,
                    startNorthing = sN,
                    bearingSystem = uiState.bearingSystem,
                    angleFormat = AngleFormat.DMS,
                    quadrant = uiState.quadrant,
                    bearingDmsDegrees = parseInt(uiState.dmsDegrees, "Degrees"),
                    bearingDmsMinutes = parseInt(uiState.dmsMinutes, "Minutes"),
                    bearingDmsSeconds = parseDouble(uiState.dmsSeconds, "Seconds"),
                    distance = dist
                )
            }

            val computed = SurveyMath.calculateCoordinates(input)
            uiState = uiState.copy(result = computed, errorMessage = null)
        } catch (ex: SurveyValidationException) {
            uiState = uiState.copy(result = null, errorMessage = ex.message)
        }
    }

    fun loadSavedResult(res: CoordinateResult) {
        uiState = CoordinateUiState(
            startStation = res.startStation,
            targetStation = res.targetStation,
            startEasting = SurveyMath.formatFixedClean(res.startEasting, 4),
            startNorthing = SurveyMath.formatFixedClean(res.startNorthing, 4),
            bearingSystem = BearingSystem.WCB,
            angleFormat = AngleFormat.DECIMAL,
            bearingDecimal = SurveyMath.formatFixedClean(res.wcbDegrees, 6),
            distance = SurveyMath.formatFixedClean(res.distance, 4),
            result = res,
            errorMessage = null
        )
    }

    fun applyDefaults(bearingSystem: BearingSystem, angleFormat: AngleFormat) {
        if (uiState.result == null && uiState.startEasting.isEmpty() && uiState.distance.isEmpty()) {
            uiState = uiState.copy(bearingSystem = bearingSystem, angleFormat = angleFormat)
        }
    }

    fun reset() {
        uiState = CoordinateUiState(startStation = "", targetStation = "")
    }

    private fun parseDouble(raw: String, label: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toDoubleOrNull() ?: throw SurveyValidationException("$label must be a valid number.")
    }

    private fun parseInt(raw: String, label: String): Int {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toIntOrNull() ?: throw SurveyValidationException("$label must be a whole integer.")
    }
}
