import { create } from 'zustand';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { addDaysLocal } from '../../shared/utils/dates';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { formatBRL } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { isCurrentUserAdmin, useRentalsStore } from '../locacao/rentalsStore';
import type { RentalItemLine } from '../locacao/types';
import type {
  AutomationRule,
  ConversationNote,
  DispatchStatus,
  FunnelCard,
  FunnelStage,
  QueueStatus,
  WhatsAppDispatchLog,
  WhatsAppInboxMessage,
  WhatsAppProviderMode,
  WhatsAppQueueItem,
  WhatsAppStatusUpdate,
  WhatsAppTemplate,
} from './types';
import {
  defaultWhatsAppProvider,
  evaluateDispatchPolicy,
  officialWhatsAppProvider,
} from './whatsappProvider';

const STORAGE_KEY = STORAGE_KEYS.whatsapp;

interface PersistedWaState {
  providerMode: WhatsAppProviderMode;
  queue: WhatsAppQueueItem[];
  funnel: FunnelCard[];
  templates: WhatsAppTemplate[];
  automations: AutomationRule[];
  notes: ConversationNote[];
  dispatchLogs: WhatsAppDispatchLog[];
  inboxMessages: WhatsAppInboxMessage[];
  quietHoursStart: string;
  quietHoursEnd: string;
  dailyLimit: number;
  businessPhone: string;
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function toLocalDatePrefix(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function countDispatchesOnDate(logs: WhatsAppDispatchLog[], now: Date = new Date()): number {
  const today = toLocalDatePrefix(now);
  return logs.filter(
    (log) =>
      log.timestamp.startsWith(today) &&
      (log.status === 'enviado_api' || log.status === 'aberto_link')
  ).length;
}

export const DEFAULT_WA_QUEUE: WhatsAppQueueItem[] = [
  {
    id: 'wa-q1',
    clienteNome: 'Buffet Bella Vita LTDA',
    clienteTelefone: '(11) 99876-5432',
    motivo: 'Devolução atrasada (2 dias)',
    categoria: 'atraso',
    mensagem:
      'Olá, Buffet Bella Vita! Notamos que a devolução do contrato *LOC-2026-0135* venceu em *17/12/2026*. Podemos agendar a entrega das peças hoje?',
    status: 'pendente',
  },
  {
    id: 'wa-q2',
    clienteNome: 'Grupo Horizon Corporativo',
    clienteTelefone: '(11) 96655-4433',
    motivo: 'Entrega amanhã (08:00 às 11:00)',
    categoria: 'entrega',
    mensagem:
      'Olá, Grupo Horizon! Passando para confirmar nossa entrega de *LOC-2026-0148* amanhã entre *08:00 e 11:00* no Auditório Horizon.',
    status: 'pendente',
  },
  {
    id: 'wa-q3',
    clienteNome: 'Fernanda Martins',
    clienteTelefone: '(11) 98765-3210',
    motivo: 'Follow-up de orçamento (2 dias sem resposta)',
    categoria: 'orcamento',
    mensagem:
      'Olá, Fernanda! Ficou alguma dúvida sobre o orçamento *ORC-2026-0041*? Podemos ajustar os itens se precisar!',
    status: 'pendente',
  },
  {
    id: 'wa-q4',
    clienteNome: 'Lucas & Camila Ferreira',
    clienteTelefone: '(11) 99123-4455',
    motivo: 'Lembrete de devolução (21/12)',
    categoria: 'devolucao',
    mensagem:
      'Olá, Lucas & Camila! Esperamos que o evento tenha sido lindo! Só lembrando que a devolução de *LOC-2026-0142* está prevista para *21/12 às 14:00*.',
    status: 'pendente',
  },
];

export const DEFAULT_FUNNEL: FunnelCard[] = [
  {
    id: 'fn-1',
    contatoNome: 'Carolina Dias',
    contatoTelefone: '(11) 98111-2233',
    eventoTipo: 'Chá Revelação',
    dataPretendida: '2027-01-24',
    convidados: 50,
    valorEstimadoCents: 120000,
    origem: 'Instagram',
    responsavel: 'Ana',
    stage: 'novo',
  },
  {
    id: 'fn-2',
    contatoNome: 'Ricardo Alves',
    contatoTelefone: '(11) 97222-3344',
    eventoTipo: 'Formatura',
    dataPretendida: '2027-02-06',
    convidados: 120,
    valorEstimadoCents: 380000,
    origem: 'Indicação',
    responsavel: 'Responsável Exemplo',
    stage: 'atendimento',
  },
  {
    id: 'fn-3',
    contatoNome: 'Fernanda Martins',
    contatoTelefone: '(11) 98765-3210',
    eventoTipo: 'Aniversário 15 anos',
    dataPretendida: '2026-12-27',
    convidados: 100,
    valorEstimadoCents: 110000,
    origem: 'WhatsApp',
    responsavel: 'Erasmo',
    stage: 'orcamento',
  },
  {
    id: 'fn-4',
    contatoNome: 'TechCorp Eventos',
    contatoTelefone: '(11) 96333-4455',
    eventoTipo: 'Confraternização',
    dataPretendida: '2027-01-16',
    convidados: 80,
    valorEstimadoCents: 245000,
    origem: 'Google',
    responsavel: 'Ana',
    stage: 'negociacao',
  },
];

export const DEFAULT_WA_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: 'wt-1',
    categoria: 'Orçamento',
    titulo: 'Envio de orçamento',
    templateName: 'locadecora_orcamento_v1',
    conteudo: 'Olá, {{cliente}}! Segue sua proposta para {{data_evento}}. Valor único: *{{valor}}*. Para aprovar, responda esta mensagem!',
  },
  {
    id: 'wt-2',
    categoria: 'Sinal',
    titulo: 'Pedido de sinal Pix',
    templateName: 'locadecora_sinal_pix_v1',
    conteudo: 'Olá, {{cliente}}! Para garantir suas peças para {{data_evento}}, segue o Pix copia e cola do sinal: {{pix_copia_e_cola}}',
  },
  {
    id: 'wt-3',
    categoria: 'Cobrança (3 tons)',
    titulo: 'Atraso — Lembrete amigável',
    templateName: 'locadecora_devolucao_lembrete_v1',
    conteudo: 'Olá, {{cliente}}! Passando para lembrar da devolução prevista em {{data_devolucao}}. Tudo certo para combinarmos o retorno?',
  },
  {
    id: 'wt-4',
    categoria: 'Pós-evento',
    titulo: 'Agradecimento + pesquisa',
    templateName: 'locadecora_pos_evento_nps_v1',
    conteudo: 'Obrigado por escolher a {{empresa}}, {{cliente}}! Como foi seu evento em {{data_evento}}? De 0 a 10, quanto nos indicaria?',
  },
];

/**
 * Preenche SOMENTE a variável {{empresa}} com o nome cadastrado da empresa
 * (ou "Sua empresa"), preservando {{cliente}}, {{data_evento}} e demais campos
 * que o usuário preenche manualmente.
 */
export function interpolateCompanyTemplate(content: string, companyName?: string | null): string {
  const resolved = resolveCompanyDisplayName(companyName);
  return content.replace(/\{\{\s*empresa\s*\}\}/gi, resolved);
}

export const DEFAULT_AUTOMATIONS: AutomationRule[] = [
  { id: 'au-1', gatilho: 'Orçamento sem resposta há 2 dias', ativo: true, detalhe: 'Cria lembrete na fila Hoje' },
  { id: 'au-2', gatilho: 'Véspera da entrega / retirada', ativo: true, detalhe: 'Aviso com janela de horário' },
  { id: 'au-3', gatilho: 'Devolução atrasada (D+1, D+3, D+7)', ativo: true, detalhe: 'Cobrança em 3 tons' },
  { id: 'au-4', gatilho: 'Aniversariantes do mês', ativo: true, detalhe: 'Mensagem de parabéns e carinho' },
  { id: 'au-5', gatilho: 'Cliente sem locar há 90 dias', ativo: false, detalhe: 'Campanha de reativação' },
];

export const DEFAULT_NOTES: ConversationNote[] = [
  {
    id: 'nt-1',
    clienteNome: 'Fernanda Martins',
    dataHora: '18/12 16:40',
    resumo: 'Pediu orçamento com toalhas brancas e douradas.',
    proximoPasso: 'Confirmar cor das toalhas até sexta.',
  },
];

function loadState(): PersistedWaState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedWaState> =>
      isPlainObject(val) && Array.isArray(val.queue) && Array.isArray(val.funnel)
  );
  if (res.status === 'corrupted') {
    return {
      providerMode: 'wa_me_link',
      queue: [],
      funnel: [],
      templates: [],
      automations: [],
      notes: [],
      dispatchLogs: [],
      inboxMessages: [],
      quietHoursStart: '21:00',
      quietHoursEnd: '08:00',
      dailyLimit: 80,
      businessPhone: '',
    };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      providerMode: parsed.providerMode === 'official_api' ? 'official_api' : 'wa_me_link',
      queue: parsed.queue ?? [],
      funnel: parsed.funnel ?? [],
      templates: parsed.templates ?? DEFAULT_WA_TEMPLATES,
      automations: parsed.automations ?? DEFAULT_AUTOMATIONS,
      notes: parsed.notes ?? DEFAULT_NOTES,
      dispatchLogs: Array.isArray(parsed.dispatchLogs) ? parsed.dispatchLogs : [],
      inboxMessages: Array.isArray(parsed.inboxMessages) ? parsed.inboxMessages : [],
      quietHoursStart: parsed.quietHoursStart ?? '21:00',
      quietHoursEnd: parsed.quietHoursEnd ?? '08:00',
      dailyLimit: typeof parsed.dailyLimit === 'number' && parsed.dailyLimit > 0 ? parsed.dailyLimit : 80,
      businessPhone: parsed.businessPhone ?? '(11) 99999-0000',
    };
  }
  return {
    providerMode: 'wa_me_link',
    queue: DEFAULT_WA_QUEUE,
    funnel: DEFAULT_FUNNEL,
    templates: DEFAULT_WA_TEMPLATES,
    automations: DEFAULT_AUTOMATIONS,
    notes: DEFAULT_NOTES,
    dispatchLogs: [],
    inboxMessages: [],
    quietHoursStart: '21:00',
    quietHoursEnd: '08:00',
    dailyLimit: 80,
    businessPhone: '(11) 99999-0000',
  };
}

function saveState(state: PersistedWaState): void {
  safeWriteJson(STORAGE_KEY, {
    providerMode: state.providerMode,
    queue: state.queue,
    funnel: state.funnel,
    templates: state.templates,
    automations: state.automations,
    notes: state.notes,
    dispatchLogs: state.dispatchLogs,
    inboxMessages: state.inboxMessages,
    quietHoursStart: state.quietHoursStart,
    quietHoursEnd: state.quietHoursEnd,
    dailyLimit: state.dailyLimit,
    businessPhone: state.businessPhone,
  });
}

export interface ConvertFunnelCardItemInput {
  productId: string;
  tipo?: 'produto' | 'kit' | 'servico';
  quantidade: number;
}

export interface ConvertFunnelCardOptions {
  clienteId?: string;
  itens?: ConvertFunnelCardItemInput[];
  dataRetirada?: string;
  dataEvento?: string;
  dataDevolucaoPrevista?: string;
  localEvento?: string;
  allowStockConflict?: boolean;
  conflictReason?: string;
}

export interface ConvertFunnelCardResult {
  ok: boolean;
  rentalNumero?: string;
  error?: string;
  canAdminOverride?: boolean;
}

export interface DispatchItemResult {
  ok: boolean;
  status: DispatchStatus;
  message: string;
  fallbackUrl?: string;
  externalMessageId?: string;
}

export interface WhatsAppStoreState extends PersistedWaState {
  setProviderMode: (mode: WhatsAppProviderMode) => void;
  updateSettings: (patch: {
    quietHoursStart?: string;
    quietHoursEnd?: string;
    dailyLimit?: number;
    businessPhone?: string;
  }) => void;
  setQueueStatus: (id: string, status: QueueStatus) => void;
  toggleDoNotDisturb: (id: string) => void;
  addQueueItem: (item: Omit<WhatsAppQueueItem, 'id' | 'status'>) => WhatsAppQueueItem;
  dispatchQueueItem: (
    id: string,
    options?: { bypassSchedule?: boolean; now?: Date; templateName?: string; templateParams?: string[] }
  ) => Promise<DispatchItemResult>;
  clearDispatchLogs: () => void;
  moveFunnelCard: (id: string, stage: FunnelStage, motivoPerda?: string) => void;
  convertFunnelCardToRental: (
    id: string,
    actorName: string,
    options?: ConvertFunnelCardOptions
  ) => ConvertFunnelCardResult;
  toggleAutomation: (id: string) => void;
  addConversationNote: (clienteNome: string, resumo: string, proximoPasso: string) => void;
  ingestInboxMessages: (
    messages: Array<Omit<WhatsAppInboxMessage, 'read'>>,
    statusUpdates?: WhatsAppStatusUpdate[]
  ) => number;
  markInboxRead: (id: string) => void;
  replyToInboxMessage: (id: string, replyText: string) => Promise<DispatchItemResult>;
  convertInboxToFunnelLead: (id: string, responsibleName: string) => FunnelCard | null;
  syncOfficialInbox: () => Promise<{ ok: boolean; newCount: number; webhookConfigured: boolean }>;
  exportQuickRepliesText: () => string;
  buildTeamDailyScript: () => string;
  resetDemoWhatsApp: () => void;
}

const initial = loadState();

export const useWhatsAppStore = create<WhatsAppStoreState>((set, get) => ({
  ...initial,

  setProviderMode: (providerMode) => {
    set((state) => {
      const next = { ...state, providerMode };
      saveState(next);
      return next;
    });
  },

  updateSettings: (patch) => {
    set((state) => {
      const next = {
        ...state,
        quietHoursStart: patch.quietHoursStart ?? state.quietHoursStart,
        quietHoursEnd: patch.quietHoursEnd ?? state.quietHoursEnd,
        dailyLimit:
          typeof patch.dailyLimit === 'number' && Number.isFinite(patch.dailyLimit) && patch.dailyLimit >= 1
            ? Math.round(patch.dailyLimit)
            : state.dailyLimit,
        businessPhone: patch.businessPhone ?? state.businessPhone,
      };
      saveState(next);
      return next;
    });
  },

  setQueueStatus: (id, status) => {
    set((state) => {
      const next = {
        ...state,
        queue: state.queue.map((q) => (q.id === id ? { ...q, status } : q)),
      };
      saveState(next);
      return next;
    });
  },

  toggleDoNotDisturb: (id) => {
    set((state) => {
      const next = {
        ...state,
        queue: state.queue.map((q) =>
          q.id === id ? { ...q, doNotDisturb: !q.doNotDisturb } : q
        ),
      };
      saveState(next);
      return next;
    });
  },

  addQueueItem: (item) => {
    const created: WhatsAppQueueItem = {
      ...item,
      id: `wa-q-${generateId().slice(0, 6)}`,
      status: 'pendente',
    };
    set((state) => {
      const next = {
        ...state,
        queue: [created, ...state.queue],
      };
      saveState(next);
      return next;
    });
    return created;
  },

  dispatchQueueItem: async (id, options) => {
    const state = get();
    const item = state.queue.find((q) => q.id === id);
    if (!item) {
      return {
        ok: false,
        status: 'falha',
        message: 'Item não encontrado na fila de atendimento.',
      };
    }

    const now = options?.now ?? new Date();
    const timestamp = `${toLocalDatePrefix(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const sentTodayCount = countDispatchesOnDate(state.dispatchLogs, now);

    const policy = evaluateDispatchPolicy({
      phone: item.clienteTelefone,
      doNotDisturb: item.doNotDisturb,
      quietHoursStart: state.quietHoursStart,
      quietHoursEnd: state.quietHoursEnd,
      sentTodayCount,
      dailyLimit: state.dailyLimit,
      bypassSchedule: options?.bypassSchedule,
      now,
    });

    const appendLog = (log: Omit<WhatsAppDispatchLog, 'id'>) => {
      const entry: WhatsAppDispatchLog = {
        ...log,
        id: `wa-log-${generateId().slice(0, 8)}`,
      };
      set((curr) => {
        const next = {
          ...curr,
          dispatchLogs: [entry, ...curr.dispatchLogs].slice(0, 200),
        };
        saveState(next);
        return next;
      });
    };

    if (!policy.allowed) {
      const reason = policy.reason || 'Disparo bloqueado pelas regras de segurança.';
      appendLog({
        timestamp,
        clienteNome: item.clienteNome,
        telefone: item.clienteTelefone,
        categoria: item.categoria,
        resumoMensagem: item.mensagem.slice(0, 90),
        providerKind: state.providerMode,
        status: 'bloqueado_regra',
        detail: reason,
      });
      return {
        ok: false,
        status: 'bloqueado_regra',
        message: reason,
      };
    }

    if (state.providerMode === 'official_api') {
      const res = await officialWhatsAppProvider.sendMessage({
        phone: item.clienteTelefone,
        message: item.mensagem,
        templateName: options?.templateName,
        templateParams: options?.templateParams,
      });

      if (res.ok) {
        set((curr) => {
          const next = {
            ...curr,
            queue: curr.queue.map((q) => (q.id === id ? { ...q, status: 'enviada' as const } : q)),
          };
          saveState(next);
          return next;
        });
        appendLog({
          timestamp,
          clienteNome: item.clienteNome,
          telefone: item.clienteTelefone,
          categoria: item.categoria,
          resumoMensagem: item.mensagem.slice(0, 90),
          providerKind: 'official_api',
          status: 'enviado_api',
          externalMessageId: res.messageId,
          detail: res.messageId
            ? `Enviado via API Oficial (ID ${res.messageId})`
            : 'Enviado via API Oficial Meta Cloud',
        });
        return {
          ok: true,
          status: 'enviado_api',
          externalMessageId: res.messageId,
          message: `Mensagem enviada pela API Oficial para ${item.clienteNome}!`,
        };
      }

      appendLog({
        timestamp,
        clienteNome: item.clienteNome,
        telefone: item.clienteTelefone,
        categoria: item.categoria,
        resumoMensagem: item.mensagem.slice(0, 90),
        providerKind: 'official_api',
        status: 'falha',
        detail: res.error || 'Falha no envio oficial.',
      });
      return {
        ok: false,
        status: 'falha',
        fallbackUrl: res.fallbackUrl,
        message: res.error || 'Não foi possível enviar via API Oficial.',
      };
    }

    const url = defaultWhatsAppProvider.buildSendUrl(item.clienteTelefone, item.mensagem);
    set((curr) => {
      const next = {
        ...curr,
        queue: curr.queue.map((q) => (q.id === id ? { ...q, status: 'enviada' as const } : q)),
      };
      saveState(next);
      return next;
    });
    appendLog({
      timestamp,
      clienteNome: item.clienteNome,
      telefone: item.clienteTelefone,
      categoria: item.categoria,
      resumoMensagem: item.mensagem.slice(0, 90),
      providerKind: 'wa_me_link',
      status: 'aberto_link',
      detail: 'Link oficial wa.me preparado e liberado pelas regras de horário/LGPD.',
    });
    return {
      ok: true,
      status: 'aberto_link',
      fallbackUrl: url,
      message: `Link wa.me liberado para ${item.clienteNome}.`,
    };
  },

  clearDispatchLogs: () => {
    set((state) => {
      const next = { ...state, dispatchLogs: [] };
      saveState(next);
      return next;
    });
  },

  moveFunnelCard: (id, stage, motivoPerda) => {
    set((state) => {
      const next = {
        ...state,
        funnel: state.funnel.map((c) =>
          c.id === id ? { ...c, stage, motivoPerda: motivoPerda ?? c.motivoPerda } : c
        ),
      };
      saveState(next);
      return next;
    });
  },

  convertFunnelCardToRental: (id, actorName, options) => {
    const card = get().funnel.find((c) => c.id === id);
    if (!card) {
      return { ok: false, error: 'Lead do funil não encontrado.' };
    }
    if (card.stage === 'fechado' || Boolean(card.rentalId)) {
      return { ok: false, error: 'Este lead do funil já foi convertido em locação.' };
    }
    if (card.stage === 'perdido') {
      return { ok: false, error: 'Não é possível converter um lead marcado como perdido.' };
    }

    const clienteId = options?.clienteId ?? card.clienteId;
    if (!clienteId) {
      return {
        ok: false,
        error: 'Selecione ou cadastre um cliente no cadastro antes de converter este lead em locação.',
      };
    }
    const customer = useCustomersStore
      .getState()
      .customers.find((c) => c.id === clienteId && !c.anonimizado);
    if (!customer) {
      return {
        ok: false,
        error: 'Cliente não encontrado no cadastro oficial (ou anonimizado). Selecione um cliente válido.',
      };
    }

    const rawItems = options?.itens ?? [];
    if (rawItems.length === 0) {
      return {
        ok: false,
        error: 'Adicione pelo menos 1 item do catálogo ou kit antes de converter este lead em locação.',
      };
    }

    const catalog = useCatalogStore.getState().items;
    const kits = useKitsGalleryStore.getState().kits;
    const resolvedItens: RentalItemLine[] = [];

    for (const entry of rawItems) {
      if (!Number.isFinite(entry.quantidade) || entry.quantidade <= 0) {
        return { ok: false, error: 'Todos os itens da locação devem ter quantidade maior que zero.' };
      }
      if (entry.tipo === 'kit') {
        const kit = kits.find((k) => k.id === entry.productId && k.ativo);
        if (!kit) {
          return { ok: false, error: 'Kit selecionado não foi encontrado no catálogo ativo.' };
        }
        resolvedItens.push({
          id: `li-${generateId().slice(0, 6)}`,
          productId: kit.id,
          codigo: kit.codigo,
          nome: `${kit.nome} (Kit)`,
          tipo: 'kit',
          quantidade: Math.floor(entry.quantidade),
          valorUnitarioCents: kit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        });
        continue;
      }

      const prod = catalog.find((p) => p.id === entry.productId && !p.excluidoEm);
      if (!prod) {
        return { ok: false, error: 'Produto selecionado não foi encontrado no catálogo ativo.' };
      }
      resolvedItens.push({
        id: `li-${generateId().slice(0, 6)}`,
        productId: prod.id,
        codigo: prod.codigo,
        nome: prod.nome,
        tipo: prod.tipo === 'servico' ? 'servico' : 'produto',
        quantidade: Math.floor(entry.quantidade),
        valorUnitarioCents: prod.valorLocacaoCents,
        valorReposicaoCents: prod.valorReposicaoCents,
        checkedOutQty: 0,
        returnedOkQty: 0,
        returnedBrokenQty: 0,
        returnedLostQty: 0,
      });
    }

    if (resolvedItens.length === 0) {
      return { ok: false, error: 'Adicione pelo menos 1 item válido antes de converter.' };
    }

    const rentalRules = useAccessStore.getState().rentalRules;
    const dataEvento = options?.dataEvento || card.dataPretendida;
    const dataRetirada = options?.dataRetirada || dataEvento;
    const dataDevolucaoPrevista =
      options?.dataDevolucaoPrevista ||
      addDaysLocal(dataEvento, Math.max(0, rentalRules.devolucaoDiasPadrao));

    const subtotalCents = resolvedItens.reduce(
      (sum, item) => sum + item.valorUnitarioCents * item.quantidade,
      0
    );
    const sinalPercent = rentalRules.sinalPercentPadrao;
    const sinalSugeridoCents = Math.round((subtotalCents * sinalPercent) / 100);
    const localEvento =
      options?.localEvento?.trim() || customer.locaisFrequentes[0] || 'A definir com cliente';
    const enderecoEntrega = customer.enderecos[0]
      ? `${customer.enderecos[0].logradouro}, ${customer.enderecos[0].numero}`
      : 'A definir';

    let created;
    try {
      created = useRentalsStore.getState().createRental(
        {
          clienteId: customer.id,
          clienteNome: customer.nome,
          clienteTelefone: customer.telefone,
          clienteDeRisco: customer.clienteDeRisco,
          autorizadosResumo: customer.autorizados.map((a) => a.nome).join(', ') || 'Somente titular',
          eventoTipo: card.eventoTipo,
          convidados: card.convidados,
          dataRetirada,
          horaRetirada: '09:00',
          dataEvento,
          horaEvento: '18:00',
          dataDevolucaoPrevista,
          horaDevolucao: '14:00',
          janelaEntrega: '09:00 às 12:00',
          localEvento,
          enderecoEntrega,
          equipeResponsavel: card.responsavel,
          itens: resolvedItens,
          subtotalCents,
          descontoCents: 0,
          freteCents: 0,
          montagemCents: 0,
          taxaUrgenciaCents: 0,
          caucaoCents: 0,
          cobrancaDanosCents: 0,
          totalCents: subtotalCents,
          sinalPercent,
          sinalSugeridoCents,
          valorPagoCents: 0,
          saldoCents: subtotalCents,
          vencimentoSaldo: dataRetirada,
          status: 'aguardando_sinal',
          statusPagamento: 'pendente',
          contratoAssinado: false,
          pagamentos: [],
        },
        actorName,
        {
          allowStockConflict: options?.allowStockConflict,
          conflictReason: options?.conflictReason,
        }
      );
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Não foi possível criar a locação.',
        canAdminOverride: isCurrentUserAdmin(),
      };
    }

    set((state) => {
      const next = {
        ...state,
        funnel: state.funnel.map((c) =>
          c.id === id
            ? {
                ...c,
                clienteId: customer.id,
                valorEstimadoCents: created.totalCents,
                stage: 'fechado' as const,
                rentalId: created.id,
              }
            : c
        ),
      };
      saveState(next);
      return next;
    });
    return { ok: true, rentalNumero: created.numero };
  },

  toggleAutomation: (id) => {
    set((state) => {
      const next = {
        ...state,
        automations: state.automations.map((a) => (a.id === id ? { ...a, ativo: !a.ativo } : a)),
      };
      saveState(next);
      return next;
    });
  },

  addConversationNote: (clienteNome, resumo, proximoPasso) => {
    set((state) => {
      const next = {
        ...state,
        notes: [
          {
            id: `nt-${generateId().slice(0, 6)}`,
            clienteNome: clienteNome.trim() || 'Cliente',
            dataHora: 'Hoje',
            resumo: resumo.trim(),
            proximoPasso: proximoPasso.trim(),
          },
          ...state.notes,
        ],
      };
      saveState(next);
      return next;
    });
  },

  ingestInboxMessages: (incoming, statusUpdates) => {
    let added = 0;
    set((state) => {
      const existingExt = new Set(state.inboxMessages.map((m) => m.externalMessageId));
      const newRows: WhatsAppInboxMessage[] = [];
      for (const msg of incoming) {
        if (!msg.externalMessageId || existingExt.has(msg.externalMessageId)) continue;
        existingExt.add(msg.externalMessageId);
        newRows.push({
          ...msg,
          read: false,
        });
        added += 1;
      }

      let updatedLogs = state.dispatchLogs;
      if (statusUpdates && statusUpdates.length > 0) {
        const statusByExt = new Map(statusUpdates.map((s) => [s.externalMessageId, s]));
        updatedLogs = state.dispatchLogs.map((log) => {
          const upd = log.externalMessageId ? statusByExt.get(log.externalMessageId) : undefined;
          if (!upd) return log;
          const label =
            upd.status === 'read'
              ? 'Lida pelo cliente'
              : upd.status === 'delivered'
                ? 'Entregue ao WhatsApp'
                : upd.status === 'failed'
                  ? 'Falha na entrega Meta'
                  : 'Enviada pela Meta';
          return {
            ...log,
            detail: `${label} (${upd.timestampIso.slice(11, 16)})`,
          };
        });
      }

      const next = {
        ...state,
        inboxMessages: [...newRows, ...state.inboxMessages].slice(0, 500),
        dispatchLogs: updatedLogs,
      };
      saveState(next);
      return next;
    });
    return added;
  },

  markInboxRead: (id) => {
    set((state) => {
      const next = {
        ...state,
        inboxMessages: state.inboxMessages.map((m) => (m.id === id ? { ...m, read: true } : m)),
      };
      saveState(next);
      return next;
    });
  },

  replyToInboxMessage: async (id, replyText) => {
    const state = get();
    const msg = state.inboxMessages.find((m) => m.id === id);
    const cleanReply = replyText.trim();
    if (!msg || !cleanReply) {
      return { ok: false, status: 'falha', message: 'Digite uma resposta antes de enviar.' };
    }

    const policy = evaluateDispatchPolicy({
      phone: msg.fromPhone,
      quietHoursStart: state.quietHoursStart,
      quietHoursEnd: state.quietHoursEnd,
      sentTodayCount: countDispatchesOnDate(state.dispatchLogs),
      dailyLimit: state.dailyLimit,
      bypassSchedule: state.providerMode === 'wa_me_link',
    });

    if (!policy.allowed) {
      return {
        ok: false,
        status: 'bloqueado_regra',
        message: policy.reason || 'Resposta bloqueada por regra de segurança.',
      };
    }

    const nowStamp = new Date().toLocaleString('pt-BR');
    let res: DispatchItemResult;
    if (state.providerMode === 'official_api') {
      const apiRes = await officialWhatsAppProvider.sendMessage({
        phone: msg.fromPhone,
        message: cleanReply,
      });
      res = apiRes.ok
        ? {
            ok: true,
            status: 'enviado_api',
            message: `Resposta enviada pela API Oficial para ${msg.contactName}.`,
            externalMessageId: apiRes.messageId,
          }
        : {
            ok: true,
            status: 'aberto_link',
            message: `API indisponível (${apiRes.error || 'sem .env'}). Link wa.me preparado.`,
            fallbackUrl: apiRes.fallbackUrl,
          };
    } else {
      res = {
        ok: true,
        status: 'aberto_link',
        message: `Link wa.me preparado para responder ${msg.contactName}.`,
        fallbackUrl: defaultWhatsAppProvider.buildSendUrl(msg.fromPhone, cleanReply),
      };
    }

    const log: WhatsAppDispatchLog = {
      id: `walog-${generateId().slice(0, 6)}`,
      timestamp: toLocalDatePrefix(new Date()) + ' ' + nowStamp.slice(-8),
      clienteNome: msg.contactName,
      telefone: msg.fromPhone,
      categoria: 'manual',
      resumoMensagem: cleanReply.slice(0, 80),
      providerKind: state.providerMode,
      status: res.status,
      externalMessageId: res.externalMessageId,
      detail: res.message,
    };

    set((cur) => {
      const next = {
        ...cur,
        inboxMessages: cur.inboxMessages.map((item) =>
          item.id === id
            ? { ...item, read: true, replied: true, replyText: cleanReply }
            : item
        ),
        dispatchLogs: [log, ...cur.dispatchLogs].slice(0, 200),
      };
      saveState(next);
      return next;
    });

    return res;
  },

  convertInboxToFunnelLead: (id, responsibleName) => {
    const state = get();
    const msg = state.inboxMessages.find((m) => m.id === id);
    if (!msg) return null;
    if (msg.linkedLeadId) {
      return state.funnel.find((f) => f.id === msg.linkedLeadId) ?? null;
    }

    const lead: FunnelCard = {
      id: `fn-${generateId().slice(0, 6)}`,
      contatoNome: msg.contactName || msg.fromPhone,
      contatoTelefone: msg.fromPhone,
      eventoTipo: 'Novo atendimento WhatsApp',
      dataPretendida: addDaysLocal(toLocalDatePrefix(new Date()), 30),
      convidados: 50,
      valorEstimadoCents: 0,
      origem: 'WhatsApp',
      responsavel: responsibleName || 'Equipe',
      stage: 'novo',
    };

    set((cur) => {
      const next = {
        ...cur,
        funnel: [lead, ...cur.funnel],
        inboxMessages: cur.inboxMessages.map((item) =>
          item.id === id ? { ...item, read: true, linkedLeadId: lead.id } : item
        ),
      };
      saveState(next);
      return next;
    });
    return lead;
  },

  syncOfficialInbox: async () => {
    const res = await officialWhatsAppProvider.fetchInbox();
    if (!res.ok) {
      return { ok: false, newCount: 0, webhookConfigured: res.webhookConfigured };
    }
    const newCount = get().ingestInboxMessages(res.messages, res.statusUpdates);
    return { ok: true, newCount, webhookConfigured: res.webhookConfigured };
  },

  exportQuickRepliesText: () => {
    const companyName = useAccessStore.getState().company.nomeFantasia;
    return get()
      .templates.map(
        (t) =>
          `[/${t.categoria.toLowerCase().replace(/\s+/g, '-')}] ${t.titulo}:\n${interpolateCompanyTemplate(t.conteudo, companyName)}`
      )
      .join('\n\n');
  },

  buildTeamDailyScript: () => {
    const rentals = useRentalsStore.getState().rentals;
    const companyName = resolveCompanyDisplayName(useAccessStore.getState().company.nomeFantasia);
    const lines = [`*ROTEIRO DO DIA — ${companyName}*`];
    for (const r of rentals.slice(0, 5)) {
      lines.push(
        `• *${r.numero}* (${r.status.replace('_', ' ')}): ${r.clienteNome} — ${r.localEvento} (${formatBRL(r.totalCents)})`
      );
    }
    return lines.join('\n');
  },

  resetDemoWhatsApp: () => {
    const fresh: PersistedWaState = {
      providerMode: 'wa_me_link',
      queue: DEFAULT_WA_QUEUE,
      funnel: DEFAULT_FUNNEL,
      templates: DEFAULT_WA_TEMPLATES,
      automations: DEFAULT_AUTOMATIONS,
      notes: DEFAULT_NOTES,
      dispatchLogs: [],
      inboxMessages: [],
      quietHoursStart: '21:00',
      quietHoursEnd: '08:00',
      dailyLimit: 80,
      businessPhone: '(11) 99999-0000',
    };
    saveState(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useWhatsAppStore.setState(loadState());
});
