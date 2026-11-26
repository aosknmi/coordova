package com.coordova.app.ui.profile

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.coordova.app.data.local.CoordovaPreferences
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.AreaConvertUnit
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.DistanceUnit
import com.coordova.app.ui.components.CoordovaLogoMark
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

private data class HelpTopic(val id: String, val title: String, val body: String)

private val HELP_TOPICS = listOf(
    HelpTopic(
        id = "conventions",
        title = "Bearing & Coordinate Sign Conventions",
        body = "Whole Circle Bearings (WCB) are measured clockwise from North (0°–360°). Departure ΔE = D × sin(WCB) is positive East; Latitude ΔN = D × cos(WCB) is positive North. Quadrantal Bearings convert cleanly to WCB prior to trigonometric computation."
    ),
    HelpTopic(
        id = "traverse",
        title = "Traverse Computation & Adjustment Rules",
        body = "Sequential Traverse propagates coordinates leg-by-leg from a known starting station. Module 5 separates Stage 1 angular misclosure balancing from Stage 2 Bowditch (Compass Rule) or Transit Rule linear adjustment."
    ),
    HelpTopic(
        id = "area",
        title = "Area Computation (Shoelace) Topology Rules",
        body = "Module 10 automatically closes the last vertex back to Vertex 1 using mean-shifted UTM coordinates. Anticlockwise loops yield positive signed area (+); Clockwise loops yield negative (−). Self-intersecting boundaries raise topology warnings."
    ),
    HelpTopic(
        id = "offline",
        title = "Offline Operation & Local Storage",
        body = "All surveying calculations execute deterministically in Double precision on your device with zero external network dependencies. Projects, saved calculations, preferences, and reports persist locally."
    )
)

@Composable
fun ProfileScreen(
    preferences: CoordovaPreferences,
    projectCount: Int,
    recordCount: Int,
    reportCount: Int,
    onUpdatePreferences: (CoordovaPreferences) -> Unit,
    onResetPreferences: () -> Unit
) {
    var expandedHelpId by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // 1. Branding & Local Workspace Overview
        item {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = CoordovaNavy,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        CoordovaLogoMark(size = 44.dp, inverted = true)
                        Column {
                            Text(
                                text = "COORDOVA",
                                style = MaterialTheme.typography.headlineMedium,
                                color = Color.White,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Precision in Every Coordinate.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = CoordovaTeal
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        WorkspacePill("Projects", projectCount.toString(), Modifier.weight(1f))
                        WorkspacePill("Saved Calcs", recordCount.toString(), Modifier.weight(1f))
                        WorkspacePill("Reports", reportCount.toString(), Modifier.weight(1f))
                    }
                }
            }
        }

        // 2. Surveyor Profile (prefills new reports)
        item {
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
                        text = "Surveyor / Author Defaults",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Used automatically to prefill author metadata when generating new Survey Reports.",
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaMuted
                    )
                    OutlinedTextField(
                        value = preferences.surveyorName,
                        onValueChange = { onUpdatePreferences(preferences.copy(surveyorName = it)) },
                        label = { Text("Surveyor / Student Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = preferences.organization,
                        onValueChange = { onUpdatePreferences(preferences.copy(organization = it)) },
                        label = { Text("Organization / Practice") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        // 3. Default Measurement Units
        item {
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
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Default Measurement Units",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        OutlinedButton(onClick = onResetPreferences) {
                            Icon(Icons.Outlined.RestartAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Reset")
                        }
                    }

                    Text("Linear Distance Unit", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        DistanceUnit.entries.forEach { unit ->
                            FilterChip(
                                selected = preferences.defaultDistanceUnit == unit,
                                onClick = { onUpdatePreferences(preferences.copy(defaultDistanceUnit = unit)) },
                                label = { Text(if (unit == DistanceUnit.METRES) "Metres (m)" else "Kilometres (km)") }
                            )
                        }
                    }

                    Text("Bearing System", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = preferences.defaultBearingSystem == BearingSystem.WCB,
                            onClick = { onUpdatePreferences(preferences.copy(defaultBearingSystem = BearingSystem.WCB)) },
                            label = { Text("Whole Circle (WCB)") }
                        )
                        FilterChip(
                            selected = preferences.defaultBearingSystem == BearingSystem.QB,
                            onClick = { onUpdatePreferences(preferences.copy(defaultBearingSystem = BearingSystem.QB)) },
                            label = { Text("Quadrantal (QB)") }
                        )
                    }

                    Text("Angular Input Format", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = preferences.defaultAngleFormat == AngleFormat.DECIMAL,
                            onClick = { onUpdatePreferences(preferences.copy(defaultAngleFormat = AngleFormat.DECIMAL)) },
                            label = { Text("Decimal Degrees") }
                        )
                        FilterChip(
                            selected = preferences.defaultAngleFormat == AngleFormat.DMS,
                            onClick = { onUpdatePreferences(preferences.copy(defaultAngleFormat = AngleFormat.DMS)) },
                            label = { Text("DMS (° ′ ″)") }
                        )
                    }

                    Text("Default Area Unit", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(
                            AreaConvertUnit.SQ_METRES,
                            AreaConvertUnit.HECTARES,
                            AreaConvertUnit.ACRES,
                            AreaConvertUnit.SQ_FEET,
                            AreaConvertUnit.SQ_KILOMETRES
                        ).forEach { unit ->
                            FilterChip(
                                selected = preferences.defaultAreaUnit == unit,
                                onClick = { onUpdatePreferences(preferences.copy(defaultAreaUnit = unit)) },
                                label = { Text("${unit.title} (${unit.symbol})") }
                            )
                        }
                    }
                }
            }
        }

        // 4. Display Precision & Honest Appearance Status
        item {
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
                        text = "Display Precision & Appearance",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text("Coordinate & Easting/Northing Decimals", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(2, 3, 4, 6).forEach { digits ->
                            FilterChip(
                                selected = preferences.coordinatePrecision == digits,
                                onClick = { onUpdatePreferences(preferences.copy(coordinatePrecision = digits)) },
                                label = { Text("$digits dp") }
                            )
                        }
                    }
                    Text("Distance Display Decimals", style = MaterialTheme.typography.labelMedium, color = CoordovaMuted)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(2, 3, 4).forEach { digits ->
                            FilterChip(
                                selected = preferences.distancePrecision == digits,
                                onClick = { onUpdatePreferences(preferences.copy(distancePrecision = digits)) },
                                label = { Text("$digits dp") }
                            )
                        }
                    }

                    HorizontalDivider(color = Color(0xFFE2E8F0))

                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.WbSunny,
                                contentDescription = null,
                                tint = CoordovaTealDark
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Daylight Field Theme (Light · Active)",
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = CoordovaNavy
                                )
                                Text(
                                    text = "High-contrast navy and teal palette calibrated for outdoor field readability.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CoordovaMuted
                                )
                            }
                        }
                    }
                }
            }
        }

        // 5. Expandable Help & Guidance
        item {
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
                    Text(
                        text = "Help & Field Guidance",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    HELP_TOPICS.forEach { topic ->
                        val isOpen = expandedHelpId == topic.id
                        Surface(
                            onClick = { expandedHelpId = if (isOpen) null else topic.id },
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = topic.title,
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Icon(
                                        imageVector = if (isOpen) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                                        contentDescription = null,
                                        tint = CoordovaNavy
                                    )
                                }
                                if (isOpen) {
                                    Text(
                                        text = topic.body,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaCharcoal
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // 6. About & Version
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "About Coordova",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Coordova v1.0.0 · Professional Surveying Toolkit",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = CoordovaNavy
                    )
                    Text(
                        text = "13 Ready Offline Modules (Coordinate, Bearing, Distance, Traverse, Adjustment, Reports, Unit Converter, Formula Library, Coordinate Transformation, Area Computation, Horizontal Curve Computation, Levelling Computation, Setting-Out Computation) · All Version 1.0 Modules Active.",
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaMuted
                    )
                }
            }
        }
    }
}

@Composable
private fun WorkspacePill(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Color.White.copy(alpha = 0.10f),
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.16f)),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = Color.White.copy(alpha = 0.78f)
            )
        }
    }
}
