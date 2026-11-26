package com.coordova.app.ui.settingout

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.SettingOutCoordinateInput
import com.coordova.app.domain.surveying.SettingOutDmsInput
import com.coordova.app.domain.surveying.SettingOutMath
import com.coordova.app.domain.surveying.SettingOutOrientationInput
import com.coordova.app.domain.surveying.SettingOutOrientationMode
import com.coordova.app.domain.surveying.SettingOutPersistence
import com.coordova.app.domain.surveying.SettingOutPolarInput
import com.coordova.app.domain.surveying.SettingOutResult
import com.coordova.app.domain.surveying.SettingOutSavedMode
import com.coordova.app.domain.surveying.SettingOutStation
import com.coordova.app.domain.surveying.SettingOutTarget
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException

enum class SettingOutUiMode(val label: String, val helper: String) {
    COORDINATE("Coordinate Stakeout", "Station + Target → Bearing & Distance"),
    POLAR("Polar Stakeout", "Station + Bearing + Distance → Target E/N"),
    ORIENTATION("Orientation & Backsight", "Backsight / Ref → Instrument Turn Angle")
}

enum class SettingOutModeFilter(val label: String) {
    ALL("All"),
    COORDINATE("Coordinate"),
    POLAR("Polar"),
    ORIENTATION("Orientation")
}

enum class SettingOutSortOption(val label: String) {
    UPDATED_DESC("Recently Modified"),
    CREATED_DESC("Newly Created"),
    NAME_ASC("Name (A-Z)")
}

data class SettingOutValidatedSavePayload(
    val title: String,
    val uiMode: SettingOutSavedMode,
    val coordinateInput: SettingOutCoordinateInput?,
    val polarInput: SettingOutPolarInput?,
    val result: SettingOutResult,
    val stationElevation: Double?,
    val notes: String?
)

data class SettingOutUiState(
    val uiMode: SettingOutUiMode = SettingOutUiMode.COORDINATE,
    val stationId: String = "STN-1",
    val stationEasting: String = "500000.0000",
    val stationNorthing: String = "4500000.0000",
    val stationElevation: String = "",
    val stationDescription: String = "Primary Control Station",
    val targetPointId: String = "TP-101",
    val targetEasting: String = "500045.5000",
    val targetNorthing: String = "4500078.8000",
    val targetDescription: String = "Foundation Pile P-101",
    val polarTargetId: String = "STK-01",
    val polarTargetDescription: String = "Boundary Corner Stake",
    val polarAngleFormat: AngleFormat = AngleFormat.DECIMAL,
    val polarBearingDecimal: String = "30.0000",
    val polarDmsDeg: String = "30",
    val polarDmsMin: String = "0",
    val polarDmsSec: String = "0",
    val polarDistance: String = "90.9928",
    val orientationMode: SettingOutOrientationMode = SettingOutOrientationMode.BACKSIGHT_POINT,
    val orientationAngleFormat: AngleFormat = AngleFormat.DECIMAL,
    val orientationBearingDecimal: String = "0.0000",
    val orientationDmsDeg: String = "0",
    val orientationDmsMin: String = "0",
    val orientationDmsSec: String = "0",
    val backsightPointId: String = "BS-1",
    val backsightEasting: String = "500000.0000",
    val backsightNorthing: String = "4500150.0000",
    val backsightDescription: String = "Reference Backsight",
    val notes: String = "",
    val activeRecordId: String? = null,
    val activeRecordTitle: String = "",
    val activeRecordProjectId: String = "",
    val activeRecordCreatedAtMillis: Long? = null,
    val activeRecordUpdatedAtMillis: Long? = null,
    val snapshotFingerprint: String? = null,
    val searchQuery: String = "",
    val modeFilter: SettingOutModeFilter = SettingOutModeFilter.ALL,
    val sortOption: SettingOutSortOption = SettingOutSortOption.UPDATED_DESC,
    val strictRequired: Boolean = false,
    val stationElevationMetres: Double? = null,
    val result: SettingOutResult? = null,
    val errorMessage: String? = null
) {
    fun currentDraftFingerprint(): String = listOf(
        uiMode.name,
        stationId,
        stationEasting,
        stationNorthing,
        stationElevation,
        stationDescription,
        targetPointId,
        targetEasting,
        targetNorthing,
        targetDescription,
        polarTargetId,
        polarTargetDescription,
        polarAngleFormat.name,
        polarBearingDecimal,
        polarDmsDeg,
        polarDmsMin,
        polarDmsSec,
        polarDistance,
        orientationMode.name,
        orientationAngleFormat.name,
        orientationBearingDecimal,
        orientationDmsDeg,
        orientationDmsMin,
        orientationDmsSec,
        backsightPointId,
        backsightEasting,
        backsightNorthing,
        backsightDescription,
        notes
    ).joinToString("|")

    val hasUnsavedChanges: Boolean
        get() = snapshotFingerprint != null && currentDraftFingerprint() != snapshotFingerprint
}

class SettingOutViewModel : ViewModel() {

    var uiState by mutableStateOf(evaluateState(SettingOutUiState(), strictRequired = false))
        private set

    private var hasUserEdited = false
    private var lastAppliedDefaultFormat: AngleFormat? = null

    fun applyDefaults(defaultAngleFormat: AngleFormat) {
        if (!hasUserEdited && lastAppliedDefaultFormat != defaultAngleFormat) {
            lastAppliedDefaultFormat = defaultAngleFormat
            var next = uiState
            if (next.polarAngleFormat != defaultAngleFormat) {
                next = convertPolarFormat(next, defaultAngleFormat)
            }
            if (next.orientationAngleFormat != defaultAngleFormat) {
                next = convertOrientationFormat(next, defaultAngleFormat)
            }
            uiState = evaluateState(next, strictRequired = false)
        }
    }

    fun selectUiMode(mode: SettingOutUiMode) {
        hasUserEdited = true
        if (uiState.uiMode == mode) return
        val nextOrientationMode =
            if (mode == SettingOutUiMode.ORIENTATION &&
                uiState.orientationMode == SettingOutOrientationMode.NONE
            ) {
                SettingOutOrientationMode.BACKSIGHT_POINT
            } else {
                uiState.orientationMode
            }
        val next = uiState.copy(
            uiMode = mode,
            orientationMode = nextOrientationMode,
            strictRequired = false
        )
        uiState = evaluateState(next, strictRequired = false)
    }

    fun updateStation(
        stationId: String? = null,
        easting: String? = null,
        northing: String? = null,
        elevation: String? = null,
        description: String? = null
    ) {
        hasUserEdited = true
        val next = uiState.copy(
            stationId = stationId ?: uiState.stationId,
            stationEasting = easting ?: uiState.stationEasting,
            stationNorthing = northing ?: uiState.stationNorthing,
            stationElevation = elevation ?: uiState.stationElevation,
            stationDescription = description ?: uiState.stationDescription,
            strictRequired = false
        )
        uiState = evaluateState(next, strictRequired = false)
    }

    fun updateTarget(
        pointId: String? = null,
        easting: String? = null,
        northing: String? = null,
        description: String? = null
    ) {
        hasUserEdited = true
        val next = uiState.copy(
            targetPointId = pointId ?: uiState.targetPointId,
            targetEasting = easting ?: uiState.targetEasting,
            targetNorthing = northing ?: uiState.targetNorthing,
            targetDescription = description ?: uiState.targetDescription,
            strictRequired = false
        )
        uiState = evaluateState(next, strictRequired = false)
    }

    fun updatePolar(
        targetId: String? = null,
        description: String? = null,
        bearingDecimal: String? = null,
        dmsDeg: String? = null,
        dmsMin: String? = null,
        dmsSec: String? = null,
        distance: String? = null
    ) {
        hasUserEdited = true
        val next = uiState.copy(
            polarTargetId = targetId ?: uiState.polarTargetId,
            polarTargetDescription = description ?: uiState.polarTargetDescription,
            polarBearingDecimal = bearingDecimal ?: uiState.polarBearingDecimal,
            polarDmsDeg = dmsDeg ?: uiState.polarDmsDeg,
            polarDmsMin = dmsMin ?: uiState.polarDmsMin,
            polarDmsSec = dmsSec ?: uiState.polarDmsSec,
            polarDistance = distance ?: uiState.polarDistance,
            strictRequired = false
        )
        uiState = evaluateState(next, strictRequired = false)
    }

    fun selectPolarAngleFormat(nextFormat: AngleFormat) {
        hasUserEdited = true
        if (uiState.polarAngleFormat == nextFormat) return
        val converted = convertPolarFormat(uiState, nextFormat).copy(strictRequired = false)
        uiState = evaluateState(converted, strictRequired = false)
    }

    fun selectOrientationMode(mode: SettingOutOrientationMode) {
        hasUserEdited = true
        val resolvedMode = if (uiState.uiMode == SettingOutUiMode.ORIENTATION &&
            mode == SettingOutOrientationMode.NONE
        ) {
            SettingOutOrientationMode.BACKSIGHT_POINT
        } else {
            mode
        }
        val next = uiState.copy(orientationMode = resolvedMode, strictRequired = false)
        uiState = evaluateState(next, strictRequired = false)
    }

    fun selectOrientationAngleFormat(nextFormat: AngleFormat) {
        hasUserEdited = true
        if (uiState.orientationAngleFormat == nextFormat) return
        val converted = convertOrientationFormat(uiState, nextFormat).copy(strictRequired = false)
        uiState = evaluateState(converted, strictRequired = false)
    }

    fun updateOrientationBearing(
        bearingDecimal: String? = null,
        dmsDeg: String? = null,
        dmsMin: String? = null,
        dmsSec: String? = null
    ) {
        hasUserEdited = true
        val next = uiState.copy(
            orientationBearingDecimal = bearingDecimal ?: uiState.orientationBearingDecimal,
            orientationDmsDeg = dmsDeg ?: uiState.orientationDmsDeg,
            orientationDmsMin = dmsMin ?: uiState.orientationDmsMin,
            orientationDmsSec = dmsSec ?: uiState.orientationDmsSec,
            strictRequired = false
        )
        uiState = evaluateState(next, strictRequired = false)
    }

    fun updateBacksight(
        pointId: String? = null,
        easting: String? = null,
        northing: String? = null,
        description: String? = null
    ) {
        hasUserEdited = true
        val next = uiState.copy(
            backsightPointId = pointId ?: uiState.backsightPointId,
            backsightEasting = easting ?: uiState.backsightEasting,
            backsightNorthing = northing ?: uiState.backsightNorthing,
            backsightDescription = description ?: uiState.backsightDescription,
            strictRequired = false
        )
        uiState = evaluateState(next, strictRequired = false)
    }

    fun calculate() {
        hasUserEdited = true
        uiState = evaluateState(uiState.copy(strictRequired = true), strictRequired = true)
    }

    fun updateNotes(value: String) {
        hasUserEdited = true
        uiState = uiState.copy(notes = value)
    }

    fun updateSearchQuery(value: String) {
        uiState = uiState.copy(searchQuery = value)
    }

    fun selectModeFilter(filter: SettingOutModeFilter) {
        uiState = uiState.copy(modeFilter = filter)
    }

    fun selectSortOption(option: SettingOutSortOption) {
        uiState = uiState.copy(sortOption = option)
    }

    fun filterAndSortRecords(
        records: List<SavedProjectRecord>,
        projectIdFilter: String? = null
    ): List<SavedProjectRecord> {
        val settingOutOnly = records.filter { rec ->
            rec.type == "SETTING_OUT" &&
                (projectIdFilter.isNullOrBlank() || rec.projectId == projectIdFilter)
        }
        val query = uiState.searchQuery.trim().lowercase()
        val filtered = settingOutOnly.filter { rec ->
            val parsed = SettingOutPersistence.deserializePayload(rec.payloadJson)
            val modeMatch = when (uiState.modeFilter) {
                SettingOutModeFilter.ALL -> true
                SettingOutModeFilter.COORDINATE -> parsed?.uiMode == SettingOutSavedMode.COORDINATE
                SettingOutModeFilter.POLAR -> parsed?.uiMode == SettingOutSavedMode.POLAR
                SettingOutModeFilter.ORIENTATION -> parsed?.uiMode == SettingOutSavedMode.ORIENTATION
            }
            if (!modeMatch) return@filter false
            if (query.isEmpty()) return@filter true

            val haystack = buildString {
                append(rec.title).append(' ').append(rec.summary)
                if (parsed != null) {
                    append(' ').append(parsed.uiMode.name)
                    append(' ').append(parsed.notes.orEmpty())
                    append(' ').append(parsed.result.station.pointId)
                    append(' ').append(parsed.result.station.description.orEmpty())
                    append(' ').append(parsed.result.target.pointId)
                    append(' ').append(parsed.result.target.description.orEmpty())
                    append(' ').append(parsed.result.backsightPoint?.pointId.orEmpty())
                    append(' ').append(parsed.result.backsightPoint?.description.orEmpty())
                }
            }.lowercase()
            haystack.contains(query)
        }

        return when (uiState.sortOption) {
            SettingOutSortOption.UPDATED_DESC ->
                filtered.sortedByDescending { it.updatedAtMillis }
            SettingOutSortOption.CREATED_DESC ->
                filtered.sortedByDescending { it.timestampMillis }
            SettingOutSortOption.NAME_ASC ->
                filtered.sortedWith(
                    compareBy<SavedProjectRecord> { it.title.lowercase() }
                        .thenByDescending { it.updatedAtMillis }
                )
        }
    }

    fun loadSavedRecord(
        record: SavedProjectRecord,
        defaultAngleFormat: AngleFormat = uiState.polarAngleFormat
    ): Boolean {
        if (record.type != "SETTING_OUT") return false
        val parsed = SettingOutPersistence.deserializePayload(record.payloadJson) ?: return false
        val hydrated = hydrateStateFromPayload(parsed, defaultAngleFormat).copy(
            activeRecordId = record.id,
            activeRecordTitle = record.title,
            activeRecordProjectId = record.projectId,
            activeRecordCreatedAtMillis = record.timestampMillis,
            activeRecordUpdatedAtMillis = record.updatedAtMillis,
            searchQuery = uiState.searchQuery,
            modeFilter = uiState.modeFilter,
            sortOption = uiState.sortOption
        )
        val evaluated = evaluateState(hydrated, strictRequired = true)
        val fp = evaluated.currentDraftFingerprint()
        hasUserEdited = true
        uiState = evaluated.copy(snapshotFingerprint = fp)
        return evaluated.result != null
    }

    fun prepareDuplicateDraft(
        record: SavedProjectRecord,
        defaultAngleFormat: AngleFormat = uiState.polarAngleFormat
    ): String? {
        if (record.type != "SETTING_OUT") return null
        val parsed = SettingOutPersistence.deserializePayload(record.payloadJson) ?: return null
        val sourceTitle = record.title.trim().ifEmpty {
            "${parsed.result.station.pointId} → ${parsed.result.target.pointId}"
        }
        val copyTitle = "Copy of $sourceTitle"
        val hydrated = hydrateStateFromPayload(parsed, defaultAngleFormat).copy(
            activeRecordId = null,
            activeRecordTitle = copyTitle,
            activeRecordProjectId = record.projectId,
            activeRecordCreatedAtMillis = null,
            activeRecordUpdatedAtMillis = null,
            snapshotFingerprint = null,
            searchQuery = uiState.searchQuery,
            modeFilter = uiState.modeFilter,
            sortOption = uiState.sortOption
        )
        hasUserEdited = true
        uiState = evaluateState(hydrated, strictRequired = true)
        return copyTitle
    }

    fun markSavedRecord(record: SavedProjectRecord) {
        val fp = uiState.currentDraftFingerprint()
        uiState = uiState.copy(
            activeRecordId = record.id,
            activeRecordTitle = record.title,
            activeRecordProjectId = record.projectId,
            activeRecordCreatedAtMillis = record.timestampMillis,
            activeRecordUpdatedAtMillis = record.updatedAtMillis,
            snapshotFingerprint = fp
        )
    }

    fun clearActiveRecordBinding() {
        uiState = uiState.copy(
            activeRecordId = null,
            activeRecordCreatedAtMillis = null,
            activeRecordUpdatedAtMillis = null,
            snapshotFingerprint = null
        )
    }

    fun buildStrictValidatedPayload(title: String): SettingOutValidatedSavePayload? {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) {
            uiState = uiState.copy(errorMessage = "Computation name is required before saving.")
            return null
        }
        return buildValidatedPayloadForTitle(cleanTitle)
    }

    fun buildReportSnapshotRecord(
        titleDraft: String,
        projectId: String,
        coordPrecision: Int = 4,
        distPrecision: Int = 4
    ): SavedProjectRecord? {
        val strict = evaluateState(uiState.copy(strictRequired = true), strictRequired = true)
        uiState = strict
        val res = strict.result ?: return null
        val effectiveTitle = titleDraft.trim()
            .ifEmpty { strict.activeRecordTitle.trim() }
            .ifEmpty { "Setting-Out ${res.station.pointId} → ${res.target.pointId}" }
        val payload = buildValidatedPayloadForTitle(effectiveTitle) ?: return null
        val now = System.currentTimeMillis()
        val payloadJson = SettingOutPersistence.serializePayload(
            uiMode = payload.uiMode,
            coordinateInput = payload.coordinateInput,
            polarInput = payload.polarInput,
            result = payload.result,
            stationElevation = payload.stationElevation,
            notes = payload.notes
        )
        return SavedProjectRecord(
            id = strict.activeRecordId ?: "so-draft-$now",
            type = "SETTING_OUT",
            title = payload.title,
            summary = SettingOutPersistence.formatSettingOutSummary(
                uiMode = payload.uiMode,
                result = payload.result,
                coordPrecision = coordPrecision,
                distancePrecision = distPrecision
            ),
            timestampMillis = strict.activeRecordCreatedAtMillis ?: now,
            updatedAtMillis = now,
            payloadJson = payloadJson,
            projectId = projectId
        )
    }

    private fun buildValidatedPayloadForTitle(cleanTitle: String): SettingOutValidatedSavePayload? {
        val strict = evaluateState(uiState.copy(strictRequired = true), strictRequired = true)
        uiState = strict
        val res = strict.result ?: return null
        val savedMode = when (strict.uiMode) {
            SettingOutUiMode.COORDINATE -> SettingOutSavedMode.COORDINATE
            SettingOutUiMode.POLAR -> SettingOutSavedMode.POLAR
            SettingOutUiMode.ORIENTATION -> SettingOutSavedMode.ORIENTATION
        }
        return try {
            val elevVal = parseOptionalElevation(strict.stationElevation)
            val station = SettingOutStation(
                stationId = strict.stationId,
                easting = parseRequiredDouble(strict.stationEasting, "Station Easting"),
                northing = parseRequiredDouble(strict.stationNorthing, "Station Northing"),
                description = strict.stationDescription.trim().ifEmpty { null }
            )
            val orientation = buildOrientationInput(strict)
            val notesVal = strict.notes.trim().ifEmpty { null }

            if (savedMode == SettingOutSavedMode.POLAR) {
                val dist = parseRequiredDouble(strict.polarDistance, "Horizontal distance")
                val polarInput = when (strict.polarAngleFormat) {
                    AngleFormat.DECIMAL -> SettingOutPolarInput(
                        station = station,
                        targetPointId = strict.polarTargetId,
                        targetDescription = strict.polarTargetDescription.trim().ifEmpty { null },
                        angleFormat = AngleFormat.DECIMAL,
                        bearingSystem = BearingSystem.WCB,
                        bearingDecimal = parseRequiredDouble(strict.polarBearingDecimal, "Stakeout bearing"),
                        horizontalDistance = dist,
                        orientation = orientation
                    )
                    AngleFormat.DMS -> SettingOutPolarInput(
                        station = station,
                        targetPointId = strict.polarTargetId,
                        targetDescription = strict.polarTargetDescription.trim().ifEmpty { null },
                        angleFormat = AngleFormat.DMS,
                        bearingSystem = BearingSystem.WCB,
                        bearingDms = SettingOutDmsInput(
                            degrees = parseRequiredInt(strict.polarDmsDeg, "Stakeout degrees"),
                            minutes = parseRequiredInt(strict.polarDmsMin, "Stakeout minutes"),
                            seconds = parseRequiredDouble(strict.polarDmsSec, "Stakeout seconds")
                        ),
                        horizontalDistance = dist,
                        orientation = orientation
                    )
                }
                SettingOutValidatedSavePayload(
                    title = cleanTitle,
                    uiMode = SettingOutSavedMode.POLAR,
                    coordinateInput = null,
                    polarInput = polarInput,
                    result = res,
                    stationElevation = elevVal,
                    notes = notesVal
                )
            } else {
                val coordInput = SettingOutCoordinateInput(
                    station = station,
                    target = SettingOutTarget(
                        pointId = strict.targetPointId,
                        easting = parseRequiredDouble(strict.targetEasting, "Target Easting"),
                        northing = parseRequiredDouble(strict.targetNorthing, "Target Northing"),
                        description = strict.targetDescription.trim().ifEmpty { null }
                    ),
                    orientation = orientation
                )
                SettingOutValidatedSavePayload(
                    title = cleanTitle,
                    uiMode = savedMode,
                    coordinateInput = coordInput,
                    polarInput = null,
                    result = res,
                    stationElevation = elevVal,
                    notes = notesVal
                )
            }
        } catch (ex: SurveyValidationException) {
            uiState = strict.copy(errorMessage = ex.message)
            null
        }
    }

    private fun hydrateStateFromPayload(
        parsed: com.coordova.app.domain.surveying.SettingOutPersistedPayload,
        defaultAngleFormat: AngleFormat
    ): SettingOutUiState {
        val uiMode = when (parsed.uiMode) {
            SettingOutSavedMode.COORDINATE -> SettingOutUiMode.COORDINATE
            SettingOutSavedMode.POLAR -> SettingOutUiMode.POLAR
            SettingOutSavedMode.ORIENTATION -> SettingOutUiMode.ORIENTATION
        }

        val inputStation = parsed.polarInput?.station ?: parsed.coordinateInput?.station!!
        val inputOrient = parsed.polarInput?.orientation ?: parsed.coordinateInput?.orientation

        val orientMode: SettingOutOrientationMode
        var orientFormat = defaultAngleFormat
        var orientDec = ""
        var orientDeg = ""
        var orientMin = ""
        var orientSec = ""
        var bsId = ""
        var bsE = ""
        var bsN = ""
        var bsDesc = ""

        if (inputOrient == null || inputOrient.mode == SettingOutOrientationMode.NONE) {
            orientMode = if (uiMode == SettingOutUiMode.ORIENTATION) {
                SettingOutOrientationMode.BACKSIGHT_POINT
            } else {
                SettingOutOrientationMode.NONE
            }
        } else if (inputOrient.mode == SettingOutOrientationMode.KNOWN_BEARING) {
            orientMode = SettingOutOrientationMode.KNOWN_BEARING
            orientFormat = inputOrient.angleFormat
            if (inputOrient.angleFormat == AngleFormat.DMS && inputOrient.bearingDms != null) {
                orientDeg = inputOrient.bearingDms.degrees.toString()
                orientMin = inputOrient.bearingDms.minutes.toString()
                orientSec = SettingOutPersistence.formatDoubleExact(inputOrient.bearingDms.seconds)
                val decVal = runCatching {
                    SurveyMath.dmsToDecimal(
                        inputOrient.bearingDms.degrees,
                        inputOrient.bearingDms.minutes,
                        inputOrient.bearingDms.seconds,
                        allowNegative = false
                    )
                }.getOrNull()
                if (decVal != null) {
                    orientDec = SurveyMath.formatFixedClean(SurveyMath.normalizeWcb(decVal), 8)
                        .trimEnd('0').trimEnd('.').ifEmpty { "0" }
                }
            } else if (inputOrient.bearingDecimal != null) {
                orientDec = SettingOutPersistence.formatDoubleExact(inputOrient.bearingDecimal)
                val dms = SurveyMath.decimalToDms(SurveyMath.normalizeWcb(inputOrient.bearingDecimal), 4)
                orientDeg = dms.degrees.toString()
                orientMin = dms.minutes.toString()
                orientSec = SurveyMath.formatFixedClean(dms.seconds, 4)
                    .trimEnd('0').trimEnd('.').ifEmpty { "0" }
            }
        } else {
            orientMode = SettingOutOrientationMode.BACKSIGHT_POINT
            bsId = inputOrient.backsightPointId ?: ""
            bsE = inputOrient.backsightEasting?.let { SettingOutPersistence.formatDoubleExact(it) } ?: ""
            bsN = inputOrient.backsightNorthing?.let { SettingOutPersistence.formatDoubleExact(it) } ?: ""
            bsDesc = inputOrient.backsightDescription ?: ""
        }

        val polarInput = parsed.polarInput
        val coordInput = parsed.coordinateInput

        var polarTargetId = ""
        var polarTargetDesc = ""
        var polarFmt = defaultAngleFormat
        var polarDec = ""
        var polarDeg = ""
        var polarMin = ""
        var polarSec = ""
        var polarDist = ""

        var targetId = ""
        var targetE = ""
        var targetN = ""
        var targetDesc = ""

        if (polarInput != null && uiMode == SettingOutUiMode.POLAR) {
            polarTargetId = polarInput.targetPointId
            polarTargetDesc = polarInput.targetDescription ?: ""
            polarFmt = polarInput.angleFormat
            polarDist = SettingOutPersistence.formatDoubleExact(polarInput.horizontalDistance)
            if (polarInput.angleFormat == AngleFormat.DMS && polarInput.bearingDms != null) {
                polarDeg = polarInput.bearingDms.degrees.toString()
                polarMin = polarInput.bearingDms.minutes.toString()
                polarSec = SettingOutPersistence.formatDoubleExact(polarInput.bearingDms.seconds)
                val decVal = runCatching {
                    SurveyMath.dmsToDecimal(
                        polarInput.bearingDms.degrees,
                        polarInput.bearingDms.minutes,
                        polarInput.bearingDms.seconds,
                        allowNegative = false
                    )
                }.getOrNull()
                if (decVal != null) {
                    polarDec = SurveyMath.formatFixedClean(SurveyMath.normalizeWcb(decVal), 8)
                        .trimEnd('0').trimEnd('.').ifEmpty { "0" }
                }
            } else if (polarInput.bearingDecimal != null) {
                polarDec = SettingOutPersistence.formatDoubleExact(polarInput.bearingDecimal)
                val dms = SurveyMath.decimalToDms(SurveyMath.normalizeWcb(polarInput.bearingDecimal), 4)
                polarDeg = dms.degrees.toString()
                polarMin = dms.minutes.toString()
                polarSec = SurveyMath.formatFixedClean(dms.seconds, 4)
                    .trimEnd('0').trimEnd('.').ifEmpty { "0" }
            }
        } else if (coordInput != null) {
            targetId = coordInput.target.pointId
            targetE = SettingOutPersistence.formatDoubleExact(coordInput.target.easting)
            targetN = SettingOutPersistence.formatDoubleExact(coordInput.target.northing)
            targetDesc = coordInput.target.description ?: ""
        }

        return SettingOutUiState(
            uiMode = uiMode,
            stationId = inputStation.stationId,
            stationEasting = SettingOutPersistence.formatDoubleExact(inputStation.easting),
            stationNorthing = SettingOutPersistence.formatDoubleExact(inputStation.northing),
            stationElevation = parsed.stationElevation?.let { SettingOutPersistence.formatDoubleExact(it) } ?: "",
            stationDescription = inputStation.description ?: "",
            targetPointId = targetId,
            targetEasting = targetE,
            targetNorthing = targetN,
            targetDescription = targetDesc,
            polarTargetId = polarTargetId,
            polarTargetDescription = polarTargetDesc,
            polarAngleFormat = polarFmt,
            polarBearingDecimal = polarDec,
            polarDmsDeg = polarDeg,
            polarDmsMin = polarMin,
            polarDmsSec = polarSec,
            polarDistance = polarDist,
            orientationMode = orientMode,
            orientationAngleFormat = orientFormat,
            orientationBearingDecimal = orientDec,
            orientationDmsDeg = orientDeg,
            orientationDmsMin = orientMin,
            orientationDmsSec = orientSec,
            backsightPointId = bsId,
            backsightEasting = bsE,
            backsightNorthing = bsN,
            backsightDescription = bsDesc,
            notes = parsed.notes ?: "",
            strictRequired = true
        )
    }

    fun clearInputs() {
        hasUserEdited = true
        val mode = uiState.uiMode
        val fmt = uiState.polarAngleFormat
        uiState = SettingOutUiState(
            uiMode = mode,
            stationId = "",
            stationEasting = "",
            stationNorthing = "",
            stationElevation = "",
            stationDescription = "",
            targetPointId = "",
            targetEasting = "",
            targetNorthing = "",
            targetDescription = "",
            polarTargetId = "",
            polarTargetDescription = "",
            polarAngleFormat = fmt,
            polarBearingDecimal = "",
            polarDmsDeg = "",
            polarDmsMin = "",
            polarDmsSec = "",
            polarDistance = "",
            orientationMode = if (mode == SettingOutUiMode.ORIENTATION) {
                SettingOutOrientationMode.BACKSIGHT_POINT
            } else {
                SettingOutOrientationMode.NONE
            },
            orientationAngleFormat = uiState.orientationAngleFormat,
            orientationBearingDecimal = "",
            orientationDmsDeg = "",
            orientationDmsMin = "",
            orientationDmsSec = "",
            backsightPointId = "",
            backsightEasting = "",
            backsightNorthing = "",
            backsightDescription = "",
            notes = "",
            activeRecordId = null,
            activeRecordTitle = "",
            activeRecordProjectId = "",
            activeRecordCreatedAtMillis = null,
            activeRecordUpdatedAtMillis = null,
            snapshotFingerprint = null,
            searchQuery = uiState.searchQuery,
            modeFilter = uiState.modeFilter,
            sortOption = uiState.sortOption,
            strictRequired = false,
            stationElevationMetres = null,
            result = null,
            errorMessage = null
        )
    }

    fun loadSample(defaultAngleFormat: AngleFormat = uiState.polarAngleFormat) {
        hasUserEdited = false
        lastAppliedDefaultFormat = defaultAngleFormat
        val sample = when (uiState.uiMode) {
            SettingOutUiMode.COORDINATE -> SettingOutUiState(
                uiMode = SettingOutUiMode.COORDINATE,
                polarAngleFormat = defaultAngleFormat,
                orientationAngleFormat = defaultAngleFormat,
                searchQuery = uiState.searchQuery,
                modeFilter = uiState.modeFilter,
                sortOption = uiState.sortOption
            )
            SettingOutUiMode.POLAR -> SettingOutUiState(
                uiMode = SettingOutUiMode.POLAR,
                stationId = "STN-1",
                stationEasting = "1000.0000",
                stationNorthing = "2000.0000",
                stationElevation = "",
                stationDescription = "Traverse Control Peg",
                polarTargetId = "STK-01",
                polarTargetDescription = "Boundary Corner Stake",
                polarAngleFormat = defaultAngleFormat,
                polarBearingDecimal = "45.5000",
                polarDmsDeg = "45",
                polarDmsMin = "30",
                polarDmsSec = "0",
                polarDistance = "85.2500",
                orientationMode = SettingOutOrientationMode.KNOWN_BEARING,
                orientationAngleFormat = defaultAngleFormat,
                orientationBearingDecimal = "15.0000",
                orientationDmsDeg = "15",
                orientationDmsMin = "0",
                orientationDmsSec = "0",
                searchQuery = uiState.searchQuery,
                modeFilter = uiState.modeFilter,
                sortOption = uiState.sortOption
            )
            SettingOutUiMode.ORIENTATION -> SettingOutUiState(
                uiMode = SettingOutUiMode.ORIENTATION,
                stationId = "STN-1",
                stationEasting = "1000.0000",
                stationNorthing = "2000.0000",
                stationElevation = "",
                stationDescription = "Occupied Control Station",
                targetPointId = "TP-205",
                targetEasting = "1086.6025",
                targetNorthing = "2050.0000",
                targetDescription = "Pier Centerline Nail",
                polarAngleFormat = defaultAngleFormat,
                orientationMode = SettingOutOrientationMode.BACKSIGHT_POINT,
                orientationAngleFormat = defaultAngleFormat,
                backsightPointId = "BS-1",
                backsightEasting = "1000.0000",
                backsightNorthing = "2120.0000",
                backsightDescription = "Backsight Control Monument",
                searchQuery = uiState.searchQuery,
                modeFilter = uiState.modeFilter,
                sortOption = uiState.sortOption
            )
        }
        uiState = evaluateState(sample, strictRequired = false)
    }

    private fun convertPolarFormat(
        state: SettingOutUiState,
        nextFormat: AngleFormat
    ): SettingOutUiState {
        if (nextFormat == AngleFormat.DMS) {
            val dec = state.polarBearingDecimal.trim().toDoubleOrNull()
            if (dec != null && dec.isFinite() && dec >= 0.0 && dec <= 360.0) {
                val dms = SurveyMath.decimalToDms(SurveyMath.normalizeWcb(dec), 4)
                val secStr = SurveyMath.formatFixedClean(dms.seconds, 4)
                    .trimEnd('0').trimEnd('.').ifEmpty { "0" }
                return state.copy(
                    polarAngleFormat = AngleFormat.DMS,
                    polarDmsDeg = dms.degrees.toString(),
                    polarDmsMin = dms.minutes.toString(),
                    polarDmsSec = secStr
                )
            }
            return state.copy(polarAngleFormat = AngleFormat.DMS)
        }
        val d = state.polarDmsDeg.trim().toIntOrNull()
        val m = state.polarDmsMin.trim().toIntOrNull()
        val s = state.polarDmsSec.trim().toDoubleOrNull()
        if (d != null && m != null && s != null) {
            val dec = runCatching { SurveyMath.dmsToDecimal(d, m, s, allowNegative = false) }.getOrNull()
            if (dec != null && dec.isFinite() && dec >= 0.0 && dec <= 360.0) {
                val decClean = SurveyMath.formatFixedClean(SurveyMath.normalizeWcb(dec), 8)
                    .trimEnd('0').trimEnd('.').ifEmpty { "0" }
                return state.copy(polarAngleFormat = AngleFormat.DECIMAL, polarBearingDecimal = decClean)
            }
        }
        return state.copy(polarAngleFormat = AngleFormat.DECIMAL)
    }

    private fun convertOrientationFormat(
        state: SettingOutUiState,
        nextFormat: AngleFormat
    ): SettingOutUiState {
        if (nextFormat == AngleFormat.DMS) {
            val dec = state.orientationBearingDecimal.trim().toDoubleOrNull()
            if (dec != null && dec.isFinite() && dec >= 0.0 && dec <= 360.0) {
                val dms = SurveyMath.decimalToDms(SurveyMath.normalizeWcb(dec), 4)
                val secStr = SurveyMath.formatFixedClean(dms.seconds, 4)
                    .trimEnd('0').trimEnd('.').ifEmpty { "0" }
                return state.copy(
                    orientationAngleFormat = AngleFormat.DMS,
                    orientationDmsDeg = dms.degrees.toString(),
                    orientationDmsMin = dms.minutes.toString(),
                    orientationDmsSec = secStr
                )
            }
            return state.copy(orientationAngleFormat = AngleFormat.DMS)
        }
        val d = state.orientationDmsDeg.trim().toIntOrNull()
        val m = state.orientationDmsMin.trim().toIntOrNull()
        val s = state.orientationDmsSec.trim().toDoubleOrNull()
        if (d != null && m != null && s != null) {
            val dec = runCatching { SurveyMath.dmsToDecimal(d, m, s, allowNegative = false) }.getOrNull()
            if (dec != null && dec.isFinite() && dec >= 0.0 && dec <= 360.0) {
                val decClean = SurveyMath.formatFixedClean(SurveyMath.normalizeWcb(dec), 8)
                    .trimEnd('0').trimEnd('.').ifEmpty { "0" }
                return state.copy(
                    orientationAngleFormat = AngleFormat.DECIMAL,
                    orientationBearingDecimal = decClean
                )
            }
        }
        return state.copy(orientationAngleFormat = AngleFormat.DECIMAL)
    }

    private fun hasMissingOrientationFields(state: SettingOutUiState): Boolean =
        when (state.orientationMode) {
            SettingOutOrientationMode.NONE -> false
            SettingOutOrientationMode.KNOWN_BEARING -> when (state.orientationAngleFormat) {
                AngleFormat.DECIMAL -> state.orientationBearingDecimal.trim().isEmpty()
                AngleFormat.DMS ->
                    state.orientationDmsDeg.trim().isEmpty() ||
                        state.orientationDmsMin.trim().isEmpty() ||
                        state.orientationDmsSec.trim().isEmpty()
            }
            SettingOutOrientationMode.BACKSIGHT_POINT ->
                state.backsightEasting.trim().isEmpty() ||
                    state.backsightNorthing.trim().isEmpty()
        }

    private fun isMissingRequiredFields(state: SettingOutUiState): Boolean {
        if (state.stationEasting.trim().isEmpty() || state.stationNorthing.trim().isEmpty()) {
            return true
        }
        return when (state.uiMode) {
            SettingOutUiMode.COORDINATE ->
                state.targetEasting.trim().isEmpty() ||
                    state.targetNorthing.trim().isEmpty() ||
                    hasMissingOrientationFields(state)
            SettingOutUiMode.ORIENTATION ->
                state.orientationMode == SettingOutOrientationMode.NONE ||
                    state.targetEasting.trim().isEmpty() ||
                    state.targetNorthing.trim().isEmpty() ||
                    hasMissingOrientationFields(state)
            SettingOutUiMode.POLAR -> {
                val bearingMissing = when (state.polarAngleFormat) {
                    AngleFormat.DECIMAL -> state.polarBearingDecimal.trim().isEmpty()
                    AngleFormat.DMS ->
                        state.polarDmsDeg.trim().isEmpty() ||
                            state.polarDmsMin.trim().isEmpty() ||
                            state.polarDmsSec.trim().isEmpty()
                }
                state.polarDistance.trim().isEmpty() ||
                    bearingMissing ||
                    hasMissingOrientationFields(state)
            }
        }
    }

    private fun buildOrientationInput(state: SettingOutUiState): SettingOutOrientationInput? {
        if (state.orientationMode == SettingOutOrientationMode.NONE) {
            if (state.uiMode == SettingOutUiMode.ORIENTATION) {
                throw SurveyValidationException(
                    "Orientation / Backsight mode requires a Known Reference Bearing or Backsight Point (0° is never assumed)."
                )
            }
            return null
        }

        return when (state.orientationMode) {
            SettingOutOrientationMode.KNOWN_BEARING -> when (state.orientationAngleFormat) {
                AngleFormat.DECIMAL -> SettingOutOrientationInput(
                    mode = SettingOutOrientationMode.KNOWN_BEARING,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    bearingDecimal = parseRequiredDouble(
                        state.orientationBearingDecimal,
                        "Orientation bearing"
                    )
                )
                AngleFormat.DMS -> SettingOutOrientationInput(
                    mode = SettingOutOrientationMode.KNOWN_BEARING,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DMS,
                    bearingDms = SettingOutDmsInput(
                        degrees = parseRequiredInt(state.orientationDmsDeg, "Orientation degrees"),
                        minutes = parseRequiredInt(state.orientationDmsMin, "Orientation minutes"),
                        seconds = parseRequiredDouble(state.orientationDmsSec, "Orientation seconds")
                    )
                )
            }
            SettingOutOrientationMode.BACKSIGHT_POINT -> SettingOutOrientationInput(
                mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                backsightPointId = state.backsightPointId,
                backsightEasting = parseRequiredDouble(state.backsightEasting, "Backsight Easting"),
                backsightNorthing = parseRequiredDouble(state.backsightNorthing, "Backsight Northing"),
                backsightDescription = state.backsightDescription.trim().ifEmpty { null }
            )
            SettingOutOrientationMode.NONE -> null
        }
    }

    private fun evaluateState(
        state: SettingOutUiState,
        strictRequired: Boolean
    ): SettingOutUiState {
        if (!strictRequired && isMissingRequiredFields(state)) {
            return state.copy(
                stationElevationMetres = null,
                result = null,
                errorMessage = null
            )
        }

        return try {
            val elevVal = parseOptionalElevation(state.stationElevation)
            val station = SettingOutStation(
                stationId = state.stationId,
                easting = parseRequiredDouble(state.stationEasting, "Station Easting"),
                northing = parseRequiredDouble(state.stationNorthing, "Station Northing"),
                description = state.stationDescription.trim().ifEmpty { null }
            )
            val orientation = buildOrientationInput(state)

            val computed = when (state.uiMode) {
                SettingOutUiMode.COORDINATE, SettingOutUiMode.ORIENTATION ->
                    SettingOutMath.calculateSettingOutFromCoordinates(
                        SettingOutCoordinateInput(
                            station = station,
                            target = SettingOutTarget(
                                pointId = state.targetPointId,
                                easting = parseRequiredDouble(state.targetEasting, "Target Easting"),
                                northing = parseRequiredDouble(state.targetNorthing, "Target Northing"),
                                description = state.targetDescription.trim().ifEmpty { null }
                            ),
                            orientation = orientation
                        )
                    )
                SettingOutUiMode.POLAR -> {
                    val distance = parseRequiredDouble(state.polarDistance, "Horizontal distance")
                    val input = when (state.polarAngleFormat) {
                        AngleFormat.DECIMAL -> SettingOutPolarInput(
                            station = station,
                            targetPointId = state.polarTargetId,
                            targetDescription = state.polarTargetDescription.trim().ifEmpty { null },
                            angleFormat = AngleFormat.DECIMAL,
                            bearingSystem = BearingSystem.WCB,
                            bearingDecimal = parseRequiredDouble(
                                state.polarBearingDecimal,
                                "Stakeout bearing"
                            ),
                            horizontalDistance = distance,
                            orientation = orientation
                        )
                        AngleFormat.DMS -> SettingOutPolarInput(
                            station = station,
                            targetPointId = state.polarTargetId,
                            targetDescription = state.polarTargetDescription.trim().ifEmpty { null },
                            angleFormat = AngleFormat.DMS,
                            bearingSystem = BearingSystem.WCB,
                            bearingDms = SettingOutDmsInput(
                                degrees = parseRequiredInt(state.polarDmsDeg, "Stakeout degrees"),
                                minutes = parseRequiredInt(state.polarDmsMin, "Stakeout minutes"),
                                seconds = parseRequiredDouble(state.polarDmsSec, "Stakeout seconds")
                            ),
                            horizontalDistance = distance,
                            orientation = orientation
                        )
                    }
                    SettingOutMath.calculateSettingOutFromPolar(input)
                }
            }

            state.copy(
                stationElevationMetres = elevVal,
                result = computed,
                errorMessage = null
            )
        } catch (ex: SurveyValidationException) {
            state.copy(
                stationElevationMetres = null,
                result = null,
                errorMessage = ex.message
            )
        }
    }

    private fun parseOptionalElevation(raw: String): Double? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        val parsed = trimmed.toDoubleOrNull()
            ?: throw SurveyValidationException("Station Elevation must be a valid finite number when supplied.")
        if (!parsed.isFinite()) {
            throw SurveyValidationException("Station Elevation must be a finite number.")
        }
        return parsed
    }

    private fun parseRequiredDouble(raw: String, label: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            throw SurveyValidationException("$label is required.")
        }
        val parsed = trimmed.toDoubleOrNull()
            ?: throw SurveyValidationException("$label must be a valid number.")
        if (!parsed.isFinite()) {
            throw SurveyValidationException("$label must be a finite number.")
        }
        return parsed
    }

    private fun parseRequiredInt(raw: String, label: String): Int {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            throw SurveyValidationException("$label is required.")
        }
        return trimmed.toIntOrNull()
            ?: throw SurveyValidationException("$label must be a whole integer.")
    }
}
