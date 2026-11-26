package com.coordova.app.ui.converter

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.domain.surveying.AngularConvertUnit
import com.coordova.app.domain.surveying.AreaConvertUnit
import com.coordova.app.domain.surveying.ConverterCategory
import com.coordova.app.domain.surveying.CoordinateConversionMode
import com.coordova.app.domain.surveying.DistanceConvertUnit
import com.coordova.app.domain.surveying.GeographicAxis
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.UnitConverter
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

@Composable
fun UnitConverterScreen(
    viewModel: UnitConverterViewModel = viewModel(),
    onBack: (() -> Unit)? = null
) {
    val state = viewModel.uiState
    val clipboard = LocalClipboardManager.current
    var copiedMessage by remember { mutableStateOf<String?>(null) }

    fun copyResult(text: String) {
        clipboard.setText(AnnotatedString(text))
        copiedMessage = "Copied: $text"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 7,
            categoryLabel = "Survey Utilities",
            title = "Surveying Unit Converter",
            description = "Exact double-precision distance, area, signed & normalized angles, and coordinate notation.",
            onBack = onBack
        )

        // Category Selector
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ConverterCategory.entries.forEach { cat ->
                FilterChip(
                    selected = state.category == cat,
                    onClick = {
                        copiedMessage = null
                        viewModel.updateState { it.copy(category = cat) }
                    },
                    label = { Text(cat.label) }
                )
            }
        }

        // Precision Selector
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Decimals:", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
            listOf(2, 3, 4, 6, 8).forEach { dp ->
                FilterChip(
                    selected = state.displayDecimals == dp,
                    onClick = { viewModel.updateState { it.copy(displayDecimals = dp) } },
                    label = { Text("$dp dp") }
                )
            }
        }

        when (state.category) {
            ConverterCategory.DISTANCE -> {
                OutlinedTextField(
                    value = state.distInput,
                    onValueChange = { v -> viewModel.updateState { it.copy(distInput = v) } },
                    label = { Text("Distance Value (${state.distFrom.symbol})") },
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Source Unit", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    DistanceConvertUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.distFrom == u,
                            onClick = { viewModel.updateState { it.copy(distFrom = u) } },
                            label = { Text("${u.symbol} · ${u.title}") }
                        )
                    }
                }
                Text("Target Unit", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    DistanceConvertUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.distTo == u,
                            onClick = { viewModel.updateState { it.copy(distTo = u) } },
                            label = { Text("${u.symbol} · ${u.title}") }
                        )
                    }
                }
            }

            ConverterCategory.AREA -> {
                OutlinedTextField(
                    value = state.areaInput,
                    onValueChange = { v -> viewModel.updateState { it.copy(areaInput = v) } },
                    label = { Text("Area Value (${state.areaFrom.symbol})") },
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Source Unit", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AreaConvertUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.areaFrom == u,
                            onClick = { viewModel.updateState { it.copy(areaFrom = u) } },
                            label = { Text("${u.symbol} · ${u.title}") }
                        )
                    }
                }
                Text("Target Unit", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AreaConvertUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.areaTo == u,
                            onClick = { viewModel.updateState { it.copy(areaTo = u) } },
                            label = { Text("${u.symbol} · ${u.title}") }
                        )
                    }
                }
            }

            ConverterCategory.ANGULAR -> {
                Text("Source Angle Format", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AngularConvertUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.angFrom == u,
                            onClick = { viewModel.updateState { it.copy(angFrom = u) } },
                            label = { Text(u.title) }
                        )
                    }
                }
                Text("Target Angle Format", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AngularConvertUnit.entries.forEach { u ->
                        FilterChip(
                            selected = state.angTo == u,
                            onClick = { viewModel.updateState { it.copy(angTo = u) } },
                            label = { Text(u.title) }
                        )
                    }
                }

                if (state.angFrom == AngularConvertUnit.DMS) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = state.angDmsNegative,
                            onCheckedChange = { c -> viewModel.updateState { it.copy(angDmsNegative = c) } }
                        )
                        Text("Negative Signed Angle (−)", style = MaterialTheme.typography.bodyMedium)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = state.angDmsDeg,
                            onValueChange = { v -> viewModel.updateState { it.copy(angDmsDeg = v) } },
                            label = { Text("Deg") },
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.angDmsMin,
                            onValueChange = { v -> viewModel.updateState { it.copy(angDmsMin = v) } },
                            label = { Text("Min") },
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.angDmsSec,
                            onValueChange = { v -> viewModel.updateState { it.copy(angDmsSec = v) } },
                            label = { Text("Sec") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                } else {
                    OutlinedTextField(
                        value = state.angInput,
                        onValueChange = { v -> viewModel.updateState { it.copy(angInput = v) } },
                        label = { Text("Angle Value (${state.angFrom.symbol})") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }

            ConverterCategory.COORDINATE_NOTATION -> {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    CoordinateConversionMode.entries.forEach { m ->
                        FilterChip(
                            selected = state.coordMode == m,
                            onClick = { viewModel.updateState { it.copy(coordMode = m) } },
                            label = { Text(m.label) }
                        )
                    }
                }
                if (state.coordMode == CoordinateConversionMode.PLANAR_UNITS_PRECISION) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = state.planarEasting,
                            onValueChange = { v -> viewModel.updateState { it.copy(planarEasting = v) } },
                            label = { Text("Easting (${state.planarFrom.symbol})") },
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.planarNorthing,
                            onValueChange = { v -> viewModel.updateState { it.copy(planarNorthing = v) } },
                            label = { Text("Northing (${state.planarFrom.symbol})") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        DistanceConvertUnit.entries.forEach { u ->
                            FilterChip(
                                selected = state.planarFrom == u,
                                onClick = { viewModel.updateState { it.copy(planarFrom = u) } },
                                label = { Text("From ${u.symbol}") }
                            )
                        }
                    }
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        DistanceConvertUnit.entries.forEach { u ->
                            FilterChip(
                                selected = state.planarTo == u,
                                onClick = { viewModel.updateState { it.copy(planarTo = u) } },
                                label = { Text("To ${u.symbol}") }
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Precision:", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                        listOf(2, 3, 4, 6).forEach { p ->
                            FilterChip(
                                selected = state.planarDecimals == p,
                                onClick = { viewModel.updateState { it.copy(planarDecimals = p) } },
                                label = { Text("${p}dp") }
                            )
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        GeographicAxis.entries.forEach { ax ->
                            FilterChip(
                                selected = state.geoAxis == ax,
                                onClick = { viewModel.updateState { it.copy(geoAxis = ax) } },
                                label = { Text(ax.label) }
                            )
                        }
                    }
                    if (state.coordMode == CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS) {
                        OutlinedTextField(
                            value = state.geoDdInput,
                            onValueChange = { v -> viewModel.updateState { it.copy(geoDdInput = v) } },
                            label = { Text("Decimal Degrees") },
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = state.geoDmsNeg,
                                onCheckedChange = { c -> viewModel.updateState { it.copy(geoDmsNeg = c) } }
                            )
                            Text("South / West (−)", style = MaterialTheme.typography.bodyMedium)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = state.geoDmsDeg,
                                onValueChange = { v -> viewModel.updateState { it.copy(geoDmsDeg = v) } },
                                label = { Text("Deg") },
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.geoDmsMin,
                                onValueChange = { v -> viewModel.updateState { it.copy(geoDmsMin = v) } },
                                label = { Text("Min") },
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = state.geoDmsSec,
                                onValueChange = { v -> viewModel.updateState { it.copy(geoDmsSec = v) } },
                                label = { Text("Sec") },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
        }

        // Swap & Clear Actions
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = { viewModel.swapUnits() },
                colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Outlined.SwapHoriz, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text("Swap Units")
            }
            OutlinedButton(
                onClick = { viewModel.clearInputs() },
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Outlined.RestartAlt, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text("Clear")
            }
        }

        // Examples Strip
        Text("Surveying Examples", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            when (state.category) {
                ConverterCategory.DISTANCE -> {
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(distInput = "100", distFrom = DistanceConvertUnit.FEET, distTo = DistanceConvertUnit.METRES)
                        }
                    }) { Text("100 ft -> m") }
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(distInput = "1", distFrom = DistanceConvertUnit.MILES, distTo = DistanceConvertUnit.KILOMETRES)
                        }
                    }) { Text("1 mi -> km") }
                }
                ConverterCategory.AREA -> {
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(areaInput = "2.5", areaFrom = AreaConvertUnit.HECTARES, areaTo = AreaConvertUnit.ACRES)
                        }
                    }) { Text("2.5 ha -> ac") }
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(areaInput = "43560", areaFrom = AreaConvertUnit.SQ_FEET, areaTo = AreaConvertUnit.ACRES)
                        }
                    }) { Text("43560 ft² -> ac") }
                }
                ConverterCategory.ANGULAR -> {
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(angInput = "-45", angFrom = AngularConvertUnit.DECIMAL_DEGREES, angTo = AngularConvertUnit.GRADIANS)
                        }
                    }) { Text("-45° -> gon & WCB") }
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(angInput = "400", angFrom = AngularConvertUnit.GRADIANS, angTo = AngularConvertUnit.DECIMAL_DEGREES)
                        }
                    }) { Text("400 gon -> deg") }
                }
                ConverterCategory.COORDINATE_NOTATION -> {
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(
                                coordMode = CoordinateConversionMode.PLANAR_UNITS_PRECISION,
                                planarEasting = "500000",
                                planarNorthing = "800000",
                                planarFrom = DistanceConvertUnit.METRES,
                                planarTo = DistanceConvertUnit.FEET
                            )
                        }
                    }) { Text("500000m, 800000m -> ft") }
                    TextButton(onClick = {
                        viewModel.updateState {
                            it.copy(
                                coordMode = CoordinateConversionMode.GEOGRAPHIC_DD_TO_DMS,
                                geoAxis = GeographicAxis.LATITUDE,
                                geoDdInput = "6.524379"
                            )
                        }
                    }) { Text("6.524379° Lat -> DMS") }
                }
            }
        }

        // Validation Error
        state.errorMessage?.let { err ->
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xFFFFF1F2),
                border = BorderStroke(1.dp, CoordovaError.copy(alpha = 0.4f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = err,
                    color = CoordovaError,
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(14.dp)
                )
            }
        }

        copiedMessage?.let { msg ->
            Text(text = msg, color = CoordovaTealDark, style = MaterialTheme.typography.labelMedium)
        }

        // Result Cards
        when (state.category) {
            ConverterCategory.DISTANCE -> state.distanceResult?.let { res ->
                val primary = "${UnitConverter.formatConverterNumber(res.outputValue, state.displayDecimals)} ${res.toUnit.symbol}"
                ResultCard(
                    title = "${res.fromUnit.title} -> ${res.toUnit.title}",
                    primaryValue = primary,
                    notice = res.notice,
                    onCopy = { copyResult(primary) }
                ) {
                    res.allUnits.forEach { (unit, v) ->
                        EquivalentRow(
                            label = "${unit.title} (${unit.symbol})",
                            value = "${UnitConverter.formatConverterNumber(v, state.displayDecimals)} ${unit.symbol}"
                        )
                    }
                }
            }

            ConverterCategory.AREA -> state.areaResult?.let { res ->
                val primary = "${UnitConverter.formatConverterNumber(res.outputValue, state.displayDecimals)} ${res.toUnit.symbol}"
                ResultCard(
                    title = "${res.fromUnit.title} -> ${res.toUnit.title}",
                    primaryValue = primary,
                    notice = res.notice,
                    onCopy = { copyResult(primary) }
                ) {
                    res.allUnits.forEach { (unit, v) ->
                        EquivalentRow(
                            label = "${unit.title} (${unit.symbol})",
                            value = "${UnitConverter.formatConverterNumber(v, state.displayDecimals)} ${unit.symbol}"
                        )
                    }
                }
            }

            ConverterCategory.ANGULAR -> state.angularResult?.let { res ->
                ResultCard(
                    title = "Signed Angle Result (${res.toUnit.title})",
                    primaryValue = res.signedOutputFormatted,
                    notice = "Signed angles preserve sign & multi-circle magnitude; Normalized WCB wraps modulo 360° into [0°, 360°).",
                    onCopy = { copyResult(res.signedOutputFormatted) }
                ) {
                    Text("Signed (Unwrapped)", style = MaterialTheme.typography.labelMedium, color = CoordovaNavy)
                    EquivalentRow("Decimal Degrees", "${SurveyMath.formatFixedClean(res.signedDegrees, 6)}°")
                    EquivalentRow("DMS", res.signedDms.formatted(state.displayDecimals.coerceIn(0, 6)))
                    EquivalentRow("Radians", "${SurveyMath.formatFixedClean(res.signedRadians, 8)} rad")
                    EquivalentRow("Gradians", "${SurveyMath.formatFixedClean(res.signedGradians, 6)} gon")
                    HorizontalDivider(color = Color(0xFFE2E8F0))
                    Text("Normalized WCB [0°, 360°)", style = MaterialTheme.typography.labelMedium, color = CoordovaTealDark)
                    EquivalentRow("WCB Degrees", "${SurveyMath.formatFixedClean(res.normalizedWcbDegrees, 6)}°")
                    EquivalentRow("WCB DMS", res.normalizedWcbDms.formatted(state.displayDecimals.coerceIn(0, 6)))
                    EquivalentRow("WCB Radians", "${SurveyMath.formatFixedClean(res.normalizedWcbRadians, 8)} rad")
                    EquivalentRow("WCB Gradians", "${SurveyMath.formatFixedClean(res.normalizedWcbGradians, 6)} gon")
                }
            }

            ConverterCategory.COORDINATE_NOTATION -> {
                state.planarResult?.let { res ->
                    val copyStr = "E ${res.formattedEasting} ${res.toUnit.symbol}, N ${res.formattedNorthing} ${res.toUnit.symbol}"
                    ResultCard(
                        title = "Planar Coordinates (${res.toUnit.symbol} · ${res.precisionDecimals}dp)",
                        primaryValue = copyStr,
                        notice = res.disclaimer,
                        onCopy = { copyResult(copyStr) }
                    ) {
                        EquivalentRow("Converted Easting", "${res.formattedEasting} ${res.toUnit.symbol}")
                        EquivalentRow("Converted Northing", "${res.formattedNorthing} ${res.toUnit.symbol}")
                    }
                }
                state.geoResult?.let { res ->
                    val copyStr = "${res.formattedDmsWithHemisphere} (${res.formattedDecimal})"
                    ResultCard(
                        title = "Coordinate Notation Result",
                        primaryValue = res.formattedDmsWithHemisphere,
                        notice = res.disclaimer,
                        onCopy = { copyResult(copyStr) }
                    ) {
                        EquivalentRow("DMS (Hemisphere)", res.formattedDmsWithHemisphere)
                        EquivalentRow("DMS (Signed)", res.formattedDms)
                        EquivalentRow("Decimal Degrees", res.formattedDecimal)
                    }
                }
            }
        }
    }
}

@Composable
private fun ResultCard(
    title: String,
    primaryValue: String,
    notice: String?,
    onCopy: () -> Unit,
    details: @Composable () -> Unit
) {
    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, CoordovaTeal),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(title, style = MaterialTheme.typography.labelMedium, color = CoordovaTealDark)
                OutlinedButton(onClick = onCopy) {
                    Icon(Icons.Outlined.ContentCopy, contentDescription = "Copy")
                    Spacer(Modifier.width(4.dp))
                    Text("Copy")
                }
            }
            Text(
                text = primaryValue,
                style = MaterialTheme.typography.headlineMedium,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = CoordovaNavy
            )
            notice?.let {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xFFFFFBEB),
                    border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = it,
                        style = MaterialTheme.typography.bodyMedium,
                        color = CoordovaCharcoal,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }
            HorizontalDivider(color = Color(0xFFE2E8F0))
            details()
        }
    }
}

@Composable
private fun EquivalentRow(label: String, value: String) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = CoordovaMuted)
        Text(value, style = MaterialTheme.typography.labelMedium, fontFamily = FontFamily.Monospace, color = CoordovaNavy)
    }
}
