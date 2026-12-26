import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Inbox,
  Info,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { addDaysLocal } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useCustomersStore } from '../clientes/customersStore';
import { QuickCustomerModal } from '../clientes/QuickCustomerModal';
import { useStockStore } from '../estoque/stockStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { checkItemAvailabilityForRental, expandRentalDemandByProduct } from '../locacao/rentalAvailabilityEngine';
import { isCurrentUserAdmin, useRentalsStore, validateRentalDates } from '../locacao/rentalsStore';
import type { FunnelCard, FunnelStage, OfficialServerStatus, WhatsAppProviderMode } from './types';
import {
  getWhatsAppProvider,
  officialWhatsAppProvider,
} from './whatsappProvider';
import {
  countDispatchesOnDate,
  interpolateCompanyTemplate,
  type ConvertFunnelCardItemInput,
  useWhatsAppStore,
} from './whatsappStore';

const WA_TABS = [
  'Hoje',
  'Caixa de entrada',
  'Funil',
  'Conversas',
  'Modelos',
  'Automações',
  'Disparos',
  'Configuração',
  'O que posso/não posso',
];

const FUNNEL_COLS: Array<{ id: FunnelStage; label: string }> = [
  { id: 'novo', label: 'Novo contato' },
  { id: 'atendimento', label: 'Em atendimento' },
  { id: 'orcamento', label: 'Orçamento enviado' },
  { id: 'negociacao', label: 'Negociação' },
  { id: 'fechado', label: 'Fechado (ganho)' },
  { id: 'perdido', label: 'Perdido' },
];

export const WhatsAppView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const {
    providerMode,
    queue,
    funnel,
    templates,
    automations,
    notes,
    dispatchLogs,
    inboxMessages,
    quietHoursStart,
    quietHoursEnd,
    dailyLimit,
    businessPhone,
    setProviderMode,
    updateSettings,
    setQueueStatus,
    toggleDoNotDisturb,
    dispatchQueueItem,
    clearDispatchLogs,
    moveFunnelCard,
    convertFunnelCardToRental,
    toggleAutomation,
    addConversationNote,
    markInboxRead,
    replyToInboxMessage,
    convertInboxToFunnelLead,
    syncOfficialInbox,
    exportQuickRepliesText,
    buildTeamDailyScript,
  } = useWhatsAppStore();

  const companyName = useAccessStore((s) => s.company.nomeFantasia);
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const users = useAccessStore((s) => s.users);
  const customers = useCustomersStore((s) => s.customers);
  const catalogItems = useCatalogStore((s) => s.items);
  const kits = useKitsGalleryStore((s) => s.kits);
  const rentals = useRentalsStore((s) => s.rentals);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const thirdPartyItems = useStockStore((s) => s.thirdPartyItems);
  const optionHolds = useAdvancedRentalsStore((s) => s.optionHolds);

  const activeCustomers = useMemo(() => customers.filter((c) => !c.anonimizado), [customers]);
  const activeProducts = useMemo(() => catalogItems.filter((i) => !i.excluidoEm), [catalogItems]);
  const isAdmin = useMemo(() => {
    void currentUserId;
    void users;
    return isCurrentUserAdmin();
  }, [currentUserId, users]);

  const [tab, setTab] = useState('Hoje');
  const [noteClient, setNoteClient] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteNext, setNoteNext] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [syncingInbox, setSyncingInbox] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [serverStatus, setServerStatus] = useState<OfficialServerStatus>({
    configured: false,
    webhookConfigured: false,
    apiVersion: 'v21.0',
    phoneNumberIdMasked: null,
  });

  // Modal de fechamento de lead -> Locação (exige cliente e itens)
  const [convertCard, setConvertCard] = useState<FunnelCard | null>(null);
  const [convClienteId, setConvClienteId] = useState('');
  const [convRetirada, setConvRetirada] = useState('');
  const [convEvento, setConvEvento] = useState('');
  const [convDevolucao, setConvDevolucao] = useState('');
  const [convLocal, setConvLocal] = useState('');
  const [convItens, setConvItens] = useState<ConvertFunnelCardItemInput[]>([]);
  const [pickerProductId, setPickerProductId] = useState('');
  const [pickerQty, setPickerQty] = useState(10);
  const [quickCliOpen, setQuickCliOpen] = useState(false);
  const [convAllowConflict, setConvAllowConflict] = useState(false);
  const [convConflictReason, setConvConflictReason] = useState('');

  useEffect(() => {
    let active = true;
    void officialWhatsAppProvider
      .checkServerStatus()
      .then((status) => {
        if (!active) return;
        setServerStatus(status);
        if (providerMode === 'official_api' && status.webhookConfigured) {
          void syncOfficialInbox().catch(() => {
            // Erro transitório ao sincronizar em segundo plano não bloqueia a tela
          });
        }
      })
      .catch(() => {
        // Mantém estado padrão de servidor indisponível
      });
    return () => {
      active = false;
    };
  }, [providerMode, syncOfficialInbox]);

  const activeProvider = getWhatsAppProvider(providerMode);
  const pendingCount = queue.filter((q) => q.status === 'pendente').length;
  const sentToday = countDispatchesOnDate(dispatchLogs);

  const openConvertModal = (card: FunnelCard) => {
    const normalizePhone = (s: string) => s.replace(/\D/g, '');
    const cardPhone = normalizePhone(card.contatoTelefone);
    const matchedCustomer =
      activeCustomers.find((c) => c.id === card.clienteId) ??
      activeCustomers.find(
        (c) => cardPhone.length >= 8 && normalizePhone(c.telefone) === cardPhone
      ) ??
      activeCustomers.find(
        (c) => c.nome.trim().toLowerCase() === card.contatoNome.trim().toLowerCase()
      );

    setConvertCard(card);
    setConvClienteId(matchedCustomer?.id ?? '');
    setConvRetirada(card.dataPretendida);
    setConvEvento(card.dataPretendida);
    setConvDevolucao(addDaysLocal(card.dataPretendida, Math.max(0, rentalRules.devolucaoDiasPadrao)));
    setConvLocal(matchedCustomer?.locaisFrequentes[0] ?? '');
    setConvItens([]);
    setPickerProductId(activeProducts[0]?.id ?? '');
    setPickerQty(10);
    setConvAllowConflict(false);
    setConvConflictReason('');
  };

  const convDemandByProduct = useMemo(
    () =>
      expandRentalDemandByProduct(
        convItens.map((i) => ({
          productId: i.productId,
          tipo: i.tipo ?? 'produto',
          quantidade: i.quantidade,
        })),
        kits
      ),
    [convItens, kits]
  );

  const convConflicts = useMemo(() => {
    if (!convertCard || !convRetirada || !convDevolucao) return [];
    const list: Array<{ nome: string; free: number; requested: number }> = [];
    for (const [productId, requested] of convDemandByProduct.entries()) {
      const prod = catalogItems.find((p) => p.id === productId);
      if (!prod) continue;
      const report = checkItemAvailabilityForRental(
        prod,
        requested,
        convRetirada,
        convDevolucao,
        catalogItems,
        rentals,
        maintenanceOrders,
        thirdPartyItems,
        { folgaPreparoHoras: rentalRules.folgaPreparoHoras, kits, optionHolds }
      );
      if (report.status !== 'disponivel') {
        list.push({ nome: prod.nome, free: report.availableQty, requested });
      }
    }
    return list;
  }, [
    catalogItems,
    convDevolucao,
    convDemandByProduct,
    convRetirada,
    convertCard,
    kits,
    maintenanceOrders,
    optionHolds,
    rentalRules.folgaPreparoHoras,
    rentals,
    thirdPartyItems,
  ]);

  const copyText = async (txt: string, feedback: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(txt);
      }
      onNotify(feedback, 'success');
    } catch {
      onNotify('Texto pronto! Permita a área de transferência.', 'warning');
    }
  };

  const handleDispatch = async (id: string, bypassSchedule = false) => {
    setSendingId(id);
    try {
      const res = await dispatchQueueItem(id, { bypassSchedule });
      if (res.ok) {
        onNotify(res.message, 'success');
      } else {
        onNotify(res.message, 'warning');
      }
    } catch {
      onNotify('Erro ao enviar mensagem. Verifique a conexão e tente novamente.', 'warning');
    } finally {
      setSendingId(null);
    }
  };

  const switchProvider = (mode: WhatsAppProviderMode) => {
    setProviderMode(mode);
    if (mode === 'official_api' && !serverStatus.configured) {
      onNotify(
        'Modo API Oficial selecionado. Configure as variáveis de servidor no .env para envio direto — links wa.me seguem ativos como fallback.',
        'info'
      );
    } else {
      onNotify(
        mode === 'official_api'
          ? 'Provedor alterado para API Oficial WhatsApp Cloud.'
          : 'Provedor alterado para Link oficial wa.me.',
        'success'
      );
    }
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5 text-[#16A34A]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[1.2rem] font-bold text-[#0E1A3B]">Central de WhatsApp</h1>
              <ZincStatusTag
                label={
                  providerMode === 'official_api'
                    ? serverStatus.configured
                      ? 'API Oficial conectada'
                      : 'API Oficial em espera (.env)'
                    : 'Modo Link wa.me'
                }
                bg={
                  providerMode === 'official_api'
                    ? serverStatus.configured
                      ? '#E7F8EE'
                      : '#FEF3C7'
                    : '#E8EEFC'
                }
                color={
                  providerMode === 'official_api'
                    ? serverStatus.configured
                      ? '#15803D'
                      : '#92400E'
                    : '#163BB8'
                }
              />
            </div>
            <p className="text-[0.74rem] text-[#526082]">
              Provedor atual: <strong>{activeProvider.displayName}</strong> · {pendingCount} pendência(s) hoje · {sentToday}/{dailyLimit} disparos hoje.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ZincButton
            size="sm"
            variant="secondary"
            onClick={() => void copyText(buildTeamDailyScript(), 'Roteiro do dia copiado para o grupo da equipe!')}
          >
            <Copy className="w-3.5 h-3.5" />
            Roteiro do dia (equipe)
          </ZincButton>
        </div>
      </div>

      <div className="shrink-0">
        <ZincTabs tabs={WA_TABS} activeTab={tab} onChange={setTab} />
      </div>

      {/* HOJE */}
      {tab === 'Hoje' && (
        <ZincCard className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC]">
          {queue.length === 0 ? (
            <div className="p-8 text-center text-[0.82rem] text-[#526082]">
              Nenhum atendimento pendente na fila de hoje.
            </div>
          ) : (
            queue.map((item) => {
              const url = activeProvider.buildSendUrl(item.clienteTelefone, item.mensagem);
              const isSending = sendingId === item.id;
              return (
                <div key={item.id} className="p-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-[0.84rem] text-[#0E1A3B]">{item.clienteNome}</p>
                      <ZincStatusTag
                        label={item.motivo}
                        bg={item.categoria === 'atraso' ? '#FEE2E2' : '#E8EEFC'}
                        color={item.categoria === 'atraso' ? '#B91C1C' : '#163BB8'}
                      />
                      {item.doNotDisturb && (
                        <ZincStatusTag
                          label="LGPD: Não perturbe"
                          bg="#FEE2E2"
                          color="#B91C1C"
                        />
                      )}
                    </div>
                    <p className="text-[0.75rem] text-[#2E3D66] mt-1">{item.mensagem}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ZincStatusTag
                      label={item.status}
                      bg={item.status === 'pendente' ? '#FEF3C7' : '#E7F8EE'}
                      color={item.status === 'pendente' ? '#B45309' : '#15803D'}
                    />
                    <button
                      type="button"
                      title={item.doNotDisturb ? 'Remover bloqueio LGPD' : 'Marcar Não perturbe (LGPD)'}
                      onClick={() => toggleDoNotDisturb(item.id)}
                      className={`px-2 py-1.5 rounded-lg text-[0.7rem] font-semibold border cursor-pointer ${
                        item.doNotDisturb
                          ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C]'
                          : 'bg-white border-[#DCE3F2] text-[#526082] hover:text-[#0E1A3B]'
                      }`}
                    >
                      LGPD
                    </button>
                    {providerMode === 'official_api' && (
                      <ZincButton
                        size="sm"
                        variant="gold"
                        disabled={isSending}
                        onClick={() => void handleDispatch(item.id)}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        {isSending ? 'Enviando...' : 'Disparar API'}
                      </ZincButton>
                    )}
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        if (providerMode === 'wa_me_link') {
                          void handleDispatch(item.id, true);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-[0.72rem] font-bold hover:bg-[#15803D]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Abrir WhatsApp
                    </a>
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setQueueStatus(item.id, 'enviada');
                        onNotify(`Marcado como enviada para ${item.clienteNome}.`, 'success');
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </ZincButton>
                  </div>
                </div>
              );
            })
          )}
        </ZincCard>
      )}

      {/* CAIXA DE ENTRADA (WEBHOOK ETAPA B) */}
      {tab === 'Caixa de entrada' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-hidden">
          <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
            <div>
              <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">
                Caixa de Entrada Webhook (Meta Cloud API)
              </h3>
              <p className="text-[0.72rem] text-[#526082]">
                Mensagens recebidas via <code>/api/whatsapp/webhook</code> com assinatura HMAC-SHA256 verificada no servidor.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ZincStatusTag
                label={serverStatus.webhookConfigured ? 'Webhook ativo (.env)' : 'Webhook em espera (.env)'}
                bg={serverStatus.webhookConfigured ? '#E7F8EE' : '#FEF3C7'}
                color={serverStatus.webhookConfigured ? '#15803D' : '#92400E'}
              />
              <ZincButton
                size="sm"
                variant="secondary"
                disabled={syncingInbox}
                onClick={() => {
                  setSyncingInbox(true);
                  void syncOfficialInbox()
                    .then((res) => {
                      if (res.ok) {
                        onNotify(
                          res.newCount > 0
                            ? `${res.newCount} nova(s) mensagem(ns) recebida(s).`
                            : 'Caixa de entrada sincronizada.',
                          res.newCount > 0 ? 'success' : 'info'
                        );
                      } else {
                        onNotify(
                          serverStatus.webhookConfigured
                            ? 'Não foi possível sincronizar a caixa de entrada no momento.'
                            : 'Servidor HTTP de webhook não detectado (use o modo Web/Express com .env).',
                          serverStatus.webhookConfigured ? 'warning' : 'info'
                        );
                      }
                    })
                    .catch(() => {
                      onNotify('Falha ao sincronizar mensagens do webhook. Tente novamente.', 'warning');
                    })
                    .finally(() => setSyncingInbox(false));
                }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingInbox ? 'animate-spin' : ''}`} />
                Sincronizar mensagens
              </ZincButton>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl">
            {inboxMessages.length === 0 ? (
              <div className="p-8 text-center space-y-2 text-[0.8rem] text-[#526082]">
                <Inbox className="w-7 h-7 mx-auto text-[#94A3B8]" />
                <p className="font-semibold text-[#0E1A3B]">Nenhuma mensagem recebida no webhook ainda</p>
                <p className="text-[0.73rem]">
                  Configure <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> e <code>WHATSAPP_APP_SECRET</code> conforme <code>docs/COMO_LIGAR_WHATSAPP_API.md</code> para receber mensagens diretamente aqui.
                </p>
              </div>
            ) : (
              inboxMessages.map((msg) => {
                const draft = replyDrafts[msg.id] ?? '';
                const matchedCustomer = activeCustomers.find(
                  (c) => c.telefone.replace(/\D/g, '').endsWith(msg.fromPhone.replace(/\D/g, '').slice(-8))
                );
                return (
                  <div key={msg.id} className="p-4 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[0.84rem] text-[#0E1A3B]">
                            {matchedCustomer?.nome || msg.contactName}
                          </span>
                          <span className="text-[0.72rem] text-[#64748B] font-mono tabular-nums">
                            {msg.fromPhone} · {msg.timestampIso.slice(0, 16).replace('T', ' ')}
                          </span>
                          {!msg.read && (
                            <ZincStatusTag label="Nova" bg="#E8EEFC" color="#163BB8" />
                          )}
                          {msg.replied && (
                            <ZincStatusTag label="Respondida" bg="#E7F8EE" color="#15803D" />
                          )}
                        </div>
                        <p className="text-[0.8rem] text-[#1E293B] mt-1">{msg.text}</p>
                        {msg.replyText && (
                          <p className="text-[0.73rem] text-[#15803D] mt-1">
                            <strong>Sua resposta:</strong> {msg.replyText}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!msg.read && (
                          <ZincButton size="sm" variant="secondary" onClick={() => markInboxRead(msg.id)}>
                            Marcar lida
                          </ZincButton>
                        )}
                        {!msg.linkedLeadId ? (
                          <ZincButton
                            size="sm"
                            variant="gold"
                            onClick={() => {
                              const lead = convertInboxToFunnelLead(msg.id, actorName);
                              if (lead) {
                                onNotify(`Lead "${lead.contatoNome}" adicionado na coluna Novo contato do Funil!`, 'success');
                              }
                            }}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Criar lead no Funil
                          </ZincButton>
                        ) : (
                          <ZincStatusTag label="No Funil" bg="#E8EEFC" color="#163BB8" />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))}
                        placeholder="Responder rapidamente para este cliente..."
                        className="flex-1 rounded-lg border border-[#CED8EC] bg-[#F8FAFF] px-3 py-1.5 text-[0.76rem] text-[#0E1A3B] focus:bg-white focus:border-[#163BB8] focus:outline-none"
                      />
                      <ZincButton
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          void replyToInboxMessage(msg.id, draft)
                            .then((res) => {
                              if (res.ok) {
                                setReplyDrafts((prev) => ({ ...prev, [msg.id]: '' }));
                                onNotify(res.message, 'success');
                              } else {
                                onNotify(res.message, 'warning');
                              }
                            })
                            .catch(() => {
                              onNotify('Não foi possível enviar a resposta agora. Tente novamente.', 'warning');
                            });
                        }}
                      >
                        <Send className="w-3.5 h-3.5" />
                        Responder
                      </ZincButton>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ZincCard>
      )}

      {/* FUNIL KANBAN */}
      {tab === 'Funil' && (
        <div className="flex-1 min-h-0 grid grid-cols-6 gap-2 overflow-hidden">
          {FUNNEL_COLS.map((col) => {
            const cards = funnel.filter((c) => c.stage === col.id);
            return (
              <ZincCard key={col.id} className="p-2 flex flex-col gap-2 min-h-0 overflow-hidden bg-[#F5F8FE]">
                <div className="flex items-center justify-between px-1 shrink-0">
                  <p className="text-[0.68rem] font-bold uppercase text-[#2E3D66] truncate">{col.label}</p>
                  <span className="text-[0.66rem] font-bold text-[#163BB8]">{cards.length}</span>
                </div>
                <div className="flex-1 min-h-0 overflow-auto space-y-2">
                  {cards.map((card) => (
                    <div key={card.id} className="rounded-xl bg-white border border-[#DCE3F2] p-2.5 text-[0.7rem] space-y-1 shadow-xs">
                      <p className="font-bold text-[#0E1A3B] leading-tight">{card.contatoNome}</p>
                      <p className="text-[#526082]">{card.eventoTipo} · {card.origem}</p>
                      <p className="font-bold text-[#163BB8] zinc-tabular">{formatBRL(card.valorEstimadoCents)}</p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {card.stage !== 'fechado' && card.stage !== 'perdido' && (
                          <button
                            type="button"
                            onClick={() => openConvertModal(card)}
                            className="px-1.5 py-0.5 rounded bg-[#E7F8EE] text-[#15803D] font-bold cursor-pointer"
                          >
                            Fechar → Locação
                          </button>
                        )}
                        {card.stage === 'novo' && (
                          <button
                            type="button"
                            onClick={() => moveFunnelCard(card.id, 'orcamento')}
                            className="px-1.5 py-0.5 rounded bg-[#E8EEFC] text-[#163BB8] font-bold cursor-pointer"
                          >
                            Avançar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </ZincCard>
            );
          })}
        </div>
      )}

      {/* CONVERSAS */}
      {tab === 'Conversas' && (
        <div className="flex-1 min-h-0 grid grid-cols-[20rem_1fr] gap-3">
          <ZincCard className="p-4 flex flex-col gap-2.5">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Registrar anotação</h3>
            <ZincInput label="Cliente" value={noteClient} onChange={(e) => setNoteClient(e.target.value)} />
            <ZincInput label="Resumo da conversa" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
            <ZincInput label="Próximo passo" value={noteNext} onChange={(e) => setNoteNext(e.target.value)} />
            <ZincButton
              size="sm"
              variant="gold"
              onClick={() => {
                if (!noteText.trim()) return;
                addConversationNote(noteClient, noteText, noteNext);
                setNoteClient('');
                setNoteText('');
                setNoteNext('');
                onNotify('Anotação registrada no caderno de conversas!', 'success');
              }}
            >
              Salvar registro
            </ZincButton>
          </ZincCard>
          <ZincCard className="p-4 divide-y divide-[#F1F5FC] min-h-0 overflow-auto">
            {notes.map((n) => (
              <div key={n.id} className="py-2.5 text-[0.78rem]">
                <p className="font-bold text-[#0E1A3B]">{n.clienteNome} <span className="text-[0.68rem] text-[#7C88A8]">· {n.dataHora}</span></p>
                <p className="text-[#2E3D66]">{n.resumo}</p>
                <p className="text-[0.7rem] text-[#163BB8] font-medium">Próximo passo: {n.proximoPasso}</p>
              </div>
            ))}
          </ZincCard>
        </div>
      )}

      {/* MODELOS */}
      {tab === 'Modelos' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Modelos, templates Meta e respostas rápidas</h3>
            <ZincButton
              size="sm"
              variant="gold"
              onClick={() => void copyText(exportQuickRepliesText(), 'Lista de respostas rápidas copiada para colar no WhatsApp Business!')}
            >
              <Copy className="w-3.5 h-3.5" />
              Exportar respostas rápidas
            </ZincButton>
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 overflow-auto">
            {templates.map((t) => {
              const resolvedContent = interpolateCompanyTemplate(t.conteudo, companyName);
              return (
                <div key={t.id} className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-3 text-[0.76rem] flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <ZincStatusTag label={t.categoria} bg="#E8EEFC" color="#163BB8" />
                      {t.templateName && (
                        <ZincStatusTag label={`Meta: ${t.templateName}`} bg="#E7F8EE" color="#15803D" />
                      )}
                    </div>
                    <p className="font-bold text-[#0E1A3B] mt-1">{t.titulo}</p>
                    <p className="text-[#2E3D66] mt-1">{resolvedContent}</p>
                  </div>
                  <ZincButton size="sm" variant="secondary" onClick={() => void copyText(resolvedContent, `Modelo "${t.titulo}" copiado!`)}>
                    Copiar modelo
                  </ZincButton>
                </div>
              );
            })}
          </div>
        </ZincCard>
      )}

      {/* AUTOMAÇÕES */}
      {tab === 'Automações' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-auto">
          <div className="rounded-xl bg-[#E8EEFC] p-3 text-[0.74rem] text-[#0D2578] flex items-center justify-between">
            <span><strong>Proteções ativas:</strong> horário permitido {quietHoursEnd} às {quietHoursStart} · limite {dailyLimit}/dia · respeita &quot;não perturbe&quot; (LGPD).</span>
            <ShieldCheck className="w-4 h-4 shrink-0" />
          </div>
          {automations.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-xl border border-[#DCE3F2] p-3 text-[0.78rem]">
              <div>
                <p className="font-bold text-[#0E1A3B]">{a.gatilho}</p>
                <p className="text-[0.7rem] text-[#526082]">{a.detalhe}</p>
              </div>
              <input
                type="checkbox"
                checked={a.ativo}
                onChange={() => toggleAutomation(a.id)}
                className="w-4 h-4 accent-[#163BB8] cursor-pointer"
              />
            </div>
          ))}
        </ZincCard>
      )}

      {/* DISPAROS (HISTÓRICO & LOGS) */}
      {tab === 'Disparos' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <div>
              <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Registro de disparos e bloqueios de proteção</h3>
              <p className="text-[0.72rem] text-[#526082]">
                Enviados hoje: <strong>{sentToday}</strong> de <strong>{dailyLimit}</strong> permitidos por dia.
              </p>
            </div>
            {dispatchLogs.length > 0 && (
              <ZincButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  clearDispatchLogs();
                  onNotify('Histórico de disparos limpo.', 'info');
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar histórico
              </ZincButton>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC]">
            {dispatchLogs.length === 0 ? (
              <div className="p-8 text-center text-[0.8rem] text-[#526082]">
                Nenhum disparo registrado ainda. Envie ou teste um item na aba <strong>Hoje</strong>.
              </div>
            ) : (
              dispatchLogs.map((log) => {
                const badge =
                  log.status === 'enviado_api'
                    ? { label: 'API Oficial', bg: '#E7F8EE', color: '#15803D' }
                    : log.status === 'aberto_link'
                      ? { label: 'Link wa.me', bg: '#E8EEFC', color: '#163BB8' }
                      : log.status === 'bloqueado_regra'
                        ? { label: 'Bloqueado (regra)', bg: '#FEF3C7', color: '#92400E' }
                        : { label: 'Falha', bg: '#FEE2E2', color: '#B91C1C' };
                return (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-[0.76rem]">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#0E1A3B]">{log.clienteNome}</span>
                        <span className="text-[0.68rem] text-[#7C88A8]">{log.telefone} · {log.timestamp}</span>
                        <ZincStatusTag label={badge.label} bg={badge.bg} color={badge.color} />
                      </div>
                      <p className="text-[#2E3D66] truncate mt-0.5">{log.detail}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ZincCard>
      )}

      {/* CONFIGURAÇÃO */}
      {tab === 'Configuração' && (
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 overflow-auto">
          <ZincCard className="p-4 space-y-3 text-[0.78rem]">
            <h3 className="text-[0.95rem] font-bold text-[#0E1A3B]">Modo de envio e API Oficial (Meta Cloud)</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => switchProvider('wa_me_link')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  providerMode === 'wa_me_link'
                    ? 'border-[#163BB8] bg-[#E8EEFC]/60'
                    : 'border-[#DCE3F2] bg-white hover:bg-[#F5F8FE]'
                }`}
              >
                <p className="font-bold text-[#0E1A3B]">Link oficial wa.me</p>
                <p className="text-[0.7rem] text-[#526082] mt-0.5">Abre no WhatsApp Web/App sem custos ou token.</p>
              </button>
              <button
                type="button"
                onClick={() => switchProvider('official_api')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  providerMode === 'official_api'
                    ? 'border-[#16A34A] bg-[#E7F8EE]/60'
                    : 'border-[#DCE3F2] bg-white hover:bg-[#F5F8FE]'
                }`}
              >
                <p className="font-bold text-[#0E1A3B]">API Oficial Meta Cloud</p>
                <p className="text-[0.7rem] text-[#526082] mt-0.5">Disparo direto via servidor com fallback automático.</p>
              </button>
            </div>

            <div className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-[#0E1A3B]">Status no servidor (/api/whatsapp/status)</span>
                <div className="flex items-center gap-1.5">
                  <ZincStatusTag
                    label={serverStatus.configured ? 'Envio configurado' : 'Envio em espera (.env)'}
                    bg={serverStatus.configured ? '#E7F8EE' : '#FEF3C7'}
                    color={serverStatus.configured ? '#15803D' : '#92400E'}
                  />
                  <ZincStatusTag
                    label={serverStatus.webhookConfigured ? 'Webhook ativo' : 'Webhook em espera'}
                    bg={serverStatus.webhookConfigured ? '#E7F8EE' : '#FEF3C7'}
                    color={serverStatus.webhookConfigured ? '#15803D' : '#92400E'}
                  />
                </div>
              </div>
              <p className="text-[0.72rem] text-[#2E3D66]">
                Versão Graph API: <strong>{serverStatus.apiVersion}</strong>
                {serverStatus.phoneNumberIdMasked ? ` · Phone ID: ${serverStatus.phoneNumberIdMasked}` : ''}
              </p>
              <p className="text-[0.7rem] text-[#526082]">
                Por segurança, tokens e credenciais da Meta (<code>WHATSAPP_PHONE_NUMBER_ID</code>, <code>WHATSAPP_ACCESS_TOKEN</code>, <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> e <code>WHATSAPP_APP_SECRET</code>) ficam apenas nas variáveis de ambiente do servidor. Veja o passo a passo em <code>docs/COMO_LIGAR_WHATSAPP_API.md</code>.
              </p>
            </div>
          </ZincCard>

          <ZincCard className="p-4 space-y-3 text-[0.78rem]">
            <h3 className="text-[0.95rem] font-bold text-[#0E1A3B]">Regras de horário, limite e guia</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <ZincInput
                label="Início do silêncio (LGPD)"
                value={quietHoursStart}
                onChange={(e) => updateSettings({ quietHoursStart: e.target.value })}
                placeholder="21:00"
              />
              <ZincInput
                label="Fim do silêncio"
                value={quietHoursEnd}
                onChange={(e) => updateSettings({ quietHoursEnd: e.target.value })}
                placeholder="08:00"
              />
              <ZincInput
                label="Limite diário de envios"
                type="number"
                value={String(dailyLimit)}
                onChange={(e) => updateSettings({ dailyLimit: Number(e.target.value) || 80 })}
              />
              <ZincInput
                label="WhatsApp da loja"
                value={businessPhone}
                onChange={(e) => updateSettings({ businessPhone: e.target.value })}
              />
            </div>
            <div className="rounded-xl bg-[#E8EEFC]/70 p-3 space-y-1 text-[0.72rem] text-[#0D2578]">
              <p className="font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Boas práticas do WhatsApp Business
              </p>
              <p>• Use as etiquetas iguais às colunas do funil: Novo contato, Orçamento enviado, Negociação, Fechado.</p>
              <p>• Em modo API Oficial, os modelos com slug <code>locadecora_*</code> podem ser aprovados no Gerenciador da Meta.</p>
            </div>
          </ZincCard>
        </div>
      )}

      {/* O QUE POSSO / NÃO POSSO */}
      {tab === 'O que posso/não posso' && (
        <ZincCard className="flex-1 min-h-0 p-5 grid grid-cols-2 gap-4 text-[0.78rem] overflow-auto">
          <div className="rounded-xl bg-[#E7F8EE] border border-[#BBF7D0] p-4 space-y-1.5">
            <h4 className="font-bold text-[#15803D] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              O que a Central de WhatsApp do {BRAND_CONFIG.shortName} já faz
            </h4>
            <p>• Alterna entre <strong>Link oficial wa.me</strong> e <strong>API Oficial Meta Cloud</strong> na mesma interface.</p>
            <p>• Valida horário permitido, limite diário e marcação <strong>Não perturbe (LGPD)</strong> antes de qualquer envio.</p>
            <p>• Registra histórico completo de envios, IDs da API, falhas e bloqueios na aba <strong>Disparos</strong>.</p>
            <p>• Mantém fallback automático para <code>wa.me</code> se o servidor estiver offline ou sem credenciais.</p>
          </div>
          <div className="rounded-xl bg-[#FEF3C7] border border-[#FCD34D] p-4 space-y-1.5">
            <h4 className="font-bold text-[#92400E] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Regras de segurança e limites externos
            </h4>
            <p>• Tokens da Meta nunca ficam salvos no navegador ou em telas — apenas no servidor (<code>.env</code>).</p>
            <p>• Disparo proativo fora da janela de 24h na API Oficial exige template pré-aprovado pela Meta.</p>
            <p>• Nenhuma biblioteca não oficial de automação de navegador é utilizada (zero risco de banimento por scraping).</p>
            <p className="flex items-center gap-1 text-[0.72rem] pt-1">
              <Info className="w-3.5 h-3.5 shrink-0" />
              Arquitetura desacoplada pela interface <code>ProvedorWhatsApp</code>.
            </p>
          </div>
        </ZincCard>
      )}

      <ZincModal
        open={Boolean(convertCard)}
        title="Converter lead do funil em locação"
        subtitle={convertCard ? `${convertCard.contatoNome} · ${convertCard.eventoTipo}` : undefined}
        onClose={() => setConvertCard(null)}
        maxWidthClass="max-w-[44rem]"
      >
        {convertCard && (
          <div className="space-y-3 text-[0.78rem]">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <ZincSelect
                  label="Cliente cadastrado (obrigatório)"
                  value={convClienteId}
                  onChange={(e) => setConvClienteId(e.target.value)}
                  options={[
                    { value: '', label: 'Selecione um cliente cadastrado...' },
                    ...activeCustomers.map((c) => ({
                      value: c.id,
                      label: `${c.codigo} · ${c.nome} (${c.telefone})`,
                    })),
                  ]}
                />
              </div>
              <ZincButton size="sm" variant="gold" onClick={() => setQuickCliOpen(true)}>
                <Zap className="w-3.5 h-3.5" />
                Cadastrar rápido
              </ZincButton>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <ZincInput label="Retirada" type="date" value={convRetirada} onChange={(e) => setConvRetirada(e.target.value)} />
              <ZincInput label="Evento" type="date" value={convEvento} onChange={(e) => setConvEvento(e.target.value)} />
              <ZincInput label="Devolução" type="date" value={convDevolucao} onChange={(e) => setConvDevolucao(e.target.value)} />
            </div>

            <ZincInput
              label="Local do evento"
              value={convLocal}
              onChange={(e) => setConvLocal(e.target.value)}
              placeholder="Ex.: Salão Jardim"
            />

            <div className="rounded-xl border border-[#DCE3F2] p-3 space-y-2.5 bg-[#F5F8FE]">
              <p className="font-bold text-[#0E1A3B]">Itens da locação (obrigatório ao menos 1)</p>
              <div className="flex items-center gap-2">
                <select
                  value={pickerProductId}
                  onChange={(e) => setPickerProductId(e.target.value)}
                  className="flex-1 rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.76rem]"
                >
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.codigo} · {p.nome} ({formatBRL(p.valorLocacaoCents)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={pickerQty}
                  onChange={(e) => setPickerQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  className="w-16 text-center rounded-lg border border-[#CED8EC] bg-white px-2 py-1.5 text-[0.76rem]"
                />
                <ZincButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const prod = activeProducts.find((p) => p.id === pickerProductId);
                    if (!prod) return;
                    setConvItens((prev) => {
                      const idx = prev.findIndex((i) => i.productId === prod.id && (i.tipo ?? 'produto') !== 'kit');
                      if (idx >= 0) {
                        return prev.map((item, k) =>
                          k === idx ? { ...item, quantidade: item.quantidade + pickerQty } : item
                        );
                      }
                      return [
                        ...prev,
                        {
                          productId: prod.id,
                          tipo: prod.tipo === 'servico' ? 'servico' : 'produto',
                          quantidade: pickerQty,
                        },
                      ];
                    });
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar
                </ZincButton>
              </div>

              {convItens.length === 0 ? (
                <p className="text-[0.72rem] text-[#7C88A8] italic">Nenhum item selecionado ainda.</p>
              ) : (
                <div className="divide-y divide-[#E5ECF8] bg-white rounded-lg border border-[#DCE3F2]">
                  {convItens.map((item) => {
                    const prod = activeProducts.find((p) => p.id === item.productId);
                    return (
                      <div key={item.productId} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[0.74rem]">
                        <span className="font-semibold text-[#0E1A3B]">
                          {item.quantidade}× {prod?.nome ?? item.productId}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="zinc-tabular text-[#2E3D66]">
                            {formatBRL((prod?.valorLocacaoCents ?? 0) * item.quantidade)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setConvItens((prev) => prev.filter((x) => x.productId !== item.productId))
                            }
                            className="text-[#7C88A8] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {convConflicts.length > 0 && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[0.74rem] space-y-2">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
                  Conflito de estoque: {convConflicts.map((c) => `${c.nome} (${c.free} livre(s) p/ ${c.requested})`).join(', ')}
                </p>
                {isAdmin ? (
                  <>
                    <label className="flex items-center gap-2 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={convAllowConflict}
                        onChange={(e) => setConvAllowConflict(e.target.checked)}
                        className="accent-[#B91C1C]"
                      />
                      <span>Autorizar exceção de conflito (Administrador)</span>
                    </label>
                    {convAllowConflict && (
                      <input
                        type="text"
                        value={convConflictReason}
                        onChange={(e) => setConvConflictReason(e.target.value)}
                        placeholder="Motivo da exceção"
                        className="w-full rounded-lg border border-[#FCA5A5] bg-white px-2.5 py-1.5 text-[0.74rem] text-[#0E1A3B]"
                      />
                    )}
                  </>
                ) : (
                  <p>Ajuste os itens/quantidades ou peça autorização ao Administrador.</p>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <ZincButton variant="secondary" size="sm" onClick={() => setConvertCard(null)}>
                Cancelar
              </ZincButton>
              <ZincButton
                variant="gold"
                size="sm"
                disabled={
                  !convClienteId ||
                  convItens.length === 0 ||
                  Boolean(validateRentalDates(convRetirada, convEvento, convDevolucao)) ||
                  (convConflicts.length > 0 && (!isAdmin || !convAllowConflict))
                }
                onClick={() => {
                  const res = convertFunnelCardToRental(convertCard.id, actorName, {
                    clienteId: convClienteId,
                    itens: convItens,
                    dataRetirada: convRetirada,
                    dataEvento: convEvento,
                    dataDevolucaoPrevista: convDevolucao,
                    localEvento: convLocal,
                    allowStockConflict: convConflicts.length > 0 && isAdmin && convAllowConflict,
                    conflictReason: convConflictReason,
                  });
                  if (res.ok) {
                    setConvertCard(null);
                    onNotify(`Lead fechado e convertido na locação ${res.rentalNumero}!`, 'success');
                  } else {
                    onNotify(res.error || 'Não foi possível converter.', 'warning');
                  }
                }}
              >
                Confirmar conversão
              </ZincButton>
            </div>
          </div>
        )}
      </ZincModal>

      <QuickCustomerModal
        open={quickCliOpen}
        onClose={() => setQuickCliOpen(false)}
        onCreated={(c) => setConvClienteId(c.id)}
        onNotify={onNotify}
      />
    </div>
  );
};
