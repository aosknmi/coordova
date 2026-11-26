package com.coordova.app.ui.levelling

import android.graphics.Paint
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyProjectRecord
import com.coordova.app.domain.surveying.LevellingClosureStatus
import com.coordova.app.domain.surveying.LevellingInput
import com.coordova.app.domain.surveying.LevellingMath
import com.coordova.app.domain.surveying.LevellingMethod
import com.coordova.app.domain.surveying.LevellingObservationType
import com.coordova.app.domain.surveying.LevellingPersistence
import com.coordova.app.domain.surveying.LevellingResult
import com.coordova.app.domain.surveying.LevellingUnit
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark
import kotlin.math.max

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LevellingScreen(
    viewModel: LevellingViewModel = viewModel(),
    coordPrecision: Int = 4,
    distPrecision: Int = 3,
    projects: List<SurveyProjectRecord> = emptyList(),
    activeProjectId: String = "default-field-survey",
    savedRecords: List<SavedProjectRecord> = emptyList(),
    onSaveLevelling: ((projectId: String, title: String, input: LevellingInput, result: LevellingResult, adjustmentTolerance: Double?) -> SavedProjectRecord?)? = null,
    onUpdateLevelling: ((recordId: String, projectId: String, title: String, input: LevellingInput, result: LevellingResult, adjustmentTolerance: Double?) -> SavedProjectRecord?)? = null,
    onDeleteRecord: ((String) -> Unit)? = null,
    onBack: (() -> Unit)? = null
) {
    val state = viewModel.uiState
    val result = state.result
    val formatted = remember(result, coordPrecision, distPrecision) {
        result?.let {
            LevellingMath.formatLevellingResult(
                result = it,
                rlPrecision = coordPrecision,
                readingPrecision = 3,
                distancePrecision = distPrecision,
                correctionPrecision = max(coordPrecision, 4)
            )
        }
    }
    val unitSym = state.unit.symbol
    val isHiMethod = state.method == LevellingMethod.HI
    var showConfirmClearDialog by remember { mutableStateOf(false) }

    val savedLevellingRecords = remember(savedRecords) {
        savedRecords.filter { it.type == "LEVELLING" }
    }

    var saveName by remember { mutableStateOf(state.runName.ifBlank { "Levelling Computation" }) }
    var saveProjectId by remember {
        mutableStateOf(
            state.activeRecordProjectId
                ?: projects.firstOrNull { it.id == activeProjectId }?.id
                ?: projects.firstOrNull()?.id
                ?: activeProjectId
        )
    }
    var projectMenuExpanded by remember { mutableStateOf(false) }
    var saveNotice by remember { mutableStateOf<String?>(null) }
    var saveError by remember { mutableStateOf<String?>(null) }
    var showConfirmUpdateDialog by remember { mutableStateOf(false) }
    var showConfirmDeleteDialog by remember { mutableStateOf(false) }

    LaunchedEffect(state.activeRecordId, state.activeRecordTitle, state.activeRecordProjectId) {
        if (state.activeRecordId != null) {
            saveName = state.activeRecordTitle ?: state.runName
            state.activeRecordProjectId?.let { recProj ->
                if (projects.isEmpty() || projects.any { it.id == recProj }) {
                    saveProjectId = recProj
                }
            }
            saveNotice = null
            saveError = null
        } else if (saveName.isBlank() && state.runName.isNotBlank()) {
            saveName = state.runName
        }
    }

    LaunchedEffect(activeProjectId, state.activeRecordId) {
        if (state.activeRecordId == null) {
            saveProjectId = activeProjectId
        }
    }

    fun resolveProjectName(projId: String): String =
        projects.firstOrNull { it.id == projId }?.name ?: "Default Field Survey"

    fun resolveProjectId(): String =
        when {
            projects.any { it.id == saveProjectId } -> saveProjectId
            projects.any { it.id == activeProjectId } -> activeProjectId
            projects.isNotEmpty() -> projects.first().id
            else -> saveProjectId
        }

    fun prepareSavePayload(): Triple<LevellingInput, LevellingResult, Double?>? {
        val cleanName = saveName.trim().ifEmpty { state.runName.trim() }
        if (cleanName.isEmpty()) {
            saveError = "Please enter a computation name before saving."
            saveNotice = null
            return null
        }
        val strict = viewModel.buildStrictValidatedPayload(cleanName)
        if (strict == null) {
            saveError = viewModel.uiState.errorMessage
                ?: "Complete a valid levelling computation before saving."
            saveNotice = null
            return null
        }
        return strict
    }

    if (showConfirmClearDialog) {
        AlertDialog(
            onDismissRequest = { showConfirmClearDialog = false },
            title = {
                Text(
                    text = "Clear All Observations?",
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
            },
            text = {
                Text("Remove all ${state.rows.size} entered field-book observations and clear computed Reduced Levels?")
            },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmClearDialog = false
                        viewModel.clearObservations()
                        saveNotice = null
                        saveError = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaError)
                ) {
                    Text("Confirm Clear")
                }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmClearDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }

    if (showConfirmUpdateDialog && state.activeRecordId != null) {
        val targetName = state.activeRecordTitle ?: state.runName
        val targetProjectName = resolveProjectName(resolveProjectId())
        AlertDialog(
            onDismissRequest = { showConfirmUpdateDialog = false },
            title = {
                Text(
                    text = "Overwrite Saved Computation?",
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
            },
            text = {
                Text(
                    text = "Update \"$targetName\" in $targetProjectName? This replaces the stored levelling inputs and results and updates its modification timestamp. Use \"Save as New\" to keep the original record."
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmUpdateDialog = false
                        val payload = prepareSavePayload() ?: return@Button
                        val targetId = state.activeRecordId ?: return@Button
                        val targetProj = resolveProjectId()
                        val updated = onUpdateLevelling?.invoke(
                            targetId,
                            targetProj,
                            payload.first.runName,
                            payload.first,
                            payload.second,
                            payload.third
                        )
                        if (updated != null) {
                            viewModel.markSavedRecord(updated)
                            saveName = updated.title
                            saveError = null
                            saveNotice = "Updated \"${updated.title}\" in ${resolveProjectName(targetProj)}."
                        } else {
                            saveError = "Original saved record was not found. Use Save as New instead."
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark)
                ) {
                    Text("Confirm Overwrite")
                }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmUpdateDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }

    if (showConfirmDeleteDialog && state.activeRecordId != null) {
        val targetName = state.activeRecordTitle ?: state.runName
        AlertDialog(
            onDismissRequest = { showConfirmDeleteDialog = false },
            title = {
                Text(
                    text = "Delete Saved Levelling Run?",
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
            },
            text = {
                Text("Permanently remove \"$targetName\" from offline project storage?")
            },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmDeleteDialog = false
                        val targetId = state.activeRecordId ?: return@Button
                        onDeleteRecord?.invoke(targetId)
                        viewModel.clearActiveRecordBinding()
                        saveError = null
                        saveNotice = "Deleted saved computation \"$targetName\"."
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaError)
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmDeleteDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 12,
            categoryLabel = "Advanced Surveying",
            title = "Levelling Computation",
            description = "Height of Instrument (HI) & Rise and Fall reduction, arithmetic checks, closing misclosure, and adjustment.",
            onBack = onBack
        )

        // Loaded Saved Record Banner
        if (state.activeRecordId != null) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = if (state.hasUnsavedChanges) Color(0xFFFFFBEB) else Color(0xFFE9F8F5),
                border = BorderStroke(
                    1.dp,
                    if (state.hasUnsavedChanges) Color(0xFFFCD34D) else CoordovaTeal.copy(alpha = 0.45f)
                ),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = if (state.hasUnsavedChanges) Icons.Outlined.WarningAmber else Icons.Outlined.CheckCircle,
                            contentDescription = null,
                            tint = if (state.hasUnsavedChanges) Color(0xFFB45309) else CoordovaTealDark,
                            modifier = Modifier.size(18.dp)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "Loaded: ${state.activeRecordTitle ?: state.runName}",
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = CoordovaNavy
                                )
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = if (state.hasUnsavedChanges) Color(0xFFFEF3C7) else Color(0xFFD1FAE5)
                                ) {
                                    Text(
                                        text = if (state.hasUnsavedChanges) "Unsaved Edits" else "Synced",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.SemiBold,
                                        color = if (state.hasUnsavedChanges) Color(0xFF92400E) else Color(0xFF065F46),
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                            }
                            Text(
                                text = buildString {
                                    append("Project: ${resolveProjectName(state.activeRecordProjectId ?: activeProjectId)}")
                                    state.activeRecordCreatedAtMillis?.let {
                                        append(" · Created ${SurveyReportGenerator.formatDateTimeDisplay(it)}")
                                    }
                                    val upd = state.activeRecordUpdatedAtMillis
                                    val crt = state.activeRecordCreatedAtMillis
                                    if (upd != null && crt != null && upd != crt) {
                                        append(" · Modified ${SurveyReportGenerator.formatDateTimeDisplay(upd)}")
                                    }
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = CoordovaCharcoal
                            )
                        }
                    }
                    TextButton(onClick = {
                        viewModel.clearActiveRecordBinding()
                        saveNotice = "Detached from saved record. Saving now will create a new record."
                        saveError = null
                    }) {
                        Text("New Copy", color = CoordovaTealDark, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        // Quick-Load Strip of Saved Levelling Runs
        if (savedLevellingRecords.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.FolderOpen,
                            contentDescription = null,
                            tint = CoordovaTealDark,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Saved Levelling Runs (${savedLevellingRecords.size})",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                    }
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        savedLevellingRecords.take(12).forEach { rec ->
                            val isSelected = state.activeRecordId == rec.id
                            val parsed = remember(rec.id, rec.payloadJson) {
                                LevellingPersistence.deserializePayload(rec.payloadJson)
                            }
                            Surface(
                                onClick = {
                                    if (viewModel.loadSavedRecord(rec)) {
                                        saveName = rec.title
                                        saveProjectId = rec.projectId
                                        saveNotice = null
                                        saveError = null
                                    }
                                },
                                shape = RoundedCornerShape(12.dp),
                                color = if (isSelected) Color(0xFFE9F8F5) else Color(0xFFF8FAFC),
                                border = BorderStroke(
                                    1.dp,
                                    if (isSelected) CoordovaTeal else Color(0xFFE2E8F0)
                                )
                            ) {
                                Column(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                                    Text(
                                        text = rec.title,
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = parsed?.let {
                                            "${if (it.result.method == LevellingMethod.RISE_AND_FALL) "R&F" else "HI"} · " +
                                                "${it.result.setupCount} setups · " +
                                                "Close ${SurveyMath.formatFixedClean(it.result.closure.computedClosingRl, coordPrecision)} ${it.result.unit.symbol}"
                                        } ?: rec.summary,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = CoordovaMuted
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // =====================================================================
        // SECTION 1: COMPUTATION SETUP
        // =====================================================================
        SectionCard(
            title = "1. Computation Setup",
            subtitle = "Method, linear units, benchmark datum, and optional closure target"
        ) {
            Text(
                text = "Reduction Method",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = CoordovaNavy
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                FilterChip(
                    selected = isHiMethod,
                    onClick = { viewModel.selectMethod(LevellingMethod.HI) },
                    label = { Text("Height of Instrument (HI)") }
                )
                FilterChip(
                    selected = !isHiMethod,
                    onClick = { viewModel.selectMethod(LevellingMethod.RISE_AND_FALL) },
                    label = { Text("Rise and Fall") }
                )
            }

            Text(
                text = "Units",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = CoordovaNavy
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = state.unit == LevellingUnit.METRES,
                    onClick = { viewModel.selectUnit(LevellingUnit.METRES) },
                    label = { Text("Metres (m)") }
                )
                FilterChip(
                    selected = state.unit == LevellingUnit.FEET,
                    onClick = { viewModel.selectUnit(LevellingUnit.FEET) },
                    label = { Text("Feet (ft)") }
                )
            }

            OutlinedTextField(
                value = state.runName,
                onValueChange = viewModel::updateRunName,
                label = { Text("Run Name (Optional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = state.benchmarkId,
                    onValueChange = viewModel::updateBenchmarkId,
                    label = { Text("Starting BM ID *") },
                    isError = state.fieldErrors.containsKey("benchmarkId"),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = state.startingRl,
                    onValueChange = viewModel::updateStartingRl,
                    label = { Text("Starting RL ($unitSym) *") },
                    isError = state.fieldErrors.containsKey("startingRl"),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
            }

            OutlinedTextField(
                value = state.benchmarkDescription,
                onValueChange = viewModel::updateBenchmarkDescription,
                label = { Text("Benchmark Description (Optional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = state.closingBenchmarkId,
                    onValueChange = viewModel::updateClosingBenchmarkId,
                    label = { Text("Closing BM ID (Opt.)") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = state.knownClosingRl,
                    onValueChange = viewModel::updateKnownClosingRl,
                    label = { Text("Known Closing RL ($unitSym)") },
                    isError = state.fieldErrors.containsKey("knownClosingRl"),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = state.totalLevellingLength,
                    onValueChange = viewModel::updateTotalLevellingLength,
                    label = { Text("Total Length ($unitSym, Opt.)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = state.arithmeticTolerance,
                    onValueChange = viewModel::updateArithmeticTolerance,
                    label = { Text("Arith. Tol. ($unitSym)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
            }

            Text(
                text = "Allowable Misclosure Spec (Optional)",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = CoordovaNavy
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                LevellingToleranceMode.entries.forEach { mode ->
                    FilterChip(
                        selected = state.toleranceMode == mode,
                        onClick = { viewModel.selectToleranceMode(mode) },
                        label = { Text(mode.label) }
                    )
                }
            }

            if (state.toleranceMode != LevellingToleranceMode.NONE) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = state.toleranceValue,
                        onValueChange = viewModel::updateToleranceValue,
                        label = {
                            Text(
                                if (state.toleranceMode == LevellingToleranceMode.FIXED) {
                                    "Max Error ($unitSym)"
                                } else {
                                    "Coefficient k ($unitSym)"
                                }
                            )
                        },
                        isError = state.fieldErrors.containsKey("toleranceValue"),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    if (state.toleranceMode == LevellingToleranceMode.K_SQRT_DIST) {
                        OutlinedTextField(
                            value = state.toleranceDistKm,
                            onValueChange = viewModel::updateToleranceDistKm,
                            label = { Text("Dist K (km, Opt.)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }

        // =====================================================================
        // SECTION 2: DIGITAL LEVELLING FIELD BOOK (EDITABLE)
        // =====================================================================
        SectionCard(
            title = "2. Observation Field Book",
            subtitle = "Add, edit, or remove BS / IS / FS readings and manage turning points"
        ) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                OutlinedButton(onClick = { viewModel.appendRow(LevellingObservationType.BS) }) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("BS")
                }
                OutlinedButton(onClick = { viewModel.appendRow(LevellingObservationType.IS) }) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("IS")
                }
                OutlinedButton(onClick = { viewModel.appendRow(LevellingObservationType.FS) }) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("FS")
                }
                OutlinedButton(onClick = { viewModel.addTurningPointAndSetup() }) {
                    Icon(Icons.Outlined.SwapHoriz, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("TP + Next Setup")
                }
            }

            if (state.rows.isEmpty()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color(0xFFF8FAFC),
                    border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "No Field Book Observations",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                        Text(
                            text = "Begin each setup with a Back Sight (BS) on your benchmark, add Intermediate Sights (IS), and close with a Fore Sight (FS).",
                            style = MaterialTheme.typography.bodySmall,
                            color = CoordovaMuted,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            } else {
                state.rows.forEachIndexed { idx, row ->
                    val meta = state.rowMetas.getOrNull(idx)
                    val computedPt = if (result != null && meta?.computedPointIndex != null) {
                        result.points.getOrNull(meta.computedPointIndex)
                    } else null
                    val isTp = meta?.isTurningPointFs == true || meta?.isTurningPointBs == true

                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (isTp) Color(0xFFE9F8F5) else Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, if (isTp) CoordovaTeal.copy(alpha = 0.6f) else Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Row ${idx + 1} · Setup ${meta?.setupNumber ?: 1} (${row.observationType.name})",
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy
                                    )
                                    if (meta != null) {
                                        Text(
                                            text = meta.roleRemark,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = CoordovaTealDark
                                        )
                                    }
                                }
                                IconButton(onClick = { viewModel.removeRow(row.id) }) {
                                    Icon(
                                        imageVector = Icons.Outlined.Delete,
                                        contentDescription = "Remove observation",
                                        tint = CoordovaMuted
                                    )
                                }
                            }

                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                LevellingObservationType.entries.forEach { obsType ->
                                    FilterChip(
                                        selected = row.observationType == obsType,
                                        onClick = {
                                            viewModel.updateRow(row.id, observationType = obsType)
                                        },
                                        label = { Text(obsType.name) }
                                    )
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedTextField(
                                    value = row.pointId,
                                    onValueChange = { viewModel.updateRow(row.id, pointId = it) },
                                    label = { Text("Point ID") },
                                    isError = state.fieldErrors.containsKey("row:${row.id}:pointId"),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = row.staffReading,
                                    onValueChange = { viewModel.updateRow(row.id, staffReading = it) },
                                    label = { Text("${row.observationType.name} ($unitSym)") },
                                    isError = state.fieldErrors.containsKey("row:${row.id}:staffReading"),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedTextField(
                                    value = row.chainage,
                                    onValueChange = { viewModel.updateRow(row.id, chainage = it) },
                                    label = { Text("Chainage ($unitSym)") },
                                    isError = state.fieldErrors.containsKey("row:${row.id}:chainage"),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = row.sightDistance,
                                    onValueChange = { viewModel.updateRow(row.id, sightDistance = it) },
                                    label = { Text("Sight Dist. ($unitSym)") },
                                    isError = state.fieldErrors.containsKey("row:${row.id}:sightDistance"),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }

                            OutlinedTextField(
                                value = row.description,
                                onValueChange = { viewModel.updateRow(row.id, description = it) },
                                label = { Text("Description") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )

                            if (computedPt != null) {
                                HorizontalDivider(color = Color(0xFFE2E8F0))
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Text(
                                        text = "RL: ${SurveyMath.formatFixedClean(computedPt.reducedLevel, coordPrecision)} $unitSym",
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        fontFamily = FontFamily.Monospace,
                                        color = CoordovaNavy
                                    )
                                    computedPt.heightOfInstrument?.let { hi ->
                                        if (isHiMethod) {
                                            Text(
                                                text = "HI: ${SurveyMath.formatFixedClean(hi, coordPrecision)}",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontFamily = FontFamily.Monospace,
                                                color = CoordovaTealDark
                                            )
                                        }
                                    }
                                    computedPt.rise?.let { riseVal ->
                                        if (!isHiMethod && row.observationType != LevellingObservationType.BS) {
                                            Text(
                                                text = "Rise: +${SurveyMath.formatFixedClean(riseVal, 3)}",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontFamily = FontFamily.Monospace,
                                                color = CoordovaTealDark
                                            )
                                        }
                                    }
                                    computedPt.fall?.let { fallVal ->
                                        if (!isHiMethod && row.observationType != LevellingObservationType.BS) {
                                            Text(
                                                text = "Fall: -${SurveyMath.formatFixedClean(fallVal, 3)}",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontFamily = FontFamily.Monospace,
                                                color = Color(0xFFB45309)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (state.errorMessage != null) {
                StatusBanner(
                    isError = true,
                    title = "Validation Error",
                    message = state.errorMessage
                )
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = { viewModel.calculate() },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                ) {
                    Icon(Icons.Outlined.Calculate, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Compute RLs")
                }
                OutlinedButton(onClick = { viewModel.resetSample() }) {
                    Icon(Icons.Outlined.RestartAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Reset Sample")
                }
                OutlinedButton(
                    onClick = {
                        if (state.rows.isEmpty()) viewModel.clearObservations()
                        else showConfirmClearDialog = true
                    }
                ) {
                    Icon(Icons.Outlined.ClearAll, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Clear")
                }
            }
        }

        // =====================================================================
        // SECTION 3, 4 & 5: RESULTS, ARITHMETIC CHECKS, CLOSURE & ADJUSTMENT
        // =====================================================================
        if (result != null && formatted != null) {
            SectionCard(
                title = "3. Computation Results — ${formatted.methodLabel}",
                subtitle = "${result.setupCount} setup(s) · ${result.groundPointCount} unique ground points · ${result.observationCount} observations"
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    MetricBox("Starting RL", "${formatted.startingRl} $unitSym", Modifier.weight(1f))
                    MetricBox("Closing RL", "${formatted.finalRl} $unitSym", Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    MetricBox("Σ BS", "${formatted.sumBackSights} $unitSym", Modifier.weight(1f))
                    MetricBox("Σ FS", "${formatted.sumForeSights} $unitSym", Modifier.weight(1f))
                }
                if (!isHiMethod) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        MetricBox("Σ Rise", "${formatted.sumRises ?: "0.000"} $unitSym", Modifier.weight(1f))
                        MetricBox("Σ Fall", "${formatted.sumFalls ?: "0.000"} $unitSym", Modifier.weight(1f))
                    }
                }

                // Horizontally scrollable Reduced Level Table (1 row per unique ground point)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                ) {
                    Column(
                        modifier = Modifier
                            .background(Color(0xFFF8FAFC), RoundedCornerShape(10.dp))
                            .padding(8.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .background(CoordovaNavy, RoundedCornerShape(6.dp))
                                .padding(vertical = 8.dp, horizontal = 8.dp)
                        ) {
                            TableCell("Point", 76.dp, Color.White, FontWeight.Bold)
                            TableCell("Role", 62.dp, Color.White, FontWeight.Bold)
                            TableCell("BS", 64.dp, Color.White, FontWeight.Bold)
                            TableCell("IS", 64.dp, Color.White, FontWeight.Bold)
                            TableCell("FS", 64.dp, Color.White, FontWeight.Bold)
                            if (isHiMethod) {
                                TableCell("HI", 80.dp, Color.White, FontWeight.Bold)
                            } else {
                                TableCell("Rise", 64.dp, Color.White, FontWeight.Bold)
                                TableCell("Fall", 64.dp, Color.White, FontWeight.Bold)
                            }
                            TableCell("Unadj. RL", 88.dp, Color.White, FontWeight.Bold)
                            if (result.adjustment != null) {
                                TableCell("Corr.", 76.dp, Color.White, FontWeight.Bold)
                                TableCell("Adj. RL", 88.dp, Color.White, FontWeight.Bold)
                            }
                        }

                        formatted.points.forEachIndexed { idx, pt ->
                            val rawPt = result.points[idx]
                            val rowBg = if (rawPt.isTurningPoint) Color(0xFFE9F8F5) else Color.White
                            Row(
                                modifier = Modifier
                                    .background(rowBg)
                                    .padding(vertical = 7.dp, horizontal = 8.dp)
                            ) {
                                TableCell(pt.pointId, 76.dp, CoordovaNavy, FontWeight.Bold)
                                TableCell(pt.roleLabel, 62.dp, CoordovaMuted)
                                TableCell(pt.backSight, 64.dp, CoordovaCharcoal)
                                TableCell(pt.intermediateSight, 64.dp, CoordovaCharcoal)
                                TableCell(pt.foreSight, 64.dp, CoordovaCharcoal)
                                if (isHiMethod) {
                                    TableCell(pt.heightOfInstrument, 80.dp, CoordovaNavy, FontWeight.SemiBold)
                                } else {
                                    TableCell(pt.rise, 64.dp, CoordovaTealDark)
                                    TableCell(pt.fall, 64.dp, Color(0xFFB45309))
                                }
                                TableCell(pt.reducedLevel, 88.dp, CoordovaNavy, FontWeight.Bold)
                                if (result.adjustment != null) {
                                    TableCell(pt.correction, 76.dp, CoordovaTealDark)
                                    TableCell(pt.adjustedRl, 88.dp, CoordovaNavy, FontWeight.Bold)
                                }
                            }
                            HorizontalDivider(color = Color(0xFFE2E8F0))
                        }
                    }
                }

                result.warnings.forEach { warn ->
                    StatusBanner(
                        isWarning = true,
                        title = warn.code,
                        message = warn.message
                    )
                }

                // Optional Levelling Profile Canvas (plots only points with valid chainages)
                LevellingProfileCanvas(result = result)
            }

            // =================================================================
            // SECTION 4: ARITHMETIC CHECKS
            // =================================================================
            val arith = result.arithmeticCheck
            SectionCard(
                title = "4. Arithmetic Checks",
                subtitle = arith.primaryCheckFormula
            ) {
                StatusBanner(
                    isSuccess = arith.passed,
                    isError = !arith.passed,
                    title = if (arith.passed) "Arithmetic Check Passed" else "Arithmetic Check Failed",
                    message = "Residual ${formatted.arithmeticResidual} $unitSym vs tolerance ${arith.tolerance} $unitSym"
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    MetricBox("ΣBS − ΣFS", "${formatted.bsMinusFs} $unitSym", Modifier.weight(1f))
                    MetricBox("Last RL − First RL", "${formatted.rlDifference} $unitSym", Modifier.weight(1f))
                }
                if (!isHiMethod && formatted.riseMinusFall != null) {
                    MetricBox("ΣRise − ΣFall", "${formatted.riseMinusFall} $unitSym", Modifier.fillMaxWidth())
                }
            }

            // =================================================================
            // SECTION 5: CLOSURE AND ADJUSTMENT
            // =================================================================
            val closure = result.closure
            SectionCard(
                title = "5. Closure & Adjustment",
                subtitle = "Closing misclosure evaluation & Phase 1 RL adjustment"
            ) {
                if (!closure.isClosedRun) {
                    StatusBanner(
                        title = "Open Levelling Run",
                        message = "No known closing RL was provided. Enter a Known Closing RL in Setup to compute misclosure or apply an adjustment."
                    )
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        MetricBox("Known Closing RL", "${formatted.knownClosingRl} $unitSym", Modifier.weight(1f))
                        MetricBox("Closing Error", "${formatted.closingError} $unitSym", Modifier.weight(1f))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        MetricBox("Abs. Misclosure", "${formatted.absoluteMisclosure} $unitSym", Modifier.weight(1f))
                        MetricBox(
                            "Allowable Miscl.",
                            formatted.allowableMisclosure?.let { "$it $unitSym" } ?: "Not Specified",
                            Modifier.weight(1f)
                        )
                    }

                    when (closure.closureStatus) {
                        LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED -> StatusBanner(
                            isWarning = true,
                            title = "Tolerance Not Specified",
                            message = "Calculated closing error is reported without assuming any surveying standard or declaring compliance."
                        )
                        LevellingClosureStatus.EXACT_CLOSURE,
                        LevellingClosureStatus.WITHIN_TOLERANCE -> StatusBanner(
                            isSuccess = true,
                            title = if (closure.closureStatus == LevellingClosureStatus.EXACT_CLOSURE) "Exact Closure" else "Within Allowable Tolerance",
                            message = listOfNotNull(closure.formulaDescription, closure.parametersUsed).joinToString(" · ")
                        )
                        LevellingClosureStatus.EXCEEDS_TOLERANCE -> StatusBanner(
                            isError = true,
                            title = "Misclosure Exceeds Allowable Limit",
                            message = listOfNotNull(closure.formulaDescription, closure.parametersUsed).joinToString(" · ")
                        )
                        LevellingClosureStatus.OPEN_RUN -> Unit
                    }
                }

                Text(
                    text = "Adjustment Method",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = CoordovaNavy
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    LevellingAdjustmentMode.entries.forEach { adjMode ->
                        FilterChip(
                            selected = state.adjustmentMethod == adjMode,
                            onClick = { viewModel.selectAdjustmentMethod(adjMode) },
                            label = { Text(adjMode.label) }
                        )
                    }
                }

                if (state.adjustmentMethod != LevellingAdjustmentMode.NONE) {
                    OutlinedTextField(
                        value = state.adjustmentTolerance,
                        onValueChange = viewModel::updateAdjustmentTolerance,
                        label = { Text("Adjustment Verification Tolerance ($unitSym)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                if (state.adjustmentError != null) {
                    StatusBanner(
                        isError = true,
                        title = "Adjustment Refused",
                        message = state.adjustmentError
                    )
                }

                result.adjustment?.let { adj ->
                    adj.warnings.forEach { aw ->
                        StatusBanner(
                            isWarning = true,
                            title = aw.code,
                            message = aw.message
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        MetricBox(
                            "Total Correction",
                            "${SurveyMath.formatSignedFixed(adj.totalCorrection, max(coordPrecision, 4))} $unitSym",
                            Modifier.weight(1f)
                        )
                        MetricBox(
                            "Adjusted Close RL",
                            "${SurveyMath.formatFixedClean(adj.adjustedClosingRl, coordPrecision)} $unitSym",
                            Modifier.weight(1f)
                        )
                    }
                    StatusBanner(
                        isSuccess = adj.adjustmentVerified,
                        isError = !adj.adjustmentVerified,
                        title = if (adj.adjustmentVerified) "Adjustment Verified to Known Closing RL" else "Adjustment Residual Exceeds Tolerance",
                        message = "Residual after adjustment: ${SurveyMath.formatFixedClean(adj.residualAfterAdjustment, 6)} $unitSym"
                    )
                }
            }
        }

        // =====================================================================
        // SECTION 6: PROJECT PERSISTENCE & SAVED RECORD
        // =====================================================================
        if (onSaveLevelling != null || onUpdateLevelling != null || onDeleteRecord != null) {
            SectionCard(
                title = "6. Project Persistence & Saved Record",
                subtitle = "Save exact Double-precision field observations, tolerance rules, adjustment settings, and results offline"
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (state.activeRecordId != null) {
                            if (state.hasUnsavedChanges) "Linked Saved Run (Modified)" else "Linked Saved Run"
                        } else {
                            "New Unsaved Computation"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = CoordovaNavy
                    )
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = if (state.activeRecordId != null) Color(0xFFE9F8F5) else Color(0xFFF1F5F9)
                    ) {
                        Text(
                            text = if (state.activeRecordId != null) "Saved Record" else "Unsaved",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = if (state.activeRecordId != null) CoordovaTealDark else CoordovaMuted,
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
                    placeholder = { Text("e.g. North Access Road Levelling Loop") },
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
                    StatusBanner(isError = true, title = "Unable to Save", message = err)
                }

                saveNotice?.let { note ->
                    StatusBanner(isSuccess = true, title = "Saved", message = note)
                }

                if (state.activeRecordId == null) {
                    Button(
                        onClick = {
                            val payload = prepareSavePayload() ?: return@Button
                            val targetProj = resolveProjectId()
                            val saved = onSaveLevelling?.invoke(
                                targetProj,
                                payload.first.runName,
                                payload.first,
                                payload.second,
                                payload.third
                            )
                            if (saved != null) {
                                viewModel.markSavedRecord(saved)
                                saveName = saved.title
                                saveError = null
                                saveNotice = "Saved \"${saved.title}\" to ${resolveProjectName(targetProj)}."
                            }
                        },
                        enabled = result != null,
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp)
                    ) {
                        Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Save to Project", fontWeight = FontWeight.SemiBold)
                    }
                } else {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Button(
                            onClick = {
                                val payload = prepareSavePayload() ?: return@Button
                                val targetProj = resolveProjectId()
                                val saved = onSaveLevelling?.invoke(
                                    targetProj,
                                    payload.first.runName,
                                    payload.first,
                                    payload.second,
                                    payload.third
                                )
                                if (saved != null) {
                                    viewModel.markSavedRecord(saved)
                                    saveName = saved.title
                                    saveError = null
                                    saveNotice = "Saved \"${saved.title}\" as a new computation in ${resolveProjectName(targetProj)}."
                                }
                            },
                            enabled = result != null,
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Save as New", fontWeight = FontWeight.SemiBold)
                        }
                        if (onUpdateLevelling != null) {
                            Button(
                                onClick = {
                                    if (prepareSavePayload() != null) {
                                        saveError = null
                                        showConfirmUpdateDialog = true
                                    }
                                },
                                enabled = result != null,
                                colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark)
                            ) {
                                Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Update Saved", fontWeight = FontWeight.SemiBold)
                            }
                        }
                        if (onDeleteRecord != null) {
                            OutlinedButton(
                                onClick = { showConfirmDeleteDialog = true },
                                border = BorderStroke(1.dp, CoordovaError.copy(alpha = 0.45f))
                            ) {
                                Icon(
                                    Icons.Outlined.Delete,
                                    contentDescription = null,
                                    tint = CoordovaError,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Delete", color = CoordovaError)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LevellingProfileCanvas(result: LevellingResult) {
    val plottedPoints = remember(result) {
        result.points.filter { it.cumulativeDistance != null }
    }

    if (plottedPoints.size < 2) {
        StatusBanner(
            title = "Levelling Profile Unavailable",
            message = "Provide chainages or setup sight distances on at least 2 stations to render the elevation profile."
        )
        return
    }

    val unitSym = result.unit.symbol
    val adjMap = remember(result) {
        result.adjustment?.points?.associateBy({ it.pointIndex }, { it.adjustedRl }).orEmpty()
    }

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = "Longitudinal Levelling Profile (${plottedPoints.size}/${result.points.size} pts with chainage)",
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.Bold,
            color = CoordovaNavy
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(210.dp)
                .background(Color(0xFFF8FAFC), RoundedCornerShape(12.dp))
                .padding(8.dp)
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val padLeft = 58f
                val padRight = 24f
                val padTop = 24f
                val padBottom = 36f

                val xValues = plottedPoints.mapNotNull { it.cumulativeDistance }
                val minX = xValues.minOrNull() ?: 0.0
                val maxX = xValues.maxOrNull() ?: 1.0
                val xSpan = max(maxX - minX, 1e-6)

                val allRls = plottedPoints.flatMap { pt ->
                    listOfNotNull(pt.reducedLevel, adjMap[pt.pointIndex])
                }
                val rawMinY = allRls.minOrNull() ?: 0.0
                val rawMaxY = allRls.maxOrNull() ?: 1.0
                val rangeY = max(rawMaxY - rawMinY, 0.5)
                val minY = rawMinY - rangeY * 0.14
                val maxY = rawMaxY + rangeY * 0.14
                val ySpan = max(maxY - minY, 1e-6)

                val plotW = (size.width - padLeft - padRight).coerceAtLeast(1f)
                val plotH = (size.height - padTop - padBottom).coerceAtLeast(1f)

                fun toX(d: Double): Float = (padLeft + ((d - minX) / xSpan) * plotW).toFloat()
                fun toY(rl: Double): Float = (padTop + plotH - ((rl - minY) / ySpan) * plotH).toFloat()

                val labelPaint = Paint().apply {
                    isAntiAlias = true
                    color = android.graphics.Color.parseColor("#102B46")
                    textSize = 24f
                    textAlign = Paint.Align.CENTER
                }

                // Axes
                drawLine(Color(0xFF94A3B8), Offset(padLeft, padTop), Offset(padLeft, padTop + plotH), 2f)
                drawLine(Color(0xFF94A3B8), Offset(padLeft, padTop + plotH), Offset(padLeft + plotW, padTop + plotH), 2f)

                // Unadjusted path
                val unadjPath = Path().apply {
                    plottedPoints.forEachIndexed { idx, pt ->
                        val dist = pt.cumulativeDistance ?: return@forEachIndexed
                        val x = toX(dist)
                        val y = toY(pt.reducedLevel)
                        if (idx == 0) moveTo(x, y) else lineTo(x, y)
                    }
                }
                drawPath(unadjPath, color = CoordovaNavy, style = Stroke(width = 4f, cap = StrokeCap.Round))

                // Adjusted path
                if (adjMap.isNotEmpty()) {
                    val adjPath = Path().apply {
                        plottedPoints.forEachIndexed { idx, pt ->
                            val dist = pt.cumulativeDistance ?: return@forEachIndexed
                            val x = toX(dist)
                            val y = toY(adjMap[pt.pointIndex] ?: pt.reducedLevel)
                            if (idx == 0) moveTo(x, y) else lineTo(x, y)
                        }
                    }
                    drawPath(
                        adjPath,
                        color = CoordovaTeal,
                        style = Stroke(
                            width = 3.5f,
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f)
                        )
                    )
                }

                plottedPoints.forEach { pt ->
                    val dist = pt.cumulativeDistance ?: return@forEach
                    val x = toX(dist)
                    val y = toY(pt.reducedLevel)
                    drawCircle(
                        color = if (pt.isTurningPoint) CoordovaTeal else CoordovaNavy,
                        radius = 7f,
                        center = Offset(x, y)
                    )
                    drawContext.canvas.nativeCanvas.drawText(pt.pointId, x, y - 14f, labelPaint)
                    drawContext.canvas.nativeCanvas.drawText(
                        "${SurveyMath.formatFixedClean(dist, 0)}$unitSym",
                        x,
                        padTop + plotH + 26f,
                        labelPaint
                    )
                }
            }
        }
    }
}

@Composable
private fun SectionCard(
    title: String,
    subtitle: String,
    content: @Composable () -> Unit
) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Column {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = CoordovaMuted
                )
            }
            HorizontalDivider(color = Color(0xFFE2E8F0))
            content()
        }
    }
}

@Composable
private fun MetricBox(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = Color(0xFFF8FAFC),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(text = label, style = MaterialTheme.typography.labelSmall, color = CoordovaMuted)
            Spacer(Modifier.height(2.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Bold,
                fontFamily = FontFamily.Monospace,
                color = CoordovaNavy,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun TableCell(
    text: String,
    width: androidx.compose.ui.unit.Dp,
    color: Color,
    fontWeight: FontWeight = FontWeight.Normal
) {
    Text(
        text = text,
        color = color,
        fontWeight = fontWeight,
        style = MaterialTheme.typography.labelSmall,
        fontFamily = FontFamily.Monospace,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier
            .width(width)
            .padding(horizontal = 4.dp)
    )
}

@Composable
private fun StatusBanner(
    title: String,
    message: String,
    isSuccess: Boolean = false,
    isWarning: Boolean = false,
    isError: Boolean = false
) {
    val bgColor = when {
        isError -> Color(0xFFFEF2F2)
        isWarning -> Color(0xFFFFFBEB)
        isSuccess -> Color(0xFFECFDF5)
        else -> Color(0xFFF8FAFC)
    }
    val borderColor = when {
        isError -> Color(0xFFFECACA)
        isWarning -> Color(0xFFFDE68A)
        isSuccess -> Color(0xFFA7F3D0)
        else -> Color(0xFFE2E8F0)
    }
    val fgColor = when {
        isError -> CoordovaError
        isWarning -> Color(0xFF92400E)
        isSuccess -> Color(0xFF065F46)
        else -> CoordovaNavy
    }
    val icon = when {
        isError -> Icons.Outlined.ErrorOutline
        isWarning -> Icons.Outlined.WarningAmber
        isSuccess -> Icons.Outlined.CheckCircle
        else -> Icons.Outlined.Info
    }

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = bgColor,
        border = BorderStroke(1.dp, borderColor),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.Top
        ) {
            Icon(icon, contentDescription = null, tint = fgColor, modifier = Modifier.size(18.dp))
            Column {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = fgColor
                )
                Text(
                    text = message,
                    style = MaterialTheme.typography.bodySmall,
                    color = fgColor
                )
            }
        }
    }
}
