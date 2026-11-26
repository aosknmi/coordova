package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingOutReportTest {

    private fun parseCsvRow(line: String): List<String> {
        val cells = mutableListOf<String>()
        val sb = StringBuilder()
        var inQuotes = false
        var i = 0
        while (i < line.length) {
            val ch = line[i]
            if (inQuotes) {
                if (ch == '"') {
                    if (i + 1 < line.length && line[i + 1] == '"') {
                        sb.append('"')
                        i++
                    } else {
                        inQuotes = false
                    }
                } else {
                    sb.append(ch)
                }
            } else {
                when (ch) {
                    '"' -> inQuotes = true
                    ',' -> {
                        cells += sb.toString()
                        sb.setLength(0)
                    }
                    else -> sb.append(ch)
                }
            }
            i++
        }
        cells += sb.toString()
        return cells
    }

    private fun splitCsvLines(csv: String): List<String> {
        val lines = mutableListOf<String>()
        val sb = StringBuilder()
        var inQuotes = false
        for (ch in csv) {
            if (ch == '"') inQuotes = !inQuotes
            if (ch == '\n' && !inQuotes) {
                if (sb.isNotEmpty()) {
                    lines += sb.toString()
                    sb.setLength(0)
                }
            } else if (ch != '\r' || inQuotes) {
                sb.append(ch)
            }
        }
        if (sb.isNotEmpty()) lines += sb.toString()
        return lines
    }

    private fun coordinateSample(
        id: String = "so-coord-1",
        projectId: String = "proj-alpha",
        title: String = "Foundation Pile P-101",
        stationElevation: Double? = 124.85,
        notes: String? = "Check backsight prism height."
    ): ReportSourceComputation.SettingOut {
        val input = SettingOutCoordinateInput(
            station = SettingOutStation("STN-1", 500000.0, 4500000.0, "Primary Control"),
            target = SettingOutTarget("TP-101", 500045.5, 4500078.8, "Pile P-101 Center"),
            orientation = SettingOutOrientationInput(
                mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                backsightPointId = "BS-1",
                backsightEasting = 500000.0,
                backsightNorthing = 4500150.0,
                backsightDescription = "Backsight Control"
            )
        )
        return ReportSourceComputation.SettingOut(
            id = id,
            projectId = projectId,
            title = title,
            createdAtMillis = 1731744000000L,
            updatedAtMillis = 1731747600000L,
            uiMode = SettingOutSavedMode.ORIENTATION,
            stationElevation = stationElevation,
            notes = notes,
            coordinateInput = input,
            result = SettingOutMath.calculateSettingOutFromCoordinates(input)
        )
    }

    private fun polarDmsSample(
        id: String = "so-polar-1",
        projectId: String = "proj-alpha",
        title: String = "Corner Stake STK-01"
    ): ReportSourceComputation.SettingOut {
        val input = SettingOutPolarInput(
            station = SettingOutStation("STN-2", 1000.0, 2000.0),
            targetPointId = "STK-01",
            targetDescription = "Boundary Stake",
            angleFormat = AngleFormat.DMS,
            bearingSystem = BearingSystem.WCB,
            bearingDms = SettingOutDmsInput(45, 30, 0.0),
            horizontalDistance = 85.25,
            orientation = SettingOutOrientationInput(
                mode = SettingOutOrientationMode.KNOWN_BEARING,
                angleFormat = AngleFormat.DECIMAL,
                bearingSystem = BearingSystem.WCB,
                bearingDecimal = 15.0
            )
        )
        return ReportSourceComputation.SettingOut(
            id = id,
            projectId = projectId,
            title = title,
            createdAtMillis = 1731744000000L,
            updatedAtMillis = 1731744000000L,
            uiMode = SettingOutSavedMode.POLAR,
            stationElevation = null,
            notes = null,
            polarInput = input,
            result = SettingOutMath.calculateSettingOutFromPolar(input)
        )
    }

    @Test
    fun registersSettingOutReportTypeAndActivatesModule13() {
        assertEquals(setOf("SETTING_OUT"), ReportType.SETTING_OUT.acceptedTypes)
        assertTrue("SETTING_OUT" in ReportType.COMBINED_SURVEY.acceptedTypes)

        val mod13 = ToolsCatalog.modules.firstOrNull { it.moduleNumber == 13 || it.id == "setting-out" }
        assertNotNull(mod13)
        assertEquals(ModuleStatus.READY, mod13!!.status)
        assertEquals(ModuleRoute.SETTING_OUT, mod13.route)
        assertTrue(ToolsCatalog.readyModules.any { it.moduleNumber == 13 })
    }

    @Test
    fun generatesCoordinateSettingOutReportWithSectionsAThroughH() {
        val comp = coordinateSample()
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.SETTING_OUT,
            metadata = ReportMetadata(
                reportTitle = "Pier Centerline Setting-Out Report",
                projectTitle = "Bridge Abutment Project",
                surveyorOrStudentName = "A. Engineer"
            ),
            computations = listOf(comp),
            generationMillis = 1731750000000L
        )

        assertEquals(ReportType.SETTING_OUT, report.reportType)
        assertEquals("Pier Centerline Setting-Out Report", report.reportTitle)
        assertTrue(report.methodologyItems.any { it.title.contains("Horizontal Setting-Out") })
        assertEquals(1, report.observationTables.size)
        assertEquals(1, report.resultTables.size)
        assertEquals(1, report.adjustmentTables.size)
        assertEquals(1, report.diagrams.size)

        val diag = report.diagrams[0]
        assertNotNull(diag.settingOutDiagram)
        assertTrue(diag.disclaimer.contains("not to scale"))

        val resRows = report.resultTables[0].rows
        val elevRow = resRows.first { it[0] == "Target Elevation" }
        assertEquals("Not supported (2D Horizontal Module)", elevRow[1])

        val guidanceRows = report.adjustmentTables[0].rows
        assertEquals(8, guidanceRows.size)
        assertEquals("8. Mandatory Field Verification", guidanceRows.last()[0])
    }

    @Test
    fun preservesOptionalNullsWithoutFabricationInPolarAndOrientationModes() {
        val polar = polarDmsSample()
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.SETTING_OUT,
            metadata = ReportMetadata(reportTitle = "Polar DMS Verification"),
            computations = listOf(polar)
        )

        val obsRows = report.observationTables[0].rows
        val elevInputRow = obsRows.first { it[0] == "Station Elevation (Optional)" }
        assertEquals("Not supplied", elevInputRow[1])
        val notesRow = obsRows.first { it[0] == "Field Notes" }
        assertEquals("Not specified", notesRow[1])

        val brgRow = obsRows.first { it[0] == "Entered Stakeout Bearing" }
        assertTrue(brgRow[1].contains("45°"))

        assertFalse(report.metadataRows.first { it.field == "Project Title" }.supplied)
    }

    @Test
    fun handlesCoincidentUnorientedZeroAndLargeNegativeCoordinatesHonestly() {
        val coincidentInput = SettingOutCoordinateInput(
            station = SettingOutStation("STN-0", 0.0, 0.0),
            target = SettingOutTarget("TP-0", 0.0, 0.0),
            orientation = null
        )
        val coincidentComp = ReportSourceComputation.SettingOut(
            id = "so-coin-1",
            projectId = "proj-zero",
            title = "Coincident Origin Zero Elev",
            createdAtMillis = 1731744000000L,
            uiMode = SettingOutSavedMode.COORDINATE,
            stationElevation = 0.0,
            notes = null,
            coordinateInput = coincidentInput,
            result = SettingOutMath.calculateSettingOutFromCoordinates(coincidentInput)
        )

        val coinReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.SETTING_OUT,
            metadata = ReportMetadata(reportTitle = "Coincident Origin Test"),
            computations = listOf(coincidentComp)
        )

        val obsElev = coinReport.observationTables[0].rows.first { it[0] == "Station Elevation (Optional)" }
        assertEquals("0.0000", obsElev[1])
        val resWcb = coinReport.resultTables[0].rows.first { it[0] == "Target WCB (Decimal)" }
        assertEquals("Undefined (Coincident Point)", resWcb[1])
        val resOrient = coinReport.resultTables[0].rows.first { it[0] == "Reference Orientation WCB" }
        assertEquals("Not supplied", resOrient[1])
        assertTrue(coinReport.warnings.any { it.contains("COINCIDENT_STATION_AND_TARGET") })

        val negInput = SettingOutCoordinateInput(
            station = SettingOutStation("STN-NEG", -1250000.5, -980000.25),
            target = SettingOutTarget("TP-NEG", -1249950.5, -980040.25),
            orientation = null
        )
        val negComp = ReportSourceComputation.SettingOut(
            id = "so-neg-1",
            projectId = "proj-neg",
            title = "Large Negative Coordinates",
            createdAtMillis = 1731744000000L,
            uiMode = SettingOutSavedMode.COORDINATE,
            coordinateInput = negInput,
            result = SettingOutMath.calculateSettingOutFromCoordinates(negInput)
        )
        val negReport = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.SETTING_OUT,
            metadata = ReportMetadata(reportTitle = "Large Negative Report"),
            computations = listOf(negComp)
        )
        val distRow = negReport.resultTables[0].rows.first { it[0] == "Horizontal Distance (D)" }
        assertEquals("64.0312 m", distRow[1])
    }

    @Test
    fun recalculatesAuthoritativelyFromRawInputsEvenIfStoredResultWasTampered() {
        val rawInput = SettingOutCoordinateInput(
            station = SettingOutStation("STN-T", 100.0, 200.0),
            target = SettingOutTarget("TP-T", 130.0, 240.0),
            orientation = SettingOutOrientationInput(
                mode = SettingOutOrientationMode.KNOWN_BEARING,
                bearingDecimal = 10.0
            )
        )
        val realResult = SettingOutMath.calculateSettingOutFromCoordinates(rawInput)
        val tampered = realResult.copy(
            deltaE = 9999.0,
            deltaN = -8888.0,
            horizontalDistance = 12345.0
        )
        val comp = ReportSourceComputation.SettingOut(
            id = "so-tamper",
            projectId = "proj-tamper",
            title = "Tamper Guard Verification",
            createdAtMillis = 1731744000000L,
            uiMode = SettingOutSavedMode.COORDINATE,
            coordinateInput = rawInput,
            result = tampered
        )

        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.SETTING_OUT,
            metadata = ReportMetadata(reportTitle = "Authoritative Recalc"),
            computations = listOf(comp)
        )
        val distRow = report.resultTables[0].rows.first { it[0] == "Horizontal Distance (D)" }
        assertEquals("50.0000 m", distRow[1])
        assertEquals(50.0, report.diagrams[0].settingOutDiagram!!.result.horizontalDistance, 1e-12)
    }

    @Test
    fun rejectsEmptyTitleDuplicateIdsMultipleForSingleAndIncompatibleTypes() {
        val c1 = coordinateSample(id = "so-dup")
        val c2 = polarDmsSample(id = "so-other")

        assertThrows(SurveyValidationException::class.java) {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.SETTING_OUT,
                metadata = ReportMetadata(reportTitle = "   "),
                computations = listOf(c1)
            )
        }
        assertThrows(SurveyValidationException::class.java) {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.SETTING_OUT,
                metadata = ReportMetadata(reportTitle = "Duplicate Check"),
                computations = listOf(c1, c1)
            )
        }
        assertThrows(SurveyValidationException::class.java) {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.SETTING_OUT,
                metadata = ReportMetadata(reportTitle = "Too Many For Single"),
                computations = listOf(c1, c2)
            )
        }
        assertThrows(SurveyValidationException::class.java) {
            SurveyReportGenerator.generateSurveyReport(
                reportType = ReportType.LEVELLING,
                metadata = ReportMetadata(reportTitle = "Wrong Type"),
                computations = listOf(c1)
            )
        }
    }

    @Test
    fun exports41ColumnCsvWithRfc4180EscapingExactPrecisionAndZeroVsBlank() {
        assertEquals(41, SurveyReportGenerator.SETTING_OUT_CSV_HEADERS.size)

        val commaNote = "Line 1, \"Quoted Peg\"\nLine 2 check"
        val zeroCoordInput = SettingOutCoordinateInput(
            station = SettingOutStation("STN-0", 0.0, 0.0),
            target = SettingOutTarget("TP-E", 25.123456789012, 0.0, "East \"Axis\", Marker"),
            orientation = null
        )
        val comp = ReportSourceComputation.SettingOut(
            id = "so-csv-1",
            projectId = "proj-csv",
            title = "Stake \"Alpha\", Lot 1",
            createdAtMillis = 1731744000000L,
            updatedAtMillis = 1731745000000L,
            uiMode = SettingOutSavedMode.COORDINATE,
            stationElevation = 0.0,
            notes = commaNote,
            coordinateInput = zeroCoordInput,
            result = SettingOutMath.calculateSettingOutFromCoordinates(zeroCoordInput)
        )
        val projectNames = mapOf("proj-csv" to "Metro Extension, Phase \"II\"")

        val directCsv = SurveyReportGenerator.exportSettingOutCsv(listOf(comp), projectNames)
        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COMBINED_SURVEY,
            metadata = ReportMetadata(reportTitle = "Combined CSV Parity"),
            computations = listOf(comp, polarDmsSample(id = "so-csv-2", projectId = "proj-csv"))
        )
        val reportCsv = SurveyReportGenerator.exportSettingOutCsv(report, projectNames)

        val directLines = splitCsvLines(directCsv)
        val reportLines = splitCsvLines(reportCsv)
        assertEquals(2, directLines.size)
        assertEquals(3, reportLines.size)
        assertEquals(directLines[1], reportLines[1])

        val headerCols = parseCsvRow(directLines[0])
        assertEquals(41, headerCols.size)
        val rowCols = parseCsvRow(directLines[1])
        assertEquals(41, rowCols.size)

        assertEquals("Metro Extension, Phase \"II\"", rowCols[1])
        assertEquals("Stake \"Alpha\", Lot 1", rowCols[3])
        assertEquals("0", rowCols[6]) // Station Easting genuine 0
        assertEquals("0", rowCols[8]) // Station Elevation genuine 0
        assertEquals("25.123456789012", rowCols[11]) // Exact IEEE-754 double precision
        assertEquals("", rowCols[13]) // Target Elevation unsupported -> blank ""
        assertEquals("", rowCols[23]) // Clockwise Turn omitted without orientation -> blank ""
        assertEquals("NONE", rowCols[27]) // Orientation Mode
        assertEquals(commaNote, rowCols[38]) // RFC-4180 escaped multiline + quotes
    }

    @Test
    fun integratesSettingOutIntoCombinedSurveyDossierAlongsideLevellingAndHorizontalCurve() {
        val hcInput = HorizontalCurveInput(
            curveName = "Ramp Curve R1",
            radius = 250.0,
            angleFormat = AngleFormat.DECIMAL,
            intersectionAngleDecimal = 24.5
        )
        val hcComp = ReportSourceComputation.HorizontalCurve(
            id = "hc-comb-1",
            projectId = "proj-alpha",
            title = "Ramp Curve R1",
            createdAtMillis = 1731740000000L,
            input = hcInput,
            result = HorizontalCurveMath.calculateHorizontalCurve(hcInput)
        )

        val levInput = LevellingInput(
            runName = "Abutment Benchmark Run",
            method = LevellingMethod.HI,
            benchmarkId = "BM-1",
            startingRl = 100.0,
            knownClosingRl = 100.5,
            closingBenchmarkId = "BM-2",
            setups = listOf(
                LevellingSetup(
                    backSight = LevellingObservation("BM-1", LevellingObservationType.BS, 1.5, chainage = 0.0),
                    foreSight = LevellingObservation("BM-2", LevellingObservationType.FS, 1.0, chainage = 50.0)
                )
            ),
            adjustmentMethod = LevellingAdjustmentMethod.EQUAL_STATION
        )
        val levComp = ReportSourceComputation.Levelling(
            id = "lev-comb-1",
            projectId = "proj-alpha",
            title = "Abutment Benchmark Run",
            createdAtMillis = 1731742000000L,
            input = levInput,
            result = LevellingMath.calculateLevelling(levInput)
        )

        val soComp = coordinateSample(id = "so-comb-1", projectId = "proj-alpha")

        val combined = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COMBINED_SURVEY,
            metadata = ReportMetadata(reportTitle = "Multi-Module Field Dossier"),
            computations = listOf(hcComp, levComp, soComp)
        )

        assertEquals(3, combined.sourceTraceability.size)
        assertEquals(3, combined.diagrams.size)
        assertTrue(combined.diagrams.any { it.horizontalCurveResult != null })
        assertTrue(combined.diagrams.any { it.levellingResult != null })
        assertTrue(combined.diagrams.any { it.settingOutDiagram != null })
        assertTrue(combined.factualSummaryPoints.any { it.contains("Setting-Out") })

        val extractedCsv = SurveyReportGenerator.exportSettingOutCsv(combined, mapOf("proj-alpha" to "Bridge Abutment Project"))
        assertEquals(2, splitCsvLines(extractedCsv).size)
    }
}
