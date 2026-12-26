import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { diffDaysLocal, todayLocal } from '../../shared/utils/dates';
import { percentageOfCents, type Cents } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { hasSensitivePermission, logPermissionDenial } from '../acesso/permissions';
import type { RentalRules, TeamUser } from '../acesso/types';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import type { RentalAddendum } from '../locacao/advanced/types';
import { useRentalsStore } from '../locacao/rentalsStore';
import type { PaymentMethod, RentalContract } from '../locacao/types';
import { usePdvStore } from '../pdv/pdvStore';
import type { PdvSale } from '../pdv/types';
import { assertDateInOpenMonth } from './accountantStore';
import {
  DEFAULT_DEPOSITS,
  DEFAULT_FINANCIAL_ACCOUNTS,
  DEFAULT_MANUAL_RECEIVABLES,
  DEFAULT_PAYABLES,
  DEFAULT_SUPPLIERS,
} from './defaults';
import {
  addMonthsIso,
  computePayableState,
  computeReceivableState,
  normalizeLocalDate,
} from './financeCalculations';
import type {
  BankStatementLine,
  CommissionPayout,
  ComputedPayable,
  ComputedReceivable,
  CostCenter,
  DepositRecord,
  FinancePaymentMethod,
  FinancialAccount,
  PayableCategory,
  PayableItem,
  ReceivableItem,
  RecurrenceMode,
  Supplier,
} from './types';

const STORAGE_KEY = STORAGE_KEYS.financeiro;

interface LinkedMeta {
  contaId?: string;
  formaPagamento?: FinancePaymentMethod;
  dataPagamento?: string;
  comprovanteNome?: string;
  conciliado?: boolean;
  valorPagoExtraCents?: Cents;
  statusOverride?: 'pago' | 'estornado';
  motivoEstorno?: string;
}

interface PersistedFinanceState {
  accounts: FinancialAccount[];
  suppliers: Supplier[];
  manualReceivables: ReceivableItem[];
  linkedOverrides: Record<string, LinkedMeta>;
  deposits: DepositRecord[];
  payables: PayableItem[];
  paidCommissions: CommissionPayout[];
  statementLines: BankStatementLine[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadFinance(): PersistedFinanceState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedFinanceState> =>
      isPlainObject(val) && Array.isArray(val.accounts) && Array.isArray(val.payables)
  );
  if (res.status === 'corrupted') {
    return {
      accounts: [],
      suppliers: [],
      manualReceivables: [],
      linkedOverrides: {},
      deposits: [],
      payables: [],
      paidCommissions: [],
      statementLines: [],
    };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      accounts: parsed.accounts ?? [],
      suppliers: parsed.suppliers ?? DEFAULT_SUPPLIERS,
      manualReceivables: parsed.manualReceivables ?? DEFAULT_MANUAL_RECEIVABLES,
      linkedOverrides: parsed.linkedOverrides ?? {},
      deposits: parsed.deposits ?? DEFAULT_DEPOSITS,
      payables: parsed.payables ?? [],
      paidCommissions: parsed.paidCommissions ?? [],
      statementLines: parsed.statementLines ?? [],
    };
  }
  return {
    accounts: DEFAULT_FINANCIAL_ACCOUNTS,
    suppliers: DEFAULT_SUPPLIERS,
    manualReceivables: DEFAULT_MANUAL_RECEIVABLES,
    linkedOverrides: {},
    deposits: DEFAULT_DEPOSITS,
    payables: DEFAULT_PAYABLES,
    paidCommissions: [],
    statementLines: [],
  };
}

function saveFinance(state: PersistedFinanceState): void {
  safeWriteJson(STORAGE_KEY, state);
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function mapMethodToAccountId(metodo?: string): string {
  if (metodo === 'dinheiro') return 'acc-caixa';
  if (metodo === 'credito' || metodo === 'debito') return 'acc-carteira';
  return 'acc-banco';
}

function mapFinanceToRentalMethod(metodo: FinancePaymentMethod): PaymentMethod {
  return metodo;
}

function isAddendumIncludedInRental(adt: RentalAddendum, rental?: RentalContract): boolean {
  if (!rental) return false;
  const prefix = `Aditivo ${adt.numero}`;
  return rental.historico.some((h) => h.acao === prefix || h.acao.startsWith(`${prefix} `));
}

function hasAddendumPaymentOverride(meta?: LinkedMeta): boolean {
  if (!meta || meta.statusOverride === 'estornado') return false;
  return meta.statusOverride === 'pago' || (meta.valorPagoExtraCents ?? 0) > 0;
}

/** Constrói todas as contas a receber unificadas (Locações + Aditivos + PDV Fiado + Manuais). */
export function buildAllReceivables(input: {
  rentals: RentalContract[];
  addendums: RentalAddendum[];
  sales: PdvSale[];
  manualReceivables: ReceivableItem[];
  linkedOverrides: Record<string, LinkedMeta>;
  rentalRules: RentalRules;
  todayIso: string;
}): ComputedReceivable[] {
  const items: ReceivableItem[] = [];
  const rentalsById = new Map(input.rentals.map((r) => [r.id, r]));

  for (const r of input.rentals) {
    if (r.status === 'cancelada') continue;
    // Se um aditivo já aplicado em r.totalCents tiver baixa prévia separada em linkedOverrides,
    // preservamos a conta do aditivo e abatemos esse valor do contrato para não contar duas vezes.
    const separatedIncludedAddendumsCents = input.addendums
      .filter((adt) => {
        if (adt.rentalId !== r.id || adt.diferencaCents <= 0) return false;
        if (!isAddendumIncludedInRental(adt, r)) return false;
        return hasAddendumPaymentOverride(input.linkedOverrides[`rec-adt-${adt.id}`]);
      })
      .reduce((sum, adt) => sum + adt.diferencaCents, 0);

    const baseTotalSemDanos = Math.max(0, r.totalCents - r.cobrancaDanosCents);
    const baseDisponivelSemAditivosSeparados = Math.max(
      0,
      baseTotalSemDanos - separatedIncludedAddendumsCents
    );
    const sinalTarget = Math.min(baseDisponivelSemAditivosSeparados, r.sinalSugeridoCents);
    const paidExcludingCaucao = r.valorPagoCents;
    const sinalPaid = Math.min(sinalTarget, paidExcludingCaucao);
    const lastSinalPay = r.pagamentos.find((p) => p.objetivo === 'sinal' || p.objetivo === 'total');

    const sinalId = `rec-sin-${r.id}`;
    const sinalMeta = input.linkedOverrides[sinalId];
    if (sinalTarget > 0) {
      items.push({
        id: sinalId,
        codigo: `${r.numero}-SIN`,
        origem: 'locacao_sinal',
        rentalId: r.id,
        rentalNumero: r.numero,
        clienteId: r.clienteId,
        clienteNome: r.clienteNome,
        clienteTelefone: r.clienteTelefone,
        descricao: `Sinal da locação (${r.eventoTipo})`,
        parcelaAtual: 1,
        totalParcelas: 2,
        vencimento: normalizeLocalDate(r.criadoEm, normalizeLocalDate(r.dataRetirada, input.todayIso)),
        valorOriginalCents: sinalTarget,
        valorPagoCents: Math.min(sinalTarget, sinalPaid + (sinalMeta?.valorPagoExtraCents ?? 0)),
        jurosPercentMes: 2,
        multaPercent: 2,
        statusOverride: sinalMeta?.statusOverride,
        formaPagamento: sinalMeta?.formaPagamento ?? (lastSinalPay?.metodo as FinancePaymentMethod | undefined),
        contaId: sinalMeta?.contaId ?? mapMethodToAccountId(lastSinalPay?.metodo),
        dataPagamento: sinalMeta?.dataPagamento ?? lastSinalPay?.data,
        comprovanteNome: sinalMeta?.comprovanteNome,
        motivoEstorno: sinalMeta?.motivoEstorno,
        conciliado: sinalMeta?.conciliado,
        manual: false,
      });
    }

    const saldoTarget = Math.max(0, baseDisponivelSemAditivosSeparados - sinalTarget);
    const saldoPaid = Math.max(0, paidExcludingCaucao - sinalTarget);
    const lastSaldoPay = [...r.pagamentos]
      .reverse()
      .find((p) => p.objetivo === 'saldo' || p.objetivo === 'total');
    const saldoId = `rec-sal-${r.id}`;
    const saldoMeta = input.linkedOverrides[saldoId];
    if (saldoTarget > 0) {
      items.push({
        id: saldoId,
        codigo: `${r.numero}-SAL`,
        origem: 'locacao_saldo',
        rentalId: r.id,
        rentalNumero: r.numero,
        clienteId: r.clienteId,
        clienteNome: r.clienteNome,
        clienteTelefone: r.clienteTelefone,
        descricao: `Saldo da locação (${r.eventoTipo})`,
        parcelaAtual: 2,
        totalParcelas: 2,
        vencimento: normalizeLocalDate(r.vencimentoSaldo, input.todayIso),
        valorOriginalCents: saldoTarget,
        valorPagoCents: Math.min(saldoTarget, saldoPaid + (saldoMeta?.valorPagoExtraCents ?? 0)),
        jurosPercentMes: 2,
        multaPercent: 2,
        statusOverride: saldoMeta?.statusOverride,
        formaPagamento: saldoMeta?.formaPagamento ?? (lastSaldoPay?.metodo as FinancePaymentMethod | undefined),
        contaId: saldoMeta?.contaId ?? mapMethodToAccountId(lastSaldoPay?.metodo),
        dataPagamento: saldoMeta?.dataPagamento ?? lastSaldoPay?.data,
        comprovanteNome: saldoMeta?.comprovanteNome,
        motivoEstorno: saldoMeta?.motivoEstorno,
        conciliado: saldoMeta?.conciliado,
        manual: false,
      });
    }

    if (r.cobrancaDanosCents > 0) {
      const danoId = `rec-dan-${r.id}`;
      const danoMeta = input.linkedOverrides[danoId];
      const danoPaid = Math.max(0, paidExcludingCaucao - baseDisponivelSemAditivosSeparados);
      items.push({
        id: danoId,
        codigo: `${r.numero}-DAN`,
        origem: 'locacao_dano',
        rentalId: r.id,
        rentalNumero: r.numero,
        clienteId: r.clienteId,
        clienteNome: r.clienteNome,
        clienteTelefone: r.clienteTelefone,
        descricao: `Cobrança de avarias / reposição (${r.numero})`,
        parcelaAtual: 1,
        totalParcelas: 1,
        vencimento: normalizeLocalDate(r.dataDevolucaoPrevista, input.todayIso),
        valorOriginalCents: r.cobrancaDanosCents,
        valorPagoCents: Math.min(r.cobrancaDanosCents, danoPaid + (danoMeta?.valorPagoExtraCents ?? 0)),
        jurosPercentMes: 0,
        multaPercent: 0,
        statusOverride: danoMeta?.statusOverride,
        formaPagamento: danoMeta?.formaPagamento,
        contaId: danoMeta?.contaId ?? 'acc-banco',
        dataPagamento: danoMeta?.dataPagamento,
        comprovanteNome: danoMeta?.comprovanteNome,
        conciliado: danoMeta?.conciliado,
        manual: false,
      });
    }
  }

  for (const adt of input.addendums) {
    if (adt.diferencaCents <= 0) continue;
    const adtId = `rec-adt-${adt.id}`;
    const meta = input.linkedOverrides[adtId];
    const rental = rentalsById.get(adt.rentalId);
    const hasPaidOverride = hasAddendumPaymentOverride(meta);
    const hasRefundOverride = meta?.statusOverride === 'estornado';
    if (rental?.status === 'cancelada' && !hasPaidOverride && !hasRefundOverride) continue;
    const includedInRental = isAddendumIncludedInRental(adt, rental);

    // Se o aditivo já entrou no total da locação e não tem baixa/estorno separado no Financeiro,
    // evita duplicar o valor (ele já está representado em rec-sin / rec-sal).
    if (includedInRental && !hasPaidOverride && !hasRefundOverride) continue;

    items.push({
      id: adtId,
      codigo: adt.numero,
      origem: adt.tipo === 'prorrogar_devolucao' ? 'locacao_atraso' : 'locacao_aditivo',
      rentalId: adt.rentalId,
      rentalNumero: adt.rentalNumero,
      clienteNome: adt.clienteNome,
      descricao: `Aditivo ${adt.numero}: ${adt.descricao}`,
      parcelaAtual: 1,
      totalParcelas: 1,
      vencimento: normalizeLocalDate(adt.novaDataDevolucao ?? adt.criadoEm, input.todayIso),
      valorOriginalCents: adt.diferencaCents,
      valorPagoCents: Math.min(adt.diferencaCents, meta?.valorPagoExtraCents ?? 0),
      jurosPercentMes: 1,
      multaPercent: 2,
      statusOverride: meta?.statusOverride,
      formaPagamento: meta?.formaPagamento,
      contaId: meta?.contaId ?? 'acc-banco',
      dataPagamento: meta?.dataPagamento,
      comprovanteNome: meta?.comprovanteNome,
      conciliado: meta?.conciliado,
      manual: false,
    });
  }

  for (const sale of input.sales) {
    if (sale.status === 'estornada') continue;
    const fiadoTotal = sale.pagamentos
      .filter((p) => p.metodo === 'crediario')
      .reduce((s, p) => s + p.valorCents, 0);
    if (fiadoTotal <= 0) continue;
    const fiadoId = `rec-pdv-${sale.id}`;
    const meta = input.linkedOverrides[fiadoId];
    const saleDate = normalizeLocalDate(sale.dataHora, input.todayIso);
    items.push({
      id: fiadoId,
      codigo: sale.numero,
      origem: 'pdv_fiado',
      saleId: sale.id,
      clienteNome: sale.clienteNome || 'Cliente PDV',
      descricao: `Venda fiado PDV ${sale.numero}`,
      parcelaAtual: 1,
      totalParcelas: 1,
      vencimento: addDaysIso(saleDate, 15),
      valorOriginalCents: fiadoTotal,
      valorPagoCents: Math.min(fiadoTotal, meta?.valorPagoExtraCents ?? 0),
      jurosPercentMes: 2,
      multaPercent: 2,
      statusOverride: meta?.statusOverride,
      formaPagamento: meta?.formaPagamento,
      contaId: meta?.contaId ?? 'acc-caixa',
      dataPagamento: meta?.dataPagamento,
      comprovanteNome: meta?.comprovanteNome,
      conciliado: meta?.conciliado,
      manual: false,
    });
  }

  for (const m of input.manualReceivables) {
    items.push(m);
  }

  return items
    .map((item) => computeReceivableState(item, input.todayIso, input.rentalRules))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

export function buildAllPayables(
  payables: PayableItem[],
  todayIso: string
): ComputedPayable[] {
  return payables
    .map((p) => computePayableState(p, todayIso))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

function normalizePersonName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getSaleMonthPrefix(sale: PdvSale): string | null {
  if (sale.criadoEmIso) {
    const trimmed = sale.criadoEmIso.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed.slice(0, 7);
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
    }
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;
  }

  const raw = (sale.dataHora || '').trim();
  const isoMatch = raw.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;

  const brFullMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (brFullMatch) {
    return `${brFullMatch[3]}-${brFullMatch[2].padStart(2, '0')}`;
  }

  // Formato legado "DD/MM HH:mm" (sem ano): extrai o ano do número PDV-AAAA-XXXX
  const brShortMatch = raw.match(/^(\d{1,2})\/(\d{1,2})(?!\/)/);
  if (brShortMatch) {
    const yearMatch = (sale.numero || '').match(/PDV-(\d{4})-/i);
    if (yearMatch) {
      return `${yearMatch[1]}-${brShortMatch[2].padStart(2, '0')}`;
    }
  }

  return null;
}

function saleMatchesUser(sale: PdvSale, user: TeamUser): boolean {
  if (sale.vendedorId) {
    return sale.vendedorId === user.id;
  }
  const normalizedSeller = normalizePersonName(sale.vendedor || '');
  if (!normalizedSeller) return false;
  return (
    normalizedSeller === normalizePersonName(user.nome) ||
    (sale.vendedor || '').trim() === user.id
  );
}

function historyActorMatchesUser(usuario: string, user: TeamUser): boolean {
  const normalizedActor = normalizePersonName(usuario || '');
  if (!normalizedActor) return false;
  return normalizedActor === normalizePersonName(user.nome) || (usuario || '').trim() === user.id;
}

export function computeSellerCommissions(input: {
  monthPrefix: string;
  users: TeamUser[];
  sales: PdvSale[];
  rentals: RentalContract[];
  paidCommissions: CommissionPayout[];
}): CommissionPayout[] {
  if (!/^\d{4}-\d{2}$/.test(input.monthPrefix)) return [];
  const result: CommissionPayout[] = [];
  const includedUserIds = new Set<string>();
  const activeWithRate = input.users.filter((u) => u.ativo && u.comissaoPercent > 0);
  const monthSales = input.sales.filter(
    (s) => s.status === 'concluida' && getSaleMonthPrefix(s) === input.monthPrefix
  );
  const monthRentals = input.rentals.filter(
    (r) => r.status !== 'cancelada' && r.dataEvento.startsWith(input.monthPrefix)
  );
  const totalRentalPaidCents = monthRentals.reduce((s, r) => s + r.valorPagoCents, 0);

  for (const u of activeWithRate) {
    includedUserIds.add(u.id);
    const existingPaid = input.paidCommissions.find(
      (c) => c.userId === u.id && c.periodoMes === input.monthPrefix
    );

    // Não recalcula nem altera comissões já pagas.
    if (existingPaid && existingPaid.status === 'pago') {
      result.push({ ...existingPaid });
      continue;
    }

    const userPdvSales = monthSales
      .filter((s) => saleMatchesUser(s, u))
      .reduce((s, sale) => s + sale.totalCents, 0);

    // Atribui locações registradas pelo usuário (por ID ou nome completo) ou parcela proporcional no atendimento
    const userRentals = monthRentals
      .filter((r) => r.historico.some((h) => historyActorMatchesUser(h.usuario, u)))
      .reduce((s, r) => s + r.valorPagoCents, 0);

    const baseVendasCents =
      userPdvSales + (userRentals > 0 ? userRentals : u.papelId === 'atendimento' ? totalRentalPaidCents : 0);
    const comissaoCents = percentageOfCents(baseVendasCents, u.comissaoPercent);

    result.push({
      id: existingPaid?.id ?? `com-${u.id}-${input.monthPrefix}`,
      userId: u.id,
      userNome: u.nome,
      periodoMes: input.monthPrefix,
      baseVendasCents,
      percentual: u.comissaoPercent,
      comissaoCents,
      status: existingPaid?.status ?? 'pendente',
      dataPagamento: existingPaid?.dataPagamento,
      contaId: existingPaid?.contaId,
    });
  }

  // Preserva comissões já pagas do mês mesmo se o usuário tiver sido desativado ou ficado com taxa 0%.
  for (const paid of input.paidCommissions) {
    if (paid.periodoMes === input.monthPrefix && !includedUserIds.has(paid.userId)) {
      result.push({ ...paid });
    }
  }

  return result;
}

export interface FinanceStoreState extends PersistedFinanceState {
  receiveReceivable: (input: {
    receivable: ComputedReceivable;
    valorCents: Cents;
    metodo: FinancePaymentMethod;
    contaId: string;
    dataPagamento: string;
    comprovanteNome?: string;
    actorName: string;
    waiveLateFees?: boolean;
  }) => void;

  refundReceivable: (id: string, motivo: string, actorName: string) => void;

  createManualReceivables: (input: {
    clienteNome: string;
    clienteTelefone?: string;
    descricao: string;
    valorTotalCents: Cents;
    parcelas: number;
    primeiroVencimento: string;
    jurosPercentMes: number;
    multaPercent: number;
    contaId: string;
    actorName: string;
  }) => void;

  registerDepositAction: (input: {
    action: 'receber' | 'devolver' | 'reter_parcial' | 'reter_total';
    rentalId?: string;
    rentalNumero?: string;
    clienteNome?: string;
    depositId?: string;
    valorCents: Cents;
    motivo?: string;
    contaId: string;
    data?: string;
    actorName: string;
  }) => void;

  createPayable: (input: {
    supplierId?: string;
    supplierNome?: string;
    descricao: string;
    categoria: PayableCategory;
    centroCusto: CostCenter;
    vencimento: string;
    valorCents: Cents;
    recorrencia: RecurrenceMode;
    contaId: string;
    observacao?: string;
    actorName: string;
  }) => PayableItem;

  createCancellationRefundPayable: (input: {
    rentalId: string;
    rentalNumero: string;
    clienteNome: string;
    valorCents: Cents;
    motivo: string;
    vencimento?: string;
    actorName: string;
  }) => PayableItem | null;

  releaseDepositsForCancelledRental: (
    rentalId: string,
    rentalNumero: string,
    actorName: string
  ) => number;

  payPayable: (input: {
    payableId: string;
    valorCents: Cents;
    metodo: FinancePaymentMethod;
    contaId: string;
    dataPagamento: string;
    actorName: string;
  }) => void;

  refundPayable: (payableId: string, motivo: string, actorName: string) => void;

  saveSupplier: (supplier: Omit<Supplier, 'id'> & { id?: string }, actorName: string) => Supplier;
  toggleSupplierActive: (id: string) => void;

  saveAccount: (acc: Omit<FinancialAccount, 'id'> & { id?: string }, actorName: string) => void;
  toggleAccountActive: (id: string) => void;

  toggleReconcile: (kind: 'receber' | 'pagar', id: string, actorName: string) => void;
  importStatementText: (rawText: string) => number;
  markStatementReconciled: (lineId: string, docCodigo: string) => void;

  payCommission: (commission: CommissionPayout, contaId: string, actorName: string) => void;
  resetDemoFinance: () => void;
}

const initial = loadFinance();

export const useFinanceStore = create<FinanceStoreState>((set, get) => ({
  ...initial,

  receiveReceivable: (input) => {
    const {
      receivable,
      valorCents,
      metodo,
      contaId,
      dataPagamento,
      comprovanteNome,
      actorName,
      waiveLateFees,
    } = input;
    if (valorCents <= 0) return;

    assertDateInOpenMonth(dataPagamento, 'registrar baixa de recebimento');
    assertDateInOpenMonth(
      receivable.dataPagamento ?? receivable.vencimento,
      'baixar título de competência fechada'
    );

    const lateFeesCents = Math.max(0, receivable.multaCents + receivable.jurosCents);
    const shouldWaiveLateFees = Boolean(waiveLateFees && lateFeesCents > 0);
    if (shouldWaiveLateFees && !hasSensitivePermission('perdoarAtrasoOuDano')) {
      logPermissionDenial(
        'Perdoar multa ou juros no recebimento',
        `Título ${receivable.codigo} (${lateFeesCents} centavos) por ${actorName}`
      );
      throw new Error(
        'Seu perfil não possui permissão para perdoar multa ou juros de atraso.'
      );
    }

    const effectiveSettlementTarget = shouldWaiveLateFees
      ? Math.max(0, receivable.valorOriginalCents - receivable.valorPagoCents)
      : receivable.saldoAbertoCents;

    // Se for sinal/saldo/dano de locação, sincroniza diretamente no contrato da Locação
    if (
      receivable.rentalId &&
      (receivable.origem === 'locacao_sinal' ||
        receivable.origem === 'locacao_saldo' ||
        receivable.origem === 'locacao_dano')
    ) {
      const objetivo = receivable.origem === 'locacao_sinal' ? 'sinal' : 'saldo';
      useRentalsStore.getState().recordPayment(
        receivable.rentalId,
        [
          {
            data: dataPagamento,
            objetivo,
            metodo: mapFinanceToRentalMethod(metodo),
            valorCents,
            liquidoCents: valorCents,
            referencia:
              comprovanteNome ||
              (shouldWaiveLateFees
                ? 'Baixa pelo Financeiro (multa/juros perdoados)'
                : 'Baixa pelo Financeiro'),
          },
        ],
        actorName
      );
    }

    set((state) => {
      let next: PersistedFinanceState;
      if (receivable.manual) {
        const manualReceivables = state.manualReceivables.map((m) => {
          if (m.id !== receivable.id) return m;
          const totalPaid = m.valorPagoCents + valorCents;
          const fullyPaid = shouldWaiveLateFees
            ? totalPaid >= m.valorOriginalCents
            : totalPaid >= receivable.valorAtualizadoCents;
          return {
            ...m,
            valorPagoCents: Math.min(m.valorOriginalCents, totalPaid),
            statusOverride: fullyPaid ? ('pago' as const) : m.statusOverride,
            formaPagamento: metodo,
            contaId,
            dataPagamento,
            comprovanteNome: comprovanteNome ?? m.comprovanteNome,
          };
        });
        next = { ...state, manualReceivables };
      } else {
        const prevMeta = state.linkedOverrides[receivable.id] ?? {};
        const isDirectRental =
          receivable.origem === 'locacao_sinal' ||
          receivable.origem === 'locacao_saldo' ||
          receivable.origem === 'locacao_dano';
        const extra = isDirectRental ? 0 : (prevMeta.valorPagoExtraCents ?? 0) + valorCents;
        const fullyPaid = isDirectRental
          ? valorCents >= effectiveSettlementTarget
          : extra >= receivable.valorOriginalCents;
        next = {
          ...state,
          linkedOverrides: {
            ...state.linkedOverrides,
            [receivable.id]: {
              ...prevMeta,
              contaId,
              formaPagamento: metodo,
              dataPagamento,
              comprovanteNome: comprovanteNome ?? prevMeta.comprovanteNome,
              valorPagoExtraCents: extra,
              statusOverride: fullyPaid ? 'pago' : prevMeta.statusOverride,
            },
          },
        };
      }
      saveFinance(next);
      return next;
    });

    useAccessStore
      .getState()
      .logAudit(
        'Financeiro',
        'Baixa de recebimento',
        `${receivable.codigo} (${receivable.clienteNome}) · R$ ${(valorCents / 100).toFixed(2)} via ${metodo}`
      );
  },

  refundReceivable: (id, motivo, actorName) => {
    const stateSnapshot = get();
    const manualTarget = stateSnapshot.manualReceivables.find((m) => m.id === id);
    let targetDate = manualTarget ? (manualTarget.dataPagamento ?? manualTarget.vencimento) : undefined;
    if (!targetDate) {
      const computed = buildAllReceivables({
        rentals: useRentalsStore.getState().rentals,
        addendums: useAdvancedRentalsStore.getState().addendums,
        sales: usePdvStore.getState().sales,
        manualReceivables: stateSnapshot.manualReceivables,
        linkedOverrides: stateSnapshot.linkedOverrides,
        rentalRules: useAccessStore.getState().rentalRules,
        todayIso: todayLocal(),
      }).find((r) => r.id === id);
      targetDate =
        stateSnapshot.linkedOverrides[id]?.dataPagamento ??
        (computed ? (computed.dataPagamento ?? computed.vencimento) : undefined);
    }
    assertDateInOpenMonth(targetDate, 'estornar conta a receber');

    set((state) => {
      const isManual = state.manualReceivables.some((m) => m.id === id);
      const next: PersistedFinanceState = isManual
        ? {
            ...state,
            manualReceivables: state.manualReceivables.map((m) =>
              m.id === id ? { ...m, statusOverride: 'estornado', motivoEstorno: motivo } : m
            ),
          }
        : {
            ...state,
            linkedOverrides: {
              ...state.linkedOverrides,
              [id]: {
                ...(state.linkedOverrides[id] ?? {}),
                statusOverride: 'estornado',
                motivoEstorno: motivo,
              },
            },
          };
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', 'Estorno de conta a receber', `${id} por ${actorName} · Motivo: ${motivo}`);
  },

  createManualReceivables: (input) => {
    const count = Math.max(1, input.parcelas);
    for (let idx = 0; idx < count; idx += 1) {
      const venc = addMonthsIso(input.primeiroVencimento, idx);
      assertDateInOpenMonth(venc, 'criar conta a receber');
    }

    const base = Math.floor(input.valorTotalCents / count);
    const rem = input.valorTotalCents - base * count;
    const created: ReceivableItem[] = Array.from({ length: count }, (_, idx) => {
      const venc = addMonthsIso(input.primeiroVencimento, idx);
      return {
        id: `rec-man-${generateId().slice(0, 8)}`,
        codigo: `REC-2026-${String(Math.floor(1000 + Math.random() * 8999))}`,
        origem: 'manual',
        clienteNome: input.clienteNome,
        clienteTelefone: input.clienteTelefone,
        descricao:
          count > 1 ? `${input.descricao} (${idx + 1}/${count})` : input.descricao,
        parcelaAtual: idx + 1,
        totalParcelas: count,
        vencimento: venc,
        valorOriginalCents: idx === 0 ? base + rem : base,
        valorPagoCents: 0,
        jurosPercentMes: input.jurosPercentMes,
        multaPercent: input.multaPercent,
        contaId: input.contaId,
        manual: true,
      };
    });

    set((state) => {
      const next = {
        ...state,
        manualReceivables: [...created, ...state.manualReceivables],
      };
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', 'Conta a receber criada', `${input.clienteNome} · ${count} parcela(s) por ${input.actorName}`);
  },

  registerDepositAction: (input) => {
    const actionDate = input.data ? normalizeLocalDate(input.data) : todayLocal();
    if (input.action === 'receber') {
      assertDateInOpenMonth(actionDate, 'registrar recebimento de caução');
    } else if (input.depositId) {
      const existing = get().deposits.find((d) => d.id === input.depositId);
      if (existing) {
        assertDateInOpenMonth(
          existing.dataEncerramento ?? existing.dataRecebimento,
          'alterar caução de mês fechado'
        );
      }
      assertDateInOpenMonth(actionDate, 'encerrar caução nesta competência');
    }

    set((state) => {
      let deposits = [...state.deposits];
      if (input.action === 'receber') {
        deposits = [
          {
            id: `cau-${generateId().slice(0, 8)}`,
            rentalId: input.rentalId ?? `loc-avulsa-${generateId().slice(0, 4)}`,
            rentalNumero: input.rentalNumero ?? 'AVULSO',
            clienteNome: input.clienteNome ?? 'Cliente',
            valorCents: input.valorCents,
            dataRecebimento: actionDate,
            status: 'retido',
            valorDevolvidoCents: 0,
            valorRetidoCents: 0,
            contaId: input.contaId,
          },
          ...deposits,
        ];
      } else if (input.depositId) {
        deposits = deposits.map((d) => {
          if (d.id !== input.depositId) return d;
          if (input.action === 'devolver') {
            return {
              ...d,
              status: 'devolvido',
              valorDevolvidoCents: d.valorCents,
              valorRetidoCents: 0,
              dataEncerramento: actionDate,
            };
          }
          if (input.action === 'reter_total') {
            return {
              ...d,
              status: 'retido_total',
              valorDevolvidoCents: 0,
              valorRetidoCents: d.valorCents,
              motivoRetencao: input.motivo || 'Retenção total por avaria/atraso',
              dataEncerramento: actionDate,
            };
          }
          const retido = Math.min(d.valorCents, Math.max(0, input.valorCents));
          return {
            ...d,
            status: 'retido_parcial',
            valorRetidoCents: retido,
            valorDevolvidoCents: Math.max(0, d.valorCents - retido),
            motivoRetencao: input.motivo || 'Retenção parcial por dano',
            dataEncerramento: actionDate,
          };
        });
      }
      const next = { ...state, deposits };
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', `Caução: ${input.action}`, `${input.rentalNumero ?? input.depositId} · por ${input.actorName}`);
  },

  createPayable: (input) => {
    assertDateInOpenMonth(input.vencimento, 'criar conta a pagar');

    const item: PayableItem = {
      id: `pag-${generateId().slice(0, 8)}`,
      codigo: `PAG-2026-${String(Math.floor(1000 + Math.random() * 8999))}`,
      supplierId: input.supplierId,
      supplierNome: input.supplierNome,
      descricao: input.descricao,
      categoria: input.categoria,
      centroCusto: input.centroCusto,
      vencimento: input.vencimento,
      valorCents: input.valorCents,
      valorPagoCents: 0,
      recorrencia: input.recorrencia,
      contaId: input.contaId,
      observacao: input.observacao,
    };
    set((state) => {
      const next = { ...state, payables: [item, ...state.payables] };
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', 'Conta a pagar criada', `${item.descricao} (${item.centroCusto}) por ${input.actorName}`);
    return item;
  },

  createCancellationRefundPayable: (input) => {
    if (input.valorCents <= 0) return null;
    const marker = `[REEMBOLSO:${input.rentalId}]`;
    const existing = get().payables.find((p) => p.observacao?.includes(marker));
    if (existing) return existing;

    const accounts = get().accounts;
    const contaId =
      accounts.find((a) => a.id === 'acc-banco' && a.ativo)?.id ??
      accounts.find((a) => a.ativo)?.id ??
      accounts[0]?.id ??
      'acc-banco';

    return get().createPayable({
      descricao: `Reembolso cancelamento ${input.rentalNumero} · ${input.clienteNome}`,
      categoria: 'Outros',
      centroCusto: 'Administrativo',
      vencimento: input.vencimento ?? todayLocal(),
      valorCents: input.valorCents,
      recorrencia: 'unica',
      contaId,
      observacao: `${marker} Motivo: ${input.motivo.trim()}`,
      actorName: input.actorName,
    });
  },

  releaseDepositsForCancelledRental: (rentalId, rentalNumero, actorName) => {
    const today = todayLocal();
    const matching = get().deposits.filter(
      (d) =>
        d.status === 'retido' &&
        (d.rentalId === rentalId || d.rentalNumero === rentalNumero)
    );
    if (matching.length > 0) {
      assertDateInOpenMonth(today, 'liberar caução por cancelamento');
      for (const dep of matching) {
        assertDateInOpenMonth(dep.dataRecebimento, 'alterar caução de competência fechada');
      }
    }

    let updatedCount = 0;
    set((state) => {
      const deposits = state.deposits.map((d) => {
        if (
          d.status !== 'retido' ||
          (d.rentalId !== rentalId && d.rentalNumero !== rentalNumero)
        ) {
          return d;
        }
        updatedCount += 1;
        return {
          ...d,
          status: 'devolvido' as const,
          valorDevolvidoCents: d.valorCents,
          valorRetidoCents: 0,
          motivoRetencao: `Devolvida por cancelamento da locação ${rentalNumero}`,
          dataEncerramento: today,
        };
      });
      if (updatedCount === 0) return state;
      const next = { ...state, deposits };
      saveFinance(next);
      return next;
    });
    if (updatedCount > 0) {
      useAccessStore
        .getState()
        .logAudit(
          'Financeiro',
          'Caução liberada por cancelamento',
          `${rentalNumero} · ${updatedCount} registro(s) por ${actorName}`
        );
    }
    return updatedCount;
  },

  payPayable: (input) => {
    const current = get().payables.find((p) => p.id === input.payableId);
    if (!current || input.valorCents <= 0) return;

    assertDateInOpenMonth(input.dataPagamento, 'registrar pagamento de conta a pagar');
    assertDateInOpenMonth(
      current.dataPagamento ?? current.vencimento,
      'baixar conta a pagar de competência fechada'
    );

    const nextPaidTotal = Math.min(current.valorCents, current.valorPagoCents + input.valorCents);
    if (nextPaidTotal >= current.valorCents && current.recorrencia !== 'unica') {
      const nextVenc =
        current.recorrencia === 'mensal'
          ? addMonthsIso(current.vencimento, 1)
          : addDaysIso(current.vencimento, 7);
      assertDateInOpenMonth(nextVenc, 'gerar próxima parcela recorrente em competência fechada');
    }

    set((state) => {
      let extraNext: PayableItem | null = null;
      const updatedPayables = state.payables.map((p) => {
        if (p.id !== input.payableId) return p;
        const paidTotal = Math.min(p.valorCents, p.valorPagoCents + input.valorCents);
        const fullyPaid = paidTotal >= p.valorCents;
        if (fullyPaid && p.recorrencia !== 'unica') {
          const nextVenc =
            p.recorrencia === 'mensal'
              ? addMonthsIso(p.vencimento, 1)
              : addDaysIso(p.vencimento, 7);
          extraNext = {
            ...p,
            id: `pag-${generateId().slice(0, 8)}`,
            codigo: `PAG-2026-${String(Math.floor(1000 + Math.random() * 8999))}`,
            vencimento: nextVenc,
            valorPagoCents: 0,
            statusOverride: undefined,
            dataPagamento: undefined,
            conciliado: false,
          };
        }
        return {
          ...p,
          valorPagoCents: paidTotal,
          statusOverride: fullyPaid ? ('pago' as const) : p.statusOverride,
          formaPagamento: input.metodo,
          contaId: input.contaId,
          dataPagamento: input.dataPagamento,
        };
      });

      const next = {
        ...state,
        payables: extraNext ? [extraNext, ...updatedPayables] : updatedPayables,
      };
      saveFinance(next);
      return next;
    });

    useAccessStore
      .getState()
      .logAudit(
        'Financeiro',
        'Pagamento de despesa',
        `${current.codigo} (${current.descricao}) · R$ ${(input.valorCents / 100).toFixed(2)} por ${input.actorName}`
      );
  },

  refundPayable: (payableId, motivo, actorName) => {
    const current = get().payables.find((p) => p.id === payableId);
    if (current) {
      assertDateInOpenMonth(
        current.dataPagamento ?? current.vencimento,
        'estornar conta a pagar'
      );
    }

    set((state) => {
      const next = {
        ...state,
        payables: state.payables.map((p) =>
          p.id === payableId ? { ...p, statusOverride: 'estornado' as const, motivoEstorno: motivo } : p
        ),
      };
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', 'Estorno de conta a pagar', `${payableId} por ${actorName} · ${motivo}`);
  },

  saveSupplier: (supplier, actorName) => {
    const saved: Supplier = {
      ...supplier,
      id: supplier.id ?? `forn-${generateId().slice(0, 6)}`,
    };
    set((state) => {
      const exists = state.suppliers.some((s) => s.id === saved.id);
      const suppliers = exists
        ? state.suppliers.map((s) => (s.id === saved.id ? saved : s))
        : [saved, ...state.suppliers];
      const next = { ...state, suppliers };
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', 'Cadastro de fornecedor', `${saved.nome} por ${actorName}`);
    return saved;
  },

  toggleSupplierActive: (id) => {
    set((state) => {
      const next = {
        ...state,
        suppliers: state.suppliers.map((s) => (s.id === id ? { ...s, ativo: !s.ativo } : s)),
      };
      saveFinance(next);
      return next;
    });
  },

  saveAccount: (acc, actorName) => {
    const saved: FinancialAccount = {
      ...acc,
      id: acc.id ?? `acc-${generateId().slice(0, 6)}`,
    };
    set((state) => {
      const exists = state.accounts.some((a) => a.id === saved.id);
      const accounts = exists
        ? state.accounts.map((a) => (a.id === saved.id ? saved : a))
        : [...state.accounts, saved];
      const next = { ...state, accounts };
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', 'Conta financeira salva', `${saved.nome} por ${actorName}`);
  },

  toggleAccountActive: (id) => {
    set((state) => {
      const next = {
        ...state,
        accounts: state.accounts.map((a) => (a.id === id ? { ...a, ativo: !a.ativo } : a)),
      };
      saveFinance(next);
      return next;
    });
  },

  toggleReconcile: (kind, id, actorName) => {
    const stateSnapshot = get();
    if (kind === 'pagar') {
      const payable = stateSnapshot.payables.find((p) => p.id === id);
      if (payable) {
        assertDateInOpenMonth(
          payable.dataPagamento ?? payable.vencimento,
          'alterar conciliação bancária de lançamento'
        );
      }
    } else {
      const manual = stateSnapshot.manualReceivables.find((m) => m.id === id);
      let targetDate = manual ? (manual.dataPagamento ?? manual.vencimento) : undefined;
      if (!targetDate) {
        const computed = buildAllReceivables({
          rentals: useRentalsStore.getState().rentals,
          addendums: useAdvancedRentalsStore.getState().addendums,
          sales: usePdvStore.getState().sales,
          manualReceivables: stateSnapshot.manualReceivables,
          linkedOverrides: stateSnapshot.linkedOverrides,
          rentalRules: useAccessStore.getState().rentalRules,
          todayIso: todayLocal(),
        }).find((r) => r.id === id);
        targetDate =
          stateSnapshot.linkedOverrides[id]?.dataPagamento ??
          (computed ? (computed.dataPagamento ?? computed.vencimento) : undefined);
      }
      assertDateInOpenMonth(targetDate, 'alterar conciliação bancária de lançamento');
    }

    set((state) => {
      let next: PersistedFinanceState;
      if (kind === 'pagar') {
        next = {
          ...state,
          payables: state.payables.map((p) =>
            p.id === id ? { ...p, conciliado: !p.conciliado } : p
          ),
        };
      } else {
        const isManual = state.manualReceivables.some((m) => m.id === id);
        if (isManual) {
          next = {
            ...state,
            manualReceivables: state.manualReceivables.map((m) =>
              m.id === id ? { ...m, conciliado: !m.conciliado } : m
            ),
          };
        } else {
          const prev = state.linkedOverrides[id] ?? {};
          next = {
            ...state,
            linkedOverrides: {
              ...state.linkedOverrides,
              [id]: { ...prev, conciliado: !prev.conciliado },
            },
          };
        }
      }
      saveFinance(next);
      return next;
    });
    useAccessStore
      .getState()
      .logAudit('Financeiro', 'Conciliação bancária', `${kind}:${id} por ${actorName}`);
  },

  importStatementText: (rawText) => {
    // Parse offline OFX / CSV lines into statementLines
    const trimmed = rawText.trim();
    if (!trimmed) return 0;
    const lines: BankStatementLine[] = [];
    if (trimmed.includes('<STMTTRN>') || trimmed.includes('<OFX>')) {
      trimmed
        .split('<STMTTRN>')
        .slice(1)
        .forEach((blk, idx) => {
          const dt = blk.match(/<DTPOSTED>(\d{8})/);
          const amt = blk.match(/<TRNAMT>([-+]?\d+(?:[.,]\d+)?)/);
          const memo = blk.match(/<MEMO>([^<\r\n]+)/) ?? blk.match(/<NAME>([^<\r\n]+)/);
          if (!dt || !amt) return;
          const d = dt[1];
          const val = Number(amt[1].replace(',', '.'));
          if (!Number.isFinite(val) || val === 0) return;
          const cents = Math.round(Math.abs(val) * 100);
          lines.push({
            id: `stmt-${generateId().slice(0, 6)}-${idx}`,
            data: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
            descricao: (memo?.[1] ?? 'Extrato OFX').trim(),
            valorCents: val < 0 ? -cents : cents,
            tipo: val < 0 ? 'saida' : 'entrada',
          });
        });
    } else {
      trimmed
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .forEach((row, idx) => {
          const cols = row.includes(';') ? row.split(';') : row.split(',');
          if (cols.length < 3) return;
          const rawD = cols[0].trim().replace(/['"]/g, '');
          if (/data|date/i.test(rawD)) return;
          const iso = /^\d{2}\/\d{2}\/\d{4}$/.test(rawD)
            ? `${rawD.slice(6, 10)}-${rawD.slice(3, 5)}-${rawD.slice(0, 2)}`
            : rawD;
          const rawV = cols[2].trim().replace(/['"R$\s]/g, '');
          const num = Number(rawV.includes(',') ? rawV.replace(/\./g, '').replace(',', '.') : rawV);
          if (!Number.isFinite(num) || num === 0) return;
          const cents = Math.round(Math.abs(num) * 100);
          lines.push({
            id: `stmt-${generateId().slice(0, 6)}-${idx}`,
            data: iso,
            descricao: cols[1].trim().replace(/['"]/g, '') || 'Lançamento CSV',
            valorCents: num < 0 ? -cents : cents,
            tipo: num < 0 ? 'saida' : 'entrada',
          });
        });
    }

    set((state) => {
      const next = { ...state, statementLines: [...lines, ...state.statementLines].slice(0, 120) };
      saveFinance(next);
      return next;
    });
    return lines.length;
  },

  markStatementReconciled: (lineId, docCodigo) => {
    const line = get().statementLines.find((l) => l.id === lineId);
    if (line) {
      assertDateInOpenMonth(line.data, 'conciliar linha de extrato');
    }

    set((state) => {
      const next = {
        ...state,
        statementLines: state.statementLines.map((l) =>
          l.id === lineId ? { ...l, conciliadoComCodigo: docCodigo } : l
        ),
      };
      saveFinance(next);
      return next;
    });
  },

  payCommission: (commission, contaId, actorName) => {
    if (commission.comissaoCents <= 0) return;
    const alreadyPaid = get().paidCommissions.some(
      (c) =>
        c.userId === commission.userId &&
        c.periodoMes === commission.periodoMes &&
        c.status === 'pago'
    );
    if (alreadyPaid) return;
    const today = todayLocal();
    assertDateInOpenMonth(commission.periodoMes, 'pagar comissão de competência fechada');
    assertDateInOpenMonth(today, 'registrar pagamento de comissão na data de hoje');

    set((state) => {
      const paidEntry: CommissionPayout = {
        ...commission,
        status: 'pago',
        dataPagamento: today,
        contaId,
      };
      const existingIdx = state.paidCommissions.findIndex(
        (c) => c.userId === commission.userId && c.periodoMes === commission.periodoMes
      );
      const paidCommissions =
        existingIdx >= 0
          ? state.paidCommissions.map((c, i) => (i === existingIdx ? paidEntry : c))
          : [paidEntry, ...state.paidCommissions];

      const commissionPayable: PayableItem = {
        id: `pag-com-${generateId().slice(0, 6)}`,
        codigo: `COM-${commission.periodoMes.replace('-', '')}`,
        descricao: `Comissão ${commission.userNome} (${commission.percentual}%)`,
        categoria: 'Salários',
        centroCusto: 'Pessoal',
        vencimento: today,
        valorCents: commission.comissaoCents,
        valorPagoCents: commission.comissaoCents,
        statusOverride: 'pago',
        recorrencia: 'unica',
        formaPagamento: 'pix',
        contaId,
        dataPagamento: today,
      };

      const next = {
        ...state,
        paidCommissions,
        payables: [commissionPayable, ...state.payables],
      };
      saveFinance(next);
      return next;
    });

    useAccessStore
      .getState()
      .logAudit(
        'Financeiro',
        'Pagamento de comissão',
        `${commission.userNome} (${commission.periodoMes}) · R$ ${(commission.comissaoCents / 100).toFixed(2)} por ${actorName}`
      );
  },

  resetDemoFinance: () => {
    const reset: PersistedFinanceState = {
      accounts: DEFAULT_FINANCIAL_ACCOUNTS,
      suppliers: DEFAULT_SUPPLIERS,
      manualReceivables: DEFAULT_MANUAL_RECEIVABLES,
      linkedOverrides: {},
      deposits: DEFAULT_DEPOSITS,
      payables: DEFAULT_PAYABLES,
      paidCommissions: [],
      statementLines: [],
    };
    saveFinance(reset);
    set(reset);
  },
}));

/** Helper rápido para calcular dias de atraso sem duplicar lógica nas views */
export function getReceivableOverdueDays(vencimento: string, todayIso: string): number {
  return Math.max(0, diffDaysLocal(normalizeLocalDate(vencimento, todayIso), normalizeLocalDate(todayIso)));
}

registerStoreRehydrator(STORAGE_KEY, () => {
  useFinanceStore.setState(loadFinance());
});
