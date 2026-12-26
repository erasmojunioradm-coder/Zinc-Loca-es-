import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Lock,
  ShieldCheck,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincStatusTag,
} from '../../shared/ui';
import { formatBRL, type Cents } from '../../shared/utils/money';
import { useCustomersStore } from '../clientes/customersStore';
import {
  buildMinimalXlsxBytes,
  triggerFileDownload,
} from '../relatorios/exportHelpers';
import { useAccessStore } from '../acesso/accessStore';
import { hasModuleAction, useSensitivePermission } from '../acesso/permissions';
import { useAccountantStore } from './accountantStore';
import {
  buildAccountantPackageData,
  buildAccountantSummaryHtml,
  createAccountantPackageZipBytes,
} from './accountantPackageEngine';
import { useFinanceStore } from './financeStore';
import type { ComputedPayable, ComputedReceivable } from './types';

type SubPanel = 'pacote' | 'plano' | 'historico';

export const FinanceAccountantTab: React.FC<{
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  todayIso: string;
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ receivables, payables, todayIso, actorName, onNotify }) => {
  const [monthPrefix, setMonthPrefix] = useState(() => todayIso.slice(0, 7));
  const [subPanel, setSubPanel] = useState<SubPanel>('pacote');
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [csvImportText, setCsvImportText] = useState('');

  const customers = useCustomersStore((s) => s.customers);
  const deposits = useFinanceStore((s) => s.deposits);
  const paidCommissions = useFinanceStore((s) => s.paidCommissions);

  const {
    chartOfAccounts,
    closedMonths,
    reopenHistory,
    packageHistory,
    updateChartEntry,
    importChartFromCsv,
    closeMonth,
    reopenMonth,
    recordGeneratedPackage,
  } = useAccountantStore();
  const canViewFinance = useSensitivePermission('verFinanceiro');
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const companyName = useAccessStore((s) => s.company.nomeFantasia);
  const canManageMonthLock = useMemo(
    () => canViewFinance && hasModuleAction('financeiro', 'editar'),
    [canViewFinance, currentUserId]
  );

  const commissionsCents = useMemo<Cents>(
    () =>
      paidCommissions
        .filter((c) => c.periodoMes === monthPrefix)
        .reduce((s, c) => s + c.comissaoCents, 0),
    [paidCommissions, monthPrefix]
  );

  const summary = useMemo(
    () =>
      buildAccountantPackageData({
        monthPrefix,
        receivables,
        payables,
        deposits,
        customers,
        chartOfAccounts,
        commissionsCents,
      }),
    [monthPrefix, receivables, payables, deposits, customers, chartOfAccounts, commissionsCents]
  );

  const closedInfo = closedMonths[monthPrefix];

  const handleDownloadZip = () => {
    const { zipBytes, fileNames } = createAccountantPackageZipBytes(summary, companyName);
    triggerFileDownload(zipBytes, `pacote-contador-${monthPrefix}.zip`, 'application/zip');
    recordGeneratedPackage({
      generatedAtIso: new Date().toISOString(),
      generatedBy: actorName,
      monthPrefix,
      fileCount: fileNames.length,
      receitaBrutaCents: summary.dre.receitaBrutaCents,
      despesasTotaisCents: summary.totalExpensesCents,
      resultadoLiquidoCents: summary.dre.resultadoLiquidoCents,
      monthClosed: Boolean(closedInfo),
    });
    onNotify(`Pacote ZIP contábil (${fileNames.length} arquivos) baixado para ${monthPrefix}!`, 'success');
  };

  const handleDownloadDreXlsx = () => {
    const rows: Array<Array<string | number>> = [
      ['Receita Locações', Number((summary.dre.receitaLocacoesCents / 100).toFixed(2))],
      ['Receita PDV', Number((summary.dre.receitaPdvCents / 100).toFixed(2))],
      ['Outras Receitas', Number((summary.dre.receitaOutrosCents / 100).toFixed(2))],
      ['Receita Bruta', Number((summary.dre.receitaBrutaCents / 100).toFixed(2))],
      ['Custos Operacionais', Number((summary.dre.custosOperacionaisCents / 100).toFixed(2))],
      ['Despesas Administrativas', Number((summary.dre.despesasAdministrativasCents / 100).toFixed(2))],
      ['Comissões', Number((summary.dre.comissoesCents / 100).toFixed(2))],
      ['Resultado Líquido', Number((summary.dre.resultadoLiquidoCents / 100).toFixed(2))],
    ];
    const bytes = buildMinimalXlsxBytes(`DRE_${monthPrefix}`, ['Linha DRE', 'Valor (R$)'], rows);
    triggerFileDownload(
      bytes,
      `dre-contador-${monthPrefix}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    onNotify(`Planilha Excel do DRE (${monthPrefix}) exportada!`, 'success');
  };

  const handleCloseMonth = () => {
    const res = closeMonth({
      monthPrefix,
      actorName,
      receitaBrutaCents: summary.dre.receitaBrutaCents,
      despesasTotaisCents: summary.totalExpensesCents,
      resultadoLiquidoCents: summary.dre.resultadoLiquidoCents,
    });
    if (!res.ok) {
      onNotify(res.error || 'Seu perfil não possui permissão para fechar competência.', 'warning');
      return;
    }
    onNotify(`Competência ${monthPrefix} fechada e travada para contabilidade!`, 'success');
  };

  const handleConfirmReopen = () => {
    const res = reopenMonth({
      monthPrefix,
      actorName,
      justification: reopenReason,
    });
    if (!res.ok) {
      onNotify(res.error || 'Justificativa obrigatória.', 'warning');
      return;
    }
    setReopenReason('');
    setReopenModalOpen(false);
    onNotify(`Competência ${monthPrefix} reaberta com registro na auditoria.`, 'info');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Top toolbar */}
      <ZincCard className="p-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-[0.74rem] font-bold text-[#2E3D66]">Competência:</label>
            <input
              type="month"
              value={monthPrefix}
              onChange={(e) => setMonthPrefix(e.target.value || todayIso.slice(0, 7))}
              className="px-2.5 py-1.5 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] text-[0.78rem] font-semibold text-[#0E1A3B]"
            />
          </div>
          <ZincStatusTag
            label={summary.reconciled ? 'Conferência: 100% Batido (centavos)' : 'Divergência detectada'}
            bg={summary.reconciled ? '#E7F8EE' : '#FEE2E2'}
            color={summary.reconciled ? '#15803D' : '#B91C1C'}
          />
          <ZincStatusTag
            label={closedInfo ? `Mês Fechado (${closedInfo.closedBy})` : 'Competência Aberta'}
            bg={closedInfo ? '#E8EEFC' : '#FEF3C7'}
            color={closedInfo ? '#163BB8' : '#92400E'}
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-[#F5F8FE] border border-[#DCE3F2] rounded-lg p-0.5 text-[0.72rem]">
            {(
              [
                { id: 'pacote', label: 'Resumo & Exportação' },
                { id: 'plano', label: 'Plano de Contas' },
                { id: 'historico', label: 'Fechamentos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSubPanel(opt.id)}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  subPanel === opt.id ? 'bg-[#163BB8] text-white' : 'text-[#2E3D66]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <ZincButton
            size="sm"
            variant="secondary"
            onClick={() => setPreviewHtml(buildAccountantSummaryHtml(summary, companyName))}
          >
            <FileText className="w-3.5 h-3.5" />
            Resumo 1 pág.
          </ZincButton>
          <ZincButton size="sm" variant="secondary" onClick={handleDownloadDreXlsx}>
            <FileSpreadsheet className="w-3.5 h-3.5" />
            DRE (.xlsx)
          </ZincButton>
          <ZincButton size="sm" variant="gold" onClick={handleDownloadZip}>
            <Archive className="w-3.5 h-3.5" />
            Baixar Pacote ZIP
          </ZincButton>
          {closedInfo ? (
            <ZincButton size="sm" variant="secondary" onClick={() => setReopenModalOpen(true)}>
              <Unlock className="w-3.5 h-3.5" />
              Reabrir mês
            </ZincButton>
          ) : (
            <ZincButton size="sm" variant="primary" onClick={handleCloseMonth}>
              <Lock className="w-3.5 h-3.5" />
              Fechar mês
            </ZincButton>
          )}
        </div>
      </ZincCard>

      {/* KPI summary */}
      <div className="grid grid-cols-4 gap-3 shrink-0">
        <ZincCard className="p-3">
          <p className="text-[0.68rem] uppercase font-bold text-[#526082]">Receita Bruta ({monthPrefix})</p>
          <p className="text-[1.15rem] font-bold text-[#15803D] zinc-tabular mt-0.5">
            {formatBRL(summary.dre.receitaBrutaCents)}
          </p>
          <p className="text-[0.68rem] text-[#526082]">{summary.dailyRevenues.length} dia(s) com recebimento</p>
        </ZincCard>
        <ZincCard className="p-3">
          <p className="text-[0.68rem] uppercase font-bold text-[#526082]">Despesas &amp; Custos</p>
          <p className="text-[1.15rem] font-bold text-[#B91C1C] zinc-tabular mt-0.5">
            {formatBRL(summary.totalExpensesCents)}
          </p>
          <p className="text-[0.68rem] text-[#526082]">{summary.expensesByAccount.length} conta(s) contábeis</p>
        </ZincCard>
        <ZincCard className="p-3">
          <p className="text-[0.68rem] uppercase font-bold text-[#526082]">Resultado Líquido</p>
          <p className="text-[1.15rem] font-bold text-[#163BB8] zinc-tabular mt-0.5">
            {formatBRL(summary.dre.resultadoLiquidoCents)}
          </p>
          <p className="text-[0.68rem] text-[#526082]">Margem {summary.dre.margemPercent}%</p>
        </ZincCard>
        <ZincCard className="p-3">
          <p className="text-[0.68rem] uppercase font-bold text-[#526082]">Clientes Faturados &amp; Caução</p>
          <p className="text-[1.15rem] font-bold text-[#0E1A3B] zinc-tabular mt-0.5">
            {summary.customerBillings.length} cliente(s)
          </p>
          <p className="text-[0.68rem] text-[#526082]">
            Caução retida: {formatBRL(summary.totalRetainedDepositsCents)}
          </p>
        </ZincCard>
      </div>

      {/* Main Content */}
      {subPanel === 'pacote' && (
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 overflow-hidden">
          <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden">
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">Recebimentos por Forma de Pagamento</h3>
              <span className="text-[0.72rem] font-bold text-[#15803D] zinc-tabular">
                Total: {formatBRL(summary.totalByPaymentMethodCents)}
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC]">
              {summary.paymentMethods.length === 0 ? (
                <p className="py-6 text-center text-[0.76rem] text-[#7C88A8]">
                  Nenhum recebimento pago em {monthPrefix}.
                </p>
              ) : (
                summary.paymentMethods.map((m) => (
                  <div key={m.method} className="py-2 flex items-center justify-between text-[0.78rem]">
                    <div>
                      <p className="font-semibold text-[#0E1A3B]">{m.methodLabel}</p>
                      <p className="text-[0.68rem] text-[#526082]">{m.titulosCount} título(s)</p>
                    </div>
                    <span className="font-bold text-[#0E1A3B] zinc-tabular">{formatBRL(m.totalCents)}</span>
                  </div>
                ))
              )}
            </div>
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden">
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">Despesas por Plano de Contas</h3>
              <span className="text-[0.72rem] font-bold text-[#B91C1C] zinc-tabular">
                Total: {formatBRL(summary.totalExpensesCents)}
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC]">
              {summary.expensesByAccount.length === 0 ? (
                <p className="py-6 text-center text-[0.76rem] text-[#7C88A8]">
                  Nenhuma conta a pagar registrada em {monthPrefix}.
                </p>
              ) : (
                summary.expensesByAccount.map((e) => (
                  <div
                    key={`${e.categoria}-${e.centroCusto}`}
                    className="py-2 flex items-center justify-between gap-2 text-[0.76rem]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0E1A3B] truncate">
                        <span className="text-[#163BB8] font-mono mr-1.5">{e.accountCode}</span>
                        {e.accountName}
                      </p>
                      <p className="text-[0.68rem] text-[#526082]">
                        {e.categoria} · Centro: {e.centroCusto} ({e.titulosCount})
                      </p>
                    </div>
                    <span className="font-bold text-[#0E1A3B] zinc-tabular shrink-0">
                      {formatBRL(e.totalPrevistoCents)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </ZincCard>
        </div>
      )}

      {subPanel === 'plano' && (
        <div className="flex-1 min-h-0 grid grid-cols-[1fr_22rem] gap-3 overflow-hidden">
          <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden">
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B] shrink-0">
              Mapeamento De/Para — Plano de Contas do Contador
            </h3>
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC]">
              {chartOfAccounts.map((entry) => (
                <div key={entry.id} className="py-2 grid grid-cols-[8rem_7rem_1fr] items-center gap-2 text-[0.76rem]">
                  <div>
                    <span className="font-bold text-[#0E1A3B]">{entry.zincCategory}</span>
                    <span className="ml-1.5 text-[0.66rem] uppercase text-[#7C88A8]">{entry.kind}</span>
                  </div>
                  <input
                    type="text"
                    value={entry.accountCode}
                    onChange={(e) => updateChartEntry(entry.id, { accountCode: e.target.value })}
                    className="px-2 py-1 rounded border border-[#CED8EC] font-mono text-[0.74rem]"
                  />
                  <input
                    type="text"
                    value={entry.accountName}
                    onChange={(e) => updateChartEntry(entry.id, { accountName: e.target.value })}
                    className="px-2 py-1 rounded border border-[#CED8EC] text-[0.74rem]"
                  />
                </div>
              ))}
            </div>
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-2.5 text-[0.76rem]">
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">Importar colunas do contador (CSV)</h3>
            <p className="text-[#526082]">
              Cole linhas no formato <code>categoria;codigo;nome_conta</code> para atualizar o plano em lote.
            </p>
            <textarea
              rows={6}
              value={csvImportText}
              onChange={(e) => setCsvImportText(e.target.value)}
              placeholder={'Fornecedores;4.1.10;Servicos Terceirizados\nManutenção;4.1.11;Manutencao de Acervo'}
              className="w-full rounded-xl border border-[#CED8EC] bg-[#F5F8FE] p-2.5 font-mono text-[0.72rem]"
            />
            <ZincButton
              size="sm"
              variant="gold"
              onClick={() => {
                const res = importChartFromCsv(csvImportText);
                if (res.updated > 0) {
                  setCsvImportText('');
                  onNotify(`${res.updated} conta(s) contábeis atualizadas!`, 'success');
                } else {
                  onNotify('Nenhuma categoria correspondente encontrada no texto.', 'warning');
                }
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              Aplicar mapeamento CSV
            </ZincButton>
          </ZincCard>
        </div>
      )}

      {subPanel === 'historico' && (
        <ZincCard className="flex-1 min-h-0 p-4 grid grid-cols-2 gap-4 overflow-hidden">
          <div className="flex flex-col min-h-0 overflow-hidden">
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B] mb-2 shrink-0 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#163BB8]" />
              Pacotes Gerados
            </h3>
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC] text-[0.75rem]">
              {packageHistory.length === 0 ? (
                <p className="py-6 text-center text-[#7C88A8]">Nenhum pacote ZIP gerado ainda.</p>
              ) : (
                packageHistory.map((pkg) => (
                  <div key={pkg.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#0E1A3B]">
                        {pkg.monthPrefix} · {pkg.fileCount} arquivos
                      </p>
                      <p className="text-[0.68rem] text-[#526082]">
                        Por {pkg.generatedBy} em {pkg.generatedAtIso.slice(0, 10)}
                      </p>
                    </div>
                    <span className="font-bold text-[#163BB8] zinc-tabular">
                      {formatBRL(pkg.resultadoLiquidoCents)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-col min-h-0 overflow-hidden">
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B] mb-2 shrink-0 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
              Meses Fechados e Reaberturas
            </h3>
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC] text-[0.75rem]">
              {Object.values(closedMonths).map((c) => (
                <div key={c.monthPrefix} className="py-2">
                  <p className="font-bold text-[#163BB8]">
                    Fechado: {c.monthPrefix} (por {c.closedBy})
                  </p>
                  <p className="text-[0.68rem] text-[#526082]">
                    Resultado travado: {formatBRL(c.resultadoLiquidoCents)} · {c.closedAtIso.slice(0, 10)}
                  </p>
                </div>
              ))}
              {reopenHistory.map((r) => (
                <div key={r.id} className="py-2">
                  <p className="font-bold text-[#92400E]">Reaberto: {r.monthPrefix} (por {r.reopenedBy})</p>
                  <p className="text-[0.68rem] text-[#2E3D66]">Motivo: {r.justification}</p>
                </div>
              ))}
              {Object.keys(closedMonths).length === 0 && reopenHistory.length === 0 && (
                <p className="py-6 text-center text-[#7C88A8]">Nenhum fechamento registrado.</p>
              )}
            </div>
          </div>
        </ZincCard>
      )}

      {/* Modal Preview HTML 1 Página */}
      <ZincModal
        open={Boolean(previewHtml)}
        title={`Resumo do Contador — ${monthPrefix}`}
        subtitle="Prévia segura para impressão ou salvamento em PDF."
        onClose={() => setPreviewHtml(null)}
        maxWidthClass="max-w-4xl"
      >
        {previewHtml && (
          <iframe
            title="Resumo Contábil"
            sandbox=""
            srcDoc={previewHtml}
            className="w-full h-[65vh] rounded-xl border border-[#DCE3F2] bg-white"
          />
        )}
      </ZincModal>

      {/* Modal Reabrir Mês */}
      <ZincModal
        open={reopenModalOpen}
        title={`Reabrir competência ${monthPrefix}`}
        subtitle="A reabertura fica gravada na auditoria do sistema."
        onClose={() => setReopenModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3">
          {!canManageMonthLock && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[0.74rem] text-[#991B1B]">
              Seu perfil atual não possui permissão para reabrir competências fechadas (requer acesso Financeiro com edição).
            </div>
          )}
          <ZincInput
            label="Justificativa obrigatória"
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Ex.: Ajuste de nota fiscal de fornecedor recebida após fechamento."
          />
          <div className="flex justify-end gap-2">
            <ZincButton size="sm" variant="secondary" onClick={() => setReopenModalOpen(false)}>
              Cancelar
            </ZincButton>
            <ZincButton size="sm" variant="primary" onClick={handleConfirmReopen}>
              Confirmar reabertura
            </ZincButton>
          </div>
        </div>
      </ZincModal>
    </div>
  );
};
