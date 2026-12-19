import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type AgendaEventKind =
  | 'retirada'
  | 'evento'
  | 'devolucao'
  | 'atrasado'
  | 'orcamento'
  | 'manutencao'
  | 'compromisso'
  | 'bloqueio'
  | 'feriado';

export type AgendaViewMode = 'Mês' | 'Semana' | 'Dia' | 'Lista' | 'Equipe';

export interface AgendaItem {
  id: string;
  date: LocalDate;
  time: string;
  title: string;
  kind: AgendaEventKind;
  colorBg: string;
  colorText: string;
  rentalId?: string;
  rentalNumero?: string;
  clienteNome?: string;
  clienteTelefone?: string;
  localEvento?: string;
  responsavel: string;
  itemsCount: number;
  valorCents: Cents;
  statusLabel: string;
  detailText: string;
  /** Intervalo real de bloqueio no estoque (quando vinculado a uma locação) */
  blockRange?: { start: LocalDate; end: LocalDate };
}

export interface CustomAgendaEntry {
  id: string;
  date: LocalDate;
  time: string;
  title: string;
  kind: 'compromisso' | 'bloqueio';
  responsavel: string;
  detailText: string;
}
