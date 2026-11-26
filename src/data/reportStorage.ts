import {
  ReportExportEvent,
  ReportMetadata,
  ReportType,
  SavedComputation,
  SavedSurveyReport,
  SurveyValidationError,
  deepCloneComputations,
  generateSurveyReport,
} from '../domain/surveying/index.ts';
import {
  StorageErrorCode,
  getBrowserLocalStorage,
  readJsonStoreChecked,
  writeJsonStoreChecked,
} from './storageUtils.ts';

const REPORTS_KEY = 'coordova.reports.v1';

export interface ReportKeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ReportsReadResult {
  ok: boolean;
  code: StorageErrorCode;
  reports: SavedSurveyReport[];
  corruptedEntries: unknown[];
  error?: string;
}

export interface ReportsWriteResult {
  ok: boolean;
  code: StorageErrorCode;
  all: SavedSurveyReport[];
  error?: string;
}

function browserStore(): ReportKeyValueStore | null {
  return getBrowserLocalStorage();
}

function isValidReportRecord(item: unknown): item is SavedSurveyReport {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.projectId === 'string' &&
    typeof obj.reportType === 'string' &&
    obj.metadata !== undefined &&
    typeof obj.metadata === 'object' &&
    obj.metadata !== null &&
    obj.generated !== undefined &&
    typeof obj.generated === 'object' &&
    obj.generated !== null
  );
}

export function createSavedReportObject(params: {
  reportType: ReportType;
  metadata: ReportMetadata;
  computations: SavedComputation[];
  nowIso?: string;
}): SavedSurveyReport {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const snapshots = deepCloneComputations(params.computations);
  const generated = generateSurveyReport({
    reportType: params.reportType,
    metadata: params.metadata,
    computations: snapshots,
    generationDateIso: nowIso,
  });

  return {
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    projectId: generated.projectId,
    reportType: params.reportType,
    sourceComputationIds: snapshots.map((c) => c.id),
    sourceSnapshots: snapshots,
    metadata: generated.metadata,
    generated,
    createdAt: nowIso,
    updatedAt: nowIso,
    exportHistory: [],
  };
}

export function regenerateSavedReportWithMetadata(
  existing: SavedSurveyReport,
  updatedMetadata: ReportMetadata,
  nowIso: string = new Date().toISOString()
): SavedSurveyReport {
  // Always regenerate using the preserved immutable sourceSnapshots + recalculation engine
  const generated = generateSurveyReport({
    reportType: existing.reportType,
    metadata: updatedMetadata,
    computations: existing.sourceSnapshots,
    generationDateIso: nowIso,
  });

  return {
    ...existing,
    metadata: generated.metadata,
    generated,
    updatedAt: nowIso,
  };
}

export function duplicateSavedReportObject(
  source: SavedSurveyReport,
  newTitle?: string,
  nowIso: string = new Date().toISOString()
): SavedSurveyReport {
  const duplicateMetadata: ReportMetadata = {
    ...source.metadata,
    reportTitle: (newTitle ?? `${source.metadata.reportTitle} (Copy)`).trim(),
  };
  const snapshots = deepCloneComputations(source.sourceSnapshots);
  const generated = generateSurveyReport({
    reportType: source.reportType,
    metadata: duplicateMetadata,
    computations: snapshots,
    generationDateIso: nowIso,
  });

  return {
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    projectId: source.projectId,
    reportType: source.reportType,
    sourceComputationIds: [...source.sourceComputationIds],
    sourceSnapshots: snapshots,
    metadata: generated.metadata,
    generated,
    createdAt: nowIso,
    updatedAt: nowIso,
    duplicatedFromId: source.id,
    exportHistory: [],
  };
}

export function serializeReports(reports: SavedSurveyReport[]): string {
  return JSON.stringify(reports);
}

export function deserializeReports(raw: string | null): SavedSurveyReport[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidReportRecord);
  } catch {
    return [];
  }
}

export function loadSavedReportsChecked(
  store: ReportKeyValueStore | null = browserStore()
): ReportsReadResult {
  const readRes = readJsonStoreChecked<unknown[]>(
    store,
    REPORTS_KEY,
    [],
    Array.isArray
  );
  if (!readRes.ok) {
    return {
      ok: false,
      code: readRes.code,
      reports: [],
      corruptedEntries: [],
      error: readRes.error,
    };
  }
  const reports: SavedSurveyReport[] = [];
  const corruptedEntries: unknown[] = [];
  for (const item of readRes.value) {
    if (isValidReportRecord(item)) {
      reports.push(item);
    } else {
      corruptedEntries.push(item);
    }
  }
  return {
    ok: true,
    code: 'OK',
    reports,
    corruptedEntries,
    error:
      corruptedEntries.length > 0
        ? `${corruptedEntries.length} corrupted report snapshot(s) were skipped during loading and preserved in storage.`
        : undefined,
  };
}

export function loadSavedReports(store: ReportKeyValueStore | null = browserStore()): SavedSurveyReport[] {
  return loadSavedReportsChecked(store).reports;
}

function persistReportsChecked(
  reports: SavedSurveyReport[],
  preservedCorruptEntries: unknown[],
  store: ReportKeyValueStore | null = browserStore()
): ReportsWriteResult {
  const payload: unknown[] =
    preservedCorruptEntries.length > 0
      ? [...reports, ...preservedCorruptEntries]
      : reports;

  const writeRes = writeJsonStoreChecked(store, REPORTS_KEY, payload, {
    protectCorruptStore: true,
    validateExistingRoot: Array.isArray,
  });
  return {
    ok: writeRes.ok,
    code: writeRes.code,
    all: writeRes.ok ? reports : loadSavedReportsChecked(store).reports,
    error: writeRes.error,
  };
}

export function saveNewReportChecked(
  params: {
    reportType: ReportType;
    metadata: ReportMetadata;
    computations: SavedComputation[];
  },
  store: ReportKeyValueStore | null = browserStore()
): { saved: SavedSurveyReport; all: SavedSurveyReport[]; ok: boolean; code: StorageErrorCode; error?: string } {
  const saved = createSavedReportObject(params);
  const existing = loadSavedReportsChecked(store);
  if (!existing.ok && existing.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      saved,
      all: existing.reports,
      ok: false,
      code: existing.code,
      error: existing.error,
    };
  }
  const writeRes = persistReportsChecked(
    [saved, ...existing.reports],
    existing.corruptedEntries,
    store
  );
  return {
    saved,
    all: writeRes.all,
    ok: writeRes.ok,
    code: writeRes.code,
    error: writeRes.error,
  };
}

export function saveNewReport(
  params: {
    reportType: ReportType;
    metadata: ReportMetadata;
    computations: SavedComputation[];
  },
  store: ReportKeyValueStore | null = browserStore()
): { saved: SavedSurveyReport; all: SavedSurveyReport[] } {
  const res = saveNewReportChecked(params, store);
  return { saved: res.saved, all: res.all };
}

export function updateSavedReportMetadataChecked(
  reportId: string,
  metadata: ReportMetadata,
  store: ReportKeyValueStore | null = browserStore()
): { updated: SavedSurveyReport; all: SavedSurveyReport[]; ok: boolean; code: StorageErrorCode; error?: string } {
  const existing = loadSavedReportsChecked(store);
  if (!existing.ok && existing.code === 'CORRUPT_STORE_PROTECTED') {
    throw new SurveyValidationError(
      existing.error || 'Saved reports store is unreadable and protected from overwrite.'
    );
  }
  const target = existing.reports.find((r) => r.id === reportId);
  if (!target) {
    throw new SurveyValidationError('Saved report could not be found.');
  }
  const updated = regenerateSavedReportWithMetadata(target, metadata);
  const writeRes = persistReportsChecked(
    existing.reports.map((r) => (r.id === reportId ? updated : r)),
    existing.corruptedEntries,
    store
  );
  return {
    updated,
    all: writeRes.all,
    ok: writeRes.ok,
    code: writeRes.code,
    error: writeRes.error,
  };
}

export function updateSavedReportMetadata(
  reportId: string,
  metadata: ReportMetadata,
  store: ReportKeyValueStore | null = browserStore()
): { updated: SavedSurveyReport; all: SavedSurveyReport[] } {
  const res = updateSavedReportMetadataChecked(reportId, metadata, store);
  return { updated: res.updated, all: res.all };
}

export function renameSavedReportChecked(
  reportId: string,
  newTitle: string,
  store: ReportKeyValueStore | null = browserStore()
): { updated: SavedSurveyReport; all: SavedSurveyReport[]; ok: boolean; code: StorageErrorCode; error?: string } {
  const trimmed = newTitle.trim();
  if (!trimmed) {
    throw new SurveyValidationError('Report title cannot be empty.', 'reportTitle');
  }
  const existing = loadSavedReportsChecked(store);
  const target = existing.reports.find((r) => r.id === reportId);
  if (!target) {
    throw new SurveyValidationError('Saved report could not be found.');
  }
  return updateSavedReportMetadataChecked(
    reportId,
    { ...target.metadata, reportTitle: trimmed },
    store
  );
}

export function renameSavedReport(
  reportId: string,
  newTitle: string,
  store: ReportKeyValueStore | null = browserStore()
): { updated: SavedSurveyReport; all: SavedSurveyReport[] } {
  const res = renameSavedReportChecked(reportId, newTitle, store);
  return { updated: res.updated, all: res.all };
}

export function duplicateSavedReportChecked(
  reportId: string,
  newTitle?: string,
  store: ReportKeyValueStore | null = browserStore()
): { duplicated: SavedSurveyReport; all: SavedSurveyReport[]; ok: boolean; code: StorageErrorCode; error?: string } {
  const existing = loadSavedReportsChecked(store);
  if (!existing.ok && existing.code === 'CORRUPT_STORE_PROTECTED') {
    throw new SurveyValidationError(
      existing.error || 'Saved reports store is unreadable and protected from overwrite.'
    );
  }
  const target = existing.reports.find((r) => r.id === reportId);
  if (!target) {
    throw new SurveyValidationError('Saved report to duplicate was not found.');
  }
  const duplicated = duplicateSavedReportObject(target, newTitle);
  const writeRes = persistReportsChecked(
    [duplicated, ...existing.reports],
    existing.corruptedEntries,
    store
  );
  return {
    duplicated,
    all: writeRes.all,
    ok: writeRes.ok,
    code: writeRes.code,
    error: writeRes.error,
  };
}

export function duplicateSavedReport(
  reportId: string,
  newTitle?: string,
  store: ReportKeyValueStore | null = browserStore()
): { duplicated: SavedSurveyReport; all: SavedSurveyReport[] } {
  const res = duplicateSavedReportChecked(reportId, newTitle, store);
  return { duplicated: res.duplicated, all: res.all };
}

export function deleteSavedReportChecked(
  reportId: string,
  store: ReportKeyValueStore | null = browserStore()
): ReportsWriteResult {
  const existing = loadSavedReportsChecked(store);
  if (!existing.ok && existing.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      ok: false,
      code: existing.code,
      all: existing.reports,
      error: existing.error,
    };
  }
  return persistReportsChecked(
    existing.reports.filter((r) => r.id !== reportId),
    existing.corruptedEntries,
    store
  );
}

export function deleteSavedReport(
  reportId: string,
  store: ReportKeyValueStore | null = browserStore()
): SavedSurveyReport[] {
  return deleteSavedReportChecked(reportId, store).all;
}

export function recordReportExportChecked(
  reportId: string,
  format: 'PDF' | 'CSV',
  filename: string,
  store: ReportKeyValueStore | null = browserStore()
): { updated: SavedSurveyReport | null; all: SavedSurveyReport[]; ok: boolean; code: StorageErrorCode; error?: string } {
  const existing = loadSavedReportsChecked(store);
  if (!existing.ok && existing.code === 'CORRUPT_STORE_PROTECTED') {
    return {
      updated: null,
      all: existing.reports,
      ok: false,
      code: existing.code,
      error: existing.error,
    };
  }
  let updatedItem: SavedSurveyReport | null = null;
  const event: ReportExportEvent = {
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    format,
    filename,
    exportedAt: new Date().toISOString(),
  };
  const next = existing.reports.map((r) => {
    if (r.id !== reportId) return r;
    updatedItem = {
      ...r,
      exportHistory: [event, ...r.exportHistory].slice(0, 25),
    };
    return updatedItem;
  });
  const writeRes = persistReportsChecked(next, existing.corruptedEntries, store);
  return {
    updated: writeRes.ok ? updatedItem : null,
    all: writeRes.all,
    ok: writeRes.ok,
    code: writeRes.code,
    error: writeRes.error,
  };
}

export function recordReportExport(
  reportId: string,
  format: 'PDF' | 'CSV',
  filename: string,
  store: ReportKeyValueStore | null = browserStore()
): { updated: SavedSurveyReport | null; all: SavedSurveyReport[] } {
  const res = recordReportExportChecked(reportId, format, filename, store);
  return { updated: res.updated, all: res.all };
}
