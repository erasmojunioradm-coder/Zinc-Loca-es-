import { create } from 'zustand';
import { getRepository } from '../../data/repository';
import { generateId } from '../../shared/utils';
import { PRODUCT_VERSION } from '../../version';
import {
  buildErrorFingerprint,
  buildFriendlyHint,
  sanitizeValue,
} from './sanitizer';
import { getTrackerSnapshots, trackUserAction } from './tracker';
import type { ErrorRecord, ErrorSeverity, ErrorSource } from './types';

export interface CaptureErrorInput {
  error: unknown;
  moduleName: string;
  source: ErrorSource;
  route?: string;
  severity?: ErrorSeverity;
  componentStack?: string;
  contextData?: Record<string, unknown>;
}

interface ErrorStoreState {
  errors: ErrorRecord[];
  selectedErrorId: string | null;
  modalOpen: boolean;
  maskPersonalData: boolean;
  hydrated: boolean;

  setModalOpen: (open: boolean) => void;
  selectError: (id: string | null) => void;
  setMaskPersonalData: (mask: boolean) => void;
  hydrateFromDb: () => Promise<void>;
  captureError: (input: CaptureErrorInput) => ErrorRecord;
  updateUserNote: (id: string, note: string) => void;
  markResolved: (id: string) => void;
  markIgnored: (id: string) => void;
  clearSimulatedErrors: () => Promise<number>;
  clearAll: () => Promise<void>;
}

export function isSimulatedError(record: ErrorRecord): boolean {
  if (record.contextData?.simulacaoTeste === true) return true;
  if (record.contextData?.plataforma === 'simulado') return true;
  const msg = record.message.toLowerCase();
  return msg.includes('simulação') || msg.includes('simulada') || msg.includes('(simulação)');
}

let seqCounter = 1;

function nextErrorCode(): string {
  const num = String(seqCounter++).padStart(4, '0');
  return `ERR-${new Date().getFullYear()}-${num}`;
}

function normalizeError(err: unknown): { name: string; message: string; stack: string } {
  if (err instanceof Error) {
    return {
      name: err.name || 'Error',
      message: err.message || 'Erro sem descrição.',
      stack: err.stack || '',
    };
  }
  if (typeof err === 'string') {
    return { name: 'Erro', message: err, stack: '' };
  }
  try {
    return {
      name: 'ErroInesperado',
      message: JSON.stringify(err),
      stack: '',
    };
  } catch {
    return {
      name: 'ErroInesperado',
      message: String(err),
      stack: '',
    };
  }
}

async function persistErrorToRepo(record: ErrorRecord): Promise<void> {
  try {
    const repo = getRepository();
    await repo.create('erros', {
      numero: record.id,
      criado_por: 'central_de_erros',
      demonstracao: false,
      dados: {
        name: record.name,
        message: record.message,
        severity: record.severity,
        source: record.source,
        moduleName: record.moduleName,
        route: record.route,
        stack: record.stack,
        componentStack: record.componentStack ?? '',
        contextData: record.contextData ?? {},
        userNote: record.userNote,
        occurrences: record.occurrences,
        status: record.status,
        firstSeenIso: record.firstSeenIso,
        lastSeenIso: record.lastSeenIso,
        appVersion: record.appVersion ?? PRODUCT_VERSION,
        breadcrumbs: record.breadcrumbs,
        consoleLogs: record.consoleLogs,
        dbCalls: record.dbCalls,
        fingerprint: record.fingerprint,
      },
    });
  } catch {
    // Evita loop infinito caso o próprio banco falhe ao registrar o erro.
  }
}

export const useErrorStore = create<ErrorStoreState>((set, get) => ({
  errors: [],
  selectedErrorId: null,
  modalOpen: false,
  maskPersonalData: true,
  hydrated: false,

  setModalOpen: (modalOpen) => set({ modalOpen }),
  selectError: (selectedErrorId) => set({ selectedErrorId }),
  setMaskPersonalData: (maskPersonalData) => set({ maskPersonalData }),

  hydrateFromDb: async () => {
    if (get().hydrated) return;
    try {
      const repo = getRepository();
      const rows = await repo.list('erros', { limit: 150 });
      const loaded: ErrorRecord[] = [];
      for (const row of rows) {
        const d = row.dados as Record<string, unknown>;
        const status = (d.status as ErrorRecord['status']) ?? 'aberto';
        const recordVersion = typeof d.appVersion === 'string' ? d.appVersion : '';
        const name = String(d.name ?? 'Error');
        const message = String(d.message ?? 'Erro registrado');
        // Limpa automaticamente erros já corrigidos/ignorados, de versões anteriores ou ruído de HMR do Vite
        if (
          status !== 'aberto' ||
          recordVersion !== PRODUCT_VERSION ||
          /WebSocket closed without opened/i.test(message)
        ) {
          await repo.softDelete('erros', row.id, 'sistema');
          continue;
        }
        loaded.push({
          id: row.numero ?? row.id.slice(0, 12),
          fingerprint: String(d.fingerprint ?? buildErrorFingerprint(name, message, String(d.moduleName ?? 'sistema'))),
          name,
          message,
          friendlyHint: buildFriendlyHint(name, message),
          severity: (d.severity as ErrorSeverity) ?? 'media',
          source: (d.source as ErrorSource) ?? 'global',
          moduleName: String(d.moduleName ?? 'sistema'),
          route: String(d.route ?? '/'),
          stack: String(d.stack ?? ''),
          componentStack: d.componentStack ? String(d.componentStack) : undefined,
          contextData: (d.contextData as Record<string, unknown>) ?? {},
          userNote: String(d.userNote ?? ''),
          occurrences: Number(d.occurrences ?? 1),
          status,
          firstSeenIso: String(d.firstSeenIso ?? row.criado_em),
          lastSeenIso: String(d.lastSeenIso ?? row.atualizado_em),
          appVersion: recordVersion,
          breadcrumbs: (d.breadcrumbs as ErrorRecord['breadcrumbs']) ?? [],
          consoleLogs: (d.consoleLogs as ErrorRecord['consoleLogs']) ?? [],
          dbCalls: (d.dbCalls as ErrorRecord['dbCalls']) ?? [],
        });
      }
      if (loaded.length > 0) {
        seqCounter = loaded.length + 1;
      }
      set({ errors: loaded, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },

  captureError: (input) => {
    const { name, message, stack } = normalizeError(input.error);
    const route = input.route ?? (typeof window !== 'undefined' ? window.location.hash || '/' : '/');
    const fingerprint = buildErrorFingerprint(name, message, input.moduleName);
    const now = new Date().toISOString();
    const maskPersonal = get().maskPersonalData;
    const snapshots = getTrackerSnapshots();

    const severity: ErrorSeverity =
      input.severity ??
      (input.source === 'electron' || input.source === 'banco'
        ? 'critica'
        : input.source === 'tela'
        ? 'media'
        : 'media');

    const existing = get().errors.find((e) => e.fingerprint === fingerprint && e.status === 'aberto');
    if (existing) {
      const updated: ErrorRecord = {
        ...existing,
        occurrences: existing.occurrences + 1,
        lastSeenIso: now,
        breadcrumbs: snapshots.breadcrumbs,
        consoleLogs: snapshots.consoleLogs,
        dbCalls: snapshots.dbCalls,
      };
      set((state) => ({
        errors: state.errors.map((e) => (e.id === existing.id ? updated : e)),
        selectedErrorId: state.selectedErrorId ?? updated.id,
      }));
      return updated;
    }

    const safeContext = input.contextData
      ? (sanitizeValue(input.contextData, maskPersonal) as Record<string, unknown>)
      : undefined;

    const record: ErrorRecord = {
      id: nextErrorCode(),
      fingerprint,
      name,
      message,
      friendlyHint: buildFriendlyHint(name, message),
      severity,
      source: input.source,
      moduleName: input.moduleName,
      route,
      stack,
      componentStack: input.componentStack,
      contextData: safeContext,
      userNote: '',
      occurrences: 1,
      status: 'aberto',
      firstSeenIso: now,
      lastSeenIso: now,
      appVersion: PRODUCT_VERSION,
      breadcrumbs: snapshots.breadcrumbs,
      consoleLogs: snapshots.consoleLogs,
      dbCalls: snapshots.dbCalls,
    };

    set((state) => ({
      errors: [record, ...state.errors].slice(0, 150),
      selectedErrorId: record.id,
    }));

    void persistErrorToRepo(record);
    return record;
  },

  updateUserNote: (id, note) =>
    set((state) => ({
      errors: state.errors.map((e) => (e.id === id ? { ...e, userNote: note } : e)),
    })),

  markResolved: (id) => {
    set((state) => {
      const remaining = state.errors.filter((e) => e.id !== id);
      return {
        errors: remaining,
        selectedErrorId: state.selectedErrorId === id ? (remaining[0]?.id ?? null) : state.selectedErrorId,
      };
    });
    void (async () => {
      try {
        const repo = getRepository();
        const rows = await repo.list('erros', { limit: 200 });
        const row = rows.find((r) => r.numero === id);
        if (row) {
          await repo.update('erros', row.id, { status: 'resolvido' }, 'usuario');
          await repo.softDelete('erros', row.id, 'usuario');
        }
      } catch {
        // Silencioso
      }
    })();
  },

  markIgnored: (id) => {
    set((state) => {
      const remaining = state.errors.filter((e) => e.id !== id);
      return {
        errors: remaining,
        selectedErrorId: state.selectedErrorId === id ? (remaining[0]?.id ?? null) : state.selectedErrorId,
      };
    });
    void (async () => {
      try {
        const repo = getRepository();
        const rows = await repo.list('erros', { limit: 200 });
        const row = rows.find((r) => r.numero === id);
        if (row) {
          await repo.update('erros', row.id, { status: 'ignorado' }, 'usuario');
          await repo.softDelete('erros', row.id, 'usuario');
        }
      } catch {
        // Silencioso
      }
    })();
  },

  clearSimulatedErrors: async () => {
    const simIds = new Set(get().errors.filter(isSimulatedError).map((e) => e.id));
    set((state) => ({
      errors: state.errors.filter((e) => !simIds.has(e.id)),
      selectedErrorId: simIds.has(state.selectedErrorId ?? '') ? null : state.selectedErrorId,
    }));
    try {
      const repo = getRepository();
      const rows = await repo.list('erros', { limit: 500 });
      for (const r of rows) {
        if (r.numero && simIds.has(r.numero)) {
          await repo.softDelete('erros', r.id, 'usuario');
        }
      }
    } catch {
      // Silencioso
    }
    return simIds.size;
  },

  clearAll: async () => {
    set({ errors: [], selectedErrorId: null, modalOpen: false });
    try {
      const repo = getRepository();
      const rows = await repo.list('erros', { limit: 500 });
      for (const r of rows) {
        await repo.softDelete('erros', r.id, 'usuario');
      }
    } catch {
      // Silencioso para não gerar erro ao limpar a fila
    }
  },
}));

/**
 * Embrulha ações do usuário (salvar, excluir, gerar PDF, imprimir...)
 * capturando qualquer exceção, registrando na Central de Erros e retornando fallback seguro.
 */
export async function executarComSeguranca<T>(
  acao: () => Promise<T> | T,
  contexto: {
    moduleName: string;
    actionLabel: string;
    contextData?: Record<string, unknown>;
    onFriendlyError?: (message: string, record: ErrorRecord) => void;
  }
): Promise<T | null> {
  trackUserAction('acao', `${contexto.moduleName}: ${contexto.actionLabel}`);
  try {
    return await acao();
  } catch (error) {
    const record = useErrorStore.getState().captureError({
      error,
      moduleName: contexto.moduleName,
      source: 'acao',
      contextData: {
        acao: contexto.actionLabel,
        ...(contexto.contextData ?? {}),
      },
    });
    contexto.onFriendlyError?.(
      `Não foi possível concluir "${contexto.actionLabel}". Clique no botão vermelho de erro para copiar o relatório.`,
      record
    );
    return null;
  }
}

export function createSyntheticErrorId(): string {
  return generateId();
}
