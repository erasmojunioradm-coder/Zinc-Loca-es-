import { resolveCompanyDisplayName } from '../../config/brand.config';
import { diffDaysLocal, formatDateBR, type LocalDate } from '../../shared/utils/dates';
import { formatBRL, percentageOfCents, roundHalfUp, type Cents } from '../../shared/utils/money';
import type { CompanyInfo } from '../acesso/types';
import { escapeHtml } from '../checklists/checklistEngine';
import type { Customer } from '../clientes/types';
import type { RentalContract } from '../locacao/types';
import { buildCsvContent } from '../relatorios/exportHelpers';
import type {
  CustomerLoyaltyBalance,
  LoyaltyAdjustment,
  LoyaltyCoupon,
  LoyaltyRules,
  NpsSummary,
  NpsSurveyEntry,
} from './types';

export const DEFAULT_LOYALTY_RULES: LoyaltyRules = {
  cashbackPercent: 3,
  minRentalForCashbackCents: 20000, // R$ 200,00
  inactiveDaysThreshold: 90,
  referralBonusCents: 5000, // R$ 50,00
};

export function computeNpsSummary(surveys: NpsSurveyEntry[]): NpsSummary {
  const answered = surveys.filter(
    (s) => typeof s.nota === 'number' && Number.isFinite(s.nota) && s.nota >= 0 && s.nota <= 10
  );
  const promoters = answered.filter((s) => (s.nota ?? 0) >= 9).length;
  const passives = answered.filter((s) => (s.nota ?? 0) >= 7 && (s.nota ?? 0) <= 8).length;
  const detractors = answered.filter((s) => (s.nota ?? 0) <= 6).length;
  const totalAnswered = answered.length;
  const npsScore =
    totalAnswered > 0
      ? Math.round(((promoters - detractors) / totalAnswered) * 100)
      : 0;
  const averageRating =
    totalAnswered > 0
      ? Math.round((answered.reduce((s, a) => s + (a.nota ?? 0), 0) / totalAnswered) * 10) / 10
      : 0;

  return {
    totalSent: surveys.length,
    totalAnswered,
    promoters,
    passives,
    detractors,
    npsScore,
    averageRating,
  };
}

export function computeLoyaltyTier(
  totalSpentCents: Cents
): CustomerLoyaltyBalance['nivel'] {
  if (totalSpentCents >= 1500000) return 'Diamante'; // R$ 15.000+
  if (totalSpentCents >= 700000) return 'Ouro'; // R$ 7.000+
  if (totalSpentCents >= 250000) return 'Prata'; // R$ 2.500+
  return 'Bronze';
}

export function computeCustomerLoyaltyBalances(params: {
  customers: Customer[];
  rentals: RentalContract[];
  adjustments: LoyaltyAdjustment[];
  rules: LoyaltyRules;
}): CustomerLoyaltyBalance[] {
  const pct = Math.max(0, Math.min(20, params.rules.cashbackPercent || 0));
  const minRental = Math.max(0, params.rules.minRentalForCashbackCents || 0);

  const eligibleByCustomer = new Map<string, { spent: Cents; count: number; cashback: Cents }>();
  for (const r of params.rentals) {
    if (r.status !== 'devolvida' && r.status !== 'finalizada') continue;
    const prev = eligibleByCustomer.get(r.clienteId) ?? { spent: 0, count: 0, cashback: 0 };
    const value = Math.max(0, r.totalCents || 0);
    const earned = value >= minRental ? percentageOfCents(value, pct) : 0;
    eligibleByCustomer.set(r.clienteId, {
      spent: prev.spent + value,
      count: prev.count + 1,
      cashback: prev.cashback + earned,
    });
  }

  const adjByCustomer = new Map<string, { credit: Cents; redeem: Cents }>();
  for (const a of params.adjustments) {
    const prev = adjByCustomer.get(a.clienteId) ?? { credit: 0, redeem: 0 };
    const v = Math.max(0, Math.round(a.valorCents || 0));
    if (a.tipo === 'resgate') {
      adjByCustomer.set(a.clienteId, { ...prev, redeem: prev.redeem + v });
    } else {
      adjByCustomer.set(a.clienteId, { ...prev, credit: prev.credit + v });
    }
  }

  return params.customers
    .filter((c) => !c.anonimizado)
    .map((c) => {
      const rData = eligibleByCustomer.get(c.id) ?? { spent: 0, count: 0, cashback: 0 };
      const aData = adjByCustomer.get(c.id) ?? { credit: 0, redeem: 0 };
      const totalSpent = Math.max(rData.spent, c.totalGastoCents || 0);
      const saldoDisponivelCents = Math.max(0, rData.cashback + aData.credit - aData.redeem);
      return {
        clienteId: c.id,
        clienteNome: c.nome,
        clienteTelefone: c.telefone,
        totalGastoElegivelCents: totalSpent,
        cashbackGeradoCents: rData.cashback,
        ajustesCreditosCents: aData.credit,
        resgatesCents: aData.redeem,
        saldoDisponivelCents,
        locacoesElegiveis: rData.count,
        nivel: computeLoyaltyTier(totalSpent),
      };
    })
    .sort((a, b) => b.saldoDisponivelCents - a.saldoDisponivelCents || b.totalGastoElegivelCents - a.totalGastoElegivelCents);
}

export function findPostEventPendingSurveys(params: {
  rentals: RentalContract[];
  surveys: NpsSurveyEntry[];
  customers: Customer[];
}): RentalContract[] {
  const surveyedIds = new Set(params.surveys.map((s) => s.rentalId));
  const blockedIds = new Set(
    params.customers.filter((c) => c.anonimizado).map((c) => c.id)
  );
  return params.rentals
    .filter(
      (r) =>
        (r.status === 'devolvida' || r.status === 'finalizada') &&
        !surveyedIds.has(r.id) &&
        !blockedIds.has(r.clienteId)
    )
    .sort((a, b) => b.dataDevolucaoPrevista.localeCompare(a.dataDevolucaoPrevista));
}

export function findInactiveCustomersForReactivation(params: {
  customers: Customer[];
  thresholdDays: number;
  todayIso: LocalDate;
}): Array<{ customer: Customer; diasInativo: number }> {
  const safeThreshold = Math.max(15, Math.round(params.thresholdDays || 90));
  return params.customers
    .filter((c) => !c.anonimizado && Boolean(c.ultimaLocacaoData))
    .map((customer) => ({
      customer,
      diasInativo: Math.max(0, diffDaysLocal(customer.ultimaLocacaoData!, params.todayIso)),
    }))
    .filter((entry) => entry.diasInativo >= safeThreshold)
    .sort((a, b) => b.diasInativo - a.diasInativo);
}

export function validateCouponForRental(params: {
  coupon: LoyaltyCoupon;
  rentalSubtotalCents: Cents;
  todayIso: LocalDate;
}): { valid: boolean; discountCents: Cents; reason?: string } {
  const c = params.coupon;
  if (!c.ativo) return { valid: false, discountCents: 0, reason: 'Cupom inativo.' };
  if (c.validade && c.validade < params.todayIso) {
    return { valid: false, discountCents: 0, reason: 'Cupom vencido.' };
  }
  if (c.limiteUsos > 0 && c.usosRealizados >= c.limiteUsos) {
    return { valid: false, discountCents: 0, reason: 'Limite de usos atingido.' };
  }
  if (params.rentalSubtotalCents < c.valorMinimoCents) {
    return {
      valid: false,
      discountCents: 0,
      reason: `Valor mínimo de ${formatBRL(c.valorMinimoCents)} não atingido.`,
    };
  }
  const rawDiscount =
    c.tipo === 'percentual'
      ? percentageOfCents(params.rentalSubtotalCents, Math.max(0, Math.min(50, c.valor)))
      : Math.max(0, Math.round(c.valor));
  const discountCents = Math.min(params.rentalSubtotalCents, roundHalfUp(rawDiscount));
  return { valid: true, discountCents };
}

export function buildNpsWhatsAppMessage(params: {
  rental: RentalContract;
  company: CompanyInfo;
}): string {
  const companyDisplayName = resolveCompanyDisplayName(params.company.nomeFantasia);
  return [
    `Olá, ${params.rental.clienteNome}! Tudo bem?`,
    `Foi um prazer participar do seu evento (*${params.rental.numero}*) com a ${companyDisplayName}!`,
    'De *0 a 10*, que nota você daria para nosso atendimento e nossas peças? Se puder, conte também o que mais gostou ou o que podemos melhorar.',
    'Sua opinião ajuda muito a nossa equipe!',
  ].join('\n');
}

export function buildReactivationWhatsAppMessage(params: {
  customer: Customer;
  balanceCents: Cents;
  company: CompanyInfo;
  couponCode?: string;
}): string {
  const companyDisplayName = resolveCompanyDisplayName(params.company.nomeFantasia);
  const parts = [
    `Olá, ${params.customer.nome}! Sentimos sua falta por aqui na ${companyDisplayName}.`,
    'Estamos com novidades lindas no acervo para o seu próximo evento!',
  ];
  if (params.balanceCents > 0) {
    parts.push(`Você possui *${formatBRL(params.balanceCents)}* de saldo de fidelidade disponível para usar.`);
  }
  if (params.couponCode) {
    parts.push(`Use o cupom *${params.couponCode}* na sua próxima reserva.`);
  }
  parts.push('Quer que eu te envie nosso catálogo atualizado?');
  return parts.join('\n');
}

export function buildLoyaltyCsv(balances: CustomerLoyaltyBalance[]): string {
  const headers = [
    'Cliente',
    'Telefone',
    'Nivel',
    'Locacoes Elegiveis',
    'Gasto Total (R$)',
    'Cashback Gerado (R$)',
    'Saldo Disponivel (R$)',
  ];
  const rows = balances.map((b) => [
    b.clienteNome,
    b.clienteTelefone,
    b.nivel,
    b.locacoesElegiveis,
    (b.totalGastoElegivelCents / 100).toFixed(2).replace('.', ','),
    (b.cashbackGeradoCents / 100).toFixed(2).replace('.', ','),
    (b.saldoDisponivelCents / 100).toFixed(2).replace('.', ','),
  ]);
  return buildCsvContent(headers, rows);
}

export function buildLoyaltyReportHtml(params: {
  company: CompanyInfo;
  nps: NpsSummary;
  balances: CustomerLoyaltyBalance[];
  todayIso: LocalDate;
}): string {
  const e = escapeHtml;
  const rows = params.balances
    .slice(0, 30)
    .map(
      (b) =>
        `<tr><td>${e(b.clienteNome)}</td><td>${e(b.nivel)}</td><td class="num">${e(b.locacoesElegiveis)}</td><td class="num">${e(formatBRL(b.totalGastoElegivelCents))}</td><td class="num"><strong>${e(formatBRL(b.saldoDisponivelCents))}</strong></td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>NPS &amp; Fidelização — ${e(formatDateBR(params.todayIso))}</title>
  <style>
    body { font-family:Inter,system-ui,sans-serif; margin:0; background:#F1F5FC; color:#0E1A3B; font-size:13px; }
    .wrap { max-width:860px; margin:0 auto; padding:20px 16px 40px; }
    header { background:#071654; color:#fff; padding:18px 22px; border-radius:14px; margin-bottom:14px; }
    header h1 { margin:4px 0; font-size:20px; }
    .brand { font-size:11px; color:#DFBC72; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }
    .grid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:14px; }
    .kpi { background:#fff; border:1px solid #DCE3F2; border-radius:12px; padding:12px; }
    .kpi small { color:#526082; display:block; font-size:11px; }
    .kpi strong { font-size:18px; }
    .card { background:#fff; border:1px solid #DCE3F2; border-radius:12px; padding:16px; }
    table { width:100%; border-collapse:collapse; font-size:12.5px; }
    th, td { border-bottom:1px solid #DCE3F2; padding:7px 8px; text-align:left; }
    th { font-size:11px; text-transform:uppercase; color:#526082; }
    .num { text-align:right; font-variant-numeric:tabular-nums; }
    .actions { text-align:right; margin-bottom:10px; }
    button { background:#163BB8; color:#fff; border:none; border-radius:8px; padding:8px 14px; font-weight:600; cursor:pointer; }
    @media print { .actions { display:none; } body { background:#fff; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="actions"><button type="button" onclick="window.print()">Imprimir / Salvar PDF</button></div>
    <header>
      <div class="brand">${e(resolveCompanyDisplayName(params.company.nomeFantasia))} · Pós-Evento &amp; Fidelização</div>
      <h1>Relatório NPS &amp; Cashback — ${e(formatDateBR(params.todayIso))}</h1>
    </header>
    <div class="grid">
      <div class="kpi"><small>NPS Score</small><strong>${e(params.nps.npsScore)}</strong></div>
      <div class="kpi"><small>Nota média</small><strong>${e(params.nps.averageRating)}</strong></div>
      <div class="kpi"><small>Promotores (9–10)</small><strong>${e(params.nps.promoters)}</strong></div>
      <div class="kpi"><small>Detratores (0–6)</small><strong>${e(params.nps.detractors)}</strong></div>
    </div>
    <section class="card">
      <table>
        <thead><tr><th>Cliente</th><th>Nível</th><th class="num">Locações</th><th class="num">Total gasto</th><th class="num">Saldo</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">Nenhum cliente elegível.</td></tr>'}</tbody>
      </table>
    </section>
  </div>
</body>
</html>`;
}
