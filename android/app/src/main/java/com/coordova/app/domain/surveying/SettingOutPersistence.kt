package com.coordova.app.domain.surveying

import java.math.BigDecimal

enum class SettingOutSavedMode {
    COORDINATE,
    POLAR,
    ORIENTATION
}

data class SettingOutPersistedPayload(
    val schemaVersion: Int = 1,
    val uiMode: SettingOutSavedMode,
    val stationElevation: Double? = null,
    val notes: String? = null,
    val coordinateInput: SettingOutCoordinateInput? = null,
    val polarInput: SettingOutPolarInput? = null,
    val result: SettingOutResult
)

/**
 * Pure Kotlin serialization, normalization, and recovery utilities for Module 13
 * (Setting-Out Computation). Uses no Android framework or org.json classes so full
 * round-trip, Double-precision, and validation tests execute cleanly in standard
 * JVM unit tests as well as on Android devices.
 */
object SettingOutPersistence {
    const val SCHEMA_VERSION: Int = 1

    fun formatDoubleExact(value: Double): String {
        if (!value.isFinite()) return ""
        val normalized = if (value == 0.0) 0.0 else value
        if (normalized == 0.0) return "0"
        return BigDecimal.valueOf(normalized).stripTrailingZeros().toPlainString()
    }

    fun formatSettingOutSummary(
        uiMode: SettingOutSavedMode,
        result: SettingOutResult,
        coordPrecision: Int = 4,
        distancePrecision: Int = 4
    ): String {
        val modeLabel = when (uiMode) {
            SettingOutSavedMode.COORDINATE -> "Coordinate"
            SettingOutSavedMode.POLAR -> "Polar"
            SettingOutSavedMode.ORIENTATION -> "Orientation"
        }
        val distText = "${SurveyMath.formatFixedClean(result.horizontalDistance, distancePrecision)} m"
        val bearText = if (result.isTargetBearingDefined && result.targetBearingDms != null) {
            "WCB ${result.targetBearingDms.formatted(2)}"
        } else {
            "Coincident Point"
        }
        val turnText = result.turn?.let { turn ->
            when (turn.shortestTurnDirection) {
                SettingOutTurnDirection.ZERO -> " · Turn 0° (Aligned)"
                SettingOutTurnDirection.STRAIGHT_BACK ->
                    " · Turn 180° Reverse (${turn.shortestTurnDms.formatted(2)})"
                SettingOutTurnDirection.CLOCKWISE ->
                    " · Turn R ${turn.shortestTurnDms.formatted(2)}"
                SettingOutTurnDirection.COUNTERCLOCKWISE ->
                    " · Turn L ${turn.shortestTurnDms.formatted(2)}"
            }
        } ?: ""
        val coordText = "E ${SurveyMath.formatFixedClean(result.target.easting, coordPrecision)}, " +
            "N ${SurveyMath.formatFixedClean(result.target.northing, coordPrecision)}"
        return "$modeLabel · ${result.station.pointId} → ${result.target.pointId} · D $distText · $bearText$turnText · $coordText"
    }

    fun serializePayload(
        uiMode: SettingOutSavedMode,
        coordinateInput: SettingOutCoordinateInput? = null,
        polarInput: SettingOutPolarInput? = null,
        result: SettingOutResult? = null,
        stationElevation: Double? = null,
        notes: String? = null
    ): String {
        require(coordinateInput != null || polarInput != null) {
            "Either coordinateInput or polarInput must be supplied for serialization."
        }
        val effectiveElev = stationElevation?.takeIf { it.isFinite() }?.let {
            if (it == 0.0) 0.0 else it
        }
        val effectiveNotes = notes?.trim()?.takeIf { it.isNotEmpty() }

        val sb = StringBuilder(768)
        sb.append('{')
        sb.append("\"schemaVersion\":").append(SCHEMA_VERSION).append(',')
        sb.append("\"uiMode\":").append(jsonString(uiMode.name)).append(',')
        sb.append("\"stationElevation\":")
        appendNullableDouble(sb, effectiveElev)
        sb.append(',')
        sb.append("\"notes\":")
        appendNullableString(sb, effectiveNotes)
        sb.append(",\"input\":{")

        if (polarInput != null && uiMode == SettingOutSavedMode.POLAR) {
            appendStationJson(sb, polarInput.station)
            sb.append(",\"targetPointId\":").append(jsonString(polarInput.targetPointId.trim())).append(',')
            sb.append("\"targetDescription\":")
            appendNullableString(sb, polarInput.targetDescription?.trim()?.takeIf { it.isNotEmpty() })
            sb.append(',')
            sb.append("\"angleFormat\":").append(jsonString(polarInput.angleFormat.name)).append(',')
            sb.append("\"bearingSystem\":").append(jsonString(polarInput.bearingSystem.name)).append(',')
            sb.append("\"bearingDecimal\":")
            appendNullableDouble(sb, polarInput.bearingDecimal)
            sb.append(',')
            sb.append("\"bearingDms\":")
            appendDmsInputJson(sb, polarInput.bearingDms)
            sb.append(',')
            sb.append("\"horizontalDistance\":").append(jsonDouble(polarInput.horizontalDistance)).append(',')
            sb.append("\"orientation\":")
            appendOrientationJson(sb, polarInput.orientation)
        } else {
            val coord = coordinateInput
                ?: throw IllegalArgumentException("coordinateInput required for COORDINATE/ORIENTATION mode.")
            appendStationJson(sb, coord.station)
            sb.append(",\"target\":{")
            sb.append("\"pointId\":").append(jsonString(coord.target.pointId.trim())).append(',')
            sb.append("\"easting\":").append(jsonDouble(coord.target.easting)).append(',')
            sb.append("\"northing\":").append(jsonDouble(coord.target.northing)).append(',')
            sb.append("\"description\":")
            appendNullableString(sb, coord.target.description?.trim()?.takeIf { it.isNotEmpty() })
            sb.append('}')
            sb.append(",\"rejectCoincidentTarget\":").append(coord.rejectCoincidentTarget)
            sb.append(",\"orientation\":")
            appendOrientationJson(sb, coord.orientation)
        }

        sb.append('}')

        if (result != null) {
            sb.append(",\"result\":{")
            sb.append("\"mode\":").append(jsonString(result.mode.name)).append(',')
            sb.append("\"stationId\":").append(jsonString(result.station.pointId)).append(',')
            sb.append("\"targetPointId\":").append(jsonString(result.target.pointId)).append(',')
            sb.append("\"horizontalDistance\":").append(jsonDouble(result.horizontalDistance)).append(',')
            sb.append("\"targetEasting\":").append(jsonDouble(result.target.easting)).append(',')
            sb.append("\"targetNorthing\":").append(jsonDouble(result.target.northing)).append(',')
            sb.append("\"targetBearingDegrees\":")
            appendNullableDouble(sb, result.targetBearingDegrees)
            sb.append('}')
        }

        sb.append('}')
        return sb.toString()
    }

    /**
     * Deserializes saved Setting-Out JSON, validates inputs, strictly distinguishes
     * genuine 0.0 values from omitted nulls, and recalculates authoritative
     * Double-precision SettingOutResult via SettingOutMath.
     * Returns null on corrupt or invalid payloads.
     */
    fun deserializePayload(json: String?): SettingOutPersistedPayload? {
        if (json.isNullOrBlank()) return null
        val root = MiniJsonParser(json).parseObjectOrNull() ?: return null

        val schemaVersion = when (val rawVer = root["schemaVersion"]) {
            null -> SCHEMA_VERSION
            is Number -> {
                val v = rawVer.toInt()
                if (v >= 1) v else SCHEMA_VERSION
            }
            else -> SCHEMA_VERSION
        }

        val explicitUiMode = when (val rawMode = asNullableString(root["uiMode"])) {
            null -> null
            "COORDINATE" -> SettingOutSavedMode.COORDINATE
            "POLAR" -> SettingOutSavedMode.POLAR
            "ORIENTATION" -> SettingOutSavedMode.ORIENTATION
            else -> return null
        }

        val elevRaw = root["stationElevation"]
        val stationElevation: Double? = if (elevRaw == null) {
            null
        } else {
            val d = asFiniteDouble(elevRaw) ?: return null
            if (d == 0.0) 0.0 else d
        }

        val notes = asNonEmptyString(root["notes"])

        val inputMap = asStringMap(root["input"]) ?: root
        val stationMap = asStringMap(inputMap["station"]) ?: return null
        val stationEasting = asFiniteDouble(stationMap["easting"]) ?: return null
        val stationNorthing = asFiniteDouble(stationMap["northing"]) ?: return null
        val station = SettingOutStation(
            stationId = (stationMap["stationId"] as? String)?.trim() ?: "",
            easting = if (stationEasting == 0.0) 0.0 else stationEasting,
            northing = if (stationNorthing == 0.0) 0.0 else stationNorthing,
            description = asNonEmptyString(stationMap["description"])
        )

        val orientationResult = parseOrientation(inputMap["orientation"])
        if (!orientationResult.valid) return null
        val orientation = orientationResult.value

        val hasHorizontalDist = inputMap.containsKey("horizontalDistance") &&
            inputMap["horizontalDistance"] != null
        val resolvedPolar = explicitUiMode == SettingOutSavedMode.POLAR ||
            (explicitUiMode == null && hasHorizontalDist)

        if (resolvedPolar) {
            val horizontalDistance = asFiniteDouble(inputMap["horizontalDistance"]) ?: return null
            val angleFormat = when (asNullableString(inputMap["angleFormat"])) {
                AngleFormat.DMS.name -> AngleFormat.DMS
                AngleFormat.DECIMAL.name, null -> AngleFormat.DECIMAL
                else -> return null
            }
            val bearingSystem = when (asNullableString(inputMap["bearingSystem"])) {
                BearingSystem.WCB.name, null -> BearingSystem.WCB
                else -> return null
            }

            val polarInput = if (angleFormat == AngleFormat.DMS) {
                val dmsMap = asStringMap(inputMap["bearingDms"]) ?: return null
                val d = asStrictInt(dmsMap["degrees"]) ?: return null
                val m = asStrictInt(dmsMap["minutes"]) ?: return null
                val s = asFiniteDouble(dmsMap["seconds"]) ?: return null
                SettingOutPolarInput(
                    station = station,
                    targetPointId = (inputMap["targetPointId"] as? String)?.trim() ?: "",
                    targetDescription = asNonEmptyString(inputMap["targetDescription"]),
                    angleFormat = AngleFormat.DMS,
                    bearingSystem = bearingSystem,
                    bearingDms = SettingOutDmsInput(d, m, if (s == 0.0) 0.0 else s),
                    horizontalDistance = if (horizontalDistance == 0.0) 0.0 else horizontalDistance,
                    orientation = orientation
                )
            } else {
                val dec = asFiniteDouble(inputMap["bearingDecimal"]) ?: return null
                SettingOutPolarInput(
                    station = station,
                    targetPointId = (inputMap["targetPointId"] as? String)?.trim() ?: "",
                    targetDescription = asNonEmptyString(inputMap["targetDescription"]),
                    angleFormat = AngleFormat.DECIMAL,
                    bearingSystem = bearingSystem,
                    bearingDecimal = if (dec == 0.0) 0.0 else dec,
                    horizontalDistance = if (horizontalDistance == 0.0) 0.0 else horizontalDistance,
                    orientation = orientation
                )
            }

            val recomputed = runCatching {
                SettingOutMath.calculateSettingOutFromPolar(polarInput)
            }.getOrNull() ?: return null

            return SettingOutPersistedPayload(
                schemaVersion = schemaVersion,
                uiMode = SettingOutSavedMode.POLAR,
                stationElevation = stationElevation,
                notes = notes,
                coordinateInput = null,
                polarInput = polarInput,
                result = recomputed
            )
        }

        val targetMap = asStringMap(inputMap["target"]) ?: return null
        val targetEasting = asFiniteDouble(targetMap["easting"]) ?: return null
        val targetNorthing = asFiniteDouble(targetMap["northing"]) ?: return null
        val rejectCoincident = (inputMap["rejectCoincidentTarget"] as? Boolean) == true

        val resolvedMode = if (explicitUiMode == SettingOutSavedMode.ORIENTATION) {
            if (orientation == null || orientation.mode == SettingOutOrientationMode.NONE) {
                return null
            }
            SettingOutSavedMode.ORIENTATION
        } else {
            SettingOutSavedMode.COORDINATE
        }

        val coordInput = SettingOutCoordinateInput(
            station = station,
            target = SettingOutTarget(
                pointId = (targetMap["pointId"] as? String)?.trim() ?: "",
                easting = if (targetEasting == 0.0) 0.0 else targetEasting,
                northing = if (targetNorthing == 0.0) 0.0 else targetNorthing,
                description = asNonEmptyString(targetMap["description"])
            ),
            orientation = orientation,
            rejectCoincidentTarget = rejectCoincident
        )

        val recomputed = runCatching {
            SettingOutMath.calculateSettingOutFromCoordinates(coordInput)
        }.getOrNull() ?: return null

        return SettingOutPersistedPayload(
            schemaVersion = schemaVersion,
            uiMode = resolvedMode,
            stationElevation = stationElevation,
            notes = notes,
            coordinateInput = coordInput,
            polarInput = null,
            result = recomputed
        )
    }

    private data class ParsedOrientation(
        val valid: Boolean,
        val value: SettingOutOrientationInput?
    )

    private fun parseOrientation(raw: Any?): ParsedOrientation {
        if (raw == null) return ParsedOrientation(valid = true, value = null)
        val map = asStringMap(raw) ?: return ParsedOrientation(valid = false, value = null)
        return when (asNullableString(map["mode"])) {
            SettingOutOrientationMode.NONE.name ->
                ParsedOrientation(valid = true, value = SettingOutOrientationInput(SettingOutOrientationMode.NONE))
            SettingOutOrientationMode.KNOWN_BEARING.name -> {
                val fmt = when (asNullableString(map["angleFormat"])) {
                    AngleFormat.DMS.name -> AngleFormat.DMS
                    AngleFormat.DECIMAL.name, null -> AngleFormat.DECIMAL
                    else -> return ParsedOrientation(valid = false, value = null)
                }
                val sys = when (asNullableString(map["bearingSystem"])) {
                    BearingSystem.WCB.name, null -> BearingSystem.WCB
                    else -> return ParsedOrientation(valid = false, value = null)
                }
                if (fmt == AngleFormat.DMS) {
                    val dmsMap = asStringMap(map["bearingDms"])
                        ?: return ParsedOrientation(valid = false, value = null)
                    val d = asStrictInt(dmsMap["degrees"])
                        ?: return ParsedOrientation(valid = false, value = null)
                    val m = asStrictInt(dmsMap["minutes"])
                        ?: return ParsedOrientation(valid = false, value = null)
                    val s = asFiniteDouble(dmsMap["seconds"])
                        ?: return ParsedOrientation(valid = false, value = null)
                    ParsedOrientation(
                        valid = true,
                        value = SettingOutOrientationInput(
                            mode = SettingOutOrientationMode.KNOWN_BEARING,
                            angleFormat = AngleFormat.DMS,
                            bearingSystem = sys,
                            bearingDms = SettingOutDmsInput(d, m, if (s == 0.0) 0.0 else s)
                        )
                    )
                } else {
                    val dec = asFiniteDouble(map["bearingDecimal"])
                        ?: return ParsedOrientation(valid = false, value = null)
                    ParsedOrientation(
                        valid = true,
                        value = SettingOutOrientationInput(
                            mode = SettingOutOrientationMode.KNOWN_BEARING,
                            angleFormat = AngleFormat.DECIMAL,
                            bearingSystem = sys,
                            bearingDecimal = if (dec == 0.0) 0.0 else dec
                        )
                    )
                }
            }
            SettingOutOrientationMode.BACKSIGHT_POINT.name -> {
                val bsE = asFiniteDouble(map["backsightEasting"])
                    ?: return ParsedOrientation(valid = false, value = null)
                val bsN = asFiniteDouble(map["backsightNorthing"])
                    ?: return ParsedOrientation(valid = false, value = null)
                ParsedOrientation(
                    valid = true,
                    value = SettingOutOrientationInput(
                        mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                        backsightPointId = (map["backsightPointId"] as? String)?.trim() ?: "",
                        backsightEasting = if (bsE == 0.0) 0.0 else bsE,
                        backsightNorthing = if (bsN == 0.0) 0.0 else bsN,
                        backsightDescription = asNonEmptyString(map["backsightDescription"])
                    )
                )
            }
            else -> ParsedOrientation(valid = false, value = null)
        }
    }

    private fun appendStationJson(sb: StringBuilder, station: SettingOutStation) {
        sb.append("\"station\":{")
        sb.append("\"stationId\":").append(jsonString(station.stationId.trim())).append(',')
        sb.append("\"easting\":").append(jsonDouble(station.easting)).append(',')
        sb.append("\"northing\":").append(jsonDouble(station.northing)).append(',')
        sb.append("\"description\":")
        appendNullableString(sb, station.description?.trim()?.takeIf { it.isNotEmpty() })
        sb.append('}')
    }

    private fun appendDmsInputJson(sb: StringBuilder, dms: SettingOutDmsInput?) {
        if (dms == null) {
            sb.append("null")
            return
        }
        sb.append('{')
        sb.append("\"degrees\":").append(dms.degrees).append(',')
        sb.append("\"minutes\":").append(dms.minutes).append(',')
        sb.append("\"seconds\":").append(jsonDouble(dms.seconds))
        sb.append('}')
    }

    private fun appendOrientationJson(sb: StringBuilder, orient: SettingOutOrientationInput?) {
        if (orient == null) {
            sb.append("null")
            return
        }
        sb.append('{')
        sb.append("\"mode\":").append(jsonString(orient.mode.name)).append(',')
        sb.append("\"angleFormat\":").append(jsonString(orient.angleFormat.name)).append(',')
        sb.append("\"bearingSystem\":").append(jsonString(orient.bearingSystem.name)).append(',')
        sb.append("\"bearingDecimal\":")
        appendNullableDouble(sb, orient.bearingDecimal)
        sb.append(',')
        sb.append("\"bearingDms\":")
        appendDmsInputJson(sb, orient.bearingDms)
        sb.append(',')
        sb.append("\"backsightPointId\":")
        appendNullableString(sb, orient.backsightPointId?.trim()?.takeIf { it.isNotEmpty() })
        sb.append(',')
        sb.append("\"backsightEasting\":")
        appendNullableDouble(sb, orient.backsightEasting)
        sb.append(',')
        sb.append("\"backsightNorthing\":")
        appendNullableDouble(sb, orient.backsightNorthing)
        sb.append(',')
        sb.append("\"backsightDescription\":")
        appendNullableString(sb, orient.backsightDescription?.trim()?.takeIf { it.isNotEmpty() })
        sb.append('}')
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

    private fun asNullableString(value: Any?): String? = (value as? String)?.trim()

    private fun asNonEmptyString(value: Any?): String? =
        (value as? String)?.trim()?.takeIf { it.isNotEmpty() }

    private fun asFiniteDouble(value: Any?): Double? = when (value) {
        is Number -> value.toDouble().takeIf { it.isFinite() }
        is String -> value.trim().toDoubleOrNull()?.takeIf { it.isFinite() }
        else -> null
    }

    private fun asStrictInt(value: Any?): Int? = when (value) {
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
