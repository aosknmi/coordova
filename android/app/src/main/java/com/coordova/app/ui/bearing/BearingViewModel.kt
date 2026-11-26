package com.coordova.app.ui.bearing

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.BearingResultRecord
import com.coordova.app.domain.surveying.DmsValue
import com.coordova.app.domain.surveying.Quadrant
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.SurveyValidationException
import java.util.Locale

enum class BearingCalcMode { WCB_TO_QB, QB_TO_WCB, DMS_TO_DD, DD_TO_DMS, NORMALIZE }

data class BearingUiState(
    val mode: BearingCalcMode = BearingCalcMode.WCB_TO_QB,
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val quadrant: Quadrant = Quadrant.NE,
    val decimalInput: String = "",
    val dmsDegrees: String = "",
    val dmsMinutes: String = "",
    val dmsSeconds: String = "",
    val primaryResult: String? = null,
    val secondaryResult: String? = null,
    val lastRecord: BearingResultRecord? = null,
    val errorMessage: String? = null
)

class BearingViewModel : ViewModel() {
    var uiState by mutableStateOf(BearingUiState())
        private set

    fun selectMode(mode: BearingCalcMode) {
        uiState = uiState.copy(
            mode = mode,
            primaryResult = null,
            secondaryResult = null,
            lastRecord = null,
            errorMessage = null
        )
    }

    fun updateState(transform: (BearingUiState) -> BearingUiState) {
        uiState = transform(uiState)
    }

    fun calculate() {
        try {
            when (uiState.mode) {
                BearingCalcMode.WCB_TO_QB -> {
                    val dmsVal = if (uiState.angleFormat == AngleFormat.DMS) readDmsInput(allowNegative = false) else null
                    val raw = if (dmsVal != null) {
                        SurveyMath.dmsToDecimal(
                            dmsVal.degrees,
                            dmsVal.minutes,
                            dmsVal.seconds,
                            allowNegative = false,
                            isNegative = false
                        )
                    } else {
                        parseDouble(uiState.decimalInput, "Angle")
                    }
                    if (raw < 0.0 || raw > 360.0) {
                        throw SurveyValidationException("Whole Circle Bearing must be between 0° and 360°.")
                    }
                    val wcb = SurveyMath.normalizeWcb(raw)
                    val qb = SurveyMath.wcbToQb(wcb)
                    val wcbDms = SurveyMath.decimalToDms(wcb)
                    val primary = qb.formattedDms()
                    uiState = uiState.copy(
                        primaryResult = primary,
                        secondaryResult = "${qb.formattedDecimal()} · WCB ${"%.6f".format(Locale.US, wcb)}°",
                        lastRecord = BearingResultRecord(
                            modeName = uiState.mode.name,
                            label = "WCB → QB Conversion",
                            inputDisplay = dmsVal?.formatted() ?: "${SurveyMath.formatFixedClean(raw, 6)}°",
                            primaryLabel = "Quadrantal Bearing (QB)",
                            primaryValue = primary,
                            decimalDegrees = wcb,
                            normalizedWcbDegrees = wcb,
                            normalizedWcbDms = wcbDms,
                            qb = qb,
                            inputAngleFormat = uiState.angleFormat,
                            rawInputDecimal = raw,
                            inputDms = dmsVal
                        ),
                        errorMessage = null
                    )
                }
                BearingCalcMode.QB_TO_WCB -> {
                    val dmsVal = if (uiState.angleFormat == AngleFormat.DMS) readDmsInput(allowNegative = false) else null
                    val angle = if (dmsVal != null) {
                        SurveyMath.dmsToDecimal(
                            dmsVal.degrees,
                            dmsVal.minutes,
                            dmsVal.seconds,
                            allowNegative = false,
                            isNegative = false
                        )
                    } else {
                        parseDouble(uiState.decimalInput, "Angle")
                    }
                    val wcb = SurveyMath.qbToWcb(uiState.quadrant, angle)
                    val dms = SurveyMath.decimalToDms(wcb)
                    val qb = SurveyMath.wcbToQb(wcb)
                    val primary = dms.formatted()
                    uiState = uiState.copy(
                        primaryResult = primary,
                        secondaryResult = "WCB Decimal: ${"%.6f".format(Locale.US, wcb)}°",
                        lastRecord = BearingResultRecord(
                            modeName = uiState.mode.name,
                            label = "QB → WCB Conversion",
                            inputDisplay = if (dmsVal != null) {
                                "${uiState.quadrant.northSouth} ${dmsVal.formatted()} ${uiState.quadrant.eastWest}"
                            } else {
                                "${uiState.quadrant.northSouth} ${SurveyMath.formatFixedClean(angle, 4)}° ${uiState.quadrant.eastWest}"
                            },
                            primaryLabel = "Whole Circle Bearing (WCB)",
                            primaryValue = primary,
                            decimalDegrees = wcb,
                            normalizedWcbDegrees = wcb,
                            normalizedWcbDms = dms,
                            qb = qb,
                            inputAngleFormat = uiState.angleFormat,
                            rawInputDecimal = angle,
                            inputDms = dmsVal,
                            inputQuadrant = uiState.quadrant
                        ),
                        errorMessage = null
                    )
                }
                BearingCalcMode.DMS_TO_DD -> {
                    val dmsVal = readDmsInput(allowNegative = true)
                    val dec = SurveyMath.dmsToDecimal(
                        dmsVal.degrees,
                        dmsVal.minutes,
                        dmsVal.seconds,
                        allowNegative = true,
                        isNegative = dmsVal.sign < 0
                    )
                    val norm = SurveyMath.normalizeWcb(dec)
                    val primary = "${"%.6f".format(Locale.US, dec)}°"
                    val signPrefix = if (dmsVal.sign < 0) "-" else ""
                    uiState = uiState.copy(
                        primaryResult = primary,
                        secondaryResult = "Normalized WCB: ${"%.6f".format(Locale.US, norm)}°",
                        lastRecord = BearingResultRecord(
                            modeName = uiState.mode.name,
                            label = "DMS → Decimal Conversion",
                            inputDisplay = "$signPrefix${dmsVal.degrees}° ${dmsVal.minutes}' ${dmsVal.seconds}\"",
                            primaryLabel = "Decimal Degrees",
                            primaryValue = primary,
                            decimalDegrees = dec,
                            normalizedWcbDegrees = norm,
                            normalizedWcbDms = SurveyMath.decimalToDms(norm),
                            qb = SurveyMath.wcbToQb(norm),
                            inputAngleFormat = AngleFormat.DMS,
                            rawInputDecimal = dec,
                            inputDms = dmsVal
                        ),
                        errorMessage = null
                    )
                }
                BearingCalcMode.DD_TO_DMS -> {
                    val dec = parseDouble(uiState.decimalInput, "Decimal degrees")
                    val dms = SurveyMath.decimalToDms(dec)
                    val norm = SurveyMath.normalizeWcb(dec)
                    val primary = dms.formatted()
                    uiState = uiState.copy(
                        primaryResult = primary,
                        secondaryResult = "Normalized WCB: ${SurveyMath.decimalToDms(norm).formatted()}",
                        lastRecord = BearingResultRecord(
                            modeName = uiState.mode.name,
                            label = "Decimal → DMS Conversion",
                            inputDisplay = "${SurveyMath.formatFixedClean(dec, 6)}°",
                            primaryLabel = "Degrees, Minutes, Seconds (DMS)",
                            primaryValue = primary,
                            decimalDegrees = dec,
                            normalizedWcbDegrees = norm,
                            normalizedWcbDms = SurveyMath.decimalToDms(norm),
                            qb = SurveyMath.wcbToQb(norm),
                            inputAngleFormat = AngleFormat.DECIMAL,
                            rawInputDecimal = dec
                        ),
                        errorMessage = null
                    )
                }
                BearingCalcMode.NORMALIZE -> {
                    val dmsVal = if (uiState.angleFormat == AngleFormat.DMS) readDmsInput(allowNegative = true) else null
                    val raw = if (dmsVal != null) {
                        SurveyMath.dmsToDecimal(
                            dmsVal.degrees,
                            dmsVal.minutes,
                            dmsVal.seconds,
                            allowNegative = true,
                            isNegative = dmsVal.sign < 0
                        )
                    } else {
                        parseDouble(uiState.decimalInput, "Angle")
                    }
                    val norm = SurveyMath.normalizeWcb(raw)
                    val normDms = SurveyMath.decimalToDms(norm)
                    val qb = SurveyMath.wcbToQb(norm)
                    val primary = "${"%.6f".format(Locale.US, norm)}°"
                    val signPrefix = if (dmsVal != null && dmsVal.sign < 0) "-" else ""
                    uiState = uiState.copy(
                        primaryResult = primary,
                        secondaryResult = "${normDms.formatted()} · ${qb.formattedDms()}",
                        lastRecord = BearingResultRecord(
                            modeName = uiState.mode.name,
                            label = "Bearing Normalization (0°–360°)",
                            inputDisplay = if (dmsVal != null) {
                                "$signPrefix${dmsVal.degrees}° ${dmsVal.minutes}' ${dmsVal.seconds}\""
                            } else {
                                "${SurveyMath.formatFixedClean(raw, 6)}°"
                            },
                            primaryLabel = "Normalized Bearing (0°–360°)",
                            primaryValue = primary,
                            decimalDegrees = norm,
                            normalizedWcbDegrees = norm,
                            normalizedWcbDms = normDms,
                            qb = qb,
                            inputAngleFormat = uiState.angleFormat,
                            rawInputDecimal = raw,
                            inputDms = dmsVal
                        ),
                        errorMessage = null
                    )
                }
            }
        } catch (ex: SurveyValidationException) {
            uiState = uiState.copy(
                primaryResult = null,
                secondaryResult = null,
                lastRecord = null,
                errorMessage = ex.message
            )
        }
    }

    fun loadSavedRecord(rec: BearingResultRecord, defaultAngleFormat: AngleFormat = AngleFormat.DECIMAL) {
        val parsedMode = runCatching { BearingCalcMode.valueOf(rec.modeName) }.getOrDefault(BearingCalcMode.WCB_TO_QB)
        val legacyDms = tryParseDmsString(rec.inputDisplay)
        val legacyDec = tryParseDecimalString(rec.inputDisplay)
        val legacyQb = tryParseLegacyQbDisplay(rec.inputDisplay)

        val normWcb = SurveyMath.normalizeWcb(
            if (rec.normalizedWcbDegrees.isFinite()) rec.normalizedWcbDegrees else rec.decimalDegrees
        )

        uiState = when (parsedMode) {
            BearingCalcMode.DMS_TO_DD -> {
                val rawDec = rec.rawInputDecimal ?: rec.decimalDegrees
                val dms = rec.inputDms ?: legacyDms ?: SurveyMath.decimalToDms(rawDec)
                val (degStr, minStr, secStr) = formatDmsFields(dms)
                BearingUiState(
                    mode = parsedMode,
                    angleFormat = AngleFormat.DMS,
                    quadrant = rec.qb.quadrant,
                    decimalInput = "",
                    dmsDegrees = degStr,
                    dmsMinutes = minStr,
                    dmsSeconds = secStr,
                    primaryResult = rec.primaryValue.ifEmpty { "${SurveyMath.formatFixedClean(rawDec, 6)}°" },
                    secondaryResult = "Normalized WCB: ${SurveyMath.formatFixedClean(normWcb, 6)}°",
                    lastRecord = rec,
                    errorMessage = null
                )
            }
            BearingCalcMode.DD_TO_DMS -> {
                val rawDec = rec.rawInputDecimal ?: rec.decimalDegrees
                BearingUiState(
                    mode = parsedMode,
                    angleFormat = AngleFormat.DECIMAL,
                    quadrant = rec.qb.quadrant,
                    decimalInput = SurveyMath.formatFixedClean(rawDec, 6),
                    primaryResult = rec.primaryValue.ifEmpty { SurveyMath.decimalToDms(rawDec).formatted() },
                    secondaryResult = "Normalized WCB: ${SurveyMath.decimalToDms(normWcb).formatted()}",
                    lastRecord = rec,
                    errorMessage = null
                )
            }
            BearingCalcMode.QB_TO_WCB -> {
                val restoredQuad = rec.inputQuadrant ?: legacyQb?.first ?: rec.qb.quadrant
                val fmt = rec.inputAngleFormat
                    ?: if (legacyQb?.third != null) AngleFormat.DMS else defaultAngleFormat
                val rawAngle = rec.rawInputDecimal
                    ?: legacyQb?.second
                    ?: quadrantalAngleFromWcb(normWcb, restoredQuad)
                val dms = rec.inputDms ?: legacyQb?.third ?: SurveyMath.decimalToDms(rawAngle)
                val (degStr, minStr, secStr) = if (fmt == AngleFormat.DMS) formatDmsFields(dms) else Triple("", "", "")
                BearingUiState(
                    mode = parsedMode,
                    angleFormat = fmt,
                    quadrant = restoredQuad,
                    decimalInput = if (fmt == AngleFormat.DECIMAL) SurveyMath.formatFixedClean(rawAngle, 6) else "",
                    dmsDegrees = degStr,
                    dmsMinutes = minStr,
                    dmsSeconds = secStr,
                    primaryResult = rec.primaryValue.ifEmpty { rec.normalizedWcbDms.formatted() },
                    secondaryResult = "WCB Decimal: ${SurveyMath.formatFixedClean(normWcb, 6)}°",
                    lastRecord = rec,
                    errorMessage = null
                )
            }
            BearingCalcMode.NORMALIZE -> {
                val rawVal = rec.rawInputDecimal ?: legacyDec ?: rec.decimalDegrees
                val fmt = rec.inputAngleFormat
                    ?: if (legacyDms != null) AngleFormat.DMS else if (legacyDec != null) AngleFormat.DECIMAL else defaultAngleFormat
                val dms = rec.inputDms ?: legacyDms ?: SurveyMath.decimalToDms(rawVal)
                val (degStr, minStr, secStr) = if (fmt == AngleFormat.DMS) formatDmsFields(dms) else Triple("", "", "")
                BearingUiState(
                    mode = parsedMode,
                    angleFormat = fmt,
                    quadrant = rec.qb.quadrant,
                    decimalInput = if (fmt == AngleFormat.DECIMAL) SurveyMath.formatFixedClean(rawVal, 6) else "",
                    dmsDegrees = degStr,
                    dmsMinutes = minStr,
                    dmsSeconds = secStr,
                    primaryResult = rec.primaryValue.ifEmpty { "${SurveyMath.formatFixedClean(normWcb, 6)}°" },
                    secondaryResult = "${rec.normalizedWcbDms.formatted()} · ${rec.qb.formattedDms()}",
                    lastRecord = rec,
                    errorMessage = null
                )
            }
            BearingCalcMode.WCB_TO_QB -> {
                val rawWcb = rec.rawInputDecimal ?: legacyDec ?: normWcb
                val fmt = rec.inputAngleFormat
                    ?: if (legacyDms != null) AngleFormat.DMS else if (legacyDec != null) AngleFormat.DECIMAL else defaultAngleFormat
                val dms = rec.inputDms ?: legacyDms ?: SurveyMath.decimalToDms(rawWcb)
                val (degStr, minStr, secStr) = if (fmt == AngleFormat.DMS) formatDmsFields(dms) else Triple("", "", "")
                BearingUiState(
                    mode = parsedMode,
                    angleFormat = fmt,
                    quadrant = rec.qb.quadrant,
                    decimalInput = if (fmt == AngleFormat.DECIMAL) SurveyMath.formatFixedClean(rawWcb, 6) else "",
                    dmsDegrees = degStr,
                    dmsMinutes = minStr,
                    dmsSeconds = secStr,
                    primaryResult = rec.primaryValue.ifEmpty { rec.qb.formattedDms() },
                    secondaryResult = "${rec.qb.formattedDecimal()} · WCB ${SurveyMath.formatFixedClean(normWcb, 6)}°",
                    lastRecord = rec,
                    errorMessage = null
                )
            }
        }
    }

    fun applyDefaults(angleFormat: AngleFormat) {
        if (uiState.lastRecord == null && uiState.decimalInput.isEmpty() && uiState.dmsDegrees.isEmpty()) {
            uiState = uiState.copy(angleFormat = angleFormat)
        }
    }

    fun reset() {
        uiState = BearingUiState(mode = uiState.mode)
    }

    private fun readDmsInput(allowNegative: Boolean): DmsValue {
        val rawDegText = uiState.dmsDegrees.trim()
        val d = parseInt(uiState.dmsDegrees, "Degrees")
        val m = parseInt(uiState.dmsMinutes, "Minutes")
        val s = parseDouble(uiState.dmsSeconds, "Seconds")
        val isNeg = allowNegative && (rawDegText.startsWith("-") || d < 0)
        // Validate via SurveyMath first
        SurveyMath.dmsToDecimal(d, m, s, allowNegative = allowNegative, isNegative = isNeg)
        val hasNonZero = d != 0 || m != 0 || s != 0.0
        return DmsValue(
            sign = if (isNeg && hasNonZero) -1 else 1,
            degrees = kotlin.math.abs(d),
            minutes = m,
            seconds = s
        )
    }

    private fun formatDmsFields(dms: DmsValue): Triple<String, String, String> {
        val prefix = if (dms.sign < 0) "-" else ""
        val secClean = SurveyMath.formatFixedClean(dms.seconds, 4).trimEnd('0').trimEnd('.').ifEmpty { "0" }
        return Triple("$prefix${dms.degrees}", dms.minutes.toString(), secClean)
    }

    private fun tryParseDmsString(raw: String): DmsValue? {
        val match = Regex("""^(-?)(\d+)\s*°\s*(\d+)\s*'\s*(\d+(?:\.\d+)?)\s*"$""").matchEntire(raw.trim()) ?: return null
        val isNeg = match.groupValues[1] == "-"
        val d = match.groupValues[2].toIntOrNull() ?: return null
        val m = match.groupValues[3].toIntOrNull() ?: return null
        val s = match.groupValues[4].toDoubleOrNull() ?: return null
        val hasNonZero = d > 0 || m > 0 || s > 0.0
        return DmsValue(sign = if (isNeg && hasNonZero) -1 else 1, degrees = d, minutes = m, seconds = s)
    }

    private fun tryParseDecimalString(raw: String): Double? {
        val cleaned = raw.trim().removeSuffix("°").trim()
        return if (Regex("""^[-+]?\d+(?:\.\d+)?$""").matches(cleaned)) cleaned.toDoubleOrNull() else null
    }

    private fun tryParseLegacyQbDisplay(raw: String): Triple<Quadrant, Double, DmsValue?>? {
        val match = Regex("""^([NS])\s+(.+?)\s+([EW])$""", RegexOption.IGNORE_CASE).matchEntire(raw.trim()) ?: return null
        val code = match.groupValues[1].uppercase() + match.groupValues[3].uppercase()
        val quadrant = runCatching { Quadrant.valueOf(code) }.getOrNull() ?: return null
        val body = match.groupValues[2].trim()
        val dms = tryParseDmsString(body)
        if (dms != null) {
            val angle = dms.degrees + dms.minutes / 60.0 + dms.seconds / 3600.0
            return Triple(quadrant, angle, dms)
        }
        val dec = tryParseDecimalString(body) ?: return null
        return Triple(quadrant, dec, null)
    }

    private fun quadrantalAngleFromWcb(wcbDegrees: Double, quadrant: Quadrant): Double {
        val wcb = SurveyMath.normalizeWcb(wcbDegrees)
        return when (quadrant) {
            Quadrant.NE -> wcb.coerceIn(0.0, 90.0)
            Quadrant.SE -> (180.0 - wcb).coerceIn(0.0, 90.0)
            Quadrant.SW -> (wcb - 180.0).coerceIn(0.0, 90.0)
            Quadrant.NW -> (360.0 - wcb).coerceIn(0.0, 90.0)
        }
    }

    private fun parseDouble(raw: String, label: String): Double {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toDoubleOrNull() ?: throw SurveyValidationException("$label must be a valid number.")
    }

    private fun parseInt(raw: String, label: String): Int {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) throw SurveyValidationException("$label is required.")
        return trimmed.toIntOrNull() ?: throw SurveyValidationException("$label must be a whole integer.")
    }
}
