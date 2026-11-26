package com.coordova.app.domain.surveying

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object SurveyReportGenerator {

    object ReportPrecisionPolicy {
        const val COORDINATE_DECIMALS = 4
        const val DISTANCE_DECIMALS = 4
        const val DELTA_DECIMALS = 4
        const val WCB_DECIMAL_DEGREES_DECIMALS = 6
        const val DMS_SECONDS_DECIMALS = 2
        const val RESIDUAL_AND_RMSE_DECIMALS = 5
        const val SCALE_FACTOR_DECIMALS = 7
        const val AREA_LARGE_UNIT_DECIMALS = 6
    }

    fun formatDateIso(millis: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return sdf.format(Date(millis))
    }

    fun formatDateTimeDisplay(millis: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)
        return sdf.format(Date(millis))
    }

    fun deriveDefaultUnits(computations: List<ReportSourceComputation>): String {
        val hasKm = computations.any {
            (it is ReportSourceComputation.Traverse && it.result.distanceUnit == DistanceUnit.KILOMETRES) ||
                (it is ReportSourceComputation.TraverseAdjustment && it.result.distanceUnit == DistanceUnit.KILOMETRES)
        }
        val hasFeet = computations.any {
            it is ReportSourceComputation.Levelling && it.result.unit == LevellingUnit.FEET
        }
        val hasMetreSource = computations.any {
            it !is ReportSourceComputation.Levelling || it.result.unit == LevellingUnit.METRES
        }
        return when {
            hasKm -> "Input: km · Internal & Coordinates: Metres (m)"
            hasFeet && !hasMetreSource -> "Feet (ft)"
            hasFeet && hasMetreSource -> "Metres (m) / Feet (ft) · Degrees / DMS"
            else -> "Metres (m) · Degrees / DMS"
        }
    }

    private fun exactCsvNumber(value: Double?): String {
        if (value == null || !value.isFinite()) return ""
        return LevellingPersistence.formatDoubleExact(value)
    }

    private fun levellingPointRole(pt: LevellingPoint): String = when {
        pt.isStartingBenchmark -> "Start BM"
        pt.isTurningPoint -> "TP"
        pt.isClosingPoint -> "Close"
        else -> "IS"
    }

    private fun levellingClosureStatusText(status: LevellingClosureStatus): String = when (status) {
        LevellingClosureStatus.OPEN_RUN -> "Open Run (No Known Closing RL)"
        LevellingClosureStatus.EXACT_CLOSURE -> "Exact Closure (Zero Misclosure)"
        LevellingClosureStatus.WITHIN_TOLERANCE -> "Within Allowable Tolerance"
        LevellingClosureStatus.EXCEEDS_TOLERANCE -> "Exceeds Allowable Tolerance"
        LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED -> "Tolerance Not Specified — Compliance Not Evaluated"
    }

    private fun optionalText(raw: String): String {
        val trimmed = raw.trim()
        return trimmed.ifEmpty { "Not specified" }
    }

    private fun sanitizeSlug(raw: String): String {
        return raw.lowercase(Locale.US)
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
            .ifEmpty { "survey-report" }
    }

    private fun settingOutModeLabel(mode: SettingOutSavedMode): String = when (mode) {
        SettingOutSavedMode.COORDINATE -> "Coordinate Stakeout (Inverse)"
        SettingOutSavedMode.POLAR -> "Polar Stakeout (Forward)"
        SettingOutSavedMode.ORIENTATION -> "Orientation & Backsight Setup"
    }

    private fun settingOutOrientationLabel(mode: SettingOutOrientationMode): String = when (mode) {
        SettingOutOrientationMode.NONE -> "None (No Reference — 0° Never Assumed)"
        SettingOutOrientationMode.KNOWN_BEARING -> "Known Reference Bearing"
        SettingOutOrientationMode.BACKSIGHT_POINT -> "Backsight Control Point"
    }

    private fun settingOutTurnDirectionLabel(dir: SettingOutTurnDirection): String = when (dir) {
        SettingOutTurnDirection.ZERO -> "Aligned (0°)"
        SettingOutTurnDirection.CLOCKWISE -> "Right (Clockwise)"
        SettingOutTurnDirection.COUNTERCLOCKWISE -> "Left (Counterclockwise)"
        SettingOutTurnDirection.STRAIGHT_BACK -> "Reverse (180° Ambiguous CW/CCW)"
    }

    fun resolveBearingRecord(
        rec: BearingResultRecord,
        title: String = rec.label
    ): BearingResultRecord {
        if (!rec.decimalDegrees.isFinite()) {
            throw SurveyValidationException("Bearing computation \"$title\" is missing finite angular values.")
        }
        return when (rec.modeName) {
            "WCB_TO_QB" -> {
                val rawWcb = if (rec.inputDms != null) {
                    SurveyMath.dmsToDecimal(rec.inputDms.degrees, rec.inputDms.minutes, rec.inputDms.seconds, allowNegative = false)
                } else {
                    rec.rawInputDecimal?.takeIf { it.isFinite() } ?: rec.decimalDegrees
                }
                if (rawWcb < 0.0 || rawWcb > 360.0) {
                    throw SurveyValidationException("Whole Circle Bearing must be between 0° and 360°.")
                }
                val wcb = SurveyMath.normalizeWcb(rawWcb)
                val qb = SurveyMath.wcbToQb(wcb)
                val wcbDms = SurveyMath.decimalToDms(wcb, 2)
                rec.copy(
                    primaryValue = qb.formattedDms(),
                    decimalDegrees = wcb,
                    normalizedWcbDegrees = wcb,
                    normalizedWcbDms = wcbDms,
                    qb = qb
                )
            }
            "QB_TO_WCB" -> {
                val wcb = if (rec.inputQuadrant != null && (rec.inputDms != null || rec.rawInputDecimal?.isFinite() == true)) {
                    val rawQb = if (rec.inputDms != null) {
                        SurveyMath.dmsToDecimal(rec.inputDms.degrees, rec.inputDms.minutes, rec.inputDms.seconds, allowNegative = false)
                    } else {
                        rec.rawInputDecimal!!
                    }
                    SurveyMath.qbToWcb(rec.inputQuadrant, rawQb)
                } else {
                    val candidate = if (rec.normalizedWcbDegrees.isFinite()) rec.normalizedWcbDegrees else rec.decimalDegrees
                    if (candidate < 0.0 || candidate > 360.0) {
                        throw SurveyValidationException("Whole Circle Bearing must be between 0° and 360°.")
                    }
                    SurveyMath.normalizeWcb(candidate)
                }
                val wcbDms = SurveyMath.decimalToDms(wcb, 2)
                val qb = SurveyMath.wcbToQb(wcb)
                rec.copy(
                    primaryValue = wcbDms.formatted(),
                    decimalDegrees = wcb,
                    normalizedWcbDegrees = wcb,
                    normalizedWcbDms = wcbDms,
                    qb = qb
                )
            }
            "DMS_TO_DD" -> {
                val dec = if (rec.inputDms != null) {
                    SurveyMath.dmsToDecimal(
                        rec.inputDms.degrees,
                        rec.inputDms.minutes,
                        rec.inputDms.seconds,
                        allowNegative = true,
                        isNegative = rec.inputDms.sign < 0
                    )
                } else {
                    rec.decimalDegrees
                }
                val norm = SurveyMath.normalizeWcb(dec)
                rec.copy(
                    primaryValue = "${SurveyMath.formatFixedClean(dec, 6)}°",
                    decimalDegrees = dec,
                    normalizedWcbDegrees = norm,
                    normalizedWcbDms = SurveyMath.decimalToDms(norm, 2),
                    qb = SurveyMath.wcbToQb(norm)
                )
            }
            "DD_TO_DMS" -> {
                val dec = rec.rawInputDecimal?.takeIf { it.isFinite() } ?: rec.decimalDegrees
                val dms = SurveyMath.decimalToDms(dec, 2)
                val norm = SurveyMath.normalizeWcb(dec)
                rec.copy(
                    primaryValue = dms.formatted(2),
                    decimalDegrees = dec,
                    normalizedWcbDegrees = norm,
                    normalizedWcbDms = SurveyMath.decimalToDms(norm, 2),
                    qb = SurveyMath.wcbToQb(norm)
                )
            }
            else -> {
                val raw = if (rec.inputDms != null) {
                    SurveyMath.dmsToDecimal(
                        rec.inputDms.degrees,
                        rec.inputDms.minutes,
                        rec.inputDms.seconds,
                        allowNegative = true,
                        isNegative = rec.inputDms.sign < 0
                    )
                } else {
                    rec.rawInputDecimal?.takeIf { it.isFinite() } ?: rec.decimalDegrees
                }
                val norm = SurveyMath.normalizeWcb(raw)
                rec.copy(
                    primaryValue = "${SurveyMath.formatFixedClean(norm, 6)}°",
                    decimalDegrees = norm,
                    normalizedWcbDegrees = norm,
                    normalizedWcbDms = SurveyMath.decimalToDms(norm, 2),
                    qb = SurveyMath.wcbToQb(norm)
                )
            }
        }
    }

    private fun resolveAuthoritativeBearing(
        comp: ReportSourceComputation.Bearing
    ): ReportSourceComputation.Bearing =
        comp.copy(result = resolveBearingRecord(comp.result, comp.title))

    private fun resolveAuthoritativeSettingOut(
        comp: ReportSourceComputation.SettingOut
    ): ReportSourceComputation.SettingOut {
        val recomputed = when {
            comp.polarInput != null -> SettingOutMath.calculateSettingOutFromPolar(comp.polarInput)
            comp.coordinateInput != null -> SettingOutMath.calculateSettingOutFromCoordinates(comp.coordinateInput)
            else -> throw SurveyValidationException(
                "Setting-Out computation \"${comp.title}\" is missing original inputs for authoritative recalculation."
            )
        }
        return comp.copy(result = recomputed)
    }

    private fun resolveAuthoritativeComputation(
        comp: ReportSourceComputation
    ): ReportSourceComputation = when (comp) {
        is ReportSourceComputation.Coordinate -> {
            val r = comp.result
            val recomputed = SurveyMath.calculateCoordinates(
                CoordinateInput(
                    startStation = r.startStation,
                    targetStation = r.targetStation,
                    startEasting = r.startEasting,
                    startNorthing = r.startNorthing,
                    bearingSystem = BearingSystem.WCB,
                    angleFormat = AngleFormat.DECIMAL,
                    bearingDecimal = r.wcbDegrees,
                    distance = r.distance
                )
            )
            comp.copy(result = recomputed)
        }
        is ReportSourceComputation.Bearing -> resolveAuthoritativeBearing(comp)
        is ReportSourceComputation.Distance -> {
            val r = comp.result
            val recomputed = SurveyMath.calculateDistanceAndBearing(
                DistanceInput(
                    pointAName = r.pointAName,
                    pointBName = r.pointBName,
                    eastingA = r.eastingA,
                    northingA = r.northingA,
                    eastingB = r.eastingB,
                    northingB = r.northingB
                )
            )
            comp.copy(result = recomputed)
        }
        is ReportSourceComputation.Traverse ->
            comp.copy(result = SurveyMath.calculateSequentialTraverse(comp.input))
        is ReportSourceComputation.TraverseAdjustment ->
            comp.copy(result = SurveyMath.calculateTraverseAdjustment(comp.input))
        is ReportSourceComputation.Transformation ->
            comp.copy(result = CoordinateTransformationMath.calculate(comp.input))
        is ReportSourceComputation.Area ->
            comp.copy(result = AreaComputationMath.calculatePolygonArea(comp.input))
        is ReportSourceComputation.HorizontalCurve -> {
            val recomputed = HorizontalCurveMath.calculateHorizontalCurve(comp.input)
            val cleanTitle = comp.title.trim().ifEmpty { recomputed.curveName }
            comp.copy(
                title = cleanTitle,
                input = comp.input.copy(curveName = cleanTitle),
                result = recomputed.copy(curveName = cleanTitle)
            )
        }
        is ReportSourceComputation.Levelling -> {
            val baseResult = LevellingMath.calculateLevelling(comp.input.copy(adjustmentMethod = null))
            val adjMethod = comp.input.adjustmentMethod
            val finalResult = if (adjMethod != null) {
                val tol = comp.adjustmentTolerance?.takeIf { it.isFinite() && it >= 0.0 }
                    ?: comp.input.arithmeticTolerance.takeIf { it.isFinite() && it >= 0.0 }
                    ?: LevellingMath.DEFAULT_ARITHMETIC_TOLERANCE
                baseResult.copy(adjustment = LevellingMath.adjustLevelling(baseResult, adjMethod, tol))
            } else {
                baseResult
            }
            val cleanTitle = comp.title.trim()
                .ifEmpty { comp.input.runName.trim().ifEmpty { finalResult.runName.ifEmpty { "Levelling Computation" } } }
            comp.copy(
                title = cleanTitle,
                input = comp.input.copy(runName = cleanTitle),
                result = finalResult.copy(runName = cleanTitle)
            )
        }
        is ReportSourceComputation.SettingOut -> resolveAuthoritativeSettingOut(comp)
    }

    private data class SettingOutPolarMeta(
        val inputBearingDecimal: Double?,
        val inputBearingDisplay: String?,
        val inputDistance: Double?,
        val inputAngleFormatLabel: String?
    )

    private fun extractSettingOutInputPolarMeta(
        comp: ReportSourceComputation.SettingOut
    ): SettingOutPolarMeta {
        val polar = comp.polarInput ?: return SettingOutPolarMeta(null, null, null, null)
        val dec = comp.result.targetBearingDegrees
        val isDms = polar.angleFormat == AngleFormat.DMS && polar.bearingDms != null
        val display = if (isDms && polar.bearingDms != null) {
            "${polar.bearingDms.degrees}° ${polar.bearingDms.minutes.toString().padStart(2, '0')}' ${SurveyMath.formatFixedClean(polar.bearingDms.seconds, 2)}\""
        } else if (dec != null) {
            "${SurveyMath.formatFixedClean(dec, 6)}°"
        } else {
            null
        }
        return SettingOutPolarMeta(
            inputBearingDecimal = dec,
            inputBearingDisplay = display,
            inputDistance = polar.horizontalDistance,
            inputAngleFormatLabel = if (isDms) "WCB (DMS)" else "WCB (Decimal Degrees)"
        )
    }

    fun generateSurveyReport(
        reportType: ReportType,
        metadata: ReportMetadata,
        computations: List<ReportSourceComputation>,
        generationMillis: Long = System.currentTimeMillis()
    ): GeneratedSurveyReport {
        val reportTitle = metadata.reportTitle.trim()
        if (reportTitle.isEmpty()) {
            throw SurveyValidationException("Report title is required.")
        }
        if (computations.isEmpty()) {
            throw SurveyValidationException("Select at least one saved computation from your project to generate a report.")
        }

        val primaryProjectId = computations.first().projectId
        if (computations.any { it.projectId != primaryProjectId }) {
            throw SurveyValidationException("All computations in a combined report must belong to the same project.")
        }

        val seenIds = mutableSetOf<String>()
        for (c in computations) {
            if (!seenIds.add(c.id)) {
                throw SurveyValidationException(
                    "Duplicate source computation \"${c.id}\" cannot be included multiple times in the same report."
                )
            }
        }

        val normalizedComputations = computations.map { c ->
            resolveAuthoritativeComputation(c)
        }

        val incompatible = normalizedComputations.firstOrNull { it.type !in reportType.acceptedTypes }
        if (incompatible != null) {
            throw SurveyValidationException(
                "Computation type \"${incompatible.type}\" is incompatible with ${reportType.title}."
            )
        }

        if (reportType != ReportType.COMBINED_SURVEY &&
            reportType != ReportType.BEARING_AND_DISTANCE &&
            normalizedComputations.size > 1
        ) {
            throw SurveyValidationException(
                "${reportType.title} accepts one source computation. Use Combined Survey Computation Report for multiple computations."
            )
        }

        val prepDate = metadata.reportPreparationDate.trim().ifEmpty { formatDateIso(generationMillis) }
        val unitsText = metadata.units.trim().ifEmpty { deriveDefaultUnits(normalizedComputations) }

        val normalizedMeta = metadata.copy(
            reportTitle = reportTitle,
            projectTitle = metadata.projectTitle.trim(),
            clientOrOrganization = metadata.clientOrOrganization.trim(),
            surveyLocation = metadata.surveyLocation.trim(),
            stateAndCountry = metadata.stateAndCountry.trim(),
            surveyorOrStudentName = metadata.surveyorOrStudentName.trim(),
            institutionOrCompany = metadata.institutionOrCompany.trim(),
            projectReferenceNumber = metadata.projectReferenceNumber.trim(),
            surveyDate = metadata.surveyDate.trim(),
            reportPreparationDate = prepDate,
            coordinateReferenceSystem = metadata.coordinateReferenceSystem.trim(),
            units = unitsText,
            remarks = metadata.remarks.trim()
        )

        val metadataRows = listOf(
            ReportMetadataRow("Report Title", normalizedMeta.reportTitle, true),
            ReportMetadataRow("Report Type", reportType.title, true),
            ReportMetadataRow("Project Title", optionalText(normalizedMeta.projectTitle), normalizedMeta.projectTitle.isNotEmpty()),
            ReportMetadataRow("Project Reference No.", optionalText(normalizedMeta.projectReferenceNumber), normalizedMeta.projectReferenceNumber.isNotEmpty()),
            ReportMetadataRow("Client / Organization", optionalText(normalizedMeta.clientOrOrganization), normalizedMeta.clientOrOrganization.isNotEmpty()),
            ReportMetadataRow("Survey Location", optionalText(normalizedMeta.surveyLocation), normalizedMeta.surveyLocation.isNotEmpty()),
            ReportMetadataRow("State & Country", optionalText(normalizedMeta.stateAndCountry), normalizedMeta.stateAndCountry.isNotEmpty()),
            ReportMetadataRow("Surveyor / Student", optionalText(normalizedMeta.surveyorOrStudentName), normalizedMeta.surveyorOrStudentName.isNotEmpty()),
            ReportMetadataRow("Institution / Company", optionalText(normalizedMeta.institutionOrCompany), normalizedMeta.institutionOrCompany.isNotEmpty()),
            ReportMetadataRow("Survey Date", optionalText(normalizedMeta.surveyDate), normalizedMeta.surveyDate.isNotEmpty()),
            ReportMetadataRow("Report Preparation Date", normalizedMeta.reportPreparationDate, true),
            ReportMetadataRow("Coordinate Reference System (CRS)", optionalText(normalizedMeta.coordinateReferenceSystem), normalizedMeta.coordinateReferenceSystem.isNotEmpty()),
            ReportMetadataRow("Measurement Units", normalizedMeta.units, true)
        )

        val methodologyItems = mutableListOf<ReportMethodologyItem>()
        if (normalizedComputations.any { it is ReportSourceComputation.Coordinate }) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "Forward Coordinate Computation",
                    "Whole Circle Bearings (measured clockwise from North) and distances are converted via Departure = D × sin(WCB) and Latitude = D × cos(WCB), added to starting Easting and Northing in Double precision."
                )
            )
        }
        if (normalizedComputations.any { it is ReportSourceComputation.Bearing }) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "Bearing & Angular Format Conversion",
                    "Angles are converted between Whole Circle Bearing (0°–360°), Quadrantal Bearing (N/S 0°–90° E/W), DMS, and Decimal Degrees with continuous 360° normalization."
                )
            )
        }
        if (normalizedComputations.any { it is ReportSourceComputation.Distance }) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "Inverse Coordinate Join (Distance & Bearing)",
                    "Computes ΔE = E_B − E_A, ΔN = N_B − N_A, horizontal distance D = √(ΔE² + ΔN²), and clockwise North-referenced WCB via atan2(ΔE, ΔN) normalized to [0°, 360°)."
                )
            )
        }
        if (normalizedComputations.any { it is ReportSourceComputation.Traverse }) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "Sequential Traverse Propagation (Unadjusted)",
                    "Propagates connected traverse stations sequentially from starting control without applying angular or linear adjustments."
                )
            )
        }
        val adjSources = normalizedComputations.filterIsInstance<ReportSourceComputation.TraverseAdjustment>()
        if (adjSources.isNotEmpty()) {
            if (adjSources.any { it.result.angularStage.status == AngularStatus.ADJUSTED }) {
                methodologyItems.add(
                    ReportMethodologyItem(
                        "Stage 1 — Angular Misclosure & Bearing Balancing",
                        "Checks observed angles against (n − 2) × 180° (Closed) or opening/closing control bearings (Link), distributes angular corrections equally or inversely to weights, and recomputes leg bearings."
                    )
                )
            }
            methodologyItems.add(
                ReportMethodologyItem(
                    "Stage 2 — Linear Misclosure & Relative Precision",
                    "Compares ΣLat and ΣDep against expected control closure to compute e = √(f_L² + f_D²) and Relative Precision 1 : (P / e)."
                )
            )
            if (adjSources.any { it.result.bowditch.applicable }) {
                methodologyItems.add(
                    ReportMethodologyItem(
                        "Stage 3 — Bowditch (Compass) Rule Linear Adjustment",
                        "Distributes latitude and departure misclosures proportionally to leg length: C_Lat = −f_L × (L_i / P) and C_Dep = −f_D × (L_i / P)."
                    )
                )
            }
            if (adjSources.any { it.result.transit.applicable }) {
                methodologyItems.add(
                    ReportMethodologyItem(
                        "Stage 3 — Transit Rule Linear Adjustment",
                        "Distributes latitude and departure misclosures proportionally to |Lat_i| / Σ|Lat| and |Dep_i| / Σ|Dep|."
                    )
                )
            }
        }
        val transformSources = normalizedComputations.filterIsInstance<ReportSourceComputation.Transformation>()
        if (transformSources.isNotEmpty()) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "2D Planar Coordinate Transformation (Least Squares / Direct)",
                    "Applies centroid-centered weighted least squares or direct parameter models (Helmert Similarity, 2D Affine, Rigid T+R, Translation, Rotation around Pivot) with residual diagnostics. ${CoordinateTransformationMath.SCOPE_DISCLAIMER}"
                )
            )
            transformSources.forEach { src ->
                methodologyItems.add(
                    ReportMethodologyItem(
                        "${src.result.methodInfo.title} — Equations & DOF",
                        "${src.result.methodInfo.equations.joinToString("; ")}. ${src.result.methodInfo.degreesOfFreedomFormula} Assumptions: ${src.result.methodInfo.assumptions}"
                    )
                )
            }
        }
        if (normalizedComputations.any { it is ReportSourceComputation.Area }) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "Coordinate (Shoelace) Polygon Area & Topology Audit",
                    "Ordered boundary vertices (E_i, N_i) are shifted to the polygon mean coordinate to preserve Double precision, auto-closed back to Vertex 1, and summed via 2A = Σ(u_i·v_{i+1} − u_{i+1}·v_i). Checks CW/CCW orientation, perimeter, centroid, and edge pair intersections."
                )
            )
        }
        if (normalizedComputations.any { it is ReportSourceComputation.HorizontalCurve }) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "Simple Circular Horizontal Curve Geometry & Chainage Reduction",
                    "Computes circular alignment elements from curve radius R > 0 and intersection angle 0° < Δ < 180° using T = R·tan(Δ/2), L = π·R·Δ/180, LC = 2R·sin(Δ/2), E = R·[sec(Δ/2) − 1], M = R·[1 − cos(Δ/2)], and numerical-cancellation-safe half/quarter-angle formulations. When a reference chainage (PI, PC, or PT) is supplied, derives PC = PI − T, PT = PC + L, and verifies PC + L = PT without fabricating omitted chainages."
                )
            )
        }
        val levellingSources = normalizedComputations.filterIsInstance<ReportSourceComputation.Levelling>()
        if (levellingSources.isNotEmpty()) {
            val anyHi = levellingSources.any { it.result.method == LevellingMethod.HI }
            val anyRf = levellingSources.any { it.result.method == LevellingMethod.RISE_AND_FALL }
            val anyProportional = levellingSources.any {
                it.result.adjustment?.method == LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
            }
            val anyEqualStation = levellingSources.any {
                it.result.adjustment?.method == LevellingAdjustmentMethod.EQUAL_STATION
            }

            if (anyHi) {
                methodologyItems.add(
                    ReportMethodologyItem(
                        "Height of Instrument (HI / Collimation) Levelling Method",
                        "Computes setup collimation height HI = Benchmark/TP RL + BS, then derives intermediate and closing elevations via Intermediate RL = HI − IS and Fore Sight RL = HI − FS in IEEE-754 Double precision."
                    )
                )
            }
            if (anyRf) {
                methodologyItems.add(
                    ReportMethodologyItem(
                        "Rise and Fall Levelling Method",
                        "Compares consecutive staff readings within each setup (Diff = Previous Reading − Current Reading): positive differences are recorded as Rise, negative magnitudes as Fall, and elevations follow Current RL = Previous RL + Rise − Fall."
                    )
                )
            }
            methodologyItems.add(
                ReportMethodologyItem(
                    "Turning Point (TP) Continuity & Arithmetic Checks",
                    "Each Turning Point represents one unified physical ground point observed by the closing Fore Sight (FS) of Setup k and opening Back Sight (BS) of Setup k+1 without duplicating ground stations. Arithmetic integrity verifies ΣBS − ΣFS = Last RL − First RL (plus ΣRise − ΣFall = Last RL − First RL = ΣBS − ΣFS for Rise and Fall)."
                )
            )
            if (anyProportional || anyEqualStation) {
                val modes = mutableListOf<String>()
                if (anyProportional) {
                    modes += "Proportional to Cumulative Distance (C_i = TotalCorrection × D_i / D_total; intermediate sights without explicit line chainage inherit their setup HI adjustment)"
                }
                if (anyEqualStation) {
                    modes += "Equal Station Distribution across instrument setups (C_i = TotalCorrection × setupStep_i / n_setups)"
                }
                methodologyItems.add(
                    ReportMethodologyItem(
                        "Levelling Misclosure Adjustment",
                        "Distributes Total Correction (Known Closing RL − Computed Closing RL) using ${modes.joinToString("; ")}, and verifies adjusted closing RL residual against Known Closing RL."
                    )
                )
            }
        }
        val settingOutSources = normalizedComputations.filterIsInstance<ReportSourceComputation.SettingOut>()
        if (settingOutSources.isNotEmpty()) {
            methodologyItems.add(
                ReportMethodologyItem(
                    "Horizontal Setting-Out (Inverse Coordinate Join & Polar Forward Projection)",
                    "From occupied station (E_s, N_s) and target point (E_t, N_t), Coordinate Mode computes ΔE = E_t − E_s, ΔN = N_t − N_s, horizontal distance D = √(ΔE² + ΔN²), and Whole Circle Bearing WCB = atan2(ΔE, ΔN) normalized to [0°, 360°). Polar Mode projects target coordinates E_t = E_s + D·sin(WCB) and N_t = N_s + D·cos(WCB) in IEEE-754 Double precision. Coincident points (D = 0) intentionally leave WCB undefined."
                )
            )
            if (settingOutSources.any { it.result.isOrientationSupplied || it.uiMode == SettingOutSavedMode.ORIENTATION }) {
                methodologyItems.add(
                    ReportMethodologyItem(
                        "Instrument Orientation, Turn Angles & Offset Projections",
                        "When a backsight control point or known reference bearing is supplied, resolves orientation WCB_ref, clockwise turn CW = (WCB_target − WCB_ref) mod 360°, counterclockwise turn CCW = (WCB_ref − WCB_target) mod 360°, shortest turn angle (Right/CW or Left/CCW), and local frame components along = D·cos(CW) and perpendicular = D·sin(CW). Unoriented setups never assume 0°."
                    )
                )
            }
        }

        val observationTables = mutableListOf<ReportTable>()
        val resultTables = mutableListOf<ReportTable>()
        val adjustmentMetrics = mutableListOf<ReportMetricItem>()
        val adjustmentTables = mutableListOf<ReportTable>()
        val diagrams = mutableListOf<ReportDiagramData>()
        val summaryPoints = mutableListOf<String>()
        val warnings = mutableListOf<String>()
        val slug = sanitizeSlug(reportTitle)

        normalizedComputations.forEachIndexed { idx, comp ->
            val prefix = if (normalizedComputations.size > 1) "[#${idx + 1}] " else ""
            when (comp) {
                is ReportSourceComputation.Coordinate -> {
                    val r = comp.result
                    observationTables.add(
                        ReportTable(
                            id = "obs-coord-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Forward Coordinate Inputs (${r.startStation} → ${r.targetStation})",
                            columns = listOf("Start", "Target", "Start E (m)", "Start N (m)", "WCB (°)", "WCB (DMS)", "QB", "Dist (m)"),
                            rows = listOf(
                                listOf(
                                    r.startStation,
                                    r.targetStation,
                                    SurveyMath.formatFixedClean(r.startEasting, 4),
                                    SurveyMath.formatFixedClean(r.startNorthing, 4),
                                    SurveyMath.formatFixedClean(r.wcbDegrees, 6),
                                    r.wcbDms.formatted(),
                                    r.qb.formattedDms(),
                                    SurveyMath.formatFixedClean(r.distance, 4)
                                )
                            ),
                            landscapeRecommended = true,
                            csvFilename = "$slug-coord-${idx + 1}-obs.csv"
                        )
                    )
                    resultTables.add(
                        ReportTable(
                            id = "res-coord-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Calculated Target Coordinates (${r.startStation} → ${r.targetStation})",
                            columns = listOf("Target", "Lat ΔN (m)", "Dep ΔE (m)", "New E (m)", "New N (m)", "WCB (DMS)", "QB (Dec °)"),
                            rows = listOf(
                                listOf(
                                    r.targetStation,
                                    SurveyMath.formatFixedClean(r.latitude, 4),
                                    SurveyMath.formatFixedClean(r.departure, 4),
                                    SurveyMath.formatFixedClean(r.newEasting, 4),
                                    SurveyMath.formatFixedClean(r.newNorthing, 4),
                                    r.wcbDms.formatted(),
                                    r.qb.formattedDecimal(4)
                                )
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-coord-${idx + 1}-res.csv"
                        )
                    )
                    diagrams.add(
                        ReportDiagramData(
                            title = "${prefix}Forward Vector (${r.startStation} → ${r.targetStation})",
                            subtitle = "Distance ${SurveyMath.formatFixedClean(r.distance, 4)} m · WCB ${r.wcbDms.formatted()}",
                            unadjustedPoints = listOf(
                                ReportDiagramPoint(r.startStation, r.startEasting, r.startNorthing, isStart = true),
                                ReportDiagramPoint(r.targetStation, r.newEasting, r.newNorthing, isEnd = true)
                            ),
                            adjustedPoints = emptyList(),
                            hasAdjustmentOverlay = false,
                            totalSpanMetres = r.distance,
                            disclaimer = "Schematic vector diagram for visual verification only — not a scaled legal survey plan."
                        )
                    )
                    summaryPoints.add(
                        "Forward computation ${r.startStation} → ${r.targetStation}: D = ${SurveyMath.formatFixedClean(r.distance, 4)} m, WCB ${r.wcbDms.formatted()} → (${SurveyMath.formatFixedClean(r.newEasting, 4)} m E, ${SurveyMath.formatFixedClean(r.newNorthing, 4)} m N)."
                    )
                }

                is ReportSourceComputation.Bearing -> {
                    val r = comp.result
                    observationTables.add(
                        ReportTable(
                            id = "obs-brg-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Bearing Input (${r.label})",
                            columns = listOf("Conversion Mode", "Input Value"),
                            rows = listOf(listOf(r.label, r.inputDisplay)),
                            landscapeRecommended = false,
                            csvFilename = "$slug-bearing-${idx + 1}-obs.csv"
                        )
                    )
                    resultTables.add(
                        ReportTable(
                            id = "res-brg-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Converted Bearing Results (${r.label})",
                            columns = listOf("Primary Output", "Decimal (°)", "Norm WCB (°)", "WCB (DMS)", "QB (DMS)"),
                            rows = listOf(
                                listOf(
                                    r.primaryValue,
                                    SurveyMath.formatFixedClean(r.decimalDegrees, 6),
                                    SurveyMath.formatFixedClean(r.normalizedWcbDegrees, 6),
                                    r.normalizedWcbDms.formatted(),
                                    r.qb.formattedDms()
                                )
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-bearing-${idx + 1}-res.csv"
                        )
                    )
                    summaryPoints.add(
                        "Bearing conversion (${r.label}) from ${r.inputDisplay} resolved to ${r.primaryValue} (WCB ${r.normalizedWcbDms.formatted()})."
                    )
                }

                is ReportSourceComputation.Distance -> {
                    val r = comp.result
                    observationTables.add(
                        ReportTable(
                            id = "obs-dist-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Known Station Coordinates (${r.pointAName} ↔ ${r.pointBName})",
                            columns = listOf("Station", "Easting (m)", "Northing (m)"),
                            rows = listOf(
                                listOf(r.pointAName, SurveyMath.formatFixedClean(r.eastingA, 4), SurveyMath.formatFixedClean(r.northingA, 4)),
                                listOf(r.pointBName, SurveyMath.formatFixedClean(r.eastingB, 4), SurveyMath.formatFixedClean(r.northingB, 4))
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-dist-${idx + 1}-obs.csv"
                        )
                    )
                    resultTables.add(
                        ReportTable(
                            id = "res-dist-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Inverse Join Results (${r.pointAName} → ${r.pointBName})",
                            columns = listOf("ΔE (m)", "ΔN (m)", "Distance (m)", "WCB (°)", "WCB (DMS)", "QB (DMS)"),
                            rows = listOf(
                                listOf(
                                    SurveyMath.formatFixedClean(r.deltaE, 4),
                                    SurveyMath.formatFixedClean(r.deltaN, 4),
                                    SurveyMath.formatFixedClean(r.distance, 4),
                                    SurveyMath.formatFixedClean(r.wcbDegrees, 6),
                                    r.wcbDms.formatted(),
                                    r.qb.formattedDms()
                                )
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-dist-${idx + 1}-res.csv"
                        )
                    )
                    diagrams.add(
                        ReportDiagramData(
                            title = "${prefix}Inverse Join (${r.pointAName} → ${r.pointBName})",
                            subtitle = "Distance ${SurveyMath.formatFixedClean(r.distance, 4)} m · WCB ${r.wcbDms.formatted()}",
                            unadjustedPoints = listOf(
                                ReportDiagramPoint(r.pointAName, r.eastingA, r.northingA, isStart = true),
                                ReportDiagramPoint(r.pointBName, r.eastingB, r.northingB, isEnd = true)
                            ),
                            adjustedPoints = emptyList(),
                            hasAdjustmentOverlay = false,
                            totalSpanMetres = r.distance,
                            disclaimer = "Schematic inverse join diagram for visual verification only — not a scaled legal survey plan."
                        )
                    )
                    summaryPoints.add(
                        "Inverse join ${r.pointAName} → ${r.pointBName}: D = ${SurveyMath.formatFixedClean(r.distance, 4)} m, WCB = ${r.wcbDms.formatted()} (${r.qb.formattedDms()})."
                    )
                }

                is ReportSourceComputation.Traverse -> {
                    val r = comp.result
                    warnings.addAll(r.warnings.map { "${r.traverseName}: $it" })
                    val unitSym = r.distanceUnit.symbol
                    observationTables.add(
                        ReportTable(
                            id = "obs-trav-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Traverse Observations — ${r.traverseName} (${if (r.isClosedLoop) "Closed Loop" else "Open Sequential"}, Unadjusted)",
                            columns = listOf("Leg", "From", "To", "WCB (°)", "WCB (DMS)", "QB (DMS)", "Input ($unitSym)", "Dist (m)"),
                            rows = r.legs.map { leg ->
                                listOf(
                                    (leg.legIndex + 1).toString(),
                                    leg.fromStation,
                                    leg.toStation,
                                    SurveyMath.formatFixedClean(leg.wcbDegrees, 6),
                                    leg.wcbDms.formatted(),
                                    leg.qb.formattedDms(),
                                    SurveyMath.formatFixedClean(leg.inputDistance, 4),
                                    SurveyMath.formatFixedClean(leg.distanceMetres, 4)
                                )
                            },
                            landscapeRecommended = true,
                            csvFilename = "$slug-trav-${idx + 1}-obs.csv"
                        )
                    )
                    resultTables.add(
                        ReportTable(
                            id = "res-trav-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Unadjusted Coordinate Schedule — ${r.traverseName}",
                            columns = listOf("Station", "Latitude ΔN (m)", "Departure ΔE (m)", "Unadj. Easting (m)", "Unadj. Northing (m)"),
                            rows = r.schedule.map { row ->
                                listOf(
                                    row.station,
                                    row.latitude?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                                    row.departure?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                                    SurveyMath.formatFixedClean(row.easting, 4),
                                    SurveyMath.formatFixedClean(row.northing, 4)
                                )
                            },
                            landscapeRecommended = false,
                            csvFilename = "$slug-trav-${idx + 1}-sched.csv"
                        )
                    )
                    diagrams.add(
                        ReportDiagramData(
                            title = "${prefix}Sequential Traverse — ${r.traverseName}",
                            subtitle = "${r.legs.size} legs · Total ${SurveyMath.formatFixedClean(r.totalDistanceMetres, 4)} m",
                            unadjustedPoints = r.schedule.mapIndexed { sIdx, row ->
                                ReportDiagramPoint(
                                    row.station,
                                    row.easting,
                                    row.northing,
                                    isStart = sIdx == 0,
                                    isEnd = sIdx == r.schedule.lastIndex
                                )
                            },
                            adjustedPoints = emptyList(),
                            hasAdjustmentOverlay = false,
                            totalSpanMetres = r.totalDistanceMetres,
                            disclaimer = "Schematic unadjusted traverse diagram for visual verification only — not a scaled legal survey plan."
                        )
                    )
                    summaryPoints.add(
                        "Sequential Traverse \"${r.traverseName}\" (${if (r.isClosedLoop) "Closed Loop" else "Open"}): ${r.legs.size} legs, total P = ${SurveyMath.formatFixedClean(r.totalDistanceMetres, 4)} m, ΣLat = ${SurveyMath.formatFixedClean(r.sumLatitude, 4)} m, ΣDep = ${SurveyMath.formatFixedClean(r.sumDeparture, 4)} m."
                    )
                }

                is ReportSourceComputation.TraverseAdjustment -> {
                    val r = comp.result
                    warnings.addAll(r.warnings.map { "${r.projectName}: $it" })
                    if (r.angularStage.status == AngularStatus.NOT_PERFORMED) {
                        warnings.add("${r.projectName}: Angular observations were not supplied; angular adjustment was not performed.")
                    }
                    val unitSym = r.distanceUnit.symbol
                    val obsRows = if (r.bowditch.applicable) r.bowditch.rows else r.transit.rows
                    observationTables.add(
                        ReportTable(
                            id = "obs-adj-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Observed Legs — ${r.projectName} (${r.traverseType.label})",
                            columns = listOf("Leg", "From", "To", "Input ($unitSym)", "Dist (m)", "Effective WCB (°)", "WCB (DMS)", "Effective QB"),
                            rows = obsRows.mapIndexed { legIdx, row ->
                                val inputD = comp.input.legs.getOrNull(legIdx)?.distance
                                listOf(
                                    (legIdx + 1).toString(),
                                    row.fromStation,
                                    row.toStation,
                                    inputD?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                                    SurveyMath.formatFixedClean(row.distanceMetres, 4),
                                    SurveyMath.formatFixedClean(row.effectiveWcbDegrees, 6),
                                    row.effectiveWcbDms.formatted(),
                                    row.effectiveQb.formattedDms()
                                )
                            },
                            landscapeRecommended = true,
                            csvFilename = "$slug-adj-${idx + 1}-obs.csv"
                        )
                    )
                    resultTables.add(
                        ReportTable(
                            id = "res-adj-ctrl-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Control & Unadjusted Closure — ${r.projectName}",
                            columns = listOf("Control / Summary Item", "Easting / Value (m)", "Northing / Note"),
                            rows = listOf(
                                listOf("Start Control (${r.startStation})", SurveyMath.formatFixedClean(r.startEasting, 4), SurveyMath.formatFixedClean(r.startNorthing, 4)),
                                listOf("Target Control (${r.targetEndStation})", SurveyMath.formatFixedClean(r.targetEndEasting, 4), SurveyMath.formatFixedClean(r.targetEndNorthing, 4)),
                                listOf("Unadjusted End", SurveyMath.formatFixedClean(r.linearMisclosure.unadjustedEndEasting, 4), SurveyMath.formatFixedClean(r.linearMisclosure.unadjustedEndNorthing, 4)),
                                listOf("Total Length P", "${SurveyMath.formatFixedClean(r.linearMisclosure.totalLengthMetres, 4)} m", r.traverseType.label)
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-adj-${idx + 1}-ctrl.csv"
                        )
                    )

                    adjustmentMetrics.addAll(
                        listOf(
                            ReportMetricItem("${prefix}Traverse Type", r.traverseType.label),
                            ReportMetricItem("${prefix}Selected Method", r.selectedMethod.label),
                            ReportMetricItem("${prefix}ΣLatitude", "${SurveyMath.formatFixedClean(r.linearMisclosure.sumLatitude, 4)} m"),
                            ReportMetricItem("${prefix}ΣDeparture", "${SurveyMath.formatFixedClean(r.linearMisclosure.sumDeparture, 4)} m"),
                            ReportMetricItem("${prefix}Lat Misclosure (f_L)", "${SurveyMath.formatFixedClean(r.linearMisclosure.misclosureLatitude, 4)} m"),
                            ReportMetricItem("${prefix}Dep Misclosure (f_D)", "${SurveyMath.formatFixedClean(r.linearMisclosure.misclosureDeparture, 4)} m"),
                            ReportMetricItem("${prefix}Linear Misclosure (e)", "${SurveyMath.formatFixedClean(r.linearMisclosure.linearMisclosure, 4)} m"),
                            ReportMetricItem("${prefix}Relative Precision", r.relativePrecision.formatted)
                        )
                    )

                    if (r.angularStage.status == AngularStatus.ADJUSTED) {
                        adjustmentMetrics.add(
                            ReportMetricItem("${prefix}Theoretical Sum", "${SurveyMath.formatFixedClean(r.angularStage.theoreticalSumDegrees ?: 0.0, 6)}°")
                        )
                        adjustmentMetrics.add(
                            ReportMetricItem("${prefix}Observed Sum", "${SurveyMath.formatFixedClean(r.angularStage.observedSumDegrees ?: 0.0, 6)}°")
                        )
                        adjustmentMetrics.add(
                            ReportMetricItem(
                                "${prefix}Angular Misclosure",
                                "${SurveyMath.formatFixedClean(r.angularStage.angularMisclosureDegrees ?: 0.0, 6)}° (${r.angularStage.angularMisclosureDms?.formatted() ?: "—"})"
                            )
                        )
                        adjustmentTables.add(
                            ReportTable(
                                id = "adj-ang-$idx",
                                sectionCode = "F",
                                caption = "${prefix}Angular Observations & Corrections (${if (r.angularStage.isWeighted) "Weighted" else "Equal"})",
                                columns = listOf("Station", "Observed (°)", "Observed (DMS)", "Weight", "Correction (°)", "Corrected (°)", "Corrected (DMS)"),
                                rows = r.angularStage.corrections.map { row ->
                                    listOf(
                                        row.station,
                                        SurveyMath.formatFixedClean(row.observedAngleDegrees, 6),
                                        row.observedAngleDms.formatted(),
                                        row.weight?.let { SurveyMath.formatFixedClean(it, 3) } ?: "Equal",
                                        SurveyMath.formatFixedClean(row.correctionDegrees, 6),
                                        SurveyMath.formatFixedClean(row.correctedAngleDegrees, 6),
                                        row.correctedAngleDms.formatted()
                                    )
                                },
                                landscapeRecommended = true,
                                csvFilename = "$slug-adj-${idx + 1}-angular.csv"
                            )
                        )
                    }

                    if (r.bowditch.applicable) {
                        adjustmentTables.add(
                            buildAdjustedScheduleTable(
                                id = "adj-bow-$idx",
                                caption = "${prefix}Bowditch (Compass) Rule — Adjusted Coordinate Schedule",
                                rows = r.bowditch.schedule,
                                csvFilename = "$slug-adj-${idx + 1}-bowditch.csv"
                            )
                        )
                    }
                    if (r.transit.applicable) {
                        adjustmentTables.add(
                            buildAdjustedScheduleTable(
                                id = "adj-trn-$idx",
                                caption = "${prefix}Transit Rule — Adjusted Coordinate Schedule",
                                rows = r.transit.schedule,
                                csvFilename = "$slug-adj-${idx + 1}-transit.csv"
                            )
                        )
                    } else if (r.transit.limitationReason != null) {
                        warnings.add("${r.projectName} Transit Rule: ${r.transit.limitationReason}")
                    }

                    val unadjPts = mutableListOf(
                        ReportDiagramPoint(r.startStation, r.startEasting, r.startNorthing, isStart = true)
                    )
                    var rawE = r.startEasting
                    var rawN = r.startNorthing
                    obsRows.forEachIndexed { rowIdx, row ->
                        rawE += row.originalDeparture
                        rawN += row.originalLatitude
                        unadjPts.add(ReportDiagramPoint(row.toStation, rawE, rawN, isEnd = rowIdx == obsRows.lastIndex))
                    }
                    val adjPts = if (r.activeAdjustment.applicable) {
                        r.activeAdjustment.schedule.mapIndexed { sIdx, s ->
                            ReportDiagramPoint(
                                s.station,
                                s.adjustedEasting,
                                s.adjustedNorthing,
                                isStart = sIdx == 0,
                                isEnd = sIdx == r.activeAdjustment.schedule.lastIndex
                            )
                        }
                    } else emptyList()

                    diagrams.add(
                        ReportDiagramData(
                            title = "${prefix}Closure & Adjustment — ${r.projectName}",
                            subtitle = "${r.traverseType.label} · ${r.selectedMethod.label} · ${r.relativePrecision.formatted}",
                            unadjustedPoints = unadjPts,
                            adjustedPoints = adjPts,
                            targetControlPoint = ReportDiagramPoint(r.targetEndStation, r.targetEndEasting, r.targetEndNorthing, isEnd = true),
                            hasAdjustmentOverlay = adjPts.size >= 2,
                            totalSpanMetres = r.linearMisclosure.totalLengthMetres,
                            disclaimer = "Schematic unadjusted vs. adjusted traverse diagram for visual verification only — not a scaled legal survey plan."
                        )
                    )

                    val closureText = if (r.activeAdjustment.applicable) {
                        "Residual closure = ${SurveyMath.formatFixedClean(r.activeAdjustment.residualClosureError, 6)} m (${if (r.activeAdjustment.closureVerified) "verified" else "above tolerance"})."
                    } else {
                        "${r.selectedMethod.label} could not be applied."
                    }
                    summaryPoints.add(
                        "Traverse Adjustment \"${r.projectName}\" (${r.traverseType.label}): P = ${SurveyMath.formatFixedClean(r.linearMisclosure.totalLengthMetres, 4)} m, e = ${SurveyMath.formatFixedClean(r.linearMisclosure.linearMisclosure, 4)} m (${r.relativePrecision.formatted}). $closureText"
                    )
                }

                is ReportSourceComputation.Transformation -> {
                    val r = comp.result
                    warnings.addAll(r.warnings.map { "${r.transformationName}: $it" })
                    warnings.add("Scope boundary (${r.transformationName}): ${r.scopeDisclaimer}")

                    if (r.residuals.isNotEmpty()) {
                        observationTables.add(
                            ReportTable(
                                id = "obs-xform-$idx",
                                sectionCode = "D",
                                caption = "${prefix}Control Point Pairs & Residuals — ${r.transformationName} (${r.methodInfo.shortTitle})",
                                columns = listOf("Point ID", "Wt", "Src E (m)", "Src N (m)", "Tgt E (m)", "Tgt N (m)", "Comp E (m)", "Comp N (m)", "v_E (m)", "v_N (m)", "Radial Err (m)"),
                                rows = r.residuals.map { row ->
                                    listOf(
                                        row.pointId,
                                        SurveyMath.formatFixedClean(row.weight, 2),
                                        SurveyMath.formatFixedClean(row.sourceEasting, 4),
                                        SurveyMath.formatFixedClean(row.sourceNorthing, 4),
                                        SurveyMath.formatFixedClean(row.targetEasting, 4),
                                        SurveyMath.formatFixedClean(row.targetNorthing, 4),
                                        SurveyMath.formatFixedClean(row.computedEasting, 4),
                                        SurveyMath.formatFixedClean(row.computedNorthing, 4),
                                        SurveyMath.formatFixedClean(row.residualEasting, 5),
                                        SurveyMath.formatFixedClean(row.residualNorthing, 5),
                                        SurveyMath.formatFixedClean(row.radialResidual, 5)
                                    )
                                },
                                landscapeRecommended = true,
                                csvFilename = "$slug-xform-${idx + 1}-residuals.csv"
                            )
                        )
                    }

                    resultTables.add(
                        ReportTable(
                            id = "res-xform-params-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Estimated Transformation Parameters & Accuracy — ${r.transformationName}",
                            columns = listOf("Parameter / Statistic", "Value", "Units / Note"),
                            rows = listOf(
                                listOf("Method", r.methodInfo.title, r.estimationMode.label),
                                listOf("Equation E'", r.parameters.equationE, "Planar Easting"),
                                listOf("Equation N'", r.parameters.equationN, "Planar Northing"),
                                listOf("Translation T_E / a_0", SurveyMath.formatFixedClean(r.parameters.a0, 6), "m"),
                                listOf("Translation T_N / b_0", SurveyMath.formatFixedClean(r.parameters.b0, 6), "m"),
                                listOf("Scale Factor (s_E / s_N)", "${SurveyMath.formatFixedClean(r.parameters.scaleE, 8)} / ${SurveyMath.formatFixedClean(r.parameters.scaleN, 8)}", "Dimensionless"),
                                listOf("Rotation Angle (CCW)", "${SurveyMath.formatFixedClean(r.parameters.rotationDegrees, 6)}°", r.parameters.rotationDms.formatted(4)),
                                listOf("Shear / Non-orthogonality", "${SurveyMath.formatFixedClean(r.parameters.shearAngleDegrees, 6)}°", "Axis skew"),
                                listOf("Degrees of Freedom (DOF)", r.accuracy.degreesOfFreedom?.toString() ?: "N/A (Direct)", "${r.accuracy.controlPointCount} CP / ${r.accuracy.parameterCount} params"),
                                listOf("Planar RMSE / Sigma_0", r.accuracy.rmsePlanar?.let { SurveyMath.formatFixedClean(it, 6) } ?: "N/A", "σ₀ = ${r.accuracy.sigmaUnitWeight?.let { SurveyMath.formatFixedClean(it, 6) } ?: "N/A"} m"),
                                listOf("Max Radial Residual", r.accuracy.maxRadialResidual?.let { SurveyMath.formatFixedClean(it, 5) } ?: "N/A", r.accuracy.maxResidualPointId?.let { "at $it" } ?: "—")
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-xform-${idx + 1}-params.csv"
                        )
                    )

                    if (r.transformedPoints.isNotEmpty()) {
                        resultTables.add(
                            ReportTable(
                                id = "res-xform-pts-$idx",
                                sectionCode = "E",
                                caption = "${prefix}Transformed Coordinate Schedule — ${r.transformationName}",
                                columns = listOf("Point ID", "Source E (m)", "Source N (m)", "Transformed E (m)", "Transformed N (m)", "ΔE (m)", "ΔN (m)"),
                                rows = r.transformedPoints.map { pt ->
                                    listOf(
                                        pt.pointId,
                                        SurveyMath.formatFixedClean(pt.sourceEasting, 4),
                                        SurveyMath.formatFixedClean(pt.sourceNorthing, 4),
                                        SurveyMath.formatFixedClean(pt.transformedEasting, 4),
                                        SurveyMath.formatFixedClean(pt.transformedNorthing, 4),
                                        SurveyMath.formatFixedClean(pt.deltaE, 4),
                                        SurveyMath.formatFixedClean(pt.deltaN, 4)
                                    )
                                },
                                landscapeRecommended = true,
                                csvFilename = "$slug-xform-${idx + 1}-transformed.csv"
                            )
                        )
                    }

                    adjustmentMetrics.addAll(
                        listOf(
                            ReportMetricItem("${prefix}Transform Method", r.methodInfo.shortTitle),
                            ReportMetricItem("${prefix}Control Pairs", "${r.accuracy.controlPointCount} (DOF ${r.accuracy.degreesOfFreedom?.toString() ?: "Direct"})"),
                            ReportMetricItem("${prefix}Planar RMSE", r.accuracy.rmsePlanar?.let { "${SurveyMath.formatFixedClean(it, 5)} m" } ?: "Direct"),
                            ReportMetricItem("${prefix}Scale / Rotation", "s=${SurveyMath.formatFixedClean(r.parameters.scaleFactor, 6)}, θ=${SurveyMath.formatFixedClean(r.parameters.rotationDegrees, 4)}°")
                        )
                    )

                    val targetCtrlPts = r.residuals.map { ReportDiagramPoint(it.pointId, it.targetEasting, it.targetNorthing) }
                    val computedPts = r.residuals.map { ReportDiagramPoint(it.pointId, it.computedEasting, it.computedNorthing) } +
                        r.transformedPoints.map { ReportDiagramPoint(it.pointId, it.transformedEasting, it.transformedNorthing) }
                    if (computedPts.size >= 2) {
                        val allE = computedPts.map { it.easting }
                        val allN = computedPts.map { it.northing }
                        val span = kotlin.math.hypot((allE.maxOrNull() ?: 0.0) - (allE.minOrNull() ?: 0.0), (allN.maxOrNull() ?: 0.0) - (allN.minOrNull() ?: 0.0))
                        diagrams.add(
                            ReportDiagramData(
                                title = "${prefix}Target Frame Plot — ${r.transformationName}",
                                subtitle = "${r.methodInfo.shortTitle} · ${r.residuals.size} control + ${r.transformedPoints.size} transformed pts",
                                unadjustedPoints = targetCtrlPts,
                                adjustedPoints = computedPts,
                                hasAdjustmentOverlay = targetCtrlPts.isNotEmpty(),
                                totalSpanMetres = span,
                                disclaimer = "Schematic target-frame plot showing control vs. transformed positions only — not a scaled legal survey plan."
                            )
                        )
                    }

                    summaryPoints.add(
                        "Coordinate Transformation \"${r.transformationName}\" (${r.methodInfo.shortTitle}): ${r.accuracy.controlPointCount} control pairs (DOF ${r.accuracy.degreesOfFreedom?.toString() ?: "Direct"}), s = ${SurveyMath.formatFixedClean(r.parameters.scaleFactor, 7)}, θ = ${SurveyMath.formatFixedClean(r.parameters.rotationDegrees, 5)}°, Planar RMSE = ${r.accuracy.rmsePlanar?.let { "${SurveyMath.formatFixedClean(it, 5)} m" } ?: "N/A"}, transformed ${r.transformedPoints.size} additional point(s)."
                    )
                }

                is ReportSourceComputation.Area -> {
                    val r = comp.result
                    warnings.addAll(r.warnings.map { "${r.parcelName}: $it" })

                    observationTables.add(
                        ReportTable(
                            id = "obs-area-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Ordered Polygon Vertices & Boundary Edge Schedule — ${r.parcelName}",
                            columns = listOf("Edge", "From", "To", "From E (m)", "From N (m)", "Length (m)", "WCB (DMS)", "Shifted Cross (m²)"),
                            rows = r.edges.map { edge ->
                                listOf(
                                    if (edge.isClosingEdge) "${edge.edgeIndex + 1} (Close)" else "${edge.edgeIndex + 1}",
                                    edge.fromPointId,
                                    edge.toPointId,
                                    SurveyMath.formatFixedClean(edge.fromEasting, 4),
                                    SurveyMath.formatFixedClean(edge.fromNorthing, 4),
                                    SurveyMath.formatFixedClean(edge.lengthMetres, 4),
                                    edge.wcbDms.formatted(),
                                    SurveyMath.formatFixedClean(edge.shiftedCrossTerm, 4)
                                )
                            },
                            landscapeRecommended = true,
                            csvFilename = "$slug-area-${idx + 1}-edges.csv"
                        )
                    )

                    val dispDecimals = if (r.displayUnit == AreaConvertUnit.SQ_KILOMETRES || r.displayUnit == AreaConvertUnit.HECTARES || r.displayUnit == AreaConvertUnit.ACRES) 6 else 4
                    resultTables.add(
                        ReportTable(
                            id = "res-area-summary-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Polygon Area Summary & Topology Verification — ${r.parcelName}",
                            columns = listOf("Metric", "Value", "Notes / Units"),
                            rows = listOf(
                                listOf("Vertices Count", "${r.vertexCount}", if (r.explicitClosingVertexStripped) "Auto-closed (redundant repeat stripped)" else "Auto-closed boundary"),
                                listOf("Orientation", r.orientationDescription, if (r.isConvex) "Convex polygon" else "Concave or non-convex"),
                                listOf("Absolute Area (m²)", SurveyMath.formatFixedClean(r.absoluteAreaSqMetres, 4), "m²"),
                                listOf("Signed Area (m²)", SurveyMath.formatFixedClean(r.signedAreaSqMetres, 4), if (r.signedAreaSqMetres >= 0) "+ CCW sign" else "− CW sign"),
                                listOf("Absolute Area (${r.displayUnit.symbol})", SurveyMath.formatFixedClean(r.absoluteAreaInDisplayUnit, dispDecimals), r.displayUnit.title),
                                listOf("Double Signed Area (2A)", SurveyMath.formatFixedClean(r.twiceSignedAreaSqMetres, 4), "m²"),
                                listOf("Total Perimeter", SurveyMath.formatFixedClean(r.perimeterMetres, 4), "m"),
                                listOf(
                                    "Centroid (CG)",
                                    if (r.centroidEasting != null && r.centroidNorthing != null) {
                                        "${SurveyMath.formatFixedClean(r.centroidEasting, 4)} m E, ${SurveyMath.formatFixedClean(r.centroidNorthing, 4)} m N"
                                    } else "Undefined",
                                    "Planar geometric centroid"
                                ),
                                listOf(
                                    "Topology Validity",
                                    if (r.isTopologyValid) "VALID SIMPLE POLYGON" else "WARNING — TOPOLOGY INVALID",
                                    when {
                                        r.hasSelfIntersection -> "${r.selfIntersections.size} self-intersection(s)"
                                        r.isDegenerate -> "Degenerate / collinear"
                                        else -> "No self-intersections"
                                    }
                                )
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-area-${idx + 1}-summary.csv"
                        )
                    )

                    resultTables.add(
                        ReportTable(
                            id = "res-area-units-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Area Unit Conversion Schedule — ${r.parcelName}",
                            columns = listOf("Unit", "Symbol", "Converted Absolute Area"),
                            rows = AreaConvertUnit.entries.map { u ->
                                val dec = if (u == AreaConvertUnit.SQ_KILOMETRES || u == AreaConvertUnit.HECTARES || u == AreaConvertUnit.ACRES) 6 else 4
                                listOf(u.title, u.symbol, SurveyMath.formatFixedClean(r.convertedAreas[u] ?: 0.0, dec))
                            },
                            landscapeRecommended = false,
                            csvFilename = "$slug-area-${idx + 1}-units.csv"
                        )
                    )

                    if (r.vertices.size >= 3) {
                        val closedPts = r.vertices.mapIndexed { vIdx, v ->
                            ReportDiagramPoint(v.pointId, v.easting, v.northing, isStart = vIdx == 0)
                        } + ReportDiagramPoint(r.vertices.first().pointId, r.vertices.first().easting, r.vertices.first().northing, isEnd = true)

                        diagrams.add(
                            ReportDiagramData(
                                title = "${prefix}Parcel Boundary Diagram — ${r.parcelName}",
                                subtitle = "${r.vertexCount} vertices · Area ${SurveyMath.formatFixedClean(r.absoluteAreaSqMetres, 2)} m² (${SurveyMath.formatFixedClean(r.convertedAreas[AreaConvertUnit.HECTARES] ?: 0.0, 4)} ha)",
                                unadjustedPoints = closedPts,
                                adjustedPoints = emptyList(),
                                hasAdjustmentOverlay = false,
                                totalSpanMetres = r.perimeterMetres,
                                disclaimer = if (r.isTopologyValid) {
                                    "Schematic closed parcel boundary plot for visual verification only — not a scaled legal survey plan."
                                } else {
                                    "WARNING: Polygon topology contains self-intersection or degeneracy — boundary area does not represent a simple parcel."
                                }
                            )
                        )
                    }

                    summaryPoints.add(
                        "Area Computation \"${r.parcelName}\" (${r.vertexCount} vertices, ${r.orientationDescription}): Absolute Area = ${SurveyMath.formatFixedClean(r.absoluteAreaSqMetres, 4)} m² (${SurveyMath.formatFixedClean(r.convertedAreas[AreaConvertUnit.HECTARES] ?: 0.0, 6)} ha), Signed Area = ${SurveyMath.formatFixedClean(r.signedAreaSqMetres, 4)} m², Perimeter = ${SurveyMath.formatFixedClean(r.perimeterMetres, 4)} m${if (r.isTopologyValid) "." else " [WARNING: TOPOLOGY INVALID]."}"
                    )
                }

                is ReportSourceComputation.HorizontalCurve -> {
                    val r = comp.result
                    val inp = comp.input
                    val compLabel = comp.title.trim().ifEmpty { r.curveName.trim() }.ifEmpty { "Simple Circular Curve" }
                    r.warnings.forEach { w -> warnings.add("$compLabel: $w") }

                    val hasChainage = inp.referenceChainage != null && r.chainages != null
                    val inputAngleDisplay = if (inp.angleFormat == AngleFormat.DMS &&
                        inp.intersectionAngleDmsDegrees != null &&
                        inp.intersectionAngleDmsMinutes != null &&
                        inp.intersectionAngleDmsSeconds != null
                    ) {
                        "${inp.intersectionAngleDmsDegrees}° ${inp.intersectionAngleDmsMinutes.toString().padStart(2, '0')}′ ${
                            SurveyMath.formatFixedClean(inp.intersectionAngleDmsSeconds, ReportPrecisionPolicy.DMS_SECONDS_DECIMALS)
                        }″"
                    } else {
                        "${SurveyMath.formatFixedClean(inp.intersectionAngleDecimal ?: r.intersectionAngleDegrees, ReportPrecisionPolicy.WCB_DECIMAL_DEGREES_DECIMALS)}°"
                    }

                    observationTables.add(
                        ReportTable(
                            id = "obs-curve-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Horizontal Curve Design Inputs — $compLabel",
                            columns = listOf("Input Parameter", "Supplied Value", "Format / Notes"),
                            rows = listOf(
                                listOf(
                                    "Curve Label / Alignment ID",
                                    compLabel,
                                    if (comp.title.trim().isNotEmpty()) "Saved computation name" else "Default curve label"
                                ),
                                listOf(
                                    "Curve Radius (R)",
                                    SurveyMath.formatFixedClean(inp.radius, ReportPrecisionPolicy.DISTANCE_DECIMALS),
                                    "Metres (m) · User input"
                                ),
                                listOf(
                                    "Angle Input Format",
                                    if (inp.angleFormat == AngleFormat.DMS) "DMS (° ′ ″)" else "Decimal Degrees (°)",
                                    "Original entry mode"
                                ),
                                listOf(
                                    "Supplied Intersection Angle (Δ)",
                                    inputAngleDisplay,
                                    if (inp.angleFormat == AngleFormat.DMS) {
                                        "Equivalent: ${SurveyMath.formatFixedClean(r.intersectionAngleDegrees, ReportPrecisionPolicy.WCB_DECIMAL_DEGREES_DECIMALS)}°"
                                    } else {
                                        "Equivalent: ${r.intersectionAngleDms.formatted(ReportPrecisionPolicy.DMS_SECONDS_DECIMALS)}"
                                    }
                                ),
                                listOf(
                                    "Chainage Reference Station",
                                    if (hasChainage) inp.chainageReference.name else "Omitted",
                                    if (hasChainage) "User-selected chainage station" else "No reference chainage provided"
                                ),
                                listOf(
                                    "Reference Chainage (m)",
                                    if (hasChainage) SurveyMath.formatFixedClean(inp.referenceChainage!!, ReportPrecisionPolicy.DISTANCE_DECIMALS) else "Not supplied",
                                    if (hasChainage) "Sta. ${HorizontalCurveMath.formatChainageStation(inp.referenceChainage!!, ReportPrecisionPolicy.DISTANCE_DECIMALS)}" else "Chainages omitted without fabrication"
                                ),
                                listOf(
                                    "Record Timestamp",
                                    formatDateTimeDisplay(comp.createdAtMillis),
                                    "Saved computation record"
                                )
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-curve-${idx + 1}-inputs.csv"
                        )
                    )

                    resultTables.add(
                        ReportTable(
                            id = "res-curve-elements-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Calculated Simple Circular Curve Elements — $compLabel",
                            columns = listOf("Curve Element / Metric", "Formula / Relation", "Computed Value", "Units / Status"),
                            rows = listOf(
                                listOf("Curve Radius (R)", "R (user input)", SurveyMath.formatFixedClean(r.radius, ReportPrecisionPolicy.DISTANCE_DECIMALS), "m"),
                                listOf("Intersection Angle (Δ, Dec)", "Δ (°)", SurveyMath.formatFixedClean(r.intersectionAngleDegrees, ReportPrecisionPolicy.WCB_DECIMAL_DEGREES_DECIMALS), "degrees"),
                                listOf("Intersection Angle (Δ, DMS)", "Δ (D° M′ S″)", r.intersectionAngleDms.formatted(ReportPrecisionPolicy.DMS_SECONDS_DECIMALS), "DMS"),
                                listOf("Tangent Length (T)", "R · tan(Δ/2)", SurveyMath.formatFixedClean(r.tangentLength, ReportPrecisionPolicy.DISTANCE_DECIMALS), "m"),
                                listOf("Curve Length (L)", "π · R · Δ / 180", SurveyMath.formatFixedClean(r.curveLength, ReportPrecisionPolicy.DISTANCE_DECIMALS), "m"),
                                listOf("Long Chord (LC)", "2R · sin(Δ/2)", SurveyMath.formatFixedClean(r.longChord, ReportPrecisionPolicy.DISTANCE_DECIMALS), "m"),
                                listOf("External Distance (E)", "R · [sec(Δ/2) − 1]", SurveyMath.formatFixedClean(r.externalDistance, ReportPrecisionPolicy.DISTANCE_DECIMALS), "m"),
                                listOf("Middle Ordinate (M)", "R · [1 − cos(Δ/2)]", SurveyMath.formatFixedClean(r.middleOrdinate, ReportPrecisionPolicy.DISTANCE_DECIMALS), "m"),
                                listOf("Tangent Excess (2T − L)", "(PI + T) − PT check", SurveyMath.formatFixedClean(r.twoTangentMinusCurve, ReportPrecisionPolicy.DISTANCE_DECIMALS), "m"),
                                listOf(
                                    "Validation & Diagnostics",
                                    "R > 0 and 0° < Δ < 180°",
                                    if (r.warnings.isEmpty()) "VALID — No Warnings" else "VALID — ${r.warnings.size} Warning(s)",
                                    if (r.warnings.isEmpty()) "Geometry & domain checks passed" else r.warnings.joinToString(" | ")
                                )
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-curve-${idx + 1}-elements.csv"
                        )
                    )

                    val chRows = if (r.chainages != null) {
                        val ch = r.chainages
                        listOf(
                            listOf(
                                "PC (Point of Curve)",
                                SurveyMath.formatFixedClean(ch.pcChainage, ReportPrecisionPolicy.DISTANCE_DECIMALS),
                                HorizontalCurveMath.formatChainageStation(ch.pcChainage, ReportPrecisionPolicy.DISTANCE_DECIMALS),
                                if (ch.referenceStation == CurveChainageReference.PC) "User Reference Input" else "Computed (PI − T or PT − L)"
                            ),
                            listOf(
                                "PI (Point of Intersection)",
                                SurveyMath.formatFixedClean(ch.piChainage, ReportPrecisionPolicy.DISTANCE_DECIMALS),
                                HorizontalCurveMath.formatChainageStation(ch.piChainage, ReportPrecisionPolicy.DISTANCE_DECIMALS),
                                if (ch.referenceStation == CurveChainageReference.PI) "User Reference Input" else "Computed (PC + T)"
                            ),
                            listOf(
                                "PT (Point of Tangent)",
                                SurveyMath.formatFixedClean(ch.ptChainage, ReportPrecisionPolicy.DISTANCE_DECIMALS),
                                HorizontalCurveMath.formatChainageStation(ch.ptChainage, ReportPrecisionPolicy.DISTANCE_DECIMALS),
                                if (ch.referenceStation == CurveChainageReference.PT) "User Reference Input" else "Computed (PC + L)"
                            ),
                            listOf(
                                "Chainage Equation Check",
                                SurveyMath.formatFixedClean(ch.ptChainage - (ch.pcChainage + r.curveLength), 6),
                                "PC + L = PT",
                                if (ch.chainageEquationVerified) "VERIFIED (|residual| ≤ 1e-8 m)" else "CHECK DISCREPANCY"
                            )
                        )
                    } else {
                        listOf(
                            listOf(
                                "PC / PI / PT Chainages",
                                "Unavailable",
                                "Not supplied",
                                "Optional reference chainage omitted; station chainages were not fabricated."
                            )
                        )
                    }

                    resultTables.add(
                        ReportTable(
                            id = "res-curve-chainages-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Station Chainages Schedule (PC · PI · PT) — $compLabel",
                            columns = listOf("Station / Check", "Chainage (m)", "Station Notation", "Source / Verification"),
                            rows = chRows,
                            landscapeRecommended = false,
                            csvFilename = "$slug-curve-${idx + 1}-chainages.csv"
                        )
                    )

                    diagrams.add(
                        ReportDiagramData(
                            title = "${prefix}Horizontal Curve Geometry Diagram — $compLabel",
                            subtitle = "R = ${SurveyMath.formatFixedClean(r.radius, 4)} m · Δ = ${r.intersectionAngleDms.formatted(2)} (${SurveyMath.formatFixedClean(r.intersectionAngleDegrees, 4)}°) · T = ${SurveyMath.formatFixedClean(r.tangentLength, 4)} m · L = ${SurveyMath.formatFixedClean(r.curveLength, 4)} m",
                            unadjustedPoints = emptyList(),
                            adjustedPoints = emptyList(),
                            hasAdjustmentOverlay = false,
                            totalSpanMetres = r.longChord,
                            disclaimer = if (r.externalDistance > 1.75 * r.radius) {
                                "Proportional horizontal circular curve diagram (PI apex clamped vertically for legibility on wide Δ); local alignment frame — not a scaled legal survey plan."
                            } else {
                                "Proportional horizontal circular curve diagram plotted from actual R and Δ in local alignment frame — not a scaled legal survey plan."
                            },
                            horizontalCurveResult = r
                        )
                    )

                    val chSummary = if (r.chainages != null) {
                        val ch = r.chainages
                        "PC = ${SurveyMath.formatFixedClean(ch.pcChainage, 4)} m (${HorizontalCurveMath.formatChainageStation(ch.pcChainage, 4)}), PI = ${SurveyMath.formatFixedClean(ch.piChainage, 4)} m, PT = ${SurveyMath.formatFixedClean(ch.ptChainage, 4)} m (${if (ch.chainageEquationVerified) "PC + L = PT verified" else "check equation"})"
                    } else {
                        "Station chainages unavailable (optional reference chainage omitted)"
                    }

                    summaryPoints.add(
                        "Horizontal Curve \"$compLabel\": R = ${SurveyMath.formatFixedClean(r.radius, 4)} m, Δ = ${r.intersectionAngleDms.formatted(2)} (${SurveyMath.formatFixedClean(r.intersectionAngleDegrees, 6)}°), T = ${SurveyMath.formatFixedClean(r.tangentLength, 4)} m, L = ${SurveyMath.formatFixedClean(r.curveLength, 4)} m, LC = ${SurveyMath.formatFixedClean(r.longChord, 4)} m, E = ${SurveyMath.formatFixedClean(r.externalDistance, 4)} m, M = ${SurveyMath.formatFixedClean(r.middleOrdinate, 4)} m. $chSummary. Validation: ${if (r.warnings.isEmpty()) "Valid (0 warnings)" else "Valid (${r.warnings.size} engineering warning(s))"}."
                    )
                }

                is ReportSourceComputation.Levelling -> {
                    val r = comp.result
                    val inp = comp.input
                    val compLabel = comp.title.trim()
                        .ifEmpty { inp.runName.trim() }
                        .ifEmpty { r.runName.trim() }
                        .ifEmpty { "Levelling Computation" }
                    val unitSym = r.unit.symbol
                    val methodLabel = if (r.method == LevellingMethod.RISE_AND_FALL) {
                        "Rise and Fall"
                    } else {
                        "Height of Instrument (HI)"
                    }

                    val seenWarnCodes = mutableSetOf<String>()
                    r.warnings.forEach { w ->
                        seenWarnCodes += w.code
                        warnings.add("$compLabel [${w.code}]: ${w.message}")
                    }
                    r.adjustment?.warnings?.forEach { w ->
                        warnings.add("$compLabel Adjustment [${w.code}]: ${w.message}")
                    }

                    val plottedPtsCount = r.points.count {
                        it.cumulativeDistance != null && it.cumulativeDistance.isFinite()
                    }
                    if (plottedPtsCount < 2) {
                        warnings.add(
                            "$compLabel: Fewer than 2 ground points have valid cumulative chainages; longitudinal levelling profile diagram is unavailable without fabricating chainages."
                        )
                    }
                    if (r.closure.isClosedRun &&
                        r.closure.closureStatus == LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED &&
                        "TOLERANCE_NOT_SPECIFIED" !in seenWarnCodes
                    ) {
                        warnings.add(
                            "$compLabel: Closed levelling run has no allowable misclosure specification; tolerance compliance is not claimed."
                        )
                    }

                    val adjByPointIndex = r.adjustment?.points?.associateBy { it.pointIndex }.orEmpty()
                    val totalLengthDisplay = when {
                        r.totalComputedDistance != null -> SurveyMath.formatFixedClean(r.totalComputedDistance, 3)
                        r.totalLevellingLength != null -> SurveyMath.formatFixedClean(r.totalLevellingLength, 3)
                        else -> "Not supplied"
                    }
                    val totalLengthCsv = exactCsvNumber(r.totalComputedDistance ?: r.totalLevellingLength)
                    val recordTimestamp = formatDateTimeDisplay(comp.createdAtMillis)
                    val closureStatusDisplay = levellingClosureStatusText(r.closure.closureStatus)

                    observationTables.add(
                        ReportTable(
                            id = "obs-lev-overview-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Levelling Computation Overview & Control Parameters — $compLabel",
                            columns = listOf("Parameter", "Value", "Units / Notes"),
                            rows = listOf(
                                listOf("Run Name / Computation Title", compLabel, if (comp.title.trim().isNotEmpty()) "Saved computation name" else "Run identifier"),
                                listOf("Computation Method", methodLabel, if (r.method == LevellingMethod.HI) "HI = RL + BS" else "Diff = Prev − Curr"),
                                listOf("Linear Units", if (r.unit == LevellingUnit.FEET) "Feet (ft)" else "Metres (m)", unitSym),
                                listOf("Starting Benchmark ID", r.benchmarkId, r.benchmarkDescription?.trim()?.takeIf { it.isNotEmpty() } ?: "Not specified"),
                                listOf("Starting Reduced Level (RL)", SurveyMath.formatFixedClean(r.startingRl, 4), "$unitSym · Fixed control"),
                                listOf(
                                    "Closing Benchmark ID",
                                    inp.closingBenchmarkId?.trim()?.takeIf { it.isNotEmpty() } ?: "Not supplied",
                                    if (r.closure.isClosedRun) "Closing control station" else "Open run"
                                ),
                                listOf(
                                    "Known Closing RL",
                                    r.closure.knownClosingRl?.let { SurveyMath.formatFixedClean(it, 4) } ?: "Not supplied",
                                    if (r.closure.knownClosingRl != null) "$unitSym · Control benchmark" else "Open levelling run"
                                ),
                                listOf("Computed Closing RL (Unadjusted)", SurveyMath.formatFixedClean(r.closure.computedClosingRl, 4), unitSym),
                                listOf("Setup / Ground Point / Obs. Counts", "${r.setupCount} setups · ${r.groundPointCount} points · ${r.observationCount} obs.", "Unified turning points"),
                                listOf("Total Levelling Length / Chainage Span", totalLengthDisplay, if (r.totalComputedDistance != null || r.totalLevellingLength != null) unitSym else "Omitted without fabrication"),
                                listOf("Arithmetic Check Status", if (r.arithmeticCheck.passed) "PASSED" else "FAILED", r.arithmeticCheck.primaryCheckFormula),
                                listOf("Closure Status", closureStatusDisplay, if (r.closure.isClosedRun) "Closed run evaluation" else "No closing RL supplied"),
                                listOf("Record Timestamp", recordTimestamp, "Saved computation record")
                            ),
                            csvRows = listOf(
                                listOf("Run Name / Computation Title", compLabel, if (comp.title.trim().isNotEmpty()) "Saved computation name" else "Run identifier"),
                                listOf("Computation Method", methodLabel, if (r.method == LevellingMethod.HI) "HI = RL + BS" else "Diff = Prev - Curr"),
                                listOf("Linear Units", if (r.unit == LevellingUnit.FEET) "Feet (ft)" else "Metres (m)", unitSym),
                                listOf("Starting Benchmark ID", r.benchmarkId, r.benchmarkDescription?.trim().orEmpty()),
                                listOf("Starting Reduced Level (RL)", exactCsvNumber(r.startingRl), unitSym),
                                listOf("Closing Benchmark ID", inp.closingBenchmarkId?.trim().orEmpty(), if (r.closure.isClosedRun) "Closing control station" else "Open run"),
                                listOf("Known Closing RL", exactCsvNumber(r.closure.knownClosingRl), if (r.closure.knownClosingRl != null) unitSym else ""),
                                listOf("Computed Closing RL (Unadjusted)", exactCsvNumber(r.closure.computedClosingRl), unitSym),
                                listOf("Setup / Ground Point / Obs. Counts", "${r.setupCount} / ${r.groundPointCount} / ${r.observationCount}", "Unified turning points"),
                                listOf("Total Levelling Length / Chainage Span", totalLengthCsv, if (totalLengthCsv.isNotEmpty()) unitSym else ""),
                                listOf("Arithmetic Check Status", if (r.arithmeticCheck.passed) "PASSED" else "FAILED", r.arithmeticCheck.primaryCheckFormula),
                                listOf("Closure Status", closureStatusDisplay, if (r.closure.isClosedRun) "Closed run evaluation" else "Open run"),
                                listOf("Record Timestamp", recordTimestamp, formatDateIso(comp.createdAtMillis))
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-lev-${idx + 1}-overview.csv"
                        )
                    )

                    observationTables.add(
                        ReportTable(
                            id = "obs-lev-fieldbook-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Levelling Field Book & Observations — $compLabel",
                            columns = listOf(
                                "Setup(s)",
                                "Point ID",
                                "Role",
                                "Description",
                                "BS ($unitSym)",
                                "IS ($unitSym)",
                                "FS ($unitSym)",
                                "HI ($unitSym)",
                                "Rise ($unitSym)",
                                "Fall ($unitSym)",
                                "Unadj. RL ($unitSym)",
                                "Chainage ($unitSym)",
                                "Sight Dist ($unitSym)",
                                "Remarks"
                            ),
                            rows = r.points.map { pt ->
                                val role = levellingPointRole(pt)
                                val remark = when {
                                    pt.isStartingBenchmark -> "Starting Benchmark"
                                    pt.isTurningPoint -> "TP (${pt.setupIds.firstOrNull().orEmpty()} -> ${pt.setupIds.lastOrNull().orEmpty()})"
                                    pt.isClosingPoint -> "Closing Point"
                                    else -> "Intermediate Sight"
                                }
                                listOf(
                                    pt.setupIds.joinToString(" → "),
                                    pt.pointId,
                                    role,
                                    pt.description?.trim()?.takeIf { it.isNotEmpty() } ?: "—",
                                    pt.backSightReading?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    pt.intermediateSightReading?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    pt.foreSightReading?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    pt.heightOfInstrument?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                                    pt.rise?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    pt.fall?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    SurveyMath.formatFixedClean(pt.reducedLevel, 4),
                                    pt.cumulativeDistance?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    pt.sightDistance?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    remark
                                )
                            },
                            csvRows = r.points.map { pt ->
                                val role = levellingPointRole(pt)
                                val remark = when {
                                    pt.isStartingBenchmark -> "Starting Benchmark"
                                    pt.isTurningPoint -> "TP (${pt.setupIds.firstOrNull().orEmpty()} -> ${pt.setupIds.lastOrNull().orEmpty()})"
                                    pt.isClosingPoint -> "Closing Point"
                                    else -> "Intermediate Sight"
                                }
                                listOf(
                                    pt.setupIds.joinToString(" -> "),
                                    pt.pointId,
                                    role,
                                    pt.description?.trim().orEmpty(),
                                    exactCsvNumber(pt.backSightReading),
                                    exactCsvNumber(pt.intermediateSightReading),
                                    exactCsvNumber(pt.foreSightReading),
                                    exactCsvNumber(pt.heightOfInstrument),
                                    exactCsvNumber(pt.rise),
                                    exactCsvNumber(pt.fall),
                                    exactCsvNumber(pt.reducedLevel),
                                    exactCsvNumber(pt.cumulativeDistance),
                                    exactCsvNumber(pt.sightDistance),
                                    remark
                                )
                            },
                            landscapeRecommended = true,
                            csvFilename = "$slug-lev-${idx + 1}-fieldbook.csv"
                        )
                    )

                    resultTables.add(
                        ReportTable(
                            id = "res-lev-rl-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Reduced Level Schedule — $compLabel",
                            columns = listOf(
                                "Point ID",
                                "Role",
                                "Chainage ($unitSym)",
                                "Unadjusted RL ($unitSym)",
                                "Correction ($unitSym)",
                                "Adjusted RL ($unitSym)"
                            ),
                            rows = r.points.map { pt ->
                                val adj = adjByPointIndex[pt.pointIndex]
                                listOf(
                                    pt.pointId,
                                    levellingPointRole(pt),
                                    pt.cumulativeDistance?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                    SurveyMath.formatFixedClean(pt.reducedLevel, 4),
                                    adj?.let { SurveyMath.formatSignedFixed(it.correction, 4) } ?: "—",
                                    adj?.let { SurveyMath.formatFixedClean(it.adjustedRl, 4) } ?: "—"
                                )
                            },
                            csvRows = r.points.map { pt ->
                                val adj = adjByPointIndex[pt.pointIndex]
                                listOf(
                                    pt.pointId,
                                    levellingPointRole(pt),
                                    exactCsvNumber(pt.cumulativeDistance),
                                    exactCsvNumber(pt.reducedLevel),
                                    adj?.let { exactCsvNumber(it.correction) } ?: "",
                                    adj?.let { exactCsvNumber(it.adjustedRl) } ?: ""
                                )
                            },
                            landscapeRecommended = false,
                            csvFilename = "$slug-lev-${idx + 1}-rl-schedule.csv"
                        )
                    )

                    val ac = r.arithmeticCheck
                    val cl = r.closure
                    val checksDisplayRows = mutableListOf(
                        listOf("Sum of Back Sights (ΣBS)", SurveyMath.formatFixedClean(ac.sumBackSights, 4), "Σ BS readings", unitSym),
                        listOf("Sum of Fore Sights (ΣFS)", SurveyMath.formatFixedClean(ac.sumForeSights, 4), "Σ FS readings", unitSym),
                        listOf("ΣBS − ΣFS", SurveyMath.formatSignedFixed(ac.bsMinusFs, 4), "ΣBS − ΣFS", unitSym)
                    )
                    val checksCsvRows = mutableListOf(
                        listOf("Sum of Back Sights (ΣBS)", exactCsvNumber(ac.sumBackSights), "Σ BS readings", unitSym),
                        listOf("Sum of Fore Sights (ΣFS)", exactCsvNumber(ac.sumForeSights), "Σ FS readings", unitSym),
                        listOf("ΣBS − ΣFS", exactCsvNumber(ac.bsMinusFs), "ΣBS − ΣFS", unitSym)
                    )
                    if (ac.sumRises != null && ac.sumFalls != null && ac.riseMinusFall != null) {
                        checksDisplayRows.addAll(
                            listOf(
                                listOf("Sum of Rises (ΣRise)", SurveyMath.formatFixedClean(ac.sumRises, 4), "Σ Rise", unitSym),
                                listOf("Sum of Falls (ΣFall)", SurveyMath.formatFixedClean(ac.sumFalls, 4), "Σ Fall", unitSym),
                                listOf("ΣRise − ΣFall", SurveyMath.formatSignedFixed(ac.riseMinusFall, 4), "ΣRise − ΣFall", unitSym)
                            )
                        )
                        checksCsvRows.addAll(
                            listOf(
                                listOf("Sum of Rises (ΣRise)", exactCsvNumber(ac.sumRises), "Σ Rise", unitSym),
                                listOf("Sum of Falls (ΣFall)", exactCsvNumber(ac.sumFalls), "Σ Fall", unitSym),
                                listOf("ΣRise − ΣFall", exactCsvNumber(ac.riseMinusFall), "ΣRise − ΣFall", unitSym)
                            )
                        )
                    }
                    checksDisplayRows.addAll(
                        listOf(
                            listOf("First RL", SurveyMath.formatFixedClean(ac.firstRl, 4), "Benchmark ${r.benchmarkId}", unitSym),
                            listOf("Last RL", SurveyMath.formatFixedClean(ac.lastRl, 4), "Closing station", unitSym),
                            listOf("Last RL − First RL", SurveyMath.formatSignedFixed(ac.rlDifference, 4), "Last RL − First RL", unitSym),
                            listOf(
                                "Arithmetic Residual",
                                SurveyMath.formatFixedClean(ac.residual, 6),
                                ac.primaryCheckFormula,
                                if (ac.passed) "PASS (tol ${SurveyMath.formatFixedClean(ac.tolerance, 6)})" else "FAIL (tol ${SurveyMath.formatFixedClean(ac.tolerance, 6)})"
                            ),
                            listOf("Arithmetic Check Status", if (ac.passed) "PASSED" else "FAILED", "Tolerance ${ac.tolerance}", "${r.setupCount} setup(s) verified"),
                            listOf("Computed Closing RL", SurveyMath.formatFixedClean(cl.computedClosingRl, 4), "Last unadjusted RL", unitSym),
                            listOf(
                                "Known Closing RL",
                                cl.knownClosingRl?.let { SurveyMath.formatFixedClean(it, 4) } ?: "Not supplied",
                                inp.closingBenchmarkId?.trim()?.takeIf { it.isNotEmpty() } ?: "Closing control",
                                if (cl.knownClosingRl != null) unitSym else "Open levelling run"
                            ),
                            listOf(
                                "Closing Error (Computed − Known)",
                                cl.closingError?.let { SurveyMath.formatSignedFixed(it, 4) } ?: "Not applicable",
                                "Computed Closing RL − Known Closing RL",
                                if (cl.closingError != null) unitSym else "Open run (no known closing RL)"
                            ),
                            listOf(
                                "Absolute Misclosure",
                                cl.absoluteMisclosure?.let { SurveyMath.formatFixedClean(it, 4) } ?: "Not applicable",
                                "|Computed − Known|",
                                if (cl.absoluteMisclosure != null) unitSym else "Open run"
                            ),
                            listOf(
                                "Allowable Misclosure Limit",
                                cl.allowableMisclosure?.let { SurveyMath.formatFixedClean(it, 4) } ?: "Not specified",
                                cl.formulaDescription ?: "No allowable tolerance formula supplied",
                                cl.parametersUsed ?: if (cl.isClosedRun) "Tolerance compliance not evaluated" else "Open run"
                            ),
                            listOf(
                                "Closure Evaluation Status",
                                closureStatusDisplay,
                                when (cl.isWithinTolerance) {
                                    null -> "No tolerance standard supplied"
                                    true -> "Within allowable limit"
                                    false -> "Exceeds allowable limit"
                                },
                                cl.closureStatus.name
                            )
                        )
                    )
                    checksCsvRows.addAll(
                        listOf(
                            listOf("First RL", exactCsvNumber(ac.firstRl), "Benchmark ${r.benchmarkId}", unitSym),
                            listOf("Last RL", exactCsvNumber(ac.lastRl), "Closing station", unitSym),
                            listOf("Last RL − First RL", exactCsvNumber(ac.rlDifference), "Last RL − First RL", unitSym),
                            listOf("Arithmetic Residual", exactCsvNumber(ac.residual), ac.primaryCheckFormula, if (ac.passed) "PASS" else "FAIL"),
                            listOf("Arithmetic Check Status", if (ac.passed) "PASSED" else "FAILED", exactCsvNumber(ac.tolerance), "${r.setupCount} setup(s)"),
                            listOf("Computed Closing RL", exactCsvNumber(cl.computedClosingRl), "Last unadjusted RL", unitSym),
                            listOf("Known Closing RL", exactCsvNumber(cl.knownClosingRl), inp.closingBenchmarkId?.trim().orEmpty(), if (cl.knownClosingRl != null) unitSym else ""),
                            listOf("Closing Error (Computed − Known)", exactCsvNumber(cl.closingError), "Computed Closing RL - Known Closing RL", if (cl.closingError != null) unitSym else ""),
                            listOf("Absolute Misclosure", exactCsvNumber(cl.absoluteMisclosure), "|Computed - Known|", if (cl.absoluteMisclosure != null) unitSym else ""),
                            listOf("Allowable Misclosure Limit", exactCsvNumber(cl.allowableMisclosure), cl.formulaDescription.orEmpty(), cl.parametersUsed.orEmpty()),
                            listOf("Closure Evaluation Status", closureStatusDisplay, cl.isWithinTolerance?.toString().orEmpty(), cl.closureStatus.name)
                        )
                    )

                    resultTables.add(
                        ReportTable(
                            id = "res-lev-checks-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Arithmetic Checks & Closure Evaluation — $compLabel",
                            columns = listOf("Check / Parameter", "Value", "Reference / Formula", "Units / Status"),
                            rows = checksDisplayRows,
                            landscapeRecommended = false,
                            csvFilename = "$slug-lev-${idx + 1}-checks-closure.csv",
                            csvRows = checksCsvRows
                        )
                    )

                    adjustmentMetrics.addAll(
                        listOf(
                            ReportMetricItem("${prefix}Levelling Method", methodLabel),
                            ReportMetricItem("${prefix}Arithmetic Check", "${if (ac.passed) "PASSED" else "FAILED"} (res. ${SurveyMath.formatFixedClean(ac.residual, 6)} $unitSym)"),
                            ReportMetricItem("${prefix}Closure Status", closureStatusDisplay),
                            ReportMetricItem(
                                "${prefix}Closing Error / Misclosure",
                                if (cl.closingError != null && cl.absoluteMisclosure != null) {
                                    "${SurveyMath.formatSignedFixed(cl.closingError, 4)} $unitSym (|e| = ${SurveyMath.formatFixedClean(cl.absoluteMisclosure, 4)} $unitSym)"
                                } else {
                                    "Open Run (No Known Closing RL)"
                                }
                            )
                        )
                    )

                    val adj = r.adjustment
                    if (adj != null) {
                        val adjMethodLabel = adj.method.label
                        adjustmentMetrics.addAll(
                            listOf(
                                ReportMetricItem("${prefix}Adjustment Method", adjMethodLabel),
                                ReportMetricItem("${prefix}Total Correction", "${SurveyMath.formatSignedFixed(adj.totalCorrection, 4)} $unitSym"),
                                ReportMetricItem(
                                    "${prefix}Adjustment Basis",
                                    if (adj.totalDistanceUsed != null) {
                                        "Total Distance ${SurveyMath.formatFixedClean(adj.totalDistanceUsed, 3)} $unitSym"
                                    } else {
                                        "${adj.setupCountUsed} instrument setup(s)"
                                    }
                                ),
                                ReportMetricItem(
                                    "${prefix}Adjusted Closing RL",
                                    "${SurveyMath.formatFixedClean(adj.adjustedClosingRl, 4)} $unitSym (res. ${SurveyMath.formatFixedClean(adj.residualAfterAdjustment, 6)}, ${if (adj.adjustmentVerified) "VERIFIED" else "CHECK"})"
                                )
                            )
                        )

                        adjustmentTables.add(
                            ReportTable(
                                id = "adj-lev-$idx",
                                sectionCode = "F",
                                caption = "${prefix}Levelling Adjustment Schedule ($adjMethodLabel) — $compLabel",
                                columns = listOf(
                                    "Point ID",
                                    "Role",
                                    "Chainage ($unitSym)",
                                    "Weight Factor",
                                    "Unadjusted RL ($unitSym)",
                                    "Correction ($unitSym)",
                                    "Adjusted RL ($unitSym)"
                                ),
                                rows = adj.points.map { ap ->
                                    val srcPt = r.points.getOrNull(ap.pointIndex)
                                    val role = srcPt?.let { levellingPointRole(it) } ?: if (ap.isTurningPoint) "TP" else "Pt"
                                    listOf(
                                        ap.pointId,
                                        role,
                                        ap.cumulativeDistance?.let { SurveyMath.formatFixedClean(it, 3) } ?: "—",
                                        SurveyMath.formatFixedClean(ap.stationWeightFactor, 6),
                                        SurveyMath.formatFixedClean(ap.unadjustedRl, 4),
                                        SurveyMath.formatSignedFixed(ap.correction, 4),
                                        SurveyMath.formatFixedClean(ap.adjustedRl, 4)
                                    )
                                },
                                csvRows = adj.points.map { ap ->
                                    val srcPt = r.points.getOrNull(ap.pointIndex)
                                    val role = srcPt?.let { levellingPointRole(it) } ?: if (ap.isTurningPoint) "TP" else "Pt"
                                    listOf(
                                        ap.pointId,
                                        role,
                                        exactCsvNumber(ap.cumulativeDistance),
                                        exactCsvNumber(ap.stationWeightFactor),
                                        exactCsvNumber(ap.unadjustedRl),
                                        exactCsvNumber(ap.correction),
                                        exactCsvNumber(ap.adjustedRl)
                                    )
                                },
                                landscapeRecommended = true,
                                csvFilename = "$slug-lev-${idx + 1}-adjustment.csv"
                            )
                        )
                    } else {
                        adjustmentMetrics.add(
                            ReportMetricItem("${prefix}Adjustment Status", "Adjustment was not applied")
                        )
                    }

                    diagrams.add(
                        ReportDiagramData(
                            title = "${prefix}Longitudinal Levelling Profile — $compLabel",
                            subtitle = "$methodLabel · $plottedPtsCount of ${r.points.size} stations with valid chainages ($unitSym)${if (adj != null) " · Unadjusted vs. Adjusted RL" else " · Unadjusted RL"}",
                            unadjustedPoints = emptyList(),
                            adjustedPoints = emptyList(),
                            hasAdjustmentOverlay = adj != null,
                            totalSpanMetres = r.totalComputedDistance ?: r.totalLevellingLength ?: 0.0,
                            disclaimer = if (plottedPtsCount >= 2) {
                                "Longitudinal elevation profile plotted strictly from actual point chainages and computed Reduced Levels — missing chainages are never fabricated."
                            } else {
                                "Longitudinal levelling profile unavailable: fewer than 2 ground points have valid cumulative chainages. Missing chainages are never fabricated."
                            },
                            levellingResult = r
                        )
                    )

                    val closureFactText = if (!cl.isClosedRun) {
                        "Open run (no known closing RL supplied); unadjusted closing RL = ${SurveyMath.formatFixedClean(cl.computedClosingRl, 4)} $unitSym"
                    } else {
                        "Known closing RL = ${SurveyMath.formatFixedClean(cl.knownClosingRl!!, 4)} $unitSym, computed = ${SurveyMath.formatFixedClean(cl.computedClosingRl, 4)} $unitSym, closing error = ${SurveyMath.formatSignedFixed(cl.closingError!!, 4)} $unitSym, status = $closureStatusDisplay"
                    }
                    val adjFactText = if (adj != null) {
                        "Adjusted via ${adj.method.label} (total correction ${SurveyMath.formatSignedFixed(adj.totalCorrection, 4)} $unitSym, adjusted closing RL = ${SurveyMath.formatFixedClean(adj.adjustedClosingRl, 4)} $unitSym, residual = ${SurveyMath.formatFixedClean(adj.residualAfterAdjustment, 6)} $unitSym, ${if (adj.adjustmentVerified) "verified" else "unverified"})"
                    } else {
                        "Adjustment was not applied"
                    }
                    summaryPoints.add(
                        "Levelling \"$compLabel\" ($methodLabel, ${r.setupCount} setups, ${r.groundPointCount} unified points): Starting BM ${r.benchmarkId} RL = ${SurveyMath.formatFixedClean(r.startingRl, 4)} $unitSym, arithmetic check ${if (ac.passed) "PASSED" else "FAILED"} (residual ${SurveyMath.formatFixedClean(ac.residual, 6)} $unitSym). $closureFactText. $adjFactText."
                    )
                }

                is ReportSourceComputation.SettingOut -> {
                    val r = comp.result
                    val compLabel = comp.title.trim().ifEmpty { "${r.station.pointId} → ${r.target.pointId}" }
                    val polarMeta = extractSettingOutInputPolarMeta(comp)
                    val elevVal = comp.stationElevation?.takeIf { it.isFinite() }
                    val recordTs = formatDateTimeDisplay(comp.updatedAtMillis)

                    r.warnings.forEach { w ->
                        warnings.add("$compLabel [${w.code.name}]: ${w.message}")
                    }

                    val inputDisplayRows = mutableListOf(
                        listOf("Computation Name", compLabel, if (comp.title.trim().isNotEmpty()) "Saved computation name" else "Default identifier"),
                        listOf("Computation Mode", settingOutModeLabel(comp.uiMode), if (r.mode == SettingOutMode.COORDINATE_INVERSE) "Coordinate inverse join" else "Polar forward projection"),
                        listOf("Occupied Station ID", r.station.pointId, r.station.description?.trim()?.takeIf { it.isNotEmpty() } ?: "Occupied station"),
                        listOf("Station Easting (E)", SurveyMath.formatFixedClean(r.station.easting, 4), "m · Entered Easting"),
                        listOf("Station Northing (N)", SurveyMath.formatFixedClean(r.station.northing, 4), "m · Entered Northing"),
                        listOf(
                            "Station Elevation (Optional)",
                            if (elevVal != null) SurveyMath.formatFixedClean(elevVal, 4) else "Not supplied",
                            if (elevVal != null) "m · Reference only (2D planar math)" else "Optional field omitted"
                        ),
                        listOf("Target Point ID", r.target.pointId, r.target.description?.trim()?.takeIf { it.isNotEmpty() } ?: "Design / stakeout point")
                    )
                    val inputCsvRows = mutableListOf(
                        listOf("Computation Name", compLabel, if (comp.title.trim().isNotEmpty()) "Saved computation name" else "Default identifier"),
                        listOf("Computation Mode", settingOutModeLabel(comp.uiMode), comp.uiMode.name),
                        listOf("Occupied Station ID", r.station.pointId, r.station.description?.trim().orEmpty()),
                        listOf("Station Easting (E)", exactCsvNumber(r.station.easting), "m"),
                        listOf("Station Northing (N)", exactCsvNumber(r.station.northing), "m"),
                        listOf("Station Elevation (Optional)", exactCsvNumber(elevVal), if (elevVal != null) "m" else ""),
                        listOf("Target Point ID", r.target.pointId, r.target.description?.trim().orEmpty())
                    )

                    val polar = comp.polarInput
                    if (polar != null && comp.uiMode == SettingOutSavedMode.POLAR) {
                        inputDisplayRows.addAll(
                            listOf(
                                listOf("Entered Stakeout Bearing", polarMeta.inputBearingDisplay ?: "Not supplied", polarMeta.inputAngleFormatLabel ?: "WCB clockwise from North"),
                                listOf("Entered Horizontal Distance", SurveyMath.formatFixedClean(polar.horizontalDistance, 4), "m · Horizontal stakeout distance")
                            )
                        )
                        inputCsvRows.addAll(
                            listOf(
                                listOf("Entered Stakeout Bearing", exactCsvNumber(polarMeta.inputBearingDecimal), polarMeta.inputBearingDisplay.orEmpty()),
                                listOf("Entered Horizontal Distance", exactCsvNumber(polar.horizontalDistance), "m")
                            )
                        )
                    } else {
                        inputDisplayRows.addAll(
                            listOf(
                                listOf("Entered Target Easting (E)", SurveyMath.formatFixedClean(r.target.easting, 4), "m · Entered design coordinate"),
                                listOf("Entered Target Northing (N)", SurveyMath.formatFixedClean(r.target.northing, 4), "m · Entered design coordinate")
                            )
                        )
                        inputCsvRows.addAll(
                            listOf(
                                listOf("Entered Target Easting (E)", exactCsvNumber(r.target.easting), "m"),
                                listOf("Entered Target Northing (N)", exactCsvNumber(r.target.northing), "m")
                            )
                        )
                    }

                    inputDisplayRows.add(
                        listOf("Orientation Method", settingOutOrientationLabel(r.orientationMode), if (r.isOrientationSupplied) "Instrument backsight / azimuth reference" else "Unoriented stakeout")
                    )
                    inputCsvRows.add(
                        listOf("Orientation Method", settingOutOrientationLabel(r.orientationMode), r.orientationMode.name)
                    )

                    if (r.backsightPoint != null) {
                        inputDisplayRows.addAll(
                            listOf(
                                listOf("Backsight Point ID", r.backsightPoint.pointId, r.backsightPoint.description?.trim()?.takeIf { it.isNotEmpty() } ?: "Backsight control monument"),
                                listOf("Backsight Easting (E)", SurveyMath.formatFixedClean(r.backsightPoint.easting, 4), "m · Control coordinate"),
                                listOf("Backsight Northing (N)", SurveyMath.formatFixedClean(r.backsightPoint.northing, 4), "m · Control coordinate")
                            )
                        )
                        inputCsvRows.addAll(
                            listOf(
                                listOf("Backsight Point ID", r.backsightPoint.pointId, r.backsightPoint.description?.trim().orEmpty()),
                                listOf("Backsight Easting (E)", exactCsvNumber(r.backsightPoint.easting), "m"),
                                listOf("Backsight Northing (N)", exactCsvNumber(r.backsightPoint.northing), "m")
                            )
                        )
                    } else if (r.orientationBearingDegrees != null && r.orientationBearingDms != null) {
                        inputDisplayRows.add(
                            listOf("Entered Reference Bearing", "${SurveyMath.formatFixedClean(r.orientationBearingDegrees, 6)}° (${r.orientationBearingDms.formatted(2)})", "Known WCB orientation")
                        )
                        inputCsvRows.add(
                            listOf("Entered Reference Bearing", exactCsvNumber(r.orientationBearingDegrees), r.orientationBearingDms.formatted(2))
                        )
                    }

                    inputDisplayRows.addAll(
                        listOf(
                            listOf("Field Notes", comp.notes?.trim()?.takeIf { it.isNotEmpty() } ?: "Not specified", "User-recorded remarks"),
                            listOf(
                                "Record Timestamp",
                                recordTs,
                                if (comp.updatedAtMillis != comp.createdAtMillis) "Created ${formatDateTimeDisplay(comp.createdAtMillis)}" else "Saved computation"
                            )
                        )
                    )
                    inputCsvRows.addAll(
                        listOf(
                            listOf("Field Notes", comp.notes?.trim().orEmpty(), ""),
                            listOf("Record Timestamp", recordTs, formatDateTimeDisplay(comp.createdAtMillis))
                        )
                    )

                    observationTables.add(
                        ReportTable(
                            id = "obs-so-inputs-$idx",
                            sectionCode = "D",
                            caption = "${prefix}Setting-Out Raw Inputs & Station Setup — $compLabel",
                            columns = listOf("Input Parameter", "Entered Value", "Details / Units"),
                            rows = inputDisplayRows,
                            landscapeRecommended = false,
                            csvFilename = "$slug-setting-out-${idx + 1}-inputs.csv",
                            csvRows = inputCsvRows
                        )
                    )

                    val targetWcbDecDisplay = if (r.isTargetBearingDefined && r.targetBearingDegrees != null) {
                        "${SurveyMath.formatFixedClean(r.targetBearingDegrees, 6)}°"
                    } else {
                        "Undefined (Coincident Point)"
                    }
                    val targetWcbDmsDisplay = if (r.isTargetBearingDefined && r.targetBearingDms != null) {
                        r.targetBearingDms.formatted(2)
                    } else {
                        "Undefined (Coincident Point)"
                    }
                    val targetQbDisplay = r.targetQb?.formattedDms() ?: "Undefined (Coincident Point)"
                    val orientBrgDisplay = if (r.isOrientationSupplied && r.orientationBearingDegrees != null && r.orientationBearingDms != null) {
                        "${SurveyMath.formatFixedClean(r.orientationBearingDegrees, 6)}° (${r.orientationBearingDms.formatted(2)})"
                    } else {
                        "Not supplied"
                    }
                    val cwTurnDisplay = when {
                        r.turn != null -> "${SurveyMath.formatFixedClean(r.turn.clockwiseTurnDegrees, 6)}° (${r.turn.clockwiseTurnDms.formatted(2)})"
                        r.isOrientationSupplied && r.isCoincidentZeroDistance -> "Undefined (Coincident Point)"
                        else -> "Not supplied"
                    }
                    val ccwTurnDisplay = when {
                        r.turn != null -> "${SurveyMath.formatFixedClean(r.turn.counterclockwiseTurnDegrees, 6)}° (${r.turn.counterclockwiseTurnDms.formatted(2)})"
                        r.isOrientationSupplied && r.isCoincidentZeroDistance -> "Undefined (Coincident Point)"
                        else -> "Not supplied"
                    }
                    val shortestTurnDisplay = when {
                        r.turn != null -> "${settingOutTurnDirectionLabel(r.turn.shortestTurnDirection)} · ${SurveyMath.formatFixedClean(r.turn.shortestTurnDegrees, 6)}° (${r.turn.shortestTurnDms.formatted(2)})"
                        r.isOrientationSupplied && r.isCoincidentZeroDistance -> "Undefined (Coincident Point)"
                        else -> "Not supplied"
                    }

                    val resultDisplayRows = mutableListOf(
                        listOf("ΔE (Target − Station)", "${SurveyMath.formatSignedFixed(r.deltaE, 4)} m", "D × sin(WCB) or E_t − E_s"),
                        listOf("ΔN (Target − Station)", "${SurveyMath.formatSignedFixed(r.deltaN, 4)} m", "D × cos(WCB) or N_t − N_s"),
                        listOf("Horizontal Distance (D)", "${SurveyMath.formatFixedClean(r.horizontalDistance, 4)} m", "√(ΔE² + ΔN²)"),
                        listOf("Target WCB (Decimal)", targetWcbDecDisplay, if (r.isTargetBearingDefined) "degrees clockwise from North" else "D = 0 m"),
                        listOf("Target WCB (DMS)", targetWcbDmsDisplay, if (r.isTargetBearingDefined) "D° M′ S″" else "D = 0 m"),
                        listOf("Quadrantal Bearing (QB)", targetQbDisplay, r.direction.quadrantLabel),
                        listOf("Direction / Quadrant", r.direction.quadrantLabel, r.direction.cardinalAxis?.let { "Cardinal axis $it" } ?: "Quadrant classification"),
                        listOf(
                            if (r.mode == SettingOutMode.POLAR_FORWARD) "Calculated Target Easting (E)" else "Target Easting (E)",
                            "${SurveyMath.formatFixedClean(r.target.easting, 4)} m",
                            if (r.mode == SettingOutMode.POLAR_FORWARD) "E_station + ΔE" else "Validated target coordinate"
                        ),
                        listOf(
                            if (r.mode == SettingOutMode.POLAR_FORWARD) "Calculated Target Northing (N)" else "Target Northing (N)",
                            "${SurveyMath.formatFixedClean(r.target.northing, 4)} m",
                            if (r.mode == SettingOutMode.POLAR_FORWARD) "N_station + ΔN" else "Validated target coordinate"
                        ),
                        listOf("Target Elevation", "Not supported (2D Horizontal Module)", "Horizontal setting-out scope"),
                        listOf(
                            "Reference Orientation WCB",
                            orientBrgDisplay,
                            when {
                                !r.isOrientationSupplied -> "0° reference never assumed"
                                r.backsightPoint != null -> "Station → ${r.backsightPoint.pointId}"
                                else -> "Known reference azimuth"
                            }
                        )
                    )
                    if (r.backsightDistance != null) {
                        resultDisplayRows.add(
                            listOf(
                                "Backsight Horizontal Distance",
                                "${SurveyMath.formatFixedClean(r.backsightDistance, 4)} m",
                                r.backsightPoint?.let { "${r.station.pointId} → ${it.pointId}" } ?: "Station → Backsight"
                            )
                        )
                    }
                    resultDisplayRows.addAll(
                        listOf(
                            listOf("Clockwise Turn (CW)", cwTurnDisplay, "(Target WCB − Orientation WCB) mod 360°"),
                            listOf("Counterclockwise Turn (CCW)", ccwTurnDisplay, "(Orientation WCB − Target WCB) mod 360°"),
                            listOf("Shortest Horizontal Turn", shortestTurnDisplay, "Recommended direction (R/CW or L/CCW)"),
                            listOf(
                                "Along-Orientation Projection",
                                r.turn?.alongOrientationMetres?.let { "${SurveyMath.formatSignedFixed(it, 4)} m" } ?: "Not applicable",
                                "D × cos(CW turn)"
                            ),
                            listOf(
                                "Perpendicular Offset",
                                r.turn?.perpendicularOffsetMetres?.let { "${SurveyMath.formatSignedFixed(it, 4)} m" } ?: "Not applicable",
                                "D × sin(CW turn) (+ Right / − Left)"
                            ),
                            listOf(
                                "Validation & Diagnostics",
                                if (r.warnings.isEmpty()) "VALID — No Warnings" else "VALID — ${r.warnings.size} Notice(s)",
                                if (r.warnings.isEmpty()) "All coordinate, distance & orientation checks passed" else r.warnings.joinToString(", ") { it.code.name }
                            )
                        )
                    )

                    val resultCsvRows = mutableListOf(
                        listOf("Delta E (m)", exactCsvNumber(r.deltaE), "m"),
                        listOf("Delta N (m)", exactCsvNumber(r.deltaN), "m"),
                        listOf("Horizontal Distance (m)", exactCsvNumber(r.horizontalDistance), "m"),
                        listOf("Target WCB (Dec deg)", exactCsvNumber(r.targetBearingDegrees), if (r.isTargetBearingDefined) "degrees" else "Undefined"),
                        listOf("Target WCB (DMS)", r.targetBearingDms?.formatted(2).orEmpty(), if (r.isTargetBearingDefined) "DMS" else "Undefined"),
                        listOf("Quadrantal Bearing (QB)", r.targetQb?.formattedDms().orEmpty(), r.direction.quadrantLabel),
                        listOf("Target Easting (m)", exactCsvNumber(r.target.easting), "m"),
                        listOf("Target Northing (m)", exactCsvNumber(r.target.northing), "m"),
                        listOf("Target Elevation (m)", "", "Not supported (2D horizontal module)"),
                        listOf("Reference Orientation WCB (Dec deg)", exactCsvNumber(r.orientationBearingDegrees), r.orientationBearingDms?.formatted(2).orEmpty())
                    )
                    if (r.backsightDistance != null) {
                        resultCsvRows.add(listOf("Backsight Horizontal Distance (m)", exactCsvNumber(r.backsightDistance), "m"))
                    }
                    resultCsvRows.addAll(
                        listOf(
                            listOf("Clockwise Turn (Dec deg)", exactCsvNumber(r.turn?.clockwiseTurnDegrees), r.turn?.clockwiseTurnDms?.formatted(2).orEmpty()),
                            listOf("Counterclockwise Turn (Dec deg)", exactCsvNumber(r.turn?.counterclockwiseTurnDegrees), r.turn?.counterclockwiseTurnDms?.formatted(2).orEmpty()),
                            listOf("Shortest Turn (Dec deg)", exactCsvNumber(r.turn?.shortestTurnDegrees), r.turn?.shortestTurnDirection?.name.orEmpty()),
                            listOf("Along-Orientation Projection (m)", exactCsvNumber(r.turn?.alongOrientationMetres), if (r.turn?.alongOrientationMetres != null) "m" else ""),
                            listOf("Perpendicular Offset (m)", exactCsvNumber(r.turn?.perpendicularOffsetMetres), if (r.turn?.perpendicularOffsetMetres != null) "m" else "")
                        )
                    )

                    resultTables.add(
                        ReportTable(
                            id = "res-so-results-$idx",
                            sectionCode = "E",
                            caption = "${prefix}Computed Setting-Out Geometry & Turn Results — $compLabel",
                            columns = listOf("Computed Parameter", "Value", "Formula / Diagnostics"),
                            rows = resultDisplayRows,
                            landscapeRecommended = false,
                            csvFilename = "$slug-setting-out-${idx + 1}-results.csv",
                            csvRows = resultCsvRows
                        )
                    )

                    adjustmentMetrics.addAll(
                        listOf(
                            ReportMetricItem("${prefix}Stakeout Route", "${r.station.pointId} → ${r.target.pointId}"),
                            ReportMetricItem("${prefix}Horizontal Distance", "${SurveyMath.formatFixedClean(r.horizontalDistance, 4)} m"),
                            ReportMetricItem(
                                "${prefix}Target Bearing (WCB)",
                                if (r.isTargetBearingDefined && r.targetBearingDms != null) r.targetBearingDms.formatted(2) else "Undefined (Coincident)"
                            ),
                            ReportMetricItem(
                                "${prefix}Instrument Turn",
                                when {
                                    r.turn != null -> "${settingOutTurnDirectionLabel(r.turn.shortestTurnDirection)} · ${r.turn.shortestTurnDms.formatted(2)}"
                                    r.isOrientationSupplied -> "Undefined (Zero Dist.)"
                                    else -> "No Orientation Supplied"
                                }
                            )
                        )
                    )

                    val refOrientDesc = if (r.isOrientationSupplied && r.orientationBearingDms != null && r.orientationBearingDegrees != null) {
                        if (r.backsightPoint != null) {
                            "Sight backsight ${r.backsightPoint.pointId} at WCB ${r.orientationBearingDms.formatted(2)} (${SurveyMath.formatFixedClean(r.orientationBearingDegrees, 6)}°)"
                        } else {
                            "Reference azimuth set to WCB ${r.orientationBearingDms.formatted(2)} (${SurveyMath.formatFixedClean(r.orientationBearingDegrees, 6)}°)"
                        }
                    } else {
                        "No reference orientation entered"
                    }

                    adjustmentTables.add(
                        ReportTable(
                            id = "guid-so-$idx",
                            sectionCode = "F",
                            caption = "${prefix}Field Stakeout Guidance — $compLabel",
                            columns = listOf("Stakeout Step", "Field Action / Guidance", "Engineering Note"),
                            rows = listOf(
                                listOf(
                                    "1. Instrument Setup",
                                    "Occupy ${r.station.pointId} at (${SurveyMath.formatFixedClean(r.station.easting, 4)} E, ${SurveyMath.formatFixedClean(r.station.northing, 4)} N)",
                                    if (elevVal != null) "Reference elevation noted: ${SurveyMath.formatFixedClean(elevVal, 4)} m (2D planar math)" else "2D horizontal station setup"
                                ),
                                listOf(
                                    "2. Reference Orientation",
                                    refOrientDesc,
                                    when {
                                        !r.isOrientationSupplied -> "0° orientation is never assumed"
                                        r.backsightDistance != null -> "Backsight distance = ${SurveyMath.formatFixedClean(r.backsightDistance, 4)} m"
                                        else -> "Known reference bearing active"
                                    }
                                ),
                                listOf(
                                    "3. Horizontal Turn Action",
                                    r.guidance.turnInstruction ?: if (r.isOrientationSupplied) {
                                        "Target coincides with occupied station — bearing & turn undefined."
                                    } else {
                                        "Horizontal turn omitted because orientation reference was not supplied."
                                    },
                                    if (r.turn != null) {
                                        "CW ${SurveyMath.formatFixedClean(r.turn.clockwiseTurnDegrees, 4)}° · CCW ${SurveyMath.formatFixedClean(r.turn.counterclockwiseTurnDegrees, 4)}°"
                                    } else {
                                        "Requires orientation and D > 0"
                                    }
                                ),
                                listOf("4. Direction Summary", r.guidance.directionSummary, r.direction.quadrantLabel),
                                listOf("5. Horizontal Distance", r.guidance.distanceInstruction, "D = ${SurveyMath.formatFixedClean(r.horizontalDistance, 4)} m"),
                                listOf(
                                    "6. Grid Movement (N/S & E/W)",
                                    "${r.guidance.northSouthInstruction}; ${r.guidance.eastWestInstruction}",
                                    "ΔN = ${SurveyMath.formatSignedFixed(r.deltaN, 4)} m, ΔE = ${SurveyMath.formatSignedFixed(r.deltaE, 4)} m"
                                ),
                                listOf(
                                    "7. In/Out & Lateral Offsets",
                                    r.guidance.inOutInstruction ?: "Not applicable unless orientation reference and non-zero distance are active.",
                                    if (r.turn?.alongOrientationMetres != null) {
                                        "Along ${SurveyMath.formatSignedFixed(r.turn.alongOrientationMetres, 4)} m · Offset ${SurveyMath.formatSignedFixed(r.turn.perpendicularOffsetMetres ?: 0.0, 4)} m"
                                    } else {
                                        "Orientation frame projection"
                                    }
                                ),
                                listOf("8. Mandatory Field Verification", r.guidance.disclaimer, "Verify backsight closure and site tolerance before pegging")
                            ),
                            landscapeRecommended = false,
                            csvFilename = "$slug-setting-out-${idx + 1}-guidance.csv"
                        )
                    )

                    val soDiagPayload = SettingOutReportDiagramData(
                        uiMode = comp.uiMode,
                        stationElevation = elevVal,
                        result = r,
                        computationId = comp.id,
                        computationTitle = compLabel,
                        projectId = comp.projectId,
                        notes = comp.notes,
                        inputBearingDecimal = polarMeta.inputBearingDecimal,
                        inputBearingDisplay = polarMeta.inputBearingDisplay,
                        inputDistance = polarMeta.inputDistance,
                        createdAtMillis = comp.createdAtMillis,
                        updatedAtMillis = comp.updatedAtMillis
                    )
                    val subtitleBearing = if (r.isTargetBearingDefined && r.targetBearingDms != null) {
                        "WCB ${r.targetBearingDms.formatted(2)}"
                    } else {
                        "Bearing Undefined (Coincident)"
                    }
                    val subtitleTurn = r.turn?.let { turn ->
                        " · Turn ${settingOutTurnDirectionLabel(turn.shortestTurnDirection)} ${SurveyMath.formatFixedClean(turn.shortestTurnDegrees, 2)}°"
                    }.orEmpty()

                    diagrams.add(
                        ReportDiagramData(
                            title = "${prefix}Setting-Out Schematic — $compLabel",
                            subtitle = "${r.station.pointId} → ${r.target.pointId} · D = ${SurveyMath.formatFixedClean(r.horizontalDistance, 4)} m · $subtitleBearing$subtitleTurn",
                            unadjustedPoints = listOf(
                                ReportDiagramPoint(r.station.pointId, r.station.easting, r.station.northing, isStart = true),
                                ReportDiagramPoint(r.target.pointId, r.target.easting, r.target.northing, isEnd = true)
                            ),
                            adjustedPoints = emptyList(),
                            hasAdjustmentOverlay = false,
                            totalSpanMetres = r.horizontalDistance,
                            disclaimer = "Schematic diagram — not to scale (North-up Easting / Northing); mathematical setting-out guidance only.",
                            settingOutDiagram = soDiagPayload
                        )
                    )

                    val bearingFactText = if (r.isTargetBearingDefined && r.targetBearingDegrees != null && r.targetBearingDms != null) {
                        "WCB = ${SurveyMath.formatFixedClean(r.targetBearingDegrees, 6)}° (${r.targetBearingDms.formatted(2)})"
                    } else {
                        "Target WCB = Undefined (Coincident Point)"
                    }
                    val turnFactText = when {
                        r.turn != null && r.orientationBearingDegrees != null ->
                            "Orientation WCB = ${SurveyMath.formatFixedClean(r.orientationBearingDegrees, 4)}°, shortest turn = ${settingOutTurnDirectionLabel(r.turn.shortestTurnDirection)} ${SurveyMath.formatFixedClean(r.turn.shortestTurnDegrees, 4)}° (${r.turn.shortestTurnDms.formatted(2)})"
                        r.isOrientationSupplied -> "Orientation supplied but turn undefined at zero distance"
                        else -> "Orientation not supplied (0° never assumed)"
                    }
                    summaryPoints.add(
                        "Setting-Out \"$compLabel\" (${settingOutModeLabel(comp.uiMode)}): ${r.station.pointId} (${SurveyMath.formatFixedClean(r.station.easting, 4)} E, ${SurveyMath.formatFixedClean(r.station.northing, 4)} N) → ${r.target.pointId} (${SurveyMath.formatFixedClean(r.target.easting, 4)} E, ${SurveyMath.formatFixedClean(r.target.northing, 4)} N) gives ΔE = ${SurveyMath.formatSignedFixed(r.deltaE, 4)} m, ΔN = ${SurveyMath.formatSignedFixed(r.deltaN, 4)} m, Horizontal Distance = ${SurveyMath.formatFixedClean(r.horizontalDistance, 4)} m, $bearingFactText. $turnFactText. Warnings: ${r.warnings.size}."
                    )
                }
            }
        }

        return GeneratedSurveyReport(
            reportTitle = reportTitle,
            reportType = reportType,
            projectId = primaryProjectId,
            generationDateDisplay = formatDateTimeDisplay(generationMillis),
            metadata = normalizedMeta,
            metadataRows = metadataRows,
            methodologyItems = methodologyItems,
            observationTables = observationTables,
            resultTables = resultTables,
            adjustmentSummaryMetrics = adjustmentMetrics,
            adjustmentTables = adjustmentTables,
            diagrams = diagrams,
            factualSummaryPoints = summaryPoints,
            warnings = warnings,
            sourceTraceability = normalizedComputations.map {
                ReportSourceTrace(
                    computationId = it.id,
                    computationType = it.type,
                    title = it.title,
                    createdAtMillis = it.createdAtMillis
                )
            }
        )
    }

    private fun buildAdjustedScheduleTable(
        id: String,
        caption: String,
        rows: List<AdjustedCoordinateRow>,
        csvFilename: String
    ): ReportTable {
        return ReportTable(
            id = id,
            sectionCode = "F",
            caption = caption,
            columns = listOf(
                "Station",
                "Dist (m)",
                "Unadj. Lat (m)",
                "Unadj. Dep (m)",
                "Lat Corr (m)",
                "Dep Corr (m)",
                "Adj. Lat (m)",
                "Adj. Dep (m)",
                "Adj. Easting (m)",
                "Adj. Northing (m)"
            ),
            rows = rows.map { row ->
                listOf(
                    row.station,
                    row.distanceMetres?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                    row.originalLatitude?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                    row.originalDeparture?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                    row.latitudeCorrection?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                    row.departureCorrection?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                    row.adjustedLatitude?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                    row.adjustedDeparture?.let { SurveyMath.formatFixedClean(it, 4) } ?: "—",
                    SurveyMath.formatFixedClean(row.adjustedEasting, 4),
                    SurveyMath.formatFixedClean(row.adjustedNorthing, 4)
                )
            },
            landscapeRecommended = true,
            csvFilename = csvFilename
        )
    }

    private fun escapeCsvCell(value: String): String {
        return if (value.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) {
            "\"${value.replace("\"", "\"\"")}\""
        } else {
            value
        }
    }

    fun exportTableToCsv(table: ReportTable): String {
        val header = table.columns.joinToString(",") { escapeCsvCell(it) }
        val dataRows = table.csvRows ?: table.rows
        val body = dataRows.joinToString("\n") { row ->
            row.joinToString(",") { escapeCsvCell(it) }
        }
        return "$header\n$body"
    }

    fun exportLevellingFieldBookCsv(report: GeneratedSurveyReport): String {
        val tbl = report.observationTables.firstOrNull { it.id.startsWith("obs-lev-fieldbook-") }
            ?: throw SurveyValidationException("Levelling field book table not found in this report.")
        return exportTableToCsv(tbl)
    }

    fun exportLevellingRlScheduleCsv(report: GeneratedSurveyReport): String {
        val tbl = report.resultTables.firstOrNull { it.id.startsWith("res-lev-rl-") }
            ?: throw SurveyValidationException("Levelling reduced level schedule table not found in this report.")
        return exportTableToCsv(tbl)
    }

    fun exportLevellingChecksCsv(report: GeneratedSurveyReport): String {
        val tbl = report.resultTables.firstOrNull { it.id.startsWith("res-lev-checks-") }
            ?: throw SurveyValidationException("Levelling arithmetic checks & closure table not found in this report.")
        return exportTableToCsv(tbl)
    }

    fun exportLevellingAdjustmentCsv(report: GeneratedSurveyReport): String? {
        val tbl = report.adjustmentTables.firstOrNull { it.id.startsWith("adj-lev-") }
        return tbl?.let { exportTableToCsv(it) }
    }

    val SETTING_OUT_CSV_HEADERS: List<String> = listOf(
        "Project ID",
        "Project Name",
        "Computation ID",
        "Computation Name",
        "Computation Mode",
        "Station ID",
        "Station Easting (m)",
        "Station Northing (m)",
        "Station Elevation (m)",
        "Target Point ID",
        "Target Description",
        "Target Easting (m)",
        "Target Northing (m)",
        "Target Elevation (m)",
        "Input Bearing (Dec deg)",
        "Input Bearing Display",
        "Input Distance (m)",
        "Delta E (m)",
        "Delta N (m)",
        "Horizontal Distance (m)",
        "Target WCB (Dec deg)",
        "Target WCB (DMS)",
        "Direction / Quadrant",
        "Clockwise Turn (Dec deg)",
        "Counterclockwise Turn (Dec deg)",
        "Shortest Turn (Dec deg)",
        "Shortest Turn Direction",
        "Orientation Type",
        "Backsight Point ID",
        "Backsight Easting (m)",
        "Backsight Northing (m)",
        "Reference Bearing (Dec deg)",
        "Direction Summary",
        "N/S Move Instruction",
        "E/W Move Instruction",
        "Turn Instruction",
        "Along Orientation (m)",
        "Perpendicular Offset (m)",
        "Notes",
        "Created At",
        "Updated At"
    )

    private fun buildSettingOutFlatCsvRow(
        projectId: String,
        projectName: String,
        computationId: String,
        computationName: String,
        uiMode: SettingOutSavedMode,
        stationElevation: Double?,
        result: SettingOutResult,
        inputBearingDecimal: Double?,
        inputBearingDisplay: String?,
        inputDistance: Double?,
        notes: String?,
        createdAt: String,
        updatedAt: String
    ): List<String> {
        return listOf(
            projectId,
            projectName,
            computationId,
            computationName,
            uiMode.name,
            result.station.pointId,
            exactCsvNumber(result.station.easting),
            exactCsvNumber(result.station.northing),
            exactCsvNumber(stationElevation),
            result.target.pointId,
            result.target.description.orEmpty(),
            exactCsvNumber(result.target.easting),
            exactCsvNumber(result.target.northing),
            "", // Target Elevation unsupported in horizontal Setting-Out (never fabricated)
            exactCsvNumber(inputBearingDecimal),
            inputBearingDisplay.orEmpty(),
            exactCsvNumber(inputDistance),
            exactCsvNumber(result.deltaE),
            exactCsvNumber(result.deltaN),
            exactCsvNumber(result.horizontalDistance),
            exactCsvNumber(result.targetBearingDegrees),
            result.targetBearingDms?.formatted(2).orEmpty(),
            result.direction.quadrantLabel,
            exactCsvNumber(result.turn?.clockwiseTurnDegrees),
            exactCsvNumber(result.turn?.counterclockwiseTurnDegrees),
            exactCsvNumber(result.turn?.shortestTurnDegrees),
            result.turn?.shortestTurnDirection?.name.orEmpty(),
            result.orientationMode.name,
            result.backsightPoint?.pointId.orEmpty(),
            exactCsvNumber(result.backsightPoint?.easting),
            exactCsvNumber(result.backsightPoint?.northing),
            exactCsvNumber(result.orientationBearingDegrees),
            result.guidance.directionSummary,
            result.guidance.northSouthInstruction,
            result.guidance.eastWestInstruction,
            result.guidance.turnInstruction.orEmpty(),
            exactCsvNumber(result.turn?.alongOrientationMetres),
            exactCsvNumber(result.turn?.perpendicularOffsetMetres),
            notes.orEmpty(),
            createdAt,
            updatedAt
        )
    }

    fun exportSettingOutCsv(
        computations: List<ReportSourceComputation>,
        projectNamesById: Map<String, String> = emptyMap()
    ): String {
        val soComps = computations.filterIsInstance<ReportSourceComputation.SettingOut>()
        if (soComps.isEmpty()) {
            throw SurveyValidationException("No Setting-Out computations provided for CSV export.")
        }
        val rows = soComps.map { rawComp ->
            val comp = resolveAuthoritativeSettingOut(rawComp)
            val polarMeta = extractSettingOutInputPolarMeta(comp)
            val compName = comp.title.trim().ifEmpty { "${comp.result.station.pointId} → ${comp.result.target.pointId}" }
            buildSettingOutFlatCsvRow(
                projectId = comp.projectId,
                projectName = projectNamesById[comp.projectId].orEmpty(),
                computationId = comp.id,
                computationName = compName,
                uiMode = comp.uiMode,
                stationElevation = comp.stationElevation,
                result = comp.result,
                inputBearingDecimal = polarMeta.inputBearingDecimal,
                inputBearingDisplay = polarMeta.inputBearingDisplay,
                inputDistance = polarMeta.inputDistance,
                notes = comp.notes,
                createdAt = formatDateTimeDisplay(comp.createdAtMillis),
                updatedAt = formatDateTimeDisplay(comp.updatedAtMillis)
            )
        }
        val header = SETTING_OUT_CSV_HEADERS.joinToString(",") { escapeCsvCell(it) }
        val body = rows.joinToString("\n") { r -> r.joinToString(",") { escapeCsvCell(it) } }
        return "$header\n$body"
    }

    fun exportSettingOutCsv(
        report: GeneratedSurveyReport,
        projectNamesById: Map<String, String> = emptyMap()
    ): String {
        val soDiagrams = report.diagrams.mapNotNull { it.settingOutDiagram }
        if (soDiagrams.isEmpty()) {
            throw SurveyValidationException("Setting-Out data not found in this report.")
        }
        val rows = soDiagrams.map { diag ->
            val pid = diag.projectId ?: report.projectId
            val createdMs = diag.createdAtMillis
            val updatedMs = diag.updatedAtMillis ?: createdMs
            buildSettingOutFlatCsvRow(
                projectId = pid,
                projectName = projectNamesById[pid] ?: report.metadata.projectTitle,
                computationId = diag.computationId.orEmpty(),
                computationName = diag.computationTitle ?: report.reportTitle,
                uiMode = diag.uiMode,
                stationElevation = diag.stationElevation,
                result = diag.result,
                inputBearingDecimal = diag.inputBearingDecimal,
                inputBearingDisplay = diag.inputBearingDisplay,
                inputDistance = diag.inputDistance,
                notes = diag.notes,
                createdAt = createdMs?.let { formatDateTimeDisplay(it) } ?: report.generationDateDisplay,
                updatedAt = updatedMs?.let { formatDateTimeDisplay(it) } ?: report.generationDateDisplay
            )
        }
        val header = SETTING_OUT_CSV_HEADERS.joinToString(",") { escapeCsvCell(it) }
        val body = rows.joinToString("\n") { r -> r.joinToString(",") { escapeCsvCell(it) } }
        return "$header\n$body"
    }

    fun exportCompleteReportToCsv(report: GeneratedSurveyReport): String {
        val sb = StringBuilder()
        sb.appendLine("# COORDOVA — Precision in Every Coordinate.")
        sb.appendLine("# Report Title,${escapeCsvCell(report.reportTitle)}")
        sb.appendLine("# Report Type,${escapeCsvCell(report.reportType.title)}")
        sb.appendLine("# Generated,${escapeCsvCell(report.generationDateDisplay)}")
        sb.appendLine()
        sb.appendLine("Project Information Field,Value")
        report.metadataRows.forEach { m ->
            sb.appendLine("${escapeCsvCell(m.field)},${escapeCsvCell(m.value)}")
        }
        val allTables = report.observationTables + report.resultTables + report.adjustmentTables
        allTables.forEach { tbl ->
            sb.appendLine()
            sb.appendLine("# ${tbl.sectionCode}. ${tbl.caption}")
            sb.appendLine(exportTableToCsv(tbl))
        }
        return sb.toString()
    }
}
