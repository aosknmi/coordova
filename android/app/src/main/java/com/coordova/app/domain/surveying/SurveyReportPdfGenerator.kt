package com.coordova.app.domain.surveying

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Genuine multi-page Android PdfDocument generator supporting Portrait & Landscape pages,
 * wrapped text, paginated tables with repeated headers, vector Traverse Diagrams with
 * North arrow & schematic scale bar, and consistent COORDOVA branding and page numbering.
 */
object SurveyReportPdfGenerator {
    private const val PORTRAIT_W = 595
    private const val PORTRAIT_H = 842
    private const val LANDSCAPE_W = 842
    private const val LANDSCAPE_H = 595
    private const val MARGIN = 40f

    private val COLOR_NAVY = Color.rgb(16, 43, 70)
    private val COLOR_TEAL = Color.rgb(32, 184, 154)
    private val COLOR_CHARCOAL = Color.rgb(37, 43, 51)
    private val COLOR_LIGHT_GREY = Color.rgb(243, 245, 247)
    private val COLOR_BORDER = Color.rgb(214, 222, 232)
    private val COLOR_MUTED = Color.rgb(100, 116, 139)
    private val COLOR_ROSE = Color.rgb(190, 18, 60)

    private sealed interface PageSpec {
        val isLandscape: Boolean
        data class Cover(val report: GeneratedSurveyReport) : PageSpec {
            override val isLandscape = false
        }
        data class ContentPage(
            val items: List<ContentBlock>,
            override val isLandscape: Boolean = false
        ) : PageSpec
    }

    private sealed interface ContentBlock {
        data class SectionHeading(val code: String, val title: String) : ContentBlock
        data class Paragraph(val title: String?, val text: String, val isWarning: Boolean = false) : ContentBlock
        data class TableSlice(
            val caption: String,
            val columns: List<String>,
            val rows: List<List<String>>,
            val compactLandscape: Boolean,
            val continuation: Boolean
        ) : ContentBlock
        data class Diagram(val data: ReportDiagramData) : ContentBlock
    }

    fun generatePdfBytes(report: GeneratedSurveyReport): ByteArray {
        val pages = buildPagePlan(report)
        val totalPages = pages.size
        val pdf = PdfDocument()

        try {
            pages.forEachIndexed { index, spec ->
                val pageW = if (spec.isLandscape) LANDSCAPE_W else PORTRAIT_W
                val pageH = if (spec.isLandscape) LANDSCAPE_H else PORTRAIT_H
                val pageInfo = PdfDocument.PageInfo.Builder(pageW, pageH, index + 1).create()
                val page = pdf.startPage(pageInfo)
                val canvas = page.canvas

                when (spec) {
                    is PageSpec.Cover -> drawCoverPage(canvas, spec.report, pageW, pageH)
                    is PageSpec.ContentPage -> drawContentPage(canvas, report, spec.items, pageW, pageH)
                }

                drawFooter(canvas, report, index + 1, totalPages, pageW, pageH)
                pdf.finishPage(page)
            }

            val out = ByteArrayOutputStream()
            pdf.writeTo(out)
            return out.toByteArray()
        } finally {
            pdf.close()
        }
    }

    fun generateToFile(report: GeneratedSurveyReport, targetFile: File): File {
        targetFile.parentFile?.mkdirs()
        val bytes = generatePdfBytes(report)
        FileOutputStream(targetFile).use { it.write(bytes) }
        return targetFile
    }

    private fun buildPagePlan(report: GeneratedSurveyReport): List<PageSpec> {
        val pages = mutableListOf<PageSpec>()
        pages.add(PageSpec.Cover(report))

        var currentBlocks = mutableListOf<ContentBlock>()
        var y = 66f
        val portraitMaxY = PORTRAIT_H - 54f

        fun flushPortraitPage() {
            if (currentBlocks.isNotEmpty()) {
                pages.add(PageSpec.ContentPage(currentBlocks.toList(), isLandscape = false))
                currentBlocks = mutableListOf()
                y = 66f
            }
        }

        fun ensurePortraitSpace(needed: Float) {
            if (y + needed > portraitMaxY) {
                flushPortraitPage()
            }
        }

        // Section B: Project Information
        ensurePortraitSpace(140f)
        currentBlocks.add(ContentBlock.SectionHeading("B", "Project Information"))
        y += 30f
        currentBlocks.add(
            ContentBlock.Paragraph(
                null,
                "Metadata reflects user-entered values only; optional fields omitted are marked Not specified."
            )
        )
        y += 22f
        val metaRows = report.metadataRows.map { listOf(it.field, it.value) }
        val metaHeight = 24f + metaRows.size * 18f
        ensurePortraitSpace(metaHeight)
        currentBlocks.add(
            ContentBlock.TableSlice(
                caption = "Table B1: Project & Survey Metadata",
                columns = listOf("Metadata Field", "Value"),
                rows = metaRows,
                compactLandscape = false,
                continuation = false
            )
        )
        y += metaHeight + 16f

        // Section C: Methodology
        ensurePortraitSpace(60f)
        currentBlocks.add(ContentBlock.SectionHeading("C", "Computation Methodology"))
        y += 30f
        report.methodologyItems.forEach { item ->
            val estH = 38f + (item.detail.length / 75f) * 14f
            ensurePortraitSpace(estH)
            currentBlocks.add(ContentBlock.Paragraph(item.title, item.detail))
            y += estH
        }

        // Helper to paginate tables cleanly across portrait or landscape pages with repeated headers
        fun addPaginatedTable(sectionHeading: Pair<String, String>?, table: ReportTable) {
            val isLand = table.landscapeRecommended
            val pageMaxY = if (isLand) LANDSCAPE_H - 54f else PORTRAIT_H - 54f
            val rowH = if (isLand) 18f else 19f
            var headingPending = sectionHeading

            if (isLand) {
                flushPortraitPage()
            }

            var rowIdx = 0
            while (rowIdx < table.rows.size || rowIdx == 0) {
                val startY = if (isLand) 66f else {
                    if (y + 80f > pageMaxY) {
                        flushPortraitPage()
                    }
                    y
                }
                val blocksForSlice = if (isLand) mutableListOf<ContentBlock>() else currentBlocks
                var localY = startY
                if (headingPending != null) {
                    blocksForSlice.add(ContentBlock.SectionHeading(headingPending.first, headingPending.second))
                    localY += 30f
                    headingPending = null
                }
                val availableRows = max(1, ((pageMaxY - localY - 36f) / rowH).toInt())
                val endIdx = min(table.rows.size, rowIdx + availableRows)
                val slice = table.rows.subList(rowIdx, endIdx)

                blocksForSlice.add(
                    ContentBlock.TableSlice(
                        caption = table.caption,
                        columns = table.columns,
                        rows = slice,
                        compactLandscape = isLand,
                        continuation = rowIdx > 0
                    )
                )
                localY += 36f + slice.size * rowH + 14f

                if (isLand) {
                    pages.add(PageSpec.ContentPage(blocksForSlice, isLandscape = true))
                } else {
                    y = localY
                }

                rowIdx = endIdx
                if (rowIdx < table.rows.size && !isLand) {
                    flushPortraitPage()
                }
            }
        }

        // Section D: Observations
        report.observationTables.forEachIndexed { idx, tbl ->
            addPaginatedTable(if (idx == 0) "D" to "Original Survey Observations" else null, tbl)
        }

        // Section E: Results
        report.resultTables.forEachIndexed { idx, tbl ->
            addPaginatedTable(if (idx == 0) "E" to "Computation Results (Unadjusted / Direct)" else null, tbl)
        }

        // Section F: Traverse / Levelling Adjustment & Field Stakeout Guidance
        if (report.adjustmentSummaryMetrics.isNotEmpty() || report.adjustmentTables.isNotEmpty()) {
            val hasLevDiag = report.diagrams.any { it.levellingResult != null }
            val hasSoDiag = report.diagrams.any { it.settingOutDiagram != null }
            val sectionFTitle = when {
                report.reportType == ReportType.LEVELLING -> "Levelling Checks & Adjustment"
                report.reportType == ReportType.SETTING_OUT -> "Field Stakeout Guidance"
                hasLevDiag && hasSoDiag -> "Adjustment, Closure & Field Guidance"
                hasLevDiag -> "Adjustment & Closure Results"
                hasSoDiag -> "Adjustment & Field Stakeout Guidance"
                else -> "Traverse Adjustment Results"
            }
            val metricsRows = report.adjustmentSummaryMetrics.map { listOf(it.label, it.value) }
            if (metricsRows.isNotEmpty()) {
                addPaginatedTable(
                    "F" to sectionFTitle,
                    ReportTable(
                        id = "adj-summary-metrics",
                        sectionCode = "F",
                        caption = "Adjustment & Check Summary Metrics",
                        columns = listOf("Parameter", "Computed Value"),
                        rows = metricsRows,
                        landscapeRecommended = false,
                        csvFilename = "summary.csv"
                    )
                )
            }
            report.adjustmentTables.forEachIndexed { idx, tbl ->
                val head = if (idx == 0 && metricsRows.isEmpty()) "F" to sectionFTitle else null
                addPaginatedTable(head, tbl)
            }
        }

        // Section G: Survey / Curve Geometry / Levelling Profile / Setting-Out Diagrams
        if (report.diagrams.isNotEmpty()) {
            flushPortraitPage()
            val hasCurve = report.diagrams.any { it.horizontalCurveResult != null }
            val hasLevelling = report.diagrams.any { it.levellingResult != null }
            val hasSettingOut = report.diagrams.any { it.settingOutDiagram != null }
            val sectionGTitle = when {
                report.reportType == ReportType.HORIZONTAL_CURVE -> "Horizontal Curve Geometry Diagram"
                report.reportType == ReportType.LEVELLING -> "Longitudinal Levelling Profile"
                report.reportType == ReportType.SETTING_OUT -> "Setting-Out Schematic Diagram"
                hasSettingOut -> "Survey & Setting-Out Diagrams"
                hasCurve && hasLevelling -> "Survey, Curve & Levelling Profile Diagrams"
                hasCurve -> "Survey & Curve Geometry Diagrams"
                hasLevelling -> "Survey & Levelling Profile Diagrams"
                else -> "Traverse Diagram & Closure Geometry"
            }
            currentBlocks.add(ContentBlock.SectionHeading("G", sectionGTitle))
            y += 30f
            report.diagrams.forEach { diag ->
                val neededH = when {
                    diag.horizontalCurveResult != null -> 292f
                    diag.settingOutDiagram != null -> 288f
                    diag.levellingResult != null -> 282f
                    else -> 275f
                }
                ensurePortraitSpace(neededH)
                currentBlocks.add(ContentBlock.Diagram(diag))
                y += neededH
            }
        }

        // Section H: Conclusion & Remarks
        ensurePortraitSpace(110f)
        currentBlocks.add(ContentBlock.SectionHeading("H", "Conclusion and Remarks"))
        y += 30f
        report.factualSummaryPoints.forEach { pt ->
            val estH = 28f + (pt.length / 75f) * 14f
            ensurePortraitSpace(estH)
            currentBlocks.add(ContentBlock.Paragraph(null, "• $pt"))
            y += estH
        }
        if (report.warnings.isNotEmpty()) {
            ensurePortraitSpace(40f)
            currentBlocks.add(ContentBlock.Paragraph("Data Integrity Notices", report.warnings.joinToString("\n") { "! $it" }, isWarning = true))
            y += 40f + report.warnings.size * 14f
        }
        val remarkText = report.metadata.remarks.ifEmpty { "No user remarks entered." }
        ensurePortraitSpace(45f)
        currentBlocks.add(ContentBlock.Paragraph("User Remarks & Field Observations", remarkText))

        flushPortraitPage()
        return pages
    }

    private fun drawCoverPage(canvas: Canvas, report: GeneratedSurveyReport, pageW: Int, pageH: Int) {
        val navyPaint = Paint().apply { color = COLOR_NAVY }
        val tealPaint = Paint().apply { color = COLOR_TEAL }

        canvas.drawRect(0f, 0f, pageW.toFloat(), 175f, navyPaint)
        canvas.drawRect(0f, 175f, pageW.toFloat(), 184f, tealPaint)

        val brandPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 28f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("COORDOVA", MARGIN, 76f, brandPaint)

        val tagPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_TEAL
            textSize = 13f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        }
        canvas.drawText("Precision in Every Coordinate.", MARGIN, 102f, tagPaint)

        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(220, 230, 240)
            textSize = 11f
        }
        canvas.drawText(report.reportType.title, MARGIN, 144f, subPaint)

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 21f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        var y = 232f
        wrapText(report.reportTitle, titlePaint, pageW - MARGIN * 2).forEach { line ->
            canvas.drawText(line, MARGIN, y, titlePaint)
            y += 26f
        }

        y += 16f
        val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 10f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val valPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_CHARCOAL
            textSize = 10f
        }

        val coverFields = listOf(
            "Project Title" to report.metadata.projectTitle.ifEmpty { "Not specified" },
            "Survey Location" to report.metadata.surveyLocation.ifEmpty { "Not specified" },
            "State & Country" to report.metadata.stateAndCountry.ifEmpty { "Not specified" },
            "Prepared By" to report.metadata.surveyorOrStudentName.ifEmpty { "Not specified" },
            "Institution / Company" to report.metadata.institutionOrCompany.ifEmpty { "Not specified" },
            "Client / Organization" to report.metadata.clientOrOrganization.ifEmpty { "Not specified" },
            "Survey Date" to report.metadata.surveyDate.ifEmpty { "Not specified" },
            "Report Generation Date" to report.metadata.reportPreparationDate,
            "CRS" to report.metadata.coordinateReferenceSystem.ifEmpty { "Not specified" },
            "Units" to report.metadata.units
        )
        coverFields.forEach { (k, v) ->
            canvas.drawText(k, MARGIN, y, labelPaint)
            canvas.drawText(v, MARGIN + 165f, y, valPaint)
            y += 20f
        }

        y += 16f
        canvas.drawText("Source Computation Traceability", MARGIN, y, labelPaint)
        y += 16f
        val monoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_CHARCOAL
            textSize = 8.8f
            typeface = Typeface.MONOSPACE
        }
        report.sourceTraceability.take(6).forEach { src ->
            val line = truncateToWidth("• [${src.computationType}] ${src.title} (ID: ${src.computationId})", monoPaint, pageW - MARGIN * 2)
            canvas.drawText(line, MARGIN, y, monoPaint)
            y += 14f
        }
        val extraCount = report.sourceTraceability.size - 6
        if (extraCount > 0 && y + 14f <= pageH - 42f) {
            val extraPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_MUTED
                textSize = 8.6f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.ITALIC)
            }
            canvas.drawText("+ $extraCount additional source computation(s) documented in Sections B–H", MARGIN, y, extraPaint)
        }
    }

    private fun drawContentPage(
        canvas: Canvas,
        report: GeneratedSurveyReport,
        items: List<ContentBlock>,
        pageW: Int,
        pageH: Int
    ) {
        // Header rule
        val hdrLeft = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 9f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val hdrRight = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 8.5f
            textAlign = Paint.Align.RIGHT
        }
        val linePaint = Paint().apply {
            color = COLOR_BORDER
            strokeWidth = 0.8f
        }
        canvas.drawText("COORDOVA · Precision in Every Coordinate.", MARGIN, 32f, hdrLeft)
        canvas.drawText(report.reportTitle, pageW - MARGIN, 32f, hdrRight)
        canvas.drawLine(MARGIN, 40f, pageW - MARGIN, 40f, linePaint)

        var y = 66f
        items.forEach { block ->
            when (block) {
                is ContentBlock.SectionHeading -> {
                    val hPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = COLOR_NAVY
                        textSize = 13f
                        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                    }
                    val accentPaint = Paint().apply {
                        color = COLOR_TEAL
                        strokeWidth = 1.5f
                    }
                    canvas.drawText("${block.code}. ${block.title}", MARGIN, y, hPaint)
                    canvas.drawLine(MARGIN, y + 6f, pageW - MARGIN, y + 6f, accentPaint)
                    y += 28f
                }

                is ContentBlock.Paragraph -> {
                    if (block.title != null) {
                        val tPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                            color = if (block.isWarning) COLOR_ROSE else COLOR_NAVY
                            textSize = 10.5f
                            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                        }
                        canvas.drawText(block.title, MARGIN, y, tPaint)
                        y += 14f
                    }
                    val pPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = if (block.isWarning) COLOR_ROSE else COLOR_CHARCOAL
                        textSize = 9.5f
                    }
                    block.text.split("\n").forEach { rawLine ->
                        wrapText(rawLine, pPaint, pageW - MARGIN * 2).forEach { wrapped ->
                            canvas.drawText(wrapped, MARGIN, y, pPaint)
                            y += 13f
                        }
                    }
                    y += 6f
                }

                is ContentBlock.TableSlice -> {
                    y = drawTableSlice(canvas, block, pageW, y)
                }

                is ContentBlock.Diagram -> {
                    y = drawDiagramBlock(canvas, block.data, pageW, y)
                }
            }
        }
    }

    private fun drawTableSlice(
        canvas: Canvas,
        slice: ContentBlock.TableSlice,
        pageW: Int,
        startY: Float
    ): Float {
        var y = startY
        val capPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 10f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val titleText = if (slice.continuation) "${slice.caption} (continued)" else slice.caption
        canvas.drawText(titleText, MARGIN, y, capPaint)
        y += 8f

        val totalW = pageW - MARGIN * 2
        val colCount = max(1, slice.columns.size)
        val colW = totalW / colCount
        val rowH = if (slice.compactLandscape) 18f else 19f

        val headerBg = Paint().apply { color = COLOR_NAVY }
        val altBg = Paint().apply { color = COLOR_LIGHT_GREY }
        val borderPaint = Paint().apply {
            color = COLOR_BORDER
            style = Paint.Style.STROKE
            strokeWidth = 0.6f
        }
        val headerText = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = if (slice.compactLandscape) 7.5f else 8.2f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val cellText = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_CHARCOAL
            textSize = if (slice.compactLandscape) 7.4f else 8.0f
            typeface = Typeface.MONOSPACE
        }

        // Draw Table Header
        canvas.drawRect(MARGIN, y, pageW - MARGIN, y + rowH, headerBg)
        slice.columns.forEachIndexed { cIdx, col ->
            val x = MARGIN + cIdx * colW + 4f
            canvas.drawText(truncateToWidth(col, headerText, colW - 8f), x, y + rowH - 5.5f, headerText)
        }
        y += rowH

        // Draw Rows
        slice.rows.forEachIndexed { rIdx, row ->
            if (rIdx % 2 == 1) {
                canvas.drawRect(MARGIN, y, pageW - MARGIN, y + rowH, altBg)
            }
            canvas.drawRect(MARGIN, y, pageW - MARGIN, y + rowH, borderPaint)
            row.forEachIndexed { cIdx, cell ->
                val x = MARGIN + cIdx * colW + 4f
                canvas.drawText(truncateToWidth(cell, cellText, colW - 8f), x, y + rowH - 5.5f, cellText)
            }
            y += rowH
        }

        return y + 14f
    }

    private fun drawDiagramBlock(
        canvas: Canvas,
        diag: ReportDiagramData,
        pageW: Int,
        startY: Float
    ): Float {
        var y = startY
        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 10.5f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_CHARCOAL
            textSize = 8.8f
        }
        canvas.drawText(diag.title, MARGIN, y, titlePaint)
        y += 12f
        canvas.drawText(diag.subtitle, MARGIN, y, subPaint)
        y += 8f

        val boxW = pageW - MARGIN * 2
        val isHorizontalCurve = diag.horizontalCurveResult != null
        val isLevelling = diag.levellingResult != null
        val isSettingOut = diag.settingOutDiagram != null
        val boxH = when {
            isHorizontalCurve -> 232f
            isSettingOut -> 228f
            isLevelling -> 222f
            else -> 215f
        }
        val bgPaint = Paint().apply { color = COLOR_LIGHT_GREY }
        val borderPaint = Paint().apply {
            color = COLOR_BORDER
            style = Paint.Style.STROKE
            strokeWidth = 0.8f
        }
        canvas.drawRect(MARGIN, y, MARGIN + boxW, y + boxH, bgPaint)
        canvas.drawRect(MARGIN, y, MARGIN + boxW, y + boxH, borderPaint)

        val allPts = diag.unadjustedPoints + diag.adjustedPoints + listOfNotNull(diag.targetControlPoint)
        if (diag.horizontalCurveResult != null) {
            drawHorizontalCurveDiagram(canvas, diag.horizontalCurveResult, MARGIN, y, boxW, boxH)
        } else if (diag.levellingResult != null) {
            drawLevellingProfileDiagram(canvas, diag.levellingResult, MARGIN, y, boxW, boxH)
        } else if (diag.settingOutDiagram != null) {
            drawSettingOutDiagram(canvas, diag.settingOutDiagram, MARGIN, y, boxW, boxH)
        } else if (allPts.size >= 2) {
            val minE = allPts.minOf { it.easting }
            val maxE = allPts.maxOf { it.easting }
            val minN = allPts.minOf { it.northing }
            val maxN = allPts.maxOf { it.northing }
            val spanE = max(maxE - minE, 1e-3)
            val spanN = max(maxN - minN, 1e-3)
            val pad = 34f
            val scale = min((boxW - pad * 2) / spanE, (boxH - pad * 2) / spanN).toFloat()
            val centerE = (minE + maxE) / 2.0
            val centerN = (minN + maxN) / 2.0

            fun toX(e: Double) = MARGIN + boxW / 2f + ((e - centerE) * scale).toFloat()
            fun toY(n: Double) = y + boxH / 2f - ((n - centerN) * scale).toFloat()

            // Unadjusted path (dashed)
            if (diag.unadjustedPoints.size >= 2) {
                val rawPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = if (diag.hasAdjustmentOverlay) COLOR_MUTED else COLOR_NAVY
                    style = Paint.Style.STROKE
                    strokeWidth = if (diag.hasAdjustmentOverlay) 1.5f else 2.2f
                    if (diag.hasAdjustmentOverlay) {
                        pathEffect = DashPathEffect(floatArrayOf(6f, 4f), 0f)
                    }
                }
                val path = Path()
                diag.unadjustedPoints.forEachIndexed { idx, p ->
                    if (idx == 0) path.moveTo(toX(p.easting), toY(p.northing))
                    else path.lineTo(toX(p.easting), toY(p.northing))
                }
                canvas.drawPath(path, rawPaint)
            }

            // Adjusted overlay path
            if (diag.hasAdjustmentOverlay && diag.adjustedPoints.size >= 2) {
                val adjPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = COLOR_NAVY
                    style = Paint.Style.STROKE
                    strokeWidth = 2.4f
                }
                val path = Path()
                diag.adjustedPoints.forEachIndexed { idx, p ->
                    if (idx == 0) path.moveTo(toX(p.easting), toY(p.northing))
                    else path.lineTo(toX(p.easting), toY(p.northing))
                }
                canvas.drawPath(path, adjPaint)
            }

            // Station markers & labels
            val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_NAVY
                textSize = 8.5f
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            }
            val primaryPts = if (diag.hasAdjustmentOverlay && diag.adjustedPoints.size >= 2) diag.adjustedPoints else diag.unadjustedPoints
            primaryPts.forEachIndexed { idx, pt ->
                val px = toX(pt.easting)
                val py = toY(pt.northing)
                val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = when {
                        pt.isStart && idx == 0 -> COLOR_NAVY
                        pt.isEnd -> COLOR_TEAL
                        else -> Color.WHITE
                    }
                }
                val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = COLOR_NAVY
                    style = Paint.Style.STROKE
                    strokeWidth = 1.6f
                }
                canvas.drawCircle(px, py, 4f, fill)
                canvas.drawCircle(px, py, 4f, stroke)
                val lbl = when {
                    pt.isStart && idx == 0 -> "${pt.station} (Start)"
                    pt.isEnd -> "${pt.station} (End)"
                    else -> pt.station
                }
                canvas.drawText(lbl, px + 6f, py - 5f, labelPaint)
            }

            // North arrow
            val naX = MARGIN + boxW - 24f
            val naY = y + 26f
            val naPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_NAVY
                strokeWidth = 1.5f
                textSize = 8f
                textAlign = Paint.Align.CENTER
                typeface = Typeface.DEFAULT_BOLD
            }
            canvas.drawLine(naX, naY + 10f, naX, naY - 10f, naPaint)
            canvas.drawText("N", naX, naY + 20f, naPaint)

            // Schematic scale bar
            val rawM = 75.0 / scale
            val barM = if (rawM >= 1.0) max(1, rawM.roundToInt()).toDouble() else ((rawM * 100).roundToInt() / 100.0)
            val barPx = (barM * scale).toFloat().coerceIn(20f, 120f)
            val sbX = MARGIN + 16f
            val sbY = y + boxH - 16f
            val sbPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_NAVY
                strokeWidth = 1.6f
                textSize = 8f
                typeface = Typeface.MONOSPACE
            }
            canvas.drawLine(sbX, sbY, sbX + barPx, sbY, sbPaint)
            canvas.drawLine(sbX, sbY - 4f, sbX, sbY + 4f, sbPaint)
            canvas.drawLine(sbX + barPx, sbY - 4f, sbX + barPx, sbY + 4f, sbPaint)
            canvas.drawText("${SurveyMath.formatFixedClean(barM, 2)} m (schematic)", sbX, sbY - 7f, sbPaint)
        }

        y += boxH + 12f
        val discPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 8f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.ITALIC)
        }
        canvas.drawText(truncateToWidth(diag.disclaimer, discPaint, boxW), MARGIN, y, discPaint)
        return y + 14f
    }

    private fun drawLevellingProfileDiagram(
        canvas: Canvas,
        result: LevellingResult,
        left: Float,
        top: Float,
        boxW: Float,
        boxH: Float
    ) {
        val unitSym = result.unit.symbol
        val plottedPoints = result.points.filter {
            it.cumulativeDistance != null && it.cumulativeDistance.isFinite()
        }

        if (plottedPoints.size < 2) {
            val dashPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.rgb(148, 163, 184)
                style = Paint.Style.STROKE
                strokeWidth = 1.0f
                pathEffect = DashPathEffect(floatArrayOf(6f, 4f), 0f)
            }
            canvas.drawRect(left + 20f, top + 24f, left + boxW - 20f, top + boxH - 24f, dashPaint)

            val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_NAVY
                textSize = 11f
                textAlign = Paint.Align.CENTER
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_MUTED
                textSize = 8.8f
                textAlign = Paint.Align.CENTER
            }
            canvas.drawText(
                "Longitudinal Levelling Profile Unavailable",
                left + boxW / 2f,
                top + boxH / 2f - 8f,
                titlePaint
            )
            canvas.drawText(
                "Fewer than 2 ground points have valid cumulative chainages. Missing chainages are never fabricated.",
                left + boxW / 2f,
                top + boxH / 2f + 10f,
                subPaint
            )
            return
        }

        val adjByIndex = result.adjustment?.points?.associate { it.pointIndex to it.adjustedRl }.orEmpty()

        val padLeft = 56f
        val padRight = 24f
        val padTop = 24f
        val padBottom = 42f
        val plotW = boxW - padLeft - padRight
        val plotH = boxH - padTop - padBottom
        val plotLeft = left + padLeft
        val plotBottom = top + padTop + plotH

        val minX = plottedPoints.minOf { it.cumulativeDistance!! }
        val maxX = plottedPoints.maxOf { it.cumulativeDistance!! }
        val xSpan = max(maxX - minX, 1e-6)

        val allRls = mutableListOf<Double>()
        plottedPoints.forEach { p ->
            allRls += p.reducedLevel
            adjByIndex[p.pointIndex]?.let { allRls += it }
        }
        val rawMinY = allRls.minOrNull() ?: result.startingRl
        val rawMaxY = allRls.maxOrNull() ?: result.startingRl
        val yRange = max(rawMaxY - rawMinY, 0.5)
        val minY = rawMinY - yRange * 0.14
        val maxY = rawMaxY + yRange * 0.14
        val ySpan = max(maxY - minY, 1e-6)

        fun toX(dist: Double) = plotLeft + ((dist - minX) / xSpan).toFloat() * plotW
        fun toY(rl: Double) = plotBottom - ((rl - minY) / ySpan).toFloat() * plotH

        val gridPaint = Paint().apply {
            color = Color.rgb(226, 232, 240)
            strokeWidth = 0.7f
        }
        val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 7.6f
            typeface = Typeface.MONOSPACE
            textAlign = Paint.Align.RIGHT
        }
        for (i in 0..4) {
            val v = minY + (i / 4.0) * ySpan
            val gy = toY(v)
            canvas.drawLine(plotLeft, gy, plotLeft + plotW, gy, gridPaint)
            canvas.drawText(SurveyMath.formatFixedClean(v, 2), plotLeft - 5f, gy + 2.5f, tickPaint)
        }

        val axisPaint = Paint().apply {
            color = Color.rgb(148, 163, 184)
            strokeWidth = 1.2f
        }
        canvas.drawLine(plotLeft, top + padTop, plotLeft, plotBottom, axisPaint)
        canvas.drawLine(plotLeft, plotBottom, plotLeft + plotW, plotBottom, axisPaint)

        val unadjPath = Path()
        plottedPoints.forEachIndexed { idx, p ->
            val sx = toX(p.cumulativeDistance!!)
            val sy = toY(p.reducedLevel)
            if (idx == 0) unadjPath.moveTo(sx, sy) else unadjPath.lineTo(sx, sy)
        }
        canvas.drawPath(unadjPath, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            style = Paint.Style.STROKE
            strokeWidth = 2.2f
        })

        if (result.adjustment != null) {
            val adjPath = Path()
            plottedPoints.forEachIndexed { idx, p ->
                val sx = toX(p.cumulativeDistance!!)
                val rlAdj = adjByIndex[p.pointIndex] ?: p.reducedLevel
                val sy = toY(rlAdj)
                if (idx == 0) adjPath.moveTo(sx, sy) else adjPath.lineTo(sx, sy)
            }
            canvas.drawPath(adjPath, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_TEAL
                style = Paint.Style.STROKE
                strokeWidth = 1.9f
                pathEffect = DashPathEffect(floatArrayOf(6f, 4f), 0f)
            })
        }

        val dropPaint = Paint().apply {
            color = Color.rgb(203, 213, 225)
            strokeWidth = 0.7f
            pathEffect = DashPathEffect(floatArrayOf(3f, 3f), 0f)
        }
        val ptLabelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 7.4f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val chLabelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 7.0f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.MONOSPACE
        }

        val stride = if (plottedPoints.size > 14) ((plottedPoints.size + 9) / 10) else 1
        plottedPoints.forEachIndexed { idx, pt ->
            val cx = toX(pt.cumulativeDistance!!)
            val cy = toY(pt.reducedLevel)
            canvas.drawLine(cx, cy, cx, plotBottom, dropPaint)

            val fillColor = when {
                pt.isStartingBenchmark || pt.isClosingPoint -> COLOR_NAVY
                pt.isTurningPoint -> COLOR_TEAL
                else -> Color.WHITE
            }
            val strokeColor = if (pt.isTurningPoint) Color.rgb(24, 152, 127) else COLOR_NAVY
            val radius = if (pt.isTurningPoint || pt.isStartingBenchmark || pt.isClosingPoint) 3.4f else 2.6f
            canvas.drawCircle(cx, cy, radius, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fillColor })
            canvas.drawCircle(cx, cy, radius, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = strokeColor
                style = Paint.Style.STROKE
                strokeWidth = 1.2f
            })

            if (idx == 0 || idx == plottedPoints.lastIndex || idx % stride == 0) {
                canvas.drawText(pt.pointId, cx, cy - 6f, ptLabelPaint)
                canvas.drawText(SurveyMath.formatFixedClean(pt.cumulativeDistance, 1), cx, plotBottom + 11f, chLabelPaint)
            }
        }

        val axisLblPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(71, 85, 105)
            textSize = 7.8f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("RL ($unitSym)", left + 8f, top + 14f, axisLblPaint)
        canvas.drawText(
            "Chainage ($unitSym: ${SurveyMath.formatFixedClean(minX, 2)} to ${SurveyMath.formatFixedClean(maxX, 2)})",
            plotLeft + plotW / 2f,
            top + boxH - 16f,
            Paint(axisLblPaint).apply { textAlign = Paint.Align.CENTER }
        )

        val legendPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 7.2f
            textAlign = Paint.Align.CENTER
        }
        canvas.drawText(
            if (result.adjustment != null) {
                "Solid Navy = Unadjusted RL · Dashed Teal = Adjusted RL · Teal Dots = Turning Points"
            } else {
                "Solid Navy = Unadjusted RL · Navy Dots = Start/Close · Teal Dots = Turning Points"
            },
            left + boxW / 2f,
            top + boxH - 5f,
            legendPaint
        )
    }

    private fun drawHorizontalCurveDiagram(
        canvas: Canvas,
        curve: HorizontalCurveResult,
        left: Float,
        top: Float,
        boxW: Float,
        boxH: Float
    ) {
        val gridPaint = Paint().apply {
            color = Color.rgb(226, 232, 240)
            strokeWidth = 0.5f
        }
        var gx = left + 28f
        while (gx < left + boxW) {
            canvas.drawLine(gx, top, gx, top + boxH, gridPaint)
            gx += 28f
        }
        var gy = top + 28f
        while (gy < top + boxH) {
            canvas.drawLine(left, gy, left + boxW, gy, gridPaint)
            gy += 28f
        }

        val r = curve.radius
        val deltaDeg = curve.intersectionAngleDegrees
        val halfRad = curve.halfAngleRadians
        val sinHalf = sin(halfRad)
        val cosHalf = cos(halfRad)

        data class CurvePt(val x: Double, val y: Double)

        val centerWorld = CurvePt(0.0, 0.0)
        val pcWorld = CurvePt(-r * sinHalf, r * cosHalf)
        val ptWorld = CurvePt(r * sinHalf, r * cosHalf)
        val arcMidWorld = CurvePt(0.0, r)
        val chordMidWorld = CurvePt(0.0, r * cosHalf)

        val showTrueCenter = deltaDeg in 20.0..145.0
        val isPiClamped = curve.externalDistance > 1.75 * r
        val piPlotY = if (isPiClamped) r + 1.75 * r else r / cosHalf
        val piWorld = CurvePt(0.0, piPlotY)

        val tanLeftLen = hypot(piWorld.x - pcWorld.x, piWorld.y - pcWorld.y).coerceAtLeast(1e-9)
        val tanUnitLeft = CurvePt((piWorld.x - pcWorld.x) / tanLeftLen, (piWorld.y - pcWorld.y) / tanLeftLen)
        val tanRightLen = hypot(ptWorld.x - piWorld.x, ptWorld.y - piWorld.y).coerceAtLeast(1e-9)
        val tanUnitRight = CurvePt((ptWorld.x - piWorld.x) / tanRightLen, (ptWorld.y - piWorld.y) / tanRightLen)

        val halfChord = r * sinHalf
        val stubScale = max(halfChord * 0.28, r * 0.08)
        val backTanStartWorld = CurvePt(pcWorld.x - tanUnitLeft.x * stubScale, pcWorld.y - tanUnitLeft.y * stubScale)
        val fwdTanEndWorld = CurvePt(ptWorld.x + tanUnitRight.x * stubScale, ptWorld.y + tanUnitRight.y * stubScale)
        val piProlongWorld = CurvePt(piWorld.x + tanUnitLeft.x * stubScale * 0.95, piWorld.y + tanUnitLeft.y * stubScale * 0.95)

        val bounds = mutableListOf(
            pcWorld, ptWorld, arcMidWorld, piWorld, backTanStartWorld, fwdTanEndWorld, piProlongWorld
        )
        if (showTrueCenter) {
            bounds += centerWorld
        } else if (deltaDeg < 20.0) {
            val stubDrop = max(halfChord * 0.65, max(curve.externalDistance * 1.4, 1e-6))
            bounds += CurvePt(0.0, chordMidWorld.y - stubDrop)
        }

        val minX = bounds.minOf { it.x }
        val maxX = bounds.maxOf { it.x }
        val minY = bounds.minOf { it.y }
        val maxY = bounds.maxOf { it.y }

        val spanX = max(maxX - minX, 1e-6)
        val spanY = max(maxY - minY, 1e-6)
        val padX = 48f
        val padTop = 26f
        val padBottom = 30f
        val scale = min((boxW - padX * 2f) / spanX, (boxH - padTop - padBottom) / spanY)
        val midX = (minX + maxX) * 0.5
        val midY = (minY + maxY) * 0.5
        val plotCenterY = top + padTop + (boxH - padTop - padBottom) * 0.5f

        fun toX(p: CurvePt) = (left + boxW * 0.5f + (p.x - midX) * scale).toFloat()
        fun toY(p: CurvePt) = (plotCenterY - (p.y - midY) * scale).toFloat()

        val pcX = toX(pcWorld); val pcY = toY(pcWorld)
        val ptX = toX(ptWorld); val ptY = toY(ptWorld)
        val arcMidX = toX(arcMidWorld); val arcMidY = toY(arcMidWorld)
        val chordMidX = toX(chordMidWorld); val chordMidY = toY(chordMidWorld)
        val piX = toX(piWorld); val piY = toY(piWorld)
        val backStartX = toX(backTanStartWorld); val backStartY = toY(backTanStartWorld)
        val fwdEndX = toX(fwdTanEndWorld); val fwdEndY = toY(fwdTanEndWorld)
        val piProlongX = toX(piProlongWorld); val piProlongY = toY(piProlongWorld)
        val centerX = toX(centerWorld); val centerY = toY(centerWorld)

        val radialFactor = if (showTrueCenter) 1.0 else min(0.85, max(halfChord * 0.55, curve.externalDistance * 1.2) / r)
        val radialLeftPt = if (showTrueCenter) centerWorld else CurvePt(pcWorld.x * (1.0 - radialFactor), pcWorld.y * (1.0 - radialFactor))
        val radialRightPt = if (showTrueCenter) centerWorld else CurvePt(ptWorld.x * (1.0 - radialFactor), ptWorld.y * (1.0 - radialFactor))
        val radLeftX = toX(radialLeftPt); val radLeftY = toY(radialLeftPt)
        val radRightX = toX(radialRightPt); val radRightY = toY(radialRightPt)

        val radialPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(100, 116, 139)
            style = Paint.Style.STROKE
            strokeWidth = 1.2f
            pathEffect = DashPathEffect(floatArrayOf(5f, 4f), 0f)
        }
        canvas.drawLine(radLeftX, radLeftY, pcX, pcY, radialPaint)
        canvas.drawLine(radRightX, radRightY, ptX, ptY, radialPaint)

        val bisectorPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(203, 213, 225)
            style = Paint.Style.STROKE
            strokeWidth = 1.0f
            pathEffect = DashPathEffect(floatArrayOf(4f, 4f), 0f)
        }
        canvas.drawLine(if (showTrueCenter) centerX else chordMidX, if (showTrueCenter) centerY else chordMidY, piX, piY, bisectorPaint)

        val prolongPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(148, 163, 184)
            style = Paint.Style.STROKE
            strokeWidth = 1.1f
            pathEffect = DashPathEffect(floatArrayOf(5f, 4f), 0f)
        }
        canvas.drawLine(piX, piY, piProlongX, piProlongY, prolongPaint)

        val tealArcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(24, 152, 127)
            style = Paint.Style.STROKE
            strokeWidth = 1.4f
        }
        val centerArcPx = min(36f, max(18f, hypot((pcX - centerX).toDouble(), (pcY - centerY).toDouble()).toFloat() * 0.24f))
        if (showTrueCenter) {
            val cPath = Path()
            for (i in 0..24) {
                val th = -halfRad + (2.0 * halfRad * i) / 24
                val ax = centerX + centerArcPx * sin(th).toFloat()
                val ay = centerY - centerArcPx * cos(th).toFloat()
                if (i == 0) cPath.moveTo(ax, ay) else cPath.lineTo(ax, ay)
            }
            canvas.drawPath(cPath, tealArcPaint)
        }

        val ang1 = atan2((piProlongY - piY).toDouble(), (piProlongX - piX).toDouble())
        var ang2 = atan2((ptY - piY).toDouble(), (ptX - piX).toDouble())
        while (ang2 - ang1 < -PI) ang2 += 2.0 * PI
        while (ang2 - ang1 > PI) ang2 -= 2.0 * PI
        val piArcRadius = 22f
        val piArcPath = Path()
        for (i in 0..20) {
            val a = ang1 + ((ang2 - ang1) * i) / 20.0
            val px = piX + piArcRadius * cos(a).toFloat()
            val py = piY + piArcRadius * sin(a).toFloat()
            if (i == 0) piArcPath.moveTo(px, py) else piArcPath.lineTo(px, py)
        }
        canvas.drawPath(piArcPath, Paint(tealArcPaint).apply { color = COLOR_TEAL; strokeWidth = 1.6f })

        val tangentPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            strokeWidth = 2.0f
        }
        canvas.drawLine(backStartX, backStartY, piX, piY, tangentPaint)
        canvas.drawLine(piX, piY, fwdEndX, fwdEndY, tangentPaint)

        val chordPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(51, 65, 85)
            style = Paint.Style.STROKE
            strokeWidth = 1.4f
            pathEffect = DashPathEffect(floatArrayOf(6f, 4f), 0f)
        }
        canvas.drawLine(pcX, pcY, ptX, ptY, chordPaint)

        if (arcMidY < chordMidY - 4f) {
            canvas.drawLine(chordMidX, chordMidY, arcMidX, arcMidY, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.rgb(2, 132, 199)
                strokeWidth = 1.9f
            })
        }
        if (piY < arcMidY - 4f) {
            canvas.drawLine(arcMidX, arcMidY, piX, piY, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.rgb(217, 119, 6)
                strokeWidth = 1.9f
            })
        }

        val curvePath = Path()
        val arcSamples = 48
        for (i in 0..arcSamples) {
            val th = -halfRad + (2.0 * halfRad * i) / arcSamples
            val pt = CurvePt(r * sin(th), r * cos(th))
            val sx = toX(pt)
            val sy = toY(pt)
            if (i == 0) curvePath.moveTo(sx, sy) else curvePath.lineTo(sx, sy)
        }
        canvas.drawPath(curvePath, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_TEAL
            style = Paint.Style.STROKE
            strokeWidth = 3.2f
            strokeCap = Paint.Cap.ROUND
        })

        // Station markers
        if (showTrueCenter) {
            canvas.drawCircle(centerX, centerY, 3.2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(71, 85, 105) })
        }
        val pcFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = COLOR_TEAL }
        val pcStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; style = Paint.Style.STROKE; strokeWidth = 1.3f }
        canvas.drawCircle(pcX, pcY, 4.2f, pcFill); canvas.drawCircle(pcX, pcY, 4.2f, pcStroke)
        canvas.drawCircle(ptX, ptY, 4.2f, pcFill); canvas.drawCircle(ptX, ptY, 4.2f, pcStroke)

        val piTri = Path().apply {
            moveTo(piX, piY - 5.5f)
            lineTo(piX - 4.8f, piY + 4f)
            lineTo(piX + 4.8f, piY + 4f)
            close()
        }
        canvas.drawPath(piTri, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = COLOR_NAVY })

        // Labels
        val navyLbl = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 8.4f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val tealLbl = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(24, 152, 127)
            textSize = 8.0f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val slateLbl = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(51, 65, 85)
            textSize = 7.8f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }

        canvas.drawText("PC", pcX - 18f, pcY + 3f, navyLbl)
        canvas.drawText("PT", ptX + 7f, ptY + 3f, navyLbl)
        canvas.drawText(if (isPiClamped) "PI (clamped)" else "PI", piX - 24f, piY - 8f, navyLbl)

        val midDeflect = (ang1 + ang2) * 0.5
        canvas.drawText(
            "Δ",
            piX + (piArcRadius + 10f) * cos(midDeflect).toFloat(),
            piY + (piArcRadius + 9f) * sin(midDeflect).toFloat(),
            navyLbl
        )

        if (showTrueCenter) {
            canvas.drawText("O (Center)", centerX - 18f, centerY + 12f, slateLbl)
            canvas.drawText(
                "Δ=${SurveyMath.formatFixedClean(deltaDeg, 2)}°",
                centerX - 24f,
                centerY - centerArcPx - 5f,
                tealLbl
            )
        }

        canvas.drawText(
            "T=${SurveyMath.formatFixedClean(curve.tangentLength, 4)}m",
            (pcX + piX) * 0.5f - 62f,
            (pcY + piY) * 0.5f - 5f,
            Paint(slateLbl).apply { color = COLOR_NAVY }
        )
        canvas.drawText(
            "R=${SurveyMath.formatFixedClean(curve.radius, 4)}m",
            (pcX + radLeftX) * 0.5f - 58f,
            (pcY + radLeftY) * 0.5f + 5f,
            slateLbl
        )
        canvas.drawText(
            "LC=${SurveyMath.formatFixedClean(curve.longChord, 4)}m",
            chordMidX - 30f,
            chordMidY + 12f,
            slateLbl
        )
        canvas.drawText(
            "L=${SurveyMath.formatFixedClean(curve.curveLength, 4)}m",
            arcMidX + 8f,
            arcMidY - 6f,
            tealLbl
        )
        if (piY < arcMidY - 12f) {
            canvas.drawText(
                "E=${SurveyMath.formatFixedClean(curve.externalDistance, 4)}",
                piX + 7f,
                (arcMidY + piY) * 0.5f,
                Paint(slateLbl).apply { color = Color.rgb(180, 83, 9) }
            )
        }
        if (arcMidY < chordMidY - 12f) {
            canvas.drawText(
                "M=${SurveyMath.formatFixedClean(curve.middleOrdinate, 4)}",
                chordMidX + 7f,
                (chordMidY + arcMidY) * 0.5f,
                Paint(slateLbl).apply { color = Color.rgb(3, 105, 161) }
            )
        }

        val legendPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 7.2f
            textAlign = Paint.Align.CENTER
        }
        canvas.drawText(
            "Teal Arc = L · Navy = Tangents T · Dashed = Long Chord LC · Amber = E · Blue = M",
            left + boxW * 0.5f,
            top + boxH - 6f,
            legendPaint
        )
    }

    private fun drawSettingOutDiagram(
        canvas: Canvas,
        diag: SettingOutReportDiagramData,
        left: Float,
        top: Float,
        boxW: Float,
        boxH: Float
    ) {
        val gridPaint = Paint().apply {
            color = Color.rgb(226, 232, 240)
            strokeWidth = 0.5f
        }
        var gx = left + 28f
        while (gx < left + boxW) {
            canvas.drawLine(gx, top, gx, top + boxH, gridPaint)
            gx += 28f
        }
        var gy = top + 28f
        while (gy < top + boxH) {
            canvas.drawLine(left, gy, left + boxW, gy, gridPaint)
            gy += 28f
        }

        val r = diag.result
        val isCoincident = r.isCoincidentZeroDistance || r.horizontalDistance <= 1e-9

        // North arrow (top-right inside plot)
        val naX = left + boxW - 24f
        val naY = top + 26f
        val naCircleStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            style = Paint.Style.STROKE
            strokeWidth = 1.2f
        }
        val naCircleFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
        canvas.drawCircle(naX, naY, 12f, naCircleFill)
        canvas.drawCircle(naX, naY, 12f, naCircleStroke)
        val naArrowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            strokeWidth = 1.6f
        }
        canvas.drawLine(naX, naY + 7f, naX, naY - 7f, naArrowPaint)
        val naTri = Path().apply {
            moveTo(naX, naY - 9f)
            lineTo(naX - 3.5f, naY - 2f)
            lineTo(naX + 3.5f, naY - 2f)
            close()
        }
        canvas.drawPath(naTri, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = COLOR_NAVY })
        val naLblPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_NAVY
            textSize = 7.8f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        canvas.drawText("N", naX, naY + 21f, naLblPaint)

        // Coordinate mapping with optional backsight
        val rawPts = mutableListOf(
            r.station.easting to r.station.northing,
            r.target.easting to r.target.northing
        )
        r.backsightPoint?.let { bs -> rawPts += bs.easting to bs.northing }
        val minE = rawPts.minOf { it.first }
        val maxE = rawPts.maxOf { it.first }
        val minN = rawPts.minOf { it.second }
        val maxN = rawPts.maxOf { it.second }
        val span = max(max(maxE - minE, maxN - minN), 1.0)
        val padX = 48f
        val padY = 38f
        val scale = min((boxW - padX * 2f) / span, (boxH - padY * 2f) / span)
        val centerE = (minE + maxE) * 0.5
        val centerN = (minN + maxN) * 0.5
        val plotCenterY = top + (boxH - 12f) * 0.5f

        fun toPt(e: Double, n: Double): Pair<Float, Float> =
            (left + boxW * 0.5f + ((e - centerE) * scale).toFloat()) to
                (plotCenterY - ((n - centerN) * scale).toFloat())

        val (stnX, stnY) = if (isCoincident && r.backsightPoint == null) {
            (left + boxW * 0.5f) to plotCenterY
        } else {
            toPt(r.station.easting, r.station.northing)
        }
        val (tgtX, tgtY) = if (isCoincident) stnX to stnY else toPt(r.target.easting, r.target.northing)

        // Reference North ray (0° N)
        val northRayEndY = max(top + 18f, stnY - 58f)
        canvas.drawLine(
            stnX,
            stnY,
            stnX,
            northRayEndY,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.rgb(148, 163, 184)
                style = Paint.Style.STROKE
                strokeWidth = 1.1f
                pathEffect = DashPathEffect(floatArrayOf(4f, 4f), 0f)
            }
        )
        canvas.drawText(
            "0° N",
            stnX + 4f,
            northRayEndY + 8f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_MUTED
                textSize = 7.4f
                typeface = Typeface.MONOSPACE
            }
        )

        // Backsight or Known Reference Bearing ray
        val orientPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(24, 152, 127)
            style = Paint.Style.STROKE
            strokeWidth = 1.4f
            pathEffect = DashPathEffect(floatArrayOf(6f, 4f), 0f)
        }
        if (r.backsightPoint != null) {
            val (bsX, bsY) = toPt(r.backsightPoint.easting, r.backsightPoint.northing)
            canvas.drawLine(stnX, stnY, bsX, bsY, orientPaint)
            canvas.drawRect(
                bsX - 3.6f,
                bsY - 3.6f,
                bsX + 3.6f,
                bsY + 3.6f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(24, 152, 127) }
            )
            canvas.drawText(
                r.backsightPoint.pointId,
                bsX + 6f,
                bsY - 5f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.rgb(24, 152, 127)
                    textSize = 8f
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                }
            )
        } else if (r.orientationBearingDegrees != null) {
            val refRad = SurveyMath.degToRad(r.orientationBearingDegrees)
            val rayLen = min(boxW, boxH) * 0.30f
            val rx = stnX + rayLen * sin(refRad).toFloat()
            val ry = stnY - rayLen * cos(refRad).toFloat()
            canvas.drawLine(stnX, stnY, rx, ry, orientPaint)
            canvas.drawText(
                "Ref ${SurveyMath.formatFixedClean(r.orientationBearingDegrees, 2)}°",
                rx + 5f,
                ry,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.rgb(24, 152, 127)
                    textSize = 7.6f
                    typeface = Typeface.MONOSPACE
                }
            )
        }

        fun drawClockwiseArc(radius: Float, startDeg: Double, sweepDeg: Double, paint: Paint): Pair<Float, Float>? {
            if (!sweepDeg.isFinite() || sweepDeg <= 0.01) return null
            val steps = 28
            val path = Path()
            for (i in 0..steps) {
                val deg = startDeg + (sweepDeg * i) / steps
                val rad = SurveyMath.degToRad(deg)
                val ax = stnX + radius * sin(rad).toFloat()
                val ay = stnY - radius * cos(rad).toFloat()
                if (i == 0) path.moveTo(ax, ay) else path.lineTo(ax, ay)
            }
            canvas.drawPath(path, paint)
            val midRad = SurveyMath.degToRad(startDeg + sweepDeg * 0.5)
            return (stnX + (radius + 12f) * sin(midRad).toFloat()) to
                (stnY - (radius + 12f) * cos(midRad).toFloat())
        }

        val vecLen = hypot((tgtX - stnX).toDouble(), (tgtY - stnY).toDouble()).toFloat()

        // Dashed WCB arc from North
        if (!isCoincident && r.targetBearingDegrees != null) {
            drawClockwiseArc(
                radius = min(30f, max(16f, vecLen * 0.28f)),
                startDeg = 0.0,
                sweepDeg = r.targetBearingDegrees,
                paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.rgb(148, 163, 184)
                    style = Paint.Style.STROKE
                    strokeWidth = 1.1f
                    pathEffect = DashPathEffect(floatArrayOf(3f, 3f), 0f)
                }
            )
        }

        // Amber shortest turn arc
        val turn = r.turn
        if (!isCoincident && turn != null && r.orientationBearingDegrees != null && !turn.isAlignedZero) {
            val isShortCcw = turn.shortestTurnDirection == SettingOutTurnDirection.COUNTERCLOCKWISE
            val startBearing = if (isShortCcw) turn.targetBearingDegrees else r.orientationBearingDegrees
            val midPos = drawClockwiseArc(
                radius = min(46f, max(24f, vecLen * 0.42f)),
                startDeg = startBearing,
                sweepDeg = turn.shortestTurnDegrees,
                paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.rgb(217, 119, 6)
                    style = Paint.Style.STROKE
                    strokeWidth = 1.8f
                }
            )
            if (midPos != null) {
                val prefix = when (turn.shortestTurnDirection) {
                    SettingOutTurnDirection.CLOCKWISE -> "R "
                    SettingOutTurnDirection.COUNTERCLOCKWISE -> "L "
                    else -> ""
                }
                canvas.drawText(
                    "$prefix${SurveyMath.formatFixedClean(turn.shortestTurnDegrees, 2)}°",
                    midPos.first,
                    midPos.second,
                    Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = Color.rgb(180, 83, 9)
                        textSize = 7.6f
                        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                        textAlign = Paint.Align.CENTER
                    }
                )
            }
        }

        // Main stakeout vector + arrowhead or coincident ring
        if (!isCoincident) {
            canvas.drawLine(
                stnX,
                stnY,
                tgtX,
                tgtY,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = COLOR_NAVY
                    strokeWidth = 2.4f
                    strokeCap = Paint.Cap.ROUND
                }
            )
            val dx = tgtX - stnX
            val dy = tgtY - stnY
            val len = hypot(dx.toDouble(), dy.toDouble()).toFloat().coerceAtLeast(1f)
            val ux = dx / len
            val uy = dy / len
            val tipX = tgtX - ux * 5f
            val tipY = tgtY - uy * 5f
            val arrowPath = Path().apply {
                moveTo(tipX, tipY)
                lineTo(tipX - ux * 9f - uy * 4f, tipY - uy * 9f + ux * 4f)
                lineTo(tipX - ux * 9f + uy * 4f, tipY - uy * 9f - ux * 4f)
                close()
            }
            canvas.drawPath(arrowPath, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = COLOR_NAVY })

            val midVX = (stnX + tgtX) * 0.5f
            val midVY = (stnY + tgtY) * 0.5f
            val distLbl = "${SurveyMath.formatFixedClean(r.horizontalDistance, 4)} m"
            val distPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_NAVY
                textSize = 7.8f
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            val pillHalfW = (distPaint.measureText(distLbl) * 0.5f + 6f).coerceAtLeast(32f)
            canvas.drawRoundRect(
                midVX - pillHalfW,
                midVY - 18f,
                midVX + pillHalfW,
                midVY - 5f,
                4f,
                4f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
            )
            canvas.drawRoundRect(
                midVX - pillHalfW,
                midVY - 18f,
                midVX + pillHalfW,
                midVY - 5f,
                4f,
                4f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.rgb(203, 213, 225)
                    style = Paint.Style.STROKE
                    strokeWidth = 0.7f
                }
            )
            canvas.drawText(distLbl, midVX, midVY - 9f, distPaint)

            // Target circle + label
            canvas.drawCircle(tgtX, tgtY, 4.5f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = COLOR_TEAL })
            canvas.drawCircle(
                tgtX,
                tgtY,
                4.5f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.WHITE
                    style = Paint.Style.STROKE
                    strokeWidth = 1.4f
                }
            )
            canvas.drawText(
                r.target.pointId,
                tgtX + if (tgtX >= stnX) 7f else -7f,
                tgtY + if (tgtY >= stnY) 11f else -6f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = COLOR_NAVY
                    textSize = 8.4f
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                    textAlign = if (tgtX >= stnX) Paint.Align.LEFT else Paint.Align.RIGHT
                }
            )
        } else {
            canvas.drawCircle(
                stnX,
                stnY,
                12f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.rgb(217, 119, 6)
                    style = Paint.Style.STROKE
                    strokeWidth = 1.6f
                    pathEffect = DashPathEffect(floatArrayOf(4f, 3f), 0f)
                }
            )
            canvas.drawText(
                "Coincident (${r.station.pointId} = ${r.target.pointId} · D = 0 m)",
                stnX,
                stnY + 24f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.rgb(180, 83, 9)
                    textSize = 8.2f
                    typeface = Typeface.DEFAULT_BOLD
                    textAlign = Paint.Align.CENTER
                }
            )
        }

        // Occupied station marker + label
        canvas.drawCircle(stnX, stnY, 4.5f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = COLOR_NAVY })
        canvas.drawCircle(
            stnX,
            stnY,
            4.5f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                style = Paint.Style.STROKE
                strokeWidth = 1.4f
            }
        )
        canvas.drawText(
            r.station.pointId,
            stnX + if (tgtX >= stnX) -7f else 7f,
            stnY + 12f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_NAVY
                textSize = 8.4f
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textAlign = if (tgtX >= stnX) Paint.Align.RIGHT else Paint.Align.LEFT
            }
        )

        val footerLbl = "Station: ${r.station.pointId} | Target: ${r.target.pointId}" +
            (if (r.turn != null) " | Amber Arc = Shortest Turn" else "") +
            " | Schematic diagram — not to scale"
        canvas.drawText(
            truncateToWidth(footerLbl, Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 7.2f }, boxW - 12f),
            left + boxW * 0.5f,
            top + boxH - 6f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = COLOR_MUTED
                textSize = 7.2f
                textAlign = Paint.Align.CENTER
            }
        )
    }

    private fun drawFooter(
        canvas: Canvas,
        report: GeneratedSurveyReport,
        page: Int,
        totalPages: Int,
        pageW: Int,
        pageH: Int
    ) {
        val linePaint = Paint().apply {
            color = COLOR_BORDER
            strokeWidth = 0.8f
        }
        val footerY = pageH - 22f
        canvas.drawLine(MARGIN, footerY - 12f, pageW - MARGIN, footerY - 12f, linePaint)

        val leftPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 8.2f
        }
        val rightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_MUTED
            textSize = 8.2f
            typeface = Typeface.MONOSPACE
            textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("Generated ${report.metadata.reportPreparationDate} · Offline Survey Report", MARGIN, footerY, leftPaint)
        canvas.drawText("Page $page of $totalPages", pageW - MARGIN, footerY, rightPaint)
    }

    private fun wrapText(text: String, paint: Paint, maxWidth: Float): List<String> {
        val words = text.split(" ")
        val lines = mutableListOf<String>()
        var current = ""

        fun splitLongToken(token: String): List<String> {
            if (paint.measureText(token) <= maxWidth) return listOf(token)
            val chunks = mutableListOf<String>()
            var chunk = ""
            for (ch in token) {
                val candidate = chunk + ch
                if (paint.measureText(candidate) <= maxWidth || chunk.isEmpty()) {
                    chunk = candidate
                } else {
                    chunks.add(chunk)
                    chunk = ch.toString()
                }
            }
            if (chunk.isNotEmpty()) chunks.add(chunk)
            return chunks
        }

        for (word in words) {
            if (paint.measureText(word) > maxWidth) {
                if (current.isNotEmpty()) {
                    lines.add(current)
                    current = ""
                }
                val pieces = splitLongToken(word)
                for (idx in 0 until pieces.lastIndex) {
                    lines.add(pieces[idx])
                }
                current = pieces.lastOrNull().orEmpty()
                continue
            }
            val candidate = if (current.isEmpty()) word else "$current $word"
            if (paint.measureText(candidate) <= maxWidth) {
                current = candidate
            } else {
                if (current.isNotEmpty()) lines.add(current)
                current = word
            }
        }
        if (current.isNotEmpty()) lines.add(current)
        return lines.ifEmpty { listOf("") }
    }

    private fun truncateToWidth(text: String, paint: Paint, maxWidth: Float): String {
        if (paint.measureText(text) <= maxWidth) return text
        var end = text.length
        while (end > 1 && paint.measureText(text.substring(0, end) + "…") > maxWidth) {
            end--
        }
        return if (end <= 1) text.take(1) else text.substring(0, end) + "…"
    }
}
