import {
  AngleFormat,
  AreaConvertUnit,
  BearingSystem,
  DistanceUnit,
} from '../domain/surveying/index.ts';
import {
  KeyValueStoreLike,
  StorageErrorCode,
  StorageReadResult,
  getBrowserLocalStorage,
  readJsonStoreChecked,
  writeJsonStoreChecked,
} from './storageUtils.ts';

const PREFERENCES_KEY = 'coordova.preferences.v1';

export type PrecisionDigits = 2 | 3 | 4 | 6;
export type DistancePrecisionDigits = 2 | 3 | 4;

export interface CoordovaPreferences {
  surveyorName: string;
  organization: string;
  defaultDistanceUnit: DistanceUnit;
  defaultAreaUnit: AreaConvertUnit;
  defaultBearingSystem: BearingSystem;
  defaultAngleFormat: AngleFormat;
  coordinatePrecision: PrecisionDigits;
  distancePrecision: DistancePrecisionDigits;
}

export const DEFAULT_PREFERENCES: CoordovaPreferences = {
  surveyorName: '',
  organization: '',
  defaultDistanceUnit: DistanceUnit.METRES,
  defaultAreaUnit: AreaConvertUnit.SQ_METRES,
  defaultBearingSystem: BearingSystem.WCB,
  defaultAngleFormat: AngleFormat.DECIMAL,
  coordinatePrecision: 4,
  distancePrecision: 4,
};

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function normalizePreferences(parsed: Partial<CoordovaPreferences>): CoordovaPreferences {
  return {
    surveyorName: typeof parsed.surveyorName === 'string' ? parsed.surveyorName : '',
    organization: typeof parsed.organization === 'string' ? parsed.organization : '',
    defaultDistanceUnit:
      parsed.defaultDistanceUnit === DistanceUnit.KILOMETRES
        ? DistanceUnit.KILOMETRES
        : DistanceUnit.METRES,
    defaultAreaUnit: Object.values(AreaConvertUnit).includes(
      parsed.defaultAreaUnit as AreaConvertUnit
    )
      ? (parsed.defaultAreaUnit as AreaConvertUnit)
      : AreaConvertUnit.SQ_METRES,
    defaultBearingSystem:
      parsed.defaultBearingSystem === BearingSystem.QB
        ? BearingSystem.QB
        : BearingSystem.WCB,
    defaultAngleFormat:
      parsed.defaultAngleFormat === AngleFormat.DMS
        ? AngleFormat.DMS
        : AngleFormat.DECIMAL,
    coordinatePrecision:
      parsed.coordinatePrecision === 2 ||
      parsed.coordinatePrecision === 3 ||
      parsed.coordinatePrecision === 4 ||
      parsed.coordinatePrecision === 6
        ? parsed.coordinatePrecision
        : 4,
    distancePrecision:
      parsed.distancePrecision === 2 ||
      parsed.distancePrecision === 3 ||
      parsed.distancePrecision === 4
        ? parsed.distancePrecision
        : 4,
  };
}

export function loadPreferencesChecked(
  store: KeyValueStoreLike | null = getBrowserLocalStorage()
): StorageReadResult<CoordovaPreferences> {
  const res = readJsonStoreChecked<Partial<CoordovaPreferences>>(
    store,
    PREFERENCES_KEY,
    DEFAULT_PREFERENCES,
    isPlainObject
  );
  if (!res.ok) {
    return {
      ...res,
      value: DEFAULT_PREFERENCES,
    };
  }
  return {
    ok: true,
    code: 'OK',
    value: normalizePreferences(res.value ?? {}),
    raw: res.raw,
  };
}

export function loadPreferences(): CoordovaPreferences {
  return loadPreferencesChecked().value;
}

export interface PreferencesWriteResult {
  ok: boolean;
  code: StorageErrorCode;
  preferences: CoordovaPreferences;
  error?: string;
}

export function savePreferencesChecked(
  prefs: CoordovaPreferences,
  store: KeyValueStoreLike | null = getBrowserLocalStorage()
): PreferencesWriteResult {
  const writeStatus = writeJsonStoreChecked(store, PREFERENCES_KEY, prefs, {
    protectCorruptStore: true,
    validateExistingRoot: isPlainObject,
  });
  return {
    ok: writeStatus.ok,
    code: writeStatus.code,
    preferences: writeStatus.ok ? prefs : loadPreferencesChecked(store).value,
    error: writeStatus.error,
  };
}

export function savePreferences(prefs: CoordovaPreferences): CoordovaPreferences {
  const res = savePreferencesChecked(prefs);
  return res.ok ? res.preferences : prefs;
}

export function resetPreferencesChecked(
  store: KeyValueStoreLike | null = getBrowserLocalStorage()
): PreferencesWriteResult {
  // Explicit user recovery action intentionally replaces stored preferences with defaults.
  const writeStatus = writeJsonStoreChecked(store, PREFERENCES_KEY, DEFAULT_PREFERENCES);
  return {
    ok: writeStatus.ok,
    code: writeStatus.code,
    preferences: DEFAULT_PREFERENCES,
    error: writeStatus.error,
  };
}

export function resetPreferences(): CoordovaPreferences {
  return resetPreferencesChecked().preferences;
}
