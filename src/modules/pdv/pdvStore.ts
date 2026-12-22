import { create } from 'zustand';
import { isPlainObject, safeReadJson, safeWriteJson } from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { nextYearlySequentialCode } from '../../shared/utils/sequence';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import type {
  CashRegisterSession,
  PdvCartItem,
  PdvPaymentLine,
  PdvSale,
  SuspendedSale,
} from './types';

const STORAGE_KEY = 'zinc_pdv_v1';

interface PersistedPdvState {
  register: CashRegisterSession | null;
  sales: PdvSale[];
  suspended: SuspendedSale[];
  pastRegisters: CashRegisterSession[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadPdv(): PersistedPdvState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedPdvState> => isPlainObject(val) && Array.isArray(val.sales)
  );
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      register: parsed.register ?? null,
      sales: parsed.sales ?? [],
      suspended: parsed.suspended ?? [],
      pastRegisters: parsed.pastRegisters ?? [],
    };
  }
  return {
    register: null,
    sales: [],
    suspended: [],
    pastRegisters: [],
  };
}

function savePdv(state: PersistedPdvState): void {
  safeWriteJson(STORAGE_KEY, state);
}

function nowLabel(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Calcula CRC-16 CCITT-FALSE para BR Code Pix válido. */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildPixBrCodeWithCrc(chavePix: string, valorCents: number, ref: string): string {
  const key = chavePix || 'contato@zincdecorfestas.com.br';
  const amount = (valorCents / 100).toFixed(2);
  const merchantAccount = `0014br.gov.bcb.pix01${String(key.length).padStart(2, '0')}${key}`;
  const txid = ref.replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || 'ZINCPDV';
  const addData = `05${String(txid.length).padStart(2, '0')}${txid}`;
  const body =
    `000201` +
    `26${String(merchantAccount.length).padStart(2, '0')}${merchantAccount}` +
    `520400005303986` +
    `54${String(amount.length).padStart(2, '0')}${amount}` +
    `5802BR5916ZINC DECOR FESTA6009SAO PAULO` +
    `62${String(addData.length).padStart(2, '0')}${addData}` +
    `6304`;
  return `${body}${crc16Ccitt(body)}`;
}

export interface PdvStoreState extends PersistedPdvState {
  openRegister: (valorInicialCents: number, operador: string) => void;
  addCashMovement: (tipo: 'sangria' | 'suprimento', valorCents: number, motivo: string, operador: string) => void;
  computeExpectedRegisterCash: () => number;
  closeRegister: (valorContadoCents: number) => { expectedCents: number; diffCents: number } | null;

  completeSale: (input: {
    operador: string;
    vendedor: string;
    clienteNome: string;
    itens: PdvCartItem[];
    descontoGeralCents: number;
    pagamentos: PdvPaymentLine[];
    notaExterna?: string;
    observacao?: string;
  }) => { ok: boolean; sale?: PdvSale; error?: string };

  refundSale: (saleId: string, motivo: string, operador: string) => { ok: boolean; error?: string };
  suspendSale: (label: string, itens: PdvCartItem[], clienteNome: string, descontoGeralCents: number) => void;
  removeSuspended: (id: string) => SuspendedSale | null;
  receiveRentalBalance: (rentalId: string, metodo: 'pix' | 'dinheiro' | 'debito' | 'credito', operador: string) => { ok: boolean; error?: string };
  resetDemoPdv: () => void;
}

const initial = loadPdv();

export const usePdvStore = create<PdvStoreState>((set, get) => ({
  ...initial,

  openRegister: (valorInicialCents, operador) => {
    const reg: CashRegisterSession = {
      id: `cx-${generateId().slice(0, 6)}`,
      operador,
      abertoEm: nowLabel(),
      valorInicialCents: Math.max(0, valorInicialCents),
      status: 'aberto',
      movimentos: [],
    };
    set((state) => {
      const next = { ...state, register: reg };
      savePdv(next);
      return next;
    });
  },

  addCashMovement: (tipo, valorCents, motivo, operador) => {
    set((state) => {
      if (!state.register || state.register.status !== 'aberto') return state;
      const register: CashRegisterSession = {
        ...state.register,
        movimentos: [
          {
            id: `cm-${generateId().slice(0, 6)}`,
            dataHora: nowLabel(),
            tipo,
            valorCents: Math.max(0, valorCents),
            motivo: motivo.trim() || tipo,
            operador,
          },
          ...state.register.movimentos,
        ],
      };
      const next = { ...state, register };
      savePdv(next);
      return next;
    });
  },

  computeExpectedRegisterCash: () => {
    const { register, sales } = get();
    if (!register) return 0;
    const cashSales = sales
      .filter((s) => s.status === 'concluida')
      .reduce(
        (sum, s) =>
          sum +
          s.pagamentos
            .filter((p) => p.metodo === 'dinheiro')
            .reduce((ps, p) => ps + p.valorCents, 0),
        0
      );
    const movs = register.movimentos.reduce(
      (sum, m) => (m.tipo === 'suprimento' ? sum + m.valorCents : sum - m.valorCents),
      0
    );
    return Math.max(0, register.valorInicialCents + cashSales + movs);
  },

  closeRegister: (valorContadoCents) => {
    const reg = get().register;
    if (!reg || reg.status !== 'aberto') return null;
    const expectedCents = get().computeExpectedRegisterCash();
    const diffCents = valorContadoCents - expectedCents;
    const closed: CashRegisterSession = {
      ...reg,
      fechadoEm: nowLabel(),
      valorContadoCents,
      diferencaCents: diffCents,
      status: 'fechado',
    };
    set((state) => {
      const next: PersistedPdvState = {
        ...state,
        register: null,
        pastRegisters: [closed, ...state.pastRegisters],
      };
      savePdv(next);
      return next;
    });
    return { expectedCents, diffCents };
  },

  completeSale: (input) => {
    if (!get().register || get().register?.status !== 'aberto') {
      return { ok: false, error: 'Abra o caixa antes de finalizar a venda.' };
    }
    if (!input.itens.length) {
      return { ok: false, error: 'Adicione pelo menos 1 item ao carrinho.' };
    }

    const subtotalCents = input.itens.reduce(
      (s, i) => s + Math.max(0, i.valorUnitarioCents * i.quantidade - i.descontoCents),
      0
    );
    const totalCents = Math.max(0, subtotalCents - Math.max(0, input.descontoGeralCents));
    const paidSum = input.pagamentos.reduce((s, p) => s + p.valorCents, 0);
    if (paidSum < totalCents) {
      return { ok: false, error: 'O valor informado no pagamento é menor que o total da venda.' };
    }

    const numero = nextYearlySequentialCode(
      'PDV',
      get().sales.map((s) => s.numero)
    );
    const sale: PdvSale = {
      id: `pdv-${generateId().slice(0, 8)}`,
      numero,
      dataHora: nowLabel(),
      operador: input.operador,
      vendedor: input.vendedor,
      clienteNome: input.clienteNome.trim() || 'Consumidor balcão',
      itens: input.itens,
      subtotalCents,
      descontoGeralCents: input.descontoGeralCents,
      totalCents,
      pagamentos: input.pagamentos,
      notaExterna: input.notaExterna?.trim() || undefined,
      observacao: input.observacao?.trim() || undefined,
      status: 'concluida',
    };

    // Baixa automática no estoque
    for (const item of input.itens) {
      useCatalogStore
        .getState()
        .adjustStock(item.productId, -item.quantidade, `Venda ${numero}`, 'saida', input.operador);
    }

    set((state) => {
      const next = { ...state, sales: [sale, ...state.sales] };
      savePdv(next);
      return next;
    });

    return { ok: true, sale };
  },

  refundSale: (saleId, motivo, operador) => {
    const sale = get().sales.find((s) => s.id === saleId);
    if (!sale) return { ok: false, error: 'Venda não encontrada.' };
    if (sale.status === 'estornada') return { ok: false, error: 'Venda já estornada.' };

    // Devolve itens ao estoque
    for (const item of sale.itens) {
      useCatalogStore
        .getState()
        .adjustStock(item.productId, item.quantidade, `Estorno ${sale.numero}: ${motivo}`, 'entrada', operador);
    }

    set((state) => {
      const sales = state.sales.map((s) =>
        s.id === saleId
          ? { ...s, status: 'estornada' as const, motivoEstorno: motivo.trim() || 'Devolução balcão' }
          : s
      );
      const next = { ...state, sales };
      savePdv(next);
      return next;
    });
    return { ok: true };
  },

  suspendSale: (label, itens, clienteNome, descontoGeralCents) => {
    if (!itens.length) return;
    set((state) => {
      const next = {
        ...state,
        suspended: [
          {
            id: `susp-${generateId().slice(0, 6)}`,
            label,
            itens,
            clienteNome,
            descontoGeralCents,
            criadoEm: nowLabel(),
          },
          ...state.suspended,
        ],
      };
      savePdv(next);
      return next;
    });
  },

  removeSuspended: (id) => {
    const found = get().suspended.find((s) => s.id === id) ?? null;
    if (found) {
      set((state) => {
        const next = { ...state, suspended: state.suspended.filter((s) => s.id !== id) };
        savePdv(next);
        return next;
      });
    }
    return found;
  },

  receiveRentalBalance: (rentalId, metodo, operador) => {
    if (!get().register || get().register?.status !== 'aberto') {
      return { ok: false, error: 'Abra o caixa para receber saldo de locação no PDV.' };
    }
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === rentalId);
    if (!rental || rental.saldoCents <= 0) {
      return { ok: false, error: 'Locação não possui saldo em aberto.' };
    }
    useRentalsStore.getState().recordPayment(
      rentalId,
      [
        {
          data: todayLocal(),
          objetivo: 'saldo',
          metodo,
          valorCents: rental.saldoCents,
          liquidoCents: rental.saldoCents,
          referencia: 'PDV-BALCAO',
        },
      ],
      operador
    );
    return { ok: true };
  },

  resetDemoPdv: () => {
    const fresh: PersistedPdvState = { register: null, sales: [], suspended: [], pastRegisters: [] };
    savePdv(fresh);
    set(fresh);
  },
}));
