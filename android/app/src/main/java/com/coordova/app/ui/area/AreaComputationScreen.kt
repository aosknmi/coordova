package com.coordova.app.ui.area

import android.content.Intent
import android.graphics.Paint
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.SwapVert
import androidx.compose.material.icons.outlined.UploadFile
import androidx.compose.material.icons.outlined.WarningAmber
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.AreaComputationMath
import com.coordova.app.domain.surveying.AreaConvertUnit
import com.coordova.app.domain.surveying.PolygonAreaInput
import com.coordova.app.domain.surveying.PolygonAreaResult
import com.coordova.app.domain.surveying.PolygonOrientation
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark
import kotlin.math.max
import kotlin.math.min

@Composable
fun AreaComputationScreen(
    viewModel: AreaComputationViewModel = viewModel(),
    savedRecords: List<SavedProjectRecord>,
    coordPrecision: Int = 4,
    distPrecision: Int = 4,
    onBack: (() -> Unit)? = null,
    onSaveArea: (PolygonAreaInput, PolygonAreaResult) -> Unit
) {
    val state = viewModel.uiState
    val context = LocalContext.current
    val importableSources = remember(savedRecords) {
        AreaComputationViewModel.extractSources(savedRecords)
    }
    val savedAreas = remember(savedRecords) {
        savedRecords.filter { it.type == "AREA" }
    }

    var showCsvDialog by remember { mutableStateOf(false) }
    var csvDraft by remember { mutableStateOf("") }
    var csvError by remember { mutableStateOf<String?>(null) }
    var showImportDialog by remember { mutableStateOf(false) }
    var savedBanner by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 10,
            categoryLabel = "Advanced Surveying",
            title = "Area Computation",
            description = "Coordinate (shoelace) method with automatic closure, CW/CCW orientation check, unit conversion, and polygon topology validation.",
            onBack = onBack
        )

        // Saved Areas quick reload bar
        if (savedAreas.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Reload Saved Area Parcel", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        savedAreas.take(6).forEach { rec ->
                            OutlinedButton(onClick = { viewModel.loadSavedRecord(rec) }) {
                                Text(rec.title, maxLines = 1)
                            }
                        }
                    }
                }
            }
        }

        // Parcel Name & Unit Selector
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = state.parcelName,
                    onValueChange = { viewModel.updateParcelName(it) },
                    label = { Text("Parcel / Polygon Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Primary Display Unit", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AreaConvertUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.displayUnit == u,
                            onClick = { viewModel.updateDisplayUnit(u) },
                            label = { Text("${u.symbol} · ${u.title}") }
                        )
                    }
                }

                // Action Tools Row
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(onClick = { viewModel.reverseOrder() }) {
                        Icon(Icons.Outlined.SwapVert, contentDescription = null)
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Reverse CW ↔ CCW")
                    }
                    OutlinedButton(onClick = {
                        csvError = null
                        showCsvDialog = true
                    }) {
                        Icon(Icons.Outlined.UploadFile, contentDescription = null)
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Paste CSV")
                    }
                    if (importableSources.isNotEmpty()) {
                        OutlinedButton(onClick = { showImportDialog = true }) {
                            Icon(Icons.Outlined.FolderOpen, contentDescription = null)
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("From Project")
                        }
                    }
                    OutlinedButton(onClick = { viewModel.resetSample() }) {
                        Icon(Icons.Outlined.RestartAlt, contentDescription = null)
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Sample")
                    }
                }
            }
        }

        // Coordinate Schedule Editor
        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Ordered Coordinate Schedule (${state.vertices.size} vertices)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    OutlinedButton(onClick = { viewModel.addVertex() }) {
                        Icon(Icons.Outlined.Add, contentDescription = null)
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Add")
                    }
                }

                state.vertices.forEachIndexed { idx, row ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    "Vertex #${idx + 1}",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = CoordovaNavy,
                                    fontWeight = FontWeight.Bold
                                )
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = { viewModel.moveVertex(idx, -1) },
                                        enabled = idx > 0
                                    ) {
                                        Icon(Icons.Outlined.ArrowUpward, contentDescription = "Move up")
                                    }
                                    IconButton(
                                        onClick = { viewModel.moveVertex(idx, 1) },
                                        enabled = idx < state.vertices.lastIndex
                                    ) {
                                        Icon(Icons.Outlined.ArrowDownward, contentDescription = "Move down")
                                    }
                                    IconButton(
                                        onClick = { viewModel.deleteVertex(row.id) },
                                        enabled = state.vertices.size > 3
                                    ) {
                                        Icon(Icons.Outlined.Delete, contentDescription = "Delete vertex", tint = CoordovaError)
                                    }
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedTextField(
                                    value = row.pointId,
                                    onValueChange = { viewModel.updateVertex(row.id, pointId = it) },
                                    label = { Text("ID") },
                                    singleLine = true,
                                    modifier = Modifier.weight(0.75f)
                                )
                                OutlinedTextField(
                                    value = row.easting,
                                    onValueChange = { viewModel.updateVertex(row.id, easting = it) },
                                    label = { Text("Easting (m)") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    modifier = Modifier.weight(1.25f)
                                )
                                OutlinedTextField(
                                    value = row.northing,
                                    onValueChange = { viewModel.updateVertex(row.id, northing = it) },
                                    label = { Text("Northing (m)") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    modifier = Modifier.weight(1.25f)
                                )
                            }
                        }
                    }
                }

                Text(
                    "Boundary automatically closes from ${state.vertices.lastOrNull()?.pointId ?: "Pn"} → ${state.vertices.firstOrNull()?.pointId ?: "P1"}.",
                    style = MaterialTheme.typography.bodySmall,
                    color = CoordovaMuted
                )

                state.errorMessage?.let { err ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFFFE4E6),
                        border = BorderStroke(1.dp, Color(0xFFFDA4AF)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            err,
                            color = CoordovaError,
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }

                Button(
                    onClick = {
                        savedBanner = null
                        viewModel.calculate()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                ) {
                    Text("Compute Polygon Area & Perimeter", fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // Results Section
        state.result?.let { res ->
            if (res.warnings.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = if (res.isTopologyValid) Color(0xFFFEF3C7) else Color(0xFFFFE4E6),
                    border = BorderStroke(1.dp, if (res.isTopologyValid) Color(0xFFFDE68A) else Color(0xFFFDA4AF)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            Icons.Outlined.WarningAmber,
                            contentDescription = null,
                            tint = if (res.isTopologyValid) Color(0xFF92400E) else CoordovaError
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                if (res.isTopologyValid) "Boundary Input Notice" else "Topology Warning — Result May Be Invalid",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (res.isTopologyValid) Color(0xFF92400E) else CoordovaError
                            )
                            res.warnings.forEach { w ->
                                Text("• $w", style = MaterialTheme.typography.bodySmall, color = CoordovaCharcoal)
                            }
                        }
                    }
                }
            }

            // Hero Result Card
            val dec = if (res.displayUnit == AreaConvertUnit.SQ_KILOMETRES || res.displayUnit == AreaConvertUnit.HECTARES || res.displayUnit == AreaConvertUnit.ACRES) 6 else coordPrecision
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = CoordovaNavy,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            res.parcelName,
                            style = MaterialTheme.typography.titleMedium,
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            if (res.isTopologyValid) "VALID SIMPLE POLYGON" else "TOPOLOGY WARNING",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (res.isTopologyValid) CoordovaTeal else Color(0xFFFDA4AF),
                            fontFamily = FontFamily.Monospace
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White.copy(alpha = 0.1f),
                            modifier = Modifier.weight(1f)
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text("Absolute Area (${res.displayUnit.symbol})", style = MaterialTheme.typography.labelSmall, color = Color.White.copy(alpha = 0.75f))
                                Text(
                                    "${SurveyMath.formatFixedClean(res.absoluteAreaInDisplayUnit, dec)} ${res.displayUnit.symbol}",
                                    style = MaterialTheme.typography.titleLarge,
                                    color = Color.White,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold
                                )
                                if (res.displayUnit != AreaConvertUnit.SQ_METRES) {
                                    Text(
                                        "${SurveyMath.formatFixedClean(res.absoluteAreaSqMetres, coordPrecision)} m²",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaTeal,
                                        fontFamily = FontFamily.Monospace
                                    )
                                }
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White.copy(alpha = 0.1f),
                            modifier = Modifier.weight(1f)
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text("Signed Area (${res.displayUnit.symbol})", style = MaterialTheme.typography.labelSmall, color = Color.White.copy(alpha = 0.75f))
                                Text(
                                    "${SurveyMath.formatSignedFixed(res.signedAreaInDisplayUnit, dec)} ${res.displayUnit.symbol}",
                                    style = MaterialTheme.typography.titleLarge,
                                    color = Color.White,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    res.orientation.label,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CoordovaTeal
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text("Perimeter", style = MaterialTheme.typography.labelSmall, color = Color.White.copy(alpha = 0.7f))
                            Text(
                                "${SurveyMath.formatFixedClean(res.perimeterMetres, distPrecision)} m",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color.White,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("Centroid (E, N)", style = MaterialTheme.typography.labelSmall, color = Color.White.copy(alpha = 0.7f))
                            Text(
                                if (res.centroidEasting != null && res.centroidNorthing != null) {
                                    "${SurveyMath.formatFixedClean(res.centroidEasting, coordPrecision)}, ${SurveyMath.formatFixedClean(res.centroidNorthing, coordPrecision)}"
                                } else "Undefined",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color.White,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }

            // Save & Share Actions
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        val inp = state.lastInput ?: return@Button
                        onSaveArea(inp, res)
                        savedBanner = "Saved \"${res.parcelName}\" to local project records."
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Save, contentDescription = null)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Save to Project")
                }

                OutlinedButton(
                    onClick = {
                        val csv = AreaComputationMath.exportPolygonAreaToCsv(res)
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/csv"
                            putExtra(Intent.EXTRA_SUBJECT, "COORDOVA Area — ${res.parcelName}")
                            putExtra(Intent.EXTRA_TEXT, csv)
                        }
                        runCatching {
                            context.startActivity(Intent.createChooser(intent, "Share Polygon Area CSV"))
                        }
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Share, contentDescription = null)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Share CSV")
                }
            }

            savedBanner?.let { banner ->
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color(0xFFE9F8F5),
                    border = BorderStroke(1.dp, CoordovaTeal.copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(banner, color = CoordovaNavy, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(10.dp))
                }
            }

            // Polygon Canvas Plot with Vertex Labels & North Arrow
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Polygon Plot & Orientation", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(
                            "${res.vertexCount} vertices · ${
                                when (res.orientation) {
                                    PolygonOrientation.ANTICLOCKWISE -> "CCW (+)"
                                    PolygonOrientation.CLOCKWISE -> "CW (−)"
                                    PolygonOrientation.DEGENERATE -> "Degenerate"
                                }
                            }",
                            style = MaterialTheme.typography.labelMedium,
                            color = if (res.isTopologyValid) CoordovaTealDark else CoordovaError,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                    PolygonCanvasPlot(result = res)
                }
            }

            // All Supported Area Units Conversion Card
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Converted Area Units", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    AreaConvertUnit.entries.forEach { u ->
                        val unitDec = if (u == AreaConvertUnit.SQ_KILOMETRES || u == AreaConvertUnit.HECTARES || u == AreaConvertUnit.ACRES) 6 else coordPrecision
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("${u.title} (${u.symbol})", style = MaterialTheme.typography.bodyMedium, color = CoordovaCharcoal)
                            Text(
                                SurveyMath.formatFixedClean(res.convertedAreas[u] ?: 0.0, unitDec),
                                style = MaterialTheme.typography.bodyMedium,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.SemiBold,
                                color = CoordovaNavy
                            )
                        }
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                    }
                }
            }

            // Boundary Edge & Shifted Shoelace Schedule
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Boundary Legs & Shoelace Schedule", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    res.edges.forEach { edge ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    "${edge.edgeIndex + 1}. ${edge.fromPointId} → ${edge.toPointId}${if (edge.isClosingEdge) " (Close)" else ""}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = CoordovaNavy
                                )
                                Text(
                                    "D = ${SurveyMath.formatFixedClean(edge.lengthMetres, distPrecision)} m · WCB ${edge.wcbDms.formatted()}",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = CoordovaMuted
                                )
                            }
                            Text(
                                SurveyMath.formatSignedFixed(edge.shiftedCrossTerm, coordPrecision),
                                style = MaterialTheme.typography.bodySmall,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.SemiBold,
                                color = CoordovaCharcoal
                            )
                        }
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                    }
                    Text(
                        "Sum 2A = ${SurveyMath.formatSignedFixed(res.twiceSignedAreaSqMetres, coordPrecision)} m² · Perimeter = ${SurveyMath.formatFixedClean(res.perimeterMetres, distPrecision)} m",
                        style = MaterialTheme.typography.labelLarge,
                        fontFamily = FontFamily.Monospace,
                        color = CoordovaTealDark
                    )
                }
            }
        }
    }

    if (showCsvDialog) {
        AlertDialog(
            onDismissRequest = { showCsvDialog = false },
            title = { Text("Paste Polygon Vertices CSV") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Format: PointID, Easting, Northing (one vertex per line).", style = MaterialTheme.typography.bodySmall)
                    OutlinedTextField(
                        value = csvDraft,
                        onValueChange = { csvDraft = it },
                        minLines = 4,
                        maxLines = 8,
                        placeholder = { Text("P1, 500100, 800200\nP2, 500260, 800200\nP3, 500260, 800320") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    csvError?.let {
                        Text(it, color = CoordovaError, style = MaterialTheme.typography.bodySmall)
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    val err = viewModel.importCsv(csvDraft)
                    if (err == null) {
                        showCsvDialog = false
                        csvDraft = ""
                    } else {
                        csvError = err
                    }
                }) { Text("Load Vertices") }
            },
            dismissButton = {
                TextButton(onClick = { showCsvDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showImportDialog) {
        AlertDialog(
            onDismissRequest = { showImportDialog = false },
            title = { Text("Import Vertices from Project") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.verticalScroll(rememberScrollState())) {
                    importableSources.forEach { src ->
                        Surface(
                            onClick = {
                                viewModel.importSource(src)
                                showImportDialog = false
                            },
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text(src.badge, style = MaterialTheme.typography.labelSmall, color = CoordovaTealDark)
                                Text(src.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                                Text(src.subtitle, style = MaterialTheme.typography.bodySmall, color = CoordovaMuted)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showImportDialog = false }) { Text("Close") }
            }
        )
    }
}

@Composable
private fun PolygonCanvasPlot(result: PolygonAreaResult) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color(0xFFF8FAFC),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier
            .fillMaxWidth()
            .height(270.dp)
    ) {
        Canvas(modifier = Modifier.fillMaxSize().padding(14.dp)) {
            val verts = result.vertices
            if (verts.size < 3) return@Canvas

            val pad = 34f
            val minE = result.boundingBox.minE
            val maxE = result.boundingBox.maxE
            val minN = result.boundingBox.minN
            val maxN = result.boundingBox.maxN

            val spanE = max(maxE - minE, 1e-3)
            val spanN = max(maxN - minN, 1e-3)
            val scale = min((size.width - pad * 2) / spanE, (size.height - pad * 2) / spanN)
            val centerE = (minE + maxE) * 0.5
            val centerN = (minN + maxN) * 0.5

            fun toScreen(e: Double, n: Double): Offset = Offset(
                x = (size.width * 0.5 + (e - centerE) * scale).toFloat(),
                y = (size.height * 0.5 - (n - centerN) * scale).toFloat()
            )

            val screenPts = verts.map { toScreen(it.easting, it.northing) }

            // Polygon fill
            val polyPath = Path().apply {
                moveTo(screenPts.first().x, screenPts.first().y)
                for (i in 1 until screenPts.size) {
                    lineTo(screenPts[i].x, screenPts[i].y)
                }
                close()
            }
            val fillColor = if (result.isTopologyValid) CoordovaTeal.copy(alpha = 0.16f) else CoordovaError.copy(alpha = 0.14f)
            val strokeColor = if (result.isTopologyValid) CoordovaNavy else CoordovaError
            drawPath(polyPath, color = fillColor)

            // Edges (dashed closing edge)
            for (i in screenPts.indices) {
                val p1 = screenPts[i]
                val p2 = screenPts[(i + 1) % screenPts.size]
                val isClosing = i == screenPts.lastIndex
                drawLine(
                    color = if (isClosing && result.isTopologyValid) CoordovaTealDark else strokeColor,
                    start = p1,
                    end = p2,
                    strokeWidth = 4f,
                    pathEffect = if (isClosing) PathEffect.dashPathEffect(floatArrayOf(14f, 8f), 0f) else null
                )
            }

            // Centroid marker
            if (result.centroidEasting != null && result.centroidNorthing != null) {
                val cg = toScreen(result.centroidEasting, result.centroidNorthing)
                drawCircle(color = CoordovaTeal, radius = 6f, center = cg)
                drawCircle(color = CoordovaNavy, radius = 6f, center = cg, style = Stroke(width = 2.5f))
            }

            // Self-intersection warning markers
            result.selfIntersections.forEach { hit ->
                val hp = toScreen(hit.easting, hit.northing)
                drawCircle(color = Color(0xFFFFE4E6), radius = 12f, center = hp)
                drawLine(color = CoordovaError, start = Offset(hp.x - 6f, hp.y - 6f), end = Offset(hp.x + 6f, hp.y + 6f), strokeWidth = 3.5f)
                drawLine(color = CoordovaError, start = Offset(hp.x - 6f, hp.y + 6f), end = Offset(hp.x + 6f, hp.y - 6f), strokeWidth = 3.5f)
            }

            // North Arrow
            val nx = size.width - 20f
            val ny = 22f
            drawCircle(color = Color.White, radius = 16f, center = Offset(nx, ny))
            drawCircle(color = Color(0xFFCBD5E1), radius = 16f, center = Offset(nx, ny), style = Stroke(width = 1.5f))
            drawLine(color = CoordovaNavy, start = Offset(nx, ny + 8f), end = Offset(nx, ny - 8f), strokeWidth = 2.5f)
            drawLine(color = CoordovaNavy, start = Offset(nx, ny - 8f), end = Offset(nx - 4f, ny - 2f), strokeWidth = 2.5f)
            drawLine(color = CoordovaNavy, start = Offset(nx, ny - 8f), end = Offset(nx + 4f, ny - 2f), strokeWidth = 2.5f)

            // Vertex nodes & nativeCanvas text labels
            val labelPaint = Paint().apply {
                color = android.graphics.Color.parseColor("#102B46")
                textSize = 24f
                isFakeBoldText = true
                isAntiAlias = true
            }
            val northPaint = Paint().apply {
                color = android.graphics.Color.parseColor("#102B46")
                textSize = 20f
                isFakeBoldText = true
                isAntiAlias = true
                textAlign = Paint.Align.CENTER
            }
            drawContext.canvas.nativeCanvas.drawText("N", nx, ny + 30f, northPaint)

            screenPts.forEachIndexed { idx, pt ->
                val isStart = idx == 0
                drawCircle(
                    color = if (isStart) CoordovaNavy else Color.White,
                    radius = if (isStart) 8f else 6.5f,
                    center = pt
                )
                drawCircle(color = strokeColor, radius = if (isStart) 8f else 6.5f, center = pt, style = Stroke(width = 3f))
                val label = if (isStart) "${verts[idx].pointId} (Start)" else verts[idx].pointId
                val lx = if (pt.x > size.width - 90f) pt.x - 75f else pt.x + 12f
                val ly = if (pt.y < 32f) pt.y + 24f else pt.y - 10f
                drawContext.canvas.nativeCanvas.drawText(label, lx, ly, labelPaint)
            }
        }
    }
}
