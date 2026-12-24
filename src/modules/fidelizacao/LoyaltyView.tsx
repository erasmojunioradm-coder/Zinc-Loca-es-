import React, { useMemo, useState } from 'react';
import {
  Award,
  Download,
  FileText,
  Heart,
  MessageCircle,
  Plus,
  Printer,
  Star,
  Ticket,
  UserPlus,
} from 'lucide-react';
import { ZincButton, ZincCard, ZincTabs } from '../../shared/ui';
import { formatDateBR, todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { downloadHtmlDocument, printHtmlDocument } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import {
  buildLoyaltyCsv,
  buildLoyaltyReportHtml,
  buildNpsWhatsAppMessage,
  buildReactivationWhatsAppMessage,
  computeCustomerLoyaltyBalances,
  computeNpsSummary,
  findInactiveCustomersForReactivation,
  findPostEventPendingSurveys,
} from './loyaltyEngine';
import { useLoyaltyStore } from './loyaltyStore';
import type { CouponKind } from './types';

const LOYALTY_TABS = ['Pós-evento & NPS', 'Cashback & Níveis', 'Cupons & Regras'];

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits;
  const base = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

const TIER_META = {
  Bronze: { bg: '#F3F4F6', color: '#4B5563' },
  Prata: { bg: '#E5E7EB', color: '#374151' },
  Ouro: { bg: '#FEF3C7', color: '#B45309' },
  Diamante: { bg: '#E8EEFC', color: '#163BB8' },
} as const;

export const LoyaltyView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const todayIso = todayLocal();
  const [activeTab, setActiveTab] = useState('Pós-evento & NPS');
  const [showReportPreview, setShowReportPreview] = useState(false);

  const company = useAccessStore((s) => s.company);
  const customers = useCustomersStore((s) => s.customers);
  const rentals = useRentalsStore((s) => s.rentals);
  const {
    rules,
    surveys,
    adjustments,
    coupons,
    updateRules,
    recordSurveySent,
    saveSurveyResponse,
    addAdjustment,
    addCoupon,
    toggleCouponActive,
  } = useLoyaltyStore();

  // Estado para registrar resposta NPS
  const [editingSurveyId, setEditingSurveyId] = useState<string | null>(null);
  const [ratingDraft, setRatingDraft] = useState(10);
  const [commentDraft, setCommentDraft] = useState('');

  // Estado para novo cupom
  const [couponCode, setCouponCode] = useState('');
  const [couponDesc, setCouponDesc] = useState('');
  const [couponKind, setCouponKind] = useState<CouponKind>('percentual');
  const [couponValueText, setCouponValueText] = useState('10');
  const [couponMinText, setCouponMinText] = useState('300,00');
  const [couponExpiry, setCouponExpiry] = useState('2027-12-31');

  // Estado para regras
  const [cashbackDraft, setCashbackDraft] = useState(String(rules.cashbackPercent));
  const [inactiveDaysDraft, setInactiveDaysDraft] = useState(String(rules.inactiveDaysThreshold));
  const [referralDraft, setReferralDraft] = useState((rules.referralBonusCents / 100).toFixed(2).replace('.', ','));

  const nps = useMemo(() => computeNpsSummary(surveys), [surveys]);
  const pendingPostEvents = useMemo(
    () => findPostEventPendingSurveys({ rentals, surveys, customers }),
    [rentals, surveys, customers]
  );
  const balances = useMemo(
    () => computeCustomerLoyaltyBalances({ customers, rentals, adjustments, rules }),
    [customers, rentals, adjustments, rules]
  );
  const inactiveCustomers = useMemo(
    () =>
      findInactiveCustomersForReactivation({
        customers,
        thresholdDays: rules.inactiveDaysThreshold,
        todayIso,
      }),
    [customers, rules.inactiveDaysThreshold, todayIso]
  );

  const reportHtml = useMemo(
    () => buildLoyaltyReportHtml({ company, nps, balances, todayIso }),
    [company, nps, balances, todayIso]
  );

  const activeCouponCode = coupons.find((c) => c.ativo)?.codigo;

  const handleSendNps = (rental: (typeof rentals)[number]) => {
    const msg = buildNpsWhatsAppMessage({ rental, company });
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    recordSurveySent({
      rentalId: rental.id,
      rentalNumero: rental.numero,
      clienteId: rental.clienteId,
      clienteNome: rental.clienteNome,
      clienteTelefone: rental.clienteTelefone,
    });
    const url = buildWhatsAppUrl(rental.clienteTelefone, msg);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    onNotify(`Pesquisa NPS registrada e pronta no WhatsApp para ${rental.clienteNome}.`, 'success');
  };

  const handleSaveNpsReply = (surveyId: string) => {
    saveSurveyResponse(surveyId, ratingDraft, commentDraft, todayIso);
    setEditingSurveyId(null);
    setCommentDraft('');
    onNotify('Resposta NPS registrada!', 'success');
  };

  const handleReactivate = (customer: (typeof customers)[number]) => {
    const bal = balances.find((b) => b.clienteId === customer.id)?.saldoDisponivelCents ?? 0;
    const msg = buildReactivationWhatsAppMessage({
      customer,
      balanceCents: bal,
      company,
      couponCode: activeCouponCode,
    });
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    const a = document.createElement('a');
    a.href = buildWhatsAppUrl(customer.telefone, msg);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    onNotify(`Mensagem de reativação pronta para ${customer.nome}.`, 'success');
  };

  const handleAddCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) {
      onNotify('Informe o código do cupom.', 'warning');
      return;
    }
    const value =
      couponKind === 'percentual'
        ? Math.max(1, Math.min(50, Number(couponValueText.replace(',', '.')) || 0))
        : Math.max(100, parseBRLToCents(couponValueText) ?? 0);
    addCoupon({
      codigo: code,
      descricao: couponDesc.trim() || `Cupom ${code}`,
      tipo: couponKind,
      valor: value,
      valorMinimoCents: Math.max(0, parseBRLToCents(couponMinText) ?? 0),
      limiteUsos: 0,
      validade: couponExpiry,
      ativo: true,
    });
    setCouponCode('');
    setCouponDesc('');
    onNotify(`Cupom ${code} criado com sucesso.`, 'success');
  };

  const handleSaveRules = () => {
    updateRules({
      cashbackPercent: Number(cashbackDraft.replace(',', '.')) || 0,
      inactiveDaysThreshold: Number(inactiveDaysDraft) || 90,
      referralBonusCents: Math.max(0, parseBRLToCents(referralDraft) ?? 0),
    });
    onNotify('Regras de fidelização atualizadas.', 'success');
  };

  const handleExportCsv = () => {
    downloadTextFile(
      `zinc-fidelizacao-${todayIso}.csv`,
      buildLoyaltyCsv(balances),
      'text/csv;charset=utf-8'
    );
    onNotify('Planilha de fidelização exportada em CSV seguro.', 'success');
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#FCE7F3] border border-[#FBCFE8] flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5 text-[#B0185A]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">Pós-Evento & Fidelização</h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Pesquisa NPS pós-evento, cashback automático, níveis VIP, reativação de inativos e cupons.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ZincButton variant="secondary" size="sm" onClick={() => setShowReportPreview((v) => !v)}>
            <FileText className="w-3.5 h-3.5" />
            {showReportPreview ? 'Ocultar PDF' : 'Relatório PDF'}
          </ZincButton>
          <ZincButton size="sm" onClick={handleExportCsv}>
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </ZincButton>
        </div>
      </div>

      <div className="shrink-0">
        <ZincTabs tabs={LOYALTY_TABS} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {showReportPreview && (
        <ZincCard className="p-3 shrink-0 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-[0.82rem] text-[#0E1A3B]">
              Prévia — Relatório NPS &amp; Fidelização
            </strong>
            <div className="flex items-center gap-2">
              <ZincButton
                size="sm"
                variant="gold"
                onClick={() => {
                  const ok = printHtmlDocument(
                    reportHtml,
                    'Relatorio_NPS_Fidelizacao',
                    'a4-portrait'
                  );
                  onNotify(
                    ok
                      ? 'Abrindo impressão do relatório de fidelização...'
                      : 'Use Baixar HTML para imprimir externamente.',
                    ok ? 'info' : 'warning'
                  );
                }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir / PDF
              </ZincButton>
              <ZincButton
                size="sm"
                variant="outline"
                onClick={() => {
                  downloadHtmlDocument(reportHtml, 'relatorio-nps-fidelizacao.html');
                  onNotify('Relatório HTML salvo.', 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" />
                Baixar HTML
              </ZincButton>
            </div>
          </div>
          <iframe
            title="Relatório NPS & Fidelização"
            sandbox=""
            srcDoc={reportHtml}
            className="w-full h-[300px] rounded-lg border border-[#DCE3F2] bg-white"
          />
        </ZincCard>
      )}

      {activeTab === 'Pós-evento & NPS' && (
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 pr-1 pb-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <ZincCard className="p-3.5">
              <span className="text-[0.7rem] text-[#526082]">NPS Score</span>
              <strong className="block text-[1.4rem] text-[#163BB8] tabular-nums">{nps.npsScore}</strong>
            </ZincCard>
            <ZincCard className="p-3.5">
              <span className="text-[0.7rem] text-[#526082]">Nota média (0–10)</span>
              <strong className="block text-[1.4rem] text-[#0E1A3B] tabular-nums inline-flex items-center gap-1">
                <Star className="w-4 h-4 text-[#DFBC72] fill-[#DFBC72]" />
                {nps.averageRating}
              </strong>
            </ZincCard>
            <ZincCard className="p-3.5">
              <span className="text-[0.7rem] text-[#526082]">Promotores (9–10)</span>
              <strong className="block text-[1.4rem] text-[#15803D] tabular-nums">{nps.promoters}</strong>
            </ZincCard>
            <ZincCard className="p-3.5">
              <span className="text-[0.7rem] text-[#526082]">Detratores (0–6)</span>
              <strong className="block text-[1.4rem] text-[#DC2626] tabular-nums">{nps.detractors}</strong>
            </ZincCard>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            <ZincCard className="p-4 flex flex-col gap-2.5">
              <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">
                Eventos concluídos aguardando NPS ({pendingPostEvents.length})
              </h2>
              {pendingPostEvents.length === 0 ? (
                <p className="text-[0.78rem] text-[#526082]">
                  Todos os eventos finalizados já receberam acompanhamento pós-evento.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {pendingPostEvents.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-[#DCE3F2] bg-[#F3F6FC] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[0.8rem] font-semibold text-[#0E1A3B] truncate">
                          {r.clienteNome} · {r.numero}
                        </div>
                        <div className="text-[0.7rem] text-[#526082]">
                          Devolvido em {formatDateBR(r.dataDevolucaoPrevista)} · {formatBRL(r.totalCents)}
                        </div>
                      </div>
                      <ZincButton size="sm" variant="secondary" onClick={() => handleSendNps(r)}>
                        <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
                        Enviar NPS
                      </ZincButton>
                    </div>
                  ))}
                </div>
              )}
            </ZincCard>

            <ZincCard className="p-4 flex flex-col gap-2.5">
              <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">
                Pesquisas enviadas ({surveys.length})
              </h2>
              {surveys.length === 0 ? (
                <p className="text-[0.78rem] text-[#526082]">
                  Envie uma pesquisa pós-evento para começar a medir seu NPS real.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {surveys.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-[#DCE3F2] bg-[#F3F6FC] p-3 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[0.79rem] font-semibold text-[#0E1A3B]">
                            {s.clienteNome} · {s.rentalNumero}
                          </div>
                          <div className="text-[0.68rem] text-[#526082]">
                            Enviada em {formatDateBR(s.dataEnvio)}
                          </div>
                        </div>
                        {typeof s.nota === 'number' ? (
                          <span className="px-2 py-0.5 rounded-md bg-[#E8EEFC] text-[#163BB8] text-[0.75rem] font-bold">
                            Nota {s.nota}/10
                          </span>
                        ) : (
                          <ZincButton
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setEditingSurveyId(s.id);
                              setRatingDraft(10);
                              setCommentDraft('');
                            }}
                          >
                            Registrar nota
                          </ZincButton>
                        )}
                      </div>
                      {s.comentario && (
                        <p className="text-[0.72rem] text-[#2E3D66] italic">"{s.comentario}"</p>
                      )}
                      {editingSurveyId === s.id && (
                        <div className="flex items-center gap-2 pt-1 flex-wrap">
                          <select
                            value={ratingDraft}
                            onChange={(e) => setRatingDraft(Number(e.target.value))}
                            className="h-8 rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.75rem]"
                          >
                            {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((n) => (
                              <option key={n} value={n}>
                                Nota {n}
                              </option>
                            ))}
                          </select>
                          <input
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            placeholder="Feedback do cliente"
                            className="h-8 flex-1 min-w-[140px] rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.75rem]"
                          />
                          <ZincButton size="sm" onClick={() => handleSaveNpsReply(s.id)}>
                            Salvar
                          </ZincButton>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </ZincCard>
          </div>

          <ZincCard className="p-4 flex flex-col gap-2.5">
            <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">
              Reativação de clientes inativos (+{rules.inactiveDaysThreshold} dias) — {inactiveCustomers.length}
            </h2>
            {inactiveCustomers.length === 0 ? (
              <p className="text-[0.78rem] text-[#526082]">
                Nenhum cliente elegível inativo acima de {rules.inactiveDaysThreshold} dias.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {inactiveCustomers.slice(0, 8).map(({ customer, diasInativo }) => (
                  <div
                    key={customer.id}
                    className="rounded-xl border border-[#DCE3F2] bg-[#F3F6FC] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[0.78rem] font-semibold text-[#0E1A3B] truncate">
                        {customer.nome}
                      </div>
                      <div className="text-[0.69rem] text-[#526082]">
                        {diasInativo} dias sem locar · Última: {customer.ultimaLocacaoData ? formatDateBR(customer.ultimaLocacaoData) : '—'}
                      </div>
                    </div>
                    <ZincButton size="sm" variant="secondary" onClick={() => handleReactivate(customer)}>
                      <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
                      Reativar
                    </ZincButton>
                  </div>
                ))}
              </div>
            )}
          </ZincCard>
        </div>
      )}

      {activeTab === 'Cashback & Níveis' && (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 pb-3">
          <ZincCard className="p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#163BB8]" />
              <h2 className="text-[0.92rem] font-bold text-[#0E1A3B]">
                Ranking de Fidelidade e Cashback ({rules.cashbackPercent}% sobre locações concluídas)
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[0.76rem] border-collapse">
                <thead>
                  <tr className="text-left text-[#526082] border-b border-[#DCE3F2]">
                    <th className="py-2 pr-2 font-semibold">Cliente</th>
                    <th className="py-2 px-2 font-semibold">Nível</th>
                    <th className="py-2 px-2 font-semibold text-right">Locações</th>
                    <th className="py-2 px-2 font-semibold text-right">Total gasto</th>
                    <th className="py-2 px-2 font-semibold text-right">Saldo disponível</th>
                    <th className="py-2 pl-2 font-semibold text-right">Ações rápidas</th>
                  </tr>
                </thead>
                <tbody>
                  {balances.map((b) => {
                    const tm = TIER_META[b.nivel];
                    return (
                      <tr key={b.clienteId} className="border-b border-[#F1F5FC] last:border-b-0">
                        <td className="py-2 pr-2 font-semibold text-[#0E1A3B]">{b.clienteNome}</td>
                        <td className="py-2 px-2">
                          <span
                            className="px-2 py-0.5 rounded-md text-[0.68rem] font-semibold"
                            style={{ background: tm.bg, color: tm.color }}
                          >
                            {b.nivel}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums">{b.locacoesElegiveis}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatBRL(b.totalGastoElegivelCents)}</td>
                        <td className="py-2 px-2 text-right font-bold tabular-nums text-[#15803D]">
                          {formatBRL(b.saldoDisponivelCents)}
                        </td>
                        <td className="py-2 pl-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <ZincButton
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                addAdjustment({
                                  clienteId: b.clienteId,
                                  tipo: 'indicacao',
                                  valorCents: rules.referralBonusCents,
                                  motivo: 'Bônus por indicação de cliente',
                                });
                                onNotify(`Bônus de indicação (+${formatBRL(rules.referralBonusCents)}) creditado.`, 'success');
                              }}
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Indicação
                            </ZincButton>
                            <ZincButton
                              size="sm"
                              variant="secondary"
                              disabled={b.saldoDisponivelCents <= 0}
                              onClick={() => {
                                addAdjustment({
                                  clienteId: b.clienteId,
                                  tipo: 'resgate',
                                  valorCents: b.saldoDisponivelCents,
                                  motivo: 'Resgate em nova locação',
                                });
                                onNotify(`Saldo de ${formatBRL(b.saldoDisponivelCents)} resgatado para ${b.clienteNome}.`, 'info');
                              }}
                            >
                              Resgatar
                            </ZincButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ZincCard>
        </div>
      )}

      {activeTab === 'Cupons & Regras' && (
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 xl:grid-cols-2 gap-3 pr-1 pb-3 items-start">
          <ZincCard className="p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Ticket className="w-4 h-4 text-[#163BB8]" />
              <h2 className="text-[0.92rem] font-bold text-[#0E1A3B]">Cupons de Desconto</h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Código (ex: NOIVA10)"
                className="h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
              />
              <select
                value={couponKind}
                onChange={(e) => setCouponKind(e.target.value as CouponKind)}
                className="h-9 rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.78rem]"
              >
                <option value="percentual">Percentual (%)</option>
                <option value="valor_fixo">Valor fixo (R$)</option>
              </select>
              <input
                value={couponValueText}
                onChange={(e) => setCouponValueText(e.target.value)}
                placeholder={couponKind === 'percentual' ? 'Ex: 10' : 'Ex: 50,00'}
                className="h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
              />
              <input
                value={couponMinText}
                onChange={(e) => setCouponMinText(e.target.value)}
                placeholder="Mínimo (R$)"
                className="h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
              />
              <input
                value={couponDesc}
                onChange={(e) => setCouponDesc(e.target.value)}
                placeholder="Descrição curta"
                className="h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
              />
              <input
                type="date"
                value={couponExpiry}
                onChange={(e) => setCouponExpiry(e.target.value)}
                className="h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
              />
            </div>

            <ZincButton size="sm" onClick={handleAddCoupon} className="self-start">
              <Plus className="w-3.5 h-3.5" />
              Criar cupom
            </ZincButton>

            <div className="flex flex-col gap-2 pt-1">
              {coupons.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#DCE3F2] bg-[#F3F6FC] p-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <strong className="text-[0.82rem] text-[#0E1A3B]">{c.codigo}</strong>
                    <span className="ml-2 text-[0.7rem] text-[#163BB8] font-semibold">
                      {c.tipo === 'percentual' ? `${c.valor}% OFF` : `${formatBRL(c.valor)} OFF`}
                    </span>
                    <div className="text-[0.68rem] text-[#526082]">
                      Mín.: {formatBRL(c.valorMinimoCents)} · Validade: {formatDateBR(c.validade)} · Usos: {c.usosRealizados}
                    </div>
                  </div>
                  <ZincButton size="sm" variant="secondary" onClick={() => toggleCouponActive(c.id)}>
                    {c.ativo ? 'Desativar' : 'Ativar'}
                  </ZincButton>
                </div>
              ))}
            </div>
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-3">
            <h2 className="text-[0.92rem] font-bold text-[#0E1A3B]">Regras de Cashback e Reativação</h2>
            <div className="grid grid-cols-1 gap-2.5">
              <label className="text-[0.74rem] text-[#2E3D66]">
                Percentual de cashback sobre locações concluídas (%)
                <input
                  value={cashbackDraft}
                  onChange={(e) => setCashbackDraft(e.target.value)}
                  className="mt-1 w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.8rem]"
                />
              </label>
              <label className="text-[0.74rem] text-[#2E3D66]">
                Dias sem locar para considerar cliente inativo
                <input
                  type="number"
                  min={15}
                  value={inactiveDaysDraft}
                  onChange={(e) => setInactiveDaysDraft(e.target.value)}
                  className="mt-1 w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.8rem]"
                />
              </label>
              <label className="text-[0.74rem] text-[#2E3D66]">
                Bônus fixo por indicação concluída (R$)
                <input
                  value={referralDraft}
                  onChange={(e) => setReferralDraft(e.target.value)}
                  className="mt-1 w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.8rem]"
                />
              </label>
            </div>
            <ZincButton size="sm" onClick={handleSaveRules} className="self-start">
              Salvar regras
            </ZincButton>
          </ZincCard>
        </div>
      )}
    </div>
  );
};
