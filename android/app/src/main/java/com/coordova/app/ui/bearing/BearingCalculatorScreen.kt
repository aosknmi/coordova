package com.coordova.app.ui.bearing

import androidx.compose.foundation.horizontalScroll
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
import com.coordova.app.domain.surveying.BearingResultRecord
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal

@Composable
fun BearingCalculatorScreen(
    viewModel: BearingViewModel = viewModel(),
    onBack: (() -> Unit)? = null,
    onSaveResult: ((BearingResultRecord) -> Unit)? = null
) {
    val state = viewModel.uiState
    val usesDms = state.mode == BearingCalcMode.DMS_TO_DD ||
        ((state.mode == BearingCalcMode.WCB_TO_QB ||
            state.mode == BearingCalcMode.QB_TO_WCB ||
            state.mode == BearingCalcMode.NORMALIZE) && state.angleFormat == AngleFormat.DMS)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 2,
            categoryLabel = "Basic Surveying Computations",
            title = "Bearing Calculator",
            description = "Convert WCB ↔ QB, DMS ↔ Decimal Degrees, and normalize angles to 0°–360°.",
            onBack = onBack
        )

        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            BearingCalcMode.entries.forEach { m ->
                FilterChip(
                    selected = state.mode == m,
                    onClick = { viewModel.selectMode(m) },
                    label = { Text(m.name.replace('_', ' ')) }
                )
            }
        }

        if (state.mode == BearingCalcMode.WCB_TO_QB ||
            state.mode == BearingCalcMode.QB_TO_WCB ||
            state.mode == BearingCalcMode.NORMALIZE
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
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
        }

        if (state.mode == BearingCalcMode.QB_TO_WCB) {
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

        if (usesDms) {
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
        } else {
            OutlinedTextField(
                value = state.decimalInput,
                onValueChange = { v -> viewModel.updateState { it.copy(decimalInput = v) } },
                label = { Text("Angle Value (°)") },
                modifier = Modifier.fillMaxWidth()
            )
        }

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

        state.primaryResult?.let { primary ->
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(text = primary, style = MaterialTheme.typography.titleLarge)
                    state.secondaryResult?.let { Text(text = it) }
                    if (onSaveResult != null && state.lastRecord != null) {
                        Button(
                            onClick = { onSaveResult(state.lastRecord) },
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
}
