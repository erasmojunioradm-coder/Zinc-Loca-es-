import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { normalizeToLocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import {
  hasModuleAction,
  hasSensitivePermission,
  logPermissionDenial,
} from '../acesso/permissions';

export const ACCOUNTANT_STORAGE_KEY = STORAGE_KEYS.contador;

export class ClosedMonthError extends Error {
  readonly monthPrefix: string;

  constructor(monthPrefix: string, message: string) {
    super(message);
    this.name = 'ClosedMonthError';
    this.monthPrefix = monthPrefix;
  }
}

export function extractMonthPrefix(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const ymMatch = trimmed.match(/^(\d{4})-(0[1-9]|1[0-2])(?:$|[-T])/);
  if (ymMatch) {
    return `${ymMatch[1]}-${ymMatch[2]}`;
  }
  const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (brMatch) {
    const monthNum = Number(brMatch[2]);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${brMatch[3]}-${String(monthNum).padStart(2, '0')}`;
    }
  }
  const norm = normalizeToLocalDate(trimmed);
  if (/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(norm)) {
    return norm.slice(0, 7);
  }
  return null;
}

export function formatMonthPrefixBR(monthPrefix: string): string {
  const [year, month] = monthPrefix.split('-');
  if (!year || !month) return monthPrefix;
  return `${month}/${year}`;
}

export function canManageClosedMonths(): boolean {
  return hasSensitivePermission('verFinanceiro') && hasModuleAction('financeiro', 'editar');
}

export function checkDateInOpenMonth(
  dateLike: string | undefined | null,
  actionDescription: string
): { ok: true } | { ok: false; monthPrefix: string; error: string } {
  const monthPrefix = extractMonthPrefix(dateLike);
  if (!monthPrefix) return { ok: true };
  if (!useAccountantStore.getState().isMonthClosed(monthPrefix)) {
    return { ok: true };
  }
  return {
    ok: false,
    monthPrefix,
    error: `Competência ${formatMonthPrefixBR(monthPrefix)} está fechada na contabilidade. Não é possível ${actionDescription}. Solicite a reabertura em Financeiro → Pacote do Contador (com permissão e justificativa) para alterar lançamentos.`,
  };
}

export function assertDateInOpenMonth(
  dateLike: string | undefined | null,
  actionDescription: string
): void {
  const res = checkDateInOpenMonth(dateLike, actionDescription);
  if (!res.ok) {
    throw new ClosedMonthError(res.monthPrefix, res.error);
  }
}

export interface AccountChartEntry {
  id: string;
  zincCategory: string;
  kind: 'receita' | 'despesa';
  accountCode: string;
  accountName: string;
}

export interface ClosedMonthRecord {
  monthPrefix: string; // YYYY-MM
  closedAtIso: string;
  closedBy: string;
  note: string;
  receitaBrutaCents: Cents;
  despesasTotaisCents: Cents;
  resultadoLiquidoCents: Cents;
}

export interface ReopenLogRecord {
  id: string;
  monthPrefix: string;
  reopenedAtIso: string;
  reopenedBy: string;
  justification: string;
}

export interface AccountantPackageLog {
  id: string;
  generatedAtIso: string;
  generatedBy: string;
  monthPrefix: string;
  fileCount: number;
  receitaBrutaCents: Cents;
  despesasTotaisCents: Cents;
  resultadoLiquidoCents: Cents;
  monthClosed: boolean;
}

interface PersistedAccountantState {
  chartOfAccounts: AccountChartEntry[];
  closedMonths: Record<string, ClosedMonthRecord>;
  reopenHistory: ReopenLogRecord[];
  packageHistory: AccountantPackageLog[];
}

export const DEFAULT_CHART_OF_ACCOUNTS: AccountChartEntry[] = [
  { id: 'coa-rec-loc', zincCategory: 'Locação', kind: 'receita', accountCode: '3.1.01', accountName: 'Receita de Locação de Móveis e Decoração' },
  { id: 'coa-rec-pdv', zincCategory: 'PDV', kind: 'receita', accountCode: '3.1.02', accountName: 'Receita de Vendas Avulsas (PDV)' },
  { id: 'coa-rec-out', zincCategory: 'Outros', kind: 'receita', accountCode: '3.1.09', accountName: 'Outras Receitas Operacionais' },
  { id: 'coa-des-for', zincCategory: 'Fornecedores', kind: 'despesa', accountCode: '4.1.01', accountName: 'Fornecedores e Terceirizados de Eventos' },
  { id: 'coa-des-rep', zincCategory: 'Reposição', kind: 'despesa', accountCode: '4.1.02', accountName: 'Compras e Reposição de Acervo' },
  { id: 'coa-des-man', zincCategory: 'Manutenção', kind: 'despesa', accountCode: '4.1.03', accountName: 'Manutenção, Lavanderia e Reparos' },
  { id: 'coa-des-com', zincCategory: 'Combustível', kind: 'despesa', accountCode: '4.1.04', accountName: 'Logística, Frete e Combustível' },
  { id: 'coa-des-alu', zincCategory: 'Aluguel', kind: 'despesa', accountCode: '4.2.01', accountName: 'Aluguel de Galpão e Ocupação' },
  { id: 'coa-des-sal', zincCategory: 'Salários', kind: 'despesa', accountCode: '4.2.02', accountName: 'Folha de Pagamento, Diárias e Comissões' },
  { id: 'coa-des-imp', zincCategory: 'Impostos', kind: 'despesa', accountCode: '4.3.01', accountName: 'Tributos e Guias Fiscais' },
  { id: 'coa-des-out', zincCategory: 'Outros', kind: 'despesa', accountCode: '4.9.01', accountName: 'Outras Despesas Administrativas' },
];

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedAccountantState {
  const res = safeReadJson(ACCOUNTANT_STORAGE_KEY, (val): val is Partial<PersistedAccountantState> =>
    isPlainObject(val)
  );
  if (res.status === 'corrupted') {
    return { chartOfAccounts: [], closedMonths: {}, reopenHistory: [], packageHistory: [] };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      chartOfAccounts:
        Array.isArray(parsed.chartOfAccounts) && parsed.chartOfAccounts.length > 0
          ? parsed.chartOfAccounts
          : DEFAULT_CHART_OF_ACCOUNTS,
      closedMonths: parsed.closedMonths ?? {},
      reopenHistory: Array.isArray(parsed.reopenHistory) ? parsed.reopenHistory : [],
      packageHistory: Array.isArray(parsed.packageHistory) ? parsed.packageHistory : [],
    };
  }
  return {
    chartOfAccounts: DEFAULT_CHART_OF_ACCOUNTS,
    closedMonths: {},
    reopenHistory: [],
    packageHistory: [],
  };
}

function saveState(state: PersistedAccountantState): void {
  safeWriteJson(ACCOUNTANT_STORAGE_KEY, {
    chartOfAccounts: state.chartOfAccounts,
    closedMonths: state.closedMonths,
    reopenHistory: state.reopenHistory,
    packageHistory: state.packageHistory,
  });
}

export interface AccountantStoreState extends PersistedAccountantState {
  isMonthClosed: (monthPrefix: string) => boolean;
  updateChartEntry: (id: string, patch: { accountCode?: string; accountName?: string }) => void;
  importChartFromCsv: (csvText: string) => { updated: number };
  closeMonth: (input: {
    monthPrefix: string;
    actorName: string;
    note?: string;
    receitaBrutaCents: Cents;
    despesasTotaisCents: Cents;
    resultadoLiquidoCents: Cents;
  }) => { ok: boolean; error?: string };
  reopenMonth: (input: {
    monthPrefix: string;
    actorName: string;
    justification: string;
  }) => { ok: boolean; error?: string };
  recordGeneratedPackage: (entry: Omit<AccountantPackageLog, 'id'>) => void;
  resetDemoAccountant: () => void;
}

const initial = loadState();

export const useAccountantStore = create<AccountantStoreState>((set, get) => ({
  ...initial,

  isMonthClosed: (monthPrefix) => Boolean(get().closedMonths[monthPrefix]),

  updateChartEntry: (id, patch) => {
    set((state) => {
      const next = {
        ...state,
        chartOfAccounts: state.chartOfAccounts.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                accountCode: patch.accountCode !== undefined ? patch.accountCode : entry.accountCode,
                accountName: patch.accountName !== undefined ? patch.accountName : entry.accountName,
              }
            : entry
        ),
      };
      saveState(next);
      return next;
    });
  },

  importChartFromCsv: (csvText) => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let updated = 0;
    const current = [...get().chartOfAccounts];

    for (const line of lines) {
      const cols = line.includes(';') ? line.split(';') : line.split(',');
      if (cols.length < 3) continue;
      const category = cols[0].trim().replace(/['"]/g, '');
      const code = cols[1].trim().replace(/['"]/g, '');
      const name = cols[2].trim().replace(/['"]/g, '');
      if (!category || /categoria|zinc/i.test(category)) continue;

      const idx = current.findIndex(
        (e) => e.zincCategory.toLowerCase() === category.toLowerCase()
      );
      if (idx >= 0) {
        current[idx] = {
          ...current[idx],
          accountCode: code || current[idx].accountCode,
          accountName: name || current[idx].accountName,
        };
        updated += 1;
      }
    }

    if (updated > 0) {
      set((state) => {
        const next = { ...state, chartOfAccounts: current };
        saveState(next);
        return next;
      });
    }
    return { updated };
  },

  closeMonth: (input) => {
    if (!canManageClosedMonths()) {
      logPermissionDenial(
        'Fechar mês contábil',
        `Tentativa de fechamento da competência ${input.monthPrefix} por ${input.actorName}`
      );
      return {
        ok: false,
        error:
          'Permissão negada: seu perfil não possui autorização para fechar competências contábeis.',
      };
    }

    const closedAtIso = new Date().toISOString();
    const record: ClosedMonthRecord = {
      monthPrefix: input.monthPrefix,
      closedAtIso,
      closedBy: input.actorName,
      note: (input.note || 'Fechamento mensal para contabilidade').trim(),
      receitaBrutaCents: input.receitaBrutaCents,
      despesasTotaisCents: input.despesasTotaisCents,
      resultadoLiquidoCents: input.resultadoLiquidoCents,
    };

    set((state) => {
      const next = {
        ...state,
        closedMonths: {
          ...state.closedMonths,
          [input.monthPrefix]: record,
        },
      };
      saveState(next);
      return next;
    });

    try {
      useAccessStore
        .getState()
        .logAudit(
          'Financeiro',
          'Fechamento de mês contábil',
          `Competência ${input.monthPrefix} fechada por ${input.actorName}.`
        );
    } catch {
      // Ignora fora do contexto completo
    }

    return { ok: true };
  },

  reopenMonth: (input) => {
    if (!canManageClosedMonths()) {
      logPermissionDenial(
        'Reabrir mês contábil',
        `Tentativa de reabertura da competência ${input.monthPrefix} por ${input.actorName}`
      );
      return {
        ok: false,
        error:
          'Permissão negada: seu perfil não possui autorização para reabrir competências fechadas.',
      };
    }

    const justification = input.justification.trim();
    if (justification.length < 5) {
      return {
        ok: false,
        error: 'Informe uma justificativa com pelo menos 5 caracteres para reabrir o mês.',
      };
    }

    set((state) => {
      const nextClosed = { ...state.closedMonths };
      delete nextClosed[input.monthPrefix];
      const logEntry: ReopenLogRecord = {
        id: `reop-${generateId().slice(0, 6)}`,
        monthPrefix: input.monthPrefix,
        reopenedAtIso: new Date().toISOString(),
        reopenedBy: input.actorName,
        justification,
      };
      const next = {
        ...state,
        closedMonths: nextClosed,
        reopenHistory: [logEntry, ...state.reopenHistory].slice(0, 100),
      };
      saveState(next);
      return next;
    });

    try {
      useAccessStore
        .getState()
        .logAudit(
          'Financeiro',
          'Reabertura de mês contábil',
          `Competência ${input.monthPrefix} reaberta por ${input.actorName}. Motivo: ${justification}`
        );
    } catch {
      // Ignora fora do contexto completo
    }

    return { ok: true };
  },

  recordGeneratedPackage: (entry) => {
    const full: AccountantPackageLog = {
      ...entry,
      id: `pkg-${generateId().slice(0, 6)}`,
    };
    set((state) => {
      const next = {
        ...state,
        packageHistory: [full, ...state.packageHistory].slice(0, 50),
      };
      saveState(next);
      return next;
    });
  },

  resetDemoAccountant: () => {
    const fresh: PersistedAccountantState = {
      chartOfAccounts: DEFAULT_CHART_OF_ACCOUNTS,
      closedMonths: {},
      reopenHistory: [],
      packageHistory: [],
    };
    saveState(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(ACCOUNTANT_STORAGE_KEY, () => {
  useAccountantStore.setState(loadState());
});
