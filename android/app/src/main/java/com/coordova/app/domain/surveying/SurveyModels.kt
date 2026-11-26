package com.coordova.app.domain.surveying

enum class BearingSystem { WCB, QB }

enum class AngleFormat { DECIMAL, DMS }

enum class Quadrant(val northSouth: String, val eastWest: String) {
    NE("N", "E"),
    SE("S", "E"),
    SW("S", "W"),
    NW("N", "W")
}

data class DmsValue(
    val sign: Int,
    val degrees: Int,
    val minutes: Int,
    val seconds: Double
) {
    fun formatted(secondsDecimals: Int = 2): String {
        val prefix = if (sign < 0) "-" else ""
        val degStr = degrees.toString().padStart(2, '0')
        val minStr = minutes.toString().padStart(2, '0')
        val secFmt = "%.${secondsDecimals}f".format(java.util.Locale.US, seconds).let { s ->
            val parts = s.split('.')
            if (parts.size == 2) "${parts[0].padStart(2, '0')}.${parts[1]}" else parts[0].padStart(2, '0')
        }
        return "$prefix$degStr° $minStr' $secFmt\""
    }
}

data class QuadrantalBearing(
    val quadrant: Quadrant,
    val angleDegrees: Double,
    val angleDms: DmsValue
) {
    fun formattedDms(): String = "${quadrant.northSouth} ${angleDms.formatted()} ${quadrant.eastWest}"
    fun formattedDecimal(decimals: Int = 4): String =
        "${quadrant.northSouth} %.${decimals}f° ${quadrant.eastWest}".format(java.util.Locale.US, angleDegrees)
}

data class CoordinateInput(
    val startStation: String,
    val targetStation: String,
    val startEasting: Double,
    val startNorthing: Double,
    val bearingSystem: BearingSystem,
    val angleFormat: AngleFormat,
    val quadrant: Quadrant = Quadrant.NE,
    val bearingDecimal: Double? = null,
    val bearingDmsDegrees: Int? = null,
    val bearingDmsMinutes: Int? = null,
    val bearingDmsSeconds: Double? = null,
    val distance: Double
)

data class CoordinateResult(
    val startStation: String,
    val targetStation: String,
    val startEasting: Double,
    val startNorthing: Double,
    val wcbDegrees: Double,
    val wcbDms: DmsValue,
    val qb: QuadrantalBearing,
    val distance: Double,
    val departure: Double,
    val latitude: Double,
    val newEasting: Double,
    val newNorthing: Double
)

data class DistanceInput(
    val pointAName: String,
    val pointBName: String,
    val eastingA: Double,
    val northingA: Double,
    val eastingB: Double,
    val northingB: Double
)

data class DistanceResult(
    val pointAName: String,
    val pointBName: String,
    val eastingA: Double,
    val northingA: Double,
    val eastingB: Double,
    val northingB: Double,
    val deltaE: Double,
    val deltaN: Double,
    val distance: Double,
    val wcbDegrees: Double,
    val wcbDms: DmsValue,
    val qb: QuadrantalBearing
)

enum class DistanceUnit(val label: String, val symbol: String) {
    METRES("Metres", "m"),
    KILOMETRES("Kilometres", "km")
}

data class TraverseLegInput(
    val fromStation: String,
    val toStation: String,
    val quadrant: Quadrant = Quadrant.NE,
    val bearingDecimal: Double? = null,
    val bearingDmsDegrees: Int? = null,
    val bearingDmsMinutes: Int? = null,
    val bearingDmsSeconds: Double? = null,
    val distance: Double
)

data class TraverseInput(
    val traverseName: String,
    val startStation: String,
    val startEasting: Double,
    val startNorthing: Double,
    val bearingSystem: BearingSystem,
    val angleFormat: AngleFormat,
    val distanceUnit: DistanceUnit = DistanceUnit.METRES,
    val legs: List<TraverseLegInput>
)

data class TraverseLegResult(
    val legIndex: Int,
    val fromStation: String,
    val toStation: String,
    val wcbDegrees: Double,
    val wcbDms: DmsValue,
    val qb: QuadrantalBearing,
    val inputDistance: Double,
    val distanceMetres: Double,
    val latitude: Double,
    val departure: Double,
    val resultingEasting: Double,
    val resultingNorthing: Double
)

data class CoordinateScheduleRow(
    val station: String,
    val easting: Double,
    val northing: Double,
    val latitude: Double?,
    val departure: Double?,
    val isStart: Boolean
)

data class TraverseResult(
    val traverseName: String,
    val startStation: String,
    val startEasting: Double,
    val startNorthing: Double,
    val bearingSystem: BearingSystem,
    val angleFormat: AngleFormat,
    val distanceUnit: DistanceUnit,
    val legs: List<TraverseLegResult>,
    val schedule: List<CoordinateScheduleRow>,
    val totalDistanceMetres: Double,
    val sumLatitude: Double,
    val sumDeparture: Double,
    val closingMisclosure: Double,
    val isClosedLoop: Boolean,
    val warnings: List<String>
)

enum class TraverseType(val label: String) {
    CLOSED("Closed Traverse"),
    LINK("Link Traverse")
}

enum class AdjustmentMethod(val label: String) {
    BOWDITCH("Bowditch (Compass) Rule"),
    TRANSIT("Transit Rule")
}

enum class AngularConvention(val label: String) {
    CLOCKWISE_INTERIOR("Clockwise Interior Angles"),
    ANGLES_TO_RIGHT("Clockwise Angles to Right")
}

enum class AngularStatus {
    ADJUSTED,
    NOT_PERFORMED
}

data class ObservedAngleInput(
    val station: String,
    val angleDecimal: Double? = null,
    val angleDmsDegrees: Int? = null,
    val angleDmsMinutes: Int? = null,
    val angleDmsSeconds: Double? = null,
    val weight: Double? = null
)

data class TraverseAdjustmentLegInput(
    val fromStation: String,
    val toStation: String,
    val quadrant: Quadrant = Quadrant.NE,
    val bearingDecimal: Double? = null,
    val bearingDmsDegrees: Int? = null,
    val bearingDmsMinutes: Int? = null,
    val bearingDmsSeconds: Double? = null,
    val distance: Double
)

data class TraverseAdjustmentInput(
    val projectName: String,
    val traverseType: TraverseType,
    val startStation: String,
    val startEasting: Double,
    val startNorthing: Double,
    val endControlStation: String? = null,
    val endControlEasting: Double? = null,
    val endControlNorthing: Double? = null,
    val bearingSystem: BearingSystem,
    val angleFormat: AngleFormat,
    val distanceUnit: DistanceUnit = DistanceUnit.METRES,
    val adjustmentMethod: AdjustmentMethod = AdjustmentMethod.BOWDITCH,
    val legs: List<TraverseAdjustmentLegInput>,
    val hasAngularObservations: Boolean = false,
    val angularConvention: AngularConvention = AngularConvention.CLOCKWISE_INTERIOR,
    val openingControlBearingWcb: Double? = null,
    val closingControlBearingWcb: Double? = null,
    val observedAngles: List<ObservedAngleInput> = emptyList()
)

data class AngularCorrectionRow(
    val index: Int,
    val station: String,
    val observedAngleDegrees: Double,
    val observedAngleDms: DmsValue,
    val weight: Double?,
    val correctionDegrees: Double,
    val correctedAngleDegrees: Double,
    val correctedAngleDms: DmsValue
)

data class AngularMisclosureComputation(
    val observedSumDegrees: Double,
    val theoreticalSumDegrees: Double,
    val angularMisclosureDegrees: Double
)

data class AngularCorrectionsComputation(
    val isWeighted: Boolean,
    val rows: List<AngularCorrectionRow>
)

data class AngularAdjustmentStageResult(
    val status: AngularStatus,
    val statusMessage: String,
    val isWeighted: Boolean,
    val convention: AngularConvention?,
    val observedSumDegrees: Double?,
    val theoreticalSumDegrees: Double?,
    val angularMisclosureDegrees: Double?,
    val angularMisclosureDms: DmsValue?,
    val corrections: List<AngularCorrectionRow>,
    val recomputedLegWcbDegrees: List<Double>
)

data class LinearMisclosureResult(
    val totalLengthMetres: Double,
    val sumLatitude: Double,
    val sumDeparture: Double,
    val expectedDeltaNorth: Double,
    val expectedDeltaEast: Double,
    val misclosureLatitude: Double,
    val misclosureDeparture: Double,
    val linearMisclosure: Double,
    val unadjustedEndEasting: Double,
    val unadjustedEndNorthing: Double
)

data class RelativePrecisionResult(
    val totalLengthMetres: Double,
    val linearMisclosure: Double,
    val denominator: Double?,
    val isZeroMisclosure: Boolean,
    val formatted: String
)

data class LinearAdjustmentRow(
    val legIndex: Int,
    val fromStation: String,
    val toStation: String,
    val distanceMetres: Double,
    val effectiveWcbDegrees: Double,
    val effectiveWcbDms: DmsValue,
    val effectiveQb: QuadrantalBearing,
    val originalLatitude: Double,
    val originalDeparture: Double,
    val latitudeCorrection: Double,
    val departureCorrection: Double,
    val adjustedLatitude: Double,
    val adjustedDeparture: Double
)

data class AdjustedCoordinateRow(
    val station: String,
    val distanceMetres: Double?,
    val originalLatitude: Double?,
    val originalDeparture: Double?,
    val latitudeCorrection: Double?,
    val departureCorrection: Double?,
    val adjustedLatitude: Double?,
    val adjustedDeparture: Double?,
    val adjustedEasting: Double,
    val adjustedNorthing: Double,
    val isStart: Boolean
)

data class RuleAdjustmentResult(
    val method: AdjustmentMethod,
    val applicable: Boolean,
    val limitationReason: String?,
    val rows: List<LinearAdjustmentRow>,
    val schedule: List<AdjustedCoordinateRow>,
    val sumLatitudeCorrection: Double,
    val sumDepartureCorrection: Double,
    val sumAdjustedLatitude: Double,
    val sumAdjustedDeparture: Double,
    val finalAdjustedEasting: Double,
    val finalAdjustedNorthing: Double,
    val residualClosureError: Double,
    val closureVerified: Boolean
)

data class TraverseAdjustmentResult(
    val projectName: String,
    val traverseType: TraverseType,
    val startStation: String,
    val startEasting: Double,
    val startNorthing: Double,
    val targetEndStation: String,
    val targetEndEasting: Double,
    val targetEndNorthing: Double,
    val bearingSystem: BearingSystem,
    val angleFormat: AngleFormat,
    val distanceUnit: DistanceUnit,
    val selectedMethod: AdjustmentMethod,
    val angularStage: AngularAdjustmentStageResult,
    val linearMisclosure: LinearMisclosureResult,
    val relativePrecision: RelativePrecisionResult,
    val bowditch: RuleAdjustmentResult,
    val transit: RuleAdjustmentResult,
    val activeAdjustment: RuleAdjustmentResult,
    val adjustmentStatus: String,
    val warnings: List<String>
)

data class BearingResultRecord(
    val modeName: String,
    val label: String,
    val inputDisplay: String,
    val primaryLabel: String,
    val primaryValue: String,
    val decimalDegrees: Double,
    val normalizedWcbDegrees: Double,
    val normalizedWcbDms: DmsValue,
    val qb: QuadrantalBearing,
    val inputAngleFormat: AngleFormat? = null,
    val rawInputDecimal: Double? = null,
    val inputDms: DmsValue? = null,
    val inputQuadrant: Quadrant? = null
)

enum class TransformationMethod {
    HELMERT_SIMILARITY,
    AFFINE_2D,
    RIGID_TRANSLATION_ROTATION,
    TRANSLATION_ONLY,
    ROTATION_ONLY
}

enum class ParameterEstimationMode(val label: String) {
    ESTIMATE_FROM_CONTROL("Estimate from Control Points (Least Squares)"),
    DIRECT_PARAMETERS("Direct Parameter Entry")
}

data class TransformationMethodInfo(
    val method: TransformationMethod,
    val title: String,
    val shortTitle: String,
    val parameterCount: Int,
    val minControlPoints: Int,
    val equations: List<String>,
    val requiredParametersSummary: String,
    val degreesOfFreedomFormula: String,
    val assumptions: String,
    val limitations: String
)

data class TransformControlPointInput(
    val pointId: String,
    val sourceEasting: Double,
    val sourceNorthing: Double,
    val targetEasting: Double,
    val targetNorthing: Double,
    val weight: Double? = null
)

data class TransformAdditionalPointInput(
    val pointId: String,
    val sourceEasting: Double,
    val sourceNorthing: Double
)

data class DirectTransformationParameters(
    val translationE: Double? = null,
    val translationN: Double? = null,
    val rotationAngleDegrees: Double? = null,
    val scaleFactor: Double? = null,
    val pivotEasting: Double? = null,
    val pivotNorthing: Double? = null,
    val affineA0: Double? = null,
    val affineA1: Double? = null,
    val affineA2: Double? = null,
    val affineB0: Double? = null,
    val affineB1: Double? = null,
    val affineB2: Double? = null
)

data class TransformationInput(
    val transformationName: String,
    val method: TransformationMethod,
    val estimationMode: ParameterEstimationMode = ParameterEstimationMode.ESTIMATE_FROM_CONTROL,
    val pivotEasting: Double = 0.0,
    val pivotNorthing: Double = 0.0,
    val directParameters: DirectTransformationParameters? = null,
    val controlPoints: List<TransformControlPointInput>,
    val additionalPoints: List<TransformAdditionalPointInput> = emptyList()
)

data class TransformationParameters(
    val a0: Double,
    val a1: Double,
    val a2: Double,
    val b0: Double,
    val b1: Double,
    val b2: Double,
    val translationE: Double,
    val translationN: Double,
    val scaleE: Double,
    val scaleN: Double,
    val scaleFactor: Double,
    val rotationDegrees: Double,
    val rotationDms: DmsValue,
    val shearAngleDegrees: Double,
    val determinant: Double,
    val pivotEasting: Double,
    val pivotNorthing: Double,
    val equationE: String,
    val equationN: String
)

data class TransformResidualRow(
    val pointId: String,
    val sourceEasting: Double,
    val sourceNorthing: Double,
    val targetEasting: Double,
    val targetNorthing: Double,
    val computedEasting: Double,
    val computedNorthing: Double,
    val residualEasting: Double,
    val residualNorthing: Double,
    val radialResidual: Double,
    val weight: Double
)

data class TransformedPointRow(
    val pointId: String,
    val sourceEasting: Double,
    val sourceNorthing: Double,
    val transformedEasting: Double,
    val transformedNorthing: Double,
    val deltaE: Double,
    val deltaN: Double
)

data class TransformationAccuracyStats(
    val controlPointCount: Int,
    val parameterCount: Int,
    val degreesOfFreedom: Int?,
    val weightedLeastSquares: Boolean,
    val rmseEasting: Double?,
    val rmseNorthing: Double?,
    val rmsePlanar: Double?,
    val sigmaUnitWeight: Double?,
    val meanAbsResidualE: Double?,
    val meanAbsResidualN: Double?,
    val maxRadialResidual: Double?,
    val maxResidualPointId: String?,
    val geometryConditionRatio: Double?
)

data class TransformationResult(
    val transformationName: String,
    val method: TransformationMethod,
    val methodInfo: TransformationMethodInfo,
    val estimationMode: ParameterEstimationMode,
    val parameters: TransformationParameters,
    val residuals: List<TransformResidualRow>,
    val transformedPoints: List<TransformedPointRow>,
    val accuracy: TransformationAccuracyStats,
    val warnings: List<String>,
    val scopeDisclaimer: String
)

data class ParsedCsvTransformPoint(
    val pointId: String,
    val sourceEasting: String,
    val sourceNorthing: String,
    val targetEasting: String? = null,
    val targetNorthing: String? = null,
    val weight: String? = null
)

enum class PolygonOrientation(val label: String) {
    ANTICLOCKWISE("Anticlockwise (CCW · Positive)"),
    CLOCKWISE("Clockwise (CW · Negative)"),
    DEGENERATE("Degenerate (Zero Enclosed Area)")
}

enum class IntersectionKind {
    PROPER_CROSSING,
    COLLINEAR_OVERLAP,
    VERTEX_ON_EDGE
}

data class AreaVertexInput(
    val pointId: String,
    val easting: Double,
    val northing: Double
)

data class PolygonAreaInput(
    val parcelName: String,
    val displayUnit: AreaConvertUnit = AreaConvertUnit.SQ_METRES,
    val vertices: List<AreaVertexInput>
)

data class PolygonEdgeRow(
    val edgeIndex: Int,
    val fromPointId: String,
    val toPointId: String,
    val fromEasting: Double,
    val fromNorthing: Double,
    val toEasting: Double,
    val toNorthing: Double,
    val deltaE: Double,
    val deltaN: Double,
    val lengthMetres: Double,
    val wcbDegrees: Double,
    val wcbDms: DmsValue,
    val qb: QuadrantalBearing,
    val shiftedProductPos: Double,
    val shiftedProductNeg: Double,
    val shiftedCrossTerm: Double,
    val isClosingEdge: Boolean
)

data class PolygonSelfIntersection(
    val edgeAIndex: Int,
    val edgeALabel: String,
    val edgeBIndex: Int,
    val edgeBLabel: String,
    val easting: Double,
    val northing: Double,
    val kind: IntersectionKind,
    val description: String
)

data class PolygonBoundingBox(
    val minE: Double,
    val maxE: Double,
    val minN: Double,
    val maxN: Double
)

data class PolygonAreaResult(
    val parcelName: String,
    val vertexCount: Int,
    val vertices: List<AreaVertexInput>,
    val explicitClosingVertexStripped: Boolean,
    val displayUnit: AreaConvertUnit,
    val edges: List<PolygonEdgeRow>,
    val perimeterMetres: Double,
    val twiceSignedAreaSqMetres: Double,
    val signedAreaSqMetres: Double,
    val absoluteAreaSqMetres: Double,
    val signedAreaInDisplayUnit: Double,
    val absoluteAreaInDisplayUnit: Double,
    val convertedAreas: Map<AreaConvertUnit, Double>,
    val orientation: PolygonOrientation,
    val orientationDescription: String,
    val centroidEasting: Double?,
    val centroidNorthing: Double?,
    val referenceOriginEasting: Double,
    val referenceOriginNorthing: Double,
    val isConvex: Boolean,
    val hasSelfIntersection: Boolean,
    val selfIntersections: List<PolygonSelfIntersection>,
    val isDegenerate: Boolean,
    val isTopologyValid: Boolean,
    val warnings: List<String>,
    val boundingBox: PolygonBoundingBox
)

data class ParsedCsvAreaVertex(
    val pointId: String,
    val easting: String,
    val northing: String
)

enum class ReportType(val title: String, val subtitle: String, val acceptedTypes: Set<String>) {
    COORDINATE_COMPUTATION(
        "Coordinate Computation Report",
        "Forward station coordinate reduction from bearing and distance",
        setOf("COORDINATE")
    ),
    BEARING_AND_DISTANCE(
        "Bearing and Distance Report",
        "Inverse coordinate joins and angular bearing conversions",
        setOf("BEARING", "DISTANCE")
    ),
    SEQUENTIAL_TRAVERSE(
        "Sequential Traverse Report",
        "Multi-leg connected traverse propagation and coordinate schedule",
        setOf("TRAVERSE")
    ),
    TRAVERSE_ADJUSTMENT(
        "Traverse Adjustment Report",
        "Angular balancing, Bowditch & Transit rules, and adjusted coordinates",
        setOf("TRAVERSE_ADJUSTMENT")
    ),
    COORDINATE_TRANSFORMATION(
        "Coordinate Transformation Report",
        "2D Helmert, Affine, Rigid T+R, Translation & Rotation parameters, residuals, and transformed schedule",
        setOf("TRANSFORMATION")
    ),
    AREA_COMPUTATION(
        "Polygon Area Computation Report",
        "Coordinate (shoelace) parcel area, perimeter, orientation, unit conversions, and topology audit",
        setOf("AREA")
    ),
    HORIZONTAL_CURVE(
        "Horizontal Curve Computation Report",
        "Simple circular curve elements (T, L, LC, E, M), PC/PI/PT chainages & geometry plot",
        setOf("HORIZONTAL_CURVE")
    ),
    LEVELLING(
        "Levelling Computation Report",
        "HI & Rise and Fall field book, Reduced Levels, arithmetic checks, closure & longitudinal profile",
        setOf("LEVELLING")
    ),
    SETTING_OUT(
        "Setting-Out Computation Report",
        "Horizontal stakeout bearings, distances, target coordinates, orientation turn angles & field guidance",
        setOf("SETTING_OUT")
    ),
    COMBINED_SURVEY(
        "Combined Survey Computation Report",
        "Multi-computation project dossier across Modules 1–5 & 9–13",
        setOf("COORDINATE", "BEARING", "DISTANCE", "TRAVERSE", "TRAVERSE_ADJUSTMENT", "TRANSFORMATION", "AREA", "HORIZONTAL_CURVE", "LEVELLING", "SETTING_OUT")
    )
}

data class ReportMetadata(
    val reportTitle: String = "",
    val projectTitle: String = "",
    val clientOrOrganization: String = "",
    val surveyLocation: String = "",
    val stateAndCountry: String = "",
    val surveyorOrStudentName: String = "",
    val institutionOrCompany: String = "",
    val projectReferenceNumber: String = "",
    val surveyDate: String = "",
    val reportPreparationDate: String = "",
    val coordinateReferenceSystem: String = "",
    val units: String = "Metres (m) · Degrees / DMS",
    val remarks: String = ""
)

data class ReportMetadataRow(
    val field: String,
    val value: String,
    val supplied: Boolean
)

data class ReportMethodologyItem(
    val title: String,
    val detail: String
)

data class ReportTable(
    val id: String,
    val sectionCode: String,
    val caption: String,
    val columns: List<String>,
    val rows: List<List<String>>,
    val landscapeRecommended: Boolean,
    val csvFilename: String,
    val csvRows: List<List<String>>? = null
)

data class ReportDiagramPoint(
    val station: String,
    val easting: Double,
    val northing: Double,
    val isStart: Boolean = false,
    val isEnd: Boolean = false
)

data class SettingOutReportDiagramData(
    val uiMode: SettingOutSavedMode,
    val stationElevation: Double? = null,
    val result: SettingOutResult,
    val computationId: String? = null,
    val computationTitle: String? = null,
    val projectId: String? = null,
    val notes: String? = null,
    val inputBearingDecimal: Double? = null,
    val inputBearingDisplay: String? = null,
    val inputDistance: Double? = null,
    val createdAtMillis: Long? = null,
    val updatedAtMillis: Long? = null
)

data class ReportDiagramData(
    val title: String,
    val subtitle: String,
    val unadjustedPoints: List<ReportDiagramPoint>,
    val adjustedPoints: List<ReportDiagramPoint>,
    val targetControlPoint: ReportDiagramPoint? = null,
    val hasAdjustmentOverlay: Boolean,
    val totalSpanMetres: Double,
    val disclaimer: String,
    val horizontalCurveResult: HorizontalCurveResult? = null,
    val levellingResult: LevellingResult? = null,
    val settingOutDiagram: SettingOutReportDiagramData? = null
)

data class ReportSourceTrace(
    val computationId: String,
    val computationType: String,
    val title: String,
    val createdAtMillis: Long
)

sealed class ReportSourceComputation(
    open val id: String,
    open val projectId: String,
    open val type: String,
    open val title: String,
    open val createdAtMillis: Long
) {
    data class Coordinate(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val result: CoordinateResult
    ) : ReportSourceComputation(id, projectId, "COORDINATE", title, createdAtMillis)

    data class Bearing(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val result: BearingResultRecord
    ) : ReportSourceComputation(id, projectId, "BEARING", title, createdAtMillis)

    data class Distance(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val result: DistanceResult
    ) : ReportSourceComputation(id, projectId, "DISTANCE", title, createdAtMillis)

    data class Traverse(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val input: TraverseInput,
        val result: TraverseResult
    ) : ReportSourceComputation(id, projectId, "TRAVERSE", title, createdAtMillis)

    data class TraverseAdjustment(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val input: TraverseAdjustmentInput,
        val result: TraverseAdjustmentResult
    ) : ReportSourceComputation(id, projectId, "TRAVERSE_ADJUSTMENT", title, createdAtMillis)

    data class Transformation(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val input: TransformationInput,
        val result: TransformationResult
    ) : ReportSourceComputation(id, projectId, "TRANSFORMATION", title, createdAtMillis)

    data class Area(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val input: PolygonAreaInput,
        val result: PolygonAreaResult
    ) : ReportSourceComputation(id, projectId, "AREA", title, createdAtMillis)

    data class HorizontalCurve(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val input: HorizontalCurveInput,
        val result: HorizontalCurveResult
    ) : ReportSourceComputation(id, projectId, "HORIZONTAL_CURVE", title, createdAtMillis)

    data class Levelling(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val input: LevellingInput,
        val result: LevellingResult,
        val adjustmentTolerance: Double? = null
    ) : ReportSourceComputation(id, projectId, "LEVELLING", title, createdAtMillis)

    data class SettingOut(
        override val id: String,
        override val projectId: String,
        override val title: String,
        override val createdAtMillis: Long,
        val updatedAtMillis: Long = createdAtMillis,
        val uiMode: SettingOutSavedMode,
        val stationElevation: Double? = null,
        val notes: String? = null,
        val coordinateInput: SettingOutCoordinateInput? = null,
        val polarInput: SettingOutPolarInput? = null,
        val result: SettingOutResult
    ) : ReportSourceComputation(id, projectId, "SETTING_OUT", title, createdAtMillis)
}

data class ReportMetricItem(
    val label: String,
    val value: String
)

data class GeneratedSurveyReport(
    val reportTitle: String,
    val reportType: ReportType,
    val projectId: String,
    val generationDateDisplay: String,
    val metadata: ReportMetadata,
    val metadataRows: List<ReportMetadataRow>,
    val methodologyItems: List<ReportMethodologyItem>,
    val observationTables: List<ReportTable>,
    val resultTables: List<ReportTable>,
    val adjustmentSummaryMetrics: List<ReportMetricItem>,
    val adjustmentTables: List<ReportTable>,
    val diagrams: List<ReportDiagramData>,
    val factualSummaryPoints: List<String>,
    val warnings: List<String>,
    val sourceTraceability: List<ReportSourceTrace>
)

data class ReportExportEvent(
    val id: String,
    val format: String,
    val filename: String,
    val exportedAtMillis: Long
)

data class SavedSurveyReport(
    val id: String,
    val projectId: String,
    val reportType: ReportType,
    val sourceComputationIds: List<String>,
    val sourcePayloadJsonList: List<Pair<String, String>>,
    val metadata: ReportMetadata,
    val generated: GeneratedSurveyReport,
    val createdAtMillis: Long,
    val updatedAtMillis: Long,
    val duplicatedFromId: String? = null,
    val exportHistory: List<ReportExportEvent> = emptyList()
)

class SurveyValidationException(message: String) : IllegalArgumentException(message)
