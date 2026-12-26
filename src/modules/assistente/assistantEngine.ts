import { BRAND_CONFIG } from '../../config/brand.config';
import { addDaysLocal, formatDateBR, parseLocalDateToUtcMs, todayLocal } from '../../shared/utils/dates';
import { formatBRL, multiplyCents, percentageOfCents, roundHalfUp, type Cents } from '../../shared/utils/money';
import type { CatalogItem } from '../catalogo/types';
import type { Customer } from '../clientes/types';
import type { PayableItem, ReceivableItem } from '../financeiro/types';
import type { RentalContract } from '../locacao/types';
import type { QuoteRecord } from '../orcamentos/types';
import type {
  AbcCatalogSummary,
  AssistantActionItem,
  AssistantSnapshot,
  OfflineQueryAnswer,
  SeasonalWeekForecast,
  WhatIfScenarioInput,
  WhatIfScenarioResult,
} from './types';

/**
 * Pesos sazonais médios do mercado brasileiro de eventos e decoração (1.00 = média anual).
 * Usados apenas quando o histórico local da loja tem poucas amostras num mês específico.
 */
const BR_EVENT_SEASONALITY: Record<number, number> = {
  1: 0.72,  // Janeiro
  2: 0.76,  // Fevereiro
  3: 0.92,  // Março
  4: 0.98,  // Abril
  5: 1.15,  // Maio (Mês das Noivas)
  6: 1.05,  // Junho
  7: 0.95,  // Julho
  8: 1.02,  // Agosto
  9: 1.14,  // Setembro (Primavera / Casamentos)
  10: 1.12, // Outubro
  11: 1.18, // Novembro (Formaturas / Casamentos)
  12: 1.32, // Dezembro (Confraternizações / Festas)
};

export interface AssistantEngineInput {
  rentals: RentalContract[];
  quotes: QuoteRecord[];
  products: CatalogItem[];
  customers: Customer[];
  manualReceivables?: ReceivableItem[];
  payables?: PayableItem[];
  closedCompetencias?: string[];
}

function getMonthNumber(localDate: string): number {
  const m = Number(localDate.slice(5, 7));
  return m >= 1 && m <= 12 ? m : 6;
}

export function buildSeasonalForecast(
  input: Pick<AssistantEngineInput, 'rentals' | 'quotes'>,
  horizonWeeks = 12,
  refDate = todayLocal()
): SeasonalWeekForecast[] {
  const safeWeeks = Math.max(4, Math.min(16, Math.round(horizonWeeks)));
  const activeRentals = input.rentals.filter((r) => r.status !== 'cancelada');
  const openQuotes = input.quotes.filter(
    (q) => q.status === 'enviado' || q.status === 'aprovado' || q.status === 'rascunho'
  );

  // Média semanal histórica baseada nas locações reais dos últimos 180 dias (ou global)
  const refMs = parseLocalDateToUtcMs(refDate);
  const lookbackStartMs = refMs - 180 * 86_400_000;
  const recentRentals = activeRentals.filter((r) => {
    const ms = parseLocalDateToUtcMs(r.dataEvento);
    return ms >= lookbackStartMs && ms <= refMs;
  });
  const baseSample = recentRentals.length >= 2 ? recentRentals : activeRentals;
  const totalSampleRevenue = baseSample.reduce((sum, r) => sum + Math.max(0, r.totalCents), 0);
  const avgWeeklyBaselineCents: Cents =
    baseSample.length > 0 ? roundHalfUp(totalSampleRevenue / Math.max(4, Math.min(26, baseSample.length))) : 250000;

  const weeks: SeasonalWeekForecast[] = [];

  for (let w = 0; w < safeWeeks; w += 1) {
    const startDate = addDaysLocal(refDate, w * 7);
    const endDate = addDaysLocal(startDate, 6);
    const monthNum = getMonthNumber(startDate);
    const weight = BR_EVENT_SEASONALITY[monthNum] ?? 1.0;

    const weekRentals = activeRentals.filter(
      (r) => r.dataEvento >= startDate && r.dataEvento <= endDate
    );
    const confirmedRevenueCents = weekRentals.reduce((sum, r) => sum + Math.max(0, r.totalCents), 0);

    const weekQuotes = openQuotes.filter(
      (q) => q.dataEvento >= startDate && q.dataEvento <= endDate
    );
    const rawPipelineCents = weekQuotes.reduce((sum, q) => sum + Math.max(0, q.totalCents), 0);
    // Probabilidade conservadora offline: 35% para em aberto/enviado
    const pipelineProjectedCents = percentageOfCents(rawPipelineCents, 35);

    const seasonalBaselineCents = multiplyCents(avgWeeklyBaselineCents, weight);
    // Projeção combina agenda confirmada + orçamentos ponderados + tendência residual sazonal
    const residualTrend = Math.max(0, seasonalBaselineCents - confirmedRevenueCents - pipelineProjectedCents);
    const dampedResidual = percentageOfCents(residualTrend, w < 2 ? 25 : 60);
    const totalProjectedCents = confirmedRevenueCents + pipelineProjectedCents + dampedResidual;

    let demandLevel: SeasonalWeekForecast['demandLevel'] = 'normal';
    if (weight >= 1.15 || weekRentals.length >= 4) {
      demandLevel = 'pico';
    } else if (weight >= 1.05 || weekRentals.length >= 2) {
      demandLevel = 'alta';
    } else if (weight < 0.85 && weekRentals.length === 0) {
      demandLevel = 'baixa';
    }

    weeks.push({
      weekIndex: w + 1,
      startDate,
      endDate,
      label: `${formatDateBR(startDate).slice(0, 5)}`,
      bookedRentalsCount: weekRentals.length,
      confirmedRevenueCents,
      pipelineQuotesCount: weekQuotes.length,
      pipelineProjectedCents,
      seasonalBaselineCents,
      totalProjectedCents,
      demandLevel,
    });
  }

  return weeks;
}

export function buildAbcCatalogSummary(
  products: CatalogItem[],
  rentals: RentalContract[]
): AbcCatalogSummary[] {
  const activeProducts = products.filter((p) => !p.excluidoEm && p.tipo !== 'servico');
  const activeRentals = rentals.filter((r) => r.status !== 'cancelada');

  const statsMap = new Map<
    string,
    { rentalsCount: number; totalUnitsRented: number; revenueCents: Cents }
  >();

  for (const r of activeRentals) {
    const seenInRental = new Set<string>();
    for (const line of r.itens) {
      if (line.tipo === 'servico') continue;
      const cur = statsMap.get(line.productId) ?? {
        rentalsCount: 0,
        totalUnitsRented: 0,
        revenueCents: 0,
      };
      if (!seenInRental.has(line.productId)) {
        cur.rentalsCount += 1;
        seenInRental.add(line.productId);
      }
      cur.totalUnitsRented += Math.max(0, line.quantidade);
      cur.revenueCents += multiplyCents(line.valorUnitarioCents, line.quantidade);
      statsMap.set(line.productId, cur);
    }
  }

  const totalRevenueAll = Array.from(statsMap.values()).reduce((s, v) => s + v.revenueCents, 0);

  const ranked = activeProducts
    .map((p) => {
      const stat = statsMap.get(p.id) ?? { rentalsCount: 0, totalUnitsRented: 0, revenueCents: 0 };
      const sharePercent =
        totalRevenueAll > 0 ? Number(((stat.revenueCents / totalRevenueAll) * 100).toFixed(1)) : 0;
      return {
        productId: p.id,
        codigo: p.codigo,
        nome: p.nome,
        estoqueTotal: p.estoqueTotal,
        rentalsCount: stat.rentalsCount,
        totalUnitsRented: stat.totalUnitsRented,
        revenueCents: stat.revenueCents,
        sharePercent,
      };
    })
    .sort((a, b) => b.revenueCents - a.revenueCents);

  let cumulative = 0;
  return ranked.map((row) => {
    cumulative += row.sharePercent;
    let abcClass: 'A' | 'B' | 'C' = 'C';
    if (row.revenueCents > 0 && cumulative <= 75) {
      abcClass = 'A';
    } else if (row.revenueCents > 0 && cumulative <= 92) {
      abcClass = 'B';
    }

    let recommendation = 'Giro estável para o acervo atual.';
    if (abcClass === 'A' && row.totalUnitsRented >= row.estoqueTotal * 2) {
      recommendation = 'Item campeão com alta procura: avalie reforçar estoque antes da alta temporada.';
    } else if (row.rentalsCount === 0 && row.estoqueTotal > 0) {
      recommendation = 'Peça parada nas locações atuais: inclua em kits ou campanhas da Vitrine.';
    } else if (abcClass === 'A') {
      recommendation = 'Principal gerador de receita (Classe A): priorize inspeção rápida na devolução.';
    }

    return {
      ...row,
      abcClass,
      recommendation,
    };
  });
}

export function buildAssistantSnapshot(
  input: AssistantEngineInput,
  horizonWeeks = 12,
  refDate = todayLocal()
): AssistantSnapshot {
  const forecast = buildSeasonalForecast(input, horizonWeeks, refDate);
  const abcCatalog = buildAbcCatalogSummary(input.products, input.rentals);

  const totalForecastCents = forecast.reduce((s, w) => s + w.totalProjectedCents, 0);
  const totalConfirmedCents = forecast.reduce((s, w) => s + w.confirmedRevenueCents, 0);
  const peakWeek =
    forecast.length > 0
      ? forecast.reduce((best, cur) =>
          cur.totalProjectedCents > best.totalProjectedCents ? cur : best
        )
      : null;

  const weekEnd = addDaysLocal(refDate, 6);
  const activeRentals = input.rentals.filter((r) => r.status !== 'cancelada');
  const weeklyBookedCents = activeRentals
    .filter((r) => r.dataEvento >= refDate && r.dataEvento <= weekEnd)
    .reduce((s, r) => s + r.totalCents, 0);

  const openQuotes = input.quotes.filter(
    (q) => q.status === 'enviado' || q.status === 'aprovado' || q.status === 'rascunho'
  );
  const openQuotesCents = openQuotes.reduce((s, q) => s + q.totalCents, 0);

  const actions: AssistantActionItem[] = [];

  const overdueReturns = activeRentals.filter(
    (r) =>
      (r.status === 'na_rua' || r.status === 'em_evento' || r.status === 'aguardando_devolucao') &&
      r.dataDevolucaoPrevista < refDate
  );
  if (overdueReturns.length > 0) {
    actions.push({
      id: 'act-overdue-returns',
      priority: 'alta',
      title: `${overdueReturns.length} devolução(ões) em atraso`,
      detail: `${overdueReturns[0].numero} (${overdueReturns[0].clienteNome}) tinha retorno previsto para ${formatDateBR(overdueReturns[0].dataDevolucaoPrevista)}.`,
      impactText: 'Libera peças travadas na agenda',
      route: 'locacao',
    });
  }

  const expiringQuotes = openQuotes.filter((q) => q.validadeAte >= refDate && q.validadeAte <= addDaysLocal(refDate, 3));
  if (expiringQuotes.length > 0) {
    const sumExp = expiringQuotes.reduce((s, q) => s + q.totalCents, 0);
    actions.push({
      id: 'act-expiring-quotes',
      priority: 'alta',
      title: `${expiringQuotes.length} orçamento(s) vencem em até 3 dias`,
      detail: `Soma de ${formatBRL(sumExp)} aguardando retorno comercial.`,
      impactText: 'Conversão imediata de faturamento',
      route: 'orcamentos',
    });
  }

  const pendingSignOrDeposit = activeRentals.filter(
    (r) =>
      (r.status === 'aguardando_sinal' || r.status === 'confirmada') &&
      r.dataRetirada <= addDaysLocal(refDate, 7) &&
      (!r.contratoAssinado || r.valorPagoCents < r.sinalSugeridoCents)
  );
  if (pendingSignOrDeposit.length > 0) {
    actions.push({
      id: 'act-sign-deposit',
      priority: 'media',
      title: `${pendingSignOrDeposit.length} contrato(s) da semana sem assinatura ou sinal`,
      detail: 'Regularize assinatura e sinal antes da saída para não travar a retirada.',
      impactText: 'Evita bloqueio na entrega',
      route: 'locacao',
    });
  }

  const idleProducts = abcCatalog.filter((p) => p.rentalsCount === 0 && p.estoqueTotal > 0);
  if (idleProducts.length > 0) {
    actions.push({
      id: 'act-idle-catalog',
      priority: 'informativa',
      title: `${idleProducts.length} produto(s) sem giro no período analisado`,
      detail: `Ex.: ${idleProducts.slice(0, 2).map((p) => p.nome).join(', ')}.`,
      impactText: 'Crie kits promocionais ou destaque na Vitrine',
      route: 'vitrine',
    });
  }

  const overdueReceivables = (input.manualReceivables ?? []).filter(
    (rec) => rec.statusOverride !== 'pago' && rec.statusOverride !== 'estornado' && rec.vencimento < refDate
  );
  if (overdueReceivables.length > 0) {
    actions.push({
      id: 'act-overdue-receivables',
      priority: 'alta',
      title: `${overdueReceivables.length} conta(s) a receber vencida(s)`,
      detail: 'Acione a régua de cobrança assistida no Financeiro.',
      impactText: 'Reforço direto no caixa',
      route: 'financeiro',
    });
  }

  if (actions.length === 0) {
    actions.push({
      id: 'act-all-clear',
      priority: 'informativa',
      title: 'Operação da semana em dia',
      detail: 'Sem devoluções atrasadas ou orçamentos críticos vencendo nos próximos 3 dias.',
      impactText: 'Momento ideal para prospectar datas futuras na Agenda',
      route: 'agenda',
    });
  }

  return {
    generatedAtDate: refDate,
    forecast,
    totalForecastCents,
    totalConfirmedCents,
    peakWeek,
    actions,
    abcCatalog,
    weeklyBookedCents,
    openQuotesCents,
    activeRentalsCount: activeRentals.length,
  };
}

export function simulateWhatIfScenario(
  snapshot: AssistantSnapshot,
  scenario: WhatIfScenarioInput
): WhatIfScenarioResult {
  const first4Weeks = snapshot.forecast.slice(0, 4);
  const baselineNext4WeeksCents = first4Weeks.reduce((s, w) => s + w.totalProjectedCents, 0);

  const ticketFactor = 1 + Math.max(-50, Math.min(100, scenario.extraTicketPercent)) / 100;
  const ticketAdjustedCents = multiplyCents(baselineNext4WeeksCents, ticketFactor);

  const extraQuoteConversionCents = percentageOfCents(
    snapshot.openQuotesCents,
    Math.max(0, Math.min(100, scenario.convertQuotesPercent))
  );

  const projectedNext4WeeksCents =
    ticketAdjustedCents +
    extraQuoteConversionCents +
    Math.max(0, Math.round(scenario.projectedMonthlyGainFromStockCents));

  const deltaCents = projectedNext4WeeksCents - baselineNext4WeeksCents;
  const invest = Math.max(0, Math.round(scenario.extraInventoryInvestCents));
  const monthlyGain = Math.max(0, deltaCents);

  const paybackMonths =
    invest > 0 && monthlyGain > 0 ? Number((invest / monthlyGain).toFixed(1)) : null;

  const summary =
    deltaCents >= 0
      ? `Ganho estimado de +${formatBRL(deltaCents)} nas próximas 4 semanas${
          paybackMonths !== null ? `, com retorno do investimento em ~${paybackMonths} mês(es)` : ''
        }.`
      : `Redução estimada de ${formatBRL(deltaCents)} nas próximas 4 semanas frente à projeção base.`;

  return {
    baselineNext4WeeksCents,
    projectedNext4WeeksCents,
    deltaCents,
    paybackMonths,
    summary,
  };
}

export function answerOfflineQuestion(
  rawQuestion: string,
  input: AssistantEngineInput,
  refDate = todayLocal()
): OfflineQueryAnswer {
  const q = rawQuestion.trim();
  const norm = q
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const snapshot = buildAssistantSnapshot(input, 12, refDate);
  const activeRentals = input.rentals.filter((r) => r.status !== 'cancelada');

  if (!q) {
    return {
      question: q,
      headline: 'Digite ou escolha uma pergunta rápida abaixo.',
      details: [`Todas as análises rodam 100% offline sobre o banco local do ${BRAND_CONFIG.shortName}.`],
    };
  }

  if (norm.includes('orcamento') || norm.includes('expir') || norm.includes('proposta')) {
    const openQuotes = input.quotes.filter(
      (qt) => qt.status === 'enviado' || qt.status === 'aprovado' || qt.status === 'rascunho'
    );
    const soon = openQuotes.filter((qt) => qt.validadeAte >= refDate).sort((a, b) => a.validadeAte.localeCompare(b.validadeAte));
    return {
      question: q,
      headline: `${openQuotes.length} orçamento(s) em aberto somando ${formatBRL(snapshot.openQuotesCents)}`,
      details:
        soon.length > 0
          ? soon.slice(0, 4).map((qt) => `${qt.numero} · ${qt.clienteNome} · vence em ${formatDateBR(qt.validadeAte)} · ${formatBRL(qt.totalCents)}`)
          : ['Nenhum orçamento ativo próximo do vencimento no momento.'],
      suggestedRoute: 'orcamentos',
      suggestedRouteLabel: 'Abrir Orçamentos',
    };
  }

  if (norm.includes('peca') || norm.includes('produto') || norm.includes('estoque') || norm.includes('campe')) {
    const top = snapshot.abcCatalog.slice(0, 4);
    return {
      question: q,
      headline: `Ranking atual do acervo (${snapshot.abcCatalog.length} itens analisados)`,
      details:
        top.length > 0
          ? top.map((item) => `Classe ${item.abcClass} · ${item.nome}: ${formatBRL(item.revenueCents)} (${item.totalUnitsRented} unid. locadas)`)
          : ['Ainda não há peças com histórico de locação suficiente.'],
      suggestedRoute: 'produtos',
      suggestedRouteLabel: 'Abrir Produtos',
    };
  }

  if (norm.includes('receber') || norm.includes('financeir') || norm.includes('caixa') || norm.includes('fatur')) {
    const saldoRentals = activeRentals.reduce((s, r) => s + Math.max(0, r.saldoCents), 0);
    return {
      question: q,
      headline: `Saldo a receber em contratos ativos: ${formatBRL(saldoRentals)}`,
      details: [
        `Locações confirmadas para esta semana: ${formatBRL(snapshot.weeklyBookedCents)}`,
        `Projeção total para as próximas 12 semanas: ${formatBRL(snapshot.totalForecastCents)}`,
      ],
      suggestedRoute: 'financeiro',
      suggestedRouteLabel: 'Abrir Financeiro',
    };
  }

  if (norm.includes('atras') || norm.includes('devoluc')) {
    const overdue = activeRentals.filter(
      (r) =>
        (r.status === 'na_rua' || r.status === 'em_evento' || r.status === 'aguardando_devolucao') &&
        r.dataDevolucaoPrevista < refDate
    );
    return {
      question: q,
      headline: `${overdue.length} devolução(ões) em atraso hoje`,
      details:
        overdue.length > 0
          ? overdue.slice(0, 4).map((r) => `${r.numero} · ${r.clienteNome} (previsto ${formatDateBR(r.dataDevolucaoPrevista)})`)
          : ['Todas as devoluções previstas estão dentro do prazo.'],
      suggestedRoute: 'locacao',
      suggestedRouteLabel: 'Ver Locações',
    };
  }

  // Resposta padrão: previsão e pico sazonal
  return {
    question: q,
    headline: `Projeção de 12 semanas: ${formatBRL(snapshot.totalForecastCents)} (${formatBRL(snapshot.totalConfirmedCents)} já confirmados)`,
    details: [
      snapshot.peakWeek
        ? `Semana de maior demanda estimada: ${formatDateBR(snapshot.peakWeek.startDate)} (${formatBRL(snapshot.peakWeek.totalProjectedCents)}).`
        : 'Cadastre locações para calibrar o pico semanal.',
      `${snapshot.actions.length} ponto(s) de atenção detectados para esta semana.`,
    ],
    suggestedRoute: 'painel',
    suggestedRouteLabel: 'Ir para o Painel',
  };
}
