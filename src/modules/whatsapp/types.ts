export type QueueStatus = 'pendente' | 'enviada' | 'respondeu' | 'adiada' | 'sem_resposta';

export interface WhatsAppQueueItem {
  id: string;
  clienteNome: string;
  clienteTelefone: string;
  motivo: string;
  categoria:
    | 'sinal'
    | 'entrega'
    | 'devolucao'
    | 'atraso'
    | 'orcamento'
    | 'aniversario'
    | 'espera'
    | 'pos_evento';
  mensagem: string;
  status: QueueStatus;
  doNotDisturb?: boolean;
}

export type FunnelStage =
  | 'novo'
  | 'atendimento'
  | 'orcamento'
  | 'negociacao'
  | 'fechado'
  | 'perdido';

export interface FunnelCard {
  id: string;
  contatoNome: string;
  contatoTelefone: string;
  eventoTipo: string;
  dataPretendida: string;
  convidados: number;
  valorEstimadoCents: number;
  origem: 'Instagram' | 'Indicação' | 'Google' | 'WhatsApp' | 'Evento';
  responsavel: string;
  stage: FunnelStage;
  motivoPerda?: string;
  rentalId?: string;
}

export interface WhatsAppTemplate {
  id: string;
  categoria: string;
  titulo: string;
  conteudo: string;
}

export interface AutomationRule {
  id: string;
  gatilho: string;
  ativo: boolean;
  detalhe: string;
}

export interface ConversationNote {
  id: string;
  clienteNome: string;
  dataHora: string;
  resumo: string;
  proximoPasso: string;
}
