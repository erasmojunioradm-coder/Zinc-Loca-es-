import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type RentalStatus =
  | 'rascunho'
  | 'aguardando_sinal'
  | 'confirmada'
  | 'em_separacao'
  | 'pronta'
  | 'na_rua'
  | 'em_evento'
  | 'aguardando_devolucao'
  | 'devolvida'
  | 'finalizada'
  | 'cancelada'
  | 'remarcada';

export type RentalPaymentStatus =
  | 'pendente'
  | 'sinal_pago'
  | 'parcial'
  | 'pago'
  | 'atrasado'
  | 'reembolsado';

export type PaymentMethod =
  | 'dinheiro'
  | 'pix'
  | 'debito'
  | 'credito'
  | 'transferencia'
  | 'credito_cliente'
  | 'dividido';

export interface RentalItemLine {
  id: string;
  productId: string;
  codigo: string;
  nome: string;
  tipo: 'produto' | 'kit' | 'servico';
  quantidade: number;
  valorUnitarioCents: Cents;
  valorReposicaoCents: Cents;
  observacao?: string;
  checkedOutQty: number;
  returnedOkQty: number;
  returnedBrokenQty: number;
  returnedLostQty: number;
}

export interface PaymentEntry {
  id: string;
  data: LocalDate;
  objetivo: 'sinal' | 'total' | 'saldo' | 'caucao';
  metodo: PaymentMethod;
  valorCents: Cents;
  parcelas?: number;
  taxaPercent?: number;
  liquidoCents: Cents;
  trocoCents?: Cents;
  referencia?: string;
}

export interface RentalHistoryEntry {
  id: string;
  dataHora: string;
  usuario: string;
  acao: string;
  detalhe: string;
}

export interface ReturnDamagePhoto {
  lineId: string;
  produtoId: string;
  produtoNome: string;
  photoDataUrl: string;
  recordedAtIso: string;
}

export interface RentalContract {
  id: string;
  numero: string;
  clienteId: string;
  clienteNome: string;
  clienteTelefone: string;
  clienteDeRisco: boolean;
  autorizadosResumo: string;

  eventoTipo: string;
  convidados: number;
  dataRetirada: LocalDate;
  horaRetirada: string;
  dataEvento: LocalDate;
  horaEvento: string;
  dataDevolucaoPrevista: LocalDate;
  horaDevolucao: string;
  janelaEntrega: string;
  localEvento: string;
  enderecoEntrega: string;
  equipeResponsavel: string;

  itens: RentalItemLine[];

  subtotalCents: Cents;
  descontoCents: Cents;
  cupomCodigo?: string;
  freteCents: Cents;
  montagemCents: Cents;
  taxaUrgenciaCents: Cents;
  caucaoCents: Cents;
  cobrancaDanosCents: Cents;
  /** Soma acumulada de diferenças aplicadas por termos aditivos (informativo; já refletida em totalCents). */
  aditivosCents?: Cents;
  totalCents: Cents;

  sinalPercent: number;
  sinalSugeridoCents: Cents;
  valorPagoCents: Cents;
  saldoCents: Cents;
  vencimentoSaldo: LocalDate;

  status: RentalStatus;
  statusPagamento: RentalPaymentStatus;
  contratoAssinado: boolean;
  assinaturaCliente?: string;
  assinaturaEmpresa?: string;
  dataAssinatura?: string;
  hashContrato?: string;

  pagamentos: PaymentEntry[];
  avariaFotos?: ReturnDamagePhoto[];
  historico: RentalHistoryEntry[];

  criadoEm: string;
  atualizadoEm: string;
  demonstracao: boolean;
}
