import { formatDms, formatQbDecimal, formatQbDms } from './angleMath.ts';
import { formatChainageStation } from './horizontalCurveMath.ts';
import { formatFixedClean, formatSignedFixed } from './inputParsers.ts';
import {
  LevellingAdjustmentMethod,
  LevellingClosureStatus,
  LevellingMethod,
  LevellingPoint,
  LevellingUnit,
} from './levellingMath.ts';
import {
  SettingOutCoordinateInput,
  SettingOutMode,
  SettingOutOrientationMode,
  SettingOutPolarInput,
  SettingOutResult,
  SettingOutTurnDirection,
} from './settingOutMath.ts';
import { recalculateSavedComputation } from './computationRecalculation.ts';
import { AREA_UNIT_DEFS } from './unitConverter.ts';
import {
  AdjustmentMethod,
  AngleFormat,
  AngularStatus,
  AreaConvertUnit,
  DistanceUnit,
  GeneratedSurveyReport,
  ReportDiagramData,
  ReportDiagramPoint,
  ReportMetadata,
  ReportTable,
  ReportTemplateInfo,
  ReportType,
  SavedComputation,
  SettingOutReportDiagramData,
  SettingOutSavedMode,
  SurveyValidationError,
  TraverseType,
} from './types.ts';

export const REPORT_PRECISION_POLICY = {
  coordinateDecimals: 4,
  distanceDecimals: 4,
  deltaDecimals: 4,
  wcbDecimalDegreesDecimals: 6,
  dmsSecondsDecimals: 2,
  residualAndRmseDecimals: 5,
  scaleFactorDecimals: 7,
  areaLargeUnitDecimals: 6,
} as const;

export const REPORT_TEMPLATES: ReportTemplateInfo[] = [
  {
    reportType: ReportType.COORDINATE_COMPUTATION,
    title: 'Coordinate Computation Report',
    subtitle: 'Forward station coordinate reduction from bearing and distance',
    acceptedTypes: ['COORDINATE'],
    description:
      'Formats starting control, bearing/distance observations, latitude/departure, and calculated target coordinates.',
  },
  {
    reportType: ReportType.BEARING_AND_DISTANCE,
    title: 'Bearing and Distance Report',
    subtitle: 'Inverse coordinate joins and angular bearing conversions',
    acceptedTypes: ['BEARING', 'DISTANCE'],
    description:
      'Presents WCB, Quadrantal Bearing, DMS/Decimal conversions, ΔE, ΔN, and horizontal distance joins.',
  },
  {
    reportType: ReportType.SEQUENTIAL_TRAVERSE,
    title: 'Sequential Traverse Report',
    subtitle: 'Multi-leg connected traverse propagation and coordinate schedule',
    acceptedTypes: ['TRAVERSE'],
    description:
      'Documents connected traverse legs, unadjusted latitudes/departures, closing misclosure, and schematic traverse plot.',
  },
  {
    reportType: ReportType.TRAVERSE_ADJUSTMENT,
    title: 'Traverse Adjustment Report',
    subtitle: 'Angular balancing, Bowditch & Transit rules, and adjusted coordinates',
    acceptedTypes: ['TRAVERSE_ADJUSTMENT'],
    description:
      'Full audit trail of angular misclosure, linear misclosure, relative precision, Bowditch vs. Transit adjustments, and closure overlay plot.',
  },
  {
    reportType: ReportType.COORDINATE_TRANSFORMATION,
    title: 'Coordinate Transformation Report',
    subtitle: '2D Helmert, Affine, Rigid T+R, Translation & Rotation parameters, residuals, and transformed schedule',
    acceptedTypes: ['TRANSFORMATION'],
    description:
      'Documents transformation model, least-squares parameter estimates, control-point residuals, RMSE, DOF, and transformed point coordinates.',
  },
  {
    reportType: ReportType.AREA_COMPUTATION,
    title: 'Polygon Area Computation Report',
    subtitle: 'Coordinate (shoelace) parcel area, perimeter, orientation, unit conversions, and topology audit',
    acceptedTypes: ['AREA'],
    description:
      'Documents ordered parcel coordinates, closed boundary legs, signed & absolute shoelace area, converted area units, centroid, and topology validation.',
  },
  {
    reportType: ReportType.HORIZONTAL_CURVE,
    title: 'Horizontal Curve Computation Report',
    subtitle: 'Simple circular curve elements (T, L, LC, E, M), PC/PI/PT chainages, and proportional curve geometry plot',
    acceptedTypes: ['HORIZONTAL_CURVE'],
    description:
      'Documents radius, intersection angle, tangent length, curve length, long chord, external distance, middle ordinate, station chainages, and engineering warnings.',
  },
  {
    reportType: ReportType.LEVELLING,
    title: 'Levelling Computation Report',
    subtitle: 'HI & Rise and Fall field book, Reduced Levels, arithmetic checks, closure & longitudinal profile',
    acceptedTypes: ['LEVELLING'],
    description:
      'Documents HI or Rise & Fall levelling observations, unified turning points, RL schedule, arithmetic checks, closure evaluation, optional adjustment, and chainage-based elevation profile.',
  },
  {
    reportType: ReportType.SETTING_OUT,
    title: 'Setting-Out Computation Report',
    subtitle: 'Horizontal stakeout bearings, distances, target coordinates, orientation turn angles & field guidance',
    acceptedTypes: ['SETTING_OUT'],
    description:
      'Documents occupied station setup, target coordinates or polar stakeout vector, optional backsight/reference turn angles, field stakeout instructions, and schematic diagram.',
  },
  {
    reportType: ReportType.COMBINED_SURVEY,
    title: 'Combined Survey Computation Report',
    subtitle: 'Multi-computation project dossier across Modules 1–5 & 9–13',
    acceptedTypes: [
      'COORDINATE',
      'BEARING',
      'DISTANCE',
      'TRAVERSE',
      'TRAVERSE_ADJUSTMENT',
      'TRANSFORMATION',
      'AREA',
      'HORIZONTAL_CURVE',
      'LEVELLING',
      'SETTING_OUT',
    ],
    description:
      'Combines multiple saved computations from the same project into one unified engineering report.',
  },
];

export function reportTypeLabel(type: ReportType): string {
  return REPORT_TEMPLATES.find((t) => t.reportType === type)?.title ?? type;
}

export function computationDisplayTitle(comp: SavedComputation): string {
  switch (comp.type) {
    case 'COORDINATE':
      return `${comp.result.startStation} → ${comp.result.targetStation}`;
    case 'BEARING':
      return `${comp.result.label}: ${comp.result.primaryValue}`;
    case 'DISTANCE':
      return `${comp.result.pointAName} ↔ ${comp.result.pointBName}`;
    case 'TRAVERSE':
      return comp.result.traverseName;
    case 'TRAVERSE_ADJUSTMENT':
      return comp.result.projectName;
    case 'TRANSFORMATION':
      return comp.result.transformationName;
    case 'AREA':
      return comp.result.parcelName;
    case 'HORIZONTAL_CURVE':
      return comp.title?.trim() || comp.result.curveName;
    case 'LEVELLING':
      return (
        comp.title?.trim() ||
        comp.input.runName?.trim() ||
        comp.result.runName ||
        'Levelling Computation'
      );
    case 'SETTING_OUT':
      return (
        comp.title?.trim() ||
        `${comp.result.station.stationId} → ${comp.result.target.pointId}`
      );
  }
}

export function deepCloneComputations(items: SavedComputation[]): SavedComputation[] {
  return JSON.parse(JSON.stringify(items)) as SavedComputation[];
}

function optionalText(value?: string): string {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : 'Not specified';
}

function isSupplied(value?: string): boolean {
  return (value ?? '').trim().length > 0;
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'survey-report';
}

export function deriveDefaultUnits(computations: SavedComputation[]): string {
  const hasKm = computations.some(
    (c) =>
      (c.type === 'TRAVERSE' || c.type === 'TRAVERSE_ADJUSTMENT') &&
      c.result.distanceUnit === DistanceUnit.KILOMETRES
  );
  const hasFeet = computations.some(
    (c) => c.type === 'LEVELLING' && c.result.unit === LevellingUnit.FEET
  );
  const hasMetreSource = computations.some(
    (c) => c.type !== 'LEVELLING' || c.result.unit === LevellingUnit.METRES
  );
  if (hasKm) return 'Input: km · Internal & Coordinates: Metres (m)';
  if (hasFeet && !hasMetreSource) return 'Feet (ft)';
  if (hasFeet && hasMetreSource) return 'Metres (m) / Feet (ft) · Degrees / DMS';
  return 'Metres (m) · Degrees / DMS';
}

function exactCsvNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  if (Object.is(value, -0) || value === 0) return '0';
  return String(value);
}

function levellingPointRole(pt: LevellingPoint): string {
  if (pt.isStartingBenchmark) return 'Start BM';
  if (pt.isTurningPoint) return 'TP';
  if (pt.isClosingPoint) return 'Close';
  return 'IS';
}

function levellingClosureStatusText(status: LevellingClosureStatus): string {
  switch (status) {
    case LevellingClosureStatus.OPEN_RUN:
      return 'Open Run (No Known Closing RL)';
    case LevellingClosureStatus.EXACT_CLOSURE:
      return 'Exact Closure (Zero Misclosure)';
    case LevellingClosureStatus.WITHIN_TOLERANCE:
      return 'Within Allowable Tolerance';
    case LevellingClosureStatus.EXCEEDS_TOLERANCE:
      return 'Exceeds Allowable Tolerance';
    case LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED:
      return 'Tolerance Not Specified — Compliance Not Evaluated';
  }
}

function settingOutModeLabel(mode: SettingOutSavedMode): string {
  switch (mode) {
    case 'COORDINATE':
      return 'Coordinate Stakeout (Inverse)';
    case 'POLAR':
      return 'Polar Stakeout (Forward)';
    case 'ORIENTATION':
      return 'Orientation & Backsight Setup';
  }
}

function settingOutOrientationLabel(mode: SettingOutOrientationMode): string {
  switch (mode) {
    case SettingOutOrientationMode.NONE:
      return 'None (No Reference — 0° Never Assumed)';
    case SettingOutOrientationMode.KNOWN_BEARING:
      return 'Known Reference Bearing';
    case SettingOutOrientationMode.BACKSIGHT_POINT:
      return 'Backsight Control Point';
  }
}

function settingOutTurnDirectionLabel(dir: SettingOutTurnDirection): string {
  switch (dir) {
    case SettingOutTurnDirection.ZERO:
      return 'Aligned (0°)';
    case SettingOutTurnDirection.CLOCKWISE:
      return 'Right (Clockwise)';
    case SettingOutTurnDirection.COUNTERCLOCKWISE:
      return 'Left (Counterclockwise)';
    case SettingOutTurnDirection.STRAIGHT_BACK:
      return 'Reverse (180° Ambiguous CW/CCW)';
  }
}

function resolveAuthoritativeSettingOut(
  comp: Extract<SavedComputation, { type: 'SETTING_OUT' }>
): Extract<SavedComputation, { type: 'SETTING_OUT' }> {
  return recalculateSavedComputation(comp) as Extract<
    SavedComputation,
    { type: 'SETTING_OUT' }
  >;
}

function extractSettingOutInputPolarMeta(
  comp: Extract<SavedComputation, { type: 'SETTING_OUT' }>
): {
  inputBearingDecimal: number | null;
  inputBearingDisplay: string | null;
  inputDistance: number | null;
  inputAngleFormatLabel: string | null;
} {
  if (!('horizontalDistance' in comp.input)) {
    return {
      inputBearingDecimal: null,
      inputBearingDisplay: null,
      inputDistance: null,
      inputAngleFormatLabel: null,
    };
  }
  const polar = comp.input as SettingOutPolarInput;
  const r = comp.result;
  const dec = r.targetBearingDegrees;
  const isDms = polar.angleFormat === AngleFormat.DMS && polar.bearingDms !== undefined;
  const display = isDms && polar.bearingDms
    ? `${polar.bearingDms.degrees}° ${String(polar.bearingDms.minutes).padStart(2, '0')}' ${formatFixedClean(polar.bearingDms.seconds, 2)}"`
    : dec !== null
    ? `${formatFixedClean(dec, 6)}°`
    : null;
  return {
    inputBearingDecimal: dec,
    inputBearingDisplay: display,
    inputDistance: polar.horizontalDistance,
    inputAngleFormatLabel: isDms ? 'WCB (DMS)' : 'WCB (Decimal Degrees)',
  };
}

export function generateSurveyReport(params: {
  reportType: ReportType;
  metadata: ReportMetadata;
  computations: SavedComputation[];
  generationDateIso?: string;
}): GeneratedSurveyReport {
  const { reportType, metadata } = params;
  const rawComputations = params.computations;
  const generationDateIso = params.generationDateIso ?? new Date().toISOString();

  const reportTitle = metadata.reportTitle.trim();
  if (!reportTitle) {
    throw new SurveyValidationError('Report title is required.', 'reportTitle');
  }

  if (!rawComputations || rawComputations.length === 0) {
    throw new SurveyValidationError(
      'Select at least one saved computation from your project to generate a report.',
      'computations'
    );
  }

  // Ensure all selected computations belong to the same project
  const primaryProjectId = rawComputations[0].projectId;
  if (rawComputations.some((c) => c.projectId !== primaryProjectId)) {
    throw new SurveyValidationError(
      'All computations in a combined report must belong to the same project.',
      'computations'
    );
  }

  // Prevent duplicate source computation entries in the same report
  const seenIds = new Set<string>();
  for (const c of rawComputations) {
    if (seenIds.has(c.id)) {
      throw new SurveyValidationError(
        `Duplicate source computation "${c.id}" cannot be included multiple times in the same report.`,
        'computations'
      );
    }
    seenIds.add(c.id);
  }

  // Always recalculate every saved computation deterministically from saved inputs
  const computations = rawComputations.map((c) => recalculateSavedComputation(c));

  // Validate computation types match selected report type
  const template = REPORT_TEMPLATES.find((t) => t.reportType === reportType);
  if (!template) {
    throw new SurveyValidationError('Unsupported report type selected.', 'reportType');
  }
  const incompatible = computations.filter(
    (c) => !template.acceptedTypes.includes(c.type)
  );
  if (incompatible.length > 0) {
    throw new SurveyValidationError(
      `Selected computation type "${incompatible[0].type}" is incompatible with ${template.title}.`,
      'computations'
    );
  }
  if (reportType !== ReportType.COMBINED_SURVEY && computations.length > 1) {
    // Allow multiple Bearing/Distance items in BEARING_AND_DISTANCE, otherwise restrict single
    if (reportType !== ReportType.BEARING_AND_DISTANCE) {
      throw new SurveyValidationError(
        `${template.title} accepts a single source computation. Use Combined Survey Computation Report for multiple computations.`,
        'computations'
      );
    }
  }

  const prepDate =
    metadata.reportPreparationDate?.trim() || generationDateIso.slice(0, 10);
  const unitsText = metadata.units?.trim() || deriveDefaultUnits(computations);

  const normalizedMetadata: ReportMetadata = {
    reportTitle,
    projectTitle: metadata.projectTitle?.trim() || undefined,
    clientOrOrganization: metadata.clientOrOrganization?.trim() || undefined,
    surveyLocation: metadata.surveyLocation?.trim() || undefined,
    stateAndCountry: metadata.stateAndCountry?.trim() || undefined,
    surveyorOrStudentName: metadata.surveyorOrStudentName?.trim() || undefined,
    institutionOrCompany: metadata.institutionOrCompany?.trim() || undefined,
    projectReferenceNumber: metadata.projectReferenceNumber?.trim() || undefined,
    surveyDate: metadata.surveyDate?.trim() || undefined,
    reportPreparationDate: prepDate,
    coordinateReferenceSystem: metadata.coordinateReferenceSystem?.trim() || undefined,
    units: unitsText,
    remarks: metadata.remarks?.trim() || undefined,
  };

  const metadataRows: Array<{ field: string; value: string; supplied: boolean }> = [
    { field: 'Report Title', value: normalizedMetadata.reportTitle, supplied: true },
    { field: 'Report Type', value: template.title, supplied: true },
    {
      field: 'Project Title',
      value: optionalText(normalizedMetadata.projectTitle),
      supplied: isSupplied(normalizedMetadata.projectTitle),
    },
    {
      field: 'Project Reference No.',
      value: optionalText(normalizedMetadata.projectReferenceNumber),
      supplied: isSupplied(normalizedMetadata.projectReferenceNumber),
    },
    {
      field: 'Client / Organization',
      value: optionalText(normalizedMetadata.clientOrOrganization),
      supplied: isSupplied(normalizedMetadata.clientOrOrganization),
    },
    {
      field: 'Survey Location',
      value: optionalText(normalizedMetadata.surveyLocation),
      supplied: isSupplied(normalizedMetadata.surveyLocation),
    },
    {
      field: 'State & Country',
      value: optionalText(normalizedMetadata.stateAndCountry),
      supplied: isSupplied(normalizedMetadata.stateAndCountry),
    },
    {
      field: 'Surveyor / Student',
      value: optionalText(normalizedMetadata.surveyorOrStudentName),
      supplied: isSupplied(normalizedMetadata.surveyorOrStudentName),
    },
    {
      field: 'Institution / Company',
      value: optionalText(normalizedMetadata.institutionOrCompany),
      supplied: isSupplied(normalizedMetadata.institutionOrCompany),
    },
    {
      field: 'Survey Date',
      value: optionalText(normalizedMetadata.surveyDate),
      supplied: isSupplied(normalizedMetadata.surveyDate),
    },
    {
      field: 'Report Preparation Date',
      value: normalizedMetadata.reportPreparationDate,
      supplied: true,
    },
    {
      field: 'Coordinate Reference System (CRS)',
      value: optionalText(normalizedMetadata.coordinateReferenceSystem),
      supplied: isSupplied(normalizedMetadata.coordinateReferenceSystem),
    },
    {
      field: 'Measurement Units',
      value: normalizedMetadata.units,
      supplied: true,
    },
  ];

  // Dynamic Section C: Methodology (ONLY methods actually used)
  const methodologyItems: Array<{ title: string; detail: string }> = [];
  const hasCoord = computations.some((c) => c.type === 'COORDINATE');
  const hasBearing = computations.some((c) => c.type === 'BEARING');
  const hasDist = computations.some((c) => c.type === 'DISTANCE');
  const hasTrav = computations.some((c) => c.type === 'TRAVERSE');
  const adjustments = computations.filter(
    (c): c is Extract<SavedComputation, { type: 'TRAVERSE_ADJUSTMENT' }> =>
      c.type === 'TRAVERSE_ADJUSTMENT'
  );
  const transformations = computations.filter(
    (c): c is Extract<SavedComputation, { type: 'TRANSFORMATION' }> =>
      c.type === 'TRANSFORMATION'
  );
  const hasArea = computations.some((c) => c.type === 'AREA');
  const hasHorizontalCurve = computations.some((c) => c.type === 'HORIZONTAL_CURVE');
  const levellingComps = computations.filter(
    (c): c is Extract<SavedComputation, { type: 'LEVELLING' }> => c.type === 'LEVELLING'
  );
  const settingOutComps = computations.filter(
    (c): c is Extract<SavedComputation, { type: 'SETTING_OUT' }> => c.type === 'SETTING_OUT'
  );

  if (hasCoord) {
    methodologyItems.push({
      title: 'Forward Coordinate Computation',
      detail:
        'Whole Circle Bearings (WCB, measured clockwise from North) and horizontal distances are converted to planar displacements using Departure = D × sin(WCB) and Latitude = D × cos(WCB), then added sequentially to starting Easting and Northing in IEEE-754 double precision.',
    });
  }
  if (hasBearing) {
    methodologyItems.push({
      title: 'Bearing & Angular Format Conversion',
      detail:
        'Angular quantities are converted cleanly between Whole Circle Bearing (0°–360°), Quadrantal Bearing (N/S 0°–90° E/W), Degrees-Minutes-Seconds (DMS), and Decimal Degrees with continuous 360° modulo normalization.',
    });
  }
  if (hasDist) {
    methodologyItems.push({
      title: 'Inverse Coordinate Join (Distance & Bearing)',
      detail:
        'Coordinate joins compute ΔE = E_B − E_A and ΔN = N_B − N_A, Euclidean distance D = √(ΔE² + ΔN²), and clockwise North-referenced WCB via atan2(ΔE, ΔN) normalized to [0°, 360°).',
    });
  }
  if (hasTrav) {
    methodologyItems.push({
      title: 'Sequential Traverse Propagation (Unadjusted)',
      detail:
        'Each leg builds sequentially from the preceding station coordinate without adjustment. Kilometre inputs are converted internally to metres (× 1,000) before trigonometric reduction.',
    });
  }
  if (adjustments.length > 0) {
    const anyAngular = adjustments.some(
      (a) => a.result.angularStage.status === AngularStatus.ADJUSTED
    );
    const anyBowditch = adjustments.some(
      (a) => a.result.bowditch.applicable && a.result.selectedMethod === AdjustmentMethod.BOWDITCH
    );
    const anyTransit = adjustments.some(
      (a) => a.result.transit.applicable && a.result.selectedMethod === AdjustmentMethod.TRANSIT
    );

    if (anyAngular) {
      methodologyItems.push({
        title: 'Stage 1 — Angular Misclosure & Bearing Balancing',
        detail:
          'Observed interior/right angles are checked against theoretical polygon sum (n − 2) × 180° (Closed) or opening/closing control azimuths (Link). Misclosure is balanced equally or inversely proportional to supplied observation weights, and leg bearings are recomputed prior to linear computation.',
      });
    }
    methodologyItems.push({
      title: 'Stage 2 — Linear Misclosure & Relative Precision',
      detail:
        'Unadjusted Latitude and Departure sums are compared against expected control closure (0 for Closed Traverses; ΔE_control, ΔN_control for Link Traverses) to compute e = √(f_L² + f_D²) and Relative Precision 1 : (P / e).',
    });
    if (anyBowditch || adjustments.some((a) => a.result.bowditch.applicable)) {
      methodologyItems.push({
        title: 'Stage 3 — Bowditch (Compass) Rule Linear Adjustment',
        detail:
          'Distributes latitude and departure misclosures proportionally to leg length: C_Lat = −f_L × (L_i / P) and C_Dep = −f_D × (L_i / P), assuming balanced angular and linear precision.',
      });
    }
    if (anyTransit || adjustments.some((a) => a.result.transit.applicable)) {
      methodologyItems.push({
        title: 'Stage 3 — Transit Rule Linear Adjustment',
        detail:
          'Distributes latitude and departure misclosures proportionally to the absolute magnitude of each leg’s latitude and departure: C_Lat = −f_L × (|Lat_i| / Σ|Lat|) and C_Dep = −f_D × (|Dep_i| / Σ|Dep|).',
      });
    }
  }
  if (transformations.length > 0) {
    for (const tr of transformations) {
      methodologyItems.push({
        title: `2D Coordinate Transformation — ${tr.result.methodInfo.title}`,
        detail: `${tr.result.methodInfo.equations.join(' | ')} (${
          tr.result.estimationMode === 'DIRECT_PARAMETERS'
            ? 'Direct parameters supplied'
            : tr.result.accuracy.weightedLeastSquares
              ? 'Weighted Least Squares estimation'
              : 'Unweighted Least Squares estimation'
        }). Scope: ${tr.result.scopeDisclaimer}`,
      });
    }
  }
  if (hasArea) {
    methodologyItems.push({
      title: 'Coordinate (Shoelace) Polygon Area & Topology Audit',
      detail:
        'Ordered boundary vertices (E_i, N_i) are shifted to the polygon mean coordinate (E_0, N_0) to preserve IEEE-754 double precision on large grid coordinates, closed automatically back to Vertex 1, and summed via 2A = Σ(u_i·v_{i+1} − u_{i+1}·v_i). Positive sums indicate Anticlockwise (CCW) traversal and negative sums indicate Clockwise (CW) traversal; all boundary pairs are tested for self-intersection and degeneracy.',
    });
  }
  if (hasHorizontalCurve) {
    methodologyItems.push({
      title: 'Simple Circular Horizontal Curve Geometry & Chainage Reduction',
      detail:
        'Computes simple circular curve elements from Radius (R > 0) and Intersection Angle (0° < Δ < 180°) in IEEE-754 double precision: Tangent T = R·tan(Δ/2), Curve Length L = π·R·Δ/180, Long Chord LC = 2R·sin(Δ/2), External Distance E = R·[sec(Δ/2) − 1], and Middle Ordinate M = R·[1 − cos(Δ/2)]. When an optional reference chainage (PI, PC, or PT) is supplied, station chainages satisfy PC = PI − T and PT = PC + L.',
    });
  }
  if (levellingComps.length > 0) {
    const anyHi = levellingComps.some((c) => c.result.method === LevellingMethod.HI);
    const anyRf = levellingComps.some((c) => c.result.method === LevellingMethod.RISE_AND_FALL);
    const anyProportional = levellingComps.some(
      (c) => c.result.adjustment?.method === LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
    );
    const anyEqualStation = levellingComps.some(
      (c) => c.result.adjustment?.method === LevellingAdjustmentMethod.EQUAL_STATION
    );

    if (anyHi) {
      methodologyItems.push({
        title: 'Height of Instrument (HI / Collimation) Levelling Method',
        detail:
          'Computes setup collimation height HI = Benchmark/TP RL + BS, then derives intermediate and closing elevations via Intermediate RL = HI − IS and Fore Sight RL = HI − FS in IEEE-754 double precision.',
      });
    }
    if (anyRf) {
      methodologyItems.push({
        title: 'Rise and Fall Levelling Method',
        detail:
          'Compares consecutive staff readings within each setup (Diff = Previous Reading − Current Reading): positive differences are recorded as Rise, negative magnitudes as Fall, and elevations follow Current RL = Previous RL + Rise − Fall.',
      });
    }
    methodologyItems.push({
      title: 'Turning Point (TP) Continuity & Arithmetic Checks',
      detail:
        'Each Turning Point represents one unified physical ground point observed by the closing Fore Sight (FS) of Setup k and opening Back Sight (BS) of Setup k+1 without duplicating ground stations. Arithmetic integrity verifies ΣBS − ΣFS = Last RL − First RL (plus ΣRise − ΣFall = Last RL − First RL = ΣBS − ΣFS for Rise and Fall).',
    });
    if (anyProportional || anyEqualStation) {
      const modes: string[] = [];
      if (anyProportional) {
        modes.push(
          'Proportional to Cumulative Distance (C_i = TotalCorrection × D_i / D_total; intermediate sights without explicit line chainage inherit their setup HI adjustment)'
        );
      }
      if (anyEqualStation) {
        modes.push(
          'Equal Station Distribution across instrument setups (C_i = TotalCorrection × setupStep_i / n_setups)'
        );
      }
      methodologyItems.push({
        title: 'Levelling Misclosure Adjustment',
        detail: `Distributes Total Correction (Known Closing RL − Computed Closing RL) using ${modes.join('; ')}, and verifies adjusted closing RL residual against Known Closing RL.`,
      });
    }
  }
  if (settingOutComps.length > 0) {
    const anyInverse = settingOutComps.some(
      (c) => c.result.mode === SettingOutMode.COORDINATE_INVERSE
    );
    const anyPolar = settingOutComps.some(
      (c) => c.result.mode === SettingOutMode.POLAR_FORWARD
    );
    const anyOriented = settingOutComps.some((c) => c.result.isOrientationSupplied);

    if (anyInverse) {
      methodologyItems.push({
        title: 'Setting-Out Inverse Stakeout (Coordinates)',
        detail:
          'Computes planar coordinate displacements ΔE = E_target − E_station and ΔN = N_target − N_station, Euclidean horizontal distance D = √(ΔE² + ΔN²), and clockwise North-referenced Whole-Circle Bearing WCB = atan2(ΔE, ΔN) normalized to [0°, 360°), plus Quadrantal Bearing and cardinal/quadrant classification. Coincident points (D = 0) report bearing as explicitly undefined.',
      });
    }
    if (anyPolar) {
      methodologyItems.push({
        title: 'Setting-Out Polar Forward Projection',
        detail:
          'Converts entered horizontal stakeout WCB (Decimal or DMS) and horizontal distance D into Easting/Northing displacements ΔE = D × sin(WCB) and ΔN = D × cos(WCB) in IEEE-754 double precision, yielding design target coordinate (E_station + ΔE, N_station + ΔN).',
      });
    }
    if (anyOriented) {
      methodologyItems.push({
        title: 'Reference Orientation, Backsight Azimuth & Instrument Turn Angles',
        detail:
          'Resolves reference orientation bearing (known azimuth or inverse join to backsight control point BS) and computes Clockwise Turn CW = (WCB_target − WCB_ref) mod 360°, Counterclockwise Turn CCW = (WCB_ref − WCB_target) mod 360°, shortest Left/Right turn direction, along-orientation projection D × cos(CW), and perpendicular lateral offset D × sin(CW). When no orientation is supplied, 0° is never assumed.',
      });
    }
    methodologyItems.push({
      title: '2D Horizontal Setting-Out Scope',
      detail:
        'All Setting-Out computations operate strictly in the 2D Easting/Northing horizontal plane. Any optional station elevation recorded is for setup reference only without 3D slope or vertical grade reductions.',
    });
  }

  const observationTables: ReportTable[] = [];
  const resultTables: ReportTable[] = [];
  const adjustmentSummaryMetrics: Array<{ label: string; value: string }> = [];
  const adjustmentTables: ReportTable[] = [];
  const diagrams: ReportDiagramData[] = [];
  const factualSummaryPoints: string[] = [];
  const warnings: string[] = [];
  const slug = sanitizeSlug(reportTitle);

  computations.forEach((comp, idx) => {
    const prefix = computations.length > 1 ? `[#${idx + 1}] ` : '';

    if (comp.type === 'COORDINATE') {
      const r = comp.result;
      observationTables.push({
        id: `obs-coord-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Forward Coordinate Input Observations (${r.startStation} → ${r.targetStation})`,
        columns: [
          'Start Station',
          'Target Station',
          'Start Easting (m)',
          'Start Northing (m)',
          'WCB (Dec °)',
          'WCB (DMS)',
          'QB',
          'Distance (m)',
        ],
        rows: [
          [
            r.startStation,
            r.targetStation,
            formatFixedClean(r.startEasting, 4),
            formatFixedClean(r.startNorthing, 4),
            formatFixedClean(r.wcbDegrees, 6),
            formatDms(r.wcbDms),
            formatQbDms(r.qb),
            formatFixedClean(r.distance, 4),
          ],
        ],
        landscapeRecommended: true,
        csvFilename: `${slug}-coord-${idx + 1}-observations.csv`,
      });

      resultTables.push({
        id: `res-coord-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Calculated Target Coordinates (${r.startStation} → ${r.targetStation})`,
        columns: [
          'Target Station',
          'Latitude ΔN (m)',
          'Departure ΔE (m)',
          'Calculated Easting (m)',
          'Calculated Northing (m)',
          'WCB (DMS)',
          'QB (Dec °)',
        ],
        rows: [
          [
            r.targetStation,
            formatFixedClean(r.latitude, 4),
            formatFixedClean(r.departure, 4),
            formatFixedClean(r.newEasting, 4),
            formatFixedClean(r.newNorthing, 4),
            formatDms(r.wcbDms),
            formatQbDecimal(r.qb, 4),
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-coord-${idx + 1}-results.csv`,
      });

      diagrams.push({
        title: `${prefix}Forward Vector Diagram (${r.startStation} → ${r.targetStation})`,
        subtitle: `Distance ${formatFixedClean(r.distance, 4)} m · WCB ${formatDms(r.wcbDms)}`,
        unadjustedPoints: [
          {
            station: r.startStation,
            easting: r.startEasting,
            northing: r.startNorthing,
            isStart: true,
          },
          {
            station: r.targetStation,
            easting: r.newEasting,
            northing: r.newNorthing,
            isEnd: true,
          },
        ],
        adjustedPoints: [],
        hasAdjustmentOverlay: false,
        totalSpanMetres: r.distance,
        disclaimer:
          'Schematic coordinate vector for visual verification only — not a scaled legal survey plan.',
      });

      factualSummaryPoints.push(
        `Forward computation ${r.startStation} → ${r.targetStation}: Distance = ${formatFixedClean(
          r.distance,
          4
        )} m at WCB ${formatDms(r.wcbDms)} yields ΔE = ${formatFixedClean(
          r.departure,
          4
        )} m, ΔN = ${formatFixedClean(r.latitude, 4)} m, and target coordinate (${formatFixedClean(
          r.newEasting,
          4
        )} m E, ${formatFixedClean(r.newNorthing, 4)} m N).`
      );
    } else if (comp.type === 'BEARING') {
      const r = comp.result;
      observationTables.push({
        id: `obs-bearing-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Bearing Conversion Input (${r.label})`,
        columns: ['Conversion Mode', 'Input Value'],
        rows: [[r.label, r.inputDisplay]],
        landscapeRecommended: false,
        csvFilename: `${slug}-bearing-${idx + 1}-input.csv`,
      });
      resultTables.push({
        id: `res-bearing-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Converted Bearing Outputs (${r.label})`,
        columns: [
          'Primary Output',
          'Decimal Degrees (°)',
          'Normalized WCB (°)',
          'Normalized WCB (DMS)',
          'Quadrantal Bearing (DMS)',
        ],
        rows: [
          [
            r.primaryValue,
            formatFixedClean(r.decimalDegrees, 6),
            formatFixedClean(r.normalizedWcbDegrees, 6),
            formatDms(r.normalizedWcbDms),
            formatQbDms(r.qb),
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-bearing-${idx + 1}-results.csv`,
      });
      factualSummaryPoints.push(
        `Bearing conversion (${r.label}) from ${r.inputDisplay} resolved to ${r.primaryValue} (Normalized WCB ${formatDms(
          r.normalizedWcbDms
        )}, QB ${formatQbDms(r.qb)}).`
      );
    } else if (comp.type === 'DISTANCE') {
      const r = comp.result;
      observationTables.push({
        id: `obs-dist-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Known Station Coordinates (${r.pointAName} ↔ ${r.pointBName})`,
        columns: ['Station', 'Easting (m)', 'Northing (m)'],
        rows: [
          [r.pointAName, formatFixedClean(r.eastingA, 4), formatFixedClean(r.northingA, 4)],
          [r.pointBName, formatFixedClean(r.eastingB, 4), formatFixedClean(r.northingB, 4)],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-distance-${idx + 1}-stations.csv`,
      });

      resultTables.push({
        id: `res-dist-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Inverse Distance & Bearing Join (${r.pointAName} → ${r.pointBName})`,
        columns: [
          'ΔE (m)',
          'ΔN (m)',
          'Horizontal Distance (m)',
          'WCB (Dec °)',
          'WCB (DMS)',
          'QB (DMS)',
        ],
        rows: [
          [
            formatFixedClean(r.deltaE, 4),
            formatFixedClean(r.deltaN, 4),
            formatFixedClean(r.distance, 4),
            formatFixedClean(r.wcbDegrees, 6),
            formatDms(r.wcbDms),
            formatQbDms(r.qb),
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-distance-${idx + 1}-results.csv`,
      });

      diagrams.push({
        title: `${prefix}Inverse Join Diagram (${r.pointAName} → ${r.pointBName})`,
        subtitle: `Join Distance ${formatFixedClean(r.distance, 4)} m · WCB ${formatDms(r.wcbDms)}`,
        unadjustedPoints: [
          { station: r.pointAName, easting: r.eastingA, northing: r.northingA, isStart: true },
          { station: r.pointBName, easting: r.eastingB, northing: r.northingB, isEnd: true },
        ],
        adjustedPoints: [],
        hasAdjustmentOverlay: false,
        totalSpanMetres: r.distance,
        disclaimer:
          'Schematic inverse join diagram for visual verification only — not a scaled legal survey plan.',
      });

      factualSummaryPoints.push(
        `Inverse join ${r.pointAName} → ${r.pointBName}: Horizontal distance = ${formatFixedClean(
          r.distance,
          4
        )} m, ΔE = ${formatFixedClean(r.deltaE, 4)} m, ΔN = ${formatFixedClean(
          r.deltaN,
          4
        )} m, WCB = ${formatDms(r.wcbDms)} (${formatQbDms(r.qb)}).`
      );
    } else if (comp.type === 'TRAVERSE') {
      const r = comp.result;
      const unitSym = r.distanceUnit === DistanceUnit.KILOMETRES ? 'km' : 'm';
      if (r.warnings.length > 0) {
        r.warnings.forEach((w) => warnings.push(`${r.traverseName}: ${w}`));
      }

      observationTables.push({
        id: `obs-trav-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Traverse Observations — ${r.traverseName} (${
          r.isClosedLoop ? 'Closed Loop' : 'Open / Sequential'
        }, Unadjusted)`,
        columns: [
          'Leg',
          'From Station',
          'To Station',
          'WCB (Dec °)',
          'WCB (DMS)',
          'QB (DMS)',
          `Input Dist (${unitSym})`,
          'Distance (m)',
        ],
        rows: r.legs.map((leg) => [
          String(leg.legIndex + 1),
          leg.fromStation,
          leg.toStation,
          formatFixedClean(leg.wcbDegrees, 6),
          formatDms(leg.wcbDms),
          formatQbDms(leg.qb),
          formatFixedClean(leg.inputDistance, 4),
          formatFixedClean(leg.distanceMetres, 4),
        ]),
        landscapeRecommended: true,
        csvFilename: `${slug}-traverse-${idx + 1}-observations.csv`,
      });

      resultTables.push({
        id: `res-trav-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Unadjusted Sequential Coordinate Schedule — ${r.traverseName}`,
        columns: [
          'Station',
          'Latitude ΔN (m)',
          'Departure ΔE (m)',
          'Unadjusted Easting (m)',
          'Unadjusted Northing (m)',
        ],
        rows: r.schedule.map((row) => [
          row.station,
          row.latitude === null ? '—' : formatFixedClean(row.latitude, 4),
          row.departure === null ? '—' : formatFixedClean(row.departure, 4),
          formatFixedClean(row.easting, 4),
          formatFixedClean(row.northing, 4),
        ]),
        landscapeRecommended: false,
        csvFilename: `${slug}-traverse-${idx + 1}-schedule.csv`,
      });

      diagrams.push({
        title: `${prefix}Sequential Traverse Diagram — ${r.traverseName}`,
        subtitle: `${r.isClosedLoop ? 'Closed Loop' : 'Open Sequential Traverse'} · ${
          r.legs.length
        } legs · Total ${formatFixedClean(r.totalDistanceMetres, 4)} m`,
        unadjustedPoints: r.schedule.map((s, sIdx) => ({
          station: s.station,
          easting: s.easting,
          northing: s.northing,
          isStart: sIdx === 0,
          isEnd: sIdx === r.schedule.length - 1,
        })),
        adjustedPoints: [],
        hasAdjustmentOverlay: false,
        totalSpanMetres: r.totalDistanceMetres,
        disclaimer:
          'Schematic unadjusted traverse diagram for visual verification only — not a scaled legal survey plan.',
      });

      factualSummaryPoints.push(
        `Sequential Traverse "${r.traverseName}" (${
          r.isClosedLoop ? 'Closed Loop' : 'Open Traverse (Unadjusted)'
        }): ${r.legs.length} legs totaling ${formatFixedClean(
          r.totalDistanceMetres,
          4
        )} m; ΣLat = ${formatFixedClean(r.sumLatitude, 4)} m, ΣDep = ${formatFixedClean(
          r.sumDeparture,
          4
        )} m${
          r.isClosedLoop
            ? `, closing misclosure = ${formatFixedClean(r.closingMisclosure, 4)} m.`
            : '.'
        }`
      );
    } else if (comp.type === 'TRAVERSE_ADJUSTMENT') {
      const r = comp.result;
      if (r.warnings.length > 0) {
        r.warnings.forEach((w) => warnings.push(`${r.projectName}: ${w}`));
      }
      if (r.angularStage.status === AngularStatus.NOT_PERFORMED) {
        warnings.push(
          `${r.projectName}: Angular observations were not supplied; angular adjustment was not performed.`
        );
      }

      const unitSym = r.distanceUnit === DistanceUnit.KILOMETRES ? 'km' : 'm';
      const origInputLegs = comp.input.legs;

      observationTables.push({
        id: `obs-adj-ctrl-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Control Stations & Observed Traverse Legs — ${r.projectName} (${
          r.traverseType === TraverseType.CLOSED ? 'Closed Traverse' : 'Link Traverse'
        })`,
        columns: [
          'Leg',
          'From',
          'To',
          `Input Dist (${unitSym})`,
          'Distance (m)',
          'Effective WCB (Dec °)',
          'Effective WCB (DMS)',
          'Effective QB',
        ],
        rows: (r.bowditch.applicable ? r.bowditch.rows : r.transit.rows).map((row, legIdx) => [
          String(legIdx + 1),
          row.fromStation,
          row.toStation,
          origInputLegs[legIdx] ? formatFixedClean(origInputLegs[legIdx].distance, 4) : '—',
          formatFixedClean(row.distanceMetres, 4),
          formatFixedClean(row.effectiveWcbDegrees, 6),
          formatDms(row.effectiveWcbDms),
          formatQbDms(row.effectiveQb),
        ]),
        landscapeRecommended: true,
        csvFilename: `${slug}-adj-${idx + 1}-observations.csv`,
      });

      // Control Stations note row in resultTables
      resultTables.push({
        id: `res-adj-control-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Control Coordinates & Unadjusted Traverse Totals — ${r.projectName}`,
        columns: ['Control / Summary Parameter', 'Easting / Value (m)', 'Northing / Note'],
        rows: [
          [
            `Starting Control (${r.startStation})`,
            formatFixedClean(r.startEasting, 4),
            formatFixedClean(r.startNorthing, 4),
          ],
          [
            `Target Closing Control (${r.targetEndStation})`,
            formatFixedClean(r.targetEndEasting, 4),
            formatFixedClean(r.targetEndNorthing, 4),
          ],
          [
            'Unadjusted End Coordinate',
            formatFixedClean(r.linearMisclosure.unadjustedEndEasting, 4),
            formatFixedClean(r.linearMisclosure.unadjustedEndNorthing, 4),
          ],
          [
            'Total Perimeter / Length P',
            `${formatFixedClean(r.linearMisclosure.totalLengthMetres, 4)} m`,
            `${r.traverseType === TraverseType.CLOSED ? 'Closed Traverse' : 'Link Traverse'}`,
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-adj-${idx + 1}-control.csv`,
      });

      // Section F: Summary Metrics
      adjustmentSummaryMetrics.push(
        {
          label: `${prefix}Traverse Classification`,
          value: r.traverseType === TraverseType.CLOSED ? 'Closed Traverse' : 'Link Traverse',
        },
        {
          label: `${prefix}Selected Rule`,
          value:
            r.selectedMethod === AdjustmentMethod.BOWDITCH
              ? 'Bowditch (Compass) Rule'
              : 'Transit Rule',
        },
        {
          label: `${prefix}Sum of Latitudes (ΣLat)`,
          value: `${formatFixedClean(r.linearMisclosure.sumLatitude, 4)} m`,
        },
        {
          label: `${prefix}Sum of Departures (ΣDep)`,
          value: `${formatFixedClean(r.linearMisclosure.sumDeparture, 4)} m`,
        },
        {
          label: `${prefix}Latitude Misclosure (f_L)`,
          value: `${formatFixedClean(r.linearMisclosure.misclosureLatitude, 4)} m`,
        },
        {
          label: `${prefix}Departure Misclosure (f_D)`,
          value: `${formatFixedClean(r.linearMisclosure.misclosureDeparture, 4)} m`,
        },
        {
          label: `${prefix}Linear Misclosure (e)`,
          value: `${formatFixedClean(r.linearMisclosure.linearMisclosure, 4)} m`,
        },
        {
          label: `${prefix}Relative Precision`,
          value: r.relativePrecision.formatted,
        }
      );

      if (r.angularStage.status === AngularStatus.ADJUSTED) {
        adjustmentSummaryMetrics.push(
          {
            label: `${prefix}Theoretical Angular Sum`,
            value: `${formatFixedClean(r.angularStage.theoreticalSumDegrees ?? 0, 6)}°`,
          },
          {
            label: `${prefix}Observed Angular Sum`,
            value: `${formatFixedClean(r.angularStage.observedSumDegrees ?? 0, 6)}°`,
          },
          {
            label: `${prefix}Angular Misclosure`,
            value: r.angularStage.angularMisclosureDms
              ? `${formatFixedClean(
                  r.angularStage.angularMisclosureDegrees ?? 0,
                  6
                )}° (${formatDms(r.angularStage.angularMisclosureDms)})`
              : '—',
          }
        );

        adjustmentTables.push({
          id: `adj-ang-${idx}`,
          sectionCode: 'F',
          caption: `${prefix}Angular Observations & Corrections (${
            r.angularStage.isWeighted ? 'Inverse-Weight Proportional' : 'Equal Weighting'
          })`,
          columns: [
            'Station',
            'Observed Angle (Dec °)',
            'Observed Angle (DMS)',
            'Weight',
            'Correction (°)',
            'Corrected Angle (Dec °)',
            'Corrected Angle (DMS)',
          ],
          rows: r.angularStage.corrections.map((row) => [
            row.station,
            formatFixedClean(row.observedAngleDegrees, 6),
            formatDms(row.observedAngleDms),
            row.weight === null ? 'Equal' : formatFixedClean(row.weight, 3),
            formatFixedClean(row.correctionDegrees, 6),
            formatFixedClean(row.correctedAngleDegrees, 6),
            formatDms(row.correctedAngleDms),
          ]),
          landscapeRecommended: true,
          csvFilename: `${slug}-adj-${idx + 1}-angular-corrections.csv`,
        });
      }

      if (r.bowditch.applicable) {
        adjustmentTables.push({
          id: `adj-bowditch-${idx}`,
          sectionCode: 'F',
          caption: `${prefix}Bowditch (Compass) Rule — Linear Corrections & Adjusted Coordinate Schedule`,
          columns: [
            'Station',
            'Distance (m)',
            'Unadj. Lat (m)',
            'Unadj. Dep (m)',
            'Lat Corr (m)',
            'Dep Corr (m)',
            'Adj. Lat (m)',
            'Adj. Dep (m)',
            'Adj. Easting (m)',
            'Adj. Northing (m)',
          ],
          rows: r.bowditch.schedule.map((row) => [
            row.station,
            row.distanceMetres === null ? '—' : formatFixedClean(row.distanceMetres, 4),
            row.originalLatitude === null ? '—' : formatFixedClean(row.originalLatitude, 4),
            row.originalDeparture === null ? '—' : formatFixedClean(row.originalDeparture, 4),
            row.latitudeCorrection === null ? '—' : formatFixedClean(row.latitudeCorrection, 4),
            row.departureCorrection === null ? '—' : formatFixedClean(row.departureCorrection, 4),
            row.adjustedLatitude === null ? '—' : formatFixedClean(row.adjustedLatitude, 4),
            row.adjustedDeparture === null ? '—' : formatFixedClean(row.adjustedDeparture, 4),
            formatFixedClean(row.adjustedEasting, 4),
            formatFixedClean(row.adjustedNorthing, 4),
          ]),
          landscapeRecommended: true,
          csvFilename: `${slug}-adj-${idx + 1}-bowditch-schedule.csv`,
        });
      }

      if (r.transit.applicable) {
        adjustmentTables.push({
          id: `adj-transit-${idx}`,
          sectionCode: 'F',
          caption: `${prefix}Transit Rule — Linear Corrections & Adjusted Coordinate Schedule`,
          columns: [
            'Station',
            'Distance (m)',
            'Unadj. Lat (m)',
            'Unadj. Dep (m)',
            'Lat Corr (m)',
            'Dep Corr (m)',
            'Adj. Lat (m)',
            'Adj. Dep (m)',
            'Adj. Easting (m)',
            'Adj. Northing (m)',
          ],
          rows: r.transit.schedule.map((row) => [
            row.station,
            row.distanceMetres === null ? '—' : formatFixedClean(row.distanceMetres, 4),
            row.originalLatitude === null ? '—' : formatFixedClean(row.originalLatitude, 4),
            row.originalDeparture === null ? '—' : formatFixedClean(row.originalDeparture, 4),
            row.latitudeCorrection === null ? '—' : formatFixedClean(row.latitudeCorrection, 4),
            row.departureCorrection === null ? '—' : formatFixedClean(row.departureCorrection, 4),
            row.adjustedLatitude === null ? '—' : formatFixedClean(row.adjustedLatitude, 4),
            row.adjustedDeparture === null ? '—' : formatFixedClean(row.adjustedDeparture, 4),
            formatFixedClean(row.adjustedEasting, 4),
            formatFixedClean(row.adjustedNorthing, 4),
          ]),
          landscapeRecommended: true,
          csvFilename: `${slug}-adj-${idx + 1}-transit-schedule.csv`,
        });
      } else if (r.transit.limitationReason) {
        warnings.push(`${r.projectName} Transit Rule: ${r.transit.limitationReason}`);
      }

      // Build Diagram points (both unadjusted & active adjusted)
      const sourceRows = r.bowditch.applicable ? r.bowditch.rows : r.transit.rows;
      const unadjustedPts: ReportDiagramPoint[] = [
        {
          station: r.startStation,
          easting: r.startEasting,
          northing: r.startNorthing,
          isStart: true,
        },
      ];
      let rawE = r.startEasting;
      let rawN = r.startNorthing;
      for (const row of sourceRows) {
        rawE += row.originalDeparture;
        rawN += row.originalLatitude;
        unadjustedPts.push({ station: row.toStation, easting: rawE, northing: rawN });
      }
      if (unadjustedPts.length > 1) {
        unadjustedPts[unadjustedPts.length - 1].isEnd = true;
      }

      const adjustedPts: ReportDiagramPoint[] = r.activeAdjustment.applicable
        ? r.activeAdjustment.schedule.map((s, sIdx) => ({
            station: s.station,
            easting: s.adjustedEasting,
            northing: s.adjustedNorthing,
            isStart: sIdx === 0,
            isEnd: sIdx === r.activeAdjustment.schedule.length - 1,
          }))
        : [];

      diagrams.push({
        title: `${prefix}Traverse Closure & Adjustment Diagram — ${r.projectName}`,
        subtitle: `${r.traverseType === TraverseType.CLOSED ? 'Closed' : 'Link'} · ${
          r.selectedMethod === AdjustmentMethod.BOWDITCH ? 'Bowditch' : 'Transit'
        } · Precision ${r.relativePrecision.formatted}`,
        unadjustedPoints: unadjustedPts,
        adjustedPoints: adjustedPts,
        targetControlPoint: {
          station: r.targetEndStation,
          easting: r.targetEndEasting,
          northing: r.targetEndNorthing,
          isEnd: true,
        },
        hasAdjustmentOverlay: adjustedPts.length >= 2,
        totalSpanMetres: r.linearMisclosure.totalLengthMetres,
        disclaimer:
          'Schematic unadjusted vs. adjusted traverse diagram for visual verification only — not a scaled legal survey plan.',
      });

      const closureFact = r.activeAdjustment.applicable
        ? `Residual closure after ${
            r.selectedMethod === AdjustmentMethod.BOWDITCH ? 'Bowditch' : 'Transit'
          } adjustment is ${formatFixedClean(
            r.activeAdjustment.residualClosureError,
            6
          )} m (${r.activeAdjustment.closureVerified ? 'verified within 1e-6 m tolerance' : 'exceeds tolerance'}).`
        : `${r.selectedMethod} adjustment could not be applied (${r.activeAdjustment.limitationReason ?? 'limitation'}).`;

      factualSummaryPoints.push(
        `Traverse Adjustment "${r.projectName}" (${
          r.traverseType === TraverseType.CLOSED ? 'Closed Traverse' : 'Link Traverse'
        }): Total length P = ${formatFixedClean(
          r.linearMisclosure.totalLengthMetres,
          4
        )} m, Linear misclosure e = ${formatFixedClean(
          r.linearMisclosure.linearMisclosure,
          4
        )} m, Relative precision ${r.relativePrecision.formatted}. ${closureFact}`
      );
    } else if (comp.type === 'TRANSFORMATION') {
      const r = comp.result;
      r.warnings.forEach((w) => warnings.push(`${r.transformationName}: ${w}`));
      warnings.push(`${r.transformationName} Scope: ${r.scopeDisclaimer}`);

      if (r.residuals.length > 0) {
        observationTables.push({
          id: `obs-xform-${idx}`,
          sectionCode: 'D',
          caption: `${prefix}Control-Point Pairs & Transformation Residuals — ${r.transformationName}`,
          columns: [
            'Point ID',
            'Weight',
            'Source E (m)',
            'Source N (m)',
            'Target E (m)',
            'Target N (m)',
            'Computed E (m)',
            'Computed N (m)',
            'v_E (m)',
            'v_N (m)',
            'Radial (m)',
          ],
          rows: r.residuals.map((row) => [
            row.pointId,
            formatFixedClean(row.weight, 3),
            formatFixedClean(row.sourceEasting, 4),
            formatFixedClean(row.sourceNorthing, 4),
            formatFixedClean(row.targetEasting, 4),
            formatFixedClean(row.targetNorthing, 4),
            formatFixedClean(row.computedEasting, 4),
            formatFixedClean(row.computedNorthing, 4),
            formatFixedClean(row.residualEasting, 5),
            formatFixedClean(row.residualNorthing, 5),
            formatFixedClean(row.radialResidual, 5),
          ]),
          landscapeRecommended: true,
          csvFilename: `${slug}-xform-${idx + 1}-residuals.csv`,
        });
      }

      resultTables.push({
        id: `res-xform-params-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Estimated Parameters & Accuracy Metrics — ${r.transformationName}`,
        columns: ['Parameter / Statistic', 'Value', 'Notes / Units'],
        rows: [
          ['Transformation Model', r.methodInfo.title, r.estimationMode],
          ['Equation E\'', r.parameters.equationE, 'Planar Easting'],
          ['Equation N\'', r.parameters.equationN, 'Planar Northing'],
          ['Translation T_E / a_0', formatFixedClean(r.parameters.a0, 6), 'm'],
          ['Translation T_N / b_0', formatFixedClean(r.parameters.b0, 6), 'm'],
          ['Scale E (s_E)', formatFixedClean(r.parameters.scaleE, 8), 'Dimensionless'],
          ['Scale N (s_N)', formatFixedClean(r.parameters.scaleN, 8), 'Dimensionless'],
          ['Rotation θ (CCW)', formatFixedClean(r.parameters.rotationDegrees, 6), `Degrees (${formatDms(r.parameters.rotationDms)})`],
          ['Degrees of Freedom', String(r.accuracy.degreesOfFreedom ?? 'N/A (Direct)'), `${r.accuracy.controlPointCount} control pairs`],
          ['Planar RMSE', r.accuracy.rmsePlanar === null ? 'N/A' : formatFixedClean(r.accuracy.rmsePlanar, 5), 'm'],
          ['Easting / Northing RMSE', r.accuracy.rmseEasting === null ? 'N/A' : `${formatFixedClean(r.accuracy.rmseEasting, 5)} / ${formatFixedClean(r.accuracy.rmseNorthing ?? 0, 5)}`, 'm'],
        ],
        landscapeRecommended: true,
        csvFilename: `${slug}-xform-${idx + 1}-parameters.csv`,
      });

      if (r.transformedPoints.length > 0) {
        resultTables.push({
          id: `res-xform-pts-${idx}`,
          sectionCode: 'E',
          caption: `${prefix}Transformed Coordinate Schedule — ${r.transformationName}`,
          columns: [
            'Point ID',
            'Source E (m)',
            'Source N (m)',
            'Transformed E (m)',
            'Transformed N (m)',
            'ΔE (m)',
            'ΔN (m)',
          ],
          rows: r.transformedPoints.map((pt) => [
            pt.pointId,
            formatFixedClean(pt.sourceEasting, 4),
            formatFixedClean(pt.sourceNorthing, 4),
            formatFixedClean(pt.transformedEasting, 4),
            formatFixedClean(pt.transformedNorthing, 4),
            formatFixedClean(pt.deltaE, 4),
            formatFixedClean(pt.deltaN, 4),
          ]),
          landscapeRecommended: true,
          csvFilename: `${slug}-xform-${idx + 1}-schedule.csv`,
        });
      }

      const diagramTargetPts: ReportDiagramPoint[] = r.residuals.map((pt, pIdx) => ({
        station: pt.pointId,
        easting: pt.targetEasting,
        northing: pt.targetNorthing,
        isStart: pIdx === 0,
      }));
      const diagramTransformedPts: ReportDiagramPoint[] = [
        ...r.residuals.map((pt, pIdx) => ({
          station: pt.pointId,
          easting: pt.computedEasting,
          northing: pt.computedNorthing,
          isStart: pIdx === 0,
        })),
        ...r.transformedPoints.map((pt) => ({
          station: pt.pointId,
          easting: pt.transformedEasting,
          northing: pt.transformedNorthing,
        })),
      ];

      if (diagramTargetPts.length >= 2 || diagramTransformedPts.length >= 2) {
        diagrams.push({
          title: `${prefix}Transformation Control & Schedule Plot — ${r.transformationName}`,
          subtitle: `${r.methodInfo.shortTitle} · RMSE ${
            r.accuracy.rmsePlanar === null ? 'N/A' : `${formatFixedClean(r.accuracy.rmsePlanar, 4)} m`
          }`,
          unadjustedPoints: diagramTargetPts.length >= 2 ? diagramTargetPts : diagramTransformedPts,
          adjustedPoints: diagramTransformedPts.length >= 2 ? diagramTransformedPts : [],
          hasAdjustmentOverlay: diagramTargetPts.length >= 2 && diagramTransformedPts.length >= 2,
          totalSpanMetres: 0,
          disclaimer:
            'Schematic planar plot comparing target control points vs. transformed points — not a map projection or legal survey plan.',
        });
      }

      factualSummaryPoints.push(
        `Coordinate Transformation "${r.transformationName}" (${r.methodInfo.shortTitle}): ${r.accuracy.controlPointCount} control pairs (DOF = ${
          r.accuracy.degreesOfFreedom ?? 'Direct'
        }), Planar RMSE = ${
          r.accuracy.rmsePlanar === null ? 'N/A' : `${formatFixedClean(r.accuracy.rmsePlanar, 5)} m`
        }, Scale s = ${formatFixedClean(r.parameters.scaleFactor, 7)}, Rotation θ = ${formatFixedClean(
          r.parameters.rotationDegrees,
          6
        )}°; ${r.transformedPoints.length} additional point(s) transformed.`
      );
    } else if (comp.type === 'AREA') {
      const r = comp.result;
      r.warnings.forEach((w) => warnings.push(`${r.parcelName}: ${w}`));

      observationTables.push({
        id: `obs-area-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Ordered Polygon Vertices & Boundary Edge Schedule — ${r.parcelName}`,
        columns: [
          'Edge',
          'From',
          'To',
          'From E (m)',
          'From N (m)',
          'Length (m)',
          'WCB (DMS)',
          'Shifted Cross (m²)',
        ],
        rows: r.edges.map((edge) => [
          edge.isClosingEdge ? `${edge.edgeIndex + 1} (Close)` : String(edge.edgeIndex + 1),
          edge.fromPointId,
          edge.toPointId,
          formatFixedClean(edge.fromEasting, 4),
          formatFixedClean(edge.fromNorthing, 4),
          formatFixedClean(edge.lengthMetres, 4),
          formatDms(edge.wcbDms),
          formatFixedClean(edge.shiftedCrossTerm, 4),
        ]),
        landscapeRecommended: true,
        csvFilename: `${slug}-area-${idx + 1}-edges.csv`,
      });

      const unitDef = AREA_UNIT_DEFS[r.displayUnit];
      resultTables.push({
        id: `res-area-summary-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Polygon Area Summary & Topology Verification — ${r.parcelName}`,
        columns: ['Metric', 'Value', 'Notes / Units'],
        rows: [
          ['Vertices Count', String(r.vertexCount), r.explicitClosingVertexStripped ? 'Auto-closed (redundant closing vertex stripped)' : 'Auto-closed boundary'],
          ['Vertex Order / Orientation', r.orientationDescription, r.isConvex ? 'Convex polygon' : 'Concave or non-convex'],
          ['Absolute Area (m²)', formatFixedClean(r.absoluteAreaSqMetres, 4), 'm² (SI derived)'],
          ['Signed Area (m²)', formatFixedClean(r.signedAreaSqMetres, 4), r.signedAreaSqMetres >= 0 ? '+ CCW sign' : '− CW sign'],
          [`Absolute Area (${unitDef.symbol})`, formatFixedClean(r.absoluteAreaInDisplayUnit, 6), unitDef.name],
          ['Double Signed Area (2A)', formatFixedClean(r.twiceSignedAreaSqMetres, 4), 'm²'],
          ['Total Perimeter', formatFixedClean(r.perimeterMetres, 4), 'm'],
          [
            'Centroid (CG)',
            r.centroidEasting !== null && r.centroidNorthing !== null
              ? `${formatFixedClean(r.centroidEasting, 4)} m E, ${formatFixedClean(r.centroidNorthing, 4)} m N`
              : 'Undefined (degenerate)',
            'Planar geometric centroid',
          ],
          [
            'Topology Validity',
            r.isTopologyValid ? 'VALID SIMPLE POLYGON' : 'WARNING — TOPOLOGY INVALID',
            r.hasSelfIntersection
              ? `${r.selfIntersections.length} self-intersection(s)`
              : r.isDegenerate
              ? 'Degenerate / collinear'
              : 'No self-intersections',
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-area-${idx + 1}-summary.csv`,
      });

      resultTables.push({
        id: `res-area-units-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Area Unit Conversion Schedule — ${r.parcelName}`,
        columns: ['Unit', 'Symbol', 'Converted Absolute Area', 'Exact Relation'],
        rows: (Object.keys(AREA_UNIT_DEFS) as AreaConvertUnit[]).map((u) => {
          const def = AREA_UNIT_DEFS[u];
          const decimals =
            u === AreaConvertUnit.SQ_KILOMETRES || u === AreaConvertUnit.HECTARES || u === AreaConvertUnit.ACRES
              ? 6
              : 4;
          return [
            def.name,
            def.symbol,
            formatFixedClean(r.convertedAreas[u], decimals),
            def.exactRelation,
          ];
        }),
        landscapeRecommended: false,
        csvFilename: `${slug}-area-${idx + 1}-units.csv`,
      });

      if (r.vertices.length >= 3) {
        const closedLoopPts: ReportDiagramPoint[] = [
          ...r.vertices.map((v, vIdx) => ({
            station: v.pointId,
            easting: v.easting,
            northing: v.northing,
            isStart: vIdx === 0,
          })),
          {
            station: r.vertices[0].pointId,
            easting: r.vertices[0].easting,
            northing: r.vertices[0].northing,
            isEnd: true,
          },
        ];
        diagrams.push({
          title: `${prefix}Parcel Boundary Diagram — ${r.parcelName}`,
          subtitle: `${r.vertexCount} vertices · Area ${formatFixedClean(r.absoluteAreaSqMetres, 2)} m² (${formatFixedClean(
            r.convertedAreas[AreaConvertUnit.HECTARES],
            4
          )} ha) · Perimeter ${formatFixedClean(r.perimeterMetres, 2)} m`,
          unadjustedPoints: closedLoopPts,
          adjustedPoints: [],
          hasAdjustmentOverlay: false,
          totalSpanMetres: r.perimeterMetres,
          disclaimer: r.isTopologyValid
            ? 'Schematic closed parcel boundary plot for visual verification only — not a scaled legal survey plan.'
            : 'WARNING: Polygon topology contains self-intersection or degeneracy — boundary area does not represent a simple parcel.',
        });
      }

      factualSummaryPoints.push(
        `Area Computation "${r.parcelName}" (${r.vertexCount} vertices, ${r.orientationDescription}): Absolute Area = ${formatFixedClean(
          r.absoluteAreaSqMetres,
          4
        )} m² (${formatFixedClean(r.convertedAreas[AreaConvertUnit.HECTARES], 6)} ha, ${formatFixedClean(
          r.convertedAreas[AreaConvertUnit.ACRES],
          6
        )} ac), Signed Area = ${formatFixedClean(r.signedAreaSqMetres, 4)} m², Perimeter = ${formatFixedClean(
          r.perimeterMetres,
          4
        )} m${r.isTopologyValid ? '.' : ' [WARNING: TOPOLOGY INVALID].'}`
      );
    } else if (comp.type === 'HORIZONTAL_CURVE') {
      const r = comp.result;
      const inp = comp.input;
      const compLabel = (comp.title?.trim() || r.curveName).trim() || 'Simple Circular Curve';
      r.warnings.forEach((w) => warnings.push(`${compLabel}: ${w}`));

      const hasChainage = inp.referenceChainage !== undefined && inp.referenceChainage !== null && r.chainages !== null;
      const inputAngleDisplay =
        inp.angleFormat === AngleFormat.DMS && inp.intersectionAngleDms
          ? `${inp.intersectionAngleDms.degrees}° ${String(inp.intersectionAngleDms.minutes).padStart(2, '0')}' ${formatFixedClean(
              inp.intersectionAngleDms.seconds,
              REPORT_PRECISION_POLICY.dmsSecondsDecimals
            )}"`
          : `${formatFixedClean(
              inp.intersectionAngleDecimal ?? r.intersectionAngleDegrees,
              REPORT_PRECISION_POLICY.wcbDecimalDegreesDecimals
            )}°`;

      observationTables.push({
        id: `obs-curve-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Horizontal Curve Design Inputs — ${compLabel}`,
        columns: ['Input Parameter', 'Supplied Value', 'Format / Notes'],
        rows: [
          [
            'Curve Label / Alignment ID',
            compLabel,
            comp.title?.trim() ? 'Saved computation name' : 'Default curve label',
          ],
          [
            'Curve Radius (R)',
            formatFixedClean(inp.radius, REPORT_PRECISION_POLICY.distanceDecimals),
            'Metres (m) · User input',
          ],
          [
            'Angle Input Format',
            inp.angleFormat === AngleFormat.DMS ? "DMS (° ′ ″)" : 'Decimal Degrees (°)',
            'Original entry mode',
          ],
          [
            'Supplied Intersection Angle (Δ)',
            inputAngleDisplay,
            inp.angleFormat === AngleFormat.DMS
              ? `Equivalent: ${formatFixedClean(r.intersectionAngleDegrees, REPORT_PRECISION_POLICY.wcbDecimalDegreesDecimals)}°`
              : `Equivalent: ${formatDms(r.intersectionAngleDms, REPORT_PRECISION_POLICY.dmsSecondsDecimals)}`,
          ],
          [
            'Chainage Reference Station',
            hasChainage ? (inp.chainageReference ?? 'PI') : 'Omitted',
            hasChainage
              ? 'User-selected chainage station'
              : 'No reference chainage provided',
          ],
          [
            'Reference Chainage (m)',
            hasChainage && inp.referenceChainage !== null && inp.referenceChainage !== undefined
              ? formatFixedClean(inp.referenceChainage, REPORT_PRECISION_POLICY.distanceDecimals)
              : 'Not supplied',
            hasChainage && inp.referenceChainage !== null && inp.referenceChainage !== undefined
              ? `Sta. ${formatChainageStation(inp.referenceChainage, REPORT_PRECISION_POLICY.distanceDecimals)}`
              : 'Chainages omitted without fabrication',
          ],
          [
            'Record Timestamp',
            (comp.updatedAt ?? comp.createdAt).slice(0, 16).replace('T', ' '),
            comp.updatedAt && comp.updatedAt !== comp.createdAt
              ? `Created ${comp.createdAt.slice(0, 16).replace('T', ' ')}`
              : 'Initial saved computation',
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-curve-${idx + 1}-inputs.csv`,
      });

      resultTables.push({
        id: `res-curve-elements-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Calculated Simple Circular Curve Elements — ${compLabel}`,
        columns: ['Curve Element / Metric', 'Formula / Relation', 'Computed Value', 'Units / Status'],
        rows: [
          [
            'Curve Radius (R)',
            'R (user input)',
            formatFixedClean(r.radius, REPORT_PRECISION_POLICY.distanceDecimals),
            'm',
          ],
          [
            'Intersection Angle (Δ, Dec)',
            'Δ (°)',
            formatFixedClean(r.intersectionAngleDegrees, REPORT_PRECISION_POLICY.wcbDecimalDegreesDecimals),
            'degrees',
          ],
          [
            'Intersection Angle (Δ, DMS)',
            "Δ (D° M′ S″)",
            formatDms(r.intersectionAngleDms, REPORT_PRECISION_POLICY.dmsSecondsDecimals),
            'DMS',
          ],
          [
            'Tangent Length (T)',
            'R · tan(Δ/2)',
            formatFixedClean(r.tangentLength, REPORT_PRECISION_POLICY.distanceDecimals),
            'm',
          ],
          [
            'Curve Length (L)',
            'π · R · Δ / 180',
            formatFixedClean(r.curveLength, REPORT_PRECISION_POLICY.distanceDecimals),
            'm',
          ],
          [
            'Long Chord (LC)',
            '2R · sin(Δ/2)',
            formatFixedClean(r.longChord, REPORT_PRECISION_POLICY.distanceDecimals),
            'm',
          ],
          [
            'External Distance (E)',
            'R · [sec(Δ/2) − 1]',
            formatFixedClean(r.externalDistance, REPORT_PRECISION_POLICY.distanceDecimals),
            'm',
          ],
          [
            'Middle Ordinate (M)',
            'R · [1 − cos(Δ/2)]',
            formatFixedClean(r.middleOrdinate, REPORT_PRECISION_POLICY.distanceDecimals),
            'm',
          ],
          [
            'Tangent Excess (2T − L)',
            '(PI + T) − PT check',
            formatFixedClean(r.twoTangentMinusCurve, REPORT_PRECISION_POLICY.distanceDecimals),
            'm',
          ],
          [
            'Validation & Diagnostics',
            'R > 0 and 0° < Δ < 180°',
            r.warnings.length === 0
              ? 'VALID — No Warnings'
              : `VALID — ${r.warnings.length} Warning(s)`,
            r.warnings.length === 0
              ? 'Geometry & domain checks passed'
              : r.warnings.join(' | '),
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-curve-${idx + 1}-elements.csv`,
      });

      resultTables.push({
        id: `res-curve-chainages-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Station Chainages Schedule (PC · PI · PT) — ${compLabel}`,
        columns: ['Station / Check', 'Chainage (m)', 'Station Notation', 'Source / Verification'],
        rows: r.chainages
          ? [
              [
                'PC (Point of Curve)',
                formatFixedClean(r.chainages.pcChainage, REPORT_PRECISION_POLICY.distanceDecimals),
                formatChainageStation(r.chainages.pcChainage, REPORT_PRECISION_POLICY.distanceDecimals),
                r.chainages.referenceStation === 'PC'
                  ? 'User Reference Input'
                  : 'Computed (PI − T or PT − L)',
              ],
              [
                'PI (Point of Intersection)',
                formatFixedClean(r.chainages.piChainage, REPORT_PRECISION_POLICY.distanceDecimals),
                formatChainageStation(r.chainages.piChainage, REPORT_PRECISION_POLICY.distanceDecimals),
                r.chainages.referenceStation === 'PI'
                  ? 'User Reference Input'
                  : 'Computed (PC + T)',
              ],
              [
                'PT (Point of Tangent)',
                formatFixedClean(r.chainages.ptChainage, REPORT_PRECISION_POLICY.distanceDecimals),
                formatChainageStation(r.chainages.ptChainage, REPORT_PRECISION_POLICY.distanceDecimals),
                r.chainages.referenceStation === 'PT'
                  ? 'User Reference Input'
                  : 'Computed (PC + L)',
              ],
              [
                'Chainage Equation Check',
                formatFixedClean(r.chainages.ptChainage - (r.chainages.pcChainage + r.curveLength), 6),
                'PC + L = PT',
                r.chainages.chainageEquationVerified
                  ? 'VERIFIED (|residual| ≤ 1e-8 m)'
                  : 'CHECK DISCREPANCY',
              ],
            ]
          : [
              [
                'PC / PI / PT Chainages',
                'Unavailable',
                'Not supplied',
                'Optional reference chainage omitted; station chainages were not fabricated.',
              ],
            ],
        landscapeRecommended: false,
        csvFilename: `${slug}-curve-${idx + 1}-chainages.csv`,
      });

      diagrams.push({
        title: `${prefix}Horizontal Curve Geometry Diagram — ${compLabel}`,
        subtitle: `R = ${formatFixedClean(r.radius, 4)} m · Δ = ${formatDms(r.intersectionAngleDms, 2)} (${formatFixedClean(r.intersectionAngleDegrees, 4)}°) · T = ${formatFixedClean(r.tangentLength, 4)} m · L = ${formatFixedClean(r.curveLength, 4)} m`,
        unadjustedPoints: [],
        adjustedPoints: [],
        hasAdjustmentOverlay: false,
        totalSpanMetres: r.longChord,
        disclaimer:
          r.externalDistance > 1.75 * r.radius
            ? 'Proportional horizontal circular curve diagram (PI apex clamped vertically for legibility on wide Δ); local alignment frame — not a scaled legal survey plan.'
            : 'Proportional horizontal circular curve diagram plotted from actual R and Δ in local alignment frame — not a scaled legal survey plan.',
        horizontalCurveGeometry: r,
      });

      const chainageSummary = r.chainages
        ? `PC = ${formatFixedClean(r.chainages.pcChainage, 4)} m (${formatChainageStation(
            r.chainages.pcChainage,
            4
          )}), PI = ${formatFixedClean(r.chainages.piChainage, 4)} m, PT = ${formatFixedClean(
            r.chainages.ptChainage,
            4
          )} m (${r.chainages.chainageEquationVerified ? 'PC + L = PT verified' : 'check equation'})`
        : 'Station chainages unavailable (optional reference chainage omitted)';

      factualSummaryPoints.push(
        `Horizontal Curve "${compLabel}": R = ${formatFixedClean(
          r.radius,
          4
        )} m, Δ = ${formatDms(r.intersectionAngleDms, 2)} (${formatFixedClean(
          r.intersectionAngleDegrees,
          6
        )}°), T = ${formatFixedClean(r.tangentLength, 4)} m, L = ${formatFixedClean(
          r.curveLength,
          4
        )} m, LC = ${formatFixedClean(r.longChord, 4)} m, E = ${formatFixedClean(
          r.externalDistance,
          4
        )} m, M = ${formatFixedClean(r.middleOrdinate, 4)} m. ${chainageSummary}. Validation: ${
          r.warnings.length === 0 ? 'Valid (0 warnings)' : `Valid (${r.warnings.length} engineering warning(s))`
        }.`
      );
    } else if (comp.type === 'LEVELLING') {
      const r = comp.result;
      const inp = comp.input;
      const compLabel = computationDisplayTitle(comp);
      const unitSym = r.unit === LevellingUnit.FEET ? 'ft' : 'm';
      const methodLabel =
        r.method === LevellingMethod.RISE_AND_FALL ? 'Rise and Fall' : 'Height of Instrument (HI)';

      const seenWarnMsgs = new Set<string>();
      r.warnings.forEach((w) => {
        const msg = `${compLabel} [${w.code}]: ${w.message}`;
        seenWarnMsgs.add(w.code);
        warnings.push(msg);
      });
      if (r.adjustment) {
        r.adjustment.warnings.forEach((w) => {
          warnings.push(`${compLabel} Adjustment [${w.code}]: ${w.message}`);
        });
      }

      const plottedPtsCount = r.points.filter(
        (pt) => typeof pt.cumulativeDistance === 'number' && Number.isFinite(pt.cumulativeDistance)
      ).length;
      if (plottedPtsCount < 2) {
        warnings.push(
          `${compLabel}: Fewer than 2 ground points have valid cumulative chainages; longitudinal levelling profile diagram is unavailable without fabricating chainages.`
        );
      }
      if (r.closure.isClosedRun && r.closure.closureStatus === LevellingClosureStatus.TOLERANCE_NOT_SPECIFIED && !seenWarnMsgs.has('TOLERANCE_NOT_SPECIFIED')) {
        warnings.push(
          `${compLabel}: Closed levelling run has no allowable misclosure specification; tolerance compliance is not claimed.`
        );
      }

      const adjByPointIndex = new Map<number, (typeof r.points extends Array<infer _> ? never : never) | NonNullable<typeof r.adjustment>['points'][number]>();
      if (r.adjustment) {
        for (const ap of r.adjustment.points) {
          adjByPointIndex.set(ap.pointIndex, ap);
        }
      }

      const totalLengthDisplay =
        r.totalComputedDistance !== null
          ? formatFixedClean(r.totalComputedDistance, 3)
          : r.totalLevellingLength !== null
            ? formatFixedClean(r.totalLevellingLength, 3)
            : 'Not supplied';
      const totalLengthCsv = exactCsvNumber(r.totalComputedDistance ?? r.totalLevellingLength);

      const recordTimestamp = (comp.updatedAt ?? comp.createdAt).slice(0, 19).replace('T', ' ');
      const closureStatusDisplay = levellingClosureStatusText(r.closure.closureStatus);

      // Section D Table 1: Computation Overview & Control Parameters
      observationTables.push({
        id: `obs-lev-overview-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Levelling Computation Overview & Control Parameters — ${compLabel}`,
        columns: ['Parameter', 'Value', 'Units / Notes'],
        rows: [
          ['Run Name / Computation Title', compLabel, comp.title?.trim() ? 'Saved computation name' : 'Run identifier'],
          ['Computation Method', methodLabel, r.method === LevellingMethod.HI ? 'HI = RL + BS' : 'Diff = Prev − Curr'],
          ['Linear Units', r.unit === LevellingUnit.FEET ? 'Feet (ft)' : 'Metres (m)', unitSym],
          ['Starting Benchmark ID', r.benchmarkId, r.benchmarkDescription?.trim() || 'Not specified'],
          ['Starting Reduced Level (RL)', formatFixedClean(r.startingRl, 4), `${unitSym} · Fixed control`],
          [
            'Closing Benchmark ID',
            inp.closingBenchmarkId?.trim() ? inp.closingBenchmarkId.trim() : 'Not supplied',
            r.closure.isClosedRun ? 'Closing control station' : 'Open run',
          ],
          [
            'Known Closing RL',
            r.closure.knownClosingRl !== null ? formatFixedClean(r.closure.knownClosingRl, 4) : 'Not supplied',
            r.closure.knownClosingRl !== null ? `${unitSym} · Control benchmark` : 'Open levelling run',
          ],
          ['Computed Closing RL (Unadjusted)', formatFixedClean(r.closure.computedClosingRl, 4), unitSym],
          ['Setup / Ground Point / Obs. Counts', `${r.setupCount} setups · ${r.groundPointCount} points · ${r.observationCount} obs.`, 'Unified turning points'],
          ['Total Levelling Length / Chainage Span', totalLengthDisplay, r.totalComputedDistance !== null || r.totalLevellingLength !== null ? unitSym : 'Omitted without fabrication'],
          ['Arithmetic Check Status', r.arithmeticCheck.passed ? 'PASSED' : 'FAILED', r.arithmeticCheck.primaryCheckFormula],
          ['Closure Status', closureStatusDisplay, r.closure.isClosedRun ? 'Closed run evaluation' : 'No closing RL supplied'],
          ['Record Timestamp', recordTimestamp, comp.updatedAt && comp.updatedAt !== comp.createdAt ? `Updated from ${comp.createdAt.slice(0, 16).replace('T', ' ')}` : 'Saved computation'],
        ],
        csvRows: [
          ['Run Name / Computation Title', compLabel, comp.title?.trim() ? 'Saved computation name' : 'Run identifier'],
          ['Computation Method', methodLabel, r.method === LevellingMethod.HI ? 'HI = RL + BS' : 'Diff = Prev - Curr'],
          ['Linear Units', r.unit === LevellingUnit.FEET ? 'Feet (ft)' : 'Metres (m)', unitSym],
          ['Starting Benchmark ID', r.benchmarkId, r.benchmarkDescription?.trim() ?? ''],
          ['Starting Reduced Level (RL)', exactCsvNumber(r.startingRl), unitSym],
          ['Closing Benchmark ID', inp.closingBenchmarkId?.trim() ?? '', r.closure.isClosedRun ? 'Closing control station' : 'Open run'],
          ['Known Closing RL', exactCsvNumber(r.closure.knownClosingRl), r.closure.knownClosingRl !== null ? unitSym : ''],
          ['Computed Closing RL (Unadjusted)', exactCsvNumber(r.closure.computedClosingRl), unitSym],
          ['Setup / Ground Point / Obs. Counts', `${r.setupCount} / ${r.groundPointCount} / ${r.observationCount}`, 'Unified turning points'],
          ['Total Levelling Length / Chainage Span', totalLengthCsv, totalLengthCsv ? unitSym : ''],
          ['Arithmetic Check Status', r.arithmeticCheck.passed ? 'PASSED' : 'FAILED', r.arithmeticCheck.primaryCheckFormula],
          ['Closure Status', closureStatusDisplay, r.closure.isClosedRun ? 'Closed run evaluation' : 'Open run'],
          ['Record Timestamp', recordTimestamp, comp.createdAt],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-lev-${idx + 1}-overview.csv`,
      });

      // Section D Table 2: Complete Levelling Field Book (Unified Turning Points & Setup Boundaries)
      observationTables.push({
        id: `obs-lev-fieldbook-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Levelling Field Book & Observations — ${compLabel}`,
        columns: [
          'Setup(s)',
          'Point ID',
          'Role',
          'Description',
          `BS (${unitSym})`,
          `IS (${unitSym})`,
          `FS (${unitSym})`,
          `HI (${unitSym})`,
          `Rise (${unitSym})`,
          `Fall (${unitSym})`,
          `Unadj. RL (${unitSym})`,
          `Chainage (${unitSym})`,
          `Sight Dist (${unitSym})`,
          'Remarks',
        ],
        rows: r.points.map((pt) => {
          const role = levellingPointRole(pt);
          const remarkParts: string[] = [];
          if (pt.isStartingBenchmark) remarkParts.push('Starting Benchmark');
          else if (pt.isTurningPoint) remarkParts.push(`TP (${pt.setupIds[0]} -> ${pt.setupIds[1]})`);
          else if (pt.isClosingPoint) remarkParts.push('Closing Point');
          else remarkParts.push('Intermediate Sight');
          return [
            pt.setupIds.join(' → '),
            pt.pointId,
            role,
            pt.description?.trim() ? pt.description.trim() : '—',
            pt.backSightReading !== null ? formatFixedClean(pt.backSightReading, 3) : '—',
            pt.intermediateSightReading !== null ? formatFixedClean(pt.intermediateSightReading, 3) : '—',
            pt.foreSightReading !== null ? formatFixedClean(pt.foreSightReading, 3) : '—',
            pt.heightOfInstrument !== null ? formatFixedClean(pt.heightOfInstrument, 4) : '—',
            pt.rise !== null ? formatFixedClean(pt.rise, 3) : '—',
            pt.fall !== null ? formatFixedClean(pt.fall, 3) : '—',
            formatFixedClean(pt.reducedLevel, 4),
            pt.cumulativeDistance !== null ? formatFixedClean(pt.cumulativeDistance, 3) : '—',
            pt.sightDistance !== null ? formatFixedClean(pt.sightDistance, 3) : '—',
            remarkParts.join('; '),
          ];
        }),
        csvRows: r.points.map((pt) => {
          const role = levellingPointRole(pt);
          const remark = pt.isStartingBenchmark
            ? 'Starting Benchmark'
            : pt.isTurningPoint
              ? `TP (${pt.setupIds[0]} -> ${pt.setupIds[1]})`
              : pt.isClosingPoint
                ? 'Closing Point'
                : 'Intermediate Sight';
          return [
            pt.setupIds.join(' -> '),
            pt.pointId,
            role,
            pt.description?.trim() ?? '',
            exactCsvNumber(pt.backSightReading),
            exactCsvNumber(pt.intermediateSightReading),
            exactCsvNumber(pt.foreSightReading),
            exactCsvNumber(pt.heightOfInstrument),
            exactCsvNumber(pt.rise),
            exactCsvNumber(pt.fall),
            exactCsvNumber(pt.reducedLevel),
            exactCsvNumber(pt.cumulativeDistance),
            exactCsvNumber(pt.sightDistance),
            remark,
          ];
        }),
        landscapeRecommended: true,
        csvFilename: `${slug}-lev-${idx + 1}-fieldbook.csv`,
      });

      // Section E Table 1: Reduced Level Schedule
      resultTables.push({
        id: `res-lev-rl-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Reduced Level Schedule — ${compLabel}`,
        columns: [
          'Point ID',
          'Role',
          `Chainage (${unitSym})`,
          `Unadjusted RL (${unitSym})`,
          `Correction (${unitSym})`,
          `Adjusted RL (${unitSym})`,
        ],
        rows: r.points.map((pt) => {
          const adj = adjByPointIndex.get(pt.pointIndex);
          return [
            pt.pointId,
            levellingPointRole(pt),
            pt.cumulativeDistance !== null ? formatFixedClean(pt.cumulativeDistance, 3) : '—',
            formatFixedClean(pt.reducedLevel, 4),
            adj ? formatSignedFixed(adj.correction, 4) : '—',
            adj ? formatFixedClean(adj.adjustedRl, 4) : '—',
          ];
        }),
        csvRows: r.points.map((pt) => {
          const adj = adjByPointIndex.get(pt.pointIndex);
          return [
            pt.pointId,
            levellingPointRole(pt),
            exactCsvNumber(pt.cumulativeDistance),
            exactCsvNumber(pt.reducedLevel),
            adj ? exactCsvNumber(adj.correction) : '',
            adj ? exactCsvNumber(adj.adjustedRl) : '',
          ];
        }),
        landscapeRecommended: false,
        csvFilename: `${slug}-lev-${idx + 1}-rl-schedule.csv`,
      });

      // Section E Table 2: Arithmetic Checks & Closure Evaluation Summary
      const ac = r.arithmeticCheck;
      const cl = r.closure;
      const checksDisplayRows: string[][] = [
        ['Sum of Back Sights (ΣBS)', formatFixedClean(ac.sumBackSights, 4), 'Σ BS readings', unitSym],
        ['Sum of Fore Sights (ΣFS)', formatFixedClean(ac.sumForeSights, 4), 'Σ FS readings', unitSym],
        ['ΣBS − ΣFS', formatSignedFixed(ac.bsMinusFs, 4), 'ΣBS − ΣFS', unitSym],
      ];
      const checksCsvRows: string[][] = [
        ['Sum of Back Sights (ΣBS)', exactCsvNumber(ac.sumBackSights), 'Σ BS readings', unitSym],
        ['Sum of Fore Sights (ΣFS)', exactCsvNumber(ac.sumForeSights), 'Σ FS readings', unitSym],
        ['ΣBS − ΣFS', exactCsvNumber(ac.bsMinusFs), 'ΣBS − ΣFS', unitSym],
      ];

      if (ac.sumRises !== null && ac.sumFalls !== null && ac.riseMinusFall !== null) {
        checksDisplayRows.push(
          ['Sum of Rises (ΣRise)', formatFixedClean(ac.sumRises, 4), 'Σ Rise', unitSym],
          ['Sum of Falls (ΣFall)', formatFixedClean(ac.sumFalls, 4), 'Σ Fall', unitSym],
          ['ΣRise − ΣFall', formatSignedFixed(ac.riseMinusFall, 4), 'ΣRise − ΣFall', unitSym]
        );
        checksCsvRows.push(
          ['Sum of Rises (ΣRise)', exactCsvNumber(ac.sumRises), 'Σ Rise', unitSym],
          ['Sum of Falls (ΣFall)', exactCsvNumber(ac.sumFalls), 'Σ Fall', unitSym],
          ['ΣRise − ΣFall', exactCsvNumber(ac.riseMinusFall), 'ΣRise − ΣFall', unitSym]
        );
      }

      checksDisplayRows.push(
        ['First RL', formatFixedClean(ac.firstRl, 4), `Benchmark ${r.benchmarkId}`, unitSym],
        ['Last RL', formatFixedClean(ac.lastRl, 4), `Closing station`, unitSym],
        ['Last RL − First RL', formatSignedFixed(ac.rlDifference, 4), 'Last RL − First RL', unitSym],
        [
          'Arithmetic Residual',
          formatFixedClean(ac.residual, 6),
          ac.primaryCheckFormula,
          ac.passed ? `PASS (tol ${formatFixedClean(ac.tolerance, 6)})` : `FAIL (tol ${formatFixedClean(ac.tolerance, 6)})`,
        ],
        ['Arithmetic Check Status', ac.passed ? 'PASSED' : 'FAILED', `Tolerance ${ac.tolerance}`, `${r.setupCount} setup(s) verified`],
        ['Computed Closing RL', formatFixedClean(cl.computedClosingRl, 4), 'Last unadjusted RL', unitSym],
        [
          'Known Closing RL',
          cl.knownClosingRl !== null ? formatFixedClean(cl.knownClosingRl, 4) : 'Not supplied',
          inp.closingBenchmarkId?.trim() || 'Closing control',
          cl.knownClosingRl !== null ? unitSym : 'Open levelling run',
        ],
        [
          'Closing Error (Computed − Known)',
          cl.closingError !== null ? formatSignedFixed(cl.closingError, 4) : 'Not applicable',
          'Computed Closing RL − Known Closing RL',
          cl.closingError !== null ? unitSym : 'Open run (no known closing RL)',
        ],
        [
          'Absolute Misclosure',
          cl.absoluteMisclosure !== null ? formatFixedClean(cl.absoluteMisclosure, 4) : 'Not applicable',
          '|Computed − Known|',
          cl.absoluteMisclosure !== null ? unitSym : 'Open run',
        ],
        [
          'Allowable Misclosure Limit',
          cl.allowableMisclosure !== null ? formatFixedClean(cl.allowableMisclosure, 4) : 'Not specified',
          cl.formulaDescription ?? 'No allowable tolerance formula supplied',
          cl.parametersUsed ?? (cl.isClosedRun ? 'Tolerance compliance not evaluated' : 'Open run'),
        ],
        [
          'Closure Evaluation Status',
          closureStatusDisplay,
          cl.isWithinTolerance === null ? 'No tolerance standard supplied' : cl.isWithinTolerance ? 'Within allowable limit' : 'Exceeds allowable limit',
          cl.closureStatus,
        ]
      );

      checksCsvRows.push(
        ['First RL', exactCsvNumber(ac.firstRl), `Benchmark ${r.benchmarkId}`, unitSym],
        ['Last RL', exactCsvNumber(ac.lastRl), 'Closing station', unitSym],
        ['Last RL − First RL', exactCsvNumber(ac.rlDifference), 'Last RL − First RL', unitSym],
        ['Arithmetic Residual', exactCsvNumber(ac.residual), ac.primaryCheckFormula, ac.passed ? 'PASS' : 'FAIL'],
        ['Arithmetic Check Status', ac.passed ? 'PASSED' : 'FAILED', exactCsvNumber(ac.tolerance), `${r.setupCount} setup(s)`],
        ['Computed Closing RL', exactCsvNumber(cl.computedClosingRl), 'Last unadjusted RL', unitSym],
        ['Known Closing RL', exactCsvNumber(cl.knownClosingRl), inp.closingBenchmarkId?.trim() ?? '', cl.knownClosingRl !== null ? unitSym : ''],
        ['Closing Error (Computed − Known)', exactCsvNumber(cl.closingError), 'Computed Closing RL - Known Closing RL', cl.closingError !== null ? unitSym : ''],
        ['Absolute Misclosure', exactCsvNumber(cl.absoluteMisclosure), '|Computed - Known|', cl.absoluteMisclosure !== null ? unitSym : ''],
        ['Allowable Misclosure Limit', exactCsvNumber(cl.allowableMisclosure), cl.formulaDescription ?? '', cl.parametersUsed ?? ''],
        ['Closure Evaluation Status', closureStatusDisplay, cl.isWithinTolerance === null ? '' : String(cl.isWithinTolerance), cl.closureStatus]
      );

      resultTables.push({
        id: `res-lev-checks-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Arithmetic Checks & Closure Evaluation — ${compLabel}`,
        columns: ['Check / Parameter', 'Value', 'Reference / Formula', 'Units / Status'],
        rows: checksDisplayRows,
        csvRows: checksCsvRows,
        landscapeRecommended: false,
        csvFilename: `${slug}-lev-${idx + 1}-checks-closure.csv`,
      });

      // Section F: Arithmetic/Closure Metrics + Adjustment Details (or explicit unadjusted notice)
      adjustmentSummaryMetrics.push(
        {
          label: `${prefix}Levelling Method`,
          value: methodLabel,
        },
        {
          label: `${prefix}Arithmetic Check`,
          value: `${ac.passed ? 'PASSED' : 'FAILED'} (res. ${formatFixedClean(ac.residual, 6)} ${unitSym})`,
        },
        {
          label: `${prefix}Closure Status`,
          value: closureStatusDisplay,
        },
        {
          label: `${prefix}Closing Error / Misclosure`,
          value:
            cl.closingError !== null && cl.absoluteMisclosure !== null
              ? `${formatSignedFixed(cl.closingError, 4)} ${unitSym} (|e| = ${formatFixedClean(cl.absoluteMisclosure, 4)} ${unitSym})`
              : 'Open Run (No Known Closing RL)',
        }
      );

      if (r.adjustment) {
        const adj = r.adjustment;
        const adjMethodLabel =
          adj.method === LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
            ? 'Proportional to Cumulative Distance'
            : 'Equal Station Distribution';
        adjustmentSummaryMetrics.push(
          {
            label: `${prefix}Adjustment Method`,
            value: adjMethodLabel,
          },
          {
            label: `${prefix}Total Correction`,
            value: `${formatSignedFixed(adj.totalCorrection, 4)} ${unitSym}`,
          },
          {
            label: `${prefix}Adjustment Basis`,
            value:
              adj.totalDistanceUsed !== null
                ? `Total Distance ${formatFixedClean(adj.totalDistanceUsed, 3)} ${unitSym}`
                : `${adj.setupCountUsed} instrument setup(s)`,
          },
          {
            label: `${prefix}Adjusted Closing RL`,
            value: `${formatFixedClean(adj.adjustedClosingRl, 4)} ${unitSym} (res. ${formatFixedClean(adj.residualAfterAdjustment, 6)}, ${adj.adjustmentVerified ? 'VERIFIED' : 'CHECK'})`,
          }
        );

        adjustmentTables.push({
          id: `adj-lev-${idx}`,
          sectionCode: 'F',
          caption: `${prefix}Levelling Adjustment Schedule (${adjMethodLabel}) — ${compLabel}`,
          columns: [
            'Point ID',
            'Role',
            `Chainage (${unitSym})`,
            'Weight Factor',
            `Unadjusted RL (${unitSym})`,
            `Correction (${unitSym})`,
            `Adjusted RL (${unitSym})`,
          ],
          rows: adj.points.map((ap) => {
            const srcPt = r.points[ap.pointIndex];
            const role = srcPt ? levellingPointRole(srcPt) : ap.isTurningPoint ? 'TP' : 'Pt';
            return [
              ap.pointId,
              role,
              ap.cumulativeDistance !== null ? formatFixedClean(ap.cumulativeDistance, 3) : '—',
              formatFixedClean(ap.stationWeightFactor, 6),
              formatFixedClean(ap.unadjustedRl, 4),
              formatSignedFixed(ap.correction, 4),
              formatFixedClean(ap.adjustedRl, 4),
            ];
          }),
          csvRows: adj.points.map((ap) => {
            const srcPt = r.points[ap.pointIndex];
            const role = srcPt ? levellingPointRole(srcPt) : ap.isTurningPoint ? 'TP' : 'Pt';
            return [
              ap.pointId,
              role,
              exactCsvNumber(ap.cumulativeDistance),
              exactCsvNumber(ap.stationWeightFactor),
              exactCsvNumber(ap.unadjustedRl),
              exactCsvNumber(ap.correction),
              exactCsvNumber(ap.adjustedRl),
            ];
          }),
          landscapeRecommended: true,
          csvFilename: `${slug}-lev-${idx + 1}-adjustment.csv`,
        });
      } else {
        adjustmentSummaryMetrics.push({
          label: `${prefix}Adjustment Status`,
          value: 'Adjustment was not applied',
        });
      }

      // Section G: Longitudinal Levelling Profile Diagram Data
      diagrams.push({
        title: `${prefix}Longitudinal Levelling Profile — ${compLabel}`,
        subtitle: `${methodLabel} · ${plottedPtsCount} of ${r.points.length} stations with valid chainages (${unitSym})${
          r.adjustment ? ' · Unadjusted vs. Adjusted RL' : ' · Unadjusted RL'
        }`,
        unadjustedPoints: [],
        adjustedPoints: [],
        hasAdjustmentOverlay: Boolean(r.adjustment),
        totalSpanMetres: r.totalComputedDistance ?? r.totalLevellingLength ?? 0,
        disclaimer:
          plottedPtsCount >= 2
            ? 'Longitudinal elevation profile plotted strictly from actual point chainages and computed Reduced Levels — missing chainages are never fabricated.'
            : 'Longitudinal levelling profile unavailable: fewer than 2 ground points have valid cumulative chainages. Missing chainages are never fabricated.',
        levellingResult: r,
      });

      const closureFactText = !cl.isClosedRun
        ? `Open run (no known closing RL supplied); unadjusted closing RL = ${formatFixedClean(cl.computedClosingRl, 4)} ${unitSym}`
        : `Known closing RL = ${formatFixedClean(cl.knownClosingRl!, 4)} ${unitSym}, computed = ${formatFixedClean(
            cl.computedClosingRl,
            4
          )} ${unitSym}, closing error = ${formatSignedFixed(cl.closingError!, 4)} ${unitSym}, status = ${closureStatusDisplay}`;

      const adjFactText = r.adjustment
        ? `Adjusted via ${
            r.adjustment.method === LevellingAdjustmentMethod.PROPORTIONAL_DISTANCE
              ? 'Proportional to Cumulative Distance'
              : 'Equal Station Distribution'
          } (total correction ${formatSignedFixed(r.adjustment.totalCorrection, 4)} ${unitSym}, adjusted closing RL = ${formatFixedClean(
            r.adjustment.adjustedClosingRl,
            4
          )} ${unitSym}, residual = ${formatFixedClean(r.adjustment.residualAfterAdjustment, 6)} ${unitSym}, ${
            r.adjustment.adjustmentVerified ? 'verified' : 'unverified'
          })`
        : 'Adjustment was not applied';

      factualSummaryPoints.push(
        `Levelling "${compLabel}" (${methodLabel}, ${r.setupCount} setups, ${r.groundPointCount} unified points): Starting BM ${r.benchmarkId} RL = ${formatFixedClean(
          r.startingRl,
          4
        )} ${unitSym}, arithmetic check ${ac.passed ? 'PASSED' : 'FAILED'} (residual ${formatFixedClean(
          ac.residual,
          6
        )} ${unitSym}). ${closureFactText}. ${adjFactText}.`
      );
    } else if (comp.type === 'SETTING_OUT') {
      const r = comp.result;
      const compLabel = computationDisplayTitle(comp);
      const polarMeta = extractSettingOutInputPolarMeta(comp);
      const hasElev =
        comp.stationElevation !== null &&
        comp.stationElevation !== undefined &&
        Number.isFinite(comp.stationElevation);
      const recordTimestamp = (comp.updatedAt ?? comp.createdAt).slice(0, 19).replace('T', ' ');

      r.warnings.forEach((w) => {
        warnings.push(`${compLabel} [${w.code}]: ${w.message}`);
      });

      const inputDisplayRows: string[][] = [
        ['Computation Name', compLabel, comp.title?.trim() ? 'Saved computation name' : 'Default identifier'],
        [
          'Computation Mode',
          settingOutModeLabel(comp.uiMode),
          r.mode === SettingOutMode.COORDINATE_INVERSE ? 'Coordinate inverse join' : 'Polar forward projection',
        ],
        [
          'Occupied Station ID',
          r.station.stationId,
          r.station.description?.trim() ? r.station.description.trim() : 'Occupied station',
        ],
        ['Station Easting (E)', formatFixedClean(r.station.easting, 4), 'm · Entered Easting'],
        ['Station Northing (N)', formatFixedClean(r.station.northing, 4), 'm · Entered Northing'],
        [
          'Station Elevation (Optional)',
          hasElev ? formatFixedClean(comp.stationElevation!, 4) : 'Not supplied',
          hasElev ? 'm · Reference only (2D planar math)' : 'Optional field omitted',
        ],
        [
          'Target Point ID',
          r.target.pointId,
          r.target.description?.trim() ? r.target.description.trim() : 'Design / stakeout point',
        ],
      ];

      const inputCsvRows: string[][] = [
        ['Computation Name', compLabel, comp.title?.trim() ? 'Saved computation name' : 'Default identifier'],
        ['Computation Mode', settingOutModeLabel(comp.uiMode), comp.uiMode],
        ['Occupied Station ID', r.station.stationId, r.station.description?.trim() ?? ''],
        ['Station Easting (E)', exactCsvNumber(r.station.easting), 'm'],
        ['Station Northing (N)', exactCsvNumber(r.station.northing), 'm'],
        ['Station Elevation (Optional)', hasElev ? exactCsvNumber(comp.stationElevation) : '', hasElev ? 'm' : ''],
        ['Target Point ID', r.target.pointId, r.target.description?.trim() ?? ''],
      ];

      if ('horizontalDistance' in comp.input) {
        inputDisplayRows.push(
          [
            'Entered Stakeout Bearing',
            polarMeta.inputBearingDisplay ?? 'Not supplied',
            polarMeta.inputAngleFormatLabel ?? 'WCB clockwise from North',
          ],
          [
            'Entered Horizontal Distance',
            formatFixedClean(comp.input.horizontalDistance, 4),
            'm · Horizontal stakeout distance',
          ]
        );
        inputCsvRows.push(
          ['Entered Stakeout Bearing', exactCsvNumber(polarMeta.inputBearingDecimal), polarMeta.inputBearingDisplay ?? ''],
          ['Entered Horizontal Distance', exactCsvNumber(comp.input.horizontalDistance), 'm']
        );
      } else {
        inputDisplayRows.push(
          ['Entered Target Easting (E)', formatFixedClean(r.target.easting, 4), 'm · Entered design coordinate'],
          ['Entered Target Northing (N)', formatFixedClean(r.target.northing, 4), 'm · Entered design coordinate']
        );
        inputCsvRows.push(
          ['Entered Target Easting (E)', exactCsvNumber(r.target.easting), 'm'],
          ['Entered Target Northing (N)', exactCsvNumber(r.target.northing), 'm']
        );
      }

      inputDisplayRows.push([
        'Orientation Method',
        settingOutOrientationLabel(r.orientationMode),
        r.isOrientationSupplied ? 'Instrument backsight / azimuth reference' : 'Unoriented stakeout',
      ]);
      inputCsvRows.push([
        'Orientation Method',
        settingOutOrientationLabel(r.orientationMode),
        r.orientationMode,
      ]);

      if (r.backsightPoint) {
        const bsId = r.backsightPoint.pointId || 'BS';
        inputDisplayRows.push(
          [
            'Backsight Point ID',
            bsId,
            r.backsightPoint.description?.trim() || 'Backsight control monument',
          ],
          ['Backsight Easting (E)', formatFixedClean(r.backsightPoint.easting, 4), 'm · Control coordinate'],
          ['Backsight Northing (N)', formatFixedClean(r.backsightPoint.northing, 4), 'm · Control coordinate']
        );
        inputCsvRows.push(
          ['Backsight Point ID', bsId, r.backsightPoint.description?.trim() ?? ''],
          ['Backsight Easting (E)', exactCsvNumber(r.backsightPoint.easting), 'm'],
          ['Backsight Northing (N)', exactCsvNumber(r.backsightPoint.northing), 'm']
        );
      } else if (r.orientationBearingDegrees !== null && r.orientationBearingDms) {
        inputDisplayRows.push([
          'Entered Reference Bearing',
          `${formatFixedClean(r.orientationBearingDegrees, 6)}° (${formatDms(r.orientationBearingDms, 2)})`,
          'Known WCB orientation',
        ]);
        inputCsvRows.push([
          'Entered Reference Bearing',
          exactCsvNumber(r.orientationBearingDegrees),
          formatDms(r.orientationBearingDms, 2),
        ]);
      }

      inputDisplayRows.push(
        ['Field Notes', comp.notes?.trim() ? comp.notes.trim() : 'Not specified', 'User-recorded remarks'],
        [
          'Record Timestamp',
          recordTimestamp,
          comp.updatedAt && comp.updatedAt !== comp.createdAt
            ? `Updated from ${comp.createdAt.slice(0, 16).replace('T', ' ')}`
            : 'Saved computation',
        ]
      );
      inputCsvRows.push(
        ['Field Notes', comp.notes?.trim() ?? '', ''],
        ['Record Timestamp', recordTimestamp, comp.createdAt]
      );

      observationTables.push({
        id: `obs-so-inputs-${idx}`,
        sectionCode: 'D',
        caption: `${prefix}Setting-Out Raw Inputs & Station Setup — ${compLabel}`,
        columns: ['Input Parameter', 'Entered Value', 'Details / Units'],
        rows: inputDisplayRows,
        csvRows: inputCsvRows,
        landscapeRecommended: false,
        csvFilename: `${slug}-setting-out-${idx + 1}-inputs.csv`,
      });

      const targetWcbDecDisplay =
        r.isTargetBearingDefined && r.targetBearingDegrees !== null
          ? `${formatFixedClean(r.targetBearingDegrees, 6)}°`
          : 'Undefined (Coincident Point)';
      const targetWcbDmsDisplay =
        r.isTargetBearingDefined && r.targetBearingDms
          ? formatDms(r.targetBearingDms, 2)
          : 'Undefined (Coincident Point)';
      const targetQbDisplay = r.targetQb
        ? formatQbDms(r.targetQb, 2)
        : 'Undefined (Coincident Point)';

      const orientBrgDisplay =
        r.isOrientationSupplied && r.orientationBearingDegrees !== null && r.orientationBearingDms
          ? `${formatFixedClean(r.orientationBearingDegrees, 6)}° (${formatDms(r.orientationBearingDms, 2)})`
          : 'Not supplied';

      const cwTurnDisplay = r.turn
        ? `${formatFixedClean(r.turn.clockwiseTurnDegrees, 6)}° (${formatDms(r.turn.clockwiseTurnDms, 2)})`
        : r.isOrientationSupplied && r.isCoincidentZeroDistance
        ? 'Undefined (Coincident Point)'
        : 'Not supplied';
      const ccwTurnDisplay = r.turn
        ? `${formatFixedClean(r.turn.counterclockwiseTurnDegrees, 6)}° (${formatDms(r.turn.counterclockwiseTurnDms, 2)})`
        : r.isOrientationSupplied && r.isCoincidentZeroDistance
        ? 'Undefined (Coincident Point)'
        : 'Not supplied';
      const shortestTurnDisplay = r.turn
        ? `${settingOutTurnDirectionLabel(r.turn.shortestTurnDirection)} · ${formatFixedClean(
            r.turn.shortestTurnDegrees,
            6
          )}° (${formatDms(r.turn.shortestTurnDms, 2)})`
        : r.isOrientationSupplied && r.isCoincidentZeroDistance
        ? 'Undefined (Coincident Point)'
        : 'Not supplied';

      const resultDisplayRows: string[][] = [
        ['ΔE (Target − Station)', `${formatSignedFixed(r.deltaE, 4)} m`, 'D × sin(WCB) or E_t − E_s'],
        ['ΔN (Target − Station)', `${formatSignedFixed(r.deltaN, 4)} m`, 'D × cos(WCB) or N_t − N_s'],
        ['Horizontal Distance (D)', `${formatFixedClean(r.horizontalDistance, 4)} m`, '√(ΔE² + ΔN²)'],
        ['Target WCB (Decimal)', targetWcbDecDisplay, r.isTargetBearingDefined ? 'degrees clockwise from North' : 'D = 0 m'],
        ['Target WCB (DMS)', targetWcbDmsDisplay, r.isTargetBearingDefined ? "D° M′ S″" : 'D = 0 m'],
        ['Quadrantal Bearing (QB)', targetQbDisplay, r.direction.quadrantLabel],
        ['Direction / Quadrant', r.direction.quadrantLabel, r.direction.cardinalAxis ? `Cardinal axis ${r.direction.cardinalAxis}` : 'Quadrant classification'],
        [
          r.mode === SettingOutMode.POLAR_FORWARD ? 'Calculated Target Easting (E)' : 'Target Easting (E)',
          `${formatFixedClean(r.target.easting, 4)} m`,
          r.mode === SettingOutMode.POLAR_FORWARD ? 'E_station + ΔE' : 'Validated target coordinate',
        ],
        [
          r.mode === SettingOutMode.POLAR_FORWARD ? 'Calculated Target Northing (N)' : 'Target Northing (N)',
          `${formatFixedClean(r.target.northing, 4)} m`,
          r.mode === SettingOutMode.POLAR_FORWARD ? 'N_station + ΔN' : 'Validated target coordinate',
        ],
        ['Target Elevation', 'Not supported (2D Horizontal Module)', 'Horizontal setting-out scope'],
        [
          'Reference Orientation WCB',
          orientBrgDisplay,
          r.isOrientationSupplied
            ? r.backsightPoint
              ? `Station → ${r.backsightPoint.pointId}`
              : 'Known reference azimuth'
            : '0° reference never assumed',
        ],
        ...(r.backsightDistance !== null
          ? [
              [
                'Backsight Horizontal Distance',
                `${formatFixedClean(r.backsightDistance, 4)} m`,
                r.backsightPoint ? `${r.station.stationId} → ${r.backsightPoint.pointId}` : 'Station → Backsight',
              ],
            ]
          : []),
        ['Clockwise Turn (CW)', cwTurnDisplay, '(Target WCB − Orientation WCB) mod 360°'],
        ['Counterclockwise Turn (CCW)', ccwTurnDisplay, '(Orientation WCB − Target WCB) mod 360°'],
        ['Shortest Horizontal Turn', shortestTurnDisplay, 'Recommended direction (R/CW or L/CCW)'],
        [
          'Along-Orientation Projection',
          r.turn?.alongOrientationMetres !== null && r.turn?.alongOrientationMetres !== undefined
            ? `${formatSignedFixed(r.turn.alongOrientationMetres, 4)} m`
            : 'Not applicable',
          'D × cos(CW turn)',
        ],
        [
          'Perpendicular Offset',
          r.turn?.perpendicularOffsetMetres !== null && r.turn?.perpendicularOffsetMetres !== undefined
            ? `${formatSignedFixed(r.turn.perpendicularOffsetMetres, 4)} m`
            : 'Not applicable',
          'D × sin(CW turn) (+ Right / − Left)',
        ],
        [
          'Validation & Diagnostics',
          r.warnings.length === 0 ? 'VALID — No Warnings' : `VALID — ${r.warnings.length} Notice(s)`,
          r.warnings.length === 0
            ? 'All coordinate, distance & orientation checks passed'
            : r.warnings.map((w) => w.code).join(', '),
        ],
      ];

      const resultCsvRows: string[][] = [
        ['Delta E (m)', exactCsvNumber(r.deltaE), 'm'],
        ['Delta N (m)', exactCsvNumber(r.deltaN), 'm'],
        ['Horizontal Distance (m)', exactCsvNumber(r.horizontalDistance), 'm'],
        ['Target WCB (Dec deg)', exactCsvNumber(r.targetBearingDegrees), r.isTargetBearingDefined ? 'degrees' : 'Undefined'],
        ['Target WCB (DMS)', r.targetBearingDms ? formatDms(r.targetBearingDms, 2) : '', r.isTargetBearingDefined ? 'DMS' : 'Undefined'],
        ['Quadrantal Bearing (QB)', r.targetQb ? formatQbDms(r.targetQb, 2) : '', r.direction.quadrantLabel],
        ['Target Easting (m)', exactCsvNumber(r.target.easting), 'm'],
        ['Target Northing (m)', exactCsvNumber(r.target.northing), 'm'],
        ['Target Elevation (m)', '', 'Not supported (2D horizontal module)'],
        ['Reference Orientation WCB (Dec deg)', exactCsvNumber(r.orientationBearingDegrees), r.orientationBearingDms ? formatDms(r.orientationBearingDms, 2) : ''],
        ...(r.backsightDistance !== null
          ? [['Backsight Horizontal Distance (m)', exactCsvNumber(r.backsightDistance), 'm']]
          : []),
        ['Clockwise Turn (Dec deg)', exactCsvNumber(r.turn?.clockwiseTurnDegrees), r.turn ? formatDms(r.turn.clockwiseTurnDms, 2) : ''],
        ['Counterclockwise Turn (Dec deg)', exactCsvNumber(r.turn?.counterclockwiseTurnDegrees), r.turn ? formatDms(r.turn.counterclockwiseTurnDms, 2) : ''],
        ['Shortest Turn (Dec deg)', exactCsvNumber(r.turn?.shortestTurnDegrees), r.turn ? r.turn.shortestTurnDirection : ''],
        ['Along-Orientation Projection (m)', exactCsvNumber(r.turn?.alongOrientationMetres), r.turn?.alongOrientationMetres !== null ? 'm' : ''],
        ['Perpendicular Offset (m)', exactCsvNumber(r.turn?.perpendicularOffsetMetres), r.turn?.perpendicularOffsetMetres !== null ? 'm' : ''],
      ];

      resultTables.push({
        id: `res-so-results-${idx}`,
        sectionCode: 'E',
        caption: `${prefix}Computed Setting-Out Geometry & Turn Results — ${compLabel}`,
        columns: ['Computed Parameter', 'Value', 'Formula / Diagnostics'],
        rows: resultDisplayRows,
        csvRows: resultCsvRows,
        landscapeRecommended: false,
        csvFilename: `${slug}-setting-out-${idx + 1}-results.csv`,
      });

      // Section F: Summary Metrics & Field Stakeout Guidance
      adjustmentSummaryMetrics.push(
        {
          label: `${prefix}Stakeout Route`,
          value: `${r.station.stationId} → ${r.target.pointId}`,
        },
        {
          label: `${prefix}Horizontal Distance`,
          value: `${formatFixedClean(r.horizontalDistance, 4)} m`,
        },
        {
          label: `${prefix}Target Bearing (WCB)`,
          value:
            r.isTargetBearingDefined && r.targetBearingDms
              ? formatDms(r.targetBearingDms, 2)
              : 'Undefined (Coincident)',
        },
        {
          label: `${prefix}Instrument Turn`,
          value: r.turn
            ? `${settingOutTurnDirectionLabel(r.turn.shortestTurnDirection)} · ${formatDms(
                r.turn.shortestTurnDms,
                2
              )}`
            : r.isOrientationSupplied
            ? 'Undefined (Zero Dist.)'
            : 'No Orientation Supplied',
        }
      );

      adjustmentTables.push({
        id: `guid-so-${idx}`,
        sectionCode: 'F',
        caption: `${prefix}Field Stakeout Guidance — ${compLabel}`,
        columns: ['Stakeout Step', 'Field Action / Guidance', 'Engineering Note'],
        rows: [
          [
            '1. Instrument Setup',
            `Occupy ${r.station.stationId} at (${formatFixedClean(r.station.easting, 4)} E, ${formatFixedClean(
              r.station.northing,
              4
            )} N)`,
            hasElev
              ? `Reference elevation noted: ${formatFixedClean(comp.stationElevation!, 4)} m (2D planar math)`
              : '2D horizontal station setup',
          ],
          [
            '2. Reference Orientation',
            r.isOrientationSupplied && r.orientationBearingDms
              ? r.backsightPoint
                ? `Sight backsight ${r.backsightPoint.pointId} at WCB ${formatDms(
                    r.orientationBearingDms,
                    2
                  )} (${formatFixedClean(r.orientationBearingDegrees!, 6)}°)`
                : `Reference azimuth set to WCB ${formatDms(
                    r.orientationBearingDms,
                    2
                  )} (${formatFixedClean(r.orientationBearingDegrees!, 6)}°)`
              : 'No reference orientation entered',
            r.isOrientationSupplied
              ? r.backsightDistance !== null
                ? `Backsight distance = ${formatFixedClean(r.backsightDistance, 4)} m`
                : 'Known reference bearing active'
              : '0° orientation is never assumed',
          ],
          [
            '3. Horizontal Turn Action',
            r.guidance.turnInstruction ??
              (r.isOrientationSupplied
                ? 'Target coincides with occupied station — bearing & turn undefined.'
                : 'Horizontal turn omitted because orientation reference was not supplied.'),
            r.turn
              ? `CW ${formatFixedClean(r.turn.clockwiseTurnDegrees, 4)}° · CCW ${formatFixedClean(
                  r.turn.counterclockwiseTurnDegrees,
                  4
                )}°`
              : 'Requires orientation and D > 0',
          ],
          ['4. Direction Summary', r.guidance.directionSummary, r.direction.quadrantLabel],
          [
            '5. Horizontal Distance',
            r.guidance.distanceInstruction,
            `D = ${formatFixedClean(r.horizontalDistance, 4)} m`,
          ],
          [
            '6. Grid Movement (N/S & E/W)',
            `${r.guidance.northSouthInstruction}; ${r.guidance.eastWestInstruction}`,
            `ΔN = ${formatSignedFixed(r.deltaN, 4)} m, ΔE = ${formatSignedFixed(r.deltaE, 4)} m`,
          ],
          [
            '7. In/Out & Lateral Offsets',
            r.guidance.inOutInstruction ??
              'Not applicable unless orientation reference and non-zero distance are active.',
            r.turn && r.turn.alongOrientationMetres !== null
              ? `Along ${formatSignedFixed(r.turn.alongOrientationMetres, 4)} m · Offset ${formatSignedFixed(
                  r.turn.perpendicularOffsetMetres ?? 0,
                  4
                )} m`
              : 'Orientation frame projection',
          ],
          [
            '8. Mandatory Field Verification',
            r.guidance.disclaimer,
            'Verify backsight closure and site tolerance before pegging',
          ],
        ],
        landscapeRecommended: false,
        csvFilename: `${slug}-setting-out-${idx + 1}-guidance.csv`,
      });

      const soDiagPayload: SettingOutReportDiagramData = {
        uiMode: comp.uiMode,
        stationElevation: hasElev ? comp.stationElevation! : null,
        result: r,
        computationId: comp.id,
        computationTitle: compLabel,
        projectId: comp.projectId,
        notes: comp.notes ?? null,
        inputBearingDecimal: polarMeta.inputBearingDecimal,
        inputBearingDisplay: polarMeta.inputBearingDisplay,
        inputDistance: polarMeta.inputDistance,
        createdAt: comp.createdAt,
        updatedAt: comp.updatedAt ?? comp.createdAt,
      };

      const subtitleBearing =
        r.isTargetBearingDefined && r.targetBearingDms
          ? `WCB ${formatDms(r.targetBearingDms, 2)}`
          : 'Bearing Undefined (Coincident)';
      const subtitleTurn = r.turn
        ? ` · Turn ${settingOutTurnDirectionLabel(r.turn.shortestTurnDirection)} ${formatFixedClean(
            r.turn.shortestTurnDegrees,
            2
          )}°`
        : '';

      diagrams.push({
        title: `${prefix}Setting-Out Schematic — ${compLabel}`,
        subtitle: `${r.station.stationId} → ${r.target.pointId} · D = ${formatFixedClean(
          r.horizontalDistance,
          4
        )} m · ${subtitleBearing}${subtitleTurn}`,
        unadjustedPoints: [
          {
            station: r.station.stationId,
            easting: r.station.easting,
            northing: r.station.northing,
            isStart: true,
          },
          {
            station: r.target.pointId,
            easting: r.target.easting,
            northing: r.target.northing,
            isEnd: true,
          },
        ],
        adjustedPoints: [],
        hasAdjustmentOverlay: false,
        totalSpanMetres: r.horizontalDistance,
        disclaimer:
          'Schematic diagram — not to scale (North-up Easting / Northing); mathematical setting-out guidance only.',
        settingOutDiagram: soDiagPayload,
      });

      const bearingFactText =
        r.isTargetBearingDefined && r.targetBearingDegrees !== null && r.targetBearingDms
          ? `WCB = ${formatFixedClean(r.targetBearingDegrees, 6)}° (${formatDms(r.targetBearingDms, 2)})`
          : 'Target WCB = Undefined (Coincident Point)';
      const turnFactText = r.turn
        ? `Orientation WCB = ${formatFixedClean(r.orientationBearingDegrees!, 4)}°, shortest turn = ${settingOutTurnDirectionLabel(
            r.turn.shortestTurnDirection
          )} ${formatFixedClean(r.turn.shortestTurnDegrees, 4)}° (${formatDms(r.turn.shortestTurnDms, 2)})`
        : r.isOrientationSupplied
        ? 'Orientation supplied but turn undefined at zero distance'
        : 'Orientation not supplied (0° never assumed)';

      factualSummaryPoints.push(
        `Setting-Out "${compLabel}" (${settingOutModeLabel(comp.uiMode)}): ${r.station.stationId} (${formatFixedClean(
          r.station.easting,
          4
        )} E, ${formatFixedClean(r.station.northing, 4)} N) → ${r.target.pointId} (${formatFixedClean(
          r.target.easting,
          4
        )} E, ${formatFixedClean(r.target.northing, 4)} N) gives ΔE = ${formatSignedFixed(
          r.deltaE,
          4
        )} m, ΔN = ${formatSignedFixed(r.deltaN, 4)} m, Horizontal Distance = ${formatFixedClean(
          r.horizontalDistance,
          4
        )} m, ${bearingFactText}. ${turnFactText}. Warnings: ${r.warnings.length}.`
      );
    }
  });

  return {
    reportTitle,
    reportType,
    projectId: primaryProjectId,
    generationDateIso,
    metadata: normalizedMetadata,
    metadataRows,
    methodologyItems,
    observationTables,
    resultTables,
    adjustmentSummaryMetrics,
    adjustmentTables,
    diagrams,
    factualSummaryPoints,
    warnings,
    sourceTraceability: computations.map((c) => ({
      computationId: c.id,
      computationType: c.type,
      title: computationDisplayTitle(c),
      createdAt: c.createdAt,
    })),
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportReportTableToCsv(table: ReportTable): string {
  const dataRows = table.csvRows ?? table.rows;
  const lines = [
    table.columns.map(escapeCsvCell).join(','),
    ...dataRows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\n');
}

export function exportLevellingFieldBookCsv(report: GeneratedSurveyReport): string {
  const tbl = report.observationTables.find((t) => t.id.startsWith('obs-lev-fieldbook-'));
  if (!tbl) {
    throw new SurveyValidationError('Levelling field book table not found in this report.');
  }
  return exportReportTableToCsv(tbl);
}

export function exportLevellingRlScheduleCsv(report: GeneratedSurveyReport): string {
  const tbl = report.resultTables.find((t) => t.id.startsWith('res-lev-rl-'));
  if (!tbl) {
    throw new SurveyValidationError('Levelling reduced level schedule table not found in this report.');
  }
  return exportReportTableToCsv(tbl);
}

export function exportLevellingChecksCsv(report: GeneratedSurveyReport): string {
  const tbl = report.resultTables.find((t) => t.id.startsWith('res-lev-checks-'));
  if (!tbl) {
    throw new SurveyValidationError('Levelling arithmetic checks & closure table not found in this report.');
  }
  return exportReportTableToCsv(tbl);
}

export function exportLevellingAdjustmentCsv(report: GeneratedSurveyReport): string | null {
  const tbl = report.adjustmentTables.find((t) => t.id.startsWith('adj-lev-'));
  return tbl ? exportReportTableToCsv(tbl) : null;
}

export const SETTING_OUT_CSV_HEADERS = [
  'Project ID',
  'Project Name',
  'Computation ID',
  'Computation Name',
  'Computation Mode',
  'Station ID',
  'Station Easting (m)',
  'Station Northing (m)',
  'Station Elevation (m)',
  'Target Point ID',
  'Target Description',
  'Target Easting (m)',
  'Target Northing (m)',
  'Target Elevation (m)',
  'Input Bearing (Dec deg)',
  'Input Bearing Display',
  'Input Distance (m)',
  'Delta E (m)',
  'Delta N (m)',
  'Horizontal Distance (m)',
  'Target WCB (Dec deg)',
  'Target WCB (DMS)',
  'Direction / Quadrant',
  'Clockwise Turn (Dec deg)',
  'Counterclockwise Turn (Dec deg)',
  'Shortest Turn (Dec deg)',
  'Shortest Turn Direction',
  'Orientation Type',
  'Backsight Point ID',
  'Backsight Easting (m)',
  'Backsight Northing (m)',
  'Reference Bearing (Dec deg)',
  'Direction Summary',
  'N/S Move Instruction',
  'E/W Move Instruction',
  'Turn Instruction',
  'Along Orientation (m)',
  'Perpendicular Offset (m)',
  'Notes',
  'Created At',
  'Updated At',
] as const;

function buildSettingOutFlatCsvRow(params: {
  projectId: string;
  projectName: string;
  computationId: string;
  computationName: string;
  uiMode: SettingOutSavedMode;
  stationElevation: number | null;
  result: SettingOutResult;
  inputBearingDecimal: number | null;
  inputBearingDisplay: string | null;
  inputDistance: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}): string[] {
  const r = params.result;
  return [
    params.projectId,
    params.projectName,
    params.computationId,
    params.computationName,
    params.uiMode,
    r.station.stationId,
    exactCsvNumber(r.station.easting),
    exactCsvNumber(r.station.northing),
    exactCsvNumber(params.stationElevation),
    r.target.pointId,
    r.target.description ?? '',
    exactCsvNumber(r.target.easting),
    exactCsvNumber(r.target.northing),
    '', // Target Elevation is unsupported in horizontal Setting-Out (never fabricated)
    exactCsvNumber(params.inputBearingDecimal),
    params.inputBearingDisplay ?? '',
    exactCsvNumber(params.inputDistance),
    exactCsvNumber(r.deltaE),
    exactCsvNumber(r.deltaN),
    exactCsvNumber(r.horizontalDistance),
    exactCsvNumber(r.targetBearingDegrees),
    r.targetBearingDms ? formatDms(r.targetBearingDms, 2) : '',
    r.direction.quadrantLabel,
    exactCsvNumber(r.turn?.clockwiseTurnDegrees),
    exactCsvNumber(r.turn?.counterclockwiseTurnDegrees),
    exactCsvNumber(r.turn?.shortestTurnDegrees),
    r.turn ? r.turn.shortestTurnDirection : '',
    r.orientationMode,
    r.backsightPoint?.pointId ?? '',
    exactCsvNumber(r.backsightPoint?.easting),
    exactCsvNumber(r.backsightPoint?.northing),
    exactCsvNumber(r.orientationBearingDegrees),
    r.guidance.directionSummary,
    r.guidance.northSouthInstruction,
    r.guidance.eastWestInstruction,
    r.guidance.turnInstruction ?? '',
    exactCsvNumber(r.turn?.alongOrientationMetres),
    exactCsvNumber(r.turn?.perpendicularOffsetMetres),
    params.notes ?? '',
    params.createdAt,
    params.updatedAt,
  ];
}

export function exportSettingOutCsv(
  source: SavedComputation[] | GeneratedSurveyReport,
  options?: { projectNamesById?: Record<string, string> }
): string {
  const projectNames = options?.projectNamesById ?? {};
  const csvRows: string[][] = [];

  if (Array.isArray(source)) {
    const soComps = source.filter(
      (c): c is Extract<SavedComputation, { type: 'SETTING_OUT' }> =>
        c.type === 'SETTING_OUT'
    );
    if (soComps.length === 0) {
      throw new SurveyValidationError('No Setting-Out computations provided for CSV export.');
    }
    for (const rawComp of soComps) {
      const comp = resolveAuthoritativeSettingOut(rawComp);
      const polarMeta = extractSettingOutInputPolarMeta(comp);
      csvRows.push(
        buildSettingOutFlatCsvRow({
          projectId: comp.projectId,
          projectName: projectNames[comp.projectId] ?? '',
          computationId: comp.id,
          computationName: computationDisplayTitle(comp),
          uiMode: comp.uiMode,
          stationElevation: comp.stationElevation ?? null,
          result: comp.result,
          inputBearingDecimal: polarMeta.inputBearingDecimal,
          inputBearingDisplay: polarMeta.inputBearingDisplay,
          inputDistance: polarMeta.inputDistance,
          notes: comp.notes ?? null,
          createdAt: comp.createdAt,
          updatedAt: comp.updatedAt ?? comp.createdAt,
        })
      );
    }
  } else {
    const soDiagrams = source.diagrams
      .map((d) => d.settingOutDiagram)
      .filter((d): d is SettingOutReportDiagramData => Boolean(d));
    if (soDiagrams.length === 0) {
      throw new SurveyValidationError('Setting-Out data not found in this report.');
    }
    for (const diag of soDiagrams) {
      const pid = diag.projectId ?? source.projectId;
      csvRows.push(
        buildSettingOutFlatCsvRow({
          projectId: pid,
          projectName: projectNames[pid] ?? source.metadata.projectTitle ?? '',
          computationId: diag.computationId ?? '',
          computationName: diag.computationTitle ?? source.reportTitle,
          uiMode: diag.uiMode,
          stationElevation: diag.stationElevation,
          result: diag.result,
          inputBearingDecimal: diag.inputBearingDecimal ?? null,
          inputBearingDisplay: diag.inputBearingDisplay ?? null,
          inputDistance: diag.inputDistance ?? null,
          notes: diag.notes ?? null,
          createdAt: diag.createdAt ?? source.generationDateIso,
          updatedAt: diag.updatedAt ?? diag.createdAt ?? source.generationDateIso,
        })
      );
    }
  }

  const lines = [
    SETTING_OUT_CSV_HEADERS.map((h) => escapeCsvCell(h)).join(','),
    ...csvRows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\n');
}

export function exportCompleteReportToCsv(report: GeneratedSurveyReport): string {
  const blocks: string[] = [];
  blocks.push(`# COORDOVA — Precision in Every Coordinate.`);
  blocks.push(`# Report Title,${escapeCsvCell(report.reportTitle)}`);
  blocks.push(`# Report Type,${escapeCsvCell(reportTypeLabel(report.reportType))}`);
  blocks.push(`# Generated,${escapeCsvCell(report.generationDateIso)}`);
  blocks.push('');
  blocks.push('Project Information Field,Value');
  report.metadataRows.forEach((m) => {
    blocks.push(`${escapeCsvCell(m.field)},${escapeCsvCell(m.value)}`);
  });

  const allTables = [
    ...report.observationTables,
    ...report.resultTables,
    ...report.adjustmentTables,
  ];
  for (const table of allTables) {
    blocks.push('');
    blocks.push(`# ${table.sectionCode}. ${table.caption}`);
    blocks.push(exportReportTableToCsv(table));
  }

  return blocks.join('\n');
}
