import { addDaysLocal, diffDaysLocal, formatDateBR } from '../../shared/utils/dates';
import { formatBRL, multiplyCents, roundHalfUp, type Cents } from '../../shared/utils/money';
import type { TeamUser } from '../acesso/types';
import type { CatalogCategory, CatalogItem } from '../catalogo/types';
import type { Customer } from '../clientes/types';
import type { LostDemandEntry, MaintenanceOrder } from '../estoque/types';
import { normalizeLocalDate } from '../financeiro/financeCalculations';
import type { CommissionPayout, ComputedPayable, ComputedReceivable, DreMonthlyReport } from '../financeiro/types';
import type { RentalAddendum } from '../locacao/advanced/types';
import type { RentalContract } from '../locacao/types';
import type { DailyStepRecord, RentalOperationCardState } from '../operacao/types';
import type { QuoteRecord } from '../orcamentos/types';
import type { CashRegisterSession, PdvSale } from '../pdv/types';

export type PeriodPreset = 'hoje' | 'semana' | 'mes' | 'ano' | 'personalizado';

export type ReportCategoryId =
  | 'resumo_dono'
  | 'locacoes'
  | 'faturamento'
  | 'estoque'
  | 'roi'
  | 'avarias'
  | 'clientes'
  | 'orcamentos'
  | 'financeiro'
  | 'operacao'
  | 'pdv';

export interface ReportPeriodRange {
  preset: PeriodPreset;
  startIso: string;
  endIso: string;
  prevStartIso: string;
  prevEndIso: string;
  totalDays: number;
  label: string;
}

export interface ReportKpi {
  label: string;
  value: string;
  deltaLabel: string;
  positiveIsGood?: boolean;
  deltaNum?: number;
}

export interface ReportOutput {
  id: ReportCategoryId;
  categoryGroup: 'Executivo' | 'Comercial' | 'Estoque & Patrimônio' | 'Financeiro' | 'Operação';
  title: string;
  oneLineSummary: string;
  attentionCallout: string;
  attentionTone: 'ok' | 'warning' | 'danger';
  kpis: ReportKpi[];
  chartTitle: string;
  chartType: 'bar' | 'area';
  chartData: Array<Record<string, string | number>>;
  chartBars: Array<{ key: string; name: string; color: string }>;
  columns: string[];
  rows: Array<Array<string | number>>;
  whatsappText?: string;
}

export interface ReportsSourceData {
  todayIso: string;
  period: ReportPeriodRange;
  rentals: RentalContract[];
  addendums: RentalAddendum[];
  quotes: QuoteRecord[];
  sales: PdvSale[];
  register: CashRegisterSession | null;
  pastRegisters: CashRegisterSession[];
  products: CatalogItem[];
  categories: CatalogCategory[];
  customers: Customer[];
  maintenanceOrders: MaintenanceOrder[];
  lostDemands: LostDemandEntry[];
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  dre: DreMonthlyReport;
  commissions: CommissionPayout[];
  dailySteps: DailyStepRecord[];
  cardsByRentalId: Record<string, RentalOperationCardState>;
  users: TeamUser[];
  companyName: string;
}

export function resolvePeriodRange(
  preset: PeriodPreset,
  todayIso: string,
  customStart?: string,
  customEnd?: string
): ReportPeriodRange {
  const safeToday = normalizeLocalDate(todayIso);
  let startIso = safeToday;
  let endIso = safeToday;
  let label = `Hoje (${formatDateBR(safeToday)})`;

  if (preset === 'semana') {
    startIso = addDaysLocal(safeToday, -6);
    endIso = safeToday;
    label = `Últimos 7 dias (${formatDateBR(startIso)} a ${formatDateBR(endIso)})`;
  } else if (preset === 'mes') {
    startIso = `${safeToday.slice(0, 7)}-01`;
    const [y, m] = safeToday.slice(0, 7).split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    endIso = `${safeToday.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
    label = `Mês atual (${safeToday.slice(5, 7)}/${safeToday.slice(0, 4)})`;
  } else if (preset === 'ano') {
    const year = safeToday.slice(0, 4);
    startIso = `${year}-01-01`;
    endIso = `${year}-12-31`;
    label = `Ano ${year}`;
  } else if (preset === 'personalizado') {
    startIso = normalizeLocalDate(customStart, `${safeToday.slice(0, 7)}-01`);
    endIso = normalizeLocalDate(customEnd, safeToday);
    if (endIso < startIso) endIso = startIso;
    label = `${formatDateBR(startIso)} a ${formatDateBR(endIso)}`;
  }

  const totalDays = Math.max(1, diffDaysLocal(startIso, endIso) + 1);
  const prevEndIso = addDaysLocal(startIso, -1);
  const prevStartIso = addDaysLocal(prevEndIso, -(totalDays - 1));

  return {
    preset,
    startIso,
    endIso,
    prevStartIso,
    prevEndIso,
    totalDays,
    label,
  };
}

function inRange(dateRaw: string | undefined, startIso: string, endIso: string, fallback: string): boolean {
  const iso = normalizeLocalDate(dateRaw, fallback);
  return iso >= startIso && iso <= endIso;
}

function calcDelta(current: number, previous: number): { label: string; num: number } {
  if (previous <= 0) {
    if (current <= 0) return { label: '0% vs ant.', num: 0 };
    return { label: '+100% vs ant.', num: 100 };
  }
  const pct = roundHalfUp(((current - previous) * 100) / previous);
  return { label: `${pct >= 0 ? '+' : ''}${pct}% vs ant.`, num: pct };
}

export const REPORT_CATALOG: Array<{
  id: ReportCategoryId;
  categoryGroup: ReportOutput['categoryGroup'];
  title: string;
  keywords: string;
}> = [
  { id: 'resumo_dono', categoryGroup: 'Executivo', title: 'Relatório Mensal do Dono (1 pág.)', keywords: 'executivo resumo whatsapp pdf dono' },
  { id: 'locacoes', categoryGroup: 'Comercial', title: 'Locações e Contratos', keywords: 'atraso aditivo cancelamento bloqueio' },
  { id: 'faturamento', categoryGroup: 'Financeiro', title: 'Faturamento e Ticket Médio', keywords: 'receita pagamento sazonalidade pdv servico' },
  { id: 'estoque', categoryGroup: 'Estoque & Patrimônio', title: 'Estoque, Utilização e Parados', keywords: 'utilizacao parado patrimonio demanda perdida' },
  { id: 'roi', categoryGroup: 'Estoque & Patrimônio', title: 'ROI por Peça / Produto', keywords: 'retorno investimento compra descartar vender' },
  { id: 'avarias', categoryGroup: 'Estoque & Patrimônio', title: 'Avarias, Quebras e Perdas', keywords: 'dano perda cobrado prejuizo' },
  { id: 'clientes', categoryGroup: 'Comercial', title: 'Clientes e Origem', keywords: 'vip recorrente inativo instagram indicacao' },
  { id: 'orcamentos', categoryGroup: 'Comercial', title: 'Orçamentos e Conversão', keywords: 'conversao perda atendente fechamento' },
  { id: 'financeiro', categoryGroup: 'Financeiro', title: 'Financeiro, DRE e Comissões', keywords: 'receber pagar inadimplencia fluxo dre comissao' },
  { id: 'operacao', categoryGroup: 'Operação', title: 'Operação, Entregas e Equipe', keywords: 'prazo atraso produtividade separacao' },
  { id: 'pdv', categoryGroup: 'Operação', title: 'PDV · Vendas e Caixas', keywords: 'balcao operador fechamento diferenca' },
];

export function buildReportOutput(
  id: ReportCategoryId,
  data: ReportsSourceData
): ReportOutput {
  const { period, todayIso } = data;
  const activeRentalsAll = data.rentals.filter((r) => r.status !== 'cancelada');

  const rentalsCur = data.rentals.filter((r) =>
    inRange(r.dataEvento, period.startIso, period.endIso, todayIso)
  );
  const rentalsPrev = data.rentals.filter((r) =>
    inRange(r.dataEvento, period.prevStartIso, period.prevEndIso, todayIso)
  );
  const activeCur = rentalsCur.filter((r) => r.status !== 'cancelada');
  const activePrev = rentalsPrev.filter((r) => r.status !== 'cancelada');

  const salesCur = data.sales.filter(
    (s) => s.status === 'concluida' && inRange(s.dataHora, period.startIso, period.endIso, todayIso)
  );
  const salesPrev = data.sales.filter(
    (s) => s.status === 'concluida' && inRange(s.dataHora, period.prevStartIso, period.prevEndIso, todayIso)
  );

  // ---------- 1) LOCAÇÕES ----------
  if (id === 'locacoes') {
    const cancelledCur = rentalsCur.filter((r) => r.status === 'cancelada');
    const overdueCur = activeCur.filter(
      (r) =>
        (r.status === 'na_rua' || r.status === 'em_evento' || r.status === 'aguardando_devolucao') &&
        r.dataDevolucaoPrevista < todayIso
    );
    const avgBlockedDays =
      activeCur.length > 0
        ? (
            activeCur.reduce(
              (s, r) => s + Math.max(1, diffDaysLocal(r.dataRetirada, r.dataDevolucaoPrevista) + 1),
              0
            ) / activeCur.length
          ).toFixed(1)
        : '0.0';
    const addendumsCur = data.addendums.filter((a) =>
      inRange(a.criadoEm, period.startIso, period.endIso, todayIso)
    );
    const dCount = calcDelta(activeCur.length, activePrev.length);

    // Agrupa por tipo de evento
    const byType = new Map<string, { qtd: number; valorCents: Cents }>();
    for (const r of activeCur) {
      const prev = byType.get(r.eventoTipo) ?? { qtd: 0, valorCents: 0 };
      byType.set(r.eventoTipo, { qtd: prev.qtd + 1, valorCents: prev.valorCents + r.totalCents });
    }

    return {
      id: 'locacoes',
      categoryGroup: 'Comercial',
      title: 'Locações e Contratos',
      oneLineSummary: `Contratos de locação no período (${period.label}), dias bloqueados de estoque, aditivos, atrasos e cancelamentos.`,
      attentionCallout:
        overdueCur.length > 0
          ? `${overdueCur.length} devolução(ões) em atraso e ${cancelledCur.length} cancelamento(s) neste período.`
          : `${activeCur.length} locação(ões) ativa(s) sem atrasos críticos no período (${addendumsCur.length} aditivo(s)).`,
      attentionTone: overdueCur.length > 0 ? 'warning' : 'ok',
      kpis: [
        { label: 'Locações no período', value: String(activeCur.length), deltaLabel: dCount.label, deltaNum: dCount.num },
        { label: 'Média de bloqueio', value: `${avgBlockedDays} dias`, deltaLabel: 'retirada até devolução' },
        { label: 'Atrasos / Aditivos', value: `${overdueCur.length} / ${addendumsCur.length}`, deltaLabel: 'atrasos / aditivos' },
        { label: 'Cancelamentos', value: String(cancelledCur.length), deltaLabel: `${rentalsCur.length} contratos totais` },
      ],
      chartTitle: 'Locações por tipo de evento',
      chartType: 'bar',
      chartData: Array.from(byType.entries()).map(([tipo, v]) => ({
        nome: tipo,
        contratos: v.qtd,
        receita: Math.round(v.valorCents / 100),
      })),
      chartBars: [{ key: 'contratos', name: 'Contratos', color: '#163BB8' }],
      columns: ['Contrato', 'Cliente', 'Evento', 'Retirada → Devolução', 'Responsável', 'Status', 'Total'],
      rows: rentalsCur.map((r) => [
        r.numero,
        r.clienteNome,
        r.eventoTipo,
        `${formatDateBR(r.dataRetirada)} → ${formatDateBR(r.dataDevolucaoPrevista)}`,
        r.equipeResponsavel || 'Balcão',
        r.status,
        formatBRL(r.totalCents),
      ]),
    };
  }

  // ---------- 2) FATURAMENTO ----------
  if (id === 'faturamento') {
    const rentalTotalCur = activeCur.reduce((s, r) => s + r.totalCents, 0);
    const rentalTotalPrev = activePrev.reduce((s, r) => s + r.totalCents, 0);
    const pdvTotalCur = salesCur.reduce((s, x) => s + x.totalCents, 0);
    const pdvTotalPrev = salesPrev.reduce((s, x) => s + x.totalCents, 0);
    const servicesCur = activeCur.reduce(
      (s, r) => s + r.freteCents + r.montagemCents + r.taxaUrgenciaCents,
      0
    );
    const grandCur = rentalTotalCur + pdvTotalCur;
    const grandPrev = rentalTotalPrev + pdvTotalPrev;
    const ticketCur = activeCur.length > 0 ? Math.round(rentalTotalCur / activeCur.length) : 0;
    const dRev = calcDelta(grandCur, grandPrev);

    // Por forma de pagamento
    const byMethod = new Map<string, Cents>();
    for (const r of activeCur) {
      for (const p of r.pagamentos) {
        byMethod.set(p.metodo, (byMethod.get(p.metodo) ?? 0) + p.valorCents);
      }
    }
    for (const s of salesCur) {
      for (const p of s.pagamentos) {
        byMethod.set(p.metodo, (byMethod.get(p.metodo) ?? 0) + p.valorCents);
      }
    }

    // Sazonalidade mensal (12 meses do ano corrente)
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const yearPrefix = todayIso.slice(0, 4);
    const seasonalChart = months.map((m, idx) => {
      const ym = `${yearPrefix}-${String(idx + 1).padStart(2, '0')}`;
      const locRev = activeRentalsAll
        .filter((r) => r.dataEvento.startsWith(ym))
        .reduce((s, r) => s + r.totalCents, 0);
      return { mes: m, locacoes: Math.round(locRev / 100) };
    });

    return {
      id: 'faturamento',
      categoryGroup: 'Financeiro',
      title: 'Faturamento e Ticket Médio',
      oneLineSummary: `Receita consolidada por canal (locação, PDV e serviços), formas de pagamento e sazonalidade anual.`,
      attentionCallout:
        grandCur > 0
          ? `Ticket médio das locações em ${formatBRL(ticketCur)}; serviços (frete/montagem) representam ${roundHalfUp((servicesCur * 100) / Math.max(1, grandCur))}% da receita.`
          : `Sem faturamento registrado neste recorte de período.`,
      attentionTone: grandCur > 0 ? 'ok' : 'warning',
      kpis: [
        { label: 'Faturamento Total', value: formatBRL(grandCur), deltaLabel: dRev.label, deltaNum: dRev.num },
        { label: 'Locações (itens)', value: formatBRL(rentalTotalCur - servicesCur), deltaLabel: `${activeCur.length} contrato(s)` },
        { label: 'Serviços (Frete/Mont.)', value: formatBRL(servicesCur), deltaLabel: 'taxas operacionais' },
        { label: 'PDV + Ticket Médio', value: formatBRL(pdvTotalCur), deltaLabel: `Ticket Loc.: ${formatBRL(ticketCur)}` },
      ],
      chartTitle: `Sazonalidade mensal (${yearPrefix}) em R$`,
      chartType: 'area',
      chartData: seasonalChart,
      chartBars: [{ key: 'locacoes', name: 'Faturamento (R$)', color: '#163BB8' }],
      columns: ['Canal / Forma de pagamento', 'Origem', 'Total recebido / contratado', 'Participação %'],
      rows: [
        ['Locações (peças e kits)', 'Contratos', formatBRL(Math.max(0, rentalTotalCur - servicesCur)), `${roundHalfUp(((rentalTotalCur - servicesCur) * 100) / Math.max(1, grandCur))}%`],
        ['Serviços (Frete, Montagem, Urgência)', 'Contratos', formatBRL(servicesCur), `${roundHalfUp((servicesCur * 100) / Math.max(1, grandCur))}%`],
        ['PDV · Vendas rápidas', 'Balcão', formatBRL(pdvTotalCur), `${roundHalfUp((pdvTotalCur * 100) / Math.max(1, grandCur))}%`],
        ...Array.from(byMethod.entries()).map(([m, val]) => [
          `Pagamento: ${m.toUpperCase()}`,
          'Recebimentos',
          formatBRL(val),
          `${roundHalfUp((val * 100) / Math.max(1, grandCur))}%`,
        ]),
      ],
    };
  }

  // ---------- 3) ESTOQUE & UTILIZAÇÃO ----------
  if (id === 'estoque') {
    const activeItems = data.products.filter((p) => !p.excluidoEm && p.tipo !== 'servico');
    const patrimonioCents = activeItems.reduce(
      (s, p) => s + multiplyCents(p.custoCompraCents || p.valorReposicaoCents, p.estoqueTotal),
      0
    );

    const itemStats = activeItems.map((p) => {
      let qtyRented = 0;
      let pieceDaysOut = 0;
      let revenueCents = 0;
      for (const r of activeRentalsAll) {
        const line = r.itens.find((i) => i.productId === p.id);
        if (!line) continue;
        const rStart = normalizeLocalDate(r.dataRetirada, period.startIso);
        const rEnd = normalizeLocalDate(r.dataDevolucaoPrevista, period.endIso);
        const overlapStart = rStart > period.startIso ? rStart : period.startIso;
        const overlapEnd = rEnd < period.endIso ? rEnd : period.endIso;
        const daysInPeriod =
          overlapEnd >= overlapStart ? diffDaysLocal(overlapStart, overlapEnd) + 1 : 0;
        qtyRented += line.quantidade;
        pieceDaysOut += line.quantidade * daysInPeriod;
        revenueCents += multiplyCents(line.valorUnitarioCents, line.quantidade);
      }
      const capacityPieceDays = Math.max(1, p.estoqueTotal * period.totalDays);
      const utilizationPct = Math.min(100, roundHalfUp((pieceDaysOut * 100) / capacityPieceDays));
      return {
        item: p,
        qtyRented,
        pieceDaysOut,
        utilizationPct,
        revenueCents,
        idle: qtyRented === 0,
      };
    });

    const idleItems = itemStats.filter((x) => x.idle);
    const avgUtilization =
      itemStats.length > 0
        ? roundHalfUp(itemStats.reduce((s, x) => s + x.utilizationPct, 0) / itemStats.length)
        : 0;
    const sortedTop = [...itemStats].sort((a, b) => b.utilizationPct - a.utilizationPct || b.qtyRented - a.qtyRented);

    return {
      id: 'estoque',
      categoryGroup: 'Estoque & Patrimônio',
      title: 'Estoque, Taxa de Utilização e Itens Parados',
      oneLineSummary: `Mostra taxa de utilização (tempo fora de casa / capacidade no período), peças paradas, patrimônio e demanda perdida.`,
      attentionCallout:
        idleItems.length > 0
          ? `${idleItems.length} item(ns) sem nenhuma locação registrada e ${data.lostDemands.length} pedido(s) de demanda perdida.`
          : `Todo o catálogo ativo teve giro no período (utilização média de ${avgUtilization}%).`,
      attentionTone: idleItems.length > 0 ? 'warning' : 'ok',
      kpis: [
        { label: 'Patrimônio em estoque', value: formatBRL(patrimonioCents), deltaLabel: `${activeItems.length} itens ativos` },
        { label: 'Taxa média de utilização', value: `${avgUtilization}%`, deltaLabel: `base ${period.totalDays} dia(s)` },
        { label: 'Itens parados (0 locações)', value: String(idleItems.length), deltaLabel: 'oportunidade de promoção' },
        { label: 'Demanda perdida', value: String(data.lostDemands.length), deltaLabel: 'pedidos sem disponibilidade' },
      ],
      chartTitle: 'Taxa de utilização (%) por item (Top 8)',
      chartType: 'bar',
      chartData: sortedTop.slice(0, 8).map((x) => ({
        nome: x.item.nome.slice(0, 16),
        utilizacao: x.utilizationPct,
      })),
      chartBars: [{ key: 'utilizacao', name: 'Utilização %', color: '#15803D' }],
      columns: ['Código', 'Produto', 'Estoque', 'Qtd locada', 'Utilização %', 'Patrimônio', 'Situação'],
      rows: sortedTop.map((x) => [
        x.item.codigo,
        x.item.nome,
        x.item.estoqueTotal,
        x.qtyRented,
        `${x.utilizationPct}%`,
        formatBRL(multiplyCents(x.item.custoCompraCents || x.item.valorReposicaoCents, x.item.estoqueTotal)),
        x.idle ? 'Parado (sem locação)' : x.utilizationPct >= 40 ? 'Alta procura' : 'Normal',
      ]),
    };
  }

  // ---------- 4) ROI POR PEÇA / PRODUTO ----------
  if (id === 'roi') {
    const activeItems = data.products.filter((p) => !p.excluidoEm && p.tipo !== 'servico');
    const roiList = activeItems.map((p) => {
      const investCompra = multiplyCents(p.custoCompraCents || p.valorReposicaoCents, p.estoqueTotal);
      const maintCost = data.maintenanceOrders
        .filter((m) => m.productId === p.id)
        .reduce((s, m) => s + m.custoCents, 0);
      const totalCost = investCompra + maintCost;

      const accumulatedRevenue = activeRentalsAll.reduce((s, r) => {
        const line = r.itens.find((i) => i.productId === p.id);
        return s + (line ? multiplyCents(line.valorUnitarioCents, line.quantidade) : 0);
      }, 0);

      const roiPct = totalCost > 0 ? roundHalfUp(((accumulatedRevenue - totalCost) * 100) / totalCost) : 0;
      const paybackMonths =
        accumulatedRevenue > 0
          ? `${Math.max(1, Math.round(totalCost / accumulatedRevenue))} mês(es)`
          : 'Sem retorno ainda';
      const lostCount = data.lostDemands.filter((ld) => ld.productId === p.id).length;

      let recommendation = 'Manter no acervo';
      if (lostCount > 0 || roiPct >= 30) recommendation = 'Comprar mais';
      else if (accumulatedRevenue === 0) recommendation = 'Promover ou vender/descartar';

      return { p, totalCost, accumulatedRevenue, roiPct, paybackMonths, recommendation };
    });

    const totalInvest = roiList.reduce((s, x) => s + x.totalCost, 0);
    const totalRev = roiList.reduce((s, x) => s + x.accumulatedRevenue, 0);
    const buyMoreCount = roiList.filter((x) => x.recommendation === 'Comprar mais').length;
    const discardCount = roiList.filter((x) => x.recommendation.includes('vender')).length;
    const sorted = [...roiList].sort((a, b) => b.roiPct - a.roiPct);

    return {
      id: 'roi',
      categoryGroup: 'Estoque & Patrimônio',
      title: 'ROI por Peça / Produto',
      oneLineSummary: `Compara custo de compra + manutenção contra receita acumulada por produto, com sugestão de compra ou venda/descarte.`,
      attentionCallout: `${buyMoreCount} produto(s) com sugestão de "Comprar mais" e ${discardCount} parado(s) para avaliar venda/descarte.`,
      attentionTone: discardCount > 0 ? 'warning' : 'ok',
      kpis: [
        { label: 'Investimento total (compra + man.)', value: formatBRL(totalInvest), deltaLabel: `${activeItems.length} produtos` },
        { label: 'Receita acumulada', value: formatBRL(totalRev), deltaLabel: 'contratos ativos' },
        { label: 'ROI médio do acervo', value: `${totalInvest > 0 ? roundHalfUp(((totalRev - totalInvest) * 100) / totalInvest) : 0}%`, deltaLabel: 'retorno sobre custo' },
        { label: 'Sugestão Comprar / Vender', value: `${buyMoreCount} / ${discardCount}`, deltaLabel: 'ações recomendadas' },
      ],
      chartTitle: 'Receita acumulada vs Investimento (R$)',
      chartType: 'bar',
      chartData: sorted.slice(0, 7).map((x) => ({
        nome: x.p.nome.slice(0, 14),
        investido: Math.round(x.totalCost / 100),
        receita: Math.round(x.accumulatedRevenue / 100),
      })),
      chartBars: [
        { key: 'investido', name: 'Custo Total (R$)', color: '#CBD5E1' },
        { key: 'receita', name: 'Receita (R$)', color: '#163BB8' },
      ],
      columns: ['Produto', 'Compra + Manut.', 'Receita Acum.', 'ROI %', 'Retorno est.', 'Recomendação'],
      rows: sorted.map((x) => [
        x.p.nome,
        formatBRL(x.totalCost),
        formatBRL(x.accumulatedRevenue),
        `${x.roiPct}%`,
        x.paybackMonths,
        x.recommendation,
      ]),
    };
  }

  // ---------- 5) AVARIAS E PERDAS ----------
  if (id === 'avarias') {
    const damageRows: Array<[string, string, number, string, string]> = [];
    let totalChargedCents = 0;
    let totalLostCents = 0;

    for (const r of data.rentals) {
      if (r.cobrancaDanosCents > 0) totalChargedCents += r.cobrancaDanosCents;
      for (const line of r.itens) {
        if (line.returnedBrokenQty > 0 || line.returnedLostQty > 0) {
          const loss = multiplyCents(
            line.valorReposicaoCents,
            line.returnedBrokenQty + line.returnedLostQty
          );
          totalLostCents += loss;
          damageRows.push([
            line.nome,
            r.clienteNome,
            line.returnedBrokenQty + line.returnedLostQty,
            formatBRL(r.cobrancaDanosCents),
            formatBRL(loss),
          ]);
        }
      }
    }

    for (const m of data.maintenanceOrders) {
      if (m.tipo === 'conserto' || m.tipo === 'descarte') {
        totalLostCents += m.custoCents;
        damageRows.push([
          m.produtoNome,
          m.responsavel || 'Interno',
          m.quantidade,
          formatBRL(0),
          formatBRL(m.custoCents),
        ]);
      }
    }

    return {
      id: 'avarias',
      categoryGroup: 'Estoque & Patrimônio',
      title: 'Avarias e Perdas',
      oneLineSummary: `Acompanha itens quebrados, extraviados ou em conserto por cliente, comparando valor cobrado versus prejuízo.`,
      attentionCallout:
        totalLostCents > totalChargedCents
          ? `Prejuízo não ressarcido de ${formatBRL(totalLostCents - totalChargedCents)} entre perdas e consertos.`
          : `Cobranças de avaria cobrem integralmente os custos de reposição registrados.`,
      attentionTone: totalLostCents > totalChargedCents ? 'warning' : 'ok',
      kpis: [
        { label: 'Ocorrências registradas', value: String(damageRows.length), deltaLabel: 'avarias + consertos' },
        { label: 'Valor cobrado de clientes', value: formatBRL(totalChargedCents), deltaLabel: 'indenizações' },
        { label: 'Valor perdido / custo', value: formatBRL(totalLostCents), deltaLabel: 'reposição + conserto' },
        { label: 'Saldo líquido avarias', value: formatBRL(totalChargedCents - totalLostCents), deltaLabel: 'cobrado menos custo' },
      ],
      chartTitle: 'Cobrado × Prejuízo / Custo (R$)',
      chartType: 'bar',
      chartData: [
        { nome: 'Cobrado', valor: Math.round(totalChargedCents / 100) },
        { nome: 'Custo/Perda', valor: Math.round(totalLostCents / 100) },
      ],
      chartBars: [{ key: 'valor', name: 'Valor (R$)', color: '#E11D48' }],
      columns: ['Item', 'Cliente / Origem', 'Qtd', 'Valor cobrado', 'Valor perdido / custo'],
      rows: damageRows.length > 0 ? damageRows : [['Nenhuma avaria crítica registrada', '-', 0, 'R$ 0,00', 'R$ 0,00']],
    };
  }

  // ---------- 6) CLIENTES ----------
  if (id === 'clientes') {
    const activeCust = data.customers.filter((c) => !c.anonimizado);
    const recurring = activeCust.filter((c) => c.locacoesCount > 1);
    const newCust = activeCust.filter((c) => c.locacoesCount <= 1);
    const inactive = activeCust.filter(
      (c) => !c.ultimaLocacaoData || diffDaysLocal(normalizeLocalDate(c.ultimaLocacaoData, todayIso), todayIso) > 90
    );
    const originMap = new Map<string, number>();
    for (const c of activeCust) {
      originMap.set(c.origem, (originMap.get(c.origem) ?? 0) + 1);
    }
    const sortedClients = [...activeCust].sort((a, b) => b.totalGastoCents - a.totalGastoCents);

    return {
      id: 'clientes',
      categoryGroup: 'Comercial',
      title: 'Clientes: Ranking, Recorrência e Origem',
      oneLineSummary: `Classifica os melhores clientes por receita, novos versus recorrentes, inativos há mais de 90 dias e canal de origem.`,
      attentionCallout: `${inactive.length} cliente(s) sem locar há mais de 90 dias — ótima lista para campanha de retorno no WhatsApp.`,
      attentionTone: inactive.length > 0 ? 'warning' : 'ok',
      kpis: [
        { label: 'Total de clientes ativos', value: String(activeCust.length), deltaLabel: 'base cadastrada' },
        { label: 'Novos × Recorrentes', value: `${newCust.length} / ${recurring.length}`, deltaLabel: '1 locação vs +1 locação' },
        { label: 'Inativos (+90 dias)', value: String(inactive.length), deltaLabel: 'oportunidade reativação' },
        { label: 'Top cliente', value: sortedClients[0]?.nome.split(' ')[0] ?? '-', deltaLabel: formatBRL(sortedClients[0]?.totalGastoCents ?? 0) },
      ],
      chartTitle: 'Clientes por canal de origem',
      chartType: 'bar',
      chartData: Array.from(originMap.entries()).map(([orig, qtd]) => ({ nome: orig, clientes: qtd })),
      chartBars: [{ key: 'clientes', name: 'Clientes', color: '#163BB8' }],
      columns: ['Cliente', 'Origem', 'Locações', 'Última locação', 'Total gasto'],
      rows: sortedClients.map((c) => [
        c.nome,
        c.origem,
        c.locacoesCount,
        c.ultimaLocacaoData ? formatDateBR(c.ultimaLocacaoData) : 'Nunca locou',
        formatBRL(c.totalGastoCents),
      ]),
    };
  }

  // ---------- 7) ORÇAMENTOS ----------
  if (id === 'orcamentos') {
    const quotesCur = data.quotes.filter((q) =>
      inRange(q.criadoEm, period.startIso, period.endIso, todayIso)
    );
    const baseQuotes = quotesCur.length > 0 ? quotesCur : data.quotes;
    const converted = baseQuotes.filter((q) => q.status === 'convertido' || q.status === 'aprovado');
    const lost = baseQuotes.filter((q) => q.status === 'recusado' || q.status === 'expirado');
    const convRate = baseQuotes.length > 0 ? roundHalfUp((converted.length * 100) / baseQuotes.length) : 0;

    const byAttendant = new Map<string, { total: number; conv: number; valCents: Cents }>();
    for (const q of baseQuotes) {
      const att = q.atendente || 'Equipe';
      const prev = byAttendant.get(att) ?? { total: 0, conv: 0, valCents: 0 };
      const isConv = q.status === 'convertido' || q.status === 'aprovado';
      byAttendant.set(att, {
        total: prev.total + 1,
        conv: prev.conv + (isConv ? 1 : 0),
        valCents: prev.valCents + q.totalCents,
      });
    }

    return {
      id: 'orcamentos',
      categoryGroup: 'Comercial',
      title: 'Orçamentos: Conversão, Perdas e Atendentes',
      oneLineSummary: `Mede taxa de conversão de propostas em contratos, motivos de recusa/expiração e desempenho por atendente.`,
      attentionCallout:
        lost.length > 0
          ? `${lost.length} orçamento(s) perdido(s) ou expirado(s) — acompanhe os motivos e faça retorno rápido.`
          : `Excelente! Taxa de aprovação/conversão atual de ${convRate}%.`,
      attentionTone: lost.length > 0 ? 'warning' : 'ok',
      kpis: [
        { label: 'Orçamentos analisados', value: String(baseQuotes.length), deltaLabel: 'propostas emitidas' },
        { label: 'Taxa de conversão', value: `${convRate}%`, deltaLabel: `${converted.length} convertido(s)` },
        { label: 'Perdidos / Expirados', value: String(lost.length), deltaLabel: 'revisar preço/prazo' },
        { label: 'Valor em aberto', value: formatBRL(baseQuotes.filter((q) => q.status === 'enviado' || q.status === 'rascunho').reduce((s, q) => s + q.totalCents, 0)), deltaLabel: 'em negociação' },
      ],
      chartTitle: 'Propostas por atendente',
      chartType: 'bar',
      chartData: Array.from(byAttendant.entries()).map(([att, info]) => ({
        nome: att.split(' ')[0],
        total: info.total,
        convertidos: info.conv,
      })),
      chartBars: [
        { key: 'total', name: 'Enviados', color: '#CBD5E1' },
        { key: 'convertidos', name: 'Convertidos', color: '#15803D' },
      ],
      columns: ['Orçamento', 'Cliente', 'Atendente', 'Status', 'Motivo perda / retorno', 'Valor'],
      rows: baseQuotes.map((q) => [
        q.numero,
        q.clienteNome,
        q.atendente,
        q.status,
        q.motivoRecusa || (q.rentalConvertidaNumero ? `Virou ${q.rentalConvertidaNumero}` : '-'),
        formatBRL(q.totalCents),
      ]),
    };
  }

  // ---------- 8) FINANCEIRO ----------
  if (id === 'financeiro') {
    const recOpen = data.receivables.filter((r) => r.status !== 'pago' && r.status !== 'estornado');
    const overdue = data.receivables.filter((r) => r.status === 'atrasado');
    const payOpen = data.payables.filter((p) => p.status !== 'pago' && p.status !== 'estornado');
    const inadimplenciaPct =
      data.receivables.length > 0
        ? roundHalfUp((overdue.length * 100) / data.receivables.length)
        : 0;

    return {
      id: 'financeiro',
      categoryGroup: 'Financeiro',
      title: 'Financeiro: Receber, Pagar, Inadimplência e DRE',
      oneLineSummary: `Consolida títulos a receber/pagar, taxa de inadimplência, resultado do DRE simplificado e comissões da equipe.`,
      attentionCallout:
        overdue.length > 0
          ? `${overdue.length} título(s) vencido(s) (${formatBRL(overdue.reduce((s, r) => s + r.saldoAbertoCents, 0))}) — envie lembrete no Financeiro.`
          : `Inadimplência zerada! Resultado líquido do mês em ${formatBRL(data.dre.resultadoLiquidoCents)}.`,
      attentionTone: overdue.length > 0 ? 'danger' : 'ok',
      kpis: [
        { label: 'A receber em aberto', value: formatBRL(recOpen.reduce((s, r) => s + r.saldoAbertoCents, 0)), deltaLabel: `${recOpen.length} título(s)` },
        { label: 'A pagar em aberto', value: formatBRL(payOpen.reduce((s, p) => s + p.saldoAbertoCents, 0)), deltaLabel: `${payOpen.length} conta(s)` },
        { label: 'Inadimplência', value: `${inadimplenciaPct}%`, deltaLabel: `${overdue.length} vencido(s)` },
        { label: 'Resultado DRE (Mês)', value: formatBRL(data.dre.resultadoLiquidoCents), deltaLabel: `Margem ${data.dre.margemPercent}%` },
      ],
      chartTitle: 'Composição do DRE mensal (R$)',
      chartType: 'bar',
      chartData: [
        { nome: 'Rec. Líquida', valor: Math.round(data.dre.receitaLiquidaCents / 100) },
        { nome: 'Custos Oper.', valor: Math.round(data.dre.custosOperacionaisCents / 100) },
        { nome: 'Desp. Admin.', valor: Math.round(data.dre.despesasAdministrativasCents / 100) },
        { nome: 'Resultado', valor: Math.round(data.dre.resultadoLiquidoCents / 100) },
      ],
      chartBars: [{ key: 'valor', name: 'Valor (R$)', color: '#163BB8' }],
      columns: ['Linha Financeira / DRE', 'Categoria', 'Status', 'Valor'],
      rows: [
        ['Receita Bruta (Locações + PDV)', 'Receita', 'Apurado', formatBRL(data.dre.receitaBrutaCents)],
        ['(-) Custos Operacionais', 'Estoque/Frota', 'Apurado', formatBRL(-data.dre.custosOperacionaisCents)],
        ['(-) Despesas Administrativas', 'Fixo/Mkt', 'Apurado', formatBRL(-data.dre.despesasAdministrativasCents)],
        ['(-) Comissões da Equipe', 'Pessoal', `${data.commissions.length} colaborador(es)`, formatBRL(-data.dre.comissoesCents)],
        ['(=) Resultado Líquido do Mês', 'Lucro', `Margem ${data.dre.margemPercent}%`, formatBRL(data.dre.resultadoLiquidoCents)],
      ],
    };
  }

  // ---------- 9) OPERAÇÃO ----------
  if (id === 'operacao') {
    const cards = Object.values(data.cardsByRentalId);
    const doneSteps = data.dailySteps.filter((s) => s.status === 'concluida').length;
    const onTimeCount = activeRentalsAll.filter((r) => r.dataDevolucaoPrevista >= todayIso || r.status === 'finalizada').length;
    const lateCount = activeRentalsAll.filter((r) => r.status === 'na_rua' && r.dataDevolucaoPrevista < todayIso).length;

    const prodMap = new Map<string, { contratos: number; pecas: number }>();
    for (const r of activeRentalsAll) {
      const card = data.cardsByRentalId[r.id];
      const person = card?.responsavel || r.equipeResponsavel || 'Equipe padrão';
      const qty = r.itens.reduce((s, i) => s + i.quantidade, 0);
      const prev = prodMap.get(person) ?? { contratos: 0, pecas: 0 };
      prodMap.set(person, { contratos: prev.contratos + 1, pecas: prev.pecas + qty });
    }

    return {
      id: 'operacao',
      categoryGroup: 'Operação',
      title: 'Operação: Entregas no Prazo e Produtividade',
      oneLineSummary: `Avalia pontualidade de entregas/devoluções, conclusão do roteiro diário e peças separadas por colaborador.`,
      attentionCallout:
        lateCount > 0
          ? `${lateCount} entrega(s)/coleta(s) com devolução atrasada exigindo ação imediata da equipe.`
          : `Operação no prazo: ${doneSteps}/${data.dailySteps.length} etapas do roteiro diário concluídas.`,
      attentionTone: lateCount > 0 ? 'warning' : 'ok',
      kpis: [
        { label: 'No prazo / Atrasos', value: `${onTimeCount} / ${lateCount}`, deltaLabel: 'contratos ativos' },
        { label: 'Etapas do dia concluídas', value: `${doneSteps}/${data.dailySteps.length}`, deltaLabel: 'roteiro diário' },
        { label: 'Cartões no quadro', value: String(cards.length || activeRentalsAll.length), deltaLabel: 'fluxo de operação' },
        { label: 'Peças movimentadas', value: String(activeRentalsAll.reduce((s, r) => s + r.itens.reduce((q, i) => q + i.quantidade, 0), 0)), deltaLabel: 'unidades totais' },
      ],
      chartTitle: 'Peças movimentadas por responsável',
      chartType: 'bar',
      chartData: Array.from(prodMap.entries()).map(([name, info]) => ({
        nome: name.slice(0, 16),
        pecas: info.pecas,
      })),
      chartBars: [{ key: 'pecas', name: 'Peças', color: '#0F766E' }],
      columns: ['Responsável / Equipe', 'Contratos', 'Peças separadas', 'Status'],
      rows: Array.from(prodMap.entries()).map(([person, info]) => [
        person,
        info.contratos,
        info.pecas,
        'Ativo na operação',
      ]),
    };
  }

  // ---------- 10) PDV ----------
  if (id === 'pdv') {
    const allSessions = [
      ...(data.register ? [data.register] : []),
      ...data.pastRegisters,
    ];
    const totalPdvCur = salesCur.reduce((s, x) => s + x.totalCents, 0);
    const totalDiff = allSessions.reduce((s, ses) => s + (ses.diferencaCents ?? 0), 0);

    return {
      id: 'pdv',
      categoryGroup: 'Operação',
      title: 'PDV · Vendas e Fechamentos de Caixa',
      oneLineSummary: `Resumo das vendas de balcão por operador/produto e conferência de diferenças nos fechamentos de caixa.`,
      attentionCallout:
        totalDiff !== 0
          ? `Diferença acumulada de ${formatBRL(totalDiff)} nos fechamentos de caixa conferidos.`
          : `${salesCur.length} venda(s) concluída(s) no PDV sem divergências de caixa.`,
      attentionTone: totalDiff !== 0 ? 'warning' : 'ok',
      kpis: [
        { label: 'Vendas PDV no período', value: String(salesCur.length), deltaLabel: formatBRL(totalPdvCur) },
        { label: 'Sessões de caixa', value: String(allSessions.length), deltaLabel: data.register ? '1 aberto agora' : 'todos fechados' },
        { label: 'Diferença acumulada', value: formatBRL(totalDiff), deltaLabel: 'quebra / sobra de caixa' },
        { label: 'Ticket médio PDV', value: formatBRL(salesCur.length > 0 ? Math.round(totalPdvCur / salesCur.length) : 0), deltaLabel: 'por venda' },
      ],
      chartTitle: 'Vendas PDV por operador (R$)',
      chartType: 'bar',
      chartData: salesCur.slice(0, 8).map((s) => ({
        nome: s.numero,
        valor: Math.round(s.totalCents / 100),
      })),
      chartBars: [{ key: 'valor', name: 'Venda (R$)', color: '#163BB8' }],
      columns: ['Venda', 'Operador / Vendedor', 'Cliente', 'Itens', 'Total'],
      rows:
        salesCur.length > 0
          ? salesCur.map((s) => [
              s.numero,
              `${s.operador} / ${s.vendedor}`,
              s.clienteNome,
              s.itens.reduce((q, i) => q + i.quantidade, 0),
              formatBRL(s.totalCents),
            ])
          : [['Nenhuma venda PDV neste período', '-', '-', 0, 'R$ 0,00']],
    };
  }

  // ---------- 11) RELATÓRIO MENSAL DO DONO (1 PÁGINA PDF + WHATSAPP) ----------
  const revRentCur = activeCur.reduce((s, r) => s + r.totalCents, 0);
  const revPdvCur = salesCur.reduce((s, x) => s + x.totalCents, 0);
  const revTotalCur = revRentCur + revPdvCur;
  const revTotalPrev =
    activePrev.reduce((s, r) => s + r.totalCents, 0) +
    salesPrev.reduce((s, x) => s + x.totalCents, 0);
  const dOwnerRev = calcDelta(revTotalCur, revTotalPrev);
  const overdueOwner = data.receivables.filter((r) => r.status === 'atrasado').length;
  const convQuotes = data.quotes.filter((q) => q.status === 'convertido' || q.status === 'aprovado').length;
  const convRateOwner =
    data.quotes.length > 0 ? roundHalfUp((convQuotes * 100) / data.quotes.length) : 0;

  const whatsappText =
    `*Resumo Executivo ${data.companyName}* (${period.label})\n` +
    `• Faturamento: *${formatBRL(revTotalCur)}* (${dOwnerRev.label})\n` +
    `• Resultado Líquido (DRE): *${formatBRL(data.dre.resultadoLiquidoCents)}* (Margem ${data.dre.margemPercent}%)\n` +
    `• Locações no período: *${activeCur.length}* · Conversão Orçamentos: *${convRateOwner}%*\n` +
    `• Atenção: *${overdueOwner}* recebimento(s) vencido(s) · *${data.lostDemands.length}* demanda(s) perdida(s).`;

  return {
    id: 'resumo_dono',
    categoryGroup: 'Executivo',
    title: 'Relatório Mensal do Dono (Resumo 1 Página)',
    oneLineSummary: `Visão executiva de 1 página com faturamento, lucro líquido, locações, conversão e alertas para o proprietário.`,
    attentionCallout:
      overdueOwner > 0
        ? `Atenção do dono: ${overdueOwner} recebimento(s) em atraso e ${data.lostDemands.length} pedido(s) de demanda perdida para avaliar compra.`
        : `Empresa saudável no período: lucro líquido de ${formatBRL(data.dre.resultadoLiquidoCents)} e ${activeCur.length} contrato(s) ativo(s).`,
    attentionTone: overdueOwner > 0 ? 'warning' : 'ok',
    kpis: [
      { label: 'Faturamento Geral', value: formatBRL(revTotalCur), deltaLabel: dOwnerRev.label, deltaNum: dOwnerRev.num },
      { label: 'Lucro Líquido (DRE)', value: formatBRL(data.dre.resultadoLiquidoCents), deltaLabel: `Margem ${data.dre.margemPercent}%` },
      { label: 'Locações / Conversão', value: `${activeCur.length} · ${convRateOwner}%`, deltaLabel: `${data.quotes.length} orçamentos` },
      { label: 'Clientes / Inadimplentes', value: `${data.customers.length} / ${overdueOwner}`, deltaLabel: 'base ativa / atrasos' },
    ],
    chartTitle: 'Resumo Financeiro Executivo (R$)',
    chartType: 'bar',
    chartData: [
      { nome: 'Faturamento', valor: Math.round(revTotalCur / 100) },
      { nome: 'Custos+Desp.', valor: Math.round((data.dre.custosOperacionaisCents + data.dre.despesasAdministrativasCents) / 100) },
      { nome: 'Lucro Líquido', valor: Math.round(data.dre.resultadoLiquidoCents / 100) },
    ],
    chartBars: [{ key: 'valor', name: 'Valor (R$)', color: '#163BB8' }],
    columns: ['Indicador Chave', 'Período Atual', 'Referência / Comparativo', 'Situação'],
    rows: [
      ['Faturamento (Locações + PDV)', formatBRL(revTotalCur), dOwnerRev.label, revTotalCur > 0 ? 'Em movimento' : 'Sem vendas'],
      ['Resultado Líquido (DRE)', formatBRL(data.dre.resultadoLiquidoCents), `Margem ${data.dre.margemPercent}%`, data.dre.resultadoLiquidoCents >= 0 ? 'Positivo' : 'Atenção'],
      ['Contratos de Locação', String(activeCur.length), `${activePrev.length} no período anterior`, 'Acompanhar'],
      ['Taxa de Conversão de Orçamentos', `${convRateOwner}%`, `${convQuotes} de ${data.quotes.length} propostas`, convRateOwner >= 30 ? 'Saudável' : 'Melhorar retorno'],
      ['Recebimentos Vencidos / Demanda Perdida', `${overdueOwner} / ${data.lostDemands.length}`, 'Ações prioritárias', overdueOwner > 0 ? 'Cobrar hoje' : 'Em dia'],
    ],
    whatsappText,
  };
}
