import { todayLocal } from './dates';

/**
 * Formatação de numeração amigável sequencial por ano.
 * Ex.: LOC-2026-0001, ORC-2026-0042, CTR-2026-0003.
 */
export function formatFriendlyNumber(prefix: string, year: number, sequence: number, digits = 4): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  const padded = String(Math.max(1, Math.trunc(sequence))).padStart(digits, '0');
  return `${cleanPrefix}-${year}-${padded}`;
}

export function getSequenceKey(prefix: string, year: number): string {
  return `${prefix.trim().toUpperCase()}:${year}`;
}

export function getCurrentLocalYear(): number {
  const year = Number(todayLocal().slice(0, 4));
  return Number.isFinite(year) && year > 0 ? year : new Date().getFullYear();
}

export interface NextYearlyCodeOptions {
  year?: number;
  digits?: number;
  minSequence?: number;
  minSequenceYear?: number;
}

/**
 * Gera o próximo código sequencial (PREFIXO-AAAA-NNNN) a partir do maior
 * número já existente no mesmo prefixo e ano (sem usar `.length`).
 */
export function nextYearlySequentialCode(
  prefix: string,
  existingCodes: ReadonlyArray<string | null | undefined>,
  options: NextYearlyCodeOptions = {}
): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  const year = options.year ?? getCurrentLocalYear();
  const digits = options.digits ?? 4;

  let maxSequence =
    options.minSequence && (options.minSequenceYear === undefined || year <= options.minSequenceYear)
      ? Math.max(0, Math.trunc(options.minSequence))
      : 0;

  const escapedPrefix = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escapedPrefix}-${year}-(\\d+)$`, 'i');

  for (const raw of existingCodes) {
    if (typeof raw !== 'string') continue;
    const match = raw.trim().match(pattern);
    if (!match) continue;
    const seq = Number(match[1]);
    if (Number.isFinite(seq) && seq > maxSequence) {
      maxSequence = seq;
    }
  }

  return formatFriendlyNumber(cleanPrefix, year, maxSequence + 1, digits);
}
