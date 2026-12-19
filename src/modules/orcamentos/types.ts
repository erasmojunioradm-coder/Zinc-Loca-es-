import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type QuoteStatus =
  | 'rascunho'
  | 'enviado'
  | 'aprovado'
  | 'convertido'
  | 'recusado'
  | 'expirado';

export interface QuoteItemLine {
  id: string;
  productId: string;
  codigo: string;
  nome: string;
  tipo: 'produto' | 'kit' | 'servico';
  quantidade: number;
  valorUnitarioCents: Cents;
  valorReposicaoCents: Cents;
  fotoUrl?: string;
}

export interface QuoteOptionTier {
  nome: 'Básico' | 'Completo' | 'Premium';
  descricao: string;
  multiplicador: number;
  valorTotalCents: Cents;
}

export interface QuoteRecord {
  id: string;
  numero: string; // ORC-2026-0001
  versao: number;
  clienteId: string;
  clienteNome: string;
  clienteTelefone: string;
  eventoTipo: string;
  convidados: number;
  localEvento: string;
  dataRetirada: LocalDate;
  dataEvento: LocalDate;
  dataDevolucaoPrevista: LocalDate;
  validadeAte: LocalDate;
  atendente: string;

  itens: QuoteItemLine[];
  subtotalCents: Cents;
  freteCents: Cents;
  descontoCents: Cents;
  totalCents: Cents;
  sinalPercent: number;

  mostrarValorUnitario: boolean;
  opcoesProposta: QuoteOptionTier[];
  opcaoHoldId?: string;
  status: QuoteStatus;
  motivoRecusa?: string;
  rentalConvertidaId?: string;
  rentalConvertidaNumero?: string;
  observacoes: string;
  criadoEm: string;
  atualizadoEm: string;
}
