package com.coordova.app.data.local

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import com.coordova.app.domain.surveying.GeneratedSurveyReport
import com.coordova.app.domain.surveying.ReportExportEvent
import com.coordova.app.domain.surveying.ReportMetadata
import com.coordova.app.domain.surveying.ReportSourceComputation
import com.coordova.app.domain.surveying.ReportType
import com.coordova.app.domain.surveying.SavedSurveyReport
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.domain.surveying.SurveyReportPdfGenerator
import com.coordova.app.domain.surveying.SurveyValidationException
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class SurveyReportRepository(private val context: Context) {
    private val prefs = context.getSharedPreferences("coordova_survey_reports", Context.MODE_PRIVATE)
    private val keyReports = "saved_reports_json"

    @Volatile
    var lastStorageError: String? = null
        private set

    fun loadReports(): List<SavedSurveyReport> {
        val raw = prefs.getString(keyReports, null) ?: run {
            lastStorageError = null
            return emptyList()
        }
        val parsed = deserializeReportsChecked(raw)
        return if (parsed != null) {
            lastStorageError = null
            parsed
        } else {
            lastStorageError = "Saved survey reports store appears corrupted; existing storage was preserved."
            emptyList()
        }
    }

    private fun loadReportsForMutation(): MutableList<SavedSurveyReport> {
        val raw = prefs.getString(keyReports, null) ?: return mutableListOf()
        val parsed = deserializeReportsChecked(raw)
            ?: throw SurveyValidationException("Saved survey report storage is corrupted and was preserved from overwrite.")
        return parsed.toMutableList()
    }

    fun createAndSaveReport(
        reportType: ReportType,
        metadata: ReportMetadata,
        sourceRecords: List<SavedProjectRecord>
    ): SavedSurveyReport {
        val computations = sourceRecords.mapNotNull { LocalProjectRepository.toReportSourceComputation(it) }
        if (computations.size != sourceRecords.size) {
            throw SurveyValidationException("One or more selected source records do not contain full computation data.")
        }
        val now = System.currentTimeMillis()
        val generated = SurveyReportGenerator.generateSurveyReport(
            reportType = reportType,
            metadata = metadata,
            computations = computations,
            generationMillis = now
        )
        // Store immutable snapshots of original source records
        val snapshots = sourceRecords.map { rec ->
            JSONObject().apply {
                put("id", rec.id)
                put("type", rec.type)
                put("title", rec.title)
                put("summary", rec.summary)
                put("timestampMillis", rec.timestampMillis)
                put("updatedAtMillis", rec.updatedAtMillis)
                put("projectId", rec.projectId)
                put("payloadJson", rec.payloadJson ?: "")
            }.toString()
        }
        val saved = SavedSurveyReport(
            id = "rep-$now-${(100..999).random()}",
            projectId = generated.projectId,
            reportType = reportType,
            sourceComputationIds = sourceRecords.map { it.id },
            sourcePayloadJsonList = sourceRecords.mapIndexed { idx, rec -> rec.type to snapshots[idx] },
            metadata = generated.metadata,
            generated = generated,
            createdAtMillis = now,
            updatedAtMillis = now,
            exportHistory = emptyList()
        )
        val current = loadReportsForMutation()
        current.add(0, saved)
        persistReports(current)
        return saved
    }

    fun updateMetadataAndRegenerate(reportId: String, newMetadata: ReportMetadata): SavedSurveyReport {
        val current = loadReportsForMutation()
        val idx = current.indexOfFirst { it.id == reportId }
        if (idx < 0) throw SurveyValidationException("Saved report not found.")
        val existing = current[idx]
        val snapshots = reconstructSources(existing.sourcePayloadJsonList)
        val now = System.currentTimeMillis()
        val generated = SurveyReportGenerator.generateSurveyReport(
            reportType = existing.reportType,
            metadata = newMetadata,
            computations = snapshots,
            generationMillis = now
        )
        val updated = existing.copy(
            metadata = generated.metadata,
            generated = generated,
            updatedAtMillis = now
        )
        current[idx] = updated
        persistReports(current)
        return updated
    }

    fun renameReport(reportId: String, newTitle: String): SavedSurveyReport {
        val trimmed = newTitle.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("Report title cannot be empty.")
        val current = loadReportsForMutation()
        val target = current.firstOrNull { it.id == reportId }
            ?: throw SurveyValidationException("Saved report not found.")
        return updateMetadataAndRegenerate(reportId, target.metadata.copy(reportTitle = trimmed))
    }

    fun duplicateReport(reportId: String): SavedSurveyReport {
        val current = loadReportsForMutation()
        val target = current.firstOrNull { it.id == reportId }
            ?: throw SurveyValidationException("Saved report not found.")
        val now = System.currentTimeMillis()
        val dupMeta = target.metadata.copy(reportTitle = "${target.metadata.reportTitle} (Copy)")
        val snapshots = reconstructSources(target.sourcePayloadJsonList)
        val generated = SurveyReportGenerator.generateSurveyReport(
            reportType = target.reportType,
            metadata = dupMeta,
            computations = snapshots,
            generationMillis = now
        )
        val dup = SavedSurveyReport(
            id = "rep-$now-${(100..999).random()}",
            projectId = target.projectId,
            reportType = target.reportType,
            sourceComputationIds = target.sourceComputationIds,
            sourcePayloadJsonList = target.sourcePayloadJsonList,
            metadata = generated.metadata,
            generated = generated,
            createdAtMillis = now,
            updatedAtMillis = now,
            duplicatedFromId = target.id,
            exportHistory = emptyList()
        )
        current.add(0, dup)
        persistReports(current)
        return dup
    }

    fun deleteReport(reportId: String): List<SavedSurveyReport> {
        val next = loadReportsForMutation().filterNot { it.id == reportId }
        persistReports(next)
        return next
    }

    fun recordExportEvent(reportId: String, format: String, filename: String): List<SavedSurveyReport> {
        val now = System.currentTimeMillis()
        val next = loadReportsForMutation().map { rep ->
            if (rep.id != reportId) rep
            else rep.copy(
                exportHistory = (listOf(ReportExportEvent("exp-$now", format, filename, now)) + rep.exportHistory).take(25)
            )
        }
        persistReports(next)
        return next
    }

    fun writePdfReportFile(report: GeneratedSurveyReport): File {
        val slug = report.reportTitle.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifEmpty { "coordova-report" }
        val dir = File(context.filesDir, "coordova_reports")
        val target = File(dir, "$slug.pdf")
        return SurveyReportPdfGenerator.generateToFile(report, target)
    }

    fun writeCsvReportFile(report: GeneratedSurveyReport): File {
        val slug = report.reportTitle.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifEmpty { "coordova-report" }
        val dir = File(context.filesDir, "coordova_reports")
        dir.mkdirs()
        val target = File(dir, "$slug-complete.csv")
        FileOutputStream(target).use {
            it.write(SurveyReportGenerator.exportCompleteReportToCsv(report).toByteArray(Charsets.UTF_8))
        }
        return target
    }

    fun writeSettingOutCsvFile(
        report: GeneratedSurveyReport,
        projectNamesById: Map<String, String> = emptyMap()
    ): File {
        val slug = report.reportTitle.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifEmpty { "setting-out-report" }
        val dir = File(context.filesDir, "coordova_reports")
        dir.mkdirs()
        val target = File(dir, "$slug-setting-out.csv")
        FileOutputStream(target).use {
            it.write(SurveyReportGenerator.exportSettingOutCsv(report, projectNamesById).toByteArray(Charsets.UTF_8))
        }
        return target
    }

    fun writeDirectSettingOutCsvFile(
        source: ReportSourceComputation.SettingOut,
        projectNamesById: Map<String, String> = emptyMap()
    ): File {
        val slug = source.title.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifEmpty { "setting-out" }
        val dir = File(context.filesDir, "coordova_reports")
        dir.mkdirs()
        val target = File(dir, "$slug-setting-out.csv")
        FileOutputStream(target).use {
            it.write(SurveyReportGenerator.exportSettingOutCsv(listOf(source), projectNamesById).toByteArray(Charsets.UTF_8))
        }
        return target
    }

    fun buildOpenFileIntent(file: File, mimeType: String): Intent {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        return Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun buildShareFileIntent(file: File, mimeType: String, title: String): Intent {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        return Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, title)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    private fun reconstructSources(snapshots: List<Pair<String, String>>): List<ReportSourceComputation> {
        return snapshots.mapNotNull { (_, jsonStr) ->
            try {
                val obj = JSONObject(jsonStr)
                val ts = obj.getLong("timestampMillis")
                val rec = SavedProjectRecord(
                    id = obj.getString("id"),
                    type = obj.getString("type"),
                    title = obj.getString("title"),
                    summary = obj.getString("summary"),
                    timestampMillis = ts,
                    updatedAtMillis = obj.optLong("updatedAtMillis", ts),
                    payloadJson = obj.optString("payloadJson", "").takeIf { it.isNotEmpty() },
                    projectId = obj.optString("projectId", "default-field-survey")
                )
                LocalProjectRepository.toReportSourceComputation(rec)
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun persistReports(reports: List<SavedSurveyReport>) {
        val committed = prefs.edit().putString(keyReports, serializeReports(reports)).commit()
        if (!committed) {
            throw SurveyValidationException("Unable to persist survey reports to local device storage.")
        }
        lastStorageError = null
    }

    companion object {
        fun serializeReports(reports: List<SavedSurveyReport>): String {
            val arr = JSONArray()
            reports.forEach { rep ->
                val srcIds = JSONArray().apply { rep.sourceComputationIds.forEach { put(it) } }
                val snaps = JSONArray().apply {
                    rep.sourcePayloadJsonList.forEach { (type, jsonStr) ->
                        put(JSONObject().apply {
                            put("type", type)
                            put("recordJson", jsonStr)
                        })
                    }
                }
                val exps = JSONArray().apply {
                    rep.exportHistory.forEach { ev ->
                        put(JSONObject().apply {
                            put("id", ev.id)
                            put("format", ev.format)
                            put("filename", ev.filename)
                            put("exportedAtMillis", ev.exportedAtMillis)
                        })
                    }
                }
                val metaObj = JSONObject().apply {
                    put("reportTitle", rep.metadata.reportTitle)
                    put("projectTitle", rep.metadata.projectTitle)
                    put("clientOrOrganization", rep.metadata.clientOrOrganization)
                    put("surveyLocation", rep.metadata.surveyLocation)
                    put("stateAndCountry", rep.metadata.stateAndCountry)
                    put("surveyorOrStudentName", rep.metadata.surveyorOrStudentName)
                    put("institutionOrCompany", rep.metadata.institutionOrCompany)
                    put("projectReferenceNumber", rep.metadata.projectReferenceNumber)
                    put("surveyDate", rep.metadata.surveyDate)
                    put("reportPreparationDate", rep.metadata.reportPreparationDate)
                    put("coordinateReferenceSystem", rep.metadata.coordinateReferenceSystem)
                    put("units", rep.metadata.units)
                    put("remarks", rep.metadata.remarks)
                }
                arr.put(JSONObject().apply {
                    put("id", rep.id)
                    put("projectId", rep.projectId)
                    put("reportType", rep.reportType.name)
                    put("sourceComputationIds", srcIds)
                    put("snapshots", snaps)
                    put("metadata", metaObj)
                    put("createdAtMillis", rep.createdAtMillis)
                    put("updatedAtMillis", rep.updatedAtMillis)
                    if (rep.duplicatedFromId != null) put("duplicatedFromId", rep.duplicatedFromId)
                    put("exportHistory", exps)
                })
            }
            return arr.toString()
        }

        fun deserializeReportsChecked(raw: String): List<SavedSurveyReport>? {
            if (raw.isBlank()) return emptyList()
            return try {
                val arr = JSONArray(raw)
                buildList {
                    for (i in 0 until arr.length()) {
                        val obj = arr.getJSONObject(i)
                        val reportType = ReportType.valueOf(obj.getString("reportType"))
                        val metaObj = obj.getJSONObject("metadata")
                        val metadata = ReportMetadata(
                            reportTitle = metaObj.optString("reportTitle", ""),
                            projectTitle = metaObj.optString("projectTitle", ""),
                            clientOrOrganization = metaObj.optString("clientOrOrganization", ""),
                            surveyLocation = metaObj.optString("surveyLocation", ""),
                            stateAndCountry = metaObj.optString("stateAndCountry", ""),
                            surveyorOrStudentName = metaObj.optString("surveyorOrStudentName", ""),
                            institutionOrCompany = metaObj.optString("institutionOrCompany", ""),
                            projectReferenceNumber = metaObj.optString("projectReferenceNumber", ""),
                            surveyDate = metaObj.optString("surveyDate", ""),
                            reportPreparationDate = metaObj.optString("reportPreparationDate", ""),
                            coordinateReferenceSystem = metaObj.optString("coordinateReferenceSystem", ""),
                            units = metaObj.optString("units", "Metres (m) · Degrees / DMS"),
                            remarks = metaObj.optString("remarks", "")
                        )
                        val srcIdsArr = obj.getJSONArray("sourceComputationIds")
                        val srcIds = buildList {
                            for (j in 0 until srcIdsArr.length()) add(srcIdsArr.getString(j))
                        }
                        val snapsArr = obj.getJSONArray("snapshots")
                        val snapPairs = buildList {
                            for (j in 0 until snapsArr.length()) {
                                val sObj = snapsArr.getJSONObject(j)
                                add(sObj.getString("type") to sObj.getString("recordJson"))
                            }
                        }
                        val sources = snapPairs.mapNotNull { (_, recJson) ->
                            val rObj = JSONObject(recJson)
                            val ts = rObj.getLong("timestampMillis")
                            LocalProjectRepository.toReportSourceComputation(
                                SavedProjectRecord(
                                    id = rObj.getString("id"),
                                    type = rObj.getString("type"),
                                    title = rObj.getString("title"),
                                    summary = rObj.getString("summary"),
                                    timestampMillis = ts,
                                    updatedAtMillis = rObj.optLong("updatedAtMillis", ts),
                                    payloadJson = rObj.optString("payloadJson", "").takeIf { it.isNotEmpty() },
                                    projectId = rObj.optString("projectId", "default-field-survey")
                                )
                            )
                        }
                        if (sources.isNotEmpty()) {
                            val updatedAt = obj.getLong("updatedAtMillis")
                            val generated = SurveyReportGenerator.generateSurveyReport(
                                reportType = reportType,
                                metadata = metadata,
                                computations = sources,
                                generationMillis = updatedAt
                            )
                            val expArr = obj.optJSONArray("exportHistory") ?: JSONArray()
                            val exports = buildList {
                                for (j in 0 until expArr.length()) {
                                    val eObj = expArr.getJSONObject(j)
                                    add(
                                        ReportExportEvent(
                                            id = eObj.getString("id"),
                                            format = eObj.getString("format"),
                                            filename = eObj.getString("filename"),
                                            exportedAtMillis = eObj.getLong("exportedAtMillis")
                                        )
                                    )
                                }
                            }
                            add(
                                SavedSurveyReport(
                                    id = obj.getString("id"),
                                    projectId = obj.optString("projectId", generated.projectId),
                                    reportType = reportType,
                                    sourceComputationIds = srcIds,
                                    sourcePayloadJsonList = snapPairs,
                                    metadata = generated.metadata,
                                    generated = generated,
                                    createdAtMillis = obj.getLong("createdAtMillis"),
                                    updatedAtMillis = updatedAt,
                                    duplicatedFromId = obj.optString("duplicatedFromId", "").takeIf { it.isNotEmpty() },
                                    exportHistory = exports
                                )
                            )
                        }
                    }
                }
            } catch (_: Exception) {
                null
            }
        }

        fun deserializeReports(raw: String): List<SavedSurveyReport> =
            deserializeReportsChecked(raw) ?: emptyList()
    }
}
