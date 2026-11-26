package com.coordova.app.domain.surveying

import java.math.BigDecimal

data class HorizontalCurvePersistedPayload(
    val input: HorizontalCurveInput,
    val result: HorizontalCurveResult
)

/**
 * Pure Kotlin serialization, normalization, and recovery utilities for Module 11
 * (Horizontal Curve Computation). Uses no Android framework or org.json classes so
 * full round-trip, Double-precision, and legacy-compatibility tests execute cleanly
 * in standard JVM unit tests as well as on Android devices.
 */
object HorizontalCurvePersistence {
    fun formatDoubleExact(value: Double): String {
        if (!value.isFinite()) return ""
        if (value == 0.0) return "0"
        return BigDecimal.valueOf(value).stripTrailingZeros().toPlainString()
    }

    fun formatCurveSummary(
        result: HorizontalCurveResult,
        distancePrecision: Int = 4
    ): String {
        val base =
            "R ${SurveyMath.formatFixedClean(result.radius, distancePrecision)} m · " +
                "Δ ${result.intersectionAngleDms.formatted(2)} · " +
                "T ${SurveyMath.formatFixedClean(result.tangentLength, distancePrecision)} m · " +
                "L ${SurveyMath.formatFixedClean(result.curveLength, distancePrecision)} m"
        return result.chainages?.let { ch ->
            "$base · PC ${SurveyMath.formatFixedClean(ch.pcChainage, distancePrecision)} m"
        } ?: base
    }

    fun serializePayload(
        input: HorizontalCurveInput,
        result: HorizontalCurveResult? = null
    ): String {
        val cleanName = input.curveName.trim().ifEmpty {
            result?.curveName?.trim()?.ifEmpty { "Simple Circular Curve" } ?: "Simple Circular Curve"
        }
        val sb = StringBuilder(384)
        sb.append('{')
        sb.append("\"schemaVersion\":1,")
        sb.append("\"input\":{")
        sb.append("\"curveName\":").append(jsonString(cleanName)).append(',')
        sb.append("\"radius\":").append(jsonDouble(input.radius)).append(',')
        sb.append("\"angleFormat\":").append(jsonString(input.angleFormat.name)).append(',')
        if (input.intersectionAngleDecimal != null && input.intersectionAngleDecimal.isFinite()) {
            sb.append("\"intersectionAngleDecimal\":")
                .append(jsonDouble(input.intersectionAngleDecimal))
                .append(',')
        }
        if (input.angleFormat == AngleFormat.DMS &&
            input.intersectionAngleDmsDegrees != null &&
            input.intersectionAngleDmsMinutes != null &&
            input.intersectionAngleDmsSeconds != null
        ) {
            sb.append("\"intersectionAngleDms\":{")
            sb.append("\"degrees\":").append(input.intersectionAngleDmsDegrees).append(',')
            sb.append("\"minutes\":").append(input.intersectionAngleDmsMinutes).append(',')
            sb.append("\"seconds\":").append(jsonDouble(input.intersectionAngleDmsSeconds))
            sb.append("},")
        }
        sb.append("\"chainageReference\":").append(jsonString(input.chainageReference.name)).append(',')
        sb.append("\"referenceChainage\":")
        if (input.referenceChainage != null && input.referenceChainage.isFinite()) {
            sb.append(jsonDouble(input.referenceChainage))
        } else {
            sb.append("null")
        }
        sb.append('}')

        if (result != null) {
            sb.append(",\"result\":{")
            sb.append("\"curveName\":").append(jsonString(result.curveName)).append(',')
            sb.append("\"radius\":").append(jsonDouble(result.radius)).append(',')
            sb.append("\"intersectionAngleDegrees\":")
                .append(jsonDouble(result.intersectionAngleDegrees)).append(',')
            sb.append("\"tangentLength\":").append(jsonDouble(result.tangentLength)).append(',')
            sb.append("\"curveLength\":").append(jsonDouble(result.curveLength)).append(',')
            sb.append("\"longChord\":").append(jsonDouble(result.longChord)).append(',')
            sb.append("\"externalDistance\":").append(jsonDouble(result.externalDistance)).append(',')
            sb.append("\"middleOrdinate\":").append(jsonDouble(result.middleOrdinate)).append(',')
            sb.append("\"twoTangentMinusCurve\":")
                .append(jsonDouble(result.twoTangentMinusCurve))
            result.chainages?.let { ch ->
                sb.append(",\"chainages\":{")
                sb.append("\"referenceStation\":").append(jsonString(ch.referenceStation.name)).append(',')
                sb.append("\"referenceChainage\":").append(jsonDouble(ch.referenceChainage)).append(',')
                sb.append("\"piChainage\":").append(jsonDouble(ch.piChainage)).append(',')
                sb.append("\"pcChainage\":").append(jsonDouble(ch.pcChainage)).append(',')
                sb.append("\"ptChainage\":").append(jsonDouble(ch.ptChainage))
                sb.append('}')
            }
            sb.append('}')
        }
        sb.append('}')
        return sb.toString()
    }

    /**
     * Deserializes a saved JSON payload (including legacy/flat shapes), validates inputs,
     * and recomputes the authoritative Double-precision HorizontalCurveResult via
     * HorizontalCurveMath. Returns null cleanly on fatally invalid or corrupted payloads.
     */
    fun deserializePayload(json: String?): HorizontalCurvePersistedPayload? {
        if (json.isNullOrBlank()) return null
        val root = MiniJsonParser(json).parseObjectOrNull() ?: return null

        val inputMap = asStringMap(root["input"]) ?: root
        val resultMap = asStringMap(root["result"])

        val curveName = asNonEmptyString(inputMap["curveName"])
            ?: asNonEmptyString(resultMap?.get("curveName"))
            ?: asNonEmptyString(root["curveName"])
            ?: "Simple Circular Curve"

        val radius = asFiniteDouble(inputMap["radius"])
            ?: asFiniteDouble(resultMap?.get("radius"))
            ?: return null
        if (radius <= 0.0) return null

        val formatRaw = asNonEmptyString(inputMap["angleFormat"])
        val parsedFormat = if (formatRaw == AngleFormat.DMS.name) AngleFormat.DMS else AngleFormat.DECIMAL

        val dmsNested = asStringMap(inputMap["intersectionAngleDms"])
        val dmsDeg = asInt(dmsNested?.get("degrees")) ?: asInt(inputMap["intersectionAngleDmsDegrees"])
        val dmsMin = asInt(dmsNested?.get("minutes")) ?: asInt(inputMap["intersectionAngleDmsMinutes"])
        val dmsSec = asFiniteDouble(dmsNested?.get("seconds"))
            ?: asFiniteDouble(inputMap["intersectionAngleDmsSeconds"])

        val decAngleFallback = asFiniteDouble(inputMap["intersectionAngleDecimal"])
            ?: asFiniteDouble(resultMap?.get("intersectionAngleDegrees"))

        val refStationName = asNonEmptyString(inputMap["chainageReference"])
            ?: asStringMap(resultMap?.get("chainages"))?.let { asNonEmptyString(it["referenceStation"]) }
        val chainageRef = runCatching {
            if (refStationName != null) CurveChainageReference.valueOf(refStationName)
            else CurveChainageReference.PI
        }.getOrDefault(CurveChainageReference.PI)

        val refChainage = asFiniteDouble(inputMap["referenceChainage"])
            ?: asStringMap(resultMap?.get("chainages"))?.let { asFiniteDouble(it["referenceChainage"]) }

        val normalizedInput = if (parsedFormat == AngleFormat.DMS &&
            dmsDeg != null &&
            dmsMin != null &&
            dmsSec != null &&
            dmsMin in 0..59 &&
            dmsSec >= 0.0 &&
            dmsSec < 60.0
        ) {
            HorizontalCurveInput(
                curveName = curveName,
                radius = radius,
                angleFormat = AngleFormat.DMS,
                intersectionAngleDmsDegrees = dmsDeg,
                intersectionAngleDmsMinutes = dmsMin,
                intersectionAngleDmsSeconds = dmsSec,
                chainageReference = chainageRef,
                referenceChainage = refChainage
            )
        } else {
            val dec = decAngleFallback ?: return null
            HorizontalCurveInput(
                curveName = curveName,
                radius = radius,
                angleFormat = AngleFormat.DECIMAL,
                intersectionAngleDecimal = dec,
                chainageReference = chainageRef,
                referenceChainage = refChainage
            )
        }

        return try {
            val recomputed = HorizontalCurveMath.calculateHorizontalCurve(normalizedInput)
            HorizontalCurvePersistedPayload(
                input = normalizedInput.copy(curveName = recomputed.curveName),
                result = recomputed
            )
        } catch (_: Exception) {
            null
        }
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

    private fun asNonEmptyString(value: Any?): String? =
        (value as? String)?.trim()?.takeIf { it.isNotEmpty() }

    private fun asFiniteDouble(value: Any?): Double? = when (value) {
        is Number -> value.toDouble().takeIf { it.isFinite() }
        is String -> value.trim().toDoubleOrNull()?.takeIf { it.isFinite() }
        else -> null
    }

    private fun asInt(value: Any?): Int? = when (value) {
        is Int -> value
        is Long -> if (value in Int.MIN_VALUE..Int.MAX_VALUE) value.toInt() else null
        is Double -> if (value.isFinite() && value % 1.0 == 0.0 && value >= Int.MIN_VALUE && value <= Int.MAX_VALUE) value.toInt() else null
        is String -> value.trim().toIntOrNull()
        else -> null
    }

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
