package com.coordova.app.ui.curve

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.CurveChainageReference
import com.coordova.app.domain.surveying.HorizontalCurveInput
import com.coordova.app.domain.surveying.HorizontalCurveMath
import com.coordova.app.domain.surveying.HorizontalCurvePersistence
import com.coordova.app.domain.surveying.HorizontalCurveResult
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException

data class HorizontalCurveUiState(
    val curveName: String = "Highway Curve C-01",
    val radius: String = "300",
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val angleDecimal: String = "36",
    val dmsDeg: String = "36",
    val dmsMin: String = "0",
    val dmsSec: String = "0",
    val chainageReference: CurveChainageReference = CurveChainageReference.PI,
    val referenceChainage: String = "1500.0000",
    val strictRequired: Boolean = false,
    val lastValidInput: HorizontalCurveInput? = null,
    val result: HorizontalCurveResult? = null,
    val errorMessage: String? = null,
    val activeRecordId: String? = null,
    val activeRecordTitle: String? = null,
    val activeRecordProjectId: String? = null,
    val activeRecordCreatedAtMillis: Long? = null,
    val activeRecordUpdatedAtMillis: Long? = null
)

class HorizontalCurveViewModel : ViewModel() {
    var uiState by mutableStateOf(evaluateState(HorizontalCurveUiState(), strictRequired = false))
        private set

    private var hasUserEdited = false
    private var lastAppliedDefaultFormat: AngleFormat? = null

    fun applyDefaults(defaultAngleFormat: AngleFormat) {
        if (!hasUserEdited && uiState.activeRecordId == null && lastAppliedDefaultFormat != defaultAngleFormat) {
            lastAppliedDefaultFormat = defaultAngleFormat
            val next = if (defaultAngleFormat != uiState.angleFormat) {
                convertAngleFields(uiState, defaultAngleFormat)
            } else {
                uiState
            }
            uiState = evaluateState(next, strictRequired = false)
        }
    }

    fun updateCurveName(value: String) {
        hasUserEdited = true
        uiState = evaluateState(uiState.copy(curveName = value, strictRequired = false), strictRequired = false)
    }

    fun updateRadius(value: String) {
        hasUserEdited = true
        uiState = evaluateState(uiState.copy(radius = value, strictRequired = false), strictRequired = false)
    }

    fun updateAngleDecimal(value: String) {
        hasUserEdited = true
        uiState = evaluateState(uiState.copy(angleDecimal = value, strictRequired = false), strictRequired = false)
    }

    fun updateDms(deg: String? = null, min: String? = null, sec: String? = null) {
        hasUserEdited = true
        val updated = uiState.copy(
            dmsDeg = deg ?: uiState.dmsDeg,
            dmsMin = min ?: uiState.dmsMin,
            dmsSec = sec ?: uiState.dmsSec,
            strictRequired = false
        )
        uiState = evaluateState(updated, strictRequired = false)
    }

    fun selectAngleFormat(nextFormat: AngleFormat) {
        hasUserEdited = true
        if (uiState.angleFormat == nextFormat) return
        val converted = convertAngleFields(uiState, nextFormat).copy(strictRequired = false)
        uiState = evaluateState(converted, strictRequired = false)
    }

    fun selectChainageReference(reference: CurveChainageReference) {
        hasUserEdited = true
        uiState = evaluateState(
            uiState.copy(chainageReference = reference, strictRequired = false),
            strictRequired = false
        )
    }

    fun updateReferenceChainage(value: String) {
        hasUserEdited = true
        uiState = evaluateState(
            uiState.copy(referenceChainage = value, strictRequired = false),
            strictRequired = false
        )
    }

    fun calculate() {
        hasUserEdited = true
        uiState = evaluateState(uiState.copy(strictRequired = true), strictRequired = true)
    }

    fun clearInputs() {
        hasUserEdited = true
        uiState = HorizontalCurveUiState(
            curveName = "",
            radius = "",
            angleFormat = uiState.angleFormat,
            angleDecimal = "",
            dmsDeg = "",
            dmsMin = "",
            dmsSec = "",
            chainageReference = uiState.chainageReference,
            referenceChainage = "",
            strictRequired = false,
            lastValidInput = null,
            result = null,
            errorMessage = null,
            activeRecordId = null,
            activeRecordTitle = null,
            activeRecordProjectId = null,
            activeRecordCreatedAtMillis = null,
            activeRecordUpdatedAtMillis = null
        )
    }

    fun resetSample(defaultAngleFormat: AngleFormat = uiState.angleFormat) {
        hasUserEdited = false
        lastAppliedDefaultFormat = defaultAngleFormat
        val sample = HorizontalCurveUiState(
            curveName = "Highway Curve C-01",
            radius = "300",
            angleFormat = defaultAngleFormat,
            angleDecimal = "36",
            dmsDeg = "36",
            dmsMin = "0",
            dmsSec = "0",
            chainageReference = CurveChainageReference.PI,
            referenceChainage = "1500.0000",
            strictRequired = false
        )
        uiState = evaluateState(sample, strictRequired = false)
    }

    fun loadSavedRecord(record: SavedProjectRecord): Boolean {
        val parsed = HorizontalCurvePersistence.deserializePayload(record.payloadJson) ?: return false
        val input = parsed.input
        val restoredTitle = record.title.trim().ifEmpty { parsed.result.curveName }
        hasUserEdited = true

        val radiusText = HorizontalCurvePersistence.formatDoubleExact(input.radius)
        val refChainageText = input.referenceChainage?.let {
            HorizontalCurvePersistence.formatDoubleExact(it)
        } ?: ""

        var angleDecimalText = ""
        var degText = ""
        var minText = ""
        var secText = ""

        if (input.angleFormat == AngleFormat.DMS &&
            input.intersectionAngleDmsDegrees != null &&
            input.intersectionAngleDmsMinutes != null &&
            input.intersectionAngleDmsSeconds != null
        ) {
            degText = input.intersectionAngleDmsDegrees.toString()
            minText = input.intersectionAngleDmsMinutes.toString()
            secText = HorizontalCurvePersistence.formatDoubleExact(input.intersectionAngleDmsSeconds)
            val dec = runCatching {
                SurveyMath.dmsToDecimal(
                    input.intersectionAngleDmsDegrees,
                    input.intersectionAngleDmsMinutes,
                    input.intersectionAngleDmsSeconds,
                    allowNegative = false
                )
            }.getOrNull()
            if (dec != null) {
                angleDecimalText = HorizontalCurvePersistence.formatDoubleExact(dec)
            }
        } else if (input.intersectionAngleDecimal != null) {
            angleDecimalText = HorizontalCurvePersistence.formatDoubleExact(input.intersectionAngleDecimal)
            val dms = SurveyMath.decimalToDms(input.intersectionAngleDecimal, 6)
            degText = dms.degrees.toString()
            minText = dms.minutes.toString()
            secText = HorizontalCurvePersistence.formatDoubleExact(dms.seconds)
        }

        val restored = HorizontalCurveUiState(
            curveName = restoredTitle,
            radius = radiusText,
            angleFormat = input.angleFormat,
            angleDecimal = angleDecimalText,
            dmsDeg = degText,
            dmsMin = minText,
            dmsSec = secText,
            chainageReference = input.chainageReference,
            referenceChainage = refChainageText,
            strictRequired = true,
            activeRecordId = record.id,
            activeRecordTitle = restoredTitle,
            activeRecordProjectId = record.projectId,
            activeRecordCreatedAtMillis = record.timestampMillis,
            activeRecordUpdatedAtMillis = record.updatedAtMillis
        )
        uiState = evaluateState(restored, strictRequired = true)
        return true
    }

    fun markSavedRecord(record: SavedProjectRecord) {
        uiState = uiState.copy(
            curveName = record.title,
            activeRecordId = record.id,
            activeRecordTitle = record.title,
            activeRecordProjectId = record.projectId,
            activeRecordCreatedAtMillis = record.timestampMillis,
            activeRecordUpdatedAtMillis = record.updatedAtMillis
        )
    }

    fun clearActiveRecordBinding() {
        uiState = uiState.copy(
            activeRecordId = null,
            activeRecordTitle = null,
            activeRecordProjectId = null,
            activeRecordCreatedAtMillis = null,
            activeRecordUpdatedAtMillis = null
        )
    }

    fun buildStrictValidatedPayload(): Pair<HorizontalCurveInput, HorizontalCurveResult>? {
        val strictState = evaluateState(uiState.copy(strictRequired = true), strictRequired = true)
        uiState = strictState
        val input = strictState.lastValidInput
        val result = strictState.result
        return if (input != null && result != null) input to result else null
    }

    private fun convertAngleFields(
        state: HorizontalCurveUiState,
        nextFormat: AngleFormat
    ): HorizontalCurveUiState {
        if (nextFormat == AngleFormat.DMS) {
            val raw = state.angleDecimal.trim().toDoubleOrNull()
            if (raw != null && raw.isFinite() && raw > 0.0 && raw < 180.0) {
                val dms = SurveyMath.decimalToDms(raw, 4)
                val secClean = SurveyMath.formatFixedClean(dms.seconds, 4)
                    .trimEnd('0')
                    .trimEnd('.')
                    .ifEmpty { "0" }
                return state.copy(
                    angleFormat = AngleFormat.DMS,
                    dmsDeg = dms.degrees.toString(),
                    dmsMin = dms.minutes.toString(),
                    dmsSec = secClean
                )
            }
            return state.copy(angleFormat = AngleFormat.DMS)
        }

        val d = state.dmsDeg.trim().toIntOrNull()
        val m = state.dmsMin.trim().toIntOrNull()
        val s = state.dmsSec.trim().toDoubleOrNull()
        if (d != null && m != null && s != null) {
            val decResult = runCatching {
                SurveyMath.dmsToDecimal(d, m, s, allowNegative = false)
            }.getOrNull()
            if (decResult != null && decResult.isFinite()) {
                val decClean = SurveyMath.formatFixedClean(decResult, 8)
                    .trimEnd('0')
                    .trimEnd('.')
                    .ifEmpty { "0" }
                return state.copy(
                    angleFormat = AngleFormat.DECIMAL,
                    angleDecimal = decClean
                )
            }
        }
        return state.copy(angleFormat = AngleFormat.DECIMAL)
    }

    private fun isMissingRequiredFields(state: HorizontalCurveUiState): Boolean {
        if (state.radius.trim().isEmpty()) return true
        return when (state.angleFormat) {
            AngleFormat.DECIMAL -> state.angleDecimal.trim().isEmpty()
            AngleFormat.DMS ->
                state.dmsDeg.trim().isEmpty() ||
                    state.dmsMin.trim().isEmpty() ||
                    state.dmsSec.trim().isEmpty()
        }
    }

    private fun evaluateState(
        state: HorizontalCurveUiState,
        strictRequired: Boolean
    ): HorizontalCurveUiState {
        if (!strictRequired && isMissingRequiredFields(state)) {
            return state.copy(lastValidInput = null, result = null, errorMessage = null)
        }

        return try {
            val radiusVal = parseRequiredDouble(state.radius, "Curve radius (R)")
            val refTrimmed = state.referenceChainage.trim()
            val refChainageVal = if (refTrimmed.isEmpty()) {
                null
            } else {
                parseRequiredDouble(refTrimmed, "Reference chainage")
            }

            val input = when (state.angleFormat) {
                AngleFormat.DECIMAL -> {
                    val deltaDec = parseRequiredDouble(state.angleDecimal, "Intersection angle (Δ)")
                    HorizontalCurveInput(
                        curveName = state.curveName,
                        radius = radiusVal,
                        angleFormat = AngleFormat.DECIMAL,
                        intersectionAngleDecimal = deltaDec,
                        chainageReference = state.chainageReference,
                        referenceChainage = refChainageVal
                    )
                }
                AngleFormat.DMS -> {
                    val deg = parseRequiredInt(state.dmsDeg, "Intersection angle degrees")
                    val min = parseRequiredInt(state.dmsMin, "Intersection angle minutes")
                    val sec = parseRequiredDouble(state.dmsSec, "Intersection angle seconds")
                    HorizontalCurveInput(
                        curveName = state.curveName,
                        radius = radiusVal,
                        angleFormat = AngleFormat.DMS,
                        intersectionAngleDmsDegrees = deg,
                        intersectionAngleDmsMinutes = min,
                        intersectionAngleDmsSeconds = sec,
                        chainageReference = state.chainageReference,
                        referenceChainage = refChainageVal
                    )
                }
            }

            val computed = HorizontalCurveMath.calculateHorizontalCurve(input)
            state.copy(lastValidInput = input, result = computed, errorMessage = null)
        } catch (ex: SurveyValidationException) {
            state.copy(lastValidInput = null, result = null, errorMessage = ex.message)
        }
    }

    private fun parseRequiredDouble(raw: String, label: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            throw SurveyValidationException("$label is required.")
        }
        val parsed = trimmed.toDoubleOrNull()
            ?: throw SurveyValidationException("$label must be a valid number.")
        if (!parsed.isFinite()) {
            throw SurveyValidationException("$label must be a finite number.")
        }
        return parsed
    }

    private fun parseRequiredInt(raw: String, label: String): Int {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            throw SurveyValidationException("$label is required.")
        }
        return trimmed.toIntOrNull()
            ?: throw SurveyValidationException("$label must be a whole integer.")
    }
}

