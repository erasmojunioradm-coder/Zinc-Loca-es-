import type { RentalRules } from '../acesso/types';
import type { CatalogItem } from '../catalogo/types';
import type { MaintenanceOrder, ThirdPartyRentalStock } from '../estoque/types';
import type { ThemeKit } from '../kits_galeria/types';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { isPlainObject, safeReadJson } from '../../shared/storage/safeLocalStorage';
import { addDaysLocal, diffDaysLocal, todayLocal, type LocalDate } from '../../shared/utils/dates';
import type { OptionHold } from './advanced/types';
import type { RentalContract, RentalItemLine, RentalStatus } from './types';

let optionHoldsGetter: (() => OptionHold[]) | null = null;

export function registerOptionHoldsGetter(getter: () => OptionHold[]): void {
  optionHoldsGetter = getter;
}

export function getRegisteredOptionHolds(): OptionHold[] {
  if (optionHoldsGetter) return optionHoldsGetter();
  const res = safeReadJson(
    STORAGE_KEYS.locacaoAvancada,
    (val): val is { optionHolds?: OptionHold[] } =>
      isPlainObject(val) && Array.isArray(val.optionHolds)
  );
  return res.status === 'ok' && Array.isArray(res.value.optionHolds) ? res.value.optionHolds : [];
}

const BLOCKING_STATUSES: ReadonlySet<RentalStatus> = new Set([
  'aguardando_sinal',
  'confirmada',
  'em_separacao',
  'pronta',
  'na_rua',
  'em_evento',
  'aguardando_devolucao',
]);

export interface RentalConflictInfo {
  contratoNumero: string;
  clienteNome: string;
  dataRetirada: LocalDate;
  dataDevolucao: LocalDate;
  quantidade: number;
  status: RentalStatus;
}

export interface ItemAvailabilityReport {
  availableQty: number;
  requestedQty: number;
  status: 'disponivel' | 'parcial' | 'indisponivel';
  blockStart: LocalDate;
  blockEnd: LocalDate;
  blockedDays: number;
  conflicts: RentalConflictInfo[];
  suggestedSimilars: CatalogItem[];
}

/**
 * Expande linhas de locação (incluindo kits) e soma a demanda total por productId.
 * Linhas repetidas do mesmo produto e peças vindas de kits são consolidadas em um único total.
 */
export function expandRentalDemandByProduct(
  itens: Pick<RentalItemLine, 'productId' | 'tipo' | 'quantidade'>[],
  kits: ThemeKit[] = []
): Map<string, number> {
  const demand = new Map<string, number>();

  for (const line of itens) {
    if (!Number.isFinite(line.quantidade) || line.quantidade <= 0) continue;

    if (line.tipo === 'produto') {
      demand.set(line.productId, (demand.get(line.productId) ?? 0) + line.quantidade);
      continue;
    }

    if (line.tipo === 'kit') {
      const kit = kits.find((k) => k.id === line.productId);
      if (!kit) continue;
      for (const entry of kit.itens) {
        if (!Number.isFinite(entry.quantidade) || entry.quantidade <= 0) continue;
        const totalQty = entry.quantidade * line.quantidade;
        demand.set(entry.productId, (demand.get(entry.productId) ?? 0) + totalQty);
      }
    }
  }

  return demand;
}

/** Indica se a lista de itens (incluindo componentes de kits) contém algum item têxtil. */
export function rentalHasTextileItem(
  itens: Pick<RentalItemLine, 'productId' | 'tipo' | 'quantidade'>[],
  catalog: Pick<CatalogItem, 'id' | 'naturezaItem'>[],
  kits: ThemeKit[] = []
): boolean {
  const demand = expandRentalDemandByProduct(itens, kits);
  for (const productId of demand.keys()) {
    const product = catalog.find((c) => c.id === productId);
    if (product?.naturezaItem === 'textil') return true;
  }
  return false;
}

/** Resolve as horas de higienização de um produto respeitando a regra têxtil da empresa. */
export function resolveProductHygieneHours(
  product: Pick<CatalogItem, 'tipo' | 'naturezaItem' | 'folgaHigienizacaoHoras'> | undefined,
  rules: Pick<RentalRules, 'folgaHigienizacaoLoucaHoras' | 'folgaHigienizacaoTextilHoras'>
): number {
  const loucaHours = Math.max(0, Number(rules.folgaHigienizacaoLoucaHoras) || 0);
  const textilHours = Math.max(0, Number(rules.folgaHigienizacaoTextilHoras) || 0);
  if (!product) return loucaHours;
  if (product.tipo === 'servico' || product.tipo === 'consumivel') return 0;
  if (product.naturezaItem === 'textil') return textilHours;
  return Number.isFinite(product.folgaHigienizacaoHoras)
    ? Math.max(0, product.folgaHigienizacaoHoras)
    : loucaHours;
}

/** Resolve as horas de higienização efetivas para a janela de bloqueio geral da locação. */
export function resolveRentalHygieneHours(
  itens: Pick<RentalItemLine, 'productId' | 'tipo' | 'quantidade'>[],
  catalog: Pick<CatalogItem, 'id' | 'naturezaItem'>[],
  kits: ThemeKit[],
  rules: Pick<RentalRules, 'folgaHigienizacaoLoucaHoras' | 'folgaHigienizacaoTextilHoras'>
): number {
  const loucaHours = Math.max(0, Number(rules.folgaHigienizacaoLoucaHoras) || 0);
  const textilHours = Math.max(0, Number(rules.folgaHigienizacaoTextilHoras) || 0);
  return rentalHasTextileItem(itens, catalog, kits)
    ? Math.max(loucaHours, textilHours)
    : loucaHours;
}

/**
 * Calcula janela real de bloqueio no estoque considerando folgas de preparo e higienização.
 */
export function computeRentalBlockWindow(
  dataRetirada: LocalDate,
  dataDevolucaoPrevista: LocalDate,
  folgaPreparoHoras: number,
  folgaHigienizacaoHoras: number
): { blockStart: LocalDate; blockEnd: LocalDate; blockedDays: number } {
  const prepDays = folgaPreparoHoras > 0 ? Math.ceil(folgaPreparoHoras / 24) : 0;
  const hygDays = folgaHigienizacaoHoras > 0 ? Math.ceil(folgaHigienizacaoHoras / 24) : 0;

  const blockStart = addDaysLocal(dataRetirada, -prepDays);
  const blockEnd = addDaysLocal(dataDevolucaoPrevista, hygDays);
  const blockedDays = Math.max(1, diffDaysLocal(blockStart, blockEnd) + 1);

  return { blockStart, blockEnd, blockedDays };
}

function rangesOverlap(aStart: LocalDate, aEnd: LocalDate, bStart: LocalDate, bEnd: LocalDate): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function isOptionHoldActiveAndValid(
  hold: OptionHold,
  nowMs: number = Date.now()
): boolean {
  if (hold.status !== 'ativa') return false;
  const expiresAt = Date.parse(hold.expiraEmIso);
  if (!Number.isFinite(expiresAt)) return false;
  return expiresAt > nowMs;
}

/**
 * Motor unificado de disponibilidade para Locação, Consulta Rápida (F2), Orçamentos e Estoque.
 * Nunca bloqueia sem explicar: devolve lista de contratos/opções conflitantes e itens similares sugeridos.
 */
export function checkItemAvailabilityForRental(
  product: CatalogItem,
  requestedQty: number,
  dataRetirada: LocalDate,
  dataDevolucaoPrevista: LocalDate,
  allCatalog: CatalogItem[],
  rentals: RentalContract[],
  maintenanceOrders: MaintenanceOrder[],
  thirdPartyItems: ThirdPartyRentalStock[],
  options?: {
    folgaPreparoHoras?: number;
    folgaHigienizacaoHoras?: number;
    folgaHigienizacaoTextilHoras?: number;
    ignoreRentalId?: string;
    ignoreQuoteId?: string;
    ignoreHoldIds?: string[];
    todayIso?: LocalDate;
    nowIso?: string;
    kits?: ThemeKit[];
    optionHolds?: OptionHold[];
  }
): ItemAvailabilityReport {
  const effectiveHygieneHours =
    options?.folgaHigienizacaoHoras !== undefined
      ? options.folgaHigienizacaoHoras
      : product.naturezaItem === 'textil' && options?.folgaHigienizacaoTextilHoras !== undefined
        ? Math.max(0, options.folgaHigienizacaoTextilHoras)
        : product.folgaHigienizacaoHoras;

  const { blockStart, blockEnd, blockedDays } = computeRentalBlockWindow(
    dataRetirada,
    dataDevolucaoPrevista,
    options?.folgaPreparoHoras ?? 0,
    effectiveHygieneHours
  );

  if (product.tipo === 'servico') {
    return {
      availableQty: 999,
      requestedQty,
      status: 'disponivel',
      blockStart,
      blockEnd,
      blockedDays,
      conflicts: [],
      suggestedSimilars: [],
    };
  }

  const baseStock =
    product.status === 'inativo' || product.status === 'descontinuado'
      ? 0
      : Math.max(0, product.estoqueTotal);

  const thirdPartyQty = thirdPartyItems
    .filter((tp) => tp.productId === product.id && rangesOverlap(blockStart, blockEnd, tp.dataInicio, tp.dataFim))
    .reduce((sum, tp) => sum + tp.quantidade, 0);

  const maintenanceQty = maintenanceOrders
    .filter((m) => m.productId === product.id && m.status !== 'concluida')
    .reduce((sum, m) => sum + m.quantidade, 0);

  const conflicts: RentalConflictInfo[] = [];
  let blockedByContracts = 0;
  const todayIso = options?.todayIso ?? todayLocal();
  const kits = options?.kits ?? [];

  for (const rental of rentals) {
    if (options?.ignoreRentalId && rental.id === options.ignoreRentalId) continue;
    if (!BLOCKING_STATUSES.has(rental.status)) continue;

    // Se a peça ainda está na rua depois da data prevista, continua bloqueada até devolver!
    const effectiveEnd =
      (rental.status === 'na_rua' || rental.status === 'aguardando_devolucao') &&
      rental.dataDevolucaoPrevista < todayIso
        ? todayIso > blockEnd
          ? todayIso
          : blockEnd
        : rental.dataDevolucaoPrevista;

    if (!rangesOverlap(blockStart, blockEnd, rental.dataRetirada, effectiveEnd)) continue;

    const demandByProduct = expandRentalDemandByProduct(rental.itens, kits);
    const qtyInRental = demandByProduct.get(product.id) ?? 0;
    if (qtyInRental <= 0) continue;

    blockedByContracts += qtyInRental;
    conflicts.push({
      contratoNumero: rental.numero,
      clienteNome: rental.clienteNome,
      dataRetirada: rental.dataRetirada,
      dataDevolucao: effectiveEnd,
      quantidade: qtyInRental,
      status: rental.status,
    });
  }

  let blockedByHolds = 0;
  const optionHolds = options?.optionHolds ?? [];
  const parsedNowMs = options?.nowIso ? Date.parse(options.nowIso) : NaN;
  const nowMs = Number.isFinite(parsedNowMs) ? parsedNowMs : Date.now();
  const ignoreHoldIds = new Set(options?.ignoreHoldIds ?? []);

  for (const hold of optionHolds) {
    if (ignoreHoldIds.has(hold.id)) continue;
    if (options?.ignoreQuoteId && hold.quoteId === options.ignoreQuoteId) continue;
    if (hold.productId !== product.id) continue;
    if (!isOptionHoldActiveAndValid(hold, nowMs)) continue;
    if (!rangesOverlap(blockStart, blockEnd, hold.dataRetirada, hold.dataDevolucao)) continue;

    const holdQty = Math.max(0, hold.quantidade);
    if (holdQty <= 0) continue;
    blockedByHolds += holdQty;
    conflicts.push({
      contratoNumero: 'OPÇÃO 24H',
      clienteNome: hold.clienteNome,
      dataRetirada: hold.dataRetirada,
      dataDevolucao: hold.dataDevolucao,
      quantidade: holdQty,
      status: 'aguardando_sinal',
    });
  }

  const availableQty = Math.max(
    0,
    baseStock + thirdPartyQty - maintenanceQty - blockedByContracts - blockedByHolds
  );
  const status: ItemAvailabilityReport['status'] =
    availableQty >= requestedQty
      ? 'disponivel'
      : availableQty > 0
      ? 'parcial'
      : 'indisponivel';

  const suggestedSimilars =
    status !== 'disponivel'
      ? allCatalog.filter(
          (c) =>
            !c.excluidoEm &&
            c.id !== product.id &&
            (product.similaresIds.includes(c.id) ||
              (c.categoriaId === product.categoriaId && c.subcategoriaId === product.subcategoriaId))
        )
      : [];

  return {
    availableQty,
    requestedQty,
    status,
    blockStart,
    blockEnd,
    blockedDays,
    conflicts,
    suggestedSimilars,
  };
}

export interface RentalStockConflictItem {
  productId: string;
  produtoNome: string;
  requestedQty: number;
  availableQty: number;
  status: ItemAvailabilityReport['status'];
  conflicts: RentalConflictInfo[];
}

export function validateRentalStockAvailability(params: {
  itens: Pick<RentalItemLine, 'productId' | 'tipo' | 'quantidade'>[];
  dataRetirada: LocalDate;
  dataDevolucaoPrevista: LocalDate;
  catalog: CatalogItem[];
  kits: ThemeKit[];
  rentals: RentalContract[];
  maintenanceOrders: MaintenanceOrder[];
  thirdPartyItems: ThirdPartyRentalStock[];
  optionHolds: OptionHold[];
  folgaPreparoHoras?: number;
  folgaHigienizacaoTextilHoras?: number;
  ignoreRentalId?: string;
  ignoreQuoteId?: string;
  ignoreHoldIds?: string[];
  todayIso?: LocalDate;
  nowIso?: string;
}): { ok: boolean; conflicts: RentalStockConflictItem[]; message?: string } {
  const demandByProduct = expandRentalDemandByProduct(params.itens, params.kits);
  const conflicts: RentalStockConflictItem[] = [];

  for (const [productId, requestedQty] of demandByProduct.entries()) {
    const product = params.catalog.find((p) => p.id === productId);
    if (!product) continue;
    const report = checkItemAvailabilityForRental(
      product,
      requestedQty,
      params.dataRetirada,
      params.dataDevolucaoPrevista,
      params.catalog,
      params.rentals,
      params.maintenanceOrders,
      params.thirdPartyItems,
      {
        folgaPreparoHoras: params.folgaPreparoHoras,
        folgaHigienizacaoTextilHoras: params.folgaHigienizacaoTextilHoras,
        ignoreRentalId: params.ignoreRentalId,
        ignoreQuoteId: params.ignoreQuoteId,
        ignoreHoldIds: params.ignoreHoldIds,
        todayIso: params.todayIso,
        nowIso: params.nowIso,
        kits: params.kits,
        optionHolds: params.optionHolds,
      }
    );
    if (report.status !== 'disponivel') {
      conflicts.push({
        productId: product.id,
        produtoNome: product.nome,
        requestedQty,
        availableQty: report.availableQty,
        status: report.status,
        conflicts: report.conflicts,
      });
    }
  }

  if (conflicts.length === 0) {
    return { ok: true, conflicts: [] };
  }

  const detail = conflicts
    .map((c) => {
      const refs = c.conflicts
        .slice(0, 3)
        .map((r) => `${r.contratoNumero} (${r.quantidade}un)`)
        .join(', ');
      return `${c.produtoNome}: ${c.availableQty} livre(s) para ${c.requestedQty} solicitada(s)${refs ? ` [${refs}]` : ''}`;
    })
    .join('; ');

  return {
    ok: false,
    conflicts,
    message: `Conflito de estoque no período: ${detail}.`,
  };
}
