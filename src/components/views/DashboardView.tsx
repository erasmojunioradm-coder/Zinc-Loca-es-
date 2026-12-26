import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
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
import { type NavRouteId } from '../../design/tokens';
import { useLiveDashboardData } from '../../modules/painel/useLiveDashboardData';
import { useWhatsAppStore } from '../../modules/whatsapp/whatsappStore';
import { useBackupStore } from '../../modules/backup/backupStore';
import { isRemoteVersionNewer } from '../../modules/backup/githubUpdateService';
import { useAlertsStore } from '../../modules/painel/dashboardEngine';
import { triggerFileDownload } from '../../modules/relatorios/exportHelpers';
import { formatBRL } from '../../shared/utils/money';
import { BRAND_CONFIG } from '../../config/brand.config';
import { ZINC_VERSION } from '../../version';
import { HeroBannerArt } from '../brand/HeroBannerArt';
import { ProductThumbSvg } from '../brand/ProductThumbSvg';
import { ZincButton, ZincCard, ZincStatusTag } from '../ui/ZincPrimitives';

interface DashboardViewProps {
  onNavigate: (route: NavRouteId) => void;
  onOpenDiagnostics?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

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
  if (index !== 11 || Number(value ?? 0) === 0) return null;
  const cx = Number(x) + Number(width) / 2;
  const cy = Number(y) - 22;
  return (
    <g>
      <rect x={cx - 16} y={cy} width={32} height={18} rx={5} fill="#0E1A3B" />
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

  const { snapshot } = useLiveDashboardData();
  const waQueue = useWhatsAppStore((s) => s.queue);
  const installedVersion = useBackupStore((s) => s.installedVersion);
  const checkState = useBackupStore((s) => s.checkState);
  const availableRelease = useBackupStore((s) => s.availableRelease);
  const backupSettings = useBackupStore((s) => s.settings);
  const setWizardOpen = useBackupStore((s) => s.setWizardOpen);
  const createFullBackup = useBackupStore((s) => s.createFullBackup);
  const simulateTestUpdate = useBackupStore((s) => s.simulateTestUpdate);
  const dismissTestOrVersion = useBackupStore((s) => s.dismissTestOrVersion);
  const lastBackupIso = useAlertsStore((s) => s.lastBackupIso);

  const hasValidUpdate = Boolean(
    availableRelease &&
      (availableRelease.isSimulatedTest ||
        (checkState === 'update_available' &&
          isRemoteVersionNewer(availableRelease.version, installedVersion)))
  );

  const effectiveBackupIso = backupSettings.lastBackupAtIso ?? lastBackupIso;
  const backupOverdueDays = useMemo(() => {
    if (!effectiveBackupIso) return 99;
    return Math.floor((Date.now() - new Date(effectiveBackupIso).getTime()) / (1000 * 60 * 60 * 24));
  }, [effectiveBackupIso]);

  const pendingWaToday = useMemo(
    () => waQueue.filter((q) => q.status === 'pendente').slice(0, 4),
    [waQueue]
  );

  const kpiCards = useMemo(
    () => [
      {
        id: 'active',
        value: String(snapshot.activeRentalsCount),
        label: 'Locações Ativas',
        delta: snapshot.activeRentalsDeltaLabel,
        gradient: 'linear-gradient(135deg, #0A1E6E 0%, #163BB8 55%, #2B59EE 100%)',
        icon: CalendarCheck,
        route: 'locacao' as NavRouteId,
      },
      {
        id: 'quotes',
        value: String(snapshot.openQuotesCount),
        label: 'Orçamentos em aberto',
        delta: null as string | null,
        gradient: 'linear-gradient(135deg, #9A7228 0%, #C99F49 58%, #E5C272 100%)',
        icon: Handshake,
        route: 'orcamentos' as NavRouteId,
      },
      {
        id: 'sales',
        value: formatBRL(snapshot.monthlySalesCents),
        label: 'Vendas do Mês (Locações + PDV)',
        delta: null as string | null,
        gradient: 'linear-gradient(135deg, #047857 0%, #10B981 100%)',
        icon: CircleDollarSign,
        route: 'pdv' as NavRouteId,
      },
      {
        id: 'clients',
        value: String(snapshot.customersCount),
        label: 'Clientes Cadastrados',
        delta: null as string | null,
        gradient: 'linear-gradient(135deg, #F59E0B 0%, #F97316 100%)',
        icon: Users,
        route: 'clientes' as NavRouteId,
      },
    ],
    [snapshot]
  );

  const maxMonthlyCount = useMemo(() => {
    const maxVal = Math.max(4, ...snapshot.monthlyRentalsChart.map((m) => m.valor));
    return Math.ceil(maxVal / 5) * 5 + 2;
  }, [snapshot.monthlyRentalsChart]);

  if (snapshot.isEmptyWorkspace) {
    return (
      <div className="w-full h-full flex flex-col gap-4 p-[1.1rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
        <div className="h-[8.5rem] shrink-0">
          <HeroBannerArt activeTab={tab} onTabChange={setTab} />
        </div>
        <ZincCard className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
          <div className="w-14 h-14 rounded-2xl bg-[#E8EEFC] flex items-center justify-center text-[#163BB8]">
            <Box className="w-7 h-7" />
          </div>
          <h2 className="text-[1.15rem] font-bold text-[#0E1A3B]">
            Comece cadastrando seu primeiro produto
          </h2>
          <p className="text-[0.84rem] text-[#526082] max-w-md">
            Assim que você adicionar itens ao catálogo e registrar sua primeira locação ou orçamento, o painel passa a exibir números, gráficos e alertas em tempo real.
          </p>
          <div className="flex items-center gap-2 mt-1">
            <ZincButton variant="primary" onClick={() => onNavigate('produtos')}>
              <Box className="w-4 h-4" />
              Cadastrar produto
            </ZincButton>
            <ZincButton variant="secondary" onClick={() => onNavigate('locacao')}>
              Nova locação
            </ZincButton>
          </div>
        </ZincCard>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-[0.75rem] 2xl:gap-[0.85rem] p-[0.9rem] 2xl:p-[1.1rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* 1. Banner (~24%) */}
      <div className="flex-[24] min-h-[7.5rem]">
        <HeroBannerArt activeTab={tab} onTabChange={setTab} />
      </div>

      {tab === 'visao' ? (
        <>
          {/* 2. Four Colored KPI Cards (~13%) */}
          <div className="flex-[13] min-h-[4.7rem] grid grid-cols-4 gap-[0.9rem]">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.route)}
                  className="relative rounded-[1rem] px-4 py-3 text-white text-left overflow-hidden flex items-center gap-3.5 shadow-[0_6px_18px_rgba(14, 26, 59,0.12)] transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163BB8]"
                  style={{ background: card.gradient }}
                >
                  <svg
                    viewBox="0 0 240 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none opacity-20"
                    aria-hidden="true"
                  >
                    <path d="M0 70 Q60 40 120 68 T240 52 L240 100 L0 100 Z" fill="#FFFFFF" />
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
                    <div className="text-[0.76rem] text-white/90 font-medium mt-1 truncate">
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
                  className="zinc-card flex flex-col items-center justify-center gap-1.5 px-2 py-2 hover:border-[#9BB3F2] hover:bg-[#F5F8FE] transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163BB8]"
                >
                  <Icon className="w-[1.4rem] h-[1.4rem] text-[#163BB8]" strokeWidth={1.85} />
                  <span className="text-[0.78rem] font-bold text-[#0E1A3B] text-center leading-tight whitespace-nowrap truncate max-w-full">
                    {sc.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 4. Three White Blocks (~33%): ratio 2.1 : 1 : 1 */}
          <div className="flex-[33] min-h-[11rem] grid grid-cols-[2.1fr_1fr_1fr] gap-[0.9rem]">
            {/* Locações por Mês (real data) */}
            <ZincCard className="p-4 flex flex-col">
              <div className="flex items-center justify-between mb-1.5 shrink-0">
                <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#0E1A3B]">
                  <BarChart3 className="w-4 h-4 text-[#163BB8]" />
                  <span>Locações por Mês</span>
                </h2>
                <span className="text-[0.72rem] text-[#526082] zinc-tabular">2026 (dados reais)</span>
              </div>
              <div className="flex-1 min-h-0 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={snapshot.monthlyRentalsChart}
                    margin={{ top: 24, right: 8, left: -24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#DCE3F2" />
                    <XAxis
                      dataKey="mes"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#526082' }}
                    />
                    <YAxis
                      domain={[0, maxMonthlyCount]}
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#526082' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(22, 59, 184, 0.06)' }}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #DCE3F2',
                        boxShadow: '0 6px 20px rgba(14,26,59,0.08)',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [`${val ?? 0} locação(ões)`, 'Total']}
                    />
                    <Bar dataKey="valor" radius={[6, 6, 0, 0]} maxBarSize={28}>
                      {snapshot.monthlyRentalsChart.map((entry, idx) => (
                        <Cell
                          key={entry.mes}
                          fill={idx === 11 ? '#163BB8' : '#4C74E8'}
                        />
                      ))}
                      <LabelList dataKey="valor" content={<CustomTopBarLabel />} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ZincCard>

            {/* Produtos Mais Procurados (real data) */}
            <ZincCard className="p-4 flex flex-col">
              <h2 className="flex items-center gap-2 text-[0.9rem] font-bold text-[#0E1A3B] mb-2 shrink-0">
                <Star className="w-4 h-4 text-[#DFBC72] fill-[#DFBC72]" />
                <span className="truncate">Produtos Mais Procurados</span>
              </h2>
              <div className="flex-1 min-h-0 flex flex-col justify-between">
                {snapshot.topProducts.length === 0 ? (
                  <p className="text-[0.76rem] text-[#7C88A8] my-auto text-center">
                    Nenhuma locação registrada ainda.
                  </p>
                ) : (
                  snapshot.topProducts.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 py-0.5 border-b border-[#F1F5FC] last:border-b-0"
                    >
                      <span className="w-4 text-[0.74rem] font-bold text-[#526082] zinc-tabular shrink-0">
                        {item.rank}
                      </span>
                      {item.photoUrl ? (
                        <img
                          src={item.photoUrl}
                          alt={item.name}
                          className="w-7 h-7 rounded-md object-cover border border-[#DCE3F2] shrink-0"
                        />
                      ) : (
                        <ProductThumbSvg kind={item.fallbackKey} />
                      )}
                      <span className="flex-1 min-w-0 text-[0.76rem] font-semibold text-[#0E1A3B] truncate">
                        {item.name}
                      </span>
                      <span className="text-[0.68rem] text-[#526082] zinc-tabular whitespace-nowrap shrink-0">
                        {item.count} loc.
                      </span>
                    </div>
                  ))
                )}
              </div>
            </ZincCard>

            {/* Próximos Eventos (real data) */}
            <ZincCard className="min-h-0 overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-[#0B2172] via-[#163BB8] to-[#204AD8] px-4 py-2.5 flex items-center justify-between gap-2 shrink-0 border-b border-[#DFBC72]/45">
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
                {snapshot.upcomingEvents.length === 0 ? (
                  <p className="text-[0.76rem] text-[#7C88A8] text-center">
                    Nenhum evento futuro agendado.
                  </p>
                ) : (
                  snapshot.upcomingEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onNavigate('agenda')}
                      className="w-full text-left flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-[#F3F6FC] transition-colors cursor-pointer border-b border-[#F1F5FC] last:border-b-0"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                          style={{ backgroundColor: ev.dotColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 leading-tight">
                          <p className="text-[0.72rem] font-bold text-[#526082] zinc-tabular">
                            {ev.date} {ev.time}
                          </p>
                          <p className="text-[0.8rem] font-semibold text-[#0E1A3B] truncate mt-0.5">
                            {ev.title}
                          </p>
                        </div>
                      </div>
                      <ZincStatusTag label={ev.tag} bg={ev.tagBg} color={ev.tagColor} />
                    </button>
                  ))
                )}
              </div>
            </ZincCard>
          </div>

          {/* 5. Financial Strip (~20%): ratio 2 : 1 : 2 */}
          <div className="flex-[20] min-h-[7.2rem] grid grid-cols-[2fr_1fr_2fr] gap-[0.9rem]">
            {/* Financeiro do Mês (real totals) */}
            <ZincCard className="p-3.5 2xl:p-4 flex items-center justify-between gap-3">
              <div className="flex flex-col justify-between h-full min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-[0.9rem] font-bold text-[#0E1A3B]">
                  <Wallet className="w-4 h-4 text-[#16A34A]" />
                  <span>Financeiro do Mês</span>
                </h2>
                <div className="flex items-baseline gap-2">
                  <span className="text-[1.32rem] font-bold text-[#0E1A3B] zinc-tabular leading-none">
                    {formatBRL(snapshot.monthlyBalanceCents)}
                  </span>
                  <span className="text-[0.68rem] font-semibold text-[#526082]">
                    saldo previsto
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] px-2.5 py-1 flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <p className="text-[0.68rem] text-[#15803D] font-semibold leading-tight">Receitas</p>
                      <p className="text-[0.78rem] font-bold text-[#14532D] zinc-tabular truncate leading-tight">
                        {formatBRL(snapshot.monthlySalesCents)}
                      </p>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                  </div>
                  <div className="rounded-lg bg-[#FEF2F2] border border-[#FEE2E2] px-2.5 py-1 flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <p className="text-[0.68rem] text-[#B91C1C] font-semibold leading-tight">Despesas</p>
                      <p className="text-[0.78rem] font-bold text-[#7F1D1D] zinc-tabular truncate leading-tight">
                        {formatBRL(snapshot.monthlyExpensesCents)}
                      </p>
                    </div>
                    <ArrowDownRight className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  </div>
                </div>
              </div>

              <div className="w-[34%] h-[82%] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={snapshot.financialTrendChart}
                    margin={{ top: 6, right: 2, left: 2, bottom: 0 }}
                  >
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

            {/* Status da Operação (green when OK, yellow/red with issues list) */}
            <button
              type="button"
              onClick={() =>
                snapshot.operationHealth.status === 'ok'
                  ? onOpenDiagnostics
                    ? onOpenDiagnostics()
                    : onNavigate('configuracoes')
                  : onNavigate('etapas')
              }
              className={`zinc-card p-3.5 flex flex-col justify-between items-center text-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163BB8] ${
                snapshot.operationHealth.status === 'critical'
                  ? 'border-[#FCA5A5] bg-[#FEF2F2]/70'
                  : snapshot.operationHealth.status === 'warning'
                  ? 'border-[#FCD34D] bg-[#FFFBEB]/80'
                  : 'hover:border-[#9BB3F2] hover:bg-[#F5F8FE]'
              }`}
              title="Status operacional em tempo real"
            >
              <span className="flex items-center gap-1.5 text-[0.84rem] font-bold text-[#0E1A3B] self-start">
                <Settings className="w-4 h-4 text-[#163BB8]" />
                <span className="truncate">Status da Operação</span>
              </span>
              <span className="flex flex-col items-center gap-1 my-auto">
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center ${
                    snapshot.operationHealth.status === 'critical'
                      ? 'bg-[#FEE2E2]'
                      : snapshot.operationHealth.status === 'warning'
                      ? 'bg-[#FEF3C7]'
                      : 'bg-[#DCFCE7]'
                  }`}
                >
                  {snapshot.operationHealth.status === 'ok' ? (
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                  ) : (
                    <AlertTriangle
                      className={`w-5 h-5 ${
                        snapshot.operationHealth.status === 'critical'
                          ? 'text-[#DC2626]'
                          : 'text-[#D97706]'
                      }`}
                    />
                  )}
                </span>
                <span
                  className={`text-[0.76rem] font-bold leading-tight ${
                    snapshot.operationHealth.status === 'critical'
                      ? 'text-[#B91C1C]'
                      : snapshot.operationHealth.status === 'warning'
                      ? 'text-[#B45309]'
                      : 'text-[#16A34A]'
                  }`}
                >
                  {snapshot.operationHealth.headline}
                </span>
                <span className="text-[0.68rem] text-[#526082] line-clamp-2">
                  {snapshot.operationHealth.issues.length > 0
                    ? snapshot.operationHealth.issues.join(' · ')
                    : 'Clique para rodar autoteste'}
                </span>
              </span>
            </button>

            {/* Atualização do Sistema */}
            {showUpdateCard ? (
              <div
                className="relative rounded-[1rem] p-3.5 2xl:p-4 text-white overflow-hidden flex items-center justify-between gap-3 shadow-[0_8px_22px_rgba(10,30,110,0.28)] border border-[#DFBC72]/40"
                style={{ background: 'linear-gradient(135deg, #081A63 0%, #163BB8 62%, #2450E0 100%)' }}
              >
                <div className="relative z-10 flex flex-col justify-between h-full min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-[0.9rem] font-bold text-white truncate">
                      <RefreshCw className="w-4 h-4 shrink-0" />
                      <span>
                        {hasValidUpdate && availableRelease
                          ? `Nova versão ${availableRelease.tagName}!`
                          : 'Atualização do Sistema'}
                      </span>
                    </h2>
                    {backupOverdueDays >= 7 && !hasValidUpdate && (
                      <span className="px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[0.68rem] font-bold shrink-0">
                        Sem backup há +7d
                      </span>
                    )}
                  </div>

                  {hasValidUpdate && availableRelease ? (
                    <p className="text-[0.74rem] text-white/90 leading-snug line-clamp-2">
                      {availableRelease.isSimulatedTest
                        ? 'Modo de teste ativo · Backup ZIP automático antes de instalar.'
                        : 'Atualização segura via GitHub com backup automático antes de instalar.'}
                    </p>
                  ) : (
                    <p className="text-[0.75rem] text-white/90 leading-snug">
                      Versão <strong className="text-[#FFF0C4]">v{installedVersion || ZINC_VERSION}</strong> ·{' '}
                      {checkState === 'up_to_date'
                        ? 'Você já está na versão mais recente.'
                        : backupOverdueDays >= 7
                        ? 'Recomendamos salvar seu backup hoje.'
                        : 'Backup em dia e sistema pronto.'}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {hasValidUpdate ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setWizardOpen(true)}
                          className="zinc-gold-btn px-3 py-1.5 rounded-lg text-[0.73rem] font-bold shadow-sm transition-all whitespace-nowrap cursor-pointer"
                        >
                          Fazer backup e atualizar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dismissTestOrVersion('tomorrow');
                            onNotify('Lembraremos você amanhã.', 'info');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E6CE96]/55 hover:bg-white/12 text-white text-[0.72rem] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Lembrar amanhã
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await createFullBackup({ reason: 'manual' });
                            if (res.ok && res.record && res.zipBytes) {
                              triggerFileDownload(res.zipBytes, res.record.fileName, 'application/zip');
                              onNotify(`Backup "${res.record.fileName}" salvo e verificado!`, 'success');
                            } else {
                              onNotify(res.error || 'Falha ao gerar backup.', 'warning');
                            }
                          }}
                          className="zinc-gold-btn px-3 py-1.5 rounded-lg text-[0.73rem] font-bold shadow-sm transition-all whitespace-nowrap cursor-pointer"
                        >
                          Fazer Backup Agora
                        </button>
                        {import.meta.env.DEV && (
                          <button
                            type="button"
                            onClick={() => {
                              simulateTestUpdate('1.0.1');
                              setWizardOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-white/60 hover:bg-white/12 text-white text-[0.72rem] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Simular 1.0.1
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowUpdateCard(false);
                            onNotify('Aviso recolhido.', 'info');
                          }}
                          className="px-2 py-1.5 rounded-lg hover:bg-white/12 text-white/85 text-[0.72rem] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Depois
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <svg viewBox="0 0 110 86" className="w-[5.4rem] h-[4.2rem] shrink-0" aria-hidden="true">
                  <defs>
                    <linearGradient id="cloudGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <stop offset="100%" stopColor="#D7E2FA" stopOpacity="0.9" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M28 66 H82 C94 66 102 58 102 47 C102 37 94 29 84 29 C81 16 69 7 55 7 C39 7 27 19 26 34 C15 35 7 43 7 52 C7 60 15 66 28 66 Z"
                    fill="url(#cloudGrad)"
                  />
                  <path
                    d="M54 53 V29 M44 38 L54 27 L64 38"
                    fill="none"
                    stroke="#163BB8"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="84" cy="60" r="14" fill="#16A34A" stroke="#163BB8" strokeWidth="2.5" />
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
                <p className="text-[0.82rem] font-bold text-[#0E1A3B]">
                  {BRAND_CONFIG.shortName} v{ZINC_VERSION}
                </p>
                <p className="text-[0.72rem] text-[#526082]">
                  Cartão de atualização recolhido.
                </p>
                <ZincButton size="sm" variant="secondary" onClick={() => setShowUpdateCard(true)}>
                  Mostrar novamente
                </ZincButton>
              </ZincCard>
            )}
          </div>
        </>
      ) : (
        /* Aba "Hoje" — visão operacional com dados reais */
        <div className="flex-1 min-h-0 grid grid-cols-3 gap-[0.9rem]">
          {/* Coluna 1: O que exige minha atenção agora */}
          <ZincCard className="p-4 flex flex-col gap-2.5 min-h-0 overflow-hidden">
            <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#0E1A3B] shrink-0">
              <Clock className="w-4 h-4 text-[#B0185A]" />
              <span>O que exige minha atenção agora</span>
            </h2>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5FC] pr-1">
              {snapshot.attentionNow.length === 0 ? (
                <p className="text-[0.78rem] text-[#15803D] font-semibold py-6 text-center">
                  Tudo em dia por aqui!
                </p>
              ) : (
                snapshot.attentionNow.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[0.78rem] font-bold truncate ${
                          row.tone === 'red' ? 'text-[#B91C1C]' : 'text-[#0E1A3B]'
                        }`}
                      >
                        {row.title}
                      </p>
                      <p className="text-[0.7rem] text-[#526082] truncate">{row.meta}</p>
                    </div>
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      onClick={() => onNavigate(row.route)}
                    >
                      {row.action}
                    </ZincButton>
                  </div>
                ))
              )}
            </div>
          </ZincCard>

          {/* Coluna 2: Indicadores em tempo real + Mini-agenda do dia */}
          <ZincCard className="p-4 flex flex-col gap-2.5 min-h-0 overflow-hidden">
            <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#0E1A3B] shrink-0">
              <Truck className="w-4 h-4 text-[#163BB8]" />
              <span>Movimento de hoje</span>
            </h2>
            <div className="grid grid-cols-2 gap-2 shrink-0">
              {[
                { label: 'Peças na rua', val: String(snapshot.todayStats.piecesOnStreet) },
                { label: 'Ocupação hoje', val: `${snapshot.todayStats.occupancyPercent}%` },
                { label: 'Saídas / eventos hoje', val: String(snapshot.todayStats.todayDepartures) },
                { label: 'A receber hoje', val: formatBRL(snapshot.todayStats.receivableTodayCents) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-[#F3F6FC] border border-[#DCE3F2] p-2.5"
                >
                  <p className="text-[0.68rem] text-[#526082] font-medium">{stat.label}</p>
                  <p className="text-[1.06rem] font-bold text-[#0E1A3B] zinc-tabular mt-0.5">
                    {stat.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto pt-1">
              <p className="text-[0.72rem] font-bold text-[#526082] uppercase tracking-wide">
                Mini-agenda de hoje
              </p>
              {snapshot.todayMiniAgenda.length === 0 ? (
                <p className="text-[0.74rem] text-[#7C88A8]">Nenhum compromisso hoje na agenda.</p>
              ) : (
                snapshot.todayMiniAgenda.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate('agenda')}
                    className="w-full text-left rounded-lg px-2.5 py-1.5 flex items-center gap-2 text-[0.73rem] font-semibold cursor-pointer hover:opacity-90"
                    style={{ backgroundColor: item.colorBg, color: item.colorText }}
                  >
                    <span className="zinc-tabular font-bold shrink-0">{item.time}</span>
                    <span className="truncate">{item.title}</span>
                  </button>
                ))
              )}
            </div>

            <div className="shrink-0 rounded-xl bg-[#E8EEFC]/70 p-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#163BB8]" />
                <span className="text-[0.76rem] font-semibold text-[#0E1A3B]">
                  {snapshot.menuBadges.etapas} etapa(s) pendente(s) hoje
                </span>
              </div>
              <ZincButton size="sm" onClick={() => onNavigate('etapas')}>
                Ver etapas
              </ZincButton>
            </div>
          </ZincCard>

          {/* Coluna 3: Fila WhatsApp de hoje (real) */}
          <ZincCard className="p-4 flex flex-col gap-2.5 min-h-0 overflow-hidden">
            <h2 className="flex items-center gap-2 text-[0.92rem] font-bold text-[#0E1A3B] shrink-0">
              <MessageCircle className="w-4 h-4 text-[#22C55E]" />
              <span>Fila WhatsApp de hoje</span>
            </h2>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5FC] pr-1">
              {pendingWaToday.length === 0 ? (
                <p className="text-[0.78rem] text-[#15803D] font-semibold py-6 text-center">
                  Nenhuma mensagem pendente na fila!
                </p>
              ) : (
                pendingWaToday.map((msg) => (
                  <div
                    key={msg.id}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[0.8rem] font-semibold text-[#0E1A3B] truncate">
                        {msg.clienteNome}
                      </p>
                      <p className="text-[0.72rem] text-[#526082] truncate">{msg.motivo}</p>
                    </div>
                    <ZincButton size="sm" variant="outline" onClick={() => onNavigate('whatsapp')}>
                      Abrir
                    </ZincButton>
                  </div>
                ))
              )}
            </div>
            <div className="shrink-0 pt-2 border-t border-[#F1F5FC] flex items-center justify-between">
              <span className="text-[0.72rem] text-[#526082]">
                {snapshot.menuBadges.whatsapp} pendente(s) no total
              </span>
              <ZincButton size="sm" variant="secondary" onClick={() => onNavigate('whatsapp')}>
                Abrir Central
              </ZincButton>
            </div>
          </ZincCard>
        </div>
      )}
    </div>
  );
};
