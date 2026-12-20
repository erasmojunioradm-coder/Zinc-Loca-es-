import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type PaymentFeePlanId = 'pix' | 'dinheiro' | 'debito' | 'credito_1x' | 'credito_3x' | 'credito_6x';

export type MarginHealth = 'saudavel' | 'atencao' | 'risco';

export interface PricingDefaults {
  impostoPercent: number;
  comissaoPercent: number;
  depreciacaoPercent: number;
  margemAlvoPercent: number;
  custoKmCents: Cents;
  custoLavanderiaPercent: number;
  custoEquipeBaseCents: Cents;
  taxasPagamento: Record<PaymentFeePlanId, number>;
}

export interface PricingInput {
  origemTipo: 'manual' | 'locacao' | 'orcamento';
  origemId?: string;
  titulo: string;
  receitaBrutaCents: Cents;
  valorReposicaoTotalCents: Cents;
  descontoPercent: number;
  distanciaIdaVoltaKm: number;
  freteCobradoCents: Cents;
  custoFreteRealCents: Cents;
  custoEquipeCents: Cents;
  custoLavanderiaCents: Cents;
  outrosCustosCents: Cents;
  impostoPercent: number;
  comissaoPercent: number;
  depreciacaoPercent: number;
  formaPagamento: PaymentFeePlanId;
  taxaPagamentoPercent: number;
  margemAlvoPercent: number;
}

export interface PricingBreakdownItem {
  key: string;
  label: string;
  valorCents: Cents;
  percentReceita: number;
  color: string;
}

export interface PaymentComparisonRow {
  planId: PaymentFeePlanId;
  label: string;
  taxaPercent: number;
  taxaCents: Cents;
  lucroCents: Cents;
  margemPercent: number;
  health: MarginHealth;
}

export interface PricingResult {
  receitaBrutaCents: Cents;
  descontoCents: Cents;
  receitaLiquidaCents: Cents;
  custosFixosEventoCents: Cents;
  impostoCents: Cents;
  comissaoCents: Cents;
  taxaPagamentoCents: Cents;
  depreciacaoCents: Cents;
  custoTotalCents: Cents;
  lucroLiquidoCents: Cents;
  margemLiquidaPercent: number;
  health: MarginHealth;
  pontoEquilibrioCents: Cents;
  precoSugeridoCents: Cents;
  descontoMaximoSeguroPercent: number;
  breakdown: PricingBreakdownItem[];
  paymentComparison: PaymentComparisonRow[];
}

export interface SavedPricingScenario {
  id: string;
  titulo: string;
  criadoEm: LocalDate;
  input: PricingInput;
  lucroLiquidoCents: Cents;
  margemLiquidaPercent: number;
}
