package com.coordova.app.ui.curve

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
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.Save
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyProjectRecord
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.CurveChainageReference
import com.coordova.app.domain.surveying.HorizontalCurveInput
import com.coordova.app.domain.surveying.HorizontalCurveMath
import com.coordova.app.domain.surveying.HorizontalCurvePersistence
import com.coordova.app.domain.surveying.HorizontalCurveResult
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.ui.components.CoordovaModuleHeader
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

private data class ChainageOptionMeta(
    val ref: CurveChainageReference,
    val shortLabel: String,
    val helper: String
)

private val CHAINAGE_REF_OPTIONS = listOf(
    ChainageOptionMeta(CurveChainageReference.PI, "PI (Apex)", "PC = PI − T, PT = PC + L"),
    ChainageOptionMeta(CurveChainageReference.PC, "PC (Start)", "PI = PC + T, PT = PC + L"),
    ChainageOptionMeta(CurveChainageReference.PT, "PT (End)", "PC = PT − L, PI = PC + T")
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HorizontalCurveScreen(
    viewModel: HorizontalCurveViewModel = viewModel(),
    distPrecision: Int = 4,
    projects: List<SurveyProjectRecord> = emptyList(),
    activeProjectId: String = "default-field-survey",
    savedRecords: List<SavedProjectRecord> = emptyList(),
    onSaveCurve: ((projectId: String, title: String, input: HorizontalCurveInput, result: HorizontalCurveResult) -> SavedProjectRecord?)? = null,
    onUpdateCurve: ((recordId: String, projectId: String, title: String, input: HorizontalCurveInput, result: HorizontalCurveResult) -> SavedProjectRecord?)? = null,
    onDeleteRecord: ((String) -> Unit)? = null,
    onBack: (() -> Unit)? = null
) {
    val state = viewModel.uiState
    val result = state.result
    val formatted = remember(result, distPrecision) {
        result?.let {
            HorizontalCurveMath.formatHorizontalCurveResult(
                result = it,
                distancePrecision = distPrecision,
                chainagePrecision = distPrecision,
                angleDecimalPrecision = 6,
                dmsSecondsPrecision = 2
            )
        }
    }

    val savedHorizontalCurves = remember(savedRecords) {
        savedRecords.filter { it.type == "HORIZONTAL_CURVE" }
    }

    var saveName by remember { mutableStateOf(state.curveName) }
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
            saveName = state.activeRecordTitle ?: state.curveName
            state.activeRecordProjectId?.let { recProj ->
                if (projects.isEmpty() || projects.any { it.id == recProj }) {
                    saveProjectId = recProj
                }
            }
            saveNotice = null
            saveError = null
        } else if (saveName.isBlank() && state.curveName.isNotBlank()) {
            saveName = state.curveName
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

    fun prepareSavePayload(): Pair<HorizontalCurveInput, HorizontalCurveResult>? {
        val strict = viewModel.buildStrictValidatedPayload()
        if (strict == null) {
            saveError = viewModel.uiState.errorMessage
                ?: "Complete a valid horizontal curve computation before saving."
            saveNotice = null
            return null
        }
        val cleanName = saveName.trim().ifEmpty { state.curveName.trim() }
        if (cleanName.isEmpty()) {
            saveError = "Please enter a computation name before saving."
            saveNotice = null
            return null
        }
        val updatedInput = strict.first.copy(curveName = cleanName)
        val updatedResult = strict.second.copy(curveName = cleanName)
        return updatedInput to updatedResult
    }

    if (showConfirmUpdateDialog && state.activeRecordId != null) {
        val targetName = state.activeRecordTitle ?: state.curveName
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
                    text = "Update \"$targetName\" in $targetProjectName? This replaces the stored inputs and results and updates its modification timestamp. Use \"Save as New\" to keep the original record."
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmUpdateDialog = false
                        val payload = prepareSavePayload() ?: return@Button
                        val targetId = state.activeRecordId ?: return@Button
                        val targetProj = resolveProjectId()
                        val updated = onUpdateCurve?.invoke(
                            targetId,
                            targetProj,
                            payload.first.curveName,
                            payload.first,
                            payload.second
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
        val targetName = state.activeRecordTitle ?: state.curveName
        AlertDialog(
            onDismissRequest = { showConfirmDeleteDialog = false },
            title = {
                Text(
                    text = "Delete Saved Curve?",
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
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 11,
            categoryLabel = "Advanced Surveying",
            title = "Horizontal Curve Computation",
            description = "Compute simple circular curve geometric elements (T, L, LC, E, M), PC/PI/PT chainages, and proportional curve geometry from Radius (R) and Intersection Angle (Δ).",
            onBack = onBack
        )

        // Loaded Saved Record Banner
        if (state.activeRecordId != null) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color(0xFFE9F8F5),
                border = BorderStroke(1.dp, CoordovaTeal.copy(alpha = 0.45f)),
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
                            imageVector = Icons.Outlined.CheckCircle,
                            contentDescription = null,
                            tint = CoordovaTealDark,
                            modifier = Modifier.size(18.dp)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "Loaded Saved Curve: ${state.activeRecordTitle ?: state.curveName}",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy
                            )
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

        // Quick-Load Strip of Saved Horizontal Curves
        if (savedHorizontalCurves.isNotEmpty()) {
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
                            text = "Saved Horizontal Curves (${savedHorizontalCurves.size})",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                    }
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        savedHorizontalCurves.take(12).forEach { rec ->
                            val isSelected = state.activeRecordId == rec.id
                            val parsed = remember(rec.id, rec.payloadJson) {
                                HorizontalCurvePersistence.deserializePayload(rec.payloadJson)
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
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = parsed?.let {
                                            "R ${SurveyMath.formatFixedClean(it.result.radius, 2)} m · Δ ${SurveyMath.formatFixedClean(it.result.intersectionAngleDegrees, 2)}°"
                                        } ?: rec.summary,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontFamily = FontFamily.Monospace,
                                        color = CoordovaMuted
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Input Card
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
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Curve Parameters",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                        Text(
                            text = "User-supplied design inputs (metres & degrees / DMS)",
                            style = MaterialTheme.typography.bodySmall,
                            color = CoordovaMuted
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = Color(0xFFE9F8F5)
                    ) {
                        Text(
                            text = "Live Sync",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = CoordovaTealDark,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                }

                HorizontalDivider(color = Color(0xFFF1F5F9))

                OutlinedTextField(
                    value = state.curveName,
                    onValueChange = { viewModel.updateCurveName(it) },
                    label = { Text("Curve Label / Alignment ID (Optional)") },
                    placeholder = { Text("e.g. Highway Curve C-01") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = state.radius,
                    onValueChange = { viewModel.updateRadius(it) },
                    label = { Text("Curve Radius, R (m) *") },
                    placeholder = { Text("e.g. 300.0000") },
                    supportingText = { Text("Must be strictly greater than 0 m.") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth()
                )

                // Angle Format Selector + Angle Inputs
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Intersection / Deflection Angle, Δ *",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = CoordovaNavy
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = state.angleFormat == AngleFormat.DECIMAL,
                            onClick = { viewModel.selectAngleFormat(AngleFormat.DECIMAL) },
                            label = { Text("Decimal (°)") }
                        )
                        FilterChip(
                            selected = state.angleFormat == AngleFormat.DMS,
                            onClick = { viewModel.selectAngleFormat(AngleFormat.DMS) },
                            label = { Text("DMS (° ′ ″)") }
                        )
                    }

                    if (state.angleFormat == AngleFormat.DECIMAL) {
                        OutlinedTextField(
                            value = state.angleDecimal,
                            onValueChange = { viewModel.updateAngleDecimal(it) },
                            label = { Text("Intersection Angle, Δ (°)") },
                            placeholder = { Text("e.g. 36.0000") },
                            supportingText = { Text("Simple circular curves require 0° < Δ < 180°.") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = state.dmsDeg,
                                onValueChange = { viewModel.updateDms(deg = it) },
                                label = { Text("Deg (°)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.dmsMin,
                                onValueChange = { viewModel.updateDms(min = it) },
                                label = { Text("Min (′)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.dmsSec,
                                onValueChange = { viewModel.updateDms(sec = it) },
                                label = { Text("Sec (″)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1.1f)
                            )
                        }
                        Text(
                            text = "Simple circular curves require 0° < Δ < 180°.",
                            style = MaterialTheme.typography.bodySmall,
                            color = CoordovaMuted
                        )
                    }
                }

                HorizontalDivider(color = Color(0xFFF1F5F9))

                // Optional Reference Chainage
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Chainage Reference (Optional)",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = CoordovaNavy
                        )
                        Text(
                            text = "Leave blank to omit",
                            style = MaterialTheme.typography.labelSmall,
                            color = CoordovaMuted
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CHAINAGE_REF_OPTIONS.forEach { opt ->
                            FilterChip(
                                selected = state.chainageReference == opt.ref,
                                onClick = { viewModel.selectChainageReference(opt.ref) },
                                label = { Text(opt.shortLabel, maxLines = 1) }
                            )
                        }
                    }

                    val activeHelper = CHAINAGE_REF_OPTIONS.firstOrNull {
                        it.ref == state.chainageReference
                    }?.helper ?: ""

                    OutlinedTextField(
                        value = state.referenceChainage,
                        onValueChange = { viewModel.updateReferenceChainage(it) },
                        label = { Text("${state.chainageReference.name} Reference Chainage (m)") },
                        placeholder = { Text("e.g. 1500.0000 (optional)") },
                        supportingText = { Text(activeHelper) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                // Inline Validation Error Banner
                state.errorMessage?.let { err ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFFFE4E6),
                        border = BorderStroke(1.dp, Color(0xFFFDA4AF)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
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
                                color = CoordovaError,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }

                // Actions: Calculate / Clear / Reset
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = { viewModel.calculate() },
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                        modifier = Modifier
                            .weight(1.25f)
                            .height(46.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Calculate,
                            contentDescription = null,
                            tint = CoordovaTeal,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Calculate", fontWeight = FontWeight.SemiBold)
                    }
                    OutlinedButton(
                        onClick = { viewModel.clearInputs() },
                        modifier = Modifier.height(46.dp)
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
                        onClick = { viewModel.resetSample() },
                        border = BorderStroke(1.dp, CoordovaTeal.copy(alpha = 0.55f)),
                        modifier = Modifier.height(46.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.RestartAlt,
                            contentDescription = null,
                            tint = CoordovaTealDark,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Reset", color = CoordovaTealDark)
                    }
                }
            }
        }

        // Engineering Warnings Banner
        if (result != null && result.warnings.isNotEmpty()) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color(0xFFFEF3C7),
                border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Icon(
                        imageVector = Icons.Outlined.WarningAmber,
                        contentDescription = null,
                        tint = Color(0xFF92400E)
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Engineering Diagnostics & Warnings",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF92400E)
                        )
                        result.warnings.forEach { warn ->
                            Text(
                                text = "• $warn",
                                style = MaterialTheme.typography.bodySmall,
                                color = CoordovaCharcoal
                            )
                        }
                    }
                }
            }
        }

        // Circular Curve Geometry Diagram
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Circular Curve Geometry Diagram",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                        Text(
                            text = if (result != null) {
                                "Proportional simple circular curve plotted from R and Δ"
                            } else {
                                "Proportional arc, tangents, long chord, radius, and Δ"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = CoordovaMuted
                        )
                    }
                    if (result != null) {
                        Text(
                            text = "R=${SurveyMath.formatFixedClean(result.radius, distPrecision)}m",
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.SemiBold,
                            color = CoordovaTealDark
                        )
                    }
                }

                HorizontalCurveCanvasPlot(
                    result = result,
                    distancePrecision = distPrecision
                )

                if (result != null) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        LegendSwatch(color = CoordovaTeal, label = "Curve Arc (L)")
                        LegendSwatch(color = CoordovaNavy, label = "Tangents (T)")
                        LegendSwatch(color = Color(0xFF334155), label = "Long Chord (LC)")
                        LegendSwatch(color = Color(0xFFD97706), label = "External (E)")
                        LegendSwatch(color = Color(0xFF0284C7), label = "Mid. Ordinate (M)")
                    }
                }
            }
        }

        // Computed Results & Chainage Schedule
        if (result != null && formatted != null) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = result.curveName,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "Double precision internally · Displayed at $distPrecision dp",
                                style = MaterialTheme.typography.bodySmall,
                                color = CoordovaMuted
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            SourceBadge(label = "User Input", isComputed = false)
                            SourceBadge(label = "Computed", isComputed = true)
                        }
                    }

                    // User-Provided Inputs Strip (Clearly separated from computed values)
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "USER-PROVIDED INPUTS",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaMuted
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("Input · Radius (R)", style = MaterialTheme.typography.labelSmall, color = CoordovaMuted)
                                    Text(
                                        "${formatted.radius} m",
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontFamily = FontFamily.Monospace,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy
                                    )
                                }
                                Column(modifier = Modifier.weight(1.1f)) {
                                    Text("Input · Angle (Δ)", style = MaterialTheme.typography.labelSmall, color = CoordovaMuted)
                                    Text(
                                        result.intersectionAngleDms.formatted(2),
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontFamily = FontFamily.Monospace,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy
                                    )
                                    Text(
                                        formatted.intersectionAngleDecimal,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontFamily = FontFamily.Monospace,
                                        color = CoordovaMuted
                                    )
                                }
                            }
                            Text(
                                text = "Input · Chainage Ref: ${
                                    result.chainages?.let {
                                        "${it.referenceStation.name} = ${SurveyMath.formatFixedClean(it.referenceChainage, distPrecision)} m"
                                    } ?: "Omitted"
                                }",
                                style = MaterialTheme.typography.labelMedium,
                                fontFamily = FontFamily.Monospace,
                                color = CoordovaNavy
                            )
                        }
                    }

                    // Calculated Curve Elements
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Calculated Simple Circular Curve Elements",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            CurveElementTile(
                                title = "Computed · Tangent (T)",
                                value = "${formatted.tangentLength} m",
                                formula = "R × tan(Δ/2)",
                                highlight = true,
                                modifier = Modifier.weight(1f)
                            )
                            CurveElementTile(
                                title = "Computed · Curve Len (L)",
                                value = "${formatted.curveLength} m",
                                formula = "π × R × Δ / 180",
                                highlight = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            CurveElementTile(
                                title = "Computed · Long Chord (LC)",
                                value = "${formatted.longChord} m",
                                formula = "2R × sin(Δ/2)",
                                highlight = true,
                                modifier = Modifier.weight(1f)
                            )
                            CurveElementTile(
                                title = "Computed · External (E)",
                                value = "${formatted.externalDistance} m",
                                formula = "R × [sec(Δ/2) − 1]",
                                highlight = false,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            CurveElementTile(
                                title = "Computed · Mid. Ord. (M)",
                                value = "${formatted.middleOrdinate} m",
                                formula = "R × [1 − cos(Δ/2)]",
                                highlight = false,
                                modifier = Modifier.weight(1f)
                            )
                            CurveElementTile(
                                title = "Computed · 2T − L",
                                value = "${formatted.twoTangentMinusCurve} m",
                                formula = "(PI + T) − PT check",
                                highlight = false,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    HorizontalDivider(color = Color(0xFFF1F5F9))

                    // Chainages Card Section
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Station Chainages (PC · PI · PT)",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy
                            )
                            result.chainages?.let { ch ->
                                Text(
                                    text = if (ch.chainageEquationVerified) "✓ PC + L = PT" else "Check equation",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.SemiBold,
                                    color = CoordovaTealDark
                                )
                            }
                        }

                        val ch = result.chainages
                        if (ch != null && formatted.pcChainage != null && formatted.piChainage != null && formatted.ptChainage != null) {
                            ChainageRowCard(
                                title = "PC Chainage · Point of Curve",
                                valueMetres = "${formatted.pcChainage} m",
                                stationFormatted = HorizontalCurveMath.formatChainageStation(ch.pcChainage, distPrecision),
                                isUserInput = ch.referenceStation == CurveChainageReference.PC
                            )
                            ChainageRowCard(
                                title = "PI Chainage · Point of Intersection",
                                valueMetres = "${formatted.piChainage} m",
                                stationFormatted = HorizontalCurveMath.formatChainageStation(ch.piChainage, distPrecision),
                                isUserInput = ch.referenceStation == CurveChainageReference.PI
                            )
                            ChainageRowCard(
                                title = "PT Chainage · Point of Tangent",
                                valueMetres = "${formatted.ptChainage} m",
                                stationFormatted = HorizontalCurveMath.formatChainageStation(ch.ptChainage, distPrecision),
                                isUserInput = ch.referenceStation == CurveChainageReference.PT
                            )
                        } else {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0xFFF8FAFC),
                                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = "No reference chainage provided. Enter an optional PI, PC, or PT chainage to compute station chainages.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CoordovaMuted,
                                    modifier = Modifier.padding(12.dp)
                                )
                            }
                        }
                    }
                }
            }
        } else {
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = Color.White,
                border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "No curve results computed",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = CoordovaNavy
                    )
                    Text(
                        text = "Enter Curve Radius (R) and Intersection Angle (Δ), then tap Calculate or Reset to load the sample curve.",
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaMuted
                    )
                }
            }
        }

        // Project Persistence & Saved Record Card
        if (onSaveCurve != null || onUpdateCurve != null || onDeleteRecord != null) {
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
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Project Persistence & Saved Record",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy
                            )
                            Text(
                                text = "Save full Double-precision parameters and results offline.",
                                style = MaterialTheme.typography.bodySmall,
                                color = CoordovaMuted
                            )
                        }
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

                    HorizontalDivider(color = Color(0xFFF1F5F9))

                    OutlinedTextField(
                        value = saveName,
                        onValueChange = {
                            saveName = it
                            saveError = null
                            saveNotice = null
                        },
                        label = { Text("Computation Name *") },
                        placeholder = { Text("e.g. Ramp B-02 Horizontal Curve") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    // Project Dropdown Selector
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
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFFFE4E6),
                            border = BorderStroke(1.dp, Color(0xFFFDA4AF)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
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

                    saveNotice?.let { note ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFE9F8F5),
                            border = BorderStroke(1.dp, CoordovaTeal.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.CheckCircle,
                                    contentDescription = null,
                                    tint = CoordovaTealDark,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = note,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CoordovaNavy,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }
                    }

                    if (state.activeRecordId == null) {
                        Button(
                            onClick = {
                                val payload = prepareSavePayload() ?: return@Button
                                val targetProj = resolveProjectId()
                                val saved = onSaveCurve?.invoke(
                                    targetProj,
                                    payload.first.curveName,
                                    payload.first,
                                    payload.second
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
                                    val saved = onSaveCurve?.invoke(
                                        targetProj,
                                        payload.first.curveName,
                                        payload.first,
                                        payload.second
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
                            if (onUpdateCurve != null) {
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
}

@Composable
private fun SourceBadge(label: String, isComputed: Boolean) {
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = if (isComputed) Color(0xFFE9F8F5) else Color(0xFFF1F5F9),
        border = BorderStroke(
            1.dp,
            if (isComputed) CoordovaTeal.copy(alpha = 0.35f) else Color(0xFFE2E8F0)
        )
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            color = if (isComputed) CoordovaTealDark else CoordovaCharcoal,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
        )
    }
}

@Composable
private fun CurveElementTile(
    title: String,
    value: String,
    formula: String,
    highlight: Boolean,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color(0xFFF8FAFC),
        border = BorderStroke(
            1.dp,
            if (highlight) CoordovaTeal.copy(alpha = 0.35f) else Color(0xFFE2E8F0)
        ),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                color = if (highlight) CoordovaTealDark else CoordovaMuted
            )
            Text(
                text = value,
                style = MaterialTheme.typography.titleMedium,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = CoordovaNavy
            )
            Text(
                text = formula,
                style = MaterialTheme.typography.labelSmall,
                color = CoordovaMuted
            )
        }
    }
}

@Composable
private fun ChainageRowCard(
    title: String,
    valueMetres: String,
    stationFormatted: String,
    isUserInput: Boolean
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = if (isUserInput) Color(0xFFF8FAFC) else Color(0xFFE9F8F5).copy(alpha = 0.55f),
        border = BorderStroke(
            1.dp,
            if (isUserInput) Color(0xFFCBD5E1) else CoordovaTeal.copy(alpha = 0.35f)
        ),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
                Text(
                    text = "Sta. $stationFormatted",
                    style = MaterialTheme.typography.labelSmall,
                    fontFamily = FontFamily.Monospace,
                    color = CoordovaMuted
                )
            }
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                SourceBadge(
                    label = if (isUserInput) "Input" else "Computed",
                    isComputed = !isUserInput
                )
                Text(
                    text = valueMetres,
                    style = MaterialTheme.typography.titleSmall,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy
                )
            }
        }
    }
}

@Composable
private fun LegendSwatch(color: Color, label: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Box(
            modifier = Modifier
                .width(14.dp)
                .height(3.dp)
                .background(color, RoundedCornerShape(2.dp))
        )
        Text(text = label, style = MaterialTheme.typography.labelSmall, color = CoordovaCharcoal)
    }
}

private data class PlotPoint(val x: Double, val y: Double)

@Composable
private fun HorizontalCurveCanvasPlot(
    result: HorizontalCurveResult?,
    distancePrecision: Int
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color(0xFFF8FAFC),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier
            .fillMaxWidth()
            .height(280.dp)
    ) {
        if (result == null) {
            Box(
                modifier = Modifier.fillMaxSize().padding(16.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Enter valid Radius (R > 0) and Intersection Angle (0° < Δ < 180°) to render the proportional curve diagram.",
                    style = MaterialTheme.typography.bodySmall,
                    color = CoordovaMuted
                )
            }
            return@Surface
        }

        Canvas(modifier = Modifier.fillMaxSize().padding(14.dp)) {
            val w = size.width
            val h = size.height
            val pad = 42f

            val r = result.radius
            val deltaDeg = result.intersectionAngleDegrees
            val halfRad = result.halfAngleRadians
            val sinHalf = sin(halfRad)
            val cosHalf = cos(halfRad)

            val centerWorld = PlotPoint(0.0, 0.0)
            val pcWorld = PlotPoint(-r * sinHalf, r * cosHalf)
            val ptWorld = PlotPoint(r * sinHalf, r * cosHalf)
            val arcMidWorld = PlotPoint(0.0, r)
            val chordMidWorld = PlotPoint(0.0, r * cosHalf)

            val showTrueCenter = deltaDeg in 20.0..145.0
            val isPiClamped = result.externalDistance > 1.75 * r
            val piPlotY = if (isPiClamped) r + 1.75 * r else (r / cosHalf)
            val piWorld = PlotPoint(0.0, piPlotY)

            val tanLeftLen = hypot(piWorld.x - pcWorld.x, piWorld.y - pcWorld.y).coerceAtLeast(1e-9)
            val tanUnitLeft = PlotPoint((piWorld.x - pcWorld.x) / tanLeftLen, (piWorld.y - pcWorld.y) / tanLeftLen)
            val tanRightLen = hypot(ptWorld.x - piWorld.x, ptWorld.y - piWorld.y).coerceAtLeast(1e-9)
            val tanUnitRight = PlotPoint((ptWorld.x - piWorld.x) / tanRightLen, (ptWorld.y - piWorld.y) / tanRightLen)

            val halfChord = r * sinHalf
            val stubScale = max(halfChord * 0.28, r * 0.08)
            val backTanStart = PlotPoint(pcWorld.x - tanUnitLeft.x * stubScale, pcWorld.y - tanUnitLeft.y * stubScale)
            val fwdTanEnd = PlotPoint(ptWorld.x + tanUnitRight.x * stubScale, ptWorld.y + tanUnitRight.y * stubScale)
            val piProlongEnd = PlotPoint(piWorld.x + tanUnitLeft.x * stubScale * 0.95, piWorld.y + tanUnitLeft.y * stubScale * 0.95)

            val boundsPts = mutableListOf(
                pcWorld, ptWorld, arcMidWorld, piWorld, backTanStart, fwdTanEnd, piProlongEnd
            )
            if (showTrueCenter) {
                boundsPts.add(centerWorld)
            } else if (deltaDeg < 20.0) {
                val stubDrop = max(halfChord * 0.65, max(result.externalDistance * 1.4, 1e-6))
                boundsPts.add(PlotPoint(0.0, chordMidWorld.y - stubDrop))
            }

            val minX = boundsPts.minOf { it.x }
            val maxX = boundsPts.maxOf { it.x }
            val minY = boundsPts.minOf { it.y }
            val maxY = boundsPts.maxOf { it.y }

            val spanX = max(maxX - minX, 1e-6)
            val spanY = max(maxY - minY, 1e-6)
            val scale = min((w - pad * 2f) / spanX, (h - pad * 2f) / spanY)
            val midWX = (minX + maxX) * 0.5
            val midWY = (minY + maxY) * 0.5

            fun toScreen(p: PlotPoint): Offset = Offset(
                x = (w * 0.5 + (p.x - midWX) * scale).toFloat(),
                y = (h * 0.5 - (p.y - midWY) * scale).toFloat()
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

            val radialFactor = if (showTrueCenter) {
                1.0
            } else {
                min(0.85, max(halfChord * 0.55, result.externalDistance * 1.2) / r)
            }
            val radialLeftEndPx = toScreen(
                if (showTrueCenter) centerWorld
                else PlotPoint(pcWorld.x * (1.0 - radialFactor), pcWorld.y * (1.0 - radialFactor))
            )
            val radialRightEndPx = toScreen(
                if (showTrueCenter) centerWorld
                else PlotPoint(ptWorld.x * (1.0 - radialFactor), ptWorld.y * (1.0 - radialFactor))
            )

            // Radial lines
            val dashRadial = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f)
            drawLine(Color(0xFF64748B), radialLeftEndPx, pcPx, strokeWidth = 2.5f, pathEffect = dashRadial)
            drawLine(Color(0xFF64748B), radialRightEndPx, ptPx, strokeWidth = 2.5f, pathEffect = dashRadial)

            // Center bisector
            drawLine(
                color = Color(0xFFCBD5E1),
                start = if (showTrueCenter) centerPx else chordMidPx,
                end = piPx,
                strokeWidth = 2.2f,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 8f), 0f)
            )

            // Central angle Δ arc near O
            val centerArcPx = min(
                64f,
                max(30f, hypot((pcPx.x - centerPx.x).toDouble(), (pcPx.y - centerPx.y).toDouble()).toFloat() * 0.24f)
            )
            if (showTrueCenter) {
                val centralPath = Path()
                val steps = 24
                for (i in 0..steps) {
                    val th = -halfRad + (2.0 * halfRad * i) / steps
                    val ax = centerPx.x + centerArcPx * sin(th).toFloat()
                    val ay = centerPx.y - centerArcPx * cos(th).toFloat()
                    if (i == 0) centralPath.moveTo(ax, ay) else centralPath.lineTo(ax, ay)
                }
                drawPath(centralPath, color = CoordovaTealDark, style = Stroke(width = 3f))
            }

            // Back tangent prolongation + deflection angle Δ arc at PI
            drawLine(Color(0xFF94A3B8), piPx, piProlongPx, strokeWidth = 2.5f, pathEffect = dashRadial)
            val ang1 = atan2((piProlongPx.y - piPx.y).toDouble(), (piProlongPx.x - piPx.x).toDouble())
            var ang2 = atan2((ptPx.y - piPx.y).toDouble(), (ptPx.x - piPx.x).toDouble())
            while (ang2 - ang1 < -PI) ang2 += 2.0 * PI
            while (ang2 - ang1 > PI) ang2 -= 2.0 * PI
            val piArcRadius = 38f
            val piArcPath = Path()
            for (i in 0..20) {
                val a = ang1 + ((ang2 - ang1) * i) / 20.0
                val px = piPx.x + piArcRadius * cos(a).toFloat()
                val py = piPx.y + piArcRadius * sin(a).toFloat()
                if (i == 0) piArcPath.moveTo(px, py) else piArcPath.lineTo(px, py)
            }
            drawPath(piArcPath, color = CoordovaTeal, style = Stroke(width = 3.2f))

            // Tangents
            drawLine(CoordovaNavy, backStartPx, piPx, strokeWidth = 4f)
            drawLine(CoordovaNavy, piPx, fwdEndPx, strokeWidth = 4f)

            // Long Chord (PC <-> PT)
            drawLine(
                color = Color(0xFF334155),
                start = pcPx,
                end = ptPx,
                strokeWidth = 3f,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 8f), 0f)
            )

            // Middle Ordinate M & External Distance E
            if (arcMidPx.y < chordMidPx.y - 6f) {
                drawLine(Color(0xFF0284C7), chordMidPx, arcMidPx, strokeWidth = 3.8f)
            }
            if (piPx.y < arcMidPx.y - 6f) {
                drawLine(Color(0xFFD97706), arcMidPx, piPx, strokeWidth = 3.8f)
            }

            // Circular Curve Arc PC -> PT
            val curvePath = Path()
            val arcSamples = 48
            for (i in 0..arcSamples) {
                val th = -halfRad + (2.0 * halfRad * i) / arcSamples
                val pt = toScreen(PlotPoint(r * sin(th), r * cos(th)))
                if (i == 0) curvePath.moveTo(pt.x, pt.y) else curvePath.lineTo(pt.x, pt.y)
            }
            drawPath(curvePath, color = CoordovaTeal, style = Stroke(width = 6.5f, cap = StrokeCap.Round))

            // Station markers
            if (showTrueCenter) {
                drawCircle(Color(0xFF475569), radius = 6f, center = centerPx)
            }
            drawCircle(CoordovaTeal, radius = 9f, center = pcPx)
            drawCircle(Color.White, radius = 9f, center = pcPx, style = Stroke(width = 3f))
            drawCircle(CoordovaTeal, radius = 9f, center = ptPx)
            drawCircle(Color.White, radius = 9f, center = ptPx, style = Stroke(width = 3f))

            val piTriangle = Path().apply {
                moveTo(piPx.x, piPx.y - 10f)
                lineTo(piPx.x - 9f, piPx.y + 8f)
                lineTo(piPx.x + 9f, piPx.y + 8f)
                close()
            }
            drawPath(piTriangle, color = CoordovaNavy)

            // Labels via nativeCanvas
            val navyPaint = Paint().apply {
                color = android.graphics.Color.parseColor("#102B46")
                textSize = 26f
                isFakeBoldText = true
                isAntiAlias = true
            }
            val tealPaint = Paint().apply {
                color = android.graphics.Color.parseColor("#18987F")
                textSize = 23f
                isFakeBoldText = true
                isAntiAlias = true
            }
            val slatePaint = Paint().apply {
                color = android.graphics.Color.parseColor("#334155")
                textSize = 22f
                isFakeBoldText = true
                isAntiAlias = true
            }

            val canvas = drawContext.canvas.nativeCanvas
            canvas.drawText("PC", pcPx.x - 42f, pcPx.y + 6f, navyPaint)
            canvas.drawText("PT", ptPx.x + 14f, ptPx.y + 6f, navyPaint)
            canvas.drawText(
                if (isPiClamped) "PI (clamped)" else "PI",
                piPx.x - 36f,
                piPx.y - 14f,
                navyPaint
            )

            val midDeflect = (ang1 + ang2) / 2.0
            canvas.drawText(
                "Δ",
                piPx.x + (piArcRadius + 18f) * cos(midDeflect).toFloat(),
                piPx.y + (piArcRadius + 16f) * sin(midDeflect).toFloat(),
                navyPaint
            )

            if (showTrueCenter) {
                canvas.drawText("O", centerPx.x + 10f, centerPx.y + 18f, slatePaint)
                canvas.drawText(
                    "Δ=${SurveyMath.formatFixedClean(deltaDeg, 2)}°",
                    centerPx.x - 54f,
                    centerPx.y - centerArcPx - 10f,
                    tealPaint
                )
            }

            canvas.drawText(
                "T=${SurveyMath.formatFixedClean(result.tangentLength, distancePrecision)}m",
                (pcPx.x + piPx.x) * 0.5f - 110f,
                (pcPx.y + piPx.y) * 0.5f - 8f,
                navyPaint
            )
            canvas.drawText(
                "R=${SurveyMath.formatFixedClean(result.radius, distancePrecision)}m",
                (pcPx.x + radialLeftEndPx.x) * 0.5f - 105f,
                (pcPx.y + radialLeftEndPx.y) * 0.5f + 10f,
                slatePaint
            )
            canvas.drawText(
                "LC=${SurveyMath.formatFixedClean(result.longChord, distancePrecision)}m",
                chordMidPx.x - 75f,
                chordMidPx.y + 26f,
                slatePaint
            )
            canvas.drawText(
                "L=${SurveyMath.formatFixedClean(result.curveLength, distancePrecision)}m",
                arcMidPx.x + 14f,
                arcMidPx.y - 12f,
                tealPaint
            )
            if (piPx.y < arcMidPx.y - 24f) {
                canvas.drawText(
                    "E=${SurveyMath.formatFixedClean(result.externalDistance, distancePrecision)}",
                    piPx.x + 10f,
                    (arcMidPx.y + piPx.y) * 0.5f,
                    Paint(slatePaint).apply { color = android.graphics.Color.parseColor("#B45309") }
                )
            }
            if (arcMidPx.y < chordMidPx.y - 24f) {
                canvas.drawText(
                    "M=${SurveyMath.formatFixedClean(result.middleOrdinate, distancePrecision)}",
                    chordMidPx.x + 10f,
                    (chordMidPx.y + arcMidPx.y) * 0.5f,
                    Paint(slatePaint).apply { color = android.graphics.Color.parseColor("#0369A1") }
                )
            }
        }
    }
}
