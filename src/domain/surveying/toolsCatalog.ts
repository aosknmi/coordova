export type TopLevelTab = 'home' | 'projects' | 'tools' | 'reports' | 'profile';

export type ModuleRoute =
  | 'coordinate'
  | 'bearing'
  | 'distance'
  | 'traverse'
  | 'adjustment'
  | 'reports'
  | 'converter'
  | 'formulas'
  | 'transformation'
  | 'area'
  | 'horizontal-curve'
  | 'levelling'
  | 'setting-out';

export type AppRoute = TopLevelTab | ModuleRoute;

export type ToolCategoryId =
  | 'BASIC_SURVEYING'
  | 'TRAVERSE_SURVEYING'
  | 'SURVEY_DOCUMENTATION'
  | 'SURVEY_UTILITIES'
  | 'ADVANCED_SURVEYING';

export type ToolStatus = 'READY' | 'IN_DEVELOPMENT';

export interface ToolModuleDefinition {
  moduleNumber: number;
  id: string;
  route: ModuleRoute | null;
  categoryId: ToolCategoryId;
  title: string;
  shortTitle: string;
  description: string;
  status: ToolStatus;
  keywords: string[];
  featured?: boolean;
}

export interface ToolCategoryDefinition {
  id: ToolCategoryId;
  order: number;
  code: string;
  title: string;
  shortLabel: string;
  description: string;
}

export const TOOL_CATEGORIES: ToolCategoryDefinition[] = [
  {
    id: 'BASIC_SURVEYING',
    order: 1,
    code: 'Category 1',
    title: 'Basic Surveying Computations',
    shortLabel: 'Basic',
    description: 'Core forward coordinate, bearing conversion, and inverse join calculations.',
  },
  {
    id: 'TRAVERSE_SURVEYING',
    order: 2,
    code: 'Category 2',
    title: 'Traverse Surveying',
    shortLabel: 'Traverse',
    description: 'Sequential multi-leg traverse reduction and Bowditch / Transit balancing.',
  },
  {
    id: 'SURVEY_DOCUMENTATION',
    order: 3,
    code: 'Category 3',
    title: 'Survey Documentation',
    shortLabel: 'Documentation',
    description: 'Technical report compilation, previewing, and offline PDF / CSV export.',
  },
  {
    id: 'SURVEY_UTILITIES',
    order: 4,
    code: 'Category 4',
    title: 'Survey Utilities',
    shortLabel: 'Utilities',
    description: 'Unit conversions, verified formula reference, and 2D coordinate transformations.',
  },
  {
    id: 'ADVANCED_SURVEYING',
    order: 5,
    code: 'Category 5',
    title: 'Advanced Surveying',
    shortLabel: 'Advanced',
    description:
      'Parcel area, simple circular horizontal curves, levelling computations, and setting-out tools.',
  },
];

export const TOOL_MODULES: ToolModuleDefinition[] = [
  {
    moduleNumber: 1,
    id: 'coordinate',
    route: 'coordinate',
    categoryId: 'BASIC_SURVEYING',
    title: 'Coordinate Calculator',
    shortTitle: 'Coordinates',
    description:
      'Compute target Easting, Northing, Latitude (ΔN), and Departure (ΔE) from WCB or QB and distance.',
    status: 'READY',
    keywords: ['coordinate', 'easting', 'northing', 'departure', 'latitude', 'forward', 'station'],
    featured: true,
  },
  {
    moduleNumber: 2,
    id: 'bearing',
    route: 'bearing',
    categoryId: 'BASIC_SURVEYING',
    title: 'Bearing Calculator',
    shortTitle: 'Bearings',
    description:
      'Convert Whole Circle Bearings (WCB), Quadrantal Bearings (QB), DMS, and decimal degrees.',
    status: 'READY',
    keywords: ['bearing', 'wcb', 'qb', 'dms', 'azimuth', 'quadrant', 'normalize'],
    featured: true,
  },
  {
    moduleNumber: 3,
    id: 'distance',
    route: 'distance',
    categoryId: 'BASIC_SURVEYING',
    title: 'Distance Calculator',
    shortTitle: 'Distance',
    description:
      'Inverse join between Point A and Point B for horizontal distance, ΔE, ΔN, WCB, and QB.',
    status: 'READY',
    keywords: ['distance', 'inverse', 'join', 'delta e', 'delta n', 'bearing', 'two points'],
    featured: true,
  },
  {
    moduleNumber: 4,
    id: 'traverse',
    route: 'traverse',
    categoryId: 'TRAVERSE_SURVEYING',
    title: 'Sequential Traverse Computation',
    shortTitle: 'Traverse',
    description:
      'Propagate multi-leg traverse stations sequentially with coordinate schedule and CSV export.',
    status: 'READY',
    keywords: ['traverse', 'sequential', 'legs', 'stations', 'schedule', 'closing misclosure'],
    featured: true,
  },
  {
    moduleNumber: 5,
    id: 'adjustment',
    route: 'adjustment',
    categoryId: 'TRAVERSE_SURVEYING',
    title: 'Traverse Adjustment',
    shortTitle: 'Adjustment',
    description:
      'Angular misclosure balancing, Bowditch (Compass) and Transit Rule adjustments, and relative precision.',
    status: 'READY',
    keywords: ['adjustment', 'bowditch', 'transit', 'compass', 'misclosure', 'angular', 'balancing'],
  },
  {
    moduleNumber: 6,
    id: 'reports',
    route: 'reports',
    categoryId: 'SURVEY_DOCUMENTATION',
    title: 'Survey Reports and Document Generation',
    shortTitle: 'Survey Reports',
    description:
      'Generate, preview, save, duplicate, and export multi-page PDF and CSV surveying reports.',
    status: 'READY',
    keywords: ['report', 'pdf', 'csv', 'export', 'document', 'documentation', 'snapshot'],
  },
  {
    moduleNumber: 7,
    id: 'converter',
    route: 'converter',
    categoryId: 'SURVEY_UTILITIES',
    title: 'Unit Converter',
    shortTitle: 'Unit Converter',
    description:
      'Convert distance, area, signed & normalized angles (DMS/rad/gon), and coordinate notations.',
    status: 'READY',
    keywords: ['unit', 'converter', 'metres', 'hectares', 'acres', 'feet', 'gradians', 'radians'],
  },
  {
    moduleNumber: 8,
    id: 'formulas',
    route: 'formulas',
    categoryId: 'SURVEY_UTILITIES',
    title: 'Surveying Formula Library',
    shortTitle: 'Formula Library',
    description:
      'Offline reference library of 33 surveying equations across 11 categories with worked examples.',
    status: 'READY',
    keywords: ['formula', 'library', 'equations', 'reference', 'examples', 'bowditch', 'shoelace'],
  },
  {
    moduleNumber: 9,
    id: 'transformation',
    route: 'transformation',
    categoryId: 'SURVEY_UTILITIES',
    title: 'Coordinate Transformation',
    shortTitle: 'Coordinate Transform',
    description:
      '2D Helmert Similarity, Affine, Rigid T+R, Translation & Rotation via least squares with RMSE.',
    status: 'READY',
    keywords: ['transformation', 'helmert', 'affine', 'similarity', 'datum', 'rmse', 'least squares'],
  },
  {
    moduleNumber: 10,
    id: 'area',
    route: 'area',
    categoryId: 'ADVANCED_SURVEYING',
    title: 'Area Computation',
    shortTitle: 'Area Computation',
    description:
      'Polygon area by coordinate (shoelace) method, perimeter, CW/CCW check, and topology validation.',
    status: 'READY',
    keywords: ['area', 'shoelace', 'polygon', 'parcel', 'perimeter', 'hectares', 'acres'],
  },
  {
    moduleNumber: 11,
    id: 'horizontal-curve',
    route: 'horizontal-curve',
    categoryId: 'ADVANCED_SURVEYING',
    title: 'Horizontal Curve Computation',
    shortTitle: 'Horizontal Curves',
    description:
      'Simple circular curve elements (T, L, LC, E, M), PC/PI/PT chainages, and proportional curve diagram.',
    status: 'READY',
    keywords: ['curve', 'horizontal curve', 'radius', 'tangent', 'deflection', 'chainage'],
  },
  {
    moduleNumber: 12,
    id: 'levelling',
    route: 'levelling',
    categoryId: 'ADVANCED_SURVEYING',
    title: 'Levelling Computation',
    shortTitle: 'Levelling',
    description:
      'Height of Instrument (HI) & Rise and Fall reduction, arithmetic checks, misclosure, and adjustment.',
    status: 'READY',
    keywords: ['levelling', 'leveling', 'benchmark', 'rise and fall', 'hi', 'reduced level', 'backsight', 'foresight'],
  },
  {
    moduleNumber: 13,
    id: 'setting-out',
    route: 'setting-out',
    categoryId: 'ADVANCED_SURVEYING',
    title: 'Setting-Out Computation',
    shortTitle: 'Setting-Out',
    description:
      'Polar stakeout bearings and horizontal distances from occupied control station and backsight.',
    status: 'READY',
    keywords: ['setting-out', 'stakeout', 'polar', 'backsight', 'control station'],
  },
];

export const FEATURED_TOOLS: ToolModuleDefinition[] = TOOL_MODULES.filter((t) => t.featured);
