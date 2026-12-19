import type { CatalogItem } from '../catalogo/types';
import { addDaysLocal, type LocalDate } from '../../shared/utils/dates';
import type {
  DailyAvailabilityDetail,
  DailyAvailabilityResult,
  MaintenanceOrder,
  StockAllocation,
  ThirdPartyRentalStock,
} from './types';

function isDateInRange(dateStr: LocalDate, start: LocalDate, end: LocalDate): boolean {
  return dateStr >= start && dateStr <= end;
}

/**
 * Motor base de disponibilidade por data do ZiNC.
 * Utilizado pelo mapa de calor do Estoque (Prompt 7) e reutilizado pelo módulo de Locação (Prompt 9).
 */
export function computeProductAvailabilityOnDate(
  product: CatalogItem,
  dateStr: LocalDate,
  allocations: StockAllocation[],
  maintenanceOrders: MaintenanceOrder[],
  thirdPartyItems: ThirdPartyRentalStock[]
): DailyAvailabilityResult {
  const totalProprio = product.status === 'inativo' || product.status === 'descontinuado'
    ? 0
    : Math.max(0, product.estoqueTotal);

  const detalhes: DailyAvailabilityDetail[] = [];

  const terceiros = thirdPartyItems
    .filter((t) => t.productId === product.id && isDateInRange(dateStr, t.dataInicio, t.dataFim))
    .reduce((sum, t) => {
      detalhes.push({
        label: `Subaluguel · ${t.fornecedor}`,
        status: 'terceiros',
        quantidade: t.quantidade,
        referencia: `${t.dataInicio} → ${t.dataFim}`,
      });
      return sum + t.quantidade;
    }, 0);

  let reservado = 0;
  let naRua = 0;
  let higienizacao = 0;

  for (const alloc of allocations) {
    if (alloc.productId !== product.id) continue;
    if (!isDateInRange(dateStr, alloc.dataInicio, alloc.dataFim)) continue;

    if (alloc.status === 'na_rua') naRua += alloc.quantidade;
    else if (alloc.status === 'higienizacao') higienizacao += alloc.quantidade;
    else reservado += alloc.quantidade;

    detalhes.push({
      label: alloc.clienteNome,
      status: alloc.status,
      quantidade: alloc.quantidade,
      referencia: alloc.contratoNumero,
    });
  }

  const emManutencao = maintenanceOrders
    .filter((m) => m.productId === product.id && m.status !== 'concluida')
    .reduce((sum, m) => {
      detalhes.push({
        label: `${m.tipo === 'higienizacao' ? 'Higienização' : 'Manutenção'} · ${m.responsavel}`,
        status: 'manutencao',
        quantidade: m.quantidade,
        referencia: m.codigo,
      });
      return sum + m.quantidade;
    }, 0);

  const totalBloqueado = reservado + naRua + higienizacao + emManutencao;
  const capacidade = totalProprio + terceiros;
  const livre = Math.max(0, capacidade - totalBloqueado);

  let statusHeatmap: DailyAvailabilityResult['statusHeatmap'] = 'livre';
  if (livre === 0) statusHeatmap = 'esgotado';
  else if (capacidade > 0 && livre / capacidade <= 0.45) statusHeatmap = 'parcial';

  return {
    date: dateStr,
    totalProprio,
    terceiros,
    reservado,
    naRua,
    higienizacao,
    emManutencao,
    livre,
    statusHeatmap,
    detalhes,
  };
}

/** Calcula a disponibilidade mínima garantida dentro de um período [startDate, endDate]. */
export function computePeriodAvailability(
  product: CatalogItem,
  startDate: LocalDate,
  endDate: LocalDate,
  allocations: StockAllocation[],
  maintenanceOrders: MaintenanceOrder[],
  thirdPartyItems: ThirdPartyRentalStock[]
): {
  minFree: number;
  worstDate: LocalDate;
  daysChecked: number;
  dailyBreakdown: DailyAvailabilityResult[];
} {
  const safeStart = startDate <= endDate ? startDate : endDate;
  const safeEnd = startDate <= endDate ? endDate : startDate;

  const dailyBreakdown: DailyAvailabilityResult[] = [];
  let cursor = safeStart;
  let guard = 0;

  while (cursor <= safeEnd && guard < 90) {
    dailyBreakdown.push(
      computeProductAvailabilityOnDate(product, cursor, allocations, maintenanceOrders, thirdPartyItems)
    );
    cursor = addDaysLocal(cursor, 1);
    guard += 1;
  }

  let minFree = Infinity;
  let worstDate = safeStart;
  for (const day of dailyBreakdown) {
    if (day.livre < minFree) {
      minFree = day.livre;
      worstDate = day.date;
    }
  }

  return {
    minFree: Number.isFinite(minFree) ? minFree : 0,
    worstDate,
    daysChecked: dailyBreakdown.length,
    dailyBreakdown,
  };
}

/** Gera todos os dias de um mês (0 = jan .. 11 = dez) com quantidade livre para mapa de calor. */
export function buildMonthlyAvailabilityMap(
  product: CatalogItem,
  year: number,
  monthZeroBased: number,
  allocations: StockAllocation[],
  maintenanceOrders: MaintenanceOrder[],
  thirdPartyItems: ThirdPartyRentalStock[]
): DailyAvailabilityResult[] {
  const daysInMonth = new Date(Date.UTC(year, monthZeroBased + 1, 0)).getUTCDate();
  const mm = String(monthZeroBased + 1).padStart(2, '0');
  const results: DailyAvailabilityResult[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, '0');
    const dateStr = `${year}-${mm}-${dd}`;
    results.push(
      computeProductAvailabilityOnDate(product, dateStr, allocations, maintenanceOrders, thirdPartyItems)
    );
  }
  return results;
}
