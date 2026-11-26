package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class SurveyReportGeneratorTest {

    private fun sampleCoordinate(): ReportSourceComputation.Coordinate {
        val res = SurveyMath.calculateCoordinates(
            CoordinateInput(
                startStation = "BM-01",
                targetStation = "TP-01",
                startEasting = 500000.0,
                startNorthing = 800000.0,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                bearingDecimal = 45.0,
                distance = 100.0
            )
        )
        return ReportSourceComputation.Coordinate(
            id = "coord-1",
            projectId = "proj-alpha",
            title = "BM-01 -> TP-01",
            createdAtMillis = 1731580000000L,
            result = res
        )
    }

    private fun sampleTraverse(): ReportSourceComputation.Traverse {
        val input = TraverseInput(
            traverseName = "Boundary Run A",
            startStation = "STN-1",
            startEasting = 1000.0,
            startNorthing = 2000.0,
            bearingSystem = BearingSystem.WCB,
            angleFormat = AngleFormat.DECIMAL,
            distanceUnit = DistanceUnit.METRES,
            legs = listOf(
                TraverseLegInput("STN-1", "STN-2", bearingDecimal = 0.0, distance = 100.0),
                TraverseLegInput("STN-2", "STN-3", bearingDecimal = 90.0, distance = 200.0)
            )
        )
        val res = SurveyMath.calculateSequentialTraverse(input)
        return ReportSourceComputation.Traverse(
            id = "trav-1",
            projectId = "proj-alpha",
            title = input.traverseName,
            createdAtMillis = 1731581000000L,
            input = input,
            result = res
        )
    }

    private fun sampleAdjustment(): ReportSourceComputation.TraverseAdjustment {
        val input = TraverseAdjustmentInput(
            projectName = "Parcel 14 Closure",
            traverseType = TraverseType.CLOSED,
            startStation = "A",
            startEasting = 1000.0,
            startNorthing = 2000.0,
            bearingSystem = BearingSystem.WCB,
            angleFormat = AngleFormat.DECIMAL,
            distanceUnit = DistanceUnit.METRES,
            adjustmentMethod = AdjustmentMethod.BOWDITCH,
            hasAngularObservations = false,
            legs = listOf(
                TraverseAdjustmentLegInput("A", "B", bearingDecimal = 0.0, distance = 100.0),
                TraverseAdjustmentLegInput("B", "C", bearingDecimal = 90.0, distance = 200.0),
                TraverseAdjustmentLegInput("C", "D", bearingDecimal = 180.0, distance = 100.4),
                TraverseAdjustmentLegInput("D", "A", bearingDecimal = 270.0, distance = 199.6)
            )
        )
        val res = SurveyMath.calculateTraverseAdjustment(input)
        return ReportSourceComputation.TraverseAdjustment(
            id = "adj-1",
            projectId = "proj-alpha",
            title = input.projectName,
            createdAtMillis = 1731582000000L,
            input = input,
            result = res
        )
    }

    @Test
    fun generatesCoordinateReportWithExactNumbers() {
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COORDINATE_COMPUTATION,
            metadata = ReportMetadata(reportTitle = "BM-01 Forward Stakeout"),
            computations = listOf(sampleCoordinate()),
            generationMillis = 1731583000000L
        )
        assertEquals("BM-01 Forward Stakeout", report.reportTitle)
        assertEquals(1, report.observationTables.size)
        assertEquals(1, report.resultTables.size)
        assertEquals(1, report.diagrams.size)
        assertEquals("500070.7107", report.resultTables[0].rows[0][3])
        assertEquals("800070.7107", report.resultTables[0].rows[0][4])
    }

    @Test
    fun marksMissingOptionalMetadataAsNotSpecified() {
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.SEQUENTIAL_TRAVERSE,
            metadata = ReportMetadata(reportTitle = "Sparse Field Sheet"),
            computations = listOf(sampleTraverse()),
            generationMillis = 1731583000000L
        )
        val crsRow = report.metadataRows.first { it.field.contains("CRS") }
        val dateRow = report.metadataRows.first { it.field == "Survey Date" }
        assertFalse(crsRow.supplied)
        assertEquals("Not specified", crsRow.value)
        assertFalse(dateRow.supplied)
        assertEquals("Not specified", dateRow.value)
    }

    @Test
    fun generatesAdjustmentAndCombinedReportsAndExportsCsv() {
        val adjReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.TRAVERSE_ADJUSTMENT,
            metadata = ReportMetadata(reportTitle = "Parcel 14 Final Adjustment"),
            computations = listOf(sampleAdjustment())
        )
        assertTrue(adjReport.adjustmentSummaryMetrics.isNotEmpty())
        assertEquals(2, adjReport.adjustmentTables.size)
        assertTrue(adjReport.diagrams.first().hasAdjustmentOverlay)

        val combined = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COMBINED_SURVEY,
            metadata = ReportMetadata(reportTitle = "Alpha Combined Dossier"),
            computations = listOf(sampleCoordinate(), sampleTraverse(), sampleAdjustment())
        )
        assertEquals(3, combined.observationTables.size)
        assertEquals(3, combined.sourceTraceability.size)

        val csv = SurveyReportGenerator.exportCompleteReportToCsv(adjReport)
        assertTrue(csv.contains("Bowditch (Compass) Rule"))
        assertTrue(csv.contains("1000.0000"))
    }

    @Test
    fun rejectsEmptyCrossProjectOrIncompatibleSources() {
        try {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.COORDINATE_COMPUTATION,
                metadata = ReportMetadata(reportTitle = "Empty"),
                computations = emptyList()
            )
            fail("Expected SurveyValidationException")
        } catch (_: SurveyValidationException) {
            // expected
        }

        try {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.COORDINATE_COMPUTATION,
                metadata = ReportMetadata(reportTitle = "Mismatch"),
                computations = listOf(sampleTraverse())
            )
            fail("Expected SurveyValidationException")
        } catch (_: SurveyValidationException) {
            // expected
        }

        val otherProj = sampleTraverse().copy(projectId = "proj-beta")
        try {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.COMBINED_SURVEY,
                metadata = ReportMetadata(reportTitle = "Cross Project"),
                computations = listOf(sampleCoordinate(), otherProj)
            )
            fail("Expected SurveyValidationException")
        } catch (_: SurveyValidationException) {
            // expected
        }
    }

    @Test
    fun recalculatesTamperedResultsAuthoritativelyBeforeGeneratingReports() {
        val coord = sampleCoordinate()
        val tamperedCoord = coord.copy(
            result = coord.result.copy(
                newEasting = -999999.0,
                newNorthing = -999999.0,
                departure = -1.0,
                latitude = -1.0
            )
        )
        val coordReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COORDINATE_COMPUTATION,
            metadata = ReportMetadata(reportTitle = "Tampered Coord Check"),
            computations = listOf(tamperedCoord)
        )
        assertEquals("500070.7107", coordReport.resultTables[0].rows[0][3])
        assertEquals("800070.7107", coordReport.resultTables[0].rows[0][4])

        val trav = sampleTraverse()
        val tamperedTrav = trav.copy(
            result = trav.result.copy(
                totalDistanceMetres = 1.0,
                closingMisclosure = 999.0,
                schedule = emptyList()
            )
        )
        val travReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.SEQUENTIAL_TRAVERSE,
            metadata = ReportMetadata(reportTitle = "Tampered Trav Check"),
            computations = listOf(tamperedTrav)
        )
        assertEquals("1200.0000", travReport.resultTables[0].rows.last()[3])
        assertEquals("2100.0000", travReport.resultTables[0].rows.last()[4])
        assertTrue(travReport.diagrams[0].subtitle.contains("300.0000"))
    }

    @Test
    fun recalculatesTamperedBearingRecordAuthoritatively() {
        val wcb = 120.0
        val qb = SurveyMath.wcbToQb(wcb)
        val tampered = BearingResultRecord(
            modeName = "WCB_TO_QB",
            label = "Tampered Bearing",
            inputDisplay = "120°",
            primaryLabel = "Quadrantal Bearing",
            primaryValue = "N 0° 00' 00.00\" E",
            decimalDegrees = 120.0,
            normalizedWcbDegrees = 355.0,
            normalizedWcbDms = SurveyMath.decimalToDms(355.0, 2),
            qb = SurveyMath.wcbToQb(355.0),
            inputAngleFormat = AngleFormat.DECIMAL,
            rawInputDecimal = 120.0
        )
        val resolved = SurveyReportGenerator.resolveBearingRecord(tampered, tampered.label)
        assertEquals(120.0, resolved.normalizedWcbDegrees, 1e-9)
        assertEquals(qb.formattedDms(), resolved.primaryValue)
        assertEquals(Quadrant.SE, resolved.qb.quadrant)
    }
}
