import type {
  HorizontalCurveInput,
  HorizontalCurveResult,
} from './horizontalCurveMath.ts';
import type {
  LevellingInput,
  LevellingResult,
} from './levellingMath.ts';
import type {
  SettingOutCoordinateInput,
  SettingOutPolarInput,
  SettingOutResult,
} from './settingOutMath.ts';

export enum BearingSystem {
  WCB = 'WCB',
  QB = 'QB',
}

export enum AngleFormat {
  DECIMAL = 'DECIMAL',
  DMS = 'DMS',
}

export enum Quadrant {
  NE = 'NE',
  SE = 'SE',
  SW = 'SW',
  NW = 'NW',
}

export interface DmsValue {
  sign: 1 | -1;
  degrees: number;
  minutes: number;
  seconds: number;
}

export interface QuadrantalBearing {
  quadrant: Quadrant;
  northSouth: 'N' | 'S';
  eastWest: 'E' | 'W';
  angleDegrees: number;
  angleDms: DmsValue;
}

export interface CoordinateInput {
  startStation: string;
  targetStation?: string;
  startEasting: number;
  startNorthing: number;
  bearingSystem: BearingSystem;
  angleFormat: AngleFormat;
  quadrant?: Quadrant;
  bearingDecimal?: number;
  bearingDms?: {
    degrees: number;
    minutes: number;
    seconds: number;
  };
  distance: number;
}

export interface CoordinateResult {
  startStation: string;
  targetStation: string;
  startEasting: number;
  startNorthing: number;
  wcbDegrees: number;
  wcbRadians: number;
  wcbDms: DmsValue;
  qb: QuadrantalBearing;
  distance: number;
  departure: number;
  latitude: number;
  newEasting: number;
  newNorthing: number;
}

export interface DistanceInput {
  pointAName?: string;
  pointBName?: string;
  eastingA: number;
  northingA: number;
  eastingB: number;
  northingB: number;
}

export interface DistanceResult {
  pointAName: string;
  pointBName: string;
  eastingA: number;
  northingA: number;
  eastingB: number;
  northingB: number;
  deltaE: number;
  deltaN: number;
  distance: number;
  wcbDegrees: number;
  wcbRadians: number;
  wcbDms: DmsValue;
  qb: QuadrantalBearing;
}

export enum DistanceUnit {
  METRES = 'METRES',
  KILOMETRES = 'KILOMETRES',
}

export interface TraverseLegInput {
  fromStation: string;
  toStation: string;
  quadrant?: Quadrant;
  bearingDecimal?: number;
  bearingDms?: {
    degrees: number;
    minutes: number;
    seconds: number;
  };
  distance: number;
}

export interface TraverseInput {
  traverseName: string;
  startStation: string;
  startEasting: number;
  startNorthing: number;
  bearingSystem: BearingSystem;
  angleFormat: AngleFormat;
  distanceUnit: DistanceUnit;
  legs: TraverseLegInput[];
}

export interface TraverseLegResult {
  legIndex: number;
  fromStation: string;
  toStation: string;
  wcbDegrees: number;
  wcbDms: DmsValue;
  qb: QuadrantalBearing;
  inputDistance: number;
  distanceMetres: number;
  latitude: number;
  departure: number;
  resultingEasting: number;
  resultingNorthing: number;
}

export interface CoordinateScheduleRow {
  station: string;
  easting: number;
  northing: number;
  latitude: number | null;
  departure: number | null;
  isStart: boolean;
}

export interface TraverseResult {
  traverseName: string;
  startStation: string;
  startEasting: number;
  startNorthing: number;
  bearingSystem: BearingSystem;
  angleFormat: AngleFormat;
  distanceUnit: DistanceUnit;
  legs: TraverseLegResult[];
  schedule: CoordinateScheduleRow[];
  totalDistanceMetres: number;
  sumLatitude: number;
  sumDeparture: number;
  closingMisclosure: number;
  isClosedLoop: boolean;
  warnings: string[];
}

export enum TraverseType {
  CLOSED = 'CLOSED',
  LINK = 'LINK',
}

export enum AdjustmentMethod {
  BOWDITCH = 'BOWDITCH',
  TRANSIT = 'TRANSIT',
}

export enum AngularConvention {
  CLOCKWISE_INTERIOR = 'CLOCKWISE_INTERIOR',
  ANGLES_TO_RIGHT = 'ANGLES_TO_RIGHT',
}

export enum AngularStatus {
  ADJUSTED = 'ADJUSTED',
  NOT_PERFORMED = 'NOT_PERFORMED',
}

export interface ObservedAngleInput {
  station: string;
  angleDecimal?: number;
  angleDms?: {
    degrees: number;
    minutes: number;
    seconds: number;
  };
  weight?: number | null;
}

export interface TraverseAdjustmentLegInput {
  fromStation: string;
  toStation: string;
  quadrant?: Quadrant;
  bearingDecimal?: number;
  bearingDms?: {
    degrees: number;
    minutes: number;
    seconds: number;
  };
  distance: number;
}

export interface TraverseAdjustmentInput {
  projectName: string;
  traverseType: TraverseType;
  startStation: string;
  startEasting: number;
  startNorthing: number;
  endControlStation?: string;
  endControlEasting?: number;
  endControlNorthing?: number;
  bearingSystem: BearingSystem;
  angleFormat: AngleFormat;
  distanceUnit: DistanceUnit;
  adjustmentMethod: AdjustmentMethod;
  legs: TraverseAdjustmentLegInput[];
  // Optional Stage 1: Angular Adjustment
  hasAngularObservations: boolean;
  angularConvention?: AngularConvention;
  openingControlBearingWcb?: number;
  closingControlBearingWcb?: number;
  observedAngles?: ObservedAngleInput[];
}

export interface AngularCorrectionRow {
  index: number;
  station: string;
  observedAngleDegrees: number;
  observedAngleDms: DmsValue;
  weight: number | null;
  correctionDegrees: number;
  correctedAngleDegrees: number;
  correctedAngleDms: DmsValue;
}

export interface AngularAdjustmentStageResult {
  status: AngularStatus;
  statusMessage: string;
  isWeighted: boolean;
  convention: AngularConvention | null;
  observedSumDegrees: number | null;
  theoreticalSumDegrees: number | null;
  angularMisclosureDegrees: number | null;
  angularMisclosureDms: DmsValue | null;
  corrections: AngularCorrectionRow[];
  recomputedLegWcbDegrees: number[];
}

export interface LinearMisclosureResult {
  totalLengthMetres: number;
  sumLatitude: number;
  sumDeparture: number;
  expectedDeltaNorth: number;
  expectedDeltaEast: number;
  misclosureLatitude: number;
  misclosureDeparture: number;
  linearMisclosure: number;
  unadjustedEndEasting: number;
  unadjustedEndNorthing: number;
}

export interface RelativePrecisionResult {
  totalLengthMetres: number;
  linearMisclosure: number;
  denominator: number | null;
  isZeroMisclosure: boolean;
  formatted: string;
}

export interface LinearAdjustmentRow {
  legIndex: number;
  fromStation: string;
  toStation: string;
  distanceMetres: number;
  effectiveWcbDegrees: number;
  effectiveWcbDms: DmsValue;
  effectiveQb: QuadrantalBearing;
  originalLatitude: number;
  originalDeparture: number;
  latitudeCorrection: number;
  departureCorrection: number;
  adjustedLatitude: number;
  adjustedDeparture: number;
}

export interface AdjustedCoordinateRow {
  station: string;
  distanceMetres: number | null;
  originalLatitude: number | null;
  originalDeparture: number | null;
  latitudeCorrection: number | null;
  departureCorrection: number | null;
  adjustedLatitude: number | null;
  adjustedDeparture: number | null;
  adjustedEasting: number;
  adjustedNorthing: number;
  isStart: boolean;
}

export interface RuleAdjustmentResult {
  method: AdjustmentMethod;
  applicable: boolean;
  limitationReason: string | null;
  rows: LinearAdjustmentRow[];
  schedule: AdjustedCoordinateRow[];
  sumLatitudeCorrection: number;
  sumDepartureCorrection: number;
  sumAdjustedLatitude: number;
  sumAdjustedDeparture: number;
  finalAdjustedEasting: number;
  finalAdjustedNorthing: number;
  residualClosureError: number;
  closureVerified: boolean;
}

export interface TraverseAdjustmentResult {
  projectName: string;
  traverseType: TraverseType;
  startStation: string;
  startEasting: number;
  startNorthing: number;
  targetEndStation: string;
  targetEndEasting: number;
  targetEndNorthing: number;
  bearingSystem: BearingSystem;
  angleFormat: AngleFormat;
  distanceUnit: DistanceUnit;
  selectedMethod: AdjustmentMethod;
  angularStage: AngularAdjustmentStageResult;
  linearMisclosure: LinearMisclosureResult;
  relativePrecision: RelativePrecisionResult;
  bowditch: RuleAdjustmentResult;
  transit: RuleAdjustmentResult;
  activeAdjustment: RuleAdjustmentResult;
  adjustmentStatus: string;
  warnings: string[];
}

export interface SurveyProject {
  id: string;
  name: string;
  location: string;
  createdAt: string;
  updatedAt?: string;
}

export type BearingMode =
  | 'WCB_TO_QB'
  | 'QB_TO_WCB'
  | 'DMS_TO_DD'
  | 'DD_TO_DMS'
  | 'NORMALIZE';

export interface BearingResult {
  mode: BearingMode;
  label: string;
  inputDisplay: string;
  primaryLabel: string;
  primaryValue: string;
  decimalDegrees: number;
  normalizedWcbDegrees: number;
  normalizedWcbDms: DmsValue;
  qb: QuadrantalBearing;
  inputAngleFormat?: AngleFormat;
  rawInputDecimal?: number;
  inputDms?: DmsValue;
  inputQuadrant?: Quadrant;
}

export type SavedComputation =
  | {
      id: string;
      projectId: string;
      type: 'COORDINATE';
      createdAt: string;
      result: CoordinateResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'BEARING';
      createdAt: string;
      result: BearingResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'DISTANCE';
      createdAt: string;
      result: DistanceResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'TRAVERSE';
      createdAt: string;
      input: TraverseInput;
      result: TraverseResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'TRAVERSE_ADJUSTMENT';
      createdAt: string;
      input: TraverseAdjustmentInput;
      result: TraverseAdjustmentResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'TRANSFORMATION';
      createdAt: string;
      input: TransformationInput;
      result: TransformationResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'AREA';
      createdAt: string;
      input: PolygonAreaInput;
      result: PolygonAreaResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'HORIZONTAL_CURVE';
      title?: string;
      createdAt: string;
      updatedAt?: string;
      input: HorizontalCurveInput;
      result: HorizontalCurveResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'LEVELLING';
      title?: string;
      createdAt: string;
      updatedAt?: string;
      adjustmentTolerance?: number | null;
      input: LevellingInput;
      result: LevellingResult;
    }
  | {
      id: string;
      projectId: string;
      type: 'SETTING_OUT';
      schemaVersion?: number;
      title?: string;
      uiMode: SettingOutSavedMode;
      stationElevation?: number | null;
      notes?: string | null;
      createdAt: string;
      updatedAt?: string;
      input: SettingOutCoordinateInput | SettingOutPolarInput;
      result: SettingOutResult;
    };

export type SettingOutSavedMode = 'COORDINATE' | 'POLAR' | 'ORIENTATION';

export enum AreaConvertUnit {
  SQ_MILLIMETRES = 'SQ_MILLIMETRES',
  SQ_CENTIMETRES = 'SQ_CENTIMETRES',
  SQ_METRES = 'SQ_METRES',
  HECTARES = 'HECTARES',
  SQ_KILOMETRES = 'SQ_KILOMETRES',
  SQ_FEET = 'SQ_FEET',
  SQ_YARDS = 'SQ_YARDS',
  ACRES = 'ACRES',
}

export type PolygonOrientation = 'ANTICLOCKWISE' | 'CLOCKWISE' | 'DEGENERATE';

export interface AreaVertexInput {
  pointId: string;
  easting: number;
  northing: number;
}

export interface PolygonAreaInput {
  parcelName: string;
  vertices: AreaVertexInput[];
  displayUnit?: AreaConvertUnit;
}

export interface PolygonEdgeRow {
  edgeIndex: number;
  fromPointId: string;
  toPointId: string;
  fromEasting: number;
  fromNorthing: number;
  toEasting: number;
  toNorthing: number;
  deltaE: number;
  deltaN: number;
  lengthMetres: number;
  wcbDegrees: number;
  wcbDms: DmsValue;
  qb: QuadrantalBearing;
  shiftedProductPos: number;
  shiftedProductNeg: number;
  shiftedCrossTerm: number;
  isClosingEdge: boolean;
}

export interface PolygonSelfIntersection {
  edgeAIndex: number;
  edgeALabel: string;
  edgeBIndex: number;
  edgeBLabel: string;
  easting: number;
  northing: number;
  kind: 'PROPER_CROSSING' | 'COLLINEAR_OVERLAP' | 'VERTEX_ON_EDGE';
  description: string;
}

export interface PolygonAreaResult {
  parcelName: string;
  vertexCount: number;
  vertices: AreaVertexInput[];
  explicitClosingVertexStripped: boolean;
  displayUnit: AreaConvertUnit;
  edges: PolygonEdgeRow[];
  perimeterMetres: number;
  twiceSignedAreaSqMetres: number;
  signedAreaSqMetres: number;
  absoluteAreaSqMetres: number;
  signedAreaInDisplayUnit: number;
  absoluteAreaInDisplayUnit: number;
  convertedAreas: Record<AreaConvertUnit, number>;
  orientation: PolygonOrientation;
  orientationDescription: string;
  centroidEasting: number | null;
  centroidNorthing: number | null;
  referenceOriginEasting: number;
  referenceOriginNorthing: number;
  isConvex: boolean;
  hasSelfIntersection: boolean;
  selfIntersections: PolygonSelfIntersection[];
  isDegenerate: boolean;
  isTopologyValid: boolean;
  warnings: string[];
  boundingBox: {
    minE: number;
    maxE: number;
    minN: number;
    maxN: number;
  };
}

export enum TransformationMethod {
  HELMERT_SIMILARITY = 'HELMERT_SIMILARITY',
  AFFINE_2D = 'AFFINE_2D',
  RIGID_TRANSLATION_ROTATION = 'RIGID_TRANSLATION_ROTATION',
  TRANSLATION_ONLY = 'TRANSLATION_ONLY',
  ROTATION_ONLY = 'ROTATION_ONLY',
}

export enum ParameterEstimationMode {
  ESTIMATE_FROM_CONTROL = 'ESTIMATE_FROM_CONTROL',
  DIRECT_PARAMETERS = 'DIRECT_PARAMETERS',
}

export interface TransformationMethodInfo {
  method: TransformationMethod;
  title: string;
  shortTitle: string;
  parameterCount: number;
  minControlPoints: number;
  equations: string[];
  requiredParametersSummary: string;
  degreesOfFreedomFormula: string;
  assumptions: string;
  limitations: string;
}

export interface TransformControlPointInput {
  pointId: string;
  sourceEasting: number;
  sourceNorthing: number;
  targetEasting: number;
  targetNorthing: number;
  weight?: number | null;
}

export interface TransformAdditionalPointInput {
  pointId: string;
  sourceEasting: number;
  sourceNorthing: number;
}

export interface DirectTransformationParameters {
  translationE?: number;
  translationN?: number;
  rotationAngleDegrees?: number;
  scaleFactor?: number;
  pivotEasting?: number;
  pivotNorthing?: number;
  // Affine 2D direct overrides: E' = a0 + a1*E + a2*N; N' = b0 + b1*E + b2*N
  affineA0?: number;
  affineA1?: number;
  affineA2?: number;
  affineB0?: number;
  affineB1?: number;
  affineB2?: number;
}

export interface TransformationInput {
  transformationName: string;
  method: TransformationMethod;
  estimationMode: ParameterEstimationMode;
  pivotEasting?: number;
  pivotNorthing?: number;
  directParameters?: DirectTransformationParameters;
  controlPoints: TransformControlPointInput[];
  additionalPoints: TransformAdditionalPointInput[];
}

export interface TransformationParameters {
  // Affine representation always populated:
  // E' = a0 + a1 * E + a2 * N
  // N' = b0 + b1 * E + b2 * N
  a0: number;
  a1: number;
  a2: number;
  b0: number;
  b1: number;
  b2: number;
  translationE: number;
  translationN: number;
  scaleE: number;
  scaleN: number;
  scaleFactor: number;
  rotationDegrees: number;
  rotationDms: DmsValue;
  shearAngleDegrees: number;
  determinant: number;
  pivotEasting: number;
  pivotNorthing: number;
  equationE: string;
  equationN: string;
}

export interface TransformResidualRow {
  pointId: string;
  sourceEasting: number;
  sourceNorthing: number;
  targetEasting: number;
  targetNorthing: number;
  computedEasting: number;
  computedNorthing: number;
  residualEasting: number;
  residualNorthing: number;
  radialResidual: number;
  weight: number;
}

export interface TransformedPointRow {
  pointId: string;
  sourceEasting: number;
  sourceNorthing: number;
  transformedEasting: number;
  transformedNorthing: number;
  deltaE: number;
  deltaN: number;
}

export interface TransformationAccuracyStats {
  controlPointCount: number;
  parameterCount: number;
  degreesOfFreedom: number | null;
  weightedLeastSquares: boolean;
  rmseEasting: number | null;
  rmseNorthing: number | null;
  rmsePlanar: number | null;
  sigmaUnitWeight: number | null;
  meanAbsResidualE: number | null;
  meanAbsResidualN: number | null;
  maxRadialResidual: number | null;
  maxResidualPointId: string | null;
  geometryConditionRatio: number | null;
}

export interface TransformationResult {
  transformationName: string;
  method: TransformationMethod;
  methodInfo: TransformationMethodInfo;
  estimationMode: ParameterEstimationMode;
  parameters: TransformationParameters;
  residuals: TransformResidualRow[];
  transformedPoints: TransformedPointRow[];
  accuracy: TransformationAccuracyStats;
  warnings: string[];
  scopeDisclaimer: string;
}

export enum ReportType {
  COORDINATE_COMPUTATION = 'COORDINATE_COMPUTATION',
  BEARING_AND_DISTANCE = 'BEARING_AND_DISTANCE',
  SEQUENTIAL_TRAVERSE = 'SEQUENTIAL_TRAVERSE',
  TRAVERSE_ADJUSTMENT = 'TRAVERSE_ADJUSTMENT',
  COORDINATE_TRANSFORMATION = 'COORDINATE_TRANSFORMATION',
  AREA_COMPUTATION = 'AREA_COMPUTATION',
  HORIZONTAL_CURVE = 'HORIZONTAL_CURVE',
  LEVELLING = 'LEVELLING',
  SETTING_OUT = 'SETTING_OUT',
  COMBINED_SURVEY = 'COMBINED_SURVEY',
}

export interface ReportTemplateInfo {
  reportType: ReportType;
  title: string;
  subtitle: string;
  acceptedTypes: Array<SavedComputation['type']>;
  description: string;
}

export interface ReportMetadata {
  reportTitle: string;
  projectTitle?: string;
  clientOrOrganization?: string;
  surveyLocation?: string;
  stateAndCountry?: string;
  surveyorOrStudentName?: string;
  institutionOrCompany?: string;
  projectReferenceNumber?: string;
  surveyDate?: string;
  reportPreparationDate: string;
  coordinateReferenceSystem?: string;
  units: string;
  remarks?: string;
}

export interface ReportTable {
  id: string;
  sectionCode: 'D' | 'E' | 'F';
  caption: string;
  columns: string[];
  rows: string[][];
  csvRows?: string[][];
  landscapeRecommended: boolean;
  csvFilename: string;
}

export interface ReportDiagramPoint {
  station: string;
  easting: number;
  northing: number;
  isStart?: boolean;
  isEnd?: boolean;
}

export interface SettingOutReportDiagramData {
  uiMode: SettingOutSavedMode;
  stationElevation: number | null;
  result: SettingOutResult;
  computationId?: string;
  computationTitle?: string;
  projectId?: string;
  notes?: string | null;
  inputBearingDecimal?: number | null;
  inputBearingDisplay?: string | null;
  inputDistance?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReportDiagramData {
  title: string;
  subtitle: string;
  unadjustedPoints: ReportDiagramPoint[];
  adjustedPoints: ReportDiagramPoint[];
  targetControlPoint?: ReportDiagramPoint | null;
  hasAdjustmentOverlay: boolean;
  totalSpanMetres: number;
  disclaimer: string;
  horizontalCurveGeometry?: HorizontalCurveResult;
  levellingResult?: LevellingResult;
  settingOutDiagram?: SettingOutReportDiagramData;
}

export interface GeneratedSurveyReport {
  reportTitle: string;
  reportType: ReportType;
  projectId: string;
  generationDateIso: string;
  metadata: ReportMetadata;
  metadataRows: Array<{ field: string; value: string; supplied: boolean }>;
  methodologyItems: Array<{ title: string; detail: string }>;
  observationTables: ReportTable[];
  resultTables: ReportTable[];
  adjustmentSummaryMetrics: Array<{ label: string; value: string }>;
  adjustmentTables: ReportTable[];
  diagrams: ReportDiagramData[];
  factualSummaryPoints: string[];
  warnings: string[];
  sourceTraceability: Array<{
    computationId: string;
    computationType: SavedComputation['type'];
    title: string;
    createdAt: string;
  }>;
}

export interface ReportExportEvent {
  id: string;
  format: 'PDF' | 'CSV';
  filename: string;
  exportedAt: string;
}

export interface SavedSurveyReport {
  id: string;
  projectId: string;
  reportType: ReportType;
  sourceComputationIds: string[];
  sourceSnapshots: SavedComputation[];
  metadata: ReportMetadata;
  generated: GeneratedSurveyReport;
  createdAt: string;
  updatedAt: string;
  duplicatedFromId?: string;
  exportHistory: ReportExportEvent[];
}

export class SurveyValidationError extends Error {
  public readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = 'SurveyValidationError';
    this.field = field;
  }
}
