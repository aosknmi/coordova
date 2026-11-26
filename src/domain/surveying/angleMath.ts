import {
  AngleFormat,
  BearingMode,
  BearingResult,
  DmsValue,
  Quadrant,
  QuadrantalBearing,
  SurveyValidationError,
} from './types.ts';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EPSILON = 1e-12;

export function assertFiniteNumber(value: number, label: string, field?: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new SurveyValidationError(`${label} must be a valid finite number.`, field);
  }
  return value;
}

export function degToRad(degrees: number): number {
  assertFiniteNumber(degrees, 'Angle in degrees');
  return degrees * DEG_TO_RAD;
}

export function radToDeg(radians: number): number {
  assertFiniteNumber(radians, 'Angle in radians');
  return radians * RAD_TO_DEG;
}

/**
 * Normalizes any angle in degrees into [0, 360) using double precision.
 */
export function normalizeWcb(degrees: number): number {
  assertFiniteNumber(degrees, 'Bearing');
  let normalized = ((degrees % 360) + 360) % 360;
  if (Math.abs(normalized - 360) < EPSILON || Math.abs(normalized) < EPSILON) {
    normalized = 0;
  }
  return normalized;
}

/**
 * Converts Degrees, Minutes, Seconds into Decimal Degrees.
 * Negative degrees apply to the entire angle: e.g. -45° 30' 00" = -45.5°.
 */
export function dmsToDecimal(
  degrees: number,
  minutes: number,
  seconds: number,
  options?: { allowNegative?: boolean; isNegative?: boolean }
): number {
  assertFiniteNumber(degrees, 'Degrees', 'degrees');
  assertFiniteNumber(minutes, 'Minutes', 'minutes');
  assertFiniteNumber(seconds, 'Seconds', 'seconds');

  const isNeg = degrees < 0 || Object.is(degrees, -0) || Boolean(options?.isNegative);
  const allowNegative = options?.allowNegative ?? true;
  if (!allowNegative && isNeg) {
    throw new SurveyValidationError('Degrees cannot be negative for this bearing format.', 'degrees');
  }

  if (!Number.isInteger(degrees)) {
    throw new SurveyValidationError('Degrees must be a whole integer in DMS format.', 'degrees');
  }
  if (!Number.isInteger(minutes)) {
    throw new SurveyValidationError('Minutes must be a whole integer in DMS format.', 'minutes');
  }
  if (minutes < 0 || minutes >= 60) {
    throw new SurveyValidationError('Minutes must be between 0 and 59.', 'minutes');
  }
  if (seconds < 0 || seconds >= 60) {
    throw new SurveyValidationError('Seconds must be >= 0 and < 60.', 'seconds');
  }

  const sign = isNeg ? -1 : 1;
  const absDegrees = Math.abs(degrees);
  return sign * (absDegrees + minutes / 60 + seconds / 3600);
}

/**
 * Converts Decimal Degrees into Degrees, Minutes, Seconds with carry-over rounding protection.
 */
export function decimalToDms(decimalDegrees: number, secondsDecimals = 2): DmsValue {
  assertFiniteNumber(decimalDegrees, 'Decimal degrees', 'decimalDegrees');
  if (!Number.isInteger(secondsDecimals) || secondsDecimals < 0 || secondsDecimals > 6) {
    throw new SurveyValidationError('Seconds precision must be an integer between 0 and 6.');
  }

  const sign: 1 | -1 = decimalDegrees < 0 ? -1 : 1;
  const absValue = Math.abs(decimalDegrees);
  const factor = Math.pow(10, secondsDecimals);
  const totalSeconds = Math.round(absValue * 3600 * factor) / factor;

  let degrees = Math.floor(totalSeconds / 3600);
  const remAfterDeg = totalSeconds - degrees * 3600;
  let minutes = Math.floor(remAfterDeg / 60);
  let seconds = Math.round((remAfterDeg - minutes * 60) * factor) / factor;

  if (seconds >= 60) {
    seconds = 0;
    minutes += 1;
  }
  if (minutes >= 60) {
    minutes = 0;
    degrees += 1;
  }

  return {
    sign: degrees === 0 && minutes === 0 && seconds === 0 ? 1 : sign,
    degrees,
    minutes,
    seconds,
  };
}

/**
 * Converts a Whole Circle Bearing (0° to 360°, normalized to [0, 360)) to Quadrantal Bearing.
 */
export function wcbToQb(wcbDegrees: number): QuadrantalBearing {
  assertFiniteNumber(wcbDegrees, 'Whole Circle Bearing', 'bearing');
  const wcb = normalizeWcb(wcbDegrees);

  let quadrant: Quadrant;
  let angleDegrees: number;

  if (wcb <= 90) {
    quadrant = Quadrant.NE;
    angleDegrees = wcb;
  } else if (wcb <= 180) {
    quadrant = Quadrant.SE;
    angleDegrees = 180 - wcb;
  } else if (wcb < 270) {
    quadrant = Quadrant.SW;
    angleDegrees = wcb - 180;
  } else {
    quadrant = Quadrant.NW;
    angleDegrees = 360 - wcb;
  }

  if (Math.abs(angleDegrees) < EPSILON) {
    angleDegrees = 0;
  }

  const northSouth = quadrant === Quadrant.NE || quadrant === Quadrant.NW ? 'N' : 'S';
  const eastWest = quadrant === Quadrant.NE || quadrant === Quadrant.SE ? 'E' : 'W';

  return {
    quadrant,
    northSouth,
    eastWest,
    angleDegrees,
    angleDms: decimalToDms(angleDegrees, 2),
  };
}

/**
 * Converts a Quadrantal Bearing (Quadrant + 0°..90°) into Whole Circle Bearing [0, 360).
 */
export function qbToWcb(quadrant: Quadrant, angleDegrees: number): number {
  assertFiniteNumber(angleDegrees, 'Quadrantal bearing angle', 'bearing');
  if (angleDegrees < 0 || angleDegrees > 90) {
    throw new SurveyValidationError(
      'Quadrantal bearing angle must be between 0° and 90°.',
      'bearing'
    );
  }

  let rawWcb: number;
  switch (quadrant) {
    case Quadrant.NE:
      rawWcb = angleDegrees;
      break;
    case Quadrant.SE:
      rawWcb = 180 - angleDegrees;
      break;
    case Quadrant.SW:
      rawWcb = 180 + angleDegrees;
      break;
    case Quadrant.NW:
      rawWcb = 360 - angleDegrees;
      break;
  }

  return normalizeWcb(rawWcb);
}

/**
 * Parses and validates a Whole Circle Bearing (0° <= WCB <= 360°) in Decimal Degrees.
 * Note: 360° is accepted as an alias for 0° and normalized to 0°.
 */
export function validateAndNormalizeWcbInput(wcbDegrees: number): number {
  assertFiniteNumber(wcbDegrees, 'Whole Circle Bearing', 'bearing');
  if (wcbDegrees < 0 || wcbDegrees > 360) {
    throw new SurveyValidationError(
      'Whole Circle Bearing must be between 0° and 360°.',
      'bearing'
    );
  }
  return normalizeWcb(wcbDegrees);
}

export function formatDms(dms: DmsValue, secondsDecimals = 2): string {
  const prefix = dms.sign < 0 ? '-' : '';
  const deg = String(dms.degrees).padStart(2, '0');
  const min = String(dms.minutes).padStart(2, '0');
  const secParts = dms.seconds.toFixed(secondsDecimals).split('.');
  const secWhole = secParts[0].padStart(2, '0');
  const secStr = secParts.length > 1 ? `${secWhole}.${secParts[1]}` : secWhole;
  return `${prefix}${deg}° ${min}' ${secStr}"`;
}

export function formatQbDecimal(qb: QuadrantalBearing, decimals = 4): string {
  return `${qb.northSouth} ${qb.angleDegrees.toFixed(decimals)}° ${qb.eastWest}`;
}

export function formatQbDms(qb: QuadrantalBearing, secondsDecimals = 2): string {
  return `${qb.northSouth} ${formatDms(qb.angleDms, secondsDecimals)} ${qb.eastWest}`;
}

export interface BearingRestoreData {
  mode: BearingMode;
  inputAngleFormat: AngleFormat;
  quadrant: Quadrant;
  decimalInput: string;
  dmsDeg: string;
  dmsMin: string;
  dmsSec: string;
  primaryLabel: string;
  primaryValue: string;
  secondaryValue?: string;
  wcbForCompass: number;
  quadrantForCompass: Quadrant;
  details: { label: string; value: string }[];
}

function formatBearingNumberClean(value: number, decimals = 6): string {
  const threshold = 0.5 * Math.pow(10, -decimals);
  const clean = Math.abs(value) < threshold ? 0 : value;
  const fixed = clean.toFixed(decimals);
  return fixed === `-0.${'0'.repeat(decimals)}` || fixed === '-0' ? (0).toFixed(decimals) : fixed;
}

function formatDmsFieldStrings(dms: DmsValue): { dmsDeg: string; dmsMin: string; dmsSec: string } {
  const degPrefix = dms.sign < 0 ? '-' : '';
  return {
    dmsDeg: `${degPrefix}${dms.degrees}`,
    dmsMin: String(dms.minutes),
    dmsSec: String(Number(dms.seconds.toFixed(4))),
  };
}

function tryParseDmsString(raw?: string): DmsValue | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(-?)(\d+)\s*°\s*(\d+)\s*'\s*(\d+(?:\.\d+)?)\s*"$/);
  if (!match) return null;
  const isNeg = match[1] === '-';
  const degrees = Number.parseInt(match[2], 10);
  const minutes = Number.parseInt(match[3], 10);
  const seconds = Number.parseFloat(match[4]);
  if (!Number.isInteger(degrees) || !Number.isInteger(minutes) || !Number.isFinite(seconds)) {
    return null;
  }
  return {
    sign: isNeg && (degrees > 0 || minutes > 0 || seconds > 0) ? -1 : 1,
    degrees,
    minutes,
    seconds,
  };
}

function tryParseDecimalString(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/°$/, '').trim();
  if (!/^[-+]?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function tryParseLegacyQbDisplay(
  raw?: string
): { quadrant: Quadrant; angleDegrees: number; dms: DmsValue | null } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const nsMatch = trimmed.match(/^([NS])\s+(.+?)\s+([EW])$/i);
  if (!nsMatch) return null;
  const ns = nsMatch[1].toUpperCase();
  const ew = nsMatch[3].toUpperCase();
  const body = nsMatch[2].trim();
  const qMap: Record<string, Quadrant> = {
    NE: Quadrant.NE,
    SE: Quadrant.SE,
    SW: Quadrant.SW,
    NW: Quadrant.NW,
  };
  const quadrant = qMap[`${ns}${ew}`];
  if (!quadrant) return null;

  const parsedDms = tryParseDmsString(body);
  if (parsedDms) {
    const angleDegrees =
      parsedDms.degrees + parsedDms.minutes / 60 + parsedDms.seconds / 3600;
    return { quadrant, angleDegrees, dms: parsedDms };
  }
  const parsedDec = tryParseDecimalString(body);
  if (parsedDec !== null) {
    return { quadrant, angleDegrees: parsedDec, dms: null };
  }
  return null;
}

function quadrantalAngleFromWcb(wcbDegrees: number, quadrant: Quadrant): number {
  const wcb = normalizeWcb(wcbDegrees);
  switch (quadrant) {
    case Quadrant.NE:
      return Math.min(90, Math.max(0, wcb));
    case Quadrant.SE:
      return Math.min(90, Math.max(0, 180 - wcb));
    case Quadrant.SW:
      return Math.min(90, Math.max(0, wcb - 180));
    case Quadrant.NW:
      return Math.min(90, Math.max(0, 360 - wcb));
  }
}

const VALID_BEARING_MODES: ReadonlySet<BearingMode> = new Set<BearingMode>([
  'WCB_TO_QB',
  'QB_TO_WCB',
  'DMS_TO_DD',
  'DD_TO_DMS',
  'NORMALIZE',
]);

/**
 * Reconstructs the complete Bearing Calculator UI and calculation state from a saved BearingResult.
 * Handles explicit input metadata as well as backward-compatible legacy saved records.
 */
export function buildBearingRestoreState(
  record: BearingResult,
  fallbackFormat: AngleFormat = AngleFormat.DECIMAL
): BearingRestoreData {
  const mode: BearingMode = VALID_BEARING_MODES.has(record.mode) ? record.mode : 'WCB_TO_QB';
  const legacyDmsFromDisplay = tryParseDmsString(record.inputDisplay);
  const legacyDecFromDisplay = tryParseDecimalString(record.inputDisplay);
  const legacyQbFromDisplay = tryParseLegacyQbDisplay(record.inputDisplay);

  const normalizedWcb = normalizeWcb(
    Number.isFinite(record.normalizedWcbDegrees) ? record.normalizedWcbDegrees : record.decimalDegrees
  );
  const normalizedWcbDms = record.normalizedWcbDms ?? decimalToDms(normalizedWcb, 2);
  const standardQb = record.qb ?? wcbToQb(normalizedWcb);

  if (mode === 'DMS_TO_DD') {
    const rawDec = Number.isFinite(record.rawInputDecimal)
      ? (record.rawInputDecimal as number)
      : record.decimalDegrees;
    const dms = record.inputDms ?? legacyDmsFromDisplay ?? decimalToDms(rawDec, 2);
    const { dmsDeg, dmsMin, dmsSec } = formatDmsFieldStrings(dms);
    return {
      mode,
      inputAngleFormat: AngleFormat.DMS,
      quadrant: standardQb.quadrant,
      decimalInput: '',
      dmsDeg,
      dmsMin,
      dmsSec,
      primaryLabel: record.primaryLabel || 'Decimal Degrees',
      primaryValue: record.primaryValue || `${formatBearingNumberClean(rawDec, 6)}°`,
      secondaryValue: `Normalized WCB: ${formatBearingNumberClean(normalizedWcb, 6)}°`,
      wcbForCompass: normalizedWcb,
      quadrantForCompass: standardQb.quadrant,
      details: [
        { label: 'Exact Decimal Degrees', value: `${rawDec.toFixed(8)}°` },
        { label: 'Normalized WCB (0°–360°)', value: `${formatBearingNumberClean(normalizedWcb, 6)}°` },
        { label: 'Corresponding QB', value: formatQbDms(standardQb) },
      ],
    };
  }

  if (mode === 'DD_TO_DMS') {
    const rawDec = Number.isFinite(record.rawInputDecimal)
      ? (record.rawInputDecimal as number)
      : record.decimalDegrees;
    const dms = decimalToDms(rawDec, 2);
    return {
      mode,
      inputAngleFormat: AngleFormat.DECIMAL,
      quadrant: standardQb.quadrant,
      decimalInput: formatBearingNumberClean(rawDec, 6),
      dmsDeg: '',
      dmsMin: '',
      dmsSec: '',
      primaryLabel: record.primaryLabel || 'Degrees, Minutes, Seconds (DMS)',
      primaryValue: record.primaryValue || formatDms(dms, 2),
      secondaryValue: `${formatBearingNumberClean(rawDec, 6)}°`,
      wcbForCompass: normalizedWcb,
      quadrantForCompass: standardQb.quadrant,
      details: [
        { label: 'Degrees', value: `${dms.sign < 0 ? '-' : ''}${dms.degrees}°` },
        { label: 'Minutes', value: `${dms.minutes}'` },
        { label: 'Seconds', value: `${dms.seconds.toFixed(2)}"` },
        { label: 'Normalized WCB (0°–360°)', value: formatDms(normalizedWcbDms) },
        { label: 'Corresponding QB', value: formatQbDms(standardQb) },
      ],
    };
  }

  if (mode === 'QB_TO_WCB') {
    const restoredQuadrant =
      record.inputQuadrant ?? legacyQbFromDisplay?.quadrant ?? standardQb.quadrant;
    const angleFormat =
      record.inputAngleFormat ??
      (legacyQbFromDisplay?.dms ? AngleFormat.DMS : undefined) ??
      fallbackFormat;
    const rawQbAngle =
      record.rawInputDecimal ??
      legacyQbFromDisplay?.angleDegrees ??
      quadrantalAngleFromWcb(normalizedWcb, restoredQuadrant);

    if (angleFormat === AngleFormat.DMS) {
      const dms =
        record.inputDms ??
        legacyQbFromDisplay?.dms ??
        decimalToDms(rawQbAngle, 2);
      const { dmsDeg, dmsMin, dmsSec } = formatDmsFieldStrings({ ...dms, sign: 1 });
      return {
        mode,
        inputAngleFormat: AngleFormat.DMS,
        quadrant: restoredQuadrant,
        decimalInput: '',
        dmsDeg,
        dmsMin,
        dmsSec,
        primaryLabel: record.primaryLabel || 'Whole Circle Bearing (WCB)',
        primaryValue: record.primaryValue || formatDms(normalizedWcbDms),
        secondaryValue: `${formatBearingNumberClean(normalizedWcb, 6)}°`,
        wcbForCompass: normalizedWcb,
        quadrantForCompass: restoredQuadrant,
        details: [
          { label: 'Input Quadrant', value: restoredQuadrant },
          { label: 'WCB (Decimal Degrees)', value: `${formatBearingNumberClean(normalizedWcb, 6)}°` },
          { label: 'WCB (DMS)', value: formatDms(normalizedWcbDms) },
          { label: 'Standardized QB', value: formatQbDms(standardQb) },
        ],
      };
    }

    return {
      mode,
      inputAngleFormat: AngleFormat.DECIMAL,
      quadrant: restoredQuadrant,
      decimalInput: formatBearingNumberClean(rawQbAngle, 6),
      dmsDeg: '',
      dmsMin: '',
      dmsSec: '',
      primaryLabel: record.primaryLabel || 'Whole Circle Bearing (WCB)',
      primaryValue: record.primaryValue || formatDms(normalizedWcbDms),
      secondaryValue: `${formatBearingNumberClean(normalizedWcb, 6)}°`,
      wcbForCompass: normalizedWcb,
      quadrantForCompass: restoredQuadrant,
      details: [
        { label: 'Input Quadrant', value: restoredQuadrant },
        { label: 'WCB (Decimal Degrees)', value: `${formatBearingNumberClean(normalizedWcb, 6)}°` },
        { label: 'WCB (DMS)', value: formatDms(normalizedWcbDms) },
        { label: 'Standardized QB', value: formatQbDms(standardQb) },
      ],
    };
  }

  if (mode === 'NORMALIZE') {
    const rawAngle =
      record.rawInputDecimal ?? legacyDecFromDisplay ?? record.decimalDegrees;
    const angleFormat =
      record.inputAngleFormat ??
      (record.inputDms || legacyDmsFromDisplay ? AngleFormat.DMS : undefined) ??
      (legacyDecFromDisplay !== null ? AngleFormat.DECIMAL : fallbackFormat);

    if (angleFormat === AngleFormat.DMS) {
      const dms = record.inputDms ?? legacyDmsFromDisplay ?? decimalToDms(rawAngle, 2);
      const { dmsDeg, dmsMin, dmsSec } = formatDmsFieldStrings(dms);
      return {
        mode,
        inputAngleFormat: AngleFormat.DMS,
        quadrant: standardQb.quadrant,
        decimalInput: '',
        dmsDeg,
        dmsMin,
        dmsSec,
        primaryLabel: record.primaryLabel || 'Normalized Bearing (0° – 360°)',
        primaryValue: record.primaryValue || `${formatBearingNumberClean(normalizedWcb, 6)}°`,
        secondaryValue: formatDms(normalizedWcbDms, 2),
        wcbForCompass: normalizedWcb,
        quadrantForCompass: standardQb.quadrant,
        details: [
          { label: 'Input Angle', value: `${formatBearingNumberClean(rawAngle, 6)}°` },
          { label: 'Normalized WCB (Decimal)', value: `${formatBearingNumberClean(normalizedWcb, 6)}°` },
          { label: 'Normalized WCB (DMS)', value: formatDms(normalizedWcbDms, 2) },
          { label: 'Quadrantal Bearing', value: formatQbDms(standardQb) },
        ],
      };
    }

    return {
      mode,
      inputAngleFormat: AngleFormat.DECIMAL,
      quadrant: standardQb.quadrant,
      decimalInput: formatBearingNumberClean(rawAngle, 6),
      dmsDeg: '',
      dmsMin: '',
      dmsSec: '',
      primaryLabel: record.primaryLabel || 'Normalized Bearing (0° – 360°)',
      primaryValue: record.primaryValue || `${formatBearingNumberClean(normalizedWcb, 6)}°`,
      secondaryValue: formatDms(normalizedWcbDms, 2),
      wcbForCompass: normalizedWcb,
      quadrantForCompass: standardQb.quadrant,
      details: [
        { label: 'Input Angle', value: `${formatBearingNumberClean(rawAngle, 6)}°` },
        { label: 'Normalized WCB (Decimal)', value: `${formatBearingNumberClean(normalizedWcb, 6)}°` },
        { label: 'Normalized WCB (DMS)', value: formatDms(normalizedWcbDms, 2) },
        { label: 'Quadrantal Bearing', value: formatQbDms(standardQb) },
      ],
    };
  }

  // Default: WCB_TO_QB
  const rawWcb = record.rawInputDecimal ?? legacyDecFromDisplay ?? record.decimalDegrees;
  const angleFormat =
    record.inputAngleFormat ??
    (record.inputDms || legacyDmsFromDisplay ? AngleFormat.DMS : undefined) ??
    (legacyDecFromDisplay !== null ? AngleFormat.DECIMAL : fallbackFormat);

  if (angleFormat === AngleFormat.DMS) {
    const dms = record.inputDms ?? legacyDmsFromDisplay ?? decimalToDms(rawWcb, 2);
    const { dmsDeg, dmsMin, dmsSec } = formatDmsFieldStrings({ ...dms, sign: 1 });
    return {
      mode: 'WCB_TO_QB',
      inputAngleFormat: AngleFormat.DMS,
      quadrant: standardQb.quadrant,
      decimalInput: '',
      dmsDeg,
      dmsMin,
      dmsSec,
      primaryLabel: record.primaryLabel || 'Quadrantal Bearing (QB)',
      primaryValue: record.primaryValue || formatQbDms(standardQb),
      secondaryValue: formatQbDecimal(standardQb, 6),
      wcbForCompass: normalizedWcb,
      quadrantForCompass: standardQb.quadrant,
      details: [
        { label: 'Quadrant', value: standardQb.quadrant },
        { label: 'Quadrantal Angle (Decimal)', value: `${formatBearingNumberClean(standardQb.angleDegrees, 6)}°` },
        { label: 'Quadrantal Angle (DMS)', value: formatDms(standardQb.angleDms) },
        { label: 'Normalized WCB (Decimal)', value: `${formatBearingNumberClean(normalizedWcb, 6)}°` },
        { label: 'Normalized WCB (DMS)', value: formatDms(normalizedWcbDms) },
      ],
    };
  }

  return {
    mode: 'WCB_TO_QB',
    inputAngleFormat: AngleFormat.DECIMAL,
    quadrant: standardQb.quadrant,
    decimalInput: formatBearingNumberClean(rawWcb, 6),
    dmsDeg: '',
    dmsMin: '',
    dmsSec: '',
    primaryLabel: record.primaryLabel || 'Quadrantal Bearing (QB)',
    primaryValue: record.primaryValue || formatQbDms(standardQb),
    secondaryValue: formatQbDecimal(standardQb, 6),
    wcbForCompass: normalizedWcb,
    quadrantForCompass: standardQb.quadrant,
    details: [
      { label: 'Quadrant', value: standardQb.quadrant },
      { label: 'Quadrantal Angle (Decimal)', value: `${formatBearingNumberClean(standardQb.angleDegrees, 6)}°` },
      { label: 'Quadrantal Angle (DMS)', value: formatDms(standardQb.angleDms) },
      { label: 'Normalized WCB (Decimal)', value: `${formatBearingNumberClean(normalizedWcb, 6)}°` },
      { label: 'Normalized WCB (DMS)', value: formatDms(normalizedWcbDms) },
    ],
  };
}

