import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Box,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Clock,
  FileText,
  Handshake,
  MessageCircle,
  RefreshCw,
  Settings,
  ShoppingCart,
  Star,
  Truck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FINANCIAL_TREND_DATA,
  MONTHLY_RENTALS_DATA,
  TOP_PRODUCTS_DATA,
  UPCOMING_EVENTS_DATA,
  type NavRouteId,
} from '../../design/tokens';
import { HeroBannerArt } from '../brand/HeroBannerArt';
import { ProductThumbSvg } from '../brand/ProductThumbSvg';
import { ZincButton, ZincCard, ZincStatusTag } from '../ui/ZincPrimitives';

interface DashboardViewProps {
  onNavigate: (route: NavRouteId) => void;
  onOpenDiagnostics?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

const KPI_CARDS = [
  {
    id: 'active',
    value: '24',
    label: 'Locações Ativas',
    delta: '+12%',
    gradient: 'linear-gradient(135deg, #4C1D95 0%, #7C3AED 100%)',
    icon: CalendarCheck,
    route: 'locacao' as NavRouteId,
  },
  {
    id: 'quotes',
    value: '18',
    label: 'Orçamentos',
    delta: '+8%',
    gradient: 'linear-gradient(135deg, #1E40AF 0%, #2563EB 100%)',
    icon: Handshake,
    route: 'orcamentos' as NavRouteId,
  },
  {
    id: 'sales',
    value: 'R$ 12.850,00',
    label: 'Vendas do Mês',
    delta: '+15%',
    gradient: 'linear-gradient(135deg, #047857 0%, #10B981 100%)',
    icon: CircleDollarSign,
    route: 'financeiro' as NavRouteId,
  },
  {
    id: 'clients',
    value: '245',
    label: 'Clientes Cadastrados',
    delta: null,
    gradient: 'linear-gradient(135deg, #F59E0B 0%, #F97316 100%)',
    icon: Users,
    route: 'clientes' as NavRouteId,
  },
];

const SHORTCUTS = [
  { id: 's1', label: 'Nova Locação', icon: CalendarPlus, route: 'locacao' as NavRouteId },
  { id: 's2', label: 'Novo Orçamento', icon: FileText, route: 'orcamentos' as NavRouteId },
  { id: 's3', label: 'Vender no PDV', icon: ShoppingCart, route: 'pdv' as NavRouteId },
  { id: 's4', label: 'Cadastrar Cliente', icon: UserPlus, route: 'clientes' as NavRouteId },
  { id: 's5', label: 'Adicionar Produto', icon: Box, route: 'produtos' as NavRouteId },
  { id: 's6', label: 'Ver Relatórios', icon: BarChart3, route: 'relatorios' as NavRouteId },
];

const CustomTopBarLabel = (props: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: number | string;
  index?: number;
}) => {
  const { x = 0, y = 0, width = 0, value, index } = props;
  if (index !== MONTHLY_RENTALS_DATA.length - 1) return null;
  const cx = Number(x) + Number(width) / 2;
  const cy = Number(y) - 22;
  return (
    <g>
      <rect x={cx - 16} y={cy} width={32} height={18} rx={5} fill="#1E1B3A" />
      <text
        x={cx}
        y={cy + 12.5}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={10}
        fontWeight={700}
      >
        {value}
      </text>
    </g>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenDiagnostics,
  onNotify,
}) => {
  const [tab, setTab] = useState<'visao' | 'hoje'>('visao');
  const [showUpdateCard, setShowUpdateCard] = useState(true);

  return (
    <div className="w-full h-full flex flex-col gap-[0.85rem] p-[1.1rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      {/* 1. Banner (~24%) */}
      <div className="flex-[24] min-h-[7.5rem]">
        <HeroBannerArt activeTab={tab} onTabChange={setTab} />
      </div>

      {tab === 'visao' ? (
        <>
          {/* 2. Four Colored KPI Cards (~13%) */}
          <div className="flex-[13] min-h-[4.7rem] grid grid-cols-4 gap-[0.9rem]">
            {KPI_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.route)}
                  className="relative rounded-[1rem] px-4 py-3 text-white text-left overflow-hidden flex items-center gap-3.5 shadow-[0_6px_18px_rgba(30,27,58,0.12)] transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B2FD8]"
                  style={{ background: card.gradient }}
                >
                  {/* Decorative translucent SVG waves */}
                  <svg
                    viewBox="0 0 240 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none opacity-20"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 70 Q60 40 120 68 T240 52 L240 100 L0 100 Z"
                      fill="#FFFFFF"
                    />
                    <path
                      d="M0 84 Q75 56 155 82 T240 66 L240 100 L0 100 Z"
                      fill="#FFFFFF"
                      opacity="0.6"
                    />
                  </svg>

                  <div className="relative z-10 w-[2.75rem] h-[2.75rem] rounded-xl bg-white/18 flex items-center justify-center shrink-0">
                    <Icon className="w-[1.5rem] h-[1.5rem] text-white" strokeWidth={1.9} />
                  </div>

                  <div className="relative z-10 flex-1 min-w-0">
                    <div className="text-[1.42rem] font-bold leading-none tracking-tight zinc-tabular truncate">
                      {card.value}
                    </div>
                    <div className="text-[0.78rem] text-white/90 font-medium mt-1 truncate">
                      {card.label}
                    </div>
                  </div>

                  {card.delta && (
                    <span className="relative z-10 self-end inline-flex items-center gap-0.5 text-[0.72rem] font-bold text-[#BBF7D0] zinc-tabular shrink-0">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      {card.delta}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* 3. Six Shortcuts (~10%) */}
          <div className="flex-[10] min-h-[4rem] grid grid-cols-6 gap-[0.8rem]">
            {SHORTCUTS.map((sc) => {
              const Icon = sc.icon;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onNavigate(sc.route)}
                  className="zinc-card flex flex-col items-center justify-center gap-1.5 px-2 py-2 hover:border-[#C7B8F6] hover:bg-[#FAF8FF] transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B2FD8]"
                >
                  <Icon className="w-[1.4rem] h-[1.4rem] text-[#5B2FD8]" strokeWidth={1.85} />
                  <span className="text-[0.78rem] font-bold text-[#1E1B3A] text-center leading-tight whitespace-nowrap truncate max-w-full">
                    {sc.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 4. Three White Blocks (~33%): ratio 2.1 : 1 : 1 */}
          <div className="flex-[33] min-h-[11rem] grid grid-cols-[2.1fr_1fr_1fr] gap-[0.9rem]">
            {/* Locações por Mês */}
            <ZincCard className="p-4 flex flex-col">
              <div className="flex items-center justify-between mb-1.5 shrink-0">
                <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#1E1B3A]">
                  <BarChart3 className="w-4 h-4 text-[#5B2FD8]" />
                  <span>Locações por Mês</span>
                </h2>
                <span className="text-[0.72rem] text-[#6B6A86] zinc-tabular">2026</span>
              </div>
              <div className="flex-1 min-h-0 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={MONTHLY_RENTALS_DATA}
                    margin={{ top: 24, right: 8, left: -24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAF7" />
                    <XAxis
                      dataKey="mes"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B6A86' }}
                    />
                    <YAxis
                      domain={[0, 42]}
                      ticks={[0, 10, 20, 30, 40]}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B6A86' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(91, 47, 216, 0.06)' }}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #ECEAF7',
                        boxShadow: '0 6px 20px rgba(30,27,58,0.08)',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [`${val ?? 0} locações`, 'Total']}
                    />
                    <Bar dataKey="valor" radius={[6, 6, 0, 0]} maxBarSize={28}>
                      {MONTHLY_RENTALS_DATA.map((entry, idx) => (
                        <Cell
                          key={entry.mes}
                          fill={idx === MONTHLY_RENTALS_DATA.length - 1 ? '#5B2FD8' : '#8B65EA'}
                        />
                      ))}
                      <LabelList dataKey="valor" content={<CustomTopBarLabel />} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ZincCard>

            {/* Produtos Mais Procurados */}
            <ZincCard className="p-4 flex flex-col">
              <h2 className="flex items-center gap-2 text-[0.9rem] font-bold text-[#1E1B3A] mb-2 shrink-0">
                <Star className="w-4 h-4 text-[#E5B65B] fill-[#E5B65B]" />
                <span className="truncate">Produtos Mais Procurados</span>
              </h2>
              <div className="flex-1 min-h-0 flex flex-col justify-between">
                {TOP_PRODUCTS_DATA.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center gap-2 py-0.5 border-b border-[#F3F2FA] last:border-b-0"
                  >
                    <span className="w-4 text-[0.74rem] font-bold text-[#6B6A86] zinc-tabular shrink-0">
                      {item.rank}
                    </span>
                    <ProductThumbSvg kind={item.key} />
                    <span className="flex-1 min-w-0 text-[0.76rem] font-semibold text-[#1E1B3A] truncate">
                      {item.name}
                    </span>
                    <span className="text-[0.68rem] text-[#6B6A86] zinc-tabular whitespace-nowrap shrink-0">
                      {item.count} locações
                    </span>
                  </div>
                ))}
              </div>
            </ZincCard>

            {/* Próximos Eventos */}
            <ZincCard className="overflow-hidden flex flex-col">
              <div className="bg-[#5B2FD8] px-4 py-2.5 flex items-center justify-between gap-2 shrink-0">
                <h2 className="flex items-center gap-1.5 text-[0.88rem] font-bold text-white truncate">
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span className="truncate">Próximos Eventos</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('agenda')}
                  className="inline-flex items-center gap-0.5 text-[0.72rem] font-semibold text-white/90 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Ver todos</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="flex-1 min-h-0 px-3.5 py-2 flex flex-col justify-around">
                {UPCOMING_EVENTS_DATA.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onNavigate('agenda')}
                    className="w-full text-left flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-[#F7F6FC] transition-colors cursor-pointer border-b border-[#F3F2FA] last:border-b-0"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                        style={{ backgroundColor: ev.dotColor }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 leading-tight">
                        <p className="text-[0.72rem] font-bold text-[#6B6A86] zinc-tabular">
                          {ev.date} {ev.time}
                        </p>
                        <p className="text-[0.8rem] font-semibold text-[#1E1B3A] truncate mt-0.5">
                          {ev.title}
                        </p>
                      </div>
                    </div>
                    <ZincStatusTag label={ev.tag} bg={ev.tagBg} color={ev.tagColor} />
                  </button>
                ))}
              </div>
            </ZincCard>
          </div>

          {/* 5. Financial Strip (~20%): ratio 2 : 1 : 2 */}
          <div className="flex-[20] min-h-[7.2rem] grid grid-cols-[2fr_1fr_2fr] gap-[0.9rem]">
            {/* Financeiro do Mês */}
            <ZincCard className="p-4 flex items-center justify-between gap-3">
              <div className="flex flex-col justify-between h-full min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-[0.9rem] font-bold text-[#1E1B3A]">
                  <Wallet className="w-4 h-4 text-[#16A34A]" />
                  <span>Financeiro do Mês</span>
                </h2>
                <div className="flex items-baseline gap-2">
                  <span className="text-[1.4rem] font-bold text-[#1E1B3A] zinc-tabular leading-none">
                    R$ 32.680,00
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[0.74rem] font-bold text-[#16A34A] zinc-tabular">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    +18%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] px-2.5 py-1.5 flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <p className="text-[0.66rem] text-[#15803D] font-semibold">Receitas</p>
                      <p className="text-[0.76rem] font-bold text-[#14532D] zinc-tabular truncate">
                        R$ 32.680,00
                      </p>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                  </div>
                  <div className="rounded-lg bg-[#FEF2F2] border border-[#FEE2E2] px-2.5 py-1.5 flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <p className="text-[0.66rem] text-[#B91C1C] font-semibold">Despesas</p>
                      <p className="text-[0.76rem] font-bold text-[#7F1D1D] zinc-tabular truncate">
                        R$ 8.750,00
                      </p>
                    </div>
                    <ArrowDownRight className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  </div>
                </div>
              </div>

              <div className="w-[34%] h-[82%] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={FINANCIAL_TREND_DATA} margin={{ top: 6, right: 2, left: 2, bottom: 0 }}>
                    <defs>
                      <linearGradient id="finAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#16A34A" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#16A34A" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <Area
                      type="monotone"
                      dataKey="receita"
                      stroke="#16A34A"
                      strokeWidth={2.2}
                      fill="url(#finAreaGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ZincCard>

            {/* Status da Operação */}
            <button
              type="button"
              onClick={() =>
                onOpenDiagnostics ? onOpenDiagnostics() : onNavigate('configuracoes')
              }
              className="zinc-card p-3.5 flex flex-col justify-between items-center text-center hover:border-[#C7B8F6] hover:bg-[#FAF8FF] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B2FD8]"
              title="Abrir verificação ZiNC base OK e autoteste"
            >
              <span className="flex items-center gap-1.5 text-[0.86rem] font-bold text-[#1E1B3A] self-start">
                <Settings className="w-4 h-4 text-[#5B2FD8]" />
                <span className="truncate">Status da Operação</span>
              </span>
              <span className="flex flex-col items-center gap-1 my-auto">
                <span className="w-9 h-9 rounded-full bg-[#DCFCE7] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                </span>
                <span className="text-[0.78rem] font-bold text-[#16A34A] leading-tight">
                  ZiNC base OK!
                </span>
                <span className="text-[0.66rem] text-[#6B6A86] zinc-tabular">
                  Clique para rodar autoteste
                </span>
              </span>
            </button>

            {/* Atualização do Sistema */}
            {showUpdateCard ? (
              <div
                className="relative rounded-[1rem] p-4 text-white overflow-hidden flex items-center justify-between gap-3 shadow-[0_6px_18px_rgba(59,26,143,0.22)]"
                style={{ background: 'linear-gradient(135deg, #3B1A8F 0%, #6D3BF0 100%)' }}
              >
                <div className="relative z-10 flex flex-col justify-between h-full min-w-0 flex-1">
                  <h2 className="flex items-center gap-2 text-[0.9rem] font-bold text-white">
                    <RefreshCw className="w-4 h-4 shrink-0" />
                    <span>Atualização do Sistema</span>
                  </h2>
                  <p className="text-[0.76rem] text-white/90 leading-snug">
                    Uma nova versão está disponível no{' '}
                    <strong className="text-[#F8E3A3]">GitHub</strong>.
                    <br />
                    Deseja fazer o backup e atualizar agora?
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onNotify(
                          'Prévia do design: a atualização assistida com backup será ativada no Prompt 21.',
                          'info'
                        )
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-[0.75rem] font-bold shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Atualizar Agora
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUpdateCard(false);
                        onNotify('Aviso de atualização adiado nesta prévia.', 'info');
                      }}
                      className="px-3.5 py-1.5 rounded-lg border border-white/60 hover:bg-white/12 text-white text-[0.75rem] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Depois
                    </button>
                  </div>
                </div>

                {/* Cloud with upward arrow and green checkmark SVG */}
                <svg viewBox="0 0 110 86" className="w-[5.8rem] h-[4.5rem] shrink-0" aria-hidden="true">
                  <defs>
                    <linearGradient id="cloudGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <stop offset="100%" stopColor="#DDD6FE" stopOpacity="0.88" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M28 66 H82 C94 66 102 58 102 47 C102 37 94 29 84 29 C81 16 69 7 55 7 C39 7 27 19 26 34 C15 35 7 43 7 52 C7 60 15 66 28 66 Z"
                    fill="url(#cloudGrad)"
                  />
                  {/* Upward arrow inside cloud */}
                  <path
                    d="M54 53 V29 M44 38 L54 27 L64 38"
                    fill="none"
                    stroke="#5B2FD8"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Green check badge */}
                  <circle cx="84" cy="60" r="14" fill="#16A34A" stroke="#5B2FD8" strokeWidth="2.5" />
                  <path
                    d="M77.5 60 L82 64.5 L90.5 55.5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            ) : (
              <ZincCard className="p-4 flex flex-col items-center justify-center text-center gap-2">
                <p className="text-[0.82rem] font-bold text-[#1E1B3A]">
                  Sistema atualizado (v1.0.0)
                </p>
                <p className="text-[0.72rem] text-[#6B6A86]">
                  Nenhuma atualização pendente exibida.
                </p>
                <ZincButton size="sm" variant="secondary" onClick={() => setShowUpdateCard(true)}>
                  Mostrar cartão de atualização
                </ZincButton>
              </ZincCard>
            )}
          </div>
        </>
      ) : (
        /* Aba "Hoje" — prévia operacional sem rolagem */
        <div className="flex-1 min-h-0 grid grid-cols-3 gap-[0.9rem]">
          <ZincCard className="p-4 flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#1E1B3A]">
              <Clock className="w-4 h-4 text-[#B0185A]" />
              <span>Atenção imediata</span>
            </h2>
            {[
              { title: 'Sinal em aberto · LOC-2026-0041', meta: 'Mariana Souza · R$ 1.725,00', action: 'Receber' },
              { title: 'Contrato sem assinatura', meta: 'Lucas & Camila · Casamento', action: 'Abrir' },
              { title: 'Devolução prevista hoje', meta: 'Buffet Primavera · 140 peças', action: 'Conferir' },
              { title: 'Opção expira em 4 horas', meta: 'ORC-2026-0118 · Grupo Horizon', action: 'WhatsApp' },
            ].map((row) => (
              <div
                key={row.title}
                className="flex items-center justify-between gap-2 py-2 border-b border-[#F3F2FA] last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="text-[0.8rem] font-semibold text-[#1E1B3A] truncate">{row.title}</p>
                  <p className="text-[0.72rem] text-[#6B6A86] truncate">{row.meta}</p>
                </div>
                <ZincButton
                  size="sm"
                  variant="secondary"
                  onClick={() => onNotify(`Ação "${row.action}" disponível no Prompt 17.`, 'info')}
                >
                  {row.action}
                </ZincButton>
              </div>
            ))}
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#1E1B3A]">
              <Truck className="w-4 h-4 text-[#5B2FD8]" />
              <span>Movimento de hoje</span>
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Peças na rua', val: '248' },
                { label: 'Ocupação hoje', val: '64%' },
                { label: 'Entregas / saídas', val: '3' },
                { label: 'A receber hoje', val: 'R$ 5.170' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-[#F8F7FC] border border-[#ECEAF7] p-3"
                >
                  <p className="text-[0.7rem] text-[#6B6A86] font-medium">{stat.label}</p>
                  <p className="text-[1.15rem] font-bold text-[#1E1B3A] zinc-tabular mt-0.5">
                    {stat.val}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-auto rounded-xl bg-[#EFEAFE]/60 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#5B2FD8]" />
                <span className="text-[0.78rem] font-semibold text-[#1E1B3A]">
                  3 etapas do dia pendentes
                </span>
              </div>
              <ZincButton size="sm" onClick={() => onNavigate('etapas')}>
                Ver etapas
              </ZincButton>
            </div>
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#1E1B3A]">
              <MessageCircle className="w-4 h-4 text-[#22C55E]" />
              <span>Fila WhatsApp de hoje</span>
            </h2>
            {[
              { name: 'Mariana Souza', reason: 'Lembrete de entrega · Amanhã 14h' },
              { name: 'Renata Oliveira', reason: 'Follow-up de orçamento (2 dias)' },
              { name: 'Clube Aurora', reason: 'Confirmação de reserva' },
            ].map((msg) => (
              <div
                key={msg.name}
                className="flex items-center justify-between gap-2 py-2 border-b border-[#F3F2FA] last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="text-[0.8rem] font-semibold text-[#1E1B3A] truncate">{msg.name}</p>
                  <p className="text-[0.72rem] text-[#6B6A86] truncate">{msg.reason}</p>
                </div>
                <ZincButton size="sm" variant="outline" onClick={() => onNavigate('whatsapp')}>
                  Abrir
                </ZincButton>
              </div>
            ))}
            <div className="mt-auto pt-2 text-[0.72rem] text-[#6B6A86]">
              Prévia visual da aba Hoje — será ligada aos dados reais no Prompt 17.
            </div>
          </ZincCard>
        </div>
      )}
    </div>
  );
};
