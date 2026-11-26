package com.coordova.app.ui.settingout

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Calculate
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ClearAll
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Navigation
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyProjectRecord
import com.coordova.app.data.local.SurveyReportRepository
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.ReportMetadata
import com.coordova.app.domain.surveying.ReportSourceComputation
import com.coordova.app.domain.surveying.ReportTable
import com.coordova.app.domain.surveying.ReportType
import com.coordova.app.domain.surveying.SavedSurveyReport
import com.coordova.app.domain.surveying.SettingOutFormatOptions
import com.coordova.app.domain.surveying.SettingOutMath
import com.coordova.app.domain.surveying.SettingOutOrientationMode
import com.coordova.app.domain.surveying.SettingOutTurnDirection
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.reports.ReportDiagramCanvas
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class PendingSettingOutReportAction {
    PREVIEW,
    OPEN_PDF,
    SHARE_PDF,
    EXPORT_CSV
}

private sealed class PendingSettingOutDiscardAction {
    data class LoadRecord(val record: SavedProjectRecord) : PendingSettingOutDiscardAction()
    data class DuplicateStaged(val record: SavedProjectRecord) : PendingSettingOutDiscardAction()
    data object Clear : PendingSettingOutDiscardAction()
    data object LoadSample : PendingSettingOutDiscardAction()
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingOutScreen(
    viewModel: SettingOutViewModel = viewModel(),
    coordPrecision: Int = 4,
    distPrecision: Int = 4,
    projects: List<SurveyProjectRecord> = emptyList(),
    activeProjectId: String = "default-field-survey",
    savedRecords: List<SavedProjectRecord> = emptyList(),
    defaultSurveyorName: String = "",
    defaultOrganization: String = "",
    onSaveSettingOut: ((projectId: String, payload: SettingOutValidatedSavePayload) -> SavedProjectRecord?)? = null,
    onUpdateSettingOut: ((recordId: String, projectId: String, payload: SettingOutValidatedSavePayload) -> SavedProjectRecord?)? = null,
    onDuplicateSettingOut: ((recordId: String) -> SavedProjectRecord?)? = null,
    onDeleteRecord: ((recordId: String) -> Unit)? = null,
    onSaveGeneratedReport: ((ReportType, ReportMetadata, SavedProjectRecord) -> SavedSurveyReport?)? = null,
    onOpenReport: ((String) -> Unit)? = null,
    onBack: (() -> Unit)? = null
) {
    val state = viewModel.uiState
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val reportRepo = remember(context) { SurveyReportRepository(context) }
    val projectNamesById = remember(projects) { projects.associate { it.id to it.name } }
    val result = state.result
    val formatted = remember(result, coordPrecision, distPrecision) {
        result?.let {
            SettingOutMath.formatSettingOutResult(
                result = it,
                options = SettingOutFormatOptions(
                    coordinatePrecision = coordPrecision,
                    distancePrecision = distPrecision,
                    bearingDecimalPrecision = 4,
                    dmsSecondsPrecision = 2,
                    qbDecimalPrecision = 4
                )
            )
        }
    }

    var saveName by remember(state.activeRecordId) {
        mutableStateOf(
            if (state.activeRecordId != null) {
                state.activeRecordTitle
            } else if (state.activeRecordTitle.isNotBlank()) {
                state.activeRecordTitle
            } else {
                "Primary Foundation Stakeout"
            }
        )
    }
    var saveProjectId by remember(state.activeRecordId, activeProjectId) {
        mutableStateOf(
            if (state.activeRecordId != null && state.activeRecordProjectId.isNotBlank()) {
                state.activeRecordProjectId
            } else {
                activeProjectId
            }
        )
    }
    var projectMenuExpanded by remember { mutableStateOf(false) }
    var scopeCurrentProjectOnly by remember { mutableStateOf(true) }
    var saveError by remember { mutableStateOf<String?>(null) }
    var saveNotice by remember { mutableStateOf<String?>(null) }
    var showConfirmUpdateDialog by remember { mutableStateOf(false) }
    var deleteTarget by remember { mutableStateOf<SavedProjectRecord?>(null) }
    var pendingDiscard by remember { mutableStateOf<PendingSettingOutDiscardAction?>(null) }
    var activeReportDialogRecord by remember { mutableStateOf<SavedProjectRecord?>(null) }
    var pendingDirtyReportAction by remember { mutableStateOf<PendingSettingOutReportAction?>(null) }
    var reportFeedbackError by remember { mutableStateOf<String?>(null) }
    var reportFeedbackSuccess by remember { mutableStateOf<String?>(null) }
    var isReportExporting by remember { mutableStateOf(false) }

    LaunchedEffect(state.activeRecordId, state.activeRecordTitle, state.activeRecordProjectId) {
        if (state.activeRecordId != null) {
            saveName = state.activeRecordTitle
            if (state.activeRecordProjectId.isNotBlank()) {
                saveProjectId = state.activeRecordProjectId
            }
        }
    }

    fun resolveProjectId(): String {
        if (projects.isEmpty()) return saveProjectId.ifBlank { activeProjectId }
        if (projects.any { it.id == saveProjectId }) return saveProjectId
        if (projects.any { it.id == activeProjectId }) return activeProjectId
        return projects.first().id
    }

    fun resolveProjectName(pid: String): String =
        projects.firstOrNull { it.id == pid }?.name ?: "Default Field Survey"

    fun launchIntentSafe(intent: Intent, chooserTitle: String) {
        try {
            val resolved = intent.resolveActivity(context.packageManager)
            if (resolved != null && intent.action != Intent.ACTION_SEND) {
                context.startActivity(intent)
            } else {
                context.startActivity(Intent.createChooser(intent, chooserTitle))
            }
        } catch (_: Exception) {
            reportFeedbackError = "No external app is installed on this device to handle \"$chooserTitle\"."
        }
    }

    fun defaultMetadataForRecord(rec: SavedProjectRecord): ReportMetadata = ReportMetadata(
        reportTitle = "${rec.title} — Setting-Out Report",
        projectTitle = resolveProjectName(rec.projectId),
        surveyorOrStudentName = defaultSurveyorName.trim(),
        institutionOrCompany = defaultOrganization.trim(),
        reportPreparationDate = SurveyReportGenerator.formatDateIso(System.currentTimeMillis()),
        units = "Metres (m) · Degrees / DMS"
    )

    fun exportRecordPdf(rec: SavedProjectRecord, shareAfter: Boolean) {
        if (isReportExporting) return
        val source = LocalProjectRepository.toReportSourceComputation(rec) as? ReportSourceComputation.SettingOut
        if (source == null) {
            reportFeedbackError = "Selected Setting-Out record does not contain valid source payload."
            return
        }
        isReportExporting = true
        reportFeedbackError = null
        reportFeedbackSuccess = null
        coroutineScope.launch {
            try {
                val generated = withContext(Dispatchers.Default) {
                    SurveyReportGenerator.generateSurveyReport(
                        reportType = ReportType.SETTING_OUT,
                        metadata = defaultMetadataForRecord(rec),
                        computations = listOf(source)
                    )
                }
                val file = withContext(Dispatchers.Default) {
                    reportRepo.writePdfReportFile(generated)
                }
                val intent = if (shareAfter) {
                    reportRepo.buildShareFileIntent(file, "application/pdf", generated.reportTitle)
                } else {
                    reportRepo.buildOpenFileIntent(file, "application/pdf")
                }
                isReportExporting = false
                reportFeedbackSuccess = "${if (shareAfter) "Prepared shareable PDF" else "Exported PDF"}: ${file.name}"
                launchIntentSafe(intent, if (shareAfter) "Share Setting-Out PDF" else "Open Setting-Out PDF")
            } catch (ex: Exception) {
                isReportExporting = false
                reportFeedbackError = ex.message ?: "Failed to export Setting-Out PDF."
            }
        }
    }

    fun exportRecordCsv(rec: SavedProjectRecord) {
        if (isReportExporting) return
        val source = LocalProjectRepository.toReportSourceComputation(rec) as? ReportSourceComputation.SettingOut
        if (source == null) {
            reportFeedbackError = "Selected Setting-Out record does not contain valid source payload."
            return
        }
        isReportExporting = true
        reportFeedbackError = null
        reportFeedbackSuccess = null
        coroutineScope.launch {
            try {
                val file = withContext(Dispatchers.IO) {
                    reportRepo.writeDirectSettingOutCsvFile(source, projectNamesById)
                }
                val intent = reportRepo.buildShareFileIntent(file, "text/csv", "${rec.title} Setting-Out CSV")
                isReportExporting = false
                reportFeedbackSuccess = "Exported Setting-Out CSV: ${file.name}"
                launchIntentSafe(intent, "Share Setting-Out CSV")
            } catch (ex: Exception) {
                isReportExporting = false
                reportFeedbackError = ex.message ?: "Failed to export Setting-Out CSV."
            }
        }
    }

    fun executeReportActionForRecord(action: PendingSettingOutReportAction, rec: SavedProjectRecord) {
        when (action) {
            PendingSettingOutReportAction.PREVIEW -> activeReportDialogRecord = rec
            PendingSettingOutReportAction.OPEN_PDF -> exportRecordPdf(rec, shareAfter = false)
            PendingSettingOutReportAction.SHARE_PDF -> exportRecordPdf(rec, shareAfter = true)
            PendingSettingOutReportAction.EXPORT_CSV -> exportRecordCsv(rec)
        }
    }

    fun requestWorkspaceReportAction(action: PendingSettingOutReportAction) {
        reportFeedbackError = null
        reportFeedbackSuccess = null
        if (state.activeRecordId == null || state.hasUnsavedChanges) {
            pendingDirtyReportAction = action
            return
        }
        val snapshot = viewModel.buildReportSnapshotRecord(saveName, resolveProjectId(), coordPrecision, distPrecision)
        if (snapshot == null) {
            reportFeedbackError = viewModel.uiState.errorMessage ?: "Complete valid Setting-Out inputs before reporting."
            return
        }
        executeReportActionForRecord(action, snapshot)
    }

    fun performLoadRecord(record: SavedProjectRecord) {
        val loaded = viewModel.loadSavedRecord(record)
        if (loaded) {
            saveName = record.title
            saveProjectId = record.projectId
            saveError = null
            saveNotice = "Loaded \"${record.title}\" and recalculated via Phase 1 engine."
        } else {
            saveError = "Saved Setting-Out record appears corrupted or invalid."
        }
    }

    fun performDuplicateAction(record: SavedProjectRecord) {
        if (onDuplicateSettingOut != null) {
            val dup = onDuplicateSettingOut.invoke(record.id)
            if (dup != null) {
                viewModel.loadSavedRecord(dup)
                saveName = dup.title
                saveProjectId = dup.projectId
                saveError = null
                saveNotice = "Duplicated as \"${dup.title}\" (original preserved)."
            } else {
                saveError = "Failed to duplicate saved Setting-Out computation."
            }
        } else {
            val copyTitle = viewModel.prepareDuplicateDraft(record)
            if (copyTitle != null) {
                saveName = copyTitle
                saveProjectId = record.projectId
                saveError = null
                saveNotice = "Staged editable duplicate \"$copyTitle\". Save when ready."
            }
        }
    }

    fun executeActionWithUnsavedCheck(action: PendingSettingOutDiscardAction) {
        if (state.hasUnsavedChanges) {
            pendingDiscard = action
            return
        }
        when (action) {
            is PendingSettingOutDiscardAction.LoadRecord -> performLoadRecord(action.record)
            is PendingSettingOutDiscardAction.DuplicateStaged -> performDuplicateAction(action.record)
            PendingSettingOutDiscardAction.Clear -> {
                viewModel.clearInputs()
                saveName = ""
                saveNotice = null
                saveError = null
            }
            PendingSettingOutDiscardAction.LoadSample -> {
                viewModel.clearActiveRecordBinding()
                viewModel.loadSample()
                saveNotice = null
                saveError = null
            }
        }
    }

    val orientationOptions = remember(state.uiMode) {
        if (state.uiMode == SettingOutUiMode.ORIENTATION) {
            listOf(
                SettingOutOrientationMode.BACKSIGHT_POINT to "Backsight Point",
                SettingOutOrientationMode.KNOWN_BEARING to "Known Bearing"
            )
        } else {
            listOf(
                SettingOutOrientationMode.NONE to "None",
                SettingOutOrientationMode.KNOWN_BEARING to "Known Bearing",
                SettingOutOrientationMode.BACKSIGHT_POINT to "Backsight Point"
            )
        }
    }

    val filteredRecords = remember(
        savedRecords,
        state.searchQuery,
        state.modeFilter,
        state.sortOption,
        scopeCurrentProjectOnly,
        saveProjectId,
        activeProjectId,
        projects
    ) {
        val scopePid = if (scopeCurrentProjectOnly) resolveProjectId() else null
        viewModel.filterAndSortRecords(savedRecords, scopePid)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 13,
            categoryLabel = "Advanced Surveying",
            title = "Setting-Out Computation",
            description = "Compute horizontal stakeout bearings, horizontal distances, target coordinates, and instrument turn angles from an occupied station and optional backsight.",
            onBack = onBack
        )

        // Loaded Saved Record Status Banner
        if (state.activeRecordId != null) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (state.hasUnsavedChanges) Color(0xFFFFFBEB) else Color(0xFFE9F8F5),
                border = BorderStroke(
                    1.dp,
                    if (state.hasUnsavedChanges) Color(0xFFFDE68A) else Color(0xFF99E2D4)
                ),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = if (state.hasUnsavedChanges) {
                                "Unsaved Edits · ${state.activeRecordTitle}"
                            } else {
                                "Loaded · ${state.activeRecordTitle}"
                            },
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                        Text(
                            text = "Project: ${resolveProjectName(state.activeRecordProjectId.ifBlank { resolveProjectId() })}",
                            style = MaterialTheme.typography.labelSmall,
                            color = CoordovaMuted
                        )
                    }
                    OutlinedButton(
                        onClick = {
                            val titleBase = state.activeRecordTitle.ifBlank { saveName.ifBlank { "Setting-Out" } }
                            viewModel.clearActiveRecordBinding()
                            saveName = if (titleBase.startsWith("Copy of ")) titleBase else "Copy of $titleBase"
                            saveNotice = "Detached as editable unlinked copy."
                        }
                    ) {
                        Text("Copy Draft")
                    }
                }
            }
        }

        // Computation Mode Selector Card
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "Computation Mode",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    SettingOutUiMode.entries.forEach { mode ->
                        FilterChip(
                            selected = state.uiMode == mode,
                            onClick = { viewModel.selectUiMode(mode) },
                            label = { Text(mode.label) }
                        )
                    }
                }
                Text(
                    text = state.uiMode.helper,
                    style = MaterialTheme.typography.bodySmall,
                    color = CoordovaMuted
                )
            }
        }

        // Inputs Card
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "1. Occupied Station Setup",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = state.stationId,
                        onValueChange = { viewModel.updateStation(stationId = it) },
                        label = { Text("Station ID") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = state.stationElevation,
                        onValueChange = { viewModel.updateStation(elevation = it) },
                        label = { Text("Elev (Opt, m)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = state.stationEasting,
                        onValueChange = { viewModel.updateStation(easting = it) },
                        label = { Text("Station E *") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = state.stationNorthing,
                        onValueChange = { viewModel.updateStation(northing = it) },
                        label = { Text("Station N *") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                }

                if (state.stationElevation.isNotBlank()) {
                    Text(
                        text = "Elevation recorded for reference only; horizontal setting-out is strictly planar (2D).",
                        style = MaterialTheme.typography.labelSmall,
                        color = CoordovaMuted
                    )
                }

                HorizontalDivider(color = Color(0xFFE2E8F0))

                // Target Coordinates or Polar Vector
                if (state.uiMode == SettingOutUiMode.COORDINATE ||
                    state.uiMode == SettingOutUiMode.ORIENTATION
                ) {
                    Text(
                        text = "2. Target Design Point",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = CoordovaNavy
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = state.targetPointId,
                            onValueChange = { viewModel.updateTarget(pointId = it) },
                            label = { Text("Target ID") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.targetDescription,
                            onValueChange = { viewModel.updateTarget(description = it) },
                            label = { Text("Desc (Opt)") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = state.targetEasting,
                            onValueChange = { viewModel.updateTarget(easting = it) },
                            label = { Text("Target E *") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.targetNorthing,
                            onValueChange = { viewModel.updateTarget(northing = it) },
                            label = { Text("Target N *") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                    }
                } else {
                    Text(
                        text = "2. Polar Stakeout Vector",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = CoordovaNavy
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = state.polarTargetId,
                            onValueChange = { viewModel.updatePolar(targetId = it) },
                            label = { Text("Target ID") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.polarDistance,
                            onValueChange = { viewModel.updatePolar(distance = it) },
                            label = { Text("Distance (m) *") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        AngleFormat.entries.forEach { fmt ->
                            FilterChip(
                                selected = state.polarAngleFormat == fmt,
                                onClick = { viewModel.selectPolarAngleFormat(fmt) },
                                label = { Text(if (fmt == AngleFormat.DECIMAL) "Decimal (°)" else "DMS (° ′ ″)") }
                            )
                        }
                    }
                    if (state.polarAngleFormat == AngleFormat.DECIMAL) {
                        OutlinedTextField(
                            value = state.polarBearingDecimal,
                            onValueChange = { viewModel.updatePolar(bearingDecimal = it) },
                            label = { Text("Stakeout WCB Bearing (°) *") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = state.polarDmsDeg,
                                onValueChange = { viewModel.updatePolar(dmsDeg = it) },
                                label = { Text("Deg (°)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.polarDmsMin,
                                onValueChange = { viewModel.updatePolar(dmsMin = it) },
                                label = { Text("Min (′)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.polarDmsSec,
                                onValueChange = { viewModel.updatePolar(dmsSec = it) },
                                label = { Text("Sec (″)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                HorizontalDivider(color = Color(0xFFE2E8F0))

                // Reference Orientation / Backsight
                Text(
                    text = if (state.uiMode == SettingOutUiMode.ORIENTATION) {
                        "3. Reference Orientation / Backsight *"
                    } else {
                        "3. Reference Orientation (Optional)"
                    },
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    orientationOptions.forEach { (optMode, label) ->
                        FilterChip(
                            selected = state.orientationMode == optMode,
                            onClick = { viewModel.selectOrientationMode(optMode) },
                            label = { Text(label) }
                        )
                    }
                }

                when (state.orientationMode) {
                    SettingOutOrientationMode.NONE -> {
                        Text(
                            text = "Zero degrees (0°) is never assumed when no orientation is supplied.",
                            style = MaterialTheme.typography.labelSmall,
                            color = CoordovaMuted
                        )
                    }
                    SettingOutOrientationMode.KNOWN_BEARING -> {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            AngleFormat.entries.forEach { fmt ->
                                FilterChip(
                                    selected = state.orientationAngleFormat == fmt,
                                    onClick = { viewModel.selectOrientationAngleFormat(fmt) },
                                    label = { Text(if (fmt == AngleFormat.DECIMAL) "Decimal (°)" else "DMS (° ′ ″)") }
                                )
                            }
                        }
                        if (state.orientationAngleFormat == AngleFormat.DECIMAL) {
                            OutlinedTextField(
                                value = state.orientationBearingDecimal,
                                onValueChange = { viewModel.updateOrientationBearing(bearingDecimal = it) },
                                label = { Text("Reference WCB Bearing (°) *") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.fillMaxWidth()
                            )
                        } else {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = state.orientationDmsDeg,
                                    onValueChange = { viewModel.updateOrientationBearing(dmsDeg = it) },
                                    label = { Text("Deg (°)") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.orientationDmsMin,
                                    onValueChange = { viewModel.updateOrientationBearing(dmsMin = it) },
                                    label = { Text("Min (′)") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.orientationDmsSec,
                                    onValueChange = { viewModel.updateOrientationBearing(dmsSec = it) },
                                    label = { Text("Sec (″)") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                    SettingOutOrientationMode.BACKSIGHT_POINT -> {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = state.backsightPointId,
                                onValueChange = { viewModel.updateBacksight(pointId = it) },
                                label = { Text("Backsight ID") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.backsightDescription,
                                onValueChange = { viewModel.updateBacksight(description = it) },
                                label = { Text("BS Desc (Opt)") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = state.backsightEasting,
                                onValueChange = { viewModel.updateBacksight(easting = it) },
                                label = { Text("Backsight E *") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.backsightNorthing,
                                onValueChange = { viewModel.updateBacksight(northing = it) },
                                label = { Text("Backsight N *") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                // Error Banner
                state.errorMessage?.let { err ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFFFF1F2),
                        border = BorderStroke(1.dp, Color(0xFFFECDD3)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.ErrorOutline,
                                contentDescription = null,
                                tint = CoordovaError,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = err,
                                style = MaterialTheme.typography.bodySmall,
                                color = CoordovaError
                            )
                        }
                    }
                }

                // Actions Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = { viewModel.calculate() },
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                        modifier = Modifier.weight(1.2f)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Calculate,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Calculate")
                    }
                    OutlinedButton(
                        onClick = { executeActionWithUnsavedCheck(PendingSettingOutDiscardAction.Clear) },
                        modifier = Modifier.weight(0.9f)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ClearAll,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Clear")
                    }
                    OutlinedButton(
                        onClick = { executeActionWithUnsavedCheck(PendingSettingOutDiscardAction.LoadSample) },
                        modifier = Modifier.weight(0.9f)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.RestartAlt,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Sample")
                    }
                }
            }
        }

        // Warnings Card
        if (result != null && result.warnings.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFBEB)),
                border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.WarningAmber,
                            contentDescription = null,
                            tint = Color(0xFFB45309),
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "Engineering Warnings & Edge Conditions",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF92400E)
                        )
                    }
                    result.warnings.forEach { warn ->
                        Text(
                            text = "• ${warn.message}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFF78350F)
                        )
                    }
                }
            }
        }

        // Schematic Diagram
        SettingOutDiagram(
            result = result,
            distancePrecision = distPrecision,
            coordinatePrecision = coordPrecision
        )

        // Results & Field Stakeout Guidance Cards
        if (result != null && formatted != null) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "${result.station.pointId} → ${result.target.pointId} Results",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy
                            )
                            Text(
                                text = result.direction.quadrantLabel,
                                style = MaterialTheme.typography.labelSmall,
                                color = CoordovaTealDark
                            )
                        }
                    }

                    // Primary Metrics
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MetricTile(
                            label = "Horizontal Distance",
                            value = formatted.horizontalDistance,
                            sub = "ΔE ${formatted.deltaE} · ΔN ${formatted.deltaN}",
                            modifier = Modifier.weight(1f)
                        )
                        MetricTile(
                            label = "Target Bearing (WCB)",
                            value = formatted.targetBearingDms ?: "Undefined",
                            sub = formatted.targetBearingDecimal?.let { "$it · QB ${formatted.targetQbDms}" }
                                ?: "Coincident points",
                            modifier = Modifier.weight(1f)
                        )
                    }

                    val turnHeadline = result.turn?.let { turn ->
                        when (turn.shortestTurnDirection) {
                            SettingOutTurnDirection.ZERO -> "0.0000° (Aligned)"
                            SettingOutTurnDirection.STRAIGHT_BACK -> "180° Reverse (${formatted.shortestTurnDms})"
                            SettingOutTurnDirection.CLOCKWISE -> "Right (CW) ${formatted.shortestTurnDms}"
                            SettingOutTurnDirection.COUNTERCLOCKWISE -> "Left (CCW) ${formatted.shortestTurnDms}"
                        }
                    } ?: if (result.isOrientationSupplied && result.isCoincidentZeroDistance) {
                        "Undefined (Zero Dist)"
                    } else {
                        "Not Supplied"
                    }
                    val turnSub = result.turn?.let {
                        "CW ${formatted.clockwiseTurnDms} · CCW ${formatted.counterclockwiseTurnDms}"
                    } ?: if (result.isOrientationSupplied) {
                        "Bearing undefined at D = 0"
                    } else {
                        "0° is never assumed"
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MetricTile(
                            label = "Horizontal Turn",
                            value = turnHeadline,
                            sub = turnSub,
                            modifier = Modifier.weight(1f)
                        )
                        MetricTile(
                            label = "Target Coords (${result.target.pointId})",
                            value = formatted.targetCoords,
                            sub = "Stn: ${formatted.stationCoords}",
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // Orientation Secondary Details
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Explore,
                                    contentDescription = null,
                                    tint = CoordovaTealDark,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = "Orientation & Offset Details",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = CoordovaNavy
                                )
                            }
                            if (result.isOrientationSupplied && formatted.orientationBearingDms != null) {
                                Text(
                                    text = "Reference Bearing: ${formatted.orientationBearingDms} (${formatted.orientationBearingDecimal})",
                                    style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                    color = CoordovaCharcoal
                                )
                                if (result.backsightPoint != null && result.backsightDistance != null) {
                                    Text(
                                        text = "Backsight ${result.backsightPoint.pointId} · Dist ${SurveyMath.formatFixedClean(result.backsightDistance, distPrecision)} m",
                                        style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                        color = CoordovaMuted
                                    )
                                }
                                if (result.turn?.alongOrientationMetres != null &&
                                    result.turn.perpendicularOffsetMetres != null
                                ) {
                                    Text(
                                        text = "Along ${SurveyMath.formatFixedClean(result.turn.alongOrientationMetres, distPrecision)} m · Offset ${SurveyMath.formatFixedClean(result.turn.perpendicularOffsetMetres, distPrecision)} m",
                                        style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                        color = CoordovaMuted
                                    )
                                }
                            } else {
                                Text(
                                    text = "No reference orientation supplied.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CoordovaMuted
                                )
                            }
                        }
                    }
                }
            }

            // Field Stakeout Guidance Card
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Navigation,
                            contentDescription = null,
                            tint = CoordovaTealDark,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "Field Stakeout Guidance",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                    }

                    Text(
                        text = result.guidance.directionSummary,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = CoordovaNavy
                    )
                    Text(
                        text = result.guidance.distanceInstruction,
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaCharcoal
                    )
                    Text(
                        text = "${result.guidance.northSouthInstruction}; ${result.guidance.eastWestInstruction}",
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaCharcoal
                    )
                    result.guidance.turnInstruction?.let { turnText ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFE9F8F5),
                            border = BorderStroke(1.dp, Color(0xFF99E2D4)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = turnText,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = CoordovaNavy
                                )
                                result.guidance.inOutInstruction?.let { offsetText ->
                                    Text(
                                        text = offsetText,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = CoordovaTealDark
                                    )
                                }
                            }
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = "Field Verification: ${result.guidance.disclaimer}",
                            style = MaterialTheme.typography.labelSmall,
                            color = CoordovaMuted,
                            modifier = Modifier.padding(10.dp)
                        )
                    }
                }
            }

            // =================================================================
            // REPORTS, PDF & CSV EXPORT CARD (MODULE 13 PHASE 4)
            // =================================================================
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Setting-Out Reports, PDF & CSV",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy
                            )
                            Text(
                                text = "Generate authoritative reports, schematic PDFs & full-precision 41-column CSV.",
                                style = MaterialTheme.typography.bodySmall,
                                color = CoordovaMuted
                            )
                        }
                        if (isReportExporting) {
                            CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
                        }
                    }

                    reportFeedbackError?.let { err ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFFEF2F2),
                            border = BorderStroke(1.dp, Color(0xFFFECACA)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = err,
                                style = MaterialTheme.typography.bodySmall,
                                color = CoordovaError,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    reportFeedbackSuccess?.let { msg ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFECFDF5),
                            border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = msg,
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFF065F46),
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { requestWorkspaceReportAction(PendingSettingOutReportAction.PREVIEW) },
                            enabled = !isReportExporting,
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Outlined.Description, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Preview Report", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        OutlinedButton(
                            onClick = { requestWorkspaceReportAction(PendingSettingOutReportAction.OPEN_PDF) },
                            enabled = !isReportExporting,
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Outlined.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Export PDF", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { requestWorkspaceReportAction(PendingSettingOutReportAction.SHARE_PDF) },
                            enabled = !isReportExporting,
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Outlined.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Share PDF", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        OutlinedButton(
                            onClick = { requestWorkspaceReportAction(PendingSettingOutReportAction.EXPORT_CSV) },
                            enabled = !isReportExporting,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Export CSV", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }

        // =====================================================================
        // PROJECT PERSISTENCE & COMPUTATION MANAGEMENT CARD
        // =====================================================================
        if (onSaveSettingOut != null || onUpdateSettingOut != null || onDeleteRecord != null) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Project Persistence & Management",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = if (state.activeRecordId != null) {
                                if (state.hasUnsavedChanges) Color(0xFFFFFBEB) else Color(0xFFE9F8F5)
                            } else {
                                Color(0xFFF1F5F9)
                            }
                        ) {
                            Text(
                                text = when {
                                    state.activeRecordId != null && state.hasUnsavedChanges -> "Modified"
                                    state.activeRecordId != null -> "Saved Record"
                                    else -> "Unsaved Draft"
                                },
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = if (state.activeRecordId != null && !state.hasUnsavedChanges) {
                                    CoordovaTealDark
                                } else {
                                    CoordovaNavy
                                },
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                    }

                    OutlinedTextField(
                        value = saveName,
                        onValueChange = {
                            saveName = it
                            saveError = null
                            saveNotice = null
                        },
                        label = { Text("Computation Name *") },
                        placeholder = { Text("e.g. Grid C-04 Column Stakeout") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Box {
                        Surface(
                            onClick = { projectMenuExpanded = true },
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Associated Project",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = CoordovaMuted
                                    )
                                    Text(
                                        text = resolveProjectName(resolveProjectId()),
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        color = CoordovaNavy,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Icon(
                                    imageVector = Icons.Outlined.ExpandMore,
                                    contentDescription = "Choose Project",
                                    tint = CoordovaNavy
                                )
                            }
                        }

                        DropdownMenu(
                            expanded = projectMenuExpanded,
                            onDismissRequest = { projectMenuExpanded = false }
                        ) {
                            projects.forEach { proj ->
                                DropdownMenuItem(
                                    text = {
                                        Column {
                                            Text(
                                                text = proj.name,
                                                fontWeight = if (proj.id == resolveProjectId()) FontWeight.Bold else FontWeight.Normal,
                                                color = CoordovaNavy
                                            )
                                            Text(
                                                text = proj.location,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = CoordovaMuted
                                            )
                                        }
                                    },
                                    onClick = {
                                        saveProjectId = proj.id
                                        projectMenuExpanded = false
                                        saveNotice = null
                                    }
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = state.notes,
                        onValueChange = {
                            viewModel.updateNotes(it)
                            saveError = null
                            saveNotice = null
                        },
                        label = { Text("Field Notes / Remarks (Optional)") },
                        placeholder = { Text("Peg reference, backsight check, or site instructions") },
                        minLines = 2,
                        maxLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (state.activeRecordId != null) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "Created: ${state.activeRecordCreatedAtMillis?.let { SurveyReportGenerator.formatDateTimeDisplay(it) } ?: "—"}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = CoordovaMuted
                                )
                                Text(
                                    text = "Modified: ${(state.activeRecordUpdatedAtMillis ?: state.activeRecordCreatedAtMillis)?.let { SurveyReportGenerator.formatDateTimeDisplay(it) } ?: "—"}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = CoordovaNavy,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }

                    saveError?.let { err ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFFEF2F2),
                            border = BorderStroke(1.dp, Color(0xFFFECACA)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Outlined.ErrorOutline, contentDescription = null, tint = CoordovaError, modifier = Modifier.size(18.dp))
                                Text(text = err, style = MaterialTheme.typography.bodySmall, color = CoordovaError)
                            }
                        }
                    }

                    saveNotice?.let { note ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFECFDF5),
                            border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = Color(0xFF065F46), modifier = Modifier.size(18.dp))
                                Text(text = note, style = MaterialTheme.typography.bodySmall, color = Color(0xFF065F46))
                            }
                        }
                    }

                    if (state.activeRecordId == null) {
                        Button(
                            onClick = {
                                val payload = viewModel.buildStrictValidatedPayload(saveName)
                                if (payload == null) {
                                    saveError = viewModel.uiState.errorMessage ?: "Please check computation name and required inputs."
                                    saveNotice = null
                                    return@Button
                                }
                                val targetProj = resolveProjectId()
                                val saved = onSaveSettingOut?.invoke(targetProj, payload)
                                if (saved != null) {
                                    viewModel.markSavedRecord(saved)
                                    saveName = saved.title
                                    saveProjectId = saved.projectId
                                    saveError = null
                                    saveNotice = "Saved \"${saved.title}\" to ${resolveProjectName(targetProj)}."
                                } else {
                                    saveError = "Failed to persist computation to offline storage."
                                    saveNotice = null
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp)
                        ) {
                            Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Save Computation", fontWeight = FontWeight.SemiBold)
                        }
                    } else {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (onUpdateSettingOut != null) {
                                Button(
                                    onClick = {
                                        val payload = viewModel.buildStrictValidatedPayload(saveName)
                                        if (payload == null) {
                                            saveError = viewModel.uiState.errorMessage ?: "Invalid inputs for update."
                                            saveNotice = null
                                        } else {
                                            saveError = null
                                            showConfirmUpdateDialog = true
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark)
                                ) {
                                    Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text("Update Saved", fontWeight = FontWeight.SemiBold)
                                }
                            }
                            Button(
                                onClick = {
                                    val payload = viewModel.buildStrictValidatedPayload(saveName)
                                    if (payload == null) {
                                        saveError = viewModel.uiState.errorMessage ?: "Please check name and required inputs."
                                        saveNotice = null
                                        return@Button
                                    }
                                    val targetProj = resolveProjectId()
                                    val saved = onSaveSettingOut?.invoke(targetProj, payload)
                                    if (saved != null) {
                                        viewModel.markSavedRecord(saved)
                                        saveName = saved.title
                                        saveProjectId = saved.projectId
                                        saveError = null
                                        saveNotice = "Saved \"${saved.title}\" as a new computation."
                                    } else {
                                        saveError = "Failed to save new computation copy."
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                            ) {
                                Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Save as New", fontWeight = FontWeight.SemiBold)
                            }
                            OutlinedButton(
                                onClick = {
                                    val activeRec = savedRecords.firstOrNull { it.id == state.activeRecordId }
                                    if (activeRec != null) {
                                        executeActionWithUnsavedCheck(
                                            PendingSettingOutDiscardAction.DuplicateStaged(activeRec)
                                        )
                                    }
                                }
                            ) {
                                Icon(Icons.Outlined.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Duplicate")
                            }
                            if (onDeleteRecord != null) {
                                OutlinedButton(
                                    onClick = {
                                        deleteTarget = savedRecords.firstOrNull { it.id == state.activeRecordId }
                                            ?: SavedProjectRecord(
                                                id = state.activeRecordId ?: "",
                                                type = "SETTING_OUT",
                                                title = state.activeRecordTitle,
                                                summary = "",
                                                timestampMillis = state.activeRecordCreatedAtMillis ?: 0L,
                                                projectId = resolveProjectId()
                                            )
                                    },
                                    border = BorderStroke(1.dp, CoordovaError.copy(alpha = 0.45f))
                                ) {
                                    Icon(Icons.Outlined.Delete, contentDescription = null, tint = CoordovaError, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text("Delete", color = CoordovaError)
                                }
                            }
                        }
                    }
                }
            }
        }

        // =====================================================================
        // SAVED SETTING-OUT COMPUTATIONS MANAGER
        // =====================================================================
        if (onSaveSettingOut != null || savedRecords.any { it.type == "SETTING_OUT" }) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(Icons.Outlined.FolderOpen, contentDescription = null, tint = CoordovaTealDark, modifier = Modifier.size(18.dp))
                        Text(
                            text = "Saved Setting-Out Computations",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                    }

                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = scopeCurrentProjectOnly,
                            onClick = { scopeCurrentProjectOnly = true },
                            label = { Text("Current Project") }
                        )
                        FilterChip(
                            selected = !scopeCurrentProjectOnly,
                            onClick = { scopeCurrentProjectOnly = false },
                            label = { Text("All Projects") }
                        )
                    }

                    OutlinedTextField(
                        value = state.searchQuery,
                        onValueChange = { viewModel.updateSearchQuery(it) },
                        label = { Text("Search Saved Setting-Out") },
                        placeholder = { Text("Search name, station ID, target ID, or notes...") },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, tint = CoordovaMuted) },
                        trailingIcon = {
                            if (state.searchQuery.isNotEmpty()) {
                                IconButton(onClick = { viewModel.updateSearchQuery("") }) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear search")
                                }
                            }
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        SettingOutModeFilter.entries.forEach { mf ->
                            FilterChip(
                                selected = state.modeFilter == mf,
                                onClick = { viewModel.selectModeFilter(mf) },
                                label = { Text(mf.label) }
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        SettingOutSortOption.entries.forEach { sortOpt ->
                            FilterChip(
                                selected = state.sortOption == sortOpt,
                                onClick = { viewModel.selectSortOption(sortOpt) },
                                label = { Text(sortOpt.label) }
                            )
                        }
                    }

                    if (filteredRecords.isEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = "No Saved Setting-Out Computations Found",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = CoordovaNavy
                                )
                                Text(
                                    text = "Save a coordinate, polar, or orientation stakeout calculation above, or adjust your project scope and search filters.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CoordovaMuted
                                )
                            }
                        }
                    } else {
                        filteredRecords.forEach { rec ->
                            val isActive = rec.id == state.activeRecordId
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = if (isActive) Color(0xFFE9F8F5) else Color(0xFFF8FAFC),
                                border = BorderStroke(
                                    1.dp,
                                    if (isActive) CoordovaTealDark else Color(0xFFE2E8F0)
                                ),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = resolveProjectName(rec.projectId),
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.SemiBold,
                                            color = CoordovaTealDark
                                        )
                                        Text(
                                            text = SurveyReportGenerator.formatDateTimeDisplay(rec.updatedAtMillis),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = CoordovaMuted
                                        )
                                    }
                                    Text(
                                        text = rec.title,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy
                                    )
                                    Text(
                                        text = LocalProjectRepository.formatRecordSummary(rec, coordPrecision, distPrecision),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaCharcoal
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        OutlinedButton(
                                            onClick = {
                                                executeActionWithUnsavedCheck(
                                                    PendingSettingOutDiscardAction.LoadRecord(rec)
                                                )
                                            }
                                        ) {
                                            Text(if (isActive) "Reload" else "Open")
                                        }
                                        OutlinedButton(
                                            onClick = { activeReportDialogRecord = rec }
                                        ) {
                                            Text("Report")
                                        }
                                        OutlinedButton(
                                            onClick = { exportRecordPdf(rec, shareAfter = false) },
                                            enabled = !isReportExporting
                                        ) {
                                            Text("PDF")
                                        }
                                        OutlinedButton(
                                            onClick = { exportRecordCsv(rec) },
                                            enabled = !isReportExporting
                                        ) {
                                            Text("CSV")
                                        }
                                        OutlinedButton(
                                            onClick = {
                                                executeActionWithUnsavedCheck(
                                                    PendingSettingOutDiscardAction.DuplicateStaged(rec)
                                                )
                                            }
                                        ) {
                                            Text("Duplicate")
                                        }
                                        if (onDeleteRecord != null) {
                                            IconButton(onClick = { deleteTarget = rec }) {
                                                Icon(
                                                    imageVector = Icons.Outlined.Delete,
                                                    contentDescription = "Delete ${rec.title}",
                                                    tint = CoordovaError
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (showConfirmUpdateDialog && state.activeRecordId != null) {
            AlertDialog(
                onDismissRequest = { showConfirmUpdateDialog = false },
                title = { Text("Overwrite Saved Computation?", fontWeight = FontWeight.Bold, color = CoordovaNavy) },
                text = {
                    Text("Update \"${state.activeRecordTitle}\" in ${resolveProjectName(resolveProjectId())}? This replaces the previously saved inputs while keeping its original creation timestamp.")
                },
                confirmButton = {
                    Button(
                        onClick = {
                            showConfirmUpdateDialog = false
                            val recId = state.activeRecordId ?: return@Button
                            val payload = viewModel.buildStrictValidatedPayload(saveName) ?: return@Button
                            val targetProj = resolveProjectId()
                            val updated = onUpdateSettingOut?.invoke(recId, targetProj, payload)
                            if (updated != null) {
                                viewModel.markSavedRecord(updated)
                                saveName = updated.title
                                saveProjectId = updated.projectId
                                saveError = null
                                saveNotice = "Updated \"${updated.title}\" successfully."
                            } else {
                                saveError = "Failed to update saved computation."
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark)
                    ) {
                        Text("Confirm Update")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showConfirmUpdateDialog = false }) { Text("Cancel") }
                }
            )
        }

        deleteTarget?.let { target ->
            AlertDialog(
                onDismissRequest = { deleteTarget = null },
                title = { Text("Delete Setting-Out Computation?", fontWeight = FontWeight.Bold, color = CoordovaNavy) },
                text = {
                    Text("Permanently remove \"${target.title}\" from offline project storage?")
                },
                confirmButton = {
                    Button(
                        onClick = {
                            val wasActive = state.activeRecordId == target.id
                            onDeleteRecord?.invoke(target.id)
                            deleteTarget = null
                            if (wasActive) {
                                viewModel.clearActiveRecordBinding()
                            }
                            saveError = null
                            saveNotice = "Deleted \"${target.title}\"."
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaError)
                    ) {
                        Text("Delete")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { deleteTarget = null }) { Text("Cancel") }
                }
            )
        }

        pendingDiscard?.let { action ->
            AlertDialog(
                onDismissRequest = { pendingDiscard = null },
                title = { Text("Discard Unsaved Edits?", fontWeight = FontWeight.Bold, color = CoordovaNavy) },
                text = {
                    Text("You have unsaved changes in your current Setting-Out workspace. Continuing will discard those edits.")
                },
                confirmButton = {
                    Button(
                        onClick = {
                            pendingDiscard = null
                            when (action) {
                                is PendingSettingOutDiscardAction.LoadRecord -> performLoadRecord(action.record)
                                is PendingSettingOutDiscardAction.DuplicateStaged -> performDuplicateAction(action.record)
                                PendingSettingOutDiscardAction.Clear -> {
                                    viewModel.clearInputs()
                                    saveName = ""
                                    saveNotice = null
                                    saveError = null
                                }
                                PendingSettingOutDiscardAction.LoadSample -> {
                                    viewModel.clearActiveRecordBinding()
                                    viewModel.loadSample()
                                    saveNotice = null
                                    saveError = null
                                }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                    ) {
                        Text("Discard & Continue")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { pendingDiscard = null }) { Text("Keep Editing") }
                }
            )
        }

        pendingDirtyReportAction?.let { action ->
            val canSaveFirst = onSaveSettingOut != null || (state.activeRecordId != null && onUpdateSettingOut != null)
            AlertDialog(
                onDismissRequest = { pendingDirtyReportAction = null },
                title = {
                    Text(
                        text = if (state.activeRecordId == null) "Unsaved Workspace Draft" else "Unpersisted Workspace Edits",
                        fontWeight = FontWeight.Bold,
                        color = CoordovaNavy
                    )
                },
                text = {
                    Text(
                        text = if (state.activeRecordId == null) {
                            "This Setting-Out calculation has not been saved to a project yet. Save it first for full project traceability, or generate an ad-hoc draft snapshot."
                        } else {
                            "You have unsaved edits compared to the loaded record. Update the saved computation first, or proceed with a temporary snapshot."
                        }
                    )
                },
                confirmButton = {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (canSaveFirst) {
                            Button(
                                onClick = {
                                    pendingDirtyReportAction = null
                                    val payload = viewModel.buildStrictValidatedPayload(saveName)
                                    if (payload == null) {
                                        reportFeedbackError = viewModel.uiState.errorMessage
                                            ?: "Enter a valid computation name and required inputs before saving."
                                        return@Button
                                    }
                                    val targetProj = resolveProjectId()
                                    val saved = if (state.activeRecordId != null && onUpdateSettingOut != null) {
                                        onUpdateSettingOut.invoke(state.activeRecordId!!, targetProj, payload)
                                    } else {
                                        onSaveSettingOut?.invoke(targetProj, payload)
                                    }
                                    if (saved != null) {
                                        viewModel.markSavedRecord(saved)
                                        saveName = saved.title
                                        saveProjectId = saved.projectId
                                        saveError = null
                                        saveNotice = "Saved \"${saved.title}\" before reporting."
                                        executeReportActionForRecord(action, saved)
                                    } else {
                                        reportFeedbackError = "Failed to save computation before reporting."
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark)
                            ) {
                                Text(if (state.activeRecordId != null) "Update & Continue" else "Save First")
                            }
                        }
                        Button(
                            onClick = {
                                pendingDirtyReportAction = null
                                val snapshot = viewModel.buildReportSnapshotRecord(
                                    titleDraft = saveName,
                                    projectId = resolveProjectId(),
                                    coordPrecision = coordPrecision,
                                    distPrecision = distPrecision
                                )
                                if (snapshot != null) {
                                    executeReportActionForRecord(action, snapshot)
                                } else {
                                    reportFeedbackError = viewModel.uiState.errorMessage
                                        ?: "Invalid inputs for draft report generation."
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                        ) {
                            Text("Continue with Draft")
                        }
                    }
                },
                dismissButton = {
                    TextButton(onClick = { pendingDirtyReportAction = null }) { Text("Cancel") }
                }
            )
        }

        activeReportDialogRecord?.let { targetRec ->
            SettingOutReportPreviewDialog(
                sourceRecord = targetRec,
                projectName = resolveProjectName(targetRec.projectId),
                projectNamesById = projectNamesById,
                defaultSurveyorName = defaultSurveyorName,
                defaultOrganization = defaultOrganization,
                reportRepo = reportRepo,
                onLaunchIntent = { intent, title -> launchIntentSafe(intent, title) },
                onSaveGeneratedReport = onSaveGeneratedReport,
                onOpenReport = onOpenReport,
                onDismiss = { activeReportDialogRecord = null }
            )
        }

        Spacer(modifier = Modifier.height(12.dp))
    }
}

@Composable
private fun SettingOutReportPreviewDialog(
    sourceRecord: SavedProjectRecord,
    projectName: String,
    projectNamesById: Map<String, String>,
    defaultSurveyorName: String,
    defaultOrganization: String,
    reportRepo: SurveyReportRepository,
    onLaunchIntent: (Intent, String) -> Unit,
    onSaveGeneratedReport: ((ReportType, ReportMetadata, SavedProjectRecord) -> SavedSurveyReport?)?,
    onOpenReport: ((String) -> Unit)?,
    onDismiss: () -> Unit
) {
    val coroutineScope = rememberCoroutineScope()
    val sourceComputation = remember(sourceRecord) {
        LocalProjectRepository.toReportSourceComputation(sourceRecord) as? ReportSourceComputation.SettingOut
    }
    var metadata by remember(sourceRecord.id) {
        mutableStateOf(
            ReportMetadata(
                reportTitle = "${sourceRecord.title} — Setting-Out Report",
                projectTitle = projectName,
                surveyorOrStudentName = defaultSurveyorName.trim(),
                institutionOrCompany = defaultOrganization.trim(),
                reportPreparationDate = SurveyReportGenerator.formatDateIso(System.currentTimeMillis()),
                units = "Metres (m) · Degrees / DMS"
            )
        )
    }
    var showMetadataEditor by remember { mutableStateOf(false) }
    var dialogBusy by remember { mutableStateOf(false) }
    var dialogError by remember { mutableStateOf<String?>(null) }
    var dialogSuccess by remember { mutableStateOf<String?>(null) }
    var savedReportId by remember(sourceRecord.id) { mutableStateOf<String?>(null) }

    val generated = remember(sourceComputation, metadata) {
        if (sourceComputation == null) null
        else runCatching {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.SETTING_OUT,
                metadata = metadata,
                computations = listOf(sourceComputation)
            )
        }.getOrNull()
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxSize()
                .padding(10.dp),
            shape = RoundedCornerShape(18.dp),
            color = Color(0xFFF8FAFC)
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(CoordovaNavy)
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "SETTING-OUT REPORT PREVIEW",
                            style = MaterialTheme.typography.labelSmall,
                            color = CoordovaTeal
                        )
                        Text(
                            text = metadata.reportTitle.ifBlank { sourceRecord.title },
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Outlined.Close, contentDescription = "Close Preview", tint = Color.White)
                    }
                }

                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (sourceComputation == null || generated == null) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFFEF2F2),
                            border = BorderStroke(1.dp, Color(0xFFFECACA)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "Could not build Setting-Out report. Ensure report title and raw Setting-Out inputs are valid.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = CoordovaError,
                                modifier = Modifier.padding(14.dp)
                            )
                        }
                    } else {
                        dialogError?.let { err ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Color(0xFFFEF2F2),
                                border = BorderStroke(1.dp, Color(0xFFFECACA)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(err, style = MaterialTheme.typography.bodySmall, color = CoordovaError, modifier = Modifier.padding(10.dp))
                            }
                        }
                        dialogSuccess?.let { ok ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Color(0xFFECFDF5),
                                border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(ok, style = MaterialTheme.typography.bodySmall, color = Color(0xFF065F46), modifier = Modifier.padding(10.dp))
                            }
                        }

                        // Action Bar
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = {
                                            if (dialogBusy) return@Button
                                            dialogBusy = true
                                            dialogError = null
                                            coroutineScope.launch {
                                                try {
                                                    val file = withContext(Dispatchers.Default) {
                                                        reportRepo.writePdfReportFile(generated)
                                                    }
                                                    val intent = reportRepo.buildOpenFileIntent(file, "application/pdf")
                                                    dialogBusy = false
                                                    dialogSuccess = "Exported PDF: ${file.name}"
                                                    onLaunchIntent(intent, "Open Setting-Out PDF")
                                                } catch (ex: Exception) {
                                                    dialogBusy = false
                                                    dialogError = ex.message ?: "Failed to export PDF."
                                                }
                                            }
                                        },
                                        enabled = !dialogBusy,
                                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("Open PDF")
                                    }
                                    OutlinedButton(
                                        onClick = {
                                            if (dialogBusy) return@OutlinedButton
                                            dialogBusy = true
                                            dialogError = null
                                            coroutineScope.launch {
                                                try {
                                                    val file = withContext(Dispatchers.Default) {
                                                        reportRepo.writePdfReportFile(generated)
                                                    }
                                                    val intent = reportRepo.buildShareFileIntent(file, "application/pdf", generated.reportTitle)
                                                    dialogBusy = false
                                                    dialogSuccess = "Prepared PDF for share: ${file.name}"
                                                    onLaunchIntent(intent, "Share Setting-Out PDF")
                                                } catch (ex: Exception) {
                                                    dialogBusy = false
                                                    dialogError = ex.message ?: "Failed to share PDF."
                                                }
                                            }
                                        },
                                        enabled = !dialogBusy,
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("Share PDF")
                                    }
                                    OutlinedButton(
                                        onClick = {
                                            if (dialogBusy) return@OutlinedButton
                                            dialogBusy = true
                                            dialogError = null
                                            coroutineScope.launch {
                                                try {
                                                    val file = withContext(Dispatchers.IO) {
                                                        reportRepo.writeSettingOutCsvFile(generated, projectNamesById)
                                                    }
                                                    val intent = reportRepo.buildShareFileIntent(file, "text/csv", "${generated.reportTitle} CSV")
                                                    dialogBusy = false
                                                    dialogSuccess = "Exported CSV: ${file.name}"
                                                    onLaunchIntent(intent, "Share Setting-Out CSV")
                                                } catch (ex: Exception) {
                                                    dialogBusy = false
                                                    dialogError = ex.message ?: "Failed to export CSV."
                                                }
                                            }
                                        },
                                        enabled = !dialogBusy,
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("Export CSV")
                                    }
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (onSaveGeneratedReport != null) {
                                        Button(
                                            onClick = {
                                                try {
                                                    val saved = onSaveGeneratedReport.invoke(ReportType.SETTING_OUT, metadata, sourceRecord)
                                                    if (saved != null) {
                                                        savedReportId = saved.id
                                                        dialogError = null
                                                        dialogSuccess = "Saved \"${saved.metadata.reportTitle}\" to Module 6 Reports."
                                                    } else {
                                                        dialogError = "Failed to save report."
                                                    }
                                                } catch (ex: Exception) {
                                                    dialogError = ex.message ?: "Failed to save report."
                                                }
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Text("Save to Reports")
                                        }
                                    }
                                    if (onOpenReport != null && savedReportId != null) {
                                        OutlinedButton(
                                            onClick = {
                                                val repId = savedReportId ?: return@OutlinedButton
                                                onDismiss()
                                                onOpenReport(repId)
                                            },
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Text("Open in Reports")
                                        }
                                    }
                                    OutlinedButton(
                                        onClick = { showMetadataEditor = !showMetadataEditor },
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(if (showMetadataEditor) "Hide Metadata" else "Edit Metadata")
                                    }
                                }
                            }
                        }

                        if (showMetadataEditor) {
                            Card(
                                shape = RoundedCornerShape(14.dp),
                                colors = CardDefaults.cardColors(containerColor = Color.White),
                                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text("Report Metadata", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = CoordovaNavy)
                                    OutlinedTextField(
                                        value = metadata.reportTitle,
                                        onValueChange = { metadata = metadata.copy(reportTitle = it) },
                                        label = { Text("Report Title *") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedTextField(
                                            value = metadata.projectTitle,
                                            onValueChange = { metadata = metadata.copy(projectTitle = it) },
                                            label = { Text("Project Title") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                        OutlinedTextField(
                                            value = metadata.projectReferenceNumber,
                                            onValueChange = { metadata = metadata.copy(projectReferenceNumber = it) },
                                            label = { Text("Reference No.") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedTextField(
                                            value = metadata.surveyLocation,
                                            onValueChange = { metadata = metadata.copy(surveyLocation = it) },
                                            label = { Text("Location") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                        OutlinedTextField(
                                            value = metadata.surveyorOrStudentName,
                                            onValueChange = { metadata = metadata.copy(surveyorOrStudentName = it) },
                                            label = { Text("Surveyor") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    OutlinedTextField(
                                        value = metadata.remarks,
                                        onValueChange = { metadata = metadata.copy(remarks = it) },
                                        label = { Text("Remarks") },
                                        minLines = 2,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                        }

                        // Sections A–H Preview
                        SurveyPreviewSectionCard("A. Cover Summary") {
                            Text(generated.reportTitle, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = CoordovaNavy)
                            Text("${generated.reportType.title} · Generated ${generated.generationDateDisplay}", style = MaterialTheme.typography.bodySmall, color = CoordovaMuted)
                        }
                        SurveyPreviewSectionCard("B. Project Information") {
                            generated.metadataRows.forEach { row ->
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(row.field, style = MaterialTheme.typography.labelSmall, color = CoordovaMuted, modifier = Modifier.weight(0.45f))
                                    Text(row.value, style = MaterialTheme.typography.bodySmall, color = if (row.supplied) CoordovaCharcoal else CoordovaMuted, modifier = Modifier.weight(0.55f))
                                }
                            }
                        }
                        SurveyPreviewSectionCard("C. Methodology") {
                            generated.methodologyItems.forEach { m ->
                                Text(m.title, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = CoordovaNavy)
                                Text(m.detail, style = MaterialTheme.typography.bodySmall, color = CoordovaCharcoal)
                            }
                        }
                        SurveyPreviewSectionCard("D. Original Survey Observations") {
                            generated.observationTables.forEach { PreviewReportTable(it) }
                        }
                        SurveyPreviewSectionCard("E. Computation Results (Direct / Unadjusted)") {
                            generated.resultTables.forEach { PreviewReportTable(it) }
                        }
                        if (generated.adjustmentSummaryMetrics.isNotEmpty() || generated.adjustmentTables.isNotEmpty()) {
                            SurveyPreviewSectionCard("F. Field Stakeout Guidance") {
                                generated.adjustmentSummaryMetrics.forEach { m ->
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(m.label, style = MaterialTheme.typography.bodySmall, color = CoordovaMuted)
                                        Text(m.value, style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace)
                                    }
                                }
                                generated.adjustmentTables.forEach { PreviewReportTable(it) }
                            }
                        }
                        if (generated.diagrams.isNotEmpty()) {
                            SurveyPreviewSectionCard("G. Setting-Out Schematic Diagram") {
                                generated.diagrams.forEach { diag -> ReportDiagramCanvas(diag) }
                            }
                        }
                        SurveyPreviewSectionCard("H. Conclusion, Remarks & Traceability") {
                            generated.warnings.forEach { w ->
                                Text("Warning: $w", color = CoordovaError, style = MaterialTheme.typography.bodySmall)
                            }
                            generated.factualSummaryPoints.forEach { pt ->
                                Text("• $pt", style = MaterialTheme.typography.bodySmall, color = CoordovaCharcoal)
                            }
                            generated.sourceTraceability.forEach { tr ->
                                Text("${tr.computationType} · ${tr.title}", style = MaterialTheme.typography.labelSmall, color = CoordovaMuted)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SurveyPreviewSectionCard(
    title: String,
    content: @Composable () -> Unit
) {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = CoordovaNavy)
            HorizontalDivider(color = CoordovaTeal)
            content()
        }
    }
}

@Composable
private fun PreviewReportTable(table: ReportTable) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(table.caption, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = CoordovaNavy)
        Column(modifier = Modifier.horizontalScroll(rememberScrollState())) {
            Row(
                modifier = Modifier
                    .background(CoordovaNavy)
                    .padding(horizontal = 8.dp, vertical = 5.dp)
            ) {
                table.columns.forEach { col ->
                    Text(col, color = Color.White, style = MaterialTheme.typography.labelSmall, modifier = Modifier.width(116.dp))
                }
            }
            table.rows.forEachIndexed { idx, row ->
                Row(
                    modifier = Modifier
                        .background(if (idx % 2 == 1) Color(0xFFF3F5F7) else Color.White)
                        .padding(horizontal = 8.dp, vertical = 5.dp)
                ) {
                    row.forEach { cell ->
                        Text(cell, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace, modifier = Modifier.width(116.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    sub: String,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Color(0xFFF8FAFC),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = CoordovaTealDark,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = value,
                style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace),
                fontWeight = FontWeight.Bold,
                color = CoordovaNavy
            )
            Text(
                text = sub,
                style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.Monospace),
                color = CoordovaMuted
            )
        }
    }
}
