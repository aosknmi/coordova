package com.coordova.app.domain.surveying

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.pow
import kotlin.math.round
import kotlin.math.sin

object SurveyMath {
    private const val EPSILON = 1e-12

    fun degToRad(degrees: Double): Double {
        requireFinite(degrees, "Angle in degrees")
        return degrees * (PI / 180.0)
    }

    fun radToDeg(radians: Double): Double {
        requireFinite(radians, "Angle in radians")
        return radians * (180.0 / PI)
    }

    fun normalizeWcb(degrees: Double): Double {
        requireFinite(degrees, "Bearing")
        var normalized = ((degrees % 360.0) + 360.0) % 360.0
        if (abs(normalized - 360.0) < EPSILON || abs(normalized) < EPSILON) {
            normalized = 0.0
        }
        return normalized
    }

    fun dmsToDecimal(
        degrees: Int,
        minutes: Int,
        seconds: Double,
        allowNegative: Boolean = true,
        isNegative: Boolean = false
    ): Double {
        requireFinite(seconds, "Seconds")
        val neg = degrees < 0 || isNegative
        if (!allowNegative && neg) {
            throw SurveyValidationException("Degrees cannot be negative for this bearing format.")
        }
        if (minutes < 0 || minutes >= 60) {
            throw SurveyValidationException("Minutes must be between 0 and 59.")
        }
        if (seconds < 0.0 || seconds >= 60.0) {
            throw SurveyValidationException("Seconds must be >= 0 and < 60.")
        }
        val sign = if (neg) -1.0 else 1.0
        return sign * (abs(degrees).toDouble() + minutes / 60.0 + seconds / 3600.0)
    }

    fun decimalToDms(decimalDegrees: Double, secondsDecimals: Int = 2): DmsValue {
        requireFinite(decimalDegrees, "Decimal degrees")
        val sign = if (decimalDegrees < 0.0) -1 else 1
        val absVal = abs(decimalDegrees)
        val factor = 10.0.pow(secondsDecimals)
        val totalSeconds = round(absVal * 3600.0 * factor) / factor

        var degrees = floor(totalSeconds / 3600.0).toInt()
        val remAfterDeg = totalSeconds - degrees * 3600.0
        var minutes = floor(remAfterDeg / 60.0).toInt()
        var seconds = round((remAfterDeg - minutes * 60.0) * factor) / factor

        if (seconds >= 60.0) {
            seconds = 0.0
            minutes += 1
        }
        if (minutes >= 60) {
            minutes = 0
            degrees += 1
        }
        val effectiveSign = if (degrees == 0 && minutes == 0 && seconds == 0.0) 1 else sign
        return DmsValue(effectiveSign, degrees, minutes, seconds)
    }

    fun wcbToQb(wcbDegrees: Double): QuadrantalBearing {
        val wcb = normalizeWcb(wcbDegrees)
        val quadrant: Quadrant
        var angleDegrees: Double

        when {
            wcb <= 90.0 -> {
                quadrant = Quadrant.NE
                angleDegrees = wcb
            }
            wcb <= 180.0 -> {
                quadrant = Quadrant.SE
                angleDegrees = 180.0 - wcb
            }
            wcb < 270.0 -> {
                quadrant = Quadrant.SW
                angleDegrees = wcb - 180.0
            }
            else -> {
                quadrant = Quadrant.NW
                angleDegrees = 360.0 - wcb
            }
        }
        if (abs(angleDegrees) < EPSILON) angleDegrees = 0.0
        return QuadrantalBearing(quadrant, angleDegrees, decimalToDms(angleDegrees, 2))
    }

    fun qbToWcb(quadrant: Quadrant, angleDegrees: Double): Double {
        requireFinite(angleDegrees, "Quadrantal bearing angle")
        if (angleDegrees < 0.0 || angleDegrees > 90.0) {
            throw SurveyValidationException("Quadrantal bearing angle must be between 0° and 90°.")
        }
        val raw = when (quadrant) {
            Quadrant.NE -> angleDegrees
            Quadrant.SE -> 180.0 - angleDegrees
            Quadrant.SW -> 180.0 + angleDegrees
            Quadrant.NW -> 360.0 - angleDegrees
        }
        return normalizeWcb(raw)
    }

    fun calculateCoordinates(input: CoordinateInput): CoordinateResult {
        val startStation = input.startStation.trim()
        if (startStation.isEmpty()) {
            throw SurveyValidationException("Starting station name is required.")
        }
        val targetStation = input.targetStation.trim().ifEmpty { "$startStation-NEXT" }
        requireFinite(input.startEasting, "Starting Easting")
        requireFinite(input.startNorthing, "Starting Northing")
        requireFinite(input.distance, "Distance")
        if (input.distance < 0.0) {
            throw SurveyValidationException("Distance cannot be negative.")
        }

        val angle = when (input.angleFormat) {
            AngleFormat.DECIMAL -> {
                val dec = input.bearingDecimal
                    ?: throw SurveyValidationException("Bearing value is required.")
                requireFinite(dec, "Bearing value")
                dec
            }
            AngleFormat.DMS -> {
                val d = input.bearingDmsDegrees
                    ?: throw SurveyValidationException("Bearing degrees are required.")
                val m = input.bearingDmsMinutes
                    ?: throw SurveyValidationException("Bearing minutes are required.")
                val s = input.bearingDmsSeconds
                    ?: throw SurveyValidationException("Bearing seconds are required.")
                dmsToDecimal(d, m, s, allowNegative = false)
            }
        }

        val wcbDegrees = when (input.bearingSystem) {
            BearingSystem.WCB -> {
                if (angle < 0.0 || angle > 360.0) {
                    throw SurveyValidationException("Whole Circle Bearing must be between 0° and 360°.")
                }
                normalizeWcb(angle)
            }
            BearingSystem.QB -> qbToWcb(input.quadrant, angle)
        }

        val wcbRad = degToRad(wcbDegrees)
        val departure = input.distance * sin(wcbRad)
        val latitude = input.distance * cos(wcbRad)
        val newEasting = input.startEasting + departure
        val newNorthing = input.startNorthing + latitude

        return CoordinateResult(
            startStation = startStation,
            targetStation = targetStation,
            startEasting = input.startEasting,
            startNorthing = input.startNorthing,
            wcbDegrees = wcbDegrees,
            wcbDms = decimalToDms(wcbDegrees, 2),
            qb = wcbToQb(wcbDegrees),
            distance = input.distance,
            departure = departure,
            latitude = latitude,
            newEasting = newEasting,
            newNorthing = newNorthing
        )
    }

    fun calculateDistanceAndBearing(input: DistanceInput): DistanceResult {
        requireFinite(input.eastingA, "Point A Easting")
        requireFinite(input.northingA, "Point A Northing")
        requireFinite(input.eastingB, "Point B Easting")
        requireFinite(input.northingB, "Point B Northing")

        val deltaE = input.eastingB - input.eastingA
        val deltaN = input.northingB - input.northingA
        val distance = hypot(deltaE, deltaN)
        if (distance == 0.0) {
            throw SurveyValidationException(
                "Point A and Point B have identical coordinates. Bearing is undefined for zero distance."
            )
        }
        val wcbDegrees = normalizeWcb(radToDeg(atan2(deltaE, deltaN)))

        return DistanceResult(
            pointAName = input.pointAName.trim().ifEmpty { "Point A" },
            pointBName = input.pointBName.trim().ifEmpty { "Point B" },
            eastingA = input.eastingA,
            northingA = input.northingA,
            eastingB = input.eastingB,
            northingB = input.northingB,
            deltaE = deltaE,
            deltaN = deltaN,
            distance = distance,
            wcbDegrees = wcbDegrees,
            wcbDms = decimalToDms(wcbDegrees, 2),
            qb = wcbToQb(wcbDegrees)
        )
    }

    fun calculateSequentialTraverse(input: TraverseInput): TraverseResult {
        val traverseName = input.traverseName.trim()
        if (traverseName.isEmpty()) {
            throw SurveyValidationException("Traverse / project name is required.")
        }

        val startStation = input.startStation.trim()
        if (startStation.isEmpty()) {
            throw SurveyValidationException("Starting station name is required.")
        }

        requireFinite(input.startEasting, "Starting Easting")
        requireFinite(input.startNorthing, "Starting Northing")

        if (input.legs.isEmpty()) {
            throw SurveyValidationException("Add at least one traverse leg before calculating.")
        }

        var currentStation = startStation
        var currentEasting = input.startEasting
        var currentNorthing = input.startNorthing

        val visitedStations = mutableSetOf(startStation.lowercase())
        val legResults = mutableListOf<TraverseLegResult>()
        val schedule = mutableListOf(
            CoordinateScheduleRow(
                station = startStation,
                easting = input.startEasting,
                northing = input.startNorthing,
                latitude = null,
                departure = null,
                isStart = true
            )
        )
        val warnings = mutableListOf<String>()

        var totalDistanceMetres = 0.0
        var sumLatitude = 0.0
        var sumDeparture = 0.0

        for (i in input.legs.indices) {
            val leg = input.legs[i]
            val legNum = i + 1
            val fromStation = leg.fromStation.trim()
            val toStation = leg.toStation.trim()

            if (fromStation.isEmpty()) {
                throw SurveyValidationException("Leg $legNum: From station name is required.")
            }
            if (toStation.isEmpty()) {
                throw SurveyValidationException("Leg $legNum: To station name is required.")
            }
            if (fromStation != currentStation) {
                throw SurveyValidationException(
                    "Leg $legNum: From station \"$fromStation\" must match sequential station \"$currentStation\"."
                )
            }
            if (fromStation.equals(toStation, ignoreCase = true)) {
                throw SurveyValidationException(
                    "Leg $legNum: From and To stations cannot be identical (\"$toStation\")."
                )
            }

            val toKey = toStation.lowercase()
            val isFinalLeg = i == input.legs.lastIndex
            val isClosingToStart = isFinalLeg && toKey == startStation.lowercase()

            if (visitedStations.contains(toKey) && !isClosingToStart) {
                throw SurveyValidationException(
                    "Leg $legNum: Duplicate station identifier \"$toStation\". Only the final closing leg may return to \"$startStation\"."
                )
            }

            requireFinite(leg.distance, "Leg $legNum ($fromStation -> $toStation) Distance")
            if (leg.distance < 0.0) {
                throw SurveyValidationException(
                    "Leg $legNum ($fromStation -> $toStation): Distance cannot be negative."
                )
            }
            if (leg.distance == 0.0) {
                warnings.add(
                    "Leg $legNum ($fromStation -> $toStation) has zero distance; coordinates remain unchanged."
                )
            }

            val distanceMetres = if (input.distanceUnit == DistanceUnit.KILOMETRES) {
                leg.distance * 1000.0
            } else {
                leg.distance
            }

            val legCalc = try {
                calculateCoordinates(
                    CoordinateInput(
                        startStation = fromStation,
                        targetStation = toStation,
                        startEasting = currentEasting,
                        startNorthing = currentNorthing,
                        bearingSystem = input.bearingSystem,
                        angleFormat = input.angleFormat,
                        quadrant = leg.quadrant,
                        bearingDecimal = leg.bearingDecimal,
                        bearingDmsDegrees = leg.bearingDmsDegrees,
                        bearingDmsMinutes = leg.bearingDmsMinutes,
                        bearingDmsSeconds = leg.bearingDmsSeconds,
                        distance = distanceMetres
                    )
                )
            } catch (ex: SurveyValidationException) {
                throw SurveyValidationException("Leg $legNum ($fromStation -> $toStation): ${ex.message}")
            }

            visitedStations.add(toKey)

            legResults.add(
                TraverseLegResult(
                    legIndex = i,
                    fromStation = fromStation,
                    toStation = toStation,
                    wcbDegrees = legCalc.wcbDegrees,
                    wcbDms = legCalc.wcbDms,
                    qb = legCalc.qb,
                    inputDistance = leg.distance,
                    distanceMetres = distanceMetres,
                    latitude = legCalc.latitude,
                    departure = legCalc.departure,
                    resultingEasting = legCalc.newEasting,
                    resultingNorthing = legCalc.newNorthing
                )
            )

            schedule.add(
                CoordinateScheduleRow(
                    station = toStation,
                    easting = legCalc.newEasting,
                    northing = legCalc.newNorthing,
                    latitude = legCalc.latitude,
                    departure = legCalc.departure,
                    isStart = false
                )
            )

            totalDistanceMetres += distanceMetres
            sumLatitude += legCalc.latitude
            sumDeparture += legCalc.departure

            currentStation = toStation
            currentEasting = legCalc.newEasting
            currentNorthing = legCalc.newNorthing
        }

        val finalLeg = legResults.last()
        val isClosedLoop = finalLeg.toStation.equals(startStation, ignoreCase = true)
        val closingMisclosure = hypot(
            finalLeg.resultingEasting - input.startEasting,
            finalLeg.resultingNorthing - input.startNorthing
        )

        return TraverseResult(
            traverseName = traverseName,
            startStation = startStation,
            startEasting = input.startEasting,
            startNorthing = input.startNorthing,
            bearingSystem = input.bearingSystem,
            angleFormat = input.angleFormat,
            distanceUnit = input.distanceUnit,
            legs = legResults,
            schedule = schedule,
            totalDistanceMetres = totalDistanceMetres,
            sumLatitude = sumLatitude,
            sumDeparture = sumDeparture,
            closingMisclosure = closingMisclosure,
            isClosedLoop = isClosedLoop,
            warnings = warnings
        )
    }

    fun formatFixedClean(value: Double, decimals: Int = 4): String {
        if (!value.isFinite()) return "NaN"
        val threshold = 0.5 * 10.0.pow(-decimals)
        val clean = if (abs(value) < threshold) 0.0 else value
        return "%.${decimals}f".format(java.util.Locale.US, clean)
    }

    fun formatSignedFixed(value: Double, decimals: Int = 4): String {
        if (!value.isFinite()) return "NaN"
        val threshold = 0.5 * 10.0.pow(-decimals)
        val clean = if (abs(value) < threshold) 0.0 else value
        val formatted = "%.${decimals}f".format(java.util.Locale.US, clean)
        return if (clean > 0.0) "+$formatted" else formatted
    }

    fun exportTraverseScheduleToCsv(result: TraverseResult): String {
        val header = "Station,Easting (m),Northing (m),Latitude (m),Departure (m)"
        val rows = result.schedule.map { row ->
            val station = escapeCsvCell(row.station)
            val easting = formatFixedClean(row.easting, 4)
            val northing = formatFixedClean(row.northing, 4)
            val lat = row.latitude?.let { formatFixedClean(it, 4) } ?: ""
            val dep = row.departure?.let { formatFixedClean(it, 4) } ?: ""
            "$station,$easting,$northing,$lat,$dep"
        }
        return (listOf(header) + rows).joinToString("\n")
    }

    private fun escapeCsvCell(value: String): String {
        return if (value.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) {
            "\"${value.replace("\"", "\"\"")}\""
        } else {
            value
        }
    }

    private const val ZERO_TOLERANCE = 1e-12
    private const val CLOSURE_TOLERANCE = 1e-6

    private data class ComputedAdjustmentLeg(
        val legIndex: Int,
        val fromStation: String,
        val toStation: String,
        val distanceMetres: Double,
        val effectiveWcbDegrees: Double,
        val latitude: Double,
        val departure: Double
    )

    private fun shortestSignedAngleDelta(computedDeg: Double, referenceDeg: Double): Double {
        var diff = ((computedDeg - referenceDeg + 540.0) % 360.0) - 180.0
        if (abs(diff) < ZERO_TOLERANCE) diff = 0.0
        return diff
    }

    private fun resolveAdjustmentLegWcb(
        leg: TraverseAdjustmentLegInput,
        bearingSystem: BearingSystem,
        angleFormat: AngleFormat,
        legNum: Int
    ): Double {
        val angle = when (angleFormat) {
            AngleFormat.DECIMAL -> {
                val dec = leg.bearingDecimal
                    ?: throw SurveyValidationException("Leg $legNum: Bearing value is required.")
                requireFinite(dec, "Leg $legNum Bearing")
                dec
            }
            AngleFormat.DMS -> {
                val d = leg.bearingDmsDegrees
                    ?: throw SurveyValidationException("Leg $legNum: Bearing degrees are required.")
                val m = leg.bearingDmsMinutes
                    ?: throw SurveyValidationException("Leg $legNum: Bearing minutes are required.")
                val s = leg.bearingDmsSeconds
                    ?: throw SurveyValidationException("Leg $legNum: Bearing seconds are required.")
                dmsToDecimal(d, m, s, allowNegative = false)
            }
        }
        return when (bearingSystem) {
            BearingSystem.WCB -> {
                if (angle < 0.0 || angle > 360.0) {
                    throw SurveyValidationException("Leg $legNum: Whole Circle Bearing must be between 0° and 360°.")
                }
                normalizeWcb(angle)
            }
            BearingSystem.QB -> qbToWcb(leg.quadrant, angle)
        }
    }

    fun calculateAngularMisclosure(
        traverseType: TraverseType,
        observedAnglesDegrees: List<Double>,
        convention: AngularConvention,
        openingControlBearingWcb: Double? = null,
        closingControlBearingWcb: Double? = null
    ): AngularMisclosureComputation {
        val n = observedAnglesDegrees.size
        if (traverseType == TraverseType.CLOSED && n < 3) {
            throw SurveyValidationException("Closed polygon angular adjustment requires at least 3 interior angles.")
        }
        if (traverseType == TraverseType.LINK && n < 2) {
            throw SurveyValidationException("Link traverse angular adjustment requires at least 2 observed angles.")
        }

        for (i in observedAnglesDegrees.indices) {
            val a = observedAnglesDegrees[i]
            requireFinite(a, "Observed Angle ${i + 1}")
            if (a <= 0.0 || a >= 360.0) {
                throw SurveyValidationException("Observed Angle ${i + 1} must be strictly between 0° and 360°.")
            }
        }

        val observedSum = observedAnglesDegrees.sum()
        if (traverseType == TraverseType.CLOSED) {
            val theoreticalSum = (n - 2) * 180.0
            return AngularMisclosureComputation(
                observedSumDegrees = observedSum,
                theoreticalSumDegrees = theoreticalSum,
                angularMisclosureDegrees = observedSum - theoreticalSum
            )
        }

        val openRaw = openingControlBearingWcb
            ?: throw SurveyValidationException("Link traverse angular adjustment requires a known Opening Control Bearing.")
        val closeRaw = closingControlBearingWcb
            ?: throw SurveyValidationException("Link traverse angular adjustment requires a known Closing Control Bearing.")
        requireFinite(openRaw, "Opening Control Bearing")
        requireFinite(closeRaw, "Closing Control Bearing")

        val openWcb = normalizeWcb(openRaw)
        val closeWcb = normalizeWcb(closeRaw)
        var az = openWcb
        for (a in observedAnglesDegrees) {
            az = if (convention == AngularConvention.CLOCKWISE_INTERIOR) {
                normalizeWcb(az + 180.0 - a)
            } else {
                normalizeWcb(az + 180.0 + a)
            }
        }
        val misclosure = shortestSignedAngleDelta(az, closeWcb)
        val theoreticalSum = if (convention == AngularConvention.CLOCKWISE_INTERIOR) {
            observedSum + misclosure
        } else {
            observedSum - misclosure
        }
        return AngularMisclosureComputation(
            observedSumDegrees = observedSum,
            theoreticalSumDegrees = theoreticalSum,
            angularMisclosureDegrees = misclosure
        )
    }

    fun calculateAngularCorrections(
        stations: List<String>,
        observedAnglesDegrees: List<Double>,
        angularMisclosureDegrees: Double,
        weights: List<Double?> = emptyList()
    ): AngularCorrectionsComputation {
        val n = observedAnglesDegrees.size
        if (n == 0 || stations.size != n) {
            throw SurveyValidationException("Station labels must match observed angle count.")
        }

        val anyWeight = weights.any { it != null }
        val allWeights = weights.size == n && weights.all { it != null }
        if (anyWeight && !allWeights) {
            throw SurveyValidationException(
                "Supply positive observation weights for all angles or leave all weights blank for equal weighting."
            )
        }

        val isWeighted = allWeights
        val invWeights = if (isWeighted) {
            weights.mapIndexed { i, rawW ->
                val w = rawW!!
                requireFinite(w, "Angle ${i + 1} Weight")
                if (w <= 0.0) {
                    throw SurveyValidationException("Angle ${i + 1} weight must be greater than zero.")
                }
                1.0 / w
            }
        } else {
            emptyList()
        }
        val invWeightSum = invWeights.sum()

        val rows = observedAnglesDegrees.mapIndexed { i, obsDeg ->
            val corr = if (isWeighted) {
                -angularMisclosureDegrees * (invWeights[i] / invWeightSum)
            } else {
                -angularMisclosureDegrees / n.toDouble()
            }
            val corrected = obsDeg + corr
            AngularCorrectionRow(
                index = i,
                station = stations[i],
                observedAngleDegrees = obsDeg,
                observedAngleDms = decimalToDms(obsDeg, 2),
                weight = if (isWeighted) weights[i] else null,
                correctionDegrees = corr,
                correctedAngleDegrees = corrected,
                correctedAngleDms = decimalToDms(corrected, 2)
            )
        }
        return AngularCorrectionsComputation(isWeighted = isWeighted, rows = rows)
    }

    fun calculateLinearMisclosure(
        traverseType: TraverseType,
        startEasting: Double,
        startNorthing: Double,
        endControlEasting: Double?,
        endControlNorthing: Double?,
        distancesMetres: List<Double>,
        latitudes: List<Double>,
        departures: List<Double>
    ): LinearMisclosureResult {
        val totalLength = distancesMetres.sum()
        val sumLat = latitudes.sum()
        val sumDep = departures.sum()
        val unadjEndE = startEasting + sumDep
        val unadjEndN = startNorthing + sumLat

        var expectedE = 0.0
        var expectedN = 0.0
        if (traverseType == TraverseType.LINK) {
            val endE = endControlEasting
                ?: throw SurveyValidationException("Link traverse requires known ending control Easting.")
            val endN = endControlNorthing
                ?: throw SurveyValidationException("Link traverse requires known ending control Northing.")
            requireFinite(endE, "Ending Control Easting")
            requireFinite(endN, "Ending Control Northing")
            expectedE = endE - startEasting
            expectedN = endN - startNorthing
        }

        val misLat = sumLat - expectedN
        val misDep = sumDep - expectedE
        val e = hypot(misLat, misDep)

        return LinearMisclosureResult(
            totalLengthMetres = totalLength,
            sumLatitude = sumLat,
            sumDeparture = sumDep,
            expectedDeltaNorth = expectedN,
            expectedDeltaEast = expectedE,
            misclosureLatitude = misLat,
            misclosureDeparture = misDep,
            linearMisclosure = e,
            unadjustedEndEasting = unadjEndE,
            unadjustedEndNorthing = unadjEndN
        )
    }

    fun calculateRelativePrecision(
        totalLengthMetres: Double,
        linearMisclosure: Double
    ): RelativePrecisionResult {
        requireFinite(totalLengthMetres, "Total traverse length")
        requireFinite(linearMisclosure, "Linear misclosure")
        if (linearMisclosure <= ZERO_TOLERANCE) {
            return RelativePrecisionResult(
                totalLengthMetres = totalLengthMetres,
                linearMisclosure = 0.0,
                denominator = null,
                isZeroMisclosure = true,
                formatted = "Exact (0.0000 m misclosure)"
            )
        }
        val denom = totalLengthMetres / linearMisclosure
        val formattedDenom = java.text.NumberFormat.getIntegerInstance(java.util.Locale.US).format(round(denom).toLong())
        return RelativePrecisionResult(
            totalLengthMetres = totalLengthMetres,
            linearMisclosure = linearMisclosure,
            denominator = denom,
            isZeroMisclosure = false,
            formatted = "1 : $formattedDenom"
        )
    }

    private fun calculateBowditchInternal(
        startStation: String,
        startEasting: Double,
        startNorthing: Double,
        targetEndEasting: Double,
        targetEndNorthing: Double,
        misclosureLatitude: Double,
        misclosureDeparture: Double,
        totalLengthMetres: Double,
        legs: List<ComputedAdjustmentLeg>
    ): RuleAdjustmentResult {
        if (totalLengthMetres <= ZERO_TOLERANCE) {
            return RuleAdjustmentResult(
                method = AdjustmentMethod.BOWDITCH,
                applicable = false,
                limitationReason = "Bowditch Rule cannot be applied because total traverse perimeter P = 0 (division by zero).",
                rows = emptyList(),
                schedule = emptyList(),
                sumLatitudeCorrection = 0.0,
                sumDepartureCorrection = 0.0,
                sumAdjustedLatitude = 0.0,
                sumAdjustedDeparture = 0.0,
                finalAdjustedEasting = startEasting,
                finalAdjustedNorthing = startNorthing,
                residualClosureError = hypot(startEasting - targetEndEasting, startNorthing - targetEndNorthing),
                closureVerified = false
            )
        }

        val rows = legs.map { leg ->
            val ratio = leg.distanceMetres / totalLengthMetres
            val latCorr = -misclosureLatitude * ratio
            val depCorr = -misclosureDeparture * ratio
            LinearAdjustmentRow(
                legIndex = leg.legIndex,
                fromStation = leg.fromStation,
                toStation = leg.toStation,
                distanceMetres = leg.distanceMetres,
                effectiveWcbDegrees = leg.effectiveWcbDegrees,
                effectiveWcbDms = decimalToDms(leg.effectiveWcbDegrees, 2),
                effectiveQb = wcbToQb(leg.effectiveWcbDegrees),
                originalLatitude = leg.latitude,
                originalDeparture = leg.departure,
                latitudeCorrection = latCorr,
                departureCorrection = depCorr,
                adjustedLatitude = leg.latitude + latCorr,
                adjustedDeparture = leg.departure + depCorr
            )
        }
        return buildRuleResult(
            AdjustmentMethod.BOWDITCH,
            startStation,
            startEasting,
            startNorthing,
            targetEndEasting,
            targetEndNorthing,
            rows
        )
    }

    fun calculateBowditchAdjustment(
        startStation: String,
        startEasting: Double,
        startNorthing: Double,
        targetEndEasting: Double,
        targetEndNorthing: Double,
        misclosureLatitude: Double,
        misclosureDeparture: Double,
        totalLengthMetres: Double,
        rowsInput: List<LinearAdjustmentRow>
    ): RuleAdjustmentResult {
        val legs = rowsInput.map {
            ComputedAdjustmentLeg(
                legIndex = it.legIndex,
                fromStation = it.fromStation,
                toStation = it.toStation,
                distanceMetres = it.distanceMetres,
                effectiveWcbDegrees = it.effectiveWcbDegrees,
                latitude = it.originalLatitude,
                departure = it.originalDeparture
            )
        }
        return calculateBowditchInternal(
            startStation,
            startEasting,
            startNorthing,
            targetEndEasting,
            targetEndNorthing,
            misclosureLatitude,
            misclosureDeparture,
            totalLengthMetres,
            legs
        )
    }

    private fun calculateTransitInternal(
        startStation: String,
        startEasting: Double,
        startNorthing: Double,
        targetEndEasting: Double,
        targetEndNorthing: Double,
        misclosureLatitude: Double,
        misclosureDeparture: Double,
        legs: List<ComputedAdjustmentLeg>
    ): RuleAdjustmentResult {
        val sumAbsLat = legs.sumOf { abs(it.latitude) }
        val sumAbsDep = legs.sumOf { abs(it.departure) }

        val zeroLatWithErr = sumAbsLat <= ZERO_TOLERANCE && abs(misclosureLatitude) > ZERO_TOLERANCE
        val zeroDepWithErr = sumAbsDep <= ZERO_TOLERANCE && abs(misclosureDeparture) > ZERO_TOLERANCE
        val bothZero = sumAbsLat <= ZERO_TOLERANCE && sumAbsDep <= ZERO_TOLERANCE

        if (zeroLatWithErr || zeroDepWithErr || bothZero) {
            val reasons = mutableListOf<String>()
            if (bothZero) {
                reasons.add("Σ|Latitude| = 0 and Σ|Departure| = 0 (all legs have zero displacement)")
            } else {
                if (zeroLatWithErr) {
                    reasons.add("Σ|Latitude| = 0 while non-zero Latitude misclosure exists (all legs run East–West)")
                }
                if (zeroDepWithErr) {
                    reasons.add("Σ|Departure| = 0 while non-zero Departure misclosure exists (all legs run North–South)")
                }
            }
            return RuleAdjustmentResult(
                method = AdjustmentMethod.TRANSIT,
                applicable = false,
                limitationReason = "Transit Rule cannot be applied safely: ${reasons.joinToString("; ")}. Use Bowditch Rule instead.",
                rows = emptyList(),
                schedule = emptyList(),
                sumLatitudeCorrection = 0.0,
                sumDepartureCorrection = 0.0,
                sumAdjustedLatitude = 0.0,
                sumAdjustedDeparture = 0.0,
                finalAdjustedEasting = startEasting,
                finalAdjustedNorthing = startNorthing,
                residualClosureError = hypot(startEasting - targetEndEasting, startNorthing - targetEndNorthing),
                closureVerified = false
            )
        }

        val rows = legs.map { leg ->
            val latCorr = if (sumAbsLat <= ZERO_TOLERANCE) 0.0 else -misclosureLatitude * (abs(leg.latitude) / sumAbsLat)
            val depCorr = if (sumAbsDep <= ZERO_TOLERANCE) 0.0 else -misclosureDeparture * (abs(leg.departure) / sumAbsDep)
            LinearAdjustmentRow(
                legIndex = leg.legIndex,
                fromStation = leg.fromStation,
                toStation = leg.toStation,
                distanceMetres = leg.distanceMetres,
                effectiveWcbDegrees = leg.effectiveWcbDegrees,
                effectiveWcbDms = decimalToDms(leg.effectiveWcbDegrees, 2),
                effectiveQb = wcbToQb(leg.effectiveWcbDegrees),
                originalLatitude = leg.latitude,
                originalDeparture = leg.departure,
                latitudeCorrection = latCorr,
                departureCorrection = depCorr,
                adjustedLatitude = leg.latitude + latCorr,
                adjustedDeparture = leg.departure + depCorr
            )
        }
        return buildRuleResult(
            AdjustmentMethod.TRANSIT,
            startStation,
            startEasting,
            startNorthing,
            targetEndEasting,
            targetEndNorthing,
            rows
        )
    }

    fun calculateTransitAdjustment(
        startStation: String,
        startEasting: Double,
        startNorthing: Double,
        targetEndEasting: Double,
        targetEndNorthing: Double,
        misclosureLatitude: Double,
        misclosureDeparture: Double,
        rowsInput: List<LinearAdjustmentRow>
    ): RuleAdjustmentResult {
        val legs = rowsInput.map {
            ComputedAdjustmentLeg(
                legIndex = it.legIndex,
                fromStation = it.fromStation,
                toStation = it.toStation,
                distanceMetres = it.distanceMetres,
                effectiveWcbDegrees = it.effectiveWcbDegrees,
                latitude = it.originalLatitude,
                departure = it.originalDeparture
            )
        }
        return calculateTransitInternal(
            startStation,
            startEasting,
            startNorthing,
            targetEndEasting,
            targetEndNorthing,
            misclosureLatitude,
            misclosureDeparture,
            legs
        )
    }

    fun calculateAdjustedCoordinates(
        startStation: String,
        startEasting: Double,
        startNorthing: Double,
        rows: List<LinearAdjustmentRow>
    ): List<AdjustedCoordinateRow> {
        var currentE = startEasting
        var currentN = startNorthing
        val schedule = mutableListOf(
            AdjustedCoordinateRow(
                station = startStation,
                distanceMetres = null,
                originalLatitude = null,
                originalDeparture = null,
                latitudeCorrection = null,
                departureCorrection = null,
                adjustedLatitude = null,
                adjustedDeparture = null,
                adjustedEasting = startEasting,
                adjustedNorthing = startNorthing,
                isStart = true
            )
        )
        for (row in rows) {
            currentE += row.adjustedDeparture
            currentN += row.adjustedLatitude
            schedule.add(
                AdjustedCoordinateRow(
                    station = row.toStation,
                    distanceMetres = row.distanceMetres,
                    originalLatitude = row.originalLatitude,
                    originalDeparture = row.originalDeparture,
                    latitudeCorrection = row.latitudeCorrection,
                    departureCorrection = row.departureCorrection,
                    adjustedLatitude = row.adjustedLatitude,
                    adjustedDeparture = row.adjustedDeparture,
                    adjustedEasting = currentE,
                    adjustedNorthing = currentN,
                    isStart = false
                )
            )
        }
        return schedule
    }

    private fun buildRuleResult(
        method: AdjustmentMethod,
        startStation: String,
        startEasting: Double,
        startNorthing: Double,
        targetEndEasting: Double,
        targetEndNorthing: Double,
        rows: List<LinearAdjustmentRow>
    ): RuleAdjustmentResult {
        val schedule = calculateAdjustedCoordinates(startStation, startEasting, startNorthing, rows)
        val finalRow = schedule.last()
        val residual = hypot(finalRow.adjustedEasting - targetEndEasting, finalRow.adjustedNorthing - targetEndNorthing)
        return RuleAdjustmentResult(
            method = method,
            applicable = true,
            limitationReason = null,
            rows = rows,
            schedule = schedule,
            sumLatitudeCorrection = rows.sumOf { it.latitudeCorrection },
            sumDepartureCorrection = rows.sumOf { it.departureCorrection },
            sumAdjustedLatitude = rows.sumOf { it.adjustedLatitude },
            sumAdjustedDeparture = rows.sumOf { it.adjustedDeparture },
            finalAdjustedEasting = finalRow.adjustedEasting,
            finalAdjustedNorthing = finalRow.adjustedNorthing,
            residualClosureError = residual,
            closureVerified = residual <= CLOSURE_TOLERANCE
        )
    }

    fun calculateTraverseAdjustment(input: TraverseAdjustmentInput): TraverseAdjustmentResult {
        val projectName = input.projectName.trim()
        if (projectName.isEmpty()) {
            throw SurveyValidationException("Project name is required.")
        }
        val startStation = input.startStation.trim()
        if (startStation.isEmpty()) {
            throw SurveyValidationException("Starting control station name is required.")
        }
        requireFinite(input.startEasting, "Starting Easting")
        requireFinite(input.startNorthing, "Starting Northing")

        if (input.legs.size < 2) {
            throw SurveyValidationException("Traverse adjustment requires at least 2 connected traverse legs.")
        }

        var targetEndStation = startStation
        var targetEndEasting = input.startEasting
        var targetEndNorthing = input.startNorthing

        if (input.traverseType == TraverseType.LINK) {
            val endStn = (input.endControlStation ?: "").trim()
            if (endStn.isEmpty()) {
                throw SurveyValidationException("Link traverse requires an ending control station name.")
            }
            if (endStn.equals(startStation, ignoreCase = true)) {
                throw SurveyValidationException(
                    "Link traverse ending control station must differ from starting station (otherwise select Closed Traverse)."
                )
            }
            targetEndStation = endStn
            targetEndEasting = input.endControlEasting
                ?: throw SurveyValidationException("Ending Control Easting is required for Link Traverse.")
            targetEndNorthing = input.endControlNorthing
                ?: throw SurveyValidationException("Ending Control Northing is required for Link Traverse.")
            requireFinite(targetEndEasting, "Ending Control Easting")
            requireFinite(targetEndNorthing, "Ending Control Northing")
        }

        val visited = mutableSetOf(startStation.lowercase())
        var currentStation = startStation
        val warnings = mutableListOf<String>()

        data class ParsedLeg(
            val legIndex: Int,
            val fromStation: String,
            val toStation: String,
            val distanceMetres: Double,
            val initialWcbDegrees: Double
        )

        val parsedLegs = input.legs.mapIndexed { i, leg ->
            val legNum = i + 1
            val fromStation = leg.fromStation.trim()
            val toStation = leg.toStation.trim()
            if (fromStation.isEmpty()) {
                throw SurveyValidationException("Leg $legNum: From station is required.")
            }
            if (toStation.isEmpty()) {
                throw SurveyValidationException("Leg $legNum: To station is required.")
            }
            if (fromStation != currentStation) {
                throw SurveyValidationException(
                    "Leg $legNum: From station \"$fromStation\" must match sequential station \"$currentStation\"."
                )
            }
            if (fromStation.equals(toStation, ignoreCase = true)) {
                throw SurveyValidationException(
                    "Leg $legNum: From and To stations cannot be identical (\"$toStation\")."
                )
            }
            val toKey = toStation.lowercase()
            val isFinal = i == input.legs.lastIndex
            val closesToStart = isFinal && toKey == startStation.lowercase()
            if (visited.contains(toKey) && !closesToStart) {
                throw SurveyValidationException("Leg $legNum: Duplicate station identifier \"$toStation\".")
            }

            requireFinite(leg.distance, "Leg $legNum ($fromStation -> $toStation) Distance")
            if (leg.distance < 0.0) {
                throw SurveyValidationException("Leg $legNum ($fromStation -> $toStation): Distance cannot be negative.")
            }
            if (leg.distance == 0.0) {
                warnings.add("Leg $legNum ($fromStation -> $toStation) has zero observed distance.")
            }
            val distM = if (input.distanceUnit == DistanceUnit.KILOMETRES) leg.distance * 1000.0 else leg.distance
            val initWcb = resolveAdjustmentLegWcb(leg, input.bearingSystem, input.angleFormat, legNum)

            visited.add(toKey)
            currentStation = toStation
            ParsedLeg(i, fromStation, toStation, distM, initWcb)
        }

        val finalToStation = parsedLegs.last().toStation
        if (input.traverseType == TraverseType.CLOSED) {
            if (!finalToStation.equals(startStation, ignoreCase = true)) {
                throw SurveyValidationException(
                    "Closed Traverse must terminate back at starting station \"$startStation\" (currently ends at \"$finalToStation\")."
                )
            }
        } else {
            if (!finalToStation.equals(targetEndStation, ignoreCase = true)) {
                throw SurveyValidationException(
                    "Link Traverse final leg must terminate at ending control station \"$targetEndStation\" (currently ends at \"$finalToStation\")."
                )
            }
        }

        var effectiveWcbs = parsedLegs.map { it.initialWcbDegrees }
        val angularStage = if (!input.hasAngularObservations) {
            AngularAdjustmentStageResult(
                status = AngularStatus.NOT_PERFORMED,
                statusMessage = "Angular observations were not supplied; angular adjustment cannot be performed. Linear adjustment uses the entered leg bearings directly.",
                isWeighted = false,
                convention = null,
                observedSumDegrees = null,
                theoreticalSumDegrees = null,
                angularMisclosureDegrees = null,
                angularMisclosureDms = null,
                corrections = emptyList(),
                recomputedLegWcbDegrees = effectiveWcbs
            )
        } else {
            val expectedCount = if (input.traverseType == TraverseType.CLOSED) parsedLegs.size else parsedLegs.size + 1
            if (input.observedAngles.size != expectedCount) {
                throw SurveyValidationException(
                    if (input.traverseType == TraverseType.CLOSED) {
                        "Closed polygon angular adjustment requires $expectedCount interior angles."
                    } else {
                        "Link traverse angular adjustment requires $expectedCount observed angles."
                    }
                )
            }

            val angleValuesDeg = input.observedAngles.mapIndexed { i, ang ->
                if (input.angleFormat == AngleFormat.DECIMAL) {
                    val v = ang.angleDecimal
                        ?: throw SurveyValidationException("Observed Angle ${i + 1} is required.")
                    requireFinite(v, "Observed Angle ${i + 1}")
                    v
                } else {
                    val d = ang.angleDmsDegrees
                        ?: throw SurveyValidationException("Observed Angle ${i + 1} degrees required.")
                    val m = ang.angleDmsMinutes
                        ?: throw SurveyValidationException("Observed Angle ${i + 1} minutes required.")
                    val s = ang.angleDmsSeconds
                        ?: throw SurveyValidationException("Observed Angle ${i + 1} seconds required.")
                    dmsToDecimal(d, m, s, allowNegative = false)
                }
            }

            val misclosureInfo = calculateAngularMisclosure(
                traverseType = input.traverseType,
                observedAnglesDegrees = angleValuesDeg,
                convention = input.angularConvention,
                openingControlBearingWcb = input.openingControlBearingWcb,
                closingControlBearingWcb = input.closingControlBearingWcb
            )

            val effectiveMisclosureForCorrection = if (
                input.traverseType == TraverseType.LINK &&
                input.angularConvention == AngularConvention.CLOCKWISE_INTERIOR
            ) {
                -misclosureInfo.angularMisclosureDegrees
            } else {
                misclosureInfo.angularMisclosureDegrees
            }

            val corrComp = calculateAngularCorrections(
                stations = input.observedAngles.mapIndexed { i, a -> a.station.trim().ifEmpty { "Angle ${i + 1}" } },
                observedAnglesDegrees = angleValuesDeg,
                angularMisclosureDegrees = effectiveMisclosureForCorrection,
                weights = input.observedAngles.map { it.weight }
            )

            val recomputed = mutableListOf<Double>()
            if (input.traverseType == TraverseType.CLOSED) {
                var az = parsedLegs[0].initialWcbDegrees
                recomputed.add(az)
                for (i in 1 until parsedLegs.size) {
                    val corrAng = corrComp.rows[i].correctedAngleDegrees
                    az = if (input.angularConvention == AngularConvention.CLOCKWISE_INTERIOR) {
                        normalizeWcb(az + 180.0 - corrAng)
                    } else {
                        normalizeWcb(az + 180.0 + corrAng)
                    }
                    recomputed.add(az)
                }
            } else {
                var az = normalizeWcb(input.openingControlBearingWcb!!)
                for (i in parsedLegs.indices) {
                    val corrAng = corrComp.rows[i].correctedAngleDegrees
                    az = if (input.angularConvention == AngularConvention.CLOCKWISE_INTERIOR) {
                        normalizeWcb(az + 180.0 - corrAng)
                    } else {
                        normalizeWcb(az + 180.0 + corrAng)
                    }
                    recomputed.add(az)
                }
            }

            effectiveWcbs = recomputed
            AngularAdjustmentStageResult(
                status = AngularStatus.ADJUSTED,
                statusMessage = if (corrComp.isWeighted) {
                    "Angular misclosure balanced using inverse-weight proportional corrections; leg bearings recomputed."
                } else {
                    "Angular misclosure balanced equally across observed angles; leg bearings recomputed."
                },
                isWeighted = corrComp.isWeighted,
                convention = input.angularConvention,
                observedSumDegrees = misclosureInfo.observedSumDegrees,
                theoreticalSumDegrees = misclosureInfo.theoreticalSumDegrees,
                angularMisclosureDegrees = misclosureInfo.angularMisclosureDegrees,
                angularMisclosureDms = decimalToDms(misclosureInfo.angularMisclosureDegrees, 2),
                corrections = corrComp.rows,
                recomputedLegWcbDegrees = recomputed
            )
        }

        var runningE = input.startEasting
        var runningN = input.startNorthing
        val computedLegs = parsedLegs.mapIndexed { idx, leg ->
            val calc = calculateCoordinates(
                CoordinateInput(
                    startStation = leg.fromStation,
                    targetStation = leg.toStation,
                    startEasting = runningE,
                    startNorthing = runningN,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    bearingDecimal = effectiveWcbs[idx],
                    distance = leg.distanceMetres
                )
            )
            runningE = calc.newEasting
            runningN = calc.newNorthing
            ComputedAdjustmentLeg(
                legIndex = leg.legIndex,
                fromStation = leg.fromStation,
                toStation = leg.toStation,
                distanceMetres = leg.distanceMetres,
                effectiveWcbDegrees = calc.wcbDegrees,
                latitude = calc.latitude,
                departure = calc.departure
            )
        }

        val linearMisclosure = calculateLinearMisclosure(
            traverseType = input.traverseType,
            startEasting = input.startEasting,
            startNorthing = input.startNorthing,
            endControlEasting = targetEndEasting,
            endControlNorthing = targetEndNorthing,
            distancesMetres = computedLegs.map { it.distanceMetres },
            latitudes = computedLegs.map { it.latitude },
            departures = computedLegs.map { it.departure }
        )

        val relativePrecision = calculateRelativePrecision(
            linearMisclosure.totalLengthMetres,
            linearMisclosure.linearMisclosure
        )

        val bowditch = calculateBowditchInternal(
            startStation = startStation,
            startEasting = input.startEasting,
            startNorthing = input.startNorthing,
            targetEndEasting = targetEndEasting,
            targetEndNorthing = targetEndNorthing,
            misclosureLatitude = linearMisclosure.misclosureLatitude,
            misclosureDeparture = linearMisclosure.misclosureDeparture,
            totalLengthMetres = linearMisclosure.totalLengthMetres,
            legs = computedLegs
        )

        val transit = calculateTransitInternal(
            startStation = startStation,
            startEasting = input.startEasting,
            startNorthing = input.startNorthing,
            targetEndEasting = targetEndEasting,
            targetEndNorthing = targetEndNorthing,
            misclosureLatitude = linearMisclosure.misclosureLatitude,
            misclosureDeparture = linearMisclosure.misclosureDeparture,
            legs = computedLegs
        )

        val activeAdjustment = if (input.adjustmentMethod == AdjustmentMethod.BOWDITCH) bowditch else transit
        val adjustmentStatus = when {
            !activeAdjustment.applicable -> {
                val msg = "Selected ${input.adjustmentMethod} rule cannot be applied: ${activeAdjustment.limitationReason}"
                warnings.add(msg)
                msg
            }
            relativePrecision.isZeroMisclosure ->
                "Zero linear misclosure — traverse closes exactly with no coordinate correction needed."
            activeAdjustment.closureVerified ->
                "${input.adjustmentMethod.label} adjustment completed; closure verified within numerical tolerance."
            else ->
                "Adjustment completed with residual closure above tolerance."
        }

        return TraverseAdjustmentResult(
            projectName = projectName,
            traverseType = input.traverseType,
            startStation = startStation,
            startEasting = input.startEasting,
            startNorthing = input.startNorthing,
            targetEndStation = targetEndStation,
            targetEndEasting = targetEndEasting,
            targetEndNorthing = targetEndNorthing,
            bearingSystem = input.bearingSystem,
            angleFormat = input.angleFormat,
            distanceUnit = input.distanceUnit,
            selectedMethod = input.adjustmentMethod,
            angularStage = angularStage,
            linearMisclosure = linearMisclosure,
            relativePrecision = relativePrecision,
            bowditch = bowditch,
            transit = transit,
            activeAdjustment = activeAdjustment,
            adjustmentStatus = adjustmentStatus,
            warnings = warnings
        )
    }

    fun exportAdjustmentScheduleToCsv(result: TraverseAdjustmentResult): String {
        val active = result.activeAdjustment
        if (!active.applicable) {
            return "Status,Message\nNot Applicable,${escapeCsvCell(active.limitationReason ?: "")}"
        }
        val header =
            "Station,Distance (m),Original Latitude (m),Original Departure (m),Latitude Correction (m),Departure Correction (m),Adjusted Latitude (m),Adjusted Departure (m),Adjusted Easting (m),Adjusted Northing (m)"
        val rows = active.schedule.map { row ->
            listOf(
                escapeCsvCell(row.station),
                row.distanceMetres?.let { formatFixedClean(it, 4) } ?: "",
                row.originalLatitude?.let { formatFixedClean(it, 4) } ?: "",
                row.originalDeparture?.let { formatFixedClean(it, 4) } ?: "",
                row.latitudeCorrection?.let { formatFixedClean(it, 4) } ?: "",
                row.departureCorrection?.let { formatFixedClean(it, 4) } ?: "",
                row.adjustedLatitude?.let { formatFixedClean(it, 4) } ?: "",
                row.adjustedDeparture?.let { formatFixedClean(it, 4) } ?: "",
                formatFixedClean(row.adjustedEasting, 4),
                formatFixedClean(row.adjustedNorthing, 4)
            ).joinToString(",")
        }
        return (listOf(header) + rows).joinToString("\n")
    }

    private fun requireFinite(value: Double, label: String) {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label must be a valid finite number.")
        }
    }
}
