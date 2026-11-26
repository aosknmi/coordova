package com.coordova.app.ui.levelling

import com.coordova.app.domain.surveying.LevellingClosureStatus
import com.coordova.app.domain.surveying.LevellingMethod
import com.coordova.app.domain.surveying.LevellingObservationType
import com.coordova.app.domain.surveying.LevellingUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LevellingViewModelTest {

    @Test
    fun initialSampleLoadsAndComputesIdenticallyForHiAndRiseAndFall() {
        val vm = LevellingViewModel()
        val hiState = vm.uiState

        assertEquals(LevellingMethod.HI, hiState.method)
        assertEquals(LevellingUnit.METRES, hiState.unit)
        assertNull(hiState.errorMessage)
        assertNotNull(hiState.result)
        assertEquals(2, hiState.result!!.setupCount)
        assertEquals(5, hiState.result!!.groundPointCount)
        assertTrue(hiState.result!!.arithmeticCheck.passed)
        assertEquals(LevellingClosureStatus.WITHIN_TOLERANCE, hiState.result!!.closure.closureStatus)

        vm.selectMethod(LevellingMethod.RISE_AND_FALL)
        val rfState = vm.uiState
        assertEquals(LevellingMethod.RISE_AND_FALL, rfState.method)
        assertNotNull(rfState.result)
        assertNotNull(rfState.result!!.arithmeticCheck.sumRises)
        assertNotNull(rfState.result!!.arithmeticCheck.sumFalls)
        assertTrue(rfState.result!!.arithmeticCheck.passed)

        // Exact RL agreement between HI and Rise & Fall
        for (i in hiState.result!!.points.indices) {
            assertEquals(
                hiState.result!!.points[i].reducedLevel,
                rfState.result!!.points[i].reducedLevel,
                1e-12
            )
        }
    }

    @Test
    fun addTurningPointSetupAndRowEditsKeepSingleUnifiedGroundPoints() {
        val vm = LevellingViewModel()
        vm.clearObservations()
        assertEquals(0, vm.uiState.rows.size)
        assertNull(vm.uiState.result)
        assertNull(vm.uiState.errorMessage)

        vm.updateStartingRl("50.000")
        vm.addTurningPointAndSetup()
        assertEquals(3, vm.uiState.rows.size)

        val bs1Id = vm.uiState.rows[0].id
        val fs1Id = vm.uiState.rows[1].id
        val bs2Id = vm.uiState.rows[2].id
        vm.updateRow(bs1Id, staffReading = "1.500")
        vm.updateRow(fs1Id, staffReading = "1.000")
        vm.updateRow(bs2Id, staffReading = "2.000")

        vm.appendRow(LevellingObservationType.FS)
        val fsEndId = vm.uiState.rows.last().id
        vm.updateRow(fsEndId, pointId = "BM2", staffReading = "1.400")

        vm.calculate()
        val res = vm.uiState.result
        assertNull(vm.uiState.errorMessage)
        assertNotNull(res)
        assertEquals(2, res!!.setupCount)
        // BM1, TP1, BM2 (TP1 appears once as a unique ground point)
        assertEquals(3, res.groundPointCount)
        assertEquals("TP1", res.points[1].pointId)
        assertTrue(res.points[1].isTurningPoint)
    }

    @Test
    fun validationRejectsNegativeReadingAndClearResetBehaveCleanly() {
        val vm = LevellingViewModel()
        val firstIsId = vm.uiState.rows[1].id
        vm.updateRow(firstIsId, staffReading = "-0.100")

        assertNull(vm.uiState.result)
        assertNotNull(vm.uiState.errorMessage)
        assertTrue(vm.uiState.fieldErrors.containsKey("row:$firstIsId:staffReading"))

        vm.resetSample()
        assertNotNull(vm.uiState.result)
        assertNull(vm.uiState.errorMessage)

        vm.clearObservations()
        assertEquals(0, vm.uiState.rows.size)
        assertNull(vm.uiState.result)
        assertNull(vm.uiState.errorMessage)

        vm.calculate()
        assertNull(vm.uiState.result)
        assertNotNull(vm.uiState.errorMessage)
    }

    @Test
    fun closureAndAdjustmentHandleOpenRunToleranceNotSpecifiedAndWarnings() {
        val vm = LevellingViewModel()

        // Open run when known closing RL is cleared
        vm.updateKnownClosingRl("")
        assertEquals(LevellingClosureStatus.OPEN_RUN, vm.uiState.result!!.closure.closureStatus)
        assertFalse(vm.uiState.result!!.closure.isClosedRun)

        // Open run refuses adjustment while keeping base RLs visible
        vm.selectAdjustmentMethod(LevellingAdjustmentMode.PROPORTIONAL_DISTANCE)
        assertNotNull(vm.uiState.result)
        assertNull(vm.uiState.result!!.adjustment)
        assertNotNull(vm.uiState.adjustmentError)

        // Restore known closing RL and verify Proportional Distance Adjustment succeeds
        vm.updateKnownClosingRl("100.500")
        assertNull(vm.uiState.adjustmentError)
        assertNotNull(vm.uiState.result!!.adjustment)
        assertTrue(vm.uiState.result!!.adjustment!!.adjustmentVerified)

        // Clear IS chainage/sight distance -> triggers IS_ADJUSTED_BY_SETUP_HI warning
        val isRowId = vm.uiState.rows[1].id
        vm.updateRow(isRowId, chainage = "", sightDistance = "")
        val warnings = vm.uiState.result!!.adjustment!!.warnings
        assertTrue(warnings.any { it.code == "IS_ADJUSTED_BY_SETUP_HI" })

        // Switch tolerance mode to NONE -> TOLERANCE_NOT_SPECIFIED
        vm.selectToleranceMode(LevellingToleranceMode.NONE)
        assertEquals(
            LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED,
            vm.uiState.result!!.closure.closureStatus
        )
        assertNull(vm.uiState.result!!.closure.isWithinTolerance)
    }

    @Test
    fun loadSavedRecordRestoresExactInputsTracksDirtyStateAndDetachesCleanly() {
        val input = com.coordova.app.domain.surveying.LevellingInput(
            runName = "Saved Corridor Run",
            method = LevellingMethod.RISE_AND_FALL,
            unit = LevellingUnit.FEET,
            benchmarkId = "BM-7",
            startingRl = 212.3456789,
            knownClosingRl = 213.0,
            observations = listOf(
                com.coordova.app.domain.surveying.LevellingObservation(
                    "BM-7",
                    LevellingObservationType.BS,
                    4.1234567,
                    chainage = 0.0
                ),
                com.coordova.app.domain.surveying.LevellingObservation(
                    "BM-8",
                    LevellingObservationType.FS,
                    3.4691358,
                    chainage = 150.25
                )
            ),
            adjustmentMethod = com.coordova.app.domain.surveying.LevellingAdjustmentMethod.EQUAL_STATION
        )
        val base = com.coordova.app.domain.surveying.LevellingMath.calculateLevelling(input.copy(adjustmentMethod = null))
        val adj = com.coordova.app.domain.surveying.LevellingMath.adjustLevelling(
            base,
            com.coordova.app.domain.surveying.LevellingAdjustmentMethod.EQUAL_STATION,
            1e-6
        )
        val res = base.copy(adjustment = adj)
        val json = com.coordova.app.domain.surveying.LevellingPersistence.serializePayload(input, res, 1e-6)
        val savedRecord = com.coordova.app.data.local.SavedProjectRecord(
            id = "lvl-test-1",
            type = "LEVELLING",
            title = "Saved Corridor Run",
            summary = "summary",
            timestampMillis = 1000L,
            updatedAtMillis = 2000L,
            payloadJson = json,
            projectId = "proj-2"
        )

        val vm = LevellingViewModel()
        assertTrue(vm.loadSavedRecord(savedRecord))
        assertEquals("lvl-test-1", vm.uiState.activeRecordId)
        assertEquals("proj-2", vm.uiState.activeRecordProjectId)
        assertEquals("212.3456789", vm.uiState.startingRl)
        assertEquals("4.1234567", vm.uiState.rows[0].staffReading)
        assertEquals(LevellingMethod.RISE_AND_FALL, vm.uiState.method)
        assertEquals(LevellingUnit.FEET, vm.uiState.unit)
        assertFalse(vm.uiState.hasUnsavedChanges)

        // Modifying a field triggers hasUnsavedChanges
        vm.updateStartingRl("215.0")
        assertTrue(vm.uiState.hasUnsavedChanges)

        // Mark saved updates baseline and clears dirty flag
        val updatedRec = savedRecord.copy(title = "Saved Corridor Run v2", updatedAtMillis = 3000L)
        vm.markSavedRecord(updatedRec)
        assertEquals("Saved Corridor Run v2", vm.uiState.activeRecordTitle)
        assertFalse(vm.uiState.hasUnsavedChanges)

        // Strict payload builder includes adjustment and custom tolerance
        val built = vm.buildStrictValidatedPayload("Custom Export Name")
        assertNotNull(built)
        assertEquals("Custom Export Name", built!!.first.runName)
        assertEquals(215.0, built.first.startingRl, 1e-12)

        // Detach resets binding
        vm.clearActiveRecordBinding()
        assertNull(vm.uiState.activeRecordId)
        assertFalse(vm.uiState.hasUnsavedChanges)
    }
}
