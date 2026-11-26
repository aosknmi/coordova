package com.coordova.app.domain.surveying

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

enum class SettingOutMode(val label: String) {
    COORDINATE_INVERSE("Coordinate Setting-Out (Inverse)"),
    POLAR_FORWARD("Polar Setting-Out (Forward)")
}

enum class SettingOutOrientationMode(val label: String) {
    NONE("No Reference Orientation"),
    KNOWN_BEARING("Known Reference Bearing"),
    BACKSIGHT_POINT("Backsight Control Point")
}

enum class SettingOutCardinalDirection(val label: String) {
    NORTH("Due North"),
    NORTHEAST("North-East"),
    EAST("Due East"),
    SOUTHEAST("South-East"),
    SOUTH("Due South"),
    SOUTHWEST("South-West"),
    WEST("Due West"),
    NORTHWEST("North-West"),
    COINCIDENT("Coincident")
}

enum class SettingOutTurnDirection {
    ZERO,
    CLOCKWISE,
    COUNTERCLOCKWISE,
    STRAIGHT_BACK
}

enum class SettingOutWarningCode {
    COINCIDENT_STATION_AND_TARGET,
    ZERO_DISTANCE_STAKEOUT,
    OPPOSITE_TURN_180_AMBIGUITY,
    ALIGNED_ZERO_TURN
}

data class SettingOutDmsInput(
    val degrees: Int,
    val minutes: Int,
    val seconds: Double
)

data class SettingOutStation(
    val stationId: String = "",
    val easting: Double,
    val northing: Double,
    val description: String? = null
)

data class SettingOutTarget(
    val pointId: String = "",
    val easting: Double,
    val northing: Double,
    val description: String? = null
)

data class SettingOutNormalizedPoint(
    val pointId: String,
    val easting: Double,
    val northing: Double,
    val description: String?
)

data class SettingOutOrientationInput(
    val mode: SettingOutOrientationMode,
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val bearingSystem: BearingSystem = BearingSystem.WCB,
    val bearingDecimal: Double? = null,
    val bearingDms: SettingOutDmsInput? = null,
    val backsightPointId: String? = null,
    val backsightEasting: Double? = null,
    val backsightNorthing: Double? = null,
    val backsightDescription: String? = null
)

data class SettingOutCoordinateInput(
    val station: SettingOutStation,
    val target: SettingOutTarget,
    val orientation: SettingOutOrientationInput? = null,
    val rejectCoincidentTarget: Boolean = false
)

data class SettingOutPolarInput(
    val station: SettingOutStation,
    val targetPointId: String = "",
    val targetDescription: String? = null,
    val angleFormat: AngleFormat = AngleFormat.DECIMAL,
    val bearingSystem: BearingSystem = BearingSystem.WCB,
    val bearingDecimal: Double? = null,
    val bearingDms: SettingOutDmsInput? = null,
    val horizontalDistance: Double,
    val orientation: SettingOutOrientationInput? = null
)

data class SettingOutWarning(
    val code: SettingOutWarningCode,
    val message: String
)

data class AngularTurnResult(
    val orientationMode: SettingOutOrientationMode,
    val referenceLabel: String,
    val backsightPoint: SettingOutNormalizedPoint?,
    val backsightDistance: Double?,
    val orientationBearingDegrees: Double,
    val orientationBearingRadians: Double,
    val orientationBearingDms: DmsValue,
    val orientationQb: QuadrantalBearing,
    val targetBearingDegrees: Double,
    val clockwiseTurnDegrees: Double,
    val clockwiseTurnDms: DmsValue,
    val counterclockwiseTurnDegrees: Double,
    val counterclockwiseTurnDms: DmsValue,
    val shortestTurnDegrees: Double,
    val shortestTurnDms: DmsValue,
    val shortestTurnDirection: SettingOutTurnDirection,
    val isAlignedZero: Boolean,
    val isOpposite180: Boolean,
    val alongOrientationMetres: Double?,
    val perpendicularOffsetMetres: Double?
)

data class StakeoutDirection(
    val classification: SettingOutCardinalDirection,
    val quadrant: Quadrant?,
    val quadrantLabel: String,
    val cardinalAxis: String?,
    val isCardinalAxis: Boolean,
    val northSouthSign: Int,
    val eastWestSign: Int,
    val northSouthMove: String,
    val eastWestMove: String
)

data class SettingOutGuidance(
    val directionSummary: String,
    val distanceInstruction: String,
    val northSouthInstruction: String,
    val eastWestInstruction: String,
    val turnInstruction: String?,
    val inOutInstruction: String?,
    val disclaimer: String
)

data class SettingOutResult(
    val mode: SettingOutMode,
    val station: SettingOutNormalizedPoint,
    val target: SettingOutNormalizedPoint,
    val deltaE: Double,
    val deltaN: Double,
    val horizontalDistance: Double,
    val isZeroDistance: Boolean,
    val isTargetBearingDefined: Boolean,
    val isCoincidentZeroDistance: Boolean,
    val targetBearingDegrees: Double?,
    val targetBearingRadians: Double?,
    val targetBearingDms: DmsValue?,
    val targetQb: QuadrantalBearing?,
    val direction: StakeoutDirection,
    val isOrientationSupplied: Boolean,
    val orientationMode: SettingOutOrientationMode,
    val orientationBearingDegrees: Double?,
    val orientationBearingRadians: Double?,
    val orientationBearingDms: DmsValue?,
    val orientationQb: QuadrantalBearing?,
    val backsightPoint: SettingOutNormalizedPoint?,
    val backsightDistance: Double?,
    val turn: AngularTurnResult?,
    val guidance: SettingOutGuidance,
    val warnings: List<SettingOutWarning>
)

data class SettingOutFormatOptions(
    val coordinatePrecision: Int = 4,
    val distancePrecision: Int = 4,
    val bearingDecimalPrecision: Int = 4,
    val dmsSecondsPrecision: Int = 2,
    val qbDecimalPrecision: Int = 4
)

data class SettingOutFormatted(
    val stationCoords: String,
    val targetCoords: String,
    val deltaE: String,
    val deltaN: String,
    val horizontalDistance: String,
    val targetBearingDecimal: String?,
    val targetBearingDms: String?,
    val targetQbDms: String?,
    val targetQbDecimal: String?,
    val orientationBearingDecimal: String?,
    val orientationBearingDms: String?,
    val clockwiseTurnDecimal: String?,
    val clockwiseTurnDms: String?,
    val counterclockwiseTurnDecimal: String?,
    val counterclockwiseTurnDms: String?,
    val shortestTurnDecimal: String?,
    val shortestTurnDms: String?
)

data class ResolvedSettingOutOrientation(
    val mode: SettingOutOrientationMode,
    val referenceLabel: String,
    val orientationBearingDegrees: Double,
    val orientationBearingRadians: Double,
    val orientationBearingDms: DmsValue,
    val orientationQb: QuadrantalBearing,
    val backsightPoint: SettingOutNormalizedPoint?,
    val backsightDistance: Double?
)

object SettingOutMath {

    const val MAX_COORDINATE_MAGNITUDE = 1e12
    const val MAX_DISTANCE = 1e12
    private const val ANGLE_ZERO_TOLERANCE = 1e-11
    private const val DELTA_ZERO_TOLERANCE = 1e-12

    private const val MATHEMATICAL_GUIDANCE_DISCLAIMER =
        "Mathematical setting-out guidance derived from entered coordinates/polar parameters; verify instrument setup, backsight check, and field tolerances on site before physically marking the point."

    private fun cleanNegativeZero(value: Double): Double = if (value == 0.0) 0.0 else value

    private fun requireFinite(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label must be a valid finite number.")
        }
        return value
    }

    private fun requireBoundedCoordinate(value: Double, label: String): Double {
        requireFinite(value, label)
        if (abs(value) > MAX_COORDINATE_MAGNITUDE) {
            throw SurveyValidationException(
                "$label exceeds the safe computational coordinate limit (±$MAX_COORDINATE_MAGNITUDE m)."
            )
        }
        return cleanNegativeZero(value)
    }

    private fun requireFiniteResult(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label overflowed or produced a non-finite value.")
        }
        return cleanNegativeZero(value)
    }

    private fun normalizeStation(station: SettingOutStation): SettingOutNormalizedPoint {
        val stationId = station.stationId.trim().ifEmpty { "STN-1" }
        val easting = requireBoundedCoordinate(station.easting, "Station Easting")
        val northing = requireBoundedCoordinate(station.northing, "Station Northing")
        val desc = station.description?.trim()?.ifEmpty { null }
        return SettingOutNormalizedPoint(stationId, easting, northing, desc)
    }

    private fun resolveWcbInput(
        angleFormat: AngleFormat,
        bearingSystem: BearingSystem,
        bearingDecimal: Double?,
        bearingDms: SettingOutDmsInput?,
        labelPrefix: String
    ): Double {
        if (bearingSystem != BearingSystem.WCB) {
            throw SurveyValidationException(
                "$labelPrefix must use Whole-Circle Bearing (WCB) clockwise from North; Quadrantal Bearing or other azimuth conventions are not supported here."
            )
        }

        val decimalDegrees = when (angleFormat) {
            AngleFormat.DECIMAL -> {
                val raw = bearingDecimal
                    ?: throw SurveyValidationException("$labelPrefix (decimal degrees) is required.")
                requireFinite(raw, labelPrefix)
            }
            AngleFormat.DMS -> {
                val dms = bearingDms
                    ?: throw SurveyValidationException("$labelPrefix DMS fields are required.")
                SurveyMath.dmsToDecimal(
                    degrees = dms.degrees,
                    minutes = dms.minutes,
                    seconds = dms.seconds,
                    allowNegative = false
                )
            }
        }

        if (decimalDegrees < 0.0 || decimalDegrees > 360.0) {
            throw SurveyValidationException(
                "$labelPrefix (Whole Circle Bearing) must be between 0° and 360°."
            )
        }
        return cleanNegativeZero(SurveyMath.normalizeWcb(decimalDegrees))
    }

    fun classifyStakeoutDirection(
        wcbDegrees: Double?,
        deltaE: Double,
        deltaN: Double,
        distance: Double
    ): StakeoutDirection {
        if (wcbDegrees == null) {
            return StakeoutDirection(
                classification = SettingOutCardinalDirection.COINCIDENT,
                quadrant = null,
                quadrantLabel = "Coincident (Zero Distance)",
                cardinalAxis = null,
                isCardinalAxis = false,
                northSouthSign = 0,
                eastWestSign = 0,
                northSouthMove = "No North/South movement (station and target coincide)",
                eastWestMove = "No East/West movement (station and target coincide)"
            )
        }

        val wcb = SurveyMath.normalizeWcb(wcbDegrees)
        val absDeltaN = abs(deltaN)
        val absDeltaE = abs(deltaE)
        val scaleTol = DELTA_ZERO_TOLERANCE * max(1.0, distance)

        val nsText = if (
            distance == 0.0 ||
            abs(wcb - 90.0) <= ANGLE_ZERO_TOLERANCE ||
            abs(wcb - 270.0) <= ANGLE_ZERO_TOLERANCE ||
            absDeltaN <= scaleTol
        ) {
            "No North/South movement (0 m)"
        } else if (deltaN > 0.0) {
            "Move ${SurveyMath.formatFixedClean(absDeltaN, 4)} m North"
        } else {
            "Move ${SurveyMath.formatFixedClean(absDeltaN, 4)} m South"
        }

        val ewText = if (
            distance == 0.0 ||
            wcb <= ANGLE_ZERO_TOLERANCE ||
            abs(wcb - 180.0) <= ANGLE_ZERO_TOLERANCE ||
            absDeltaE <= scaleTol
        ) {
            "No East/West movement (0 m)"
        } else if (deltaE > 0.0) {
            "Move ${SurveyMath.formatFixedClean(absDeltaE, 4)} m East"
        } else {
            "Move ${SurveyMath.formatFixedClean(absDeltaE, 4)} m West"
        }

        if (wcb <= ANGLE_ZERO_TOLERANCE || abs(wcb - 360.0) <= ANGLE_ZERO_TOLERANCE) {
            return StakeoutDirection(
                classification = SettingOutCardinalDirection.NORTH,
                quadrant = Quadrant.NE,
                quadrantLabel = "Due North (0° Cardinal)",
                cardinalAxis = "N",
                isCardinalAxis = true,
                northSouthSign = if (distance == 0.0) 0 else 1,
                eastWestSign = 0,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
        }
        if (abs(wcb - 90.0) <= ANGLE_ZERO_TOLERANCE) {
            return StakeoutDirection(
                classification = SettingOutCardinalDirection.EAST,
                quadrant = Quadrant.NE,
                quadrantLabel = "Due East (90° Cardinal)",
                cardinalAxis = "E",
                isCardinalAxis = true,
                northSouthSign = 0,
                eastWestSign = if (distance == 0.0) 0 else 1,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
        }
        if (abs(wcb - 180.0) <= ANGLE_ZERO_TOLERANCE) {
            return StakeoutDirection(
                classification = SettingOutCardinalDirection.SOUTH,
                quadrant = Quadrant.SE,
                quadrantLabel = "Due South (180° Cardinal)",
                cardinalAxis = "S",
                isCardinalAxis = true,
                northSouthSign = if (distance == 0.0) 0 else -1,
                eastWestSign = 0,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
        }
        if (abs(wcb - 270.0) <= ANGLE_ZERO_TOLERANCE) {
            return StakeoutDirection(
                classification = SettingOutCardinalDirection.WEST,
                quadrant = Quadrant.NW,
                quadrantLabel = "Due West (270° Cardinal)",
                cardinalAxis = "W",
                isCardinalAxis = true,
                northSouthSign = 0,
                eastWestSign = if (distance == 0.0) 0 else -1,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
        }

        return when {
            wcb < 90.0 -> StakeoutDirection(
                classification = SettingOutCardinalDirection.NORTHEAST,
                quadrant = Quadrant.NE,
                quadrantLabel = "North-East (NE Quadrant)",
                cardinalAxis = null,
                isCardinalAxis = false,
                northSouthSign = if (distance == 0.0) 0 else 1,
                eastWestSign = if (distance == 0.0) 0 else 1,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
            wcb < 180.0 -> StakeoutDirection(
                classification = SettingOutCardinalDirection.SOUTHEAST,
                quadrant = Quadrant.SE,
                quadrantLabel = "South-East (SE Quadrant)",
                cardinalAxis = null,
                isCardinalAxis = false,
                northSouthSign = if (distance == 0.0) 0 else -1,
                eastWestSign = if (distance == 0.0) 0 else 1,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
            wcb < 270.0 -> StakeoutDirection(
                classification = SettingOutCardinalDirection.SOUTHWEST,
                quadrant = Quadrant.SW,
                quadrantLabel = "South-West (SW Quadrant)",
                cardinalAxis = null,
                isCardinalAxis = false,
                northSouthSign = if (distance == 0.0) 0 else -1,
                eastWestSign = if (distance == 0.0) 0 else -1,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
            else -> StakeoutDirection(
                classification = SettingOutCardinalDirection.NORTHWEST,
                quadrant = Quadrant.NW,
                quadrantLabel = "North-West (NW Quadrant)",
                cardinalAxis = null,
                isCardinalAxis = false,
                northSouthSign = if (distance == 0.0) 0 else 1,
                eastWestSign = if (distance == 0.0) 0 else -1,
                northSouthMove = nsText,
                eastWestMove = ewText
            )
        }
    }

    fun calculateAngularTurn(
        orientationBearingWcb: Double,
        targetBearingWcb: Double,
        horizontalDistance: Double? = null,
        orientationMode: SettingOutOrientationMode = SettingOutOrientationMode.KNOWN_BEARING,
        referenceLabel: String = "Reference Orientation",
        backsightPoint: SettingOutNormalizedPoint? = null,
        backsightDistance: Double? = null
    ): AngularTurnResult {
        requireFinite(orientationBearingWcb, "Orientation bearing")
        requireFinite(targetBearingWcb, "Target bearing")
        if (orientationBearingWcb < 0.0 || orientationBearingWcb > 360.0) {
            throw SurveyValidationException("Orientation bearing must be between 0° and 360°.")
        }
        if (targetBearingWcb < 0.0 || targetBearingWcb > 360.0) {
            throw SurveyValidationException("Target bearing must be between 0° and 360°.")
        }

        val orientationDeg = cleanNegativeZero(SurveyMath.normalizeWcb(orientationBearingWcb))
        val targetDeg = cleanNegativeZero(SurveyMath.normalizeWcb(targetBearingWcb))

        var clockwiseTurn = SurveyMath.normalizeWcb(targetDeg - orientationDeg)
        var counterclockwiseTurn = SurveyMath.normalizeWcb(orientationDeg - targetDeg)

        val shortestTurnDegrees: Double
        val shortestTurnDirection: SettingOutTurnDirection
        var isAlignedZero = false
        var isOpposite180 = false

        when {
            clockwiseTurn <= ANGLE_ZERO_TOLERANCE || counterclockwiseTurn <= ANGLE_ZERO_TOLERANCE -> {
                clockwiseTurn = 0.0
                counterclockwiseTurn = 0.0
                shortestTurnDegrees = 0.0
                shortestTurnDirection = SettingOutTurnDirection.ZERO
                isAlignedZero = true
            }
            abs(clockwiseTurn - 180.0) <= ANGLE_ZERO_TOLERANCE -> {
                clockwiseTurn = 180.0
                counterclockwiseTurn = 180.0
                shortestTurnDegrees = 180.0
                shortestTurnDirection = SettingOutTurnDirection.STRAIGHT_BACK
                isOpposite180 = true
            }
            clockwiseTurn < counterclockwiseTurn -> {
                shortestTurnDegrees = clockwiseTurn
                shortestTurnDirection = SettingOutTurnDirection.CLOCKWISE
            }
            else -> {
                shortestTurnDegrees = counterclockwiseTurn
                shortestTurnDirection = SettingOutTurnDirection.COUNTERCLOCKWISE
            }
        }

        var alongOrientationMetres: Double? = null
        var perpendicularOffsetMetres: Double? = null
        if (horizontalDistance != null) {
            requireFinite(horizontalDistance, "Horizontal distance")
            if (horizontalDistance < 0.0) {
                throw SurveyValidationException("Horizontal distance cannot be negative.")
            }
            val turnRad = SurveyMath.degToRad(clockwiseTurn)
            alongOrientationMetres = requireFiniteResult(
                when {
                    isAlignedZero -> horizontalDistance
                    isOpposite180 -> -horizontalDistance
                    abs(clockwiseTurn - 90.0) <= ANGLE_ZERO_TOLERANCE ||
                        abs(clockwiseTurn - 270.0) <= ANGLE_ZERO_TOLERANCE -> 0.0
                    else -> horizontalDistance * cos(turnRad)
                },
                "Along-orientation component"
            )
            perpendicularOffsetMetres = requireFiniteResult(
                when {
                    isAlignedZero || isOpposite180 -> 0.0
                    abs(clockwiseTurn - 90.0) <= ANGLE_ZERO_TOLERANCE -> horizontalDistance
                    abs(clockwiseTurn - 270.0) <= ANGLE_ZERO_TOLERANCE -> -horizontalDistance
                    else -> horizontalDistance * sin(turnRad)
                },
                "Perpendicular offset component"
            )
        }

        return AngularTurnResult(
            orientationMode = orientationMode,
            referenceLabel = referenceLabel.trim().ifEmpty { "Reference Orientation" },
            backsightPoint = backsightPoint,
            backsightDistance = backsightDistance,
            orientationBearingDegrees = orientationDeg,
            orientationBearingRadians = SurveyMath.degToRad(orientationDeg),
            orientationBearingDms = SurveyMath.decimalToDms(orientationDeg, 2),
            orientationQb = SurveyMath.wcbToQb(orientationDeg),
            targetBearingDegrees = targetDeg,
            clockwiseTurnDegrees = clockwiseTurn,
            clockwiseTurnDms = SurveyMath.decimalToDms(clockwiseTurn, 2),
            counterclockwiseTurnDegrees = counterclockwiseTurn,
            counterclockwiseTurnDms = SurveyMath.decimalToDms(counterclockwiseTurn, 2),
            shortestTurnDegrees = shortestTurnDegrees,
            shortestTurnDms = SurveyMath.decimalToDms(shortestTurnDegrees, 2),
            shortestTurnDirection = shortestTurnDirection,
            isAlignedZero = isAlignedZero,
            isOpposite180 = isOpposite180,
            alongOrientationMetres = alongOrientationMetres,
            perpendicularOffsetMetres = perpendicularOffsetMetres
        )
    }

    fun resolveSettingOutOrientation(
        station: SettingOutStation,
        orientation: SettingOutOrientationInput?
    ): ResolvedSettingOutOrientation? {
        if (orientation == null || orientation.mode == SettingOutOrientationMode.NONE) {
            return null
        }

        val stn = normalizeStation(station)

        return when (orientation.mode) {
            SettingOutOrientationMode.KNOWN_BEARING -> {
                val wcb = resolveWcbInput(
                    angleFormat = orientation.angleFormat,
                    bearingSystem = orientation.bearingSystem,
                    bearingDecimal = orientation.bearingDecimal,
                    bearingDms = orientation.bearingDms,
                    labelPrefix = "Orientation bearing"
                )
                ResolvedSettingOutOrientation(
                    mode = SettingOutOrientationMode.KNOWN_BEARING,
                    referenceLabel = "Known Reference Bearing",
                    orientationBearingDegrees = wcb,
                    orientationBearingRadians = SurveyMath.degToRad(wcb),
                    orientationBearingDms = SurveyMath.decimalToDms(wcb, 2),
                    orientationQb = SurveyMath.wcbToQb(wcb),
                    backsightPoint = null,
                    backsightDistance = null
                )
            }
            SettingOutOrientationMode.BACKSIGHT_POINT -> {
                val rawBsE = orientation.backsightEasting
                    ?: throw SurveyValidationException("Backsight point Easting is required for backsight point orientation.")
                val rawBsN = orientation.backsightNorthing
                    ?: throw SurveyValidationException("Backsight point Northing is required for backsight point orientation.")
                val bsE = requireBoundedCoordinate(rawBsE, "Backsight Easting")
                val bsN = requireBoundedCoordinate(rawBsN, "Backsight Northing")
                val bsId = (orientation.backsightPointId ?: "").trim().ifEmpty { "BS-1" }
                val bsDesc = orientation.backsightDescription?.trim()?.ifEmpty { null }

                if (bsE == stn.easting && bsN == stn.northing) {
                    throw SurveyValidationException(
                        "Backsight point \"$bsId\" has identical coordinates to occupied station \"${stn.pointId}\". Orientation bearing is undefined when distance is zero."
                    )
                }

                val inverse = SurveyMath.calculateDistanceAndBearing(
                    DistanceInput(
                        pointAName = stn.pointId,
                        pointBName = bsId,
                        eastingA = stn.easting,
                        northingA = stn.northing,
                        eastingB = bsE,
                        northingB = bsN
                    )
                )

                ResolvedSettingOutOrientation(
                    mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                    referenceLabel = bsId,
                    orientationBearingDegrees = inverse.wcbDegrees,
                    orientationBearingRadians = SurveyMath.degToRad(inverse.wcbDegrees),
                    orientationBearingDms = inverse.wcbDms,
                    orientationQb = inverse.qb,
                    backsightPoint = SettingOutNormalizedPoint(bsId, bsE, bsN, bsDesc),
                    backsightDistance = inverse.distance
                )
            }
            SettingOutOrientationMode.NONE -> null
        }
    }

    private fun buildFieldGuidance(
        stationId: String,
        targetId: String,
        distance: Double,
        wcbDegrees: Double?,
        wcbDms: DmsValue?,
        direction: StakeoutDirection,
        turn: AngularTurnResult?
    ): SettingOutGuidance {
        if (wcbDegrees == null || wcbDms == null) {
            return SettingOutGuidance(
                directionSummary = "$targetId is coincident with occupied station $stationId (horizontal distance = 0 m; bearing is undefined).",
                distanceInstruction = "Horizontal distance is ${SurveyMath.formatFixedClean(0.0, 4)} m.",
                northSouthInstruction = direction.northSouthMove,
                eastWestInstruction = direction.eastWestMove,
                turnInstruction = null,
                inOutInstruction = null,
                disclaimer = MATHEMATICAL_GUIDANCE_DISCLAIMER
            )
        }

        val distFmt = "${SurveyMath.formatFixedClean(distance, 4)} m"
        val wcbFmt = "${SurveyMath.formatFixedClean(wcbDegrees, 4)}° (${wcbDms.formatted()})"

        val directionSummary = if (distance == 0.0) {
            "Zero horizontal distance along entered WCB $wcbFmt (${direction.quadrantLabel}); computed point coincides with $stationId."
        } else {
            "${direction.quadrantLabel} · WCB $wcbFmt from $stationId to $targetId."
        }
        val distanceInstruction = "Measure $distFmt horizontally from $stationId toward $targetId."

        var turnInstruction: String? = null
        var inOutInstruction: String? = null

        if (turn != null) {
            val refText = "${turn.referenceLabel} (${SurveyMath.formatFixedClean(turn.orientationBearingDegrees, 4)}°)"
            turnInstruction = when {
                turn.isAlignedZero ->
                    "Target lies directly along $refText — turn 0° 00' 00.00\" (0.0000°)."
                turn.isOpposite180 ->
                    "From $refText, turn 180° 00' 00.00\" (clockwise or counterclockwise — directly opposite)."
                turn.shortestTurnDirection == SettingOutTurnDirection.CLOCKWISE ->
                    "From $refText, turn Right (Clockwise) ${SurveyMath.formatFixedClean(turn.shortestTurnDegrees, 4)}° (${turn.shortestTurnDms.formatted()}). Full CCW angle: ${SurveyMath.formatFixedClean(turn.counterclockwiseTurnDegrees, 4)}°."
                else ->
                    "From $refText, turn Left (Counterclockwise) ${SurveyMath.formatFixedClean(turn.shortestTurnDegrees, 4)}° (${turn.shortestTurnDms.formatted()}). Full CW angle: ${SurveyMath.formatFixedClean(turn.clockwiseTurnDegrees, 4)}°."
            }

            if (turn.alongOrientationMetres != null && turn.perpendicularOffsetMetres != null) {
                val along = turn.alongOrientationMetres
                val perp = turn.perpendicularOffsetMetres
                val alongTol = DELTA_ZERO_TOLERANCE * max(1.0, distance)
                val alongPhrase = when {
                    abs(along) <= alongTol -> "0.0000 m along reference axis (perpendicular)"
                    along > 0.0 -> "Out ${SurveyMath.formatFixedClean(along, 4)} m forward along orientation line"
                    else -> "Back ${SurveyMath.formatFixedClean(abs(along), 4)} m opposite orientation line"
                }
                val perpPhrase = when {
                    abs(perp) <= alongTol -> "0.0000 m lateral offset (on line)"
                    perp > 0.0 -> "${SurveyMath.formatFixedClean(perp, 4)} m Right of orientation line"
                    else -> "${SurveyMath.formatFixedClean(abs(perp), 4)} m Left of orientation line"
                }
                inOutInstruction = "$alongPhrase; $perpPhrase."
            }
        }

        return SettingOutGuidance(
            directionSummary = directionSummary,
            distanceInstruction = distanceInstruction,
            northSouthInstruction = direction.northSouthMove,
            eastWestInstruction = direction.eastWestMove,
            turnInstruction = turnInstruction,
            inOutInstruction = inOutInstruction,
            disclaimer = MATHEMATICAL_GUIDANCE_DISCLAIMER
        )
    }

    fun calculateSettingOutFromCoordinates(input: SettingOutCoordinateInput): SettingOutResult {
        val stn = normalizeStation(input.station)
        val targetId = input.target.pointId.trim().ifEmpty { "TP-SET" }
        val targetE = requireBoundedCoordinate(input.target.easting, "Target Easting")
        val targetN = requireBoundedCoordinate(input.target.northing, "Target Northing")
        val targetDesc = input.target.description?.trim()?.ifEmpty { null }
        val targetNorm = SettingOutNormalizedPoint(targetId, targetE, targetN, targetDesc)

        val orientationResolved = resolveSettingOutOrientation(input.station, input.orientation)
        val warnings = mutableListOf<SettingOutWarning>()

        if (targetE == stn.easting && targetN == stn.northing) {
            if (input.rejectCoincidentTarget) {
                throw SurveyValidationException(
                    "Occupied station \"${stn.pointId}\" and target \"$targetId\" have identical coordinates. Bearing is undefined when horizontal distance is zero."
                )
            }
            warnings.add(
                SettingOutWarning(
                    code = SettingOutWarningCode.COINCIDENT_STATION_AND_TARGET,
                    message = "Occupied station \"${stn.pointId}\" and target \"$targetId\" have identical coordinates (ΔE = 0, ΔN = 0, D = 0). Whole-circle bearing is undefined."
                )
            )
            val direction = classifyStakeoutDirection(null, 0.0, 0.0, 0.0)
            val guidance = buildFieldGuidance(
                stationId = stn.pointId,
                targetId = targetId,
                distance = 0.0,
                wcbDegrees = null,
                wcbDms = null,
                direction = direction,
                turn = null
            )
            return SettingOutResult(
                mode = SettingOutMode.COORDINATE_INVERSE,
                station = stn,
                target = targetNorm,
                deltaE = 0.0,
                deltaN = 0.0,
                horizontalDistance = 0.0,
                isZeroDistance = true,
                isTargetBearingDefined = false,
                isCoincidentZeroDistance = true,
                targetBearingDegrees = null,
                targetBearingRadians = null,
                targetBearingDms = null,
                targetQb = null,
                direction = direction,
                isOrientationSupplied = orientationResolved != null,
                orientationMode = orientationResolved?.mode ?: SettingOutOrientationMode.NONE,
                orientationBearingDegrees = orientationResolved?.orientationBearingDegrees,
                orientationBearingRadians = orientationResolved?.orientationBearingRadians,
                orientationBearingDms = orientationResolved?.orientationBearingDms,
                orientationQb = orientationResolved?.orientationQb,
                backsightPoint = orientationResolved?.backsightPoint,
                backsightDistance = orientationResolved?.backsightDistance,
                turn = null,
                guidance = guidance,
                warnings = warnings
            )
        }

        val inverse = SurveyMath.calculateDistanceAndBearing(
            DistanceInput(
                pointAName = stn.pointId,
                pointBName = targetId,
                eastingA = stn.easting,
                northingA = stn.northing,
                eastingB = targetE,
                northingB = targetN
            )
        )

        val deltaE = requireFiniteResult(inverse.deltaE, "ΔE")
        val deltaN = requireFiniteResult(inverse.deltaN, "ΔN")
        val distance = requireFiniteResult(inverse.distance, "Horizontal distance")
        val wcbRad = SurveyMath.degToRad(inverse.wcbDegrees)

        val direction = classifyStakeoutDirection(inverse.wcbDegrees, deltaE, deltaN, distance)

        val turn = orientationResolved?.let {
            calculateAngularTurn(
                orientationBearingWcb = it.orientationBearingDegrees,
                targetBearingWcb = inverse.wcbDegrees,
                horizontalDistance = distance,
                orientationMode = it.mode,
                referenceLabel = it.referenceLabel,
                backsightPoint = it.backsightPoint,
                backsightDistance = it.backsightDistance
            )
        }

        if (turn?.isAlignedZero == true) {
            warnings.add(
                SettingOutWarning(
                    code = SettingOutWarningCode.ALIGNED_ZERO_TURN,
                    message = "Target bearing matches the reference orientation bearing (0° horizontal turn)."
                )
            )
        } else if (turn?.isOpposite180 == true) {
            warnings.add(
                SettingOutWarning(
                    code = SettingOutWarningCode.OPPOSITE_TURN_180_AMBIGUITY,
                    message = "Target bearing is directly opposite (180°) to the reference orientation; clockwise and counterclockwise turns are equal (180°)."
                )
            )
        }

        val guidance = buildFieldGuidance(
            stationId = stn.pointId,
            targetId = targetId,
            distance = distance,
            wcbDegrees = inverse.wcbDegrees,
            wcbDms = inverse.wcbDms,
            direction = direction,
            turn = turn
        )

        return SettingOutResult(
            mode = SettingOutMode.COORDINATE_INVERSE,
            station = stn,
            target = targetNorm,
            deltaE = deltaE,
            deltaN = deltaN,
            horizontalDistance = distance,
            isZeroDistance = false,
            isTargetBearingDefined = true,
            isCoincidentZeroDistance = false,
            targetBearingDegrees = inverse.wcbDegrees,
            targetBearingRadians = wcbRad,
            targetBearingDms = inverse.wcbDms,
            targetQb = inverse.qb,
            direction = direction,
            isOrientationSupplied = orientationResolved != null,
            orientationMode = orientationResolved?.mode ?: SettingOutOrientationMode.NONE,
            orientationBearingDegrees = orientationResolved?.orientationBearingDegrees,
            orientationBearingRadians = orientationResolved?.orientationBearingRadians,
            orientationBearingDms = orientationResolved?.orientationBearingDms,
            orientationQb = orientationResolved?.orientationQb,
            backsightPoint = orientationResolved?.backsightPoint,
            backsightDistance = orientationResolved?.backsightDistance,
            turn = turn,
            guidance = guidance,
            warnings = warnings
        )
    }

    fun calculateSettingOutFromPolar(input: SettingOutPolarInput): SettingOutResult {
        val stn = normalizeStation(input.station)
        val targetId = input.targetPointId.trim().ifEmpty { "TP-SET" }
        val targetDesc = input.targetDescription?.trim()?.ifEmpty { null }

        requireFinite(input.horizontalDistance, "Horizontal distance")
        if (input.horizontalDistance < 0.0) {
            throw SurveyValidationException("Horizontal distance cannot be negative.")
        }
        if (input.horizontalDistance > MAX_DISTANCE) {
            throw SurveyValidationException(
                "Horizontal distance exceeds the safe computational limit ($MAX_DISTANCE m)."
            )
        }
        val cleanDistance = cleanNegativeZero(input.horizontalDistance)

        val stakeoutWcb = resolveWcbInput(
            angleFormat = input.angleFormat,
            bearingSystem = input.bearingSystem,
            bearingDecimal = input.bearingDecimal,
            bearingDms = input.bearingDms,
            labelPrefix = "Stakeout bearing"
        )

        val orientationResolved = resolveSettingOutOrientation(input.station, input.orientation)

        val forward = SurveyMath.calculateCoordinates(
            CoordinateInput(
                startStation = stn.pointId,
                targetStation = targetId,
                startEasting = stn.easting,
                startNorthing = stn.northing,
                bearingSystem = BearingSystem.WCB,
                angleFormat = AngleFormat.DECIMAL,
                bearingDecimal = stakeoutWcb,
                distance = cleanDistance
            )
        )

        val deltaE = requireFiniteResult(forward.departure, "ΔE (Departure)")
        val deltaN = requireFiniteResult(forward.latitude, "ΔN (Latitude)")
        val newEasting = requireFiniteResult(forward.newEasting, "Target Easting")
        val newNorthing = requireFiniteResult(forward.newNorthing, "Target Northing")
        val wcbRad = SurveyMath.degToRad(forward.wcbDegrees)

        val isZeroDist = cleanDistance == 0.0
        val warnings = mutableListOf<SettingOutWarning>()
        if (isZeroDist) {
            warnings.add(
                SettingOutWarning(
                    code = SettingOutWarningCode.ZERO_DISTANCE_STAKEOUT,
                    message = "Horizontal distance is zero; computed target point \"$targetId\" coincides with occupied station \"${stn.pointId}\"."
                )
            )
        }

        val direction = classifyStakeoutDirection(forward.wcbDegrees, deltaE, deltaN, cleanDistance)

        val turn = orientationResolved?.let {
            calculateAngularTurn(
                orientationBearingWcb = it.orientationBearingDegrees,
                targetBearingWcb = forward.wcbDegrees,
                horizontalDistance = cleanDistance,
                orientationMode = it.mode,
                referenceLabel = it.referenceLabel,
                backsightPoint = it.backsightPoint,
                backsightDistance = it.backsightDistance
            )
        }

        if (turn?.isAlignedZero == true) {
            warnings.add(
                SettingOutWarning(
                    code = SettingOutWarningCode.ALIGNED_ZERO_TURN,
                    message = "Stakeout bearing matches the reference orientation bearing (0° horizontal turn)."
                )
            )
        } else if (turn?.isOpposite180 == true) {
            warnings.add(
                SettingOutWarning(
                    code = SettingOutWarningCode.OPPOSITE_TURN_180_AMBIGUITY,
                    message = "Stakeout bearing is directly opposite (180°) to the reference orientation; clockwise and counterclockwise turns are equal (180°)."
                )
            )
        }

        val guidance = buildFieldGuidance(
            stationId = stn.pointId,
            targetId = targetId,
            distance = cleanDistance,
            wcbDegrees = forward.wcbDegrees,
            wcbDms = forward.wcbDms,
            direction = direction,
            turn = turn
        )

        return SettingOutResult(
            mode = SettingOutMode.POLAR_FORWARD,
            station = stn,
            target = SettingOutNormalizedPoint(targetId, newEasting, newNorthing, targetDesc),
            deltaE = deltaE,
            deltaN = deltaN,
            horizontalDistance = cleanDistance,
            isZeroDistance = isZeroDist,
            isTargetBearingDefined = true,
            isCoincidentZeroDistance = isZeroDist,
            targetBearingDegrees = forward.wcbDegrees,
            targetBearingRadians = wcbRad,
            targetBearingDms = forward.wcbDms,
            targetQb = forward.qb,
            direction = direction,
            isOrientationSupplied = orientationResolved != null,
            orientationMode = orientationResolved?.mode ?: SettingOutOrientationMode.NONE,
            orientationBearingDegrees = orientationResolved?.orientationBearingDegrees,
            orientationBearingRadians = orientationResolved?.orientationBearingRadians,
            orientationBearingDms = orientationResolved?.orientationBearingDms,
            orientationQb = orientationResolved?.orientationQb,
            backsightPoint = orientationResolved?.backsightPoint,
            backsightDistance = orientationResolved?.backsightDistance,
            turn = turn,
            guidance = guidance,
            warnings = warnings
        )
    }

    fun formatSettingOutResult(
        result: SettingOutResult,
        options: SettingOutFormatOptions = SettingOutFormatOptions()
    ): SettingOutFormatted {
        return SettingOutFormatted(
            stationCoords = "${SurveyMath.formatFixedClean(result.station.easting, options.coordinatePrecision)} E, ${SurveyMath.formatFixedClean(result.station.northing, options.coordinatePrecision)} N",
            targetCoords = "${SurveyMath.formatFixedClean(result.target.easting, options.coordinatePrecision)} E, ${SurveyMath.formatFixedClean(result.target.northing, options.coordinatePrecision)} N",
            deltaE = "${SurveyMath.formatSignedFixed(result.deltaE, options.distancePrecision)} m",
            deltaN = "${SurveyMath.formatSignedFixed(result.deltaN, options.distancePrecision)} m",
            horizontalDistance = "${SurveyMath.formatFixedClean(result.horizontalDistance, options.distancePrecision)} m",
            targetBearingDecimal = result.targetBearingDegrees?.let { "${SurveyMath.formatFixedClean(it, options.bearingDecimalPrecision)}°" },
            targetBearingDms = result.targetBearingDms?.formatted(options.dmsSecondsPrecision),
            targetQbDms = result.targetQb?.formattedDms(),
            targetQbDecimal = result.targetQb?.formattedDecimal(options.qbDecimalPrecision),
            orientationBearingDecimal = result.orientationBearingDegrees?.let { "${SurveyMath.formatFixedClean(it, options.bearingDecimalPrecision)}°" },
            orientationBearingDms = result.orientationBearingDms?.formatted(options.dmsSecondsPrecision),
            clockwiseTurnDecimal = result.turn?.let { "${SurveyMath.formatFixedClean(it.clockwiseTurnDegrees, options.bearingDecimalPrecision)}°" },
            clockwiseTurnDms = result.turn?.clockwiseTurnDms?.formatted(options.dmsSecondsPrecision),
            counterclockwiseTurnDecimal = result.turn?.let { "${SurveyMath.formatFixedClean(it.counterclockwiseTurnDegrees, options.bearingDecimalPrecision)}°" },
            counterclockwiseTurnDms = result.turn?.counterclockwiseTurnDms?.formatted(options.dmsSecondsPrecision),
            shortestTurnDecimal = result.turn?.let { "${SurveyMath.formatFixedClean(it.shortestTurnDegrees, options.bearingDecimalPrecision)}°" },
            shortestTurnDms = result.turn?.shortestTurnDms?.formatted(options.dmsSecondsPrecision)
        )
    }
}
