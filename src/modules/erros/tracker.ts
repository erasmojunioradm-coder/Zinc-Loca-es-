import type { BreadcrumbAction, ConsoleEntry, DbCallEntry } from './types';

const MAX_BREADCRUMBS = 30;
const MAX_CONSOLE_LOGS = 30;
const MAX_DB_CALLS = 20;

const breadcrumbs: BreadcrumbAction[] = [];
const consoleLogs: ConsoleEntry[] = [];
const dbCalls: DbCallEntry[] = [];

export function trackUserAction(type: BreadcrumbAction['type'], description: string): void {
  breadcrumbs.push({
    timestampIso: new Date().toISOString(),
    type,
    description: description.slice(0, 160),
  });
  if (breadcrumbs.length > MAX_BREADCRUMBS) {
    breadcrumbs.shift();
  }
}

export function trackConsoleEntry(level: 'warn' | 'error', message: string): void {
  consoleLogs.push({
    timestampIso: new Date().toISOString(),
    level,
    message: message.slice(0, 400),
  });
  if (consoleLogs.length > MAX_CONSOLE_LOGS) {
    consoleLogs.shift();
  }
}

export function trackDbCall(channel: string, ok: boolean, durationMs: number, summary?: string): void {
  dbCalls.push({
    timestampIso: new Date().toISOString(),
    channel,
    ok,
    durationMs: Math.round(durationMs),
    summary: summary?.slice(0, 120),
  });
  if (dbCalls.length > MAX_DB_CALLS) {
    dbCalls.shift();
  }
}

export function getTrackerSnapshots(): {
  breadcrumbs: BreadcrumbAction[];
  consoleLogs: ConsoleEntry[];
  dbCalls: DbCallEntry[];
} {
  return {
    breadcrumbs: [...breadcrumbs],
    consoleLogs: [...consoleLogs],
    dbCalls: [...dbCalls],
  };
}

export function clearTrackerSnapshotsForTest(): void {
  breadcrumbs.length = 0;
  consoleLogs.length = 0;
  dbCalls.length = 0;
}
