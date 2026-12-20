import type { LocalDate } from '../../shared/utils/dates';

export type LogisticsStopKind = 'entrega' | 'coleta';

export interface FleetVehicle {
  id: string;
  nome: string;
  placa: string;
  capacidadeKg: number;
  maxPecas: number;
  ativo: boolean;
}

export interface LogisticsStop {
  id: string; // `${rentalId}-${kind}`
  rentalId: string;
  numero: string;
  kind: LogisticsStopKind;
  data: LocalDate;
  horario: string;
  clienteNome: string;
  clienteTelefone: string;
  autorizadosResumo: string;
  localEvento: string;
  endereco: string;
  totalPecas: number;
  pesoEstimadoKg: number;
  atrasada: boolean;
  itensResumo: Array<{ nome: string; codigo: string; quantidade: number }>;
}

export interface ConsolidatedLoadItem {
  codigo: string;
  nome: string;
  quantidadeTotal: number;
}

export interface DailyRoutePlan {
  id: string;
  data: LocalDate;
  vehicleId: string;
  motorista: string;
  observacoes: string;
  stopOrder: string[];
  completedStopIds: string[];
}
