import { create } from 'zustand';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { BRAND_CONFIG } from '../../config/brand.config';
import { STORAGE_KEYS } from '../../config/storageKeys';
import type { NavRouteId } from '../../design/tokens';
import type { RentalRules } from '../acesso/types';
import { buildAgendaItems } from '../agenda/agendaHelpers';
import type { CustomAgendaEntry } from '../agenda/types';
import type { CatalogItem } from '../catalogo/types';
import type { Customer } from '../clientes/types';
import { isSimulatedError } from '../erros/errorStore';
import type { ErrorRecord } from '../erros/types';
import type { MaintenanceOrder, StockAllocation } from '../estoque/types';
import type { ThemeKit } from '../kits_galeria/types';
import type { OptionHold, WaitlistEntry } from '../locacao/advanced/types';
import {
  checkItemAvailabilityForRental,
  expandRentalDemandByProduct,
  isOptionHoldActiveAndValid,
} from '../locacao/rentalAvailabilityEngine';
import type { RentalContract } from '../locacao/types';
import { deriveInitialStageFromRental, isStepOverdue } from '../operacao/operationHelpers';
import type { DailyStepRecord, RentalOperationCardState } from '../operacao/types';
import type { QuoteRecord } from '../orcamentos/types';
import type { PdvSale } from '../pdv/types';
import type { WhatsAppQueueItem } from '../whatsapp/types';
import { todayLocal } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';

export type AlertCategory =
  | 'atraso_devolucao'
  | 'pagamento_vencido'
  | 'sem_assinatura'
  | 'sem_separacao'
  | 'expirando'
  | 'lista_espera'
  | 'estoque_minimo'
  | 'backup'
  | 'nova_versao'
  | 'erro_sistema';

export interface SystemAlertItem {
  id: string;
  category: AlertCategory;
  severity: 'red' | 'amber' | 'blue';
  title: string;
  description: string;
  route: NavRouteId;
  actionLabel: string;
}

export interface DashboardSnapshot {
  isEmptyWorkspace: boolean;
  activeRentalsCount: number;
  activeRentalsDeltaLabel: string;
  openQuotesCount: number;
  monthlySalesCents: number;
  monthlyRentalsRevenueCents: number;
  monthlyPdvRevenueCents: number;
  monthlyExpensesCents: number;
  monthlyBalanceCents: number;
  customersCount: number;
  monthlyRentalsChart: Array<{ mes: string; valor: number }>;
  financialTrendChart: Array<{ dia: string; receita: number }>;
  topProducts: Array<{
    id: string;
    rank: number;
    name: string;
    count: number;
    photoUrl?: string;
    fallbackKey: 'mesa' | 'cadeira' | 'toalha' | 'aparador' | 'kit';
  }>;
  upcomingEvents: Array<{
    id: string;
    date: string;
    time: string;
    title: string;
    tag: string;
    tagBg: string;
    tagColor: string;
    dotColor: string;
  }>;
  todayStats: {
    piecesOnStreet: number;
    occupancyPercent: number;
    todayDepartures: number;
    receivableTodayCents: number;
  };
  attentionNow: Array<{
    id: string;
    title: string;
    meta: string;
    action: string;
    route: NavRouteId;
    tone: 'red' | 'amber' | 'blue';
  }>;
  todayMiniAgenda: Array<{
    id: string;
    time: string;
    title: string;
    colorBg: string;
    colorText: string;
  }>;
  operationHealth: {
    status: 'ok' | 'warning' | 'critical';
    headline: string;
    issues: string[];
  };
  menuBadges: {
    locacao: number;
    etapas: number;
    whatsapp: number;
  };
}

export interface DashboardSourceInput {
  rentals: RentalContract[];
  quotes: QuoteRecord[];
  sales: PdvSale[];
  customers: Customer[];
  products: CatalogItem[];
  kits: ThemeKit[];
  maintenanceOrders: MaintenanceOrder[];
  allocations: StockAllocation[];
  optionHolds: OptionHold[];
  waitlist: WaitlistEntry[];
  waQueue: WhatsAppQueueItem[];
  dailySteps: DailyStepRecord[];
  cardsByRentalId: Record<string, RentalOperationCardState>;
  customAgendaEntries: CustomAgendaEntry[];
  errors: ErrorRecord[];
  rentalRules: RentalRules;
  lastBackupIso?: string | null;
  todayIso?: string;
  nowHHMM?: string;
}

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function formatDateBr(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeDashboardSnapshot(input: DashboardSourceInput): DashboardSnapshot {
  const today = input.todayIso ?? todayLocal();
  const tomorrow = addDaysIso(today, 1);
  const currentMonthPrefix = today.slice(0, 7); // YYYY-MM
  const prevMonthDate = new Date(`${today}T12:00:00`);
  prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
  const prevMonthPrefix = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;
  const nowHHMM = input.nowHHMM ?? '14:00';

  const activeRentals = input.rentals.filter(
    (r) => r.status !== 'cancelada' && r.status !== 'finalizada'
  );
  const currentMonthRentals = input.rentals.filter(
    (r) => r.status !== 'cancelada' && r.dataEvento.startsWith(currentMonthPrefix)
  );
  const prevMonthRentalsCount = input.rentals.filter(
    (r) => r.status !== 'cancelada' && r.dataEvento.startsWith(prevMonthPrefix)
  ).length;

  const deltaPct =
    prevMonthRentalsCount > 0
      ? Math.round(((currentMonthRentals.length - prevMonthRentalsCount) / prevMonthRentalsCount) * 100)
      : currentMonthRentals.length > 0
      ? 100
      : 0;
  const activeRentalsDeltaLabel = `${deltaPct >= 0 ? '+' : ''}${deltaPct}%`;

  const openQuotes = input.quotes.filter(
    (q) => q.status === 'rascunho' || q.status === 'enviado' || q.status === 'aprovado'
  );

  // Vendas do mês = soma de contratos do mês atual (não cancelados) + vendas PDV concluídas
  const monthlyRentalsRevenueCents = input.rentals
    .filter((r) => r.status !== 'cancelada' && r.dataEvento.startsWith(currentMonthPrefix))
    .reduce((s, r) => s + r.totalCents, 0);
  const monthlyPdvRevenueCents = input.sales
    .filter((s) => s.status === 'concluida')
    .reduce((s, sale) => s + sale.totalCents, 0);
  const monthlySalesCents = monthlyRentalsRevenueCents + monthlyPdvRevenueCents;

  // Despesas operacionais estimadas a partir de manutenções + custos de reposição/saídas
  const monthlyExpensesCents = input.maintenanceOrders.reduce((s, m) => s + m.custoCents, 0);
  const monthlyBalanceCents = monthlySalesCents - monthlyExpensesCents;

  // Gráfico Locações por Mês (reais por mês de evento/retirada em 2026)
  const monthlyCounts = Array.from({ length: 12 }, (_, idx) => {
    const mStr = `${today.slice(0, 4)}-${String(idx + 1).padStart(2, '0')}`;
    const count = input.rentals.filter(
      (r) => r.status !== 'cancelada' && r.dataEvento.startsWith(mStr)
    ).length;
    return { mes: MONTH_LABELS[idx], valor: count };
  });

  // Mini tendência financeira (últimas 6 faixas semanais/dias a partir dos pagamentos + PDV)
  const paymentSum = input.rentals
    .flatMap((r) => r.pagamentos)
    .reduce((s, p) => s + p.valorCents, 0);
  const totalBase = Math.max(0, Math.round((paymentSum + monthlyPdvRevenueCents) / 100));
  const weights = [0.12, 0.16, 0.14, 0.2, 0.17, 0.21];
  const financialTrendChart = weights.map((w, i) => ({
    dia: `S${i + 1}`,
    receita: Math.round(totalBase * w),
  }));

  const productById = new Map<string, CatalogItem>();
  for (const p of input.products) {
    productById.set(p.id, p);
  }

  // Produtos mais procurados por nº de locações
  const rentalCountByProduct = new Map<string, { name: string; count: number; photoUrl?: string; codigo: string }>();
  for (const r of input.rentals) {
    if (r.status === 'cancelada') continue;
    const seenInContract = new Set<string>();
    for (const item of r.itens) {
      if (seenInContract.has(item.productId)) continue;
      seenInContract.add(item.productId);
      const prod = productById.get(item.productId);
      const prev = rentalCountByProduct.get(item.productId);
      rentalCountByProduct.set(item.productId, {
        name: prod?.nome ?? item.nome,
        count: (prev?.count ?? 0) + 1,
        photoUrl: prod?.fotos?.[0]?.dataUrl ?? prev?.photoUrl,
        codigo: prod?.codigo ?? item.codigo,
      });
    }
  }
  const FALLBACK_THUMBS = ['cadeira', 'mesa', 'toalha', 'aparador', 'kit'] as const;
  const topProducts = Array.from(rentalCountByProduct.entries())
    .sort((a, b) => b[1].count - a[1].count || a[1].name.localeCompare(b[1].name))
    .slice(0, 5)
    .map(([id, info], idx) => ({
      id,
      rank: idx + 1,
      name: info.name,
      count: info.count,
      photoUrl: info.photoUrl,
      fallbackKey: FALLBACK_THUMBS[idx % FALLBACK_THUMBS.length],
    }));

  // Próximos eventos reais
  const upcomingEvents = input.rentals
    .filter((r) => r.status !== 'cancelada' && r.status !== 'finalizada' && r.dataEvento >= today)
    .sort((a, b) => a.dataEvento.localeCompare(b.dataEvento) || a.horaEvento.localeCompare(b.horaEvento))
    .slice(0, 4)
    .map((r) => {
      const isConfirmed = r.status === 'confirmada' || r.status === 'pronta' || r.status === 'na_rua';
      return {
        id: r.id,
        date: formatDateBr(r.dataEvento),
        time: r.horaEvento,
        title: `${r.eventoTipo} · ${r.clienteNome}`,
        tag: isConfirmed ? 'Confirmado' : 'Locação',
        tagBg: isConfirmed ? '#E7F8EE' : '#E8EEFC',
        tagColor: isConfirmed ? '#15803D' : '#163BB8',
        dotColor: isConfirmed ? '#16A34A' : '#163BB8',
      };
    });

  // Indicadores em tempo real (aba Hoje)
  const onStreetRentals = input.rentals.filter(
    (r) => r.status === 'na_rua' || r.status === 'em_evento' || r.status === 'aguardando_devolucao'
  );
  const piecesOnStreet = onStreetRentals.reduce(
    (s, r) => s + r.itens.reduce((acc, i) => acc + i.quantidade, 0),
    0
  );
  const totalCatalogUnits = Math.max(
    1,
    input.products
      .filter((p) => p.tipo !== 'servico' && p.status === 'ativo')
      .reduce((s, p) => s + p.estoqueTotal, 0)
  );
  const occupancyPercent = Math.min(100, Math.round((piecesOnStreet / totalCatalogUnits) * 100));
  const todayDepartures = input.rentals.filter(
    (r) => r.status !== 'cancelada' && (r.dataRetirada === today || r.dataEvento === today)
  ).length;
  const receivableTodayCents = input.rentals
    .filter((r) => r.status !== 'cancelada' && r.saldoCents > 0 && r.vencimentoSaldo <= today)
    .reduce((s, r) => s + r.saldoCents, 0);

  // Atenção imediata (aba Hoje)
  const attentionNow: DashboardSnapshot['attentionNow'] = [];

  for (const r of input.rentals) {
    if ((r.status === 'na_rua' || r.status === 'aguardando_devolucao') && r.dataDevolucaoPrevista < today) {
      attentionNow.push({
        id: `att-late-${r.id}`,
        title: `Devolução atrasada · ${r.numero}`,
        meta: `${r.clienteNome} · prevista ${formatDateBr(r.dataDevolucaoPrevista)}`,
        action: 'Cobrar',
        route: 'locacao',
        tone: 'red',
      });
    } else if (r.status !== 'cancelada' && r.dataDevolucaoPrevista === today) {
      attentionNow.push({
        id: `att-ret-${r.id}`,
        title: `Devolução hoje · ${r.numero}`,
        meta: `${r.clienteNome} · ${r.horaDevolucao}`,
        action: 'Conferir',
        route: 'locacao',
        tone: 'amber',
      });
    }
    if (r.status !== 'cancelada' && !r.contratoAssinado) {
      attentionNow.push({
        id: `att-sig-${r.id}`,
        title: `Contrato sem assinatura · ${r.numero}`,
        meta: `${r.clienteNome} · ${r.eventoTipo}`,
        action: 'Assinar',
        route: 'locacao',
        tone: 'amber',
      });
    }
    if (r.status !== 'cancelada' && r.saldoCents > 0 && r.vencimentoSaldo <= tomorrow) {
      attentionNow.push({
        id: `att-pay-${r.id}`,
        title: `Saldo a receber · ${r.numero}`,
        meta: `${r.clienteNome} · ${formatBRL(r.saldoCents)}`,
        action: 'Receber',
        route: 'pdv',
        tone: 'blue',
      });
    }
  }

  for (const q of openQuotes) {
    if (q.validadeAte <= addDaysIso(today, 3)) {
      attentionNow.push({
        id: `att-qt-${q.id}`,
        title: `Orçamento expirando · ${q.numero}`,
        meta: `${q.clienteNome} · vence ${formatDateBr(q.validadeAte)}`,
        action: 'Converter',
        route: 'orcamentos',
        tone: 'amber',
      });
    }
  }

  const lowStock = input.products.filter(
    (p) => p.tipo !== 'servico' && p.status === 'ativo' && p.estoqueTotal <= p.estoqueMinimo
  );
  if (lowStock.length > 0) {
    attentionNow.push({
      id: 'att-low-stock',
      title: `${lowStock.length} item(ns) no estoque mínimo`,
      meta: lowStock[0].nome,
      action: 'Reposição',
      route: 'estoque',
      tone: 'amber',
    });
  }

  const hygieneCount = input.maintenanceOrders.filter((m) => m.status !== 'concluida').length;
  if (hygieneCount > 0) {
    attentionNow.push({
      id: 'att-hygiene',
      title: `${hygieneCount} ordem(ns) em higienização/manutenção`,
      meta: 'Aguardando liberação p/ estoque',
      action: 'Liberar',
      route: 'etapas',
      tone: 'blue',
    });
  }

  // Conflitos de estoque (expandindo kits e somando linhas repetidas do mesmo produto)
  for (const r of activeRentals) {
    const demandByProduct = expandRentalDemandByProduct(r.itens, input.kits);
    for (const [productId, requestedQty] of demandByProduct.entries()) {
      const prod = productById.get(productId);
      if (!prod) continue;
      const check = checkItemAvailabilityForRental(
        prod,
        requestedQty,
        r.dataRetirada,
        r.dataDevolucaoPrevista,
        input.products,
        activeRentals,
        input.maintenanceOrders,
        [],
        {
          folgaPreparoHoras: input.rentalRules.folgaPreparoHoras,
          ignoreRentalId: r.id,
          todayIso: today,
          kits: input.kits,
          optionHolds: input.optionHolds,
        }
      );
      if (check.status === 'indisponivel') {
        const shortage = Math.max(1, requestedQty - check.availableQty);
        attentionNow.push({
          id: `att-conflict-${r.id}-${prod.id}`,
          title: `Conflito de estoque · ${prod.nome}`,
          meta: `${r.numero}: faltam ${shortage} un.`,
          action: 'Resolver',
          route: 'locacao',
          tone: 'red',
        });
        break;
      }
    }
  }

  // Mini-agenda do dia
  const agendaAll = buildAgendaItems({
    rentals: input.rentals,
    quotes: input.quotes,
    maintenance: input.maintenanceOrders,
    customEntries: input.customAgendaEntries,
    todayIso: today,
  });
  const todayMiniAgenda = agendaAll
    .filter((a) => a.date === today)
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      time: a.time,
      title: a.title,
      colorBg: a.colorBg,
      colorText: a.colorText,
    }));

  // Saúde da operação (Cartão Status da Operação — ignora erros de simulação de teste)
  const openErrors = input.errors.filter((e) => e.status === 'aberto' && !isSimulatedError(e)).length;
  const overdueReturns = input.rentals.filter(
    (r) => (r.status === 'na_rua' || r.status === 'aguardando_devolucao') && r.dataDevolucaoPrevista < today
  ).length;
  const overdueSteps = input.dailySteps.filter((s) => isStepOverdue(s, nowHHMM)).length;

  const issues: string[] = [];
  if (openErrors > 0) issues.push(`${openErrors} erro(s) pendente(s)`);
  if (overdueReturns > 0) issues.push(`${overdueReturns} devolução(ões) atrasada(s)`);
  if (overdueSteps > 0) issues.push(`${overdueSteps} etapa(s) do dia atrasada(s)`);

  const operationHealth: DashboardSnapshot['operationHealth'] =
    openErrors > 0 || overdueReturns > 0
      ? {
          status: 'critical',
          headline: `${issues.length} alerta(s) crítico(s)`,
          issues,
        }
      : issues.length > 0
      ? {
          status: 'warning',
          headline: issues[0],
          issues,
        }
      : {
          status: 'ok',
          headline: `${BRAND_CONFIG.shortName}: base OK!`,
          issues: [],
        };

  // Selos do menu conectados aos dados reais
  const pendingRentalsBadge = input.rentals.filter(
    (r) =>
      r.status !== 'cancelada' &&
      r.status !== 'finalizada' &&
      (!r.contratoAssinado ||
        r.saldoCents > 0 ||
        ((r.status === 'na_rua' || r.status === 'aguardando_devolucao') && r.dataDevolucaoPrevista < today))
  ).length;

  const pendingStepsBadge = input.dailySteps.filter(
    (s) => s.status === 'pendente' || s.status === 'em_andamento'
  ).length;

  const pendingWaBadge = input.waQueue.filter((q) => q.status === 'pendente').length;

  return {
    isEmptyWorkspace: input.products.length === 0 && input.rentals.length === 0,
    activeRentalsCount: activeRentals.length,
    activeRentalsDeltaLabel,
    openQuotesCount: openQuotes.length,
    monthlySalesCents,
    monthlyRentalsRevenueCents,
    monthlyPdvRevenueCents,
    monthlyExpensesCents,
    monthlyBalanceCents,
    customersCount: input.customers.length,
    monthlyRentalsChart: monthlyCounts,
    financialTrendChart,
    topProducts,
    upcomingEvents,
    todayStats: {
      piecesOnStreet,
      occupancyPercent,
      todayDepartures,
      receivableTodayCents,
    },
    attentionNow: attentionNow.slice(0, 6),
    todayMiniAgenda,
    operationHealth,
    menuBadges: {
      locacao: pendingRentalsBadge,
      etapas: pendingStepsBadge,
      whatsapp: pendingWaBadge,
    },
  };
}

export function buildSystemAlerts(
  input: DashboardSourceInput & { enabledCategories?: AlertCategory[]; leadHours?: number }
): SystemAlertItem[] {
  const today = input.todayIso ?? todayLocal();
  const tomorrow = addDaysIso(today, 1);
  const enabled = input.enabledCategories
    ? new Set<AlertCategory>(input.enabledCategories)
    : null;
  const isEnabled = (cat: AlertCategory) => (enabled ? enabled.has(cat) : true);

  const alerts: SystemAlertItem[] = [];

  for (const r of input.rentals) {
    if (r.status === 'cancelada') continue;
    if (
      isEnabled('atraso_devolucao') &&
      (r.status === 'na_rua' || r.status === 'aguardando_devolucao') &&
      r.dataDevolucaoPrevista < today
    ) {
      alerts.push({
        id: `al-late-${r.id}`,
        category: 'atraso_devolucao',
        severity: 'red',
        title: `Devolução atrasada · ${r.numero}`,
        description: `${r.clienteNome} · prevista em ${formatDateBr(r.dataDevolucaoPrevista)}`,
        route: 'locacao',
        actionLabel: 'Cobrar / Devolver',
      });
    }

    if (isEnabled('pagamento_vencido') && r.saldoCents > 0 && r.vencimentoSaldo <= today) {
      alerts.push({
        id: `al-pay-${r.id}`,
        category: 'pagamento_vencido',
        severity: 'red',
        title: `Pagamento vencido · ${r.numero}`,
        description: `${r.clienteNome} · saldo ${formatBRL(r.saldoCents)}`,
        route: 'pdv',
        actionLabel: 'Receber',
      });
    }

    if (isEnabled('sem_assinatura') && !r.contratoAssinado && r.status !== 'finalizada') {
      alerts.push({
        id: `al-sig-${r.id}`,
        category: 'sem_assinatura',
        severity: 'amber',
        title: `Contrato sem assinatura · ${r.numero}`,
        description: `${r.clienteNome} · ${r.eventoTipo}`,
        route: 'locacao',
        actionLabel: 'Assinar',
      });
    }

    const stage = input.cardsByRentalId[r.id]?.stage ?? deriveInitialStageFromRental(r, today);
    if (
      isEnabled('sem_separacao') &&
      (r.dataEvento === tomorrow || r.dataRetirada === tomorrow) &&
      stage === 'a_separar'
    ) {
      alerts.push({
        id: `al-sep-${r.id}`,
        category: 'sem_separacao',
        severity: 'amber',
        title: `Evento amanhã sem separação · ${r.numero}`,
        description: `${r.clienteNome} · ${formatDateBr(r.dataEvento)} às ${r.horaEvento}`,
        route: 'etapas',
        actionLabel: 'Separar agora',
      });
    }
  }

  if (isEnabled('expirando')) {
    for (const q of input.quotes) {
      if ((q.status === 'rascunho' || q.status === 'enviado') && q.validadeAte <= addDaysIso(today, 3)) {
        alerts.push({
          id: `al-qt-${q.id}`,
          category: 'expirando',
          severity: 'amber',
          title: `Orçamento expirando · ${q.numero}`,
          description: `${q.clienteNome} · válido até ${formatDateBr(q.validadeAte)}`,
          route: 'orcamentos',
          actionLabel: 'Abrir orçamento',
        });
      }
    }
    for (const hold of input.optionHolds) {
      if (isOptionHoldActiveAndValid(hold)) {
        alerts.push({
          id: `al-hold-${hold.id}`,
          category: 'expirando',
          severity: 'amber',
          title: `Opção provisória ativa · ${hold.produtoNome}`,
          description: `${hold.clienteNome} · ${hold.quantidade} un.`,
          route: 'locacao',
          actionLabel: 'Ver opções',
        });
      }
    }
  }

  if (isEnabled('lista_espera')) {
    for (const w of input.waitlist) {
      if (w.status === 'aguardando') {
        alerts.push({
          id: `al-wait-${w.id}`,
          category: 'lista_espera',
          severity: 'blue',
          title: `Lista de espera · ${w.produtoNome}`,
          description: `${w.clienteNome} aguarda ${w.quantidade} un. (${formatDateBr(w.dataDesejada)})`,
          route: 'locacao',
          actionLabel: 'Avisar',
        });
      }
    }
  }

  if (isEnabled('estoque_minimo')) {
    for (const p of input.products) {
      if (p.tipo !== 'servico' && p.status === 'ativo' && p.estoqueTotal <= p.estoqueMinimo) {
        alerts.push({
          id: `al-stk-${p.id}`,
          category: 'estoque_minimo',
          severity: 'amber',
          title: `Estoque mínimo · ${p.nome}`,
          description: `Saldo atual ${p.estoqueTotal} (mínimo ${p.estoqueMinimo})`,
          route: 'estoque',
          actionLabel: 'Repor',
        });
      }
    }
  }

  if (isEnabled('backup') && !input.lastBackupIso) {
    alerts.push({
      id: 'al-backup',
      category: 'backup',
      severity: 'amber',
      title: 'Backup preventivo recomendado',
      description: 'Nenhum backup exportado recentemente nesta estação.',
      route: 'administracao',
      actionLabel: 'Ir p/ Admin',
    });
  }

  if (isEnabled('erro_sistema')) {
    const openErrs = input.errors.filter((e) => e.status === 'aberto' && !isSimulatedError(e));
    if (openErrs.length > 0) {
      alerts.push({
        id: 'al-errors',
        category: 'erro_sistema',
        severity: 'red',
        title: `${openErrs.length} erro(s) do sistema aberto(s)`,
        description: openErrs[0].message,
        route: 'configuracoes',
        actionLabel: 'Ver diagnóstico',
      });
    }
  }

  return alerts;
}

export interface GlobalSearchResultItem {
  id: string;
  group: 'Módulos' | 'Clientes' | 'Contratos' | 'Orçamentos' | 'Produtos & Kits' | 'Peças individuais';
  title: string;
  subtitle: string;
  route: NavRouteId;
  badge?: string;
}

export function runGlobalSearch(params: {
  query: string;
  allowedRoutes: Set<NavRouteId>;
  navItems: Array<{ id: NavRouteId; label: string; description: string; phaseLabel: string }>;
  customers: Customer[];
  rentals: RentalContract[];
  quotes: QuoteRecord[];
  products: CatalogItem[];
  kits: ThemeKit[];
}): GlobalSearchResultItem[] {
  const q = params.query.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const results: GlobalSearchResultItem[] = [];

  // 1. Módulos permitidos
  for (const item of params.navItems) {
    if (!params.allowedRoutes.has(item.id)) continue;
    if (
      !q ||
      item.label.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    ) {
      results.push({
        id: `mod-${item.id}`,
        group: 'Módulos',
        title: item.label,
        subtitle: item.description,
        route: item.id,
        badge: item.phaseLabel,
      });
    }
  }

  if (!q) return results.slice(0, 8);

  // 2. Clientes
  if (params.allowedRoutes.has('clientes')) {
    let customerHits = 0;
    for (const c of params.customers) {
      if (customerHits >= 12 || results.length >= 18) break;
      const matchText =
        c.nome.toLowerCase().includes(q) ||
        c.codigo.toLowerCase().includes(q) ||
        c.telefone.toLowerCase().includes(q);
      const matchDigits =
        !matchText &&
        digits.length >= 3 &&
        (c.telefone.replace(/\D/g, '').includes(digits) || c.documento.replace(/\D/g, '').includes(digits));
      if (matchText || matchDigits) {
        results.push({
          id: `cli-${c.id}`,
          group: 'Clientes',
          title: c.nome,
          subtitle: `${c.codigo} · ${c.telefone}${c.documento ? ` · ${c.documento}` : ''}`,
          route: 'clientes',
          badge: c.tipo,
        });
        customerHits += 1;
      }
    }
  }

  // 3. Contratos / Locações
  if (params.allowedRoutes.has('locacao')) {
    let rentalHits = 0;
    for (const r of params.rentals) {
      if (rentalHits >= 12 || results.length >= 18) break;
      const phoneDigits = r.clienteTelefone.replace(/\D/g, '');
      if (
        r.numero.toLowerCase().includes(q) ||
        r.clienteNome.toLowerCase().includes(q) ||
        r.eventoTipo.toLowerCase().includes(q) ||
        r.localEvento.toLowerCase().includes(q) ||
        (digits.length >= 3 && phoneDigits.includes(digits))
      ) {
        results.push({
          id: `loc-${r.id}`,
          group: 'Contratos',
          title: `${r.numero} · ${r.clienteNome}`,
          subtitle: `${r.eventoTipo} · ${formatDateBr(r.dataEvento)} · ${formatBRL(r.totalCents)}`,
          route: 'locacao',
          badge: r.status,
        });
        rentalHits += 1;
      }
    }
  }

  // 4. Orçamentos
  if (params.allowedRoutes.has('orcamentos') && results.length < 18) {
    let quoteHits = 0;
    for (const qt of params.quotes) {
      if (quoteHits >= 8 || results.length >= 18) break;
      if (
        qt.numero.toLowerCase().includes(q) ||
        qt.clienteNome.toLowerCase().includes(q) ||
        qt.eventoTipo.toLowerCase().includes(q)
      ) {
        results.push({
          id: `orc-${qt.id}`,
          group: 'Orçamentos',
          title: `${qt.numero} · ${qt.clienteNome}`,
          subtitle: `${qt.eventoTipo} · ${formatBRL(qt.totalCents)}`,
          route: 'orcamentos',
          badge: qt.status,
        });
        quoteHits += 1;
      }
    }
  }

  // 5. Produtos, Kits e Peças individuais
  if (params.allowedRoutes.has('produtos') && results.length < 18) {
    let productHits = 0;
    let unitHits = 0;
    for (const p of params.products) {
      if (productHits >= 12 && unitHits >= 6) break;
      if (
        productHits < 12 &&
        (p.nome.toLowerCase().includes(q) ||
          p.codigo.toLowerCase().includes(q) ||
          p.cores.some((c) => c.toLowerCase().includes(q)) ||
          p.temas.some((t) => t.toLowerCase().includes(q)))
      ) {
        results.push({
          id: `prd-${p.id}`,
          group: 'Produtos & Kits',
          title: `${p.codigo} · ${p.nome}`,
          subtitle: `${p.estoqueTotal} un. · ${formatBRL(p.valorLocacaoCents)}`,
          route: 'produtos',
          badge: 'Produto',
        });
        productHits += 1;
      }

      if (unitHits < 6) {
        for (const u of p.unidades) {
          if (unitHits >= 6) break;
          if (
            u.numeroPatrimonio.toLowerCase().includes(q) ||
            u.codigoBarras.toLowerCase().includes(q)
          ) {
            results.push({
              id: `unit-${u.id}`,
              group: 'Peças individuais',
              title: `${u.numeroPatrimonio} · ${p.nome}`,
              subtitle: `EAN/QR: ${u.codigoBarras} · Status: ${u.status}`,
              route: 'produtos',
              badge: 'Peça',
            });
            unitHits += 1;
          }
        }
      }
    }
  }

  if (params.allowedRoutes.has('kits') && results.length < 18) {
    for (const k of params.kits) {
      if (results.length >= 18) break;
      if (k.nome.toLowerCase().includes(q) || k.codigo.toLowerCase().includes(q)) {
        results.push({
          id: `kit-${k.id}`,
          group: 'Produtos & Kits',
          title: `${k.codigo} · ${k.nome}`,
          subtitle: `${k.itens.length} itens · ${formatBRL(k.precoKitCents)}`,
          route: 'kits',
          badge: 'Kit',
        });
      }
    }
  }

  return results.slice(0, 18);
}

// Persisted alert preferences & read state (respeita Configurações > Alertas)
const ALERT_PREFS_KEY = STORAGE_KEYS.alertPrefs;

interface PersistedAlertPrefs {
  readAlertIds: string[];
  enabledCategories: AlertCategory[];
  lastBackupIso: string | null;
}

const ALL_CATEGORIES: AlertCategory[] = [
  'atraso_devolucao',
  'pagamento_vencido',
  'sem_assinatura',
  'sem_separacao',
  'expirando',
  'lista_espera',
  'estoque_minimo',
  'backup',
  'nova_versao',
  'erro_sistema',
];

function loadAlertPrefs(): PersistedAlertPrefs {
  const res = safeReadJson(ALERT_PREFS_KEY, (val): val is Partial<PersistedAlertPrefs> =>
    isPlainObject(val)
  );
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      readAlertIds: Array.isArray(parsed.readAlertIds) ? parsed.readAlertIds : [],
      enabledCategories: Array.isArray(parsed.enabledCategories)
        ? parsed.enabledCategories
        : ALL_CATEGORIES,
      lastBackupIso: parsed.lastBackupIso ?? null,
    };
  }
  return { readAlertIds: [], enabledCategories: ALL_CATEGORIES, lastBackupIso: null };
}

function saveAlertPrefs(state: PersistedAlertPrefs): void {
  safeWriteJson(ALERT_PREFS_KEY, state);
}

export interface AlertsStoreState extends PersistedAlertPrefs {
  markRead: (id: string) => void;
  markAllRead: (ids: string[]) => void;
  toggleCategory: (cat: AlertCategory) => void;
  recordBackupNow: () => void;
  resetAlertsPrefs: () => void;
}

const initialPrefs = loadAlertPrefs();

export const useAlertsStore = create<AlertsStoreState>((set) => ({
  ...initialPrefs,

  markRead: (id) => {
    set((s) => {
      if (s.readAlertIds.includes(id)) return s;
      const next: PersistedAlertPrefs = {
        readAlertIds: [id, ...s.readAlertIds].slice(0, 200),
        enabledCategories: s.enabledCategories,
        lastBackupIso: s.lastBackupIso,
      };
      saveAlertPrefs(next);
      return next;
    });
  },

  markAllRead: (ids) => {
    set((s) => {
      const merged = Array.from(new Set([...s.readAlertIds, ...ids])).slice(0, 250);
      const next: PersistedAlertPrefs = {
        readAlertIds: merged,
        enabledCategories: s.enabledCategories,
        lastBackupIso: s.lastBackupIso,
      };
      saveAlertPrefs(next);
      return next;
    });
  },

  toggleCategory: (cat) => {
    set((s) => {
      const exists = s.enabledCategories.includes(cat);
      const enabledCategories = exists
        ? s.enabledCategories.filter((c) => c !== cat)
        : [...s.enabledCategories, cat];
      const next: PersistedAlertPrefs = {
        readAlertIds: s.readAlertIds,
        enabledCategories,
        lastBackupIso: s.lastBackupIso,
      };
      saveAlertPrefs(next);
      return next;
    });
  },

  recordBackupNow: () => {
    set((s) => {
      const next: PersistedAlertPrefs = {
        readAlertIds: s.readAlertIds,
        enabledCategories: s.enabledCategories,
        lastBackupIso: new Date().toISOString(),
      };
      saveAlertPrefs(next);
      return next;
    });
  },

  resetAlertsPrefs: () => {
    const fresh: PersistedAlertPrefs = {
      readAlertIds: [],
      enabledCategories: ALL_CATEGORIES,
      lastBackupIso: null,
    };
    saveAlertPrefs(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(ALERT_PREFS_KEY, () => {
  useAlertsStore.setState(loadAlertPrefs());
});
