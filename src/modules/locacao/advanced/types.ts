import type { LocalDate } from '../../../shared/utils/dates';
import type { Cents } from '../../../shared/utils/money';

export type AddendumKind =
  | 'acrescentar_item'
  | 'retirar_item'
  | 'prorrogar_devolucao'
  | 'mudar_local'
  | 'ajustar_valor';

export interface RentalAddendum {
  id: string;
  numero: string; // ADT-2026-0001
  rentalId: string;
  rentalNumero: string;
  clienteNome: string;
  versaoContrato: number;
  tipo: AddendumKind;
  descricao: string;
  diferencaCents: Cents;
  novaDataDevolucao?: LocalDate;
  novoLocalEvento?: string;
  itemProductId?: string;
  itemNome?: string;
  itemQtd?: number;
  assinado: boolean;
  assinadoEm?: string;
  assinadoPor?: string;
  criadoEm: string;
  criadoPor: string;
}

export interface OptionHold {
  id: string;
  quoteId?: string;
  clienteNome: string;
  clienteTelefone: string;
  productId: string;
  produtoNome: string;
  quantidade: number;
  dataRetirada: LocalDate;
  dataDevolucao: LocalDate;
  expiraEmIso: string;
  status: 'ativa' | 'liberada' | 'convertida';
}

export interface WaitlistEntry {
  id: string;
  clienteNome: string;
  clienteTelefone: string;
  productId: string;
  produtoNome: string;
  quantidade: number;
  dataDesejada: LocalDate;
  status: 'aguardando' | 'avisado' | 'resolvido';
  criadoEm: string;
}

export interface EventVenue {
  id: string;
  nome: string;
  tipo: 'salao' | 'buffet' | 'chacara' | 'igreja' | 'residencia';
  endereco: string;
  contato: string;
  horarioMontagem: string;
  acessoCaminhao: boolean;
  temElevador: boolean;
  energia220v: boolean;
  restricoes: string;
  eventosRealizados: number;
}

export interface DamageRuleItem {
  id: string;
  categoria: string;
  tipoDano: string;
  modo: 'fixo' | 'percentual_reposicao' | 'reposicao_total';
  valorFixoCents: Cents;
  percentual: number;
  aproveitavel: boolean;
  exigeFotoAcimaCents: Cents;
}
