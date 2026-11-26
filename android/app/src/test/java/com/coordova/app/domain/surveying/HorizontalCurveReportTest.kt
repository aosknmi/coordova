package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HorizontalCurveReportTest {

    private fun decimalCurveWithChainage(): ReportSourceComputation.HorizontalCurve {
        val input = HorizontalCurveInput(
            curveName = "Bypass Curve BC-01",
            radius = 250.0,
            angleFormat = AngleFormat.DECIMAL,
            intersectionAngleDecimal = 42.5,
            chainageReference = CurveChainageReference.PI,
            referenceChainage = 1450.25
        )
        return ReportSourceComputation.HorizontalCurve(
            id = "hc-dec-1",
            projectId = "proj-alpha",
            title = "Bypass Curve BC-01",
            createdAtMillis = 1731744000000L,
            input = input,
            result = HorizontalCurveMath.calculateHorizontalCurve(input)
        )
    }

    private fun wideDmsCurveWithoutChainage(): ReportSourceComputation.HorizontalCurve {
        val input = HorizontalCurveInput(
            curveName = "Ramp R-04 Tight Bend",
            radius = 80.0,
            angleFormat = AngleFormat.DMS,
            intersectionAngleDmsDegrees = 165,
            intersectionAngleDmsMinutes = 30,
            intersectionAngleDmsSeconds = 15.0,
            chainageReference = CurveChainageReference.PI,
            referenceChainage = null
        )
        return ReportSourceComputation.HorizontalCurve(
            id = "hc-dms-wide",
            projectId = "proj-alpha",
            title = "Ramp R-04 Tight Bend",
            createdAtMillis = 1731745000000L,
            input = input,
            result = HorizontalCurveMath.calculateHorizontalCurve(input)
        )
    }

    @Test
    fun generatesHorizontalCurveReportWithElementsChainagesAndDiagram() {
        val hc = decimalCurveWithChainage()
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.HORIZONTAL_CURVE,
            metadata = ReportMetadata(
                reportTitle = "North Ring Road — Curve BC-01",
                projectTitle = "North Ring Highway",
                surveyLocation = "KM 1+450",
                reportPreparationDate = "2026-11-16",
                units = "Metres (m) · Degrees / DMS"
            ),
            computations = listOf(hc),
            generationMillis = 1731748000000L
        )

        assertEquals(ReportType.HORIZONTAL_CURVE, report.reportType)
        assertTrue(report.methodologyItems.any { it.title.contains("Horizontal Curve Geometry") })
        assertEquals(1, report.observationTables.size)
        assertEquals(2, report.resultTables.size)
        assertEquals(1, report.diagrams.size)
        assertNotNull(report.diagrams[0].horizontalCurveResult)

        val elementRows = report.resultTables[0].rows
        assertEquals("250.0000", elementRows[0][2])
        assertEquals("97.2197", elementRows[3][2])
        assertEquals("185.4412", elementRows[4][2])
        assertEquals("181.2190", elementRows[5][2])
        assertEquals("18.2381", elementRows[6][2])
        assertEquals("16.9980", elementRows[7][2])
        assertEquals("VALID — No Warnings", elementRows[9][2])

        val chRows = report.resultTables[1].rows
        assertEquals("1353.0303", chRows[0][1])
        assertEquals("1450.2500", chRows[1][1])
        assertEquals("1538.4716", chRows[2][1])
        assertEquals("VERIFIED (|residual| ≤ 1e-8 m)", chRows[3][3])
    }

    @Test
    fun handlesMissingMetadataAndOmittedChainagesExplicitly() {
        val wide = wideDmsCurveWithoutChainage()
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.HORIZONTAL_CURVE,
            metadata = ReportMetadata(
                reportTitle = "Sparse Wide Curve Sheet",
                reportPreparationDate = "2026-11-16"
            ),
            computations = listOf(wide),
            generationMillis = 1731748000000L
        )

        val crsRow = report.metadataRows.first { it.field.contains("CRS") }
        assertFalse(crsRow.supplied)
        assertEquals("Not specified", crsRow.value)

        val obsRows = report.observationTables[0].rows
        assertEquals("Omitted", obsRows[4][1])
        assertEquals("Not supplied", obsRows[5][1])

        val chRows = report.resultTables[1].rows
        assertEquals(1, chRows.size)
        assertEquals("Unavailable", chRows[0][1])
        assertEquals("Not supplied", chRows[0][2])

        assertTrue(report.warnings.isNotEmpty())
        assertTrue(report.diagrams[0].disclaimer.contains("PI apex clamped vertically"))
    }

    @Test
    fun supportsCombinedSurveyAndCsvExportsForHorizontalCurve() {
        val coordRes = SurveyMath.calculateCoordinates(
            CoordinateInput(
                startStation = "BM-01",
                targetStation = "PI-01",
                startEasting = 500000.0,
                startNorthing = 800000.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                bearingDecimal = 45.0,
                distance = 100.0
            )
        )
        val coord = ReportSourceComputation.Coordinate(
            id = "coord-1",
            projectId = "proj-alpha",
            title = "BM-01 -> PI-01",
            createdAtMillis = 1731740000000L,
            result = coordRes
        )
        val hc = decimalCurveWithChainage()

        val combined = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COMBINED_SURVEY,
            metadata = ReportMetadata(
                reportTitle = "Highway Corridor Combined Report",
                reportPreparationDate = "2026-11-16"
            ),
            computations = listOf(coord, hc),
            generationMillis = 1731748000000L
        )

        assertEquals(2, combined.sourceTraceability.size)
        assertEquals(2, combined.observationTables.size)
        assertEquals(3, combined.resultTables.size)
        assertEquals(2, combined.diagrams.size)
        assertTrue(combined.diagrams.any { it.horizontalCurveResult != null })

        val singleCsv = SurveyReportGenerator.exportTableToCsv(combined.resultTables[1])
        assertTrue(singleCsv.contains("Tangent Length (T)"))
        assertTrue(singleCsv.contains("97.2197"))

        val bundleCsv = SurveyReportGenerator.exportCompleteReportToCsv(combined)
        assertTrue(bundleCsv.contains("# D. [#2] Horizontal Curve Design Inputs"))
        assertTrue(bundleCsv.contains("1+450.2500"))
    }
}
