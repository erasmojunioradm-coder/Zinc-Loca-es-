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
  clienteId?: string;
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

export type WhatsAppProviderMode = 'wa_me_link' | 'official_api';

export type DispatchStatus = 'enviado_api' | 'aberto_link' | 'bloqueado_regra' | 'falha';

export interface WhatsAppDispatchLog {
  id: string;
  timestamp: string;
  clienteNome: string;
  telefone: string;
  categoria: WhatsAppQueueItem['categoria'] | 'manual' | 'campanha';
  resumoMensagem: string;
  providerKind: WhatsAppProviderMode;
  status: DispatchStatus;
  externalMessageId?: string;
  detail: string;
}

export interface WhatsAppDispatchPolicyResult {
  allowed: boolean;
  reason?: string;
  code?: 'lgpd_opt_out' | 'quiet_hours' | 'daily_limit' | 'invalid_phone';
}

export interface OfficialServerStatus {
  configured: boolean;
  webhookConfigured?: boolean;
  apiVersion: string;
  phoneNumberIdMasked: string | null;
}

export interface OfficialSendResponse {
  ok: boolean;
  mode: WhatsAppProviderMode;
  messageId?: string;
  fallbackUrl?: string;
  error?: string;
}

export interface WhatsAppInboxMessage {
  id: string;
  externalMessageId: string;
  fromPhone: string;
  contactName: string;
  text: string;
  type: 'text' | 'image' | 'document' | 'audio' | 'interactive' | 'other';
  timestampIso: string;
  read: boolean;
  replied?: boolean;
  replyText?: string;
  linkedLeadId?: string;
}

export interface WhatsAppStatusUpdate {
  externalMessageId: string;
  recipientId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestampIso: string;
}

export interface WhatsAppTemplate {
  id: string;
  categoria: string;
  titulo: string;
  conteudo: string;
  templateName?: string;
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

