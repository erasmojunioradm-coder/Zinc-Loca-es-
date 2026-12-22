import type { CatalogItem } from '../catalogo/types';
import type { MaintenanceOrder, ThirdPartyRentalStock } from '../estoque/types';
import { addDaysLocal, diffDaysLocal, todayLocal, type LocalDate } from '../../shared/utils/dates';
import type { RentalContract, RentalStatus } from './types';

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

/**
 * Motor unificado de disponibilidade para Locação, Consulta Rápida (F2), Orçamentos e Estoque.
 * Nunca bloqueia sem explicar: devolve lista de contratos conflitantes e itens similares sugeridos.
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
    ignoreRentalId?: string;
    todayIso?: LocalDate;
  }
): ItemAvailabilityReport {
  const { blockStart, blockEnd, blockedDays } = computeRentalBlockWindow(
    dataRetirada,
    dataDevolucaoPrevista,
    options?.folgaPreparoHoras ?? 0,
    options?.folgaHigienizacaoHoras ?? product.folgaHigienizacaoHoras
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

    const line = rental.itens.find((i) => i.productId === product.id);
    if (!line || line.quantidade <= 0) continue;

    blockedByContracts += line.quantidade;
    conflicts.push({
      contratoNumero: rental.numero,
      clienteNome: rental.clienteNome,
      dataRetirada: rental.dataRetirada,
      dataDevolucao: effectiveEnd,
      quantidade: line.quantidade,
      status: rental.status,
    });
  }

  const availableQty = Math.max(0, baseStock + thirdPartyQty - maintenanceQty - blockedByContracts);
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
