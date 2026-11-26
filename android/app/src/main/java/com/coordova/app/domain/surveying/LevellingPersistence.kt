package com.coordova.app.domain.surveying

import java.math.BigDecimal

data class LevellingPersistedPayload(
    val input: LevellingInput,
    val result: LevellingResult,
    val adjustmentTolerance: Double? = null
)

/**
 * Pure Kotlin serialization, normalization, and recovery utilities for Module 12
 * (Levelling Computation). Uses no Android framework or org.json classes so full
 * round-trip, Double-precision, and validation tests execute cleanly in standard
 * JVM unit tests as well as on Android devices.
 */
object LevellingPersistence {
    fun formatDoubleExact(value: Double): String {
        if (!value.isFinite()) return ""
        if (value == 0.0) return "0"
        return BigDecimal.valueOf(value).stripTrailingZeros().toPlainString()
    }

    fun formatLevellingSummary(
        result: LevellingResult,
        coordPrecision: Int = 4,
        distancePrecision: Int = 3
    ): String {
        val unitSym = result.unit.symbol
        val methodLabel = if (result.method == LevellingMethod.RISE_AND_FALL) "Rise & Fall" else "HI"
        val base = "$methodLabel · ${result.setupCount} setups · ${result.groundPointCount} pts · " +
            "Close ${SurveyMath.formatFixedClean(result.closure.computedClosingRl, coordPrecision)} $unitSym"
        val closureText = when (result.closure.closureStatus) {
            LevellingClosureStatus.OPEN_RUN -> "Open Run"
            else -> {
                val err = result.closure.closingError
                val errText = if (err != null) {
                    " (${SurveyMath.formatSignedFixed(err, coordPrecision)} $unitSym)"
                } else ""
                "${result.closure.closureStatus.name}$errText"
            }
        }
        val adjText = result.adjustment?.let { adj ->
            " · Adj ${SurveyMath.formatFixedClean(adj.adjustedClosingRl, coordPrecision)} $unitSym"
        } ?: ""
        val distText = result.totalComputedDistance?.let { d ->
            " · ${SurveyMath.formatFixedClean(d, distancePrecision)} $unitSym"
        } ?: ""
        return "$base · $closureText$adjText$distText"
    }

    fun serializePayload(
        input: LevellingInput,
        result: LevellingResult? = null,
        adjustmentTolerance: Double? = null
    ): String {
        val cleanName = input.runName.trim().ifEmpty {
            result?.runName?.trim()?.ifEmpty { "Levelling Computation" } ?: "Levelling Computation"
        }
        val effectiveAdjTol = adjustmentTolerance?.takeIf { it.isFinite() && it >= 0.0 }
            ?: result?.adjustment?.tolerance?.takeIf { it.isFinite() && it >= 0.0 }

        val sb = StringBuilder(768)
        sb.append('{')
        sb.append("\"schemaVersion\":1,")
        sb.append("\"adjustmentTolerance\":")
        if (effectiveAdjTol != null) sb.append(jsonDouble(effectiveAdjTol)) else sb.append("null")
        sb.append(",\"input\":{")
        sb.append("\"runName\":").append(jsonString(cleanName)).append(',')
        sb.append("\"method\":").append(jsonString(input.method.name)).append(',')
        sb.append("\"unit\":").append(jsonString(input.unit.name)).append(',')
        sb.append("\"benchmarkId\":").append(jsonString(input.benchmarkId.trim())).append(',')
        sb.append("\"benchmarkDescription\":")
        appendNullableString(sb, input.benchmarkDescription?.trim()?.takeIf { it.isNotEmpty() })
        sb.append(',')
        sb.append("\"startingRl\":").append(jsonDouble(input.startingRl)).append(',')
        sb.append("\"knownClosingRl\":")
        appendNullableDouble(sb, input.knownClosingRl)
        sb.append(',')
        sb.append("\"closingBenchmarkId\":")
        appendNullableString(sb, input.closingBenchmarkId?.trim()?.takeIf { it.isNotEmpty() })
        sb.append(',')
        sb.append("\"totalLevellingLength\":")
        appendNullableDouble(sb, input.totalLevellingLength)
        sb.append(',')
        sb.append("\"arithmeticTolerance\":").append(jsonDouble(input.arithmeticTolerance)).append(',')
        sb.append("\"allowableMisclosureSpec\":")
        appendAllowableSpec(sb, input.allowableMisclosureSpec)
        sb.append(',')
        sb.append("\"adjustmentMethod\":")
        if (input.adjustmentMethod != null) {
            sb.append(jsonString(input.adjustmentMethod.name))
        } else {
            sb.append("null")
        }

        if (!input.observations.isNullOrEmpty()) {
            sb.append(",\"observations\":[")
            input.observations.forEachIndexed { idx, obs ->
                if (idx > 0) sb.append(',')
                appendObservationJson(sb, obs)
            }
            sb.append(']')
        } else if (!input.setups.isNullOrEmpty()) {
            sb.append(",\"setups\":[")
            input.setups.forEachIndexed { idx, setup ->
                if (idx > 0) sb.append(',')
                sb.append('{')
                sb.append("\"setupId\":")
                appendNullableString(sb, setup.setupId)
                sb.append(",\"backSight\":")
                if (setup.backSight != null) appendObservationJson(sb, setup.backSight) else sb.append("null")
                sb.append(",\"intermediateSights\":[")
                setup.intermediateSights.forEachIndexed { j, isObs ->
                    if (j > 0) sb.append(',')
                    appendObservationJson(sb, isObs)
                }
                sb.append("],\"foreSight\":")
                if (setup.foreSight != null) appendObservationJson(sb, setup.foreSight) else sb.append("null")
                sb.append(",\"setupDistance\":")
                appendNullableDouble(sb, setup.setupDistance)
                sb.append('}')
            }
            sb.append(']')
        }

        sb.append('}')

        if (result != null) {
            sb.append(",\"result\":{")
            sb.append("\"runName\":").append(jsonString(cleanName)).append(',')
            sb.append("\"method\":").append(jsonString(result.method.name)).append(',')
            sb.append("\"unit\":").append(jsonString(result.unit.name)).append(',')
            sb.append("\"startingRl\":").append(jsonDouble(result.startingRl)).append(',')
            sb.append("\"finalRl\":").append(jsonDouble(result.finalRl)).append(',')
            sb.append("\"setupCount\":").append(result.setupCount).append(',')
            sb.append("\"groundPointCount\":").append(result.groundPointCount).append(',')
            sb.append("\"closureStatus\":").append(jsonString(result.closure.closureStatus.name)).append(',')
            sb.append("\"closingError\":")
            appendNullableDouble(sb, result.closure.closingError)
            sb.append('}')
        }

        sb.append('}')
        return sb.toString()
    }

    /**
     * Deserializes a saved JSON payload, validates inputs, preserves exact Double
     * values and optional nulls without inventing missing fields, and recalculates
     * the authoritative LevellingResult via LevellingMath. Returns null on corrupt payloads.
     */
    fun deserializePayload(json: String?): LevellingPersistedPayload? {
        if (json.isNullOrBlank()) return null
        val root = MiniJsonParser(json).parseObjectOrNull() ?: return null

        val inputMap = asStringMap(root["input"]) ?: root
        val resultMap = asStringMap(root["result"])

        val benchmarkId = asNonEmptyString(inputMap["benchmarkId"]) ?: return null
        val startingRl = asFiniteDouble(inputMap["startingRl"]) ?: return null

        val method = when (asNonEmptyString(inputMap["method"])) {
            LevellingMethod.HI.name -> LevellingMethod.HI
            LevellingMethod.RISE_AND_FALL.name -> LevellingMethod.RISE_AND_FALL
            else -> return null
        }

        val unit = when (asNonEmptyString(inputMap["unit"])) {
            LevellingUnit.FEET.name -> LevellingUnit.FEET
            LevellingUnit.METRES.name, null -> LevellingUnit.METRES
            else -> LevellingUnit.METRES
        }

        var observations: List<LevellingObservation>? = null
        var setups: List<LevellingSetup>? = null

        val rawObsList = asList(inputMap["observations"])
        val rawSetupList = asList(inputMap["setups"])

        if (!rawObsList.isNullOrEmpty()) {
            val parsed = mutableListOf<LevellingObservation>()
            for (item in rawObsList) {
                val obs = parseObservation(item) ?: return null
                parsed += obs
            }
            observations = parsed
        } else if (!rawSetupList.isNullOrEmpty()) {
            val parsed = mutableListOf<LevellingSetup>()
            for (item in rawSetupList) {
                val sMap = asStringMap(item) ?: return null
                val bs = parseObservation(sMap["backSight"]) ?: return null
                val fs = parseObservation(sMap["foreSight"]) ?: return null
                val rawIsList = asList(sMap["intermediateSights"]).orEmpty()
                val isList = mutableListOf<LevellingObservation>()
                for (isRaw in rawIsList) {
                    val isObs = parseObservation(isRaw) ?: return null
                    isList += isObs
                }
                val setupDist = parseOptionalNonNegativeDouble(sMap["setupDistance"])
                if (sMap["setupDistance"] != null && setupDist == null) return null
                parsed += LevellingSetup(
                    setupId = asNonEmptyString(sMap["setupId"]),
                    backSight = bs,
                    intermediateSights = isList,
                    foreSight = fs,
                    setupDistance = setupDist
                )
            }
            setups = parsed
        } else {
            return null
        }

        val knownClosingRlRaw = inputMap["knownClosingRl"]
        val knownClosingRl = if (knownClosingRlRaw == null) {
            null
        } else {
            asFiniteDouble(knownClosingRlRaw) ?: return null
        }

        val totalLengthRaw = inputMap["totalLevellingLength"]
        val totalLevellingLength = if (totalLengthRaw == null) {
            null
        } else {
            asNonNegativeFiniteDouble(totalLengthRaw) ?: return null
        }

        val arithmeticTolerance = if (inputMap["arithmeticTolerance"] == null) {
            1e-6
        } else {
            asNonNegativeFiniteDouble(inputMap["arithmeticTolerance"]) ?: 1e-6
        }

        val tolSpec = parseAllowableSpec(inputMap["allowableMisclosureSpec"])

        val adjMethod = when (asNonEmptyString(inputMap["adjustmentMethod"])) {
            LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE.name ->
                LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
            LevellingAdjustmentMethod.EQUAL_STATION.name ->
                LevellingAdjustmentMethod.EQUAL_STATION
            else -> null
        }

        val adjTol = parseOptionalNonNegativeDouble(root["adjustmentTolerance"])

        val cleanName = asNonEmptyString(inputMap["runName"])
            ?: asNonEmptyString(resultMap?.get("runName"))
            ?: asNonEmptyString(root["runName"])
            ?: "Levelling Computation"

        val baseInput = LevellingInput(
            runName = cleanName,
            method = method,
            unit = unit,
            benchmarkId = benchmarkId,
            benchmarkDescription = asNonEmptyString(inputMap["benchmarkDescription"]),
            startingRl = startingRl,
            knownClosingRl = knownClosingRl,
            closingBenchmarkId = asNonEmptyString(inputMap["closingBenchmarkId"]),
            totalLevellingLength = totalLevellingLength,
            setups = setups,
            observations = observations,
            arithmeticTolerance = arithmeticTolerance,
            allowableMisclosureSpec = tolSpec,
            adjustmentMethod = null
        )

        return try {
            val baseResult = LevellingMath.calculateLevelling(baseInput)
            var finalResult = baseResult
            var effectiveAdjMethod = adjMethod
            if (adjMethod != null) {
                val adj = runCatching {
                    LevellingMath.adjustLevelling(
                        result = baseResult,
                        method = adjMethod,
                        tolerance = adjTol ?: arithmeticTolerance
                    )
                }.getOrNull()
                if (adj != null) {
                    finalResult = baseResult.copy(adjustment = adj)
                } else {
                    effectiveAdjMethod = null
                }
            }
            LevellingPersistedPayload(
                input = baseInput.copy(adjustmentMethod = effectiveAdjMethod),
                result = finalResult,
                adjustmentTolerance = adjTol
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun parseObservation(raw: Any?): LevellingObservation? {
        val m = asStringMap(raw) ?: return null
        val pointId = asNonEmptyString(m["pointId"]) ?: return null
        val typeName = asNonEmptyString(m["observationType"]) ?: return null
        val obsType = runCatching { LevellingObservationType.valueOf(typeName) }.getOrNull() ?: return null
        val reading = asNonNegativeFiniteDouble(m["staffReading"]) ?: return null

        val sightDistRaw = m["sightDistance"]
        val sightDist = if (sightDistRaw == null) {
            null
        } else {
            asNonNegativeFiniteDouble(sightDistRaw) ?: return null
        }

        val chainageRaw = m["chainage"]
        val chainage = if (chainageRaw == null) {
            null
        } else {
            asNonNegativeFiniteDouble(chainageRaw) ?: return null
        }

        return LevellingObservation(
            pointId = pointId,
            observationType = obsType,
            staffReading = reading,
            description = asNonEmptyString(m["description"]),
            setupId = asNonEmptyString(m["setupId"]),
            sightDistance = sightDist,
            chainage = chainage
        )
    }

    private fun parseAllowableSpec(raw: Any?): AllowableMisclosureSpec? {
        val m = asStringMap(raw) ?: return null
        val desc = asNonEmptyString(m["description"])
        return when (asNonEmptyString(m["mode"])) {
            "FIXED" -> {
                val maxErr = asNonNegativeFiniteDouble(m["maxAllowedError"]) ?: return null
                AllowableMisclosureSpec.Fixed(maxErr, desc)
            }
            "K_SQRT_DIST" -> {
                val k = asNonNegativeFiniteDouble(m["coefficientK"]) ?: return null
                val kmRaw = m["distanceInKilometres"]
                val km = if (kmRaw == null) null else asPositiveFiniteDouble(kmRaw)
                AllowableMisclosureSpec.CoefficientSqrtDistance(k, km, desc)
            }
            "K_SQRT_SETUPS" -> {
                val k = asNonNegativeFiniteDouble(m["coefficientK"]) ?: return null
                AllowableMisclosureSpec.CoefficientSqrtSetups(k, desc)
            }
            else -> null
        }
    }

    private fun appendObservationJson(sb: StringBuilder, obs: LevellingObservation) {
        sb.append('{')
        sb.append("\"pointId\":").append(jsonString(obs.pointId.trim())).append(',')
        sb.append("\"observationType\":").append(jsonString(obs.observationType.name)).append(',')
        sb.append("\"staffReading\":").append(jsonDouble(obs.staffReading)).append(',')
        sb.append("\"description\":")
        appendNullableString(sb, obs.description?.trim()?.takeIf { it.isNotEmpty() })
        sb.append(',')
        sb.append("\"setupId\":")
        appendNullableString(sb, obs.setupId?.trim()?.takeIf { it.isNotEmpty() })
        sb.append(',')
        sb.append("\"sightDistance\":")
        appendNullableDouble(sb, obs.sightDistance)
        sb.append(',')
        sb.append("\"chainage\":")
        appendNullableDouble(sb, obs.chainage)
        sb.append('}')
    }

    private fun appendAllowableSpec(sb: StringBuilder, spec: AllowableMisclosureSpec?) {
        when (spec) {
            null -> sb.append("null")
            is AllowableMisclosureSpec.Fixed -> {
                sb.append('{')
                sb.append("\"mode\":\"FIXED\",")
                sb.append("\"maxAllowedError\":").append(jsonDouble(spec.maxAllowedError)).append(',')
                sb.append("\"description\":")
                appendNullableString(sb, spec.description)
                sb.append('}')
            }
            is AllowableMisclosureSpec.CoefficientSqrtDistance -> {
                sb.append('{')
                sb.append("\"mode\":\"K_SQRT_DIST\",")
                sb.append("\"coefficientK\":").append(jsonDouble(spec.coefficientK)).append(',')
                sb.append("\"distanceInKilometres\":")
                appendNullableDouble(sb, spec.distanceInKilometres)
                sb.append(",\"description\":")
                appendNullableString(sb, spec.description)
                sb.append('}')
            }
            is AllowableMisclosureSpec.CoefficientSqrtSetups -> {
                sb.append('{')
                sb.append("\"mode\":\"K_SQRT_SETUPS\",")
                sb.append("\"coefficientK\":").append(jsonDouble(spec.coefficientK)).append(',')
                sb.append("\"description\":")
                appendNullableString(sb, spec.description)
                sb.append('}')
            }
        }
    }

    private fun appendNullableString(sb: StringBuilder, value: String?) {
        if (value == null) sb.append("null") else sb.append(jsonString(value))
    }

    private fun appendNullableDouble(sb: StringBuilder, value: Double?) {
        if (value != null && value.isFinite()) sb.append(jsonDouble(value)) else sb.append("null")
    }

    private fun jsonString(value: String): String {
        val sb = StringBuilder(value.length + 4)
        sb.append('"')
        for (ch in value) {
            when (ch) {
                '"' -> sb.append("\\\"")
                '\\' -> sb.append("\\\\")
                '\b' -> sb.append("\\b")
                '\u000C' -> sb.append("\\f")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                else -> {
                    if (ch.code < 0x20) {
                        sb.append(String.format("\\u%04x", ch.code))
                    } else {
                        sb.append(ch)
                    }
                }
            }
        }
        sb.append('"')
        return sb.toString()
    }

    private fun jsonDouble(value: Double): String {
        if (!value.isFinite()) return "null"
        return formatDoubleExact(value)
    }

    @Suppress("UNCHECKED_CAST")
    private fun asStringMap(value: Any?): Map<String, Any?>? = value as? Map<String, Any?>

    @Suppress("UNCHECKED_CAST")
    private fun asList(value: Any?): List<Any?>? = value as? List<Any?>

    private fun asNonEmptyString(value: Any?): String? =
        (value as? String)?.trim()?.takeIf { it.isNotEmpty() }

    private fun asFiniteDouble(value: Any?): Double? = when (value) {
        is Number -> value.toDouble().takeIf { it.isFinite() }
        is String -> value.trim().toDoubleOrNull()?.takeIf { it.isFinite() }
        else -> null
    }

    private fun asNonNegativeFiniteDouble(value: Any?): Double? =
        asFiniteDouble(value)?.takeIf { it >= 0.0 }

    private fun asPositiveFiniteDouble(value: Any?): Double? =
        asFiniteDouble(value)?.takeIf { it > 0.0 }

    private fun parseOptionalNonNegativeDouble(value: Any?): Double? =
        if (value == null) null else asNonNegativeFiniteDouble(value)

    private class MiniJsonParser(private val src: String) {
        private var pos = 0

        fun parseObjectOrNull(): Map<String, Any?>? = try {
            skipWhitespace()
            if (pos >= src.length || src[pos] != '{') return null
            val obj = parseObject()
            skipWhitespace()
            if (pos != src.length) null else obj
        } catch (_: Exception) {
            null
        }

        private fun parseValue(): Any? {
            skipWhitespace()
            if (pos >= src.length) throw IllegalArgumentException("Unexpected EOF")
            return when (val ch = src[pos]) {
                '{' -> parseObject()
                '[' -> parseArray()
                '"' -> parseString()
                't' -> {
                    expectLiteral("true")
                    true
                }
                'f' -> {
                    expectLiteral("false")
                    false
                }
                'n' -> {
                    expectLiteral("null")
                    null
                }
                '-', in '0'..'9' -> parseNumber()
                else -> throw IllegalArgumentException("Unexpected char $ch")
            }
        }

        private fun parseObject(): Map<String, Any?> {
            expectChar('{')
            skipWhitespace()
            val map = linkedMapOf<String, Any?>()
            if (peek() == '}') {
                pos++
                return map
            }
            while (true) {
                skipWhitespace()
                val key = parseString()
                skipWhitespace()
                expectChar(':')
                val value = parseValue()
                map[key] = value
                skipWhitespace()
                when (peek()) {
                    ',' -> pos++
                    '}' -> {
                        pos++
                        return map
                    }
                    else -> throw IllegalArgumentException("Expected , or }")
                }
            }
        }

        private fun parseArray(): List<Any?> {
            expectChar('[')
            skipWhitespace()
            val list = mutableListOf<Any?>()
            if (peek() == ']') {
                pos++
                return list
            }
            while (true) {
                list.add(parseValue())
                skipWhitespace()
                when (peek()) {
                    ',' -> pos++
                    ']' -> {
                        pos++
                        return list
                    }
                    else -> throw IllegalArgumentException("Expected , or ]")
                }
            }
        }

        private fun parseString(): String {
            expectChar('"')
            val sb = StringBuilder()
            while (pos < src.length) {
                val ch = src[pos++]
                when (ch) {
                    '"' -> return sb.toString()
                    '\\' -> {
                        if (pos >= src.length) throw IllegalArgumentException("Unterminated escape")
                        val esc = src[pos++]
                        when (esc) {
                            '"' -> sb.append('"')
                            '\\' -> sb.append('\\')
                            '/' -> sb.append('/')
                            'b' -> sb.append('\b')
                            'f' -> sb.append('\u000C')
                            'n' -> sb.append('\n')
                            'r' -> sb.append('\r')
                            't' -> sb.append('\t')
                            'u' -> {
                                if (pos + 4 > src.length) throw IllegalArgumentException("Bad unicode")
                                val hex = src.substring(pos, pos + 4)
                                pos += 4
                                sb.append(hex.toInt(16).toChar())
                            }
                            else -> throw IllegalArgumentException("Bad escape $esc")
                        }
                    }
                    else -> sb.append(ch)
                }
            }
            throw IllegalArgumentException("Unterminated string")
        }

        private fun parseNumber(): Number {
            val start = pos
            if (src[pos] == '-') pos++
            while (pos < src.length && src[pos] in '0'..'9') pos++
            var isFloat = false
            if (pos < src.length && src[pos] == '.') {
                isFloat = true
                pos++
                if (pos >= src.length || src[pos] !in '0'..'9') {
                    throw IllegalArgumentException("Invalid fraction")
                }
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }
            if (pos < src.length && (src[pos] == 'e' || src[pos] == 'E')) {
                isFloat = true
                pos++
                if (pos < src.length && (src[pos] == '+' || src[pos] == '-')) pos++
                if (pos >= src.length || src[pos] !in '0'..'9') {
                    throw IllegalArgumentException("Invalid exponent")
                }
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }
            val token = src.substring(start, pos)
            return if (isFloat) {
                token.toDouble()
            } else {
                token.toLongOrNull() ?: token.toDouble()
            }
        }

        private fun skipWhitespace() {
            while (pos < src.length && src[pos].isWhitespace()) pos++
        }

        private fun peek(): Char =
            if (pos < src.length) src[pos] else throw IllegalArgumentException("Unexpected EOF")

        private fun expectChar(expected: Char) {
            if (pos >= src.length || src[pos] != expected) {
                throw IllegalArgumentException("Expected $expected")
            }
            pos++
        }

        private fun expectLiteral(literal: String) {
            if (!src.startsWith(literal, pos)) {
                throw IllegalArgumentException("Expected $literal")
            }
            pos += literal.length
        }
    }
}
