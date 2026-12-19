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
