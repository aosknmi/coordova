import {
  AllowableMisclosureSpec,
  LevellingAdjustmentMethod,
  LevellingAdjustmentResult,
  LevellingInput,
  LevellingMethod,
  LevellingObservation,
  LevellingObservationType,
  LevellingResult,
  LevellingUnit,
  SurveyValidationError,
  adjustLevelling,
  calculateLevelling,
} from '../../domain/surveying/index.ts';

export type LevellingToleranceMode = 'NONE' | 'FIXED' | 'K_SQRT_DIST' | 'K_SQRT_SETUPS';
export type LevellingAdjustmentMode = 'NONE' | LevellingAdjustmentMethod;

export interface LevellingRowDraft {
  id: string;
  pointId: string;
  observationType: LevellingObservationType;
  staffReading: string;
  chainage: string;
  sightDistance: string;
  description: string;
}

export interface LevellingDraft {
  runName: string;
  method: LevellingMethod;
  unit: LevellingUnit;
  benchmarkId: string;
  benchmarkDescription: string;
  startingRl: string;
  closingBenchmarkId: string;
  knownClosingRl: string;
  totalLevellingLength: string;
  arithmeticTolerance: string;
  toleranceMode: LevellingToleranceMode;
  toleranceValue: string;
  toleranceDistKm: string;
  toleranceDescription: string;
  adjustmentMethod: LevellingAdjustmentMode;
  adjustmentTolerance: string;
  rows: LevellingRowDraft[];
}

export interface LevellingRowMeta {
  rowId: string;
  setupNumber: number;
  isTurningPointFs: boolean;
  isTurningPointBs: boolean;
  turningPointId: string | null;
  computedPointIndex: number | null;
  roleRemark: string;
}

export interface LevellingEvaluation {
  input: LevellingInput | null;
  result: LevellingResult | null;
  errorMessage: string | null;
  adjustmentError: string | null;
  fieldErrors: Record<string, string>;
  rowMetas: LevellingRowMeta[];
}

let rowCounter = 100;
export function nextLevellingRowId(): string {
  rowCounter += 1;
  return `lvl-row-${rowCounter}`;
}

export function createSampleLevellingDraft(
  method: LevellingMethod = LevellingMethod.HI,
  unit: LevellingUnit = LevellingUnit.METRES
): LevellingDraft {
  return {
    runName: 'Road Corridor Bench Run A-B',
    method,
    unit,
    benchmarkId: 'BM1',
    benchmarkDescription: 'Primary Concrete Benchmark',
    startingRl: '100.000',
    closingBenchmarkId: 'BM2',
    knownClosingRl: '100.500',
    totalLevellingLength: '',
    arithmeticTolerance: '0.000001',
    toleranceMode: 'K_SQRT_DIST',
    toleranceValue: '0.024',
    toleranceDistKm: '',
    toleranceDescription: '',
    adjustmentMethod: 'NONE',
    adjustmentTolerance: '0.000001',
    rows: [
      {
        id: 'lvl-sample-1',
        pointId: 'BM1',
        observationType: LevellingObservationType.BS,
        staffReading: '1.520',
        chainage: '0',
        sightDistance: '40',
        description: 'Start BM',
      },
      {
        id: 'lvl-sample-2',
        pointId: 'CH+080',
        observationType: LevellingObservationType.IS,
        staffReading: '1.845',
        chainage: '80',
        sightDistance: '30',
        description: 'Centreline Culvert',
      },
      {
        id: 'lvl-sample-3',
        pointId: 'TP1',
        observationType: LevellingObservationType.FS,
        staffReading: '1.110',
        chainage: '200',
        sightDistance: '40',
        description: 'Peg Turning Point 1',
      },
      {
        id: 'lvl-sample-4',
        pointId: 'TP1',
        observationType: LevellingObservationType.BS,
        staffReading: '1.635',
        chainage: '200',
        sightDistance: '45',
        description: 'Peg Turning Point 1',
      },
      {
        id: 'lvl-sample-5',
        pointId: 'CH+350',
        observationType: LevellingObservationType.IS,
        staffReading: '1.410',
        chainage: '350',
        sightDistance: '25',
        description: 'Bridge Abutment',
      },
      {
        id: 'lvl-sample-6',
        pointId: 'BM2',
        observationType: LevellingObservationType.FS,
        staffReading: '1.530',
        chainage: '500',
        sightDistance: '45',
        description: 'Closing Control BM',
      },
    ],
  };
}

export function createClearedLevellingDraft(
  method: LevellingMethod = LevellingMethod.HI,
  unit: LevellingUnit = LevellingUnit.METRES
): LevellingDraft {
  return {
    runName: '',
    method,
    unit,
    benchmarkId: 'BM1',
    benchmarkDescription: '',
    startingRl: '',
    closingBenchmarkId: '',
    knownClosingRl: '',
    totalLevellingLength: '',
    arithmeticTolerance: '0.000001',
    toleranceMode: 'NONE',
    toleranceValue: '',
    toleranceDistKm: '',
    toleranceDescription: '',
    adjustmentMethod: 'NONE',
    adjustmentTolerance: '0.000001',
    rows: [],
  };
}

function exactNumStr(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

/**
 * Restores a LevellingDraft from a persisted LevellingInput with exact Double values preserved.
 */
export function createDraftFromLevellingInput(
  input: LevellingInput,
  titleOverride?: string,
  adjustmentTolerance?: number | null
): LevellingDraft {
  const obsList: LevellingObservation[] = [];
  if (input.observations && input.observations.length > 0) {
    obsList.push(...input.observations);
  } else if (input.setups && input.setups.length > 0) {
    for (const s of input.setups) {
      obsList.push(s.backSight);
      if (s.intermediateSights && s.intermediateSights.length > 0) {
        obsList.push(...s.intermediateSights);
      }
      obsList.push(s.foreSight);
    }
  }

  let toleranceMode: LevellingToleranceMode = 'NONE';
  let toleranceValue = '';
  let toleranceDistKm = '';
  let toleranceDescription = '';

  const spec = input.allowableMisclosureSpec;
  if (spec) {
    toleranceDescription = spec.description ?? '';
    if (spec.mode === 'FIXED') {
      toleranceMode = 'FIXED';
      toleranceValue = exactNumStr(spec.maxAllowedError);
    } else if (spec.mode === 'K_SQRT_DIST') {
      toleranceMode = 'K_SQRT_DIST';
      toleranceValue = exactNumStr(spec.coefficientK);
      toleranceDistKm = exactNumStr(spec.distanceInKilometres);
    } else if (spec.mode === 'K_SQRT_SETUPS') {
      toleranceMode = 'K_SQRT_SETUPS';
      toleranceValue = exactNumStr(spec.coefficientK);
    }
  }

  const arithTol =
    typeof input.arithmeticTolerance === 'number' && Number.isFinite(input.arithmeticTolerance)
      ? input.arithmeticTolerance
      : 1e-6;
  const adjTol =
    typeof adjustmentTolerance === 'number' && Number.isFinite(adjustmentTolerance)
      ? adjustmentTolerance
      : arithTol;

  return {
    runName: titleOverride?.trim() || input.runName?.trim() || '',
    method: input.method,
    unit: input.unit ?? LevellingUnit.METRES,
    benchmarkId: input.benchmarkId,
    benchmarkDescription: input.benchmarkDescription ?? '',
    startingRl: exactNumStr(input.startingRl),
    closingBenchmarkId: input.closingBenchmarkId ?? '',
    knownClosingRl: exactNumStr(input.knownClosingRl),
    totalLevellingLength: exactNumStr(input.totalLevellingLength),
    arithmeticTolerance: exactNumStr(arithTol) || '0.000001',
    toleranceMode,
    toleranceValue,
    toleranceDistKm,
    toleranceDescription,
    adjustmentMethod: input.adjustmentMethod ?? 'NONE',
    adjustmentTolerance: exactNumStr(adjTol) || '0.000001',
    rows: obsList.map((obs) => ({
      id: nextLevellingRowId(),
      pointId: obs.pointId,
      observationType: obs.observationType,
      staffReading: exactNumStr(obs.staffReading),
      chainage: exactNumStr(obs.chainage),
      sightDistance: exactNumStr(obs.sightDistance),
      description: obs.description ?? '',
    })),
  };
}

export function getLevellingDraftFingerprint(draft: LevellingDraft): string {
  return JSON.stringify({
    runName: draft.runName,
    method: draft.method,
    unit: draft.unit,
    benchmarkId: draft.benchmarkId,
    benchmarkDescription: draft.benchmarkDescription,
    startingRl: draft.startingRl,
    closingBenchmarkId: draft.closingBenchmarkId,
    knownClosingRl: draft.knownClosingRl,
    totalLevellingLength: draft.totalLevellingLength,
    arithmeticTolerance: draft.arithmeticTolerance,
    toleranceMode: draft.toleranceMode,
    toleranceValue: draft.toleranceValue,
    toleranceDistKm: draft.toleranceDistKm,
    toleranceDescription: draft.toleranceDescription,
    adjustmentMethod: draft.adjustmentMethod,
    adjustmentTolerance: draft.adjustmentTolerance,
    rows: draft.rows.map((r) => ({
      pointId: r.pointId,
      observationType: r.observationType,
      staffReading: r.staffReading,
      chainage: r.chainage,
      sightDistance: r.sightDistance,
      description: r.description,
    })),
  });
}

export function createNewObservationRow(
  draft: LevellingDraft,
  observationType: LevellingObservationType
): LevellingRowDraft {
  const existingIds = new Set(draft.rows.map((r) => r.pointId.trim()));
  let defaultPointId = '';
  let defaultChainage = '';
  let defaultDescription = '';

  if (observationType === LevellingObservationType.BS) {
    if (draft.rows.length === 0) {
      defaultPointId = draft.benchmarkId.trim() || 'BM1';
      defaultDescription = draft.benchmarkDescription.trim() || 'Start BM';
      defaultChainage = '0';
    } else {
      const lastFs = [...draft.rows]
        .reverse()
        .find((r) => r.observationType === LevellingObservationType.FS);
      if (lastFs && lastFs.pointId.trim()) {
        defaultPointId = lastFs.pointId.trim();
        defaultChainage = lastFs.chainage;
        defaultDescription = lastFs.description || 'Turning Point';
      } else {
        let tpNum = 1;
        while (existingIds.has(`TP${tpNum}`)) tpNum += 1;
        defaultPointId = `TP${tpNum}`;
      }
    }
  } else if (observationType === LevellingObservationType.IS) {
    let idx = 1;
    while (existingIds.has(`IS${idx}`)) idx += 1;
    defaultPointId = `IS${idx}`;
  } else {
    let tpNum = 1;
    while (existingIds.has(`TP${tpNum}`)) tpNum += 1;
    defaultPointId = `TP${tpNum}`;
  }

  return {
    id: nextLevellingRowId(),
    pointId: defaultPointId,
    observationType,
    staffReading: '',
    chainage: defaultChainage,
    sightDistance: '',
    description: defaultDescription,
  };
}

export function appendObservationRow(
  draft: LevellingDraft,
  observationType: LevellingObservationType
): LevellingDraft {
  const newRow = createNewObservationRow(draft, observationType);
  return {
    ...draft,
    rows: [...draft.rows, newRow],
  };
}

export function addTurningPointAndSetup(draft: LevellingDraft): LevellingDraft {
  const rows = [...draft.rows];
  const existingIds = new Set(rows.map((r) => r.pointId.trim()));

  if (rows.length === 0) {
    const startBm = draft.benchmarkId.trim() || 'BM1';
    rows.push({
      id: nextLevellingRowId(),
      pointId: startBm,
      observationType: LevellingObservationType.BS,
      staffReading: '',
      chainage: '0',
      sightDistance: '',
      description: draft.benchmarkDescription.trim() || 'Start BM',
    });
  }

  const lastRow = rows[rows.length - 1];
  let tpId = '';
  let tpChainage = '';

  if (lastRow && lastRow.observationType === LevellingObservationType.FS && lastRow.pointId.trim()) {
    tpId = lastRow.pointId.trim();
    tpChainage = lastRow.chainage;
  } else {
    let tpNum = 1;
    while (existingIds.has(`TP${tpNum}`)) tpNum += 1;
    tpId = `TP${tpNum}`;
    rows.push({
      id: nextLevellingRowId(),
      pointId: tpId,
      observationType: LevellingObservationType.FS,
      staffReading: '',
      chainage: '',
      sightDistance: '',
      description: `Turning Point ${tpNum}`,
    });
  }

  rows.push({
    id: nextLevellingRowId(),
    pointId: tpId,
    observationType: LevellingObservationType.BS,
    staffReading: '',
    chainage: tpChainage,
    sightDistance: '',
    description: 'Turning Point (BS)',
  });

  return {
    ...draft,
    rows,
  };
}

export function updateObservationRow(
  draft: LevellingDraft,
  rowId: string,
  patch: Partial<LevellingRowDraft>
): LevellingDraft {
  return {
    ...draft,
    rows: draft.rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)),
  };
}

export function removeObservationRow(draft: LevellingDraft, rowId: string): LevellingDraft {
  return {
    ...draft,
    rows: draft.rows.filter((row) => row.id !== rowId),
  };
}

function parseFiniteField(raw: string, label: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SurveyValidationError(`${label} is required.`);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    throw new SurveyValidationError(`${label} must be a valid finite number.`);
  }
  return num;
}

function parseOptionalFiniteField(raw: string, label: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    throw new SurveyValidationError(`${label} must be a valid finite number.`);
  }
  return num;
}

export function buildRowMetas(rows: LevellingRowDraft[]): LevellingRowMeta[] {
  const metas: LevellingRowMeta[] = [];
  let setupNumber = 0;
  let activeSetup = false;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const pointId = row.pointId.trim();

    if (row.observationType === LevellingObservationType.BS) {
      setupNumber += 1;
      activeSetup = true;
      const prevRow = i > 0 ? rows[i - 1] : null;
      const isTpBs =
        prevRow !== null &&
        prevRow.observationType === LevellingObservationType.FS &&
        prevRow.pointId.trim() !== '' &&
        prevRow.pointId.trim() === pointId;

      metas.push({
        rowId: row.id,
        setupNumber,
        isTurningPointFs: false,
        isTurningPointBs: isTpBs,
        turningPointId: isTpBs ? pointId : null,
        computedPointIndex: null,
        roleRemark: isTpBs
          ? `Setup ${setupNumber} opening BS on turning point ${pointId}`
          : i === 0
            ? `Setup ${setupNumber} opening BS on starting benchmark`
            : `Setup ${setupNumber} opening BS`,
      });
    } else if (row.observationType === LevellingObservationType.IS) {
      const currentSetup = activeSetup ? setupNumber : Math.max(1, setupNumber);
      metas.push({
        rowId: row.id,
        setupNumber: currentSetup,
        isTurningPointFs: false,
        isTurningPointBs: false,
        turningPointId: null,
        computedPointIndex: null,
        roleRemark: activeSetup
          ? `Setup ${currentSetup} intermediate sight`
          : 'Unassigned IS (needs preceding BS)',
      });
    } else {
      const currentSetup = activeSetup ? setupNumber : Math.max(1, setupNumber);
      const nextRow = i + 1 < rows.length ? rows[i + 1] : null;
      const isTpFs =
        nextRow !== null &&
        nextRow.observationType === LevellingObservationType.BS &&
        pointId !== '' &&
        nextRow.pointId.trim() === pointId;

      metas.push({
        rowId: row.id,
        setupNumber: currentSetup,
        isTurningPointFs: isTpFs,
        isTurningPointBs: false,
        turningPointId: isTpFs ? pointId : null,
        computedPointIndex: null,
        roleRemark: !activeSetup
          ? 'Closing FS needs opening BS'
          : isTpFs
            ? `Turning Point ${pointId} · closes Setup ${currentSetup}`
            : i === rows.length - 1
              ? `Final closing FS · closes Setup ${currentSetup}`
              : `Closes Setup ${currentSetup}`,
      });
      activeSetup = false;
    }
  }

  return metas;
}

function attachComputedPointIndices(
  rows: LevellingRowDraft[],
  baseMetas: LevellingRowMeta[],
  result: LevellingResult
): LevellingRowMeta[] {
  // Map sequential rows to the unique LevellingPoint indices computed by Phase 1:
  // Point 0 = first BS; IS -> next point; FS -> next point; linked next BS -> SAME TP index!
  const updated = baseMetas.map((m) => ({ ...m }));
  let ptCursor = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (i === 0 && row.observationType === LevellingObservationType.BS) {
      updated[i].computedPointIndex = 0;
    } else if (row.observationType === LevellingObservationType.BS) {
      // Linked turning-point BS shares the previous FS's ground point index
      updated[i].computedPointIndex =
        ptCursor < result.points.length ? ptCursor : null;
    } else {
      ptCursor += 1;
      updated[i].computedPointIndex =
        ptCursor < result.points.length ? ptCursor : null;
    }
  }
  return updated;
}

export function isLevellingDraftBlank(draft: LevellingDraft): boolean {
  return !draft.startingRl.trim() && draft.rows.length === 0;
}

export function evaluateLevellingDraft(
  draft: LevellingDraft,
  options?: { strictRequired?: boolean }
): LevellingEvaluation {
  const strict = options?.strictRequired ?? true;
  const baseMetas = buildRowMetas(draft.rows);

  if (!strict && isLevellingDraftBlank(draft)) {
    return {
      input: null,
      result: null,
      errorMessage: null,
      adjustmentError: null,
      fieldErrors: {},
      rowMetas: baseMetas,
    };
  }

  const fieldErrors: Record<string, string> = {};

  if (!draft.benchmarkId.trim()) {
    fieldErrors.benchmarkId = 'Starting benchmark ID is required.';
  }

  let startingRl: number | null = null;
  try {
    startingRl = parseFiniteField(draft.startingRl, 'Starting Benchmark RL');
  } catch (err) {
    fieldErrors.startingRl =
      err instanceof SurveyValidationError ? err.message : 'Invalid starting RL.';
  }

  let knownClosingRl: number | null = null;
  try {
    knownClosingRl = parseOptionalFiniteField(draft.knownClosingRl, 'Known Closing RL');
  } catch (err) {
    fieldErrors.knownClosingRl =
      err instanceof SurveyValidationError ? err.message : 'Invalid closing RL.';
  }

  let totalLevellingLength: number | null = null;
  try {
    totalLevellingLength = parseOptionalFiniteField(
      draft.totalLevellingLength,
      'Total levelling length'
    );
    if (totalLevellingLength !== null && totalLevellingLength < 0) {
      fieldErrors.totalLevellingLength = 'Total levelling length must be non-negative.';
    }
  } catch (err) {
    fieldErrors.totalLevellingLength =
      err instanceof SurveyValidationError ? err.message : 'Invalid total length.';
  }

  let arithmeticTolerance = 1e-6;
  try {
    const parsedTol = parseOptionalFiniteField(
      draft.arithmeticTolerance,
      'Arithmetic tolerance'
    );
    if (parsedTol !== null) {
      if (parsedTol < 0) {
        fieldErrors.arithmeticTolerance = 'Arithmetic tolerance must be non-negative.';
      } else {
        arithmeticTolerance = parsedTol;
      }
    }
  } catch (err) {
    fieldErrors.arithmeticTolerance =
      err instanceof SurveyValidationError ? err.message : 'Invalid arithmetic tolerance.';
  }

  let allowableMisclosureSpec: AllowableMisclosureSpec | null = null;
  if (draft.toleranceMode === 'FIXED') {
    try {
      const maxAllowedError = parseFiniteField(
        draft.toleranceValue,
        'Allowable maximum error'
      );
      if (maxAllowedError < 0) {
        fieldErrors.toleranceValue = 'Allowable maximum error must be non-negative.';
      } else {
        allowableMisclosureSpec = {
          mode: 'FIXED',
          maxAllowedError,
          description: draft.toleranceDescription.trim() || undefined,
        };
      }
    } catch (err) {
      fieldErrors.toleranceValue =
        err instanceof SurveyValidationError ? err.message : 'Invalid allowable error.';
    }
  } else if (draft.toleranceMode === 'K_SQRT_DIST') {
    try {
      const coefficientK = parseFiniteField(
        draft.toleranceValue,
        'Allowable coefficient (k)'
      );
      if (coefficientK < 0) {
        fieldErrors.toleranceValue = 'Coefficient k must be non-negative.';
      }
      const explicitKm = parseOptionalFiniteField(
        draft.toleranceDistKm,
        'Distance in km'
      );
      if (explicitKm !== null && explicitKm <= 0) {
        fieldErrors.toleranceDistKm = 'Distance in km must be greater than 0.';
      }
      if (!fieldErrors.toleranceValue && !fieldErrors.toleranceDistKm) {
        allowableMisclosureSpec = {
          mode: 'K_SQRT_DIST',
          coefficientK,
          distanceInKilometres: explicitKm,
          description: draft.toleranceDescription.trim() || undefined,
        };
      }
    } catch (err) {
      fieldErrors.toleranceValue =
        err instanceof SurveyValidationError
          ? err.message
          : 'Invalid distance tolerance parameter.';
    }
  } else if (draft.toleranceMode === 'K_SQRT_SETUPS') {
    try {
      const coefficientK = parseFiniteField(
        draft.toleranceValue,
        'Allowable coefficient (k)'
      );
      if (coefficientK < 0) {
        fieldErrors.toleranceValue = 'Coefficient k must be non-negative.';
      } else {
        allowableMisclosureSpec = {
          mode: 'K_SQRT_SETUPS',
          coefficientK,
          description: draft.toleranceDescription.trim() || undefined,
        };
      }
    } catch (err) {
      fieldErrors.toleranceValue =
        err instanceof SurveyValidationError ? err.message : 'Invalid setup coefficient.';
    }
  }

  if (draft.rows.length === 0) {
    fieldErrors.rows =
      'Add at least one instrument setup (opening Back Sight and closing Fore Sight).';
  }

  const parsedObservations: LevellingObservation[] = [];
  for (let i = 0; i < draft.rows.length; i += 1) {
    const row = draft.rows[i];
    const rowLabel = `Row ${i + 1}`;
    const trimmedPt = row.pointId.trim();
    if (!trimmedPt) {
      fieldErrors[`row:${row.id}:pointId`] = `${rowLabel}: Station / Point ID is required.`;
    }

    let reading = 0;
    try {
      reading = parseFiniteField(row.staffReading, `${rowLabel} staff reading`);
      if (reading < 0) {
        fieldErrors[`row:${row.id}:staffReading`] =
          `${rowLabel}: Staff reading cannot be negative.`;
      }
    } catch (err) {
      fieldErrors[`row:${row.id}:staffReading`] =
        err instanceof SurveyValidationError ? err.message : `${rowLabel}: Invalid reading.`;
    }

    let chainage: number | null = null;
    try {
      chainage = parseOptionalFiniteField(row.chainage, `${rowLabel} chainage`);
      if (chainage !== null && chainage < 0) {
        fieldErrors[`row:${row.id}:chainage`] = `${rowLabel}: Chainage must be >= 0.`;
      }
    } catch (err) {
      fieldErrors[`row:${row.id}:chainage`] =
        err instanceof SurveyValidationError ? err.message : `${rowLabel}: Invalid chainage.`;
    }

    let sightDistance: number | null = null;
    try {
      sightDistance = parseOptionalFiniteField(
        row.sightDistance,
        `${rowLabel} sight distance`
      );
      if (sightDistance !== null && sightDistance < 0) {
        fieldErrors[`row:${row.id}:sightDistance`] =
          `${rowLabel}: Sight distance must be >= 0.`;
      }
    } catch (err) {
      fieldErrors[`row:${row.id}:sightDistance`] =
        err instanceof SurveyValidationError ? err.message : `${rowLabel}: Invalid sight distance.`;
    }

    parsedObservations.push({
      pointId: trimmedPt,
      observationType: row.observationType,
      staffReading: reading,
      chainage,
      sightDistance,
      description: row.description.trim() || undefined,
    });
  }

  const fieldErrorList = Object.values(fieldErrors);
  if (fieldErrorList.length > 0 || startingRl === null) {
    return {
      input: null,
      result: null,
      errorMessage: fieldErrorList[0] || 'Please fix highlighted field errors.',
      adjustmentError: null,
      fieldErrors,
      rowMetas: baseMetas,
    };
  }

  const input: LevellingInput = {
    runName: draft.runName.trim() || 'Levelling Computation',
    method: draft.method,
    unit: draft.unit,
    benchmarkId: draft.benchmarkId.trim(),
    benchmarkDescription: draft.benchmarkDescription.trim() || undefined,
    startingRl,
    knownClosingRl,
    closingBenchmarkId: draft.closingBenchmarkId.trim() || undefined,
    totalLevellingLength,
    observations: parsedObservations,
    arithmeticTolerance,
    allowableMisclosureSpec,
  };

  try {
    const baseResult = calculateLevelling(input);
    const syncedMetas = attachComputedPointIndices(draft.rows, baseMetas, baseResult);

    if (draft.adjustmentMethod === 'NONE') {
      return {
        input,
        result: baseResult,
        errorMessage: null,
        adjustmentError: null,
        fieldErrors: {},
        rowMetas: syncedMetas,
      };
    }

    let adjTol = arithmeticTolerance;
    try {
      const parsedAdjTol = parseOptionalFiniteField(
        draft.adjustmentTolerance,
        'Adjustment tolerance'
      );
      if (parsedAdjTol !== null) {
        adjTol = parsedAdjTol;
      }
    } catch (err) {
      return {
        input,
        result: baseResult,
        errorMessage: null,
        adjustmentError:
          err instanceof SurveyValidationError ? err.message : 'Invalid adjustment tolerance.',
        fieldErrors: {
          adjustmentTolerance:
            err instanceof SurveyValidationError ? err.message : 'Invalid adjustment tolerance.',
        },
        rowMetas: syncedMetas,
      };
    }

    try {
      const adjustment: LevellingAdjustmentResult = adjustLevelling(
        baseResult,
        draft.adjustmentMethod,
        adjTol
      );
      return {
        input: { ...input, adjustmentMethod: draft.adjustmentMethod },
        result: { ...baseResult, adjustment },
        errorMessage: null,
        adjustmentError: null,
        fieldErrors: {},
        rowMetas: syncedMetas,
      };
    } catch (adjErr) {
      return {
        input,
        result: baseResult,
        errorMessage: null,
        adjustmentError:
          adjErr instanceof SurveyValidationError
            ? adjErr.message
            : 'Unable to apply levelling adjustment.',
        fieldErrors: {},
        rowMetas: syncedMetas,
      };
    }
  } catch (err) {
    return {
      input: null,
      result: null,
      errorMessage:
        err instanceof SurveyValidationError
          ? err.message
          : 'Unable to compute levelling run. Check observation sequence and inputs.',
      adjustmentError: null,
      fieldErrors: {},
      rowMetas: baseMetas,
    };
  }
}
