import type { DailyStepRecord, OperationColumnDef, VehicleChecklistItem } from './types';

export const OPERATION_COLUMNS: OperationColumnDef[] = [
  { id: 'a_separar', label: 'A separar', shortLabel: 'A separar', accentBg: '#F3F4F6', accentText: '#374151' },
  { id: 'separando', label: 'Separando', shortLabel: 'Separando', accentBg: '#E8EEFC', accentText: '#163BB8' },
  { id: 'conferido', label: 'Conferido', shortLabel: 'Conferido', accentBg: '#DBEAFE', accentText: '#1D4ED8' },
  { id: 'carregado', label: 'Carregado', shortLabel: 'Carregado', accentBg: '#E0E7FF', accentText: '#4338CA' },
  { id: 'em_rota', label: 'Em rota', shortLabel: 'Em rota', accentBg: '#FFEDD5', accentText: '#C2410C' },
  { id: 'entregue_montado', label: 'Entregue/montado', shortLabel: 'Entregue', accentBg: '#E7F8EE', accentText: '#15803D' },
  { id: 'a_coletar', label: 'A coletar', shortLabel: 'A coletar', accentBg: '#FEF3C7', accentText: '#B45309' },
  { id: 'coletado', label: 'Coletado', shortLabel: 'Coletado', accentBg: '#FFEDD5', accentText: '#9A3412' },
  { id: 'a_conferir', label: 'A conferir', shortLabel: 'A conferir', accentBg: '#FCE7F3', accentText: '#9D174D' },
  { id: 'higienizacao', label: 'Higienização', shortLabel: 'Higieniz.', accentBg: '#FEF9C3', accentText: '#854D0E' },
  { id: 'finalizado', label: 'Finalizado', shortLabel: 'Finalizado', accentBg: '#DCFCE7', accentText: '#166534' },
];

export const DEFAULT_TEAM_MEMBERS = [
  'Responsável Exemplo',
  'Carlos Lima',
  'Marcos Alves',
  'Ana Paula',
  'Lucas Ferreira',
];

export const DEFAULT_VEHICLES = [
  'Fiorino Branca (ABC-1D23)',
  'Van Ducato (XYZ-4E56)',
  'Caminhão Baú 3/4 (GHI-7J89)',
];

export function createDefaultVehicleChecklist(): VehicleChecklistItem[] {
  return [
    { id: 'vc-1', label: 'Cintas e catracas presas', checked: false },
    { id: 'vc-2', label: 'Mantas e plásticos de proteção', checked: false },
    { id: 'vc-3', label: 'Carrinho de carga no veículo', checked: false },
    { id: 'vc-4', label: 'Kit ferramentas / fita / cola', checked: false },
    { id: 'vc-5', label: 'Romaneio e contrato conferidos', checked: false },
    { id: 'vc-6', label: 'Combustível e calibragem OK', checked: false },
  ];
}

export const DEFAULT_DAILY_STEPS: DailyStepRecord[] = [
  {
    id: 'step-1',
    numero: 1,
    titulo: 'Abertura e conferência da agenda do dia',
    descricao: 'Revisar retiradas, entregas, devoluções e atrasos previstos para hoje.',
    horario: '07:30',
    responsavel: 'Responsável Exemplo',
    status: 'concluida',
    iniciadoEm: '07:30',
    concluidoEm: '07:45',
  },
  {
    id: 'step-2',
    numero: 2,
    titulo: 'Separação dos pedidos',
    descricao: 'Separar peças por local do depósito com conferência de quantidade.',
    horario: '08:30',
    responsavel: 'Carlos Lima',
    status: 'concluida',
    iniciadoEm: '08:25',
    concluidoEm: '09:15',
  },
  {
    id: 'step-3',
    numero: 3,
    titulo: 'Conferência',
    descricao: 'Validar pedidos em dupla (separador e conferente) e destacar faltas.',
    horario: '09:30',
    responsavel: 'Ana Paula',
    status: 'em_andamento',
    iniciadoEm: '09:35',
  },
  {
    id: 'step-4',
    numero: 4,
    titulo: 'Carregamento',
    descricao: 'Conferir checklist por veículo e registrar fotos da carga.',
    horario: '10:30',
    responsavel: 'Marcos Alves',
    status: 'pendente',
  },
  {
    id: 'step-5',
    numero: 5,
    titulo: 'Entregas e montagens',
    descricao: 'Realizar entregas no prazo, colher assinatura e fotografar montagem.',
    horario: '13:00',
    responsavel: 'Marcos Alves',
    status: 'pendente',
  },
  {
    id: 'step-6',
    numero: 6,
    titulo: 'Coletas e desmontagens',
    descricao: 'Buscar peças de eventos encerrados com conferência rápida no local.',
    horario: '15:00',
    responsavel: 'Lucas Ferreira',
    status: 'pendente',
  },
  {
    id: 'step-7',
    numero: 7,
    titulo: 'Recebimento e conferência de devoluções',
    descricao: 'Conferir retornos OK, quebras e perdas antes de liberar estoque.',
    horario: '16:00',
    responsavel: 'Carlos Lima',
    status: 'pendente',
  },
  {
    id: 'step-8',
    numero: 8,
    titulo: 'Higienização e organização do depósito',
    descricao: 'Dar andamento na fila de lavagem, polimento e consertos.',
    horario: '16:45',
    responsavel: 'Ana Paula',
    status: 'pendente',
  },
  {
    id: 'step-9',
    numero: 9,
    titulo: 'Atendimento e retorno de orçamentos',
    descricao: 'Responder mensagens pendentes e cobrar retorno de propostas.',
    horario: '17:15',
    responsavel: 'Responsável Exemplo',
    status: 'pendente',
  },
  {
    id: 'step-10',
    numero: 10,
    titulo: 'Fechamento de caixa e financeiro do dia',
    descricao: 'Conferir entradas do PDV, sinais e saldos recebidos no dia.',
    horario: '18:00',
    responsavel: 'Responsável Exemplo',
    status: 'pendente',
  },
  {
    id: 'step-11',
    numero: 11,
    titulo: 'Preparação do dia seguinte',
    descricao: 'Deixar pedidos de amanhã pré-separados e alinhar a equipe.',
    horario: '18:30',
    responsavel: 'Carlos Lima',
    status: 'pendente',
  },
];
