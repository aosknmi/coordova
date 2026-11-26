package com.coordova.app.ui.distance

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.domain.surveying.DistanceInput
import com.coordova.app.domain.surveying.DistanceResult
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException

data class DistanceUiState(
    val pointAName: String = "PT-A",
    val eastingA: String = "",
    val northingA: String = "",
    val pointBName: String = "PT-B",
    val eastingB: String = "",
    val northingB: String = "",
    val result: DistanceResult? = null,
    val errorMessage: String? = null
)

class DistanceViewModel : ViewModel() {
    var uiState by mutableStateOf(DistanceUiState())
        private set

    fun updateState(transform: (DistanceUiState) -> DistanceUiState) {
        uiState = transform(uiState)
    }

    fun calculate() {
        try {
            val ea = parseDouble(uiState.eastingA, "Point A Easting")
            val na = parseDouble(uiState.northingA, "Point A Northing")
            val eb = parseDouble(uiState.eastingB, "Point B Easting")
            val nb = parseDouble(uiState.northingB, "Point B Northing")

            val computed = SurveyMath.calculateDistanceAndBearing(
                DistanceInput(
                    pointAName = uiState.pointAName,
                    pointBName = uiState.pointBName,
                    eastingA = ea,
                    northingA = na,
                    eastingB = eb,
                    northingB = nb
                )
            )
            uiState = uiState.copy(result = computed, errorMessage = null)
        } catch (ex: SurveyValidationException) {
            uiState = uiState.copy(result = null, errorMessage = ex.message)
        }
    }

    fun loadSavedResult(res: DistanceResult) {
        uiState = DistanceUiState(
            pointAName = res.pointAName,
            eastingA = SurveyMath.formatFixedClean(res.eastingA, 4),
            northingA = SurveyMath.formatFixedClean(res.northingA, 4),
            pointBName = res.pointBName,
            eastingB = SurveyMath.formatFixedClean(res.eastingB, 4),
            northingB = SurveyMath.formatFixedClean(res.northingB, 4),
            result = res,
            errorMessage = null
        )
    }

    fun reset() {
        uiState = DistanceUiState()
    }

    private fun parseDouble(raw: String, label: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toDoubleOrNull() ?: throw SurveyValidationException("$label must be a valid number.")
    }
}
