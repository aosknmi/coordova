package com.coordova.app.ui.traverse

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.DistanceUnit
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException
import com.coordova.app.domain.surveying.TraverseInput
import com.coordova.app.domain.surveying.TraverseLegInput
import com.coordova.app.domain.surveying.TraverseResult

data class TraverseLegUiState(
    val id: String,
    val fromStation: String,
    val toStation: String,
    val quadrant: Quadrant = Quadrant.NE,
    val bearingDecimal: String = "",
    val dmsDegrees: String = "",
    val dmsMinutes: String = "",
    val dmsSeconds: String = "",
    val distance: String = ""
)

data class TraverseUiState(
    val traverseName: String = "Traverse Survey 01",
    val startStation: String = "A",
    val startEasting: String = "500000.0000",
    val startNorthing: String = "800000.0000",
    val bearingSystem: BearingSystem = BearingSystem.WCB,
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val distanceUnit: DistanceUnit = DistanceUnit.METRES,
    val legs: List<TraverseLegUiState> = defaultSampleLegs(),
    val result: TraverseResult? = null,
    val lastCalculatedInput: TraverseInput? = null,
    val errorMessage: String? = null
)

private fun defaultSampleLegs(): List<TraverseLegUiState> = listOf(
    TraverseLegUiState(
        id = "leg-1",
        fromStation = "A",
        toStation = "B",
        quadrant = Quadrant.NE,
        bearingDecimal = "45",
        dmsDegrees = "45",
        dmsMinutes = "0",
        dmsSeconds = "0",
        distance = "100"
    ),
    TraverseLegUiState(
        id = "leg-2",
        fromStation = "B",
        toStation = "C",
        quadrant = Quadrant.SE,
        bearingDecimal = "135",
        dmsDegrees = "135",
        dmsMinutes = "0",
        dmsSeconds = "0",
        distance = "100"
    )
)

class TraverseViewModel : ViewModel() {
    var uiState by mutableStateOf(TraverseUiState())
        private set

    private var nextLegCounter = 3

    fun updateHeader(transform: (TraverseUiState) -> TraverseUiState) {
        val updated = transform(uiState)
        val syncedLegs = if (updated.legs.isNotEmpty() && updated.startStation != uiState.startStation) {
            updated.legs.mapIndexed { idx, leg ->
                if (idx == 0) leg.copy(fromStation = updated.startStation) else leg
            }
        } else {
            updated.legs
        }
        uiState = updated.copy(legs = syncedLegs)
    }

    fun updateLeg(index: Int, transform: (TraverseLegUiState) -> TraverseLegUiState) {
        val currentLegs = uiState.legs.toMutableList()
        if (index !in currentLegs.indices) return
        val oldLeg = currentLegs[index]
        val newLeg = transform(oldLeg)
        currentLegs[index] = newLeg

        // Automatically keep sequential chain synchronized when To Station changes
        if (newLeg.toStation != oldLeg.toStation && index + 1 < currentLegs.size) {
            currentLegs[index + 1] = currentLegs[index + 1].copy(fromStation = newLeg.toStation)
        }

        uiState = uiState.copy(legs = currentLegs)
    }

    fun addLeg() {
        val prevTo = uiState.legs.lastOrNull()?.toStation?.trim().orEmpty()
        val fromStation = prevTo.ifEmpty { uiState.startStation.trim() }
        val newLeg = TraverseLegUiState(
            id = "leg-${nextLegCounter++}",
            fromStation = fromStation,
            toStation = "STN-${uiState.legs.size + 1}"
        )
        uiState = uiState.copy(
            legs = uiState.legs + newLeg,
            result = null,
            lastCalculatedInput = null,
            errorMessage = null
        )
    }

    fun removeLeg(index: Int) {
        if (uiState.legs.size <= 1 || index !in uiState.legs.indices) return
        val updated = uiState.legs.toMutableList()
        updated.removeAt(index)
        // Re-chain From Station after removal
        val rechained = updated.mapIndexed { idx, leg ->
            val expectedFrom = if (idx == 0) uiState.startStation else updated[idx - 1].toStation
            leg.copy(fromStation = expectedFrom)
        }
        uiState = uiState.copy(
            legs = rechained,
            result = null,
            lastCalculatedInput = null,
            errorMessage = null
        )
    }

    fun calculate() {
        try {
            val startE = parseDouble(uiState.startEasting, "Starting Easting")
            val startN = parseDouble(uiState.startNorthing, "Starting Northing")

            val legInputs = uiState.legs.mapIndexed { idx, leg ->
                val legNum = idx + 1
                val dist = parseDouble(leg.distance, "Leg $legNum Distance")
                if (uiState.angleFormat == AngleFormat.DECIMAL) {
                    TraverseLegInput(
                        fromStation = leg.fromStation,
                        toStation = leg.toStation,
                        quadrant = leg.quadrant,
                        bearingDecimal = parseDouble(leg.bearingDecimal, "Leg $legNum Bearing"),
                        distance = dist
                    )
                } else {
                    TraverseLegInput(
                        fromStation = leg.fromStation,
                        toStation = leg.toStation,
                        quadrant = leg.quadrant,
                        bearingDmsDegrees = parseInt(leg.dmsDegrees, "Leg $legNum Degrees"),
                        bearingDmsMinutes = parseInt(leg.dmsMinutes, "Leg $legNum Minutes"),
                        bearingDmsSeconds = parseDouble(leg.dmsSeconds, "Leg $legNum Seconds"),
                        distance = dist
                    )
                }
            }

            val input = TraverseInput(
                traverseName = uiState.traverseName,
                startStation = uiState.startStation,
                startEasting = startE,
                startNorthing = startN,
                bearingSystem = uiState.bearingSystem,
                angleFormat = uiState.angleFormat,
                distanceUnit = uiState.distanceUnit,
                legs = legInputs
            )

            val computed = SurveyMath.calculateSequentialTraverse(input)
            uiState = uiState.copy(
                result = computed,
                lastCalculatedInput = input,
                errorMessage = null
            )
        } catch (ex: SurveyValidationException) {
            // Never retain stale results after a failed calculation
            uiState = uiState.copy(
                result = null,
                lastCalculatedInput = null,
                errorMessage = ex.message
            )
        }
    }

    fun reset() {
        uiState = TraverseUiState(
            traverseName = "",
            startStation = "",
            startEasting = "",
            startNorthing = "",
            bearingSystem = BearingSystem.WCB,
            angleFormat = AngleFormat.DECIMAL,
            distanceUnit = DistanceUnit.METRES,
            legs = listOf(
                TraverseLegUiState(
                    id = "leg-${nextLegCounter++}",
                    fromStation = "",
                    toStation = ""
                )
            ),
            result = null,
            lastCalculatedInput = null,
            errorMessage = null
        )
    }

    fun loadTraverseInput(input: TraverseInput) {
        val loadedLegs = input.legs.map { leg ->
            TraverseLegUiState(
                id = "leg-${nextLegCounter++}",
                fromStation = leg.fromStation,
                toStation = leg.toStation,
                quadrant = leg.quadrant,
                bearingDecimal = leg.bearingDecimal?.toString().orEmpty(),
                dmsDegrees = leg.bearingDmsDegrees?.toString().orEmpty(),
                dmsMinutes = leg.bearingDmsMinutes?.toString().orEmpty(),
                dmsSeconds = leg.bearingDmsSeconds?.toString().orEmpty(),
                distance = leg.distance.toString()
            )
        }
        uiState = TraverseUiState(
            traverseName = input.traverseName,
            startStation = input.startStation,
            startEasting = input.startEasting.toString(),
            startNorthing = input.startNorthing.toString(),
            bearingSystem = input.bearingSystem,
            angleFormat = input.angleFormat,
            distanceUnit = input.distanceUnit,
            legs = loadedLegs.ifEmpty {
                listOf(TraverseLegUiState(id = "leg-${nextLegCounter++}", fromStation = input.startStation, toStation = ""))
            },
            result = null,
            lastCalculatedInput = null,
            errorMessage = null
        )
        calculate()
    }

    fun buildCsvExport(): String? {
        val res = uiState.result ?: return null
        return SurveyMath.exportTraverseScheduleToCsv(res)
    }

    private fun parseDouble(raw: String, label: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toDoubleOrNull()
            ?: throw SurveyValidationException("$label must be a valid finite number.")
    }

    private fun parseInt(raw: String, label: String): Int {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toIntOrNull()
            ?: throw SurveyValidationException("$label must be a whole integer.")
    }
}
