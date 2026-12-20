import { create } from 'zustand';
import { generateId } from '../../shared/utils/codes';
import type { Cents } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';

export const ACCOUNTANT_STORAGE_KEY = 'zinc_contador_v1';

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
  if (canUseStorage()) {
    try {
      const raw = globalThis.localStorage.getItem(ACCOUNTANT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedAccountantState>;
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
    } catch {
      // Fallback
    }
  }
  return {
    chartOfAccounts: DEFAULT_CHART_OF_ACCOUNTS,
    closedMonths: {},
    reopenHistory: [],
    packageHistory: [],
  };
}

function saveState(state: PersistedAccountantState): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(
      ACCOUNTANT_STORAGE_KEY,
      JSON.stringify({
        chartOfAccounts: state.chartOfAccounts,
        closedMonths: state.closedMonths,
        reopenHistory: state.reopenHistory,
        packageHistory: state.packageHistory,
      })
    );
  } catch {
    // Memória
  }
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
  }) => void;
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
  },

  reopenMonth: (input) => {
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
