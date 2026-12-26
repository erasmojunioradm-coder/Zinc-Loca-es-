import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal, type LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';
import { useCatalogStore } from '../catalogo/catalogStore';
import {
  assertDateInOpenMonth,
  ClosedMonthError,
} from '../financeiro/accountantStore';
import { useFinanceStore } from '../financeiro/financeStore';
import { computeOrderTotalCents, formatOrderNumber } from './purchaseEngine';
import type { PurchaseOrder, PurchaseOrderItem, PurchaseOrderStatus } from './types';

export const PURCHASES_STORAGE_KEY = STORAGE_KEYS.compras;

interface PersistedPurchaseState {
  orders: PurchaseOrder[];
  nextSeq: number;
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedPurchaseState {
  const res = safeReadJson(PURCHASES_STORAGE_KEY, (val): val is Partial<PersistedPurchaseState> =>
    isPlainObject(val)
  );
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      nextSeq:
        typeof parsed.nextSeq === 'number' && Number.isFinite(parsed.nextSeq) && parsed.nextSeq >= 1
          ? Math.floor(parsed.nextSeq)
          : 1,
    };
  }
  return { orders: [], nextSeq: 1 };
}

function saveState(state: PersistedPurchaseState): void {
  safeWriteJson(PURCHASES_STORAGE_KEY, state);
}

interface PurchaseStoreState extends PersistedPurchaseState {
  createOrder: (input: {
    supplierId?: string;
    supplierNome: string;
    supplierTelefone?: string;
    previsaoEntrega: LocalDate;
    freteCents: Cents;
    descontoCents: Cents;
    observacoes?: string;
    itens: Array<Omit<PurchaseOrderItem, 'quantidadeRecebida'>>;
  }) => PurchaseOrder;
  updateOrderStatus: (orderId: string, status: PurchaseOrderStatus) => void;
  receiveOrder: (input: {
    orderId: string;
    receivedByProductId?: Record<string, number>;
    createPayable?: boolean;
    actorName: string;
    receivedDate?: LocalDate;
  }) => { updatedOrder: PurchaseOrder | null; totalUnitsEntered: number; payableCreated: boolean };
  cancelOrder: (orderId: string) => void;
}

const initial = loadState();

export const usePurchaseStore = create<PurchaseStoreState>((set, get) => ({
  ...initial,

  createOrder: (input) => {
    const today = todayLocal();
    const year = Number(today.slice(0, 4)) || new Date().getFullYear();
    const seq = get().nextSeq;
    const itens: PurchaseOrderItem[] = input.itens
      .filter((i) => i.quantidade > 0)
      .map((i) => ({
        ...i,
        quantidade: Math.max(1, Math.round(i.quantidade)),
        quantidadeRecebida: 0,
        custoUnitarioCents: Math.max(0, Math.round(i.custoUnitarioCents || 0)),
      }));

    const order: PurchaseOrder = {
      id: `cmp-${generateId().slice(0, 8)}`,
      numero: formatOrderNumber(year, seq),
      supplierId: input.supplierId,
      supplierNome: input.supplierNome.trim() || 'Fornecedor não informado',
      supplierTelefone: (input.supplierTelefone ?? '').trim(),
      status: 'rascunho',
      dataEmissao: today,
      previsaoEntrega: input.previsaoEntrega || today,
      freteCents: Math.max(0, Math.round(input.freteCents || 0)),
      descontoCents: Math.max(0, Math.round(input.descontoCents || 0)),
      totalCents: computeOrderTotalCents(itens, input.freteCents, input.descontoCents),
      observacoes: (input.observacoes ?? '').trim(),
      itens,
    };

    const next: PersistedPurchaseState = {
      orders: [order, ...get().orders],
      nextSeq: seq + 1,
    };
    saveState(next);
    set(next);
    return order;
  },

  updateOrderStatus: (orderId, status) => {
    const next: PersistedPurchaseState = {
      orders: get().orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
      nextSeq: get().nextSeq,
    };
    saveState(next);
    set(next);
  },

  receiveOrder: (input) => {
    const target = get().orders.find((o) => o.id === input.orderId);
    if (!target || target.status === 'cancelado' || target.status === 'recebido') {
      return { updatedOrder: null, totalUnitsEntered: 0, payableCreated: false };
    }

    const receivedDate = input.receivedDate ?? todayLocal();
    const payableDueDate = target.previsaoEntrega || receivedDate;
    if (input.createPayable && !target.payableId && target.totalCents > 0) {
      assertDateInOpenMonth(payableDueDate, 'lançar compra recebida em Contas a pagar');
    }

    let totalUnitsEntered = 0;

    const updatedItems = target.itens.map((item) => {
      const pending = Math.max(0, item.quantidade - item.quantidadeRecebida);
      const requested = input.receivedByProductId
        ? Math.max(0, Math.floor(input.receivedByProductId[item.productId] ?? 0))
        : pending;
      const toEnter = Math.min(pending, requested);
      if (toEnter > 0) {
        totalUnitsEntered += toEnter;
        try {
          useCatalogStore
            .getState()
            .adjustStock(
              item.productId,
              toEnter,
              `Recebimento ${target.numero} (${target.supplierNome})`,
              'entrada',
              input.actorName,
              { systemSource: 'compra' }
            );
        } catch {
          // Ambiente de teste sem catálogo
        }
      }
      return { ...item, quantidadeRecebida: item.quantidadeRecebida + toEnter };
    });

    const allDone = updatedItems.every((i) => i.quantidadeRecebida >= i.quantidade);
    const anyReceived = updatedItems.some((i) => i.quantidadeRecebida > 0);
    const nextStatus: PurchaseOrderStatus = allDone
      ? 'recebido'
      : anyReceived
        ? 'recebido_parcial'
        : target.status;

    let payableId = target.payableId;
    let payableCreated = false;
    if (input.createPayable && !payableId && target.totalCents > 0) {
      try {
        const fin = useFinanceStore.getState();
        const payable = fin.createPayable({
          supplierId: target.supplierId,
          supplierNome: target.supplierNome,
          descricao: `Pedido de compra ${target.numero}`,
          categoria: 'Reposição',
          centroCusto: 'Estoque',
          vencimento: payableDueDate,
          valorCents: target.totalCents,
          recorrencia: 'unica',
          contaId: fin.accounts[0]?.id ?? 'acc-banco',
          observacao: `Gerado automaticamente pelo recebimento do pedido ${target.numero}.`,
          actorName: input.actorName,
        });
        payableId = payable.id;
        payableCreated = true;
      } catch (err) {
        if (err instanceof ClosedMonthError) throw err;
        // Ignora apenas se financeiro indisponível fora do contexto completo
      }
    }

    const updatedOrder: PurchaseOrder = {
      ...target,
      itens: updatedItems,
      status: nextStatus,
      dataRecebimento: allDone ? receivedDate : target.dataRecebimento,
      payableId,
    };

    const next: PersistedPurchaseState = {
      orders: get().orders.map((o) => (o.id === target.id ? updatedOrder : o)),
      nextSeq: get().nextSeq,
    };
    saveState(next);
    set(next);

    return { updatedOrder, totalUnitsEntered, payableCreated };
  },

  cancelOrder: (orderId) => {
    const next: PersistedPurchaseState = {
      orders: get().orders.map((o) =>
        o.id === orderId && o.status !== 'recebido' ? { ...o, status: 'cancelado' } : o
      ),
      nextSeq: get().nextSeq,
    };
    saveState(next);
    set(next);
  },
}));

registerStoreRehydrator(PURCHASES_STORAGE_KEY, () => {
  usePurchaseStore.setState(loadState());
});
