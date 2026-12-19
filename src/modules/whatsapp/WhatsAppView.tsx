import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Info,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import type { FunnelStage } from './types';
import { defaultWhatsAppProvider } from './whatsappProvider';
import { useWhatsAppStore } from './whatsappStore';

const WA_TABS = [
  'Hoje',
  'Funil',
  'Conversas',
  'Modelos',
  'Automações',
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
    queue,
    funnel,
    templates,
    automations,
    notes,
    quietHoursStart,
    quietHoursEnd,
    dailyLimit,
    setQueueStatus,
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

  const pendingCount = queue.filter((q) => q.status === 'pendente').length;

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

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5 text-[#16A34A]" />
          </div>
          <div>
            <h1 className="text-[1.2rem] font-bold text-[#1E1B3A]">Central de WhatsApp</h1>
            <p className="text-[0.74rem] text-[#6B6A86]">
              Provedor atual: <strong>{defaultWhatsAppProvider.displayName}</strong> · {pendingCount} pendência(s) hoje.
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
          {queue.map((item) => {
            const url = defaultWhatsAppProvider.buildSendUrl(item.clienteTelefone, item.mensagem);
            return (
              <div key={item.id} className="p-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-[0.84rem] text-[#1E1B3A]">{item.clienteNome}</p>
                    <ZincStatusTag
                      label={item.motivo}
                      bg={item.categoria === 'atraso' ? '#FEE2E2' : '#EFEAFE'}
                      color={item.categoria === 'atraso' ? '#B91C1C' : '#5B2FD8'}
                    />
                  </div>
                  <p className="text-[0.75rem] text-[#4B4968] mt-1">{item.mensagem}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <ZincStatusTag
                    label={item.status}
                    bg={item.status === 'pendente' ? '#FEF3C7' : '#E7F8EE'}
                    color={item.status === 'pendente' ? '#B45309' : '#15803D'}
                  />
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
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
          })}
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
            <h3 className="text-[0.9rem] font-bold text-[#1E1B3A]">Modelos e respostas rápidas</h3>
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
                  <ZincStatusTag label={t.categoria} bg="#EFEAFE" color="#5B2FD8" />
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

      {/* CONFIGURAÇÃO */}
      {tab === 'Configuração' && (
        <ZincCard className="flex-1 min-h-0 p-5 space-y-2.5 text-[0.78rem] overflow-auto">
          <h3 className="text-[0.95rem] font-bold text-[#1E1B3A]">Guia rápido do WhatsApp Business</h3>
          <p className="text-[#4B4968]">• Use as etiquetas iguais às colunas do funil: Novo contato, Em atendimento, Orçamento enviado, Negociação, Fechado, Perdido.</p>
          <p className="text-[#4B4968]">• Mensagem de saudação sugerida: &quot;Olá! Bem-vindo à ZiNC Decor &amp; Festas! Qual a data e o tipo do seu evento?&quot;</p>
          <p className="text-[#4B4968]">• Mensagem de ausência sugerida: &quot;Nosso atendimento é em horário comercial, mas deixei sua dúvida anotada para retornarmos logo!&quot;</p>
        </ZincCard>
      )}

      {/* O QUE POSSO / NÃO POSSO */}
      {tab === 'O que posso/não posso' && (
        <ZincCard className="flex-1 min-h-0 p-5 grid grid-cols-2 gap-4 text-[0.78rem] overflow-auto">
          <div className="rounded-xl bg-[#E7F8EE] border border-[#BBF7D0] p-4 space-y-1.5">
            <h4 className="font-bold text-[#15803D] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              O que ESTA versão faz (sem risco de bloqueio)
            </h4>
            <p>• Organiza a fila inteligente do dia e o funil Kanban.</p>
            <p>• Abre a conversa no WhatsApp já com o texto preenchido (link oficial wa.me).</p>
            <p>• Copia respostas rápidas e o roteiro do dia da equipe em 1 clique.</p>
          </div>
          <div className="rounded-xl bg-[#FEF3C7] border border-[#FCD34D] p-4 space-y-1.5">
            <h4 className="font-bold text-[#92400E] flex items-center gap-1.5">
              <Info className="w-4 h-4" />
              O que só a API oficial faz (opcional futuro)
            </h4>
            <p>• Disparo 100% automático sem clicar em enviar.</p>
            <p>• Caixa de entrada espelhando todas as mensagens dentro do sistema.</p>
            <p>• A arquitetura já está pronta (interface ProvedorWhatsApp) para conectar depois.</p>
          </div>
        </ZincCard>
      )}
    </div>
  );
};
