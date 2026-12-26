import { resolveCompanyDisplayName } from '../../config/brand.config';
import { formatBRL, type Cents } from '../../shared/utils/money';
import type { Customer } from '../clientes/types';
import {
  buildCsvContent,
  buildMinimalXlsxBytes,
  createStoredZip,
} from '../relatorios/exportHelpers';
import type { AccountChartEntry } from './accountantStore';
import { computeMonthlyDre } from './financeCalculations';
import type {
  ComputedPayable,
  ComputedReceivable,
  DepositRecord,
  DreMonthlyReport,
} from './types';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function centsToDecimalNumber(cents: Cents): number {
  return Number((cents / 100).toFixed(2));
}

export interface DailyRevenueRow {
  date: string;
  locacoesCents: Cents;
  pdvCents: Cents;
  outrosCents: Cents;
  totalCents: Cents;
  titulosCount: number;
}

export interface PaymentMethodSummaryRow {
  method: string;
  methodLabel: string;
  titulosCount: number;
  totalCents: Cents;
}

export interface AccountedExpenseRow {
  categoria: string;
  centroCusto: string;
  accountCode: string;
  accountName: string;
  titulosCount: number;
  totalPrevistoCents: Cents;
  totalPagoCents: Cents;
}

export interface CustomerBillingRow {
  clienteNome: string;
  documento: string;
  titulosCount: number;
  totalFaturadoCents: Cents;
}

export interface AccountantDepositRow {
  rentalNumero: string;
  clienteNome: string;
  data: string;
  status: string;
  valorCents: Cents;
  valorDevolvidoCents: Cents;
  valorRetidoCents: Cents;
}

export interface AccountantPackageSummary {
  monthPrefix: string;
  dre: DreMonthlyReport;
  dailyRevenues: DailyRevenueRow[];
  paymentMethods: PaymentMethodSummaryRow[];
  expensesByAccount: AccountedExpenseRow[];
  customerBillings: CustomerBillingRow[];
  deposits: AccountantDepositRow[];
  totalDailyRevenueCents: Cents;
  totalByPaymentMethodCents: Cents;
  totalCustomerBillingCents: Cents;
  totalExpensesCents: Cents;
  totalRetainedDepositsCents: Cents;
  reconciled: boolean;
}

const METHOD_LABELS: Record<string, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  credito: 'Cartão de Crédito',
  debito: 'Cartão de Débito',
  transferencia: 'Transferência / TED / Outro',
};

function resolveChartAccount(
  chartOfAccounts: AccountChartEntry[],
  zincCategory: string,
  kind: 'receita' | 'despesa'
): { accountCode: string; accountName: string } {
  const found = chartOfAccounts.find(
    (c) => c.kind === kind && c.zincCategory.toLowerCase() === zincCategory.toLowerCase()
  );
  if (found) {
    return { accountCode: found.accountCode, accountName: found.accountName };
  }
  return kind === 'receita'
    ? { accountCode: '3.1.09', accountName: 'Outras Receitas Operacionais' }
    : { accountCode: '4.9.01', accountName: 'Outras Despesas Administrativas' };
}

/**
 * Consolida todos os quadros contábeis do mês em CENTAVOS, garantindo
 * batimento rigoroso entre faturamento diário, formas de pagamento, clientes e DRE.
 */
export function buildAccountantPackageData(input: {
  monthPrefix: string; // YYYY-MM
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  deposits: DepositRecord[];
  customers: Customer[];
  chartOfAccounts: AccountChartEntry[];
  commissionsCents: Cents;
}): AccountantPackageSummary {
  const dre = computeMonthlyDre({
    monthPrefix: input.monthPrefix,
    receivables: input.receivables,
    payables: input.payables,
    commissionsCents: input.commissionsCents,
  });

  const paidMonthReceivables = input.receivables.filter(
    (r) =>
      r.status !== 'estornado' &&
      r.valorPagoCents > 0 &&
      (r.dataPagamento ?? r.vencimento).startsWith(input.monthPrefix)
  );

  // 1. Faturamento por dia
  const dailyMap = new Map<string, DailyRevenueRow>();
  for (const r of paidMonthReceivables) {
    const date = (r.dataPagamento ?? r.vencimento).slice(0, 10);
    const curr = dailyMap.get(date) ?? {
      date,
      locacoesCents: 0,
      pdvCents: 0,
      outrosCents: 0,
      totalCents: 0,
      titulosCount: 0,
    };
    if (r.origem.startsWith('locacao_')) curr.locacoesCents += r.valorPagoCents;
    else if (r.origem === 'pdv_fiado') curr.pdvCents += r.valorPagoCents;
    else curr.outrosCents += r.valorPagoCents;

    curr.totalCents += r.valorPagoCents;
    curr.titulosCount += 1;
    dailyMap.set(date, curr);
  }
  const dailyRevenues = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  // 2. Recebimentos por forma de pagamento
  const methodMap = new Map<string, PaymentMethodSummaryRow>();
  for (const r of paidMonthReceivables) {
    const method = r.formaPagamento ?? 'transferencia';
    const curr = methodMap.get(method) ?? {
      method,
      methodLabel: METHOD_LABELS[method] ?? method,
      titulosCount: 0,
      totalCents: 0,
    };
    curr.titulosCount += 1;
    curr.totalCents += r.valorPagoCents;
    methodMap.set(method, curr);
  }
  const paymentMethods = Array.from(methodMap.values()).sort(
    (a, b) => b.totalCents - a.totalCents
  );

  // 3. Despesas agrupadas por Plano de Contas & Centro de Custo
  const monthPayables = input.payables.filter(
    (p) =>
      p.status !== 'estornado' &&
      (p.dataPagamento ?? p.vencimento).startsWith(input.monthPrefix)
  );
  const expenseMap = new Map<string, AccountedExpenseRow>();
  for (const p of monthPayables) {
    const key = `${p.categoria}|${p.centroCusto}`;
    const mapped = resolveChartAccount(input.chartOfAccounts, p.categoria, 'despesa');
    const curr = expenseMap.get(key) ?? {
      categoria: p.categoria,
      centroCusto: p.centroCusto,
      accountCode: mapped.accountCode,
      accountName: mapped.accountName,
      titulosCount: 0,
      totalPrevistoCents: 0,
      totalPagoCents: 0,
    };
    curr.titulosCount += 1;
    curr.totalPrevistoCents += p.valorCents;
    curr.totalPagoCents += p.valorPagoCents;
    expenseMap.set(key, curr);
  }
  const expensesByAccount = Array.from(expenseMap.values()).sort((a, b) =>
    a.accountCode.localeCompare(b.accountCode)
  );

  // 4. Clientes com faturamento no período
  const customerById = new Map(input.customers.map((c) => [c.id, c]));
  const customerByName = new Map(
    input.customers.map((c) => [c.nome.trim().toLowerCase(), c])
  );
  const billingMap = new Map<string, CustomerBillingRow>();

  for (const r of paidMonthReceivables) {
    const matched =
      (r.clienteId ? customerById.get(r.clienteId) : undefined) ??
      customerByName.get(r.clienteNome.trim().toLowerCase());
    const doc = matched?.anonimizado
      ? 'Anonimizado (LGPD)'
      : matched?.documento || 'Não informado';
    const key = matched?.id ?? r.clienteNome.trim().toLowerCase();
    const curr = billingMap.get(key) ?? {
      clienteNome: matched?.anonimizado ? 'Cliente Anonimizado (LGPD)' : r.clienteNome,
      documento: doc,
      titulosCount: 0,
      totalFaturadoCents: 0,
    };
    curr.titulosCount += 1;
    curr.totalFaturadoCents += r.valorPagoCents;
    billingMap.set(key, curr);
  }
  const customerBillings = Array.from(billingMap.values()).sort(
    (a, b) => b.totalFaturadoCents - a.totalFaturadoCents
  );

  // 5. Cauções no período
  const deposits = input.deposits
    .filter((d) =>
      (d.dataEncerramento ?? d.dataRecebimento).startsWith(input.monthPrefix)
    )
    .map((d) => ({
      rentalNumero: d.rentalNumero,
      clienteNome: d.clienteNome,
      data: d.dataEncerramento ?? d.dataRecebimento,
      status: d.status,
      valorCents: d.valorCents,
      valorDevolvidoCents: d.valorDevolvidoCents,
      valorRetidoCents: d.valorRetidoCents,
    }));

  const totalDailyRevenueCents = dailyRevenues.reduce((s, r) => s + r.totalCents, 0);
  const totalByPaymentMethodCents = paymentMethods.reduce((s, m) => s + m.totalCents, 0);
  const totalCustomerBillingCents = customerBillings.reduce((s, c) => s + c.totalFaturadoCents, 0);
  const totalExpensesCents = expensesByAccount.reduce((s, e) => s + e.totalPrevistoCents, 0);
  const totalRetainedDepositsCents = deposits.reduce((s, d) => s + d.valorRetidoCents, 0);

  const reconciled =
    totalDailyRevenueCents === dre.receitaBrutaCents &&
    totalByPaymentMethodCents === dre.receitaBrutaCents &&
    totalCustomerBillingCents === dre.receitaBrutaCents &&
    totalExpensesCents === dre.custosOperacionaisCents + dre.despesasAdministrativasCents;

  return {
    monthPrefix: input.monthPrefix,
    dre,
    dailyRevenues,
    paymentMethods,
    expensesByAccount,
    customerBillings,
    deposits,
    totalDailyRevenueCents,
    totalByPaymentMethodCents,
    totalCustomerBillingCents,
    totalExpensesCents,
    totalRetainedDepositsCents,
    reconciled,
  };
}

export function buildAccountantSummaryHtml(
  summary: AccountantPackageSummary,
  companyName?: string | null
): string {
  const rowsDaily = summary.dailyRevenues
    .map(
      (d) =>
        `<tr><td>${escapeHtml(d.date)}</td><td>${d.titulosCount}</td><td>${escapeHtml(formatBRL(d.locacoesCents))}</td><td>${escapeHtml(formatBRL(d.pdvCents))}</td><td>${escapeHtml(formatBRL(d.outrosCents))}</td><td><strong>${escapeHtml(formatBRL(d.totalCents))}</strong></td></tr>`
    )
    .join('');

  const rowsMethods = summary.paymentMethods
    .map(
      (m) =>
        `<tr><td>${escapeHtml(m.methodLabel)}</td><td>${m.titulosCount}</td><td><strong>${escapeHtml(formatBRL(m.totalCents))}</strong></td></tr>`
    )
    .join('');

  const rowsExpenses = summary.expensesByAccount
    .map(
      (e) =>
        `<tr><td>${escapeHtml(e.accountCode)}</td><td>${escapeHtml(e.accountName)}</td><td>${escapeHtml(e.centroCusto)}</td><td>${escapeHtml(formatBRL(e.totalPrevistoCents))}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<title>Resumo Contábil — ${escapeHtml(summary.monthPrefix)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0E1A3B; padding: 24px; font-size: 12px; }
  h1 { font-size: 18px; margin: 0 0 4px; color: #163BB8; }
  h2 { font-size: 13px; margin: 16px 0 6px; border-bottom: 1px solid #DCE3F2; padding-bottom: 4px; }
  .meta { color: #526082; margin-bottom: 14px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .box { border: 1px solid #DCE3F2; border-radius: 8px; padding: 8px 10px; background: #F5F8FE; }
  .box .lbl { font-size: 10px; color: #526082; text-transform: uppercase; }
  .box .val { font-size: 14px; font-weight: bold; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th, td { border: 1px solid #DCE3F2; padding: 5px 7px; text-align: left; }
  th { background: #F1F5FC; font-size: 11px; }
</style>
</head>
<body>
  <h1>Pacote do Contador — ${escapeHtml(resolveCompanyDisplayName(companyName))}</h1>
  <div class="meta">Competência: <strong>${escapeHtml(summary.monthPrefix)}</strong> · Conferência em centavos: <strong>${summary.reconciled ? '100% Batido' : 'Verificar divergência'}</strong></div>
  <div class="grid">
    <div class="box"><div class="lbl">Receita Bruta</div><div class="val">${escapeHtml(formatBRL(summary.dre.receitaBrutaCents))}</div></div>
    <div class="box"><div class="lbl">Custos + Despesas</div><div class="val">${escapeHtml(formatBRL(summary.totalExpensesCents))}</div></div>
    <div class="box"><div class="lbl">Comissões</div><div class="val">${escapeHtml(formatBRL(summary.dre.comissoesCents))}</div></div>
    <div class="box"><div class="lbl">Resultado Líquido</div><div class="val">${escapeHtml(formatBRL(summary.dre.resultadoLiquidoCents))}</div></div>
  </div>
  <h2>DRE Simplificado do Período</h2>
  <table>
    <tr><th>Linha</th><th>Valor</th></tr>
    <tr><td>Receita de Locações</td><td>${escapeHtml(formatBRL(summary.dre.receitaLocacoesCents))}</td></tr>
    <tr><td>Receita PDV</td><td>${escapeHtml(formatBRL(summary.dre.receitaPdvCents))}</td></tr>
    <tr><td>Outras Receitas</td><td>${escapeHtml(formatBRL(summary.dre.receitaOutrosCents))}</td></tr>
    <tr><td>Deduções / Estornos</td><td>${escapeHtml(formatBRL(summary.dre.deducoesEstornosCents))}</td></tr>
    <tr><td>Custos Operacionais</td><td>${escapeHtml(formatBRL(summary.dre.custosOperacionaisCents))}</td></tr>
    <tr><td>Despesas Administrativas</td><td>${escapeHtml(formatBRL(summary.dre.despesasAdministrativasCents))}</td></tr>
    <tr><td>Comissões</td><td>${escapeHtml(formatBRL(summary.dre.comissoesCents))}</td></tr>
    <tr><td><strong>Resultado Líquido (${summary.dre.margemPercent}%)</strong></td><td><strong>${escapeHtml(formatBRL(summary.dre.resultadoLiquidoCents))}</strong></td></tr>
  </table>
  <h2>Recebimentos por Forma de Pagamento</h2>
  <table>
    <tr><th>Forma de pagamento</th><th>Títulos</th><th>Total</th></tr>
    ${rowsMethods || '<tr><td colspan="3">Nenhum recebimento no período.</td></tr>'}
  </table>
  <h2>Faturamento por Dia</h2>
  <table>
    <tr><th>Data</th><th>Títulos</th><th>Locações</th><th>PDV</th><th>Outros</th><th>Total Dia</th></tr>
    ${rowsDaily || '<tr><td colspan="6">Nenhum lançamento pago no período.</td></tr>'}
  </table>
  <h2>Despesas por Plano de Contas</h2>
  <table>
    <tr><th>Código</th><th>Conta Contábil</th><th>Centro de Custo</th><th>Total</th></tr>
    ${rowsExpenses || '<tr><td colspan="4">Nenhuma despesa no período.</td></tr>'}
  </table>
</body>
</html>`;
}

export function buildAccountantZipFiles(
  summary: AccountantPackageSummary,
  companyName?: string | null
): Array<{ name: string; content: string | Uint8Array }> {
  const dailyCsv = buildCsvContent(
    ['Data', 'Qtd Titulos', 'Locacoes (R$)', 'PDV (R$)', 'Outros (R$)', 'Total Dia (R$)'],
    summary.dailyRevenues.map((d) => [
      d.date,
      d.titulosCount,
      centsToDecimalNumber(d.locacoesCents),
      centsToDecimalNumber(d.pdvCents),
      centsToDecimalNumber(d.outrosCents),
      centsToDecimalNumber(d.totalCents),
    ])
  );

  const methodsCsv = buildCsvContent(
    ['Forma de Pagamento', 'Qtd Titulos', 'Total (R$)'],
    summary.paymentMethods.map((m) => [
      m.methodLabel,
      m.titulosCount,
      centsToDecimalNumber(m.totalCents),
    ])
  );

  const expensesCsv = buildCsvContent(
    ['Codigo Contabil', 'Conta Contabil', 'Categoria', 'Centro de Custo', 'Qtd', 'Total Previsto (R$)', 'Total Pago (R$)'],
    summary.expensesByAccount.map((e) => [
      e.accountCode,
      e.accountName,
      e.categoria,
      e.centroCusto,
      e.titulosCount,
      centsToDecimalNumber(e.totalPrevistoCents),
      centsToDecimalNumber(e.totalPagoCents),
    ])
  );

  const customersCsv = buildCsvContent(
    ['Cliente', 'CPF/CNPJ', 'Qtd Titulos', 'Total Faturado (R$)'],
    summary.customerBillings.map((c) => [
      c.clienteNome,
      c.documento,
      c.titulosCount,
      centsToDecimalNumber(c.totalFaturadoCents),
    ])
  );

  const dreHeaders = ['Competencia', 'Linha DRE', 'Valor (R$)'];
  const dreRows: Array<Array<string | number>> = [
    [summary.monthPrefix, 'Receita de Locacoes', centsToDecimalNumber(summary.dre.receitaLocacoesCents)],
    [summary.monthPrefix, 'Receita PDV', centsToDecimalNumber(summary.dre.receitaPdvCents)],
    [summary.monthPrefix, 'Outras Receitas', centsToDecimalNumber(summary.dre.receitaOutrosCents)],
    [summary.monthPrefix, 'Receita Bruta Total', centsToDecimalNumber(summary.dre.receitaBrutaCents)],
    [summary.monthPrefix, 'Deducoes e Estornos', centsToDecimalNumber(summary.dre.deducoesEstornosCents)],
    [summary.monthPrefix, 'Receita Liquida', centsToDecimalNumber(summary.dre.receitaLiquidaCents)],
    [summary.monthPrefix, 'Custos Operacionais', centsToDecimalNumber(summary.dre.custosOperacionaisCents)],
    [summary.monthPrefix, 'Despesas Administrativas', centsToDecimalNumber(summary.dre.despesasAdministrativasCents)],
    [summary.monthPrefix, 'Comissoes', centsToDecimalNumber(summary.dre.comissoesCents)],
    [summary.monthPrefix, 'Resultado Liquido', centsToDecimalNumber(summary.dre.resultadoLiquidoCents)],
  ];

  const dreCsv = buildCsvContent(dreHeaders, dreRows);
  const dreXlsx = buildMinimalXlsxBytes(`DRE_${summary.monthPrefix}`, dreHeaders, dreRows);

  const depositsCsv = buildCsvContent(
    ['Locacao', 'Cliente', 'Data', 'Status', 'Valor Caucao (R$)', 'Devolvido (R$)', 'Retido (R$)'],
    summary.deposits.map((d) => [
      d.rentalNumero,
      d.clienteNome,
      d.data,
      d.status,
      centsToDecimalNumber(d.valorCents),
      centsToDecimalNumber(d.valorDevolvidoCents),
      centsToDecimalNumber(d.valorRetidoCents),
    ])
  );

  const htmlSummary = buildAccountantSummaryHtml(summary, companyName);

  return [
    { name: `01-faturamento-diario-${summary.monthPrefix}.csv`, content: dailyCsv },
    { name: `02-recebimentos-forma-${summary.monthPrefix}.csv`, content: methodsCsv },
    { name: `03-despesas-plano-contas-${summary.monthPrefix}.csv`, content: expensesCsv },
    { name: `04-clientes-faturamento-${summary.monthPrefix}.csv`, content: customersCsv },
    { name: `05-dre-simplificado-${summary.monthPrefix}.csv`, content: dreCsv },
    { name: `05-dre-simplificado-${summary.monthPrefix}.xlsx`, content: dreXlsx },
    { name: `06-caucoes-${summary.monthPrefix}.csv`, content: depositsCsv },
    { name: `07-resumo-1-pagina-${summary.monthPrefix}.html`, content: htmlSummary },
  ];
}

export function createAccountantPackageZipBytes(
  summary: AccountantPackageSummary,
  companyName?: string | null
): { zipBytes: Uint8Array; fileNames: string[] } {
  const files = buildAccountantZipFiles(summary, companyName);
  return {
    zipBytes: createStoredZip(files),
    fileNames: files.map((f) => f.name),
  };
}
