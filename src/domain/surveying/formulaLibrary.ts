export enum FormulaCategory {
  BASIC_SURVEYING = 'BASIC_SURVEYING',
  CHAIN_DISTANCE = 'CHAIN_DISTANCE',
  BEARINGS_ANGLES = 'BEARINGS_ANGLES',
  COORDINATE_COMPUTATION = 'COORDINATE_COMPUTATION',
  TRAVERSE_COMPUTATION = 'TRAVERSE_COMPUTATION',
  TRAVERSE_ADJUSTMENT = 'TRAVERSE_ADJUSTMENT',
  LEVELLING = 'LEVELLING',
  AREA_COMPUTATION = 'AREA_COMPUTATION',
  CURVES_SETTING_OUT = 'CURVES_SETTING_OUT',
  GEODESY_COORDINATE_SYSTEMS = 'GEODESY_COORDINATE_SYSTEMS',
  PHOTOGRAMMETRY_GIS = 'PHOTOGRAMMETRY_GIS',
}

export type RelatedCoordovaModule =
  | 'coordinate'
  | 'bearing'
  | 'distance'
  | 'traverse'
  | 'adjustment'
  | 'reports'
  | 'converter';

export interface FormulaVariable {
  symbol: string;
  name: string;
  definition: string;
  units: string;
}

export interface WorkedFormulaExample {
  scenario: string;
  steps: string[];
  finalResult: string;
}

export interface SurveyFormula {
  id: string;
  title: string;
  category: FormulaCategory;
  expression: string;
  variables: FormulaVariable[];
  units: string;
  whenToUse: string;
  workedExample: WorkedFormulaExample;
  assumptionsAndLimitations: string;
  relatedModule?: RelatedCoordovaModule;
  relatedModuleLabel?: string;
  keywords: string[];
}

export const FORMULA_CATEGORY_INFO: Record<
  FormulaCategory,
  { title: string; shortTitle: string; description: string }
> = {
  [FormulaCategory.BASIC_SURVEYING]: {
    title: '1. Basic Surveying',
    shortTitle: 'Basic Surveying',
    description: 'Plan scale ratios, measurement dispersion, standard error, and linear precision.',
  },
  [FormulaCategory.CHAIN_DISTANCE]: {
    title: '2. Chain and Distance Measurement',
    shortTitle: 'Chain & Distance',
    description: 'Slope reductions and systematic steel-tape corrections (temperature, standardization).',
  },
  [FormulaCategory.BEARINGS_ANGLES]: {
    title: '3. Bearings and Angles',
    shortTitle: 'Bearings & Angles',
    description: 'Forward/back azimuths, WCB to QB quadrantal conversions, and DMS notation.',
  },
  [FormulaCategory.COORDINATE_COMPUTATION]: {
    title: '4. Coordinate Computation',
    shortTitle: 'Coordinates',
    description: 'Forward rectangular coordinates (Lat/Dep) and inverse joins between stations.',
  },
  [FormulaCategory.TRAVERSE_COMPUTATION]: {
    title: '5. Traverse Computation',
    shortTitle: 'Traverse Comp.',
    description: 'Polygon interior angle sums, azimuth propagation, and total linear misclosure.',
  },
  [FormulaCategory.TRAVERSE_ADJUSTMENT]: {
    title: '6. Traverse Adjustment',
    shortTitle: 'Traverse Adj.',
    description: 'Bowditch (Compass), Transit, and inverse-weight angular balancing rules.',
  },
  [FormulaCategory.LEVELLING]: {
    title: '7. Levelling',
    shortTitle: 'Levelling',
    description: 'Height of Instrument, Rise & Fall, Earth curvature/refraction, and reciprocal levelling.',
  },
  [FormulaCategory.AREA_COMPUTATION]: {
    title: '8. Area Computation',
    shortTitle: 'Area Comp.',
    description: 'Coordinate (Shoelace) area, Trapezoidal Rule, and Simpson’s 1/3 Rule.',
  },
  [FormulaCategory.CURVES_SETTING_OUT]: {
    title: '9. Curves and Setting-Out',
    shortTitle: 'Curves & Setting-Out',
    description: 'Simple circular curve geometry and Rankine’s tangential deflection angles.',
  },
  [FormulaCategory.GEODESY_COORDINATE_SYSTEMS]: {
    title: '10. Geodesy and Coordinate Systems',
    shortTitle: 'Geodesy & CRS',
    description: 'Ellipsoidal meridian/prime-vertical radii of curvature and combined projection scale factor.',
  },
  [FormulaCategory.PHOTOGRAMMETRY_GIS]: {
    title: '11. Photogrammetry and GIS Fundamentals',
    shortTitle: 'Photogrammetry & GIS',
    description: 'Vertical aerial photo scale, Ground Sample Distance (GSD), and radial relief displacement.',
  },
};

export const SURVEYING_FORMULAS: SurveyFormula[] = [
  // 1. Basic Surveying
  {
    id: 'basic-scale',
    title: 'Map / Plan Representative Scale',
    category: FormulaCategory.BASIC_SURVEYING,
    expression: 'D_map = D_ground / M    and    1 / M = D_map / D_ground',
    variables: [
      { symbol: 'D_map', name: 'Plan Distance', definition: 'Distance measured on the map or drawing', units: 'm (or mm)' },
      { symbol: 'D_ground', name: 'Ground Distance', definition: 'Corresponding horizontal distance on the ground', units: 'm' },
      { symbol: 'M', name: 'Scale Denominator', definition: 'Representative fraction denominator (e.g., 2500 for 1:2500)', units: 'Dimensionless' },
    ],
    units: 'Consistent linear units on both sides (typically converted to mm on plan and m on ground).',
    whenToUse: 'Converting field horizontal distances to plotting lengths or scaling horizontal dimensions off an existing engineering plan.',
    workedExample: {
      scenario: 'A boundary measures D_ground = 125.000 m horizontally. Find its length on a 1 : 2,500 survey plan.',
      steps: [
        'Divide horizontal ground length by M: D_map = 125.000 / 2500 = 0.0500 m.',
        'Convert metres to millimetres: 0.0500 m × 1000 mm/m = 50.00 mm.',
      ],
      finalResult: 'D_map = 0.0500 m (50.00 mm)',
    },
    assumptionsAndLimitations: 'Applies strictly to horizontal distances on planar maps with negligible local scale distortion. Does not account for paper shrinkage.',
    relatedModule: 'converter',
    relatedModuleLabel: 'Open Module 7: Unit Converter',
    keywords: ['scale', 'representative fraction', 'plan', 'map', 'denominator'],
  },
  {
    id: 'basic-std-dev',
    title: 'Sample Standard Deviation & Standard Error of the Mean',
    category: FormulaCategory.BASIC_SURVEYING,
    expression: 's = √( Σ(v_i²) / (n − 1) )    and    σ_x̄ = s / √n',
    variables: [
      { symbol: 'v_i', name: 'Residual', definition: 'Deviation of observation i from the sample mean (x_i − x̄)', units: 'Same as measurement' },
      { symbol: 'n', name: 'Sample Count', definition: 'Total number of repeated independent observations (n ≥ 2)', units: 'Count' },
      { symbol: 's', name: 'Sample Standard Deviation', definition: 'Precision indicator for a single observation', units: 'Same as measurement' },
      { symbol: 'σ_x̄', name: 'Standard Error of Mean', definition: 'Estimated uncertainty of the arithmetic mean x̄', units: 'Same as measurement' },
    ],
    units: 'Linear units (m, mm) for distances or angular units (degrees, arcseconds) for directions.',
    whenToUse: 'Evaluating precision of repeated EDM distance sets, multiple rounds of horizontal angles, or benchmark elevation sets.',
    workedExample: {
      scenario: 'Four EDM baseline readings: 100.010, 100.014, 100.012, 100.016 m.',
      steps: [
        'Mean: x̄ = (100.010 + 100.014 + 100.012 + 100.016) / 4 = 100.013 m.',
        'Residuals v_i = [-0.003, +0.001, -0.001, +0.003] m.',
        'Sum of squared residuals: Σv_i² = 9e-6 + 1e-6 + 1e-6 + 9e-6 = 2.0 × 10⁻⁵ m².',
        'Sample std. dev.: s = √(2.0 × 10⁻⁵ / (4 − 1)) = 0.002582 m (2.58 mm).',
        'Standard error of mean: σ_x̄ = 0.002582 / √4 = 0.001291 m (1.29 mm).',
      ],
      finalResult: 's = ±2.58 mm, σ_x̄ = ±1.29 mm',
    },
    assumptionsAndLimitations: 'Assumes independent normally distributed random errors after systematic corrections and blunder removal.',
    keywords: ['precision', 'standard deviation', 'standard error', 'residuals', 'statistics'],
  },
  {
    id: 'basic-precision',
    title: 'Relative Linear Precision Ratio',
    category: FormulaCategory.BASIC_SURVEYING,
    expression: 'Relative Precision = 1 : ( P / e )    where    e = √( f_N² + f_E² )',
    variables: [
      { symbol: 'P', name: 'Traverse Perimeter / Length', definition: 'Total horizontal distance of the traverse', units: 'm' },
      { symbol: 'f_N, f_E', name: 'Northing & Easting Misclosures', definition: 'Closing errors in Latitude and Departure', units: 'm' },
      { symbol: 'e', name: 'Linear Misclosure', definition: 'Resultant Euclidean closing error', units: 'm' },
    ],
    units: 'P, f_N, f_E, and e must all share the same length unit (metres). Ratio is dimensionless.',
    whenToUse: 'Grading traverse closure accuracy against project control specifications (e.g., 1 : 10,000 or 1 : 20,000).',
    workedExample: {
      scenario: 'A closed traverse of perimeter P = 600.000 m closes with resultant error e = 0.040 m.',
      steps: [
        'Compute ratio denominator: P / e = 600.000 / 0.040 = 15,000.',
        'Express as unit-numerator ratio 1 : D.',
      ],
      finalResult: 'Relative Precision = 1 : 15,000',
    },
    assumptionsAndLimitations: 'Undefined when e = 0 (exact zero misclosure); a high ratio does not detect systematic scale errors across an entire loop.',
    relatedModule: 'adjustment',
    relatedModuleLabel: 'Open Module 5: Traverse Adjustment',
    keywords: ['relative precision', 'closure ratio', 'misclosure', 'accuracy class'],
  },

  // 2. Chain and Distance Measurement
  {
    id: 'chain-slope-angle',
    title: 'Slope Distance to Horizontal Reduction (Slope Angle)',
    category: FormulaCategory.CHAIN_DISTANCE,
    expression: 'D_H = D_S × cos(α)    and    Δh = D_S × sin(α)',
    variables: [
      { symbol: 'D_H', name: 'Horizontal Distance', definition: 'Reduced planar distance between points', units: 'm' },
      { symbol: 'D_S', name: 'Slope Distance', definition: 'Inclined EDM or taped distance along line of sight', units: 'm' },
      { symbol: 'α', name: 'Vertical Slope Angle', definition: 'Angle above (+) or below (−) the horizontal plane', units: 'Degrees or Radians' },
      { symbol: 'Δh', name: 'Vertical Height Difference', definition: 'Trigonometric elevation component', units: 'm' },
    ],
    units: 'D_H, D_S, Δh in metres (or consistent linear unit).',
    whenToUse: 'Reducing inclined total station, clinometer, or tape measurements to horizontal coordinates.',
    workedExample: {
      scenario: 'Slope distance D_S = 150.000 m measured at vertical angle α = +10° 00\' 00".',
      steps: [
        'Convert α to radians or evaluate cos(10°) = 0.984807753.',
        'D_H = 150.000 × 0.984807753 = 147.7212 m.',
        'Δh = 150.000 × sin(10°) = 150.000 × 0.173648178 = +26.0472 m.',
      ],
      finalResult: 'D_H = 147.7212 m (Δh = +26.0472 m)',
    },
    assumptionsAndLimitations: 'If zenith angle z (measured from vertical) is observed instead of slope angle α, use D_H = D_S × sin(z). Assumes negligible curvature/refraction over short-to-medium shots.',
    relatedModule: 'converter',
    relatedModuleLabel: 'Open Module 7: Unit Converter',
    keywords: ['slope distance', 'horizontal reduction', 'zenith', 'cosine', 'chain'],
  },
  {
    id: 'chain-slope-dh',
    title: 'Slope Reduction from Elevation Difference',
    category: FormulaCategory.CHAIN_DISTANCE,
    expression: 'D_H = √( D_S² − Δh² )',
    variables: [
      { symbol: 'D_H', name: 'Horizontal Distance', definition: 'Reduced horizontal length', units: 'm' },
      { symbol: 'D_S', name: 'Slope Distance', definition: 'Measured straight inclined length', units: 'm' },
      { symbol: 'Δh', name: 'Elevation Difference', definition: 'Difference in elevation between endpoints', units: 'm' },
    ],
    units: 'D_H, D_S, Δh all in identical linear units (m).',
    whenToUse: 'Reducing taped slope lengths when station elevations are known from differential levelling rather than a vertical circle reading.',
    workedExample: {
      scenario: 'Measured slope distance D_S = 100.000 m with elevation difference Δh = 6.000 m.',
      steps: [
        'D_S² = 100.000² = 10,000.000 m².',
        'Δh² = 6.000² = 36.000 m².',
        'D_H = √(10,000 − 36) = √9,964 = 99.8198 m.',
      ],
      finalResult: 'D_H = 99.8198 m',
    },
    assumptionsAndLimitations: 'Exact Pythagorean identity requiring |Δh| ≤ D_S. Avoid the approximation D_H ≈ D_S − Δh²/(2 D_S) on steep slopes because it underestimates higher-order terms.',
    keywords: ['pythagorean', 'elevation difference', 'slope correction', 'taping'],
  },
  {
    id: 'chain-temperature',
    title: 'Steel Tape Temperature Correction',
    category: FormulaCategory.CHAIN_DISTANCE,
    expression: 'C_t = α × L × ( T_m − T_0 )',
    variables: [
      { symbol: 'C_t', name: 'Temperature Correction', definition: 'Correction added algebraically to measured distance', units: 'm' },
      { symbol: 'α', name: 'Thermal Expansion Coefficient', definition: 'Approx. 1.15 × 10⁻⁵ °C⁻¹ for carbon steel tape', units: '°C⁻¹' },
      { symbol: 'L', name: 'Measured Length', definition: 'Nominal length measured with tape', units: 'm' },
      { symbol: 'T_m', name: 'Field Temperature', definition: 'Observed ambient/tape temperature during measurement', units: '°C' },
      { symbol: 'T_0', name: 'Standardization Temperature', definition: 'Calibration temperature of the tape (typically 20 °C)', units: '°C' },
    ],
    units: 'C_t and L in metres; T_m, T_0 in °C.',
    whenToUse: 'Applying systematic thermal expansion corrections to precision steel-band taping.',
    workedExample: {
      scenario: 'L = 100.000 m measured at T_m = 35 °C with a steel tape calibrated at T_0 = 20 °C (α = 1.15 × 10⁻⁵ /°C).',
      steps: [
        'ΔT = T_m − T_0 = 35 − 20 = +15 °C.',
        'C_t = 1.15 × 10⁻⁵ × 100.000 × 15 = +0.01725 m.',
        'Corrected length: L_corr = 100.000 + 0.01725 = 100.0173 m.',
      ],
      finalResult: 'C_t = +0.01725 m (+17.25 mm)',
    },
    assumptionsAndLimitations: 'Assumes uniform tape temperature along the entire span and linear thermal expansion; Invar tapes have much smaller α (~1 × 10⁻⁶ /°C).',
    keywords: ['temperature correction', 'steel tape', 'thermal expansion', 'systematic error'],
  },
  {
    id: 'chain-standardization',
    title: 'Tape Standardization (Absolute Length) Correction',
    category: FormulaCategory.CHAIN_DISTANCE,
    expression: 'C_L = L × ( ( l′ − l ) / l )',
    variables: [
      { symbol: 'C_L', name: 'Standardization Correction', definition: 'Correction added algebraically to measured length', units: 'm' },
      { symbol: 'L', name: 'Measured Length', definition: 'Recorded total distance using the tape', units: 'm' },
      { symbol: 'l′', name: 'Actual Calibrated Tape Length', definition: 'True distance between 0 and l graduations', units: 'm' },
      { symbol: 'l', name: 'Nominal Tape Length', definition: 'Designated length of tape (e.g., 30 m or 50 m)', units: 'm' },
    ],
    units: 'C_L, L, l′, and l in metres.',
    whenToUse: 'Correcting distances measured with a tape whose true calibrated length differs from its nominal graduated length.',
    workedExample: {
      scenario: 'A nominal 30.000 m tape calibrates at l′ = 30.006 m. A baseline measures L = 150.000 m.',
      steps: [
        'Error per tape length: l′ − l = 30.006 − 30.000 = +0.006 m.',
        'C_L = 150.000 × (0.006 / 30.000) = 150.000 × 0.0002 = +0.0300 m.',
        'Corrected distance: 150.000 + 0.0300 = 150.0300 m.',
      ],
      finalResult: 'C_L = +0.0300 m',
    },
    assumptionsAndLimitations: 'Sign rule: "Too long, add; too short, subtract" applies to measured distances (opposite sign applies when laying out/setting out a target distance).',
    keywords: ['standardization', 'calibration', 'tape correction', 'too long add'],
  },

  // 3. Bearings and Angles
  {
    id: 'brg-back',
    title: 'Forward and Back Whole Circle Bearing',
    category: FormulaCategory.BEARINGS_ANGLES,
    expression: 'WCB_back = ( WCB_fwd + 180° ) mod 360°',
    variables: [
      { symbol: 'WCB_fwd', name: 'Forward Bearing', definition: 'Clockwise angle from North at Station A toward Station B', units: 'Degrees [0°, 360°)' },
      { symbol: 'WCB_back', name: 'Back Bearing', definition: 'Clockwise angle from North at Station B back toward Station A', units: 'Degrees [0°, 360°)' },
    ],
    units: 'Degrees (0° to 360°).',
    whenToUse: 'Reversing line direction during traverse computation, checking local magnetic attraction in compass surveys, or converting backsights.',
    workedExample: {
      scenario: 'Line AB has forward WCB = 245° 15\' 20". Find the back bearing BA.',
      steps: [
        'Since 245° 15\' 20" ≥ 180°, subtract 180° (equivalent to adding 180° modulo 360°).',
        'WCB_back = 245° 15\' 20" − 180° 00\' 00" = 65° 15\' 20".',
      ],
      finalResult: 'WCB_BA = 65° 15\' 20"',
    },
    assumptionsAndLimitations: 'Exact on a plane Cartesian grid. On geodetic ellipsoids over long lines (> 5 km), forward and back azimuths differ by meridian convergence (convergence correction required).',
    relatedModule: 'bearing',
    relatedModuleLabel: 'Open Module 2: Bearing Calculator',
    keywords: ['back bearing', 'forward bearing', 'azimuth', '180', 'reverse'],
  },
  {
    id: 'brg-wcb-qb',
    title: 'Whole Circle Bearing (WCB) to Quadrantal Bearing (QB)',
    category: FormulaCategory.BEARINGS_ANGLES,
    expression: 'NE: N(θ)E | SE: S(180°−θ)E | SW: S(θ−180°)W | NW: N(360°−θ)W',
    variables: [
      { symbol: 'θ', name: 'Whole Circle Bearing', definition: 'Bearing clockwise from North in [0°, 360°)', units: 'Degrees' },
      { symbol: 'QB', name: 'Quadrantal Bearing', definition: 'Acute angle [0°, 90°] measured East or West from North or South', units: 'Degrees' },
    ],
    units: 'Degrees or DMS.',
    whenToUse: 'Converting North-clockwise field bearings into deed/cadastral quadrantal bearings (and vice versa).',
    workedExample: {
      scenario: 'Convert WCB = 225° 00\' 00" to Quadrantal Bearing.',
      steps: [
        '225° lies strictly in the South-West quadrant (180° < θ < 270°).',
        'Acute quadrant angle = θ − 180° = 225° − 180° = 45° 00\' 00".',
        'Prefix S and suffix W: S 45° 00\' 00" W.',
      ],
      finalResult: 'S 45° 00\' 00" W',
    },
    assumptionsAndLimitations: 'Cardinal lines (0°, 90°, 180°, 270°) follow standard boundary convention (e.g., 90° → N 90° E, 180° → S 0° E).',
    relatedModule: 'bearing',
    relatedModuleLabel: 'Open Module 2: Bearing Calculator',
    keywords: ['wcb', 'qb', 'quadrantal', 'reduced bearing', 'azimuth conversion'],
  },
  {
    id: 'brg-dms-decimal',
    title: 'Degrees, Minutes, Seconds (DMS) to Decimal Degrees',
    category: FormulaCategory.BEARINGS_ANGLES,
    expression: 'θ_dec = sign × ( |D| + M / 60 + S / 3600 )',
    variables: [
      { symbol: 'D', name: 'Degrees', definition: 'Whole integer degree component (carries sign for signed angles)', units: 'Degrees (°)' },
      { symbol: 'M', name: 'Minutes', definition: 'Integer arcminutes (0 ≤ M ≤ 59)', units: 'Arcminutes (\')' },
      { symbol: 'S', name: 'Seconds', definition: 'Arcseconds (0 ≤ S < 60)', units: 'Arcseconds (")' },
      { symbol: 'θ_dec', name: 'Decimal Degrees', definition: 'Single floating-point degree value', units: 'Degrees (°)' },
    ],
    units: 'Sexagesimal DMS converted to base-10 decimal degrees.',
    whenToUse: 'Preparing observed total station/theodolite DMS readings for trigonometric computation.',
    workedExample: {
      scenario: 'Convert 45° 30\' 36" into Decimal Degrees.',
      steps: [
        'M / 60 = 30 / 60 = 0.500000°.',
        'S / 3600 = 36 / 3600 = 0.010000°.',
        'θ_dec = 45 + 0.500000 + 0.010000 = 45.510000°.',
      ],
      finalResult: '45.510000°',
    },
    assumptionsAndLimitations: 'Minutes and seconds must always be non-negative; for negative angles between 0° and −1° (e.g., −0° 30\' 00"), preserve the leading negative sign.',
    relatedModule: 'bearing',
    relatedModuleLabel: 'Open Module 2: Bearing Calculator',
    keywords: ['dms', 'decimal degrees', 'minutes', 'seconds', 'sexagesimal'],
  },

  // 4. Coordinate Computation
  {
    id: 'coord-lat-dep',
    title: 'Latitude (ΔN) and Departure (ΔE)',
    category: FormulaCategory.COORDINATE_COMPUTATION,
    expression: 'ΔN = D × cos(WCB)    and    ΔE = D × sin(WCB)',
    variables: [
      { symbol: 'ΔN', name: 'Latitude', definition: 'North (+N) / South (−N) coordinate displacement', units: 'm' },
      { symbol: 'ΔE', name: 'Departure', definition: 'East (+E) / West (−E) coordinate displacement', units: 'm' },
      { symbol: 'D', name: 'Horizontal Distance', definition: 'Horizontal distance along survey leg (D ≥ 0)', units: 'm' },
      { symbol: 'WCB', name: 'Whole Circle Bearing', definition: 'Bearing measured clockwise from Grid/True North', units: 'Radians in trig calls' },
    ],
    units: 'ΔN, ΔE, and D in metres (or consistent planar unit); WCB in degrees converted to radians.',
    whenToUse: 'Resolving every surveying polar vector (bearing & distance) into planar rectangular ΔE and ΔN components.',
    workedExample: {
      scenario: 'Horizontal distance D = 100.000 m on WCB = 45° 00\' 00".',
      steps: [
        'Convert WCB to radians: 45° × π / 180° = π / 4 rad.',
        'ΔE = 100.000 × sin(45°) = 100.000 × 0.70710678 = +70.7107 m.',
        'ΔN = 100.000 × cos(45°) = 100.000 × 0.70710678 = +70.7107 m.',
      ],
      finalResult: 'ΔE = +70.7107 m, ΔN = +70.7107 m',
    },
    assumptionsAndLimitations: 'Planar rectangular surveying convention: +Northing aligns with WCB 0°, +Easting aligns with WCB 90° (do not swap sin and cos!).',
    relatedModule: 'coordinate',
    relatedModuleLabel: 'Open Module 1: Coordinate Calculator',
    keywords: ['latitude', 'departure', 'sin', 'cos', 'polar to rectangular'],
  },
  {
    id: 'coord-forward',
    title: 'Forward Coordinate Propagation',
    category: FormulaCategory.COORDINATE_COMPUTATION,
    expression: 'E_B = E_A + D × sin(WCB)    and    N_B = N_A + D × cos(WCB)',
    variables: [
      { symbol: 'E_A, N_A', name: 'Starting Coordinates', definition: 'Known Easting and Northing of occupied station A', units: 'm' },
      { symbol: 'E_B, N_B', name: 'Target Coordinates', definition: 'Computed Easting and Northing of target station B', units: 'm' },
      { symbol: 'D', name: 'Horizontal Distance', definition: 'Horizontal leg length from A to B', units: 'm' },
      { symbol: 'WCB', name: 'Whole Circle Bearing', definition: 'Clockwise angle from North from A to B', units: 'Degrees / Radians' },
    ],
    units: 'Coordinates and distances in metres.',
    whenToUse: 'Computing coordinates of new boundary beacons, control points, or setting-out targets from a known control station.',
    workedExample: {
      scenario: 'Start A(500000.000, 800000.000) m, D = 100.000 m, WCB = 135°.',
      steps: [
        'ΔE = 100.000 × sin(135°) = +70.7107 m.',
        'ΔN = 100.000 × cos(135°) = −70.7107 m.',
        'E_B = 500000.000 + 70.7107 = 500070.7107 m.',
        'N_B = 800000.000 − 70.7107 = 799929.2893 m.',
      ],
      finalResult: 'E_B = 500070.7107 m, N_B = 799929.2893 m',
    },
    assumptionsAndLimitations: 'Assumes flat planar grid coordinates; scale factor must already be applied to D if working on a projected map grid like UTM.',
    relatedModule: 'coordinate',
    relatedModuleLabel: 'Open Module 1: Coordinate Calculator',
    keywords: ['forward computation', 'easting', 'northing', 'coordinates'],
  },
  {
    id: 'coord-inverse',
    title: 'Inverse Coordinate Join (Distance & Bearing)',
    category: FormulaCategory.COORDINATE_COMPUTATION,
    expression: 'D = √( (E_B − E_A)² + (N_B − N_A)² )    and    WCB = atan2( ΔE, ΔN ) mod 360°',
    variables: [
      { symbol: 'ΔE, ΔN', name: 'Coordinate Differences', definition: 'ΔE = E_B − E_A and ΔN = N_B − N_A', units: 'm' },
      { symbol: 'D', name: 'Grid Distance', definition: 'Euclidean planar distance from A to B', units: 'm' },
      { symbol: 'WCB', name: 'Whole Circle Bearing', definition: 'Clockwise azimuth from North in [0°, 360°)', units: 'Degrees' },
    ],
    units: 'Coordinates and D in metres; WCB in degrees/DMS.',
    whenToUse: 'Finding the setting-out bearing and distance between two known coordinate monuments.',
    workedExample: {
      scenario: 'Given A(500000.000, 800000.000) and B(500100.000, 800100.000).',
      steps: [
        'ΔE = 500100 − 500000 = +100.000 m; ΔN = 800100 − 800000 = +100.000 m.',
        'D = √(100² + 100²) = √20,000 = 141.4214 m.',
        'WCB = atan2(100, 100) × 180/π = 45.0000° (45° 00\' 00").',
      ],
      finalResult: 'D = 141.4214 m, WCB = 45° 00\' 00"',
    },
    assumptionsAndLimitations: 'Bearing is undefined when A and B are coincident (ΔE = 0 and ΔN = 0). Uses atan2(ΔE, ΔN) to resolve all four quadrants unambiguously.',
    relatedModule: 'distance',
    relatedModuleLabel: 'Open Module 3: Distance Calculator',
    keywords: ['inverse', 'join', 'atan2', 'distance', 'bearing from coordinates'],
  },

  // 5. Traverse Computation
  {
    id: 'trav-angle-sum',
    title: 'Closed Traverse Theoretical Angle Sum',
    category: FormulaCategory.TRAVERSE_COMPUTATION,
    expression: 'Σθ_interior = ( n − 2 ) × 180°    and    Σθ_exterior = ( n + 2 ) × 180°',
    variables: [
      { symbol: 'n', name: 'Number of Vertices / Sides', definition: 'Count of stations in the closed polygon loop (n ≥ 3)', units: 'Integer count' },
      { symbol: 'Σθ_interior', name: 'Sum of Interior Angles', definition: 'Exact Euclidean polygon sum', units: 'Degrees' },
      { symbol: 'Σθ_exterior', name: 'Sum of Exterior Angles', definition: 'Theoretical exterior angle sum', units: 'Degrees' },
    ],
    units: 'Degrees.',
    whenToUse: 'Checking angular misclosure f_θ = Σθ_observed − Σθ_theoretical in a closed-loop polygon traverse.',
    workedExample: {
      scenario: 'A 5-sided closed traverse (n = 5) has observed interior angles summing to 540° 01\' 15".',
      steps: [
        'Theoretical sum: (5 − 2) × 180° = 3 × 180° = 540° 00\' 00".',
        'Angular misclosure: f_θ = 540° 01\' 15" − 540° 00\' 00" = +0° 01\' 15" (+75").',
        'Equal correction per station: c_i = −75" / 5 = −15".',
      ],
      finalResult: 'Σθ_theoretical = 540° 00\' 00", f_θ = +75"',
    },
    assumptionsAndLimitations: 'Valid for non-self-intersecting simple planar polygons. Spherical excess must be added on very large geodetic loops (> 100 km²).',
    relatedModule: 'adjustment',
    relatedModuleLabel: 'Open Module 5: Traverse Adjustment',
    keywords: ['polygon', 'interior angles', 'angular misclosure', 'closed traverse'],
  },
  {
    id: 'trav-bearing-prop',
    title: 'Sequential Bearing Propagation (Angles to Right)',
    category: FormulaCategory.TRAVERSE_COMPUTATION,
    expression: 'WCB_next = ( WCB_prev + 180° + θ_right ) mod 360°',
    variables: [
      { symbol: 'WCB_prev', name: 'Previous Forward Bearing', definition: 'Forward WCB of incoming leg', units: 'Degrees [0°, 360°)' },
      { symbol: 'θ_right', name: 'Clockwise Angle to Right', definition: 'Horizontal clockwise angle from backsight to foresight', units: 'Degrees' },
      { symbol: 'WCB_next', name: 'Next Forward Bearing', definition: 'Computed forward WCB of outgoing leg', units: 'Degrees [0°, 360°)' },
    ],
    units: 'Degrees (or DMS converted to decimal degrees).',
    whenToUse: 'Computing sequential leg bearings through a traverse from balanced horizontal angles.',
    workedExample: {
      scenario: 'Incoming leg AB has WCB = 90° 00\' 00". Clockwise angle to right at B from A to C is θ_B = 90° 00\' 00".',
      steps: [
        'Back bearing BA = (90° + 180°) mod 360° = 270°.',
        'Add clockwise angle at B: 270° + 90° = 360°.',
        'Normalize mod 360°: WCB_BC = 0° 00\' 00" (Due North).',
      ],
      finalResult: 'WCB_BC = 0° 00\' 00"',
    },
    assumptionsAndLimitations: 'Sign matters: for left deflection angles or counter-clockwise interior angles, replace +θ_right with −θ_left.',
    relatedModule: 'traverse',
    relatedModuleLabel: 'Open Module 4: Traverse Computation',
    keywords: ['bearing propagation', 'angles to right', 'backsight', 'traverse legs'],
  },
  {
    id: 'trav-misclosure',
    title: 'Traverse Linear Misclosure Components',
    category: FormulaCategory.TRAVERSE_COMPUTATION,
    expression: 'f_N = ΣΔN − (N_end − N_start),   f_E = ΣΔE − (E_end − E_start),   e = √(f_N² + f_E²)',
    variables: [
      { symbol: 'f_N, f_E', name: 'Latitude & Departure Misclosures', definition: 'Unadjusted coordinate closing discrepancies', units: 'm' },
      { symbol: 'ΣΔN, ΣΔE', name: 'Summed Latitudes & Departures', definition: 'Algebraic sums of unadjusted leg components', units: 'm' },
      { symbol: 'e', name: 'Linear Misclosure', definition: 'Total vector misclosure distance', units: 'm' },
    ],
    units: 'Metres (m).',
    whenToUse: 'Quantifying closure error before applying Bowditch or Transit Rule adjustments on Closed or Link traverses.',
    workedExample: {
      scenario: 'A closed loop (expected ΔN = 0, ΔE = 0) sums to ΣΔN = −0.400 m and ΣΔE = +0.400 m.',
      steps: [
        'f_N = −0.400 − 0 = −0.400 m; f_E = +0.400 − 0 = +0.400 m.',
        'e = √( (−0.400)² + 0.400² ) = √(0.16 + 0.16) = √0.32 = 0.5657 m.',
      ],
      finalResult: 'e = 0.5657 m (f_N = −0.400 m, f_E = +0.400 m)',
    },
    assumptionsAndLimitations: 'Positive misclosure (observed > control) produces negative corrections (C = −f). Does not apply to unanchored open traverses.',
    relatedModule: 'adjustment',
    relatedModuleLabel: 'Open Module 5: Traverse Adjustment',
    keywords: ['misclosure', 'f_N', 'f_E', 'linear error', 'closed loop', 'link traverse'],
  },

  // 6. Traverse Adjustment
  {
    id: 'adj-bowditch',
    title: 'Bowditch (Compass) Rule Linear Adjustment',
    category: FormulaCategory.TRAVERSE_ADJUSTMENT,
    expression: 'C_ΔN,i = −f_N × ( L_i / ΣL )    and    C_ΔE,i = −f_E × ( L_i / ΣL )',
    variables: [
      { symbol: 'C_ΔN,i, C_ΔE,i', name: 'Leg Corrections', definition: 'Corrections added to leg i Latitude and Departure', units: 'm' },
      { symbol: 'f_N, f_E', name: 'Traverse Misclosures', definition: 'Linear misclosures in Latitude and Departure', units: 'm' },
      { symbol: 'L_i', name: 'Leg Distance', definition: 'Horizontal length of traverse leg i', units: 'm' },
      { symbol: 'ΣL', name: 'Total Perimeter / Length', definition: 'Sum of all traverse leg lengths (ΣL > 0)', units: 'm' },
    ],
    units: 'Metres (m).',
    whenToUse: 'Standard engineering traverse adjustment assuming comparable angular and distance measurement precision.',
    workedExample: {
      scenario: 'Total length ΣL = 600.000 m, f_N = −0.400 m, f_E = +0.400 m, Leg 1 length L_1 = 150.000 m.',
      steps: [
        'Weight ratio: L_1 / ΣL = 150.000 / 600.000 = 0.25.',
        'C_ΔN,1 = −(−0.400) × 0.25 = +0.1000 m.',
        'C_ΔE,1 = −(+0.400) × 0.25 = −0.1000 m.',
      ],
      finalResult: 'C_ΔN,1 = +0.1000 m, C_ΔE,1 = −0.1000 m',
    },
    assumptionsAndLimitations: 'Requires ΣL > 0. Changes both bearings and lengths slightly across adjusted stations; not a substitute for least-squares adjustment on complex networks.',
    relatedModule: 'adjustment',
    relatedModuleLabel: 'Open Module 5: Traverse Adjustment',
    keywords: ['bowditch', 'compass rule', 'traverse adjustment', 'corrections'],
  },
  {
    id: 'adj-transit',
    title: 'Transit Rule Linear Adjustment',
    category: FormulaCategory.TRAVERSE_ADJUSTMENT,
    expression: 'C_ΔN,i = −f_N × ( |ΔN_i| / Σ|ΔN| )    and    C_ΔE,i = −f_E × ( |ΔE_i| / Σ|ΔE| )',
    variables: [
      { symbol: 'C_ΔN,i, C_ΔE,i', name: 'Leg Corrections', definition: 'Corrections added to leg i Latitude and Departure', units: 'm' },
      { symbol: '|ΔN_i|, |ΔE_i|', name: 'Absolute Components', definition: 'Magnitude of leg i unadjusted Latitude and Departure', units: 'm' },
      { symbol: 'Σ|ΔN|, Σ|ΔE|', name: 'Component Magnitude Sums', definition: 'Sums of absolute Latitudes and absolute Departures across all legs', units: 'm' },
    ],
    units: 'Metres (m).',
    whenToUse: 'Adjusting traverses where horizontal angles are measured with significantly higher precision than distances.',
    workedExample: {
      scenario: 'f_N = −0.400 m, leg |ΔN_1| = 100.000 m, and Σ|ΔN| = 200.400 m.',
      steps: [
        'Magnitude share: 100.000 / 200.400 = 0.499002.',
        'C_ΔN,1 = −(−0.400) × 0.499002 = +0.1996 m.',
      ],
      finalResult: 'C_ΔN,1 = +0.1996 m',
    },
    assumptionsAndLimitations: 'Undefined if Σ|ΔN| = 0 with non-zero f_N (e.g., purely East-West baseline), or Σ|ΔE| = 0 with non-zero f_E. Orientation-dependent.',
    relatedModule: 'adjustment',
    relatedModuleLabel: 'Open Module 5: Traverse Adjustment',
    keywords: ['transit rule', 'traverse adjustment', 'latitude', 'departure'],
  },
  {
    id: 'adj-weighted-angle',
    title: 'Inverse-Weight Angular Misclosure Distribution',
    category: FormulaCategory.TRAVERSE_ADJUSTMENT,
    expression: 'c_i = −f_θ × ( (1 / w_i) / Σ(1 / w_k) )',
    variables: [
      { symbol: 'c_i', name: 'Angle Correction', definition: 'Correction added to observed angle i', units: 'Degrees or Arcseconds' },
      { symbol: 'f_θ', name: 'Angular Misclosure', definition: 'Σθ_observed − Σθ_theoretical', units: 'Same as c_i' },
      { symbol: 'w_i', name: 'Observation Weight', definition: 'Relative precision weight (w_i > 0; higher w means more reliable)', units: 'Dimensionless' },
    ],
    units: 'Degrees, arcminutes, or arcseconds.',
    whenToUse: 'Distributing angular misclosure when angles were measured with varying numbers of rounds or precision weights.',
    workedExample: {
      scenario: 'Three angles have f_θ = +0.06° with weights w = [1, 2, 2].',
      steps: [
        'Inverse weights: 1/w = [1.0, 0.5, 0.5]; sum Σ(1/w) = 2.0.',
        'c_1 = −0.06° × (1.0 / 2.0) = −0.0300°.',
        'c_2 = c_3 = −0.06° × (0.5 / 2.0) = −0.0150°.',
        'Check sum: −0.030 + (−0.015) + (−0.015) = −0.060° = −f_θ.',
      ],
      finalResult: 'c = [−0.030°, −0.015°, −0.015°]',
    },
    assumptionsAndLimitations: 'Requires strictly positive weights (w_i > 0) supplied for every observed angle; reduces to equal correction c_i = −f_θ / n when all weights are equal.',
    relatedModule: 'adjustment',
    relatedModuleLabel: 'Open Module 5: Traverse Adjustment',
    keywords: ['weighted', 'angular correction', 'inverse weight', 'balancing'],
  },

  // 7. Levelling
  {
    id: 'lvl-hi',
    title: 'Height of Instrument (Collimation) Method',
    category: FormulaCategory.LEVELLING,
    expression: 'HI = RL_BM + BS    and    RL_point = HI − IS (or FS)',
    variables: [
      { symbol: 'HI', name: 'Height of Instrument', definition: 'Elevation of the horizontal collimation plane', units: 'm' },
      { symbol: 'RL_BM', name: 'Benchmark Reduced Level', definition: 'Known elevation of backsight station', units: 'm' },
      { symbol: 'BS, IS, FS', name: 'Staff Readings', definition: 'Backsight, Intermediate Sight, and Foresight vertical staff readings', units: 'm' },
      { symbol: 'RL_point', name: 'Point Reduced Level', definition: 'Calculated elevation of target station', units: 'm' },
    ],
    units: 'Metres (m) above datum.',
    whenToUse: 'Rapid elevation computation during levelling runs with many intermediate sights from each setup (e.g., cross-sections, setting out).',
    workedExample: {
      scenario: 'Benchmark RL = 100.500 m, BS = 1.425 m, followed by FS = 2.115 m onto TP-1.',
      steps: [
        'HI = 100.500 + 1.425 = 101.925 m.',
        'RL_TP1 = 101.925 − 2.115 = 99.810 m.',
        'Arithmetic check: ΣBS − ΣFS = 1.425 − 2.115 = −0.690 m = 99.810 − 100.500.',
      ],
      finalResult: 'HI = 101.925 m, RL_TP1 = 99.810 m',
    },
    assumptionsAndLimitations: 'Verify page reduction with ΣBS − ΣFS = RL_last − RL_first. Note that HI check does not automatically verify intermediate sight arithmetic unless summed individually.',
    keywords: ['levelling', 'height of instrument', 'collimation', 'backsight', 'foresight', 'reduced level'],
  },
  {
    id: 'lvl-rise-fall',
    title: 'Rise and Fall Levelling Reduction',
    category: FormulaCategory.LEVELLING,
    expression: 'Δh = Reading_prev − Reading_next    and    RL_next = RL_prev + Δh',
    variables: [
      { symbol: 'Reading_prev', name: 'Previous Staff Reading', definition: 'BS or previous IS from the same instrument setup', units: 'm' },
      { symbol: 'Reading_next', name: 'Next Staff Reading', definition: 'Subsequent IS or FS from the same instrument setup', units: 'm' },
      { symbol: 'Δh', name: 'Rise (+) or Fall (−)', definition: 'Elevation change between consecutive points', units: 'm' },
      { symbol: 'RL', name: 'Reduced Level', definition: 'Elevation relative to height datum', units: 'm' },
    ],
    units: 'Metres (m).',
    whenToUse: 'Differential bench-mark runs requiring an explicit arithmetic check on every single intermediate and change point.',
    workedExample: {
      scenario: 'From a single setup: Station A reading = 2.340 m (RL_A = 50.000 m), Station B reading = 1.810 m.',
      steps: [
        'Δh = 2.340 − 1.810 = +0.530 m (Rise of 0.530 m).',
        'RL_B = 50.000 + 0.530 = 50.530 m.',
        'Complete check: ΣBS − ΣFS = ΣRise − ΣFall = RL_last − RL_first.',
      ],
      finalResult: 'Rise = +0.530 m, RL_B = 50.530 m',
    },
    assumptionsAndLimitations: 'Requires equal backsight and foresight lengths to cancel collimation, Earth curvature, and symmetric refraction errors.',
    keywords: ['rise and fall', 'levelling', 'reduced level', 'benchmark'],
  },
  {
    id: 'lvl-curv-ref',
    title: 'Combined Earth Curvature and Atmospheric Refraction',
    category: FormulaCategory.LEVELLING,
    expression: 'c_cr = −(1 − k) × D² / (2R) ≈ −0.0675 × D_km²',
    variables: [
      { symbol: 'c_cr', name: 'Combined Correction to Staff', definition: 'Correction applied to an observed staff reading (negative)', units: 'm' },
      { symbol: 'D_km', name: 'Sight Distance', definition: 'Horizontal sight length from instrument to staff', units: 'km' },
      { symbol: 'R', name: 'Mean Earth Radius', definition: 'Approx. 6,371,000 m', units: 'm' },
      { symbol: 'k', name: 'Refraction Coefficient', definition: 'Standard atmospheric coefficient k ≈ 0.14', units: 'Dimensionless' },
    ],
    units: 'D_km in kilometres; c_cr in metres.',
    whenToUse: 'Long trigonometric heighting shots or unequal backsight/foresight levelling spans where curvature and refraction do not cancel.',
    workedExample: {
      scenario: 'A sight of D = 2.000 km is observed with standard k ≈ 0.14 (combined coefficient 0.0675 m/km²).',
      steps: [
        'c_cr ≈ −0.0675 × (2.000)² = −0.0675 × 4 = −0.2700 m.',
        'Because curvature lowers the curved surface away from the level line (making staff readings too high), subtract 0.2700 m from the staff reading (or add +0.2700 m when computing Δh = HI − (FS + c_cr)).',
      ],
      finalResult: 'c_cr ≈ −0.2700 m on staff reading',
    },
    assumptionsAndLimitations: 'Approximate standard model (k varies strongly with vertical temperature gradient near ground, especially around sunrise/noon). Balanced sight distances eliminate curvature cleanly.',
    keywords: ['curvature', 'refraction', 'levelling', '0.0675', 'trigonometric heighting'],
  },
  {
    id: 'lvl-reciprocal',
    title: 'Reciprocal Levelling Elevation Difference',
    category: FormulaCategory.LEVELLING,
    expression: 'Δh_AB = [ (a_1 − b_1) + (a_2 − b_2) ] / 2',
    variables: [
      { symbol: 'a_1, b_1', name: 'Setup 1 Readings (near A)', definition: 'Staff readings on A and B from instrument set near A', units: 'm' },
      { symbol: 'a_2, b_2', name: 'Setup 2 Readings (near B)', definition: 'Staff readings on A and B from instrument set near B', units: 'm' },
      { symbol: 'Δh_AB', name: 'Height Difference (RL_B − RL_A)', definition: 'True elevation gain from A to B', units: 'm' },
    ],
    units: 'Metres (m).',
    whenToUse: 'Transferring elevations across wide valleys, rivers, or highways where an intermediate setup cannot equalize sight lengths.',
    workedExample: {
      scenario: 'Near A: a_1 = 1.250 m, b_1 = 1.870 m. Near B: a_2 = 1.410 m, b_2 = 1.990 m.',
      steps: [
        'Setup 1 apparent Δh: a_1 − b_1 = 1.250 − 1.870 = −0.620 m.',
        'Setup 2 apparent Δh: a_2 − b_2 = 1.410 − 1.990 = −0.580 m.',
        'Mean elevation difference: Δh_AB = (−0.620 + (−0.580)) / 2 = −0.600 m.',
      ],
      finalResult: 'Δh_AB = −0.600 m (Station B is 0.600 m lower than A)',
    },
    assumptionsAndLimitations: 'Eliminates collimation and curvature errors exactly; assumes atmospheric refraction k remains unchanged between reciprocal setups (observe nearly simultaneously).',
    keywords: ['reciprocal levelling', 'river crossing', 'collimation', 'refraction'],
  },

  // 8. Area Computation
  {
    id: 'area-shoelace',
    title: 'Coordinate (Shoelace / Gauss) Area Formula',
    category: FormulaCategory.AREA_COMPUTATION,
    expression: 'A = 0.5 × | Σ_{i=1..n} ( E_i × N_{i+1} − E_{i+1} × N_i ) |',
    variables: [
      { symbol: 'A', name: 'Polygon Area', definition: 'Enclosed planar area of non-self-intersecting polygon', units: 'm²' },
      { symbol: 'E_i, N_i', name: 'Vertex Coordinates', definition: 'Ordered boundary coordinates with (E_{n+1}, N_{n+1}) = (E_1, N_1)', units: 'm' },
      { symbol: 'n', name: 'Vertex Count', definition: 'Number of boundary corners (n ≥ 3)', units: 'Integer count' },
    ],
    units: 'Square metres (m²), convertible to hectares (÷ 10,000) or acres.',
    whenToUse: 'Computing exact planar land parcel areas from adjusted traverse station coordinates.',
    workedExample: {
      scenario: 'Rectangular parcel with corners (0,0), (100,0), (100,50), (0,50) m.',
      steps: [
        'Cross-products (E_i N_{i+1} − E_{i+1} N_i):',
        '1→2: (0×0 − 100×0) = 0; 2→3: (100×50 − 100×0) = +5,000.',
        '3→4: (100×50 − 0×50) = +5,000; 4→1: (0×0 − 0×50) = 0.',
        'Sum = 10,000 → A = 0.5 × |10,000| = 5,000.000 m² = 0.5000 ha.',
      ],
      finalResult: 'A = 5,000.000 m² (0.5000 ha)',
    },
    assumptionsAndLimitations: 'Vertices must be ordered strictly sequentially (clockwise or counter-clockwise) without self-intersecting edges.',
    relatedModule: 'converter',
    relatedModuleLabel: 'Open Module 7: Unit Converter',
    keywords: ['shoelace', 'gauss area', 'parcel area', 'coordinates', 'hectares'],
  },
  {
    id: 'area-trapezoidal',
    title: 'Trapezoidal Rule (Offset Strip Area)',
    category: FormulaCategory.AREA_COMPUTATION,
    expression: 'A = d × [ (O_1 + O_n) / 2 + O_2 + O_3 + … + O_{n−1} ]',
    variables: [
      { symbol: 'd', name: 'Chainage Interval', definition: 'Constant spacing between consecutive perpendicular offsets', units: 'm' },
      { symbol: 'O_1 … O_n', name: 'Boundary Offsets', definition: 'Perpendicular offsets measured from baseline to irregular boundary', units: 'm' },
      { symbol: 'n', name: 'Number of Offsets', definition: 'Any integer n ≥ 2', units: 'Integer count' },
    ],
    units: 'Square metres (m²).',
    whenToUse: 'Estimating area bounded by a straight survey chain line and a roughly straight piecewise-linear irregular edge (e.g., road/stream strip).',
    workedExample: {
      scenario: 'Spacing d = 10.0 m with 4 offsets O = [2.0, 4.0, 5.0, 3.0] m.',
      steps: [
        'Average end offsets: (2.0 + 3.0) / 2 = 2.5 m.',
        'Add interior offsets: 2.5 + 4.0 + 5.0 = 11.5 m.',
        'Multiply by strip width: A = 10.0 × 11.5 = 115.0 m².',
      ],
      finalResult: 'A = 115.000 m²',
    },
    assumptionsAndLimitations: 'Approximates the irregular boundary by straight line segments between consecutive offsets. Works for any number of strips (odd or even).',
    relatedModule: 'converter',
    relatedModuleLabel: 'Open Module 7: Unit Converter',
    keywords: ['trapezoidal rule', 'offsets', 'irregular boundary', 'strip area'],
  },
  {
    id: 'area-simpson',
    title: 'Simpson’s 1/3 Rule (Parabolic Offset Area)',
    category: FormulaCategory.AREA_COMPUTATION,
    expression: 'A = (d / 3) × [ (O_1 + O_n) + 4 × ΣO_even + 2 × ΣO_odd_interior ]',
    variables: [
      { symbol: 'd', name: 'Equal Offset Interval', definition: 'Uniform spacing between offsets', units: 'm' },
      { symbol: 'O_even', name: 'Even-Indexed Offsets', definition: 'O_2, O_4, …, O_{n−1}', units: 'm' },
      { symbol: 'O_odd_interior', name: 'Interior Odd Offsets', definition: 'O_3, O_5, …, O_{n−2}', units: 'm' },
      { symbol: 'n', name: 'Number of Offsets', definition: 'Must be an ODD integer (n ≥ 3, even number of strips)', units: 'Odd integer' },
    ],
    units: 'Square metres (m²).',
    whenToUse: 'Computing higher-accuracy areas along smoothly curved boundaries (streams, shorelines, embankments) with equal offset intervals.',
    workedExample: {
      scenario: 'Spacing d = 10.0 m with 5 offsets O = [2.0, 5.0, 6.0, 5.0, 2.0] m.',
      steps: [
        'Ends: O_1 + O_5 = 2.0 + 2.0 = 4.0 m.',
        '4 × even offsets: 4 × (5.0 + 5.0) = 40.0 m.',
        '2 × interior odd offsets: 2 × 6.0 = 12.0 m.',
        'A = (10.0 / 3) × (4.0 + 40.0 + 12.0) = (10 / 3) × 56 = 186.6667 m².',
      ],
      finalResult: 'A = 186.6667 m²',
    },
    assumptionsAndLimitations: 'Requires an ODD number of equally spaced ordinates; if an even number of ordinates exists, compute the final odd trapezoid separately.',
    keywords: ['simpson rule', 'parabolic', 'curved boundary', 'offsets', 'area'],
  },

  // 9. Curves and Setting-Out
  {
    id: 'curve-elements',
    title: 'Simple Circular Curve Elements',
    category: FormulaCategory.CURVES_SETTING_OUT,
    expression: 'T = R tan(Δ/2),   L_c = R·Δ_rad,   C = 2R sin(Δ/2),   E_s = R(sec(Δ/2) − 1),   M = R(1 − cos(Δ/2))',
    variables: [
      { symbol: 'R', name: 'Curve Radius', definition: 'Circular arc radius', units: 'm' },
      { symbol: 'Δ', name: 'Deflection / Central Angle', definition: 'Total intersection angle between tangents', units: 'Radians in L_c; Degrees/Rad in trig' },
      { symbol: 'T', name: 'Tangent Length', definition: 'Distance from PC to PI and PI to PT', units: 'm' },
      { symbol: 'L_c', name: 'Arc Curve Length', definition: 'Arc distance along curve from PC to PT', units: 'm' },
      { symbol: 'C', name: 'Long Chord', definition: 'Straight chord between PC and PT', units: 'm' },
      { symbol: 'E_s, M', name: 'External & Mid-Ordinate', definition: 'External secant distance (PI to curve) & mid-ordinate', units: 'm' },
    ],
    units: 'Linear elements in metres; Δ in degrees/radians.',
    whenToUse: 'Horizontal road, rail, and pipeline alignment design and computing PC/PT chainages prior to setting out.',
    workedExample: {
      scenario: 'Circular curve of radius R = 300.000 m with intersection angle Δ = 60° 00\' 00" (Δ/2 = 30°).',
      steps: [
        'T = 300.000 × tan(30°) = 300 × 0.57735027 = 173.2051 m.',
        'L_c = 300.000 × (60 × π / 180) = 300 × (π/3) = 314.1593 m.',
        'C = 2 × 300.000 × sin(30°) = 600 × 0.5 = 300.0000 m.',
        'M = 300 × (1 − cos(30°)) = 40.1924 m.',
      ],
      finalResult: 'T = 173.2051 m, L_c = 314.1593 m, C = 300.0000 m',
    },
    assumptionsAndLimitations: 'Arc definition (used in highway/metric practice). Applies to constant-radius circular arcs without clothoid transition spirals.',
    keywords: ['circular curve', 'tangent length', 'long chord', 'mid-ordinate', 'setting out', 'pc', 'pt'],
  },
  {
    id: 'curve-rankine',
    title: 'Rankine’s Tangential Deflection Angle',
    category: FormulaCategory.CURVES_SETTING_OUT,
    expression: 'δ_i = ( l_i / (2R) ) × (180° / π)    [in degrees]    and    Δ_k = Σ_{j=1..k} δ_j',
    variables: [
      { symbol: 'δ_i', name: 'Incremental Deflection Angle', definition: 'Angle per sub-arc l_i from tangent at PC', units: 'Degrees' },
      { symbol: 'Δ_k', name: 'Cumulative Deflection Angle', definition: 'Total total-station deflection from tangent to peg k', units: 'Degrees' },
      { symbol: 'l_i', name: 'Sub-Arc / Chord Length', definition: 'Curve increment between consecutive pegs', units: 'm' },
      { symbol: 'R', name: 'Curve Radius', definition: 'Design radius of circular curve', units: 'm' },
    ],
    units: 'l_i and R in metres; δ_i in degrees/DMS.',
    whenToUse: 'Setting out circular curve centreline pegs by theodolite/total station deflection angles from PC.',
    workedExample: {
      scenario: 'Radius R = 300.000 m, initial sub-arc l_1 = 20.000 m.',
      steps: [
        'δ_1 (radians) = l_1 / (2R) = 20.000 / 600.000 = 0.03333333 rad.',
        'Convert to degrees: 0.03333333 × (180 / π) = 1.909859°.',
        'Convert to DMS: 1° 54\' 35.49".',
      ],
      finalResult: 'δ_1 = 1.909859° (1° 54\' 35.49")',
    },
    assumptionsAndLimitations: 'Exact for arc length l_i along the circle; setting out with straight chord l_i introduces negligible error only when l_i ≤ R/20 (otherwise use exact chord c_i = 2R sin(δ_i)).',
    keywords: ['rankine', 'deflection angle', 'setting out', 'curve pegs'],
  },

  // 10. Geodesy and Coordinate Systems
  {
    id: 'geod-radii',
    title: 'Ellipsoidal Radii of Curvature (M and N)',
    category: FormulaCategory.GEODESY_COORDINATE_SYSTEMS,
    expression: 'M = a(1 − e²) / (1 − e² sin²φ)^(3/2)    and    N = a / √(1 − e² sin²φ)',
    variables: [
      { symbol: 'M', name: 'Meridian Radius of Curvature', definition: 'Radius of curvature in North–South meridian plane', units: 'm' },
      { symbol: 'N', name: 'Prime Vertical Radius', definition: 'Radius of curvature in East–West prime vertical plane', units: 'm' },
      { symbol: 'a', name: 'Semi-Major Axis', definition: 'Equatorial radius (WGS84: 6,378,137.0 m)', units: 'm' },
      { symbol: 'e²', name: 'First Eccentricity Squared', definition: 'e² = 2f − f² (WGS84: 0.00669437999014)', units: 'Dimensionless' },
      { symbol: 'φ', name: 'Geodetic Latitude', definition: 'Ellipsoidal latitude', units: 'Radians / Degrees' },
    ],
    units: 'M, N, and a in metres.',
    whenToUse: 'Converting geodetic arc lengths to Δφ and Δλ, computing 3D ECEF coordinates, or calculating elevation scale factors.',
    workedExample: {
      scenario: 'Evaluate WGS84 M and N at the Equator (φ = 0°), where a = 6,378,137.0 m and e² = 0.00669437999014.',
      steps: [
        'At φ = 0°, sin(φ) = 0, so (1 − e² sin²φ) = 1.0.',
        'N(0°) = 6,378,137.0 / 1 = 6,378,137.000 m.',
        'M(0°) = 6,378,137.0 × (1 − 0.00669437999014) = 6,335,439.327 m.',
      ],
      finalResult: 'N(0°) = 6,378,137.000 m, M(0°) = 6,335,439.327 m',
    },
    assumptionsAndLimitations: 'M ≤ N everywhere except at the poles where M = N = a / √(1 − e²). Specific to the reference ellipsoid parameters (e.g., WGS84/GRS80).',
    keywords: ['geodesy', 'ellipsoid', 'wgs84', 'curvature radius', 'meridian', 'prime vertical'],
  },
  {
    id: 'geod-scale-factor',
    title: 'Combined Grid Scale Factor (CSF) Reduction',
    category: FormulaCategory.GEODESY_COORDINATE_SYSTEMS,
    expression: 'k_elev = R_φ / (R_φ + H),   CSF = k_grid × k_elev,   D_grid = CSF × D_ground',
    variables: [
      { symbol: 'k_elev', name: 'Elevation Scale Factor', definition: 'Reduces ground horizontal distance to reference ellipsoid', units: 'Dimensionless' },
      { symbol: 'k_grid', name: 'Map Projection Point Scale', definition: 'Transverse Mercator / UTM scale distortion factor', units: 'Dimensionless' },
      { symbol: 'CSF', name: 'Combined Scale Factor', definition: 'Product converting ground horizontal distance to grid distance', units: 'Dimensionless' },
      { symbol: 'R_φ', name: 'Mean Local Radius', definition: 'Mean ellipsoidal radius √(MN) ≈ 6,371,000 m', units: 'm' },
      { symbol: 'H', name: 'Ellipsoidal Height', definition: 'Height above reference ellipsoid', units: 'm' },
    ],
    units: 'Distances and heights in metres; scale factors dimensionless.',
    whenToUse: 'Bridging ground-level total station distances with projected grid coordinates (such as UTM or State Plane).',
    workedExample: {
      scenario: 'Measured horizontal ground distance D_ground = 1,000.000 m with k_grid = 0.999600 and k_elev = 0.999920.',
      steps: [
        'CSF = 0.999600 × 0.999920 = 0.99952003.',
        'D_grid = 0.99952003 × 1,000.000 = 999.5200 m.',
      ],
      finalResult: 'CSF = 0.999520, D_grid = 999.5200 m',
    },
    assumptionsAndLimitations: 'Exact ellipsoid height H (not orthometric height alone, unless geoid undulation N_geoid is small for the tolerance). Coordova Modules 1–5 operate strictly on planar/grid distances.',
    relatedModule: 'converter',
    relatedModuleLabel: 'Open Module 7: Unit Converter',
    keywords: ['scale factor', 'csf', 'utm', 'elevation factor', 'grid vs ground', 'projection'],
  },

  // 11. Photogrammetry and GIS Fundamentals
  {
    id: 'photo-scale',
    title: 'Vertical Aerial Photograph Scale',
    category: FormulaCategory.PHOTOGRAMMETRY_GIS,
    expression: 'S_photo = f / ( H − h )    [expressed as 1 : M where M = (H − h) / f]',
    variables: [
      { symbol: 'S_photo', name: 'Photo Scale Fraction', definition: 'Ratio of photo distance to ground distance', units: 'Dimensionless' },
      { symbol: 'f', name: 'Calibrated Focal Length', definition: 'Camera principal distance', units: 'm (convert from mm!)' },
      { symbol: 'H', name: 'Flying Height Above Datum', definition: 'Sensor altitude above reference datum (MSL/ellipsoid)', units: 'm' },
      { symbol: 'h', name: 'Terrain Elevation', definition: 'Ground point elevation above same datum', units: 'm' },
    ],
    units: 'Convert f, H, and h to identical linear units (metres) before dividing.',
    whenToUse: 'Flight planning, drone/aerial mapping mission design, and estimating nominal photo scale over variable terrain.',
    workedExample: {
      scenario: 'Aerial camera f = 150 mm (0.150 m) flying at H = 1,650 m over terrain at h = 150 m.',
      steps: [
        'Height above ground: H − h = 1,650 − 150 = 1,500 m.',
        'Scale denominator M = 1,500 / 0.150 = 10,000.',
        'Scale fraction S_photo = 1 / 10,000 (1 : 10,000).',
      ],
      finalResult: 'S_photo = 1 : 10,000',
    },
    assumptionsAndLimitations: 'Applies to truly vertical nadir-looking photographs over flat terrain at elevation h. Scale varies continuously across hilly relief.',
    keywords: ['photogrammetry', 'photo scale', 'focal length', 'flying height', 'uav', 'drone'],
  },
  {
    id: 'photo-gsd',
    title: 'Ground Sample Distance (GSD)',
    category: FormulaCategory.PHOTOGRAMMETRY_GIS,
    expression: 'GSD = p × ( H_AGL / f )',
    variables: [
      { symbol: 'GSD', name: 'Ground Sample Distance', definition: 'Ground footprint width represented by one image pixel', units: 'm/pixel (or cm/pixel)' },
      { symbol: 'p', name: 'Sensor Pixel Pitch', definition: 'Physical center-to-center spacing of sensor pixels', units: 'm (1 μm = 10⁻⁶ m)' },
      { symbol: 'H_AGL', name: 'Altitude Above Ground Level', definition: 'H − h above target terrain', units: 'm' },
      { symbol: 'f', name: 'Focal Length', definition: 'Camera focal length', units: 'm' },
    ],
    units: 'p, H_AGL, and f in metres (GSD × 100 gives cm/pixel).',
    whenToUse: 'Planning UAV/GIS orthomosaic resolution requirements before flying a mapping survey.',
    workedExample: {
      scenario: 'Drone camera with p = 4.0 μm (4.0 × 10⁻⁶ m), f = 50 mm (0.050 m), flying at H_AGL = 250 m.',
      steps: [
        'Scale denominator M = H_AGL / f = 250 / 0.050 = 5,000.',
        'GSD = 4.0 × 10⁻⁶ m × 5,000 = 0.0200 m.',
        'In centimetres: 0.0200 × 100 = 2.00 cm/pixel.',
      ],
      finalResult: 'GSD = 0.0200 m/pixel (2.00 cm/pixel)',
    },
    assumptionsAndLimitations: 'Geometric nadir GSD only; effective spatial interpretability also depends on motion blur, lens MTF, and oblique tilt.',
    keywords: ['gsd', 'ground sample distance', 'pixel pitch', 'gis', 'orthomosaic', 'uav'],
  },
  {
    id: 'photo-relief',
    title: 'Radial Relief Displacement on Vertical Photos',
    category: FormulaCategory.PHOTOGRAMMETRY_GIS,
    expression: 'd_r = ( r × Δh ) / ( H − h_base )',
    variables: [
      { symbol: 'd_r', name: 'Relief Displacement', definition: 'Radial shift on photo relative to vertical nadir projection', units: 'mm (same as r)' },
      { symbol: 'r', name: 'Radial Photo Distance', definition: 'Distance on photo from nadir point to displaced top of feature', units: 'mm' },
      { symbol: 'Δh', name: 'Object Height Above Base', definition: 'Elevation of top relative to object base / datum', units: 'm' },
      { symbol: 'H − h_base', name: 'Height Above Feature Base', definition: 'Flying height relative to the base plane', units: 'm' },
    ],
    units: 'd_r shares units with r (typically mm); Δh and H share units (metres).',
    whenToUse: 'Estimating building/tree lean in non-orthorectified aerial imagery or measuring tall vertical structure heights from single vertical photos.',
    workedExample: {
      scenario: 'Tower top appears at r = 80.0 mm from nadir; flying height above ground base is 1,200.0 m; tower height Δh = 60.0 m.',
      steps: [
        'd_r = (80.0 mm × 60.0 m) / 1,200.0 m.',
        'd_r = 4,800 / 1,200 = +4.00 mm radially outward from nadir.',
      ],
      finalResult: 'd_r = +4.00 mm radially outward',
    },
    assumptionsAndLimitations: 'Strictly radial from the nadir point only on genuinely vertical photographs; zero at nadir (r = 0). Orthorectification with a DEM removes relief displacement in GIS.',
    keywords: ['relief displacement', 'photogrammetry', 'nadir', 'building lean', 'orthorectification'],
  },
];

export function searchFormulas(
  query: string,
  category?: FormulaCategory | null
): SurveyFormula[] {
  const q = query.trim().toLowerCase();
  return SURVEYING_FORMULAS.filter((f) => {
    if (category && f.category !== category) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      f.title,
      FORMULA_CATEGORY_INFO[f.category].title,
      f.expression,
      f.whenToUse,
      f.assumptionsAndLimitations,
      ...f.keywords,
      ...f.variables.map((v) => `${v.symbol} ${v.name} ${v.definition}`),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function getFormulaById(id: string): SurveyFormula | undefined {
  return SURVEYING_FORMULAS.find((f) => f.id === id);
}
