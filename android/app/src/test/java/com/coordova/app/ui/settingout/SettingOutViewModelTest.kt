package com.coordova.app.ui.settingout

import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.ModuleRoute
import com.coordova.app.domain.surveying.ModuleStatus
import com.coordova.app.domain.surveying.SettingOutCoordinateInput
import com.coordova.app.domain.surveying.SettingOutDmsInput
import com.coordova.app.domain.surveying.SettingOutMath
import com.coordova.app.domain.surveying.SettingOutOrientationInput
import com.coordova.app.domain.surveying.SettingOutOrientationMode
import com.coordova.app.domain.surveying.SettingOutPersistence
import com.coordova.app.domain.surveying.SettingOutPolarInput
import com.coordova.app.domain.surveying.SettingOutSavedMode
import com.coordova.app.domain.surveying.SettingOutStation
import com.coordova.app.domain.surveying.SettingOutTarget
import com.coordova.app.domain.surveying.SettingOutWarningCode
import com.coordova.app.domain.surveying.ToolsCatalog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingOutViewModelTest {

    @Test
    fun initialCoordinateModeDelegatesIdenticallyToSettingOutMath() {
        val vm = SettingOutViewModel()
        val state = vm.uiState

        assertEquals(SettingOutUiMode.COORDINATE, state.uiMode)
        assertNull(state.errorMessage)
        assertNotNull(state.result)

        val direct = SettingOutMath.calculateSettingOutFromCoordinates(
            SettingOutCoordinateInput(
                station = SettingOutStation(
                    stationId = "STN-1",
                    easting = 500000.0,
                    northing = 4500000.0,
                    description = "Primary Control Station"
                ),
                target = SettingOutTarget(
                    pointId = "TP-101",
                    easting = 500045.5,
                    northing = 4500078.8,
                    description = "Foundation Pile P-101"
                ),
                orientation = SettingOutOrientationInput(
                    mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                    backsightPointId = "BS-1",
                    backsightEasting = 500000.0,
                    backsightNorthing = 4500150.0,
                    backsightDescription = "Reference Backsight"
                )
            )
        )

        assertEquals(direct.horizontalDistance, state.result!!.horizontalDistance, 1e-12)
        assertEquals(direct.targetBearingDegrees!!, state.result!!.targetBearingDegrees!!, 1e-12)
        assertEquals(direct.turn!!.clockwiseTurnDegrees, state.result!!.turn!!.clockwiseTurnDegrees, 1e-12)
    }

    @Test
    fun polarModeAndDecimalDmsConversionPreserveNumericalEquivalence() {
        val vm = SettingOutViewModel()
        vm.selectUiMode(SettingOutUiMode.POLAR)
        vm.loadSample(AngleFormat.DECIMAL)

        assertNotNull(vm.uiState.result)
        val decE = vm.uiState.result!!.target.easting
        val decN = vm.uiState.result!!.target.northing

        vm.selectPolarAngleFormat(AngleFormat.DMS)
        assertEquals(AngleFormat.DMS, vm.uiState.polarAngleFormat)
        assertEquals("45", vm.uiState.polarDmsDeg)
        assertEquals("30", vm.uiState.polarDmsMin)
        assertNotNull(vm.uiState.result)
        assertEquals(decE, vm.uiState.result!!.target.easting, 1e-12)
        assertEquals(decN, vm.uiState.result!!.target.northing, 1e-12)
    }

    @Test
    fun orientationModeNeverAssumesZeroOrientationAndClearsStaleResults() {
        val vm = SettingOutViewModel()
        vm.selectOrientationMode(SettingOutOrientationMode.NONE)
        assertNotNull(vm.uiState.result)
        assertFalse(vm.uiState.result!!.isOrientationSupplied)
        assertNull(vm.uiState.result!!.turn)

        // Switching to ORIENTATION auto-enforces backsight/orientation mode
        vm.selectUiMode(SettingOutUiMode.ORIENTATION)
        assertEquals(SettingOutOrientationMode.BACKSIGHT_POINT, vm.uiState.orientationMode)

        // Clearing removes all inputs and stale results
        vm.clearInputs()
        assertEquals("", vm.uiState.stationEasting)
        assertNull(vm.uiState.result)
        assertNull(vm.uiState.errorMessage)

        // Strict calculate on empty state shows required field error
        vm.calculate()
        assertNull(vm.uiState.result)
        assertNotNull(vm.uiState.errorMessage)
    }

    @Test
    fun coincidentPointsAndZeroDistanceReportWarningsAndUndefinedBearing() {
        val vm = SettingOutViewModel()
        vm.updateTarget(easting = "500000.0000", northing = "4500000.0000")
        assertNotNull(vm.uiState.result)
        assertTrue(vm.uiState.result!!.isCoincidentZeroDistance)
        assertFalse(vm.uiState.result!!.isTargetBearingDefined)
        assertNull(vm.uiState.result!!.targetBearingDegrees)
        assertNull(vm.uiState.result!!.turn)
        assertTrue(
            vm.uiState.result!!.warnings.any { it.code == SettingOutWarningCode.COINCIDENT_STATION_AND_TARGET }
        )
    }

    @Test
    fun loadSavedRecordHydratesZeroElevationTracksUnsavedChangesAndClearsCrossModeFields() {
        val polarInput = SettingOutPolarInput(
            station = SettingOutStation("STN-Z", 0.0, 0.0, "Origin Benchmark"),
            targetPointId = "STK-1",
            angleFormat = AngleFormat.DMS,
            bearingSystem = BearingSystem.WCB,
            bearingDms = SettingOutDmsInput(30, 0, 0.0),
            horizontalDistance = 100.0,
            orientation = SettingOutOrientationInput(SettingOutOrientationMode.NONE)
        )
        val payloadJson = SettingOutPersistence.serializePayload(
            uiMode = SettingOutSavedMode.POLAR,
            polarInput = polarInput,
            result = SettingOutMath.calculateSettingOutFromPolar(polarInput),
            stationElevation = 0.0,
            notes = "Zero datum peg"
        )
        val record = SavedProjectRecord(
            id = "so-rec-1",
            type = "SETTING_OUT",
            title = "Polar Zero Datum",
            summary = "Polar",
            timestampMillis = 1000L,
            updatedAtMillis = 2000L,
            projectId = "proj-a",
            payloadJson = payloadJson
        )

        val vm = SettingOutViewModel()
        assertTrue(vm.loadSavedRecord(record))

        val loaded = vm.uiState
        assertEquals("so-rec-1", loaded.activeRecordId)
        assertEquals(SettingOutUiMode.POLAR, loaded.uiMode)
        assertEquals("0", loaded.stationEasting)
        assertEquals("0", loaded.stationNorthing)
        assertEquals("0", loaded.stationElevation)
        assertEquals("Zero datum peg", loaded.notes)
        assertEquals("", loaded.targetEasting)
        assertEquals("", loaded.backsightEasting)
        assertFalse(loaded.hasUnsavedChanges)

        vm.updateNotes("Adjusted peg depth")
        assertTrue(vm.uiState.hasUnsavedChanges)

        vm.clearActiveRecordBinding()
        assertNull(vm.uiState.activeRecordId)
        assertFalse(vm.uiState.hasUnsavedChanges)
    }

    @Test
    fun prepareDuplicateDraftStagesCopyWithoutActiveBindingAndBuildsValidatedSavePayload() {
        val coordInput = SettingOutCoordinateInput(
            station = SettingOutStation("S1", 100.0, 200.0),
            target = SettingOutTarget("T1", 130.0, 240.0),
            orientation = SettingOutOrientationInput(SettingOutOrientationMode.NONE)
        )
        val record = SavedProjectRecord(
            id = "so-src",
            type = "SETTING_OUT",
            title = "Anchor Bolt A1",
            summary = "Coordinate",
            timestampMillis = 1000L,
            updatedAtMillis = 2000L,
            projectId = "proj-a",
            payloadJson = SettingOutPersistence.serializePayload(
                uiMode = SettingOutSavedMode.COORDINATE,
                coordinateInput = coordInput,
                result = SettingOutMath.calculateSettingOutFromCoordinates(coordInput)
            )
        )

        val vm = SettingOutViewModel()
        val copyTitle = vm.prepareDuplicateDraft(record)
        assertEquals("Copy of Anchor Bolt A1", copyTitle)
        assertNull(vm.uiState.activeRecordId)

        val validated = vm.buildStrictValidatedPayload(copyTitle!!)
        assertNotNull(validated)
        assertEquals(SettingOutSavedMode.COORDINATE, validated!!.uiMode)
        assertEquals(50.0, validated.result.horizontalDistance, 1e-12)

        assertNull(vm.buildStrictValidatedPayload("   "))
        assertNotNull(vm.uiState.errorMessage)
    }

    @Test
    fun filterAndSortRecordsSupportsProjectScopeSearchModeFilterAndSortOrders() {
        val coordInput = SettingOutCoordinateInput(
            station = SettingOutStation("STN-1", 10.0, 20.0),
            target = SettingOutTarget("ABUT-N", 30.0, 50.0),
            orientation = SettingOutOrientationInput(SettingOutOrientationMode.NONE)
        )
        val polarInput = SettingOutPolarInput(
            station = SettingOutStation("STN-2", 50.0, 60.0),
            targetPointId = "CURB-2",
            angleFormat = AngleFormat.DECIMAL,
            bearingSystem = BearingSystem.WCB,
            bearingDecimal = 90.0,
            horizontalDistance = 25.0,
            orientation = SettingOutOrientationInput(SettingOutOrientationMode.NONE)
        )
        val recA = SavedProjectRecord(
            id = "r1",
            type = "SETTING_OUT",
            title = "Zulu Abutment",
            summary = "",
            timestampMillis = 3000L,
            updatedAtMillis = 4000L,
            projectId = "p1",
            payloadJson = SettingOutPersistence.serializePayload(
                uiMode = SettingOutSavedMode.COORDINATE,
                coordinateInput = coordInput,
                notes = "North bridge bearing"
            )
        )
        val recB = SavedProjectRecord(
            id = "r2",
            type = "SETTING_OUT",
            title = "Alpha Curb",
            summary = "",
            timestampMillis = 5000L,
            updatedAtMillis = 2000L,
            projectId = "p2",
            payloadJson = SettingOutPersistence.serializePayload(
                uiMode = SettingOutSavedMode.POLAR,
                polarInput = polarInput,
                notes = "Kerb offset peg"
            )
        )
        val otherModule = SavedProjectRecord(
            id = "r3",
            type = "LEVELLING",
            title = "Ignore Levelling",
            summary = "",
            timestampMillis = 6000L,
            updatedAtMillis = 6000L,
            projectId = "p1",
            payloadJson = "{}"
        )
        val all = listOf(recA, recB, otherModule)

        val vm = SettingOutViewModel()
        assertEquals(1, vm.filterAndSortRecords(all, projectIdFilter = "p1").size)

        vm.selectModeFilter(SettingOutModeFilter.POLAR)
        assertEquals(listOf("r2"), vm.filterAndSortRecords(all).map { it.id })

        vm.selectModeFilter(SettingOutModeFilter.ALL)
        vm.updateSearchQuery("north bridge")
        assertEquals(listOf("r1"), vm.filterAndSortRecords(all).map { it.id })

        vm.updateSearchQuery("")
        vm.selectSortOption(SettingOutSortOption.NAME_ASC)
        assertEquals(listOf("r2", "r1"), vm.filterAndSortRecords(all).map { it.id })

        vm.selectSortOption(SettingOutSortOption.CREATED_DESC)
        assertEquals(listOf("r2", "r1"), vm.filterAndSortRecords(all).map { it.id })
    }

    @Test
    fun module13IsReadyAndActiveInToolsCatalog() {
        val mod13 = ToolsCatalog.modules.firstOrNull { it.moduleNumber == 13 }
        assertNotNull(mod13)
        assertEquals(ModuleStatus.READY, mod13!!.status)
        assertEquals(ModuleRoute.SETTING_OUT, mod13.route)
        assertTrue(ToolsCatalog.readyModules.any { it.moduleNumber == 13 })
    }
}
