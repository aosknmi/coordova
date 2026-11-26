package com.coordova.app.ui.transformation

import android.content.Intent
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.UploadFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.CoordinateTransformationMath
import com.coordova.app.domain.surveying.ParameterEstimationMode
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.TransformationInput
import com.coordova.app.domain.surveying.TransformationMethod
import com.coordova.app.domain.surveying.TransformationResult
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

@Composable
fun CoordinateTransformScreen(
    viewModel: CoordinateTransformViewModel = viewModel(),
    savedRecords: List<SavedProjectRecord>,
    coordPrecision: Int = 4,
    onBack: (() -> Unit)? = null,
    onSaveTransformation: (TransformationInput, TransformationResult) -> Unit
) {
    val state = viewModel.uiState
    val context = LocalContext.current
    val methodInfo = CoordinateTransformationMath.methodInfo(state.method)
    val importableStations = remember(savedRecords) {
        CoordinateTransformViewModel.extractStations(savedRecords)
    }
    val savedTransformations = remember(savedRecords) {
        savedRecords.filter { it.type == "TRANSFORMATION" }
    }

    var showMathDetails by remember { mutableStateOf(false) }
    var showStationPicker by remember { mutableStateOf(false) }
    var csvDialogMode by remember { mutableStateOf<Boolean?>(null) } // true=control, false=additional
    var csvDraft by remember { mutableStateOf("") }
    var savedBanner by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 9,
            categoryLabel = "Survey Utilities",
            title = "Coordinate Transformation",
            description = "2D Helmert Similarity, Affine, Rigid Euclidean (T+R), Translation & Pivot Rotation via least squares or direct parameters.",
            onBack = onBack
        )

        // Scope Boundary Notice
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = Color(0xFFFEF3C7),
            border = BorderStroke(1.dp, Color(0xFFFDE68A)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.Top
            ) {
                Icon(Icons.Outlined.Info, contentDescription = null, tint = Color(0xFF92400E))
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        "Engineering Scope: 2D Planar Cartesian Only",
                        style = MaterialTheme.typography.labelLarge,
                        color = Color(0xFF92400E),
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = CoordinateTransformationMath.SCOPE_DISCLAIMER,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFF78350F)
                    )
                }
            }
        }

        // Load Saved Transformations
        if (savedTransformations.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Saved Transformations", style = MaterialTheme.typography.titleMedium)
                    savedTransformations.take(3).forEach { rec ->
                        val parsed = rec.payloadJson?.let { LocalProjectRepository.deserializeTransformationInput(it) }
                        if (parsed != null) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(rec.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        LocalProjectRepository.formatRecordSummary(rec, coordPrecision, coordPrecision),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaMuted
                                    )
                                }
                                TextButton(onClick = { viewModel.loadSaved(parsed) }) {
                                    Text("Load", color = CoordovaTealDark)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Model & Mode Selection Card
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = state.transformationName,
                    onValueChange = { txt -> viewModel.updateState { it.copy(transformationName = txt) } },
                    label = { Text("Transformation / Project Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Transformation Method", style = MaterialTheme.typography.labelLarge)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    TransformationMethod.entries.forEach { m ->
                        val info = CoordinateTransformationMath.methodInfo(m)
                        FilterChip(
                            selected = state.method == m,
                            onClick = { viewModel.updateState { it.copy(method = m) } },
                            label = { Text(info.shortTitle) }
                        )
                    }
                }

                // Expandable Mathematical Model Reference
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color(0xFFF8FAFC),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(methodInfo.title, style = MaterialTheme.typography.labelLarge, color = CoordovaNavy)
                                Text(methodInfo.degreesOfFreedomFormula, style = MaterialTheme.typography.bodySmall, color = CoordovaMuted)
                            }
                            TextButton(onClick = { showMathDetails = !showMathDetails }) {
                                Text(if (showMathDetails) "Hide Model" else "Math Model")
                            }
                        }
                        if (showMathDetails) {
                            HorizontalDivider()
                            methodInfo.equations.forEach { eq ->
                                Text(
                                    text = eq,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = CoordovaNavy
                                )
                            }
                            Text("Parameters: ${methodInfo.requiredParametersSummary}", style = MaterialTheme.typography.bodySmall, color = CoordovaCharcoal)
                            Text("Assumptions: ${methodInfo.assumptions}", style = MaterialTheme.typography.bodySmall, color = CoordovaCharcoal)
                            Text("Limitations: ${methodInfo.limitations}", style = MaterialTheme.typography.bodySmall, color = Color(0xFFB45309))
                        }
                    }
                }

                Text("Parameter Estimation Mode", style = MaterialTheme.typography.labelLarge)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ParameterEstimationMode.entries.forEach { mode ->
                        FilterChip(
                            selected = state.estimationMode == mode,
                            onClick = { viewModel.updateState { it.copy(estimationMode = mode) } },
                            label = { Text(mode.label) }
                        )
                    }
                }

                if (state.method == TransformationMethod.ROTATION_ONLY) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedTextField(
                            value = state.pivotEasting,
                            onValueChange = { v -> viewModel.updateState { it.copy(pivotEasting = v) } },
                            label = { Text("Pivot E0 (m)") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.pivotNorthing,
                            onValueChange = { v -> viewModel.updateState { it.copy(pivotNorthing = v) } },
                            label = { Text("Pivot N0 (m)") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                // Direct parameter entry fields
                if (state.estimationMode == ParameterEstimationMode.DIRECT_PARAMETERS) {
                    HorizontalDivider()
                    Text("Direct Parameters", style = MaterialTheme.typography.labelLarge, color = CoordovaNavy)
                    when (state.method) {
                        TransformationMethod.TRANSLATION_ONLY -> {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = state.directTe,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directTe = v) } },
                                    label = { Text("Delta E (m)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.directTn,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directTn = v) } },
                                    label = { Text("Delta N (m)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }

                        TransformationMethod.ROTATION_ONLY -> {
                            OutlinedTextField(
                                value = state.directRotationDeg,
                                onValueChange = { v -> viewModel.updateState { it.copy(directRotationDeg = v) } },
                                label = { Text("CCW Rotation Angle theta (deg)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }

                        TransformationMethod.RIGID_TRANSLATION_ROTATION,
                        TransformationMethod.HELMERT_SIMILARITY -> {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = state.directTe,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directTe = v) } },
                                    label = { Text("Shift T_E (m)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.directTn,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directTn = v) } },
                                    label = { Text("Shift T_N (m)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = state.directRotationDeg,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directRotationDeg = v) } },
                                    label = { Text("CCW theta (deg)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                if (state.method == TransformationMethod.HELMERT_SIMILARITY) {
                                    OutlinedTextField(
                                        value = state.directScale,
                                        onValueChange = { v -> viewModel.updateState { it.copy(directScale = v) } },
                                        label = { Text("Scale s") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }

                        TransformationMethod.AFFINE_2D -> {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                OutlinedTextField(
                                    value = state.directAffineA0,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directAffineA0 = v) } },
                                    label = { Text("a0") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.directAffineA1,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directAffineA1 = v) } },
                                    label = { Text("a1") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.directAffineA2,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directAffineA2 = v) } },
                                    label = { Text("a2") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                OutlinedTextField(
                                    value = state.directAffineB0,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directAffineB0 = v) } },
                                    label = { Text("b0") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.directAffineB1,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directAffineB1 = v) } },
                                    label = { Text("b1") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = state.directAffineB2,
                                    onValueChange = { v -> viewModel.updateState { it.copy(directAffineB2 = v) } },
                                    label = { Text("b2") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
            }
        }

        // Control Point Pairs Card
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (state.estimationMode == ParameterEstimationMode.DIRECT_PARAMETERS) {
                                "Control Check Points (${state.controlPoints.size})"
                            } else {
                                "Control Point Pairs (${state.controlPoints.size} · min ${methodInfo.minControlPoints})"
                            },
                            style = MaterialTheme.typography.titleMedium
                        )
                        Text(
                            text = "Optional weights w > 0 default to 1.0.",
                            style = MaterialTheme.typography.bodySmall,
                            color = CoordovaMuted
                        )
                    }
                    OutlinedButton(onClick = {
                        csvDraft = "CTRL-01, 100, 100, 500070.7248, 800122.4990, 1\nCTRL-02, 500, 100, 500457.1628, 800226.0468, 1"
                        csvDialogMode = true
                    }) {
                        Icon(Icons.Outlined.UploadFile, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text("CSV")
                    }
                }

                state.controlPoints.forEachIndexed { idx, row ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("CP #${idx + 1}", style = MaterialTheme.typography.labelLarge, color = CoordovaNavy)
                                if (state.controlPoints.size > 1) {
                                    IconButton(onClick = { viewModel.removeControlRow(row.uid) }) {
                                        Icon(Icons.Outlined.Delete, contentDescription = "Delete CP", tint = CoordovaError)
                                    }
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = row.pointId,
                                    onValueChange = { v -> viewModel.updateControlRow(row.uid) { it.copy(pointId = v) } },
                                    label = { Text("Point ID") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1.4f)
                                )
                                OutlinedTextField(
                                    value = row.weight,
                                    onValueChange = { v -> viewModel.updateControlRow(row.uid) { it.copy(weight = v) } },
                                    label = { Text("Weight") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = row.sourceEasting,
                                    onValueChange = { v -> viewModel.updateControlRow(row.uid) { it.copy(sourceEasting = v) } },
                                    label = { Text("Source E") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = row.sourceNorthing,
                                    onValueChange = { v -> viewModel.updateControlRow(row.uid) { it.copy(sourceNorthing = v) } },
                                    label = { Text("Source N") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = row.targetEasting,
                                    onValueChange = { v -> viewModel.updateControlRow(row.uid) { it.copy(targetEasting = v) } },
                                    label = { Text("Target E") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = row.targetNorthing,
                                    onValueChange = { v -> viewModel.updateControlRow(row.uid) { it.copy(targetNorthing = v) } },
                                    label = { Text("Target N") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }

                OutlinedButton(
                    onClick = { viewModel.addControlRow() },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Add Control Pair")
                }
            }
        }

        // Additional Points Card
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Additional Source Points to Transform (${state.additionalPoints.size})",
                    style = MaterialTheme.typography.titleMedium
                )
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(onClick = {
                        csvDraft = "BDY-1, 250.000, 220.000\nBDY-2, 380.500, 310.250"
                        csvDialogMode = false
                    }) {
                        Icon(Icons.Outlined.UploadFile, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text("Import CSV")
                    }
                    if (importableStations.isNotEmpty()) {
                        OutlinedButton(onClick = { showStationPicker = true }) {
                            Text("Import Project Station (${importableStations.size})")
                        }
                    }
                }

                state.additionalPoints.forEach { pt ->
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = pt.pointId,
                            onValueChange = { v -> viewModel.updateAdditionalRow(pt.uid) { it.copy(pointId = v) } },
                            label = { Text("ID") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = pt.sourceEasting,
                            onValueChange = { v -> viewModel.updateAdditionalRow(pt.uid) { it.copy(sourceEasting = v) } },
                            label = { Text("Src E") },
                            singleLine = true,
                            modifier = Modifier.weight(1.2f)
                        )
                        OutlinedTextField(
                            value = pt.sourceNorthing,
                            onValueChange = { v -> viewModel.updateAdditionalRow(pt.uid) { it.copy(sourceNorthing = v) } },
                            label = { Text("Src N") },
                            singleLine = true,
                            modifier = Modifier.weight(1.2f)
                        )
                        IconButton(onClick = { viewModel.removeAdditionalRow(pt.uid) }) {
                            Icon(Icons.Outlined.Delete, contentDescription = "Remove point", tint = CoordovaError)
                        }
                    }
                }

                OutlinedButton(onClick = { viewModel.addAdditionalRow() }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Outlined.Add, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Add Point to Transform")
                }
            }
        }

        // Actions
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = { viewModel.calculate() },
                colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                modifier = Modifier.weight(1f)
            ) {
                Text("Compute Transformation")
            }
            OutlinedButton(onClick = { viewModel.resetToSample() }) {
                Icon(Icons.Outlined.RestartAlt, contentDescription = "Sample")
                Spacer(Modifier.width(4.dp))
                Text("Sample")
            }
        }

        state.errorMessage?.let { err ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFFEE2E2),
                border = BorderStroke(1.dp, Color(0xFFFECACA)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(err, color = CoordovaError, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(12.dp))
            }
        }

        state.statusMessage?.let { msg ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFECFDF5),
                border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(msg, color = CoordovaTealDark, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(12.dp))
            }
        }

        savedBanner?.let { msg ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFECFDF5),
                border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(msg, color = CoordovaTealDark, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(12.dp))
            }
        }

        // Results Section
        state.result?.let { res ->
            if (res.warnings.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color(0xFFFFFBEB),
                    border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Diagnostic & Suitability Notices", style = MaterialTheme.typography.labelLarge, color = Color(0xFF92400E))
                        res.warnings.forEach { w ->
                            Text("• $w", style = MaterialTheme.typography.bodySmall, color = Color(0xFF78350F))
                        }
                    }
                }
            }

            // Equations & Parameter Summary Card
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, CoordovaTeal),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(res.methodInfo.title, style = MaterialTheme.typography.titleMedium, color = CoordovaNavy)
                    Text(res.parameters.equationE, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall, color = CoordovaNavy)
                    Text(res.parameters.equationN, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall, color = CoordovaNavy)
                    HorizontalDivider()
                    val residualPrecision = coordPrecision.coerceAtLeast(4)
                    MetricLine("Translation T_E / a_0", "${SurveyMath.formatFixedClean(res.parameters.a0, coordPrecision)} m")
                    MetricLine("Translation T_N / b_0", "${SurveyMath.formatFixedClean(res.parameters.b0, coordPrecision)} m")
                    MetricLine(
                        "Scale Factor(s)",
                        if (res.method == TransformationMethod.AFFINE_2D) {
                            "sE=${SurveyMath.formatFixedClean(res.parameters.scaleE, 7)}, sN=${SurveyMath.formatFixedClean(res.parameters.scaleN, 7)}"
                        } else {
                            SurveyMath.formatFixedClean(res.parameters.scaleFactor, 8)
                        }
                    )
                    MetricLine("Rotation Angle (CCW)", "${SurveyMath.formatFixedClean(res.parameters.rotationDegrees, 5)}° (${res.parameters.rotationDms.formatted(3)})")
                    MetricLine("Axis Shear / Det", "${SurveyMath.formatFixedClean(res.parameters.shearAngleDegrees, 5)}° · det=${SurveyMath.formatFixedClean(res.parameters.determinant, 7)}")
                    HorizontalDivider()
                    MetricLine("Degrees of Freedom", res.accuracy.degreesOfFreedom?.toString() ?: "Direct")
                    MetricLine("Planar RMSE", res.accuracy.rmsePlanar?.let { "${SurveyMath.formatFixedClean(it, residualPrecision)} m" } ?: "—")
                    MetricLine("RMSE (E / N)", "${res.accuracy.rmseEasting?.let { SurveyMath.formatFixedClean(it, residualPrecision) } ?: "—"} / ${res.accuracy.rmseNorthing?.let { SurveyMath.formatFixedClean(it, residualPrecision) } ?: "—"} m")
                    MetricLine("Sigma0 (Unit Weight)", res.accuracy.sigmaUnitWeight?.let { "${SurveyMath.formatFixedClean(it, residualPrecision)} m" } ?: "—")
                    MetricLine("Max Radial Residual", res.accuracy.maxRadialResidual?.let { "${SurveyMath.formatFixedClean(it, residualPrecision)} m (${res.accuracy.maxResidualPointId ?: ""})" } ?: "—")
                }
            }

            // Residuals Table
            if (res.residuals.isNotEmpty()) {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Control Point Residuals (v = Computed - Target)", style = MaterialTheme.typography.titleMedium)
                        res.residuals.forEach { r ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Color(0xFFF8FAFC),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    val residualPrec = coordPrecision.coerceAtLeast(4)
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${r.pointId} (w=${SurveyMath.formatFixedClean(r.weight, 2)})", fontWeight = FontWeight.Bold, color = CoordovaNavy)
                                        Text("Radial: ${SurveyMath.formatFixedClean(r.radialResidual, residualPrec)} m", fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall, color = CoordovaTealDark)
                                    }
                                    Text(
                                        "Comp: (${SurveyMath.formatFixedClean(r.computedEasting, coordPrecision)}, ${SurveyMath.formatFixedClean(r.computedNorthing, coordPrecision)})",
                                        fontFamily = FontFamily.Monospace,
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                    Text(
                                        "Res: vE=${SurveyMath.formatSignedFixed(r.residualEasting, residualPrec)} m · vN=${SurveyMath.formatSignedFixed(r.residualNorthing, residualPrec)} m",
                                        fontFamily = FontFamily.Monospace,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaMuted
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Transformed Additional Points
            if (res.transformedPoints.isNotEmpty()) {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Transformed Coordinate Schedule", style = MaterialTheme.typography.titleMedium)
                        res.transformedPoints.forEach { pt ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Color(0xFFF8FAFC),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(pt.pointId, fontWeight = FontWeight.Bold, color = CoordovaNavy)
                                    Text(
                                        "Target: E ${SurveyMath.formatFixedClean(pt.transformedEasting, coordPrecision)} m · N ${SurveyMath.formatFixedClean(pt.transformedNorthing, coordPrecision)} m",
                                        fontFamily = FontFamily.Monospace,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaTealDark
                                    )
                                    Text(
                                        "Source: (${SurveyMath.formatFixedClean(pt.sourceEasting, coordPrecision)}, ${SurveyMath.formatFixedClean(pt.sourceNorthing, coordPrecision)}) · dE=${SurveyMath.formatSignedFixed(pt.deltaE, coordPrecision)}, dN=${SurveyMath.formatSignedFixed(pt.deltaN, coordPrecision)}",
                                        fontFamily = FontFamily.Monospace,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaMuted
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Save & CSV Share Actions
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        val inp = state.lastInput
                        if (inp != null) {
                            onSaveTransformation(inp, res)
                            savedBanner = "Saved \"${res.transformationName}\" to local project storage & Survey Reports."
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Save, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Save to Project")
                }
                OutlinedButton(
                    onClick = {
                        val csv = CoordinateTransformationMath.exportToCsv(res)
                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/csv"
                            putExtra(Intent.EXTRA_SUBJECT, "Coordova Coordinate Transformation: ${res.transformationName}")
                            putExtra(Intent.EXTRA_TEXT, csv)
                        }
                        runCatching {
                            context.startActivity(Intent.createChooser(shareIntent, "Export Transformation CSV"))
                        }
                    }
                ) {
                    Icon(Icons.Outlined.Share, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("CSV")
                }
            }
        }
    }

    // CSV Import Dialog
    csvDialogMode?.let { isControl ->
        AlertDialog(
            onDismissRequest = { csvDialogMode = null },
            title = {
                Text(if (isControl) "Import Control Pairs CSV" else "Import Source Points CSV")
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = if (isControl) {
                            "Columns: PointID, SourceE, SourceN, TargetE, TargetN [, Weight]"
                        } else {
                            "Columns: PointID, SourceE, SourceN"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaMuted
                    )
                    OutlinedTextField(
                        value = csvDraft,
                        onValueChange = { csvDraft = it },
                        minLines = 5,
                        maxLines = 10,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    viewModel.importCsv(csvDraft, isControl)
                    csvDialogMode = null
                }) {
                    Text("Import")
                }
            },
            dismissButton = {
                TextButton(onClick = { csvDialogMode = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    // Project Station Picker Dialog
    if (showStationPicker) {
        AlertDialog(
            onDismissRequest = { showStationPicker = false },
            title = { Text("Import Saved Project Station") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    importableStations.forEach { st ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth(),
                            onClick = {
                                viewModel.importProjectStation(st)
                                showStationPicker = false
                            }
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text("${st.pointId} · ${st.sourceLabel}", fontWeight = FontWeight.SemiBold, color = CoordovaNavy)
                                Text(
                                    "E ${SurveyMath.formatFixedClean(st.easting, 4)}, N ${SurveyMath.formatFixedClean(st.northing, 4)}",
                                    fontFamily = FontFamily.Monospace,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CoordovaMuted
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showStationPicker = false }) { Text("Close") }
            }
        )
    }
}

@Composable
private fun MetricLine(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = CoordovaMuted)
        Spacer(Modifier.width(8.dp))
        Text(value, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold, color = CoordovaNavy)
    }
}
