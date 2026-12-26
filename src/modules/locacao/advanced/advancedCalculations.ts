import { resolveCompanyDisplayName } from '../../../config/brand.config';
import { multiplyCents, percentageOfCents, type Cents } from '../../../shared/utils/money';
import type { RentalRules } from '../../acesso/types';
import { diffDaysLocal, type LocalDate } from '../../../shared/utils/dates';
import type { DamageRuleItem } from './types';

/** Calcula taxa de prorrogação de devolução conforme regra configurada em Administração. */
export function computeExtensionFeeCents(
  totalRentalCents: Cents,
  currentReturnDate: LocalDate,
  newReturnDate: LocalDate,
  rules: RentalRules
): { extraDays: number; feeCents: Cents } {
  const extraDays = Math.max(0, diffDaysLocal(currentReturnDate, newReturnDate));
  if (extraDays === 0) return { extraDays: 0, feeCents: 0 };
  const feePerDay = percentageOfCents(totalRentalCents, Math.max(0, rules.prorrogacaoTaxaDiaPercent || 10));
  return { extraDays, feeCents: multiplyCents(feePerDay, extraDays) };
}

/** Calcula retenção do sinal e valor reembolsável conforme faixas de antecedência. */
export function computeTieredCancellation(
  sinalPagoCents: Cents,
  daysBeforeEvent: number,
  rules: RentalRules
): {
  faixaLabel: string;
  retencaoPercent: number;
  retencaoCents: Cents;
  reembolsoCents: Cents;
} {
  let retencaoPercent = rules.cancelamentoFaixa7DiasPercent;
  let faixaLabel = 'Menos de 7 dias antes do evento';

  if (daysBeforeEvent >= 30) {
    retencaoPercent = rules.cancelamentoFaixa30DiasPercent;
    faixaLabel = '30 dias ou mais de antecedência';
  } else if (daysBeforeEvent >= 15) {
    retencaoPercent = rules.cancelamentoFaixa15DiasPercent;
    faixaLabel = 'Entre 15 e 29 dias de antecedência';
  } else if (daysBeforeEvent >= 7) {
    retencaoPercent = rules.cancelamentoFaixa15DiasPercent;
    faixaLabel = 'Entre 7 e 14 dias de antecedência';
  }

  const retencaoCents = percentageOfCents(sinalPagoCents, Math.min(100, Math.max(0, retencaoPercent)));
  const reembolsoCents = Math.max(0, sinalPagoCents - retencaoCents);

  return { faixaLabel, retencaoPercent, retencaoCents, reembolsoCents };
}

/** Calcula cobrança de dano aplicando regra da Tabela de Danos e tolerância de quebra (%). */
export function computeDamageChargeCents(
  rule: DamageRuleItem,
  replacementUnitCents: Cents,
  brokenQty: number,
  totalRentedQty: number,
  tolerancePercent: number
): { billableQty: number; totalCents: Cents; requiresPhoto: boolean } {
  const allowedLoss = Math.floor((Math.max(0, totalRentedQty) * Math.max(0, tolerancePercent)) / 100);
  const billableQty = Math.max(0, Math.max(0, brokenQty) - allowedLoss);

  let unitCharge = replacementUnitCents;
  if (rule.modo === 'fixo') unitCharge = rule.valorFixoCents;
  else if (rule.modo === 'percentual_reposicao') {
    unitCharge = percentageOfCents(replacementUnitCents, rule.percentual);
  }

  const totalCents = multiplyCents(unitCharge, billableQty);
  return {
    billableQty,
    totalCents,
    requiresPhoto: totalCents >= rule.exigeFotoAcimaCents && billableQty > 0,
  };
}

/** Sugere janela de entrega e equipe com base no tempo de montagem (minutos) e convidados. */
export function suggestDeliveryCrew(
  convidados: number,
  totalAssemblyMinutes: number
): { montadores: number; antecedenciaHoras: number } {
  const montadores = convidados >= 120 || totalAssemblyMinutes >= 180 ? 3 : convidados >= 60 ? 2 : 1;
  const antecedenciaHoras = Math.max(2, Math.ceil((totalAssemblyMinutes / Math.max(1, montadores)) / 60) + 1);
  return { montadores, antecedenciaHoras };
}

export function buildWaitlistWhatsAppMessage(
  clienteNome: string,
  produtoNome: string,
  quantidade: number,
  dataDesejada: LocalDate,
  companyName?: string | null
): string {
  const br = dataDesejada.split('-').reverse().join('/');
  return `Olá, ${clienteNome}! Boa notícia: abriu disponibilidade de *${quantidade}x ${produtoNome}* para *${br}* na ${resolveCompanyDisplayName(companyName)}! Como você estava na nossa lista de espera, quer confirmar a reserva agora?`;
}
