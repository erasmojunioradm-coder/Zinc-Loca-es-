import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  RotateCcw,
  Save,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatDateBR } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents, percentageOfCents } from '../../shared/utils/money';
import { useSensitivePermission } from '../acesso/permissions';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import {
  PAYMENT_PLAN_LABELS,
  buildPricingCsv,
  calculateEventPricing,
} from './pricingEngine';
import { usePricingStore } from './pricingStore';
import type {
  MarginHealth,
  PaymentFeePlanId,
  PricingInput,
  SavedPricingScenario,
} from './types';

const PRICING_TABS = ['Simulador de lucro', 'Cenários salvos', 'Premissas e taxas'];

function healthMeta(health: MarginHealth): { label: string; bg: string; color: string } {
  if (health === 'saudavel') return { label: 'Margem saudável', bg: '#E7F8EE', color: '#15803D' };
  if (health === 'atencao') return { label: 'Atenção na margem', bg: '#FEF3C7', color: '#B45309' };
  return { label: 'Margem em risco', bg: '#FEE2E2', color: '#B91C1C' };
}

function centsToInput(cents: number): string {
  return (Math.max(0, cents) / 100).toFixed(2).replace('.', ',');
}

export const PricingSimulatorView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const canViewCostsAndProfit = useSensitivePermission('verCustosELucro');
  const defaults = usePricingStore((s) => s.defaults);
  const scenarios = usePricingStore((s) => s.scenarios);
  const saveScenario = usePricingStore((s) => s.saveScenario);
  const deleteScenario = usePricingStore((s) => s.deleteScenario);
  const updateDefaults = usePricingStore((s) => s.updateDefaults);
  const resetDefaults = usePricingStore((s) => s.resetDefaults);

  const rentals = useRentalsStore((s) => s.rentals);
  const quotes = useQuotesStore((s) => s.quotes);

  const [tab, setTab] = useState('Simulador de lucro');
  const [input, setInput] = useState<PricingInput>({
    origemTipo: 'manual',
    titulo: 'Casamento padrão · 120 convidados',
    receitaBrutaCents: 420000,
    valorReposicaoTotalCents: 1800000,
    descontoPercent: 5,
    distanciaIdaVoltaKm: 30,
    freteCobradoCents: 22000,
    custoFreteRealCents: 0,
    custoEquipeCents: defaults.custoEquipeBaseCents,
    custoLavanderiaCents: percentageOfCents(420000, defaults.custoLavanderiaPercent),
    outrosCustosCents: 0,
    impostoPercent: defaults.impostoPercent,
    comissaoPercent: defaults.comissaoPercent,
    depreciacaoPercent: defaults.depreciacaoPercent,
    formaPagamento: 'pix',
    taxaPagamentoPercent: defaults.taxasPagamento.pix,
    margemAlvoPercent: defaults.margemAlvoPercent,
  });

  const [textFields, setTextFields] = useState({
    receita: centsToInput(420000),
    freteCobrado: centsToInput(22000),
    reposicao: centsToInput(1800000),
    custoFrete: '',
    custoEquipe: centsToInput(defaults.custoEquipeBaseCents),
    custoLavanderia: centsToInput(percentageOfCents(420000, defaults.custoLavanderiaPercent)),
    outrosCustos: '0,00',
  });

  const result = useMemo(
    () => calculateEventPricing(input, defaults),
    [input, defaults]
  );
  const badge = healthMeta(result.health);

  const applyMoneyField = (
    key: keyof typeof textFields,
    field: keyof PricingInput,
    raw: string
  ) => {
    setTextFields((prev) => ({ ...prev, [key]: raw }));
    const parsed = parseBRLToCents(raw);
    if (parsed !== null) {
      setInput((prev) => ({ ...prev, [field]: Math.max(0, parsed) }));
    }
  };

  const loadFromRental = (rentalId: string) => {
    const r = rentals.find((x) => x.id === rentalId);
    if (!r) return;
    const reposicao = r.itens.reduce((s, i) => s + i.valorReposicaoCents * i.quantidade, 0);
    const lavanderia = percentageOfCents(r.subtotalCents, defaults.custoLavanderiaPercent);
    const nextInput: PricingInput = {
      ...input,
      origemTipo: 'locacao',
      origemId: r.id,
      titulo: `${r.numero} · ${r.clienteNome}`,
      receitaBrutaCents: r.subtotalCents + r.montagemCents + r.taxaUrgenciaCents,
      freteCobradoCents: r.freteCents,
      valorReposicaoTotalCents: reposicao,
      descontoPercent:
        r.subtotalCents > 0 ? Math.round((r.descontoCents / r.subtotalCents) * 1000) / 10 : 0,
      custoLavanderiaCents: lavanderia,
      custoEquipeCents: defaults.custoEquipeBaseCents,
      custoFreteRealCents: 0,
    };
    setInput(nextInput);
    setTextFields({
      receita: centsToInput(nextInput.receitaBrutaCents),
      freteCobrado: centsToInput(nextInput.freteCobradoCents),
      reposicao: centsToInput(nextInput.valorReposicaoTotalCents),
      custoFrete: '',
      custoEquipe: centsToInput(nextInput.custoEquipeCents),
      custoLavanderia: centsToInput(nextInput.custoLavanderiaCents),
      outrosCustos: centsToInput(nextInput.outrosCustosCents),
    });
    onNotify(`Dados carregados da locação ${r.numero}.`, 'info');
  };

  const loadFromQuote = (quoteId: string) => {
    const q = quotes.find((x) => x.id === quoteId);
    if (!q) return;
    const reposicao = q.itens.reduce((s, i) => s + i.valorReposicaoCents * i.quantidade, 0);
    const lavanderia = percentageOfCents(q.subtotalCents, defaults.custoLavanderiaPercent);
    const nextInput: PricingInput = {
      ...input,
      origemTipo: 'orcamento',
      origemId: q.id,
      titulo: `${q.numero} · ${q.clienteNome}`,
      receitaBrutaCents: q.subtotalCents,
      freteCobradoCents: q.freteCents,
      valorReposicaoTotalCents: reposicao,
      descontoPercent:
        q.subtotalCents > 0 ? Math.round((q.descontoCents / q.subtotalCents) * 1000) / 10 : 0,
      custoLavanderiaCents: lavanderia,
      custoEquipeCents: defaults.custoEquipeBaseCents,
      custoFreteRealCents: 0,
    };
    setInput(nextInput);
    setTextFields({
      receita: centsToInput(nextInput.receitaBrutaCents),
      freteCobrado: centsToInput(nextInput.freteCobradoCents),
      reposicao: centsToInput(nextInput.valorReposicaoTotalCents),
      custoFrete: '',
      custoEquipe: centsToInput(nextInput.custoEquipeCents),
      custoLavanderia: centsToInput(nextInput.custoLavanderiaCents),
      outrosCustos: centsToInput(nextInput.outrosCustosCents),
    });
    onNotify(`Dados carregados do orçamento ${q.numero}.`, 'info');
  };

  const handleSave = () => {
    const entry = saveScenario({
      titulo: input.titulo,
      input,
      lucroLiquidoCents: result.lucroLiquidoCents,
      margemLiquidaPercent: result.margemLiquidaPercent,
    });
    onNotify(`Cenário “${entry.titulo}” salvo!`, 'success');
  };

  const handleLoadScenario = (s: SavedPricingScenario) => {
    setInput(s.input);
    setTextFields({
      receita: centsToInput(s.input.receitaBrutaCents),
      freteCobrado: centsToInput(s.input.freteCobradoCents),
      reposicao: centsToInput(s.input.valorReposicaoTotalCents),
      custoFrete: s.input.custoFreteRealCents > 0 ? centsToInput(s.input.custoFreteRealCents) : '',
      custoEquipe: centsToInput(s.input.custoEquipeCents),
      custoLavanderia: centsToInput(s.input.custoLavanderiaCents),
      outrosCustos: centsToInput(s.input.outrosCustosCents),
    });
    setTab('Simulador de lucro');
    onNotify(`Cenário “${s.titulo}” carregado.`, 'info');
  };

  const handleExportCsv = () => {
    const csv = buildPricingCsv(input, result);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `precificacao_${input.origemTipo}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Planilha CSV de precificação exportada!', 'success');
  };

  const chartData = result.breakdown.map((b) => ({
    name: b.label,
    valorReais: Math.round(b.valorCents / 100),
    color: b.color,
    percent: b.percentReceita,
  }));

  if (!canViewCostsAndProfit) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6 bg-[#F1F5FC]">
        <ZincCard className="max-w-md p-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-[1.05rem] font-bold text-[#0E1A3B]">Acesso restrito a custos e lucro</h2>
          <p className="text-[0.8rem] text-[#526082]">
            Seu perfil atual não possui permissão para visualizar custos, margens e lucro estimado. Solicite ao Administrador em Equipe Usuários.
          </p>
        </ZincCard>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-3.5 p-[1.25rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-4 shrink-0 flex-wrap">
        <div>
          <h1 className="text-[1.45rem] font-extrabold tracking-tight text-[#0E1A3B] leading-tight">
            Lucro & Precificação
          </h1>
          <p className="text-[0.8rem] text-[#526082] mt-0.5">
            Descubra a margem real de cada evento antes de fechar desconto, frete ou parcelamento no cartão.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <ZincButton variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </ZincButton>
          <ZincButton size="sm" onClick={handleSave}>
            <Save className="w-3.5 h-3.5" />
            Salvar cenário
          </ZincButton>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
        <ZincTabs tabs={PRICING_TABS} activeTab={tab} onChange={setTab} />
        {tab === 'Simulador de lucro' && (
          <div className="flex items-center gap-2 flex-wrap">
            {rentals.length > 0 && (
              <div className="w-56">
                <ZincSelect
                  value=""
                  onChange={(e) => {
                    if (e.target.value) loadFromRental(e.target.value);
                  }}
                  options={[
                    { value: '', label: 'Carregar de locação...' },
                    ...rentals.map((r) => ({
                      value: r.id,
                      label: `${r.numero} · ${r.clienteNome}`,
                    })),
                  ]}
                />
              </div>
            )}
            {quotes.length > 0 && (
              <div className="w-56">
                <ZincSelect
                  value=""
                  onChange={(e) => {
                    if (e.target.value) loadFromQuote(e.target.value);
                  }}
                  options={[
                    { value: '', label: 'Carregar de orçamento...' },
                    ...quotes.map((q) => ({
                      value: q.id,
                      label: `${q.numero} · ${q.clienteNome}`,
                    })),
                  ]}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ABA 1: SIMULADOR */}
      {tab === 'Simulador de lucro' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[21rem_1fr] gap-3.5 overflow-hidden">
          {/* Painel de entradas */}
          <ZincCard className="p-4 flex flex-col gap-2.5 min-h-0 overflow-y-auto">
            <ZincInput
              label="Nome do cenário"
              value={input.titulo}
              onChange={(e) => setInput((prev) => ({ ...prev, titulo: e.target.value }))}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <ZincInput
                label="Valor locação (R$)"
                value={textFields.receita}
                onChange={(e) => applyMoneyField('receita', 'receitaBrutaCents', e.target.value)}
              />
              <ZincInput
                label="Frete cobrado (R$)"
                value={textFields.freteCobrado}
                onChange={(e) =>
                  applyMoneyField('freteCobrado', 'freteCobradoCents', e.target.value)
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <ZincInput
                label="Desconto (%)"
                type="number"
                min={0}
                max={90}
                step="0.5"
                value={String(input.descontoPercent)}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    descontoPercent: Math.max(0, Math.min(90, Number(e.target.value) || 0)),
                  }))
                }
              />
              <ZincInput
                label="Margem alvo (%)"
                type="number"
                min={5}
                max={80}
                value={String(input.margemAlvoPercent)}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    margemAlvoPercent: Math.max(5, Math.min(80, Number(e.target.value) || 0)),
                  }))
                }
              />
            </div>

            <div className="pt-2 border-t border-[#DCE3F2] flex flex-col gap-2.5">
              <p className="text-[0.7rem] font-bold uppercase tracking-wider text-[#526082]">
                Custos diretos do evento
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <ZincInput
                  label="Distância ida/volta (km)"
                  type="number"
                  min={0}
                  max={2000}
                  value={String(input.distanciaIdaVoltaKm)}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      distanciaIdaVoltaKm: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
                <ZincInput
                  label="Frete real (opcional)"
                  placeholder={`Auto R$ ${((input.distanciaIdaVoltaKm * defaults.custoKmCents) / 100).toFixed(0)}`}
                  value={textFields.custoFrete}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTextFields((prev) => ({ ...prev, custoFrete: val }));
                    if (!val.trim()) {
                      setInput((prev) => ({ ...prev, custoFreteRealCents: 0 }));
                      return;
                    }
                    const parsed = parseBRLToCents(val);
                    if (parsed !== null) {
                      setInput((prev) => ({ ...prev, custoFreteRealCents: Math.max(0, parsed) }));
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <ZincInput
                  label="Equipe / montagem (R$)"
                  value={textFields.custoEquipe}
                  onChange={(e) =>
                    applyMoneyField('custoEquipe', 'custoEquipeCents', e.target.value)
                  }
                />
                <ZincInput
                  label="Lavanderia (R$)"
                  value={textFields.custoLavanderia}
                  onChange={(e) =>
                    applyMoneyField('custoLavanderia', 'custoLavanderiaCents', e.target.value)
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <ZincInput
                  label="Valor reposição (R$)"
                  value={textFields.reposicao}
                  onChange={(e) =>
                    applyMoneyField('reposicao', 'valorReposicaoTotalCents', e.target.value)
                  }
                />
                <ZincInput
                  label="Outros custos (R$)"
                  value={textFields.outrosCustos}
                  onChange={(e) =>
                    applyMoneyField('outrosCustos', 'outrosCustosCents', e.target.value)
                  }
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#DCE3F2] flex flex-col gap-2.5">
              <p className="text-[0.7rem] font-bold uppercase tracking-wider text-[#526082]">
                Taxas, impostos e comissão
              </p>
              <ZincSelect
                label="Forma de pagamento"
                value={input.formaPagamento}
                onChange={(e) => {
                  const plan = e.target.value as PaymentFeePlanId;
                  setInput((prev) => ({
                    ...prev,
                    formaPagamento: plan,
                    taxaPagamentoPercent: defaults.taxasPagamento[plan] ?? 0,
                  }));
                }}
                options={Object.entries(PAYMENT_PLAN_LABELS).map(([value, label]) => ({
                  value,
                  label: `${label} (${defaults.taxasPagamento[value as PaymentFeePlanId]}%)`,
                }))}
              />
              <div className="grid grid-cols-3 gap-2">
                <ZincInput
                  label="Imposto %"
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={String(input.impostoPercent)}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      impostoPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                    }))
                  }
                />
                <ZincInput
                  label="Comissão %"
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={String(input.comissaoPercent)}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      comissaoPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                    }))
                  }
                />
                <ZincInput
                  label="Deprec. %"
                  type="number"
                  step="0.5"
                  min={0}
                  max={25}
                  value={String(input.depreciacaoPercent)}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      depreciacaoPercent: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                    }))
                  }
                />
              </div>
            </div>
          </ZincCard>

          {/* Painel de resultados */}
          <div className="flex flex-col gap-3 min-h-0 overflow-hidden">
            {/* KPIs */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
              <ZincCard className="p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.72rem] font-semibold text-[#526082]">Lucro líquido</span>
                  <ZincStatusTag label={badge.label} bg={badge.bg} color={badge.color} />
                </div>
                <p
                  className={`text-[1.3rem] font-extrabold zinc-tabular mt-1 ${
                    result.lucroLiquidoCents >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                  }`}
                >
                  {formatBRL(result.lucroLiquidoCents)}
                </p>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  Margem líquida: <strong>{result.margemLiquidaPercent}%</strong>
                </p>
              </ZincCard>

              <ZincCard className="p-3.5">
                <p className="text-[0.72rem] font-semibold text-[#526082]">Receita líquida</p>
                <p className="text-[1.3rem] font-extrabold text-[#0E1A3B] zinc-tabular mt-1">
                  {formatBRL(result.receitaLiquidaCents)}
                </p>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  Custos totais: {formatBRL(result.custoTotalCents)}
                </p>
              </ZincCard>

              <ZincCard className="p-3.5">
                <p className="text-[0.72rem] font-semibold text-[#526082]">Preço sugerido</p>
                <p className="text-[1.3rem] font-extrabold text-[#163BB8] zinc-tabular mt-1">
                  {formatBRL(result.precoSugeridoCents)}
                </p>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  Para meta de {input.margemAlvoPercent}% de lucro
                </p>
              </ZincCard>

              <ZincCard className="p-3.5">
                <p className="text-[0.72rem] font-semibold text-[#526082]">
                  Desconto máx. seguro
                </p>
                <div className="flex items-center gap-1.5 mt-1">
                  {result.descontoMaximoSeguroPercent > 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                  )}
                  <span className="text-[1.25rem] font-extrabold text-[#0E1A3B] zinc-tabular">
                    {result.descontoMaximoSeguroPercent}%
                  </span>
                </div>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  Empate: {formatBRL(result.pontoEquilibrioCents)}
                </p>
              </ZincCard>
            </div>

            {/* Gráfico + Comparativo por forma de pagamento */}
            <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-2 gap-3 overflow-hidden">
              <ZincCard className="p-4 flex flex-col min-h-0 overflow-hidden">
                <div className="flex items-center gap-2 mb-2 shrink-0">
                  <TrendingUp className="w-4 h-4 text-[#163BB8]" />
                  <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">
                    Para onde vai cada real do evento
                  </h3>
                </div>
                <div className="flex-1 min-h-[180px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <XAxis type="number" tickFormatter={(v) => `R$${v}`} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={125}
                        tick={{ fontSize: 11, fill: '#2E3D66' }}
                      />
                      <Tooltip
                        formatter={(val) => [`R$ ${Number(val).toLocaleString('pt-BR')}`, 'Valor']}
                      />
                      <Bar dataKey="valorReais" radius={[0, 6, 6, 0]}>
                        {chartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ZincCard>

              <ZincCard className="p-4 flex flex-col min-h-0 overflow-hidden">
                <h3 className="text-[0.88rem] font-bold text-[#0E1A3B] mb-2 shrink-0">
                  Impacto da forma de pagamento no lucro
                </h3>
                <div className="flex-1 min-h-0 overflow-auto">
                  <table className="w-full text-left border-collapse text-[0.78rem]">
                    <thead className="sticky top-0 bg-[#F5F8FE] text-[0.68rem] font-bold uppercase tracking-wider text-[#526082] border-b border-[#DCE3F2]">
                      <tr>
                        <th className="py-2 px-2">Forma</th>
                        <th className="py-2 px-2 text-right">Taxa</th>
                        <th className="py-2 px-2 text-right">Lucro</th>
                        <th className="py-2 px-2 text-right">Margem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1EFFA]">
                      {result.paymentComparison.map((row) => {
                        const meta = healthMeta(row.health);
                        const selected = row.planId === input.formaPagamento;
                        return (
                          <tr
                            key={row.planId}
                            className={selected ? 'bg-[#E8EEFC]/60' : 'hover:bg-[#F5F8FE]'}
                          >
                            <td className="py-2.5 px-2 font-semibold text-[#0E1A3B]">
                              {row.label}
                              {selected && (
                                <span className="ml-1.5 text-[0.65rem] text-[#163BB8]">
                                  (atual)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-right zinc-tabular text-[#526082]">
                              {row.taxaPercent}% ({formatBRL(row.taxaCents)})
                            </td>
                            <td
                              className={`py-2.5 px-2 text-right zinc-tabular font-bold ${
                                row.lucroCents >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                              }`}
                            >
                              {formatBRL(row.lucroCents)}
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <ZincStatusTag
                                label={`${row.margemPercent}%`}
                                bg={meta.bg}
                                color={meta.color}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </ZincCard>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: CENÁRIOS SALVOS */}
      {tab === 'Cenários salvos' && (
        <ZincCard className="flex-1 min-h-0 flex flex-col p-4 overflow-hidden">
          <h2 className="text-[0.95rem] font-bold text-[#0E1A3B] mb-2 shrink-0">
            Cenários salvos ({scenarios.length})
          </h2>
          {scenarios.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-[0.82rem] text-[#7C88A8]">
              Nenhum cenário salvo ainda. Use “Salvar cenário” no simulador.
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#DCE3F2]">
              {scenarios.map((s) => (
                <div
                  key={s.id}
                  className="py-3 px-2 flex items-center justify-between gap-4 flex-wrap hover:bg-[#F5F8FE] rounded-lg"
                >
                  <div>
                    <p className="text-[0.86rem] font-bold text-[#0E1A3B]">{s.titulo}</p>
                    <p className="text-[0.72rem] text-[#526082]">
                      Salvo em {formatDateBR(s.criadoEm)} · Desc. {s.input.descontoPercent}% ·{' '}
                      {PAYMENT_PLAN_LABELS[s.input.formaPagamento]}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-[0.88rem] font-extrabold text-[#15803D] zinc-tabular">
                        {formatBRL(s.lucroLiquidoCents)}
                      </p>
                      <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                        Margem {s.margemLiquidaPercent}%
                      </p>
                    </div>
                    <ZincButton
                      variant="secondary"
                      size="sm"
                      onClick={() => handleLoadScenario(s)}
                    >
                      Carregar
                    </ZincButton>
                    <ZincButton
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        deleteScenario(s.id);
                        onNotify('Cenário removido.', 'info');
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#DC2626]" />
                      Excluir
                    </ZincButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ZincCard>
      )}

      {/* ABA 3: PREMISSAS E TAXAS */}
      {tab === 'Premissas e taxas' && (
        <ZincCard className="p-5 overflow-y-auto flex-1 min-h-0">
          <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
            <div>
              <h2 className="text-[0.98rem] font-bold text-[#0E1A3B]">
                Custos padrão e taxas de maquininha
              </h2>
              <p className="text-[0.78rem] text-[#526082]">
                Estes valores servem de base automática sempre que você abrir o simulador ou carregar um contrato.
              </p>
            </div>
            <ZincButton
              variant="secondary"
              size="sm"
              onClick={() => {
                resetDefaults();
                onNotify('Premissas restauradas para o padrão de fábrica.', 'success');
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar padrão
            </ZincButton>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-4xl">
            <ZincInput
              label="Imposto padrão (%)"
              type="number"
              step="0.5"
              value={String(defaults.impostoPercent)}
              onChange={(e) => updateDefaults({ impostoPercent: Number(e.target.value) || 0 })}
            />
            <ZincInput
              label="Comissão padrão (%)"
              type="number"
              step="0.5"
              value={String(defaults.comissaoPercent)}
              onChange={(e) => updateDefaults({ comissaoPercent: Number(e.target.value) || 0 })}
            />
            <ZincInput
              label="Reserva / depreciação (%)"
              type="number"
              step="0.5"
              value={String(defaults.depreciacaoPercent)}
              onChange={(e) => updateDefaults({ depreciacaoPercent: Number(e.target.value) || 0 })}
            />
            <ZincInput
              label="Margem alvo padrão (%)"
              type="number"
              value={String(defaults.margemAlvoPercent)}
              onChange={(e) => updateDefaults({ margemAlvoPercent: Number(e.target.value) || 0 })}
            />
            <ZincInput
              label="Custo por km (centavos)"
              type="number"
              value={String(defaults.custoKmCents)}
              onChange={(e) => updateDefaults({ custoKmCents: Number(e.target.value) || 0 })}
            />
            <ZincInput
              label="Lavanderia estimada (%)"
              type="number"
              step="0.5"
              value={String(defaults.custoLavanderiaPercent)}
              onChange={(e) =>
                updateDefaults({ custoLavanderiaPercent: Number(e.target.value) || 0 })
              }
            />
          </div>

          <h3 className="text-[0.86rem] font-bold text-[#0E1A3B] mt-6 mb-3">
            Taxas por forma de pagamento (%)
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 max-w-4xl">
            {(Object.keys(PAYMENT_PLAN_LABELS) as PaymentFeePlanId[]).map((plan) => (
              <ZincInput
                key={plan}
                label={PAYMENT_PLAN_LABELS[plan]}
                type="number"
                step="0.01"
                value={String(defaults.taxasPagamento[plan])}
                onChange={(e) =>
                  updateDefaults({
                    taxasPagamento: {
                      ...defaults.taxasPagamento,
                      [plan]: Number(e.target.value) || 0,
                    },
                  })
                }
              />
            ))}
          </div>
        </ZincCard>
      )}
    </div>
  );
};
