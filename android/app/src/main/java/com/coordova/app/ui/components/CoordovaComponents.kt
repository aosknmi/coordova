package com.coordova.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.Height
import androidx.compose.material.icons.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material.icons.outlined.Pentagon
import androidx.compose.material.icons.outlined.Route
import androidx.compose.material.icons.outlined.Straighten
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material.icons.outlined.Timeline
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.coordova.app.domain.surveying.ModuleRoute
import com.coordova.app.domain.surveying.ToolModuleMeta
import com.coordova.app.domain.surveying.ToolsCatalog
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

data class ModuleHelpItem(
    val label: String,
    val formula: String,
    val detail: String
)

object ModuleHelpRegistry {
    val itemsByModule: Map<Int, List<ModuleHelpItem>> = mapOf(
        1 to listOf(
            ModuleHelpItem(
                label = "Departure & Latitude",
                formula = "ΔE = D × sin(WCB)    |    ΔN = D × cos(WCB)",
                detail = "Whole Circle Bearing (WCB) is measured clockwise from North (0°–360°)."
            ),
            ModuleHelpItem(
                label = "Target Coordinates",
                formula = "E_target = E_start + ΔE    |    N_target = N_start + ΔN",
                detail = "Quadrantal Bearings (QB) in 0°–90° are converted to WCB before trigonometric evaluation."
            )
        ),
        2 to listOf(
            ModuleHelpItem(
                label = "WCB ↔ Quadrantal Bearing",
                formula = "NE: θ  |  SE: 180° − θ  |  SW: θ − 180°  |  NW: 360° − θ",
                detail = "Quadrantal bearings always lie in [0°, 90°] measured East or West from North/South."
            ),
            ModuleHelpItem(
                label = "DMS ↔ Decimal & Normalization",
                formula = "DD = ±(|D| + M/60 + S/3600)    |    WCB_norm = ((θ mod 360) + 360) mod 360",
                detail = "Normalization wraps arbitrary negative or >360° bearings onto [0°, 360°)."
            )
        ),
        3 to listOf(
            ModuleHelpItem(
                label = "Inverse Join (Distance)",
                formula = "ΔE = E_B − E_A    |    ΔN = N_B − N_A    |    D = √(ΔE² + ΔN²)",
                detail = "Evaluated via hypot(ΔE, ΔN) to preserve numerical stability on large grid coordinates."
            ),
            ModuleHelpItem(
                label = "Azimuth (Point A → B)",
                formula = "WCB = (atan2(ΔE, ΔN) × 180 / π + 360) mod 360",
                detail = "Clockwise from North; exact 0°, 90°, 180°, and 270° along cardinal grid axes."
            )
        ),
        4 to listOf(
            ModuleHelpItem(
                label = "Sequential Propagation",
                formula = "E_k = E_{k-1} + D_k sin(WCB_k)    |    N_k = N_{k-1} + D_k cos(WCB_k)",
                detail = "Each calculated station coordinate becomes the origin for the next leg."
            ),
            ModuleHelpItem(
                label = "Closing Misclosure Check",
                formula = "e = √((E_end − E_start)² + (N_end − N_start)²)",
                detail = "When final station matches the start station, misclosure is computed for quality checking."
            )
        ),
        5 to listOf(
            ModuleHelpItem(
                label = "Stage 1 — Angular Misclosure",
                formula = "Closed: (n − 2)×180° (int) or (n + 2)×180° (ext)",
                detail = "Applied only when observed angles (and control azimuths for link traverses) are provided."
            ),
            ModuleHelpItem(
                label = "Stage 2 — Bowditch & Transit",
                formula = "Bowditch: c_i = −Misclosure × (L_i / ΣL)    |    Transit: cE_i = −eE × (|ΔE_i| / Σ|ΔE|)",
                detail = "Bowditch weights by leg length; Transit weights independently by |ΔE| and |ΔN|."
            )
        ),
        7 to listOf(
            ModuleHelpItem(
                label = "Exact International Constants",
                formula = "1 ft = 0.3048 m  |  1 in = 25.4 mm  |  1 ha = 10,000 m²  |  1 ac = 4046.8564224 m²",
                detail = "All linear and area conversions route through SI metres / m² in Double precision."
            ),
            ModuleHelpItem(
                label = "Signed Angles vs Bearings",
                formula = "2π rad = 360° = 400 gon",
                detail = "Signed values preserve negative signs while normalized bearings map onto [0°, 360°)."
            )
        ),
        9 to listOf(
            ModuleHelpItem(
                label = "2D Helmert & Affine Models",
                formula = "Helmert: E′ = a0 + a·u − b·v,  N′ = b0 + b·u + a·v    |    Affine: 6 parameters",
                detail = "Control coordinates are centroid-shifted before least-squares normal equations to keep UTM precision."
            ),
            ModuleHelpItem(
                label = "Control Residuals & RMSE",
                formula = "v = Target − Computed    |    RMSE = √(Σ(vE² + vN²) / n)",
                detail = "Helmert requires ≥ 2 control pairs; Affine requires ≥ 3 non-collinear control pairs."
            )
        ),
        10 to listOf(
            ModuleHelpItem(
                label = "Coordinate (Shoelace) Method",
                formula = "2A = Σ (u_i · v_{i+1} − u_{i+1} · v_i),   u = E − Ē,  v = N − N̄",
                detail = "Automatically closes last vertex back to Vertex 1 using mean-shifted coordinates."
            ),
            ModuleHelpItem(
                label = "Orientation & Topology Audit",
                formula = "Signed Area > 0 ⇒ CCW    |    Signed Area < 0 ⇒ CW",
                detail = "Non-adjacent polygon segments are checked for crossings, overlaps, or zero-area degeneracy."
            )
        ),
        11 to listOf(
            ModuleHelpItem(
                label = "Simple Circular Curve Elements",
                formula = "T = R·tan(Δ/2)   |   L = πRΔ/180   |   LC = 2R·sin(Δ/2)",
                detail = "Radius R > 0 and intersection angle 0° < Δ < 180°. External distance E = R[sec(Δ/2) − 1] and Middle ordinate M = R[1 − cos(Δ/2)]."
            ),
            ModuleHelpItem(
                label = "Station Chainage Relationships",
                formula = "PC = PI − T   |   PT = PC + L   |   (PI + T) − PT = 2T − L",
                detail = "Curve path L between PC and PT is shorter than the two tangent legs 2T by the tangent excess (2T − L)."
            )
        ),
        12 to listOf(
            ModuleHelpItem(
                label = "Height of Instrument (HI) & Rise/Fall",
                formula = "HI = RL_BM + BS, RL = HI − IS/FS  |  Rise/Fall = Prev − Curr",
                detail = "At turning points, Reduced Level is carried from the previous setup FS into the next setup BS without double-counting the ground point."
            ),
            ModuleHelpItem(
                label = "Arithmetic Check & Adjustment",
                formula = "ΣBS − ΣFS = ΣRise − ΣFall = RL_last − RL_first  |  Error = Computed − Known",
                detail = "Proportional Distance or Equal Station adjustments require a known closing RL. Tolerance compliance is reported only when specified."
            )
        ),
        13 to listOf(
            ModuleHelpItem(
                label = "Horizontal Stakeout (Inverse & Polar)",
                formula = "D = hypot(ΔE, ΔN), WCB = atan2(ΔE, ΔN)  |  E_t = E_s + D·sin(WCB), N_t = N_s + D·cos(WCB)",
                detail = "Horizontal distances and Whole Circle Bearings are evaluated in IEEE-754 Double precision. Point elevations do not affect 2D horizontal stakeout."
            ),
            ModuleHelpItem(
                label = "Instrument Turn Angle & Orientation",
                formula = "Turn_CW = (WCB_target − WCB_orientation) mod 360°  |  Turn_CCW = (360° − Turn_CW) mod 360°",
                detail = "Turn angles are computed only when a reference bearing or backsight point is supplied. Zero degrees is never assumed."
            )
        )
    )
}

fun moduleIcon(moduleId: String): ImageVector = when (moduleId) {
    "coordinate" -> Icons.Outlined.LocationOn
    "bearing" -> Icons.Outlined.Explore
    "distance" -> Icons.Outlined.Straighten
    "traverse" -> Icons.Outlined.Route
    "adjustment" -> Icons.Outlined.Tune
    "reports" -> Icons.Outlined.Description
    "converter" -> Icons.Outlined.SwapHoriz
    "formulas" -> Icons.Outlined.MenuBook
    "transformation" -> Icons.Outlined.Layers
    "area" -> Icons.Outlined.Pentagon
    "horizontal-curve" -> Icons.Outlined.Timeline
    "levelling" -> Icons.Outlined.Height
    "setting-out" -> Icons.Outlined.MyLocation
    else -> Icons.Outlined.Explore
}

@Composable
fun CoordovaLogoMark(
    modifier: Modifier = Modifier,
    size: Dp = 36.dp,
    inverted: Boolean = false
) {
    val frameColor = if (inverted) Color.White else CoordovaNavy
    val accent = CoordovaTeal
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val strokeThin = w * 0.05f

        drawRoundRect(
            color = frameColor.copy(alpha = if (inverted) 0.30f else 0.18f),
            topLeft = Offset(w * 0.06f, h * 0.06f),
            size = Size(w * 0.88f, h * 0.88f),
            cornerRadius = CornerRadius(w * 0.22f, h * 0.22f),
            style = Stroke(width = strokeThin)
        )
        drawCircle(
            color = frameColor,
            radius = w * 0.26f,
            center = Offset(w * 0.5f, h * 0.5f),
            style = Stroke(width = strokeThin)
        )
        // Crosshairs
        drawLine(frameColor, Offset(w * 0.5f, h * 0.15f), Offset(w * 0.5f, h * 0.32f), strokeWidth = strokeThin, cap = StrokeCap.Round)
        drawLine(frameColor, Offset(w * 0.5f, h * 0.68f), Offset(w * 0.5f, h * 0.85f), strokeWidth = strokeThin, cap = StrokeCap.Round)
        drawLine(frameColor, Offset(w * 0.15f, h * 0.5f), Offset(w * 0.32f, h * 0.5f), strokeWidth = strokeThin, cap = StrokeCap.Round)
        drawLine(frameColor, Offset(w * 0.68f, h * 0.5f), Offset(w * 0.85f, h * 0.5f), strokeWidth = strokeThin, cap = StrokeCap.Round)

        // North prism arrow
        val arrow = Path().apply {
            moveTo(w * 0.50f, h * 0.32f)
            lineTo(w * 0.61f, h * 0.57f)
            lineTo(w * 0.50f, h * 0.51f)
            lineTo(w * 0.39f, h * 0.57f)
            close()
        }
        drawPath(arrow, color = accent)
    }
}

@Composable
fun CoordovaModuleHeader(
    moduleNumber: Int,
    categoryLabel: String,
    title: String,
    description: String,
    onBack: (() -> Unit)? = null,
    helpItems: List<ModuleHelpItem> = ModuleHelpRegistry.itemsByModule[moduleNumber].orEmpty(),
    trailingContent: (@Composable () -> Unit)? = null
) {
    var helpExpanded by remember { mutableStateOf(false) }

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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    if (onBack != null) {
                        Surface(
                            onClick = onBack,
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                                    contentDescription = "Back to Tools",
                                    tint = CoordovaNavy,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = "Tools",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = CoordovaNavy
                                )
                            }
                        }
                    }
                    Text(
                        text = "Module $moduleNumber · $categoryLabel",
                        style = MaterialTheme.typography.labelMedium,
                        color = CoordovaTealDark
                    )
                }

                if (helpItems.isNotEmpty()) {
                    Surface(
                        onClick = { helpExpanded = !helpExpanded },
                        shape = RoundedCornerShape(10.dp),
                        color = if (helpExpanded) CoordovaNavy else Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, if (helpExpanded) CoordovaNavy else Color(0xFFE2E8F0))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.HelpOutline,
                                contentDescription = "Formula & Help",
                                tint = if (helpExpanded) Color.White else CoordovaNavy,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = "Help",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (helpExpanded) Color.White else CoordovaNavy
                            )
                            Icon(
                                imageVector = if (helpExpanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                                contentDescription = null,
                                tint = if (helpExpanded) Color.White else CoordovaNavy,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                    }
                }
            }

            Text(
                text = title,
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = description,
                style = MaterialTheme.typography.bodyMedium,
                color = CoordovaMuted
            )

            if (trailingContent != null) {
                trailingContent()
            }

            if (helpExpanded && helpItems.isNotEmpty()) {
                HorizontalDivider(color = Color(0xFFE2E8F0))
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Formula & Sign Convention Reference",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = CoordovaNavy
                    )
                    helpItems.forEach { item ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = item.label,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = CoordovaNavy
                                )
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = Color.White,
                                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = item.formula,
                                        style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                        color = CoordovaTealDark,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
                                    )
                                }
                                Text(
                                    text = item.detail,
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
}

@Composable
fun CoordovaEmptyStateCard(
    title: String,
    message: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = CoordovaNavy
            )
            Text(
                text = message,
                style = MaterialTheme.typography.bodyMedium,
                color = CoordovaMuted
            )
            if (actionLabel != null && onAction != null) {
                Spacer(modifier = Modifier.height(4.dp))
                OutlinedButton(onClick = onAction) {
                    Text(actionLabel)
                }
            }
        }
    }
}

@Composable
fun CoordovaQuickCalcDialog(
    onDismiss: () -> Unit,
    onSelectModule: (ModuleRoute) -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text("New Calculation", fontWeight = FontWeight.Bold, color = CoordovaNavy)
                Text(
                    "Launch any ready surveying module",
                    style = MaterialTheme.typography.bodySmall,
                    color = CoordovaMuted
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 380.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ToolsCatalog.readyModules.forEach { mod: ToolModuleMeta ->
                    val route = mod.route ?: return@forEach
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                onSelectModule(route)
                                onDismiss()
                            }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Surface(shape = RoundedCornerShape(10.dp), color = CoordovaNavy) {
                                Icon(
                                    imageVector = moduleIcon(mod.id),
                                    contentDescription = mod.title,
                                    tint = Color.White,
                                    modifier = Modifier
                                        .padding(8.dp)
                                        .size(18.dp)
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Module ${mod.moduleNumber}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = CoordovaTealDark,
                                    fontWeight = FontWeight.SemiBold
                                )
                                Text(
                                    text = mod.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = CoordovaNavy
                                )
                            }
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                contentDescription = null,
                                tint = CoordovaMuted,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Close", color = CoordovaNavy)
            }
        }
    )
}
