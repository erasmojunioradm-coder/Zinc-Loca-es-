import type { Cents } from '../../shared/utils/money';

export type PdvPaymentMethod =
  | 'dinheiro'
  | 'pix'
  | 'debito'
  | 'credito'
  | 'transferencia'
  | 'vale_cliente'
  | 'crediario';

export interface PdvPaymentLine {
  metodo: PdvPaymentMethod;
  valorCents: Cents;
  parcelas?: number;
  trocoCents?: Cents;
}

export interface PdvCartItem {
  productId: string;
  codigo: string;
  nome: string;
  quantidade: number;
  valorUnitarioCents: Cents;
  descontoCents: Cents;
  estoqueBaixado?: number;
}

export interface PdvExchangeRecord {
  id: string;
  dataHora: string;
  operador: string;
  oldProductId: string;
  oldNome: string;
  newProductId: string;
  newNome: string;
  quantidade: number;
  diferencaCents: Cents;
  metodoDiferenca: PdvPaymentMethod;
  motivo: string;
}

export interface PdvSale {
  id: string;
  numero: string; // PDV-2026-0001
  dataHora: string;
  operador: string;
  vendedor: string;
  vendedorId?: string;
  clienteNome: string;
  itens: PdvCartItem[];
  subtotalCents: Cents;
  descontoGeralCents: Cents;
  totalCents: Cents;
  pagamentos: PdvPaymentLine[];
  notaExterna?: string;
  observacao?: string;
  status: 'concluida' | 'estornada';
  motivoEstorno?: string;
  trocas?: PdvExchangeRecord[];
  registerId?: string;
  criadoEmIso?: string;
}

export interface CashMovement {
  id: string;
  dataHora: string;
  tipo: 'sangria' | 'suprimento';
  valorCents: Cents;
  motivo: string;
  operador: string;
  origem?: 'manual' | 'locacao' | 'estorno';
  referenciaId?: string;
}

export interface CashRegisterSession {
  id: string;
  operador: string;
  abertoEm: string;
  abertoEmIso?: string;
  fechadoEm?: string;
  valorInicialCents: Cents;
  valorEsperadoCents?: Cents;
  valorContadoCents?: Cents;
  diferencaCents?: Cents;
  status: 'aberto' | 'fechado';
  movimentos: CashMovement[];
}

export interface SuspendedSale {
  id: string;
  label: string;
  itens: PdvCartItem[];
  clienteNome: string;
  descontoGeralCents: Cents;
  criadoEm: string;
}
