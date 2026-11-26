package com.coordova.app.data.local

import android.content.Context
import com.coordova.app.domain.surveying.AdjustmentMethod
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.AngularConvention
import com.coordova.app.domain.surveying.AreaComputationMath
import com.coordova.app.domain.surveying.AreaConvertUnit
import com.coordova.app.domain.surveying.AreaVertexInput
import com.coordova.app.domain.surveying.BearingResultRecord
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.CoordinateInput
import com.coordova.app.domain.surveying.CoordinateResult
import com.coordova.app.domain.surveying.CoordinateTransformationMath
import com.coordova.app.domain.surveying.DirectTransformationParameters
import com.coordova.app.domain.surveying.DistanceInput
import com.coordova.app.domain.surveying.DistanceResult
import com.coordova.app.domain.surveying.DistanceUnit
import com.coordova.app.domain.surveying.DmsValue
import com.coordova.app.domain.surveying.HorizontalCurveInput
import com.coordova.app.domain.surveying.HorizontalCurvePersistedPayload
import com.coordova.app.domain.surveying.HorizontalCurvePersistence
import com.coordova.app.domain.surveying.HorizontalCurveResult
import com.coordova.app.domain.surveying.LevellingInput
import com.coordova.app.domain.surveying.LevellingPersistedPayload
import com.coordova.app.domain.surveying.LevellingPersistence
import com.coordova.app.domain.surveying.LevellingResult
import com.coordova.app.domain.surveying.ObservedAngleInput
import com.coordova.app.domain.surveying.ParameterEstimationMode
import com.coordova.app.domain.surveying.PolygonAreaInput
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.QuadrantalBearing
import com.coordova.app.domain.surveying.ReportSourceComputation
import com.coordova.app.domain.surveying.SettingOutCoordinateInput
import com.coordova.app.domain.surveying.SettingOutPersistedPayload
import com.coordova.app.domain.surveying.SettingOutPersistence
import com.coordova.app.domain.surveying.SettingOutPolarInput
import com.coordova.app.domain.surveying.SettingOutResult
import com.coordova.app.domain.surveying.SettingOutSavedMode
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.domain.surveying.TransformAdditionalPointInput
import com.coordova.app.domain.surveying.TransformControlPointInput
import com.coordova.app.domain.surveying.TransformationInput
import com.coordova.app.domain.surveying.TransformationMethod
import com.coordova.app.domain.surveying.TraverseAdjustmentInput
import com.coordova.app.domain.surveying.TraverseAdjustmentLegInput
import com.coordova.app.domain.surveying.TraverseInput
import com.coordova.app.domain.surveying.TraverseLegInput
import com.coordova.app.domain.surveying.TraverseType
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicInteger

data class SavedProjectRecord(
    val id: String,
    val type: String,
    val title: String,
    val summary: String,
    val timestampMillis: Long,
    val payloadJson: String? = null,
    val projectId: String = "default-field-survey",
    val updatedAtMillis: Long = timestampMillis
)

data class SurveyProjectRecord(
    val id: String,
    val name: String,
    val location: String,
    val createdAtMillis: Long,
    val updatedAtMillis: Long
)

class LocalProjectRepository(context: Context) {
    private val prefs = context.getSharedPreferences("coordova_local_projects", Context.MODE_PRIVATE)
    private val keyRecords = "saved_records_json"
    private val keyProjects = "saved_projects_json"
    private val keyActiveProjectId = "active_project_id"
    private val idSeq = AtomicInteger(0)

    private fun nextUniqueId(prefix: String, existing: List<SavedProjectRecord>): String {
        val existingIds = existing.mapTo(HashSet()) { it.id }
        var candidate: String
        do {
            val seq = idSeq.incrementAndGet()
            candidate = "$prefix-${System.currentTimeMillis()}-$seq-${(100..999).random()}"
        } while (candidate in existingIds)
        return candidate
    }

    @Volatile
    var lastStorageError: String? = null
        private set

    fun consumeStorageError(): String? {
        val msg = lastStorageError
        lastStorageError = null
        return msg
    }

    private fun defaultProjectNow(): SurveyProjectRecord {
        val now = System.currentTimeMillis()
        return SurveyProjectRecord(
            id = "default-field-survey",
            name = "Default Field Survey",
            location = "Local Field Workspace",
            createdAtMillis = now,
            updatedAtMillis = now
        )
    }

    private fun loadProjectsInternal(forMutation: Boolean): List<SurveyProjectRecord> {
        val raw = prefs.getString(keyProjects, null)
        if (raw.isNullOrBlank()) {
            val defaults = listOf(defaultProjectNow())
            if (forMutation) {
                persistProjects(defaults)
            }
            return defaults
        }
        val parsed = try {
            val array = JSONArray(raw)
            buildList {
                for (i in 0 until array.length()) {
                    val obj = array.optJSONObject(i) ?: continue
                    val created = obj.optLong("createdAtMillis", System.currentTimeMillis())
                    add(
                        SurveyProjectRecord(
                            id = obj.getString("id"),
                            name = obj.getString("name"),
                            location = obj.optString("location", "Local Field Workspace"),
                            createdAtMillis = created,
                            updatedAtMillis = obj.optLong("updatedAtMillis", created)
                        )
                    )
                }
            }
        } catch (_: Exception) {
            val msg = "Saved project list appears corrupted; raw storage was preserved without overwriting."
            lastStorageError = msg
            if (forMutation) {
                throw IllegalStateException(msg)
            }
            return listOf(defaultProjectNow())
        }

        if (parsed.isNotEmpty()) {
            return parsed
        }
        val defaults = listOf(defaultProjectNow())
        if (forMutation) {
            persistProjects(defaults)
        }
        return defaults
    }

    fun loadProjects(): List<SurveyProjectRecord> = loadProjectsInternal(forMutation = false)

    fun loadActiveProjectId(projects: List<SurveyProjectRecord> = loadProjects()): String {
        val stored = prefs.getString(keyActiveProjectId, null)
        if (stored != null && projects.any { it.id == stored }) return stored
        val fallback = projects.firstOrNull()?.id ?: "default-field-survey"
        prefs.edit().putString(keyActiveProjectId, fallback).commit()
        return fallback
    }

    fun setActiveProjectId(projectId: String) {
        val committed = prefs.edit().putString(keyActiveProjectId, projectId).commit()
        if (!committed) {
            val msg = "Unable to persist active project selection to local storage."
            lastStorageError = msg
            throw IllegalStateException(msg)
        }
        lastStorageError = null
    }

    fun createProject(name: String, location: String): List<SurveyProjectRecord> {
        val cleanName = name.trim().ifEmpty { "Untitled Survey Project" }
        val cleanLocation = location.trim().ifEmpty { "Field Site" }
        val existing = loadProjectsInternal(forMutation = true)
        val now = System.currentTimeMillis()
        val project = SurveyProjectRecord(
            id = "proj-$now-${(100..999).random()}",
            name = cleanName,
            location = cleanLocation,
            createdAtMillis = now,
            updatedAtMillis = now
        )
        val updated = listOf(project) + existing
        persistProjects(updated)
        setActiveProjectId(project.id)
        return updated
    }

    fun updateProject(projectId: String, name: String, location: String): List<SurveyProjectRecord> {
        val cleanName = name.trim().ifEmpty { "Untitled Survey Project" }
        val cleanLocation = location.trim().ifEmpty { "Field Site" }
        val now = System.currentTimeMillis()
        val updated = loadProjectsInternal(forMutation = true).map { proj ->
            if (proj.id == projectId) {
                proj.copy(name = cleanName, location = cleanLocation, updatedAtMillis = now)
            } else {
                proj
            }
        }
        persistProjects(updated)
        return updated
    }

    fun deleteProject(projectId: String): Pair<List<SurveyProjectRecord>, List<SavedProjectRecord>> {
        val existingProjects = loadProjectsInternal(forMutation = true)
        if (existingProjects.size <= 1) {
            return existingProjects to loadRecords()
        }
        val remainingProjects = existingProjects.filterNot { it.id == projectId }
        val currentRecords = loadRecordsForMutation()
        val remainingRecords = currentRecords.filterNot { it.projectId == projectId }

        persistProjects(remainingProjects)
        persistRecords(remainingRecords)

        if (loadActiveProjectId(remainingProjects) == projectId ||
            remainingProjects.none { it.id == prefs.getString(keyActiveProjectId, null) }
        ) {
            setActiveProjectId(remainingProjects.first().id)
        }
        return remainingProjects to remainingRecords
    }

    private fun touchProject(projectId: String) {
        val raw = prefs.getString(keyProjects, null)
        if (!raw.isNullOrBlank()) {
            val isValidArray = runCatching { JSONArray(raw) }.isSuccess
            if (!isValidArray) return
        }
        val now = System.currentTimeMillis()
        val updated = loadProjectsInternal(forMutation = true).map { proj ->
            if (proj.id == projectId) proj.copy(updatedAtMillis = now) else proj
        }
        persistProjects(updated)
    }

    private fun persistProjects(projects: List<SurveyProjectRecord>) {
        val array = JSONArray()
        projects.forEach { p ->
            array.put(
                JSONObject().apply {
                    put("id", p.id)
                    put("name", p.name)
                    put("location", p.location)
                    put("createdAtMillis", p.createdAtMillis)
                    put("updatedAtMillis", p.updatedAtMillis)
                }
            )
        }
        val committed = prefs.edit().putString(keyProjects, array.toString()).commit()
        if (!committed) {
            val msg = "Unable to persist project list to local device storage."
            lastStorageError = msg
            throw IllegalStateException(msg)
        }
        lastStorageError = null
    }

    private data class RecordReadResult(
        val validRecords: List<SavedProjectRecord>,
        val preservedCorruptEntries: List<Any>
    )

    private fun readRecordStore(forMutation: Boolean): RecordReadResult {
        val raw = prefs.getString(keyRecords, null)
        if (raw.isNullOrBlank()) {
            return RecordReadResult(emptyList(), emptyList())
        }
        val array = try {
            JSONArray(raw)
        } catch (_: Exception) {
            val msg = "Saved computations store appears corrupted; raw storage was preserved without overwriting."
            lastStorageError = msg
            if (forMutation) {
                throw IllegalStateException(msg)
            }
            return RecordReadResult(emptyList(), emptyList())
        }

        val valid = mutableListOf<SavedProjectRecord>()
        val corruptEntries = mutableListOf<Any>()
        for (i in 0 until array.length()) {
            val rawItem = array.opt(i)
            val parsed = runCatching {
                val obj = array.getJSONObject(i)
                val baseRecord = SavedProjectRecord(
                    id = obj.getString("id"),
                    type = obj.getString("type"),
                    title = obj.getString("title"),
                    summary = obj.getString("summary"),
                    timestampMillis = obj.getLong("timestampMillis"),
                    payloadJson = obj.optString("payloadJson", "").takeIf { it.isNotEmpty() },
                    projectId = obj.optString("projectId", "default-field-survey")
                        .ifBlank { "default-field-survey" },
                    updatedAtMillis = obj.optLong("updatedAtMillis", obj.getLong("timestampMillis"))
                )
                recalculateRecordOnLoad(baseRecord)
            }.getOrNull()
            if (parsed != null) {
                valid.add(parsed)
            } else if (rawItem != null && rawItem != JSONObject.NULL) {
                corruptEntries.add(rawItem)
            }
        }
        if (corruptEntries.isNotEmpty() && lastStorageError == null) {
            lastStorageError = "${corruptEntries.size} saved computation entry(ies) could not be validated and were preserved offline."
        }
        return RecordReadResult(valid, corruptEntries)
    }

    private fun loadRecordsForMutation(): List<SavedProjectRecord> =
        readRecordStore(forMutation = true).validRecords

    fun loadRecords(): List<SavedProjectRecord> =
        readRecordStore(forMutation = false).validRecords

    fun saveRecord(record: SavedProjectRecord): List<SavedProjectRecord> {
        val state = readRecordStore(forMutation = true)
        val updated = listOf(record) + state.validRecords
        persistRecords(updated, state.preservedCorruptEntries)
        touchProject(record.projectId)
        return updated
    }

    fun updateRecord(record: SavedProjectRecord): List<SavedProjectRecord> {
        val state = readRecordStore(forMutation = true)
        val current = state.validRecords
        val existing = current.firstOrNull { it.id == record.id } ?: return current
        val updatedEntry = record.copy(
            timestampMillis = existing.timestampMillis,
            updatedAtMillis = record.updatedAtMillis.coerceAtLeast(System.currentTimeMillis())
        )
        val updated = current.map { item ->
            if (item.id == record.id) updatedEntry else item
        }
        persistRecords(updated, state.preservedCorruptEntries)
        touchProject(updatedEntry.projectId)
        if (existing.projectId != updatedEntry.projectId) {
            touchProject(existing.projectId)
        }
        return updated
    }

    fun deleteRecord(recordId: String): List<SavedProjectRecord> {
        val state = readRecordStore(forMutation = true)
        val all = state.validRecords
        val target = all.firstOrNull { it.id == recordId }
        val updated = all.filterNot { it.id == recordId }
        persistRecords(updated, state.preservedCorruptEntries)
        if (target != null) {
            touchProject(target.projectId)
        }
        return updated
    }

    fun loadLevellingRecords(projectId: String? = null): List<SavedProjectRecord> {
        val all = loadRecords().filter { it.type == "LEVELLING" }
        return if (projectId.isNullOrBlank()) all else all.filter { it.projectId == projectId }
    }

    fun saveLevellingRecord(
        projectId: String,
        title: String,
        input: LevellingInput,
        result: LevellingResult,
        adjustmentTolerance: Double? = null,
        coordPrecision: Int = 4,
        distancePrecision: Int = 3
    ): SavedProjectRecord {
        val now = System.currentTimeMillis()
        val cleanTitle = title.trim().ifEmpty {
            input.runName.trim().ifEmpty { result.runName.ifEmpty { "Levelling Computation" } }
        }
        val cleanProjectId = projectId.trim().ifEmpty { "default-field-survey" }
        val normalizedInput = input.copy(runName = cleanTitle)
        val normalizedResult = result.copy(runName = cleanTitle)
        val record = SavedProjectRecord(
            id = "lvl-$now-${(100..999).random()}",
            type = "LEVELLING",
            title = cleanTitle,
            summary = LevellingPersistence.formatLevellingSummary(
                normalizedResult,
                coordPrecision,
                distancePrecision
            ),
            timestampMillis = now,
            updatedAtMillis = now,
            payloadJson = serializeLevellingPayload(normalizedInput, normalizedResult, adjustmentTolerance),
            projectId = cleanProjectId
        )
        val updated = saveRecord(record)
        return updated.firstOrNull { it.id == record.id } ?: record
    }

    fun updateLevellingRecord(
        recordId: String,
        projectId: String,
        title: String,
        input: LevellingInput,
        result: LevellingResult,
        adjustmentTolerance: Double? = null,
        coordPrecision: Int = 4,
        distancePrecision: Int = 3
    ): SavedProjectRecord? {
        val existing = loadRecords().firstOrNull { it.id == recordId && it.type == "LEVELLING" }
            ?: return null
        val cleanTitle = title.trim().ifEmpty {
            input.runName.trim().ifEmpty { existing.title.ifEmpty { "Levelling Computation" } }
        }
        val cleanProjectId = projectId.trim().ifEmpty { existing.projectId }
        val normalizedInput = input.copy(runName = cleanTitle)
        val normalizedResult = result.copy(runName = cleanTitle)
        val now = System.currentTimeMillis()
        val updatedEntry = existing.copy(
            projectId = cleanProjectId,
            title = cleanTitle,
            summary = LevellingPersistence.formatLevellingSummary(
                normalizedResult,
                coordPrecision,
                distancePrecision
            ),
            updatedAtMillis = now,
            payloadJson = serializeLevellingPayload(normalizedInput, normalizedResult, adjustmentTolerance)
        )
        val updated = updateRecord(updatedEntry)
        return updated.firstOrNull { it.id == recordId } ?: updatedEntry
    }

    fun deleteLevellingRecord(recordId: String): List<SavedProjectRecord> =
        deleteRecord(recordId)

    fun loadSettingOutRecords(projectId: String? = null): List<SavedProjectRecord> {
        val all = loadRecords().filter { it.type == "SETTING_OUT" }
        return if (projectId.isNullOrBlank()) all else all.filter { it.projectId == projectId }
    }

    fun saveSettingOutRecord(
        projectId: String,
        title: String,
        uiMode: SettingOutSavedMode,
        coordinateInput: SettingOutCoordinateInput? = null,
        polarInput: SettingOutPolarInput? = null,
        result: SettingOutResult,
        stationElevation: Double? = null,
        notes: String? = null,
        coordPrecision: Int = 4,
        distancePrecision: Int = 4
    ): SavedProjectRecord? {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) return null
        val payloadJson = runCatching {
            serializeSettingOutPayload(
                uiMode = uiMode,
                coordinateInput = coordinateInput,
                polarInput = polarInput,
                result = result,
                stationElevation = stationElevation,
                notes = notes
            )
        }.getOrNull() ?: return null
        // Verify payload passes full domain validation/recalculation cleanly
        val verified = deserializeSettingOutPayload(payloadJson) ?: return null

        val storeState = runCatching { readRecordStore(forMutation = true) }.getOrElse { ex ->
            lastStorageError = ex.message
            return null
        }
        val existing = storeState.validRecords
        val projects = loadProjects()
        val cleanProjectId = projectId.trim().let { pid ->
            if (projects.any { it.id == pid }) pid else (projects.firstOrNull()?.id ?: "default-field-survey")
        }
        val now = System.currentTimeMillis()
        val record = SavedProjectRecord(
            id = nextUniqueId("so", existing),
            type = "SETTING_OUT",
            title = cleanTitle,
            summary = SettingOutPersistence.formatSettingOutSummary(
                verified.uiMode,
                verified.result,
                coordPrecision,
                distancePrecision
            ),
            timestampMillis = now,
            updatedAtMillis = now,
            payloadJson = payloadJson,
            projectId = cleanProjectId
        )
        val updated = listOf(record) + existing
        if (!persistRecordsChecked(updated, storeState.preservedCorruptEntries)) {
            lastStorageError = "Unable to persist Setting-Out record to local device storage."
            return null
        }
        lastStorageError = null
        runCatching { touchProject(cleanProjectId) }
        return record
    }

    fun updateSettingOutRecord(
        recordId: String,
        projectId: String,
        title: String,
        uiMode: SettingOutSavedMode,
        coordinateInput: SettingOutCoordinateInput? = null,
        polarInput: SettingOutPolarInput? = null,
        result: SettingOutResult,
        stationElevation: Double? = null,
        notes: String? = null,
        coordPrecision: Int = 4,
        distancePrecision: Int = 4
    ): SavedProjectRecord? {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) return null
        val storeState = runCatching { readRecordStore(forMutation = true) }.getOrElse { ex ->
            lastStorageError = ex.message
            return null
        }
        val current = storeState.validRecords
        val existing = current.firstOrNull { it.id == recordId && it.type == "SETTING_OUT" }
            ?: return null

        val payloadJson = runCatching {
            serializeSettingOutPayload(
                uiMode = uiMode,
                coordinateInput = coordinateInput,
                polarInput = polarInput,
                result = result,
                stationElevation = stationElevation,
                notes = notes
            )
        }.getOrNull() ?: return null
        val verified = deserializeSettingOutPayload(payloadJson) ?: return null

        val projects = loadProjects()
        val cleanProjectId = projectId.trim().let { pid ->
            if (projects.any { it.id == pid }) pid else existing.projectId
        }
        val now = maxOf(System.currentTimeMillis(), existing.timestampMillis + 1L)
        val updatedEntry = existing.copy(
            projectId = cleanProjectId,
            title = cleanTitle,
            summary = SettingOutPersistence.formatSettingOutSummary(
                verified.uiMode,
                verified.result,
                coordPrecision,
                distancePrecision
            ),
            updatedAtMillis = now,
            payloadJson = payloadJson
        )
        val updated = current.map { if (it.id == recordId) updatedEntry else it }
        if (!persistRecordsChecked(updated, storeState.preservedCorruptEntries)) {
            lastStorageError = "Unable to persist updated Setting-Out record to local device storage."
            return null
        }
        lastStorageError = null
        runCatching {
            touchProject(cleanProjectId)
            if (existing.projectId != cleanProjectId) {
                touchProject(existing.projectId)
            }
        }
        return updatedEntry
    }

    fun duplicateSettingOutRecord(
        recordId: String,
        titleOverride: String? = null,
        projectIdOverride: String? = null,
        coordPrecision: Int = 4,
        distancePrecision: Int = 4
    ): SavedProjectRecord? {
        val current = runCatching { readRecordStore(forMutation = true).validRecords }.getOrElse { ex ->
            lastStorageError = ex.message
            return null
        }
        val source = current.firstOrNull { it.id == recordId && it.type == "SETTING_OUT" }
            ?: return null
        val parsed = deserializeSettingOutPayload(source.payloadJson) ?: return null
        val dupTitle = titleOverride?.trim()?.takeIf { it.isNotEmpty() }
            ?: "Copy of ${source.title.ifBlank { "${parsed.result.station.pointId} → ${parsed.result.target.pointId}" }}"
        val targetProjectId = projectIdOverride?.trim()?.takeIf { it.isNotEmpty() }
            ?: source.projectId
        return saveSettingOutRecord(
            projectId = targetProjectId,
            title = dupTitle,
            uiMode = parsed.uiMode,
            coordinateInput = parsed.coordinateInput,
            polarInput = parsed.polarInput,
            result = parsed.result,
            stationElevation = parsed.stationElevation,
            notes = parsed.notes,
            coordPrecision = coordPrecision,
            distancePrecision = distancePrecision
        )
    }

    fun deleteSettingOutRecord(recordId: String): List<SavedProjectRecord> =
        deleteRecord(recordId)

    private fun buildRecordsJsonArray(
        records: List<SavedProjectRecord>,
        preservedCorruptEntries: List<Any> = emptyList()
    ): JSONArray {
        val array = JSONArray()
        records.forEach { item ->
            array.put(
                JSONObject().apply {
                    put("id", item.id)
                    put("type", item.type)
                    put("title", item.title)
                    put("summary", item.summary)
                    put("timestampMillis", item.timestampMillis)
                    put("updatedAtMillis", item.updatedAtMillis)
                    put("projectId", item.projectId)
                    if (item.payloadJson != null) {
                        put("payloadJson", item.payloadJson)
                    }
                }
            )
        }
        preservedCorruptEntries.forEach { array.put(it) }
        return array
    }

    private fun persistRecords(
        records: List<SavedProjectRecord>,
        preservedCorruptEntries: List<Any> = emptyList()
    ) {
        if (!persistRecordsChecked(records, preservedCorruptEntries)) {
            val msg = "Unable to persist saved computations to local device storage."
            lastStorageError = msg
            throw IllegalStateException(msg)
        }
        lastStorageError = null
    }

    private fun persistRecordsChecked(
        records: List<SavedProjectRecord>,
        preservedCorruptEntries: List<Any> = emptyList()
    ): Boolean {
        return try {
            val array = buildRecordsJsonArray(records, preservedCorruptEntries)
            prefs.edit().putString(keyRecords, array.toString()).commit()
        } catch (_: Exception) {
            false
        }
    }

    companion object {
        fun recalculateRecordOnLoad(record: SavedProjectRecord): SavedProjectRecord? {
            val payload = record.payloadJson ?: return record
            return when (record.type) {
                "COORDINATE" -> {
                    val parsed = deserializeCoordinateResult(payload) ?: return null
                    val recalc = runCatching {
                        SurveyMath.calculateCoordinates(
                            CoordinateInput(
                                startStation = parsed.startStation,
                                targetStation = parsed.targetStation,
                                startEasting = parsed.startEasting,
                                startNorthing = parsed.startNorthing,
                                bearingSystem = BearingSystem.WCB,
                                angleFormat = AngleFormat.DECIMAL,
                                bearingDecimal = parsed.wcbDegrees,
                                distance = parsed.distance
                            )
                        )
                    }.getOrNull() ?: return null
                    record.copy(
                        title = record.title.trim().ifEmpty { "${recalc.startStation} -> ${recalc.targetStation}" },
                        summary = "E ${SurveyMath.formatFixedClean(recalc.newEasting, 4)}, N ${SurveyMath.formatFixedClean(recalc.newNorthing, 4)}",
                        payloadJson = serializeCoordinateResult(recalc)
                    )
                }
                "BEARING" -> {
                    val parsed = deserializeBearingResult(payload) ?: return null
                    val recalc = runCatching {
                        SurveyReportGenerator.resolveBearingRecord(parsed, record.title)
                    }.getOrNull() ?: return null
                    record.copy(
                        title = record.title.trim().ifEmpty { "${recalc.label}: ${recalc.primaryValue}" },
                        summary = "${recalc.inputDisplay} -> ${recalc.primaryValue}",
                        payloadJson = serializeBearingResult(recalc)
                    )
                }
                "DISTANCE" -> {
                    val parsed = deserializeDistanceResult(payload) ?: return null
                    val recalc = runCatching {
                        SurveyMath.calculateDistanceAndBearing(
                            DistanceInput(
                                pointAName = parsed.pointAName,
                                pointBName = parsed.pointBName,
                                eastingA = parsed.eastingA,
                                northingA = parsed.northingA,
                                eastingB = parsed.eastingB,
                                northingB = parsed.northingB
                            )
                        )
                    }.getOrNull() ?: return null
                    record.copy(
                        title = record.title.trim().ifEmpty { "${recalc.pointAName} <-> ${recalc.pointBName}" },
                        summary = "D ${SurveyMath.formatFixedClean(recalc.distance, 4)}m, WCB ${recalc.wcbDms.formatted()}",
                        payloadJson = serializeDistanceResult(recalc)
                    )
                }
                "TRAVERSE" -> {
                    val input = deserializeTraverseInput(payload) ?: return null
                    val res = runCatching { SurveyMath.calculateSequentialTraverse(input) }.getOrNull() ?: return null
                    val finalRow = res.schedule.last()
                    record.copy(
                        title = record.title.trim().ifEmpty { res.traverseName },
                        summary = "${res.legs.size} legs · ${res.startStation} -> ${finalRow.station} · D ${SurveyMath.formatFixedClean(res.totalDistanceMetres, 4)} m"
                    )
                }
                "TRAVERSE_ADJUSTMENT" -> {
                    val input = deserializeTraverseAdjustmentInput(payload) ?: return null
                    val res = runCatching { SurveyMath.calculateTraverseAdjustment(input) }.getOrNull() ?: return null
                    record.copy(
                        title = record.title.trim().ifEmpty { res.projectName },
                        summary = "${res.traverseType.label} · ${res.selectedMethod.label} · ${res.relativePrecision.formatted}"
                    )
                }
                "TRANSFORMATION" -> {
                    val input = deserializeTransformationInput(payload) ?: return null
                    val res = runCatching { CoordinateTransformationMath.calculate(input) }.getOrNull() ?: return null
                    val rmseText = res.accuracy.rmsePlanar?.let {
                        "RMSE ${SurveyMath.formatFixedClean(it, 4)} m"
                    } ?: "Direct"
                    record.copy(
                        title = record.title.trim().ifEmpty { res.transformationName },
                        summary = "${res.methodInfo.shortTitle} · ${res.accuracy.controlPointCount} CP · $rmseText"
                    )
                }
                "AREA" -> {
                    val input = deserializePolygonAreaInput(payload) ?: return null
                    val res = runCatching { AreaComputationMath.calculatePolygonArea(input) }.getOrNull() ?: return null
                    record.copy(
                        title = record.title.trim().ifEmpty { res.parcelName },
                        summary = "${SurveyMath.formatFixedClean(res.absoluteAreaSqMetres, 4)} m² · ${res.vertexCount} vertices · P ${SurveyMath.formatFixedClean(res.perimeterMetres, 4)} m"
                    )
                }
                "HORIZONTAL_CURVE" -> {
                    val hydrated = deserializeHorizontalCurvePayload(payload) ?: return null
                    val cleanTitle = record.title.trim().ifEmpty { hydrated.result.curveName }
                    record.copy(
                        title = cleanTitle,
                        summary = HorizontalCurvePersistence.formatCurveSummary(hydrated.result)
                    )
                }
                "LEVELLING" -> {
                    val hydrated = deserializeLevellingPayload(payload) ?: return null
                    val cleanTitle = record.title.trim().ifEmpty { hydrated.result.runName }
                    record.copy(
                        title = cleanTitle,
                        summary = LevellingPersistence.formatLevellingSummary(hydrated.result)
                    )
                }
                "SETTING_OUT" -> {
                    val hydrated = deserializeSettingOutPayload(payload) ?: return null
                    val fallbackTitle = "${hydrated.result.station.pointId} → ${hydrated.result.target.pointId}"
                    val cleanTitle = record.title.trim().ifEmpty { fallbackTitle }
                    record.copy(
                        title = cleanTitle,
                        summary = SettingOutPersistence.formatSettingOutSummary(hydrated.uiMode, hydrated.result)
                    )
                }
                else -> record
            }
        }
        private fun dmsToJson(dms: DmsValue): JSONObject = JSONObject().apply {
            put("sign", dms.sign)
            put("degrees", dms.degrees)
            put("minutes", dms.minutes)
            put("seconds", dms.seconds)
        }

        private fun dmsFromJson(obj: JSONObject): DmsValue = DmsValue(
            sign = obj.optInt("sign", 1),
            degrees = obj.getInt("degrees"),
            minutes = obj.getInt("minutes"),
            seconds = obj.getDouble("seconds")
        )

        private fun qbToJson(qb: QuadrantalBearing): JSONObject = JSONObject().apply {
            put("quadrant", qb.quadrant.name)
            put("angleDegrees", qb.angleDegrees)
            put("angleDms", dmsToJson(qb.angleDms))
        }

        private fun qbFromJson(obj: JSONObject): QuadrantalBearing = QuadrantalBearing(
            quadrant = Quadrant.valueOf(obj.getString("quadrant")),
            angleDegrees = obj.getDouble("angleDegrees"),
            angleDms = dmsFromJson(obj.getJSONObject("angleDms"))
        )

        fun serializeCoordinateResult(res: CoordinateResult): String = JSONObject().apply {
            put("startStation", res.startStation)
            put("targetStation", res.targetStation)
            put("startEasting", res.startEasting)
            put("startNorthing", res.startNorthing)
            put("wcbDegrees", res.wcbDegrees)
            put("wcbDms", dmsToJson(res.wcbDms))
            put("qb", qbToJson(res.qb))
            put("distance", res.distance)
            put("departure", res.departure)
            put("latitude", res.latitude)
            put("newEasting", res.newEasting)
            put("newNorthing", res.newNorthing)
        }.toString()

        fun deserializeCoordinateResult(json: String): CoordinateResult? = try {
            val obj = JSONObject(json)
            CoordinateResult(
                startStation = obj.getString("startStation"),
                targetStation = obj.getString("targetStation"),
                startEasting = obj.getDouble("startEasting"),
                startNorthing = obj.getDouble("startNorthing"),
                wcbDegrees = obj.getDouble("wcbDegrees"),
                wcbDms = dmsFromJson(obj.getJSONObject("wcbDms")),
                qb = qbFromJson(obj.getJSONObject("qb")),
                distance = obj.getDouble("distance"),
                departure = obj.getDouble("departure"),
                latitude = obj.getDouble("latitude"),
                newEasting = obj.getDouble("newEasting"),
                newNorthing = obj.getDouble("newNorthing")
            )
        } catch (_: Exception) {
            null
        }

        fun serializeBearingResult(rec: BearingResultRecord): String = JSONObject().apply {
            put("modeName", rec.modeName)
            put("label", rec.label)
            put("inputDisplay", rec.inputDisplay)
            put("primaryLabel", rec.primaryLabel)
            put("primaryValue", rec.primaryValue)
            put("decimalDegrees", rec.decimalDegrees)
            put("normalizedWcbDegrees", rec.normalizedWcbDegrees)
            put("normalizedWcbDms", dmsToJson(rec.normalizedWcbDms))
            put("qb", qbToJson(rec.qb))
            rec.inputAngleFormat?.let { put("inputAngleFormat", it.name) }
            rec.rawInputDecimal?.let { put("rawInputDecimal", it) }
            rec.inputDms?.let { put("inputDms", dmsToJson(it)) }
            rec.inputQuadrant?.let { put("inputQuadrant", it.name) }
        }.toString()

        fun deserializeBearingResult(json: String): BearingResultRecord? = try {
            val obj = JSONObject(json)
            val parsedFormat = if (obj.has("inputAngleFormat")) {
                runCatching { AngleFormat.valueOf(obj.getString("inputAngleFormat")) }.getOrNull()
            } else null
            val parsedRaw = if (obj.has("rawInputDecimal")) obj.getDouble("rawInputDecimal") else null
            val parsedDms = if (obj.has("inputDms")) dmsFromJson(obj.getJSONObject("inputDms")) else null
            val parsedQuad = if (obj.has("inputQuadrant")) {
                runCatching { Quadrant.valueOf(obj.getString("inputQuadrant")) }.getOrNull()
            } else null
            BearingResultRecord(
                modeName = obj.getString("modeName"),
                label = obj.getString("label"),
                inputDisplay = obj.getString("inputDisplay"),
                primaryLabel = obj.getString("primaryLabel"),
                primaryValue = obj.getString("primaryValue"),
                decimalDegrees = obj.getDouble("decimalDegrees"),
                normalizedWcbDegrees = obj.getDouble("normalizedWcbDegrees"),
                normalizedWcbDms = dmsFromJson(obj.getJSONObject("normalizedWcbDms")),
                qb = qbFromJson(obj.getJSONObject("qb")),
                inputAngleFormat = parsedFormat,
                rawInputDecimal = parsedRaw,
                inputDms = parsedDms,
                inputQuadrant = parsedQuad
            )
        } catch (_: Exception) {
            null
        }

        fun serializeDistanceResult(res: DistanceResult): String = JSONObject().apply {
            put("pointAName", res.pointAName)
            put("pointBName", res.pointBName)
            put("eastingA", res.eastingA)
            put("northingA", res.northingA)
            put("eastingB", res.eastingB)
            put("northingB", res.northingB)
            put("deltaE", res.deltaE)
            put("deltaN", res.deltaN)
            put("distance", res.distance)
            put("wcbDegrees", res.wcbDegrees)
            put("wcbDms", dmsToJson(res.wcbDms))
            put("qb", qbToJson(res.qb))
        }.toString()

        fun deserializeDistanceResult(json: String): DistanceResult? = try {
            val obj = JSONObject(json)
            DistanceResult(
                pointAName = obj.getString("pointAName"),
                pointBName = obj.getString("pointBName"),
                eastingA = obj.getDouble("eastingA"),
                northingA = obj.getDouble("northingA"),
                eastingB = obj.getDouble("eastingB"),
                northingB = obj.getDouble("northingB"),
                deltaE = obj.getDouble("deltaE"),
                deltaN = obj.getDouble("deltaN"),
                distance = obj.getDouble("distance"),
                wcbDegrees = obj.getDouble("wcbDegrees"),
                wcbDms = dmsFromJson(obj.getJSONObject("wcbDms")),
                qb = qbFromJson(obj.getJSONObject("qb"))
            )
        } catch (_: Exception) {
            null
        }

        fun toReportSourceComputation(record: SavedProjectRecord): ReportSourceComputation? {
            val payload = record.payloadJson ?: return null
            return when (record.type) {
                "COORDINATE" -> deserializeCoordinateResult(payload)?.let {
                    ReportSourceComputation.Coordinate(record.id, record.projectId, record.title, record.timestampMillis, it)
                }
                "BEARING" -> deserializeBearingResult(payload)?.let {
                    ReportSourceComputation.Bearing(record.id, record.projectId, record.title, record.timestampMillis, it)
                }
                "DISTANCE" -> deserializeDistanceResult(payload)?.let {
                    ReportSourceComputation.Distance(record.id, record.projectId, record.title, record.timestampMillis, it)
                }
                "TRAVERSE" -> deserializeTraverseInput(payload)?.let { input ->
                    try {
                        val res = SurveyMath.calculateSequentialTraverse(input)
                        ReportSourceComputation.Traverse(record.id, record.projectId, record.title, record.timestampMillis, input, res)
                    } catch (_: Exception) { null }
                }
                "TRAVERSE_ADJUSTMENT" -> deserializeTraverseAdjustmentInput(payload)?.let { input ->
                    try {
                        val res = SurveyMath.calculateTraverseAdjustment(input)
                        ReportSourceComputation.TraverseAdjustment(record.id, record.projectId, record.title, record.timestampMillis, input, res)
                    } catch (_: Exception) { null }
                }
                "TRANSFORMATION" -> deserializeTransformationInput(payload)?.let { input ->
                    try {
                        val res = CoordinateTransformationMath.calculate(input)
                        ReportSourceComputation.Transformation(record.id, record.projectId, record.title, record.timestampMillis, input, res)
                    } catch (_: Exception) { null }
                }
                "AREA" -> deserializePolygonAreaInput(payload)?.let { input ->
                    try {
                        val res = AreaComputationMath.calculatePolygonArea(input)
                        ReportSourceComputation.Area(record.id, record.projectId, record.title, record.timestampMillis, input, res)
                    } catch (_: Exception) { null }
                }
                "HORIZONTAL_CURVE" -> deserializeHorizontalCurvePayload(payload)?.let { parsed ->
                    ReportSourceComputation.HorizontalCurve(
                        id = record.id,
                        projectId = record.projectId,
                        title = record.title,
                        createdAtMillis = record.timestampMillis,
                        input = parsed.input,
                        result = parsed.result
                    )
                }
                "LEVELLING" -> deserializeLevellingPayload(payload)?.let { parsed ->
                    ReportSourceComputation.Levelling(
                        id = record.id,
                        projectId = record.projectId,
                        title = record.title,
                        createdAtMillis = record.timestampMillis,
                        input = parsed.input,
                        result = parsed.result,
                        adjustmentTolerance = parsed.adjustmentTolerance
                    )
                }
                "SETTING_OUT" -> deserializeSettingOutPayload(payload)?.let { parsed ->
                    ReportSourceComputation.SettingOut(
                        id = record.id,
                        projectId = record.projectId,
                        title = record.title,
                        createdAtMillis = record.timestampMillis,
                        updatedAtMillis = record.updatedAtMillis,
                        uiMode = parsed.uiMode,
                        stationElevation = parsed.stationElevation,
                        notes = parsed.notes,
                        coordinateInput = parsed.coordinateInput,
                        polarInput = parsed.polarInput,
                        result = parsed.result
                    )
                }
                else -> null
            }
        }

        fun formatRecordSummary(
            record: SavedProjectRecord,
            coordPrecision: Int = 4,
            distancePrecision: Int = 4
        ): String {
            val payload = record.payloadJson ?: return record.summary
            return when (record.type) {
                "COORDINATE" -> deserializeCoordinateResult(payload)?.let { res ->
                    "E ${SurveyMath.formatFixedClean(res.newEasting, coordPrecision)}, N ${SurveyMath.formatFixedClean(res.newNorthing, coordPrecision)}"
                } ?: record.summary
                "DISTANCE" -> deserializeDistanceResult(payload)?.let { res ->
                    "D ${SurveyMath.formatFixedClean(res.distance, distancePrecision)} m, WCB ${res.wcbDms.formatted()}"
                } ?: record.summary
                "TRAVERSE" -> deserializeTraverseInput(payload)?.let { input ->
                    try {
                        val res = SurveyMath.calculateSequentialTraverse(input)
                        val finalRow = res.schedule.last()
                        "${res.legs.size} legs · ${res.startStation} -> ${finalRow.station} · D ${SurveyMath.formatFixedClean(res.totalDistanceMetres, distancePrecision)} m"
                    } catch (_: Exception) { record.summary }
                } ?: record.summary
                "TRANSFORMATION" -> deserializeTransformationInput(payload)?.let { input ->
                    try {
                        val res = CoordinateTransformationMath.calculate(input)
                        val rmseText = res.accuracy.rmsePlanar?.let {
                            "RMSE ${SurveyMath.formatFixedClean(it, coordPrecision)} m"
                        } ?: "${res.transformedPoints.size} pts"
                        "${res.methodInfo.shortTitle} · ${res.accuracy.controlPointCount} CP · $rmseText"
                    } catch (_: Exception) { record.summary }
                } ?: record.summary
                "AREA" -> deserializePolygonAreaInput(payload)?.let { input ->
                    try {
                        val res = AreaComputationMath.calculatePolygonArea(input)
                        "${SurveyMath.formatFixedClean(res.absoluteAreaSqMetres, coordPrecision)} m² · ${res.vertexCount} vertices · P ${SurveyMath.formatFixedClean(res.perimeterMetres, distancePrecision)} m"
                    } catch (_: Exception) { record.summary }
                } ?: record.summary
                "HORIZONTAL_CURVE" -> deserializeHorizontalCurvePayload(payload)?.let { parsed ->
                    HorizontalCurvePersistence.formatCurveSummary(parsed.result, distancePrecision)
                } ?: record.summary
                "LEVELLING" -> deserializeLevellingPayload(payload)?.let { parsed ->
                    LevellingPersistence.formatLevellingSummary(parsed.result, coordPrecision, distancePrecision)
                } ?: record.summary
                "SETTING_OUT" -> deserializeSettingOutPayload(payload)?.let { parsed ->
                    SettingOutPersistence.formatSettingOutSummary(
                        parsed.uiMode,
                        parsed.result,
                        coordPrecision,
                        distancePrecision
                    )
                } ?: record.summary
                else -> record.summary
            }
        }

        fun serializeHorizontalCurvePayload(
            input: HorizontalCurveInput,
            result: HorizontalCurveResult? = null
        ): String = HorizontalCurvePersistence.serializePayload(input, result)

        fun deserializeHorizontalCurvePayload(json: String?): HorizontalCurvePersistedPayload? =
            HorizontalCurvePersistence.deserializePayload(json)

        fun serializeLevellingPayload(
            input: LevellingInput,
            result: LevellingResult? = null,
            adjustmentTolerance: Double? = null
        ): String = LevellingPersistence.serializePayload(input, result, adjustmentTolerance)

        fun deserializeLevellingPayload(json: String?): LevellingPersistedPayload? =
            LevellingPersistence.deserializePayload(json)

        fun serializeSettingOutPayload(
            uiMode: SettingOutSavedMode,
            coordinateInput: SettingOutCoordinateInput? = null,
            polarInput: SettingOutPolarInput? = null,
            result: SettingOutResult? = null,
            stationElevation: Double? = null,
            notes: String? = null
        ): String = SettingOutPersistence.serializePayload(
            uiMode = uiMode,
            coordinateInput = coordinateInput,
            polarInput = polarInput,
            result = result,
            stationElevation = stationElevation,
            notes = notes
        )

        fun deserializeSettingOutPayload(json: String?): SettingOutPersistedPayload? =
            SettingOutPersistence.deserializePayload(json)

        fun serializeTraverseInput(input: TraverseInput): String {
            val legsArr = JSONArray()
            input.legs.forEach { leg ->
                legsArr.put(
                    JSONObject().apply {
                        put("fromStation", leg.fromStation)
                        put("toStation", leg.toStation)
                        put("quadrant", leg.quadrant.name)
                        if (leg.bearingDecimal != null) put("bearingDecimal", leg.bearingDecimal)
                        if (leg.bearingDmsDegrees != null) put("bearingDmsDegrees", leg.bearingDmsDegrees)
                        if (leg.bearingDmsMinutes != null) put("bearingDmsMinutes", leg.bearingDmsMinutes)
                        if (leg.bearingDmsSeconds != null) put("bearingDmsSeconds", leg.bearingDmsSeconds)
                        put("distance", leg.distance)
                    }
                )
            }
            return JSONObject().apply {
                put("traverseName", input.traverseName)
                put("startStation", input.startStation)
                put("startEasting", input.startEasting)
                put("startNorthing", input.startNorthing)
                put("bearingSystem", input.bearingSystem.name)
                put("angleFormat", input.angleFormat.name)
                put("distanceUnit", input.distanceUnit.name)
                put("legs", legsArr)
            }.toString()
        }

        fun deserializeTraverseInput(json: String): TraverseInput? {
            return try {
                val obj = JSONObject(json)
                val legsArr = obj.getJSONArray("legs")
                val legs = buildList {
                    for (i in 0 until legsArr.length()) {
                        val legObj = legsArr.getJSONObject(i)
                        add(
                            TraverseLegInput(
                                fromStation = legObj.getString("fromStation"),
                                toStation = legObj.getString("toStation"),
                                quadrant = Quadrant.valueOf(legObj.optString("quadrant", Quadrant.NE.name)),
                                bearingDecimal = if (legObj.has("bearingDecimal")) legObj.getDouble("bearingDecimal") else null,
                                bearingDmsDegrees = if (legObj.has("bearingDmsDegrees")) legObj.getInt("bearingDmsDegrees") else null,
                                bearingDmsMinutes = if (legObj.has("bearingDmsMinutes")) legObj.getInt("bearingDmsMinutes") else null,
                                bearingDmsSeconds = if (legObj.has("bearingDmsSeconds")) legObj.getDouble("bearingDmsSeconds") else null,
                                distance = legObj.getDouble("distance")
                            )
                        )
                    }
                }
                TraverseInput(
                    traverseName = obj.getString("traverseName"),
                    startStation = obj.getString("startStation"),
                    startEasting = obj.getDouble("startEasting"),
                    startNorthing = obj.getDouble("startNorthing"),
                    bearingSystem = BearingSystem.valueOf(obj.getString("bearingSystem")),
                    angleFormat = AngleFormat.valueOf(obj.getString("angleFormat")),
                    distanceUnit = DistanceUnit.valueOf(obj.optString("distanceUnit", DistanceUnit.METRES.name)),
                    legs = legs
                )
            } catch (_: Exception) {
                null
            }
        }

        fun serializeTraverseAdjustmentInput(input: TraverseAdjustmentInput): String {
            val legsArr = JSONArray()
            input.legs.forEach { leg ->
                legsArr.put(
                    JSONObject().apply {
                        put("fromStation", leg.fromStation)
                        put("toStation", leg.toStation)
                        put("quadrant", leg.quadrant.name)
                        if (leg.bearingDecimal != null) put("bearingDecimal", leg.bearingDecimal)
                        if (leg.bearingDmsDegrees != null) put("bearingDmsDegrees", leg.bearingDmsDegrees)
                        if (leg.bearingDmsMinutes != null) put("bearingDmsMinutes", leg.bearingDmsMinutes)
                        if (leg.bearingDmsSeconds != null) put("bearingDmsSeconds", leg.bearingDmsSeconds)
                        put("distance", leg.distance)
                    }
                )
            }
            val anglesArr = JSONArray()
            input.observedAngles.forEach { ang ->
                anglesArr.put(
                    JSONObject().apply {
                        put("station", ang.station)
                        if (ang.angleDecimal != null) put("angleDecimal", ang.angleDecimal)
                        if (ang.angleDmsDegrees != null) put("angleDmsDegrees", ang.angleDmsDegrees)
                        if (ang.angleDmsMinutes != null) put("angleDmsMinutes", ang.angleDmsMinutes)
                        if (ang.angleDmsSeconds != null) put("angleDmsSeconds", ang.angleDmsSeconds)
                        if (ang.weight != null) put("weight", ang.weight)
                    }
                )
            }
            return JSONObject().apply {
                put("projectName", input.projectName)
                put("traverseType", input.traverseType.name)
                put("startStation", input.startStation)
                put("startEasting", input.startEasting)
                put("startNorthing", input.startNorthing)
                if (input.endControlStation != null) put("endControlStation", input.endControlStation)
                if (input.endControlEasting != null) put("endControlEasting", input.endControlEasting)
                if (input.endControlNorthing != null) put("endControlNorthing", input.endControlNorthing)
                put("bearingSystem", input.bearingSystem.name)
                put("angleFormat", input.angleFormat.name)
                put("distanceUnit", input.distanceUnit.name)
                put("adjustmentMethod", input.adjustmentMethod.name)
                put("legs", legsArr)
                put("hasAngularObservations", input.hasAngularObservations)
                put("angularConvention", input.angularConvention.name)
                if (input.openingControlBearingWcb != null) put("openingControlBearingWcb", input.openingControlBearingWcb)
                if (input.closingControlBearingWcb != null) put("closingControlBearingWcb", input.closingControlBearingWcb)
                put("observedAngles", anglesArr)
            }.toString()
        }

        fun deserializeTraverseAdjustmentInput(json: String): TraverseAdjustmentInput? {
            return try {
                val obj = JSONObject(json)
                val legsArr = obj.getJSONArray("legs")
                val legs = buildList {
                    for (i in 0 until legsArr.length()) {
                        val legObj = legsArr.getJSONObject(i)
                        add(
                            TraverseAdjustmentLegInput(
                                fromStation = legObj.getString("fromStation"),
                                toStation = legObj.getString("toStation"),
                                quadrant = Quadrant.valueOf(legObj.optString("quadrant", Quadrant.NE.name)),
                                bearingDecimal = if (legObj.has("bearingDecimal")) legObj.getDouble("bearingDecimal") else null,
                                bearingDmsDegrees = if (legObj.has("bearingDmsDegrees")) legObj.getInt("bearingDmsDegrees") else null,
                                bearingDmsMinutes = if (legObj.has("bearingDmsMinutes")) legObj.getInt("bearingDmsMinutes") else null,
                                bearingDmsSeconds = if (legObj.has("bearingDmsSeconds")) legObj.getDouble("bearingDmsSeconds") else null,
                                distance = legObj.getDouble("distance")
                            )
                        )
                    }
                }
                val anglesArr = obj.optJSONArray("observedAngles") ?: JSONArray()
                val angles = buildList {
                    for (i in 0 until anglesArr.length()) {
                        val aObj = anglesArr.getJSONObject(i)
                        add(
                            ObservedAngleInput(
                                station = aObj.optString("station", ""),
                                angleDecimal = if (aObj.has("angleDecimal")) aObj.getDouble("angleDecimal") else null,
                                angleDmsDegrees = if (aObj.has("angleDmsDegrees")) aObj.getInt("angleDmsDegrees") else null,
                                angleDmsMinutes = if (aObj.has("angleDmsMinutes")) aObj.getInt("angleDmsMinutes") else null,
                                angleDmsSeconds = if (aObj.has("angleDmsSeconds")) aObj.getDouble("angleDmsSeconds") else null,
                                weight = if (aObj.has("weight")) aObj.getDouble("weight") else null
                            )
                        )
                    }
                }
                TraverseAdjustmentInput(
                    projectName = obj.getString("projectName"),
                    traverseType = TraverseType.valueOf(obj.getString("traverseType")),
                    startStation = obj.getString("startStation"),
                    startEasting = obj.getDouble("startEasting"),
                    startNorthing = obj.getDouble("startNorthing"),
                    endControlStation = if (obj.has("endControlStation")) obj.getString("endControlStation") else null,
                    endControlEasting = if (obj.has("endControlEasting")) obj.getDouble("endControlEasting") else null,
                    endControlNorthing = if (obj.has("endControlNorthing")) obj.getDouble("endControlNorthing") else null,
                    bearingSystem = BearingSystem.valueOf(obj.getString("bearingSystem")),
                    angleFormat = AngleFormat.valueOf(obj.getString("angleFormat")),
                    distanceUnit = DistanceUnit.valueOf(obj.optString("distanceUnit", DistanceUnit.METRES.name)),
                    adjustmentMethod = AdjustmentMethod.valueOf(obj.optString("adjustmentMethod", AdjustmentMethod.BOWDITCH.name)),
                    legs = legs,
                    hasAngularObservations = obj.optBoolean("hasAngularObservations", false),
                    angularConvention = AngularConvention.valueOf(obj.optString("angularConvention", AngularConvention.CLOCKWISE_INTERIOR.name)),
                    openingControlBearingWcb = if (obj.has("openingControlBearingWcb")) obj.getDouble("openingControlBearingWcb") else null,
                    closingControlBearingWcb = if (obj.has("closingControlBearingWcb")) obj.getDouble("closingControlBearingWcb") else null,
                    observedAngles = angles
                )
            } catch (_: Exception) {
                null
            }
        }

        fun serializeTransformationInput(input: TransformationInput): String {
            val ctrlArr = JSONArray()
            input.controlPoints.forEach { cp ->
                ctrlArr.put(
                    JSONObject().apply {
                        put("pointId", cp.pointId)
                        put("sourceEasting", cp.sourceEasting)
                        put("sourceNorthing", cp.sourceNorthing)
                        put("targetEasting", cp.targetEasting)
                        put("targetNorthing", cp.targetNorthing)
                        if (cp.weight != null) put("weight", cp.weight)
                    }
                )
            }
            val addArr = JSONArray()
            input.additionalPoints.forEach { pt ->
                addArr.put(
                    JSONObject().apply {
                        put("pointId", pt.pointId)
                        put("sourceEasting", pt.sourceEasting)
                        put("sourceNorthing", pt.sourceNorthing)
                    }
                )
            }
            val dpObj = input.directParameters?.let { dp ->
                JSONObject().apply {
                    dp.translationE?.let { put("translationE", it) }
                    dp.translationN?.let { put("translationN", it) }
                    dp.rotationAngleDegrees?.let { put("rotationAngleDegrees", it) }
                    dp.scaleFactor?.let { put("scaleFactor", it) }
                    dp.pivotEasting?.let { put("pivotEasting", it) }
                    dp.pivotNorthing?.let { put("pivotNorthing", it) }
                    dp.affineA0?.let { put("affineA0", it) }
                    dp.affineA1?.let { put("affineA1", it) }
                    dp.affineA2?.let { put("affineA2", it) }
                    dp.affineB0?.let { put("affineB0", it) }
                    dp.affineB1?.let { put("affineB1", it) }
                    dp.affineB2?.let { put("affineB2", it) }
                }
            }
            return JSONObject().apply {
                put("transformationName", input.transformationName)
                put("method", input.method.name)
                put("estimationMode", input.estimationMode.name)
                put("pivotEasting", input.pivotEasting)
                put("pivotNorthing", input.pivotNorthing)
                if (dpObj != null) put("directParameters", dpObj)
                put("controlPoints", ctrlArr)
                put("additionalPoints", addArr)
            }.toString()
        }

        fun deserializeTransformationInput(json: String): TransformationInput? {
            return try {
                val obj = JSONObject(json)
                val ctrlArr = obj.optJSONArray("controlPoints") ?: JSONArray()
                val controls = buildList {
                    for (i in 0 until ctrlArr.length()) {
                        val cp = ctrlArr.getJSONObject(i)
                        add(
                            TransformControlPointInput(
                                pointId = cp.getString("pointId"),
                                sourceEasting = cp.getDouble("sourceEasting"),
                                sourceNorthing = cp.getDouble("sourceNorthing"),
                                targetEasting = cp.getDouble("targetEasting"),
                                targetNorthing = cp.getDouble("targetNorthing"),
                                weight = if (cp.has("weight")) cp.getDouble("weight") else null
                            )
                        )
                    }
                }
                val addArr = obj.optJSONArray("additionalPoints") ?: JSONArray()
                val additional = buildList {
                    for (i in 0 until addArr.length()) {
                        val pt = addArr.getJSONObject(i)
                        add(
                            TransformAdditionalPointInput(
                                pointId = pt.getString("pointId"),
                                sourceEasting = pt.getDouble("sourceEasting"),
                                sourceNorthing = pt.getDouble("sourceNorthing")
                            )
                        )
                    }
                }
                val dpObj = obj.optJSONObject("directParameters")
                val direct = dpObj?.let { dp ->
                    DirectTransformationParameters(
                        translationE = if (dp.has("translationE")) dp.getDouble("translationE") else null,
                        translationN = if (dp.has("translationN")) dp.getDouble("translationN") else null,
                        rotationAngleDegrees = if (dp.has("rotationAngleDegrees")) dp.getDouble("rotationAngleDegrees") else null,
                        scaleFactor = if (dp.has("scaleFactor")) dp.getDouble("scaleFactor") else null,
                        pivotEasting = if (dp.has("pivotEasting")) dp.getDouble("pivotEasting") else null,
                        pivotNorthing = if (dp.has("pivotNorthing")) dp.getDouble("pivotNorthing") else null,
                        affineA0 = if (dp.has("affineA0")) dp.getDouble("affineA0") else null,
                        affineA1 = if (dp.has("affineA1")) dp.getDouble("affineA1") else null,
                        affineA2 = if (dp.has("affineA2")) dp.getDouble("affineA2") else null,
                        affineB0 = if (dp.has("affineB0")) dp.getDouble("affineB0") else null,
                        affineB1 = if (dp.has("affineB1")) dp.getDouble("affineB1") else null,
                        affineB2 = if (dp.has("affineB2")) dp.getDouble("affineB2") else null
                    )
                }
                TransformationInput(
                    transformationName = obj.getString("transformationName"),
                    method = TransformationMethod.valueOf(obj.getString("method")),
                    estimationMode = ParameterEstimationMode.valueOf(
                        obj.optString("estimationMode", ParameterEstimationMode.ESTIMATE_FROM_CONTROL.name)
                    ),
                    pivotEasting = obj.optDouble("pivotEasting", 0.0),
                    pivotNorthing = obj.optDouble("pivotNorthing", 0.0),
                    directParameters = direct,
                    controlPoints = controls,
                    additionalPoints = additional
                )
            } catch (_: Exception) {
                null
            }
        }

        fun serializePolygonAreaInput(input: PolygonAreaInput): String {
            val vertsArr = JSONArray()
            input.vertices.forEach { v ->
                vertsArr.put(
                    JSONObject().apply {
                        put("pointId", v.pointId)
                        put("easting", v.easting)
                        put("northing", v.northing)
                    }
                )
            }
            return JSONObject().apply {
                put("parcelName", input.parcelName)
                put("displayUnit", input.displayUnit.name)
                put("vertices", vertsArr)
            }.toString()
        }

        fun deserializePolygonAreaInput(json: String): PolygonAreaInput? {
            return try {
                val obj = JSONObject(json)
                val vertsArr = obj.getJSONArray("vertices")
                val vertices = buildList {
                    for (i in 0 until vertsArr.length()) {
                        val vObj = vertsArr.getJSONObject(i)
                        add(
                            AreaVertexInput(
                                pointId = vObj.getString("pointId"),
                                easting = vObj.getDouble("easting"),
                                northing = vObj.getDouble("northing")
                            )
                        )
                    }
                }
                PolygonAreaInput(
                    parcelName = obj.getString("parcelName"),
                    displayUnit = AreaConvertUnit.valueOf(obj.optString("displayUnit", AreaConvertUnit.SQ_METRES.name)),
                    vertices = vertices
                )
            } catch (_: Exception) {
                null
            }
        }
    }
}
