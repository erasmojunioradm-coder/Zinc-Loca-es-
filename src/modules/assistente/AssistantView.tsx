import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  HelpCircle,
  Search,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NavRouteId } from '../../design/tokens';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincTabs,
} from '../../shared/ui';
import { formatDateBR, todayLocal } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useAccountantStore } from '../financeiro/accountantStore';
import { useFinanceStore } from '../financeiro/financeStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import {
  answerOfflineQuestion,
  buildAssistantSnapshot,
  simulateWhatIfScenario,
} from './assistantEngine';
import { useAssistantStore } from './assistantStore';

const TABS = ['Resumo da Semana', 'Previsão 8–12 Semanas', 'Curva ABC & Simulador'];

const QUICK_QUESTIONS = [
  'Quais orçamentos vão expirar?',
  'Quais peças trazem mais receita?',
  'Quanto tenho a receber em contratos?',
  'Existem devoluções em atraso hoje?',
];

export const AssistantView: React.FC<{
  onNavigateRoute: (route: NavRouteId) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNavigateRoute, onNotify }) => {
  const { horizonWeeks, setHorizonWeeks, dismissedActionIds, dismissAction, resetDismissedActions } =
    useAssistantStore();

  const rentals = useRentalsStore((s) => s.rentals);
  const quotes = useQuotesStore((s) => s.quotes);
  const products = useCatalogStore((s) => s.items);
  const customers = useCustomersStore((s) => s.customers);
  const manualReceivables = useFinanceStore((s) => s.manualReceivables);
  const payables = useFinanceStore((s) => s.payables);
  const closedMonths = useAccountantStore((s) => s.closedMonths);
  const closedCompetencias = useMemo(() => Object.keys(closedMonths), [closedMonths]);

  const [tab, setTab] = useState(TABS[0]);
  const [question, setQuestion] = useState('');
  const [extraTicketPercent, setExtraTicketPercent] = useState(10);
  const [convertQuotesPercent, setConvertQuotesPercent] = useState(40);
  const [extraStockInvestReais, setExtraStockInvestReais] = useState(4500);
  const [extraMonthlyGainReais, setExtraMonthlyGainReais] = useState(1800);

  const [today, setToday] = useState(() => todayLocal());

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = todayLocal();
      setToday((prev) => (prev === current ? prev : current));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const engineInput = useMemo(
    () => ({
      rentals,
      quotes,
      products,
      customers,
      manualReceivables,
      payables,
      closedCompetencias,
    }),
    [rentals, quotes, products, customers, manualReceivables, payables, closedCompetencias]
  );

  const snapshot = useMemo(
    () => buildAssistantSnapshot(engineInput, horizonWeeks, today),
    [engineInput, horizonWeeks, today]
  );

  const visibleActions = useMemo(
    () => snapshot.actions.filter((a) => !dismissedActionIds.includes(a.id)),
    [snapshot.actions, dismissedActionIds]
  );

  const answer = useMemo(
    () => (question.trim() ? answerOfflineQuestion(question, engineInput, today) : null),
    [question, engineInput, today]
  );

  const simResult = useMemo(
    () =>
      simulateWhatIfScenario(snapshot, {
        extraTicketPercent,
        convertQuotesPercent,
        extraInventoryInvestCents: Math.round((Number(extraStockInvestReais) || 0) * 100),
        projectedMonthlyGainFromStockCents: Math.round((Number(extraMonthlyGainReais) || 0) * 100),
      }),
    [snapshot, extraTicketPercent, convertQuotesPercent, extraStockInvestReais, extraMonthlyGainReais]
  );

  const chartData = useMemo(
    () =>
      snapshot.forecast.map((w) => ({
        semana: w.label,
        Confirmado: Number((w.confirmedRevenueCents / 100).toFixed(2)),
        Projetado: Number((Math.max(0, w.totalProjectedCents - w.confirmedRevenueCents) / 100).toFixed(2)),
      })),
    [snapshot.forecast]
  );

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#F1F5FC] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 bg-white border-b border-[#DCE3F2] flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-[1.125rem] font-bold text-[#0E1A3B] tracking-tight">
            Assistente Inteligente Offline
          </h1>
          <p className="text-[0.76rem] text-[#526082] tabular-nums">
            <span>Baseado em {snapshot.activeRentalsCount} locações</span>
            <span className="mx-1.5 text-[#94A3B8]">·</span>
            <span>Horizonte {horizonWeeks} semanas</span>
            <span className="mx-1.5 text-[#94A3B8]">·</span>
            <span>Processamento local sem internet</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5FC] rounded-lg border border-[#DCE3F2]">
            {([8, 10, 12] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setHorizonWeeks(w)}
                className={`px-3 py-1 text-[0.74rem] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  horizonWeeks === w
                    ? 'bg-white text-[#163BB8] shadow-sm'
                    : 'text-[#526082] hover:text-[#0E1A3B]'
                }`}
              >
                {w} semanas
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-6 pt-3 bg-white border-b border-[#DCE3F2] shrink-0">
        <ZincTabs tabs={TABS} activeTab={tab} onChange={setTab} />
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <ZincCard className="p-4">
            <p className="text-[0.72rem] text-[#526082]">Confirmado na semana</p>
            <p className="text-[1.25rem] font-bold text-[#0E1A3B] font-mono tabular-nums mt-1">
              {formatBRL(snapshot.weeklyBookedCents)}
            </p>
          </ZincCard>
          <ZincCard className="p-4">
            <p className="text-[0.72rem] text-[#526082]">Orçamentos em aberto</p>
            <p className="text-[1.25rem] font-bold text-[#0E1A3B] font-mono tabular-nums mt-1">
              {formatBRL(snapshot.openQuotesCents)}
            </p>
          </ZincCard>
          <ZincCard className="p-4">
            <p className="text-[0.72rem] text-[#526082]">Projeção {horizonWeeks} semanas</p>
            <p className="text-[1.25rem] font-bold text-[#163BB8] font-mono tabular-nums mt-1">
              {formatBRL(snapshot.totalForecastCents)}
            </p>
          </ZincCard>
          <ZincCard className="p-4">
            <p className="text-[0.72rem] text-[#526082]">Semana de pico prevista</p>
            <p className="text-[1.05rem] font-bold text-[#0E1A3B] font-mono tabular-nums mt-1">
              {snapshot.peakWeek ? `${snapshot.peakWeek.label} · ${formatBRL(snapshot.peakWeek.totalProjectedCents)}` : '—'}
            </p>
          </ZincCard>
        </div>

        {tab === TABS[0] && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Actionable Weekly Priorities */}
            <ZincCard className="lg:col-span-7 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">
                    Prioridades da semana
                  </h2>
                  <p className="text-[0.74rem] text-[#526082]">
                    Diagnóstico automático dos contratos, devoluções, orçamentos e caixa.
                  </p>
                </div>
                {dismissedActionIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      resetDismissedActions();
                      onNotify('Avisos da semana restaurados.', 'info');
                    }}
                    className="text-[0.72rem] text-[#163BB8] hover:underline cursor-pointer"
                  >
                    Restaurar ocultos
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E2E8F0] border border-[#DCE3F2] rounded-xl overflow-hidden">
                {visibleActions.length === 0 ? (
                  <div className="p-6 text-center text-[0.8rem] text-[#526082]">
                    Todos os alertas foram revisados.
                  </div>
                ) : (
                  visibleActions.map((act) => (
                    <div key={act.id} className="p-4 bg-white flex items-start justify-between gap-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[0.74rem] text-[#526082]">
                          <span
                            className={`font-semibold ${
                              act.priority === 'alta'
                                ? 'text-[#DC2626]'
                                : act.priority === 'media'
                                  ? 'text-[#B45309]'
                                  : 'text-[#15803D]'
                            }`}
                          >
                            {act.priority === 'alta'
                              ? 'Prioridade alta'
                              : act.priority === 'media'
                                ? 'Atenção'
                                : 'Oportunidade'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{act.impactText}</span>
                        </div>
                        <p className="text-[0.86rem] font-bold text-[#0E1A3B]">{act.title}</p>
                        <p className="text-[0.76rem] text-[#526082]">{act.detail}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <ZincButton
                          variant="secondary"
                          size="sm"
                          onClick={() => onNavigateRoute(act.route)}
                        >
                          Abrir
                          <ArrowRight className="w-3.5 h-3.5" />
                        </ZincButton>
                        <button
                          type="button"
                          onClick={() => dismissAction(act.id)}
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-[#15803D] hover:bg-[#F0FDF4] cursor-pointer"
                          title="Marcar como revisado"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ZincCard>

            {/* Offline Natural Query Box */}
            <ZincCard className="lg:col-span-5 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#163BB8]" />
                <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">Consulta rápida offline</h2>
              </div>
              <p className="text-[0.75rem] text-[#526082]">
                Pergunte sobre faturamento, orçamentos vencendo, peças campeãs ou devoluções atrasadas.
              </p>

              <div className="relative">
                <Search className="w-4 h-4 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
                <ZincInput
                  className="pl-9"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ex.: Quais orçamentos vão expirar?"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_QUESTIONS.map((qq) => (
                  <button
                    key={qq}
                    type="button"
                    onClick={() => setQuestion(qq)}
                    className="px-2.5 py-1 rounded-lg border border-[#DCE3F2] bg-[#F8FAFF] hover:border-[#163BB8] text-[0.72rem] text-[#0E1A3B] cursor-pointer"
                  >
                    {qq}
                  </button>
                ))}
              </div>

              {answer && (
                <div className="p-4 rounded-xl bg-[#F8FAFF] border border-[#DCE3F2] space-y-2">
                  <p className="text-[0.84rem] font-bold text-[#0E1A3B]">{answer.headline}</p>
                  <ul className="space-y-1 text-[0.76rem] text-[#526082]">
                    {answer.details.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                  {answer.suggestedRoute && answer.suggestedRouteLabel && (
                    <div className="pt-1">
                      <ZincButton
                        variant="secondary"
                        size="sm"
                        onClick={() => onNavigateRoute(answer.suggestedRoute!)}
                      >
                        {answer.suggestedRouteLabel}
                      </ZincButton>
                    </div>
                  )}
                </div>
              )}
            </ZincCard>
          </div>
        )}

        {tab === TABS[1] && (
          <div className="space-y-5">
            <ZincCard className="p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <CalendarRange className="w-4 h-4 text-[#163BB8]" />
                  <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">
                    Previsão Sazonal ({horizonWeeks} semanas)
                  </h2>
                </div>
                <span className="text-[0.74rem] text-[#526082] tabular-nums">
                  Confirmado: {formatBRL(snapshot.totalConfirmedCents)} · Total projetado: {formatBRL(snapshot.totalForecastCents)}
                </span>
              </div>

              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="semana" tick={{ fontSize: 11, fill: '#526082' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#526082' }} />
                    <Tooltip />
                    <Bar dataKey="Confirmado" stackId="a" fill="#163BB8" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="Projetado" stackId="a" fill="#93C5FD" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ZincCard>

            <ZincCard className="p-5 overflow-x-auto">
              <table className="w-full text-[0.78rem]">
                <thead>
                  <tr className="border-b border-[#DCE3F2] text-left text-[#526082]">
                    <th className="py-2 pr-3">Semana</th>
                    <th className="py-2 px-3">Período</th>
                    <th className="py-2 px-3 text-right">Locações</th>
                    <th className="py-2 px-3 text-right">Confirmado</th>
                    <th className="py-2 px-3 text-right">Orçamentos pond.</th>
                    <th className="py-2 px-3 text-right">Projeção Total</th>
                    <th className="py-2 pl-3">Demanda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5FC]">
                  {snapshot.forecast.map((w) => (
                    <tr key={w.weekIndex} className="hover:bg-[#F8FAFF]">
                      <td className="py-2 pr-3 font-semibold text-[#0E1A3B] tabular-nums">
                        Sem {w.weekIndex}
                      </td>
                      <td className="py-2 px-3 text-[#526082] tabular-nums">
                        {formatDateBR(w.startDate)} a {formatDateBR(w.endDate)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{w.bookedRentalsCount}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {formatBRL(w.confirmedRevenueCents)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#526082]">
                        {formatBRL(w.pipelineProjectedCents)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#163BB8]">
                        {formatBRL(w.totalProjectedCents)}
                      </td>
                      <td className="py-2 pl-3">
                        <span
                          className={`text-[0.73rem] font-semibold ${
                            w.demandLevel === 'pico'
                              ? 'text-[#DC2626]'
                              : w.demandLevel === 'alta'
                                ? 'text-[#B45309]'
                                : w.demandLevel === 'baixa'
                                  ? 'text-[#64748B]'
                                  : 'text-[#15803D]'
                          }`}
                        >
                          {w.demandLevel === 'pico'
                            ? 'Pico'
                            : w.demandLevel === 'alta'
                              ? 'Alta'
                              : w.demandLevel === 'baixa'
                                ? 'Baixa'
                                : 'Normal'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ZincCard>
          </div>
        )}

        {tab === TABS[2] && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Curva ABC */}
            <ZincCard className="lg:col-span-7 p-5 space-y-3 overflow-x-auto">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#163BB8]" />
                <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">
                  Curva ABC de Acervo
                </h2>
              </div>
              <table className="w-full text-[0.76rem]">
                <thead>
                  <tr className="border-b border-[#DCE3F2] text-left text-[#526082]">
                    <th className="py-2 pr-2">Classe</th>
                    <th className="py-2 px-2">Produto</th>
                    <th className="py-2 px-2 text-right">Qtd locada</th>
                    <th className="py-2 px-2 text-right">Receita</th>
                    <th className="py-2 pl-2">Recomendação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5FC]">
                  {snapshot.abcCatalog.slice(0, 15).map((item) => (
                    <tr key={item.productId} className="hover:bg-[#F8FAFF]">
                      <td className="py-2 pr-2 font-mono font-bold text-[#163BB8]">
                        {item.abcClass}
                      </td>
                      <td className="py-2 px-2">
                        <p className="font-semibold text-[#0E1A3B]">{item.nome}</p>
                        <p className="text-[0.68rem] text-[#64748B] font-mono tabular-nums">
                          {item.codigo} · Estoque: {item.estoqueTotal} un.
                        </p>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {item.totalUnitsRented}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold">
                        {formatBRL(item.revenueCents)}
                      </td>
                      <td className="py-2 pl-2 text-[#526082]">{item.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ZincCard>

            {/* Simulador E se? */}
            <ZincCard className="lg:col-span-5 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#163BB8]" />
                <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">Simulador “E se?” (4 semanas)</h2>
              </div>

              <div className="space-y-3 text-[0.76rem]">
                <div>
                  <label className="block font-semibold text-[#526082] mb-1">
                    Variação no ticket médio ({extraTicketPercent >= 0 ? '+' : ''}{extraTicketPercent}%)
                  </label>
                  <ZincInput
                    type="number"
                    min={-30}
                    max={80}
                    value={extraTicketPercent}
                    onChange={(e) => setExtraTicketPercent(Number(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#526082] mb-1">
                    Conversão extra dos orçamentos em aberto (%)
                  </label>
                  <ZincInput
                    type="number"
                    min={0}
                    max={100}
                    value={convertQuotesPercent}
                    onChange={(e) => setConvertQuotesPercent(Number(e.target.value) || 0)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-[#526082] mb-1">
                      Compra de acervo (R$)
                    </label>
                    <ZincInput
                      type="number"
                      min={0}
                      value={extraStockInvestReais}
                      onChange={(e) => setExtraStockInvestReais(Number(e.target.value) || 0)}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#526082] mb-1">
                      Receita mensal extra (R$)
                    </label>
                    <ZincInput
                      type="number"
                      min={0}
                      value={extraMonthlyGainReais}
                      onChange={(e) => setExtraMonthlyGainReais(Number(e.target.value) || 0)}
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFF] border border-[#DCE3F2] space-y-2">
                <div className="flex items-center gap-2 text-[#163BB8] font-bold text-[0.84rem]">
                  <TrendingUp className="w-4 h-4" />
                  Resultado simulado
                </div>
                <div className="grid grid-cols-2 gap-2 text-[0.76rem]">
                  <div>
                    <p className="text-[#526082]">Base 4 semanas</p>
                    <p className="font-mono tabular-nums font-bold text-[#0E1A3B]">
                      {formatBRL(simResult.baselineNext4WeeksCents)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#526082]">Cenário simulado</p>
                    <p className="font-mono tabular-nums font-bold text-[#163BB8]">
                      {formatBRL(simResult.projectedNext4WeeksCents)}
                    </p>
                  </div>
                </div>
                <p className="text-[0.75rem] text-[#0E1A3B] pt-1">{simResult.summary}</p>
              </div>
            </ZincCard>
          </div>
        )}
      </div>
    </div>
  );
};
