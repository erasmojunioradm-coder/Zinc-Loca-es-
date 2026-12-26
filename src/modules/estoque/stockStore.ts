import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { nextYearlySequentialCode } from '../../shared/utils/sequence';
import { hasSensitivePermission, logPermissionDenial } from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import {
  DEFAULT_ALLOCATIONS,
  DEFAULT_CYCLIC_SCHEDULES,
  DEFAULT_LOCATIONS,
  DEFAULT_LOST_DEMAND,
  DEFAULT_MAINTENANCE_ORDERS,
  DEFAULT_ON_STREET,
  DEFAULT_REPLENISHMENT,
  DEFAULT_STOCK_MOVEMENTS,
  DEFAULT_THIRD_PARTY_STOCK,
} from './defaults';
import type {
  CyclicSchedule,
  InventorySession,
  LostDemandEntry,
  MaintenanceOrder,
  OnStreetContract,
  ReplenishmentOrder,
  StockAllocation,
  StockLocation,
  StockMovementRecord,
  ThirdPartyRentalStock,
} from './types';

const STORAGE_KEY = STORAGE_KEYS.estoque;

interface PersistedStockState {
  allocations: StockAllocation[];
  onStreet: OnStreetContract[];
  movements: StockMovementRecord[];
  maintenanceOrders: MaintenanceOrder[];
  inventorySessions: InventorySession[];
  cyclicSchedules: CyclicSchedule[];
  lostDemands: LostDemandEntry[];
  replenishments: ReplenishmentOrder[];
  locations: StockLocation[];
  thirdPartyItems: ThirdPartyRentalStock[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadState(): PersistedStockState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedStockState> =>
      isPlainObject(val) && Array.isArray(val.allocations) && Array.isArray(val.maintenanceOrders)
  );
  if (res.status === 'corrupted') {
    return {
      allocations: [],
      onStreet: [],
      movements: [],
      maintenanceOrders: [],
      inventorySessions: [],
      cyclicSchedules: [],
      lostDemands: [],
      replenishments: [],
      locations: [],
      thirdPartyItems: [],
    };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      allocations: parsed.allocations ?? [],
      onStreet: parsed.onStreet ?? DEFAULT_ON_STREET,
      movements: parsed.movements ?? DEFAULT_STOCK_MOVEMENTS,
      maintenanceOrders: parsed.maintenanceOrders ?? [],
      inventorySessions: parsed.inventorySessions ?? [],
      cyclicSchedules: parsed.cyclicSchedules ?? DEFAULT_CYCLIC_SCHEDULES,
      lostDemands: parsed.lostDemands ?? DEFAULT_LOST_DEMAND,
      replenishments: parsed.replenishments ?? DEFAULT_REPLENISHMENT,
      locations: parsed.locations ?? DEFAULT_LOCATIONS,
      thirdPartyItems: parsed.thirdPartyItems ?? DEFAULT_THIRD_PARTY_STOCK,
    };
  }
  return {
    allocations: DEFAULT_ALLOCATIONS,
    onStreet: DEFAULT_ON_STREET,
    movements: DEFAULT_STOCK_MOVEMENTS,
    maintenanceOrders: DEFAULT_MAINTENANCE_ORDERS,
    inventorySessions: [],
    cyclicSchedules: DEFAULT_CYCLIC_SCHEDULES,
    lostDemands: DEFAULT_LOST_DEMAND,
    replenishments: DEFAULT_REPLENISHMENT,
    locations: DEFAULT_LOCATIONS,
    thirdPartyItems: DEFAULT_THIRD_PARTY_STOCK,
  };
}

function saveState(state: PersistedStockState): void {
  safeWriteJson(STORAGE_KEY, state);
}

export interface ApproveInventoryOptions {
  confirmUncounted?: boolean;
}

export interface StockStoreState extends PersistedStockState {
  sendToMaintenance: (
    order: Omit<MaintenanceOrder, 'id' | 'codigo' | 'status' | 'criadoEm'>,
    actorName: string
  ) => MaintenanceOrder;
  releaseMaintenanceOrder: (orderId: string, actorName: string) => void;

  startInventorySession: (nome: string, categoriaOuLocal: string) => InventorySession;
  updateInventoryCount: (sessionId: string, productId: string, counted: number | null) => void;
  incrementCountByCode: (
    sessionId: string,
    codeOrBarcode: string
  ) => { found: boolean; productName?: string; counted?: number };
  approveInventorySession: (
    sessionId: string,
    motivo: string,
    actorName: string,
    options?: ApproveInventoryOptions
  ) => number;
  addCyclicSchedule: (schedule: Omit<CyclicSchedule, 'id'>) => void;

  logLostDemand: (productId: string, produtoNome: string, quantidadeFaltante: number, observacao: string) => void;
  registerPurchase: (repId: string, actorName: string) => void;

  saveLocation: (loc: Omit<StockLocation, 'id'>) => void;
  addThirdPartyStock: (entry: Omit<ThirdPartyRentalStock, 'id'>) => void;
  resetDemoStock: () => void;
}

const initial = loadState();

export const useStockStore = create<StockStoreState>((set, get) => ({
  ...initial,

  sendToMaintenance: (input, actorName) => {
    const codigo = nextYearlySequentialCode(
      'OS',
      get().maintenanceOrders.map((o) => o.codigo),
      { digits: 3, minSequence: 12, minSequenceYear: 2026 }
    );
    const order: MaintenanceOrder = {
      ...input,
      id: `os-${generateId().slice(0, 8)}`,
      codigo,
      status: 'pendente',
      criadoEm: todayIso(),
    };
    const mv: StockMovementRecord = {
      id: `smv-${generateId().slice(0, 8)}`,
      data: todayIso(),
      productId: input.productId,
      produtoNome: input.produtoNome,
      tipo: input.tipo === 'higienizacao' ? 'higienizacao' : 'manutencao',
      quantidade: -Math.max(1, input.quantidade),
      documentoOrigem: order.codigo,
      motivo: input.observacao || `Enviado para ${input.tipo}`,
      usuario: actorName,
    };

    set((state) => {
      const next: PersistedStockState = {
        ...state,
        maintenanceOrders: [order, ...state.maintenanceOrders],
        movements: [mv, ...state.movements],
      };
      saveState(next);
      return next;
    });
    return order;
  },

  releaseMaintenanceOrder: (orderId, actorName) => {
    const order = get().maintenanceOrders.find((o) => o.id === orderId);
    if (!order || order.status === 'concluida') return;

    const mv: StockMovementRecord = {
      id: `smv-${generateId().slice(0, 8)}`,
      data: todayIso(),
      productId: order.productId,
      produtoNome: order.produtoNome,
      tipo: 'entrada_devolucao',
      quantidade: order.quantidade,
      documentoOrigem: order.codigo,
      motivo: `Liberado após ${order.tipo} (${order.responsavel})`,
      usuario: actorName,
    };

    set((state) => {
      const maintenanceOrders = state.maintenanceOrders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'concluida' as const,
              lavagemNumero: o.tipo === 'higienizacao' ? (o.lavagemNumero ?? 0) + 1 : o.lavagemNumero,
            }
          : o
      );
      const next: PersistedStockState = {
        ...state,
        maintenanceOrders,
        movements: [mv, ...state.movements],
      };
      saveState(next);
      return next;
    });
  },

  startInventorySession: (nome, categoriaOuLocal) => {
    const products = useCatalogStore
      .getState()
      .items.filter((i) => !i.excluidoEm && i.tipo !== 'servico');

    const session: InventorySession = {
      id: `inv-${generateId().slice(0, 8)}`,
      nome: nome.trim() || `Contagem ${todayIso()}`,
      categoriaOuLocal: categoriaOuLocal || 'Geral',
      status: 'em_andamento',
      criadoEm: todayIso(),
      motivoAjuste: '',
      linhas: products.map((p) => ({
        productId: p.id,
        codigo: p.codigo,
        nome: p.nome,
        esperado: p.estoqueTotal,
        contado: null,
      })),
    };

    set((state) => {
      const next: PersistedStockState = {
        ...state,
        inventorySessions: [session, ...state.inventorySessions],
      };
      saveState(next);
      return next;
    });
    return session;
  },

  updateInventoryCount: (sessionId, productId, counted) => {
    const session = get().inventorySessions.find((s) => s.id === sessionId);
    if (!session || session.status === 'aprovada') return;

    const safeVal =
      counted === null
        ? null
        : Number.isFinite(counted)
          ? Math.max(0, Math.round(counted))
          : null;

    set((state) => {
      const inventorySessions = state.inventorySessions.map((s) =>
        s.id !== sessionId || s.status === 'aprovada'
          ? s
          : {
              ...s,
              linhas: s.linhas.map((l) =>
                l.productId === productId ? { ...l, contado: safeVal } : l
              ),
            }
      );
      const next: PersistedStockState = { ...state, inventorySessions };
      saveState(next);
      return next;
    });
  },

  incrementCountByCode: (sessionId, codeOrBarcode) => {
    const normalized = codeOrBarcode.trim().toUpperCase();
    if (!normalized) return { found: false };
    const session = get().inventorySessions.find((s) => s.id === sessionId);
    if (!session || session.status === 'aprovada') return { found: false };

    const catalogItems = useCatalogStore.getState().items;
    const line = session.linhas.find((l) => {
      if (l.codigo.trim().toUpperCase() === normalized) return true;
      const product = catalogItems.find((p) => p.id === l.productId);
      if (!product) return false;
      if (product.variacoes.some((v) => v.sku.trim().toUpperCase() === normalized)) {
        return true;
      }
      return product.unidades.some(
        (u) =>
          u.codigoBarras.trim().toUpperCase() === normalized ||
          u.numeroPatrimonio.trim().toUpperCase() === normalized ||
          u.qrPayload.trim().toUpperCase() === normalized
      );
    });
    if (!line) return { found: false };

    const nextCount = (line.contado ?? 0) + 1;
    get().updateInventoryCount(sessionId, line.productId, nextCount);
    return { found: true, productName: line.nome, counted: nextCount };
  },

  approveInventorySession: (sessionId, motivo, actorName, options) => {
    const session = get().inventorySessions.find((s) => s.id === sessionId);
    if (!session || session.status === 'aprovada') return 0;

    if (!hasSensitivePermission('ajustarEstoque')) {
      logPermissionDenial(
        'Aprovar ajuste de inventário',
        `Sessão ${session.nome} por ${actorName}`
      );
      return 0;
    }

    const confirmUncounted = options?.confirmUncounted === true;
    const hasCountedLine = session.linhas.some((l) => l.contado !== null);
    if (!hasCountedLine && !confirmUncounted) return 0;

    const newMovements: StockMovementRecord[] = [];
    let adjustedCount = 0;

    const finalizedLines = session.linhas.map((line) => {
      if (line.contado === null && !confirmUncounted) {
        return line;
      }
      const countedQty = Math.max(0, line.contado ?? 0);
      const diff = countedQty - line.esperado;
      if (diff !== 0) {
        adjustedCount += 1;
        useCatalogStore
          .getState()
          .adjustStock(line.productId, diff, `${session.nome}: ${motivo}`, 'ajuste', actorName);

        newMovements.push({
          id: `smv-${generateId().slice(0, 8)}`,
          data: todayIso(),
          productId: line.productId,
          produtoNome: line.nome,
          tipo: diff > 0 ? 'entrada_ajuste' : 'saida_perda',
          quantidade: diff,
          documentoOrigem: session.nome,
          motivo:
            line.contado === null
              ? `${motivo.trim() || 'Ajuste aprovado de inventário'} (item não contado zerado sob confirmação)`
              : motivo.trim() || 'Ajuste aprovado de inventário',
          usuario: actorName,
        });
      }
      return { ...line, contado: countedQty };
    });

    set((state) => {
      const inventorySessions = state.inventorySessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              status: 'aprovada' as const,
              aprovadaEm: todayIso(),
              motivoAjuste: motivo,
              linhas: finalizedLines,
            }
          : s
      );
      const next: PersistedStockState = {
        ...state,
        inventorySessions,
        movements: [...newMovements, ...state.movements],
      };
      saveState(next);
      return next;
    });
    return adjustedCount;
  },

  addCyclicSchedule: (schedule) => {
    set((state) => {
      const next: PersistedStockState = {
        ...state,
        cyclicSchedules: [{ ...schedule, id: `cyc-${generateId().slice(0, 6)}` }, ...state.cyclicSchedules],
      };
      saveState(next);
      return next;
    });
  },

  logLostDemand: (productId, produtoNome, quantidadeFaltante, observacao) => {
    const entry: LostDemandEntry = {
      id: `ld-${generateId().slice(0, 8)}`,
      data: todayIso(),
      productId,
      produtoNome,
      quantidadeFaltante: Math.max(1, Math.round(quantidadeFaltante)),
      observacao,
    };
    set((state) => {
      const next: PersistedStockState = {
        ...state,
        lostDemands: [entry, ...state.lostDemands],
      };
      saveState(next);
      return next;
    });
  },

  registerPurchase: (repId, actorName) => {
    const rep = get().replenishments.find((r) => r.id === repId);
    if (!rep || rep.status === 'comprado') return;

    useCatalogStore
      .getState()
      .adjustStock(
        rep.productId,
        rep.quantidadeSugerida,
        `Compra reposição (${rep.fornecedor})`,
        'entrada',
        actorName,
        { systemSource: 'compra' }
      );

    const mv: StockMovementRecord = {
      id: `smv-${generateId().slice(0, 8)}`,
      data: todayIso(),
      productId: rep.productId,
      produtoNome: rep.produtoNome,
      tipo: 'entrada_compra',
      quantidade: rep.quantidadeSugerida,
      documentoOrigem: `COMPRA-${rep.id.slice(-4).toUpperCase()}`,
      motivo: `Reposição registrada · ${rep.fornecedor}`,
      usuario: actorName,
    };

    set((state) => {
      const replenishments = state.replenishments.map((r) =>
        r.id === repId ? { ...r, status: 'comprado' as const } : r
      );
      const next: PersistedStockState = {
        ...state,
        replenishments,
        movements: [mv, ...state.movements],
      };
      saveState(next);
      return next;
    });
  },

  saveLocation: (loc) => {
    set((state) => {
      const next: PersistedStockState = {
        ...state,
        locations: [...state.locations, { ...loc, id: `loc-${generateId().slice(0, 6)}` }],
      };
      saveState(next);
      return next;
    });
  },

  addThirdPartyStock: (entry) => {
    set((state) => {
      const next: PersistedStockState = {
        ...state,
        thirdPartyItems: [{ ...entry, id: `tp-${generateId().slice(0, 6)}` }, ...state.thirdPartyItems],
      };
      saveState(next);
      return next;
    });
  },

  resetDemoStock: () => {
    const fresh: PersistedStockState = {
      allocations: DEFAULT_ALLOCATIONS,
      onStreet: DEFAULT_ON_STREET,
      movements: DEFAULT_STOCK_MOVEMENTS,
      maintenanceOrders: DEFAULT_MAINTENANCE_ORDERS,
      inventorySessions: [],
      cyclicSchedules: DEFAULT_CYCLIC_SCHEDULES,
      lostDemands: DEFAULT_LOST_DEMAND,
      replenishments: DEFAULT_REPLENISHMENT,
      locations: DEFAULT_LOCATIONS,
      thirdPartyItems: DEFAULT_THIRD_PARTY_STOCK,
    };
    saveState(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useStockStore.setState(loadState());
});
