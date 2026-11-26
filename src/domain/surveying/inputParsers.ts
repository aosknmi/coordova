import { SurveyValidationError } from './types.ts';

/**
 * Strictly parses a required numeric string without allowing empty strings to coerce to 0.
 */
export function parseRequiredNumber(raw: string, label: string, field?: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SurveyValidationError(`${label} is required.`, field);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    throw new SurveyValidationError(`${label} must be a valid number.`, field);
  }
  return num;
}

/**
 * Strictly parses an integer string (for DMS Degrees and Minutes).
 */
export function parseRequiredInteger(raw: string, label: string, field?: string): number {
  const num = parseRequiredNumber(raw, label, field);
  if (!Number.isInteger(num)) {
    throw new SurveyValidationError(`${label} must be a whole integer.`, field);
  }
  return num;
}

/**
 * Formats numbers cleanly with tabular precision and avoids "-0.0000".
 */
export function formatFixedClean(value: number, decimals = 4): string {
  const rounded = Number(value.toFixed(decimals));
  const safe = Object.is(rounded, -0) || Math.abs(rounded) === 0 ? 0 : rounded;
  return safe.toFixed(decimals);
}

/**
 * Formats signed deltas cleanly without showing "+0.0000" or "-0.0000".
 */
export function formatSignedFixed(value: number, decimals = 4): string {
  const rounded = Number(value.toFixed(decimals));
  if (Object.is(rounded, -0) || rounded === 0) {
    return (0).toFixed(decimals);
  }
  return rounded > 0 ? `+${rounded.toFixed(decimals)}` : rounded.toFixed(decimals);
}
