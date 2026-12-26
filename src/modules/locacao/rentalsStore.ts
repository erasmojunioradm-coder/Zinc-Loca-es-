import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { generateId } from '../../shared/utils/codes';
import { nextYearlySequentialCode } from '../../shared/utils/sequence';
import {
  isArrayValue,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { addDaysLocal, diffDaysLocal, todayLocal, type LocalDate } from '../../shared/utils/dates';
import { useAccessStore } from '../acesso/accessStore';
import {
  computeSuggestedReturnDate,
  hasSensitivePermission,
  logPermissionDenial,
  validateDiscount,
} from '../acesso/permissions';
import type { RentalRules } from '../acesso/types';
import { useStockStore } from '../estoque/stockStore';
import { formatBRL } from '../../shared/utils/money';
import { useCatalogStore } from '../catalogo/catalogStore';
import type { CatalogItem } from '../catalogo/types';
import { isSha256Hex, sha256HexSync } from '../contratos/contractHash';
import { validateCouponForRental } from '../fidelizacao/loyaltyEngine';
import { useLoyaltyStore } from '../fidelizacao/loyaltyStore';
import {
  assertDateInOpenMonth,
  checkDateInOpenMonth,
} from '../financeiro/accountantStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import type { ThemeKit } from '../kits_galeria/types';
import { computeTieredCancellation } from './advanced/advancedCalculations';
import type { OptionHold } from './advanced/types';
import { DEFAULT_RENTALS } from './defaults';
import {
  getRegisteredOptionHolds,
  validateRentalStockAvailability,
} from './rentalAvailabilityEngine';
import type {
  PaymentEntry,
  RentalContract,
  RentalItemLine,
  RentalStatus,
  ReturnDamagePhoto,
} from './types';

const STORAGE_KEY = STORAGE_KEYS.locacoes;

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadRentals(): RentalContract[] {
  const res = safeReadJson(STORAGE_KEY, (val): val is RentalContract[] => isArrayValue(val));
  if (res.status === 'corrupted') return [];
  if (res.status === 'ok') return res.value;
  return DEFAULT_RENTALS;
}

function saveRentals(rentals: RentalContract[]): void {
  safeWriteJson(STORAGE_KEY, rentals);
}

function nextRentalNumber(rentals: RentalContract[]): string {
  return nextYearlySequentialCode(
    'LOC',
    rentals.map((r) => r.numero),
    { minSequence: 159, minSequenceYear: 2026 }
  );
}

export interface ReturnConferenceEntry {
  lineId: string;
  okQty: number;
  brokenQty: number;
  lostQty: number;
}

export interface ReturnValidationResult {
  ok: boolean;
  error?: string;
  itemErrors: Record<string, string>;
}

export const KIT_RETURN_LINE_SEP = '::kit::';

export interface CheckoutEligibility {
  contractSigned: boolean;
  signalRequiredCents: number;
  paidCents: number;
  signalMet: boolean;
  requiresException: boolean;
  reasons: string[];
}

export function evaluateCheckoutEligibility(rental: RentalContract): CheckoutEligibility {
  const contractSigned = Boolean(rental.contratoAssinado);
  const effectiveTotal = Math.max(0, rental.totalCents);
  const signalRequiredCents =
    effectiveTotal === 0
      ? 0
      : Math.min(Math.max(0, rental.sinalSugeridoCents), effectiveTotal);
  const paidCents = Math.max(0, rental.valorPagoCents);
  const signalMet =
    signalRequiredCents === 0 ||
    rental.saldoCents <= 0 ||
    paidCents >= signalRequiredCents;

  const reasons: string[] = [];
  if (!contractSigned) {
    reasons.push('contrato ainda não assinado');
  }
  if (!signalMet) {
    reasons.push(
      `sinal mínimo não atingido (pago ${formatBRL(paidCents)} de ${formatBRL(signalRequiredCents)} exigidos)`
    );
  }

  return {
    contractSigned,
    signalRequiredCents,
    paidCents,
    signalMet,
    requiresException: !contractSigned || !signalMet,
    reasons,
  };
}

export function getReturnLineLimit(line: RentalContract['itens'][number]): number {
  return line.checkedOutQty > 0 ? line.checkedOutQty : line.quantidade;
}

/**
 * Expande linhas do tipo "kit" em seus componentes reais para conferência de devolução
 * (danos, perdas e manutenção por peça), mantendo linhas avulsas intactas.
 * Se um kit não for encontrado no cadastro atual ou não tiver itens, mantém a linha do kit.
 */
export function getReturnConferenceLines(
  rental: RentalContract,
  kits: ThemeKit[] = [],
  catalog: CatalogItem[] = []
): RentalItemLine[] {
  const result: RentalItemLine[] = [];

  for (const line of rental.itens) {
    if (line.tipo !== 'kit') {
      result.push(line);
      continue;
    }

    const kit = kits.find((k) => k.id === line.productId);
    if (!kit || kit.itens.length === 0) {
      result.push(line);
      continue;
    }

    const aggregated = new Map<string, number>();
    for (const entry of kit.itens) {
      if (!Number.isFinite(entry.quantidade) || entry.quantidade <= 0) continue;
      aggregated.set(entry.productId, (aggregated.get(entry.productId) ?? 0) + entry.quantidade);
    }

    if (aggregated.size === 0) {
      result.push(line);
      continue;
    }

    const kitMaxQty = getReturnLineLimit(line);
    for (const [productId, qtyPerKit] of aggregated.entries()) {
      const prod = catalog.find((p) => p.id === productId);
      result.push({
        id: `${line.id}${KIT_RETURN_LINE_SEP}${productId}`,
        productId,
        codigo: prod?.codigo ?? line.codigo,
        nome: `${prod?.nome ?? productId} (do kit ${line.nome})`,
        tipo: prod?.tipo === 'servico' ? 'servico' : 'produto',
        quantidade: qtyPerKit * line.quantidade,
        valorUnitarioCents: prod?.valorLocacaoCents ?? 0,
        valorReposicaoCents: prod?.valorReposicaoCents ?? 0,
        checkedOutQty: qtyPerKit * kitMaxQty,
        returnedOkQty: 0,
        returnedBrokenQty: 0,
        returnedLostQty: 0,
      });
    }
  }

  return result;
}

export function validateReturnConference(
  rental: RentalContract,
  conference: ReturnConferenceEntry[],
  options?: { kits?: ThemeKit[]; catalog?: CatalogItem[] }
): ReturnValidationResult {
  const itemErrors: Record<string, string> = {};

  if (rental.status === 'devolvida' || rental.status === 'finalizada') {
    return {
      ok: false,
      error: 'A devolução desta locação já foi registrada anteriormente.',
      itemErrors,
    };
  }
  if (rental.status === 'cancelada') {
    return {
      ok: false,
      error: 'Não é possível registrar devolução de uma locação cancelada.',
      itemErrors,
    };
  }

  const expandedLines = getReturnConferenceLines(
    rental,
    options?.kits ?? [],
    options?.catalog ?? []
  );
  const validLinesById = new Map<string, RentalItemLine>();
  for (const line of rental.itens) {
    validLinesById.set(line.id, line);
  }
  for (const line of expandedLines) {
    validLinesById.set(line.id, line);
  }

  const seenLineIds = new Set<string>();
  const parentKitModes = new Map<string, 'whole' | 'expanded'>();

  for (const conf of conference) {
    const line = validLinesById.get(conf.lineId);
    if (!line) {
      return {
        ok: false,
        error: 'Item inválido na conferência de devolução.',
        itemErrors,
      };
    }

    if (seenLineIds.has(conf.lineId)) {
      itemErrors[line.id] = 'Item informado mais de uma vez na conferência.';
      continue;
    }
    seenLineIds.add(conf.lineId);

    const sepIdx = conf.lineId.indexOf(KIT_RETURN_LINE_SEP);
    if (sepIdx >= 0) {
      const parentId = conf.lineId.slice(0, sepIdx);
      if (parentKitModes.get(parentId) === 'whole') {
        itemErrors[line.id] = 'Não misture conferência do kit inteiro com peças do mesmo kit.';
        continue;
      }
      parentKitModes.set(parentId, 'expanded');
    } else if (line.tipo === 'kit') {
      if (parentKitModes.get(line.id) === 'expanded') {
        itemErrors[line.id] = 'Não misture conferência do kit inteiro com peças do mesmo kit.';
        continue;
      }
      parentKitModes.set(line.id, 'whole');
    }

    const maxQty = getReturnLineLimit(line);
    const values = [conf.okQty, conf.brokenQty, conf.lostQty];
    if (values.some((v) => !Number.isFinite(v) || !Number.isInteger(v) || v < 0)) {
      itemErrors[line.id] = 'Use apenas números inteiros iguais ou maiores que zero.';
      continue;
    }

    const sum = conf.okQty + conf.brokenQty + conf.lostQty;
    if (sum > maxQty) {
      itemErrors[line.id] = `A soma (${sum}) ultrapassa a quantidade retirada (${maxQty}).`;
    }
  }

  const firstError = Object.values(itemErrors)[0];
  if (firstError) {
    return {
      ok: false,
      error: firstError,
      itemErrors,
    };
  }

  return { ok: true, itemErrors };
}

function nowStamp(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface RentalsStoreState {
  rentals: RentalContract[];

  createRental: (
    input: Omit<
      RentalContract,
      'id' | 'numero' | 'historico' | 'criadoEm' | 'atualizadoEm' | 'demonstracao'
    >,
    actorName: string,
    options?: CreateRentalOptions
  ) => RentalContract;

  duplicateRental: (id: string, actorName: string) => RentalContract | null;
  advanceStatus: (id: string, nextStatus: RentalStatus, actorName: string, note?: string) => void;

  recordPayment: (
    rentalId: string,
    entries: Array<Omit<PaymentEntry, 'id'>>,
    actorName: string
  ) => void;

  performCheckout: (
    rentalId: string,
    recebedorNome: string,
    excecaoSemSinal: boolean,
    actorName: string
  ) => void;

  performReturn: (
    rentalId: string,
    conference: ReturnConferenceEntry[],
    justificativaDanos: string,
    actorName: string,
    options?: {
      kits?: ThemeKit[];
      catalog?: CatalogItem[];
      waiveDamages?: boolean;
      damagePhotos?: ReturnDamagePhoto[];
    }
  ) => { ok: boolean; error?: string; totalDamagesCents: number };

  rescheduleRentalFromAgenda: (
    rentalId: string,
    newEventDate: LocalDate,
    actorName: string
  ) => { ok: boolean; error?: string; rental?: RentalContract };

  signRentalContract: (
    rentalId: string,
    assinaturaCliente: string,
    assinaturaEmpresa: string,
    actorName: string,
    options?: { hashSha256?: string }
  ) => void;

  applyAddendumUpdate: (input: {
    rentalId: string;
    diferencaCents: number;
    novaDataDevolucao?: string;
    novoLocalEvento?: string;
    addedItem?: {
      productId: string;
      codigo: string;
      nome: string;
      quantidade: number;
      valorUnitarioCents: number;
      valorReposicaoCents: number;
    };
    acao: string;
    detalhe: string;
    actorName: string;
  }) => void;

  cancelRental: (
    rentalId: string,
    motivo: string,
    actorName: string,
    options?: {
      rules?: RentalRules;
      todayIso?: string;
      canCancelSigned?: boolean;
    }
  ) => { ok: boolean; error?: string; summary?: RentalCancellationSummary };

  resetDemoRentals: () => void;
}

export const CANCELABLE_RENTAL_STATUSES: RentalStatus[] = [
  'rascunho',
  'aguardando_sinal',
  'confirmada',
  'em_separacao',
  'pronta',
];

export interface RentalCancellationSummary {
  daysBeforeEvent: number;
  faixaLabel: string;
  retencaoPercent: number;
  pagoLocacaoCents: number;
  caucaoPagaCents: number;
  sinalBaseCents: number;
  excedenteLocacaoCents: number;
  retencaoCents: number;
  reembolsoLocacaoCents: number;
  reembolsoTotalCents: number;
}

/**
 * Calcula retenção e reembolso de cancelamento de locação:
 * - Aplica a faixa de retenção apenas sobre o sinal (até sinalSugeridoCents).
 * - Qualquer valor pago acima do sinal é reembolsado integralmente.
 * - Caução (objetivo === 'caucao') é sempre devolvida integralmente.
 */
export function computeRentalCancellationSummary(
  rental: RentalContract,
  rules: RentalRules,
  todayIso: string = todayLocal()
): RentalCancellationSummary {
  const daysBeforeEvent = diffDaysLocal(todayIso, rental.dataEvento);
  const hasPayments = rental.pagamentos.length > 0;
  const pagoLocacaoCents = hasPayments
    ? rental.pagamentos
        .filter((p) => p.objetivo !== 'caucao')
        .reduce((sum, p) => sum + Math.max(0, p.valorCents), 0)
    : Math.max(0, rental.valorPagoCents);
  const caucaoPagaCents = rental.pagamentos
    .filter((p) => p.objetivo === 'caucao')
    .reduce((sum, p) => sum + Math.max(0, p.valorCents), 0);

  const sinalBaseCents = Math.min(pagoLocacaoCents, Math.max(0, rental.sinalSugeridoCents));
  const excedenteLocacaoCents = Math.max(0, pagoLocacaoCents - sinalBaseCents);

  const tiered = computeTieredCancellation(sinalBaseCents, daysBeforeEvent, rules);
  const retencaoCents = tiered.retencaoCents;
  const reembolsoLocacaoCents = tiered.reembolsoCents + excedenteLocacaoCents;
  const reembolsoTotalCents = reembolsoLocacaoCents + caucaoPagaCents;

  return {
    daysBeforeEvent,
    faixaLabel: tiered.faixaLabel,
    retencaoPercent: tiered.retencaoPercent,
    pagoLocacaoCents,
    caucaoPagaCents,
    sinalBaseCents,
    excedenteLocacaoCents,
    retencaoCents,
    reembolsoLocacaoCents,
    reembolsoTotalCents,
  };
}

export interface CreateRentalOptions {
  allowStockConflict?: boolean;
  conflictReason?: string;
  ignoreQuoteId?: string;
  ignoreHoldIds?: string[];
  optionHolds?: OptionHold[];
  todayIso?: string;
  nowIso?: string;
}

export function canCurrentUserCancelSignedContract(): boolean {
  return hasSensitivePermission('cancelarContratoAssinado');
}

export function isCurrentUserAdmin(): boolean {
  const access = useAccessStore.getState();
  const user = access.users.find((u) => u.id === access.currentUserId);
  return user?.papelId === 'admin';
}

export function validateRentalDates(
  dataRetirada: string,
  dataEvento: string,
  dataDevolucao: string
): string | null {
  if (dataRetirada && dataDevolucao && dataDevolucao < dataRetirada) {
    return 'A data de devolução não pode ser anterior à data de retirada.';
  }
  if (dataRetirada && dataEvento && dataEvento < dataRetirada) {
    return 'A data do evento não pode ser anterior à data de retirada.';
  }
  if (dataEvento && dataDevolucao && dataDevolucao < dataEvento) {
    return 'A data de devolução não pode ser anterior à data do evento.';
  }
  return null;
}

export const useRentalsStore = create<RentalsStoreState>((set, get) => ({
  rentals: loadRentals(),

  createRental: (input, actorName, options) => {
    const dateError = validateRentalDates(
      input.dataRetirada,
      input.dataEvento,
      input.dataDevolucaoPrevista
    );
    if (dateError) {
      throw new Error(dateError);
    }

    if (input.status !== 'cancelada') {
      const creationDate = options?.todayIso ?? todayLocal();
      assertDateInOpenMonth(creationDate, 'criar locação nesta competência');
      if (input.saldoCents > 0 && input.vencimentoSaldo) {
        assertDateInOpenMonth(
          input.vencimentoSaldo,
          'lançar locação com vencimento do saldo em mês fechado'
        );
      }
      for (const pg of input.pagamentos) {
        assertDateInOpenMonth(pg.data, 'registrar pagamento inicial em mês fechado');
      }
    }

    // 1. Validação da permissão sensível maxDescontoPercent
    const baseSubtotalCents =
      input.itens.reduce((sum, item) => sum + item.valorUnitarioCents * item.quantidade, 0) ||
      input.subtotalCents;
    const discountCheck = validateDiscount(input.descontoCents, baseSubtotalCents);
    if (!discountCheck.ok) {
      logPermissionDenial(
        'Desconto em locação',
        discountCheck.error ?? 'Desconto acima do limite permitido'
      );
      throw new Error(discountCheck.error);
    }

    // 1b. Validação real de cupom de fidelização quando informado
    const normalizedCouponCode = input.cupomCodigo
      ? input.cupomCodigo.trim().toUpperCase().replace(/\s+/g, '')
      : '';
    let validatedCouponId: string | null = null;
    let validatedCouponDiscountCents = 0;
    if (normalizedCouponCode) {
      const coupon = useLoyaltyStore
        .getState()
        .coupons.find((c) => c.codigo.trim().toUpperCase() === normalizedCouponCode);
      if (!coupon) {
        throw new Error(`Cupom "${normalizedCouponCode}" não encontrado.`);
      }
      const couponResult = validateCouponForRental({
        coupon,
        rentalSubtotalCents: baseSubtotalCents,
        todayIso: options?.todayIso ?? todayLocal(),
      });
      if (!couponResult.valid) {
        throw new Error(couponResult.reason ?? 'Cupom inválido.');
      }
      const couponLimitCheck = validateDiscount(couponResult.discountCents, baseSubtotalCents);
      if (!couponLimitCheck.ok) {
        logPermissionDenial(
          'Desconto em locação (cupom)',
          couponLimitCheck.error ?? 'Cupom excede limite de desconto do perfil'
        );
        throw new Error(couponLimitCheck.error);
      }
      validatedCouponId = coupon.id;
      validatedCouponDiscountCents = couponResult.discountCents;
    }

    // 2. Validação da permissão sensível alterarDevolucaoSugerida
    if (
      input.dataEvento &&
      input.dataDevolucaoPrevista &&
      !hasSensitivePermission('alterarDevolucaoSugerida')
    ) {
      const rentalRules = useAccessStore.getState().rentalRules;
      const expectedReturn = computeSuggestedReturnDate(
        input.dataRetirada,
        input.dataEvento,
        rentalRules
      );
      if (expectedReturn && input.dataDevolucaoPrevista !== expectedReturn) {
        logPermissionDenial(
          'Alteração de devolução sugerida',
          `Informado: ${input.dataDevolucaoPrevista} · Regra sugeria: ${expectedReturn}`
        );
        throw new Error(
          'Seu perfil não possui permissão para alterar a data de devolução sugerida pelas regras da locação.'
        );
      }
    }

    let adminOverrideAuditDetail: string | null = null;
    if (input.itens.length > 0 && input.status !== 'cancelada') {
      const catalog = useCatalogStore.getState().items;
      const kits = useKitsGalleryStore.getState().kits;
      const { maintenanceOrders, thirdPartyItems } = useStockStore.getState();
      const rentalRules = useAccessStore.getState().rentalRules;
      const optionHolds = options?.optionHolds ?? getRegisteredOptionHolds();

      const stockCheck = validateRentalStockAvailability({
        itens: input.itens,
        dataRetirada: input.dataRetirada,
        dataDevolucaoPrevista: input.dataDevolucaoPrevista,
        catalog,
        kits,
        rentals: get().rentals,
        maintenanceOrders,
        thirdPartyItems,
        optionHolds,
        folgaPreparoHoras: rentalRules.folgaPreparoHoras,
        folgaHigienizacaoTextilHoras: rentalRules.folgaHigienizacaoTextilHoras,
        ignoreQuoteId: options?.ignoreQuoteId,
        ignoreHoldIds: options?.ignoreHoldIds,
        todayIso: options?.todayIso,
        nowIso: options?.nowIso,
      });

      if (!stockCheck.ok) {
        const isAdmin = isCurrentUserAdmin();
        if (!options?.allowStockConflict || !isAdmin) {
          throw new Error(
            isAdmin
              ? `${stockCheck.message} Para confirmar mesmo assim, marque a exceção de administrador.`
              : `${stockCheck.message} Apenas o administrador pode autorizar exceção de conflito.`
          );
        }
        const reason = options.conflictReason?.trim();
        adminOverrideAuditDetail = reason
          ? `${stockCheck.message} Motivo: ${reason}`
          : stockCheck.message ?? 'Conflito de estoque autorizado por administrador.';
      }
    }

    const now = new Date().toISOString();
    const numero = nextRentalNumber(get().rentals);
    const baseHistory: RentalContract['historico'] = [
      {
        id: `rh-${generateId().slice(0, 6)}`,
        dataHora: nowStamp(),
        usuario: actorName,
        acao: 'Locação criada',
        detalhe: `${input.itens.length} item(ns) · total ${(input.totalCents / 100).toFixed(2).replace('.', ',')}`,
      },
    ];
    if (adminOverrideAuditDetail) {
      baseHistory.unshift({
        id: `rh-${generateId().slice(0, 6)}`,
        dataHora: nowStamp(),
        usuario: actorName,
        acao: 'Exceção de conflito autorizada (Admin)',
        detalhe: adminOverrideAuditDetail,
      });
    }

    if (validatedCouponId && normalizedCouponCode) {
      baseHistory.push({
        id: `h-${generateId().slice(0, 6)}`,
        dataHora: now,
        usuario: actorName,
        acao: 'Cupom aplicado',
        detalhe: `${normalizedCouponCode} · desconto de ${formatBRL(validatedCouponDiscountCents)}`,
      });
    }

    const created: RentalContract = {
      ...input,
      cupomCodigo: normalizedCouponCode || undefined,
      id: `loc-${generateId().slice(0, 8)}`,
      numero,
      historico: baseHistory,
      criadoEm: now,
      atualizadoEm: now,
      demonstracao: false,
    };

    set((state) => {
      const rentals = [created, ...state.rentals];
      saveRentals(rentals);
      return { rentals };
    });

    if (validatedCouponId) {
      useLoyaltyStore.getState().incrementCouponUse(validatedCouponId);
    }

    if (adminOverrideAuditDetail) {
      useAccessStore
        .getState()
        .logAudit(
          'Locação',
          'Exceção de estoque autorizada',
          `${created.numero} · ${created.clienteNome} · por ${actorName} · ${adminOverrideAuditDetail}`
        );
    }

    return created;
  },

  duplicateRental: (id, actorName) => {
    assertDateInOpenMonth(todayLocal(), 'duplicar locação no mês atual');
    const orig = get().rentals.find((r) => r.id === id);
    if (!orig) return null;
    const now = new Date().toISOString();
    const totalWithoutDamages = Math.max(0, orig.totalCents - orig.cobrancaDanosCents);
    const copy: RentalContract = {
      ...orig,
      id: `loc-${generateId().slice(0, 8)}`,
      numero: nextRentalNumber(get().rentals),
      status: 'aguardando_sinal',
      statusPagamento: 'pendente',
      valorPagoCents: 0,
      totalCents: totalWithoutDamages,
      saldoCents: totalWithoutDamages,
      cobrancaDanosCents: 0,
      aditivosCents: undefined,
      cupomCodigo: undefined,
      contratoAssinado: false,
      assinaturaCliente: undefined,
      assinaturaEmpresa: undefined,
      dataAssinatura: undefined,
      pagamentos: [],
      itens: orig.itens.map((i) => ({
        ...i,
        id: `li-${generateId().slice(0, 6)}`,
        checkedOutQty: 0,
        returnedOkQty: 0,
        returnedBrokenQty: 0,
        returnedLostQty: 0,
      })),
      historico: [
        {
          id: `rh-${generateId().slice(0, 6)}`,
          dataHora: nowStamp(),
          usuario: actorName,
          acao: 'Evento repetido (duplicada)',
          detalhe: `Cópia de ${orig.numero}`,
        },
      ],
      criadoEm: now,
      atualizadoEm: now,
      demonstracao: false,
    };
    set((state) => {
      const rentals = [copy, ...state.rentals];
      saveRentals(rentals);
      return { rentals };
    });
    return copy;
  },

  advanceStatus: (id, nextStatus, actorName, note) => {
    if (nextStatus === 'na_rua') {
      const target = get().rentals.find((r) => r.id === id);
      if (target) {
        const eligibility = evaluateCheckoutEligibility(target);
        if (eligibility.requiresException) {
          throw new Error(
            `Não é possível colocar ${target.numero} na rua: ${eligibility.reasons.join(' e ')}. Utilize a conferência de saída.`
          );
        }
      }
    }
    set((state) => {
      const rentals = state.rentals.map((r) =>
        r.id !== id
          ? r
          : {
              ...r,
              status: nextStatus,
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: `Status → ${nextStatus}`,
                  detalhe: note || 'Atualização de etapa',
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });
  },

  recordPayment: (rentalId, entries, actorName) => {
    if (!entries.length) return;
    for (const entry of entries) {
      assertDateInOpenMonth(entry.data, 'registrar pagamento de locação');
    }
    set((state) => {
      const rentals = state.rentals.map((r) => {
        if (r.id !== rentalId || r.status === 'cancelada') return r;
        const added: PaymentEntry[] = entries.map((e) => ({
          ...e,
          id: `pg-${generateId().slice(0, 8)}`,
        }));
        const allPayments = [...r.pagamentos, ...added];
        const pagoLocacao = allPayments
          .filter((p) => p.objetivo !== 'caucao')
          .reduce((sum, p) => sum + p.valorCents, 0);
        const saldo = Math.max(0, r.totalCents - pagoLocacao);

        let statusPagamento: RentalContract['statusPagamento'] = 'parcial';
        if (saldo === 0) statusPagamento = 'pago';
        else if (pagoLocacao >= r.sinalSugeridoCents) statusPagamento = 'sinal_pago';
        else if (pagoLocacao === 0) statusPagamento = 'pendente';

        const nextStatus =
          r.status === 'aguardando_sinal' && (statusPagamento === 'sinal_pago' || statusPagamento === 'pago')
            ? ('confirmada' as const)
            : r.status;

        return {
          ...r,
          pagamentos: allPayments,
          valorPagoCents: pagoLocacao,
          saldoCents: saldo,
          statusPagamento,
          status: nextStatus,
          historico: [
            {
              id: `rh-${generateId().slice(0, 6)}`,
              dataHora: nowStamp(),
              usuario: actorName,
              acao: 'Pagamento recebido',
              detalhe: `${added.map((a) => a.metodo.toUpperCase()).join(' + ')} · ${(added.reduce((s, a) => s + a.valorCents, 0) / 100).toFixed(2).replace('.', ',')}`,
            },
            ...r.historico,
          ],
          atualizadoEm: new Date().toISOString(),
        };
      });
      saveRentals(rentals);
      return { rentals };
    });
  },

  performCheckout: (rentalId, recebedorNome, excecaoSemSinal, actorName) => {
    if (excecaoSemSinal && !hasSensitivePermission('liberarRetiradaSemSinal')) {
      logPermissionDenial(
        'Liberar saída sem sinal',
        `Locação ${rentalId} para ${recebedorNome} por ${actorName}`
      );
      throw new Error(
        'Permissão negada: seu perfil não possui autorização para liberação de saída sem sinal ou contrato assinado.'
      );
    }

    const blockedStatuses: RentalStatus[] = [
      'na_rua',
      'em_evento',
      'aguardando_devolucao',
      'devolvida',
      'finalizada',
      'cancelada',
    ];
    const target = get().rentals.find((r) => r.id === rentalId);
    if (!target || blockedStatuses.includes(target.status)) return;

    const eligibility = evaluateCheckoutEligibility(target);
    const isExceptionalRelease = eligibility.requiresException;

    if (isExceptionalRelease && !excecaoSemSinal) {
      throw new Error(
        `Saída bloqueada para ${target.numero}: ${eligibility.reasons.join(' e ')}. Exija assinatura e sinal completo ou utilize liberação excepcional autorizada.`
      );
    }

    set((state) => {
      const currentTarget = state.rentals.find((r) => r.id === rentalId);
      if (!currentTarget || blockedStatuses.includes(currentTarget.status)) return state;
      const rentals = state.rentals.map((r) =>
        r.id !== rentalId
          ? r
          : {
              ...r,
              status: 'na_rua' as const,
              itens: r.itens.map((i) => ({ ...i, checkedOutQty: i.quantidade })),
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: isExceptionalRelease
                    ? 'Saída liberada com exceção'
                    : 'Saída / entrega realizada',
                  detalhe: isExceptionalRelease
                    ? `Recebido por ${recebedorNome} · Liberação excepcional autorizada (${eligibility.reasons.join('; ')})`
                    : `Recebido por ${recebedorNome}`,
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });

    if (isExceptionalRelease && excecaoSemSinal) {
      useAccessStore
        .getState()
        .logAudit(
          'Locação',
          'Liberação excepcional de saída',
          `${target.numero} · ${target.clienteNome} · Recebedor: ${recebedorNome} · Autorizado por ${actorName} · Pendências: ${eligibility.reasons.join('; ')}`
        );
    }
  },

  performReturn: (rentalId, conference, justificativaDanos, actorName, options) => {
    const rental = get().rentals.find((r) => r.id === rentalId);
    if (!rental) {
      return { ok: false, error: 'Locação não encontrada.', totalDamagesCents: 0 };
    }

    const kits = options?.kits ?? useKitsGalleryStore.getState().kits;
    const catalog = options?.catalog ?? useCatalogStore.getState().items;

    const validation = validateReturnConference(rental, conference, { kits, catalog });
    if (!validation.ok) {
      return {
        ok: false,
        error: validation.error,
        totalDamagesCents: 0,
      };
    }

    const expandedLines = getReturnConferenceLines(rental, kits, catalog);
    const expandedById = new Map<string, RentalItemLine>();
    for (const row of expandedLines) {
      expandedById.set(row.id, row);
    }

    let totalDamagesCents = 0;
    const damageNotes: string[] = [];

    // Agrupa entradas expandidas de kits pela linha pai
    const kitComponentEntriesByParent = new Map<string, ReturnConferenceEntry[]>();
    for (const conf of conference) {
      const sepIdx = conf.lineId.indexOf(KIT_RETURN_LINE_SEP);
      if (sepIdx >= 0) {
        const parentId = conf.lineId.slice(0, sepIdx);
        const list = kitComponentEntriesByParent.get(parentId) ?? [];
        list.push(conf);
        kitComponentEntriesByParent.set(parentId, list);
      }
    }

    // Fase 1 (pura, sem efeitos colaterais): apura danos/perdas antes de qualquer alteração em estoque/manutenção
    interface PendingPieceEffect {
      productId: string;
      produtoNome: string;
      broken: number;
      lost: number;
      replacementCents: number;
    }
    const pendingEffects: PendingPieceEffect[] = [];

    for (const line of rental.itens) {
      if (line.tipo === 'kit') {
        const compEntries = kitComponentEntriesByParent.get(line.id);
        if (compEntries && compEntries.length > 0) {
          for (const conf of compEntries) {
            const expanded = expandedById.get(conf.lineId);
            if (!expanded || expanded.tipo !== 'produto') continue;
            if (conf.brokenQty > 0 || conf.lostQty > 0) {
              totalDamagesCents += (conf.brokenQty + conf.lostQty) * expanded.valorReposicaoCents;
              pendingEffects.push({
                productId: expanded.productId,
                produtoNome: expanded.nome,
                broken: conf.brokenQty,
                lost: conf.lostQty,
                replacementCents: expanded.valorReposicaoCents,
              });
            }
          }
          continue;
        }

        const directConf = conference.find((c) => c.lineId === line.id);
        if (!directConf) continue;
        const kit = kits.find((k) => k.id === line.productId);
        if (kit && (directConf.brokenQty > 0 || directConf.lostQty > 0)) {
          const aggregated = new Map<string, number>();
          for (const entry of kit.itens) {
            if (!Number.isFinite(entry.quantidade) || entry.quantidade <= 0) continue;
            aggregated.set(
              entry.productId,
              (aggregated.get(entry.productId) ?? 0) + entry.quantidade
            );
          }
          for (const [productId, qtyPerKit] of aggregated.entries()) {
            const prod = catalog.find((p) => p.id === productId);
            if (prod && prod.tipo === 'servico') continue;
            const broken = directConf.brokenQty * qtyPerKit;
            const lost = directConf.lostQty * qtyPerKit;
            const replacementCents = prod?.valorReposicaoCents ?? 0;
            totalDamagesCents += (broken + lost) * replacementCents;
            pendingEffects.push({
              productId,
              produtoNome: `${prod?.nome ?? productId} (do kit ${line.nome})`,
              broken,
              lost,
              replacementCents,
            });
          }
        }
        continue;
      }

      const conf = conference.find((c) => c.lineId === line.id);
      if (!conf || line.tipo !== 'produto') continue;
      if (conf.brokenQty > 0 || conf.lostQty > 0) {
        totalDamagesCents += (conf.brokenQty + conf.lostQty) * line.valorReposicaoCents;
        pendingEffects.push({
          productId: line.productId,
          produtoNome: line.nome,
          broken: conf.brokenQty,
          lost: conf.lostQty,
          replacementCents: line.valorReposicaoCents,
        });
      }
    }

    // Validação da permissão sensível perdoarAtrasoOuDano ANTES de mutar manutenção ou estoque
    const shouldWaiveDamages = Boolean(options?.waiveDamages && totalDamagesCents > 0);
    if (shouldWaiveDamages && !hasSensitivePermission('perdoarAtrasoOuDano')) {
      logPermissionDenial(
        'Perdoar reposição de danos',
        `Locação ${rental.numero} (${totalDamagesCents} centavos) por ${actorName}`
      );
      return {
        ok: false,
        error:
          'Permissão negada: seu perfil não possui autorização para perdoar cobrança de danos ou avarias.',
        totalDamagesCents: 0,
      };
    }

    if (totalDamagesCents > 0 && !shouldWaiveDamages) {
      const damageMonthCheck = checkDateInOpenMonth(
        rental.dataDevolucaoPrevista || todayLocal(),
        'lançar cobrança de avarias em competência fechada'
      );
      if (!damageMonthCheck.ok) {
        return {
          ok: false,
          error: damageMonthCheck.error,
          totalDamagesCents: 0,
        };
      }
    }

    // Fase 2: aplica efeitos em manutenção, catálogo e notas somente após autorização confirmada
    for (const effect of pendingEffects) {
      if (effect.broken > 0) {
        useStockStore.getState().sendToMaintenance(
          {
            productId: effect.productId,
            produtoNome: effect.produtoNome,
            quantidade: effect.broken,
            tipo: 'conserto',
            responsavel: 'Oficina pós-devolução',
            prazo: rental.dataDevolucaoPrevista,
            custoCents: 0,
            observacao: `Avaria na devolução de ${rental.numero}`,
          },
          actorName
        );
      }
      if (effect.lost > 0) {
        useCatalogStore
          .getState()
          .adjustStock(
            effect.productId,
            -effect.lost,
            `Perda na locação ${rental.numero}`,
            'perda',
            actorName,
            { systemSource: 'devolucao' }
          );
      }
      damageNotes.push(
        `${effect.produtoNome}: ${[
          effect.broken > 0 ? `${effect.broken} quebrada(s)` : '',
          effect.lost > 0 ? `${effect.lost} perdida(s)` : '',
        ]
          .filter(Boolean)
          .join(', ')}`
      );
    }

    const updatedItems = rental.itens.map((line) => {
      if (line.tipo === 'kit') {
        const compEntries = kitComponentEntriesByParent.get(line.id);
        if (compEntries && compEntries.length > 0) {
          let allComponentsOk = true;
          for (const conf of compEntries) {
            if (conf.brokenQty > 0 || conf.lostQty > 0) allComponentsOk = false;
          }
          const kitMaxQty = getReturnLineLimit(line);
          return {
            ...line,
            returnedOkQty: allComponentsOk ? kitMaxQty : 0,
            returnedBrokenQty: 0,
            returnedLostQty: 0,
          };
        }

        const directConf = conference.find((c) => c.lineId === line.id);
        if (!directConf) return line;
        return {
          ...line,
          returnedOkQty: directConf.okQty,
          returnedBrokenQty: directConf.brokenQty,
          returnedLostQty: directConf.lostQty,
        };
      }

      const conf = conference.find((c) => c.lineId === line.id);
      if (!conf) return line;

      return {
        ...line,
        returnedOkQty: conf.okQty,
        returnedBrokenQty: conf.brokenQty,
        returnedLostQty: conf.lostQty,
      };
    });

    // Preserva o total já consolidado (incluindo termos aditivos positivos/negativos e registros antigos)
    // e acrescenta apenas eventuais cobranças de danos/perdas apuradas nesta devolução (se não perdoadas).
    const appliedDamagesCents = shouldWaiveDamages ? 0 : totalDamagesCents;
    const nextDamagesCents = rental.cobrancaDanosCents + appliedDamagesCents;
    const nextTotalCents = Math.max(0, rental.totalCents + appliedDamagesCents);
    const nextSaldoCents = Math.max(0, nextTotalCents - rental.valorPagoCents);

    const validDamagePhotos = (options?.damagePhotos ?? []).filter(
      (p) => typeof p.photoDataUrl === 'string' && p.photoDataUrl.startsWith('data:image/')
    );

    const nextStatus: RentalStatus = nextSaldoCents === 0 ? 'finalizada' : 'devolvida';
    const nextStatusPagamento: RentalContract['statusPagamento'] =
      nextSaldoCents === 0 ? 'pago' : rental.valorPagoCents > 0 ? 'parcial' : 'pendente';

    const photoSuffix =
      validDamagePhotos.length > 0
        ? ` · ${validDamagePhotos.length} foto(s) de avaria anexada(s)`
        : '';

    set((state) => {
      const rentals = state.rentals.map((r) =>
        r.id !== rentalId
          ? r
          : {
              ...r,
              itens: updatedItems,
              cobrancaDanosCents: nextDamagesCents,
              totalCents: nextTotalCents,
              saldoCents: nextSaldoCents,
              status: nextStatus,
              statusPagamento: nextStatusPagamento,
              avariaFotos:
                validDamagePhotos.length > 0
                  ? [...(r.avariaFotos ?? []), ...validDamagePhotos]
                  : r.avariaFotos,
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Devolução conferida',
                  detalhe:
                    (shouldWaiveDamages
                      ? `Cobrança de reposição de R$ ${(totalDamagesCents / 100).toFixed(2).replace('.', ',')} ISENTADA/PERDOADA por ${actorName}. Motivo: ${justificativaDanos || 'Isenção autorizada'}.`
                      : totalDamagesCents > 0 || damageNotes.length > 0
                      ? `Cobrança de reposição: R$ ${(totalDamagesCents / 100).toFixed(2).replace('.', ',')} (${damageNotes.join('; ') || justificativaDanos || 'item danificado/perdido'})`
                      : 'Todos os itens devolvidos em perfeito estado.') + photoSuffix,
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });

    return { ok: true, totalDamagesCents: appliedDamagesCents };
  },

  rescheduleRentalFromAgenda: (rentalId, newEventDate, actorName) => {
    const rental = get().rentals.find((r) => r.id === rentalId);
    if (!rental) {
      return { ok: false, error: 'Locação não encontrada.' };
    }
    if (
      rental.status === 'cancelada' ||
      rental.status === 'finalizada' ||
      rental.status === 'devolvida' ||
      rental.status === 'na_rua' ||
      rental.status === 'em_evento' ||
      rental.status === 'aguardando_devolucao'
    ) {
      return {
        ok: false,
        error: 'Esta locação já saiu ou foi encerrada e não pode ser remarcada pela agenda.',
      };
    }
    if (rental.contratoAssinado) {
      return {
        ok: false,
        error: 'Contrato já assinado. Para remarcar a data do evento, emita um Termo Aditivo em Locações.',
      };
    }
    if (rental.dataEvento === newEventDate) {
      return { ok: true, rental };
    }

    const oldMonthCheck = checkDateInOpenMonth(
      rental.dataEvento,
      'remarcar locação de competência fechada'
    );
    if (!oldMonthCheck.ok) {
      return { ok: false, error: oldMonthCheck.error };
    }
    const newMonthCheck = checkDateInOpenMonth(
      newEventDate,
      'remarcar locação para competência fechada'
    );
    if (!newMonthCheck.ok) {
      return { ok: false, error: newMonthCheck.error };
    }

    const deltaDays = diffDaysLocal(rental.dataEvento, newEventDate);
    const nextRetirada = addDaysLocal(rental.dataRetirada, deltaDays);
    const nextDevolucao = addDaysLocal(rental.dataDevolucaoPrevista, deltaDays);
    const dateError = validateRentalDates(nextRetirada, newEventDate, nextDevolucao);
    if (dateError) {
      return { ok: false, error: dateError };
    }

    if (rental.itens.length > 0) {
      const catalog = useCatalogStore.getState().items;
      const kits = useKitsGalleryStore.getState().kits;
      const { maintenanceOrders, thirdPartyItems } = useStockStore.getState();
      const rentalRules = useAccessStore.getState().rentalRules;
      const optionHolds = getRegisteredOptionHolds();

      const stockCheck = validateRentalStockAvailability({
        itens: rental.itens,
        dataRetirada: nextRetirada,
        dataDevolucaoPrevista: nextDevolucao,
        catalog,
        kits,
        rentals: get().rentals.filter((r) => r.id !== rentalId),
        maintenanceOrders,
        thirdPartyItems,
        optionHolds,
        folgaPreparoHoras: rentalRules.folgaPreparoHoras,
        folgaHigienizacaoTextilHoras: rentalRules.folgaHigienizacaoTextilHoras,
      });

      if (!stockCheck.ok) {
        return {
          ok: false,
          error:
            stockCheck.message ||
            'Conflito de estoque na nova data selecionada. Verifique a disponibilidade.',
        };
      }
    }

    const oldBr = rental.dataEvento.split('-').reverse().join('/');
    const newBr = newEventDate.split('-').reverse().join('/');
    let updatedRental: RentalContract | undefined;

    set((state) => {
      const rentals = state.rentals.map((r) => {
        if (r.id !== rentalId) return r;
        updatedRental = {
          ...r,
          dataRetirada: nextRetirada,
          dataEvento: newEventDate,
          dataDevolucaoPrevista: nextDevolucao,
          historico: [
            {
              id: `rh-${generateId().slice(0, 6)}`,
              dataHora: nowStamp(),
              usuario: actorName,
              acao: 'Remarcada via Agenda',
              detalhe: `Evento movido de ${oldBr} para ${newBr} (retirada ${nextRetirada.split('-').reverse().join('/')} · devolução ${nextDevolucao.split('-').reverse().join('/')}).`,
            },
            ...r.historico,
          ],
          atualizadoEm: new Date().toISOString(),
        };
        return updatedRental;
      });
      saveRentals(rentals);
      return { rentals };
    });

    return { ok: true, rental: updatedRental };
  },

  signRentalContract: (rentalId, assinaturaCliente, assinaturaEmpresa, actorName, options) => {
    const signedAt = new Date().toISOString();
    const providedHash = options?.hashSha256?.trim().toLowerCase();
    const useProvidedHash = isSha256Hex(providedHash);

    set((state) => {
      const rentals = state.rentals.map((r) => {
        if (r.id !== rentalId || r.status === 'cancelada') return r;
        const hash = useProvidedHash
          ? (providedHash as string)
          : sha256HexSync(
              JSON.stringify({
                rentalId: r.id,
                numero: r.numero,
                clienteId: r.clienteId,
                clienteNome: r.clienteNome,
                totalCents: r.totalCents,
                dataRetirada: r.dataRetirada,
                dataEvento: r.dataEvento,
                dataDevolucaoPrevista: r.dataDevolucaoPrevista,
                itens: r.itens.map((i) => ({
                  id: i.productId,
                  q: i.quantidade,
                  v: i.valorUnitarioCents,
                })),
                assinaturaCliente,
                assinaturaEmpresa,
                dataAssinatura: signedAt,
              })
            );
        return {
          ...r,
          contratoAssinado: true,
          assinaturaCliente,
          assinaturaEmpresa,
          dataAssinatura: signedAt,
          hashContrato: hash,
          historico: [
            {
              id: `rh-${generateId().slice(0, 6)}`,
              dataHora: nowStamp(),
              usuario: actorName,
              acao: 'Contrato assinado eletronicamente',
              detalhe: `Hash SHA-256: ${hash}`,
            },
            ...r.historico,
          ],
          atualizadoEm: signedAt,
        };
      });
      saveRentals(rentals);
      return { rentals };
    });
  },

  applyAddendumUpdate: (input) => {
    const targetRental = get().rentals.find((r) => r.id === input.rentalId);
    if (targetRental && targetRental.status !== 'cancelada' && input.diferencaCents !== 0) {
      assertDateInOpenMonth(
        targetRental.vencimentoSaldo,
        'alterar valores de locação em competência fechada'
      );
      assertDateInOpenMonth(todayLocal(), 'registrar ajuste financeiro de aditivo');
    }
    set((state) => {
      const rentals = state.rentals.map((r) => {
        if (r.id !== input.rentalId || r.status === 'cancelada') return r;
        const nextTotal = Math.max(0, r.totalCents + input.diferencaCents);
        const nextSaldo = Math.max(0, nextTotal - r.valorPagoCents);
        const nextAditivosCents = (r.aditivosCents ?? 0) + input.diferencaCents;
        let nextItens = r.itens;
        if (input.addedItem && input.addedItem.quantidade > 0) {
          const existingIdx = r.itens.findIndex(
            (i) => i.productId === input.addedItem!.productId
          );
          if (existingIdx >= 0) {
            nextItens = r.itens.map((item, idx) =>
              idx === existingIdx
                ? { ...item, quantidade: item.quantidade + input.addedItem!.quantidade }
                : item
            );
          } else {
            nextItens = [
              ...r.itens,
              {
                id: `li-${generateId().slice(0, 6)}`,
                productId: input.addedItem.productId,
                codigo: input.addedItem.codigo,
                nome: input.addedItem.nome,
                tipo: 'produto',
                quantidade: input.addedItem.quantidade,
                valorUnitarioCents: input.addedItem.valorUnitarioCents,
                valorReposicaoCents: input.addedItem.valorReposicaoCents,
                observacao: `Incluído via ${input.acao}`,
                checkedOutQty: 0,
                returnedOkQty: 0,
                returnedBrokenQty: 0,
                returnedLostQty: 0,
              },
            ];
          }
        }
        return {
          ...r,
          itens: nextItens,
          aditivosCents: nextAditivosCents,
          totalCents: nextTotal,
          saldoCents: nextSaldo,
          dataDevolucaoPrevista: input.novaDataDevolucao ?? r.dataDevolucaoPrevista,
          localEvento: input.novoLocalEvento ?? r.localEvento,
          historico: [
            {
              id: `rh-${generateId().slice(0, 6)}`,
              dataHora: nowStamp(),
              usuario: input.actorName,
              acao: input.acao,
              detalhe: input.detalhe,
            },
            ...r.historico,
          ],
          atualizadoEm: new Date().toISOString(),
        };
      });
      saveRentals(rentals);
      return { rentals };
    });
  },

  cancelRental: (rentalId, motivo, actorName, options) => {
    const rental = get().rentals.find((r) => r.id === rentalId);
    if (!rental) {
      return { ok: false, error: 'Locação não encontrada.' };
    }

    const reason = motivo.trim();
    if (!reason) {
      return { ok: false, error: 'Informe o motivo do cancelamento.' };
    }

    if (rental.status === 'cancelada') {
      return { ok: false, error: 'Esta locação já está cancelada.' };
    }
    if (
      rental.status === 'na_rua' ||
      rental.status === 'em_evento' ||
      rental.status === 'aguardando_devolucao'
    ) {
      return {
        ok: false,
        error:
          'Não é possível cancelar uma locação com peças na rua. Registre a devolução primeiro.',
      };
    }
    if (rental.status === 'devolvida' || rental.status === 'finalizada') {
      return {
        ok: false,
        error: 'Não é possível cancelar uma locação já devolvida ou finalizada.',
      };
    }

    if (rental.contratoAssinado) {
      const allowed = options?.canCancelSigned ?? canCurrentUserCancelSignedContract();
      if (!allowed) {
        return {
          ok: false,
          error:
            'Este contrato já está assinado. É necessária a permissão "Cancelar contrato assinado" para cancelar.',
        };
      }
    }

    const rules = options?.rules ?? useAccessStore.getState().rentalRules;
    const cancelTodayIso = options?.todayIso ?? todayLocal();
    const summary = computeRentalCancellationSummary(rental, rules, cancelTodayIso);

    for (const pg of rental.pagamentos) {
      const pgMonthCheck = checkDateInOpenMonth(
        pg.data,
        'cancelar locação com pagamentos em competência fechada'
      );
      if (!pgMonthCheck.ok) {
        return { ok: false, error: pgMonthCheck.error };
      }
    }
    if (rental.totalCents > 0) {
      const vencCheck = checkDateInOpenMonth(
        rental.vencimentoSaldo,
        'cancelar locação com título em competência fechada'
      );
      if (!vencCheck.ok) {
        return { ok: false, error: vencCheck.error };
      }
      if (rental.sinalSugeridoCents > 0) {
        const createdCheck = checkDateInOpenMonth(
          rental.criadoEm,
          'cancelar locação com lançamento em competência fechada'
        );
        if (!createdCheck.ok) {
          return { ok: false, error: createdCheck.error };
        }
      }
    }
    if (summary.reembolsoTotalCents > 0 || rental.caucaoCents > 0) {
      const refundDateCheck = checkDateInOpenMonth(
        cancelTodayIso,
        'lançar reembolso ou liberação de caução em competência fechada'
      );
      if (!refundDateCheck.ok) {
        return { ok: false, error: refundDateCheck.error };
      }
    }

    const fmt = (cents: number) => `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
    const detailParts = [
      `Motivo: ${reason}`,
      `Antecedência: ${summary.daysBeforeEvent} dia(s) (${summary.faixaLabel})`,
      `Retenção (${summary.retencaoPercent}% sobre sinal): ${fmt(summary.retencaoCents)}`,
      `Reembolso locação: ${fmt(summary.reembolsoLocacaoCents)}`,
    ];
    if (summary.caucaoPagaCents > 0) {
      detailParts.push(`Caução devolvida (100%): ${fmt(summary.caucaoPagaCents)}`);
    }
    detailParts.push(`Reembolso total: ${fmt(summary.reembolsoTotalCents)}`);

    const nextStatusPagamento: RentalContract['statusPagamento'] =
      summary.reembolsoTotalCents > 0 && summary.retencaoCents === 0
        ? 'reembolsado'
        : rental.statusPagamento;

    set((state) => {
      const rentals = state.rentals.map((r) =>
        r.id !== rentalId
          ? r
          : {
              ...r,
              status: 'cancelada' as const,
              saldoCents: 0,
              statusPagamento: nextStatusPagamento,
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Locação cancelada',
                  detalhe: detailParts.join(' · '),
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });

    useAccessStore
      .getState()
      .logAudit(
        'Locação',
        'Locação cancelada',
        `${rental.numero} · ${rental.clienteNome} · por ${actorName} · ${detailParts.join(' · ')}`
      );

    return { ok: true, summary };
  },

  resetDemoRentals: () => {
    saveRentals(DEFAULT_RENTALS);
    set({ rentals: DEFAULT_RENTALS });
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useRentalsStore.setState({ rentals: loadRentals() });
});
