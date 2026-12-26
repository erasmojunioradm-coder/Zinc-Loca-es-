import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { addDaysLocal, todayLocal } from '../../shared/utils/dates';
import { buildPixBrCodeResult, crc16Ccitt } from '../../shared/utils/pix';
import { nextYearlySequentialCode } from '../../shared/utils/sequence';
import {
  hasSensitivePermission,
  logPermissionDenial,
  validateDiscount,
} from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import type { CatalogItem } from '../catalogo/types';
import { useStockStore } from '../estoque/stockStore';
import {
  assertDateInOpenMonth,
  checkDateInOpenMonth,
} from '../financeiro/accountantStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import {
  checkItemAvailabilityForRental,
  getRegisteredOptionHolds,
} from '../locacao/rentalAvailabilityEngine';
import { useRentalsStore } from '../locacao/rentalsStore';
import type {
  CashRegisterSession,
  PdvCartItem,
  PdvExchangeRecord,
  PdvPaymentLine,
  PdvPaymentMethod,
  PdvSale,
  SuspendedSale,
} from './types';

const STORAGE_KEY = STORAGE_KEYS.pdv;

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

function resolveSaleMonthDate(sale: PdvSale): string | null {
  if (sale.criadoEmIso) return sale.criadoEmIso;
  const raw = (sale.dataHora || '').trim();
  if (/^\d{4}-\d{2}/.test(raw) || /^\d{1,2}\/\d{1,2}\/\d{4}/.test(raw)) return raw;
  const brShort = raw.match(/^(\d{1,2})\/(\d{1,2})(?!\/)/);
  const yearMatch = (sale.numero || '').match(/PDV-(\d{4})-/i);
  if (brShort && yearMatch) {
    return `${yearMatch[1]}-${brShort[2].padStart(2, '0')}-${brShort[1].padStart(2, '0')}`;
  }
  return null;
}

export { crc16Ccitt };

export function buildPixBrCodeWithCrc(
  chavePix: string,
  valorCents: number,
  ref: string,
  options?: {
    merchantName?: string;
    merchantCity?: string;
    merchantAddressFallback?: string;
  }
): string {
  const res = buildPixBrCodeResult({
    chavePix,
    valorCents,
    ref,
    merchantName: options?.merchantName,
    merchantCity: options?.merchantCity,
    merchantAddressFallback: options?.merchantAddressFallback,
  });
  return res.ok ? res.payload : '';
}

export interface RegisterCashBreakdown {
  valorInicialCents: number;
  vendasDinheiroCents: number;
  recebimentosLocacaoCents: number;
  suprimentosManuaisCents: number;
  sangriasManuaisCents: number;
  estornosTurnoAnteriorCents: number;
  esperadoCents: number;
  vendasSessaoCount: number;
  vendasLegadoSemVinculoCount: number;
}

function netCashFromPayments(pagamentos: PdvPaymentLine[]): number {
  return pagamentos
    .filter((p) => p.metodo === 'dinheiro')
    .reduce((sum, p) => sum + Math.max(0, p.valorCents - Math.max(0, p.trocoCents ?? 0)), 0);
}

/** Calcula o dinheiro esperado considerando exclusivamente a sessão de caixa aberta. */
export function computeRegisterCashBreakdown(
  register: CashRegisterSession | null,
  sales: PdvSale[]
): RegisterCashBreakdown {
  if (!register) {
    return {
      valorInicialCents: 0,
      vendasDinheiroCents: 0,
      recebimentosLocacaoCents: 0,
      suprimentosManuaisCents: 0,
      sangriasManuaisCents: 0,
      estornosTurnoAnteriorCents: 0,
      esperadoCents: 0,
      vendasSessaoCount: 0,
      vendasLegadoSemVinculoCount: 0,
    };
  }

  const sessionSales = sales.filter((s) => s.registerId === register.id);
  const vendasDinheiroCents = sessionSales
    .filter((s) => s.status === 'concluida')
    .reduce((sum, s) => sum + netCashFromPayments(s.pagamentos), 0);

  const vendasLegadoSemVinculoCount = sales.filter(
    (s) => s.status === 'concluida' && !s.registerId
  ).length;

  let recebimentosLocacaoCents = 0;
  let suprimentosManuaisCents = 0;
  let sangriasManuaisCents = 0;
  let estornosTurnoAnteriorCents = 0;

  for (const m of register.movimentos) {
    const val = Math.max(0, m.valorCents);
    if (m.tipo === 'suprimento') {
      if (m.origem === 'locacao') {
        recebimentosLocacaoCents += val;
      } else {
        suprimentosManuaisCents += val;
      }
    } else if (m.origem === 'estorno') {
      estornosTurnoAnteriorCents += val;
    } else {
      sangriasManuaisCents += val;
    }
  }

  const rawExpected =
    register.valorInicialCents +
    vendasDinheiroCents +
    recebimentosLocacaoCents +
    suprimentosManuaisCents -
    sangriasManuaisCents -
    estornosTurnoAnteriorCents;

  return {
    valorInicialCents: register.valorInicialCents,
    vendasDinheiroCents,
    recebimentosLocacaoCents,
    suprimentosManuaisCents,
    sangriasManuaisCents,
    estornosTurnoAnteriorCents,
    esperadoCents: Math.max(0, rawExpected),
    vendasSessaoCount: sessionSales.length,
    vendasLegadoSemVinculoCount,
  };
}

/**
 * Calcula o estoque próprio realmente disponível hoje para venda imediata no PDV.
 * Subaluguéis de terceiros não entram (não podem ser vendidos) e serviços são ilimitados.
 */
export function getPdvAvailableStock(
  product: CatalogItem,
  todayIsoStr: string = todayLocal()
): number {
  if (
    product.excluidoEm ||
    product.status === 'inativo' ||
    product.status === 'descontinuado' ||
    product.status === 'manutencao'
  ) {
    return 0;
  }
  if (product.tipo === 'servico') {
    return Number.POSITIVE_INFINITY;
  }
  const totalOwn = Math.max(0, product.estoqueTotal);
  if (totalOwn === 0) return 0;

  const catalog = useCatalogStore.getState().items;
  const rentals = useRentalsStore.getState().rentals;
  const maintenanceOrders = useStockStore.getState().maintenanceOrders;
  const kits = useKitsGalleryStore.getState().kits;
  const optionHolds = getRegisteredOptionHolds();

  const report = checkItemAvailabilityForRental(
    product,
    1,
    todayIsoStr,
    todayIsoStr,
    catalog,
    rentals,
    maintenanceOrders,
    [],
    {
      folgaPreparoHoras: 0,
      folgaHigienizacaoHoras: 0,
      todayIso: todayIsoStr,
      kits,
      optionHolds,
    }
  );
  return Math.min(totalOwn, Math.max(0, report.availableQty));
}

export interface PdvStoreState extends PersistedPdvState {
  openRegister: (valorInicialCents: number, operador: string) => void;
  addCashMovement: (tipo: 'sangria' | 'suprimento', valorCents: number, motivo: string, operador: string) => void;
  computeExpectedRegisterCash: () => number;
  getExpectedRegisterCashBreakdown: () => RegisterCashBreakdown;
  closeRegister: (valorContadoCents: number) => { expectedCents: number; diffCents: number } | null;

  completeSale: (input: {
    operador: string;
    vendedor: string;
    vendedorId?: string;
    clienteNome: string;
    itens: PdvCartItem[];
    descontoGeralCents: number;
    pagamentos: PdvPaymentLine[];
    notaExterna?: string;
    observacao?: string;
  }) => { ok: boolean; sale?: PdvSale; error?: string };

  refundSale: (saleId: string, motivo: string, operador: string) => { ok: boolean; error?: string };
  exchangeSaleItem: (input: {
    saleId: string;
    oldProductId: string;
    newProductId: string;
    quantidade: number;
    metodoDiferenca: PdvPaymentMethod;
    motivo: string;
    operador: string;
  }) => { ok: boolean; error?: string; diferencaCents?: number; sale?: PdvSale };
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
      id: `cx-${generateId().slice(0, 8)}`,
      operador,
      abertoEm: nowLabel(),
      abertoEmIso: new Date().toISOString(),
      valorInicialCents: Math.max(0, Math.round(valorInicialCents)),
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
    assertDateInOpenMonth(todayLocal(), 'registrar movimentação de caixa no PDV');
    set((state) => {
      if (!state.register || state.register.status !== 'aberto') return state;
      const register: CashRegisterSession = {
        ...state.register,
        movimentos: [
          {
            id: `cm-${generateId().slice(0, 6)}`,
            dataHora: nowLabel(),
            tipo,
            valorCents: Math.max(0, Math.round(valorCents)),
            motivo: motivo.trim() || tipo,
            operador,
            origem: 'manual',
          },
          ...state.register.movimentos,
        ],
      };
      const next = { ...state, register };
      savePdv(next);
      return next;
    });
  },

  getExpectedRegisterCashBreakdown: () => {
    const { register, sales } = get();
    return computeRegisterCashBreakdown(register, sales);
  },

  computeExpectedRegisterCash: () => {
    return get().getExpectedRegisterCashBreakdown().esperadoCents;
  },

  closeRegister: (valorContadoCents) => {
    if (!hasSensitivePermission('fecharCaixa')) {
      logPermissionDenial(
        'Fechamento de caixa',
        'Tentativa de fechar sessão de caixa sem permissão fecharCaixa'
      );
      return null;
    }
    const reg = get().register;
    if (!reg || reg.status !== 'aberto') return null;
    const expectedCents = get().computeExpectedRegisterCash();
    const countedCents = Math.max(0, Math.round(valorContadoCents));
    const diffCents = countedCents - expectedCents;
    const closed: CashRegisterSession = {
      ...reg,
      fechadoEm: nowLabel(),
      valorEsperadoCents: expectedCents,
      valorContadoCents: countedCents,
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
    const todayIso = todayLocal();
    const openCheck = checkDateInOpenMonth(todayIso, 'finalizar venda no PDV');
    if (!openCheck.ok) {
      return { ok: false, error: openCheck.error };
    }
    if (input.pagamentos.some((p) => p.metodo === 'crediario')) {
      const fiadoDueCheck = checkDateInOpenMonth(
        addDaysLocal(todayIso, 15),
        'lançar crediário com vencimento em competência fechada'
      );
      if (!fiadoDueCheck.ok) {
        return { ok: false, error: fiadoDueCheck.error };
      }
    }

    const activeRegister = get().register;
    if (!activeRegister || activeRegister.status !== 'aberto') {
      return { ok: false, error: 'Abra o caixa antes de finalizar a venda.' };
    }
    if (!input.itens.length) {
      return { ok: false, error: 'Adicione pelo menos 1 item ao carrinho.' };
    }

    const catalogItems = useCatalogStore.getState().items;
    const requestedByProduct = new Map<string, number>();

    for (const item of input.itens) {
      if (!Number.isFinite(item.quantidade) || item.quantidade <= 0 || Math.floor(item.quantidade) !== item.quantidade) {
        return {
          ok: false,
          error: `Quantidade inválida para "${item.nome || item.codigo}".`,
        };
      }
      requestedByProduct.set(
        item.productId,
        (requestedByProduct.get(item.productId) ?? 0) + item.quantidade
      );
    }

    for (const [productId, requestedQty] of requestedByProduct.entries()) {
      const product = catalogItems.find((p) => p.id === productId);
      if (!product) {
        // Item avulso não cadastrado no catálogo não baixa estoque (estoqueBaixado = 0)
        continue;
      }
      if (product.excluidoEm) {
        return {
          ok: false,
          error: `Produto "${product.nome}" foi excluído do catálogo e não pode ser vendido.`,
        };
      }
      if (product.tipo === 'servico') continue;
      const availableQty = getPdvAvailableStock(product);
      if (requestedQty > availableQty) {
        return {
          ok: false,
          error: `Estoque insuficiente para ${product.nome}: disponível ${availableQty} un, solicitado ${requestedQty} un.`,
        };
      }
    }

    const grossSubtotalCents = input.itens.reduce(
      (s, i) => s + Math.max(0, i.valorUnitarioCents * i.quantidade),
      0
    );
    const itemDiscountsCents = input.itens.reduce((s, i) => s + Math.max(0, i.descontoCents), 0);
    const totalDiscountCents = itemDiscountsCents + Math.max(0, input.descontoGeralCents);

    const discountCheck = validateDiscount(totalDiscountCents, grossSubtotalCents);
    if (!discountCheck.ok) {
      logPermissionDenial(
        'Desconto em venda PDV',
        discountCheck.error ?? 'Desconto acima do limite permitido'
      );
      return { ok: false, error: discountCheck.error };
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

    // Baixa automática no estoque registrando exatamente quanto foi efetivamente baixado
    const itensComBaixa: PdvCartItem[] = input.itens.map((item) => {
      const current = useCatalogStore.getState().items.find((p) => p.id === item.productId);
      if (!current || current.tipo === 'servico') {
        return { ...item, estoqueBaixado: 0 };
      }
      const before = Math.max(0, current.estoqueTotal);
      useCatalogStore
        .getState()
        .adjustStock(
          item.productId,
          -item.quantidade,
          `Venda ${numero}`,
          'saida',
          input.operador,
          { systemSource: 'pdv' }
        );
      const after = Math.max(
        0,
        useCatalogStore.getState().items.find((p) => p.id === item.productId)?.estoqueTotal ?? before
      );
      return {
        ...item,
        estoqueBaixado: Math.max(0, before - after),
      };
    });

    const sale: PdvSale = {
      id: `pdv-${generateId().slice(0, 8)}`,
      numero,
      dataHora: nowLabel(),
      criadoEmIso: new Date().toISOString(),
      registerId: activeRegister.id,
      operador: input.operador,
      vendedor: input.vendedor,
      vendedorId: input.vendedorId,
      clienteNome: input.clienteNome.trim() || 'Consumidor balcão',
      itens: itensComBaixa,
      subtotalCents,
      descontoGeralCents: input.descontoGeralCents,
      totalCents,
      pagamentos: input.pagamentos,
      notaExterna: input.notaExterna?.trim() || undefined,
      observacao: input.observacao?.trim() || undefined,
      status: 'concluida',
    };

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

    const saleMonthCheck = checkDateInOpenMonth(
      resolveSaleMonthDate(sale),
      'estornar venda de competência fechada'
    );
    if (!saleMonthCheck.ok) {
      return { ok: false, error: saleMonthCheck.error };
    }
    const cashToRefundPreview = netCashFromPayments(sale.pagamentos);
    const activeReg = get().register;
    if (
      activeReg &&
      activeReg.status === 'aberto' &&
      sale.registerId !== activeReg.id &&
      cashToRefundPreview > 0
    ) {
      const todayCheck = checkDateInOpenMonth(todayLocal(), 'registrar saída de estorno no caixa atual');
      if (!todayCheck.ok) {
        return { ok: false, error: todayCheck.error };
      }
    }

    // Devolve ao estoque somente o que realmente foi baixado nesta venda
    for (const item of sale.itens) {
      let qtyToRestore = 0;
      if (typeof item.estoqueBaixado === 'number') {
        qtyToRestore = Math.max(0, Math.min(item.quantidade, Math.round(item.estoqueBaixado)));
      } else {
        const current = useCatalogStore.getState().items.find((p) => p.id === item.productId);
        if (current && current.tipo !== 'servico') {
          const deductedFromHistory = current.movimentacoes
            .filter(
              (mv) =>
                mv.tipo === 'saida' &&
                mv.quantidade < 0 &&
                mv.motivo.trim() === `Venda ${sale.numero}`
            )
            .reduce((sum, mv) => sum + Math.abs(mv.quantidade), 0);
          qtyToRestore = Math.max(0, Math.min(item.quantidade, deductedFromHistory));
        }
      }

      if (qtyToRestore > 0) {
        useCatalogStore
          .getState()
          .adjustStock(
            item.productId,
            qtyToRestore,
            `Estorno ${sale.numero}: ${motivo}`,
            'entrada',
            operador,
            { systemSource: 'pdv' }
          );
      }
    }

    const cashToRefund = netCashFromPayments(sale.pagamentos);
    set((state) => {
      const sales = state.sales.map((s) =>
        s.id === saleId
          ? { ...s, status: 'estornada' as const, motivoEstorno: motivo.trim() || 'Devolução balcão' }
          : s
      );

      let register = state.register;
      // Se a venda estornada é de outro caixa (fechado ou legado) e há dinheiro devolvido agora,
      // registra a saída (sangria de estorno) na sessão de caixa aberta.
      // Se a venda pertence ao caixa atual, mudar o status para 'estornada' já a retira das vendas em dinheiro.
      if (
        register &&
        register.status === 'aberto' &&
        sale.registerId !== register.id &&
        cashToRefund > 0
      ) {
        register = {
          ...register,
          movimentos: [
            {
              id: `cm-${generateId().slice(0, 6)}`,
              dataHora: nowLabel(),
              tipo: 'sangria',
              valorCents: cashToRefund,
              motivo: `Estorno ${sale.numero} (turno anterior)`,
              operador,
              origem: 'estorno',
              referenciaId: sale.id,
            },
            ...register.movimentos,
          ],
        };
      }

      const next = { ...state, sales, register };
      savePdv(next);
      return next;
    });
    return { ok: true };
  },

  exchangeSaleItem: (input) => {
    const sale = get().sales.find((s) => s.id === input.saleId);
    if (!sale) return { ok: false, error: 'Venda não encontrada.' };
    if (sale.status !== 'concluida') {
      return { ok: false, error: 'Vendas estornadas não permitem troca de itens.' };
    }

    const saleMonthCheck = checkDateInOpenMonth(
      resolveSaleMonthDate(sale),
      'trocar item de venda em competência fechada'
    );
    if (!saleMonthCheck.ok) {
      return { ok: false, error: saleMonthCheck.error };
    }
    const todayCheck = checkDateInOpenMonth(todayLocal(), 'registrar troca de item no caixa atual');
    if (!todayCheck.ok) {
      return { ok: false, error: todayCheck.error };
    }

    const qty = Math.floor(input.quantidade);
    if (!Number.isFinite(input.quantidade) || qty <= 0 || qty !== input.quantidade) {
      return { ok: false, error: 'Informe uma quantidade inteira válida para troca.' };
    }

    const oldLine = sale.itens.find((i) => i.productId === input.oldProductId);
    if (!oldLine) {
      return { ok: false, error: 'Item original não localizado nesta venda.' };
    }
    if (qty > oldLine.quantidade) {
      return {
        ok: false,
        error: `Quantidade de troca (${qty}) excede o total vendido deste item (${oldLine.quantidade}).`,
      };
    }
    if (input.oldProductId === input.newProductId) {
      return { ok: false, error: 'Selecione um produto diferente para efetuar a troca.' };
    }

    const catalogItems = useCatalogStore.getState().items;
    const oldProd = catalogItems.find((p) => p.id === input.oldProductId);
    const newProd = catalogItems.find((p) => p.id === input.newProductId && !p.excluidoEm);
    if (!newProd) {
      return { ok: false, error: 'Produto substituto não encontrado ou excluído.' };
    }
    if (newProd.tipo !== 'servico') {
      const avail = getPdvAvailableStock(newProd);
      if (qty > avail) {
        return {
          ok: false,
          error: `Estoque insuficiente para ${newProd.nome}: disponível ${avail} un, solicitado ${qty} un.`,
        };
      }
    }

    const oldUnitPriceCents = oldLine.valorUnitarioCents;
    const newUnitPriceCents =
      newProd.precoVendaCents > 0 ? newProd.precoVendaCents : newProd.valorLocacaoCents;
    const diferencaCents = (newUnitPriceCents - oldUnitPriceCents) * qty;

    const activeReg = get().register;
    if (diferencaCents !== 0 && (!activeReg || activeReg.status !== 'aberto')) {
      return {
        ok: false,
        error: 'Abra o caixa para registrar a diferença financeira desta troca.',
      };
    }

    // 1. Devolve ao estoque o item antigo (limitado ao máximo baixado) e baixa o novo item
    const shouldRestoreOld =
      oldProd &&
      oldProd.tipo !== 'servico' &&
      (typeof oldLine.estoqueBaixado !== 'number' || oldLine.estoqueBaixado > 0);
    if (shouldRestoreOld) {
      const maxOldRestore =
        typeof oldLine.estoqueBaixado === 'number'
          ? Math.min(qty, Math.max(0, oldLine.estoqueBaixado))
          : qty;
      if (maxOldRestore > 0) {
        useCatalogStore
          .getState()
          .adjustStock(
            oldLine.productId,
            maxOldRestore,
            `Troca ${sale.numero}: retorno ${oldLine.nome}`,
            'entrada',
            input.operador,
            { systemSource: 'pdv' }
          );
      }
    }

    let newDeducted = 0;
    if (newProd.tipo !== 'servico') {
      const beforeNew = Math.max(0, newProd.estoqueTotal);
      useCatalogStore
        .getState()
        .adjustStock(
          newProd.id,
          -qty,
          `Troca ${sale.numero}: saída ${newProd.nome}`,
          'saida',
          input.operador,
          { systemSource: 'pdv' }
        );
      const afterNew = Math.max(
        0,
        useCatalogStore.getState().items.find((p) => p.id === newProd.id)?.estoqueTotal ?? beforeNew
      );
      newDeducted = Math.max(0, beforeNew - afterNew);
    }

    // 2. Atualiza linhas da venda e trilha de trocas
    const nextItens: PdvCartItem[] = [];
    for (const item of sale.itens) {
      if (item.productId !== oldLine.productId) {
        nextItens.push(item);
        continue;
      }
      const remQty = item.quantidade - qty;
      if (remQty > 0) {
        const remDeducted =
          typeof item.estoqueBaixado === 'number'
            ? Math.max(0, item.estoqueBaixado - qty)
            : undefined;
        nextItens.push({
          ...item,
          quantidade: remQty,
          ...(remDeducted !== undefined ? { estoqueBaixado: remDeducted } : {}),
        });
      }
    }

    const existingNewIdx = nextItens.findIndex((i) => i.productId === newProd.id);
    if (existingNewIdx >= 0) {
      const curr = nextItens[existingNewIdx];
      nextItens[existingNewIdx] = {
        ...curr,
        quantidade: curr.quantidade + qty,
        estoqueBaixado: (curr.estoqueBaixado ?? 0) + newDeducted,
      };
    } else {
      nextItens.push({
        productId: newProd.id,
        codigo: newProd.codigo,
        nome: newProd.nome,
        quantidade: qty,
        valorUnitarioCents: newUnitPriceCents,
        descontoCents: 0,
        estoqueBaixado: newDeducted,
      });
    }

    const newSubtotalCents = nextItens.reduce(
      (s, i) => s + Math.max(0, i.valorUnitarioCents * i.quantidade - i.descontoCents),
      0
    );
    const newTotalCents = Math.max(0, newSubtotalCents - Math.max(0, sale.descontoGeralCents));

    const trocaRecord: PdvExchangeRecord = {
      id: `trc-${generateId().slice(0, 6)}`,
      dataHora: nowLabel(),
      operador: input.operador,
      oldProductId: oldLine.productId,
      oldNome: oldLine.nome,
      newProductId: newProd.id,
      newNome: newProd.nome,
      quantidade: qty,
      diferencaCents,
      metodoDiferenca: input.metodoDiferenca,
      motivo: input.motivo.trim() || 'Troca balcão',
    };

    let updatedSale: PdvSale | undefined;
    set((state) => {
      const sales = state.sales.map((s) => {
        if (s.id !== sale.id) return s;
        updatedSale = {
          ...s,
          itens: nextItens,
          subtotalCents: newSubtotalCents,
          totalCents: newTotalCents,
          trocas: [trocaRecord, ...(s.trocas ?? [])],
        };
        return updatedSale;
      });

      // Mantém pagamentos originais como retrato do checkout inicial e registra diferença em dinheiro
      // via suprimento/sangria no caixa aberto, evitando contagem dupla no fechamento.
      let register = state.register;
      if (
        register &&
        register.status === 'aberto' &&
        diferencaCents !== 0 &&
        input.metodoDiferenca === 'dinheiro'
      ) {
        const isInflow = diferencaCents > 0;
        register = {
          ...register,
          movimentos: [
            {
              id: `cm-${generateId().slice(0, 6)}`,
              dataHora: nowLabel(),
              tipo: isInflow ? 'suprimento' : 'sangria',
              valorCents: Math.abs(diferencaCents),
              motivo: `Troca ${sale.numero} (${oldLine.nome} → ${newProd.nome})`,
              operador: input.operador,
              origem: isInflow ? 'manual' : 'estorno',
              referenciaId: sale.id,
            },
            ...register.movimentos,
          ],
        };
      }

      const next = { ...state, sales, register };
      savePdv(next);
      return next;
    });

    return { ok: true, diferencaCents, sale: updatedSale };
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
    const todayIso = todayLocal();
    const openCheck = checkDateInOpenMonth(todayIso, 'receber saldo de locação no PDV');
    if (!openCheck.ok) {
      return { ok: false, error: openCheck.error };
    }
    const activeRegister = get().register;
    if (!activeRegister || activeRegister.status !== 'aberto') {
      return { ok: false, error: 'Abra o caixa para receber saldo de locação no PDV.' };
    }
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === rentalId);
    if (!rental || rental.saldoCents <= 0) {
      return { ok: false, error: 'Locação não possui saldo em aberto.' };
    }
    const amountCents = rental.saldoCents;
    useRentalsStore.getState().recordPayment(
      rentalId,
      [
        {
          data: todayLocal(),
          objetivo: 'saldo',
          metodo,
          valorCents: amountCents,
          liquidoCents: amountCents,
          referencia: 'PDV-BALCAO',
        },
      ],
      operador
    );

    if (metodo === 'dinheiro') {
      set((state) => {
        if (!state.register || state.register.status !== 'aberto') return state;
        const register: CashRegisterSession = {
          ...state.register,
          movimentos: [
            {
              id: `cm-${generateId().slice(0, 6)}`,
              dataHora: nowLabel(),
              tipo: 'suprimento',
              valorCents: amountCents,
              motivo: `Recebimento locação ${rental.numero}`,
              operador,
              origem: 'locacao',
              referenciaId: rental.id,
            },
            ...state.register.movimentos,
          ],
        };
        const next = { ...state, register };
        savePdv(next);
        return next;
      });
    }

    return { ok: true };
  },

  resetDemoPdv: () => {
    const fresh: PersistedPdvState = { register: null, sales: [], suspended: [], pastRegisters: [] };
    savePdv(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  usePdvStore.setState(loadPdv());
});
