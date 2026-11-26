import {
  AngleFormat,
  BearingSystem,
  SettingOutCoordinateInput,
  SettingOutOrientationInput,
  SettingOutOrientationMode,
  SettingOutPolarInput,
  SettingOutResult,
  SurveyValidationError,
  calculateSettingOutFromCoordinates,
  calculateSettingOutFromPolar,
  decimalToDms,
  dmsToDecimal,
  formatFixedClean,
  normalizeWcb,
} from '../../domain/surveying/index.ts';
import type { SavedSettingOutRecord } from '../../data/projectStorage.ts';

export type SettingOutUiMode = 'COORDINATE' | 'POLAR' | 'ORIENTATION';
export type SettingOutModeFilter = 'ALL' | SettingOutUiMode;
export type SettingOutSortOption = 'UPDATED_DESC' | 'CREATED_DESC' | 'NAME_ASC';

export interface SettingOutDraft {
  uiMode: SettingOutUiMode;
  stationId: string;
  stationEasting: string;
  stationNorthing: string;
  stationElevation: string;
  stationDescription: string;
  targetPointId: string;
  targetEasting: string;
  targetNorthing: string;
  targetDescription: string;
  polarTargetId: string;
  polarTargetDescription: string;
  polarAngleFormat: AngleFormat;
  polarBearingDecimal: string;
  polarDmsDeg: string;
  polarDmsMin: string;
  polarDmsSec: string;
  polarDistance: string;
  orientationMode: SettingOutOrientationMode;
  orientationAngleFormat: AngleFormat;
  orientationBearingDecimal: string;
  orientationDmsDeg: string;
  orientationDmsMin: string;
  orientationDmsSec: string;
  backsightPointId: string;
  backsightEasting: string;
  backsightNorthing: string;
  backsightDescription: string;
  notes: string;
}

export interface SettingOutDraftEvaluation {
  input: SettingOutCoordinateInput | SettingOutPolarInput | null;
  result: SettingOutResult | null;
  errorMessage: string | null;
  stationElevationMetres: number | null;
}

function parseStrictFiniteNumber(raw: string, label: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SurveyValidationError(`${label} is required.`);
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new SurveyValidationError(`${label} must be a valid finite number.`);
  }
  return value;
}

function parseOptionalElevation(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new SurveyValidationError(
      'Station Elevation must be a valid finite number when supplied.'
    );
  }
  return value;
}

function parseStrictInteger(raw: string, label: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SurveyValidationError(`${label} is required.`);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    throw new SurveyValidationError(`${label} must be a whole integer.`);
  }
  return num;
}

function convertDecimalToDmsStrings(decimalRaw: string): {
  deg: string;
  min: string;
  sec: string;
} | null {
  const trimmed = decimalRaw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 360) return null;
  const normalized = normalizeWcb(num);
  const dms = decimalToDms(normalized, 4);
  const secStr = formatFixedClean(dms.seconds, 4);
  return {
    deg: String(dms.degrees),
    min: String(dms.minutes),
    sec: secStr,
  };
}

function convertDmsStringsToDecimal(
  degRaw: string,
  minRaw: string,
  secRaw: string
): string | null {
  if (!degRaw.trim() || !minRaw.trim() || !secRaw.trim()) return null;
  try {
    const d = parseStrictInteger(degRaw, 'Degrees');
    const m = parseStrictInteger(minRaw, 'Minutes');
    const s = parseStrictFiniteNumber(secRaw, 'Seconds');
    const dec = dmsToDecimal(d, m, s, { allowNegative: false });
    if (!Number.isFinite(dec) || dec < 0 || dec > 360) return null;
    return formatFixedClean(normalizeWcb(dec), 8);
  } catch {
    return null;
  }
}

export function createSampleSettingOutDraft(
  uiMode: SettingOutUiMode = 'COORDINATE',
  defaultAngleFormat: AngleFormat = AngleFormat.DECIMAL
): SettingOutDraft {
  if (uiMode === 'POLAR') {
    return {
      uiMode: 'POLAR',
      stationId: 'STN-1',
      stationEasting: '1000.0000',
      stationNorthing: '2000.0000',
      stationElevation: '',
      stationDescription: 'Traverse Control Peg',
      targetPointId: 'TP-101',
      targetEasting: '1060.8124',
      targetNorthing: '2059.7549',
      targetDescription: 'Column Grid C-04',
      polarTargetId: 'STK-01',
      polarTargetDescription: 'Boundary Corner Stake',
      polarAngleFormat: defaultAngleFormat,
      polarBearingDecimal: '45.5000',
      polarDmsDeg: '45',
      polarDmsMin: '30',
      polarDmsSec: '0',
      polarDistance: '85.2500',
      orientationMode: SettingOutOrientationMode.KNOWN_BEARING,
      orientationAngleFormat: defaultAngleFormat,
      orientationBearingDecimal: '15.0000',
      orientationDmsDeg: '15',
      orientationDmsMin: '0',
      orientationDmsSec: '0',
      backsightPointId: 'BS-1',
      backsightEasting: '1000.0000',
      backsightNorthing: '2120.0000',
      backsightDescription: 'North Reference Pillar',
      notes: '',
    };
  }

  if (uiMode === 'ORIENTATION') {
    return {
      uiMode: 'ORIENTATION',
      stationId: 'STN-1',
      stationEasting: '1000.0000',
      stationNorthing: '2000.0000',
      stationElevation: '',
      stationDescription: 'Occupied Control Station',
      targetPointId: 'TP-205',
      targetEasting: '1086.6025',
      targetNorthing: '2050.0000',
      targetDescription: 'Pier Centerline Nail',
      polarTargetId: 'STK-01',
      polarTargetDescription: '',
      polarAngleFormat: defaultAngleFormat,
      polarBearingDecimal: '60.0000',
      polarDmsDeg: '60',
      polarDmsMin: '0',
      polarDmsSec: '0',
      polarDistance: '100.0000',
      orientationMode: SettingOutOrientationMode.BACKSIGHT_POINT,
      orientationAngleFormat: defaultAngleFormat,
      orientationBearingDecimal: '0.0000',
      orientationDmsDeg: '0',
      orientationDmsMin: '0',
      orientationDmsSec: '0',
      backsightPointId: 'BS-1',
      backsightEasting: '1000.0000',
      backsightNorthing: '2120.0000',
      backsightDescription: 'Backsight Control Monument',
      notes: '',
    };
  }

  return {
    uiMode: 'COORDINATE',
    stationId: 'STN-1',
    stationEasting: '500000.0000',
    stationNorthing: '4500000.0000',
    stationElevation: '',
    stationDescription: 'Primary Control Station',
    targetPointId: 'TP-101',
    targetEasting: '500045.5000',
    targetNorthing: '4500078.8000',
    targetDescription: 'Foundation Pile P-101',
    polarTargetId: 'STK-01',
    polarTargetDescription: 'Boundary Corner Stake',
    polarAngleFormat: defaultAngleFormat,
    polarBearingDecimal: '30.0000',
    polarDmsDeg: '30',
    polarDmsMin: '0',
    polarDmsSec: '0',
    polarDistance: '90.9928',
    orientationMode: SettingOutOrientationMode.BACKSIGHT_POINT,
    orientationAngleFormat: defaultAngleFormat,
    orientationBearingDecimal: '0.0000',
    orientationDmsDeg: '0',
    orientationDmsMin: '0',
    orientationDmsSec: '0',
    backsightPointId: 'BS-1',
    backsightEasting: '500000.0000',
    backsightNorthing: '4500150.0000',
    backsightDescription: 'Reference Backsight',
    notes: '',
  };
}

export function createClearedSettingOutDraft(
  uiMode: SettingOutUiMode = 'COORDINATE',
  defaultAngleFormat: AngleFormat = AngleFormat.DECIMAL
): SettingOutDraft {
  return {
    uiMode,
    stationId: '',
    stationEasting: '',
    stationNorthing: '',
    stationElevation: '',
    stationDescription: '',
    targetPointId: '',
    targetEasting: '',
    targetNorthing: '',
    targetDescription: '',
    polarTargetId: '',
    polarTargetDescription: '',
    polarAngleFormat: defaultAngleFormat,
    polarBearingDecimal: '',
    polarDmsDeg: '',
    polarDmsMin: '',
    polarDmsSec: '',
    polarDistance: '',
    orientationMode:
      uiMode === 'ORIENTATION'
        ? SettingOutOrientationMode.BACKSIGHT_POINT
        : SettingOutOrientationMode.NONE,
    orientationAngleFormat: defaultAngleFormat,
    orientationBearingDecimal: '',
    orientationDmsDeg: '',
    orientationDmsMin: '',
    orientationDmsSec: '',
    backsightPointId: '',
    backsightEasting: '',
    backsightNorthing: '',
    backsightDescription: '',
    notes: '',
  };
}

export function switchSettingOutUiMode(
  draft: SettingOutDraft,
  nextMode: SettingOutUiMode
): SettingOutDraft {
  if (draft.uiMode === nextMode) return draft;
  const nextOrientationMode =
    nextMode === 'ORIENTATION' &&
    draft.orientationMode === SettingOutOrientationMode.NONE
      ? SettingOutOrientationMode.BACKSIGHT_POINT
      : draft.orientationMode;

  return {
    ...draft,
    uiMode: nextMode,
    orientationMode: nextOrientationMode,
  };
}

export function switchSettingOutPolarAngleFormat(
  draft: SettingOutDraft,
  nextFormat: AngleFormat
): SettingOutDraft {
  if (draft.polarAngleFormat === nextFormat) return draft;
  if (nextFormat === AngleFormat.DMS) {
    const converted = convertDecimalToDmsStrings(draft.polarBearingDecimal);
    return {
      ...draft,
      polarAngleFormat: AngleFormat.DMS,
      polarDmsDeg: converted?.deg ?? draft.polarDmsDeg,
      polarDmsMin: converted?.min ?? draft.polarDmsMin,
      polarDmsSec: converted?.sec ?? draft.polarDmsSec,
    };
  }
  const dec = convertDmsStringsToDecimal(
    draft.polarDmsDeg,
    draft.polarDmsMin,
    draft.polarDmsSec
  );
  return {
    ...draft,
    polarAngleFormat: AngleFormat.DECIMAL,
    polarBearingDecimal: dec ?? draft.polarBearingDecimal,
  };
}

export function switchSettingOutOrientationAngleFormat(
  draft: SettingOutDraft,
  nextFormat: AngleFormat
): SettingOutDraft {
  if (draft.orientationAngleFormat === nextFormat) return draft;
  if (nextFormat === AngleFormat.DMS) {
    const converted = convertDecimalToDmsStrings(draft.orientationBearingDecimal);
    return {
      ...draft,
      orientationAngleFormat: AngleFormat.DMS,
      orientationDmsDeg: converted?.deg ?? draft.orientationDmsDeg,
      orientationDmsMin: converted?.min ?? draft.orientationDmsMin,
      orientationDmsSec: converted?.sec ?? draft.orientationDmsSec,
    };
  }
  const dec = convertDmsStringsToDecimal(
    draft.orientationDmsDeg,
    draft.orientationDmsMin,
    draft.orientationDmsSec
  );
  return {
    ...draft,
    orientationAngleFormat: AngleFormat.DECIMAL,
    orientationBearingDecimal: dec ?? draft.orientationBearingDecimal,
  };
}

function hasMissingOrientationFields(draft: SettingOutDraft): boolean {
  if (draft.orientationMode === SettingOutOrientationMode.NONE) return false;
  if (draft.orientationMode === SettingOutOrientationMode.KNOWN_BEARING) {
    if (draft.orientationAngleFormat === AngleFormat.DECIMAL) {
      return !draft.orientationBearingDecimal.trim();
    }
    return (
      !draft.orientationDmsDeg.trim() ||
      !draft.orientationDmsMin.trim() ||
      !draft.orientationDmsSec.trim()
    );
  }
  return !draft.backsightEasting.trim() || !draft.backsightNorthing.trim();
}

function isMissingRequiredFields(draft: SettingOutDraft): boolean {
  if (!draft.stationEasting.trim() || !draft.stationNorthing.trim()) {
    return true;
  }
  if (draft.uiMode === 'COORDINATE') {
    return (
      !draft.targetEasting.trim() ||
      !draft.targetNorthing.trim() ||
      hasMissingOrientationFields(draft)
    );
  }
  if (draft.uiMode === 'ORIENTATION') {
    if (draft.orientationMode === SettingOutOrientationMode.NONE) return true;
    return (
      !draft.targetEasting.trim() ||
      !draft.targetNorthing.trim() ||
      hasMissingOrientationFields(draft)
    );
  }
  // POLAR
  if (!draft.polarDistance.trim()) return true;
  const bearingMissing =
    draft.polarAngleFormat === AngleFormat.DECIMAL
      ? !draft.polarBearingDecimal.trim()
      : !draft.polarDmsDeg.trim() ||
        !draft.polarDmsMin.trim() ||
        !draft.polarDmsSec.trim();
  return bearingMissing || hasMissingOrientationFields(draft);
}

function buildOrientationInput(
  draft: SettingOutDraft
): SettingOutOrientationInput | null {
  if (draft.orientationMode === SettingOutOrientationMode.NONE) {
    if (draft.uiMode === 'ORIENTATION') {
      throw new SurveyValidationError(
        'Orientation / Backsight mode requires a Known Reference Bearing or Backsight Point (0° is never assumed).'
      );
    }
    return null;
  }

  if (draft.orientationMode === SettingOutOrientationMode.KNOWN_BEARING) {
    if (draft.orientationAngleFormat === AngleFormat.DECIMAL) {
      return {
        mode: SettingOutOrientationMode.KNOWN_BEARING,
        bearingSystem: BearingSystem.WCB,
        angleFormat: AngleFormat.DECIMAL,
        bearingDecimal: parseStrictFiniteNumber(
          draft.orientationBearingDecimal,
          'Orientation bearing'
        ),
      };
    }
    return {
      mode: SettingOutOrientationMode.KNOWN_BEARING,
      bearingSystem: BearingSystem.WCB,
      angleFormat: AngleFormat.DMS,
      bearingDms: {
        degrees: parseStrictInteger(draft.orientationDmsDeg, 'Orientation degrees'),
        minutes: parseStrictInteger(draft.orientationDmsMin, 'Orientation minutes'),
        seconds: parseStrictFiniteNumber(draft.orientationDmsSec, 'Orientation seconds'),
      },
    };
  }

  return {
    mode: SettingOutOrientationMode.BACKSIGHT_POINT,
    backsightPointId: draft.backsightPointId,
    backsightEasting: parseStrictFiniteNumber(
      draft.backsightEasting,
      'Backsight Easting'
    ),
    backsightNorthing: parseStrictFiniteNumber(
      draft.backsightNorthing,
      'Backsight Northing'
    ),
    backsightDescription: draft.backsightDescription.trim() || null,
  };
}

export function evaluateSettingOutDraft(
  draft: SettingOutDraft,
  options: { strictRequired?: boolean } = {}
): SettingOutDraftEvaluation {
  const strictRequired = options.strictRequired ?? false;

  if (!strictRequired && isMissingRequiredFields(draft)) {
    return {
      input: null,
      result: null,
      errorMessage: null,
      stationElevationMetres: null,
    };
  }

  try {
    const stationElevationMetres = parseOptionalElevation(draft.stationElevation);
    const station = {
      stationId: draft.stationId,
      easting: parseStrictFiniteNumber(draft.stationEasting, 'Station Easting'),
      northing: parseStrictFiniteNumber(draft.stationNorthing, 'Station Northing'),
      description: draft.stationDescription.trim() || null,
    };
    const orientation = buildOrientationInput(draft);

    if (draft.uiMode === 'COORDINATE' || draft.uiMode === 'ORIENTATION') {
      const input: SettingOutCoordinateInput = {
        station,
        target: {
          pointId: draft.targetPointId,
          easting: parseStrictFiniteNumber(draft.targetEasting, 'Target Easting'),
          northing: parseStrictFiniteNumber(draft.targetNorthing, 'Target Northing'),
          description: draft.targetDescription.trim() || null,
        },
        orientation,
      };
      const result = calculateSettingOutFromCoordinates(input);
      return {
        input,
        result,
        errorMessage: null,
        stationElevationMetres,
      };
    }

    const distance = parseStrictFiniteNumber(
      draft.polarDistance,
      'Horizontal distance'
    );
    const input: SettingOutPolarInput =
      draft.polarAngleFormat === AngleFormat.DECIMAL
        ? {
            station,
            targetPointId: draft.polarTargetId,
            targetDescription: draft.polarTargetDescription.trim() || null,
            bearingSystem: BearingSystem.WCB,
            angleFormat: AngleFormat.DECIMAL,
            bearingDecimal: parseStrictFiniteNumber(
              draft.polarBearingDecimal,
              'Stakeout bearing'
            ),
            horizontalDistance: distance,
            orientation,
          }
        : {
            station,
            targetPointId: draft.polarTargetId,
            targetDescription: draft.polarTargetDescription.trim() || null,
            bearingSystem: BearingSystem.WCB,
            angleFormat: AngleFormat.DMS,
            bearingDms: {
              degrees: parseStrictInteger(draft.polarDmsDeg, 'Stakeout degrees'),
              minutes: parseStrictInteger(draft.polarDmsMin, 'Stakeout minutes'),
              seconds: parseStrictFiniteNumber(draft.polarDmsSec, 'Stakeout seconds'),
            },
            horizontalDistance: distance,
            orientation,
          };

    const result = calculateSettingOutFromPolar(input);
    return {
      input,
      result,
      errorMessage: null,
      stationElevationMetres,
    };
  } catch (err) {
    return {
      input: null,
      result: null,
      errorMessage:
        err instanceof Error ? err.message : 'Unable to compute setting-out geometry.',
      stationElevationMetres: null,
    };
  }
}

function exactNumStr(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  return Object.is(value, -0) ? '0' : String(value);
}

function isPolarSavedInput(
  input: SettingOutCoordinateInput | SettingOutPolarInput
): input is SettingOutPolarInput {
  return 'horizontalDistance' in input;
}

/**
 * Hydrates a UI draft cleanly from a persisted Setting-Out record.
 * Unrelated mode and orientation fields are reset to '' to prevent stale field leakage.
 */
export function createDraftFromSettingOutRecord(
  record: SavedSettingOutRecord,
  defaultAngleFormat: AngleFormat = AngleFormat.DECIMAL
): SettingOutDraft {
  const input = record.input;
  const base = createClearedSettingOutDraft(record.uiMode, defaultAngleFormat);
  const station = input.station;

  base.stationId = station.stationId ?? '';
  base.stationEasting = exactNumStr(station.easting);
  base.stationNorthing = exactNumStr(station.northing);
  base.stationElevation = exactNumStr(record.stationElevation);
  base.stationDescription = station.description ?? '';
  base.notes = record.notes ?? '';

  const orient = input.orientation;
  if (!orient || orient.mode === SettingOutOrientationMode.NONE) {
    base.orientationMode =
      record.uiMode === 'ORIENTATION'
        ? SettingOutOrientationMode.BACKSIGHT_POINT
        : SettingOutOrientationMode.NONE;
    base.orientationAngleFormat = defaultAngleFormat;
  } else if (orient.mode === SettingOutOrientationMode.KNOWN_BEARING) {
    base.orientationMode = SettingOutOrientationMode.KNOWN_BEARING;
    base.orientationAngleFormat = orient.angleFormat ?? defaultAngleFormat;
    if (orient.angleFormat === AngleFormat.DMS && orient.bearingDms) {
      base.orientationDmsDeg = exactNumStr(orient.bearingDms.degrees);
      base.orientationDmsMin = exactNumStr(orient.bearingDms.minutes);
      base.orientationDmsSec = exactNumStr(orient.bearingDms.seconds);
      const dec = convertDmsStringsToDecimal(
        base.orientationDmsDeg,
        base.orientationDmsMin,
        base.orientationDmsSec
      );
      base.orientationBearingDecimal = dec ?? '';
    } else {
      base.orientationBearingDecimal = exactNumStr(orient.bearingDecimal);
      const dms = convertDecimalToDmsStrings(base.orientationBearingDecimal);
      if (dms) {
        base.orientationDmsDeg = dms.deg;
        base.orientationDmsMin = dms.min;
        base.orientationDmsSec = dms.sec;
      }
    }
  } else if (orient.mode === SettingOutOrientationMode.BACKSIGHT_POINT) {
    base.orientationMode = SettingOutOrientationMode.BACKSIGHT_POINT;
    base.orientationAngleFormat = defaultAngleFormat;
    base.backsightPointId = orient.backsightPointId ?? '';
    base.backsightEasting = exactNumStr(orient.backsightEasting);
    base.backsightNorthing = exactNumStr(orient.backsightNorthing);
    base.backsightDescription = orient.backsightDescription ?? '';
  }

  if (record.uiMode === 'POLAR' || isPolarSavedInput(input)) {
    const polar = input as SettingOutPolarInput;
    base.uiMode = 'POLAR';
    base.polarTargetId = polar.targetPointId ?? '';
    base.polarTargetDescription = polar.targetDescription ?? '';
    base.polarAngleFormat = polar.angleFormat ?? defaultAngleFormat;
    base.polarDistance = exactNumStr(polar.horizontalDistance);
    if (polar.angleFormat === AngleFormat.DMS && polar.bearingDms) {
      base.polarDmsDeg = exactNumStr(polar.bearingDms.degrees);
      base.polarDmsMin = exactNumStr(polar.bearingDms.minutes);
      base.polarDmsSec = exactNumStr(polar.bearingDms.seconds);
      const dec = convertDmsStringsToDecimal(
        base.polarDmsDeg,
        base.polarDmsMin,
        base.polarDmsSec
      );
      base.polarBearingDecimal = dec ?? '';
    } else {
      base.polarBearingDecimal = exactNumStr(polar.bearingDecimal);
      const dms = convertDecimalToDmsStrings(base.polarBearingDecimal);
      if (dms) {
        base.polarDmsDeg = dms.deg;
        base.polarDmsMin = dms.min;
        base.polarDmsSec = dms.sec;
      }
    }
    return base;
  }

  const coord = input as SettingOutCoordinateInput;
  base.uiMode = record.uiMode === 'ORIENTATION' ? 'ORIENTATION' : 'COORDINATE';
  base.targetPointId = coord.target.pointId ?? '';
  base.targetEasting = exactNumStr(coord.target.easting);
  base.targetNorthing = exactNumStr(coord.target.northing);
  base.targetDescription = coord.target.description ?? '';
  return base;
}

export function getSettingOutDraftFingerprint(draft: SettingOutDraft): string {
  return JSON.stringify([
    draft.uiMode,
    draft.stationId,
    draft.stationEasting,
    draft.stationNorthing,
    draft.stationElevation,
    draft.stationDescription,
    draft.targetPointId,
    draft.targetEasting,
    draft.targetNorthing,
    draft.targetDescription,
    draft.polarTargetId,
    draft.polarTargetDescription,
    draft.polarAngleFormat,
    draft.polarBearingDecimal,
    draft.polarDmsDeg,
    draft.polarDmsMin,
    draft.polarDmsSec,
    draft.polarDistance,
    draft.orientationMode,
    draft.orientationAngleFormat,
    draft.orientationBearingDecimal,
    draft.orientationDmsDeg,
    draft.orientationDmsMin,
    draft.orientationDmsSec,
    draft.backsightPointId,
    draft.backsightEasting,
    draft.backsightNorthing,
    draft.backsightDescription,
    draft.notes,
  ]);
}

export function filterAndSortSettingOutRecords(
  records: SavedSettingOutRecord[],
  options: {
    projectId?: string | 'ALL';
    query?: string;
    modeFilter?: SettingOutModeFilter;
    sortBy?: SettingOutSortOption;
  } = {}
): SavedSettingOutRecord[] {
  const {
    projectId = 'ALL',
    query = '',
    modeFilter = 'ALL',
    sortBy = 'UPDATED_DESC',
  } = options;
  const q = query.trim().toLowerCase();

  const filtered = records.filter((rec) => {
    if (projectId !== 'ALL' && rec.projectId !== projectId) return false;
    if (modeFilter !== 'ALL' && rec.uiMode !== modeFilter) return false;
    if (!q) return true;
    const searchable = [
      rec.title ?? '',
      rec.uiMode,
      rec.result.station.stationId,
      rec.result.station.description ?? '',
      rec.result.target.pointId,
      rec.result.target.description ?? '',
      rec.result.backsightPoint?.pointId ?? '',
      rec.result.backsightPoint?.description ?? '',
      rec.notes ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return searchable.includes(q);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === 'NAME_ASC') {
      const nameA = (a.title ?? `${a.result.station.stationId} ${a.result.target.pointId}`).toLowerCase();
      const nameB = (b.title ?? `${b.result.station.stationId} ${b.result.target.pointId}`).toLowerCase();
      const cmp = nameA.localeCompare(nameB);
      if (cmp !== 0) return cmp;
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    }
    if (sortBy === 'CREATED_DESC') {
      return b.createdAt.localeCompare(a.createdAt);
    }
    return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
  });
  return sorted;
}
