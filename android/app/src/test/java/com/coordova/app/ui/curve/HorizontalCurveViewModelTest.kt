package com.coordova.app.ui.curve

import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.CurveChainageReference
import com.coordova.app.domain.surveying.HorizontalCurveInput
import com.coordova.app.domain.surveying.HorizontalCurveMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HorizontalCurveViewModelTest {

    @Test
    fun initialStateLoadsAndComputesVerifiedTextbookSample() {
        val vm = HorizontalCurveViewModel()
        val state = vm.uiState

        assertEquals("Highway Curve C-01", state.curveName)
        assertEquals("300", state.radius)
        assertEquals("36", state.angleDecimal)
        assertEquals(CurveChainageReference.PI, state.chainageReference)
        assertNull(state.errorMessage)
        assertNotNull(state.result)

        val direct = HorizontalCurveMath.calculateHorizontalCurve(
            HorizontalCurveInput(
                curveName = "Highway Curve C-01",
                radius = 300.0,
                angleFormat = AngleFormat.DECIMAL,
                intersectionAngleDecimal = 36.0,
                chainageReference = CurveChainageReference.PI,
                referenceChainage = 1500.0
            )
        )
        assertEquals(direct.tangentLength, state.result!!.tangentLength, 1e-12)
        assertEquals(direct.curveLength, state.result!!.curveLength, 1e-12)
        assertEquals(direct.longChord, state.result!!.longChord, 1e-12)
        assertEquals(direct.externalDistance, state.result!!.externalDistance, 1e-12)
        assertEquals(direct.middleOrdinate, state.result!!.middleOrdinate, 1e-12)
        assertEquals(direct.chainages, state.result!!.chainages)
    }

    @Test
    fun decimalAndDmsSwitchingPreservesNumericalEquivalence() {
        val vm = HorizontalCurveViewModel()
        vm.updateAngleDecimal("42.5")
        val decT = vm.uiState.result!!.tangentLength

        vm.selectAngleFormat(AngleFormat.DMS)
        assertEquals(AngleFormat.DMS, vm.uiState.angleFormat)
        assertEquals("42", vm.uiState.dmsDeg)
        assertEquals("30", vm.uiState.dmsMin)
        assertEquals("0", vm.uiState.dmsSec)
        assertNull(vm.uiState.errorMessage)
        assertEquals(decT, vm.uiState.result!!.tangentLength, 1e-12)

        vm.selectAngleFormat(AngleFormat.DECIMAL)
        assertEquals(AngleFormat.DECIMAL, vm.uiState.angleFormat)
        assertEquals("42.5", vm.uiState.angleDecimal)
        assertEquals(decT, vm.uiState.result!!.tangentLength, 1e-12)
    }

    @Test
    fun supportsPiPcPtAndOmittedChainageModes() {
        val vm = HorizontalCurveViewModel()

        vm.selectChainageReference(CurveChainageReference.PC)
        vm.updateReferenceChainage("1000")
        assertNotNull(vm.uiState.result?.chainages)
        assertEquals(1000.0, vm.uiState.result!!.chainages!!.pcChainage, 1e-12)

        vm.selectChainageReference(CurveChainageReference.PT)
        vm.updateReferenceChainage("2000")
        assertNotNull(vm.uiState.result?.chainages)
        assertEquals(2000.0, vm.uiState.result!!.chainages!!.ptChainage, 1e-12)

        vm.updateReferenceChainage("")
        assertNull(vm.uiState.errorMessage)
        assertNotNull(vm.uiState.result)
        assertNull(vm.uiState.result!!.chainages)
    }

    @Test
    fun invalidInputsClearStaleResultsAndClearPlusResetWorkCleanly() {
        val vm = HorizontalCurveViewModel()

        // Invalid radius clears result
        vm.updateRadius("-10")
        assertNull(vm.uiState.result)
        assertNotNull(vm.uiState.errorMessage)
        assertTrue(vm.uiState.errorMessage!!.contains("greater than 0"))

        // Clear keeps selected format/reference, resets result & error
        vm.clearInputs()
        assertEquals("", vm.uiState.radius)
        assertEquals("", vm.uiState.angleDecimal)
        assertNull(vm.uiState.result)
        assertNull(vm.uiState.errorMessage)

        // Pressing Calculate on cleared form shows required validation message
        vm.calculate()
        assertNull(vm.uiState.result)
        assertNotNull(vm.uiState.errorMessage)

        // Reset restores working sample curve
        vm.resetSample(AngleFormat.DECIMAL)
        assertNotNull(vm.uiState.result)
        assertNull(vm.uiState.errorMessage)
        assertEquals("300", vm.uiState.radius)
    }

    @Test
    fun applyDefaultsHonorsPreferencesBeforeUserEdit() {
        val vm = HorizontalCurveViewModel()
        vm.applyDefaults(AngleFormat.DMS)
        assertEquals(AngleFormat.DMS, vm.uiState.angleFormat)
        assertEquals("36", vm.uiState.dmsDeg)
        assertEquals("0", vm.uiState.dmsMin)
        assertNotNull(vm.uiState.result)

        // Once user edits, subsequent preference updates shouldn't clobber active work
        vm.updateRadius("250")
        vm.applyDefaults(AngleFormat.DECIMAL)
        assertEquals(AngleFormat.DMS, vm.uiState.angleFormat)
        assertEquals("250", vm.uiState.radius)
    }

    @Test
    fun savedRecordRestorationPreservesExactDoubleInputsAndPreventsDefaultClobbering() {
        val exactInput = HorizontalCurveInput(
            curveName = "Restored Curve R-09",
            radius = 275.987654321,
            angleFormat = AngleFormat.DECIMAL,
            intersectionAngleDecimal = 36.123456789,
            chainageReference = CurveChainageReference.PC,
            referenceChainage = 5120.00012345
        )
        val expectedResult = HorizontalCurveMath.calculateHorizontalCurve(exactInput)
        val savedRecord = com.coordova.app.data.local.SavedProjectRecord(
            id = "hc-test-1",
            type = "HORIZONTAL_CURVE",
            title = "Restored Curve R-09",
            summary = com.coordova.app.domain.surveying.HorizontalCurvePersistence.formatCurveSummary(expectedResult),
            timestampMillis = 1_700_000_000_000L,
            updatedAtMillis = 1_700_000_500_000L,
            payloadJson = com.coordova.app.domain.surveying.HorizontalCurvePersistence.serializePayload(
                exactInput,
                expectedResult
            ),
            projectId = "proj-custom"
        )

        val vm = HorizontalCurveViewModel()
        val loaded = vm.loadSavedRecord(savedRecord)
        assertTrue(loaded)

        // Restored string inputs keep full Double precision
        assertEquals("Restored Curve R-09", vm.uiState.curveName)
        assertEquals("275.987654321", vm.uiState.radius)
        assertEquals("36.123456789", vm.uiState.angleDecimal)
        assertEquals("5120.00012345", vm.uiState.referenceChainage)
        assertEquals(CurveChainageReference.PC, vm.uiState.chainageReference)
        assertEquals("hc-test-1", vm.uiState.activeRecordId)
        assertEquals("proj-custom", vm.uiState.activeRecordProjectId)
        assertEquals(1_700_000_000_000L, vm.uiState.activeRecordCreatedAtMillis)
        assertEquals(1_700_000_500_000L, vm.uiState.activeRecordUpdatedAtMillis)

        // Subsequent applyDefaults call must not overwrite restored record format
        vm.applyDefaults(AngleFormat.DMS)
        assertEquals(AngleFormat.DECIMAL, vm.uiState.angleFormat)

        // Strict payload matches math engine
        val payload = vm.buildStrictValidatedPayload()
        assertNotNull(payload)
        assertEquals(expectedResult.tangentLength, payload!!.second.tangentLength, 1e-12)

        // Detach clears record binding without clearing inputs; Clear clears both
        vm.clearActiveRecordBinding()
        assertNull(vm.uiState.activeRecordId)
        assertEquals("275.987654321", vm.uiState.radius)

        vm.markSavedRecord(savedRecord)
        assertEquals("hc-test-1", vm.uiState.activeRecordId)

        vm.clearInputs()
        assertNull(vm.uiState.activeRecordId)
        assertEquals("", vm.uiState.radius)
    }
}

