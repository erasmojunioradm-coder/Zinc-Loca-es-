import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export type AllocationStatus = 'reservado' | 'na_rua' | 'higienizacao' | 'opcao';

export interface StockAllocation {
  id: string;
  productId: string;
  quantidade: number;
  dataInicio: LocalDate;
  dataFim: LocalDate; // inclui folga de higienização quando aplicável
  status: AllocationStatus;
  contratoNumero: string;
  clienteNome: string;
  observacao?: string;
}

export interface OnStreetContract {
  id: string;
  contratoNumero: string;
  clienteNome: string;
  telefone: string;
  itensResumo: string;
  totalPecas: number;
  dataSaida: LocalDate;
  dataDevolucaoPrevista: LocalDate;
  diasAtraso: number;
  valorTotalCents: Cents;
}

export type StockMovementType =
  | 'entrada_compra'
  | 'entrada_devolucao'
  | 'entrada_ajuste'
  | 'saida_retirada'
  | 'saida_pdv'
  | 'saida_perda'
  | 'transferencia'
  | 'higienizacao'
  | 'manutencao';

export interface StockMovementRecord {
  id: string;
  data: LocalDate;
  productId: string;
  produtoNome: string;
  tipo: StockMovementType;
  quantidade: number; // positivo entrada, negativo saída, 0 informativo
  documentoOrigem: string;
  motivo: string;
  usuario: string;
}

export interface MaintenanceOrder {
  id: string;
  codigo: string;
  productId: string;
  produtoNome: string;
  quantidade: number;
  tipo: 'higienizacao' | 'conserto' | 'polimento' | 'descarte';
  responsavel: string;
  prazo: LocalDate;
  custoCents: Cents;
  status: 'pendente' | 'em_andamento' | 'concluida';
  observacao: string;
  lavagemNumero?: number;
  criadoEm: string;
}

export interface InventoryLine {
  productId: string;
  codigo: string;
  nome: string;
  esperado: number;
  contado: number | null;
}

export interface InventorySession {
  id: string;
  nome: string;
  categoriaOuLocal: string;
  status: 'em_andamento' | 'aprovada';
  criadoEm: string;
  aprovadaEm?: string;
  motivoAjuste: string;
  linhas: InventoryLine[];
}

export interface CyclicSchedule {
  id: string;
  titulo: string;
  frequencia: 'semanal' | 'quinzenal' | 'mensal';
  proximaData: LocalDate;
  categoriaNome: string;
}

export interface LostDemandEntry {
  id: string;
  data: LocalDate;
  productId: string;
  produtoNome: string;
  quantidadeFaltante: number;
  observacao: string;
}

export interface ReplenishmentOrder {
  id: string;
  productId: string;
  produtoNome: string;
  quantidadeSugerida: number;
  fornecedor: string;
  custoUnitarioCents: Cents;
  origem: 'minimo' | 'perda' | 'demanda_perdida';
  status: 'pendente' | 'comprado';
}

export interface StockLocation {
  id: string;
  nome: string;
  setor: string;
  capacidadeNota: string;
}

export interface ThirdPartyRentalStock {
  id: string;
  productId: string;
  produtoNome: string;
  fornecedor: string;
  quantidade: number;
  custoTotalCents: Cents;
  dataInicio: LocalDate;
  dataFim: LocalDate;
}

export interface DailyAvailabilityDetail {
  label: string;
  status: AllocationStatus | 'manutencao' | 'terceiros';
  quantidade: number;
  referencia: string;
}

export interface DailyAvailabilityResult {
  date: LocalDate;
  totalProprio: number;
  terceiros: number;
  reservado: number;
  naRua: number;
  higienizacao: number;
  emManutencao: number;
  livre: number;
  statusHeatmap: 'livre' | 'parcial' | 'esgotado';
  detalhes: DailyAvailabilityDetail[];
}
