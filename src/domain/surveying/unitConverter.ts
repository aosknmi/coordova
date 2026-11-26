import {
  assertFiniteNumber,
  decimalToDms,
  degToRad,
  dmsToDecimal,
  formatDms,
  normalizeWcb,
  radToDeg,
} from './angleMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import { AreaConvertUnit, DmsValue, SurveyValidationError } from './types.ts';
export { AreaConvertUnit };

export enum ConverterCategory {
  DISTANCE = 'DISTANCE',
  AREA = 'AREA',
  ANGULAR = 'ANGULAR',
  COORDINATE_NOTATION = 'COORDINATE_NOTATION',
}

export enum DistanceConvertUnit {
  MILLIMETRES = 'MILLIMETRES',
  CENTIMETRES = 'CENTIMETRES',
  METRES = 'METRES',
  KILOMETRES = 'KILOMETRES',
  INCHES = 'INCHES',
  FEET = 'FEET',
  YARDS = 'YARDS',
  MILES = 'MILES',
}

export enum AngularConvertUnit {
  DECIMAL_DEGREES = 'DECIMAL_DEGREES',
  DMS = 'DMS',
  RADIANS = 'RADIANS',
  GRADIANS = 'GRADIANS',
}

export enum CoordinateConversionMode {
  PLANAR_UNITS_PRECISION = 'PLANAR_UNITS_PRECISION',
  GEOGRAPHIC_DD_TO_DMS = 'GEOGRAPHIC_DD_TO_DMS',
  GEOGRAPHIC_DMS_TO_DD = 'GEOGRAPHIC_DMS_TO_DD',
}

export enum GeographicAxis {
  UNSPECIFIED = 'UNSPECIFIED',
  LATITUDE = 'LATITUDE',
  LONGITUDE = 'LONGITUDE',
}

export interface UnitDefinition<T extends string> {
  unit: T;
  name: string;
  symbol: string;
  factorToBase: number;
  exactRelation: string;
}

export const DISTANCE_UNIT_DEFS: Record<DistanceConvertUnit, UnitDefinition<DistanceConvertUnit>> = {
  [DistanceConvertUnit.MILLIMETRES]: {
    unit: DistanceConvertUnit.MILLIMETRES,
    name: 'Millimetres',
    symbol: 'mm',
    factorToBase: 0.001,
    exactRelation: '1 mm = 0.001 m (exact)',
  },
  [DistanceConvertUnit.CENTIMETRES]: {
    unit: DistanceConvertUnit.CENTIMETRES,
    name: 'Centimetres',
    symbol: 'cm',
    factorToBase: 0.01,
    exactRelation: '1 cm = 0.01 m (exact)',
  },
  [DistanceConvertUnit.METRES]: {
    unit: DistanceConvertUnit.METRES,
    name: 'Metres',
    symbol: 'm',
    factorToBase: 1,
    exactRelation: '1 m = 1 m (SI base)',
  },
  [DistanceConvertUnit.KILOMETRES]: {
    unit: DistanceConvertUnit.KILOMETRES,
    name: 'Kilometres',
    symbol: 'km',
    factorToBase: 1000,
    exactRelation: '1 km = 1000 m (exact)',
  },
  [DistanceConvertUnit.INCHES]: {
    unit: DistanceConvertUnit.INCHES,
    name: 'Inches',
    symbol: 'in',
    factorToBase: 0.0254,
    exactRelation: '1 in = 0.0254 m (exact international)',
  },
  [DistanceConvertUnit.FEET]: {
    unit: DistanceConvertUnit.FEET,
    name: 'Feet',
    symbol: 'ft',
    factorToBase: 0.3048,
    exactRelation: '1 ft = 0.3048 m (exact international)',
  },
  [DistanceConvertUnit.YARDS]: {
    unit: DistanceConvertUnit.YARDS,
    name: 'Yards',
    symbol: 'yd',
    factorToBase: 0.9144,
    exactRelation: '1 yd = 0.9144 m (exact international)',
  },
  [DistanceConvertUnit.MILES]: {
    unit: DistanceConvertUnit.MILES,
    name: 'Miles',
    symbol: 'mi',
    factorToBase: 1609.344,
    exactRelation: '1 mi = 1609.344 m (exact statute mile)',
  },
};

const SQ_FT_TO_SQ_M = 0.3048 * 0.3048; // 0.09290304 exact
const SQ_YD_TO_SQ_M = 0.9144 * 0.9144; // 0.83612736 exact
const ACRE_TO_SQ_M = 43560 * SQ_FT_TO_SQ_M; // 4046.8564224 exact

export const AREA_UNIT_DEFS: Record<AreaConvertUnit, UnitDefinition<AreaConvertUnit>> = {
  [AreaConvertUnit.SQ_MILLIMETRES]: {
    unit: AreaConvertUnit.SQ_MILLIMETRES,
    name: 'Square millimetres',
    symbol: 'mm²',
    factorToBase: 1e-6,
    exactRelation: '1 mm² = 10⁻⁶ m² (exact)',
  },
  [AreaConvertUnit.SQ_CENTIMETRES]: {
    unit: AreaConvertUnit.SQ_CENTIMETRES,
    name: 'Square centimetres',
    symbol: 'cm²',
    factorToBase: 1e-4,
    exactRelation: '1 cm² = 10⁻⁴ m² (exact)',
  },
  [AreaConvertUnit.SQ_METRES]: {
    unit: AreaConvertUnit.SQ_METRES,
    name: 'Square metres',
    symbol: 'm²',
    factorToBase: 1,
    exactRelation: '1 m² = 1 m² (SI derived)',
  },
  [AreaConvertUnit.HECTARES]: {
    unit: AreaConvertUnit.HECTARES,
    name: 'Hectares',
    symbol: 'ha',
    factorToBase: 10000,
    exactRelation: '1 ha = 10,000 m² (exact)',
  },
  [AreaConvertUnit.SQ_KILOMETRES]: {
    unit: AreaConvertUnit.SQ_KILOMETRES,
    name: 'Square kilometres',
    symbol: 'km²',
    factorToBase: 1000000,
    exactRelation: '1 km² = 1,000,000 m² (exact)',
  },
  [AreaConvertUnit.SQ_FEET]: {
    unit: AreaConvertUnit.SQ_FEET,
    name: 'Square feet',
    symbol: 'ft²',
    factorToBase: SQ_FT_TO_SQ_M,
    exactRelation: '1 ft² = 0.09290304 m² (exact international)',
  },
  [AreaConvertUnit.SQ_YARDS]: {
    unit: AreaConvertUnit.SQ_YARDS,
    name: 'Square yards',
    symbol: 'yd²',
    factorToBase: SQ_YD_TO_SQ_M,
    exactRelation: '1 yd² = 0.83612736 m² (exact international)',
  },
  [AreaConvertUnit.ACRES]: {
    unit: AreaConvertUnit.ACRES,
    name: 'Acres',
    symbol: 'ac',
    factorToBase: ACRE_TO_SQ_M,
    exactRelation: '1 ac = 4046.8564224 m² (43,560 ft² exact)',
  },
};

export interface ScalarConversionResult<T extends string> {
  inputValue: number;
  fromUnit: T;
  toUnit: T;
  baseValue: number;
  outputValue: number;
  allUnits: Record<T, number>;
  notice?: string;
}

export interface AngularConversionInput {
  fromUnit: AngularConvertUnit;
  toUnit: AngularConvertUnit;
  value?: number;
  dms?: {
    degrees: number;
    minutes: number;
    seconds: number;
    isNegative?: boolean;
  };
  dmsSecondsPrecision?: number;
}

export interface AngularConversionResult {
  fromUnit: AngularConvertUnit;
  toUnit: AngularConvertUnit;
  signedDegrees: number;
  signedDms: DmsValue;
  signedRadians: number;
  signedGradians: number;
  signedOutputNumeric: number | null;
  signedOutputFormatted: string;
  normalizedWcbDegrees: number;
  normalizedWcbDms: DmsValue;
  normalizedWcbRadians: number;
  normalizedWcbGradians: number;
  normalizedOutputFormatted: string;
  isNegative: boolean;
  isMultiRevolutionOrOutOfCircle: boolean;
}

export interface PlanarCoordinateConversionResult {
  inputEasting: number;
  inputNorthing: number;
  fromUnit: DistanceConvertUnit;
  toUnit: DistanceConvertUnit;
  outputEasting: number;
  outputNorthing: number;
  formattedEasting: string;
  formattedNorthing: string;
  precisionDecimals: number;
  disclaimer: string;
}

export interface GeographicNotationConversionResult {
  direction: 'DD_TO_DMS' | 'DMS_TO_DD';
  axis: GeographicAxis;
  decimalDegrees: number;
  dms: DmsValue;
  formattedDms: string;
  formattedDmsWithHemisphere: string;
  formattedDecimal: string;
  secondsPrecision: number;
  disclaimer: string;
}

function assertResultFinite(value: number, label: string): number {
  if (!Number.isFinite(value)) {
    throw new SurveyValidationError(`${label} exceeds finite Double precision range.`);
  }
  return value;
}

/**
 * Pure double-precision Distance Conversion with exact international factors.
 */
export function convertDistance(
  value: number,
  fromUnit: DistanceConvertUnit,
  toUnit: DistanceConvertUnit
): ScalarConversionResult<DistanceConvertUnit> {
  assertFiniteNumber(value, 'Distance value', 'value');

  const fromDef = DISTANCE_UNIT_DEFS[fromUnit];
  const toDef = DISTANCE_UNIT_DEFS[toUnit];
  const baseMetres = assertResultFinite(value * fromDef.factorToBase, 'Base metre value');
  const outputValue =
    fromUnit === toUnit
      ? value
      : assertResultFinite(baseMetres / toDef.factorToBase, 'Converted distance');

  const allUnits = {} as Record<DistanceConvertUnit, number>;
  (Object.keys(DISTANCE_UNIT_DEFS) as DistanceConvertUnit[]).forEach((u) => {
    allUnits[u] =
      u === fromUnit
        ? value
        : assertResultFinite(baseMetres / DISTANCE_UNIT_DEFS[u].factorToBase, DISTANCE_UNIT_DEFS[u].name);
  });

  return {
    inputValue: value,
    fromUnit,
    toUnit,
    baseValue: baseMetres,
    outputValue,
    allUnits,
    notice:
      value < 0
        ? 'Negative distance represents a signed offset or delta rather than a positive ground span.'
        : undefined,
  };
}

/**
 * Pure double-precision Area Conversion with exact international factors.
 */
export function convertArea(
  value: number,
  fromUnit: AreaConvertUnit,
  toUnit: AreaConvertUnit
): ScalarConversionResult<AreaConvertUnit> {
  assertFiniteNumber(value, 'Area value', 'value');

  const fromDef = AREA_UNIT_DEFS[fromUnit];
  const toDef = AREA_UNIT_DEFS[toUnit];
  const baseSqMetres = assertResultFinite(value * fromDef.factorToBase, 'Base square-metre value');
  const outputValue =
    fromUnit === toUnit
      ? value
      : assertResultFinite(baseSqMetres / toDef.factorToBase, 'Converted area');

  const allUnits = {} as Record<AreaConvertUnit, number>;
  (Object.keys(AREA_UNIT_DEFS) as AreaConvertUnit[]).forEach((u) => {
    allUnits[u] =
      u === fromUnit
        ? value
        : assertResultFinite(baseSqMetres / AREA_UNIT_DEFS[u].factorToBase, AREA_UNIT_DEFS[u].name);
  });

  return {
    inputValue: value,
    fromUnit,
    toUnit,
    baseValue: baseSqMetres,
    outputValue,
    allUnits,
    notice:
      value < 0
        ? 'Negative area represents a signed area difference rather than a physical parcel area.'
        : undefined,
  };
}

const DEG_PER_GON = 0.9; // Exact: 360 / 400
const GON_PER_DEG = 10 / 9;

/**
 * Pure double-precision Angular Conversion preserving signed values and normalized WCB [0°, 360°).
 */
export function convertAngle(input: AngularConversionInput): AngularConversionResult {
  const secondsPrecision = input.dmsSecondsPrecision ?? 4;
  if (!Number.isInteger(secondsPrecision) || secondsPrecision < 0 || secondsPrecision > 6) {
    throw new SurveyValidationError('DMS seconds precision must be an integer between 0 and 6.');
  }

  let signedDegrees: number;
  if (input.fromUnit === AngularConvertUnit.DMS) {
    if (!input.dms) {
      throw new SurveyValidationError('Degrees, minutes, and seconds are required.');
    }
    signedDegrees = dmsToDecimal(input.dms.degrees, input.dms.minutes, input.dms.seconds, {
      allowNegative: true,
      isNegative: input.dms.isNegative,
    });
  } else {
    if (input.value === undefined) {
      throw new SurveyValidationError('Angle input value is required.');
    }
    assertFiniteNumber(input.value, 'Angle value', 'value');
    switch (input.fromUnit) {
      case AngularConvertUnit.DECIMAL_DEGREES:
        signedDegrees = input.value;
        break;
      case AngularConvertUnit.RADIANS:
        signedDegrees = radToDeg(input.value);
        break;
      case AngularConvertUnit.GRADIANS:
        signedDegrees = input.value * DEG_PER_GON;
        break;
    }
  }

  assertResultFinite(signedDegrees, 'Angle in decimal degrees');

  const signedRadians =
    input.fromUnit === AngularConvertUnit.RADIANS && input.value !== undefined
      ? input.value
      : assertResultFinite(degToRad(signedDegrees), 'Angle in radians');

  const signedGradians =
    input.fromUnit === AngularConvertUnit.GRADIANS && input.value !== undefined
      ? input.value
      : assertResultFinite(signedDegrees * GON_PER_DEG, 'Angle in gradians');

  const signedDms = decimalToDms(signedDegrees, secondsPrecision);

  const normalizedWcbDegrees = normalizeWcb(signedDegrees);
  const normalizedWcbDms = decimalToDms(normalizedWcbDegrees, secondsPrecision);
  const normalizedWcbRadians = degToRad(normalizedWcbDegrees);
  const normalizedWcbGradians = normalizedWcbDegrees * GON_PER_DEG;

  let signedOutputNumeric: number | null;
  let signedOutputFormatted: string;
  let normalizedOutputFormatted: string;

  switch (input.toUnit) {
    case AngularConvertUnit.DECIMAL_DEGREES:
      signedOutputNumeric = signedDegrees;
      signedOutputFormatted = `${formatFixedClean(signedDegrees, 8)}°`;
      normalizedOutputFormatted = `${formatFixedClean(normalizedWcbDegrees, 8)}°`;
      break;
    case AngularConvertUnit.DMS:
      signedOutputNumeric = null;
      signedOutputFormatted = formatDms(signedDms, secondsPrecision);
      normalizedOutputFormatted = formatDms(normalizedWcbDms, secondsPrecision);
      break;
    case AngularConvertUnit.RADIANS:
      signedOutputNumeric = signedRadians;
      signedOutputFormatted = `${formatFixedClean(signedRadians, 10)} rad`;
      normalizedOutputFormatted = `${formatFixedClean(normalizedWcbRadians, 10)} rad`;
      break;
    case AngularConvertUnit.GRADIANS:
      signedOutputNumeric = signedGradians;
      signedOutputFormatted = `${formatFixedClean(signedGradians, 8)} gon`;
      normalizedOutputFormatted = `${formatFixedClean(normalizedWcbGradians, 8)} gon`;
      break;
  }

  return {
    fromUnit: input.fromUnit,
    toUnit: input.toUnit,
    signedDegrees,
    signedDms,
    signedRadians,
    signedGradians,
    signedOutputNumeric,
    signedOutputFormatted,
    normalizedWcbDegrees,
    normalizedWcbDms,
    normalizedWcbRadians,
    normalizedWcbGradians,
    normalizedOutputFormatted,
    isNegative: signedDegrees < 0,
    isMultiRevolutionOrOutOfCircle: signedDegrees < 0 || signedDegrees >= 360,
  };
}

/**
 * Converts planar Easting/Northing coordinates between linear units and formats at a chosen display precision.
 * Does NOT perform a CRS/datum/projection transformation.
 */
export function convertPlanarCoordinates(params: {
  easting: number;
  northing: number;
  fromUnit: DistanceConvertUnit;
  toUnit: DistanceConvertUnit;
  precisionDecimals?: number;
}): PlanarCoordinateConversionResult {
  assertFiniteNumber(params.easting, 'Easting', 'easting');
  assertFiniteNumber(params.northing, 'Northing', 'northing');
  const precisionDecimals = params.precisionDecimals ?? 4;
  if (!Number.isInteger(precisionDecimals) || precisionDecimals < 0 || precisionDecimals > 8) {
    throw new SurveyValidationError('Display precision must be an integer between 0 and 8.');
  }

  const eastRes = convertDistance(params.easting, params.fromUnit, params.toUnit);
  const northRes = convertDistance(params.northing, params.fromUnit, params.toUnit);

  return {
    inputEasting: params.easting,
    inputNorthing: params.northing,
    fromUnit: params.fromUnit,
    toUnit: params.toUnit,
    outputEasting: eastRes.outputValue,
    outputNorthing: northRes.outputValue,
    formattedEasting: formatFixedClean(eastRes.outputValue, precisionDecimals),
    formattedNorthing: formatFixedClean(northRes.outputValue, precisionDecimals),
    precisionDecimals,
    disclaimer:
      'Linear unit scaling & display precision only — NOT a Coordinate Reference System (CRS), datum, or map projection transformation.',
  };
}

function validateGeographicAxisRange(decimalDegrees: number, axis: GeographicAxis): void {
  if (axis === GeographicAxis.LATITUDE && (decimalDegrees < -90 || decimalDegrees > 90)) {
    throw new SurveyValidationError('Geographic Latitude must be between -90° and +90°.');
  }
  if (axis === GeographicAxis.LONGITUDE && (decimalDegrees < -180 || decimalDegrees > 180)) {
    throw new SurveyValidationError('Geographic Longitude must be between -180° and +180°.');
  }
}

function formatDmsWithHemisphere(dms: DmsValue, axis: GeographicAxis, secondsPrecision: number): string {
  const absStr = formatDms({ ...dms, sign: 1 }, secondsPrecision);
  if (axis === GeographicAxis.LATITUDE) {
    return `${absStr} ${dms.sign < 0 ? 'S' : 'N'}`;
  }
  if (axis === GeographicAxis.LONGITUDE) {
    return `${absStr} ${dms.sign < 0 ? 'W' : 'E'}`;
  }
  return formatDms(dms, secondsPrecision);
}

/**
 * Converts geographic coordinate notation between Decimal Degrees and DMS on the same CRS/datum.
 */
export function convertCoordinateNotation(params: {
  direction: 'DD_TO_DMS' | 'DMS_TO_DD';
  axis: GeographicAxis;
  decimalDegrees?: number;
  dms?: { degrees: number; minutes: number; seconds: number; isNegative?: boolean };
  secondsPrecision?: number;
  decimalPrecision?: number;
}): GeographicNotationConversionResult {
  const secondsPrecision = params.secondsPrecision ?? 4;
  const decimalPrecision = params.decimalPrecision ?? 7;
  if (!Number.isInteger(secondsPrecision) || secondsPrecision < 0 || secondsPrecision > 6) {
    throw new SurveyValidationError('Seconds precision must be an integer between 0 and 6.');
  }
  if (!Number.isInteger(decimalPrecision) || decimalPrecision < 0 || decimalPrecision > 10) {
    throw new SurveyValidationError('Decimal degree precision must be an integer between 0 and 10.');
  }

  let dd: number;
  if (params.direction === 'DD_TO_DMS') {
    if (params.decimalDegrees === undefined) {
      throw new SurveyValidationError('Decimal degree coordinate is required.');
    }
    dd = assertFiniteNumber(params.decimalDegrees, 'Decimal degrees', 'decimalDegrees');
  } else {
    if (!params.dms) {
      throw new SurveyValidationError('Degrees, minutes, and seconds are required.');
    }
    dd = dmsToDecimal(params.dms.degrees, params.dms.minutes, params.dms.seconds, {
      allowNegative: true,
      isNegative: params.dms.isNegative,
    });
  }

  validateGeographicAxisRange(dd, params.axis);
  const dms = decimalToDms(dd, secondsPrecision);

  return {
    direction: params.direction,
    axis: params.axis,
    decimalDegrees: dd,
    dms,
    formattedDms: formatDms(dms, secondsPrecision),
    formattedDmsWithHemisphere: formatDmsWithHemisphere(dms, params.axis, secondsPrecision),
    formattedDecimal: `${formatFixedClean(dd, decimalPrecision)}°`,
    secondsPrecision,
    disclaimer:
      'Coordinate notation conversion only (DD ↔ DMS within the same CRS/datum). Does not convert geographic coordinates into planar Easting/Northing.',
  };
}

/**
 * Clean precision formatter suitable for UI display without truncating internal Doubles.
 */
export function formatConverterNumber(value: number, maxDecimals = 6): string {
  assertFiniteNumber(value, 'Value');
  if (Math.abs(value) === 0) {
    return '0';
  }
  if (Math.abs(value) >= 1e12 || (Math.abs(value) > 0 && Math.abs(value) < 1e-8)) {
    return value.toExponential(6);
  }
  const fixed = formatFixedClean(value, maxDecimals);
  // Trim unnecessary trailing fractional zeros while keeping clean legibility
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
}
