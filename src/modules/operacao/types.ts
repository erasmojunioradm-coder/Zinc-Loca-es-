export type OperationStageId =
  | 'a_separar'
  | 'separando'
  | 'conferido'
  | 'carregado'
  | 'em_rota'
  | 'entregue_montado'
  | 'a_coletar'
  | 'coletado'
  | 'a_conferir'
  | 'higienizacao'
  | 'finalizado';

export interface OperationColumnDef {
  id: OperationStageId;
  label: string;
  shortLabel: string;
  accentBg: string;
  accentText: string;
}

export type DailyStepStatus = 'pendente' | 'em_andamento' | 'concluida' | 'pulada';

export interface DailyStepRecord {
  id: string;
  numero: number;
  titulo: string;
  descricao: string;
  horario: string; // HH:MM
  responsavel: string;
  status: DailyStepStatus;
  justificativaPulo?: string;
  iniciadoEm?: string;
  concluidoEm?: string;
}

export interface VehicleChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface OperationHistoryEntry {
  id: string;
  at: string;
  actor: string;
  message: string;
}

export interface RentalOperationCardState {
  rentalId: string;
  stage: OperationStageId;
  responsavel: string;
  motorista: string;
  veiculo: string;
  separador: string;
  conferente: string;
  conferenciaDuplaAtiva: boolean;
  pickedByLine: Record<string, number>;
  checkedByLine: Record<string, number>;
  missingLines: Record<string, string>;
  vehicleChecklist: VehicleChecklistItem[];
  cargoPhotos: string[];
  setupPhotos: string[];
  deliverySignature?: string;
  deliveryActualTime?: string;
  deliveryNotes?: string;
  collectionOk?: boolean;
  collectionNotes?: string;
  history: OperationHistoryEntry[];
}
