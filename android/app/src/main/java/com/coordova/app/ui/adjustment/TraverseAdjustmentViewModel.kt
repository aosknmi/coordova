package com.coordova.app.ui.adjustment

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.domain.surveying.AdjustmentMethod
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.AngularConvention
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.DistanceUnit
import com.coordova.app.domain.surveying.ObservedAngleInput
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException
import com.coordova.app.domain.surveying.TraverseAdjustmentInput
import com.coordova.app.domain.surveying.TraverseAdjustmentLegInput
import com.coordova.app.domain.surveying.TraverseAdjustmentResult
import com.coordova.app.domain.surveying.TraverseInput
import com.coordova.app.domain.surveying.TraverseType

data class AdjustmentLegUiRow(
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

data class ObservedAngleUiRow(
    val id: String,
    val station: String,
    val angleDecimal: String = "",
    val dmsDegrees: String = "",
    val dmsMinutes: String = "",
    val dmsSeconds: String = "",
    val weight: String = ""
)

data class TraverseAdjustmentUiState(
    val projectName: String = "Parcel 14 Closure Adjustment",
    val traverseType: TraverseType = TraverseType.CLOSED,
    val startStation: String = "A",
    val startEasting: String = "1000.0000",
    val startNorthing: String = "2000.0000",
    val endControlStation: String = "E",
    val endControlEasting: String = "",
    val endControlNorthing: String = "",
    val bearingSystem: BearingSystem = BearingSystem.WCB,
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val distanceUnit: DistanceUnit = DistanceUnit.METRES,
    val adjustmentMethod: AdjustmentMethod = AdjustmentMethod.BOWDITCH,
    val hasAngularObservations: Boolean = false,
    val angularConvention: AngularConvention = AngularConvention.CLOCKWISE_INTERIOR,
    val openingControlBearingWcb: String = "",
    val closingControlBearingWcb: String = "",
    val legs: List<AdjustmentLegUiRow> = defaultClosedLoopSampleLegs(),
    val observedAngles: List<ObservedAngleUiRow> = defaultSampleAngles(),
    val result: TraverseAdjustmentResult? = null,
    val lastCalculatedInput: TraverseAdjustmentInput? = null,
    val errorMessage: String? = null
)

private fun defaultClosedLoopSampleLegs(): List<AdjustmentLegUiRow> = listOf(
    AdjustmentLegUiRow("adj-leg-1", "A", "B", Quadrant.NE, "0", "0", "0", "0", "100"),
    AdjustmentLegUiRow("adj-leg-2", "B", "C", Quadrant.NE, "90", "90", "0", "0", "200"),
    AdjustmentLegUiRow("adj-leg-3", "C", "D", Quadrant.SE, "180", "180", "0", "0", "100.4"),
    AdjustmentLegUiRow("adj-leg-4", "D", "A", Quadrant.NW, "270", "270", "0", "0", "199.6")
)

private fun defaultSampleAngles(): List<ObservedAngleUiRow> = listOf(
    ObservedAngleUiRow("ang-1", "A", "90", "90", "0", "0", ""),
    ObservedAngleUiRow("ang-2", "B", "90", "90", "0", "0", ""),
    ObservedAngleUiRow("ang-3", "C", "90", "90", "0", "0", ""),
    ObservedAngleUiRow("ang-4", "D", "90", "90", "0", "0", "")
)

class TraverseAdjustmentViewModel : ViewModel() {
    var uiState by mutableStateOf(TraverseAdjustmentUiState())
        private set

    private var counter = 10

    fun updateHeader(transform: (TraverseAdjustmentUiState) -> TraverseAdjustmentUiState) {
        val next = transform(uiState)
        val syncedLegs = if (next.legs.isNotEmpty() && next.startStation != uiState.startStation) {
            next.legs.mapIndexed { idx, leg ->
                if (idx == 0) leg.copy(fromStation = next.startStation) else leg
            }
        } else {
            next.legs
        }
        val synced = syncObservedAnglesToGeometry(next.copy(legs = syncedLegs))
        uiState = synced
    }

    fun switchComparisonMethod(method: AdjustmentMethod) {
        uiState = uiState.copy(adjustmentMethod = method)
        if (uiState.result != null) {
            calculate()
        }
    }

    fun updateLeg(index: Int, transform: (AdjustmentLegUiRow) -> AdjustmentLegUiRow) {
        val mutable = uiState.legs.toMutableList()
        if (index !in mutable.indices) return
        val prev = mutable[index]
        val updated = transform(prev)
        mutable[index] = updated
        if (updated.toStation != prev.toStation && index + 1 < mutable.size) {
            mutable[index + 1] = mutable[index + 1].copy(fromStation = updated.toStation)
        }
        uiState = syncObservedAnglesToGeometry(uiState.copy(legs = mutable))
    }

    fun updateObservedAngle(index: Int, transform: (ObservedAngleUiRow) -> ObservedAngleUiRow) {
        val mutable = uiState.observedAngles.toMutableList()
        if (index !in mutable.indices) return
        mutable[index] = transform(mutable[index])
        uiState = uiState.copy(observedAngles = mutable)
    }

    fun addLeg() {
        val lastTo = uiState.legs.lastOrNull()?.toStation?.trim().orEmpty()
        val from = lastTo.ifEmpty { uiState.startStation.trim() }
        val newLeg = AdjustmentLegUiRow(
            id = "adj-leg-${counter++}",
            fromStation = from,
            toStation = if (uiState.traverseType == TraverseType.CLOSED) uiState.startStation else "STN-${uiState.legs.size + 1}"
        )
        uiState = syncObservedAnglesToGeometry(
            uiState.copy(
                legs = uiState.legs + newLeg,
                result = null,
                lastCalculatedInput = null,
                errorMessage = null
            )
        )
    }

    fun removeLeg(index: Int) {
        if (uiState.legs.size <= 2 || index !in uiState.legs.indices) return
        val mutable = uiState.legs.toMutableList()
        mutable.removeAt(index)
        val rechained = mutable.mapIndexed { i, leg ->
            val expectedFrom = if (i == 0) uiState.startStation else mutable[i - 1].toStation
            leg.copy(fromStation = expectedFrom)
        }
        uiState = syncObservedAnglesToGeometry(
            uiState.copy(
                legs = rechained,
                result = null,
                lastCalculatedInput = null,
                errorMessage = null
            )
        )
    }

    fun importSequentialTraverse(traverse: TraverseInput) {
        val closesToStart = traverse.legs.lastOrNull()?.toStation
            ?.equals(traverse.startStation, ignoreCase = true) == true
        val inferredType = if (closesToStart) TraverseType.CLOSED else TraverseType.LINK
        val importedLegs = traverse.legs.map { leg ->
            AdjustmentLegUiRow(
                id = "adj-leg-${counter++}",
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
        val base = TraverseAdjustmentUiState(
            projectName = "${traverse.traverseName} (Adjustment)",
            traverseType = inferredType,
            startStation = traverse.startStation,
            startEasting = traverse.startEasting.toString(),
            startNorthing = traverse.startNorthing.toString(),
            endControlStation = if (inferredType == TraverseType.LINK) traverse.legs.lastOrNull()?.toStation.orEmpty() else "",
            endControlEasting = "",
            endControlNorthing = "",
            bearingSystem = traverse.bearingSystem,
            angleFormat = traverse.angleFormat,
            distanceUnit = traverse.distanceUnit,
            adjustmentMethod = uiState.adjustmentMethod,
            hasAngularObservations = false,
            legs = importedLegs,
            result = null,
            lastCalculatedInput = null,
            errorMessage = null
        )
        uiState = syncObservedAnglesToGeometry(base)
    }

    fun loadSavedAdjustment(input: TraverseAdjustmentInput) {
        val legsUi = input.legs.map { leg ->
            AdjustmentLegUiRow(
                id = "adj-leg-${counter++}",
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
        val anglesUi = input.observedAngles.map { ang ->
            ObservedAngleUiRow(
                id = "ang-${counter++}",
                station = ang.station,
                angleDecimal = ang.angleDecimal?.toString().orEmpty(),
                dmsDegrees = ang.angleDmsDegrees?.toString().orEmpty(),
                dmsMinutes = ang.angleDmsMinutes?.toString().orEmpty(),
                dmsSeconds = ang.angleDmsSeconds?.toString().orEmpty(),
                weight = ang.weight?.toString().orEmpty()
            )
        }
        val next = TraverseAdjustmentUiState(
            projectName = input.projectName,
            traverseType = input.traverseType,
            startStation = input.startStation,
            startEasting = input.startEasting.toString(),
            startNorthing = input.startNorthing.toString(),
            endControlStation = input.endControlStation.orEmpty(),
            endControlEasting = input.endControlEasting?.toString().orEmpty(),
            endControlNorthing = input.endControlNorthing?.toString().orEmpty(),
            bearingSystem = input.bearingSystem,
            angleFormat = input.angleFormat,
            distanceUnit = input.distanceUnit,
            adjustmentMethod = input.adjustmentMethod,
            hasAngularObservations = input.hasAngularObservations,
            angularConvention = input.angularConvention,
            openingControlBearingWcb = input.openingControlBearingWcb?.toString().orEmpty(),
            closingControlBearingWcb = input.closingControlBearingWcb?.toString().orEmpty(),
            legs = legsUi,
            observedAngles = anglesUi
        )
        uiState = syncObservedAnglesToGeometry(next)
        calculate()
    }

    fun calculate() {
        try {
            val startE = parseDouble(uiState.startEasting, "Starting Easting")
            val startN = parseDouble(uiState.startNorthing, "Starting Northing")

            val endE = if (uiState.traverseType == TraverseType.LINK) {
                parseDouble(uiState.endControlEasting, "Ending Control Easting")
            } else null
            val endN = if (uiState.traverseType == TraverseType.LINK) {
                parseDouble(uiState.endControlNorthing, "Ending Control Northing")
            } else null

            val legInputs = uiState.legs.mapIndexed { i, leg ->
                val legNum = i + 1
                val dist = parseDouble(leg.distance, "Leg $legNum Distance")
                if (uiState.angleFormat == AngleFormat.DECIMAL) {
                    TraverseAdjustmentLegInput(
                        fromStation = leg.fromStation,
                        toStation = leg.toStation,
                        quadrant = leg.quadrant,
                        bearingDecimal = parseDouble(leg.bearingDecimal, "Leg $legNum Bearing"),
                        distance = dist
                    )
                } else {
                    TraverseAdjustmentLegInput(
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

            val openCtrlWcb = if (uiState.hasAngularObservations && uiState.traverseType == TraverseType.LINK) {
                parseDouble(uiState.openingControlBearingWcb, "Opening Control Bearing")
            } else null
            val closeCtrlWcb = if (uiState.hasAngularObservations && uiState.traverseType == TraverseType.LINK) {
                parseDouble(uiState.closingControlBearingWcb, "Closing Control Bearing")
            } else null

            val angleInputs = if (uiState.hasAngularObservations) {
                uiState.observedAngles.mapIndexed { i, ang ->
                    val w = ang.weight.trim().let { raw ->
                        if (raw.isEmpty()) null else parseDouble(raw, "Angle ${i + 1} Weight")
                    }
                    if (uiState.angleFormat == AngleFormat.DECIMAL) {
                        ObservedAngleInput(
                            station = ang.station,
                            angleDecimal = parseDouble(ang.angleDecimal, "Observed Angle ${i + 1}"),
                            weight = w
                        )
                    } else {
                        ObservedAngleInput(
                            station = ang.station,
                            angleDmsDegrees = parseInt(ang.dmsDegrees, "Observed Angle ${i + 1} Degrees"),
                            angleDmsMinutes = parseInt(ang.dmsMinutes, "Observed Angle ${i + 1} Minutes"),
                            angleDmsSeconds = parseDouble(ang.dmsSeconds, "Observed Angle ${i + 1} Seconds"),
                            weight = w
                        )
                    }
                }
            } else {
                emptyList()
            }

            val input = TraverseAdjustmentInput(
                projectName = uiState.projectName,
                traverseType = uiState.traverseType,
                startStation = uiState.startStation,
                startEasting = startE,
                startNorthing = startN,
                endControlStation = if (uiState.traverseType == TraverseType.LINK) uiState.endControlStation else null,
                endControlEasting = endE,
                endControlNorthing = endN,
                bearingSystem = uiState.bearingSystem,
                angleFormat = uiState.angleFormat,
                distanceUnit = uiState.distanceUnit,
                adjustmentMethod = uiState.adjustmentMethod,
                legs = legInputs,
                hasAngularObservations = uiState.hasAngularObservations,
                angularConvention = uiState.angularConvention,
                openingControlBearingWcb = openCtrlWcb,
                closingControlBearingWcb = closeCtrlWcb,
                observedAngles = angleInputs
            )

            val computed = SurveyMath.calculateTraverseAdjustment(input)
            uiState = uiState.copy(
                result = computed,
                lastCalculatedInput = input,
                errorMessage = null
            )
        } catch (ex: SurveyValidationException) {
            // Clear stale results on validation error
            uiState = uiState.copy(
                result = null,
                lastCalculatedInput = null,
                errorMessage = ex.message
            )
        }
    }

    fun reset() {
        uiState = TraverseAdjustmentUiState(
            projectName = "",
            traverseType = TraverseType.CLOSED,
            startStation = "A",
            startEasting = "",
            startNorthing = "",
            endControlStation = "",
            endControlEasting = "",
            endControlNorthing = "",
            hasAngularObservations = false,
            openingControlBearingWcb = "",
            closingControlBearingWcb = "",
            legs = listOf(
                AdjustmentLegUiRow("adj-leg-${counter++}", "A", "B"),
                AdjustmentLegUiRow("adj-leg-${counter++}", "B", "A")
            ),
            observedAngles = listOf(
                ObservedAngleUiRow("ang-${counter++}", "A"),
                ObservedAngleUiRow("ang-${counter++}", "B")
            ),
            result = null,
            lastCalculatedInput = null,
            errorMessage = null
        )
    }

    fun buildCsvExport(): String? {
        val res = uiState.result ?: return null
        return SurveyMath.exportAdjustmentScheduleToCsv(res)
    }

    private fun syncObservedAnglesToGeometry(state: TraverseAdjustmentUiState): TraverseAdjustmentUiState {
        val stationNames = if (state.traverseType == TraverseType.CLOSED) {
            listOf(state.startStation.trim().ifEmpty { "Start" }) +
                state.legs.dropLast(1).mapIndexed { i, leg ->
                    leg.toStation.trim().ifEmpty { "Stn ${i + 2}" }
                }
        } else {
            listOf(state.startStation.trim().ifEmpty { "Start" }) +
                state.legs.mapIndexed { i, leg ->
                    leg.toStation.trim().ifEmpty { "Stn ${i + 2}" }
                }
        }
        val syncedAngles = stationNames.mapIndexed { idx, stn ->
            val existing = state.observedAngles.getOrNull(idx)
            existing?.copy(station = stn) ?: ObservedAngleUiRow(id = "ang-${counter++}", station = stn)
        }
        return state.copy(observedAngles = syncedAngles)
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
