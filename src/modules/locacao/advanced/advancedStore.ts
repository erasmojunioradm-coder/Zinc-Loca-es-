import { create } from 'zustand';
import { generateId } from '../../../shared/utils/codes';
import type { RentalRules } from '../../acesso/types';
import { useContractsStore } from '../../contratos/contractsStore';
import { useRentalsStore } from '../rentalsStore';
import { computeExtensionFeeCents } from './advancedCalculations';
import {
  DEFAULT_ADDENDUMS,
  DEFAULT_DAMAGE_RULES,
  DEFAULT_OPTION_HOLDS,
  DEFAULT_VENUES,
  DEFAULT_WAITLIST,
} from './defaults';
import type {
  AddendumKind,
  DamageRuleItem,
  EventVenue,
  OptionHold,
  RentalAddendum,
  WaitlistEntry,
} from './types';

const STORAGE_KEY = 'zinc_locacao_avancada_v1';

interface PersistedAdvancedState {
  addendums: RentalAddendum[];
  optionHolds: OptionHold[];
  waitlist: WaitlistEntry[];
  venues: EventVenue[];
  damageRules: DamageRuleItem[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedAdvancedState {
  if (canUseStorage()) {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedAdvancedState>;
        if (Array.isArray(parsed.addendums) && Array.isArray(parsed.venues)) {
          return {
            addendums: parsed.addendums,
            optionHolds: parsed.optionHolds ?? DEFAULT_OPTION_HOLDS,
            waitlist: parsed.waitlist ?? DEFAULT_WAITLIST,
            venues: parsed.venues,
            damageRules: parsed.damageRules ?? DEFAULT_DAMAGE_RULES,
          };
        }
      }
    } catch {
      // Fallback
    }
  }
  return {
    addendums: DEFAULT_ADDENDUMS,
    optionHolds: DEFAULT_OPTION_HOLDS,
    waitlist: DEFAULT_WAITLIST,
    venues: DEFAULT_VENUES,
    damageRules: DEFAULT_DAMAGE_RULES,
  };
}

function saveState(state: PersistedAdvancedState): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Memória
  }
}

function nowLabel(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface AdvancedRentalsStoreState extends PersistedAdvancedState {
  createAddendum: (
    input: {
      rentalId: string;
      tipo: AddendumKind;
      descricao: string;
      manualDiffCents?: number;
      novaDataDevolucao?: string;
      novoLocalEvento?: string;
      itemProductId?: string;
      itemNome?: string;
      itemQtd?: number;
      itemUnitCents?: number;
    },
    rules: RentalRules,
    actorName: string
  ) => RentalAddendum | null;

  createOptionHold: (entry: Omit<OptionHold, 'id' | 'status'>) => void;
  releaseOptionHold: (holdId: string) => void;

  addWaitlistEntry: (entry: Omit<WaitlistEntry, 'id' | 'status' | 'criadoEm'>) => void;
  markWaitlistNotified: (id: string) => void;

  addVenue: (venue: Omit<EventVenue, 'id' | 'eventosRealizados'>) => void;
  saveDamageRule: (rule: DamageRuleItem) => void;
  resetDemoAdvanced: () => void;
}

const initial = loadState();

export const useAdvancedRentalsStore = create<AdvancedRentalsStoreState>((set, get) => ({
  ...initial,

  createAddendum: (input, rules, actorName) => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === input.rentalId);
    if (!rental) return null;

    let diferencaCents = input.manualDiffCents ?? 0;
    if (input.tipo === 'prorrogar_devolucao' && input.novaDataDevolucao) {
      const ext = computeExtensionFeeCents(
        rental.totalCents,
        rental.dataDevolucaoPrevista,
        input.novaDataDevolucao,
        rules
      );
      diferencaCents = ext.feeCents;
    } else if (input.tipo === 'acrescentar_item' && input.itemUnitCents && input.itemQtd) {
      diferencaCents = input.itemUnitCents * input.itemQtd;
    }

    const existingForRental = get().addendums.filter((a) => a.rentalId === rental.id).length;
    const versaoContrato = existingForRental + 2;
    const numero = `ADT-2026-${String(get().addendums.length + 1).padStart(4, '0')}`;

    const created: RentalAddendum = {
      id: `adt-${generateId().slice(0, 8)}`,
      numero,
      rentalId: rental.id,
      rentalNumero: rental.numero,
      clienteNome: rental.clienteNome,
      versaoContrato,
      tipo: input.tipo,
      descricao: input.descricao.trim() || `Termo aditivo ${numero}`,
      diferencaCents,
      novaDataDevolucao: input.novaDataDevolucao,
      novoLocalEvento: input.novoLocalEvento,
      itemProductId: input.itemProductId,
      itemNome: input.itemNome,
      itemQtd: input.itemQtd,
      assinado: true,
      criadoEm: nowLabel(),
      criadoPor: actorName,
    };

    // Atualiza financeiro/data na locação de origem
    useRentalsStore.setState((state) => {
      const rentals = state.rentals.map((r) => {
        if (r.id !== rental.id) return r;
        const nextTotal = Math.max(0, r.totalCents + diferencaCents);
        const nextSaldo = Math.max(0, nextTotal - r.valorPagoCents);
        return {
          ...r,
          totalCents: nextTotal,
          saldoCents: nextSaldo,
          dataDevolucaoPrevista: input.novaDataDevolucao ?? r.dataDevolucaoPrevista,
          localEvento: input.novoLocalEvento ?? r.localEvento,
          historico: [
            {
              id: `rh-${generateId().slice(0, 6)}`,
              dataHora: nowLabel(),
              usuario: actorName,
              acao: `Aditivo ${numero} (v${versaoContrato})`,
              detalhe: created.descricao,
            },
            ...r.historico,
          ],
          atualizadoEm: new Date().toISOString(),
        };
      });
      return { rentals };
    });

    // Se existir contrato vinculado, sobe versão e marca como "aditado"
    useContractsStore.setState((state) => ({
      contracts: state.contracts.map((c) =>
        c.rentalId === rental.id && c.status !== 'cancelado'
          ? {
              ...c,
              versao: versaoContrato,
              status: 'aditado' as const,
              totalCents: Math.max(0, c.totalCents + diferencaCents),
              dataDevolucaoPrevista: input.novaDataDevolucao ?? c.dataDevolucaoPrevista,
              historico: [
                {
                  id: `ch-${generateId().slice(0, 6)}`,
                  dataHora: nowLabel(),
                  usuario: actorName,
                  acao: `Termo aditivo ${numero}`,
                  detalhe: `${created.descricao} (nova versão v${versaoContrato})`,
                },
                ...c.historico,
              ],
            }
          : c
      ),
    }));

    set((state) => {
      const next: PersistedAdvancedState = {
        ...state,
        addendums: [created, ...state.addendums],
      };
      saveState(next);
      return next;
    });

    return created;
  },

  createOptionHold: (entry) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        ...state,
        optionHolds: [{ ...entry, id: `opt-${generateId().slice(0, 6)}`, status: 'ativa' }, ...state.optionHolds],
      };
      saveState(next);
      return next;
    });
  },

  releaseOptionHold: (holdId) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        ...state,
        optionHolds: state.optionHolds.map((h) =>
          h.id === holdId ? { ...h, status: 'liberada' as const } : h
        ),
      };
      saveState(next);
      return next;
    });
  },

  addWaitlistEntry: (entry) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        ...state,
        waitlist: [
          {
            ...entry,
            id: `wl-${generateId().slice(0, 6)}`,
            status: 'aguardando',
            criadoEm: '2026-12-19',
          },
          ...state.waitlist,
        ],
      };
      saveState(next);
      return next;
    });
  },

  markWaitlistNotified: (id) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        ...state,
        waitlist: state.waitlist.map((w) =>
          w.id === id ? { ...w, status: 'avisado' as const } : w
        ),
      };
      saveState(next);
      return next;
    });
  },

  addVenue: (venue) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        ...state,
        venues: [{ ...venue, id: `ven-${generateId().slice(0, 6)}`, eventosRealizados: 0 }, ...state.venues],
      };
      saveState(next);
      return next;
    });
  },

  saveDamageRule: (rule) => {
    set((state) => {
      const exists = state.damageRules.some((d) => d.id === rule.id);
      const damageRules = exists
        ? state.damageRules.map((d) => (d.id === rule.id ? rule : d))
        : [rule, ...state.damageRules];
      const next: PersistedAdvancedState = { ...state, damageRules };
      saveState(next);
      return next;
    });
  },

  resetDemoAdvanced: () => {
    const fresh: PersistedAdvancedState = {
      addendums: DEFAULT_ADDENDUMS,
      optionHolds: DEFAULT_OPTION_HOLDS,
      waitlist: DEFAULT_WAITLIST,
      venues: DEFAULT_VENUES,
      damageRules: DEFAULT_DAMAGE_RULES,
    };
    saveState(fresh);
    set(fresh);
  },
}));
