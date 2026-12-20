import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Info,
  MessageCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import type { FunnelStage, OfficialServerStatus, WhatsAppProviderMode } from './types';
import {
  getWhatsAppProvider,
  officialWhatsAppProvider,
} from './whatsappProvider';
import { countDispatchesOnDate, useWhatsAppStore } from './whatsappStore';

const WA_TABS = [
  'Hoje',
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
    exportQuickRepliesText,
    buildTeamDailyScript,
  } = useWhatsAppStore();

  const [tab, setTab] = useState('Hoje');
  const [noteClient, setNoteClient] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteNext, setNoteNext] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<OfficialServerStatus>({
    configured: false,
    apiVersion: 'v21.0',
    phoneNumberIdMasked: null,
  });

  useEffect(() => {
    let active = true;
    void officialWhatsAppProvider.checkServerStatus().then((status) => {
      if (active) setServerStatus(status);
    });
    return () => {
      active = false;
    };
  }, [providerMode]);

  const activeProvider = getWhatsAppProvider(providerMode);
  const pendingCount = queue.filter((q) => q.status === 'pendente').length;
  const sentToday = countDispatchesOnDate(dispatchLogs);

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
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5 text-[#16A34A]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[1.2rem] font-bold text-[#1E1B3A]">Central de WhatsApp</h1>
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
                    : '#EFEAFE'
                }
                color={
                  providerMode === 'official_api'
                    ? serverStatus.configured
                      ? '#15803D'
                      : '#92400E'
                    : '#5B2FD8'
                }
              />
            </div>
            <p className="text-[0.74rem] text-[#6B6A86]">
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
        <ZincCard className="flex-1 min-h-0 overflow-auto divide-y divide-[#F3F2FA]">
          {queue.length === 0 ? (
            <div className="p-8 text-center text-[0.82rem] text-[#6B6A86]">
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
                      <p className="font-bold text-[0.84rem] text-[#1E1B3A]">{item.clienteNome}</p>
                      <ZincStatusTag
                        label={item.motivo}
                        bg={item.categoria === 'atraso' ? '#FEE2E2' : '#EFEAFE'}
                        color={item.categoria === 'atraso' ? '#B91C1C' : '#5B2FD8'}
                      />
                      {item.doNotDisturb && (
                        <ZincStatusTag
                          label="LGPD: Não perturbe"
                          bg="#FEE2E2"
                          color="#B91C1C"
                        />
                      )}
                    </div>
                    <p className="text-[0.75rem] text-[#4B4968] mt-1">{item.mensagem}</p>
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
                          : 'bg-white border-[#ECEAF7] text-[#6B6A86] hover:text-[#1E1B3A]'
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

      {/* FUNIL KANBAN */}
      {tab === 'Funil' && (
        <div className="flex-1 min-h-0 grid grid-cols-6 gap-2 overflow-hidden">
          {FUNNEL_COLS.map((col) => {
            const cards = funnel.filter((c) => c.stage === col.id);
            return (
              <ZincCard key={col.id} className="p-2 flex flex-col gap-2 min-h-0 overflow-hidden bg-[#FAF9FE]">
                <div className="flex items-center justify-between px-1 shrink-0">
                  <p className="text-[0.68rem] font-bold uppercase text-[#4B4968] truncate">{col.label}</p>
                  <span className="text-[0.66rem] font-bold text-[#5B2FD8]">{cards.length}</span>
                </div>
                <div className="flex-1 min-h-0 overflow-auto space-y-2">
                  {cards.map((card) => (
                    <div key={card.id} className="rounded-xl bg-white border border-[#ECEAF7] p-2.5 text-[0.7rem] space-y-1 shadow-xs">
                      <p className="font-bold text-[#1E1B3A] leading-tight">{card.contatoNome}</p>
                      <p className="text-[#6B6A86]">{card.eventoTipo} · {card.origem}</p>
                      <p className="font-bold text-[#5B2FD8] zinc-tabular">{formatBRL(card.valorEstimadoCents)}</p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {card.stage !== 'fechado' && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = convertFunnelCardToRental(card.id, actorName);
                              if (res.ok) onNotify(`Lead fechado e convertido na locação ${res.rentalNumero}!`, 'success');
                            }}
                            className="px-1.5 py-0.5 rounded bg-[#E7F8EE] text-[#15803D] font-bold cursor-pointer"
                          >
                            Fechar → Locação
                          </button>
                        )}
                        {card.stage === 'novo' && (
                          <button
                            type="button"
                            onClick={() => moveFunnelCard(card.id, 'orcamento')}
                            className="px-1.5 py-0.5 rounded bg-[#EFEAFE] text-[#5B2FD8] font-bold cursor-pointer"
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
            <h3 className="text-[0.9rem] font-bold text-[#1E1B3A]">Registrar anotação</h3>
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
          <ZincCard className="p-4 divide-y divide-[#F3F2FA] overflow-auto">
            {notes.map((n) => (
              <div key={n.id} className="py-2.5 text-[0.78rem]">
                <p className="font-bold text-[#1E1B3A]">{n.clienteNome} <span className="text-[0.68rem] text-[#8E8AAE]">· {n.dataHora}</span></p>
                <p className="text-[#4B4968]">{n.resumo}</p>
                <p className="text-[0.7rem] text-[#5B2FD8] font-medium">Próximo passo: {n.proximoPasso}</p>
              </div>
            ))}
          </ZincCard>
        </div>
      )}

      {/* MODELOS */}
      {tab === 'Modelos' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-[0.9rem] font-bold text-[#1E1B3A]">Modelos, templates Meta e respostas rápidas</h3>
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
            {templates.map((t) => (
              <div key={t.id} className="rounded-xl border border-[#ECEAF7] bg-[#FAF9FE] p-3 text-[0.76rem] flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <ZincStatusTag label={t.categoria} bg="#EFEAFE" color="#5B2FD8" />
                    {t.templateName && (
                      <ZincStatusTag label={`Meta: ${t.templateName}`} bg="#E7F8EE" color="#15803D" />
                    )}
                  </div>
                  <p className="font-bold text-[#1E1B3A] mt-1">{t.titulo}</p>
                  <p className="text-[#4B4968] mt-1">{t.conteudo}</p>
                </div>
                <ZincButton size="sm" variant="secondary" onClick={() => void copyText(t.conteudo, `Modelo "${t.titulo}" copiado!`)}>
                  Copiar modelo
                </ZincButton>
              </div>
            ))}
          </div>
        </ZincCard>
      )}

      {/* AUTOMAÇÕES */}
      {tab === 'Automações' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-auto">
          <div className="rounded-xl bg-[#EFEAFE] p-3 text-[0.74rem] text-[#4C1D95] flex items-center justify-between">
            <span><strong>Proteções ativas:</strong> horário permitido {quietHoursEnd} às {quietHoursStart} · limite {dailyLimit}/dia · respeita &quot;não perturbe&quot; (LGPD).</span>
            <ShieldCheck className="w-4 h-4 shrink-0" />
          </div>
          {automations.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-xl border border-[#ECEAF7] p-3 text-[0.78rem]">
              <div>
                <p className="font-bold text-[#1E1B3A]">{a.gatilho}</p>
                <p className="text-[0.7rem] text-[#6B6A86]">{a.detalhe}</p>
              </div>
              <input
                type="checkbox"
                checked={a.ativo}
                onChange={() => toggleAutomation(a.id)}
                className="w-4 h-4 accent-[#5B2FD8] cursor-pointer"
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
              <h3 className="text-[0.9rem] font-bold text-[#1E1B3A]">Registro de disparos e bloqueios de proteção</h3>
              <p className="text-[0.72rem] text-[#6B6A86]">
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
          <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F3F2FA]">
            {dispatchLogs.length === 0 ? (
              <div className="p-8 text-center text-[0.8rem] text-[#6B6A86]">
                Nenhum disparo registrado ainda. Envie ou teste um item na aba <strong>Hoje</strong>.
              </div>
            ) : (
              dispatchLogs.map((log) => {
                const badge =
                  log.status === 'enviado_api'
                    ? { label: 'API Oficial', bg: '#E7F8EE', color: '#15803D' }
                    : log.status === 'aberto_link'
                      ? { label: 'Link wa.me', bg: '#EFEAFE', color: '#5B2FD8' }
                      : log.status === 'bloqueado_regra'
                        ? { label: 'Bloqueado (regra)', bg: '#FEF3C7', color: '#92400E' }
                        : { label: 'Falha', bg: '#FEE2E2', color: '#B91C1C' };
                return (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-[0.76rem]">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#1E1B3A]">{log.clienteNome}</span>
                        <span className="text-[0.68rem] text-[#8E8AAE]">{log.telefone} · {log.timestamp}</span>
                        <ZincStatusTag label={badge.label} bg={badge.bg} color={badge.color} />
                      </div>
                      <p className="text-[#4B4968] truncate mt-0.5">{log.detail}</p>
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
            <h3 className="text-[0.95rem] font-bold text-[#1E1B3A]">Modo de envio e API Oficial (Meta Cloud)</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => switchProvider('wa_me_link')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  providerMode === 'wa_me_link'
                    ? 'border-[#5B2FD8] bg-[#EFEAFE]/60'
                    : 'border-[#ECEAF7] bg-white hover:bg-[#FAF9FE]'
                }`}
              >
                <p className="font-bold text-[#1E1B3A]">Link oficial wa.me</p>
                <p className="text-[0.7rem] text-[#6B6A86] mt-0.5">Abre no WhatsApp Web/App sem custos ou token.</p>
              </button>
              <button
                type="button"
                onClick={() => switchProvider('official_api')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  providerMode === 'official_api'
                    ? 'border-[#16A34A] bg-[#E7F8EE]/60'
                    : 'border-[#ECEAF7] bg-white hover:bg-[#FAF9FE]'
                }`}
              >
                <p className="font-bold text-[#1E1B3A]">API Oficial Meta Cloud</p>
                <p className="text-[0.7rem] text-[#6B6A86] mt-0.5">Disparo direto via servidor com fallback automático.</p>
              </button>
            </div>

            <div className="rounded-xl border border-[#ECEAF7] bg-[#FAF9FE] p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#1E1B3A]">Status no servidor (/api/whatsapp/status)</span>
                <ZincStatusTag
                  label={serverStatus.configured ? 'Configurada no servidor' : 'Aguardando variáveis .env'}
                  bg={serverStatus.configured ? '#E7F8EE' : '#FEF3C7'}
                  color={serverStatus.configured ? '#15803D' : '#92400E'}
                />
              </div>
              <p className="text-[0.72rem] text-[#4B4968]">
                Versão Graph API: <strong>{serverStatus.apiVersion}</strong>
                {serverStatus.phoneNumberIdMasked ? ` · Phone ID: ${serverStatus.phoneNumberIdMasked}` : ''}
              </p>
              <p className="text-[0.7rem] text-[#6B6A86]">
                Por segurança, tokens e credenciais da Meta (<code>WHATSAPP_PHONE_NUMBER_ID</code> e <code>WHATSAPP_ACCESS_TOKEN</code>) ficam apenas nas variáveis de ambiente do servidor e nunca no navegador.
              </p>
            </div>
          </ZincCard>

          <ZincCard className="p-4 space-y-3 text-[0.78rem]">
            <h3 className="text-[0.95rem] font-bold text-[#1E1B3A]">Regras de horário, limite e guia</h3>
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
            <div className="rounded-xl bg-[#EFEAFE]/70 p-3 space-y-1 text-[0.72rem] text-[#4C1D95]">
              <p className="font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Boas práticas do WhatsApp Business
              </p>
              <p>• Use as etiquetas iguais às colunas do funil: Novo contato, Orçamento enviado, Negociação, Fechado.</p>
              <p>• Em modo API Oficial, os modelos com slug <code>zinc_*</code> podem ser aprovados no Gerenciador da Meta.</p>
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
              O que a Central de WhatsApp do ZiNC já faz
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
    </div>
  );
};
