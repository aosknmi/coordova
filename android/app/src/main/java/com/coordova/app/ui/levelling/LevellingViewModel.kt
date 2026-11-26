package com.coordova.app.ui.levelling

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.AllowableMisclosureSpec
import com.coordova.app.domain.surveying.LevellingAdjustmentMethod
import com.coordova.app.domain.surveying.LevellingInput
import com.coordova.app.domain.surveying.LevellingMath
import com.coordova.app.domain.surveying.LevellingMethod
import com.coordova.app.domain.surveying.LevellingObservation
import com.coordova.app.domain.surveying.LevellingObservationType
import com.coordova.app.domain.surveying.LevellingPersistence
import com.coordova.app.domain.surveying.LevellingResult
import com.coordova.app.domain.surveying.LevellingUnit
import com.coordova.app.domain.surveying.SurveyValidationException

enum class LevellingToleranceMode(val label: String) {
    NONE("None (Raw Only)"),
    FIXED("Fixed Limit"),
    K_SQRT_DIST("k × √K (km)"),
    K_SQRT_SETUPS("k × √n (Setups)")
}

enum class LevellingAdjustmentMode(val label: String) {
    NONE("None (Unadjusted)"),
    PROPORTIONAL_DISTANCE("Proportional to Distance"),
    EQUAL_STATION("Equal Station")
}

data class LevellingRowDraft(
    val id: String,
    val pointId: String,
    val observationType: LevellingObservationType,
    val staffReading: String,
    val chainage: String = "",
    val sightDistance: String = "",
    val description: String = ""
)

data class LevellingRowMeta(
    val rowId: String,
    val setupNumber: Int,
    val isTurningPointFs: Boolean,
    val isTurningPointBs: Boolean,
    val turningPointId: String?,
    val computedPointIndex: Int?,
    val roleRemark: String
)

data class LevellingUiState(
    val runName: String = "Road Corridor Bench Run A-B",
    val method: LevellingMethod = LevellingMethod.HI,
    val unit: LevellingUnit = LevellingUnit.METRES,
    val benchmarkId: String = "BM1",
    val benchmarkDescription: String = "Primary Concrete Benchmark",
    val startingRl: String = "100.000",
    val closingBenchmarkId: String = "BM2",
    val knownClosingRl: String = "100.500",
    val totalLevellingLength: String = "",
    val arithmeticTolerance: String = "0.000001",
    val toleranceMode: LevellingToleranceMode = LevellingToleranceMode.K_SQRT_DIST,
    val toleranceValue: String = "0.024",
    val toleranceDistKm: String = "",
    val toleranceDescription: String = "",
    val adjustmentMethod: LevellingAdjustmentMode = LevellingAdjustmentMode.NONE,
    val adjustmentTolerance: String = "0.000001",
    val rows: List<LevellingRowDraft> = sampleRows(),
    val strictRequired: Boolean = true,
    val result: LevellingResult? = null,
    val errorMessage: String? = null,
    val adjustmentError: String? = null,
    val fieldErrors: Map<String, String> = emptyMap(),
    val rowMetas: List<LevellingRowMeta> = emptyList(),
    val activeRecordId: String? = null,
    val activeRecordTitle: String? = null,
    val activeRecordProjectId: String? = null,
    val activeRecordCreatedAtMillis: Long? = null,
    val activeRecordUpdatedAtMillis: Long? = null,
    val loadedSnapshotFingerprint: String? = null
) {
    val hasUnsavedChanges: Boolean
        get() = activeRecordId != null &&
            loadedSnapshotFingerprint != null &&
            buildLevellingSnapshotFingerprint(this) != loadedSnapshotFingerprint
}

private fun buildLevellingSnapshotFingerprint(state: LevellingUiState): String {
    val sb = StringBuilder(256)
    sb.append(state.runName.trim()).append('|')
        .append(state.method.name).append('|')
        .append(state.unit.name).append('|')
        .append(state.benchmarkId.trim()).append('|')
        .append(state.benchmarkDescription.trim()).append('|')
        .append(state.startingRl.trim()).append('|')
        .append(state.closingBenchmarkId.trim()).append('|')
        .append(state.knownClosingRl.trim()).append('|')
        .append(state.totalLevellingLength.trim()).append('|')
        .append(state.arithmeticTolerance.trim()).append('|')
        .append(state.toleranceMode.name).append('|')
        .append(state.toleranceValue.trim()).append('|')
        .append(state.toleranceDistKm.trim()).append('|')
        .append(state.toleranceDescription.trim()).append('|')
        .append(state.adjustmentMethod.name).append('|')
        .append(state.adjustmentTolerance.trim())
    state.rows.forEach { row ->
        sb.append("||")
            .append(row.pointId.trim()).append('|')
            .append(row.observationType.name).append('|')
            .append(row.staffReading.trim()).append('|')
            .append(row.chainage.trim()).append('|')
            .append(row.sightDistance.trim()).append('|')
            .append(row.description.trim())
    }
    return sb.toString()
}

private var androidRowCounter = 100

private fun nextRowId(): String {
    androidRowCounter += 1
    return "lvl-and-row-$androidRowCounter"
}

private fun sampleRows(): List<LevellingRowDraft> = listOf(
    LevellingRowDraft("lvl-sample-1", "BM1", LevellingObservationType.BS, "1.520", "0", "40", "Start BM"),
    LevellingRowDraft("lvl-sample-2", "CH+080", LevellingObservationType.IS, "1.845", "80", "30", "Centreline Culvert"),
    LevellingRowDraft("lvl-sample-3", "TP1", LevellingObservationType.FS, "1.110", "200", "40", "Peg Turning Point 1"),
    LevellingRowDraft("lvl-sample-4", "TP1", LevellingObservationType.BS, "1.635", "200", "45", "Peg Turning Point 1"),
    LevellingRowDraft("lvl-sample-5", "CH+350", LevellingObservationType.IS, "1.410", "350", "25", "Bridge Abutment"),
    LevellingRowDraft("lvl-sample-6", "BM2", LevellingObservationType.FS, "1.530", "500", "45", "Closing Control BM")
)

class LevellingViewModel : ViewModel() {

    var uiState by mutableStateOf(evaluateState(LevellingUiState()))
        private set

    fun selectMethod(method: LevellingMethod) {
        uiState = evaluateState(uiState.copy(method = method))
    }

    fun selectUnit(unit: LevellingUnit) {
        uiState = evaluateState(uiState.copy(unit = unit))
    }

    fun updateRunName(value: String) {
        uiState = evaluateState(uiState.copy(runName = value))
    }

    fun updateBenchmarkId(value: String) {
        uiState = evaluateState(uiState.copy(benchmarkId = value))
    }

    fun updateBenchmarkDescription(value: String) {
        uiState = evaluateState(uiState.copy(benchmarkDescription = value))
    }

    fun updateStartingRl(value: String) {
        uiState = evaluateState(uiState.copy(startingRl = value))
    }

    fun updateClosingBenchmarkId(value: String) {
        uiState = evaluateState(uiState.copy(closingBenchmarkId = value))
    }

    fun updateKnownClosingRl(value: String) {
        uiState = evaluateState(uiState.copy(knownClosingRl = value))
    }

    fun updateTotalLevellingLength(value: String) {
        uiState = evaluateState(uiState.copy(totalLevellingLength = value))
    }

    fun updateArithmeticTolerance(value: String) {
        uiState = evaluateState(uiState.copy(arithmeticTolerance = value))
    }

    fun selectToleranceMode(mode: LevellingToleranceMode) {
        uiState = evaluateState(uiState.copy(toleranceMode = mode))
    }

    fun updateToleranceValue(value: String) {
        uiState = evaluateState(uiState.copy(toleranceValue = value))
    }

    fun updateToleranceDistKm(value: String) {
        uiState = evaluateState(uiState.copy(toleranceDistKm = value))
    }

    fun selectAdjustmentMethod(mode: LevellingAdjustmentMode) {
        uiState = evaluateState(uiState.copy(adjustmentMethod = mode))
    }

    fun updateAdjustmentTolerance(value: String) {
        uiState = evaluateState(uiState.copy(adjustmentTolerance = value))
    }

    fun appendRow(type: LevellingObservationType) {
        val existingIds = uiState.rows.map { it.pointId.trim() }.toSet()
        var pointId = ""
        var chainage = ""
        var description = ""

        when (type) {
            LevellingObservationType.BS -> {
                if (uiState.rows.isEmpty()) {
                    pointId = uiState.benchmarkId.trim().ifEmpty { "BM1" }
                    description = uiState.benchmarkDescription.trim().ifEmpty { "Start BM" }
                    chainage = "0"
                } else {
                    val lastFs = uiState.rows.lastOrNull { it.observationType == LevellingObservationType.FS }
                    if (lastFs != null && lastFs.pointId.trim().isNotEmpty()) {
                        pointId = lastFs.pointId.trim()
                        chainage = lastFs.chainage
                        description = lastFs.description.ifEmpty { "Turning Point" }
                    } else {
                        var tpNum = 1
                        while (existingIds.contains("TP$tpNum")) tpNum++
                        pointId = "TP$tpNum"
                    }
                }
            }
            LevellingObservationType.IS -> {
                var idx = 1
                while (existingIds.contains("IS$idx")) idx++
                pointId = "IS$idx"
            }
            LevellingObservationType.FS -> {
                var tpNum = 1
                while (existingIds.contains("TP$tpNum")) tpNum++
                pointId = "TP$tpNum"
            }
        }

        val next = uiState.copy(
            rows = uiState.rows + LevellingRowDraft(
                id = nextRowId(),
                pointId = pointId,
                observationType = type,
                staffReading = "",
                chainage = chainage,
                sightDistance = "",
                description = description
            )
        )
        uiState = evaluateState(next)
    }

    fun addTurningPointAndSetup() {
        val rows = uiState.rows.toMutableList()
        val existingIds = rows.map { it.pointId.trim() }.toSet()

        if (rows.isEmpty()) {
            rows += LevellingRowDraft(
                id = nextRowId(),
                pointId = uiState.benchmarkId.trim().ifEmpty { "BM1" },
                observationType = LevellingObservationType.BS,
                staffReading = "",
                chainage = "0",
                description = uiState.benchmarkDescription.trim().ifEmpty { "Start BM" }
            )
        }

        val last = rows.lastOrNull()
        val tpId: String
        val tpChainage: String
        if (last != null && last.observationType == LevellingObservationType.FS && last.pointId.trim().isNotEmpty()) {
            tpId = last.pointId.trim()
            tpChainage = last.chainage
        } else {
            var tpNum = 1
            while (existingIds.contains("TP$tpNum")) tpNum++
            tpId = "TP$tpNum"
            tpChainage = ""
            rows += LevellingRowDraft(
                id = nextRowId(),
                pointId = tpId,
                observationType = LevellingObservationType.FS,
                staffReading = "",
                description = "Turning Point $tpNum"
            )
        }

        rows += LevellingRowDraft(
            id = nextRowId(),
            pointId = tpId,
            observationType = LevellingObservationType.BS,
            staffReading = "",
            chainage = tpChainage,
            description = "Turning Point (BS)"
        )

        uiState = evaluateState(uiState.copy(rows = rows))
    }

    fun updateRow(
        rowId: String,
        pointId: String? = null,
        observationType: LevellingObservationType? = null,
        staffReading: String? = null,
        chainage: String? = null,
        sightDistance: String? = null,
        description: String? = null
    ) {
        val updatedRows = uiState.rows.map { row ->
            if (row.id != rowId) row
            else row.copy(
                pointId = pointId ?: row.pointId,
                observationType = observationType ?: row.observationType,
                staffReading = staffReading ?: row.staffReading,
                chainage = chainage ?: row.chainage,
                sightDistance = sightDistance ?: row.sightDistance,
                description = description ?: row.description
            )
        }
        uiState = evaluateState(uiState.copy(rows = updatedRows))
    }

    fun removeRow(rowId: String) {
        uiState = evaluateState(uiState.copy(rows = uiState.rows.filterNot { it.id == rowId }))
    }

    fun calculate() {
        uiState = evaluateState(uiState.copy(strictRequired = true))
    }

    fun clearObservations() {
        uiState = evaluateState(
            LevellingUiState(
                runName = "",
                method = uiState.method,
                unit = uiState.unit,
                benchmarkId = "BM1",
                benchmarkDescription = "",
                startingRl = "",
                closingBenchmarkId = "",
                knownClosingRl = "",
                totalLevellingLength = "",
                toleranceMode = LevellingToleranceMode.NONE,
                toleranceValue = "",
                toleranceDistKm = "",
                adjustmentMethod = LevellingAdjustmentMode.NONE,
                rows = emptyList(),
                strictRequired = false
            )
        )
    }

    fun resetSample() {
        uiState = evaluateState(
            LevellingUiState(
                method = uiState.method,
                unit = uiState.unit,
                strictRequired = true
            )
        )
    }

    fun loadSavedRecord(record: SavedProjectRecord): Boolean {
        val parsed = LevellingPersistence.deserializePayload(record.payloadJson) ?: return false
        val input = parsed.input
        val restoredTitle = record.title.trim().ifEmpty {
            input.runName.trim().ifEmpty { parsed.result.runName }
        }

        val sourceObservations: List<LevellingObservation> = when {
            !input.observations.isNullOrEmpty() -> input.observations
            !input.setups.isNullOrEmpty() -> input.setups.flatMap { setup ->
                buildList {
                    setup.backSight?.let { add(it) }
                    addAll(setup.intermediateSights)
                    setup.foreSight?.let { add(it) }
                }
            }
            else -> return false
        }

        val restoredRows = sourceObservations.map { obs ->
            LevellingRowDraft(
                id = nextRowId(),
                pointId = obs.pointId,
                observationType = obs.observationType,
                staffReading = LevellingPersistence.formatDoubleExact(obs.staffReading),
                chainage = obs.chainage?.let { LevellingPersistence.formatDoubleExact(it) } ?: "",
                sightDistance = obs.sightDistance?.let { LevellingPersistence.formatDoubleExact(it) } ?: "",
                description = obs.description ?: ""
            )
        }

        var tolMode = LevellingToleranceMode.NONE
        var tolVal = ""
        var tolDistKm = ""
        var tolDesc = ""
        when (val spec = input.allowableMisclosureSpec) {
            is AllowableMisclosureSpec.Fixed -> {
                tolMode = LevellingToleranceMode.FIXED
                tolVal = LevellingPersistence.formatDoubleExact(spec.maxAllowedError)
                tolDesc = spec.description ?: ""
            }
            is AllowableMisclosureSpec.CoefficientSqrtDistance -> {
                tolMode = LevellingToleranceMode.K_SQRT_DIST
                tolVal = LevellingPersistence.formatDoubleExact(spec.coefficientK)
                tolDistKm = spec.distanceInKilometres?.let { LevellingPersistence.formatDoubleExact(it) } ?: ""
                tolDesc = spec.description ?: ""
            }
            is AllowableMisclosureSpec.CoefficientSqrtSetups -> {
                tolMode = LevellingToleranceMode.K_SQRT_SETUPS
                tolVal = LevellingPersistence.formatDoubleExact(spec.coefficientK)
                tolDesc = spec.description ?: ""
            }
            null -> {
                tolMode = LevellingToleranceMode.NONE
            }
        }

        val adjMode = when (input.adjustmentMethod) {
            LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE -> LevellingAdjustmentMode.PROPORTIONAL_DISTANCE
            LevellingAdjustmentMethod.EQUAL_STATION -> LevellingAdjustmentMode.EQUAL_STATION
            null -> LevellingAdjustmentMode.NONE
        }

        val restoredAdjTol = parsed.adjustmentTolerance
            ?: parsed.result.adjustment?.tolerance
            ?: input.arithmeticTolerance

        val baseState = LevellingUiState(
            runName = restoredTitle,
            method = input.method,
            unit = input.unit,
            benchmarkId = input.benchmarkId,
            benchmarkDescription = input.benchmarkDescription ?: "",
            startingRl = LevellingPersistence.formatDoubleExact(input.startingRl),
            closingBenchmarkId = input.closingBenchmarkId ?: "",
            knownClosingRl = input.knownClosingRl?.let { LevellingPersistence.formatDoubleExact(it) } ?: "",
            totalLevellingLength = input.totalLevellingLength?.let { LevellingPersistence.formatDoubleExact(it) } ?: "",
            arithmeticTolerance = LevellingPersistence.formatDoubleExact(input.arithmeticTolerance),
            toleranceMode = tolMode,
            toleranceValue = tolVal,
            toleranceDistKm = tolDistKm,
            toleranceDescription = tolDesc,
            adjustmentMethod = adjMode,
            adjustmentTolerance = LevellingPersistence.formatDoubleExact(restoredAdjTol),
            rows = restoredRows,
            strictRequired = true,
            activeRecordId = record.id,
            activeRecordTitle = restoredTitle,
            activeRecordProjectId = record.projectId,
            activeRecordCreatedAtMillis = record.timestampMillis,
            activeRecordUpdatedAtMillis = record.updatedAtMillis
        )
        val fingerprint = buildLevellingSnapshotFingerprint(baseState)
        uiState = evaluateState(baseState.copy(loadedSnapshotFingerprint = fingerprint))
        return true
    }

    fun markSavedRecord(record: SavedProjectRecord) {
        val nextBase = uiState.copy(
            runName = record.title,
            activeRecordId = record.id,
            activeRecordTitle = record.title,
            activeRecordProjectId = record.projectId,
            activeRecordCreatedAtMillis = record.timestampMillis,
            activeRecordUpdatedAtMillis = record.updatedAtMillis
        )
        uiState = nextBase.copy(
            loadedSnapshotFingerprint = buildLevellingSnapshotFingerprint(nextBase)
        )
    }

    fun clearActiveRecordBinding() {
        uiState = uiState.copy(
            activeRecordId = null,
            activeRecordTitle = null,
            activeRecordProjectId = null,
            activeRecordCreatedAtMillis = null,
            activeRecordUpdatedAtMillis = null,
            loadedSnapshotFingerprint = null
        )
    }

    fun buildStrictValidatedPayload(
        nameOverride: String? = null
    ): Triple<LevellingInput, LevellingResult, Double?>? {
        val strictState = evaluateState(uiState.copy(strictRequired = true))
        uiState = strictState
        val result = strictState.result ?: return null
        if (strictState.fieldErrors.isNotEmpty() || strictState.errorMessage != null) return null

        val cleanName = nameOverride?.trim()?.ifEmpty { null }
            ?: strictState.runName.trim().ifEmpty { "Levelling Computation" }

        val fieldErrs = mutableMapOf<String, String>()
        val startingRl = parseFinite(strictState.startingRl, "Starting RL", fieldErrs, "startingRl") ?: return null
        val knownClosingRl = parseOptionalFinite(strictState.knownClosingRl, "Known Closing RL", fieldErrs, "knownClosingRl")
        val totalLen = parseOptionalFinite(strictState.totalLevellingLength, "Total length", fieldErrs, "totalLevellingLength")
        val arithTol = parseOptionalFinite(strictState.arithmeticTolerance, "Arithmetic tol", fieldErrs, "arithmeticTolerance") ?: 1e-6

        val tolSpec = when (strictState.toleranceMode) {
            LevellingToleranceMode.NONE -> null
            LevellingToleranceMode.FIXED -> parseFinite(strictState.toleranceValue, "Allowable error", fieldErrs, "toleranceValue")
                ?.let { AllowableMisclosureSpec.Fixed(it, strictState.toleranceDescription.trim().takeIf { d -> d.isNotEmpty() }) }
            LevellingToleranceMode.K_SQRT_DIST -> parseFinite(strictState.toleranceValue, "k", fieldErrs, "toleranceValue")
                ?.let { k ->
                    val km = parseOptionalFinite(strictState.toleranceDistKm, "km", fieldErrs, "toleranceDistKm")
                    AllowableMisclosureSpec.CoefficientSqrtDistance(k, km, strictState.toleranceDescription.trim().takeIf { d -> d.isNotEmpty() })
                }
            LevellingToleranceMode.K_SQRT_SETUPS -> parseFinite(strictState.toleranceValue, "k", fieldErrs, "toleranceValue")
                ?.let { AllowableMisclosureSpec.CoefficientSqrtSetups(it, strictState.toleranceDescription.trim().takeIf { d -> d.isNotEmpty() }) }
        }

        val observations = strictState.rows.map { row ->
            val reading = row.staffReading.trim().toDoubleOrNull() ?: return null
            val chainage = row.chainage.trim().takeIf { it.isNotEmpty() }?.toDoubleOrNull()
            val sightDist = row.sightDistance.trim().takeIf { it.isNotEmpty() }?.toDoubleOrNull()
            LevellingObservation(
                pointId = row.pointId.trim(),
                observationType = row.observationType,
                staffReading = reading,
                description = row.description.trim().takeIf { it.isNotEmpty() },
                sightDistance = sightDist,
                chainage = chainage
            )
        }

        val adjMethod = result.adjustment?.method
        val adjTol = parseOptionalFinite(strictState.adjustmentTolerance, "Adj tol", fieldErrs, "adjustmentTolerance")

        val input = LevellingInput(
            runName = cleanName,
            method = strictState.method,
            unit = strictState.unit,
            benchmarkId = strictState.benchmarkId.trim(),
            benchmarkDescription = strictState.benchmarkDescription.trim().takeIf { it.isNotEmpty() },
            startingRl = startingRl,
            knownClosingRl = knownClosingRl,
            closingBenchmarkId = strictState.closingBenchmarkId.trim().takeIf { it.isNotEmpty() },
            totalLevellingLength = totalLen,
            observations = observations,
            arithmeticTolerance = arithTol,
            allowableMisclosureSpec = tolSpec,
            adjustmentMethod = adjMethod
        )
        return Triple(input, result.copy(runName = cleanName), adjTol)
    }

    private fun evaluateState(raw: LevellingUiState): LevellingUiState {
        val baseMetas = buildRowMetas(raw.rows)
        if (!raw.strictRequired && raw.startingRl.isBlank() && raw.rows.isEmpty()) {
            return raw.copy(
                result = null,
                errorMessage = null,
                adjustmentError = null,
                fieldErrors = emptyMap(),
                rowMetas = baseMetas
            )
        }

        val fieldErrors = mutableMapOf<String, String>()
        if (raw.benchmarkId.trim().isEmpty()) {
            fieldErrors["benchmarkId"] = "Starting benchmark ID is required."
        }

        val startingRl = parseFinite(raw.startingRl, "Starting Benchmark RL", fieldErrors, "startingRl")
        val knownClosingRl = parseOptionalFinite(raw.knownClosingRl, "Known Closing RL", fieldErrors, "knownClosingRl")
        val totalLen = parseOptionalFinite(raw.totalLevellingLength, "Total levelling length", fieldErrors, "totalLevellingLength")
        if (totalLen != null && totalLen < 0.0) {
            fieldErrors["totalLevellingLength"] = "Total levelling length must be non-negative."
        }

        val arithTolParsed = parseOptionalFinite(raw.arithmeticTolerance, "Arithmetic tolerance", fieldErrors, "arithmeticTolerance")
        val arithmeticTolerance = if (arithTolParsed != null) {
            if (arithTolParsed < 0.0) {
                fieldErrors["arithmeticTolerance"] = "Arithmetic tolerance must be non-negative."
                1e-6
            } else arithTolParsed
        } else 1e-6

        val tolSpec: AllowableMisclosureSpec? = when (raw.toleranceMode) {
            LevellingToleranceMode.NONE -> null
            LevellingToleranceMode.FIXED -> {
                val maxErr = parseFinite(raw.toleranceValue, "Allowable maximum error", fieldErrors, "toleranceValue")
                if (maxErr != null && maxErr < 0.0) {
                    fieldErrors["toleranceValue"] = "Allowable maximum error must be non-negative."
                    null
                } else maxErr?.let { AllowableMisclosureSpec.Fixed(it) }
            }
            LevellingToleranceMode.K_SQRT_DIST -> {
                val k = parseFinite(raw.toleranceValue, "Allowable coefficient (k)", fieldErrors, "toleranceValue")
                if (k != null && k < 0.0) {
                    fieldErrors["toleranceValue"] = "Coefficient k must be non-negative."
                }
                val km = parseOptionalFinite(raw.toleranceDistKm, "Distance (km)", fieldErrors, "toleranceDistKm")
                if (km != null && km <= 0.0) {
                    fieldErrors["toleranceDistKm"] = "Distance in km must be greater than 0."
                }
                if (k != null && !fieldErrors.containsKey("toleranceValue") && !fieldErrors.containsKey("toleranceDistKm")) {
                    AllowableMisclosureSpec.CoefficientSqrtDistance(k, km)
                } else null
            }
            LevellingToleranceMode.K_SQRT_SETUPS -> {
                val k = parseFinite(raw.toleranceValue, "Allowable coefficient (k)", fieldErrors, "toleranceValue")
                if (k != null && k < 0.0) {
                    fieldErrors["toleranceValue"] = "Coefficient k must be non-negative."
                    null
                } else k?.let { AllowableMisclosureSpec.CoefficientSqrtSetups(it) }
            }
        }

        if (raw.rows.isEmpty()) {
            fieldErrors["rows"] = "Add at least one instrument setup (opening BS and closing FS)."
        }

        val observations = mutableListOf<LevellingObservation>()
        raw.rows.forEachIndexed { idx, row ->
            val rowNum = idx + 1
            val pt = row.pointId.trim()
            if (pt.isEmpty()) {
                fieldErrors["row:${row.id}:pointId"] = "Row $rowNum: Point ID is required."
            }
            val reading = parseFinite(row.staffReading, "Row $rowNum staff reading", fieldErrors, "row:${row.id}:staffReading")
            if (reading != null && reading < 0.0) {
                fieldErrors["row:${row.id}:staffReading"] = "Row $rowNum: Staff reading cannot be negative."
            }
            val chainage = parseOptionalFinite(row.chainage, "Row $rowNum chainage", fieldErrors, "row:${row.id}:chainage")
            if (chainage != null && chainage < 0.0) {
                fieldErrors["row:${row.id}:chainage"] = "Row $rowNum: Chainage must be >= 0."
            }
            val sightDist = parseOptionalFinite(row.sightDistance, "Row $rowNum sight distance", fieldErrors, "row:${row.id}:sightDistance")
            if (sightDist != null && sightDist < 0.0) {
                fieldErrors["row:${row.id}:sightDistance"] = "Row $rowNum: Sight distance must be >= 0."
            }

            observations += LevellingObservation(
                pointId = pt,
                observationType = row.observationType,
                staffReading = reading ?: 0.0,
                description = row.description.trim().takeIf { it.isNotEmpty() },
                sightDistance = sightDist,
                chainage = chainage
            )
        }

        if (fieldErrors.isNotEmpty() || startingRl == null) {
            return raw.copy(
                result = null,
                errorMessage = fieldErrors.values.firstOrNull() ?: "Please resolve highlighted errors.",
                adjustmentError = null,
                fieldErrors = fieldErrors,
                rowMetas = baseMetas
            )
        }

        val input = LevellingInput(
            runName = raw.runName.trim().ifEmpty { "Levelling Computation" },
            method = raw.method,
            unit = raw.unit,
            benchmarkId = raw.benchmarkId.trim(),
            benchmarkDescription = raw.benchmarkDescription.trim().takeIf { it.isNotEmpty() },
            startingRl = startingRl,
            knownClosingRl = knownClosingRl,
            closingBenchmarkId = raw.closingBenchmarkId.trim().takeIf { it.isNotEmpty() },
            totalLevellingLength = totalLen,
            observations = observations,
            arithmeticTolerance = arithmeticTolerance,
            allowableMisclosureSpec = tolSpec
        )

        return try {
            val baseResult = LevellingMath.calculateLevelling(input)
            val syncedMetas = attachComputedPointIndices(raw.rows, baseMetas, baseResult)

            val adjEnum = when (raw.adjustmentMethod) {
                LevellingAdjustmentMode.NONE -> null
                LevellingAdjustmentMode.PROPORTIONAL_DISTANCE -> LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
                LevellingAdjustmentMode.EQUAL_STATION -> LevellingAdjustmentMethod.EQUAL_STATION
            }

            if (adjEnum == null) {
                raw.copy(
                    result = baseResult,
                    errorMessage = null,
                    adjustmentError = null,
                    fieldErrors = emptyMap(),
                    rowMetas = syncedMetas
                )
            } else {
                val adjTolErr = mutableMapOf<String, String>()
                val parsedAdjTol = parseOptionalFinite(raw.adjustmentTolerance, "Adjustment tolerance", adjTolErr, "adjustmentTolerance")
                if (adjTolErr.isNotEmpty()) {
                    raw.copy(
                        result = baseResult,
                        errorMessage = null,
                        adjustmentError = adjTolErr.values.first(),
                        fieldErrors = adjTolErr,
                        rowMetas = syncedMetas
                    )
                } else {
                    try {
                        val adj = LevellingMath.adjustLevelling(
                            result = baseResult,
                            method = adjEnum,
                            tolerance = parsedAdjTol ?: arithmeticTolerance
                        )
                        raw.copy(
                            result = baseResult.copy(adjustment = adj),
                            errorMessage = null,
                            adjustmentError = null,
                            fieldErrors = emptyMap(),
                            rowMetas = syncedMetas
                        )
                    } catch (adjEx: SurveyValidationException) {
                        raw.copy(
                            result = baseResult,
                            errorMessage = null,
                            adjustmentError = adjEx.message ?: "Unable to apply adjustment.",
                            fieldErrors = emptyMap(),
                            rowMetas = syncedMetas
                        )
                    }
                }
            }
        } catch (ex: SurveyValidationException) {
            raw.copy(
                result = null,
                errorMessage = ex.message ?: "Validation failed.",
                adjustmentError = null,
                fieldErrors = emptyMap(),
                rowMetas = baseMetas
            )
        }
    }

    private fun parseFinite(
        raw: String,
        label: String,
        errors: MutableMap<String, String>,
        key: String
    ): Double? {
        val t = raw.trim()
        if (t.isEmpty()) {
            errors[key] = "$label is required."
            return null
        }
        val d = t.toDoubleOrNull()
        if (d == null || !d.isFinite()) {
            errors[key] = "$label must be a valid finite number."
            return null
        }
        return d
    }

    private fun parseOptionalFinite(
        raw: String,
        label: String,
        errors: MutableMap<String, String>,
        key: String
    ): Double? {
        val t = raw.trim()
        if (t.isEmpty()) return null
        val d = t.toDoubleOrNull()
        if (d == null || !d.isFinite()) {
            errors[key] = "$label must be a valid finite number."
            return null
        }
        return d
    }

    private fun buildRowMetas(rows: List<LevellingRowDraft>): List<LevellingRowMeta> {
        val metas = mutableListOf<LevellingRowMeta>()
        var setupNumber = 0
        var activeSetup = false

        for (i in rows.indices) {
            val row = rows[i]
            val ptId = row.pointId.trim()
            when (row.observationType) {
                LevellingObservationType.BS -> {
                    setupNumber += 1
                    activeSetup = true
                    val prev = if (i > 0) rows[i - 1] else null
                    val isTpBs = prev != null &&
                        prev.observationType == LevellingObservationType.FS &&
                        prev.pointId.trim().isNotEmpty() &&
                        prev.pointId.trim() == ptId
                    metas += LevellingRowMeta(
                        rowId = row.id,
                        setupNumber = setupNumber,
                        isTurningPointFs = false,
                        isTurningPointBs = isTpBs,
                        turningPointId = if (isTpBs) ptId else null,
                        computedPointIndex = null,
                        roleRemark = when {
                            isTpBs -> "Setup $setupNumber opening BS on turning point $ptId"
                            i == 0 -> "Setup $setupNumber opening BS on start benchmark"
                            else -> "Setup $setupNumber opening BS"
                        }
                    )
                }
                LevellingObservationType.IS -> {
                    val curSetup = if (activeSetup) setupNumber else maxOf(1, setupNumber)
                    metas += LevellingRowMeta(
                        rowId = row.id,
                        setupNumber = curSetup,
                        isTurningPointFs = false,
                        isTurningPointBs = false,
                        turningPointId = null,
                        computedPointIndex = null,
                        roleRemark = if (activeSetup) "Setup $curSetup intermediate sight" else "Unassigned IS (needs BS)"
                    )
                }
                LevellingObservationType.FS -> {
                    val curSetup = if (activeSetup) setupNumber else maxOf(1, setupNumber)
                    val next = if (i + 1 < rows.size) rows[i + 1] else null
                    val isTpFs = next != null &&
                        next.observationType == LevellingObservationType.BS &&
                        ptId.isNotEmpty() &&
                        next.pointId.trim() == ptId
                    metas += LevellingRowMeta(
                        rowId = row.id,
                        setupNumber = curSetup,
                        isTurningPointFs = isTpFs,
                        isTurningPointBs = false,
                        turningPointId = if (isTpFs) ptId else null,
                        computedPointIndex = null,
                        roleRemark = when {
                            !activeSetup -> "Closing FS needs opening BS"
                            isTpFs -> "Turning Point $ptId · closes Setup $curSetup"
                            i == rows.lastIndex -> "Final closing FS · closes Setup $curSetup"
                            else -> "Closes Setup $curSetup"
                        }
                    )
                    activeSetup = false
                }
            }
        }
        return metas
    }

    private fun attachComputedPointIndices(
        rows: List<LevellingRowDraft>,
        baseMetas: List<LevellingRowMeta>,
        result: LevellingResult
    ): List<LevellingRowMeta> {
        var ptCursor = 0
        return rows.mapIndexed { i, row ->
            val base = baseMetas[i]
            val idx = when {
                i == 0 && row.observationType == LevellingObservationType.BS -> 0
                row.observationType == LevellingObservationType.BS ->
                    if (ptCursor < result.points.size) ptCursor else null
                else -> {
                    ptCursor += 1
                    if (ptCursor < result.points.size) ptCursor else null
                }
            }
            base.copy(computedPointIndex = idx)
        }
    }
}
