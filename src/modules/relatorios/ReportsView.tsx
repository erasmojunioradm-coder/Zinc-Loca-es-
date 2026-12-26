import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  MessageCircle,
  Printer,
  Search,
} from 'lucide-react';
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
  ZincButton,
  ZincCard,
  ZincPagination,
  ZincSelect,
} from '../../shared/ui';
import { formatDateBR, todayLocal } from '../../shared/utils/dates';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { printCurrentViewWithTitle } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { getActivePermissionContext } from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useStockStore } from '../estoque/stockStore';
import { computeMonthlyDre } from '../financeiro/financeCalculations';
import {
  buildAllPayables,
  buildAllReceivables,
  computeSellerCommissions,
  useFinanceStore,
} from '../financeiro/financeStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useOperationStore } from '../operacao/operationStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import { usePdvStore } from '../pdv/pdvStore';
import { defaultWhatsAppProvider } from '../whatsapp/whatsappProvider';
import {
  buildCsvContent,
  buildMinimalXlsxBytes,
  triggerFileDownload,
} from './exportHelpers';
import {
  buildReportOutput,
  REPORT_CATALOG,
  resolvePeriodRange,
  type PeriodPreset,
  type ReportCategoryId,
} from './reportsEngine';

const ROWS_PER_PAGE = 5;

const PERIOD_OPTIONS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'hoje', label: 'Hoje' },
  { value: 'semana', label: 'Semana (7 dias)' },
  { value: 'mes', label: 'Mês atual' },
  { value: 'ano', label: 'Ano atual' },
  { value: 'personalizado', label: 'Personalizado' },
];

export const ReportsView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const todayIso = todayLocal();
  const [selectedId, setSelectedId] = useState<ReportCategoryId>('resumo_dono');
  const [preset, setPreset] = useState<PeriodPreset>('mes');
  const [customStart, setCustomStart] = useState<string>(`${todayIso.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState<string>(todayIso);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  const accessState = useSyncExternalStore(
    useAccessStore.subscribe,
    useAccessStore.getState,
    useAccessStore.getState
  );
  const { users, roles, currentUserId, isAuthenticated, company, rentalRules, logAudit } = accessState;
  const { isHeadlessTest } = getActivePermissionContext();
  const currentUser = users.find((u) => u.id === currentUserId && u.ativo) ?? null;
  const currentRole = currentUser ? roles.find((r) => r.id === currentUser.papelId) : null;
  const canViewReports =
    isHeadlessTest ||
    Boolean(
      isAuthenticated &&
        currentRole &&
        (currentRole.sensitive.verFinanceiro ||
          currentRole.modules.relatorios?.includes('ver'))
    );

  const rentals = useRentalsStore((s) => s.rentals);
  const addendums = useAdvancedRentalsStore((s) => s.addendums);
  const quotes = useQuotesStore((s) => s.quotes);
  const { sales, register, pastRegisters } = usePdvStore();
  const { items: products, categories } = useCatalogStore();
  const customers = useCustomersStore((s) => s.customers);
  const { maintenanceOrders, lostDemands } = useStockStore();
  const { manualReceivables, linkedOverrides, payables, paidCommissions } = useFinanceStore();
  const { dailySteps, cardsByRentalId } = useOperationStore();

  const period = useMemo(
    () => resolvePeriodRange(preset, todayIso, customStart, customEnd),
    [preset, todayIso, customStart, customEnd]
  );

  const receivables = useMemo(
    () =>
      buildAllReceivables({
        rentals,
        addendums,
        sales,
        manualReceivables,
        linkedOverrides,
        rentalRules,
        todayIso,
      }),
    [rentals, addendums, sales, manualReceivables, linkedOverrides, rentalRules, todayIso]
  );

  const computedPayables = useMemo(
    () => buildAllPayables(payables, todayIso),
    [payables, todayIso]
  );

  const commissions = useMemo(
    () =>
      computeSellerCommissions({
        monthPrefix: period.startIso.slice(0, 7),
        users,
        sales,
        rentals,
        paidCommissions,
      }),
    [period.startIso, users, sales, rentals, paidCommissions]
  );

  const dre = useMemo(
    () =>
      computeMonthlyDre({
        monthPrefix: period.startIso.slice(0, 7),
        receivables,
        payables: computedPayables,
        commissionsCents: commissions.reduce((s, c) => s + c.comissaoCents, 0),
      }),
    [period.startIso, receivables, computedPayables, commissions]
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return REPORT_CATALOG;
    return REPORT_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.categoryGroup.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const groupedCatalog = useMemo(() => {
    const map = new Map<string, typeof REPORT_CATALOG>();
    for (const item of filteredCatalog) {
      const list = map.get(item.categoryGroup) ?? [];
      list.push(item);
      map.set(item.categoryGroup, list);
    }
    return Array.from(map.entries());
  }, [filteredCatalog]);

  const report = useMemo(
    () =>
      buildReportOutput(selectedId, {
        todayIso,
        period,
        rentals,
        addendums,
        quotes,
        sales,
        register,
        pastRegisters,
        products,
        categories,
        customers,
        maintenanceOrders,
        lostDemands,
        receivables,
        payables: computedPayables,
        dre,
        commissions,
        dailySteps,
        cardsByRentalId,
        users,
        companyName: resolveCompanyDisplayName(company.nomeFantasia),
      }),
    [
      selectedId,
      todayIso,
      period,
      rentals,
      addendums,
      quotes,
      sales,
      register,
      pastRegisters,
      products,
      categories,
      customers,
      maintenanceOrders,
      lostDemands,
      receivables,
      computedPayables,
      dre,
      commissions,
      dailySteps,
      cardsByRentalId,
      users,
      company.nomeFantasia,
    ]
  );

  const totalPages = Math.max(1, Math.ceil(report.rows.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = report.rows.slice(
    (safePage - 1) * ROWS_PER_PAGE,
    safePage * ROWS_PER_PAGE
  );

  const handleSelectReport = (id: ReportCategoryId) => {
    setSelectedId(id);
    setPage(1);
    setCopiedWhatsApp(false);
  };

  const handleExportCsv = () => {
    const csv = buildCsvContent(report.columns, report.rows);
    const filename = `zinc-relatorio-${report.id}-${period.startIso}.csv`;
    triggerFileDownload(csv, filename, 'text/csv;charset=utf-8;');
    logAudit('Relatórios', 'Exportou CSV', `${report.title} (${period.label}) por ${actorName}`);
    onNotify(`Planilha CSV "${filename}" baixada com sucesso.`, 'success');
  };

  const handleExportXlsx = () => {
    const bytes = buildMinimalXlsxBytes(report.title, report.columns, report.rows);
    const filename = `zinc-relatorio-${report.id}-${period.startIso}.xlsx`;
    triggerFileDownload(
      bytes,
      filename,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    logAudit('Relatórios', 'Exportou Excel', `${report.title} (${period.label}) por ${actorName}`);
    onNotify(`Arquivo Excel "${filename}" baixado com sucesso.`, 'success');
  };

  const handlePrintOrPdf = (mode: 'pdf' | 'print') => {
    logAudit(
      'Relatórios',
      mode === 'pdf' ? 'Exportou PDF' : 'Imprimiu relatório',
      `${report.title} (${period.label}) por ${actorName}`
    );
    onNotify(
      mode === 'pdf'
        ? 'Abrindo visualização de impressão — escolha "Salvar como PDF".'
        : 'Preparando impressão do relatório...',
      'info'
    );
    printCurrentViewWithTitle(
      `Relatorio_${report.title}_${period.label}`,
      'a4-landscape'
    );
  };

  const handleCopyWhatsApp = async () => {
    if (!report.whatsappText) return;
    try {
      await navigator.clipboard.writeText(report.whatsappText);
      setCopiedWhatsApp(true);
      window.setTimeout(() => setCopiedWhatsApp(false), 2500);
      onNotify('Resumo do dono copiado para enviar no WhatsApp.', 'success');
    } catch {
      onNotify('Use o botão "Abrir no WhatsApp" para enviar direto.', 'info');
    }
  };

  if (!canViewReports) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6 bg-[#F1F5FC]">
        <ZincCard className="max-w-md p-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#E8EEFC] text-[#163BB8] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-[1.05rem] font-bold text-[#0E1A3B]">
            Relatórios restritos ao perfil atual
          </h2>
          <p className="text-[0.82rem] text-[#526082]">
            Peça ao administrador para liberar o acesso ao módulo de Relatórios ou entre com um perfil de gerência.
          </p>
        </ZincCard>
      </div>
    );
  }

  const xKey =
    report.chartData.length > 0
      ? Object.keys(report.chartData[0]).find((k) => k === 'nome' || k === 'mes') ?? 'nome'
      : 'nome';

  const calloutStyle =
    report.attentionTone === 'danger'
      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
      : report.attentionTone === 'warning'
      ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
      : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]';

  return (
    <div className="w-full h-full flex flex-col gap-3 p-4 overflow-hidden bg-[#F1F5FC] zinc-print-expand">
      {/* Cabeçalho com período, comparação e ações de exportação */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-[1.2rem] font-extrabold text-[#0E1A3B] leading-tight">
            Relatórios e Decisões
          </h1>
          <p className="text-[0.76rem] text-[#526082] zinc-tabular">
            Período: <strong className="text-[#0E1A3B]">{period.label}</strong> · Comparado com{' '}
            {formatDateBR(period.prevStartIso)} a {formatDateBR(period.prevEndIso)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 zinc-no-print">
          <div className="w-40">
            <ZincSelect
              aria-label="Período do relatório"
              value={preset}
              onChange={(e) => {
                setPreset(e.target.value as PeriodPreset);
                setPage(1);
              }}
              options={PERIOD_OPTIONS}
            />
          </div>

          {preset === 'personalizado' && (
            <div className="flex items-center gap-1.5 bg-white border border-[#CED8EC] rounded-[0.65rem] px-2.5 py-1.5 text-[0.76rem]">
              <input
                type="date"
                aria-label="Data inicial"
                value={customStart}
                onChange={(e) => {
                  setCustomStart(e.target.value);
                  setPage(1);
                }}
                className="text-[#0E1A3B] focus:outline-none"
              />
              <span className="text-[#7C88A8]">até</span>
              <input
                type="date"
                aria-label="Data final"
                value={customEnd}
                onChange={(e) => {
                  setCustomEnd(e.target.value);
                  setPage(1);
                }}
                className="text-[#0E1A3B] focus:outline-none"
              />
            </div>
          )}

          <ZincButton variant="outline" size="sm" onClick={() => handlePrintOrPdf('pdf')}>
            <FileText className="w-3.5 h-3.5 text-[#163BB8]" />
            Exportar PDF
          </ZincButton>
          <ZincButton variant="outline" size="sm" onClick={handleExportXlsx}>
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#15803D]" />
            Excel (XLSX)
          </ZincButton>
          <ZincButton variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="w-3.5 h-3.5 text-[#2E3D66]" />
            CSV
          </ZincButton>
          <ZincButton variant="outline" size="sm" onClick={() => handlePrintOrPdf('print')}>
            <Printer className="w-3.5 h-3.5 text-[#2E3D66]" />
            Imprimir
          </ZincButton>

          {report.whatsappText && (
            <>
              <ZincButton variant="secondary" size="sm" onClick={handleCopyWhatsApp}>
                {copiedWhatsApp ? (
                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedWhatsApp ? 'Copiado' : 'Copiar resumo'}
              </ZincButton>
              <a
                href={defaultWhatsAppProvider.buildSendUrl('', report.whatsappText)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  logAudit(
                    'Relatórios',
                    'Abriu resumo do dono no WhatsApp',
                    `${period.label} por ${actorName}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[0.65rem] bg-[#15803D] hover:bg-[#166534] text-white text-[0.76rem] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Enviar WhatsApp
              </a>
            </>
          )}
        </div>
      </div>

      {/* Corpo principal sem rolagem externa */}
      <div className="flex-1 min-h-0 grid grid-cols-12 gap-3 overflow-hidden zinc-print-expand">
        {/* Coluna esquerda: busca e catálogo das 11 categorias */}
        <ZincCard className="col-span-3 min-h-0 flex flex-col p-3 overflow-hidden zinc-no-print">
          <div className="relative mb-2.5 shrink-0">
            <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar relatório..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] text-[0.78rem] text-[#0E1A3B] placeholder:text-[#7C88A8] focus:bg-white focus:border-[#163BB8] focus:outline-none"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5">
            {groupedCatalog.length === 0 ? (
              <p className="text-[0.76rem] text-[#7C88A8] py-6 text-center">
                Nenhum relatório encontrado para “{searchQuery}”.
              </p>
            ) : (
              groupedCatalog.map(([group, items]) => (
                <div key={group}>
                  <p className="px-2 pb-1 text-[0.66rem] font-bold uppercase tracking-wider text-[#7C88A8]">
                    {group}
                  </p>
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const active = item.id === selectedId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectReport(item.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-[0.78rem] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#E8EEFC] text-[#163BB8] font-semibold'
                              : 'text-[#2E3D66] hover:bg-[#F3F6FC] hover:text-[#0E1A3B]'
                          }`}
                        >
                          {item.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </ZincCard>

        {/* Coluna direita: resumo 1 linha + atenção + KPIs + gráfico + tabela paginada */}
        <div className="col-span-9 min-h-0 flex flex-col gap-3 overflow-hidden zinc-print-col-full zinc-print-expand">
          <ZincCard className="p-3.5 shrink-0 flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[0.68rem] font-bold uppercase tracking-wider text-[#163BB8]">
                    {report.categoryGroup}
                  </span>
                </div>
                <h2 className="text-[1.02rem] font-bold text-[#0E1A3B] truncate">
                  {report.title}
                </h2>
                <p className="text-[0.78rem] text-[#2E3D66] truncate">
                  {report.oneLineSummary}
                </p>
              </div>
            </div>

            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[0.76rem] font-medium ${calloutStyle}`}
            >
              {report.attentionTone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{report.attentionCallout}</span>
            </div>
          </ZincCard>

          {/* 4 KPIs principais */}
          <div className="grid grid-cols-4 gap-3 shrink-0">
            {report.kpis.map((kpi) => {
              const deltaColor =
                kpi.deltaNum === undefined
                  ? 'text-[#526082]'
                  : kpi.deltaNum >= 0
                  ? 'text-[#15803D]'
                  : 'text-[#DC2626]';
              return (
                <ZincCard key={kpi.label} className="p-3 flex flex-col justify-between">
                  <p className="text-[0.72rem] font-medium text-[#526082] truncate">
                    {kpi.label}
                  </p>
                  <p className="text-[1.18rem] font-extrabold text-[#0E1A3B] zinc-tabular mt-1 truncate">
                    {kpi.value}
                  </p>
                  <p className={`text-[0.7rem] font-semibold mt-0.5 truncate ${deltaColor}`}>
                    {kpi.deltaLabel}
                  </p>
                </ZincCard>
              );
            })}
          </div>

          {/* Gráfico adaptativo + Tabela paginada (zero scroll) */}
          <div className="flex-1 min-h-0 grid grid-cols-12 gap-3 overflow-hidden zinc-print-expand">
            <ZincCard className="col-span-5 min-h-0 flex flex-col p-3.5 overflow-hidden zinc-print-expand">
              <h3 className="text-[0.82rem] font-bold text-[#0E1A3B] mb-2 shrink-0 truncate">
                {report.chartTitle}
              </h3>
              <div className="flex-1 min-h-0 w-full">
                {report.chartData.length === 0 ? (
                  <div className="w-full h-full flex items-center justify-center text-[0.78rem] text-[#7C88A8]">
                    Sem dados gráficos neste período.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    {report.chartType === 'area' ? (
                      <AreaChart data={report.chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#DCE3F2" vertical={false} />
                        <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#526082' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#526082' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #DCE3F2',
                            fontSize: '12px',
                          }}
                        />
                        {report.chartBars.map((bar) => (
                          <Area
                            key={bar.key}
                            type="monotone"
                            dataKey={bar.key}
                            name={bar.name}
                            stroke={bar.color}
                            fill={bar.color}
                            fillOpacity={0.14}
                            strokeWidth={2}
                          />
                        ))}
                      </AreaChart>
                    ) : (
                      <BarChart data={report.chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#DCE3F2" vertical={false} />
                        <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#526082' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#526082' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #DCE3F2',
                            fontSize: '12px',
                          }}
                        />
                        {report.chartBars.map((bar) => (
                          <Bar
                            key={bar.key}
                            dataKey={bar.key}
                            name={bar.name}
                            fill={bar.color}
                            radius={[6, 6, 0, 0]}
                          />
                        ))}
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                )}
              </div>
            </ZincCard>

            <ZincCard className="col-span-7 min-h-0 flex flex-col p-3.5 overflow-hidden zinc-print-expand">
              <div className="flex items-center justify-between mb-2 shrink-0">
                <h3 className="text-[0.82rem] font-bold text-[#0E1A3B]">
                  Detalhamento analítico
                </h3>
                <span className="text-[0.72rem] text-[#526082] zinc-tabular">
                  {report.rows.length} linha(s)
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-x-auto zinc-print-expand">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#DCE3F2] text-[0.68rem] font-bold uppercase tracking-wider text-[#526082]">
                      {report.columns.map((col) => (
                        <th key={col} className="py-2 pr-3 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5FC] text-[0.76rem] text-[#0E1A3B]">
                    {visibleRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#F5F8FE]">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-2.5 pr-3 whitespace-nowrap ${
                              cIdx === 0 ? 'font-semibold' : ''
                            } zinc-tabular`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2.5 border-t border-[#DCE3F2] shrink-0 zinc-no-print">
                <ZincPagination
                  page={safePage}
                  totalPages={totalPages}
                  totalItems={report.rows.length}
                  onChange={setPage}
                />
              </div>
            </ZincCard>
          </div>
        </div>
      </div>
    </div>
  );
};
