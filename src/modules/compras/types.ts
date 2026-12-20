import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type PurchaseOrderStatus =
  | 'rascunho'
  | 'enviado'
  | 'recebido_parcial'
  | 'recebido'
  | 'cancelado';

export interface PurchaseOrderItem {
  productId: string;
  codigo: string;
  nome: string;
  quantidade: number;
  quantidadeRecebida: number;
  custoUnitarioCents: Cents;
}

export interface PurchaseOrder {
  id: string;
  numero: string; // CMP-AAAA-NNNN
  supplierId?: string;
  supplierNome: string;
  supplierTelefone: string;
  status: PurchaseOrderStatus;
  dataEmissao: LocalDate;
  previsaoEntrega: LocalDate;
  dataRecebimento?: LocalDate;
  freteCents: Cents;
  descontoCents: Cents;
  totalCents: Cents;
  observacoes: string;
  itens: PurchaseOrderItem[];
  payableId?: string;
}

export interface RestockSuggestion {
  productId: string;
  codigo: string;
  nome: string;
  estoqueAtual: number;
  estoqueMinimo: number;
  demandaPerdidaQtd: number;
  emManutencaoQtd: number;
  quantidadeSugerida: number;
  custoEstimadoUnitCents: Cents;
  totalEstimadoCents: Cents;
  prioridade: 'alta' | 'media' | 'baixa';
  motivo: string;
}
