export type StorageErrorCode =
  | 'OK'
  | 'STORAGE_UNAVAILABLE'
  | 'READ_FAILED'
  | 'CORRUPT_STORE_PROTECTED'
  | 'QUOTA_EXCEEDED'
  | 'WRITE_FAILED'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND';

export interface KeyValueStoreLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface StorageReadResult<T> {
  ok: boolean;
  code: StorageErrorCode;
  value: T;
  raw: string | null;
  error?: string;
}

export interface StorageWriteStatus {
  ok: boolean;
  code: StorageErrorCode;
  error?: string;
}

export interface StorageDiagnosticNotice {
  key: string;
  code: StorageErrorCode;
  message: string;
  corruptItemCount?: number;
}

export function getBrowserLocalStorage(): KeyValueStoreLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment (e.g., disabled cookies / private sandbox)
  }
  return null;
}

export function classifyStorageError(
  err: unknown,
  operation: 'read' | 'write'
): { code: StorageErrorCode; message: string } {
  const errName = err instanceof Error ? err.name : '';
  const errMsg = err instanceof Error && err.message.trim() ? err.message.trim() : '';
  const combined = `${errName} ${errMsg}`.trim();

  if (
    operation === 'write' &&
    (/QuotaExceeded/i.test(combined) ||
      /NS_ERROR_DOM_QUOTA_REACHED/i.test(combined) ||
      (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code === 22))
  ) {
    return {
      code: 'QUOTA_EXCEEDED',
      message: `Offline storage quota exceeded (${errMsg || errName || 'QuotaExceededError'}). Free up space or export older reports before saving.`,
    };
  }

  return {
    code: operation === 'read' ? 'READ_FAILED' : 'WRITE_FAILED',
    message:
      errMsg ||
      (operation === 'read'
        ? 'Unable to read from browser offline storage.'
        : 'Unable to write to offline storage.'),
  };
}

export function readJsonStoreChecked<T>(
  store: KeyValueStoreLike | null,
  key: string,
  fallback: T,
  validateRoot?: (parsed: unknown) => boolean
): StorageReadResult<T> {
  if (!store) {
    return {
      ok: false,
      code: 'STORAGE_UNAVAILABLE',
      value: fallback,
      raw: null,
      error: `Offline storage ("${key}") is unavailable in this session.`,
    };
  }

  let raw: string | null = null;
  try {
    raw = store.getItem(key);
  } catch (err) {
    const classified = classifyStorageError(err, 'read');
    return {
      ok: false,
      code: classified.code,
      value: fallback,
      raw: null,
      error: classified.message,
    };
  }

  if (raw === null || raw.trim() === '') {
    return {
      ok: true,
      code: 'OK',
      value: fallback,
      raw,
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (validateRoot && !validateRoot(parsed)) {
      return {
        ok: false,
        code: 'CORRUPT_STORE_PROTECTED',
        value: fallback,
        raw,
        error: `Stored data for "${key}" has an unexpected structure. Existing raw data was left untouched to avoid data loss.`,
      };
    }
    return {
      ok: true,
      code: 'OK',
      value: parsed as T,
      raw,
    };
  } catch {
    return {
      ok: false,
      code: 'CORRUPT_STORE_PROTECTED',
      value: fallback,
      raw,
      error: `Stored JSON data for "${key}" could not be parsed. Existing raw data was left untouched to prevent silent data loss.`,
    };
  }
}

export function writeJsonStoreChecked(
  store: KeyValueStoreLike | null,
  key: string,
  value: unknown,
  options?: {
    protectCorruptStore?: boolean;
    validateExistingRoot?: (parsed: unknown) => boolean;
  }
): StorageWriteStatus {
  if (!store) {
    return {
      ok: false,
      code: 'STORAGE_UNAVAILABLE',
      error: `Offline storage ("${key}") is unavailable; changes cannot be saved.`,
    };
  }

  if (options?.protectCorruptStore) {
    const existingCheck = readJsonStoreChecked<unknown>(
      store,
      key,
      null,
      options.validateExistingRoot
    );
    if (!existingCheck.ok && existingCheck.code === 'CORRUPT_STORE_PROTECTED') {
      return {
        ok: false,
        code: 'CORRUPT_STORE_PROTECTED',
        error: `Write blocked for "${key}" because existing stored data is corrupted or unreadable. Clear or recover the corrupted store before overwriting.`,
      };
    }
  }

  try {
    store.setItem(key, JSON.stringify(value));
    return { ok: true, code: 'OK' };
  } catch (err) {
    const classified = classifyStorageError(err, 'write');
    return {
      ok: false,
      code: classified.code,
      error: classified.message,
    };
  }
}
