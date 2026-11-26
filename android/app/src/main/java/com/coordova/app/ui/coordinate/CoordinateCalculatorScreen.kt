package com.coordova.app.ui.coordinate

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.CoordinateResult
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal

@Composable
fun CoordinateCalculatorScreen(
    viewModel: CoordinateViewModel = viewModel(),
    coordPrecision: Int = 4,
    distPrecision: Int = 4,
    onBack: (() -> Unit)? = null,
    onSaveResult: (CoordinateResult) -> Unit
) {
    val state = viewModel.uiState

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 1,
            categoryLabel = "Basic Surveying Computations",
            title = "Coordinate Calculator",
            description = "Compute Latitude (ΔN), Departure (ΔE), and forward Easting/Northing from WCB or QB.",
            onBack = onBack
        )

        OutlinedTextField(
            value = state.startStation,
            onValueChange = { v -> viewModel.updateState { it.copy(startStation = v) } },
            label = { Text("Starting Station Name") },
            modifier = Modifier.fillMaxWidth()
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = state.startEasting,
                onValueChange = { v -> viewModel.updateState { it.copy(startEasting = v) } },
                label = { Text("Starting Easting (m)") },
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = state.startNorthing,
                onValueChange = { v -> viewModel.updateState { it.copy(startNorthing = v) } },
                label = { Text("Starting Northing (m)") },
                modifier = Modifier.weight(1f)
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = state.bearingSystem == BearingSystem.WCB,
                onClick = { viewModel.updateState { it.copy(bearingSystem = BearingSystem.WCB) } },
                label = { Text("WCB") }
            )
            FilterChip(
                selected = state.bearingSystem == BearingSystem.QB,
                onClick = { viewModel.updateState { it.copy(bearingSystem = BearingSystem.QB) } },
                label = { Text("QB") }
            )
            FilterChip(
                selected = state.angleFormat == AngleFormat.DECIMAL,
                onClick = { viewModel.updateState { it.copy(angleFormat = AngleFormat.DECIMAL) } },
                label = { Text("Decimal") }
            )
            FilterChip(
                selected = state.angleFormat == AngleFormat.DMS,
                onClick = { viewModel.updateState { it.copy(angleFormat = AngleFormat.DMS) } },
                label = { Text("DMS") }
            )
        }

        if (state.bearingSystem == BearingSystem.QB) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Quadrant.entries.forEach { q ->
                    FilterChip(
                        selected = state.quadrant == q,
                        onClick = { viewModel.updateState { it.copy(quadrant = q) } },
                        label = { Text(q.name) }
                    )
                }
            }
        }

        if (state.angleFormat == AngleFormat.DECIMAL) {
            OutlinedTextField(
                value = state.bearingDecimal,
                onValueChange = { v -> viewModel.updateState { it.copy(bearingDecimal = v) } },
                label = { Text("Bearing Value (°)") },
                modifier = Modifier.fillMaxWidth()
            )
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = state.dmsDegrees,
                    onValueChange = { v -> viewModel.updateState { it.copy(dmsDegrees = v) } },
                    label = { Text("Deg") },
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = state.dmsMinutes,
                    onValueChange = { v -> viewModel.updateState { it.copy(dmsMinutes = v) } },
                    label = { Text("Min") },
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = state.dmsSeconds,
                    onValueChange = { v -> viewModel.updateState { it.copy(dmsSeconds = v) } },
                    label = { Text("Sec") },
                    modifier = Modifier.weight(1f)
                )
            }
        }

        OutlinedTextField(
            value = state.distance,
            onValueChange = { v -> viewModel.updateState { it.copy(distance = v) } },
            label = { Text("Distance (m)") },
            modifier = Modifier.fillMaxWidth()
        )

        state.errorMessage?.let { err ->
            Text(text = err, color = CoordovaError, style = MaterialTheme.typography.bodyMedium)
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = { viewModel.calculate() },
                colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                modifier = Modifier.weight(1f)
            ) {
                Text("Calculate")
            }
            OutlinedButton(
                onClick = { viewModel.reset() },
                modifier = Modifier.weight(1f)
            ) {
                Text("Reset")
            }
        }

        state.result?.let { res ->
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text("Calculated Easting: ${SurveyMath.formatFixedClean(res.newEasting, coordPrecision)} m")
                    Text("Calculated Northing: ${SurveyMath.formatFixedClean(res.newNorthing, coordPrecision)} m")
                    Text("Departure (ΔE): ${SurveyMath.formatSignedFixed(res.departure, coordPrecision)} m")
                    Text("Latitude (ΔN): ${SurveyMath.formatSignedFixed(res.latitude, coordPrecision)} m")
                    Text("Horizontal Distance: ${SurveyMath.formatFixedClean(res.distance, distPrecision)} m")
                    Text("WCB: ${res.wcbDms.formatted()} (${SurveyMath.formatFixedClean(res.wcbDegrees, 6)}°)")
                    Text("QB: ${res.qb.formattedDms()}")
                    Button(
                        onClick = { onSaveResult(res) },
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaTeal),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Save to Project")
                    }
                }
            }
        }
    }
}
