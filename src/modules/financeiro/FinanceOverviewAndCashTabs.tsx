import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Plus,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincPagination,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { formatBRL, parseBRLToCents, roundHalfUp } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { usePdvStore } from '../pdv/pdvStore';
import {
  buildCashFlowSeries,
  computeAccountBalanceCents,
  computeMonthlyDre,
} from './financeCalculations';
import { computeSellerCommissions, useFinanceStore } from './financeStore';
import type {
  ComputedPayable,
  ComputedReceivable,
  FinancialAccountKind,
} from './types';

function formatDateBr(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/* ==========================================================================
   1) ABA RESUMO
   ========================================================================== */
export const FinanceSummaryTab: React.FC<{
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  todayIso: string;
  onJumpTab: (tab: string) => void;
}> = ({ receivables, payables, todayIso, onJumpTab }) => {
  const accounts = useFinanceStore((s) => s.accounts);
  const deposits = useFinanceStore((s) => s.deposits);
  const sales = usePdvStore((s) => s.sales);

  const currentMonth = todayIso.slice(0, 7);
  const prevMonthDate = new Date(`${todayIso}T12:00:00`);
  prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
  const prevMonth = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

  const metrics = useMemo(() => {
    const recMonth = receivables
      .filter((r) => r.status !== 'estornado' && (r.dataPagamento ?? r.vencimento).startsWith(currentMonth))
      .reduce((s, r) => s + r.valorPagoCents, 0);
    const pdvDirectMonth = sales
      .filter((s) => s.status === 'concluida')
      .reduce(
        (s, sale) =>
          s +
          sale.pagamentos
            .filter((p) => p.metodo !== 'crediario')
            .reduce((ps, p) => ps + p.valorCents, 0),
        0
      );
    const totalReceitasMes = recMonth + pdvDirectMonth;

    const prevRecMonth = receivables
      .filter((r) => r.status !== 'estornado' && (r.dataPagamento ?? r.vencimento).startsWith(prevMonth))
      .reduce((s, r) => s + r.valorPagoCents, 0);

    const totalDespesasMes = payables
      .filter((p) => p.status !== 'estornado' && (p.dataPagamento ?? p.vencimento).startsWith(currentMonth))
      .reduce((s, p) => s + p.valorCents, 0);

    const lucroMes = totalReceitasMes - totalDespesasMes;
    const saldoTotal = accounts
      .filter((a) => a.ativo)
      .reduce((s, a) => s + computeAccountBalanceCents(a, receivables, payables), 0);

    const variacaoPct =
      prevRecMonth > 0
        ? roundHalfUp(((totalReceitasMes - prevRecMonth) * 100) / prevRecMonth)
        : totalReceitasMes > 0
        ? 100
        : 0;

    // Previsão próximos 30 dias
    const d30 = new Date(`${todayIso}T12:00:00`);
    d30.setDate(d30.getDate() + 30);
    const limitIso = `${d30.getFullYear()}-${String(d30.getMonth() + 1).padStart(2, '0')}-${String(d30.getDate()).padStart(2, '0')}`;

    const aReceber30d = receivables
      .filter(
        (r) =>
          (r.status === 'a_vencer' || r.status === 'vence_hoje' || r.status === 'atrasado') &&
          r.vencimento <= limitIso
      )
      .reduce((s, r) => s + r.saldoAbertoCents, 0);

    const aPagar30d = payables
      .filter(
        (p) =>
          (p.status === 'a_vencer' || p.status === 'vence_hoje' || p.status === 'atrasado') &&
          p.vencimento <= limitIso
      )
      .reduce((s, p) => s + p.saldoAbertoCents, 0);

    const saldoProjetado30d = saldoTotal + aReceber30d - aPagar30d;

    return {
      totalReceitasMes,
      totalDespesasMes,
      lucroMes,
      saldoTotal,
      variacaoPct,
      aReceber30d,
      aPagar30d,
      saldoProjetado30d,
    };
  }, [receivables, payables, accounts, sales, currentMonth, prevMonth, todayIso]);

  const chartData = useMemo(() => {
    const series = buildCashFlowSeries({
      receivables,
      payables,
      accounts,
      accountFilterId: 'todas',
      granularity: 'dia',
      todayIso,
    });
    return series.slice(0, 12).map((b) => ({
      dia: b.label,
      receitas: Math.round((b.realizadoEntradaCents || b.previstoEntradaCents) / 100),
      despesas: Math.round((b.realizadoSaidaCents || b.previstoSaidaCents) / 100),
      saldo: Math.round(b.saldoProjetadoCents / 100),
    }));
  }, [receivables, payables, accounts, todayIso]);

  const overdueRecs = receivables.filter((r) => r.status === 'atrasado' || r.status === 'vence_hoje');
  const overduePays = payables.filter((p) => p.status === 'atrasado' || p.status === 'vence_hoje');
  const activeDeposits = deposits.filter((d) => d.status === 'retido');

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* 4 KPI cards */}
      <div className="grid grid-cols-4 gap-3 shrink-0">
        <ZincCard className="p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[0.74rem] font-semibold text-[#526082]">Receitas do mês</span>
            <span className="inline-flex items-center gap-0.5 text-[0.7rem] font-bold text-[#15803D]">
              <ArrowUpRight className="w-3.5 h-3.5" />
              {metrics.variacaoPct >= 0 ? `+${metrics.variacaoPct}%` : `${metrics.variacaoPct}%`}
            </span>
          </div>
          <p className="text-[1.28rem] font-bold text-[#15803D] zinc-tabular mt-1">
            {formatBRL(metrics.totalReceitasMes)}
          </p>
          <span className="text-[0.68rem] text-[#526082]">vs mês anterior (locações + PDV)</span>
        </ZincCard>

        <ZincCard className="p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[0.74rem] font-semibold text-[#526082]">Despesas do mês</span>
            <ArrowDownRight className="w-4 h-4 text-[#B91C1C]" />
          </div>
          <p className="text-[1.28rem] font-bold text-[#B91C1C] zinc-tabular mt-1">
            {formatBRL(metrics.totalDespesasMes)}
          </p>
          <span className="text-[0.68rem] text-[#526082]">previstas e pagas no período</span>
        </ZincCard>

        <ZincCard className="p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[0.74rem] font-semibold text-[#526082]">Saldo em contas</span>
            <Landmark className="w-4 h-4 text-[#163BB8]" />
          </div>
          <p className="text-[1.28rem] font-bold text-[#0E1A3B] zinc-tabular mt-1">
            {formatBRL(metrics.saldoTotal)}
          </p>
          <span className="text-[0.68rem] text-[#526082]">
            {accounts.filter((a) => a.ativo).length} conta(s) ativa(s)
          </span>
        </ZincCard>

        <ZincCard className="p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[0.74rem] font-semibold text-[#526082]">Lucro do mês</span>
            <TrendingUp className="w-4 h-4 text-[#163BB8]" />
          </div>
          <p
            className={`text-[1.28rem] font-bold zinc-tabular mt-1 ${
              metrics.lucroMes >= 0 ? 'text-[#163BB8]' : 'text-[#DC2626]'
            }`}
          >
            {formatBRL(metrics.lucroMes)}
          </p>
          <span className="text-[0.68rem] text-[#526082]">receitas menos despesas</span>
        </ZincCard>
      </div>

      {/* Main split: Area Chart + 30-day forecast & accounts */}
      <div className="flex-1 min-h-0 grid grid-cols-[1.55fr_1fr] gap-3 overflow-hidden">
        <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <div>
              <h3 className="text-[0.92rem] font-bold text-[#0E1A3B]">
                Evolução Financeira e Previsão (30 dias)
              </h3>
              <p className="text-[0.72rem] text-[#526082]">
                Entradas (roxo) × Saídas (coral) ao longo das datas de recebimento e vencimento.
              </p>
            </div>
            <ZincButton size="sm" variant="outline" onClick={() => onJumpTab('Fluxo de caixa')}>
              Abrir Fluxo de caixa
            </ZincButton>
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="zincFinIn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#163BB8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#163BB8" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="zincFinOut" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E11D48" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#E11D48" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE3F2" />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#526082' }} />
                <YAxis tick={{ fontSize: 11, fill: '#526082' }} />
                <Tooltip
                  formatter={(value: unknown) =>
                    typeof value === 'number'
                      ? `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                      : String(value)
                  }
                />
                <Area
                  type="monotone"
                  dataKey="receitas"
                  name="Entradas"
                  stroke="#163BB8"
                  strokeWidth={2.2}
                  fill="url(#zincFinIn)"
                />
                <Area
                  type="monotone"
                  dataKey="despesas"
                  name="Saídas"
                  stroke="#E11D48"
                  strokeWidth={2}
                  fill="url(#zincFinOut)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ZincCard>

        <div className="flex flex-col gap-3 min-h-0 overflow-hidden">
          <ZincCard className="p-4 flex flex-col gap-2.5 shrink-0">
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">
              Previsão próximos 30 dias
            </h3>
            <div className="grid grid-cols-3 gap-2 text-[0.74rem]">
              <div className="rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] p-2.5">
                <span className="text-[#15803D] block font-semibold">A receber</span>
                <strong className="text-[0.9rem] text-[#14532D] zinc-tabular">
                  {formatBRL(metrics.aReceber30d)}
                </strong>
              </div>
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FEE2E2] p-2.5">
                <span className="text-[#B91C1C] block font-semibold">A pagar</span>
                <strong className="text-[0.9rem] text-[#7F1D1D] zinc-tabular">
                  {formatBRL(metrics.aPagar30d)}
                </strong>
              </div>
              <div className="rounded-xl bg-[#E8EEFC] border border-[#D7E2FA] p-2.5">
                <span className="text-[#163BB8] block font-semibold">Projetado</span>
                <strong className="text-[0.9rem] text-[#0E1A3B] zinc-tabular">
                  {formatBRL(metrics.saldoProjetado30d)}
                </strong>
              </div>
            </div>
          </ZincCard>

          <ZincCard className="p-4 flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B] shrink-0">
              Pendências financeiras de hoje
            </h3>
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto">
              <div className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[0.78rem] font-bold text-[#0E1A3B]">
                    {overdueRecs.length} recebimento(s) vencendo/em atraso
                  </p>
                  <p className="text-[0.68rem] text-[#526082]">
                    Total aberto: {formatBRL(overdueRecs.reduce((s, r) => s + r.saldoAbertoCents, 0))}
                  </p>
                </div>
                <ZincButton size="sm" onClick={() => onJumpTab('Contas a receber')}>
                  Cobrar
                </ZincButton>
              </div>

              <div className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[0.78rem] font-bold text-[#0E1A3B]">
                    {overduePays.length} conta(s) a pagar hoje ou atrasadas
                  </p>
                  <p className="text-[0.68rem] text-[#526082]">
                    Total: {formatBRL(overduePays.reduce((s, p) => s + p.saldoAbertoCents, 0))}
                  </p>
                </div>
                <ZincButton size="sm" variant="outline" onClick={() => onJumpTab('Contas a pagar')}>
                  Pagar
                </ZincButton>
              </div>

              <div className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[0.78rem] font-bold text-[#0E1A3B]">
                    {activeDeposits.length} caução(ões) retida(s) em custódia
                  </p>
                  <p className="text-[0.68rem] text-[#526082]">
                    Valor retido: {formatBRL(activeDeposits.reduce((s, d) => s + d.valorCents, 0))}
                  </p>
                </div>
                <ZincButton size="sm" variant="secondary" onClick={() => onJumpTab('Caução')}>
                  Ver cauções
                </ZincButton>
              </div>
            </div>
          </ZincCard>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   2) ABA FLUXO DE CAIXA
   ========================================================================== */
export const FinanceCashFlowTab: React.FC<{
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  todayIso: string;
}> = ({ receivables, payables, todayIso }) => {
  const accounts = useFinanceStore((s) => s.accounts);
  const [granularity, setGranularity] = useState<'dia' | 'semana' | 'mes'>('dia');
  const [accountFilter, setAccountFilter] = useState('todas');
  const [page, setPage] = useState(1);

  const series = useMemo(
    () =>
      buildCashFlowSeries({
        receivables,
        payables,
        accounts,
        accountFilterId: accountFilter,
        granularity,
        todayIso,
      }),
    [receivables, payables, accounts, accountFilter, granularity, todayIso]
  );

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(series.length / pageSize));
  const paged = series.slice((Math.min(page, totalPages) - 1) * pageSize, Math.min(page, totalPages) * pageSize);

  const totals = useMemo(
    () => ({
      prevIn: series.reduce((s, b) => s + b.previstoEntradaCents, 0),
      realIn: series.reduce((s, b) => s + b.realizadoEntradaCents, 0),
      prevOut: series.reduce((s, b) => s + b.previstoSaidaCents, 0),
      realOut: series.reduce((s, b) => s + b.realizadoSaidaCents, 0),
      finalProjected: series.length > 0 ? series[series.length - 1].saldoProjetadoCents : 0,
    }),
    [series]
  );

  const chartData = series.slice(0, 10).map((b) => ({
    label: b.label,
    PrevistoEnt: Math.round(b.previstoEntradaCents / 100),
    RealizadoEnt: Math.round(b.realizadoEntradaCents / 100),
    PrevistoSai: Math.round(b.previstoSaidaCents / 100),
  }));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <ZincCard className="p-3.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          {(['dia', 'semana', 'mes'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setGranularity(g);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-[0.76rem] font-semibold cursor-pointer ${
                granularity === g
                  ? 'bg-[#163BB8] text-white'
                  : 'bg-[#F1F5FC] text-[#2E3D66] hover:bg-[#E7E4F8]'
              }`}
            >
              Por {g === 'dia' ? 'dia' : g === 'semana' ? 'semana' : 'mês'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-[0.76rem] zinc-tabular">
          <span>
            Prev. Entradas: <strong className="text-[#15803D]">{formatBRL(totals.prevIn)}</strong>
          </span>
          <span>
            Real. Entradas: <strong className="text-[#163BB8]">{formatBRL(totals.realIn)}</strong>
          </span>
          <span>
            Prev. Saídas: <strong className="text-[#B91C1C]">{formatBRL(totals.prevOut)}</strong>
          </span>
          <span>
            Saldo Projetado:{' '}
            <strong className={totals.finalProjected >= 0 ? 'text-[#0E1A3B]' : 'text-[#DC2626]'}>
              {formatBRL(totals.finalProjected)}
            </strong>
          </span>
        </div>

        <div className="w-56">
          <ZincSelect
            value={accountFilter}
            onChange={(e) => {
              setAccountFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'todas', label: 'Todas as contas' },
              ...accounts.filter((a) => a.ativo).map((a) => ({ value: a.id, label: a.nome })),
            ]}
          />
        </div>
      </ZincCard>

      <div className="flex-1 min-h-0 grid grid-cols-[1fr_1.2fr] gap-3 overflow-hidden">
        <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden">
          <h3 className="text-[0.88rem] font-bold text-[#0E1A3B] shrink-0">
            Previsto × Realizado
          </h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE3F2" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#526082' }} />
                <YAxis tick={{ fontSize: 11, fill: '#526082' }} />
                <Tooltip
                  formatter={(v: unknown) =>
                    typeof v === 'number'
                      ? `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                      : String(v)
                  }
                />
                <Bar dataKey="PrevistoEnt" name="Previsto Entrada" fill="#9BB3F2" radius={[4, 4, 0, 0]} />
                <Bar dataKey="RealizadoEnt" name="Realizado Entrada" fill="#163BB8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="PrevistoSai" name="Saídas" fill="#FB7185" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ZincCard>

        <ZincCard className="p-4 flex flex-col justify-between gap-2 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <table className="w-full text-left text-[0.76rem]">
              <thead>
                <tr className="border-b border-[#DCE3F2] text-[#526082]">
                  <th className="py-2">Período</th>
                  <th className="py-2 text-right">Prev. Entrada</th>
                  <th className="py-2 text-right">Real. Entrada</th>
                  <th className="py-2 text-right">Saídas</th>
                  <th className="py-2 text-right">Saldo Projetado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC]">
                {paged.map((b) => (
                  <tr key={b.dateKey}>
                    <td className="py-2.5 font-semibold text-[#0E1A3B]">{b.label}</td>
                    <td className="py-2.5 text-right zinc-tabular text-[#526082]">
                      {formatBRL(b.previstoEntradaCents)}
                    </td>
                    <td className="py-2.5 text-right zinc-tabular font-semibold text-[#15803D]">
                      {formatBRL(b.realizadoEntradaCents)}
                    </td>
                    <td className="py-2.5 text-right zinc-tabular text-[#B91C1C]">
                      {formatBRL(b.realizadoSaidaCents || b.previstoSaidaCents)}
                    </td>
                    <td className="py-2.5 text-right zinc-tabular font-bold text-[#0E1A3B]">
                      {formatBRL(b.saldoProjetadoCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pt-2 border-t border-[#DCE3F2] shrink-0">
            <ZincPagination
              page={Math.min(page, totalPages)}
              totalPages={totalPages}
              totalItems={series.length}
              onChange={setPage}
            />
          </div>
        </ZincCard>
      </div>
    </div>
  );
};

/* ==========================================================================
   3) ABA CAIXAS, CONTAS FINANCEIRAS E CONCILIAÇÃO (OFX / CSV)
   ========================================================================== */
export const FinanceRegistersTab: React.FC<{
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ receivables, payables, actorName, onNotify }) => {
  const {
    accounts,
    statementLines,
    saveAccount,
    toggleAccountActive,
    toggleReconcile,
    importStatementText,
    markStatementReconciled,
  } = useFinanceStore();
  const { register, pastRegisters } = usePdvStore();

  const [accModalOpen, setAccModalOpen] = useState(false);
  const [accNome, setAccNome] = useState('');
  const [accTipo, setAccTipo] = useState<FinancialAccountKind>('banco');
  const [accBanco, setAccBanco] = useState('');
  const [accSaldo, setAccSaldo] = useState('0,00');
  const [reconPage, setReconPage] = useState(1);

  const allSessions = useMemo(() => {
    const list = [];
    if (register) list.push(register);
    list.push(...pastRegisters);
    return list;
  }, [register, pastRegisters]);

  const paidEntries = useMemo(() => {
    const list: Array<{
      kind: 'receber' | 'pagar';
      id: string;
      codigo: string;
      data: string;
      descricao: string;
      valorCents: number;
      conciliado: boolean;
    }> = [];
    for (const r of receivables) {
      if (r.valorPagoCents > 0) {
        list.push({
          kind: 'receber',
          id: r.id,
          codigo: r.codigo,
          data: r.dataPagamento ?? r.vencimento,
          descricao: `${r.clienteNome} · ${r.descricao}`,
          valorCents: r.valorPagoCents,
          conciliado: Boolean(r.conciliado),
        });
      }
    }
    for (const p of payables) {
      if (p.valorPagoCents > 0) {
        list.push({
          kind: 'pagar',
          id: p.id,
          codigo: p.codigo,
          data: p.dataPagamento ?? p.vencimento,
          descricao: p.descricao,
          valorCents: -p.valorPagoCents,
          conciliado: Boolean(p.conciliado),
        });
      }
    }
    return list.sort((a, b) => b.data.localeCompare(a.data));
  }, [receivables, payables]);

  const reconTotalPages = Math.max(1, Math.ceil(paidEntries.length / 5));
  const pagedRecon = paidEntries.slice(
    (Math.min(reconPage, reconTotalPages) - 1) * 5,
    Math.min(reconPage, reconTotalPages) * 5
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const count = importStatementText(content);
      if (count > 0) {
        onNotify(`${count} lançamento(s) importado(s) do extrato ${file.name}!`, 'success');
      } else {
        onNotify('Não foi possível identificar lançamentos válidos neste arquivo OFX/CSV.', 'warning');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-[1fr_1.35fr] gap-3 overflow-hidden">
      {/* Esquerda: Contas financeiras + Caixas do PDV */}
      <div className="flex flex-col gap-3 min-h-0 overflow-hidden">
        <ZincCard className="p-4 flex flex-col gap-2.5 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#163BB8]" />
              <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">Contas financeiras</h3>
            </div>
            <ZincButton size="sm" variant="secondary" onClick={() => setAccModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              Nova conta
            </ZincButton>
          </div>
          <div className="space-y-1.5 max-h-[12rem] overflow-y-auto">
            {accounts.map((acc) => {
              const bal = computeAccountBalanceCents(acc, receivables, payables);
              return (
                <div
                  key={acc.id}
                  className="p-2.5 rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] flex items-center justify-between gap-2 text-[0.76rem]"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#0E1A3B] truncate">{acc.nome}</p>
                    <p className="text-[0.68rem] text-[#526082]">
                      {acc.tipo === 'caixa_loja' ? 'Caixa loja' : acc.tipo === 'banco' ? 'Banco' : 'Carteira digital'}
                      {acc.bancoOuInstituicao ? ` · ${acc.bancoOuInstituicao}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-[#0E1A3B] zinc-tabular">{formatBRL(bal)}</p>
                    <button
                      type="button"
                      onClick={() => toggleAccountActive(acc.id)}
                      className="text-[0.66rem] text-[#163BB8] font-semibold cursor-pointer"
                    >
                      {acc.ativo ? 'Ativa' : 'Inativa'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </ZincCard>

        <ZincCard className="p-4 flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">
              Caixas do PDV (aberturas, sangrias e fechamentos)
            </h3>
            <span className="text-[0.7rem] text-[#526082]">{allSessions.length} sessão(ões)</span>
          </div>
          {allSessions.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-[0.76rem] text-[#526082] px-4">
              Nenhum caixa aberto ou fechado ainda no PDV. Abra um caixa no módulo PDV · Vendas para acompanhar aqui.
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
              {allSessions.map((ses) => (
                <div key={ses.id} className="p-3 rounded-xl border border-[#DCE3F2] text-[0.74rem]">
                  <div className="flex items-center justify-between">
                    <strong className="text-[#0E1A3B]">Operador: {ses.operador}</strong>
                    <ZincStatusTag
                      label={ses.status === 'aberto' ? 'Aberto' : 'Fechado'}
                      bg={ses.status === 'aberto' ? '#E7F8EE' : '#F1F5FC'}
                      color={ses.status === 'aberto' ? '#15803D' : '#2E3D66'}
                    />
                  </div>
                  <p className="text-[#526082] mt-0.5">
                    Abertura: {ses.abertoEm} · Inicial {formatBRL(ses.valorInicialCents)} ·{' '}
                    {ses.movimentos.length} movimento(s) (sangria/suprimento)
                  </p>
                  {ses.status === 'fechado' && ses.valorContadoCents !== undefined && (
                    <p className="text-[#0E1A3B] font-semibold mt-0.5 zinc-tabular">
                      Contado: {formatBRL(ses.valorContadoCents)} · Diferença:{' '}
                      {formatBRL(ses.diferencaCents ?? 0)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </ZincCard>
      </div>

      {/* Direita: Conciliação simples + Importar Extrato OFX/CSV */}
      <ZincCard className="p-4 flex flex-col justify-between gap-3 min-h-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">
              Conciliação simples &amp; Extrato OFX/CSV
            </h3>
            <p className="text-[0.72rem] text-[#526082]">
              Marque lançamentos conferidos com o banco ou importe um extrato CSV/OFX.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E8EEFC] hover:bg-[#D7E2FA] text-[#163BB8] text-[0.74rem] font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Importar OFX/CSV
            <input
              type="file"
              accept=".ofx,.csv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <table className="w-full text-left text-[0.75rem]">
              <thead>
                <tr className="border-b border-[#DCE3F2] text-[#526082]">
                  <th className="py-1.5">Data</th>
                  <th className="py-1.5">Lançamento</th>
                  <th className="py-1.5 text-right">Valor</th>
                  <th className="py-1.5 text-right">Extrato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC]">
                {pagedRecon.map((row) => (
                  <tr key={`${row.kind}-${row.id}`}>
                    <td className="py-2 text-[#526082] zinc-tabular">{formatDateBr(row.data)}</td>
                    <td className="py-2">
                      <p className="font-semibold text-[#0E1A3B] truncate max-w-[16rem]">{row.descricao}</p>
                      <span className="text-[0.66rem] text-[#526082]">{row.codigo}</span>
                    </td>
                    <td
                      className={`py-2 text-right font-bold zinc-tabular ${
                        row.valorCents >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {formatBRL(row.valorCents)}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            toggleReconcile(row.kind, row.id, actorName);
                            onNotify(
                              row.conciliado ? 'Conciliação desmarcada.' : 'Lançamento conciliado!',
                              'success'
                            );
                          } catch (err) {
                            onNotify(
                              err instanceof Error
                                ? err.message
                                : 'Não foi possível alterar a conciliação.',
                              'warning'
                            );
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[0.7rem] font-semibold cursor-pointer ${
                          row.conciliado
                            ? 'bg-[#E7F8EE] text-[#15803D]'
                            : 'bg-[#F1F5FC] text-[#2E3D66] hover:bg-[#E8EEFC]'
                        }`}
                      >
                        {row.conciliado ? 'Conferido ✓' : 'Conferir'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {statementLines.length > 0 && (
            <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-2.5 max-h-[8rem] overflow-y-auto shrink-0">
              <p className="text-[0.7rem] font-bold text-[#163BB8] mb-1">
                Linhas importadas do extrato ({statementLines.length})
              </p>
              <div className="space-y-1">
                {statementLines.slice(0, 6).map((line) => (
                  <div key={line.id} className="flex items-center justify-between text-[0.7rem]">
                    <span className="truncate max-w-[16rem] text-[#0E1A3B]">
                      {formatDateBr(line.data)} · {line.descricao}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <strong className={line.valorCents >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                        {formatBRL(line.valorCents)}
                      </strong>
                      {line.conciliadoComCodigo ? (
                        <span className="text-[#15803D] font-semibold">OK</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              markStatementReconciled(line.id, 'EXT-OK');
                              onNotify('Linha de extrato conciliada.', 'success');
                            } catch (err) {
                              onNotify(
                                err instanceof Error
                                  ? err.message
                                  : 'Não foi possível conciliar a linha do extrato.',
                                'warning'
                              );
                            }
                          }}
                          className="text-[#163BB8] font-semibold underline cursor-pointer"
                        >
                          Conciliar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-[#DCE3F2] shrink-0">
          <ZincPagination
            page={Math.min(reconPage, reconTotalPages)}
            totalPages={reconTotalPages}
            totalItems={paidEntries.length}
            onChange={setReconPage}
          />
        </div>
      </ZincCard>

      <ZincModal
        open={accModalOpen}
        title="Nova conta financeira"
        subtitle="Cadastre caixa, conta bancária ou carteira digital."
        onClose={() => setAccModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!accNome.trim()) return;
            saveAccount(
              {
                nome: accNome.trim(),
                tipo: accTipo,
                bancoOuInstituicao: accBanco.trim(),
                saldoInicialCents: parseBRLToCents(accSaldo) ?? 0,
                ativo: true,
              },
              actorName
            );
            setAccNome('');
            setAccBanco('');
            setAccSaldo('0,00');
            setAccModalOpen(false);
            onNotify('Conta financeira cadastrada!', 'success');
          }}
          className="flex flex-col gap-3"
        >
          <ZincInput
            label="Nome da conta"
            placeholder="Ex.: Banco Sicredi · Reserva"
            value={accNome}
            onChange={(e) => setAccNome(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <ZincSelect
              label="Tipo"
              value={accTipo}
              onChange={(e) => setAccTipo(e.target.value as FinancialAccountKind)}
              options={[
                { value: 'banco', label: 'Conta bancária' },
                { value: 'caixa_loja', label: 'Caixa da loja' },
                { value: 'carteira_digital', label: 'Carteira digital / maquininha' },
              ]}
            />
            <ZincInput
              label="Saldo inicial (R$)"
              value={accSaldo}
              onChange={(e) => setAccSaldo(e.target.value)}
            />
          </div>
          <ZincInput
            label="Instituição / Agência (opcional)"
            value={accBanco}
            onChange={(e) => setAccBanco(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <ZincButton variant="outline" onClick={() => setAccModalOpen(false)}>
              Cancelar
            </ZincButton>
            <ZincButton type="submit">Salvar conta</ZincButton>
          </div>
        </form>
      </ZincModal>
    </div>
  );
};

/* ==========================================================================
   4) ABA COMISSÕES & DRE SIMPLIFICADO
   ========================================================================== */
export const FinanceDreCommissionsTab: React.FC<{
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  todayIso: string;
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ receivables, payables, todayIso, actorName, onNotify }) => {
  const [monthPrefix, setMonthPrefix] = useState(todayIso.slice(0, 7));
  const users = useAccessStore((s) => s.users);
  const rentals = useRentalsStore((s) => s.rentals);
  const sales = usePdvStore((s) => s.sales);
  const { accounts, paidCommissions, payCommission } = useFinanceStore();
  const [payAccId, setPayAccId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? 'acc-banco');

  const commissions = useMemo(
    () =>
      computeSellerCommissions({
        monthPrefix,
        users,
        sales,
        rentals,
        paidCommissions,
      }),
    [monthPrefix, users, sales, rentals, paidCommissions]
  );

  const totalCommissionsCents = commissions.reduce((s, c) => s + c.comissaoCents, 0);

  const dre = useMemo(
    () =>
      computeMonthlyDre({
        monthPrefix,
        receivables,
        payables,
        commissionsCents: totalCommissionsCents,
      }),
    [monthPrefix, receivables, payables, totalCommissionsCents]
  );

  return (
    <div className="flex-1 min-h-0 grid grid-cols-[1fr_1.15fr] gap-3 overflow-hidden">
      {/* DRE simplificado */}
      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#163BB8]" />
            <h3 className="text-[0.92rem] font-bold text-[#0E1A3B]">DRE Simplificado</h3>
          </div>
          <input
            type="month"
            value={monthPrefix}
            onChange={(e) => {
              if (e.target.value) setMonthPrefix(e.target.value);
            }}
            className="rounded-lg border border-[#CED8EC] px-2.5 py-1 text-[0.76rem] font-semibold text-[#0E1A3B]"
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5FC] text-[0.8rem]">
          <div className="py-2.5 flex justify-between">
            <span className="font-semibold text-[#0E1A3B]">(+) Receita de Locações</span>
            <strong className="zinc-tabular text-[#15803D]">{formatBRL(dre.receitaLocacoesCents)}</strong>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="font-semibold text-[#0E1A3B]">(+) Receita PDV / Fiado</span>
            <strong className="zinc-tabular text-[#15803D]">{formatBRL(dre.receitaPdvCents)}</strong>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="font-semibold text-[#0E1A3B]">(+) Outras receitas</span>
            <strong className="zinc-tabular text-[#15803D]">{formatBRL(dre.receitaOutrosCents)}</strong>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-[#B91C1C]">(-) Deduções e estornos</span>
            <strong className="zinc-tabular text-[#B91C1C]">-{formatBRL(dre.deducoesEstornosCents)}</strong>
          </div>
          <div className="py-2.5 flex justify-between bg-[#F5F8FE] px-2 rounded-lg">
            <span className="font-bold text-[#0E1A3B]">(=) Receita Líquida</span>
            <strong className="zinc-tabular text-[#0E1A3B]">{formatBRL(dre.receitaLiquidaCents)}</strong>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-[#B91C1C]">(-) Custos Operacionais (Estoque/Frota/Manutenção)</span>
            <strong className="zinc-tabular text-[#B91C1C]">-{formatBRL(dre.custosOperacionaisCents)}</strong>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-[#B91C1C]">(-) Despesas Administrativas (Aluguel/Marketing/Impostos)</span>
            <strong className="zinc-tabular text-[#B91C1C]">-{formatBRL(dre.despesasAdministrativasCents)}</strong>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-[#B91C1C]">(-) Comissões da Equipe</span>
            <strong className="zinc-tabular text-[#B91C1C]">-{formatBRL(dre.comissoesCents)}</strong>
          </div>
          <div className="py-3 flex justify-between items-center bg-[#E8EEFC] px-3 rounded-xl mt-2">
            <div>
              <span className="font-bold text-[#163BB8] block">(=) Resultado Líquido do Mês</span>
              <span className="text-[0.7rem] text-[#526082]">Margem líquida: {dre.margemPercent}%</span>
            </div>
            <strong
              className={`text-[1.1rem] zinc-tabular ${
                dre.resultadoLiquidoCents >= 0 ? 'text-[#163BB8]' : 'text-[#DC2626]'
              }`}
            >
              {formatBRL(dre.resultadoLiquidoCents)}
            </strong>
          </div>
        </div>
      </ZincCard>

      {/* Comissões por vendedor/atendente */}
      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#163BB8]" />
            <div>
              <h3 className="text-[0.92rem] font-bold text-[#0E1A3B]">Comissões da Equipe</h3>
              <p className="text-[0.7rem] text-[#526082]">
                Percentuais configurados em Equipe Usuários.
              </p>
            </div>
          </div>
          <div className="w-48">
            <ZincSelect
              value={payAccId}
              onChange={(e) => setPayAccId(e.target.value)}
              options={accounts.filter((a) => a.ativo).map((a) => ({ value: a.id, label: a.nome }))}
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {commissions.length === 0 ? (
            <p className="text-[0.78rem] text-[#526082] py-6 text-center">
              Nenhum usuário ativo possui percentual de comissão cadastrado.
            </p>
          ) : (
            commissions.map((com) => (
              <div
                key={com.id}
                className="p-3 rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[0.82rem] font-bold text-[#0E1A3B] truncate">{com.userNome}</p>
                  <p className="text-[0.72rem] text-[#526082]">
                    Base: {formatBRL(com.baseVendasCents)} · Comissão {com.percentual}%
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <strong className="text-[0.9rem] text-[#163BB8] zinc-tabular">
                    {formatBRL(com.comissaoCents)}
                  </strong>
                  {com.status === 'pago' ? (
                    <ZincStatusTag label="Pago" bg="#E7F8EE" color="#15803D" />
                  ) : (
                    <ZincButton
                      size="sm"
                      disabled={com.comissaoCents <= 0}
                      onClick={() => {
                        try {
                          payCommission(com, payAccId, actorName);
                          onNotify(`Comissão de ${com.userNome} marcada como paga!`, 'success');
                        } catch (err) {
                          onNotify(
                            err instanceof Error
                              ? err.message
                              : 'Não foi possível pagar a comissão.',
                            'warning'
                          );
                        }
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Marcar pago
                    </ZincButton>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </ZincCard>
    </div>
  );
};
