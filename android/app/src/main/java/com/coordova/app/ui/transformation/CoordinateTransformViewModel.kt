package com.coordova.app.ui.transformation

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.CoordinateTransformationMath
import com.coordova.app.domain.surveying.DirectTransformationParameters
import com.coordova.app.domain.surveying.ParameterEstimationMode
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException
import com.coordova.app.domain.surveying.TransformAdditionalPointInput
import com.coordova.app.domain.surveying.TransformControlPointInput
import com.coordova.app.domain.surveying.TransformationInput
import com.coordova.app.domain.surveying.TransformationMethod
import com.coordova.app.domain.surveying.TransformationResult
import java.util.UUID

data class ControlPointDraft(
    val uid: String = UUID.randomUUID().toString(),
    val pointId: String = "",
    val sourceEasting: String = "",
    val sourceNorthing: String = "",
    val targetEasting: String = "",
    val targetNorthing: String = "",
    val weight: String = ""
)

data class AdditionalPointDraft(
    val uid: String = UUID.randomUUID().toString(),
    val pointId: String = "",
    val sourceEasting: String = "",
    val sourceNorthing: String = ""
)

data class ImportableProjectStation(
    val sourceLabel: String,
    val pointId: String,
    val easting: Double,
    val northing: Double
)

data class CoordinateTransformUiState(
    val transformationName: String = "Local Grid -> Site UTM Datum Transformation",
    val method: TransformationMethod = TransformationMethod.HELMERT_SIMILARITY,
    val estimationMode: ParameterEstimationMode = ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
    val pivotEasting: String = "0",
    val pivotNorthing: String = "0",
    val directTe: String = "500000",
    val directTn: String = "800000",
    val directRotationDeg: String = "15",
    val directScale: String = "1.0002",
    val directAffineA0: String = "500000",
    val directAffineA1: String = "0.96611898",
    val directAffineA2: String = "-0.25887081",
    val directAffineB0: String = "800000",
    val directAffineB1: String = "0.25887081",
    val directAffineB2: String = "0.96611898",
    val controlPoints: List<ControlPointDraft> = defaultControlDrafts(),
    val additionalPoints: List<AdditionalPointDraft> = defaultAdditionalDrafts(),
    val lastInput: TransformationInput? = null,
    val result: TransformationResult? = null,
    val errorMessage: String? = null,
    val statusMessage: String? = null
)

private fun defaultControlDrafts(): List<ControlPointDraft> = listOf(
    ControlPointDraft("cp-1", "CTRL-01", "100.0000", "100.0000", "500070.7248", "800122.4990", ""),
    ControlPointDraft("cp-2", "CTRL-02", "500.0000", "100.0000", "500457.1628", "800226.0468", ""),
    ControlPointDraft("cp-3", "CTRL-03", "500.0000", "400.0000", "500379.4988", "800515.8810", ""),
    ControlPointDraft("cp-4", "CTRL-04", "100.0000", "400.0000", "499993.0628", "800412.3338", "")
)

private fun defaultAdditionalDrafts(): List<AdditionalPointDraft> = listOf(
    AdditionalPointDraft("pt-1", "BDY-A", "250.0000", "220.0000"),
    AdditionalPointDraft("pt-2", "BDY-B", "380.5000", "310.2500")
)

class CoordinateTransformViewModel : ViewModel() {
    var uiState by mutableStateOf(CoordinateTransformUiState())
        private set

    init {
        calculate()
    }

    fun updateState(transform: (CoordinateTransformUiState) -> CoordinateTransformUiState) {
        uiState = transform(uiState).copy(errorMessage = null, statusMessage = null)
    }

    fun addControlRow() {
        val nextNum = uiState.controlPoints.size + 1
        updateState {
            it.copy(controlPoints = it.controlPoints + ControlPointDraft(pointId = "CTRL-${nextNum.toString().padStart(2, '0')}"))
        }
    }

    fun updateControlRow(uid: String, transform: (ControlPointDraft) -> ControlPointDraft) {
        updateState { state ->
            state.copy(controlPoints = state.controlPoints.map { if (it.uid == uid) transform(it) else it })
        }
    }

    fun removeControlRow(uid: String) {
        updateState { state ->
            if (state.controlPoints.size <= 1) state
            else state.copy(controlPoints = state.controlPoints.filterNot { it.uid == uid })
        }
    }

    fun addAdditionalRow() {
        val nextNum = uiState.additionalPoints.size + 1
        updateState {
            it.copy(additionalPoints = it.additionalPoints + AdditionalPointDraft(pointId = "PT-$nextNum"))
        }
    }

    fun updateAdditionalRow(uid: String, transform: (AdditionalPointDraft) -> AdditionalPointDraft) {
        updateState { state ->
            state.copy(additionalPoints = state.additionalPoints.map { if (it.uid == uid) transform(it) else it })
        }
    }

    fun removeAdditionalRow(uid: String) {
        updateState { state ->
            state.copy(additionalPoints = state.additionalPoints.filterNot { it.uid == uid })
        }
    }

    fun importCsv(rawText: String, isControlMode: Boolean) {
        try {
            val parsed = CoordinateTransformationMath.parseCsv(rawText, isControlMode)
            if (isControlMode) {
                val imported = parsed.map { p ->
                    ControlPointDraft(
                        pointId = p.pointId,
                        sourceEasting = p.sourceEasting,
                        sourceNorthing = p.sourceNorthing,
                        targetEasting = p.targetEasting ?: "",
                        targetNorthing = p.targetNorthing ?: "",
                        weight = p.weight ?: ""
                    )
                }
                uiState = uiState.copy(
                    controlPoints = imported,
                    errorMessage = null,
                    statusMessage = "Imported ${imported.size} control point pair(s) from CSV."
                )
            } else {
                val imported = parsed.map { p ->
                    AdditionalPointDraft(
                        pointId = p.pointId,
                        sourceEasting = p.sourceEasting,
                        sourceNorthing = p.sourceNorthing
                    )
                }
                uiState = uiState.copy(
                    additionalPoints = uiState.additionalPoints + imported,
                    errorMessage = null,
                    statusMessage = "Appended ${imported.size} source point(s) from CSV."
                )
            }
        } catch (e: SurveyValidationException) {
            uiState = uiState.copy(errorMessage = e.message)
        }
    }

    fun importProjectStation(station: ImportableProjectStation) {
        uiState = uiState.copy(
            additionalPoints = uiState.additionalPoints + AdditionalPointDraft(
                pointId = station.pointId,
                sourceEasting = SurveyMath.formatFixedClean(station.easting, 4),
                sourceNorthing = SurveyMath.formatFixedClean(station.northing, 4)
            ),
            errorMessage = null,
            statusMessage = "Added \"${station.pointId}\" from ${station.sourceLabel}."
        )
    }

    fun resetToSample() {
        uiState = CoordinateTransformUiState()
        calculate()
    }

    fun loadSaved(input: TransformationInput) {
        uiState = CoordinateTransformUiState(
            transformationName = input.transformationName,
            method = input.method,
            estimationMode = input.estimationMode,
            pivotEasting = SurveyMath.formatFixedClean(input.pivotEasting, 4),
            pivotNorthing = SurveyMath.formatFixedClean(input.pivotNorthing, 4),
            directTe = input.directParameters?.translationE?.toString() ?: "0",
            directTn = input.directParameters?.translationN?.toString() ?: "0",
            directRotationDeg = input.directParameters?.rotationAngleDegrees?.toString() ?: "0",
            directScale = input.directParameters?.scaleFactor?.toString() ?: "1",
            directAffineA0 = input.directParameters?.affineA0?.toString() ?: "0",
            directAffineA1 = input.directParameters?.affineA1?.toString() ?: "1",
            directAffineA2 = input.directParameters?.affineA2?.toString() ?: "0",
            directAffineB0 = input.directParameters?.affineB0?.toString() ?: "0",
            directAffineB1 = input.directParameters?.affineB1?.toString() ?: "0",
            directAffineB2 = input.directParameters?.affineB2?.toString() ?: "1",
            controlPoints = input.controlPoints.map {
                ControlPointDraft(
                    pointId = it.pointId,
                    sourceEasting = SurveyMath.formatFixedClean(it.sourceEasting, 4),
                    sourceNorthing = SurveyMath.formatFixedClean(it.sourceNorthing, 4),
                    targetEasting = SurveyMath.formatFixedClean(it.targetEasting, 4),
                    targetNorthing = SurveyMath.formatFixedClean(it.targetNorthing, 4),
                    weight = it.weight?.let { w -> SurveyMath.formatFixedClean(w, 3) } ?: ""
                )
            },
            additionalPoints = input.additionalPoints.map {
                AdditionalPointDraft(
                    pointId = it.pointId,
                    sourceEasting = SurveyMath.formatFixedClean(it.sourceEasting, 4),
                    sourceNorthing = SurveyMath.formatFixedClean(it.sourceNorthing, 4)
                )
            }
        )
        calculate()
    }

    fun calculate(): TransformationResult? {
        return try {
            val activeControls = if (uiState.estimationMode == ParameterEstimationMode.ESTIMATE_FROM_CONTROL) {
                uiState.controlPoints.mapIndexed { idx, row ->
                    val label = row.pointId.trim().ifEmpty { "CP-${idx + 1}" }
                    TransformControlPointInput(
                        pointId = label,
                        sourceEasting = parseNum(row.sourceEasting, "$label Source E"),
                        sourceNorthing = parseNum(row.sourceNorthing, "$label Source N"),
                        targetEasting = parseNum(row.targetEasting, "$label Target E"),
                        targetNorthing = parseNum(row.targetNorthing, "$label Target N"),
                        weight = if (row.weight.trim().isEmpty()) null else parseNum(row.weight, "$label Weight")
                    )
                }
            } else {
                uiState.controlPoints
                    .filter {
                        it.sourceEasting.trim().isNotEmpty() &&
                            it.sourceNorthing.trim().isNotEmpty() &&
                            it.targetEasting.trim().isNotEmpty() &&
                            it.targetNorthing.trim().isNotEmpty()
                    }
                    .mapIndexed { idx, row ->
                        val label = row.pointId.trim().ifEmpty { "CP-${idx + 1}" }
                        TransformControlPointInput(
                            pointId = label,
                            sourceEasting = parseNum(row.sourceEasting, "$label Source E"),
                            sourceNorthing = parseNum(row.sourceNorthing, "$label Source N"),
                            targetEasting = parseNum(row.targetEasting, "$label Target E"),
                            targetNorthing = parseNum(row.targetNorthing, "$label Target N"),
                            weight = if (row.weight.trim().isEmpty()) null else parseNum(row.weight, "$label Weight")
                        )
                    }
            }

            val activeAdditional = uiState.additionalPoints
                .filter { it.pointId.trim().isNotEmpty() || it.sourceEasting.trim().isNotEmpty() || it.sourceNorthing.trim().isNotEmpty() }
                .mapIndexed { idx, row ->
                    val label = row.pointId.trim().ifEmpty { "PT-${idx + 1}" }
                    TransformAdditionalPointInput(
                        pointId = label,
                        sourceEasting = parseNum(row.sourceEasting, "$label Source E"),
                        sourceNorthing = parseNum(row.sourceNorthing, "$label Source N")
                    )
                }

            val pivotE = if (uiState.pivotEasting.trim().isEmpty()) 0.0 else parseNum(uiState.pivotEasting, "Pivot Easting")
            val pivotN = if (uiState.pivotNorthing.trim().isEmpty()) 0.0 else parseNum(uiState.pivotNorthing, "Pivot Northing")

            val directParams = if (uiState.estimationMode == ParameterEstimationMode.DIRECT_PARAMETERS) {
                DirectTransformationParameters(
                    translationE = parseNum(uiState.directTe, "Translation T_E / dE"),
                    translationN = parseNum(uiState.directTn, "Translation T_N / dN"),
                    rotationAngleDegrees = parseNum(uiState.directRotationDeg, "Rotation Angle"),
                    scaleFactor = parseNum(uiState.directScale, "Scale Factor s"),
                    pivotEasting = pivotE,
                    pivotNorthing = pivotN,
                    affineA0 = parseNum(uiState.directAffineA0, "Affine a_0"),
                    affineA1 = parseNum(uiState.directAffineA1, "Affine a_1"),
                    affineA2 = parseNum(uiState.directAffineA2, "Affine a_2"),
                    affineB0 = parseNum(uiState.directAffineB0, "Affine b_0"),
                    affineB1 = parseNum(uiState.directAffineB1, "Affine b_1"),
                    affineB2 = parseNum(uiState.directAffineB2, "Affine b_2")
                )
            } else null

            val input = TransformationInput(
                transformationName = uiState.transformationName.trim().ifEmpty { "Coordinate Transformation" },
                method = uiState.method,
                estimationMode = uiState.estimationMode,
                pivotEasting = pivotE,
                pivotNorthing = pivotN,
                directParameters = directParams,
                controlPoints = activeControls,
                additionalPoints = activeAdditional
            )
            val res = CoordinateTransformationMath.calculate(input)
            uiState = uiState.copy(lastInput = input, result = res, errorMessage = null)
            res
        } catch (e: SurveyValidationException) {
            uiState = uiState.copy(errorMessage = e.message)
            null
        }
    }

    private fun parseNum(raw: String, label: String): Double {
        val parsed = raw.trim().toDoubleOrNull()
        if (parsed == null || !parsed.isFinite()) {
            throw SurveyValidationException("$label must be a valid finite number.")
        }
        return parsed
    }

    companion object {
        fun extractStations(records: List<SavedProjectRecord>): List<ImportableProjectStation> {
            val out = mutableListOf<ImportableProjectStation>()
            for (rec in records) {
                val payload = rec.payloadJson ?: continue
                when (rec.type) {
                    "COORDINATE" -> LocalProjectRepository.deserializeCoordinateResult(payload)?.let {
                        out.add(ImportableProjectStation("Coord Calc", it.startStation, it.startEasting, it.startNorthing))
                        out.add(ImportableProjectStation("Coord Calc", it.targetStation, it.newEasting, it.newNorthing))
                    }
                    "DISTANCE" -> LocalProjectRepository.deserializeDistanceResult(payload)?.let {
                        out.add(ImportableProjectStation("Distance Join", it.pointAName, it.eastingA, it.northingA))
                        out.add(ImportableProjectStation("Distance Join", it.pointBName, it.eastingB, it.northingB))
                    }
                    "TRAVERSE" -> LocalProjectRepository.deserializeTraverseInput(payload)?.let { inp ->
                        try {
                            val res = SurveyMath.calculateSequentialTraverse(inp)
                            res.schedule.forEach { row ->
                                out.add(ImportableProjectStation("Traverse (${res.traverseName})", row.station, row.easting, row.northing))
                            }
                        } catch (_: Exception) {}
                    }
                    "TRAVERSE_ADJUSTMENT" -> LocalProjectRepository.deserializeTraverseAdjustmentInput(payload)?.let { inp ->
                        try {
                            val res = SurveyMath.calculateTraverseAdjustment(inp)
                            res.activeAdjustment.schedule.forEach { row ->
                                out.add(ImportableProjectStation("Adj (${res.projectName})", row.station, row.adjustedEasting, row.adjustedNorthing))
                            }
                        } catch (_: Exception) {}
                    }
                }
            }
            return out
        }
    }
}
