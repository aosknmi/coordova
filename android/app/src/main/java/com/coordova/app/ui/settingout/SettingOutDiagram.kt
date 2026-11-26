package com.coordova.app.ui.settingout

import android.graphics.Paint
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.coordova.app.domain.surveying.SettingOutOrientationMode
import com.coordova.app.domain.surveying.SettingOutResult
import com.coordova.app.domain.surveying.SettingOutTurnDirection
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

private data class DiagramPt(val x: Float, val y: Float)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingOutDiagram(
    result: SettingOutResult?,
    distancePrecision: Int = 4,
    coordinatePrecision: Int = 4,
    modifier: Modifier = Modifier
) {
    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = modifier.fillMaxWidth()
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
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Setting-Out Geometry Schematic",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = CoordovaNavy
                    )
                    Text(
                        text = "Schematic diagram — not to scale (North-up plane)",
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaMuted
                    )
                }
                if (result != null) {
                    val wcbText = if (result.targetBearingDegrees != null) {
                        "WCB ${SurveyMath.formatFixedClean(result.targetBearingDegrees, 2)}°"
                    } else {
                        "Undefined brg"
                    }
                    Text(
                        text = "D ${SurveyMath.formatFixedClean(result.horizontalDistance, distancePrecision)} m · $wcbText",
                        style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.Monospace),
                        fontWeight = FontWeight.SemiBold,
                        color = CoordovaTealDark
                    )
                }
            }

            if (result == null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(220.dp)
                        .background(Color(0xFFF8FAFC), RoundedCornerShape(14.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.padding(16.dp)
                    ) {
                        Text(
                            text = "Enter station and target coordinates or polar parameters to view schematic.",
                            style = MaterialTheme.typography.bodySmall,
                            color = CoordovaMuted
                        )
                        Text(
                            text = "Schematic diagram — not to scale",
                            style = MaterialTheme.typography.labelSmall,
                            color = CoordovaMuted
                        )
                    }
                }
            } else {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color(0xFFF8FAFC),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(265.dp)
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val w = size.width
                        val h = size.height
                        val pad = 44f * density

                        // Grid
                        val gridStep = 28f * density
                        var gx = gridStep
                        while (gx < w) {
                            drawLine(Color(0xFFE2E8F0), Offset(gx, 0f), Offset(gx, h), strokeWidth = 1f)
                            gx += gridStep
                        }
                        var gy = gridStep
                        while (gy < h) {
                            drawLine(Color(0xFFE2E8F0), Offset(0f, gy), Offset(w, gy), strokeWidth = 1f)
                            gy += gridStep
                        }

                        // North Arrow top-right
                        val nCenter = Offset(w - 26f * density, 26f * density)
                        drawCircle(Color.White, radius = 14f * density, center = nCenter)
                        drawCircle(
                            Color(0xFFCBD5E1),
                            radius = 14f * density,
                            center = nCenter,
                            style = Stroke(width = 1.2f)
                        )
                        drawLine(
                            CoordovaNavy,
                            Offset(nCenter.x, nCenter.y + 7f * density),
                            Offset(nCenter.x, nCenter.y - 7f * density),
                            strokeWidth = 2f
                        )
                        drawContext.canvas.nativeCanvas.drawText(
                            "N",
                            nCenter.x,
                            nCenter.y + 16f * density,
                            Paint().apply {
                                color = android.graphics.Color.parseColor("#102B46")
                                textSize = 9.5f * density
                                textAlign = Paint.Align.CENTER
                                isFakeBoldText = true
                                isAntiAlias = true
                            }
                        )

                        val isCoincident = result.isCoincidentZeroDistance
                        val targetSpan = max(result.horizontalDistance, 1.0)

                        val stnWorld = DiagramPt(0f, 0f)
                        val targetWorld = DiagramPt(result.deltaE.toFloat(), result.deltaN.toFloat())
                        val northLen = if (isCoincident) 100f else (targetSpan * 0.72).toFloat()
                        val northWorld = DiagramPt(0f, northLen)

                        var refWorld: DiagramPt? = null
                        var hasBsMarker = false
                        if (result.orientationBearingDegrees != null) {
                            val refRad = SurveyMath.degToRad(result.orientationBearingDegrees)
                            val dirX = sin(refRad)
                            val dirY = cos(refRad)
                            if (result.orientationMode == SettingOutOrientationMode.BACKSIGHT_POINT &&
                                result.backsightDistance != null
                            ) {
                                hasBsMarker = true
                                val bsDist = result.backsightDistance
                                val visualDist = if (isCoincident) {
                                    100.0
                                } else {
                                    min(max(bsDist, targetSpan * 0.45), targetSpan * 1.65)
                                }
                                refWorld = DiagramPt((dirX * visualDist).toFloat(), (dirY * visualDist).toFloat())
                            } else {
                                val rayLen = if (isCoincident) 100.0 else targetSpan * 0.85
                                refWorld = DiagramPt((dirX * rayLen).toFloat(), (dirY * rayLen).toFloat())
                            }
                        }

                        val bounds = mutableListOf(stnWorld, northWorld)
                        if (!isCoincident) bounds.add(targetWorld)
                        refWorld?.let { bounds.add(it) }
                        if (bounds.size == 1) {
                            bounds.add(DiagramPt(1f, 1f))
                            bounds.add(DiagramPt(-1f, -1f))
                        }

                        var minX = Float.POSITIVE_INFINITY
                        var maxX = Float.NEGATIVE_INFINITY
                        var minY = Float.POSITIVE_INFINITY
                        var maxY = Float.NEGATIVE_INFINITY
                        for (pt in bounds) {
                            if (pt.x < minX) minX = pt.x
                            if (pt.x > maxX) maxX = pt.x
                            if (pt.y < minY) minY = pt.y
                            if (pt.y > maxY) maxY = pt.y
                        }
                        val spanX = max(maxX - minX, 1e-4f)
                        val spanY = max(maxY - minY, 1e-4f)
                        val scale = min((w - pad * 2f) / spanX, (h - pad * 2f) / spanY)
                        val midX = (minX + maxX) / 2f
                        val midY = (minY + maxY) / 2f

                        fun toCanvas(p: DiagramPt): Offset = Offset(
                            x = w / 2f + (p.x - midX) * scale,
                            y = h / 2f - (p.y - midY) * scale
                        )

                        val stnPt = toCanvas(stnWorld)
                        val targetPt = toCanvas(targetWorld)
                        val northPtRaw = toCanvas(northWorld)
                        val northPt = Offset(stnPt.x, min(northPtRaw.y, stnPt.y - 36f * density))

                        // North ray
                        drawLine(
                            color = Color(0xFF94A3B8),
                            start = stnPt,
                            end = northPt,
                            strokeWidth = 1.4f * density,
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(5f * density, 4f * density))
                        )
                        drawContext.canvas.nativeCanvas.drawText(
                            "0° N",
                            northPt.x,
                            northPt.y - 5f * density,
                            Paint().apply {
                                color = android.graphics.Color.parseColor("#64748B")
                                textSize = 9.5f * density
                                textAlign = Paint.Align.CENTER
                                isFakeBoldText = true
                                isAntiAlias = true
                            }
                        )

                        // Reference / Backsight ray
                        refWorld?.let { rw ->
                            val refPt = toCanvas(rw)
                            drawLine(
                                color = Color(0xFF64748B),
                                start = stnPt,
                                end = refPt,
                                strokeWidth = 1.8f * density,
                                pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f * density, 5f * density))
                            )
                            if (hasBsMarker && result.backsightPoint != null) {
                                drawRect(
                                    color = Color(0xFF475569),
                                    topLeft = Offset(refPt.x - 4.5f * density, refPt.y - 4.5f * density),
                                    size = Size(9f * density, 9f * density)
                                )
                                drawContext.canvas.nativeCanvas.drawText(
                                    "${result.backsightPoint.pointId} (BS)",
                                    refPt.x + 8f * density,
                                    refPt.y - 4f * density,
                                    Paint().apply {
                                        color = android.graphics.Color.parseColor("#334155")
                                        textSize = 10f * density
                                        textAlign = Paint.Align.LEFT
                                        isFakeBoldText = true
                                        isAntiAlias = true
                                    }
                                )
                            } else if (result.orientationBearingDegrees != null) {
                                drawContext.canvas.nativeCanvas.drawText(
                                    "Ref ${SurveyMath.formatFixedClean(result.orientationBearingDegrees, 2)}°",
                                    refPt.x + if (refPt.x >= stnPt.x) 6f * density else -6f * density,
                                    refPt.y - 4f * density,
                                    Paint().apply {
                                        color = android.graphics.Color.parseColor("#475569")
                                        textSize = 9.5f * density
                                        textAlign = if (refPt.x >= stnPt.x) Paint.Align.LEFT else Paint.Align.RIGHT
                                        isFakeBoldText = true
                                        isAntiAlias = true
                                    }
                                )
                            }
                        }

                        // Arcs
                        fun drawAzimuthArc(
                            radiusPx: Float,
                            startBearingDeg: Double,
                            sweepDeg: Double,
                            color: Color,
                            strokePx: Float
                        ): Offset? {
                            if (sweepDeg <= 0.25) return null
                            val steps = max(12, ((sweepDeg / 360.0) * 44).toInt())
                            val path = Path()
                            for (i in 0..steps) {
                                val deg = startBearingDeg + sweepDeg * i / steps
                                val rad = SurveyMath.degToRad(deg)
                                val ax = stnPt.x + radiusPx * sin(rad).toFloat()
                                val ay = stnPt.y - radiusPx * cos(rad).toFloat()
                                if (i == 0) path.moveTo(ax, ay) else path.lineTo(ax, ay)
                            }
                            drawPath(path, color = color, style = Stroke(width = strokePx))
                            val midRad = SurveyMath.degToRad(startBearingDeg + sweepDeg / 2.0)
                            return Offset(
                                stnPt.x + (radiusPx + 14f * density) * sin(midRad).toFloat(),
                                stnPt.y - (radiusPx + 14f * density) * cos(midRad).toFloat()
                            )
                        }

                        val targetVecPx = hypot((targetPt.x - stnPt.x).toDouble(), (targetPt.y - stnPt.y).toDouble()).toFloat()

                        if (!isCoincident && result.targetBearingDegrees != null) {
                            drawAzimuthArc(
                                radiusPx = min(28f * density, max(18f * density, targetVecPx * 0.26f)),
                                startBearingDeg = 0.0,
                                sweepDeg = result.targetBearingDegrees,
                                color = Color(0xFF94A3B8),
                                strokePx = 1.4f * density
                            )
                        }

                        if (!isCoincident && result.turn != null && result.orientationBearingDegrees != null && !result.turn.isAlignedZero) {
                            val isCcw = result.turn.shortestTurnDirection == SettingOutTurnDirection.COUNTERCLOCKWISE
                            val startDeg = if (isCcw) result.turn.targetBearingDegrees else result.orientationBearingDegrees
                            val labelPos = drawAzimuthArc(
                                radiusPx = min(44f * density, max(28f * density, targetVecPx * 0.40f)),
                                startBearingDeg = startDeg,
                                sweepDeg = result.turn.shortestTurnDegrees,
                                color = Color(0xFFD97706),
                                strokePx = 2.1f * density
                            )
                            if (labelPos != null) {
                                val dirPrefix = when (result.turn.shortestTurnDirection) {
                                    SettingOutTurnDirection.CLOCKWISE -> "R "
                                    SettingOutTurnDirection.COUNTERCLOCKWISE -> "L "
                                    else -> ""
                                }
                                drawContext.canvas.nativeCanvas.drawText(
                                    "$dirPrefix${SurveyMath.formatFixedClean(result.turn.shortestTurnDegrees, 2)}°",
                                    labelPos.x,
                                    labelPos.y,
                                    Paint().apply {
                                        color = android.graphics.Color.parseColor("#B45309")
                                        textSize = 10f * density
                                        textAlign = Paint.Align.CENTER
                                        isFakeBoldText = true
                                        isAntiAlias = true
                                    }
                                )
                            }
                        }

                        // Target Vector or Coincident Ring
                        if (!isCoincident) {
                            drawLine(
                                color = CoordovaNavy,
                                start = stnPt,
                                end = targetPt,
                                strokeWidth = 2.6f * density,
                                cap = StrokeCap.Round
                            )
                            // Arrowhead at targetPt
                            val vecAng = atan2((targetPt.y - stnPt.y).toDouble(), (targetPt.x - stnPt.x).toDouble())
                            val arrowLen = 10f * density
                            val wing1 = Offset(
                                targetPt.x - arrowLen * cos(vecAng - PI / 7).toFloat(),
                                targetPt.y - arrowLen * sin(vecAng - PI / 7).toFloat()
                            )
                            val wing2 = Offset(
                                targetPt.x - arrowLen * cos(vecAng + PI / 7).toFloat(),
                                targetPt.y - arrowLen * sin(vecAng + PI / 7).toFloat()
                            )
                            val arrowPath = Path().apply {
                                moveTo(targetPt.x, targetPt.y)
                                lineTo(wing1.x, wing1.y)
                                lineTo(wing2.x, wing2.y)
                                close()
                            }
                            drawPath(arrowPath, color = CoordovaTeal)

                            drawCircle(Color.White, radius = 7f * density, center = targetPt)
                            drawCircle(CoordovaTeal, radius = 5.2f * density, center = targetPt)

                            drawContext.canvas.nativeCanvas.drawText(
                                result.target.pointId,
                                targetPt.x + if (targetPt.x >= stnPt.x) 9f * density else -9f * density,
                                targetPt.y + if (targetPt.y >= stnPt.y) 13f * density else -7f * density,
                                Paint().apply {
                                    color = android.graphics.Color.parseColor("#102B46")
                                    textSize = 10.5f * density
                                    textAlign = if (targetPt.x >= stnPt.x) Paint.Align.LEFT else Paint.Align.RIGHT
                                    isFakeBoldText = true
                                    isAntiAlias = true
                                }
                            )
                        } else {
                            drawCircle(
                                color = Color(0xFFD97706),
                                radius = 14f * density,
                                center = stnPt,
                                style = Stroke(
                                    width = 1.8f * density,
                                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f * density, 3f * density))
                                )
                            )
                            drawContext.canvas.nativeCanvas.drawText(
                                "Coincident (${result.station.pointId} = ${result.target.pointId}, D = 0)",
                                stnPt.x,
                                stnPt.y + 26f * density,
                                Paint().apply {
                                    color = android.graphics.Color.parseColor("#B45309")
                                    textSize = 10f * density
                                    textAlign = Paint.Align.CENTER
                                    isFakeBoldText = true
                                    isAntiAlias = true
                                }
                            )
                        }

                        // Station Marker
                        drawCircle(Color.White, radius = 7f * density, center = stnPt)
                        drawCircle(CoordovaNavy, radius = 5.2f * density, center = stnPt)
                        drawContext.canvas.nativeCanvas.drawText(
                            result.station.pointId,
                            stnPt.x + if (targetPt.x >= stnPt.x) -9f * density else 9f * density,
                            stnPt.y + 14f * density,
                            Paint().apply {
                                color = android.graphics.Color.parseColor("#102B46")
                                textSize = 10.5f * density
                                textAlign = if (targetPt.x >= stnPt.x) Paint.Align.RIGHT else Paint.Align.LEFT
                                isFakeBoldText = true
                                isAntiAlias = true
                            }
                        )
                    }
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "${result.station.pointId} (E ${SurveyMath.formatFixedClean(result.station.easting, coordinatePrecision)}, N ${SurveyMath.formatFixedClean(result.station.northing, coordinatePrecision)})",
                        style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.Monospace),
                        color = CoordovaNavy
                    )
                    Text(
                        text = "${result.target.pointId} (E ${SurveyMath.formatFixedClean(result.target.easting, coordinatePrecision)}, N ${SurveyMath.formatFixedClean(result.target.northing, coordinatePrecision)})",
                        style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.Monospace),
                        color = CoordovaTealDark
                    )
                }
            }
        }
    }
}
