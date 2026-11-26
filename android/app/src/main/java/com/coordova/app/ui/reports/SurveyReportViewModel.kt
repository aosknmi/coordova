package com.coordova.app.ui.reports

import android.app.Application
import android.content.Intent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyReportRepository
import com.coordova.app.domain.surveying.ReportMetadata
import com.coordova.app.domain.surveying.ReportType
import com.coordova.app.domain.surveying.SavedSurveyReport
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.domain.surveying.SurveyValidationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class ReportSubView {
    DASHBOARD,
    BUILDER,
    PREVIEW
}

data class ReportUiState(
    val subView: ReportSubView = ReportSubView.DASHBOARD,
    val savedReports: List<SavedSurveyReport> = emptyList(),
    val activeReportId: String? = null,
    val selectedReportType: ReportType = ReportType.TRAVERSE_ADJUSTMENT,
    val selectedSourceIds: List<String> = emptyList(),
    val metadata: ReportMetadata = ReportMetadata(),
    val editingMetadataReportId: String? = null,
    val renameTargetReportId: String? = null,
    val renameDraft: String = "",
    val deleteConfirmReportId: String? = null,
    val isExporting: Boolean = false,
    val errorMessage: String? = null,
    val statusMessage: String? = null
)

class SurveyReportViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = SurveyReportRepository(application.applicationContext)

    var uiState by mutableStateOf(
        ReportUiState(
            savedReports = repository.loadReports(),
            errorMessage = repository.lastStorageError
        )
    )
        private set

    fun reloadSavedReports() {
        val loaded = repository.loadReports()
        uiState = uiState.copy(
            savedReports = loaded,
            errorMessage = repository.lastStorageError ?: uiState.errorMessage
        )
    }

    fun startNewReport(
        reportType: ReportType,
        availableRecords: List<SavedProjectRecord>,
        defaultSurveyorName: String = "",
        defaultOrganization: String = ""
    ) {
        val eligible = availableRecords.filter {
            it.type in reportType.acceptedTypes && !it.payloadJson.isNullOrEmpty()
        }
        val initialSelected = when {
            eligible.isEmpty() -> emptyList()
            reportType == ReportType.COMBINED_SURVEY -> {
                val firstProj = eligible.first().projectId
                eligible.filter { it.projectId == firstProj }.map { it.id }
            }
            else -> listOf(eligible.first().id)
        }
        val firstSelectedRecord = eligible.firstOrNull { it.id in initialSelected }
        val defaultTitle = when {
            firstSelectedRecord != null && reportType != ReportType.COMBINED_SURVEY ->
                "${firstSelectedRecord.title} — ${reportType.title}"
            else -> reportType.title
        }
        val today = SurveyReportGenerator.formatDateIso(System.currentTimeMillis())
        uiState = uiState.copy(
            subView = ReportSubView.BUILDER,
            editingMetadataReportId = null,
            selectedReportType = reportType,
            selectedSourceIds = initialSelected,
            metadata = ReportMetadata(
                reportTitle = defaultTitle,
                surveyorOrStudentName = defaultSurveyorName.trim(),
                institutionOrCompany = defaultOrganization.trim(),
                reportPreparationDate = today,
                units = "Metres (m) · Degrees / DMS"
            ),
            errorMessage = null,
            statusMessage = null
        )
    }

    fun selectReportTypeInBuilder(
        reportType: ReportType,
        availableRecords: List<SavedProjectRecord>
    ) {
        val eligible = availableRecords.filter {
            it.type in reportType.acceptedTypes && !it.payloadJson.isNullOrEmpty()
        }
        val nextIds = when {
            eligible.isEmpty() -> emptyList()
            reportType == ReportType.COMBINED_SURVEY -> {
                val kept = uiState.selectedSourceIds.filter { id -> eligible.any { it.id == id } }
                if (kept.isNotEmpty()) kept else listOf(eligible.first().id)
            }
            else -> {
                val firstKept = uiState.selectedSourceIds.firstOrNull { id -> eligible.any { it.id == id } }
                listOfNotNull(firstKept ?: eligible.firstOrNull()?.id)
            }
        }
        uiState = uiState.copy(
            selectedReportType = reportType,
            selectedSourceIds = nextIds,
            errorMessage = null
        )
    }

    fun toggleSourceRecord(record: SavedProjectRecord) {
        val type = uiState.selectedReportType
        val current = uiState.selectedSourceIds
        val allowMulti = type == ReportType.COMBINED_SURVEY || type == ReportType.BEARING_AND_DISTANCE
        val next = if (!allowMulti) {
            listOf(record.id)
        } else if (record.id in current) {
            current.filterNot { it == record.id }
        } else {
            current + record.id
        }
        uiState = uiState.copy(selectedSourceIds = next, errorMessage = null)
    }

    fun updateMetadata(transform: (ReportMetadata) -> ReportMetadata) {
        uiState = uiState.copy(metadata = transform(uiState.metadata), errorMessage = null)
    }

    fun generateOrUpdateReport(availableRecords: List<SavedProjectRecord>) {
        val editingId = uiState.editingMetadataReportId
        try {
            if (editingId != null) {
                val updated = repository.updateMetadataAndRegenerate(editingId, uiState.metadata)
                uiState = uiState.copy(
                    savedReports = repository.loadReports(),
                    activeReportId = updated.id,
                    editingMetadataReportId = null,
                    subView = ReportSubView.PREVIEW,
                    errorMessage = null,
                    statusMessage = "Updated metadata & regenerated \"${updated.metadata.reportTitle}\"."
                )
            } else {
                val selectedRecords = uiState.selectedSourceIds.mapNotNull { id ->
                    availableRecords.firstOrNull { it.id == id }
                }
                val saved = repository.createAndSaveReport(
                    reportType = uiState.selectedReportType,
                    metadata = uiState.metadata,
                    sourceRecords = selectedRecords
                )
                uiState = uiState.copy(
                    savedReports = repository.loadReports(),
                    activeReportId = saved.id,
                    subView = ReportSubView.PREVIEW,
                    errorMessage = null,
                    statusMessage = "Saved \"${saved.metadata.reportTitle}\"."
                )
            }
        } catch (ex: SurveyValidationException) {
            uiState = uiState.copy(errorMessage = ex.message)
        } catch (ex: Exception) {
            uiState = uiState.copy(errorMessage = ex.message ?: "Failed to generate report.")
        }
    }

    fun openReport(reportId: String) {
        val target = uiState.savedReports.firstOrNull { it.id == reportId } ?: return
        uiState = uiState.copy(
            activeReportId = target.id,
            subView = ReportSubView.PREVIEW,
            errorMessage = null,
            statusMessage = null
        )
    }

    fun backToDashboard() {
        uiState = uiState.copy(
            subView = ReportSubView.DASHBOARD,
            editingMetadataReportId = null,
            errorMessage = null,
            statusMessage = null
        )
    }

    fun beginEditMetadata(report: SavedSurveyReport) {
        uiState = uiState.copy(
            subView = ReportSubView.BUILDER,
            editingMetadataReportId = report.id,
            selectedReportType = report.reportType,
            selectedSourceIds = report.sourceComputationIds,
            metadata = report.metadata,
            errorMessage = null,
            statusMessage = null
        )
    }

    fun requestRename(report: SavedSurveyReport) {
        uiState = uiState.copy(
            renameTargetReportId = report.id,
            renameDraft = report.metadata.reportTitle,
            errorMessage = null
        )
    }

    fun updateRenameDraft(value: String) {
        uiState = uiState.copy(renameDraft = value)
    }

    fun dismissRename() {
        uiState = uiState.copy(renameTargetReportId = null, renameDraft = "")
    }

    fun confirmRename() {
        val id = uiState.renameTargetReportId ?: return
        try {
            val updated = repository.renameReport(id, uiState.renameDraft)
            uiState = uiState.copy(
                savedReports = repository.loadReports(),
                activeReportId = updated.id,
                renameTargetReportId = null,
                renameDraft = "",
                statusMessage = "Renamed report to \"${updated.metadata.reportTitle}\"."
            )
        } catch (ex: Exception) {
            uiState = uiState.copy(errorMessage = ex.message ?: "Could not rename report.")
        }
    }

    fun duplicateReport(reportId: String) {
        try {
            val dup = repository.duplicateReport(reportId)
            uiState = uiState.copy(
                savedReports = repository.loadReports(),
                activeReportId = dup.id,
                subView = ReportSubView.PREVIEW,
                errorMessage = null,
                statusMessage = "Duplicated as \"${dup.metadata.reportTitle}\"."
            )
        } catch (ex: Exception) {
            uiState = uiState.copy(errorMessage = ex.message ?: "Failed to duplicate report.")
        }
    }

    fun requestDelete(reportId: String) {
        uiState = uiState.copy(deleteConfirmReportId = reportId)
    }

    fun dismissDelete() {
        uiState = uiState.copy(deleteConfirmReportId = null)
    }

    fun confirmDelete() {
        val id = uiState.deleteConfirmReportId ?: return
        try {
            val next = repository.deleteReport(id)
            val clearedActive = uiState.activeReportId == id
            uiState = uiState.copy(
                savedReports = next,
                activeReportId = if (clearedActive) null else uiState.activeReportId,
                subView = if (clearedActive) ReportSubView.DASHBOARD else uiState.subView,
                deleteConfirmReportId = null,
                errorMessage = null,
                statusMessage = "Report deleted."
            )
        } catch (ex: Exception) {
            uiState = uiState.copy(
                deleteConfirmReportId = null,
                errorMessage = ex.message ?: "Failed to delete report."
            )
        }
    }

    fun exportAndLaunchPdf(
        report: SavedSurveyReport,
        shareAfter: Boolean,
        onLaunchIntent: (Intent) -> Unit
    ) {
        if (uiState.isExporting) return
        uiState = uiState.copy(isExporting = true, errorMessage = null, statusMessage = null)
        viewModelScope.launch {
            try {
                val file = withContext(Dispatchers.Default) {
                    repository.writePdfReportFile(report.generated)
                }
                val updatedList = withContext(Dispatchers.IO) {
                    repository.recordExportEvent(report.id, "PDF", file.name)
                }
                val intent = if (shareAfter) {
                    repository.buildShareFileIntent(file, "application/pdf", report.metadata.reportTitle)
                } else {
                    repository.buildOpenFileIntent(file, "application/pdf")
                }
                uiState = uiState.copy(
                    isExporting = false,
                    savedReports = updatedList,
                    statusMessage = "Exported PDF: ${file.name}"
                )
                onLaunchIntent(intent)
            } catch (ex: Exception) {
                uiState = uiState.copy(
                    isExporting = false,
                    errorMessage = ex.message ?: "Failed to export PDF."
                )
            }
        }
    }

    fun exportAndShareCsv(
        report: SavedSurveyReport,
        onLaunchIntent: (Intent) -> Unit
    ) {
        if (uiState.isExporting) return
        uiState = uiState.copy(isExporting = true, errorMessage = null, statusMessage = null)
        viewModelScope.launch {
            try {
                val file = withContext(Dispatchers.IO) {
                    repository.writeCsvReportFile(report.generated)
                }
                val updatedList = withContext(Dispatchers.IO) {
                    repository.recordExportEvent(report.id, "CSV", file.name)
                }
                val intent = repository.buildShareFileIntent(file, "text/csv", "${report.metadata.reportTitle} CSV")
                uiState = uiState.copy(
                    isExporting = false,
                    savedReports = updatedList,
                    statusMessage = "Exported CSV: ${file.name}"
                )
                onLaunchIntent(intent)
            } catch (ex: Exception) {
                uiState = uiState.copy(
                    isExporting = false,
                    errorMessage = ex.message ?: "Failed to export CSV."
                )
            }
        }
    }

    fun exportAndShareSettingOutCsv(
        report: SavedSurveyReport,
        projectNamesById: Map<String, String> = emptyMap(),
        onLaunchIntent: (Intent) -> Unit
    ) {
        if (uiState.isExporting) return
        uiState = uiState.copy(isExporting = true, errorMessage = null, statusMessage = null)
        viewModelScope.launch {
            try {
                val file = withContext(Dispatchers.IO) {
                    repository.writeSettingOutCsvFile(report.generated, projectNamesById)
                }
                val updatedList = withContext(Dispatchers.IO) {
                    repository.recordExportEvent(report.id, "CSV", file.name)
                }
                val intent = repository.buildShareFileIntent(file, "text/csv", "${report.metadata.reportTitle} Setting-Out CSV")
                uiState = uiState.copy(
                    isExporting = false,
                    savedReports = updatedList,
                    statusMessage = "Exported Setting-Out CSV: ${file.name}"
                )
                onLaunchIntent(intent)
            } catch (ex: Exception) {
                uiState = uiState.copy(
                    isExporting = false,
                    errorMessage = ex.message ?: "Failed to export Setting-Out CSV."
                )
            }
        }
    }
}
