package com.coordova.app.ui.adjustment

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
import androidx.compose.material3.Switch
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
import com.coordova.app.domain.surveying.AdjustmentMethod
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.AngularConvention
import com.coordova.app.domain.surveying.AngularStatus
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.DistanceUnit
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.TraverseAdjustmentInput
import com.coordova.app.domain.surveying.TraverseAdjustmentResult
import com.coordova.app.domain.surveying.TraverseType
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

@Composable
fun TraverseAdjustmentScreen(
    viewModel: TraverseAdjustmentViewModel = viewModel(),
    savedSequentialTraverses: List<SavedProjectRecord>,
    savedAdjustments: List<SavedProjectRecord>,
    coordPrecision: Int = 4,
    distPrecision: Int = 4,
    onBack: (() -> Unit)? = null,
    onSaveAdjustment: (TraverseAdjustmentInput, TraverseAdjustmentResult) -> Unit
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
            moduleNumber = 5,
            categoryLabel = "Traverse Surveying",
            title = "Traverse Adjustment",
            description = "Stage 1 angular adjustment (if observed), Stage 2 linear misclosure, Bowditch & Transit Rule balancing, and adjusted coordinate schedules.",
            onBack = onBack
        )

        // Import Saved Sequential Traverse Card
        if (savedSequentialTraverses.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "Import Saved Sequential Traverse",
                        style = MaterialTheme.typography.titleMedium
                    )
                    savedSequentialTraverses.take(3).forEach { rec ->
                        val parsed = rec.payloadJson?.let {
                            LocalProjectRepository.deserializeTraverseInput(it)
                        }
                        if (parsed != null) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(rec.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        LocalProjectRepository.formatRecordSummary(rec, coordPrecision, distPrecision),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = CoordovaMuted
                                    )
                                }
                                TextButton(onClick = { viewModel.importSequentialTraverse(parsed) }) {
                                    Text("Import")
                                }
                            }
                        }
                    }
                }
            }
        }

        // Project & Control Setup Card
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
                Text("Project & Control Setup", style = MaterialTheme.typography.titleMedium)

                OutlinedTextField(
                    value = state.projectName,
                    onValueChange = { v -> viewModel.updateHeader { it.copy(projectName = v) } },
                    label = { Text("Project Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Traverse Type", style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TraverseType.entries.forEach { t ->
                        FilterChip(
                            selected = state.traverseType == t,
                            onClick = { viewModel.updateHeader { it.copy(traverseType = t) } },
                            label = { Text(t.label) }
                        )
                    }
                }

                OutlinedTextField(
                    value = state.startStation,
                    onValueChange = { v -> viewModel.updateHeader { it.copy(startStation = v) } },
                    label = { Text("Starting Control Station") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = state.startEasting,
                        onValueChange = { v -> viewModel.updateHeader { it.copy(startEasting = v) } },
                        label = { Text("Start Easting (m)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = state.startNorthing,
                        onValueChange = { v -> viewModel.updateHeader { it.copy(startNorthing = v) } },
                        label = { Text("Start Northing (m)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }

                if (state.traverseType == TraverseType.LINK) {
                    HorizontalDivider(color = Color(0xFFE2E8F0))
                    Text("Known Ending Control (Link Traverse)", style = MaterialTheme.typography.labelMedium)
                    OutlinedTextField(
                        value = state.endControlStation,
                        onValueChange = { v -> viewModel.updateHeader { it.copy(endControlStation = v) } },
                        label = { Text("Ending Control Station") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = state.endControlEasting,
                            onValueChange = { v -> viewModel.updateHeader { it.copy(endControlEasting = v) } },
                            label = { Text("End Easting (m)") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.endControlNorthing,
                            onValueChange = { v -> viewModel.updateHeader { it.copy(endControlNorthing = v) } },
                            label = { Text("End Northing (m)") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                Text("Bearing Format, Angle Input & Distance Unit", style = MaterialTheme.typography.labelMedium)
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
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DistanceUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.distanceUnit == u,
                            onClick = { viewModel.updateHeader { it.copy(distanceUnit = u) } },
                            label = { Text("${u.label} (${u.symbol})") }
                        )
                    }
                }

                Text("Linear Adjustment Rule", style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AdjustmentMethod.entries.forEach { method ->
                        FilterChip(
                            selected = state.adjustmentMethod == method,
                            onClick = { viewModel.switchComparisonMethod(method) },
                            label = { Text(if (method == AdjustmentMethod.BOWDITCH) "Bowditch Rule" else "Transit Rule") }
                        )
                    }
                }
            }
        }

        // Optional Stage 1: Angular Observations Card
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
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Stage 1: Angular Observations", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = if (state.hasAngularObservations) {
                                "Balances observed angles before recomputing leg bearings."
                            } else {
                                "Disabled — angular adjustment will not be assumed or fabricated."
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = CoordovaMuted
                        )
                    }
                    Switch(
                        checked = state.hasAngularObservations,
                        onCheckedChange = { checked ->
                            viewModel.updateHeader { it.copy(hasAngularObservations = checked) }
                        }
                    )
                }

                if (state.hasAngularObservations) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        AngularConvention.entries.forEach { conv ->
                            FilterChip(
                                selected = state.angularConvention == conv,
                                onClick = { viewModel.updateHeader { it.copy(angularConvention = conv) } },
                                label = { Text(if (conv == AngularConvention.CLOCKWISE_INTERIOR) "Interior CW" else "Angles to Right") }
                            )
                        }
                    }

                    if (state.traverseType == TraverseType.LINK) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = state.openingControlBearingWcb,
                                onValueChange = { v -> viewModel.updateHeader { it.copy(openingControlBearingWcb = v) } },
                                label = { Text("Opening Control WCB (°)") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.closingControlBearingWcb,
                                onValueChange = { v -> viewModel.updateHeader { it.copy(closingControlBearingWcb = v) } },
                                label = { Text("Closing Control WCB (°)") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    state.observedAngles.forEachIndexed { idx, ang ->
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text("Station ${ang.station}", style = MaterialTheme.typography.labelMedium)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (state.angleFormat == AngleFormat.DECIMAL) {
                                    OutlinedTextField(
                                        value = ang.angleDecimal,
                                        onValueChange = { v -> viewModel.updateObservedAngle(idx) { it.copy(angleDecimal = v) } },
                                        label = { Text("Angle (°)") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1.6f)
                                    )
                                } else {
                                    OutlinedTextField(
                                        value = ang.dmsDegrees,
                                        onValueChange = { v -> viewModel.updateObservedAngle(idx) { it.copy(dmsDegrees = v) } },
                                        label = { Text("D") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                    OutlinedTextField(
                                        value = ang.dmsMinutes,
                                        onValueChange = { v -> viewModel.updateObservedAngle(idx) { it.copy(dmsMinutes = v) } },
                                        label = { Text("M") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                    OutlinedTextField(
                                        value = ang.dmsSeconds,
                                        onValueChange = { v -> viewModel.updateObservedAngle(idx) { it.copy(dmsSeconds = v) } },
                                        label = { Text("S") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                                OutlinedTextField(
                                    value = ang.weight,
                                    onValueChange = { v -> viewModel.updateObservedAngle(idx) { it.copy(weight = v) } },
                                    label = { Text("Wt (opt)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
            }
        }

        // Dynamic Traverse Legs
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text("Traverse Legs (${state.legs.size})", style = MaterialTheme.typography.titleLarge)
            OutlinedButton(onClick = { viewModel.addLeg() }) {
                Icon(Icons.Outlined.Add, contentDescription = "Add Leg")
                Spacer(modifier = Modifier.width(4.dp))
                Text("Add Leg")
            }
        }

        state.legs.forEachIndexed { idx, leg ->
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
                        Text("Leg ${idx + 1}", style = MaterialTheme.typography.titleMedium)
                        if (state.legs.size > 2) {
                            IconButton(onClick = { viewModel.removeLeg(idx) }) {
                                Icon(Icons.Outlined.Delete, contentDescription = "Remove Leg", tint = CoordovaError)
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = leg.fromStation,
                            onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(fromStation = v) } },
                            label = { Text("From") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = leg.toStation,
                            onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(toStation = v) } },
                            label = { Text("To") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    if (state.bearingSystem == BearingSystem.QB) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Quadrant.entries.forEach { q ->
                                FilterChip(
                                    selected = leg.quadrant == q,
                                    onClick = { viewModel.updateLeg(idx) { it.copy(quadrant = q) } },
                                    label = { Text(q.name) }
                                )
                            }
                        }
                    }
                    if (state.angleFormat == AngleFormat.DECIMAL) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = leg.bearingDecimal,
                                onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(bearingDecimal = v) } },
                                label = { Text(if (state.bearingSystem == BearingSystem.WCB) "WCB (°)" else "QB (°)") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = leg.distance,
                                onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(distance = v) } },
                                label = { Text("Distance (${state.distanceUnit.symbol})") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    } else {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedTextField(
                                value = leg.dmsDegrees,
                                onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(dmsDegrees = v) } },
                                label = { Text("D") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = leg.dmsMinutes,
                                onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(dmsMinutes = v) } },
                                label = { Text("M") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = leg.dmsSeconds,
                                onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(dmsSeconds = v) } },
                                label = { Text("S") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        OutlinedTextField(
                            value = leg.distance,
                            onValueChange = { v -> viewModel.updateLeg(idx) { it.copy(distance = v) } },
                            label = { Text("Distance (${state.distanceUnit.symbol})") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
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
                Text(err, color = CoordovaError, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(12.dp))
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = { viewModel.calculate() },
                colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                modifier = Modifier.weight(1f)
            ) {
                Text("Adjust Traverse")
            }
            OutlinedButton(
                onClick = { viewModel.reset() },
                modifier = Modifier.weight(1f)
            ) {
                Text("Reset")
            }
        }

        // RESULTS DASHBOARD
        state.result?.let { res ->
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
                    Text("Adjustment Results — ${res.projectName}", style = MaterialTheme.typography.titleLarge)
                    Text("${res.traverseType.label} · ${res.bowditch.rows.size.coerceAtLeast(state.legs.size)} legs · ${res.selectedMethod.label}", color = CoordovaTealDark, style = MaterialTheme.typography.labelMedium)
                    Text(res.adjustmentStatus, style = MaterialTheme.typography.bodyMedium)
                    HorizontalDivider(color = Color(0xFFE2E8F0))

                    Text("Total Length (P): ${SurveyMath.formatFixedClean(res.linearMisclosure.totalLengthMetres, distPrecision)} m", fontFamily = FontFamily.Monospace)
                    Text("Σ Latitude (ΔN): ${SurveyMath.formatSignedFixed(res.linearMisclosure.sumLatitude, coordPrecision)} m", fontFamily = FontFamily.Monospace)
                    Text("Σ Departure (ΔE): ${SurveyMath.formatSignedFixed(res.linearMisclosure.sumDeparture, coordPrecision)} m", fontFamily = FontFamily.Monospace)
                    Text("Misclosure (Lat / Dep): ${SurveyMath.formatSignedFixed(res.linearMisclosure.misclosureLatitude, coordPrecision)} m / ${SurveyMath.formatSignedFixed(res.linearMisclosure.misclosureDeparture, coordPrecision)} m", fontFamily = FontFamily.Monospace)
                    Text("Linear Misclosure (e): ${SurveyMath.formatFixedClean(res.linearMisclosure.linearMisclosure, coordPrecision)} m", fontWeight = FontWeight.SemiBold, fontFamily = FontFamily.Monospace)
                    Text("Relative Precision: ${res.relativePrecision.formatted}", fontWeight = FontWeight.Bold, color = CoordovaNavy, fontFamily = FontFamily.Monospace)

                    if (res.angularStage.status == AngularStatus.ADJUSTED) {
                        Text(
                            "Angular Misclosure: ${res.angularStage.angularMisclosureDms?.formatted()} (${SurveyMath.formatFixedClean(res.angularStage.angularMisclosureDegrees ?: 0.0, 6)}°)",
                            fontFamily = FontFamily.Monospace,
                            color = CoordovaTealDark
                        )
                    } else {
                        Text("Angular Adjustment: Not performed (${res.angularStage.statusMessage})", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                    }
                }
            }

            // Bowditch vs Transit Comparison Card
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Method Comparison: Bowditch vs. Transit", style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = if (res.bowditch.applicable) {
                            "Bowditch: Closure residual ${SurveyMath.formatFixedClean(res.bowditch.residualClosureError, 6)} m (${if (res.bowditch.closureVerified) "Verified" else "Unverified"})"
                        } else {
                            "Bowditch: Not applicable (${res.bowditch.limitationReason})"
                        },
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Text(
                        text = if (res.transit.applicable) {
                            "Transit: Closure residual ${SurveyMath.formatFixedClean(res.transit.residualClosureError, 6)} m (${if (res.transit.closureVerified) "Verified" else "Unverified"})"
                        } else {
                            "Transit: ${res.transit.limitationReason}"
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = if (res.transit.applicable) Color(0xFF1E293B) else CoordovaError
                    )
                }
            }

            // Table B: Angular Corrections (when applicable)
            if (res.angularStage.status == AngularStatus.ADJUSTED) {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("B. Angular Corrections (${if (res.angularStage.isWeighted) "Weighted" else "Equal"})", style = MaterialTheme.typography.titleMedium)
                        res.angularStage.corrections.forEach { row ->
                            Text(
                                "${row.station}: Obs ${row.observedAngleDms.formatted()} · Corr ${SurveyMath.formatFixedClean(row.correctionDegrees, 6)}° · Adj ${row.correctedAngleDms.formatted()}",
                                fontFamily = FontFamily.Monospace,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }
                }
            }

            val active = res.activeAdjustment
            if (active.applicable) {
                // Table A, C, D & E Combined 10-Column Schedule
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("A–E. Adjusted Coordinate Schedule (${res.selectedMethod.label})", style = MaterialTheme.typography.titleMedium)
                        val scroll = rememberScrollState()
                        Column(modifier = Modifier.fillMaxWidth().horizontalScroll(scroll)) {
                            AdjustmentHeaderRow()
                            HorizontalDivider(color = Color(0xFFCBD5E1))
                            active.schedule.forEach { row ->
                                AdjustmentDataRow(
                                    station = row.station,
                                    dist = row.distanceMetres?.let { SurveyMath.formatFixedClean(it, distPrecision) } ?: "—",
                                    origLat = row.originalLatitude?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—",
                                    origDep = row.originalDeparture?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—",
                                    corrLat = row.latitudeCorrection?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—",
                                    corrDep = row.departureCorrection?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—",
                                    adjLat = row.adjustedLatitude?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—",
                                    adjDep = row.adjustedDeparture?.let { SurveyMath.formatSignedFixed(it, coordPrecision) } ?: "—",
                                    adjE = SurveyMath.formatFixedClean(row.adjustedEasting, coordPrecision),
                                    adjN = SurveyMath.formatFixedClean(row.adjustedNorthing, coordPrecision)
                                )
                                HorizontalDivider(color = Color(0xFFF1F5F9))
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = {
                                    val input = state.lastCalculatedInput
                                    if (input != null) onSaveAdjustment(input, res)
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = CoordovaTeal),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Save Adjustment")
                            }
                            OutlinedButton(
                                onClick = {
                                    val csv = viewModel.buildCsvExport() ?: return@OutlinedButton
                                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                        type = "text/csv"
                                        putExtra(Intent.EXTRA_SUBJECT, "${res.projectName} Adjusted Schedule")
                                        putExtra(Intent.EXTRA_TEXT, csv)
                                    }
                                    runCatching {
                                        context.startActivity(Intent.createChooser(shareIntent, "Export Adjusted Schedule CSV"))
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
        }

        if (savedAdjustments.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Saved Traverse Adjustments", style = MaterialTheme.typography.titleMedium)
                    savedAdjustments.forEach { rec ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(rec.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                Text(
                                    LocalProjectRepository.formatRecordSummary(rec, coordPrecision, distPrecision),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = CoordovaMuted
                                )
                            }
                            val parsed = rec.payloadJson?.let {
                                LocalProjectRepository.deserializeTraverseAdjustmentInput(it)
                            }
                            if (parsed != null) {
                                TextButton(onClick = { viewModel.loadSavedAdjustment(parsed) }) {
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
private fun AdjustmentHeaderRow() {
    Row(modifier = Modifier.padding(vertical = 8.dp)) {
        AdjCell("Station", 80, true, false)
        AdjCell("Distance", 92, true, true)
        AdjCell("Orig Lat", 98, true, true)
        AdjCell("Orig Dep", 98, true, true)
        AdjCell("C_lat", 92, true, true)
        AdjCell("C_dep", 92, true, true)
        AdjCell("Adj Lat", 98, true, true)
        AdjCell("Adj Dep", 98, true, true)
        AdjCell("Adj Easting", 118, true, true)
        AdjCell("Adj Northing", 118, true, true)
    }
}

@Composable
private fun AdjustmentDataRow(
    station: String,
    dist: String,
    origLat: String,
    origDep: String,
    corrLat: String,
    corrDep: String,
    adjLat: String,
    adjDep: String,
    adjE: String,
    adjN: String
) {
    Row(modifier = Modifier.padding(vertical = 7.dp)) {
        AdjCell(station, 80, false, false)
        AdjCell(dist, 92, false, true)
        AdjCell(origLat, 98, false, true)
        AdjCell(origDep, 98, false, true)
        AdjCell(corrLat, 92, false, true)
        AdjCell(corrDep, 92, false, true)
        AdjCell(adjLat, 98, false, true)
        AdjCell(adjDep, 98, false, true)
        AdjCell(adjE, 118, false, true)
        AdjCell(adjN, 118, false, true)
    }
}

@Composable
private fun AdjCell(text: String, widthDp: Int, isHeader: Boolean, alignRight: Boolean) {
    Text(
        text = text,
        style = if (isHeader) MaterialTheme.typography.labelMedium else MaterialTheme.typography.bodyMedium,
        fontWeight = if (isHeader) FontWeight.Bold else FontWeight.Normal,
        fontFamily = if (alignRight && !isHeader) FontFamily.Monospace else FontFamily.Default,
        color = if (isHeader) CoordovaNavy else Color(0xFF1E293B),
        textAlign = if (alignRight) TextAlign.End else TextAlign.Start,
        modifier = Modifier.width(widthDp.dp).padding(horizontal = 5.dp)
    )
}
