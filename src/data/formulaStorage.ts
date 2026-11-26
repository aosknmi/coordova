import {
  StorageErrorCode,
  getBrowserLocalStorage,
  readJsonStoreChecked,
  writeJsonStoreChecked,
} from './storageUtils.ts';

export interface FormulaKeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface FormulaLibraryPrefs {
  favouriteIds: string[];
  recentIds: string[];
}

export interface FormulaPrefsReadResult {
  ok: boolean;
  code: StorageErrorCode;
  prefs: FormulaLibraryPrefs;
  error?: string;
}

export interface FormulaPrefsWriteResult {
  ok: boolean;
  code: StorageErrorCode;
  prefs: FormulaLibraryPrefs;
  error?: string;
}

const FORMULA_PREFS_KEY = 'coordova.formulas.v1';
const MAX_RECENT = 10;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function browserStore(): FormulaKeyValueStore | null {
  return getBrowserLocalStorage();
}

export function loadFormulaPrefsChecked(
  store: FormulaKeyValueStore | null = browserStore()
): FormulaPrefsReadResult {
  const res = readJsonStoreChecked<Partial<FormulaLibraryPrefs>>(
    store,
    FORMULA_PREFS_KEY,
    { favouriteIds: [], recentIds: [] },
    isPlainObject
  );
  if (!res.ok) {
    return {
      ok: false,
      code: res.code,
      prefs: { favouriteIds: [], recentIds: [] },
      error: res.error,
    };
  }
  const parsed = res.value ?? {};
  return {
    ok: true,
    code: 'OK',
    prefs: {
      favouriteIds: Array.isArray(parsed.favouriteIds)
        ? parsed.favouriteIds.filter((x): x is string => typeof x === 'string')
        : [],
      recentIds: Array.isArray(parsed.recentIds)
        ? parsed.recentIds.filter((x): x is string => typeof x === 'string')
        : [],
    },
  };
}

export function loadFormulaPrefs(
  store: FormulaKeyValueStore | null = browserStore()
): FormulaLibraryPrefs {
  return loadFormulaPrefsChecked(store).prefs;
}

function persistFormulaPrefsChecked(
  prefs: FormulaLibraryPrefs,
  store: FormulaKeyValueStore | null = browserStore()
): FormulaPrefsWriteResult {
  const writeStatus = writeJsonStoreChecked(store, FORMULA_PREFS_KEY, prefs, {
    protectCorruptStore: true,
    validateExistingRoot: isPlainObject,
  });
  return {
    ok: writeStatus.ok,
    code: writeStatus.code,
    prefs,
    error: writeStatus.error,
  };
}

export function toggleFavouriteFormulaChecked(
  formulaId: string,
  store: FormulaKeyValueStore | null = browserStore()
): FormulaPrefsWriteResult {
  const currentRes = loadFormulaPrefsChecked(store);
  if (!currentRes.ok && currentRes.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: currentRes.code,
      prefs: currentRes.prefs,
      error: currentRes.error,
    };
  }
  const current = currentRes.prefs;
  const exists = current.favouriteIds.includes(formulaId);
  const nextFavs = exists
    ? current.favouriteIds.filter((id) => id !== formulaId)
    : [formulaId, ...current.favouriteIds];
  return persistFormulaPrefsChecked({ ...current, favouriteIds: nextFavs }, store);
}

export function toggleFavouriteFormula(
  formulaId: string,
  store: FormulaKeyValueStore | null = browserStore()
): FormulaLibraryPrefs {
  return toggleFavouriteFormulaChecked(formulaId, store).prefs;
}

export function recordRecentFormulaAccessChecked(
  formulaId: string,
  store: FormulaKeyValueStore | null = browserStore()
): FormulaPrefsWriteResult {
  const currentRes = loadFormulaPrefsChecked(store);
  if (!currentRes.ok && currentRes.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: currentRes.code,
      prefs: currentRes.prefs,
      error: currentRes.error,
    };
  }
  const current = currentRes.prefs;
  const nextRecent = [
    formulaId,
    ...current.recentIds.filter((id) => id !== formulaId),
  ].slice(0, MAX_RECENT);
  return persistFormulaPrefsChecked({ ...current, recentIds: nextRecent }, store);
}

export function recordRecentFormulaAccess(
  formulaId: string,
  store: FormulaKeyValueStore | null = browserStore()
): FormulaLibraryPrefs {
  return recordRecentFormulaAccessChecked(formulaId, store).prefs;
}
