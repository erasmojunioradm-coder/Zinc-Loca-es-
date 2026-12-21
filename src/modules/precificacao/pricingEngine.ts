import { sanitizeSpreadsheetCell } from '../relatorios/exportHelpers';
import { formatBRL, percentageOfCents } from '../../shared/utils/money';
import type {
  MarginHealth,
  PaymentComparisonRow,
  PaymentFeePlanId,
  PricingBreakdownItem,
  PricingDefaults,
  PricingInput,
  PricingResult,
} from './types';

export const PAYMENT_PLAN_LABELS: Record<PaymentFeePlanId, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  debito: 'Cartão Débito',
  credito_1x: 'Crédito 1x',
  credito_3x: 'Crédito 3x',
  credito_6x: 'Crédito 6x',
};

export const DEFAULT_PRICING_CONFIG: PricingDefaults = {
  impostoPercent: 6,
  comissaoPercent: 5,
  depreciacaoPercent: 1.5,
  margemAlvoPercent: 35,
  custoKmCents: 320, // R$ 3,20/km ida e volta (combustível + desgaste)
  custoLavanderiaPercent: 6,
  custoEquipeBaseCents: 18000, // R$ 180,00
  taxasPagamento: {
    pix: 0,
    dinheiro: 0,
    debito: 1.49,
    credito_1x: 3.19,
    credito_3x: 5.49,
    credito_6x: 8.99,
  },
};

function safeNonNeg(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, raw);
}

function safeCents(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.round(raw));
}

function clampPercent(raw: number, max = 100): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(max, raw));
}

export function classifyMarginHealth(marginPercent: number): MarginHealth {
  if (marginPercent >= 35) return 'saudavel';
  if (marginPercent >= 20) return 'atencao';
  return 'risco';
}

/**
 * Calcula custos reais, lucro líquido, margem, ponto de equilíbrio, preço sugerido
 * para atingir a margem-alvo e comparativo entre formas de pagamento.
 * Todas as quantias em centavos inteiros.
 */
export function calculateEventPricing(
  input: PricingInput,
  defaults: PricingDefaults = DEFAULT_PRICING_CONFIG
): PricingResult {
  const receitaBrutaCents = safeCents(input.receitaBrutaCents) + safeCents(input.freteCobradoCents);
  const descontoPercent = clampPercent(input.descontoPercent, 90);
  const descontoCents = percentageOfCents(receitaBrutaCents, descontoPercent);
  const receitaLiquidaCents = Math.max(0, receitaBrutaCents - descontoCents);

  const custoFreteRealCents =
    input.custoFreteRealCents > 0
      ? safeCents(input.custoFreteRealCents)
      : Math.round(safeNonNeg(input.distanciaIdaVoltaKm) * safeCents(defaults.custoKmCents));

  const custoEquipeCents = safeCents(input.custoEquipeCents);
  const custoLavanderiaCents = safeCents(input.custoLavanderiaCents);
  const outrosCustosCents = safeCents(input.outrosCustosCents);

  const depreciacaoPercent = clampPercent(input.depreciacaoPercent, 25);
  const depreciacaoCents = percentageOfCents(
    safeCents(input.valorReposicaoTotalCents),
    depreciacaoPercent
  );

  const custosFixosEventoCents =
    custoFreteRealCents + custoEquipeCents + custoLavanderiaCents + outrosCustosCents + depreciacaoCents;

  const impostoPercent = clampPercent(input.impostoPercent, 50);
  const comissaoPercent = clampPercent(input.comissaoPercent, 50);
  const taxaPagamentoPercent = clampPercent(input.taxaPagamentoPercent, 30);

  const impostoCents = percentageOfCents(receitaLiquidaCents, impostoPercent);
  const comissaoCents = percentageOfCents(receitaLiquidaCents, comissaoPercent);
  const taxaPagamentoCents = percentageOfCents(receitaLiquidaCents, taxaPagamentoPercent);

  const custoTotalCents = custosFixosEventoCents + impostoCents + comissaoCents + taxaPagamentoCents;
  const lucroLiquidoCents = receitaLiquidaCents - custoTotalCents;

  const margemLiquidaPercent =
    receitaLiquidaCents > 0
      ? Math.round((lucroLiquidoCents / receitaLiquidaCents) * 1000) / 10
      : 0;

  const health = classifyMarginHealth(margemLiquidaPercent);

  // Taxas variáveis somadas (imposto + comissão + pagamento)
  const totalVarRatio = (impostoPercent + comissaoPercent + taxaPagamentoPercent) / 100;
  const targetMarginRatio = clampPercent(input.margemAlvoPercent, 85) / 100;

  // Ponto de equilíbrio: receita onde Lucro = 0
  const breakEvenDenom = 1 - totalVarRatio;
  const pontoEquilibrioCents =
    breakEvenDenom > 0.05 ? Math.ceil(custosFixosEventoCents / breakEvenDenom) : custosFixosEventoCents;

  // Preço sugerido: receita onde Lucro / Receita = margemAlvo
  const suggestedDenom = 1 - totalVarRatio - targetMarginRatio;
  const precoSugeridoCents =
    suggestedDenom > 0.05
      ? Math.ceil(custosFixosEventoCents / suggestedDenom)
      : Math.ceil(pontoEquilibrioCents * 1.5);

  // Desconto máximo seguro sem ficar abaixo da margem-alvo
  const descontoMaximoSeguroPercent =
    receitaBrutaCents > 0 && receitaBrutaCents > precoSugeridoCents
      ? Math.floor(((receitaBrutaCents - precoSugeridoCents) / receitaBrutaCents) * 1000) / 10
      : 0;

  const pct = (val: number) =>
    receitaLiquidaCents > 0 ? Math.max(0, Math.round((val / receitaLiquidaCents) * 1000) / 10) : 0;

  const breakdown: PricingBreakdownItem[] = [
    { key: 'lucro', label: 'Lucro líquido', valorCents: Math.max(0, lucroLiquidoCents), percentReceita: pct(Math.max(0, lucroLiquidoCents)), color: '#16A34A' },
    { key: 'equipe', label: 'Equipe / montagem', valorCents: custoEquipeCents, percentReceita: pct(custoEquipeCents), color: '#163BB8' },
    { key: 'frete', label: 'Frete / combustível', valorCents: custoFreteRealCents, percentReceita: pct(custoFreteRealCents), color: '#2563EB' },
    { key: 'lavanderia', label: 'Lavanderia / limpeza', valorCents: custoLavanderiaCents, percentReceita: pct(custoLavanderiaCents), color: '#0891B2' },
    { key: 'depreciacao', label: 'Depreciação / reserva', valorCents: depreciacaoCents, percentReceita: pct(depreciacaoCents), color: '#2553E8' },
    { key: 'impostos', label: 'Impostos', valorCents: impostoCents, percentReceita: pct(impostoCents), color: '#D97706' },
    { key: 'comissao', label: 'Comissão', valorCents: comissaoCents, percentReceita: pct(comissaoCents), color: '#EA580C' },
    { key: 'taxa', label: 'Taxa de pagamento', valorCents: taxaPagamentoCents, percentReceita: pct(taxaPagamentoCents), color: '#DC2626' },
    { key: 'outros', label: 'Outros custos', valorCents: outrosCustosCents, percentReceita: pct(outrosCustosCents), color: '#64748B' },
  ].filter((item) => item.valorCents > 0);

  const comparePlans: PaymentFeePlanId[] = ['pix', 'debito', 'credito_1x', 'credito_3x', 'credito_6x'];
  const paymentComparison: PaymentComparisonRow[] = comparePlans.map((planId) => {
    const taxaPercent = clampPercent(defaults.taxasPagamento[planId] ?? 0, 30);
    const taxaCents = percentageOfCents(receitaLiquidaCents, taxaPercent);
    const lucroCents = receitaLiquidaCents - (custosFixosEventoCents + impostoCents + comissaoCents + taxaCents);
    const margemPercent =
      receitaLiquidaCents > 0 ? Math.round((lucroCents / receitaLiquidaCents) * 1000) / 10 : 0;
    return {
      planId,
      label: PAYMENT_PLAN_LABELS[planId],
      taxaPercent,
      taxaCents,
      lucroCents,
      margemPercent,
      health: classifyMarginHealth(margemPercent),
    };
  });

  return {
    receitaBrutaCents,
    descontoCents,
    receitaLiquidaCents,
    custosFixosEventoCents,
    impostoCents,
    comissaoCents,
    taxaPagamentoCents,
    depreciacaoCents,
    custoTotalCents,
    lucroLiquidoCents,
    margemLiquidaPercent,
    health,
    pontoEquilibrioCents,
    precoSugeridoCents,
    descontoMaximoSeguroPercent,
    breakdown,
    paymentComparison,
  };
}

export function buildPricingCsv(input: PricingInput, result: PricingResult): string {
  const headers = ['Indicador', 'Valor', 'Percentual da receita'];
  const rows: string[][] = [
    ['Cenario', input.titulo, '—'],
    ['Receita bruta (com frete cobrado)', formatBRL(result.receitaBrutaCents), '—'],
    ['Desconto concedido', formatBRL(result.descontoCents), `${input.descontoPercent}%`],
    ['Receita liquida', formatBRL(result.receitaLiquidaCents), '100%'],
    ...result.breakdown.map((b) => [b.label, formatBRL(b.valorCents), `${b.percentReceita}%`]),
    ['Custo total do evento', formatBRL(result.custoTotalCents), '—'],
    ['Lucro liquido estimado', formatBRL(result.lucroLiquidoCents), `${result.margemLiquidaPercent}%`],
    ['Ponto de equilibrio', formatBRL(result.pontoEquilibrioCents), '—'],
    ['Preco sugerido (margem alvo)', formatBRL(result.precoSugeridoCents), `${input.margemAlvoPercent}%`],
    ['Desconto maximo seguro', '—', `${result.descontoMaximoSeguroPercent}%`],
  ];

  const encode = (cells: string[]) =>
    cells
      .map((cell) => {
        const safe = sanitizeSpreadsheetCell(cell);
        return safe.includes(';') || safe.includes('"') || safe.includes('\n')
          ? `"${safe.replace(/"/g, '""')}"`
          : safe;
      })
      .join(';');

  return '\uFEFF' + [encode(headers), ...rows.map(encode)].join('\r\n');
}
