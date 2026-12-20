/**
 * Tipos centrais do módulo Central de Erros (Prompt 3).
 */

export type ErrorSeverity = 'leve' | 'media' | 'critica';
export type ErrorStatus = 'aberto' | 'resolvido' | 'ignorado';
export type ErrorSource = 'tela' | 'banco' | 'ipc' | 'electron' | 'global' | 'acao';

export interface BreadcrumbAction {
  timestampIso: string;
  type: 'click' | 'navegacao' | 'submit' | 'acao';
  description: string;
}

export interface ConsoleEntry {
  timestampIso: string;
  level: 'warn' | 'error';
  message: string;
}

export interface DbCallEntry {
  timestampIso: string;
  channel: string;
  ok: boolean;
  durationMs: number;
  summary?: string;
}

export interface ErrorRecord {
  id: string;
  fingerprint: string;
  name: string;
  message: string;
  friendlyHint: string;
  severity: ErrorSeverity;
  source: ErrorSource;
  moduleName: string;
  route: string;
  stack: string;
  componentStack?: string;
  contextData?: Record<string, unknown>;
  userNote: string;
  occurrences: number;
  status: ErrorStatus;
  firstSeenIso: string;
  lastSeenIso: string;
  appVersion?: string;
  breadcrumbs: BreadcrumbAction[];
  consoleLogs: ConsoleEntry[];
  dbCalls: DbCallEntry[];
}
