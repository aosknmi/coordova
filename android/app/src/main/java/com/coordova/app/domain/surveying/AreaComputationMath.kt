package com.coordova.app.domain.surveying

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

object AreaComputationMath {
    private const val VERTEX_MATCH_TOLERANCE_M = 1e-6
    private const val ZERO_EDGE_TOLERANCE_M = 1e-9
    private const val DEGENERATE_AREA_TOLERANCE_SQM = 1e-8

    private fun sanitizeZero(value: Double): Double =
        if (value == -0.0 || abs(value) < 1e-13) 0.0 else value

    private fun requireFinite(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label must be a finite number.")
        }
        return value
    }

    private fun distance2d(a: AreaVertexInput, b: AreaVertexInput): Double =
        hypot(b.easting - a.easting, b.northing - a.northing)

    private fun cross2d(
        ax: Double,
        ay: Double,
        bx: Double,
        by: Double,
        cx: Double,
        cy: Double
    ): Double = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)

    private fun pointOnSegmentStrictOrTouch(
        px: Double,
        py: Double,
        ax: Double,
        ay: Double,
        bx: Double,
        by: Double,
        tol: Double = 1e-8
    ): Boolean {
        val segLen = hypot(bx - ax, by - ay)
        if (segLen <= tol) return false
        val area2 = abs(cross2d(ax, ay, bx, by, px, py))
        if (area2 > tol * segLen) return false
        val minX = min(ax, bx) - tol
        val maxX = max(ax, bx) + tol
        val minY = min(ay, by) - tol
        val maxY = max(ay, by) + tol
        return px in minX..maxX && py in minY..maxY
    }

    private fun detectSegmentPairIntersection(
        a1: AreaVertexInput,
        a2: AreaVertexInput,
        b1: AreaVertexInput,
        b2: AreaVertexInput,
        idxA: Int,
        idxB: Int,
        n: Int
    ): PolygonSelfIntersection? {
        val isAdjacent = (idxA + 1) % n == idxB || (idxB + 1) % n == idxA
        val labelA = "${a1.pointId} → ${a2.pointId}"
        val labelB = "${b1.pointId} → ${b2.pointId}"

        if (isAdjacent) {
            val d1x = a2.easting - a1.easting
            val d1y = a2.northing - a1.northing
            val d2x = b2.easting - b1.easting
            val d2y = b2.northing - b1.northing
            val len1 = hypot(d1x, d1y)
            val len2 = hypot(d2x, d2y)
            if (len1 > 1e-9 && len2 > 1e-9) {
                val crossNorm = abs(d1x * d2y - d1y * d2x) / (len1 * len2)
                val dotNorm = (d1x * d2x + d1y * d2y) / (len1 * len2)
                if (crossNorm < 1e-9 && dotNorm < -0.999999) {
                    val shared = if ((idxA + 1) % n == idxB) a2 else b2
                    return PolygonSelfIntersection(
                        edgeAIndex = idxA,
                        edgeALabel = labelA,
                        edgeBIndex = idxB,
                        edgeBLabel = labelB,
                        easting = shared.easting,
                        northing = shared.northing,
                        kind = IntersectionKind.COLLINEAR_OVERLAP,
                        description = "Adjacent edges $labelA and $labelB fold directly back onto each other (180° reversal)."
                    )
                }
            }
            return null
        }

        val p1x = a1.easting
        val p1y = a1.northing
        val p2x = a2.easting
        val p2y = a2.northing
        val q1x = b1.easting
        val q1y = b1.northing
        val q2x = b2.easting
        val q2y = b2.northing

        if (max(p1x, p2x) < min(q1x, q2x) - 1e-8 ||
            max(q1x, q2x) < min(p1x, p2x) - 1e-8 ||
            max(p1y, p2y) < min(q1y, q2y) - 1e-8 ||
            max(q1y, q2y) < min(p1y, p2y) - 1e-8
        ) {
            return null
        }

        val rX = p2x - p1x
        val rY = p2y - p1y
        val sX = q2x - q1x
        val sY = q2y - q1y
        val rxs = rX * sY - rY * sX
        val qpx = q1x - p1x
        val qpy = q1y - p1y
        val qpxr = qpx * rY - qpy * rX
        val scaleMag = hypot(rX, rY) * hypot(sX, sY)

        if (abs(rxs) <= 1e-10 * scaleMag) {
            if (abs(qpxr) <= 1e-8 * hypot(rX, rY)) {
                val rDotR = rX * rX + rY * rY
                if (rDotR > 1e-18) {
                    val t0 = (qpx * rX + qpy * rY) / rDotR
                    val t1 = ((q2x - p1x) * rX + (q2y - p1y) * rY) / rDotR
                    val lo = max(0.0, min(t0, t1))
                    val hi = min(1.0, max(t0, t1))
                    if (hi - lo > 1e-7) {
                        val midT = 0.5 * (lo + hi)
                        return PolygonSelfIntersection(
                            edgeAIndex = idxA,
                            edgeALabel = labelA,
                            edgeBIndex = idxB,
                            edgeBLabel = labelB,
                            easting = p1x + midT * rX,
                            northing = p1y + midT * rY,
                            kind = IntersectionKind.COLLINEAR_OVERLAP,
                            description = "Edges $labelA and $labelB overlap collinearly."
                        )
                    }
                }
            }
            return null
        }

        val t = (qpx * sY - qpy * sX) / rxs
        val u = qpxr / rxs

        if (t > 1e-8 && t < 1.0 - 1e-8 && u > 1e-8 && u < 1.0 - 1e-8) {
            val ix = p1x + t * rX
            val iy = p1y + t * rY
            return PolygonSelfIntersection(
                edgeAIndex = idxA,
                edgeALabel = labelA,
                edgeBIndex = idxB,
                edgeBLabel = labelB,
                easting = ix,
                northing = iy,
                kind = IntersectionKind.PROPER_CROSSING,
                description = "Edges $labelA and $labelB cross at (${SurveyMath.formatFixedClean(ix, 3)}, ${SurveyMath.formatFixedClean(iy, 3)})."
            )
        }

        val hitPoint: Pair<Double, Double>? = when {
            pointOnSegmentStrictOrTouch(q1x, q1y, p1x, p1y, p2x, p2y) -> q1x to q1y
            pointOnSegmentStrictOrTouch(q2x, q2y, p1x, p1y, p2x, p2y) -> q2x to q2y
            pointOnSegmentStrictOrTouch(p1x, p1y, q1x, q1y, q2x, q2y) -> p1x to p1y
            pointOnSegmentStrictOrTouch(p2x, p2y, q1x, q1y, q2x, q2y) -> p2x to p2y
            else -> null
        }

        if (hitPoint != null) {
            return PolygonSelfIntersection(
                edgeAIndex = idxA,
                edgeALabel = labelA,
                edgeBIndex = idxB,
                edgeBLabel = labelB,
                easting = hitPoint.first,
                northing = hitPoint.second,
                kind = IntersectionKind.VERTEX_ON_EDGE,
                description = "A vertex lies directly on non-adjacent edge ($labelA touches $labelB)."
            )
        }

        return null
    }

    fun calculatePolygonArea(input: PolygonAreaInput): PolygonAreaResult {
        val parcelName = input.parcelName.trim().ifEmpty { "Polygon Parcel" }
        val rawList = input.vertices
        if (rawList.size < 3) {
            throw SurveyValidationException("At least 3 polygon vertices are required (received ${rawList.size}).")
        }

        val parsedRaw = rawList.mapIndexed { idx, v ->
            val pointId = v.pointId.trim().ifEmpty { "P${idx + 1}" }
            AreaVertexInput(
                pointId = pointId,
                easting = requireFinite(v.easting, "Vertex $pointId Easting"),
                northing = requireFinite(v.northing, "Vertex $pointId Northing")
            )
        }

        var explicitClosingVertexStripped = false
        val vertices = if (
            parsedRaw.size >= 4 &&
            distance2d(parsedRaw.first(), parsedRaw.last()) <= VERTEX_MATCH_TOLERANCE_M
        ) {
            explicitClosingVertexStripped = true
            parsedRaw.dropLast(1)
        } else {
            parsedRaw
        }

        if (vertices.size < 3) {
            throw SurveyValidationException("After removing the explicit closing repeat of Vertex 1, fewer than 3 unique vertices remain.")
        }

        val warnings = mutableListOf<String>()
        if (explicitClosingVertexStripped) {
            warnings.add(
                "Final vertex repeated starting vertex (${parsedRaw.first().pointId}); removed redundant closing row and applied automatic boundary closure."
            )
        }

        val n = vertices.size
        for (i in 0 until n) {
            val next = vertices[(i + 1) % n]
            if (distance2d(vertices[i], next) <= ZERO_EDGE_TOLERANCE_M) {
                throw SurveyValidationException(
                    "Duplicate adjacent vertices \"${vertices[i].pointId}\" and \"${next.pointId}\" create a zero-length boundary edge."
                )
            }
        }

        for (i in 0 until n) {
            for (j in i + 1 until n) {
                if (distance2d(vertices[i], vertices[j]) <= VERTEX_MATCH_TOLERANCE_M) {
                    throw SurveyValidationException(
                        "Duplicate coordinates detected between vertices \"${vertices[i].pointId}\" and \"${vertices[j].pointId}\" at (${SurveyMath.formatFixedClean(vertices[i].easting, 4)}, ${SurveyMath.formatFixedClean(vertices[i].northing, 4)})."
                    )
                }
            }
        }

        val seenIds = mutableSetOf<String>()
        vertices.forEach { v ->
            val key = v.pointId.lowercase()
            if (!seenIds.add(key)) {
                warnings.add("Duplicate vertex label \"${v.pointId}\" detected (coordinates are distinct).")
            }
        }

        val refOriginE = vertices.sumOf { it.easting } / n
        val refOriginN = vertices.sumOf { it.northing } / n

        val edges = mutableListOf<PolygonEdgeRow>()
        var perimeterMetres = 0.0
        var twiceSignedArea = 0.0
        var cxSum = 0.0
        var cySum = 0.0

        var minE = Double.POSITIVE_INFINITY
        var maxE = Double.NEGATIVE_INFINITY
        var minN = Double.POSITIVE_INFINITY
        var maxN = Double.NEGATIVE_INFINITY

        for (i in 0 until n) {
            val from = vertices[i]
            val to = vertices[(i + 1) % n]

            minE = min(minE, from.easting)
            maxE = max(maxE, from.easting)
            minN = min(minN, from.northing)
            maxN = max(maxN, from.northing)

            val dE = sanitizeZero(to.easting - from.easting)
            val dN = sanitizeZero(to.northing - from.northing)
            val lengthMetres = hypot(dE, dN)
            perimeterMetres += lengthMetres

            val wcbDegrees = SurveyMath.normalizeWcb(SurveyMath.radToDeg(atan2(dE, dN)))
            val wcbDms = SurveyMath.decimalToDms(wcbDegrees, 2)
            val qb = SurveyMath.wcbToQb(wcbDegrees)

            val u1 = from.easting - refOriginE
            val v1 = from.northing - refOriginN
            val u2 = to.easting - refOriginE
            val v2 = to.northing - refOriginN

            val posProd = u1 * v2
            val negProd = u2 * v1
            val crossTerm = posProd - negProd

            twiceSignedArea += crossTerm
            cxSum += (u1 + u2) * crossTerm
            cySum += (v1 + v2) * crossTerm

            edges.add(
                PolygonEdgeRow(
                    edgeIndex = i,
                    fromPointId = from.pointId,
                    toPointId = to.pointId,
                    fromEasting = from.easting,
                    fromNorthing = from.northing,
                    toEasting = to.easting,
                    toNorthing = to.northing,
                    deltaE = dE,
                    deltaN = dN,
                    lengthMetres = lengthMetres,
                    wcbDegrees = wcbDegrees,
                    wcbDms = wcbDms,
                    qb = qb,
                    shiftedProductPos = sanitizeZero(posProd),
                    shiftedProductNeg = sanitizeZero(negProd),
                    shiftedCrossTerm = sanitizeZero(crossTerm),
                    isClosingEdge = i == n - 1
                )
            )
        }

        twiceSignedArea = sanitizeZero(twiceSignedArea)
        val signedAreaSqMetres = sanitizeZero(0.5 * twiceSignedArea)
        val absoluteAreaSqMetres = abs(signedAreaSqMetres)

        val (orientation, orientationDescription) = when {
            absoluteAreaSqMetres <= DEGENERATE_AREA_TOLERANCE_SQM ->
                PolygonOrientation.DEGENERATE to "Degenerate / Zero Enclosed Area"
            signedAreaSqMetres > 0.0 ->
                PolygonOrientation.ANTICLOCKWISE to "Anticlockwise (CCW · Positive Shoelace Sum)"
            else ->
                PolygonOrientation.CLOCKWISE to "Clockwise (CW · Negative Shoelace Sum)"
        }

        val selfIntersections = mutableListOf<PolygonSelfIntersection>()
        for (i in 0 until n) {
            for (j in i + 1 until n) {
                detectSegmentPairIntersection(
                    vertices[i],
                    vertices[(i + 1) % n],
                    vertices[j],
                    vertices[(j + 1) % n],
                    i,
                    j,
                    n
                )?.let { selfIntersections.add(it) }
            }
        }
        val hasSelfIntersection = selfIntersections.isNotEmpty()

        var posTurns = 0
        var negTurns = 0
        for (i in 0 until n) {
            val a = vertices[i]
            val b = vertices[(i + 1) % n]
            val c = vertices[(i + 2) % n]
            val turn = cross2d(a.easting, a.northing, b.easting, b.northing, c.easting, c.northing)
            if (turn > 1e-9) posTurns++ else if (turn < -1e-9) negTurns++
        }
        val isConvex = !hasSelfIntersection && (posTurns == 0 || negTurns == 0) && (posTurns + negTurns > 0)

        val scaleRef = perimeterMetres * perimeterMetres
        val isZeroArea = absoluteAreaSqMetres <= DEGENERATE_AREA_TOLERANCE_SQM
        val isCollinearSliver = scaleRef > 0.0 && absoluteAreaSqMetres < 1e-10 * scaleRef
        val isDegenerate = isZeroArea || isCollinearSliver

        if (hasSelfIntersection) {
            warnings.add(
                "Self-intersecting polygon detected (${selfIntersections.size} intersection/overlap(s), e.g., ${selfIntersections.first().description}). Opposite-signed loops cancel out in the shoelace formula — computed area does NOT represent a valid simple parcel area."
            )
        }
        if (isDegenerate) {
            warnings.add(
                "Degenerate polygon topology: vertices are collinear or enclose zero/negligible area (cannot form a valid land parcel)."
            )
        }

        val centroidEasting =
            if (!isDegenerate && abs(twiceSignedArea) > 1e-12) refOriginE + cxSum / (3.0 * twiceSignedArea) else null
        val centroidNorthing =
            if (!isDegenerate && abs(twiceSignedArea) > 1e-12) refOriginN + cySum / (3.0 * twiceSignedArea) else null

        val convertedRes = UnitConverter.convertArea(
            absoluteAreaSqMetres,
            AreaConvertUnit.SQ_METRES,
            input.displayUnit
        )
        val absoluteAreaInDisplayUnit = convertedRes.outputValue
        val signedAreaInDisplayUnit =
            if (signedAreaSqMetres < 0.0) -absoluteAreaInDisplayUnit else absoluteAreaInDisplayUnit

        return PolygonAreaResult(
            parcelName = parcelName,
            vertexCount = n,
            vertices = vertices,
            explicitClosingVertexStripped = explicitClosingVertexStripped,
            displayUnit = input.displayUnit,
            edges = edges,
            perimeterMetres = perimeterMetres,
            twiceSignedAreaSqMetres = twiceSignedArea,
            signedAreaSqMetres = signedAreaSqMetres,
            absoluteAreaSqMetres = absoluteAreaSqMetres,
            signedAreaInDisplayUnit = signedAreaInDisplayUnit,
            absoluteAreaInDisplayUnit = absoluteAreaInDisplayUnit,
            convertedAreas = convertedRes.allUnits,
            orientation = orientation,
            orientationDescription = orientationDescription,
            centroidEasting = centroidEasting,
            centroidNorthing = centroidNorthing,
            referenceOriginEasting = refOriginE,
            referenceOriginNorthing = refOriginN,
            isConvex = isConvex,
            hasSelfIntersection = hasSelfIntersection,
            selfIntersections = selfIntersections,
            isDegenerate = isDegenerate,
            isTopologyValid = !hasSelfIntersection && !isDegenerate,
            warnings = warnings,
            boundingBox = PolygonBoundingBox(minE, maxE, minN, maxN)
        )
    }

    fun parseAreaVerticesCsv(rawText: String): List<ParsedCsvAreaVertex> {
        val lines = rawText.split(Regex("\\r?\\n"))
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.startsWith("#") }
        if (lines.isEmpty()) {
            throw SurveyValidationException("Paste at least 3 vertex lines (PointID, Easting, Northing).")
        }

        val result = mutableListOf<ParsedCsvAreaVertex>()
        lines.forEachIndexed { idx, line ->
            val parts = line.split(Regex("[,;\\t]+")).map { it.trim() }
            if (idx == 0) {
                val joined = parts.joinToString(" ").lowercase()
                if (joined.contains("easting") || joined.contains("northing") ||
                    (joined.contains("point") && parts.getOrNull(1)?.toDoubleOrNull() == null)
                ) {
                    return@forEachIndexed
                }
            }
            if (parts.size < 3) {
                throw SurveyValidationException("Line ${idx + 1}: Expected at least 3 columns (PointID, Easting, Northing).")
            }
            val e = parts[1].toDoubleOrNull()
            val n = parts[2].toDoubleOrNull()
            if (e == null || !e.isFinite() || n == null || !n.isFinite()) {
                throw SurveyValidationException("Line ${idx + 1}: Easting and Northing must be numeric.")
            }
            result.add(
                ParsedCsvAreaVertex(
                    pointId = parts[0].ifEmpty { "P${result.size + 1}" },
                    easting = parts[1],
                    northing = parts[2]
                )
            )
        }
        if (result.size < 3) {
            throw SurveyValidationException("At least 3 valid vertex rows are required after header.")
        }
        return result
    }

    private fun escapeCsvCell(value: String): String =
        if (value.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) {
            "\"${value.replace("\"", "\"\"")}\""
        } else {
            value
        }

    fun exportPolygonAreaToCsv(result: PolygonAreaResult): String {
        val sb = StringBuilder()
        sb.appendLine("# COORDOVA — Precision in Every Coordinate.")
        sb.appendLine("# Parcel Name,${escapeCsvCell(result.parcelName)}")
        sb.appendLine("# Vertex Count,${result.vertexCount}")
        sb.appendLine("# Orientation,${escapeCsvCell(result.orientationDescription)}")
        sb.appendLine("# Topology Valid,${if (result.isTopologyValid) "Yes" else "WARNING — Topology Invalid"}")
        if (result.warnings.isNotEmpty()) {
            sb.appendLine("# Warnings,${escapeCsvCell(result.warnings.joinToString(" | "))}")
        }
        sb.appendLine()
        sb.appendLine("Summary Metric,Value,Units")
        sb.appendLine("Absolute Area,${SurveyMath.formatFixedClean(result.absoluteAreaSqMetres, 4)},m²")
        sb.appendLine("Signed Area,${SurveyMath.formatFixedClean(result.signedAreaSqMetres, 4)},m²")
        sb.appendLine("Double Signed Area (2A),${SurveyMath.formatFixedClean(result.twiceSignedAreaSqMetres, 4)},m²")
        sb.appendLine("Perimeter,${SurveyMath.formatFixedClean(result.perimeterMetres, 4)},m")
        sb.appendLine("Centroid Easting,${result.centroidEasting?.let { SurveyMath.formatFixedClean(it, 4) } ?: "N/A"},m")
        sb.appendLine("Centroid Northing,${result.centroidNorthing?.let { SurveyMath.formatFixedClean(it, 4) } ?: "N/A"},m")
        sb.appendLine()
        sb.appendLine("Area Unit,Symbol,Converted Absolute Area")
        AreaConvertUnit.entries.forEach { u ->
            val dec = if (u == AreaConvertUnit.SQ_KILOMETRES || u == AreaConvertUnit.HECTARES || u == AreaConvertUnit.ACRES) 6 else 4
            sb.appendLine("${escapeCsvCell(u.title)},${escapeCsvCell(u.symbol)},${SurveyMath.formatFixedClean(result.convertedAreas[u] ?: 0.0, dec)}")
        }
        sb.appendLine()
        sb.appendLine("# Boundary Edge & Shifted Shoelace Schedule")
        sb.appendLine("Edge,From,To,From E (m),From N (m),To E (m),To N (m),Delta E (m),Delta N (m),Length (m),WCB (deg),Shifted Cross (u1*v2 - u2*v1) (m²),Closing Edge")
        result.edges.forEach { edge ->
            sb.appendLine(
                listOf(
                    (edge.edgeIndex + 1).toString(),
                    escapeCsvCell(edge.fromPointId),
                    escapeCsvCell(edge.toPointId),
                    SurveyMath.formatFixedClean(edge.fromEasting, 4),
                    SurveyMath.formatFixedClean(edge.fromNorthing, 4),
                    SurveyMath.formatFixedClean(edge.toEasting, 4),
                    SurveyMath.formatFixedClean(edge.toNorthing, 4),
                    SurveyMath.formatFixedClean(edge.deltaE, 4),
                    SurveyMath.formatFixedClean(edge.deltaN, 4),
                    SurveyMath.formatFixedClean(edge.lengthMetres, 4),
                    SurveyMath.formatFixedClean(edge.wcbDegrees, 6),
                    SurveyMath.formatFixedClean(edge.shiftedCrossTerm, 4),
                    if (edge.isClosingEdge) "Yes (Auto-Close)" else "No"
                ).joinToString(",")
            )
        }
        return sb.toString()
    }
}
