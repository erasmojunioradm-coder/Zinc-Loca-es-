import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type FinancialAccountKind = 'caixa_loja' | 'banco' | 'carteira_digital';

export interface FinancialAccount {
  id: string;
  nome: string;
  tipo: FinancialAccountKind;
  saldoInicialCents: Cents;
  bancoOuInstituicao?: string;
  ativo: boolean;
  observacao?: string;
}

export interface Supplier {
  id: string;
  nome: string;
  documento: string;
  contato: string;
  telefone: string;
  email?: string;
  oQueFornece: string;
  prazoDias: number;
  condicoesPagamento: string;
  ativo: boolean;
}

export type ReceivableOrigin =
  | 'locacao_sinal'
  | 'locacao_saldo'
  | 'locacao_atraso'
  | 'locacao_aditivo'
  | 'locacao_dano'
  | 'locacao_caucao'
  | 'locacao_retencao'
  | 'pdv_fiado'
  | 'manual';

export type FinancialEntryStatus =
  | 'a_vencer'
  | 'vence_hoje'
  | 'atrasado'
  | 'pago'
  | 'estornado';

export type FinancePaymentMethod =
  | 'dinheiro'
  | 'pix'
  | 'debito'
  | 'credito'
  | 'transferencia';

export interface ReceivableItem {
  id: string;
  codigo: string;
  origem: ReceivableOrigin;
  rentalId?: string;
  rentalNumero?: string;
  saleId?: string;
  clienteId?: string;
  clienteNome: string;
  clienteTelefone?: string;
  descricao: string;
  parcelaAtual: number;
  totalParcelas: number;
  vencimento: LocalDate;
  valorOriginalCents: Cents;
  valorPagoCents: Cents;
  jurosPercentMes: number;
  multaPercent: number;
  statusOverride?: 'pago' | 'estornado';
  formaPagamento?: FinancePaymentMethod;
  contaId?: string;
  dataPagamento?: LocalDate;
  comprovanteNome?: string;
  motivoEstorno?: string;
  conciliado?: boolean;
  observacao?: string;
  manual: boolean;
}

export interface ComputedReceivable extends ReceivableItem {
  diasAtraso: number;
  jurosCents: Cents;
  multaCents: Cents;
  saldoAbertoCents: Cents;
  valorAtualizadoCents: Cents;
  status: FinancialEntryStatus;
}

export interface DepositRecord {
  id: string;
  rentalId: string;
  rentalNumero: string;
  clienteNome: string;
  valorCents: Cents;
  dataRecebimento: LocalDate;
  status: 'retido' | 'devolvido' | 'retido_parcial' | 'retido_total';
  valorDevolvidoCents: Cents;
  valorRetidoCents: Cents;
  motivoRetencao?: string;
  dataEncerramento?: LocalDate;
  contaId: string;
}

export type PayableCategory =
  | 'Fornecedores'
  | 'Reposição'
  | 'Aluguel'
  | 'Salários'
  | 'Combustível'
  | 'Manutenção'
  | 'Impostos'
  | 'Outros';

export type CostCenter =
  | 'Estoque'
  | 'Frota'
  | 'Marketing'
  | 'Pessoal'
  | 'Administrativo';

export type RecurrenceMode = 'unica' | 'semanal' | 'mensal';

export interface PayableItem {
  id: string;
  codigo: string;
  supplierId?: string;
  supplierNome?: string;
  descricao: string;
  categoria: PayableCategory;
  centroCusto: CostCenter;
  vencimento: LocalDate;
  valorCents: Cents;
  valorPagoCents: Cents;
  statusOverride?: 'pago' | 'estornado';
  recorrencia: RecurrenceMode;
  formaPagamento?: FinancePaymentMethod;
  contaId?: string;
  dataPagamento?: LocalDate;
  motivoEstorno?: string;
  conciliado?: boolean;
  observacao?: string;
}

export interface ComputedPayable extends PayableItem {
  diasAtraso: number;
  saldoAbertoCents: Cents;
  status: FinancialEntryStatus;
}

export interface CommissionPayout {
  id: string;
  userId: string;
  userNome: string;
  periodoMes: string; // YYYY-MM
  baseVendasCents: Cents;
  percentual: number;
  comissaoCents: Cents;
  status: 'pendente' | 'pago';
  dataPagamento?: LocalDate;
  contaId?: string;
}

export interface BankStatementLine {
  id: string;
  data: LocalDate;
  descricao: string;
  valorCents: Cents; // positivo entrada, negativo saída
  tipo: 'entrada' | 'saida';
  conciliadoComCodigo?: string;
}

export interface CashFlowBucket {
  label: string;
  dateKey: string;
  previstoEntradaCents: Cents;
  realizadoEntradaCents: Cents;
  previstoSaidaCents: Cents;
  realizadoSaidaCents: Cents;
  saldoProjetadoCents: Cents;
}

export interface DreMonthlyReport {
  monthPrefix: string;
  receitaLocacoesCents: Cents;
  receitaPdvCents: Cents;
  receitaOutrosCents: Cents;
  receitaBrutaCents: Cents;
  deducoesEstornosCents: Cents;
  receitaLiquidaCents: Cents;
  custosOperacionaisCents: Cents;
  despesasAdministrativasCents: Cents;
  comissoesCents: Cents;
  resultadoLiquidoCents: Cents;
  margemPercent: number;
}
