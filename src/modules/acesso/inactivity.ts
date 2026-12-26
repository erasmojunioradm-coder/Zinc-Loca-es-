import { RECOVERY_KEY_PREFIX } from '../../config/storageKeys';

/**
 * Utilitários de bloqueio por inatividade e chave mestra de recuperação offline.
 */

export const DEFAULT_INACTIVITY_MINUTES = 30;
export const MIN_INACTIVITY_MINUTES = 1;
export const MAX_INACTIVITY_MINUTES = 480;

export function normalizeInactivityMinutes(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return DEFAULT_INACTIVITY_MINUTES;
  }
  return Math.min(
    MAX_INACTIVITY_MINUTES,
    Math.max(MIN_INACTIVITY_MINUTES, Math.round(minutes))
  );
}

export function getInactivityTimeoutMs(inactivityMinutes: number): number {
  return normalizeInactivityMinutes(inactivityMinutes) * 60_000;
}

export function isSessionInactive(params: {
  lastActivityAtMs: number;
  nowMs?: number;
  inactivityMinutes: number;
}): boolean {
  const { lastActivityAtMs, inactivityMinutes } = params;
  const nowMs = params.nowMs ?? Date.now();
  if (!Number.isFinite(lastActivityAtMs) || lastActivityAtMs <= 0) {
    return false;
  }
  const timeoutMs = getInactivityTimeoutMs(inactivityMinutes);
  return nowMs - lastActivityAtMs >= timeoutMs;
}

export function getRemainingInactivityMs(params: {
  lastActivityAtMs: number;
  nowMs?: number;
  inactivityMinutes: number;
}): number {
  const { lastActivityAtMs, inactivityMinutes } = params;
  const nowMs = params.nowMs ?? Date.now();
  const timeoutMs = getInactivityTimeoutMs(inactivityMinutes);
  if (!Number.isFinite(lastActivityAtMs) || lastActivityAtMs <= 0) {
    return timeoutMs;
  }
  return Math.max(0, timeoutMs - (nowMs - lastActivityAtMs));
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomInt(maxExclusive: number): number {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
    let candidate = 0;
    do {
      globalThis.crypto.getRandomValues(buf);
      candidate = buf[0];
    } while (candidate >= limit);
    return candidate % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

/**
 * Gera chave de recuperação de alta entropia (ex.: LD-ABCD-2345-EFGH-6789).
 * Nunca é persistida em texto puro — apenas seu hash salgado é salvo.
 */
export function generateRecoveryKey(): string {
  const groups: string[] = [];
  for (let g = 0; g < 4; g += 1) {
    let chunk = '';
    for (let i = 0; i < 4; i += 1) {
      chunk += RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)];
    }
    groups.push(chunk);
  }
  return `${RECOVERY_KEY_PREFIX}-${groups.join('-')}`;
}

export function normalizeRecoveryKey(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}
