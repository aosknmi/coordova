package com.coordova.app.ui.distance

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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.domain.surveying.DistanceResult
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal

@Composable
fun DistanceCalculatorScreen(
    viewModel: DistanceViewModel = viewModel(),
    coordPrecision: Int = 4,
    distPrecision: Int = 4,
    onBack: (() -> Unit)? = null,
    onSaveResult: (DistanceResult) -> Unit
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
            moduleNumber = 3,
            categoryLabel = "Basic Surveying Computations",
            title = "Distance Calculator",
            description = "Inverse join computing horizontal distance, ΔE, ΔN, WCB, and QB between two stations.",
            onBack = onBack
        )

        Text(text = "Point A", style = MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = state.eastingA,
                onValueChange = { v -> viewModel.updateState { it.copy(eastingA = v) } },
                label = { Text("Easting EA (m)") },
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = state.northingA,
                onValueChange = { v -> viewModel.updateState { it.copy(northingA = v) } },
                label = { Text("Northing NA (m)") },
                modifier = Modifier.weight(1f)
            )
        }

        Text(text = "Point B", style = MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = state.eastingB,
                onValueChange = { v -> viewModel.updateState { it.copy(eastingB = v) } },
                label = { Text("Easting EB (m)") },
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = state.northingB,
                onValueChange = { v -> viewModel.updateState { it.copy(northingB = v) } },
                label = { Text("Northing NB (m)") },
                modifier = Modifier.weight(1f)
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
                    Text("Distance: ${SurveyMath.formatFixedClean(res.distance, distPrecision)} m")
                    Text("ΔE (EB - EA): ${SurveyMath.formatSignedFixed(res.deltaE, coordPrecision)} m")
                    Text("ΔN (NB - NA): ${SurveyMath.formatSignedFixed(res.deltaN, coordPrecision)} m")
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
