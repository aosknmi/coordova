package com.coordova.app.ui.reports

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyProjectRecord
import com.coordova.app.domain.surveying.HorizontalCurveResult
import com.coordova.app.domain.surveying.LevellingResult
import com.coordova.app.domain.surveying.ReportDiagramData
import com.coordova.app.domain.surveying.ReportMetadata
import com.coordova.app.domain.surveying.ReportTable
import com.coordova.app.domain.surveying.ReportType
import com.coordova.app.domain.surveying.SavedSurveyReport
import com.coordova.app.domain.surveying.SettingOutReportDiagramData
import com.coordova.app.domain.surveying.SettingOutTurnDirection
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

@Composable
fun SurveyReportScreen(
    savedRecords: List<SavedProjectRecord>,
    projects: List<SurveyProjectRecord> = emptyList(),
    initialReportId: String? = null,
    defaultSurveyorName: String = "",
    defaultOrganization: String = "",
    onReportsChanged: () -> Unit = {},
    viewModel: SurveyReportViewModel = viewModel()
) {
    val state = viewModel.uiState
    val context = LocalContext.current
    val projectNamesById = remember(projects) { projects.associate { it.id to it.name } }

    LaunchedEffect(Unit) {
        viewModel.reloadSavedReports()
    }

    LaunchedEffect(initialReportId) {
        if (initialReportId != null) {
            viewModel.reloadSavedReports()
            viewModel.openReport(initialReportId)
        }
    }

    LaunchedEffect(state.savedReports) {
        onReportsChanged()
    }

    val launchIntentSafe: (Intent, String) -> Unit = { intent, chooserTitle ->
        try {
            val resolved = intent.resolveActivity(context.packageManager)
            if (resolved != null) {
                if (intent.action == Intent.ACTION_SEND) {
                    context.startActivity(Intent.createChooser(intent, chooserTitle))
                } else {
                    context.startActivity(intent)
                }
            } else {
                context.startActivity(Intent.createChooser(intent, chooserTitle))
            }
        } catch (_: Exception) {
            // No external viewer installed
        }
    }

    state.renameTargetReportId?.let {
        AlertDialog(
            onDismissRequest = { viewModel.dismissRename() },
            title = { Text("Rename Report") },
            text = {
                OutlinedTextField(
                    value = state.renameDraft,
                    onValueChange = { viewModel.updateRenameDraft(it) },
                    label = { Text("Report Title") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = { viewModel.confirmRename() },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.dismissRename() }) { Text("Cancel") }
            }
        )
    }

    state.deleteConfirmReportId?.let { targetId ->
        val targetTitle = state.savedReports.firstOrNull { it.id == targetId }?.metadata?.reportTitle ?: "this report"
        AlertDialog(
            onDismissRequest = { viewModel.dismissDelete() },
            title = { Text("Delete Saved Report?") },
            text = {
                Text("Delete \"$targetTitle\"? Source computations from your project remain untouched.")
            },
            confirmButton = {
                Button(
                    onClick = { viewModel.confirmDelete() },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaError)
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.dismissDelete() }) { Text("Cancel") }
            }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        state.errorMessage?.let { err ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFFFF1F2),
                border = BorderStroke(1.dp, CoordovaError.copy(alpha = 0.4f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = err,
                    color = CoordovaError,
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        state.statusMessage?.let { msg ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = CoordovaTeal.copy(alpha = 0.12f),
                border = BorderStroke(1.dp, CoordovaTeal),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = msg,
                    color = CoordovaNavy,
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        when (state.subView) {
            ReportSubView.DASHBOARD -> ReportDashboardView(
                state = state,
                savedRecords = savedRecords,
                onCreateNew = {
                    viewModel.startNewReport(
                        reportType = ReportType.TRAVERSE_ADJUSTMENT,
                        availableRecords = savedRecords,
                        defaultSurveyorName = defaultSurveyorName,
                        defaultOrganization = defaultOrganization
                    )
                },
                onStartTemplate = { type ->
                    viewModel.startNewReport(
                        reportType = type,
                        availableRecords = savedRecords,
                        defaultSurveyorName = defaultSurveyorName,
                        defaultOrganization = defaultOrganization
                    )
                },
                onOpenReport = { viewModel.openReport(it) },
                onRename = { viewModel.requestRename(it) },
                onDuplicate = { viewModel.duplicateReport(it.id) },
                onDelete = { viewModel.requestDelete(it.id) },
                onExportPdf = { rep ->
                    viewModel.exportAndLaunchPdf(rep, shareAfter = false) { intent ->
                        launchIntentSafe(intent, "Open Survey Report PDF")
                    }
                },
                onSharePdf = { rep ->
                    viewModel.exportAndLaunchPdf(rep, shareAfter = true) { intent ->
                        launchIntentSafe(intent, "Share Survey Report PDF")
                    }
                },
                onExportCsv = { rep ->
                    viewModel.exportAndShareCsv(rep) { intent ->
                        launchIntentSafe(intent, "Export Survey Report CSV")
                    }
                }
            )

            ReportSubView.BUILDER -> ReportBuilderView(
                state = state,
                savedRecords = savedRecords,
                onBack = { viewModel.backToDashboard() },
                onSelectType = { viewModel.selectReportTypeInBuilder(it, savedRecords) },
                onToggleRecord = { viewModel.toggleSourceRecord(it) },
                onUpdateMetadata = { viewModel.updateMetadata(it) },
                onSubmit = { viewModel.generateOrUpdateReport(savedRecords) }
            )

            ReportSubView.PREVIEW -> {
                val active = state.savedReports.firstOrNull { it.id == state.activeReportId }
                if (active == null) {
                    LaunchedEffect(state.activeReportId) {
                        viewModel.backToDashboard()
                    }
                } else {
                    ReportPreviewView(
                        report = active,
                        isExporting = state.isExporting,
                        onBack = { viewModel.backToDashboard() },
                        onEditMetadata = { viewModel.beginEditMetadata(active) },
                        onRename = { viewModel.requestRename(active) },
                        onDuplicate = { viewModel.duplicateReport(active.id) },
                        onDelete = { viewModel.requestDelete(active.id) },
                        onExportPdf = {
                            viewModel.exportAndLaunchPdf(active, shareAfter = false) { intent ->
                                launchIntentSafe(intent, "Open Survey Report PDF")
                            }
                        },
                        onSharePdf = {
                            viewModel.exportAndLaunchPdf(active, shareAfter = true) { intent ->
                                launchIntentSafe(intent, "Share Survey Report PDF")
                            }
                        },
                        onExportCsv = {
                            viewModel.exportAndShareCsv(active) { intent ->
                                launchIntentSafe(intent, "Export Survey Report CSV")
                            }
                        },
                        onExportSettingOutCsv = if (
                            active.reportType == ReportType.SETTING_OUT ||
                            active.generated.diagrams.any { it.settingOutDiagram != null }
                        ) {
                            {
                                viewModel.exportAndShareSettingOutCsv(active, projectNamesById) { intent ->
                                    launchIntentSafe(intent, "Export Setting-Out CSV")
                                }
                            }
                        } else null
                    )
                }
            }
        }
    }
}

@Composable
private fun ReportDashboardView(
    state: ReportUiState,
    savedRecords: List<SavedProjectRecord>,
    onCreateNew: () -> Unit,
    onStartTemplate: (ReportType) -> Unit,
    onOpenReport: (String) -> Unit,
    onRename: (SavedSurveyReport) -> Unit,
    onDuplicate: (SavedSurveyReport) -> Unit,
    onDelete: (SavedSurveyReport) -> Unit,
    onExportPdf: (SavedSurveyReport) -> Unit,
    onSharePdf: (SavedSurveyReport) -> Unit,
    onExportCsv: (SavedSurveyReport) -> Unit
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedTypeFilter by remember { mutableStateOf<ReportType?>(null) }

    val filteredReports = remember(state.savedReports, searchQuery, selectedTypeFilter) {
        val q = searchQuery.trim().lowercase()
        state.savedReports.filter { rep ->
            val matchesType = selectedTypeFilter == null || rep.reportType == selectedTypeFilter
            val matchesQuery = q.isEmpty() ||
                rep.metadata.reportTitle.lowercase().contains(q) ||
                rep.reportType.title.lowercase().contains(q) ||
                rep.metadata.projectTitle.lowercase().contains(q) ||
                rep.metadata.surveyorOrStudentName.lowercase().contains(q)
            matchesType && matchesQuery
        }
    }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = CoordovaNavy,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Module 6 · Survey Documentation", style = MaterialTheme.typography.labelMedium, color = CoordovaTeal)
            Text("Survey Reports & Export", style = MaterialTheme.typography.headlineMedium, color = Color.White)
            Text(
                text = "Generate offline engineering reports from saved Modules 1–5 & 9–13 computations without altering original data.",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.85f)
            )
            Button(
                onClick = onCreateNew,
                colors = ButtonDefaults.buttonColors(containerColor = CoordovaTeal, contentColor = CoordovaNavy),
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Outlined.Add, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text("Create New Report", fontWeight = FontWeight.Bold)
            }
        }
    }

    Text("Report Templates", style = MaterialTheme.typography.titleLarge)
    ReportType.entries.forEach { type ->
        val eligibleCount = savedRecords.count { it.type in type.acceptedTypes && !it.payloadJson.isNullOrEmpty() }
        Card(
            onClick = { onStartTemplate(type) },
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(type.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(
                        text = "$eligibleCount ready",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (eligibleCount > 0) CoordovaTealDark else CoordovaMuted
                    )
                }
                Text(type.subtitle, style = MaterialTheme.typography.bodyMedium, color = CoordovaMuted)
            }
        }
    }

    Text("Saved & Recent Reports (${state.savedReports.size})", style = MaterialTheme.typography.titleLarge)
    if (state.savedReports.isNotEmpty()) {
        OutlinedTextField(
            value = searchQuery,
            onValueChange = { searchQuery = it },
            placeholder = { Text("Search reports by title, type, or surveyor...") },
            leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, tint = CoordovaMuted) },
            trailingIcon = {
                if (searchQuery.isNotEmpty()) {
                    IconButton(onClick = { searchQuery = "" }) {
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
            FilterChip(
                selected = selectedTypeFilter == null,
                onClick = { selectedTypeFilter = null },
                label = { Text("All Types") }
            )
            ReportType.entries.forEach { t ->
                FilterChip(
                    selected = selectedTypeFilter == t,
                    onClick = { selectedTypeFilter = if (selectedTypeFilter == t) null else t },
                    label = { Text(t.title.replace(" Report", "")) }
                )
            }
        }
    }

    if (state.savedReports.isEmpty()) {
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                text = "No saved reports yet. Compute & save a result in Modules 1–5 or 9–13, then select Create New Report.",
                style = MaterialTheme.typography.bodyMedium,
                color = CoordovaMuted,
                modifier = Modifier.padding(16.dp)
            )
        }
    } else if (filteredReports.isEmpty()) {
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "No reports matched your search or type filter.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = CoordovaMuted
                )
                OutlinedButton(
                    onClick = {
                        searchQuery = ""
                        selectedTypeFilter = null
                    }
                ) {
                    Text("Reset Filters")
                }
            }
        }
    } else {
        filteredReports.forEach { rep ->
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(rep.reportType.title, style = MaterialTheme.typography.labelMedium, color = CoordovaTealDark)
                    Text(rep.metadata.reportTitle, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(
                        text = "Updated ${SurveyReportGenerator.formatDateTimeDisplay(rep.updatedAtMillis)} · ${rep.sourceComputationIds.size} source(s)",
                        style = MaterialTheme.typography.bodyMedium,
                        color = CoordovaMuted
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Button(
                            onClick = { onOpenReport(rep.id) },
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                        ) {
                            Icon(Icons.Outlined.Description, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Preview")
                        }
                        IconButton(onClick = { onRename(rep) }) {
                            Icon(Icons.Outlined.Edit, contentDescription = "Rename", tint = CoordovaNavy)
                        }
                        IconButton(onClick = { onDuplicate(rep) }) {
                            Icon(Icons.Outlined.ContentCopy, contentDescription = "Duplicate", tint = CoordovaNavy)
                        }
                        IconButton(onClick = { onDelete(rep) }) {
                            Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = CoordovaError)
                        }
                    }
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = { onExportPdf(rep) },
                            enabled = !state.isExporting
                        ) {
                            Icon(Icons.Outlined.Download, contentDescription = null)
                            Spacer(Modifier.width(4.dp))
                            Text("PDF")
                        }
                        OutlinedButton(
                            onClick = { onSharePdf(rep) },
                            enabled = !state.isExporting
                        ) {
                            Icon(Icons.Outlined.Share, contentDescription = null)
                            Spacer(Modifier.width(4.dp))
                            Text("Share")
                        }
                        OutlinedButton(
                            onClick = { onExportCsv(rep) },
                            enabled = !state.isExporting
                        ) {
                            Text("CSV")
                        }
                    }
                }
            }
        }
    }

    val allExports = state.savedReports.flatMap { rep ->
        rep.exportHistory.map { ev -> rep.metadata.reportTitle to ev }
    }.sortedByDescending { it.second.exportedAtMillis }.take(10)

    if (allExports.isNotEmpty()) {
        Text("Recent Export History", style = MaterialTheme.typography.titleLarge)
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                allExports.forEach { (title, ev) ->
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("${ev.format} · ${ev.filename}", style = MaterialTheme.typography.labelMedium)
                            Text(title, style = MaterialTheme.typography.bodyMedium, color = CoordovaMuted)
                        }
                        Text(
                            SurveyReportGenerator.formatDateTimeDisplay(ev.exportedAtMillis),
                            style = MaterialTheme.typography.bodyMedium,
                            color = CoordovaMuted
                        )
                    }
                    HorizontalDivider(color = Color(0xFFE2E8F0))
                }
            }
        }
    }
}

@Composable
private fun ReportBuilderView(
    state: ReportUiState,
    savedRecords: List<SavedProjectRecord>,
    onBack: () -> Unit,
    onSelectType: (ReportType) -> Unit,
    onToggleRecord: (SavedProjectRecord) -> Unit,
    onUpdateMetadata: ((ReportMetadata) -> ReportMetadata) -> Unit,
    onSubmit: () -> Unit
) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        IconButton(onClick = onBack) {
            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back", tint = CoordovaNavy)
        }
        Text(
            text = if (state.editingMetadataReportId != null) "Edit Metadata & Regenerate" else "New Survey Report",
            style = MaterialTheme.typography.titleLarge
        )
    }

    if (state.editingMetadataReportId == null) {
        Text("1. Select Report Type", style = MaterialTheme.typography.titleMedium)
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ReportType.entries.forEach { t ->
                FilterChip(
                    selected = state.selectedReportType == t,
                    onClick = { onSelectType(t) },
                    label = { Text(t.title) }
                )
            }
        }

        val eligible = savedRecords.filter {
            it.type in state.selectedReportType.acceptedTypes && !it.payloadJson.isNullOrEmpty()
        }
        Text("2. Select Saved Computations (${eligible.size} eligible)", style = MaterialTheme.typography.titleMedium)
        if (eligible.isEmpty()) {
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "No full-precision saved computations match ${state.selectedReportType.title}. Run & save a computation in the corresponding module first.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = CoordovaMuted,
                    modifier = Modifier.padding(14.dp)
                )
            }
        } else {
            eligible.forEach { rec ->
                val checked = rec.id in state.selectedSourceIds
                Card(
                    onClick = { onToggleRecord(rec) },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = if (checked) Color(0xFFF0FDFB) else Color.White),
                    border = BorderStroke(1.dp, if (checked) CoordovaTeal else Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(checked = checked, onCheckedChange = { onToggleRecord(rec) })
                        Column(modifier = Modifier.weight(1f)) {
                            Text("${rec.type} · ${rec.title}", style = MaterialTheme.typography.titleMedium)
                            Text(rec.summary, style = MaterialTheme.typography.bodyMedium, color = CoordovaMuted)
                        }
                    }
                }
            }
        }
    }

    Text("3. Project Metadata (optional fields default to \"Not specified\")", style = MaterialTheme.typography.titleMedium)
    val meta = state.metadata
    OutlinedTextField(
        value = meta.reportTitle,
        onValueChange = { v -> onUpdateMetadata { it.copy(reportTitle = v) } },
        label = { Text("Report Title *") },
        modifier = Modifier.fillMaxWidth()
    )
    OutlinedTextField(
        value = meta.projectTitle,
        onValueChange = { v -> onUpdateMetadata { it.copy(projectTitle = v) } },
        label = { Text("Project Title") },
        modifier = Modifier.fillMaxWidth()
    )
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = meta.projectReferenceNumber,
            onValueChange = { v -> onUpdateMetadata { it.copy(projectReferenceNumber = v) } },
            label = { Text("Reference No.") },
            modifier = Modifier.weight(1f)
        )
        OutlinedTextField(
            value = meta.clientOrOrganization,
            onValueChange = { v -> onUpdateMetadata { it.copy(clientOrOrganization = v) } },
            label = { Text("Client / Org") },
            modifier = Modifier.weight(1f)
        )
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = meta.surveyLocation,
            onValueChange = { v -> onUpdateMetadata { it.copy(surveyLocation = v) } },
            label = { Text("Survey Location") },
            modifier = Modifier.weight(1f)
        )
        OutlinedTextField(
            value = meta.stateAndCountry,
            onValueChange = { v -> onUpdateMetadata { it.copy(stateAndCountry = v) } },
            label = { Text("State & Country") },
            modifier = Modifier.weight(1f)
        )
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = meta.surveyorOrStudentName,
            onValueChange = { v -> onUpdateMetadata { it.copy(surveyorOrStudentName = v) } },
            label = { Text("Surveyor / Student") },
            modifier = Modifier.weight(1f)
        )
        OutlinedTextField(
            value = meta.institutionOrCompany,
            onValueChange = { v -> onUpdateMetadata { it.copy(institutionOrCompany = v) } },
            label = { Text("Institution / Company") },
            modifier = Modifier.weight(1f)
        )
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = meta.surveyDate,
            onValueChange = { v -> onUpdateMetadata { it.copy(surveyDate = v) } },
            label = { Text("Survey Date") },
            modifier = Modifier.weight(1f)
        )
        OutlinedTextField(
            value = meta.reportPreparationDate,
            onValueChange = { v -> onUpdateMetadata { it.copy(reportPreparationDate = v) } },
            label = { Text("Preparation Date") },
            modifier = Modifier.weight(1f)
        )
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = meta.coordinateReferenceSystem,
            onValueChange = { v -> onUpdateMetadata { it.copy(coordinateReferenceSystem = v) } },
            label = { Text("Coordinate Reference System") },
            modifier = Modifier.weight(1f)
        )
        OutlinedTextField(
            value = meta.units,
            onValueChange = { v -> onUpdateMetadata { it.copy(units = v) } },
            label = { Text("Units") },
            modifier = Modifier.weight(1f)
        )
    }
    OutlinedTextField(
        value = meta.remarks,
        onValueChange = { v -> onUpdateMetadata { it.copy(remarks = v) } },
        label = { Text("Engineer / Field Remarks") },
        minLines = 2,
        modifier = Modifier.fillMaxWidth()
    )

    Button(
        onClick = onSubmit,
        colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
        modifier = Modifier.fillMaxWidth()
    ) {
        Text(if (state.editingMetadataReportId != null) "Save Metadata & Regenerate" else "Generate & Save Report")
    }
}

@Composable
private fun ReportPreviewView(
    report: SavedSurveyReport,
    isExporting: Boolean,
    onBack: () -> Unit,
    onEditMetadata: () -> Unit,
    onRename: () -> Unit,
    onDuplicate: () -> Unit,
    onDelete: () -> Unit,
    onExportPdf: () -> Unit,
    onSharePdf: () -> Unit,
    onExportCsv: () -> Unit,
    onExportSettingOutCsv: (() -> Unit)? = null
) {
    val gen = report.generated

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        TextButton(onClick = onBack) {
            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = null)
            Spacer(Modifier.width(4.dp))
            Text("Reports")
        }
        Row {
            IconButton(onClick = onEditMetadata) {
                Icon(Icons.Outlined.Edit, contentDescription = "Edit Metadata", tint = CoordovaNavy)
            }
            IconButton(onClick = onDuplicate) {
                Icon(Icons.Outlined.ContentCopy, contentDescription = "Duplicate", tint = CoordovaNavy)
            }
            IconButton(onClick = onDelete) {
                Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = CoordovaError)
            }
        }
    }

    // Export Action Bar
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onExportPdf,
                    enabled = !isExporting,
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                    modifier = Modifier.weight(1f)
                ) {
                    if (isExporting) {
                        CircularProgressIndicator(strokeWidth = 2.dp, color = Color.White)
                    } else {
                        Icon(Icons.Outlined.Download, contentDescription = null)
                        Spacer(Modifier.width(6.dp))
                        Text("Open PDF")
                    }
                }
                OutlinedButton(
                    onClick = onSharePdf,
                    enabled = !isExporting,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Share, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Share PDF")
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = onExportCsv,
                    enabled = !isExporting,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Export CSV Bundle")
                }
                if (onExportSettingOutCsv != null) {
                    OutlinedButton(
                        onClick = onExportSettingOutCsv,
                        enabled = !isExporting,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Setting-Out CSV")
                    }
                }
                OutlinedButton(
                    onClick = onRename,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Rename")
                }
            }
            Text(
                text = "PDF & CSV active · XLSX workbook export is planned as a future enhancement.",
                style = MaterialTheme.typography.bodyMedium,
                color = CoordovaMuted
            )
        }
    }

    // Section A: Cover Header
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = CoordovaNavy,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("COORDOVA · Precision in Every Coordinate.", style = MaterialTheme.typography.labelMedium, color = CoordovaTeal)
            Text("A. Cover Page", style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.7f))
            Text(gen.reportTitle, style = MaterialTheme.typography.headlineMedium, color = Color.White)
            Text(gen.reportType.title, style = MaterialTheme.typography.titleMedium, color = CoordovaTeal)
            Text("Generated ${gen.generationDateDisplay}", style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.85f))
        }
    }

    // Section B: Project Information
    SectionCard("B. Project Information") {
        gen.metadataRows.forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(row.field, style = MaterialTheme.typography.labelMedium, color = CoordovaMuted, modifier = Modifier.weight(0.45f))
                Text(
                    text = row.value,
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (row.supplied) CoordovaCharcoal else CoordovaMuted,
                    modifier = Modifier.weight(0.55f)
                )
            }
            HorizontalDivider(color = Color(0xFFF1F5F9))
        }
    }

    // Section C: Methodology
    SectionCard("C. Methodology") {
        gen.methodologyItems.forEach { m ->
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(m.title, style = MaterialTheme.typography.titleMedium)
                Text(m.detail, style = MaterialTheme.typography.bodyMedium, color = CoordovaCharcoal)
            }
        }
    }

    // Section D: Original Survey Observations
    SectionCard("D. Original Survey Observations") {
        gen.observationTables.forEach { tbl -> ReportDataTableView(tbl) }
    }

    // Section E: Computation Results
    SectionCard("E. Computation Results (Direct / Unadjusted)") {
        gen.resultTables.forEach { tbl -> ReportDataTableView(tbl) }
    }

    // Section F: Traverse / Levelling / Field Guidance Adjustment Results
    if (gen.adjustmentSummaryMetrics.isNotEmpty() || gen.adjustmentTables.isNotEmpty()) {
        val hasLevelling = gen.diagrams.any { it.levellingResult != null }
        val hasSettingOut = gen.diagrams.any { it.settingOutDiagram != null }
        val sectionFTitle = when {
            gen.reportType == ReportType.LEVELLING -> "F. Levelling Checks & Adjustment"
            gen.reportType == ReportType.SETTING_OUT -> "F. Field Stakeout Guidance"
            hasSettingOut && hasLevelling -> "F. Adjustment, Closure & Field Guidance"
            hasSettingOut -> "F. Traverse Adjustment & Field Guidance"
            hasLevelling -> "F. Adjustment & Closure Results"
            else -> "F. Traverse Adjustment Results"
        }
        SectionCard(sectionFTitle) {
            gen.adjustmentSummaryMetrics.forEach { m ->
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(m.label, style = MaterialTheme.typography.bodyMedium, color = CoordovaMuted)
                    Text(m.value, style = MaterialTheme.typography.labelMedium, fontFamily = FontFamily.Monospace)
                }
            }
            gen.adjustmentTables.forEach { tbl -> ReportDataTableView(tbl) }
        }
    }

    // Section G: Survey / Curve Geometry / Levelling Profile / Setting-Out Schematic Diagrams
    if (gen.diagrams.isNotEmpty()) {
        val hasCurve = gen.diagrams.any { it.horizontalCurveResult != null }
        val hasLevelling = gen.diagrams.any { it.levellingResult != null }
        val hasSettingOut = gen.diagrams.any { it.settingOutDiagram != null }
        val sectionGTitle = when {
            gen.reportType == ReportType.HORIZONTAL_CURVE -> "G. Horizontal Curve Geometry Diagram"
            gen.reportType == ReportType.LEVELLING -> "G. Longitudinal Levelling Profile"
            gen.reportType == ReportType.SETTING_OUT -> "G. Setting-Out Schematic Diagram"
            hasCurve && hasLevelling && hasSettingOut -> "G. Survey, Curve, Levelling & Setting-Out Diagrams"
            hasCurve && hasLevelling -> "G. Survey, Curve & Levelling Profile Diagrams"
            hasCurve && hasSettingOut -> "G. Survey, Curve & Setting-Out Diagrams"
            hasLevelling && hasSettingOut -> "G. Survey, Levelling & Setting-Out Diagrams"
            hasCurve -> "G. Survey & Curve Geometry Diagrams"
            hasLevelling -> "G. Survey & Levelling Profile Diagrams"
            hasSettingOut -> "G. Survey & Setting-Out Diagrams"
            else -> "G. Traverse Diagram"
        }
        SectionCard(sectionGTitle) {
            gen.diagrams.forEach { diag -> ReportDiagramCanvas(diag) }
        }
    }

    // Section H: Conclusion & Traceability
    SectionCard("H. Conclusion, Remarks & Traceability") {
        if (gen.warnings.isNotEmpty()) {
            gen.warnings.forEach { w ->
                Text("Warning: $w", color = CoordovaError, style = MaterialTheme.typography.bodyMedium)
            }
        }
        gen.factualSummaryPoints.forEach { pt ->
            Text("• $pt", style = MaterialTheme.typography.bodyMedium)
        }
        Text(
            text = "Remarks: ${gen.metadata.remarks.ifBlank { "Not specified" }}",
            style = MaterialTheme.typography.bodyMedium,
            color = CoordovaCharcoal
        )
        HorizontalDivider(color = Color(0xFFE2E8F0))
        Text("Source Computations", style = MaterialTheme.typography.labelMedium, color = CoordovaNavy)
        gen.sourceTraceability.forEach { tr ->
            Text(
                text = "${tr.computationType} · ${tr.title} (Saved ${SurveyReportGenerator.formatDateTimeDisplay(tr.createdAtMillis)})",
                style = MaterialTheme.typography.bodyMedium,
                color = CoordovaMuted
            )
        }
    }
}

@Composable
private fun SectionCard(
    title: String,
    content: @Composable () -> Unit
) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = CoordovaNavy)
            HorizontalDivider(color = CoordovaTeal)
            content()
        }
    }
}

@Composable
private fun ReportDataTableView(table: ReportTable) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(table.caption, style = MaterialTheme.typography.labelMedium, color = CoordovaNavy)
        Column(modifier = Modifier.horizontalScroll(rememberScrollState())) {
            Row(
                modifier = Modifier
                    .background(CoordovaNavy)
                    .padding(horizontal = 8.dp, vertical = 6.dp)
            ) {
                table.columns.forEach { col ->
                    Text(
                        text = col,
                        color = Color.White,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier.width(104.dp)
                    )
                }
            }
            table.rows.forEachIndexed { idx, row ->
                Row(
                    modifier = Modifier
                        .background(if (idx % 2 == 1) Color(0xFFF3F5F7) else Color.White)
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                ) {
                    row.forEach { cell ->
                        Text(
                            text = cell,
                            style = MaterialTheme.typography.bodyMedium,
                            fontFamily = FontFamily.Monospace,
                            modifier = Modifier.width(104.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun ReportDiagramCanvas(diagram: ReportDiagramData) {
    val curve = diagram.horizontalCurveResult
    val levelling = diagram.levellingResult
    val settingOut = diagram.settingOutDiagram
    val allPts = diagram.unadjustedPoints + diagram.adjustedPoints + listOfNotNull(diagram.targetControlPoint)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(diagram.title, style = MaterialTheme.typography.titleMedium)
        Text(diagram.subtitle, style = MaterialTheme.typography.bodyMedium, color = CoordovaMuted)
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(when {
                    curve != null -> 250.dp
                    settingOut != null -> 240.dp
                    levelling != null -> 235.dp
                    else -> 210.dp
                })
                .background(Color(0xFFF8FAFC), RoundedCornerShape(12.dp))
                .padding(12.dp)
        ) {
            if (curve != null) {
                drawReportCurveCanvas(curve)
            } else if (levelling != null) {
                drawReportLevellingCanvas(levelling)
            } else if (settingOut != null) {
                drawReportSettingOutCanvas(settingOut)
            } else if (allPts.size >= 2) {
                val minE = allPts.minOf { it.easting }
                val maxE = allPts.maxOf { it.easting }
                val minN = allPts.minOf { it.northing }
                val maxN = allPts.maxOf { it.northing }
                val spanE = max(1e-4, maxE - minE)
                val spanN = max(1e-4, maxN - minN)
                val scale = min(size.width / spanE, size.height / spanN) * 0.86f
                val offX = (size.width - spanE * scale) / 2f
                val offY = (size.height - spanN * scale) / 2f

                fun toOffset(e: Double, n: Double): Offset = Offset(
                    x = (offX + (e - minE) * scale).toFloat(),
                    y = (size.height - offY - (n - minN) * scale).toFloat()
                )

                // North Arrow (Top-Right)
                val naX = size.width - 14f
                drawLine(CoordovaNavy, Offset(naX, 34f), Offset(naX, 8f), strokeWidth = 3f)
                drawLine(CoordovaNavy, Offset(naX, 8f), Offset(naX - 5f, 16f), strokeWidth = 2.5f)
                drawLine(CoordovaNavy, Offset(naX, 8f), Offset(naX + 5f, 16f), strokeWidth = 2.5f)

                if (diagram.unadjustedPoints.size >= 2) {
                    val path = Path()
                    diagram.unadjustedPoints.forEachIndexed { idx, pt ->
                        val p = toOffset(pt.easting, pt.northing)
                        if (idx == 0) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y)
                    }
                    drawPath(
                        path = path,
                        color = if (diagram.hasAdjustmentOverlay) Color(0xFFE11D48) else CoordovaNavy,
                        style = Stroke(
                            width = 3.5f,
                            pathEffect = if (diagram.hasAdjustmentOverlay) PathEffect.dashPathEffect(floatArrayOf(12f, 8f)) else null
                        )
                    )
                    diagram.unadjustedPoints.forEach { pt ->
                        drawCircle(
                            color = if (diagram.hasAdjustmentOverlay) Color(0xFFE11D48) else CoordovaNavy,
                            radius = if (pt.isStart) 8f else 5f,
                            center = toOffset(pt.easting, pt.northing)
                        )
                    }
                }

                if (diagram.hasAdjustmentOverlay && diagram.adjustedPoints.size >= 2) {
                    val adjPath = Path()
                    diagram.adjustedPoints.forEachIndexed { idx, pt ->
                        val p = toOffset(pt.easting, pt.northing)
                        if (idx == 0) adjPath.moveTo(p.x, p.y) else adjPath.lineTo(p.x, p.y)
                    }
                    drawPath(path = adjPath, color = CoordovaTealDark, style = Stroke(width = 4.5f))
                    diagram.adjustedPoints.forEach { pt ->
                        drawCircle(color = CoordovaTeal, radius = 6f, center = toOffset(pt.easting, pt.northing))
                    }
                }
            }
        }
        Text(diagram.disclaimer, style = MaterialTheme.typography.bodyMedium, color = CoordovaMuted)
    }
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawReportCurveCanvas(curve: HorizontalCurveResult) {
    val w = size.width
    val h = size.height
    val pad = 42f

    data class Pt(val x: Double, val y: Double)

    val r = curve.radius
    val deltaDeg = curve.intersectionAngleDegrees
    val halfRad = curve.halfAngleRadians
    val sinHalf = sin(halfRad)
    val cosHalf = cos(halfRad)

    val centerWorld = Pt(0.0, 0.0)
    val pcWorld = Pt(-r * sinHalf, r * cosHalf)
    val ptWorld = Pt(r * sinHalf, r * cosHalf)
    val arcMidWorld = Pt(0.0, r)
    val chordMidWorld = Pt(0.0, r * cosHalf)

    val showTrueCenter = deltaDeg in 20.0..145.0
    val isPiClamped = curve.externalDistance > 1.75 * r
    val piPlotY = if (isPiClamped) r + 1.75 * r else r / cosHalf
    val piWorld = Pt(0.0, piPlotY)

    val tanLeftLen = hypot(piWorld.x - pcWorld.x, piWorld.y - pcWorld.y).coerceAtLeast(1e-9)
    val tanUnitLeft = Pt((piWorld.x - pcWorld.x) / tanLeftLen, (piWorld.y - pcWorld.y) / tanLeftLen)
    val tanRightLen = hypot(ptWorld.x - piWorld.x, ptWorld.y - piWorld.y).coerceAtLeast(1e-9)
    val tanUnitRight = Pt((ptWorld.x - piWorld.x) / tanRightLen, (ptWorld.y - piWorld.y) / tanRightLen)

    val halfChord = r * sinHalf
    val stubScale = max(halfChord * 0.28, r * 0.08)
    val backTanStart = Pt(pcWorld.x - tanUnitLeft.x * stubScale, pcWorld.y - tanUnitLeft.y * stubScale)
    val fwdTanEnd = Pt(ptWorld.x + tanUnitRight.x * stubScale, ptWorld.y + tanUnitRight.y * stubScale)
    val piProlongEnd = Pt(piWorld.x + tanUnitLeft.x * stubScale * 0.95, piWorld.y + tanUnitLeft.y * stubScale * 0.95)

    val bounds = mutableListOf(pcWorld, ptWorld, arcMidWorld, piWorld, backTanStart, fwdTanEnd, piProlongEnd)
    if (showTrueCenter) {
        bounds += centerWorld
    } else if (deltaDeg < 20.0) {
        val stubDrop = max(halfChord * 0.65, max(curve.externalDistance * 1.4, 1e-6))
        bounds += Pt(0.0, chordMidWorld.y - stubDrop)
    }

    val minX = bounds.minOf { it.x }
    val maxX = bounds.maxOf { it.x }
    val minY = bounds.minOf { it.y }
    val maxY = bounds.maxOf { it.y }
    val spanX = max(maxX - minX, 1e-6)
    val spanY = max(maxY - minY, 1e-6)
    val scale = min((w - pad * 2f) / spanX, (h - pad * 2f) / spanY)
    val midX = (minX + maxX) * 0.5
    val midY = (minY + maxY) * 0.5

    fun toScreen(p: Pt) = Offset(
        x = (w * 0.5 + (p.x - midX) * scale).toFloat(),
        y = (h * 0.5 - (p.y - midY) * scale).toFloat()
    )

    val pcPx = toScreen(pcWorld)
    val ptPx = toScreen(ptWorld)
    val arcMidPx = toScreen(arcMidWorld)
    val chordMidPx = toScreen(chordMidWorld)
    val piPx = toScreen(piWorld)
    val backStartPx = toScreen(backTanStart)
    val fwdEndPx = toScreen(fwdTanEnd)
    val piProlongPx = toScreen(piProlongEnd)
    val centerPx = toScreen(centerWorld)

    val radialFactor = if (showTrueCenter) 1.0 else min(0.85, max(halfChord * 0.55, curve.externalDistance * 1.2) / r)
    val radialLeftEndPx = toScreen(
        if (showTrueCenter) centerWorld else Pt(pcWorld.x * (1.0 - radialFactor), pcWorld.y * (1.0 - radialFactor))
    )
    val radialRightEndPx = toScreen(
        if (showTrueCenter) centerWorld else Pt(ptWorld.x * (1.0 - radialFactor), ptWorld.y * (1.0 - radialFactor))
    )

    val dashRadial = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f)
    drawLine(Color(0xFF64748B), radialLeftEndPx, pcPx, strokeWidth = 2.5f, pathEffect = dashRadial)
    drawLine(Color(0xFF64748B), radialRightEndPx, ptPx, strokeWidth = 2.5f, pathEffect = dashRadial)
    drawLine(
        color = Color(0xFFCBD5E1),
        start = if (showTrueCenter) centerPx else chordMidPx,
        end = piPx,
        strokeWidth = 2.2f,
        pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 8f), 0f)
    )

    val centerArcPx = min(56f, max(28f, hypot((pcPx.x - centerPx.x).toDouble(), (pcPx.y - centerPx.y).toDouble()).toFloat() * 0.24f))
    if (showTrueCenter) {
        val cPath = Path()
        for (i in 0..24) {
            val th = -halfRad + (2.0 * halfRad * i) / 24
            val ax = centerPx.x + centerArcPx * sin(th).toFloat()
            val ay = centerPx.y - centerArcPx * cos(th).toFloat()
            if (i == 0) cPath.moveTo(ax, ay) else cPath.lineTo(ax, ay)
        }
        drawPath(cPath, color = CoordovaTealDark, style = Stroke(width = 3f))
    }

    drawLine(Color(0xFF94A3B8), piPx, piProlongPx, strokeWidth = 2.4f, pathEffect = dashRadial)
    val ang1 = atan2((piProlongPx.y - piPx.y).toDouble(), (piProlongPx.x - piPx.x).toDouble())
    var ang2 = atan2((ptPx.y - piPx.y).toDouble(), (ptPx.x - piPx.x).toDouble())
    while (ang2 - ang1 < -PI) ang2 += 2.0 * PI
    while (ang2 - ang1 > PI) ang2 -= 2.0 * PI
    val piArcRadius = 34f
    val piArcPath = Path()
    for (i in 0..20) {
        val a = ang1 + ((ang2 - ang1) * i) / 20.0
        val px = piPx.x + piArcRadius * cos(a).toFloat()
        val py = piPx.y + piArcRadius * sin(a).toFloat()
        if (i == 0) piArcPath.moveTo(px, py) else piArcPath.lineTo(px, py)
    }
    drawPath(piArcPath, color = CoordovaTeal, style = Stroke(width = 3f))

    drawLine(CoordovaNavy, backStartPx, piPx, strokeWidth = 3.8f)
    drawLine(CoordovaNavy, piPx, fwdEndPx, strokeWidth = 3.8f)
    drawLine(
        color = Color(0xFF334155),
        start = pcPx,
        end = ptPx,
        strokeWidth = 2.8f,
        pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f), 0f)
    )

    if (arcMidPx.y < chordMidPx.y - 6f) {
        drawLine(Color(0xFF0284C7), chordMidPx, arcMidPx, strokeWidth = 3.5f)
    }
    if (piPx.y < arcMidPx.y - 6f) {
        drawLine(Color(0xFFD97706), arcMidPx, piPx, strokeWidth = 3.5f)
    }

    val curvePath = Path()
    for (i in 0..48) {
        val th = -halfRad + (2.0 * halfRad * i) / 48
        val pt = toScreen(Pt(r * sin(th), r * cos(th)))
        if (i == 0) curvePath.moveTo(pt.x, pt.y) else curvePath.lineTo(pt.x, pt.y)
    }
    drawPath(curvePath, color = CoordovaTeal, style = Stroke(width = 6f, cap = StrokeCap.Round))

    if (showTrueCenter) drawCircle(Color(0xFF475569), radius = 5.5f, center = centerPx)
    drawCircle(CoordovaTeal, radius = 8f, center = pcPx)
    drawCircle(Color.White, radius = 8f, center = pcPx, style = Stroke(width = 2.5f))
    drawCircle(CoordovaTeal, radius = 8f, center = ptPx)
    drawCircle(Color.White, radius = 8f, center = ptPx, style = Stroke(width = 2.5f))

    val piTri = Path().apply {
        moveTo(piPx.x, piPx.y - 9f)
        lineTo(piPx.x - 8f, piPx.y + 7f)
        lineTo(piPx.x + 8f, piPx.y + 7f)
        close()
    }
    drawPath(piTri, color = CoordovaNavy)

    val navyPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#102B46")
        textSize = 24f
        isFakeBoldText = true
        isAntiAlias = true
    }
    val tealPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#18987F")
        textSize = 21f
        isFakeBoldText = true
        isAntiAlias = true
    }
    val slatePaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#334155")
        textSize = 20f
        isFakeBoldText = true
        isAntiAlias = true
    }

    val canvas = drawContext.canvas.nativeCanvas
    canvas.drawText("PC", pcPx.x - 38f, pcPx.y + 6f, navyPaint)
    canvas.drawText("PT", ptPx.x + 12f, ptPx.y + 6f, navyPaint)
    canvas.drawText(if (isPiClamped) "PI (clamped)" else "PI", piPx.x - 32f, piPx.y - 12f, navyPaint)

    val midDeflect = (ang1 + ang2) / 2.0
    canvas.drawText(
        "Δ",
        piPx.x + (piArcRadius + 16f) * cos(midDeflect).toFloat(),
        piPx.y + (piArcRadius + 14f) * sin(midDeflect).toFloat(),
        navyPaint
    )
    if (showTrueCenter) {
        canvas.drawText("O", centerPx.x + 10f, centerPx.y + 18f, slatePaint)
        canvas.drawText("Δ=${SurveyMath.formatFixedClean(deltaDeg, 2)}°", centerPx.x - 48f, centerPx.y - centerArcPx - 8f, tealPaint)
    }
    canvas.drawText("T=${SurveyMath.formatFixedClean(curve.tangentLength, 4)}m", (pcPx.x + piPx.x) * 0.5f - 95f, (pcPx.y + piPx.y) * 0.5f - 8f, navyPaint)
    canvas.drawText("LC=${SurveyMath.formatFixedClean(curve.longChord, 4)}m", chordMidPx.x - 65f, chordMidPx.y + 24f, slatePaint)
    canvas.drawText("L=${SurveyMath.formatFixedClean(curve.curveLength, 4)}m", arcMidPx.x + 12f, arcMidPx.y - 10f, tealPaint)
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawReportLevellingCanvas(result: LevellingResult) {
    val plottedPoints = result.points.filter {
        it.cumulativeDistance != null && it.cumulativeDistance.isFinite()
    }
    val native = drawContext.canvas.nativeCanvas

    if (plottedPoints.size < 2) {
        val dash = PathEffect.dashPathEffect(floatArrayOf(12f, 8f), 0f)
        drawRect(
            color = Color(0xFF94A3B8),
            topLeft = Offset(16f, 20f),
            size = androidx.compose.ui.geometry.Size(size.width - 32f, size.height - 40f),
            style = Stroke(width = 2f, pathEffect = dash)
        )
        val titlePaint = android.graphics.Paint().apply {
            color = android.graphics.Color.parseColor("#102B46")
            textSize = 28f
            textAlign = android.graphics.Paint.Align.CENTER
            isFakeBoldText = true
            isAntiAlias = true
        }
        val subPaint = android.graphics.Paint().apply {
            color = android.graphics.Color.parseColor("#64748B")
            textSize = 21f
            textAlign = android.graphics.Paint.Align.CENTER
            isAntiAlias = true
        }
        native.drawText("Profile Unavailable", size.width / 2f, size.height / 2f - 10f, titlePaint)
        native.drawText("Fewer than 2 points have valid chainages", size.width / 2f, size.height / 2f + 22f, subPaint)
        return
    }

    val adjByIndex = result.adjustment?.points?.associate { it.pointIndex to it.adjustedRl }.orEmpty()
    val padLeft = 82f
    val padRight = 28f
    val padTop = 26f
    val padBottom = 56f
    val plotW = max(1f, size.width - padLeft - padRight)
    val plotH = max(1f, size.height - padTop - padBottom)
    val plotBottom = padTop + plotH

    val minX = plottedPoints.minOf { it.cumulativeDistance!! }
    val maxX = plottedPoints.maxOf { it.cumulativeDistance!! }
    val xSpan = max(maxX - minX, 1e-6)

    val allRls = mutableListOf<Double>()
    plottedPoints.forEach { p ->
        allRls += p.reducedLevel
        adjByIndex[p.pointIndex]?.let { allRls += it }
    }
    val rawMinY = allRls.minOrNull() ?: result.startingRl
    val rawMaxY = allRls.maxOrNull() ?: result.startingRl
    val yRange = max(rawMaxY - rawMinY, 0.5)
    val minY = rawMinY - yRange * 0.14
    val maxY = rawMaxY + yRange * 0.14
    val ySpan = max(maxY - minY, 1e-6)

    fun toPx(dist: Double, rl: Double) = Offset(
        x = padLeft + ((dist - minX) / xSpan).toFloat() * plotW,
        y = plotBottom - ((rl - minY) / ySpan).toFloat() * plotH
    )

    val tickPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#64748B")
        textSize = 20f
        textAlign = android.graphics.Paint.Align.RIGHT
        typeface = android.graphics.Typeface.MONOSPACE
        isAntiAlias = true
    }
    for (i in 0..4) {
        val v = minY + (i / 4.0) * ySpan
        val gy = plotBottom - ((v - minY) / ySpan).toFloat() * plotH
        drawLine(Color(0xFFE2E8F0), Offset(padLeft, gy), Offset(padLeft + plotW, gy), strokeWidth = 1.5f)
        native.drawText(SurveyMath.formatFixedClean(v, 2), padLeft - 10f, gy + 6f, tickPaint)
    }

    drawLine(Color(0xFF94A3B8), Offset(padLeft, padTop), Offset(padLeft, plotBottom), strokeWidth = 2.5f)
    drawLine(Color(0xFF94A3B8), Offset(padLeft, plotBottom), Offset(padLeft + plotW, plotBottom), strokeWidth = 2.5f)

    val unadjPath = Path()
    plottedPoints.forEachIndexed { idx, p ->
        val pos = toPx(p.cumulativeDistance!!, p.reducedLevel)
        if (idx == 0) unadjPath.moveTo(pos.x, pos.y) else unadjPath.lineTo(pos.x, pos.y)
    }
    drawPath(unadjPath, color = CoordovaNavy, style = Stroke(width = 4.2f, cap = StrokeCap.Round))

    if (result.adjustment != null) {
        val adjPath = Path()
        plottedPoints.forEachIndexed { idx, p ->
            val rlAdj = adjByIndex[p.pointIndex] ?: p.reducedLevel
            val pos = toPx(p.cumulativeDistance!!, rlAdj)
            if (idx == 0) adjPath.moveTo(pos.x, pos.y) else adjPath.lineTo(pos.x, pos.y)
        }
        drawPath(
            path = adjPath,
            color = CoordovaTeal,
            style = Stroke(
                width = 3.8f,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f), 0f)
            )
        )
    }

    val ptPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#102B46")
        textSize = 20f
        textAlign = android.graphics.Paint.Align.CENTER
        isFakeBoldText = true
        isAntiAlias = true
    }
    val chPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#64748B")
        textSize = 18f
        textAlign = android.graphics.Paint.Align.CENTER
        typeface = android.graphics.Typeface.MONOSPACE
        isAntiAlias = true
    }
    val dropDash = PathEffect.dashPathEffect(floatArrayOf(6f, 6f), 0f)
    val stride = if (plottedPoints.size > 12) ((plottedPoints.size + 7) / 8) else 1

    plottedPoints.forEachIndexed { idx, pt ->
        val pos = toPx(pt.cumulativeDistance!!, pt.reducedLevel)
        drawLine(Color(0xFFCBD5E1), pos, Offset(pos.x, plotBottom), strokeWidth = 1.6f, pathEffect = dropDash)
        val fill = when {
            pt.isStartingBenchmark || pt.isClosingPoint -> CoordovaNavy
            pt.isTurningPoint -> CoordovaTeal
            else -> Color.White
        }
        val radius = if (pt.isTurningPoint || pt.isStartingBenchmark || pt.isClosingPoint) 7f else 5.5f
        drawCircle(fill, radius = radius, center = pos)
        drawCircle(if (pt.isTurningPoint) CoordovaTealDark else CoordovaNavy, radius = radius, center = pos, style = Stroke(width = 2.5f))

        if (idx == 0 || idx == plottedPoints.lastIndex || idx % stride == 0) {
            native.drawText(pt.pointId, pos.x, pos.y - 12f, ptPaint)
            native.drawText(SurveyMath.formatFixedClean(pt.cumulativeDistance, 1), pos.x, plotBottom + 24f, chPaint)
        }
    }

    val axisLbl = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#475569")
        textSize = 19f
        textAlign = android.graphics.Paint.Align.CENTER
        isFakeBoldText = true
        isAntiAlias = true
    }
    native.drawText(
        "Chainage (${result.unit.symbol}): ${SurveyMath.formatFixedClean(minX, 2)} – ${SurveyMath.formatFixedClean(maxX, 2)}",
        padLeft + plotW / 2f,
        size.height - 4f,
        axisLbl
    )
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawReportSettingOutCanvas(
    diag: SettingOutReportDiagramData
) {
    val r = diag.result
    val w = size.width
    val h = size.height
    val native = drawContext.canvas.nativeCanvas
    val isCoincident = r.isCoincidentZeroDistance

    // Subtle schematic grid
    for (i in 1..4) {
        val gx = w * i / 5f
        val gy = h * i / 5f
        drawLine(Color(0xFFE2E8F0), Offset(gx, 0f), Offset(gx, h), strokeWidth = 1f)
        drawLine(Color(0xFFE2E8F0), Offset(0f, gy), Offset(w, gy), strokeWidth = 1f)
    }

    // North Arrow badge (Top-Right)
    val naX = w - 24f
    val naY = 24f
    drawCircle(Color.White, radius = 15f, center = Offset(naX, naY))
    drawCircle(Color(0xFFCBD5E1), radius = 15f, center = Offset(naX, naY), style = Stroke(width = 1.5f))
    drawLine(CoordovaNavy, Offset(naX, naY + 9f), Offset(naX, naY - 8f), strokeWidth = 2.5f)
    val naTri = Path().apply {
        moveTo(naX, naY - 11f)
        lineTo(naX - 4.5f, naY - 2f)
        lineTo(naX + 4.5f, naY - 2f)
        close()
    }
    drawPath(naTri, color = CoordovaNavy)
    val naLblPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#102B46")
        textSize = 18f
        textAlign = android.graphics.Paint.Align.CENTER
        typeface = android.graphics.Typeface.create(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD)
        isAntiAlias = true
    }
    native.drawText("N", naX, naY + 28f, naLblPaint)

    val rawPts = mutableListOf(
        r.station.easting to r.station.northing,
        r.target.easting to r.target.northing
    )
    r.backsightPoint?.let { bs -> rawPts += bs.easting to bs.northing }
    val minE = rawPts.minOf { it.first }
    val maxE = rawPts.maxOf { it.first }
    val minN = rawPts.minOf { it.second }
    val maxN = rawPts.maxOf { it.second }
    val span = max(max(maxE - minE, maxN - minN), 1.0)
    val padX = 64f
    val padY = 48f
    val scale = min((w - padX * 2f) / span, (h - padY * 2f) / span)
    val centerE = (minE + maxE) * 0.5
    val centerN = (minN + maxN) * 0.5
    val plotCenterY = (h - 18f) * 0.5f

    fun toPt(e: Double, n: Double): Offset = Offset(
        x = (w * 0.5 + (e - centerE) * scale).toFloat(),
        y = (plotCenterY - (n - centerN) * scale).toFloat()
    )

    val stnPos = if (isCoincident && r.backsightPoint == null) {
        Offset(w * 0.5f, plotCenterY)
    } else {
        toPt(r.station.easting, r.station.northing)
    }
    val tgtPos = if (isCoincident) stnPos else toPt(r.target.easting, r.target.northing)

    val dash4 = PathEffect.dashPathEffect(floatArrayOf(8f, 6f), 0f)
    val northRayEndY = max(20f, stnPos.y - 76f)
    drawLine(Color(0xFF94A3B8), stnPos, Offset(stnPos.x, northRayEndY), strokeWidth = 2f, pathEffect = dash4)
    val mutedMonoPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#64748B")
        textSize = 17f
        typeface = android.graphics.Typeface.MONOSPACE
        isAntiAlias = true
    }
    native.drawText("0° N", stnPos.x + 8f, northRayEndY + 12f, mutedMonoPaint)

    val tealMonoPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#18987F")
        textSize = 19f
        typeface = android.graphics.Typeface.create(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD)
        isAntiAlias = true
    }

    val orientDash = PathEffect.dashPathEffect(floatArrayOf(10f, 6f), 0f)
    if (r.backsightPoint != null) {
        val bsPos = toPt(r.backsightPoint.easting, r.backsightPoint.northing)
        drawLine(CoordovaTeal, stnPos, bsPos, strokeWidth = 2.6f, pathEffect = orientDash)
        drawRect(
            color = CoordovaTeal,
            topLeft = Offset(bsPos.x - 5.5f, bsPos.y - 5.5f),
            size = androidx.compose.ui.geometry.Size(11f, 11f)
        )
        native.drawText(r.backsightPoint.pointId, bsPos.x + 9f, bsPos.y - 8f, tealMonoPaint)
    } else if (r.orientationBearingDegrees != null) {
        val refRad = SurveyMath.degToRad(r.orientationBearingDegrees)
        val rayLen = min(w, h) * 0.30f
        val rx = stnPos.x + rayLen * sin(refRad).toFloat()
        val ry = stnPos.y - rayLen * cos(refRad).toFloat()
        drawLine(CoordovaTeal, stnPos, Offset(rx, ry), strokeWidth = 2.6f, pathEffect = orientDash)
        native.drawText("Ref ${SurveyMath.formatFixedClean(r.orientationBearingDegrees, 2)}°", rx + 8f, ry, tealMonoPaint)
    }

    fun drawClockwiseArc(radius: Float, startDeg: Double, sweepDeg: Double, color: Color, width: Float, dashed: Boolean): Offset? {
        if (!sweepDeg.isFinite() || sweepDeg <= 0.01) return null
        val steps = 28
        val p = Path()
        for (i in 0..steps) {
            val deg = startDeg + (sweepDeg * i) / steps
            val rad = SurveyMath.degToRad(deg)
            val ax = stnPos.x + radius * sin(rad).toFloat()
            val ay = stnPos.y - radius * cos(rad).toFloat()
            if (i == 0) p.moveTo(ax, ay) else p.lineTo(ax, ay)
        }
        drawPath(
            path = p,
            color = color,
            style = Stroke(width = width, pathEffect = if (dashed) PathEffect.dashPathEffect(floatArrayOf(6f, 5f), 0f) else null)
        )
        val midRad = SurveyMath.degToRad(startDeg + sweepDeg * 0.5)
        return Offset(
            stnPos.x + (radius + 18f) * sin(midRad).toFloat(),
            stnPos.y - (radius + 18f) * cos(midRad).toFloat()
        )
    }

    val vecLen = hypot((tgtPos.x - stnPos.x).toDouble(), (tgtPos.y - stnPos.y).toDouble()).toFloat()
    if (!isCoincident && r.targetBearingDegrees != null) {
        drawClockwiseArc(
            radius = min(46f, max(24f, vecLen * 0.28f)),
            startDeg = 0.0,
            sweepDeg = r.targetBearingDegrees,
            color = Color(0xFF94A3B8),
            width = 2f,
            dashed = true
        )
    }

    val turn = r.turn
    if (!isCoincident && turn != null && r.orientationBearingDegrees != null && !turn.isAlignedZero) {
        val isShortCcw = turn.shortestTurnDirection == SettingOutTurnDirection.COUNTERCLOCKWISE
        val startBearing = if (isShortCcw) turn.targetBearingDegrees else r.orientationBearingDegrees
        val midPos = drawClockwiseArc(
            radius = min(70f, max(36f, vecLen * 0.42f)),
            startDeg = startBearing,
            sweepDeg = turn.shortestTurnDegrees,
            color = Color(0xFFD97706),
            width = 3.2f,
            dashed = false
        )
        if (midPos != null) {
            val prefix = when (turn.shortestTurnDirection) {
                SettingOutTurnDirection.CLOCKWISE -> "R "
                SettingOutTurnDirection.COUNTERCLOCKWISE -> "L "
                else -> ""
            }
            val amberPaint = android.graphics.Paint().apply {
                color = android.graphics.Color.parseColor("#B45309")
                textSize = 18f
                textAlign = android.graphics.Paint.Align.CENTER
                typeface = android.graphics.Typeface.create(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD)
                isAntiAlias = true
            }
            native.drawText("$prefix${SurveyMath.formatFixedClean(turn.shortestTurnDegrees, 2)}°", midPos.x, midPos.y, amberPaint)
        }
    }

    val navyMonoPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#102B46")
        textSize = 20f
        typeface = android.graphics.Typeface.create(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD)
        isAntiAlias = true
    }

    if (!isCoincident) {
        drawLine(CoordovaNavy, stnPos, tgtPos, strokeWidth = 4.2f, cap = StrokeCap.Round)
        val dx = tgtPos.x - stnPos.x
        val dy = tgtPos.y - stnPos.y
        val len = hypot(dx.toDouble(), dy.toDouble()).toFloat().coerceAtLeast(1f)
        val ux = dx / len
        val uy = dy / len
        val tipX = tgtPos.x - ux * 8f
        val tipY = tgtPos.y - uy * 8f
        val arrowPath = Path().apply {
            moveTo(tipX, tipY)
            lineTo(tipX - ux * 14f - uy * 6.5f, tipY - uy * 14f + ux * 6.5f)
            lineTo(tipX - ux * 14f + uy * 6.5f, tipY - uy * 14f - ux * 6.5f)
            close()
        }
        drawPath(arrowPath, color = CoordovaNavy)

        val midV = Offset((stnPos.x + tgtPos.x) * 0.5f, (stnPos.y + tgtPos.y) * 0.5f)
        val distLbl = "${SurveyMath.formatFixedClean(r.horizontalDistance, 4)} m"
        val distPaint = android.graphics.Paint().apply {
            color = android.graphics.Color.parseColor("#102B46")
            textSize = 18f
            textAlign = android.graphics.Paint.Align.CENTER
            typeface = android.graphics.Typeface.create(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD)
            isAntiAlias = true
        }
        native.drawText(distLbl, midV.x, midV.y - 12f, distPaint)

        drawCircle(CoordovaTeal, radius = 7.5f, center = tgtPos)
        drawCircle(Color.White, radius = 7.5f, center = tgtPos, style = Stroke(width = 2.4f))
        navyMonoPaint.textAlign = if (tgtPos.x >= stnPos.x) android.graphics.Paint.Align.LEFT else android.graphics.Paint.Align.RIGHT
        native.drawText(
            r.target.pointId,
            tgtPos.x + if (tgtPos.x >= stnPos.x) 11f else -11f,
            tgtPos.y + if (tgtPos.y >= stnPos.y) 18f else -8f,
            navyMonoPaint
        )
    } else {
        drawCircle(
            color = Color(0xFFD97706),
            radius = 18f,
            center = stnPos,
            style = Stroke(width = 2.8f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 5f), 0f))
        )
        val coinPaint = android.graphics.Paint().apply {
            color = android.graphics.Color.parseColor("#B45309")
            textSize = 19f
            textAlign = android.graphics.Paint.Align.CENTER
            isFakeBoldText = true
            isAntiAlias = true
        }
        native.drawText("Coincident (${r.station.pointId} = ${r.target.pointId} · D = 0 m)", stnPos.x, stnPos.y + 34f, coinPaint)
    }

    drawCircle(CoordovaNavy, radius = 7.5f, center = stnPos)
    drawCircle(Color.White, radius = 7.5f, center = stnPos, style = Stroke(width = 2.4f))
    navyMonoPaint.textAlign = if (tgtPos.x >= stnPos.x) android.graphics.Paint.Align.RIGHT else android.graphics.Paint.Align.LEFT
    native.drawText(
        r.station.pointId,
        stnPos.x + if (tgtPos.x >= stnPos.x) -11f else 11f,
        stnPos.y + 18f,
        navyMonoPaint
    )

    val footPaint = android.graphics.Paint().apply {
        color = android.graphics.Color.parseColor("#64748B")
        textSize = 16.5f
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
    }
    native.drawText(
        "Station: ${r.station.pointId} | Target: ${r.target.pointId} | Schematic diagram — not to scale",
        w * 0.5f,
        h - 4f,
        footPaint
    )
}
