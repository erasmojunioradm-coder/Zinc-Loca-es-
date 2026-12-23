import { addDaysLocal, diffDaysLocal, todayLocal } from '../../shared/utils/dates';
import { multiplyCents, percentageOfCents, type Cents } from '../../shared/utils/money';
import { buildPixBrCodeResult } from '../../shared/utils/pix';
import type { RentalRules } from '../acesso/types';
import type { RentalItemLine } from './types';

export interface RentalFinancialSummary {
  subtotalCents: Cents;
  totalCents: Cents;
  sinalSugeridoCents: Cents;
  saldoCents: Cents;
  estimatedProfitCents: Cents;
}

/** Calcula a caução sugerida pelas regras da locação (0 quando desativada). */
export function computeSuggestedDepositCents(
  baseTotalCents: Cents,
  rules: Pick<RentalRules, 'caucaoAtiva' | 'caucaoPercent'>
): Cents {
  if (!rules.caucaoAtiva || baseTotalCents <= 0) return 0;
  const pct = Number(rules.caucaoPercent);
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  return percentageOfCents(baseTotalCents, Math.min(100, pct));
}

export interface QuantityLockInfo {
  deadlineIso: string;
  daysRemaining: number;
  state: 'aberta' | 'urgente' | 'vencida';
}

/** Calcula o prazo visual para fechamento de quantidades antes do evento (não bloqueia operação). */
export function computeQuantityLockInfo(
  dataEvento: string,
  fechamentoQuantidadesDias: number,
  todayIso: string = todayLocal()
): QuantityLockInfo | null {
  if (!dataEvento) return null;
  const leadDays = Math.max(0, Math.floor(Number(fechamentoQuantidadesDias) || 0));
  if (leadDays <= 0) return null;
  const deadlineIso = addDaysLocal(dataEvento, -leadDays);
  const daysRemaining = diffDaysLocal(todayIso, deadlineIso);
  const state: QuantityLockInfo['state'] =
    daysRemaining < 0 ? 'vencida' : daysRemaining <= 2 ? 'urgente' : 'aberta';
  return { deadlineIso, daysRemaining, state };
}

/** Calcula totais no modelo oficial de valor único por locação (sem diária). */
export function computeRentalFinancials(input: {
  itens: RentalItemLine[];
  descontoCents: Cents;
  freteCents: Cents;
  montagemCents: Cents;
  taxaUrgenciaCents: Cents;
  caucaoCents: Cents;
  cobrancaDanosCents?: Cents;
  sinalPercent: number;
  valorPagoCents: Cents;
}): RentalFinancialSummary {
  const subtotalCents = input.itens.reduce(
    (sum, item) => sum + multiplyCents(item.valorUnitarioCents, item.quantidade),
    0
  );
  const totalBruto =
    subtotalCents +
    input.freteCents +
    input.montagemCents +
    input.taxaUrgenciaCents +
    (input.cobrancaDanosCents ?? 0);

  const totalCents = Math.max(0, totalBruto - Math.max(0, input.descontoCents));
  const sinalSugeridoCents = percentageOfCents(totalCents, input.sinalPercent);
  const saldoCents = Math.max(0, totalCents - input.valorPagoCents);
  // Margem estimada simples (aprox. 62% de margem operacional após logística/higienização)
  const estimatedProfitCents = percentageOfCents(totalCents, 62);

  return {
    subtotalCents,
    totalCents,
    sinalSugeridoCents,
    saldoCents,
    estimatedProfitCents,
  };
}

/** Calcula multa/taxa de atraso conforme regras de Administração (sem cobrar diária). */
export function computeLateFeeCents(
  totalRentalCents: Cents,
  daysLate: number,
  rules: RentalRules
): Cents {
  if (daysLate <= 0) return 0;
  const capCents = percentageOfCents(totalRentalCents, rules.atrasoTetoPercent);
  let computed = 0;

  if (rules.atrasoTipo === 'valor_unico') {
    computed = rules.atrasoValorCentavos || 5000;
  } else if (rules.atrasoTipo === 'percentual_dia') {
    computed = percentageOfCents(totalRentalCents, (rules.atrasoPercentDia || 5) * daysLate);
  } else {
    computed = multiplyCents(rules.atrasoValorCentavos || 5000, daysLate);
  }

  return Math.min(computed, capCents > 0 ? capCents : computed);
}

/** Calcula valor líquido recebido no cartão após taxa. */
export function computeCardNetCents(grossCents: Cents, feePercent: number): Cents {
  const fee = percentageOfCents(grossCents, Math.max(0, feePercent));
  return Math.max(0, grossCents - fee);
}

/** Gera código Pix "copia e cola" EMV com CRC-16 CCITT-FALSE. Retorna '' sem chave válida. */
export function buildPixCopyPastePayload(
  chavePix: string,
  valorCents: Cents,
  ref: string,
  options?: {
    merchantName?: string;
    merchantCity?: string;
    merchantAddressFallback?: string;
  }
): string {
  const res = buildPixBrCodeResult({
    chavePix,
    valorCents,
    ref,
    merchantName: options?.merchantName,
    merchantCity: options?.merchantCity,
    merchantAddressFallback: options?.merchantAddressFallback,
  });
  return res.ok ? res.payload : '';
}
