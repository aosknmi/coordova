package com.coordova.app.ui.traverse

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
import androidx.compose.material.icons.outlined.Share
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.DistanceUnit
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.TraverseInput
import com.coordova.app.domain.surveying.TraverseResult
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

@Composable
fun TraverseScreen(
    viewModel: TraverseViewModel = viewModel(),
    savedTraverses: List<SavedProjectRecord>,
    coordPrecision: Int = 4,
    distPrecision: Int = 4,
    onBack: (() -> Unit)? = null,
    onSaveTraverse: (TraverseInput, TraverseResult) -> Unit
) {
    val state = viewModel.uiState
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 4,
            categoryLabel = "Traverse Surveying",
            title = "Sequential Traverse Computation",
            description = "Compute connected survey legs sequentially. Each calculated station feeds the next leg.",
            onBack = onBack
        )

        // Setup Card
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
                Text("Traverse Setup", style = MaterialTheme.typography.titleMedium)

                OutlinedTextField(
                    value = state.traverseName,
                    onValueChange = { v -> viewModel.updateHeader { it.copy(traverseName = v) } },
                    label = { Text("Traverse / Project Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = state.startStation,
                    onValueChange = { v -> viewModel.updateHeader { it.copy(startStation = v) } },
                    label = { Text("Starting Station Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = state.startEasting,
                        onValueChange = { v -> viewModel.updateHeader { it.copy(startEasting = v) } },
                        label = { Text("Starting Easting (m)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = state.startNorthing,
                        onValueChange = { v -> viewModel.updateHeader { it.copy(startNorthing = v) } },
                        label = { Text("Starting Northing (m)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }

                Text("Bearing Format & Angle Input", style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = state.bearingSystem == BearingSystem.WCB,
                        onClick = { viewModel.updateHeader { it.copy(bearingSystem = BearingSystem.WCB) } },
                        label = { Text("WCB") }
                    )
                    FilterChip(
                        selected = state.bearingSystem == BearingSystem.QB,
                        onClick = { viewModel.updateHeader { it.copy(bearingSystem = BearingSystem.QB) } },
                        label = { Text("QB") }
                    )
                    FilterChip(
                        selected = state.angleFormat == AngleFormat.DECIMAL,
                        onClick = { viewModel.updateHeader { it.copy(angleFormat = AngleFormat.DECIMAL) } },
                        label = { Text("Decimal") }
                    )
                    FilterChip(
                        selected = state.angleFormat == AngleFormat.DMS,
                        onClick = { viewModel.updateHeader { it.copy(angleFormat = AngleFormat.DMS) } },
                        label = { Text("DMS") }
                    )
                }

                Text("Distance Unit", style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DistanceUnit.entries.forEach { unit ->
                        FilterChip(
                            selected = state.distanceUnit == unit,
                            onClick = { viewModel.updateHeader { it.copy(distanceUnit = unit) } },
                            label = { Text("${unit.label} (${unit.symbol})") }
                        )
                    }
                }
            }
        }

        // Dynamic Traverse Legs Section
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Traverse Legs (${state.legs.size})",
                style = MaterialTheme.typography.titleLarge
            )
            OutlinedButton(onClick = { viewModel.addLeg() }) {
                Icon(Icons.Outlined.Add, contentDescription = "Add Leg")
                Spacer(modifier = Modifier.width(4.dp))
                Text("Add Leg")
            }
        }

        state.legs.forEachIndexed { index, leg ->
            val computedLeg = state.result?.legs?.getOrNull(index)
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "Leg ${index + 1}",
                            style = MaterialTheme.typography.titleMedium,
                            color = CoordovaNavy
                        )
                        if (state.legs.size > 1) {
                            IconButton(onClick = { viewModel.removeLeg(index) }) {
                                Icon(
                                    imageVector = Icons.Outlined.Delete,
                                    contentDescription = "Remove Leg ${index + 1}",
                                    tint = CoordovaError
                                )
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = leg.fromStation,
                            onValueChange = { v -> viewModel.updateLeg(index) { it.copy(fromStation = v) } },
                            label = { Text("From Station") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = leg.toStation,
                            onValueChange = { v -> viewModel.updateLeg(index) { it.copy(toStation = v) } },
                            label = { Text("To Station") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    if (state.bearingSystem == BearingSystem.QB) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Quadrant.entries.forEach { q ->
                                FilterChip(
                                    selected = leg.quadrant == q,
                                    onClick = { viewModel.updateLeg(index) { it.copy(quadrant = q) } },
                                    label = { Text(q.name) }
                                )
                            }
                        }
                    }

                    if (state.angleFormat == AngleFormat.DECIMAL) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = leg.bearingDecimal,
                                onValueChange = { v -> viewModel.updateLeg(index) { it.copy(bearingDecimal = v) } },
                                label = {
                                    Text(if (state.bearingSystem == BearingSystem.WCB) "WCB (°)" else "QB (°)")
                                },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = leg.distance,
                                onValueChange = { v -> viewModel.updateLeg(index) { it.copy(distance = v) } },
                                label = { Text("Distance (${state.distanceUnit.symbol})") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    } else {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedTextField(
                                value = leg.dmsDegrees,
                                onValueChange = { v -> viewModel.updateLeg(index) { it.copy(dmsDegrees = v) } },
                                label = { Text("Deg") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = leg.dmsMinutes,
                                onValueChange = { v -> viewModel.updateLeg(index) { it.copy(dmsMinutes = v) } },
                                label = { Text("Min") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = leg.dmsSeconds,
                                onValueChange = { v -> viewModel.updateLeg(index) { it.copy(dmsSeconds = v) } },
                                label = { Text("Sec") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        OutlinedTextField(
                            value = leg.distance,
                            onValueChange = { v -> viewModel.updateLeg(index) { it.copy(distance = v) } },
                            label = { Text("Distance (${state.distanceUnit.symbol})") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    if (computedLeg != null) {
                        HorizontalDivider(color = Color(0xFFE2E8F0))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "Lat: ${SurveyMath.formatSignedFixed(computedLeg.latitude, coordPrecision)} m",
                                style = MaterialTheme.typography.bodyMedium,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(
                                text = "Dep: ${SurveyMath.formatSignedFixed(computedLeg.departure, coordPrecision)} m",
                                style = MaterialTheme.typography.bodyMedium,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "E: ${SurveyMath.formatFixedClean(computedLeg.resultingEasting, coordPrecision)} m",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                fontFamily = FontFamily.Monospace,
                                color = CoordovaNavy
                            )
                            Text(
                                text = "N: ${SurveyMath.formatFixedClean(computedLeg.resultingNorthing, coordPrecision)} m",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                fontFamily = FontFamily.Monospace,
                                color = CoordovaNavy
                            )
                        }
                    }
                }
            }
        }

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

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = { viewModel.calculate() },
                colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                modifier = Modifier.weight(1f)
            ) {
                Text("Calculate Traverse")
            }
            OutlinedButton(
                onClick = { viewModel.reset() },
                modifier = Modifier.weight(1f)
            ) {
                Text("Reset")
            }
        }

        state.result?.let { res ->
            if (res.warnings.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color(0xFFFFFBEB),
                    border = BorderStroke(1.dp, Color(0xFFF59E0B).copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        res.warnings.forEach { warn ->
                            Text(
                                text = "Warning: $warn",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color(0xFF92400E)
                            )
                        }
                    }
                }
            }

            // Coordinate Schedule Card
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
                    Text(
                        text = "Coordinate Schedule — ${res.traverseName}",
                        style = MaterialTheme.typography.titleLarge
                    )

                    Text(
                        text = "Total Dist: ${SurveyMath.formatFixedClean(res.totalDistanceMetres, distPrecision)} m · ΣLat: ${SurveyMath.formatSignedFixed(res.sumLatitude, coordPrecision)} m · ΣDep: ${SurveyMath.formatSignedFixed(res.sumDeparture, coordPrecision)} m",
                        style = MaterialTheme.typography.bodyMedium,
                        color = CoordovaMuted
                    )

                    if (res.isClosedLoop) {
                        Text(
                            text = "Closed Loop Misclosure: ${SurveyMath.formatFixedClean(res.closingMisclosure, coordPrecision)} m",
                            style = MaterialTheme.typography.labelMedium,
                            color = CoordovaTealDark
                        )
                    }

                    val tableScroll = rememberScrollState()
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(tableScroll)
                    ) {
                        ScheduleHeaderRow()
                        HorizontalDivider(color = Color(0xFFCBD5E1))
                        res.schedule.forEach { row ->
                            ScheduleDataRow(
                                station = row.station,
                                easting = SurveyMath.formatFixedClean(row.easting, coordPrecision),
                                northing = SurveyMath.formatFixedClean(row.northing, coordPrecision),
                                latitude = row.latitude?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—",
                                departure = row.departure?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—"
                            )
                            HorizontalDivider(color = Color(0xFFF1F5F9))
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                val input = state.lastCalculatedInput
                                if (input != null) {
                                    onSaveTraverse(input, res)
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaTeal),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Save Traverse")
                        }
                        OutlinedButton(
                            onClick = {
                                val csv = viewModel.buildCsvExport() ?: return@OutlinedButton
                                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/csv"
                                    putExtra(Intent.EXTRA_SUBJECT, "${res.traverseName} Coordinate Schedule")
                                    putExtra(Intent.EXTRA_TEXT, csv)
                                }
                                runCatching {
                                    context.startActivity(Intent.createChooser(shareIntent, "Export Coordinate Schedule CSV"))
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Outlined.Share, contentDescription = "Export CSV")
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Export CSV")
                        }
                    }
                }
            }
        }

        // Saved Local Traverses
        if (savedTraverses.isNotEmpty()) {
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
                    Text("Saved Local Traverses", style = MaterialTheme.typography.titleMedium)
                    savedTraverses.forEach { record ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(record.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                Text(
                                    LocalProjectRepository.formatRecordSummary(record, coordPrecision, distPrecision),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = CoordovaMuted
                                )
                            }
                            val parsedInput = record.payloadJson?.let {
                                LocalProjectRepository.deserializeTraverseInput(it)
                            }
                            if (parsedInput != null) {
                                TextButton(onClick = { viewModel.loadTraverseInput(parsedInput) }) {
                                    Text("Reopen")
                                }
                            }
                        }
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
    }
}

@Composable
private fun ScheduleHeaderRow() {
    Row(modifier = Modifier.padding(vertical = 8.dp)) {
        TableCell("Station", widthDp = 92, isHeader = true, alignRight = false)
        TableCell("Easting", widthDp = 122, isHeader = true, alignRight = true)
        TableCell("Northing", widthDp = 122, isHeader = true, alignRight = true)
        TableCell("Latitude", widthDp = 110, isHeader = true, alignRight = true)
        TableCell("Departure", widthDp = 110, isHeader = true, alignRight = true)
    }
}

@Composable
private fun ScheduleDataRow(
    station: String,
    easting: String,
    northing: String,
    latitude: String,
    departure: String
) {
    Row(modifier = Modifier.padding(vertical = 7.dp)) {
        TableCell(station, widthDp = 92, isHeader = false, alignRight = false)
        TableCell(easting, widthDp = 122, isHeader = false, alignRight = true)
        TableCell(northing, widthDp = 122, isHeader = false, alignRight = true)
        TableCell(latitude, widthDp = 110, isHeader = false, alignRight = true)
        TableCell(departure, widthDp = 110, isHeader = false, alignRight = true)
    }
}

@Composable
private fun TableCell(
    text: String,
    widthDp: Int,
    isHeader: Boolean,
    alignRight: Boolean
) {
    Text(
        text = text,
        style = if (isHeader) MaterialTheme.typography.labelMedium else MaterialTheme.typography.bodyMedium,
        fontWeight = if (isHeader) FontWeight.Bold else FontWeight.Normal,
        fontFamily = if (alignRight && !isHeader) FontFamily.Monospace else FontFamily.Default,
        color = if (isHeader) CoordovaNavy else Color(0xFF1E293B),
        textAlign = if (alignRight) TextAlign.End else TextAlign.Start,
        modifier = Modifier
            .width(widthDp.dp)
            .padding(horizontal = 6.dp)
    )
}
