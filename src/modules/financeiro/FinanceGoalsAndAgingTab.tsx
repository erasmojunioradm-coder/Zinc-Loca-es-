import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  MessageCircle,
  RefreshCw,
  Target,
  TrendingUp,
} from 'lucide-react';
import { ZincButton, ZincCard } from '../../shared/ui';
import { formatDateBR, type LocalDate } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import {
  buildAgingCsv,
  buildAgingReport,
  buildCollectionWhatsAppMessage,
  buildExecutiveFinanceHtml,
  buildHorizonForecast,
  buildRecurringPayableCandidates,
  computeMonthlyGoalProgress,
} from './financeAdvancedEngine';
import { useFinanceGoalsStore } from './financeGoalsStore';
import { useFinanceStore } from './financeStore';
import type { ComputedPayable, ComputedReceivable } from './types';

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const normalized = digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits;
  const base = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

const GOAL_STATUS_META = {
  batida: { label: 'Meta atingida', bg: '#E7F8EE', color: '#15803D' },
  no_ritmo: { label: 'No ritmo', bg: '#E8EEFC', color: '#163BB8' },
  atencao: { label: 'Atenção', bg: '#FEF3C7', color: '#B45309' },
  risco: { label: 'Abaixo da meta', bg: '#FEE2E2', color: '#B91C1C' },
} as const;

export const FinanceGoalsAndAgingTab: React.FC<{
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  todayIso: LocalDate;
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ receivables, payables, todayIso, actorName, onNotify }) => {
  const company = useAccessStore((s) => s.company);
  const accounts = useFinanceStore((s) => s.accounts);
  const rawPayables = useFinanceStore((s) => s.payables);
  const createPayable = useFinanceStore((s) => s.createPayable);

  const {
    monthlyGoalCentsByMonth,
    defaultMonthlyGoalCents,
    collectionLogs,
    setMonthlyGoalCents,
    markCollectionSent,
  } = useFinanceGoalsStore();

  const [selectedMonth, setSelectedMonth] = useState(todayIso.slice(0, 7));
  const currentGoalCents =
    monthlyGoalCentsByMonth[selectedMonth] ?? defaultMonthlyGoalCents;
  const [goalDraft, setGoalDraft] = useState(
    (currentGoalCents / 100).toFixed(2).replace('.', ',')
  );
  const [showReportPreview, setShowReportPreview] = useState(false);

  const goal = useMemo(
    () =>
      computeMonthlyGoalProgress({
        monthPrefix: selectedMonth,
        metaCents: currentGoalCents,
        receivables,
        todayIso,
      }),
    [selectedMonth, currentGoalCents, receivables, todayIso]
  );

  const aging = useMemo(() => buildAgingReport(receivables), [receivables]);

  const horizons = useMemo(
    () =>
      buildHorizonForecast({
        receivables,
        payables,
        accounts,
        todayIso,
      }),
    [receivables, payables, accounts, todayIso]
  );

  const recurringCandidates = useMemo(
    () => buildRecurringPayableCandidates(rawPayables, selectedMonth),
    [rawPayables, selectedMonth]
  );

  const collectionQueue = useMemo(() => {
    return receivables
      .filter((r) => (r.status === 'atrasado' || r.status === 'vence_hoje') && r.saldoAbertoCents > 0)
      .sort((a, b) => b.diasAtraso - a.diasAtraso || b.saldoAbertoCents - a.saldoAbertoCents);
  }, [receivables]);

  const executiveHtml = useMemo(
    () =>
      buildExecutiveFinanceHtml({
        company,
        monthPrefix: selectedMonth,
        goal,
        aging,
        horizons,
      }),
    [company, selectedMonth, goal, aging, horizons]
  );

  const statusMeta = GOAL_STATUS_META[goal.status];

  const handleSaveGoal = () => {
    const parsed = parseBRLToCents(goalDraft);
    if (parsed === null || parsed < 0) {
      onNotify('Informe um valor válido para a meta mensal.', 'warning');
      return;
    }
    setMonthlyGoalCents(selectedMonth, parsed);
    onNotify(`Meta de ${selectedMonth.slice(5, 7)}/${selectedMonth.slice(0, 4)} atualizada para ${formatBRL(parsed)}.`, 'success');
  };

  const handleMonthChange = (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    const nextGoal = monthlyGoalCentsByMonth[nextMonth] ?? defaultMonthlyGoalCents;
    setGoalDraft((nextGoal / 100).toFixed(2).replace('.', ','));
  };

  const handleSendCollection = (r: ComputedReceivable) => {
    const msg = buildCollectionWhatsAppMessage({ receivable: r, company });
    const url = buildWhatsAppUrl(r.clienteTelefone, msg);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    markCollectionSent(r.id, todayIso, `Cobrança ${r.codigo} via WhatsApp`);
    onNotify(`Mensagem copiada e cobrança registrada para ${r.clienteNome}.`, 'success');
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const handleExportAgingCsv = () => {
    const csv = buildAgingCsv(collectionQueue);
    downloadTextFile(
      `zinc-inadimplencia-${todayIso}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    onNotify('Planilha de inadimplência exportada em CSV seguro.', 'success');
  };

  const handleDownloadExecutiveHtml = () => {
    downloadTextFile(
      `zinc-metas-inadimplencia-${selectedMonth}.html`,
      executiveHtml,
      'text/html;charset=utf-8'
    );
    onNotify('Relatório HTML pronto para impressão/PDF baixado.', 'success');
  };

  const handleGenerateRecurring = (pendingOnly: boolean) => {
    const list = recurringCandidates.filter((c) => !c.alreadyExists);
    if (!pendingOnly || list.length === 0) {
      onNotify('Todas as despesas recorrentes já foram geradas.', 'info');
      return;
    }
    let created = 0;
    try {
      for (const c of list) {
        const src = c.sourcePayable;
        createPayable({
          supplierId: src.supplierId,
          supplierNome: src.supplierNome,
          descricao: src.descricao,
          categoria: src.categoria,
          centroCusto: src.centroCusto,
          vencimento: c.nextDueDate,
          valorCents: src.valorCents,
          recorrencia: src.recorrencia,
          contaId: src.contaId ?? accounts[0]?.id ?? 'acc-banco',
          observacao: src.observacao,
          actorName,
        });
        created += 1;
      }
      onNotify(`${created} despesa(s) recorrente(s) lançada(s) em Contas a pagar.`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar todas as despesas recorrentes.';
      onNotify(created > 0 ? `${created} lançada(s). ${msg}` : msg, 'warning');
    }
  };

  const pendingRecurringCount = recurringCandidates.filter((c) => !c.alreadyExists).length;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 pr-1">
      {/* Linha superior: Meta mensal + Previsão */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ZincCard className="p-4 xl:col-span-2 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E8EEFC] text-[#163BB8] flex items-center justify-center">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-[0.92rem] font-bold text-[#0E1A3B]">Meta Mensal de Faturamento</h2>
                <p className="text-[0.74rem] text-[#526082]">
                  Acompanhe realizado, previsto em aberto e ritmo diário até o fim do mês.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
                className="h-8 rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.76rem] text-[#0E1A3B]"
              />
              <input
                type="text"
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                placeholder="Ex: 35000,00"
                className="h-8 w-28 rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.76rem] text-right tabular-nums text-[#0E1A3B]"
              />
              <ZincButton size="sm" onClick={handleSaveGoal}>
                Salvar meta
              </ZincButton>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[#F3F6FC] border border-[#DCE3F2] p-2.5">
              <span className="text-[0.68rem] text-[#526082] block">Realizado no mês</span>
              <strong className="text-[0.95rem] text-[#15803D] tabular-nums">
                {formatBRL(goal.realizadoCents)}
              </strong>
            </div>
            <div className="rounded-xl bg-[#F3F6FC] border border-[#DCE3F2] p-2.5">
              <span className="text-[0.68rem] text-[#526082] block">A receber no mês</span>
              <strong className="text-[0.95rem] text-[#163BB8] tabular-nums">
                {formatBRL(goal.previstoAbertoCents)}
              </strong>
            </div>
            <div className="rounded-xl bg-[#F3F6FC] border border-[#DCE3F2] p-2.5">
              <span className="text-[0.68rem] text-[#526082] block">Falta para a meta</span>
              <strong className="text-[0.95rem] text-[#0E1A3B] tabular-nums">
                {formatBRL(goal.faltaCents)}
              </strong>
            </div>
            <div className="rounded-xl bg-[#F3F6FC] border border-[#DCE3F2] p-2.5">
              <span className="text-[0.68rem] text-[#526082] block">
                Ritmo/dia ({goal.diasRestantes}d)
              </span>
              <strong className="text-[0.95rem] text-[#0E1A3B] tabular-nums">
                {formatBRL(goal.ritmoDiarioNecessarioCents)}
              </strong>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[0.75rem]">
              <span className="font-semibold text-[#0E1A3B]">
                Atingido: {goal.atingimentoPercent}% · Projeção com abertos: {goal.projecaoPercent}%
              </span>
              <span
                className="px-2 py-0.5 rounded-md text-[0.69rem] font-semibold"
                style={{ background: statusMeta.bg, color: statusMeta.color }}
              >
                {statusMeta.label}
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-[#DCE3F2] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#9BB3F2] transition-all"
                style={{ width: `${Math.min(100, goal.projecaoPercent)}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#163BB8] transition-all"
                style={{ width: `${Math.min(100, goal.atingimentoPercent)}%` }}
              />
            </div>
          </div>
        </ZincCard>

        <ZincCard className="p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#15803D]" />
              <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">Previsão 30 / 60 / 90 dias</h2>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {horizons.map((h) => (
              <div
                key={h.days}
                className="rounded-xl border border-[#DCE3F2] bg-[#F3F6FC] p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[0.76rem] font-semibold text-[#0E1A3B]">{h.label}</div>
                  <div className="text-[0.69rem] text-[#526082] tabular-nums">
                    +{formatBRL(h.entradasPrevistasCents)} / -{formatBRL(h.saidasPrevistasCents)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[0.65rem] text-[#526082]">Saldo acum.</div>
                  <strong
                    className={`text-[0.82rem] tabular-nums ${
                      h.saldoAcumuladoCents >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {formatBRL(h.saldoAcumuladoCents)}
                  </strong>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-auto pt-1">
            <ZincButton
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => setShowReportPreview((v) => !v)}
            >
              <FileText className="w-3.5 h-3.5" />
              {showReportPreview ? 'Ocultar prévia' : 'Prévia PDF'}
            </ZincButton>
            <ZincButton size="sm" className="flex-1" onClick={handleDownloadExecutiveHtml}>
              <Download className="w-3.5 h-3.5" />
              Baixar HTML
            </ZincButton>
          </div>
        </ZincCard>
      </div>

      {showReportPreview && (
        <ZincCard className="p-3">
          <iframe
            title="Prévia do Relatório Financeiro Avançado"
            sandbox=""
            srcDoc={executiveHtml}
            className="w-full h-[380px] rounded-lg border border-[#DCE3F2] bg-white"
          />
        </ZincCard>
      )}

      {/* Régua de Inadimplência (Aging) */}
      <ZincCard className="p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[0.92rem] font-bold text-[#0E1A3B]">
                Régua de Inadimplência — Taxa {aging.delinquencyRatePercent}%
              </h2>
              <p className="text-[0.74rem] text-[#526082]">
                {aging.overdueCount} título(s) atrasado(s) ({formatBRL(aging.totalOverdueCents)}) e {aging.dueTodayCount} vencendo hoje ({formatBRL(aging.dueTodayCents)}).
              </p>
            </div>
          </div>
          <ZincButton variant="secondary" size="sm" onClick={handleExportAgingCsv} disabled={collectionQueue.length === 0}>
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </ZincButton>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {aging.buckets.map((b) => {
            const share =
              aging.totalOverdueCents > 0
                ? Math.round((b.totalCents / aging.totalOverdueCents) * 100)
                : 0;
            return (
              <div
                key={b.id}
                className="rounded-xl p-3 border border-[#DCE3F2] flex flex-col gap-1"
                style={{ background: b.count > 0 ? b.bg : '#F3F6FC' }}
              >
                <span className="text-[0.71rem] font-semibold" style={{ color: b.count > 0 ? b.color : '#526082' }}>
                  {b.label} · {b.count} título(s)
                </span>
                <strong className="text-[0.96rem] tabular-nums text-[#0E1A3B]">
                  {formatBRL(b.totalCents)}
                </strong>
                <span className="text-[0.67rem] text-[#526082]">{share}% dos atrasos</span>
              </div>
            );
          })}
        </div>
      </ZincCard>

      {/* Fila de Cobrança + Recorrências */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 pb-3">
        <ZincCard className="p-4 xl:col-span-2 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">
              Fila de Cobrança Assistida ({collectionQueue.length})
            </h2>
          </div>

          {collectionQueue.length === 0 ? (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#E7F8EE] p-4 flex items-center gap-2 text-[0.8rem] text-[#15803D]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Nenhum título vencendo hoje ou em atraso. Caixa em dia!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[0.76rem] border-collapse">
                <thead>
                  <tr className="text-left text-[#526082] border-b border-[#DCE3F2]">
                    <th className="py-2 pr-2 font-semibold">Cliente / Título</th>
                    <th className="py-2 px-2 font-semibold">Vencimento</th>
                    <th className="py-2 px-2 font-semibold text-right">Atualizado</th>
                    <th className="py-2 pl-2 font-semibold text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {collectionQueue.map((r) => {
                    const log = collectionLogs[r.id];
                    const sentToday = log?.sentAtIso === todayIso;
                    return (
                      <tr key={r.id} className="border-b border-[#F1F5FC] last:border-b-0">
                        <td className="py-2 pr-2">
                          <div className="font-semibold text-[#0E1A3B]">{r.clienteNome}</div>
                          <div className="text-[0.69rem] text-[#526082]">
                            {r.codigo} · {r.descricao}
                          </div>
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <div className="text-[#0E1A3B]">{formatDateBR(r.vencimento)}</div>
                          <div className={`text-[0.68rem] font-semibold ${r.diasAtraso > 0 ? 'text-[#B91C1C]' : 'text-[#B45309]'}`}>
                            {r.diasAtraso > 0 ? `${r.diasAtraso}d atraso` : 'Vence hoje'}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-semibold tabular-nums text-[#0E1A3B] whitespace-nowrap">
                          {formatBRL(r.saldoAbertoCents)}
                        </td>
                        <td className="py-2 pl-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {sentToday && (
                              <span className="text-[0.67rem] font-semibold text-[#15803D]">
                                Enviada hoje
                              </span>
                            )}
                            <ZincButton size="sm" variant="secondary" onClick={() => handleSendCollection(r)}>
                              <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
                              Cobrar
                            </ZincButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ZincCard>

        <ZincCard className="p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-[#163BB8]" />
              <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">Despesas Recorrentes</h2>
            </div>
            <ZincButton
              size="sm"
              disabled={pendingRecurringCount === 0}
              onClick={() => handleGenerateRecurring(true)}
            >
              Gerar ({pendingRecurringCount})
            </ZincButton>
          </div>
          <p className="text-[0.72rem] text-[#526082]">
            Lança o próximo vencimento das contas marcadas como mensal ou semanal sem duplicar registros.
          </p>

          {recurringCandidates.length === 0 ? (
            <div className="rounded-xl bg-[#F3F6FC] border border-[#DCE3F2] p-3 text-[0.75rem] text-[#526082]">
              Nenhuma conta a pagar recorrente cadastrada no momento.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {recurringCandidates.map((c) => (
                <div
                  key={`${c.sourcePayable.id}-${c.nextDueDate}`}
                  className="rounded-xl border border-[#DCE3F2] bg-[#F3F6FC] p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[0.76rem] font-semibold text-[#0E1A3B] truncate">
                      {c.sourcePayable.descricao}
                    </div>
                    <div className="text-[0.68rem] text-[#526082]">
                      Próx.: {formatDateBR(c.nextDueDate)} · {c.sourcePayable.recorrencia}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[0.76rem] font-semibold text-[#0E1A3B] tabular-nums">
                      {formatBRL(c.sourcePayable.valorCents)}
                    </div>
                    <div className={`text-[0.65rem] font-semibold ${c.alreadyExists ? 'text-[#15803D]' : 'text-[#163BB8]'}`}>
                      {c.alreadyExists ? 'Já gerada' : 'Pronta'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ZincCard>
      </div>
    </div>
  );
};
