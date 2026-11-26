package com.coordova.app.ui.area

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.AreaComputationMath
import com.coordova.app.domain.surveying.AreaConvertUnit
import com.coordova.app.domain.surveying.AreaVertexInput
import com.coordova.app.domain.surveying.PolygonAreaInput
import com.coordova.app.domain.surveying.PolygonAreaResult
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException

data class AreaVertexDraft(
    val id: Long,
    val pointId: String,
    val easting: String,
    val northing: String
)

data class AreaComputationUiState(
    val parcelName: String = "Parcel Plot 14 — Cadastral Boundary",
    val displayUnit: AreaConvertUnit = AreaConvertUnit.SQ_METRES,
    val vertices: List<AreaVertexDraft> = emptyList(),
    val lastInput: PolygonAreaInput? = null,
    val result: PolygonAreaResult? = null,
    val errorMessage: String? = null
)

data class ImportablePolygonSource(
    val id: String,
    val badge: String,
    val title: String,
    val subtitle: String,
    val vertices: List<AreaVertexInput>
)

class AreaComputationViewModel : ViewModel() {
    private var nextId = 100L
    private fun allocId(): Long = ++nextId

    var uiState by mutableStateOf(initialState())
        private set

    private fun initialState(): AreaComputationUiState {
        val defaultVertices = listOf(
            AreaVertexDraft(1L, "B1", "500100.0000", "800200.0000"),
            AreaVertexDraft(2L, "B2", "500260.0000", "800200.0000"),
            AreaVertexDraft(3L, "B3", "500290.0000", "800310.0000"),
            AreaVertexDraft(4L, "B4", "500180.0000", "800370.0000"),
            AreaVertexDraft(5L, "B5", "500100.0000", "800330.0000")
        )
        val draft = AreaComputationUiState(vertices = defaultVertices)
        return runCompute(draft)
    }

    fun updateParcelName(name: String) {
        uiState = uiState.copy(parcelName = name)
    }

    fun updateDisplayUnit(unit: AreaConvertUnit) {
        uiState = runCompute(uiState.copy(displayUnit = unit))
    }

    fun updateVertex(id: Long, pointId: String? = null, easting: String? = null, northing: String? = null) {
        val updated = uiState.vertices.map { v ->
            if (v.id == id) {
                v.copy(
                    pointId = pointId ?: v.pointId,
                    easting = easting ?: v.easting,
                    northing = northing ?: v.northing
                )
            } else v
        }
        uiState = uiState.copy(vertices = updated, errorMessage = null)
    }

    fun addVertex() {
        val last = uiState.vertices.lastOrNull()
        val nextNum = uiState.vertices.size + 1
        val next = AreaVertexDraft(
            id = allocId(),
            pointId = "B$nextNum",
            easting = last?.easting ?: "500100.0000",
            northing = last?.northing ?: "800200.0000"
        )
        uiState = uiState.copy(vertices = uiState.vertices + next, errorMessage = null)
    }

    fun moveVertex(index: Int, delta: Int) {
        val target = index + delta
        if (index !in uiState.vertices.indices || target !in uiState.vertices.indices) return
        val mutable = uiState.vertices.toMutableList()
        val item = mutable.removeAt(index)
        mutable.add(target, item)
        uiState = runCompute(uiState.copy(vertices = mutable))
    }

    fun deleteVertex(id: Long) {
        if (uiState.vertices.size <= 3) return
        val updated = uiState.vertices.filterNot { it.id == id }
        uiState = runCompute(uiState.copy(vertices = updated))
    }

    fun reverseOrder() {
        if (uiState.vertices.size < 2) return
        val first = uiState.vertices.first()
        val restReversed = uiState.vertices.drop(1).reversed()
        uiState = runCompute(uiState.copy(vertices = listOf(first) + restReversed))
    }

    fun resetSample() {
        uiState = initialState()
    }

    fun calculate() {
        uiState = runCompute(uiState)
    }

    fun importCsv(rawText: String): String? {
        return try {
            val parsed = AreaComputationMath.parseAreaVerticesCsv(rawText)
            val next = parsed.map {
                AreaVertexDraft(allocId(), it.pointId, it.easting, it.northing)
            }
            uiState = runCompute(uiState.copy(vertices = next))
            null
        } catch (ex: SurveyValidationException) {
            ex.message ?: "Unable to parse CSV."
        }
    }

    fun importSource(source: ImportablePolygonSource) {
        val next = source.vertices.map {
            AreaVertexDraft(
                id = allocId(),
                pointId = it.pointId,
                easting = SurveyMath.formatFixedClean(it.easting, 4),
                northing = SurveyMath.formatFixedClean(it.northing, 4)
            )
        }
        uiState = runCompute(
            uiState.copy(
                parcelName = "${source.title} — Parcel Area",
                vertices = next
            )
        )
    }

    fun loadSavedRecord(record: SavedProjectRecord) {
        val payload = record.payloadJson ?: return
        val input = LocalProjectRepository.deserializePolygonAreaInput(payload) ?: return
        val next = input.vertices.map {
            AreaVertexDraft(
                id = allocId(),
                pointId = it.pointId,
                easting = SurveyMath.formatFixedClean(it.easting, 4),
                northing = SurveyMath.formatFixedClean(it.northing, 4)
            )
        }
        uiState = runCompute(
            uiState.copy(
                parcelName = input.parcelName,
                displayUnit = input.displayUnit,
                vertices = next
            )
        )
    }

    private fun runCompute(state: AreaComputationUiState): AreaComputationUiState {
        return try {
            val parsedVerts = state.vertices.mapIndexed { idx, row ->
                val label = row.pointId.trim().ifEmpty { "P${idx + 1}" }
                val e = row.easting.trim().toDoubleOrNull()
                    ?: throw SurveyValidationException("Vertex $label Easting must be a valid number.")
                val n = row.northing.trim().toDoubleOrNull()
                    ?: throw SurveyValidationException("Vertex $label Northing must be a valid number.")
                AreaVertexInput(label, e, n)
            }
            val input = PolygonAreaInput(
                parcelName = state.parcelName.trim().ifEmpty { "Polygon Parcel" },
                displayUnit = state.displayUnit,
                vertices = parsedVerts
            )
            val result = AreaComputationMath.calculatePolygonArea(input)
            state.copy(lastInput = input, result = result, errorMessage = null)
        } catch (ex: SurveyValidationException) {
            state.copy(errorMessage = ex.message ?: "Validation error.")
        }
    }

    companion object {
        fun extractSources(records: List<SavedProjectRecord>): List<ImportablePolygonSource> {
            val list = mutableListOf<ImportablePolygonSource>()
            records.forEach { rec ->
                val payload = rec.payloadJson ?: return@forEach
                when (rec.type) {
                    "TRAVERSE_ADJUSTMENT" -> {
                        val input = LocalProjectRepository.deserializeTraverseAdjustmentInput(payload) ?: return@forEach
                        try {
                            val res = SurveyMath.calculateTraverseAdjustment(input)
                            if (res.activeAdjustment.applicable && res.activeAdjustment.schedule.size >= 3) {
                                list.add(
                                    ImportablePolygonSource(
                                        id = rec.id,
                                        badge = "Module 5 · Adjusted Traverse",
                                        title = res.projectName,
                                        subtitle = "${res.activeAdjustment.schedule.size} stations (${res.selectedMethod.label})",
                                        vertices = res.activeAdjustment.schedule.map {
                                            AreaVertexInput(it.station, it.adjustedEasting, it.adjustedNorthing)
                                        }
                                    )
                                )
                            }
                        } catch (_: Exception) { }
                    }
                    "TRAVERSE" -> {
                        val input = LocalProjectRepository.deserializeTraverseInput(payload) ?: return@forEach
                        try {
                            val res = SurveyMath.calculateSequentialTraverse(input)
                            if (res.schedule.size >= 3) {
                                list.add(
                                    ImportablePolygonSource(
                                        id = rec.id,
                                        badge = "Module 4 · Sequential Traverse",
                                        title = res.traverseName,
                                        subtitle = "${res.schedule.size} stations",
                                        vertices = res.schedule.map {
                                            AreaVertexInput(it.station, it.easting, it.northing)
                                        }
                                    )
                                )
                            }
                        } catch (_: Exception) { }
                    }
                    "TRANSFORMATION" -> {
                        val input = LocalProjectRepository.deserializeTransformationInput(payload) ?: return@forEach
                        try {
                            val res = com.coordova.app.domain.surveying.CoordinateTransformationMath.calculate(input)
                            if (res.transformedPoints.size >= 3) {
                                list.add(
                                    ImportablePolygonSource(
                                        id = rec.id,
                                        badge = "Module 9 · Transformed Schedule",
                                        title = res.transformationName,
                                        subtitle = "${res.transformedPoints.size} transformed points",
                                        vertices = res.transformedPoints.map {
                                            AreaVertexInput(it.pointId, it.transformedEasting, it.transformedNorthing)
                                        }
                                    )
                                )
                            }
                        } catch (_: Exception) { }
                    }
                }
            }
            val coordPts = records.filter { it.type == "COORDINATE" && it.payloadJson != null }
                .mapNotNull { LocalProjectRepository.deserializeCoordinateResult(it.payloadJson!!) }
                .map { AreaVertexInput(it.targetStation, it.newEasting, it.newNorthing) }
            if (coordPts.size >= 3) {
                list.add(
                    ImportablePolygonSource(
                        id = "combined-coords",
                        badge = "Module 1 · Coordinate Targets",
                        title = "All Saved Coordinate Stations",
                        subtitle = "${coordPts.size} stations",
                        vertices = coordPts
                    )
                )
            }
            return list
        }
    }
}
