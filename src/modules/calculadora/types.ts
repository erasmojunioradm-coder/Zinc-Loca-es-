import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type EventPresetId =
  | 'casamento'
  | 'aniversario'
  | '15anos'
  | 'corporativo'
  | 'formatura'
  | 'infantil'
  | 'churrasco'
  | 'jantar';

export type TableLayoutId =
  | 'banquete_redondo'
  | 'imperial_retangular'
  | 'coquetel'
  | 'misto';

export type CalcCategoryKey =
  | 'mobiliario'
  | 'textil'
  | 'mesa_posta'
  | 'buffet_bar'
  | 'decoracao'
  | 'infantil';

export interface CalculatorRatios {
  /** % extra de quebra/reserva para louças, taças, talheres e guardanapos. */
  margemLoucasPercent: number;
  /** % extra de cadeiras (ex.: 5% para convidados extras ou noivos/mesa principal). */
  margemCadeirasPercent: number;
  /** Taças/copos por convidado (ex.: 2 = água + bebida). */
  tacasPorConvidado: number;
  /** Pratos por convidado (ex.: 1.2 = principal + sobremesa ou margem). */
  pratosPorConvidado: number;
  /** Guardanapos de tecido por convidado. */
  guardanaposPorConvidado: number;
  /** Quantos convidados por aparador/mesa de buffet. */
  convidadosPorAparador: number;
  /** Quantos convidados por ponto de bar (quando bar ativo). */
  convidadosPorBar: number;
  /** Quantos convidados por mesa bistrô no formato coquetel/misto. */
  convidadosPorBistro: number;
  /** % de mesas que recebem boleiras/suportes na mesa de doces. */
  boleirasBase: number;
  /** % de sinal padrão sugerido no orçamento. */
  sinalPercentPadrao: number;
  /** Frete base estimado (centavos) quando frete está ativo. */
  freteBaseCents: Cents;
}

export interface EventCalcInput {
  eventoTipo: EventPresetId;
  formatoMesas: TableLayoutId;
  lugaresPorMesa: 6 | 8 | 10;
  convidados: number;
  criancas: number;
  incluirTextil: boolean;
  incluirLoucas: boolean;
  incluirBuffet: boolean;
  incluirBar: boolean;
  incluirDecoracao: boolean;
  margemSegurancaPercent: number;
  dataRetirada: LocalDate;
  dataEvento: LocalDate;
  dataDevolucao: LocalDate;
  incluirFrete: boolean;
  freteCents: Cents;
  descontoPercent: number;
}

export interface CalcRequirementLine {
  key: string;
  categoria: CalcCategoryKey;
  nome: string;
  explicacao: string;
  keywords: string[];
  quantidadeBase: number;
  quantidadeSugerida: number;
}

export type CalcAvailabilityStatus = 'disponivel' | 'parcial' | 'indisponivel' | 'sem_vinculo';

export interface CalcResolvedLine extends CalcRequirementLine {
  quantidadeFinal: number;
  productId: string | null;
  productCodigo: string;
  productNome: string;
  valorUnitarioCents: Cents;
  valorReposicaoCents: Cents;
  subtotalCents: Cents;
  reposicaoSubtotalCents: Cents;
  disponivelQty: number | null;
  faltamQty: number;
  statusDisponibilidade: CalcAvailabilityStatus;
}

export interface EventCalcSummary {
  totalPessoas: number;
  mesasConvidados: number;
  mesasBistro: number;
  totalPecas: number;
  subtotalCents: Cents;
  freteCents: Cents;
  descontoCents: Cents;
  totalCents: Cents;
  sinalPercent: number;
  sinalCents: Cents;
  reposicaoTotalCents: Cents;
  itensDisponiveis: number;
  itensComFalta: number;
  itensSemVinculo: number;
}

export interface EventCalcResult {
  input: EventCalcInput;
  lines: CalcResolvedLine[];
  summary: EventCalcSummary;
}

export interface SavedCalculation {
  id: string;
  titulo: string;
  clienteNome: string;
  criadoEm: LocalDate;
  input: EventCalcInput;
  overridesQty: Record<string, number>;
  overridesProductId: Record<string, string>;
  totalEstimadoCents: Cents;
  totalPecas: number;
}

export interface EventPresetMeta {
  id: EventPresetId;
  label: string;
  descricao: string;
  defaultLayout: TableLayoutId;
  defaultSeats: 6 | 8 | 10;
  defaultMarginPercent: number;
  incluirTextil: boolean;
  incluirLoucas: boolean;
  incluirBuffet: boolean;
  incluirBar: boolean;
  incluirDecoracao: boolean;
}
