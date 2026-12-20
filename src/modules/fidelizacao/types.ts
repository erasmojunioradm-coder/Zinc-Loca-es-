import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export interface LoyaltyRules {
  cashbackPercent: number; // % sobre locações finalizadas/devolvidas
  minRentalForCashbackCents: Cents;
  inactiveDaysThreshold: number;
  referralBonusCents: Cents;
}

export interface NpsSurveyEntry {
  id: string;
  rentalId: string;
  rentalNumero: string;
  clienteId: string;
  clienteNome: string;
  clienteTelefone: string;
  dataEnvio: LocalDate;
  dataResposta?: LocalDate;
  nota?: number; // 0 a 10
  comentario: string;
}

export interface LoyaltyAdjustment {
  id: string;
  clienteId: string;
  data: LocalDate;
  tipo: 'credito' | 'resgate' | 'indicacao';
  valorCents: Cents;
  motivo: string;
}

export type CouponKind = 'percentual' | 'valor_fixo';

export interface LoyaltyCoupon {
  id: string;
  codigo: string;
  descricao: string;
  tipo: CouponKind;
  valor: number; // percentual (0..50) ou centavos
  valorMinimoCents: Cents;
  limiteUsos: number;
  usosRealizados: number;
  validade: LocalDate;
  ativo: boolean;
}

export interface CustomerLoyaltyBalance {
  clienteId: string;
  clienteNome: string;
  clienteTelefone: string;
  totalGastoElegivelCents: Cents;
  cashbackGeradoCents: Cents;
  ajustesCreditosCents: Cents;
  resgatesCents: Cents;
  saldoDisponivelCents: Cents;
  locacoesElegiveis: number;
  nivel: 'Bronze' | 'Prata' | 'Ouro' | 'Diamante';
}

export interface NpsSummary {
  totalSent: number;
  totalAnswered: number;
  promoters: number; // 9-10
  passives: number; // 7-8
  detractors: number; // 0-6
  npsScore: number; // -100..100
  averageRating: number; // 0..10
}
