import { create } from 'zustand';
import { STORAGE_KEYS } from '../../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../../shared/storage/safeLocalStorage';
import { generateId } from '../../../shared/utils/codes';
import { todayLocal } from '../../../shared/utils/dates';
import { nextYearlySequentialCode } from '../../../shared/utils/sequence';
import { hasSensitivePermission, logPermissionDenial } from '../../acesso/permissions';
import type { RentalRules } from '../../acesso/types';
import { useCatalogStore } from '../../catalogo/catalogStore';
import { useContractsStore } from '../../contratos/contractsStore';
import { useStockStore } from '../../estoque/stockStore';
import { checkDateInOpenMonth } from '../../financeiro/accountantStore';
import { useKitsGalleryStore } from '../../kits_galeria/kitsGalleryStore';
import {
  checkItemAvailabilityForRental,
  expandRentalDemandByProduct,
  registerOptionHoldsGetter,
} from '../rentalAvailabilityEngine';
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

const STORAGE_KEY = STORAGE_KEYS.locacaoAvancada;

interface PersistedAdvancedState {
  addendums: RentalAddendum[];
  optionHolds: OptionHold[];
  waitlist: WaitlistEntry[];
  venues: EventVenue[];
  damageRules: DamageRuleItem[];
}

export interface ExtensionAvailabilityConflict {
  productId: string;
  produtoNome: string;
  requestedQty: number;
  availableQty: number;
  contratosConflitantes: string[];
}

export interface InconsistentAddendumIssue {
  addendumId: string;
  addendumNumero: string;
  rentalId: string;
  rentalNumero: string;
  motivo: string;
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedAdvancedState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedAdvancedState> =>
      isPlainObject(val) && Array.isArray(val.addendums) && Array.isArray(val.venues)
  );
  if (res.status === 'corrupted') {
    return {
      addendums: [],
      optionHolds: [],
      waitlist: [],
      venues: [],
      damageRules: [],
    };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      addendums: parsed.addendums ?? [],
      optionHolds: parsed.optionHolds ?? DEFAULT_OPTION_HOLDS,
      waitlist: parsed.waitlist ?? DEFAULT_WAITLIST,
      venues: parsed.venues ?? [],
      damageRules: parsed.damageRules ?? DEFAULT_DAMAGE_RULES,
    };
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
  safeWriteJson(STORAGE_KEY, {
    addendums: state.addendums,
    optionHolds: state.optionHolds,
    waitlist: state.waitlist,
    venues: state.venues,
    damageRules: state.damageRules,
  });
}

function nowLabel(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface AdvancedRentalsStoreState extends PersistedAdvancedState {
  lastAddendumError: string | null;

  checkExtensionAvailability: (
    rentalId: string,
    novaDataDevolucao: string,
    rules: RentalRules
  ) => { ok: boolean; conflicts: ExtensionAvailabilityConflict[] };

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

  signAddendum: (addendumId: string, actorName: string) => boolean;
  findInconsistentAddendums: () => InconsistentAddendumIssue[];

  createOptionHold: (entry: Omit<OptionHold, 'id' | 'status'>) => OptionHold;
  releaseOptionHold: (holdId: string) => void;
  updateOptionHoldsByQuote: (
    quoteId: string,
    status: 'liberada' | 'convertida',
    fallbackHoldId?: string
  ) => void;

  addWaitlistEntry: (entry: Omit<WaitlistEntry, 'id' | 'status' | 'criadoEm'>) => void;
  markWaitlistNotified: (id: string) => void;

  addVenue: (venue: Omit<EventVenue, 'id' | 'eventosRealizados'>) => void;
  saveDamageRule: (rule: DamageRuleItem) => void;
  resetDemoAdvanced: () => void;
}

const initial = loadState();

export const useAdvancedRentalsStore = create<AdvancedRentalsStoreState>((set, get) => ({
  ...initial,
  lastAddendumError: null,

  checkExtensionAvailability: (rentalId, novaDataDevolucao, rules) => {
    const rentals = useRentalsStore.getState().rentals;
    const rental = rentals.find((r) => r.id === rentalId);
    if (!rental || !novaDataDevolucao) {
      return { ok: true, conflicts: [] };
    }
    const catalog = useCatalogStore.getState().items;
    const kits = useKitsGalleryStore.getState().kits;
    const { maintenanceOrders, thirdPartyItems } = useStockStore.getState();
    const demandByProduct = expandRentalDemandByProduct(rental.itens, kits);
    const conflicts: ExtensionAvailabilityConflict[] = [];

    for (const [productId, requestedQty] of demandByProduct.entries()) {
      const product = catalog.find((p) => p.id === productId);
      if (!product) continue;
      const report = checkItemAvailabilityForRental(
        product,
        requestedQty,
        rental.dataRetirada,
        novaDataDevolucao,
        catalog,
        rentals,
        maintenanceOrders,
        thirdPartyItems,
        {
          folgaPreparoHoras: rules.folgaPreparoHoras,
          ignoreRentalId: rental.id,
          kits,
          optionHolds: get().optionHolds,
        }
      );
      if (report.availableQty < requestedQty) {
        conflicts.push({
          productId: product.id,
          produtoNome: product.nome,
          requestedQty,
          availableQty: Math.max(0, report.availableQty),
          contratosConflitantes: report.conflicts.map((c) => c.contratoNumero),
        });
      }
    }

    return { ok: conflicts.length === 0, conflicts };
  },

  createAddendum: (input, rules, actorName) => {
    if (!hasSensitivePermission('aprovarAditivo')) {
      logPermissionDenial(
        'Aprovação de termo aditivo',
        `Tentativa de emitir aditivo na locação ${input.rentalId} por ${actorName}`
      );
      set({
        lastAddendumError:
          'Permissão negada: seu perfil não possui autorização para emitir ou aprovar termos aditivos.',
      });
      return null;
    }

    const rental = useRentalsStore.getState().rentals.find((r) => r.id === input.rentalId);
    if (!rental) {
      set({ lastAddendumError: 'Locação não encontrada para emitir o aditivo.' });
      return null;
    }
    if (rental.status === 'cancelada') {
      set({ lastAddendumError: 'Não é possível emitir aditivo em uma locação cancelada.' });
      return null;
    }

    // Ao estender datas, exige data posterior e confere disponibilidade antes de alterar locação/contrato
    if (input.tipo === 'prorrogar_devolucao' && input.novaDataDevolucao) {
      if (input.novaDataDevolucao <= rental.dataDevolucaoPrevista) {
        const atualBr = rental.dataDevolucaoPrevista.split('-').reverse().join('/');
        set({
          lastAddendumError: `A nova data de devolução precisa ser posterior à data atual (${atualBr}).`,
        });
        return null;
      }
      const avail = get().checkExtensionAvailability(
        rental.id,
        input.novaDataDevolucao,
        rules
      );
      if (!avail.ok) {
        const summary = avail.conflicts
          .map(
            (c) =>
              `${c.produtoNome} (precisa ${c.requestedQty}, disponível ${c.availableQty})`
          )
          .join('; ');
        set({
          lastAddendumError: `Sem disponibilidade para prorrogar até ${input.novaDataDevolucao.split('-').reverse().join('/')}: ${summary}.`,
        });
        return null;
      }
    }

    // Ao acrescentar item, confere disponibilidade e prepara linha para rental.itens
    let addedItemPayload:
      | {
          productId: string;
          codigo: string;
          nome: string;
          quantidade: number;
          valorUnitarioCents: number;
          valorReposicaoCents: number;
        }
      | undefined;
    if (input.tipo === 'acrescentar_item' && input.itemProductId && input.itemQtd && input.itemQtd > 0) {
      const catalog = useCatalogStore.getState().items;
      const product = catalog.find((p) => p.id === input.itemProductId);
      if (product) {
        const kits = useKitsGalleryStore.getState().kits;
        const existingInRental =
          expandRentalDemandByProduct(rental.itens, kits).get(product.id) ?? 0;
        const totalNeeded = existingInRental + input.itemQtd;
        const { maintenanceOrders, thirdPartyItems } = useStockStore.getState();
        const avail = checkItemAvailabilityForRental(
          product,
          totalNeeded,
          rental.dataRetirada,
          rental.dataDevolucaoPrevista,
          catalog,
          useRentalsStore.getState().rentals,
          maintenanceOrders,
          thirdPartyItems,
          {
            folgaPreparoHoras: rules.folgaPreparoHoras,
            ignoreRentalId: rental.id,
            kits,
            optionHolds: get().optionHolds,
          }
        );
        if (avail.availableQty < totalNeeded) {
          const dispExtra = Math.max(0, avail.availableQty - existingInRental);
          set({
            lastAddendumError: `Sem estoque suficiente de ${product.nome} no período da locação (precisa +${input.itemQtd}, disponível extra: ${dispExtra}).`,
          });
          return null;
        }
        addedItemPayload = {
          productId: product.id,
          codigo: product.codigo,
          nome: product.nome,
          quantidade: input.itemQtd,
          valorUnitarioCents: input.itemUnitCents ?? product.valorLocacaoCents,
          valorReposicaoCents: product.valorReposicaoCents,
        };
      }
    }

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

    if (diferencaCents !== 0) {
      const addendumDateCheck = checkDateInOpenMonth(
        input.novaDataDevolucao ?? todayLocal(),
        'emitir aditivo com impacto financeiro'
      );
      if (!addendumDateCheck.ok) {
        set({ lastAddendumError: addendumDateCheck.error });
        return null;
      }
      const rentalSaldoCheck = checkDateInOpenMonth(
        rental.vencimentoSaldo,
        'alterar locação de competência fechada via aditivo'
      );
      if (!rentalSaldoCheck.ok) {
        set({ lastAddendumError: rentalSaldoCheck.error });
        return null;
      }
    }

    const existingForRental = get().addendums.filter((a) => a.rentalId === rental.id).length;
    const versaoContrato = existingForRental + 2;
    const numero = nextYearlySequentialCode(
      'ADT',
      get().addendums.map((a) => a.numero),
      { minSequence: 1, minSequenceYear: 2026 }
    );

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
      assinado: false,
      criadoEm: nowLabel(),
      criadoPor: actorName,
    };

    // Atualiza e GRAVA financeiro/data/itens na locação de origem (locadecora_locacoes_v1)
    useRentalsStore.getState().applyAddendumUpdate({
      rentalId: rental.id,
      diferencaCents,
      novaDataDevolucao: input.novaDataDevolucao,
      novoLocalEvento: input.novoLocalEvento,
      addedItem: addedItemPayload,
      acao: `Aditivo ${numero} (v${versaoContrato})`,
      detalhe: created.descricao,
      actorName,
    });

    // Atualiza e GRAVA contrato vinculado, se houver (locadecora_contratos_v1)
    useContractsStore.getState().applyAddendumToContract({
      rentalId: rental.id,
      versaoContrato,
      diferencaCents,
      novaDataDevolucao: input.novaDataDevolucao,
      numeroAditivo: numero,
      descricao: created.descricao,
      actorName,
    });

    set((state) => {
      const next: PersistedAdvancedState = {
        addendums: [created, ...state.addendums],
        optionHolds: state.optionHolds,
        waitlist: state.waitlist,
        venues: state.venues,
        damageRules: state.damageRules,
      };
      saveState(next);
      return { ...next, lastAddendumError: null };
    });

    return created;
  },

  signAddendum: (addendumId, actorName) => {
    if (!hasSensitivePermission('aprovarAditivo')) {
      logPermissionDenial(
        'Assinatura de termo aditivo',
        `Tentativa de assinar aditivo ${addendumId} por ${actorName}`
      );
      return false;
    }
    const target = get().addendums.find((a) => a.id === addendumId);
    if (!target || target.assinado) return false;
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === target.rentalId);
    if (rental?.status === 'cancelada') return false;
    const signedAt = nowLabel();
    set((state) => {
      const next: PersistedAdvancedState = {
        addendums: state.addendums.map((a) =>
          a.id === addendumId
            ? { ...a, assinado: true, assinadoEm: signedAt, assinadoPor: actorName }
            : a
        ),
        optionHolds: state.optionHolds,
        waitlist: state.waitlist,
        venues: state.venues,
        damageRules: state.damageRules,
      };
      saveState(next);
      return next;
    });
    return true;
  },

  findInconsistentAddendums: () => {
    const rentals = useRentalsStore.getState().rentals;
    const contracts = useContractsStore.getState().contracts;
    const issues: InconsistentAddendumIssue[] = [];

    for (const adt of get().addendums) {
      const rental = rentals.find((r) => r.id === adt.rentalId);
      if (!rental) continue;

      const reasons: string[] = [];
      if (
        adt.novaDataDevolucao &&
        rental.dataDevolucaoPrevista < adt.novaDataDevolucao
      ) {
        reasons.push(
          `Data da locação (${rental.dataDevolucaoPrevista.split('-').reverse().join('/')}) anterior à do aditivo (${adt.novaDataDevolucao.split('-').reverse().join('/')})`
        );
      }

      const activeContract = contracts.find(
        (c) => c.rentalId === adt.rentalId && c.status !== 'cancelado'
      );
      if (activeContract && activeContract.versao < adt.versaoContrato) {
        reasons.push(
          `Contrato em v${activeContract.versao}, mas aditivo indica v${adt.versaoContrato}`
        );
      }

      const hasHistoryEntry = rental.historico.some((h) => h.acao.includes(adt.numero));
      if (!hasHistoryEntry && adt.id !== 'adt-1') {
        reasons.push(`Histórico da locação não registra ${adt.numero}`);
      }

      if (reasons.length > 0) {
        issues.push({
          addendumId: adt.id,
          addendumNumero: adt.numero,
          rentalId: rental.id,
          rentalNumero: rental.numero,
          motivo: reasons.join(' · '),
        });
      }
    }

    return issues;
  },

  createOptionHold: (entry) => {
    const created: OptionHold = {
      ...entry,
      id: `opt-${generateId().slice(0, 6)}`,
      status: 'ativa',
    };
    set((state) => {
      const next: PersistedAdvancedState = {
        addendums: state.addendums,
        optionHolds: [created, ...state.optionHolds],
        waitlist: state.waitlist,
        venues: state.venues,
        damageRules: state.damageRules,
      };
      saveState(next);
      return next;
    });
    return created;
  },

  releaseOptionHold: (holdId) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        addendums: state.addendums,
        optionHolds: state.optionHolds.map((h) =>
          h.id === holdId ? { ...h, status: 'liberada' as const } : h
        ),
        waitlist: state.waitlist,
        venues: state.venues,
        damageRules: state.damageRules,
      };
      saveState(next);
      return next;
    });
  },

  updateOptionHoldsByQuote: (quoteId, status, fallbackHoldId) => {
    set((state) => {
      let changed = false;
      const optionHolds = state.optionHolds.map((h) => {
        const matches =
          h.status === 'ativa' &&
          (h.quoteId === quoteId || (fallbackHoldId && h.id === fallbackHoldId));
        if (!matches) return h;
        changed = true;
        return { ...h, status };
      });
      if (!changed) return state;
      const next: PersistedAdvancedState = {
        addendums: state.addendums,
        optionHolds,
        waitlist: state.waitlist,
        venues: state.venues,
        damageRules: state.damageRules,
      };
      saveState(next);
      return next;
    });
  },

  addWaitlistEntry: (entry) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        addendums: state.addendums,
        optionHolds: state.optionHolds,
        waitlist: [
          {
            ...entry,
            id: `wl-${generateId().slice(0, 6)}`,
            status: 'aguardando',
            criadoEm: todayLocal(),
          },
          ...state.waitlist,
        ],
        venues: state.venues,
        damageRules: state.damageRules,
      };
      saveState(next);
      return next;
    });
  },

  markWaitlistNotified: (id) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        addendums: state.addendums,
        optionHolds: state.optionHolds,
        waitlist: state.waitlist.map((w) =>
          w.id === id ? { ...w, status: 'avisado' as const } : w
        ),
        venues: state.venues,
        damageRules: state.damageRules,
      };
      saveState(next);
      return next;
    });
  },

  addVenue: (venue) => {
    set((state) => {
      const next: PersistedAdvancedState = {
        addendums: state.addendums,
        optionHolds: state.optionHolds,
        waitlist: state.waitlist,
        venues: [{ ...venue, id: `ven-${generateId().slice(0, 6)}`, eventosRealizados: 0 }, ...state.venues],
        damageRules: state.damageRules,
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
      const next: PersistedAdvancedState = {
        addendums: state.addendums,
        optionHolds: state.optionHolds,
        waitlist: state.waitlist,
        venues: state.venues,
        damageRules,
      };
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
    set({ ...fresh, lastAddendumError: null });
  },
}));

registerOptionHoldsGetter(() => useAdvancedRentalsStore.getState().optionHolds);

registerStoreRehydrator(STORAGE_KEY, () => {
  useAdvancedRentalsStore.setState({ ...loadState(), lastAddendumError: null });
});
