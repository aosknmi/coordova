package com.coordova.app.domain.surveying

import java.util.Locale
import kotlin.math.abs
import kotlin.math.sqrt

enum class LevellingMethod(val label: String) {
    HI("Height of Instrument (HI)"),
    RISE_AND_FALL("Rise and Fall")
}

enum class LevellingObservationType {
    BS,
    IS,
    FS
}

enum class LevellingUnit(val symbol: String) {
    METRES("m"),
    FEET("ft")
}

enum class LevellingClosureStatus {
    OPEN_RUN,
    EXACT_CLOSURE,
    WITHIN_TOLERANCE,
    EXCEEDS_TOLERANCE,
    TOLERANCE_NOT_SPECIFIED
}

enum class LevellingAdjustmentMethod(val label: String) {
    PROPORTIONAL_DISTANCE("Proportional to Cumulative Distance"),
    EQUAL_STATION("Equal Station Distribution")
}

sealed interface AllowableMisclosureSpec {
    data class Fixed(
        val maxAllowedError: Double,
        val description: String? = null
    ) : AllowableMisclosureSpec

    data class CoefficientSqrtDistance(
        val coefficientK: Double,
        val distanceInKilometres: Double? = null,
        val description: String? = null
    ) : AllowableMisclosureSpec

    data class CoefficientSqrtSetups(
        val coefficientK: Double,
        val description: String? = null
    ) : AllowableMisclosureSpec
}

data class LevellingObservation(
    val pointId: String,
    val observationType: LevellingObservationType,
    val staffReading: Double,
    val description: String? = null,
    val setupId: String? = null,
    val sightDistance: Double? = null,
    val chainage: Double? = null
)

data class LevellingSetup(
    val setupId: String? = null,
    val backSight: LevellingObservation?,
    val intermediateSights: List<LevellingObservation> = emptyList(),
    val foreSight: LevellingObservation?,
    val setupDistance: Double? = null
)

data class LevellingInput(
    val runName: String = "Levelling Computation",
    val method: LevellingMethod,
    val unit: LevellingUnit = LevellingUnit.METRES,
    val benchmarkId: String,
    val benchmarkDescription: String? = null,
    val startingRl: Double,
    val knownClosingRl: Double? = null,
    val closingBenchmarkId: String? = null,
    val totalLevellingLength: Double? = null,
    val setups: List<LevellingSetup>? = null,
    val observations: List<LevellingObservation>? = null,
    val arithmeticTolerance: Double = 1e-6,
    val allowableMisclosureSpec: AllowableMisclosureSpec? = null,
    val adjustmentMethod: LevellingAdjustmentMethod? = null
)

data class LevellingWarning(
    val code: String,
    val message: String,
    val setupId: String? = null,
    val pointId: String? = null
)

data class LevellingPoint(
    val pointIndex: Int,
    val pointId: String,
    val description: String? = null,
    val isStartingBenchmark: Boolean,
    val isTurningPoint: Boolean,
    val isClosingPoint: Boolean,
    val setupIds: List<String>,
    val setupIndexCompleted: Int,
    val backSightReading: Double?,
    val intermediateSightReading: Double?,
    val foreSightReading: Double?,
    val heightOfInstrument: Double?,
    val rise: Double?,
    val fall: Double?,
    val reducedLevel: Double,
    val cumulativeDistance: Double?,
    val sightDistance: Double?
)

data class LevellingSetupResult(
    val setupIndex: Int,
    val setupId: String,
    val backSightPointId: String,
    val foreSightPointId: String,
    val backSightReading: Double,
    val foreSightReading: Double,
    val intermediateCount: Int,
    val heightOfInstrument: Double?,
    val setupSpanDistance: Double?,
    val setupRiseTotal: Double?,
    val setupFallTotal: Double?,
    val bsMinusFs: Double
)

data class LevellingArithmeticCheck(
    val method: LevellingMethod,
    val sumBackSights: Double,
    val sumForeSights: Double,
    val bsMinusFs: Double,
    val sumRises: Double?,
    val sumFalls: Double?,
    val riseMinusFall: Double?,
    val firstRl: Double,
    val lastRl: Double,
    val rlDifference: Double,
    val primaryCheckFormula: String,
    val residual: Double,
    val bsFsResidual: Double,
    val tolerance: Double,
    val passed: Boolean
)

data class LevellingClosureResult(
    val isClosedRun: Boolean,
    val computedClosingRl: Double,
    val knownClosingRl: Double?,
    val closingError: Double?,
    val absoluteMisclosure: Double?,
    val allowableMisclosure: Double?,
    val isWithinTolerance: Boolean?,
    val closureStatus: LevellingClosureStatus,
    val formulaDescription: String?,
    val parametersUsed: String?,
    val totalLevellingLength: Double?
)

data class LevellingAdjustedPoint(
    val pointIndex: Int,
    val pointId: String,
    val description: String? = null,
    val isTurningPoint: Boolean,
    val unadjustedRl: Double,
    val correction: Double,
    val adjustedRl: Double,
    val cumulativeDistance: Double?,
    val stationWeightFactor: Double
)

data class LevellingAdjustmentResult(
    val method: LevellingAdjustmentMethod,
    val totalCorrection: Double,
    val totalDistanceUsed: Double?,
    val setupCountUsed: Int,
    val points: List<LevellingAdjustedPoint>,
    val unadjustedClosingRl: Double,
    val knownClosingRl: Double,
    val adjustedClosingRl: Double,
    val residualAfterAdjustment: Double,
    val adjustmentVerified: Boolean,
    val tolerance: Double,
    val warnings: List<LevellingWarning>
)

data class LevellingResult(
    val runName: String,
    val method: LevellingMethod,
    val unit: LevellingUnit,
    val benchmarkId: String,
    val benchmarkDescription: String? = null,
    val startingRl: Double,
    val finalRl: Double,
    val setupCount: Int,
    val groundPointCount: Int,
    val observationCount: Int,
    val totalComputedDistance: Double?,
    val totalLevellingLength: Double?,
    val setups: List<LevellingSetupResult>,
    val points: List<LevellingPoint>,
    val arithmeticCheck: LevellingArithmeticCheck,
    val closure: LevellingClosureResult,
    val adjustment: LevellingAdjustmentResult? = null,
    val warnings: List<LevellingWarning> = emptyList()
)

data class LevellingFormattedPoint(
    val pointId: String,
    val roleLabel: String,
    val backSight: String,
    val intermediateSight: String,
    val foreSight: String,
    val heightOfInstrument: String,
    val rise: String,
    val fall: String,
    val reducedLevel: String,
    val cumulativeDistance: String,
    val correction: String,
    val adjustedRl: String
)

data class LevellingFormattedResult(
    val runName: String,
    val methodLabel: String,
    val unitSymbol: String,
    val startingRl: String,
    val finalRl: String,
    val knownClosingRl: String?,
    val closingError: String?,
    val absoluteMisclosure: String?,
    val allowableMisclosure: String?,
    val sumBackSights: String,
    val sumForeSights: String,
    val bsMinusFs: String,
    val sumRises: String?,
    val sumFalls: String?,
    val riseMinusFall: String?,
    val rlDifference: String,
    val arithmeticResidual: String,
    val adjustedClosingRl: String?,
    val points: List<LevellingFormattedPoint>
)

object LevellingMath {
    private const val DEFAULT_ARITHMETIC_TOLERANCE = 1e-6
    private const val CHAINAGE_EQ_TOLERANCE = 1e-9

    private data class SanitizedObservation(
        val pointId: String,
        val observationType: LevellingObservationType,
        val staffReading: Double,
        val description: String?,
        val setupId: String?,
        val sightDistance: Double?,
        val chainage: Double?
    )

    private data class NormalizedSetup(
        val setupIndex: Int,
        val setupId: String,
        val backSight: SanitizedObservation,
        val intermediateSights: List<SanitizedObservation>,
        val foreSight: SanitizedObservation,
        val setupDistance: Double?
    )

    private data class EvaluatedTolerance(
        val allowable: Double,
        val formulaDescription: String,
        val parametersUsed: String
    )

    private fun requireFinite(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException("$label must be a valid finite number.")
        }
        return value
    }

    private fun requireNonNegativeFinite(value: Double, label: String): Double {
        requireFinite(value, label)
        if (value < 0.0) {
            throw SurveyValidationException("$label must be finite and non-negative.")
        }
        return value
    }

    private fun requireFiniteComputed(value: Double, label: String): Double {
        if (!value.isFinite()) {
            throw SurveyValidationException(
                "$label overflowed or produced a non-finite value during levelling computation."
            )
        }
        return value
    }

    private fun requireNonEmptyId(value: String, label: String): String {
        val trimmed = value.trim()
        if (trimmed.isEmpty()) {
            throw SurveyValidationException("$label cannot be blank.")
        }
        return trimmed
    }

    private fun sanitizeOptionalNonNegative(value: Double?, label: String): Double? {
        return value?.let { requireNonNegativeFinite(it, label) }
    }

    private fun sanitizeObservation(
        obs: LevellingObservation,
        expectedType: LevellingObservationType? = null,
        contextLabel: String = "Observation"
    ): SanitizedObservation {
        val pointId = requireNonEmptyId(obs.pointId, "$contextLabel point identifier")
        if (expectedType != null && obs.observationType != expectedType) {
            throw SurveyValidationException(
                "$contextLabel at point \"$pointId\" must be of type $expectedType, but found ${obs.observationType}."
            )
        }
        val staffReading = requireNonNegativeFinite(
            obs.staffReading,
            "Staff reading at point \"$pointId\""
        )
        val sightDistance = sanitizeOptionalNonNegative(
            obs.sightDistance,
            "Sight distance at point \"$pointId\""
        )
        val chainage = sanitizeOptionalNonNegative(
            obs.chainage,
            "Chainage at point \"$pointId\""
        )
        return SanitizedObservation(
            pointId = pointId,
            observationType = obs.observationType,
            staffReading = staffReading,
            description = obs.description?.trim()?.takeIf { it.isNotEmpty() },
            setupId = obs.setupId?.trim()?.takeIf { it.isNotEmpty() },
            sightDistance = sightDistance,
            chainage = chainage
        )
    }

    private fun normalizeSetups(input: LevellingInput): List<NormalizedSetup> {
        val hasSetups = !input.setups.isNullOrEmpty()
        val hasObservations = !input.observations.isNullOrEmpty()

        if (hasSetups && hasObservations) {
            throw SurveyValidationException(
                "Supply either structured setups or sequential observations, not both simultaneously."
            )
        }
        if (!hasSetups && !hasObservations) {
            throw SurveyValidationException(
                "At least one instrument setup with Back Sight (BS) and Fore Sight (FS) observations is required."
            )
        }

        val normalized = mutableListOf<NormalizedSetup>()

        if (hasSetups) {
            input.setups!!.forEachIndexed { idx, rawSetup ->
                val setupNum = idx + 1
                val setupId = rawSetup.setupId?.trim()?.takeIf { it.isNotEmpty() } ?: "Setup $setupNum"
                val rawBs = rawSetup.backSight
                    ?: throw SurveyValidationException("$setupId is missing a required Back Sight (BS) observation.")
                val rawFs = rawSetup.foreSight
                    ?: throw SurveyValidationException("$setupId is missing a required closing Fore Sight (FS) observation.")

                val bs = sanitizeObservation(rawBs, LevellingObservationType.BS, "$setupId Back Sight")
                val isList = rawSetup.intermediateSights.mapIndexed { j, isObs ->
                    sanitizeObservation(isObs, LevellingObservationType.IS, "$setupId Intermediate Sight #${j + 1}")
                }
                val fs = sanitizeObservation(rawFs, LevellingObservationType.FS, "$setupId Fore Sight")
                val setupDistance = sanitizeOptionalNonNegative(rawSetup.setupDistance, "$setupId distance")

                normalized += NormalizedSetup(
                    setupIndex = idx,
                    setupId = setupId,
                    backSight = bs,
                    intermediateSights = isList,
                    foreSight = fs,
                    setupDistance = setupDistance
                )
            }
        } else {
            var currentBs: SanitizedObservation? = null
            var currentIsList = mutableListOf<SanitizedObservation>()
            var setupIndex = 0

            input.observations!!.forEachIndexed { i, rawObs ->
                val sanitized = sanitizeObservation(rawObs, null, "Observation #${i + 1}")
                when (sanitized.observationType) {
                    LevellingObservationType.BS -> {
                        if (currentBs != null) {
                            throw SurveyValidationException(
                                "Instrument setup ${currentBs!!.setupId ?: "Setup ${setupIndex + 1}"} is missing a closing Fore Sight (FS) before starting a new Back Sight (BS) at \"${sanitized.pointId}\"."
                            )
                        }
                        currentBs = sanitized
                        currentIsList = mutableListOf()
                    }
                    LevellingObservationType.IS -> {
                        if (currentBs == null) {
                            throw SurveyValidationException(
                                "Intermediate Sight (IS) at point \"${sanitized.pointId}\" must belong to a valid instrument setup preceded by a Back Sight (BS)."
                            )
                        }
                        currentIsList += sanitized
                    }
                    LevellingObservationType.FS -> {
                        val openingBs = currentBs
                            ?: throw SurveyValidationException(
                                "Fore Sight (FS) at point \"${sanitized.pointId}\" has no opening Back Sight (BS) or follows an already-closed setup."
                            )
                        val setupId = openingBs.setupId ?: sanitized.setupId ?: "Setup ${setupIndex + 1}"
                        normalized += NormalizedSetup(
                            setupIndex = setupIndex,
                            setupId = setupId,
                            backSight = openingBs,
                            intermediateSights = currentIsList.toList(),
                            foreSight = sanitized,
                            setupDistance = null
                        )
                        setupIndex += 1
                        currentBs = null
                        currentIsList = mutableListOf()
                    }
                }
            }

            if (currentBs != null) {
                throw SurveyValidationException(
                    "Final instrument setup ${currentBs!!.setupId ?: "Setup ${setupIndex + 1}"} is missing a closing Fore Sight (FS)."
                )
            }
        }

        return normalized
    }

    private fun validateSequenceAndTopology(
        setups: List<NormalizedSetup>,
        benchmarkId: String,
        closingBenchmarkId: String?
    ) {
        val firstBs = setups.first().backSight
        if (firstBs.pointId != benchmarkId) {
            throw SurveyValidationException(
                "First Back Sight must reference starting benchmark \"$benchmarkId\", but found \"${firstBs.pointId}\"."
            )
        }

        val expectedClose = closingBenchmarkId?.trim()?.takeIf { it.isNotEmpty() }
        if (expectedClose != null) {
            val actualClose = setups.last().foreSight.pointId
            if (actualClose != expectedClose) {
                throw SurveyValidationException(
                    "Closing Fore Sight must reference \"$expectedClose\", but found \"$actualClose\"."
                )
            }
        }

        val seenGroundPoints = mutableSetOf(benchmarkId)

        for (i in setups.indices) {
            val setup = setups[i]
            val isFinalSetup = i == setups.lastIndex

            if (i > 0) {
                val prevFs = setups[i - 1].foreSight
                if (setup.backSight.pointId != prevFs.pointId) {
                    throw SurveyValidationException(
                        "Turning point mismatch between ${setups[i - 1].setupId} closing FS (\"${prevFs.pointId}\") and ${setup.setupId} opening BS (\"${setup.backSight.pointId}\")."
                    )
                }
                if (
                    prevFs.chainage != null &&
                    setup.backSight.chainage != null &&
                    abs(prevFs.chainage - setup.backSight.chainage) > CHAINAGE_EQ_TOLERANCE
                ) {
                    throw SurveyValidationException(
                        "Turning point \"${prevFs.pointId}\" has inconsistent chainages between setups (${prevFs.chainage} vs ${setup.backSight.chainage})."
                    )
                }
            }

            for (isObs in setup.intermediateSights) {
                if (isObs.pointId == setup.backSight.pointId) {
                    throw SurveyValidationException(
                        "Duplicate point identifier \"${isObs.pointId}\" within ${setup.setupId} (matches Back Sight)."
                    )
                }
                if (!seenGroundPoints.add(isObs.pointId)) {
                    throw SurveyValidationException(
                        "Duplicate point identifier \"${isObs.pointId}\" at Intermediate Sight in ${setup.setupId}."
                    )
                }
            }

            val fsId = setup.foreSight.pointId
            val isLoopReturnToStartBm = isFinalSetup && fsId == benchmarkId
            if (fsId == setup.backSight.pointId && !isLoopReturnToStartBm) {
                throw SurveyValidationException(
                    "Duplicate point identifier \"$fsId\" within ${setup.setupId} (Fore Sight cannot match Back Sight unless closing onto starting benchmark)."
                )
            }
            if (!isLoopReturnToStartBm && !seenGroundPoints.add(fsId)) {
                throw SurveyValidationException(
                    "Duplicate point identifier \"$fsId\" at Fore Sight in ${setup.setupId}."
                )
            }
        }
    }

    private fun evaluateAllowableMisclosure(
        spec: AllowableMisclosureSpec,
        unit: LevellingUnit,
        setupCount: Int,
        computedTotalDistance: Double?,
        explicitTotalLength: Double?
    ): EvaluatedTolerance {
        val unitSym = unit.symbol
        return when (spec) {
            is AllowableMisclosureSpec.Fixed -> {
                val maxErr = requireNonNegativeFinite(spec.maxAllowedError, "Allowable maximum error")
                EvaluatedTolerance(
                    allowable = maxErr,
                    formulaDescription = spec.description?.trim()?.takeIf { it.isNotEmpty() }
                        ?: "Allowable misclosure = $maxErr $unitSym (fixed limit)",
                    parametersUsed = "maxAllowedError = $maxErr $unitSym"
                )
            }
            is AllowableMisclosureSpec.CoefficientSqrtDistance -> {
                val k = requireNonNegativeFinite(spec.coefficientK, "Allowable misclosure coefficient (k)")
                val distKm = if (spec.distanceInKilometres != null) {
                    val d = requireNonNegativeFinite(spec.distanceInKilometres, "Levelling distance (km)")
                    if (d <= 0.0) {
                        throw SurveyValidationException(
                            "Levelling distance (km) must be greater than 0 to compute k × √K allowable misclosure."
                        )
                    }
                    d
                } else {
                    val linearLen = explicitTotalLength ?: computedTotalDistance
                    if (linearLen == null || linearLen <= 0.0) {
                        throw SurveyValidationException(
                            "A positive levelling length or cumulative distance is required to evaluate k × √K allowable misclosure."
                        )
                    }
                    if (unit == LevellingUnit.FEET) (linearLen * 0.3048) / 1000.0 else linearLen / 1000.0
                }
                val allowable = requireFiniteComputed(k * sqrt(distKm), "Allowable misclosure")
                EvaluatedTolerance(
                    allowable = allowable,
                    formulaDescription = spec.description?.trim()?.takeIf { it.isNotEmpty() }
                        ?: "Allowable misclosure = k × √K (K in km, result in $unitSym)",
                    parametersUsed = "k = $k, K = ${String.format(Locale.US, "%.6f", distKm)} km"
                )
            }
            is AllowableMisclosureSpec.CoefficientSqrtSetups -> {
                val k = requireNonNegativeFinite(spec.coefficientK, "Allowable misclosure coefficient (k)")
                val allowable = requireFiniteComputed(k * sqrt(setupCount.toDouble()), "Allowable misclosure")
                EvaluatedTolerance(
                    allowable = allowable,
                    formulaDescription = spec.description?.trim()?.takeIf { it.isNotEmpty() }
                        ?: "Allowable misclosure = k × √n (n = instrument setups, result in $unitSym)",
                    parametersUsed = "k = $k, n = $setupCount setups"
                )
            }
        }
    }

    fun calculateLevelling(input: LevellingInput): LevellingResult {
        val runName = input.runName.trim().ifEmpty { "Levelling Computation" }
        val benchmarkId = requireNonEmptyId(input.benchmarkId, "Starting benchmark identifier")
        val startingRl = requireFinite(input.startingRl, "Starting benchmark Reduced Level (RL)")
        val knownClosingRl = input.knownClosingRl?.let {
            requireFinite(it, "Known closing Reduced Level (RL)")
        }
        val explicitTotalLength = sanitizeOptionalNonNegative(
            input.totalLevellingLength,
            "Total levelling length"
        )
        val arithmeticTolerance = requireNonNegativeFinite(
            input.arithmeticTolerance,
            "Arithmetic check tolerance"
        )

        val setups = normalizeSetups(input)
        validateSequenceAndTopology(setups, benchmarkId, input.closingBenchmarkId)

        val warnings = mutableListOf<LevellingWarning>()
        val points = mutableListOf<LevellingPoint>()
        val setupResults = mutableListOf<LevellingSetupResult>()

        var sumBackSights = 0.0
        var sumForeSights = 0.0
        var sumRises = 0.0
        var sumFalls = 0.0
        var observationCount = 0

        var currentSetupAnchorRl = startingRl
        var lastChainage: Double? = setups.first().backSight.chainage
        val startChainageOffset = lastChainage ?: 0.0

        var sawAnyChainage = setups.first().backSight.chainage != null
        var sawMissingChainage = setups.first().backSight.chainage == null
        var runningSpanDistance = 0.0
        var allSetupSpansKnown = true

        fun updateChainageCheck(ch: Double?, pointId: String): Double? {
            if (ch == null) {
                sawMissingChainage = true
                return null
            }
            sawAnyChainage = true
            val prev = lastChainage
            if (prev != null && ch + CHAINAGE_EQ_TOLERANCE < prev) {
                throw SurveyValidationException(
                    "Chainage at point \"$pointId\" ($ch) cannot decrease below previous chainage ($prev)."
                )
            }
            lastChainage = ch
            return requireFiniteComputed(ch - startChainageOffset, "Cumulative distance")
        }

        val firstBs = setups.first().backSight
        if (firstBs.staffReading == 0.0) {
            warnings += LevellingWarning(
                code = "ZERO_STAFF_READING",
                message = "Staff reading of 0.000 recorded at Back Sight \"${firstBs.pointId}\".",
                setupId = setups.first().setupId,
                pointId = firstBs.pointId
            )
        }

        points += LevellingPoint(
            pointIndex = 0,
            pointId = benchmarkId,
            description = input.benchmarkDescription?.trim()?.takeIf { it.isNotEmpty() } ?: firstBs.description,
            isStartingBenchmark = true,
            isTurningPoint = false,
            isClosingPoint = false,
            setupIds = listOf(setups.first().setupId),
            setupIndexCompleted = 0,
            backSightReading = firstBs.staffReading,
            intermediateSightReading = null,
            foreSightReading = null,
            heightOfInstrument = if (input.method == LevellingMethod.HI) {
                requireFiniteComputed(startingRl + firstBs.staffReading, "Height of Instrument")
            } else {
                null
            },
            rise = null,
            fall = null,
            reducedLevel = startingRl,
            cumulativeDistance = if (firstBs.chainage != null) 0.0 else null,
            sightDistance = firstBs.sightDistance
        )

        for (sIdx in setups.indices) {
            val setup = setups[sIdx]
            val bs = setup.backSight
            val fs = setup.foreSight
            val isList = setup.intermediateSights

            sumBackSights = requireFiniteComputed(sumBackSights + bs.staffReading, "Sum of Back Sights")
            sumForeSights = requireFiniteComputed(sumForeSights + fs.staffReading, "Sum of Fore Sights")
            observationCount += 1 + isList.size + 1

            if (sIdx > 0 && bs.staffReading == 0.0) {
                warnings += LevellingWarning(
                    code = "ZERO_STAFF_READING",
                    message = "Staff reading of 0.000 recorded at Back Sight \"${bs.pointId}\".",
                    setupId = setup.setupId,
                    pointId = bs.pointId
                )
            }
            if (fs.staffReading == 0.0) {
                warnings += LevellingWarning(
                    code = "ZERO_STAFF_READING",
                    message = "Staff reading of 0.000 recorded at Fore Sight \"${fs.pointId}\".",
                    setupId = setup.setupId,
                    pointId = fs.pointId
                )
            }

            val setupSpan: Double? = when {
                setup.setupDistance != null -> setup.setupDistance
                bs.sightDistance != null && fs.sightDistance != null -> {
                    val imbalance = abs(bs.sightDistance - fs.sightDistance)
                    if (imbalance > 10.0) {
                        warnings += LevellingWarning(
                            code = "UNBALANCED_SIGHT_DISTANCES",
                            message = "${setup.setupId}: BS sight (${bs.sightDistance}) and FS sight (${fs.sightDistance}) differ by ${String.format(Locale.US, "%.2f", imbalance)}; verify collimation balance.",
                            setupId = setup.setupId
                        )
                    }
                    requireFiniteComputed(bs.sightDistance + fs.sightDistance, "Setup span distance")
                }
                bs.chainage != null && fs.chainage != null ->
                    requireFiniteComputed(fs.chainage - bs.chainage, "Setup chainage span")
                else -> null
            }

            if (setupSpan != null) {
                runningSpanDistance = requireFiniteComputed(runningSpanDistance + setupSpan, "Cumulative setup distance")
            } else {
                allSetupSpansKnown = false
            }

            val setupHi = if (input.method == LevellingMethod.HI) {
                requireFiniteComputed(currentSetupAnchorRl + bs.staffReading, "Height of Instrument")
            } else {
                null
            }

            var prevReadingInSetup = bs.staffReading
            var prevRlInSetup = currentSetupAnchorRl
            var setupRiseTotal = 0.0
            var setupFallTotal = 0.0

            for (isObs in isList) {
                if (isObs.staffReading == 0.0) {
                    warnings += LevellingWarning(
                        code = "ZERO_STAFF_READING",
                        message = "Staff reading of 0.000 recorded at Intermediate Sight \"${isObs.pointId}\".",
                        setupId = setup.setupId,
                        pointId = isObs.pointId
                    )
                }

                val cumDist = updateChainageCheck(isObs.chainage, isObs.pointId)
                var riseVal: Double? = null
                var fallVal: Double? = null
                val rlVal: Double

                if (input.method == LevellingMethod.HI) {
                    rlVal = requireFiniteComputed(setupHi!! - isObs.staffReading, "Intermediate Sight RL")
                } else {
                    val diff = requireFiniteComputed(prevReadingInSetup - isObs.staffReading, "Rise/Fall difference")
                    if (diff > 0.0) {
                        riseVal = diff
                        sumRises = requireFiniteComputed(sumRises + diff, "Sum of rises")
                        setupRiseTotal = requireFiniteComputed(setupRiseTotal + diff, "Setup rise sum")
                    } else if (diff < 0.0) {
                        fallVal = -diff
                        sumFalls = requireFiniteComputed(sumFalls + -diff, "Sum of falls")
                        setupFallTotal = requireFiniteComputed(setupFallTotal + -diff, "Setup fall sum")
                    }
                    rlVal = requireFiniteComputed(
                        prevRlInSetup + (riseVal ?: 0.0) - (fallVal ?: 0.0),
                        "Intermediate Sight RL"
                    )
                    prevReadingInSetup = isObs.staffReading
                    prevRlInSetup = rlVal
                }

                points += LevellingPoint(
                    pointIndex = points.size,
                    pointId = isObs.pointId,
                    description = isObs.description,
                    isStartingBenchmark = false,
                    isTurningPoint = false,
                    isClosingPoint = false,
                    setupIds = listOf(setup.setupId),
                    setupIndexCompleted = sIdx + 1,
                    backSightReading = null,
                    intermediateSightReading = isObs.staffReading,
                    foreSightReading = null,
                    heightOfInstrument = setupHi,
                    rise = riseVal,
                    fall = fallVal,
                    reducedLevel = rlVal,
                    cumulativeDistance = cumDist,
                    sightDistance = isObs.sightDistance
                )
            }

            val isFinalSetup = sIdx == setups.lastIndex
            val isTurningPoint = !isFinalSetup
            val fsChainageEffective = fs.chainage ?: if (isTurningPoint) setups[sIdx + 1].backSight.chainage else null
            var fsCumDist = updateChainageCheck(fsChainageEffective, fs.pointId)
            if (fsCumDist == null && allSetupSpansKnown) {
                fsCumDist = runningSpanDistance
            }

            var fsRise: Double? = null
            var fsFall: Double? = null
            val fsRl: Double

            if (input.method == LevellingMethod.HI) {
                fsRl = requireFiniteComputed(setupHi!! - fs.staffReading, "Fore Sight RL")
            } else {
                val diff = requireFiniteComputed(prevReadingInSetup - fs.staffReading, "Rise/Fall difference")
                if (diff > 0.0) {
                    fsRise = diff
                    sumRises = requireFiniteComputed(sumRises + diff, "Sum of rises")
                    setupRiseTotal = requireFiniteComputed(setupRiseTotal + diff, "Setup rise sum")
                } else if (diff < 0.0) {
                    fsFall = -diff
                    sumFalls = requireFiniteComputed(sumFalls + -diff, "Sum of falls")
                    setupFallTotal = requireFiniteComputed(setupFallTotal + -diff, "Setup fall sum")
                }
                fsRl = requireFiniteComputed(
                    prevRlInSetup + (fsRise ?: 0.0) - (fsFall ?: 0.0),
                    "Fore Sight RL"
                )
            }

            val nextBs = if (isTurningPoint) setups[sIdx + 1].backSight else null
            val nextHi = if (isTurningPoint && input.method == LevellingMethod.HI) {
                requireFiniteComputed(fsRl + nextBs!!.staffReading, "Next Height of Instrument")
            } else {
                null
            }

            points += LevellingPoint(
                pointIndex = points.size,
                pointId = fs.pointId,
                description = fs.description ?: nextBs?.description,
                isStartingBenchmark = false,
                isTurningPoint = isTurningPoint,
                isClosingPoint = isFinalSetup,
                setupIds = if (isTurningPoint) listOf(setup.setupId, setups[sIdx + 1].setupId) else listOf(setup.setupId),
                setupIndexCompleted = sIdx + 1,
                backSightReading = nextBs?.staffReading,
                intermediateSightReading = null,
                foreSightReading = fs.staffReading,
                heightOfInstrument = if (isTurningPoint) nextHi else null,
                rise = fsRise,
                fall = fsFall,
                reducedLevel = fsRl,
                cumulativeDistance = fsCumDist,
                sightDistance = fs.sightDistance
            )

            setupResults += LevellingSetupResult(
                setupIndex = sIdx + 1,
                setupId = setup.setupId,
                backSightPointId = bs.pointId,
                foreSightPointId = fs.pointId,
                backSightReading = bs.staffReading,
                foreSightReading = fs.staffReading,
                intermediateCount = isList.size,
                heightOfInstrument = setupHi,
                setupSpanDistance = setupSpan,
                setupRiseTotal = if (input.method == LevellingMethod.RISE_AND_FALL) setupRiseTotal else null,
                setupFallTotal = if (input.method == LevellingMethod.RISE_AND_FALL) setupFallTotal else null,
                bsMinusFs = requireFiniteComputed(bs.staffReading - fs.staffReading, "Setup BS - FS")
            )

            currentSetupAnchorRl = fsRl
        }

        if (!sawAnyChainage && allSetupSpansKnown) {
            points[0] = points[0].copy(cumulativeDistance = 0.0)
        }

        if (sawAnyChainage && sawMissingChainage) {
            warnings += LevellingWarning(
                code = "PARTIAL_CHAINAGES",
                message = "Some observations include chainages while others omit them; cumulative distances are only assigned where chainages are continuous."
            )
        }

        val finalRl = points.last().reducedLevel
        val computedTotalDistance = points.last().cumulativeDistance
            ?: if (allSetupSpansKnown) runningSpanDistance else null

        val bsMinusFs = requireFiniteComputed(sumBackSights - sumForeSights, "ΣBS − ΣFS")
        val rlDifference = requireFiniteComputed(finalRl - startingRl, "Last RL − First RL")
        val bsFsResidual = requireFiniteComputed(abs(bsMinusFs - rlDifference), "BS/FS arithmetic residual")
        val riseMinusFall = if (input.method == LevellingMethod.RISE_AND_FALL) {
            requireFiniteComputed(sumRises - sumFalls, "ΣRise − ΣFall")
        } else {
            null
        }
        val primaryResidual = if (input.method == LevellingMethod.HI) {
            bsFsResidual
        } else {
            requireFiniteComputed(abs(riseMinusFall!! - rlDifference), "Rise/Fall arithmetic residual")
        }

        val arithmeticCheck = LevellingArithmeticCheck(
            method = input.method,
            sumBackSights = sumBackSights,
            sumForeSights = sumForeSights,
            bsMinusFs = bsMinusFs,
            sumRises = if (input.method == LevellingMethod.RISE_AND_FALL) sumRises else null,
            sumFalls = if (input.method == LevellingMethod.RISE_AND_FALL) sumFalls else null,
            riseMinusFall = riseMinusFall,
            firstRl = startingRl,
            lastRl = finalRl,
            rlDifference = rlDifference,
            primaryCheckFormula = if (input.method == LevellingMethod.HI) {
                "ΣBS − ΣFS = Last RL − First RL"
            } else {
                "ΣRise − ΣFall = Last RL − First RL"
            },
            residual = primaryResidual,
            bsFsResidual = bsFsResidual,
            tolerance = arithmeticTolerance,
            passed = primaryResidual <= arithmeticTolerance && bsFsResidual <= arithmeticTolerance
        )

        val effectiveLength = explicitTotalLength ?: computedTotalDistance
        val closure = if (knownClosingRl == null) {
            warnings += LevellingWarning(
                code = "OPEN_LEVELLING_RUN",
                message = "No known closing RL provided. Run is treated as an open levelling traverse without misclosure verification."
            )
            LevellingClosureResult(
                isClosedRun = false,
                computedClosingRl = finalRl,
                knownClosingRl = null,
                closingError = null,
                absoluteMisclosure = null,
                allowableMisclosure = null,
                isWithinTolerance = null,
                closureStatus = LevellingClosureStatus.OPEN_RUN,
                formulaDescription = null,
                parametersUsed = null,
                totalLevellingLength = effectiveLength
            )
        } else {
            val closingError = requireFiniteComputed(finalRl - knownClosingRl, "Closing error")
            val absMisclosure = abs(closingError)
            val spec = input.allowableMisclosureSpec
            if (spec == null) {
                val isExact = absMisclosure <= arithmeticTolerance
                if (!isExact) {
                    warnings += LevellingWarning(
                        code = "TOLERANCE_NOT_SPECIFIED",
                        message = "Known closing RL supplied without an allowable misclosure specification; calculated misclosure is reported without assuming a surveying standard."
                    )
                }
                LevellingClosureResult(
                    isClosedRun = true,
                    computedClosingRl = finalRl,
                    knownClosingRl = knownClosingRl,
                    closingError = closingError,
                    absoluteMisclosure = absMisclosure,
                    allowableMisclosure = null,
                    isWithinTolerance = null,
                    closureStatus = if (isExact) {
                        LevellingClosureStatus.EXACT_CLOSURE
                    } else {
                        LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED
                    },
                    formulaDescription = null,
                    parametersUsed = null,
                    totalLevellingLength = effectiveLength
                )
            } else {
                val evalTol = evaluateAllowableMisclosure(
                    spec = spec,
                    unit = input.unit,
                    setupCount = setups.size,
                    computedTotalDistance = computedTotalDistance,
                    explicitTotalLength = explicitTotalLength
                )
                val isWithin = absMisclosure <= evalTol.allowable + arithmeticTolerance
                val isExact = absMisclosure <= arithmeticTolerance
                val status = when {
                    isExact -> LevellingClosureStatus.EXACT_CLOSURE
                    isWithin -> LevellingClosureStatus.WITHIN_TOLERANCE
                    else -> LevellingClosureStatus.EXCEEDS_TOLERANCE
                }
                if (!isWithin) {
                    warnings += LevellingWarning(
                        code = "MISCLOSURE_EXCEEDS_ALLOWABLE",
                        message = "Absolute misclosure (${String.format(Locale.US, "%.6f", absMisclosure)}) exceeds allowable misclosure (${String.format(Locale.US, "%.6f", evalTol.allowable)})."
                    )
                }
                LevellingClosureResult(
                    isClosedRun = true,
                    computedClosingRl = finalRl,
                    knownClosingRl = knownClosingRl,
                    closingError = closingError,
                    absoluteMisclosure = absMisclosure,
                    allowableMisclosure = evalTol.allowable,
                    isWithinTolerance = isWithin,
                    closureStatus = status,
                    formulaDescription = evalTol.formulaDescription,
                    parametersUsed = evalTol.parametersUsed,
                    totalLevellingLength = effectiveLength
                )
            }
        }

        val baseResult = LevellingResult(
            runName = runName,
            method = input.method,
            unit = input.unit,
            benchmarkId = benchmarkId,
            benchmarkDescription = input.benchmarkDescription?.trim()?.takeIf { it.isNotEmpty() },
            startingRl = startingRl,
            finalRl = finalRl,
            setupCount = setups.size,
            groundPointCount = points.size,
            observationCount = observationCount,
            totalComputedDistance = computedTotalDistance,
            totalLevellingLength = effectiveLength,
            setups = setupResults,
            points = points,
            arithmeticCheck = arithmeticCheck,
            closure = closure,
            adjustment = null,
            warnings = warnings
        )

        return if (input.adjustmentMethod != null) {
            val adj = adjustLevelling(baseResult, input.adjustmentMethod, arithmeticTolerance)
            baseResult.copy(adjustment = adj)
        } else {
            baseResult
        }
    }

    fun adjustLevelling(
        result: LevellingResult,
        method: LevellingAdjustmentMethod,
        tolerance: Double = DEFAULT_ARITHMETIC_TOLERANCE
    ): LevellingAdjustmentResult {
        val tol = requireNonNegativeFinite(tolerance, "Adjustment verification tolerance")

        if (!result.closure.isClosedRun || result.closure.knownClosingRl == null || result.closure.closingError == null) {
            throw SurveyValidationException("Cannot adjust an open levelling run without a known closing RL.")
        }
        if (result.points.size < 2 || result.setupCount < 1) {
            throw SurveyValidationException("At least one setup and two points are required for levelling adjustment.")
        }

        val knownClosingRl = result.closure.knownClosingRl
        val unadjustedClosingRl = result.finalRl
        val totalCorrection = requireFiniteComputed(knownClosingRl - unadjustedClosingRl, "Total closing correction")

        val adjWarnings = mutableListOf<LevellingWarning>()
        val adjustedPoints = mutableListOf<LevellingAdjustedPoint>()

        if (method == LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE) {
            val finalCumDist = result.points.last().cumulativeDistance
            if (finalCumDist == null || finalCumDist <= 0.0) {
                throw SurveyValidationException(
                    "Distance-based adjustment requires positive cumulative distances (chainages, setup distances, or BS/FS sight distances) along the levelling run."
                )
            }

            val setupAnchorDistBySetupIndex = mutableMapOf(1 to 0.0)
            for (pt in result.points) {
                if (pt.isTurningPoint) {
                    val tpDist = pt.cumulativeDistance
                        ?: throw SurveyValidationException(
                            "Turning point \"${pt.pointId}\" is missing a cumulative distance for proportional adjustment."
                        )
                    setupAnchorDistBySetupIndex[pt.setupIndexCompleted + 1] = tpDist
                }
            }

            var usedAnchorDistanceForIs = false

            for (pt in result.points) {
                val effectiveDist = when {
                    pt.isStartingBenchmark -> 0.0
                    pt.cumulativeDistance != null -> pt.cumulativeDistance
                    else -> {
                        usedAnchorDistanceForIs = true
                        setupAnchorDistBySetupIndex[pt.setupIndexCompleted]
                            ?: throw SurveyValidationException(
                                "Point \"${pt.pointId}\" is missing a cumulative distance for proportional distance adjustment."
                            )
                    }
                }

                val factor = requireFiniteComputed(effectiveDist / finalCumDist, "Distance weight factor")
                val correction = if (pt.isStartingBenchmark) {
                    0.0
                } else {
                    requireFiniteComputed(totalCorrection * factor, "Point RL correction")
                }
                val adjustedRl = requireFiniteComputed(pt.reducedLevel + correction, "Adjusted RL")

                adjustedPoints += LevellingAdjustedPoint(
                    pointIndex = pt.pointIndex,
                    pointId = pt.pointId,
                    description = pt.description,
                    isTurningPoint = pt.isTurningPoint,
                    unadjustedRl = pt.reducedLevel,
                    correction = correction,
                    adjustedRl = adjustedRl,
                    cumulativeDistance = pt.cumulativeDistance,
                    stationWeightFactor = factor
                )
            }

            if (usedAnchorDistanceForIs) {
                adjWarnings += LevellingWarning(
                    code = "IS_ADJUSTED_BY_SETUP_HI",
                    message = "Intermediate sights without explicit line chainages were adjusted via their instrument setup Height of Instrument (HI)."
                )
            }

            val adjustedClosingRl = adjustedPoints.last().adjustedRl
            val residualAfterAdjustment = abs(adjustedClosingRl - knownClosingRl)

            return LevellingAdjustmentResult(
                method = method,
                totalCorrection = totalCorrection,
                totalDistanceUsed = finalCumDist,
                setupCountUsed = result.setupCount,
                points = adjustedPoints,
                unadjustedClosingRl = unadjustedClosingRl,
                knownClosingRl = knownClosingRl,
                adjustedClosingRl = adjustedClosingRl,
                residualAfterAdjustment = residualAfterAdjustment,
                adjustmentVerified = residualAfterAdjustment <= tol,
                tolerance = tol,
                warnings = adjWarnings
            )
        }

        // EQUAL_STATION distribution
        val setupCount = result.setupCount
        for (pt in result.points) {
            val stationStep = when {
                pt.isStartingBenchmark -> 0
                pt.intermediateSightReading != null -> pt.setupIndexCompleted - 1
                else -> pt.setupIndexCompleted
            }
            val factor = requireFiniteComputed(stationStep.toDouble() / setupCount.toDouble(), "Equal-station weight factor")
            val correction = if (stationStep == 0) {
                0.0
            } else {
                requireFiniteComputed((totalCorrection * stationStep) / setupCount.toDouble(), "Station RL correction")
            }
            val adjustedRl = requireFiniteComputed(pt.reducedLevel + correction, "Adjusted RL")

            adjustedPoints += LevellingAdjustedPoint(
                pointIndex = pt.pointIndex,
                pointId = pt.pointId,
                description = pt.description,
                isTurningPoint = pt.isTurningPoint,
                unadjustedRl = pt.reducedLevel,
                correction = correction,
                adjustedRl = adjustedRl,
                cumulativeDistance = pt.cumulativeDistance,
                stationWeightFactor = factor
            )
        }

        val adjustedClosingRl = adjustedPoints.last().adjustedRl
        val residualAfterAdjustment = abs(adjustedClosingRl - knownClosingRl)

        return LevellingAdjustmentResult(
            method = method,
            totalCorrection = totalCorrection,
            totalDistanceUsed = null,
            setupCountUsed = setupCount,
            points = adjustedPoints,
            unadjustedClosingRl = unadjustedClosingRl,
            knownClosingRl = knownClosingRl,
            adjustedClosingRl = adjustedClosingRl,
            residualAfterAdjustment = residualAfterAdjustment,
            adjustmentVerified = residualAfterAdjustment <= tol,
            tolerance = tol,
            warnings = adjWarnings
        )
    }

    fun formatLevellingResult(
        result: LevellingResult,
        rlPrecision: Int = 4,
        readingPrecision: Int = 3,
        distancePrecision: Int = 3,
        correctionPrecision: Int = 4
    ): LevellingFormattedResult {
        val adjByIndex = result.adjustment?.points?.associateBy { it.pointIndex }.orEmpty()

        val formattedPoints = result.points.map { pt ->
            val roleLabel = when {
                pt.isStartingBenchmark -> "Start BM"
                pt.isTurningPoint -> "TP"
                pt.isClosingPoint -> "Close"
                else -> "IS"
            }
            val adj = adjByIndex[pt.pointIndex]
            LevellingFormattedPoint(
                pointId = pt.pointId,
                roleLabel = roleLabel,
                backSight = pt.backSightReading?.let { SurveyMath.formatFixedClean(it, readingPrecision) } ?: "—",
                intermediateSight = pt.intermediateSightReading?.let { SurveyMath.formatFixedClean(it, readingPrecision) } ?: "—",
                foreSight = pt.foreSightReading?.let { SurveyMath.formatFixedClean(it, readingPrecision) } ?: "—",
                heightOfInstrument = pt.heightOfInstrument?.let { SurveyMath.formatFixedClean(it, rlPrecision) } ?: "—",
                rise = pt.rise?.let { SurveyMath.formatFixedClean(it, readingPrecision) } ?: "—",
                fall = pt.fall?.let { SurveyMath.formatFixedClean(it, readingPrecision) } ?: "—",
                reducedLevel = SurveyMath.formatFixedClean(pt.reducedLevel, rlPrecision),
                cumulativeDistance = pt.cumulativeDistance?.let { SurveyMath.formatFixedClean(it, distancePrecision) } ?: "—",
                correction = adj?.let { SurveyMath.formatSignedFixed(it.correction, correctionPrecision) } ?: "—",
                adjustedRl = adj?.let { SurveyMath.formatFixedClean(it.adjustedRl, rlPrecision) } ?: "—"
            )
        }

        return LevellingFormattedResult(
            runName = result.runName,
            methodLabel = result.method.label,
            unitSymbol = result.unit.symbol,
            startingRl = SurveyMath.formatFixedClean(result.startingRl, rlPrecision),
            finalRl = SurveyMath.formatFixedClean(result.finalRl, rlPrecision),
            knownClosingRl = result.closure.knownClosingRl?.let { SurveyMath.formatFixedClean(it, rlPrecision) },
            closingError = result.closure.closingError?.let { SurveyMath.formatSignedFixed(it, rlPrecision) },
            absoluteMisclosure = result.closure.absoluteMisclosure?.let { SurveyMath.formatFixedClean(it, rlPrecision) },
            allowableMisclosure = result.closure.allowableMisclosure?.let { SurveyMath.formatFixedClean(it, rlPrecision) },
            sumBackSights = SurveyMath.formatFixedClean(result.arithmeticCheck.sumBackSights, readingPrecision),
            sumForeSights = SurveyMath.formatFixedClean(result.arithmeticCheck.sumForeSights, readingPrecision),
            bsMinusFs = SurveyMath.formatSignedFixed(result.arithmeticCheck.bsMinusFs, rlPrecision),
            sumRises = result.arithmeticCheck.sumRises?.let { SurveyMath.formatFixedClean(it, readingPrecision) },
            sumFalls = result.arithmeticCheck.sumFalls?.let { SurveyMath.formatFixedClean(it, readingPrecision) },
            riseMinusFall = result.arithmeticCheck.riseMinusFall?.let { SurveyMath.formatSignedFixed(it, rlPrecision) },
            rlDifference = SurveyMath.formatSignedFixed(result.arithmeticCheck.rlDifference, rlPrecision),
            arithmeticResidual = SurveyMath.formatFixedClean(result.arithmeticCheck.residual, 6),
            adjustedClosingRl = result.adjustment?.let { SurveyMath.formatFixedClean(it.adjustedClosingRl, rlPrecision) },
            points = formattedPoints
        )
    }
}
