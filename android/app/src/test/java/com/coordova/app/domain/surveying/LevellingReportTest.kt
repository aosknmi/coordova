package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LevellingReportTest {

    private fun standardInput(
        method: LevellingMethod = LevellingMethod.HI,
        unit: LevellingUnit = LevellingUnit.METRES,
        knownClosingRl: Double? = 100.85,
        closingBenchmarkId: String? = "BM-102",
        allowableSpec: AllowableMisclosureSpec? = AllowableMisclosureSpec.Fixed(0.02, "20 mm fixed"),
        adjustmentMethod: LevellingAdjustmentMethod? = null
    ): LevellingInput = LevellingInput(
        runName = "Campus Loop Bench Run",
        method = method,
        unit = unit,
        benchmarkId = "BM-101",
        benchmarkDescription = "Brass pin at North Gate",
        startingRl = 100.0,
        knownClosingRl = knownClosingRl,
        closingBenchmarkId = closingBenchmarkId,
        setups = listOf(
            LevellingSetup(
                setupId = "S1",
                backSight = LevellingObservation(
                    pointId = "BM-101",
                    observationType = LevellingObservationType.BS,
                    staffReading = 1.45,
                    chainage = 0.0,
                    sightDistance = 25.0
                ),
                intermediateSights = listOf(
                    LevellingObservation(
                        pointId = "A1",
                        observationType = LevellingObservationType.IS,
                        staffReading = 1.20,
                        description = "Curb invert",
                        chainage = 20.0,
                        sightDistance = 20.0
                    )
                ),
                foreSight = LevellingObservation(
                    pointId = "TP-1",
                    observationType = LevellingObservationType.FS,
                    staffReading = 0.95,
                    description = "Turn stone",
                    chainage = 50.0,
                    sightDistance = 25.0
                )
            ),
            LevellingSetup(
                setupId = "S2",
                backSight = LevellingObservation(
                    pointId = "TP-1",
                    observationType = LevellingObservationType.BS,
                    staffReading = 1.65,
                    chainage = 50.0,
                    sightDistance = 25.0
                ),
                intermediateSights = emptyList(),
                foreSight = LevellingObservation(
                    pointId = "BM-102",
                    observationType = LevellingObservationType.FS,
                    staffReading = 1.31,
                    chainage = 100.0,
                    sightDistance = 25.0
                )
            )
        ),
        allowableMisclosureSpec = allowableSpec,
        adjustmentMethod = adjustmentMethod
    )

    private fun wrapLevelling(
        input: LevellingInput,
        id: String = "lev-1",
        projectId: String = "proj-alpha",
        title: String = input.runName
    ): ReportSourceComputation.Levelling = ReportSourceComputation.Levelling(
        id = id,
        projectId = projectId,
        title = title,
        createdAtMillis = 1731744000000L,
        input = input,
        result = LevellingMath.calculateLevelling(input)
    )

    @Test
    fun registersLevellingReportTypeAndIncludesInCombinedSurvey() {
        assertEquals(setOf("LEVELLING"), ReportType.LEVELLING.acceptedTypes)
        assertTrue("LEVELLING" in ReportType.COMBINED_SURVEY.acceptedTypes)
    }

    @Test
    fun generatesHiAndRiseAndFallReportsWithUnifiedTurningPoint() {
        val hiReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Campus Loop HI Report"),
            computations = listOf(wrapLevelling(standardInput(method = LevellingMethod.HI)))
        )

        assertEquals(ReportType.LEVELLING, hiReport.reportType)
        assertTrue(hiReport.methodologyItems.any { it.title.contains("Height of Instrument") })
        assertEquals(2, hiReport.observationTables.size)
        assertEquals(2, hiReport.resultTables.size)
        assertEquals(1, hiReport.diagrams.size)
        assertNotNull(hiReport.diagrams[0].levellingResult)

        val fieldBook = hiReport.observationTables[1]
        val tpRows = fieldBook.rows.filter { it[1] == "TP-1" }
        assertEquals(1, tpRows.size)
        assertEquals("TP", tpRows[0][2])
        assertEquals("1.650", tpRows[0][4])
        assertEquals("0.950", tpRows[0][6])
        assertEquals("100.5000", tpRows[0][10])

        val rfReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Campus Loop R&F Report"),
            computations = listOf(wrapLevelling(standardInput(method = LevellingMethod.RISE_AND_FALL)))
        )
        assertTrue(rfReport.methodologyItems.any { it.title.contains("Rise and Fall") })
        val checksRows = rfReport.resultTables[1].rows
        assertTrue(checksRows.any { it[0] == "Sum of Rises (ΣRise)" })
        assertTrue(checksRows.any { it[0] == "ΣRise − ΣFall" })
    }

    @Test
    fun handlesOpenRunAndToleranceCasesHonestly() {
        val openReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Open Levelling Report"),
            computations = listOf(
                wrapLevelling(
                    standardInput(
                        knownClosingRl = null,
                        closingBenchmarkId = null,
                        allowableSpec = null
                    )
                )
            )
        )
        assertTrue(openReport.resultTables[1].rows.any { it[0] == "Known Closing RL" && it[1] == "Not supplied" })
        assertTrue(
            openReport.adjustmentSummaryMetrics.any {
                it.label.contains("Adjustment Status") && it.value == "Adjustment was not applied"
            }
        )

        val noTolReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Closed Without Tolerance Spec"),
            computations = listOf(wrapLevelling(standardInput(allowableSpec = null)))
        )
        assertTrue(
            noTolReport.resultTables[1].rows.any {
                it[0] == "Closure Evaluation Status" && it[3] == LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED.name
            }
        )
        assertTrue(noTolReport.warnings.any { it.contains("TOLERANCE_NOT_SPECIFIED") })

        val exceedReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Exceeded Tolerance Spec"),
            computations = listOf(
                wrapLevelling(standardInput(allowableSpec = AllowableMisclosureSpec.Fixed(0.005)))
            )
        )
        assertTrue(exceedReport.warnings.any { it.contains("MISCLOSURE_EXCEEDS_ALLOWABLE") })
    }

    @Test
    fun generatesProportionalAndEqualStationAdjustmentReports() {
        val propReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Proportional Adjustment Report"),
            computations = listOf(
                wrapLevelling(standardInput(adjustmentMethod = LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE))
            )
        )
        assertEquals(1, propReport.adjustmentTables.size)
        assertEquals("+0.0100", propReport.adjustmentTables[0].rows[3][5])
        assertEquals("100.8500", propReport.adjustmentTables[0].rows[3][6])

        val equalReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Equal Station Adjustment Report"),
            computations = listOf(
                wrapLevelling(standardInput(adjustmentMethod = LevellingAdjustmentMethod.EQUAL_STATION))
            )
        )
        assertEquals("+0.0050", equalReport.adjustmentTables[0].rows[2][5])
        assertEquals("100.8500", equalReport.adjustmentTables[0].rows[3][6])
    }

    @Test
    fun handlesMissingMetadataAndMissingChainagesWithoutFabrication() {
        val noChainInput = LevellingInput(
            runName = "Feet No Chainage",
            method = LevellingMethod.HI,
            unit = LevellingUnit.FEET,
            benchmarkId = "BM-A",
            startingRl = 250.0,
            setups = listOf(
                LevellingSetup(
                    backSight = LevellingObservation("BM-A", LevellingObservationType.BS, 4.5),
                    foreSight = LevellingObservation("TP-A", LevellingObservationType.FS, 3.1)
                )
            )
        )
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Sparse Missing Chainage Report", units = ""),
            computations = listOf(wrapLevelling(noChainInput))
        )
        assertEquals("Feet (ft)", report.metadata.units)
        assertFalse(report.metadataRows.first { it.field.contains("CRS") }.supplied)
        assertTrue(report.diagrams[0].disclaimer.contains("unavailable"))
        assertTrue(report.warnings.any { it.contains("unavailable") })
        assertNull(SurveyReportGenerator.exportLevellingAdjustmentCsv(report))
    }

    @Test
    fun exportsExactCsvValuesWithEmptyMissingFieldsAndZeroPreserved() {
        val input = LevellingInput(
            runName = "Exact Precision CSV",
            method = LevellingMethod.HI,
            benchmarkId = "BM-Z",
            startingRl = 100.123456,
            setups = listOf(
                LevellingSetup(
                    backSight = LevellingObservation(
                        pointId = "BM-Z",
                        observationType = LevellingObservationType.BS,
                        staffReading = 1.2345,
                        chainage = 0.0,
                        sightDistance = null
                    ),
                    foreSight = LevellingObservation(
                        pointId = "PT-Z",
                        observationType = LevellingObservationType.FS,
                        staffReading = 0.0,
                        chainage = null,
                        sightDistance = null
                    )
                )
            )
        )
        val comp = wrapLevelling(input)
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.LEVELLING,
            metadata = ReportMetadata(reportTitle = "Precision CSV Verification"),
            computations = listOf(comp)
        )

        val fbLines = SurveyReportGenerator.exportLevellingFieldBookCsv(report).split("\n")
        val bmCols = fbLines[1].split(",")
        val ptCols = fbLines[2].split(",")
        assertEquals("0", bmCols[11])
        assertEquals("", bmCols[12])
        assertEquals("0", ptCols[6])
        assertEquals("", ptCols[11])

        val rlLines = SurveyReportGenerator.exportLevellingRlScheduleCsv(report).split("\n")
        val ptRlCols = rlLines[2].split(",")
        assertEquals(LevellingPersistence.formatDoubleExact(comp.result.finalRl), ptRlCols[3])
        assertEquals("", ptRlCols[4])
        assertEquals("", ptRlCols[5])

        val checksCsv = SurveyReportGenerator.exportLevellingChecksCsv(report)
        assertTrue(checksCsv.contains("Sum of Back Sights"))

        val bundleCsv = SurveyReportGenerator.exportCompleteReportToCsv(report)
        assertTrue(bundleCsv.contains("# D. Levelling Field Book & Observations"))
    }

    @Test
    fun supportsCombinedSurveyAndPersistencePayloadRoundTrip() {
        val levInput = standardInput(adjustmentMethod = LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE)
        val payload = LevellingPersistence.serializePayload(levInput, LevellingMath.calculateLevelling(levInput))
        val restored = LevellingPersistence.deserializePayload(payload)
        assertNotNull(restored)

        val hcInput = HorizontalCurveInput(
            curveName = "C1",
            radius = 200.0,
            angleFormat = AngleFormat.DECIMAL,
            intersectionAngleDecimal = 30.0
        )
        val hcComp = ReportSourceComputation.HorizontalCurve(
            id = "hc-1",
            projectId = "proj-alpha",
            title = "C1",
            createdAtMillis = 1731740000000L,
            input = hcInput,
            result = HorizontalCurveMath.calculateHorizontalCurve(hcInput)
        )
        val levComp = ReportSourceComputation.Levelling(
            id = "lev-roundtrip",
            projectId = "proj-alpha",
            title = "Campus Loop Bench Run",
            createdAtMillis = 1731744000000L,
            input = restored!!.input,
            result = restored.result,
            adjustmentTolerance = restored.adjustmentTolerance
        )

        val combined = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COMBINED_SURVEY,
            metadata = ReportMetadata(reportTitle = "Combined Modules 11 & 12 Report"),
            computations = listOf(hcComp, levComp)
        )

        assertEquals(2, combined.sourceTraceability.size)
        assertEquals(2, combined.diagrams.size)
        assertTrue(combined.diagrams.any { it.horizontalCurveResult != null })
        assertTrue(combined.diagrams.any { it.levellingResult != null })
        assertNotNull(SurveyReportGenerator.exportLevellingAdjustmentCsv(combined))
    }
}
