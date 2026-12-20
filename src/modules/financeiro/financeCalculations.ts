import { diffDaysLocal, isValidLocalDate, todayLocal } from '../../shared/utils/dates';
import {
  percentageOfCents,
  roundHalfUp,
  splitInstallmentsCents,
  type Cents,
} from '../../shared/utils/money';
import type { RentalRules } from '../acesso/types';
import { computeLateFeeCents } from '../locacao/rentalPricing';
import type {
  BankStatementLine,
  CashFlowBucket,
  ComputedPayable,
  ComputedReceivable,
  DreMonthlyReport,
  FinancialAccount,
  FinancialEntryStatus,
  PayableItem,
  ReceivableItem,
} from './types';

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function normalizeLocalDate(raw: string | undefined, fallback?: string): string {
  const safeFallback = fallback && isValidLocalDate(fallback) ? fallback : todayLocal();
  if (!raw || typeof raw !== 'string') return safeFallback;
  const trimmed = raw.trim();
  if (isValidLocalDate(trimmed)) return trimmed;
  const isoPrefix = trimmed.slice(0, 10);
  if (isValidLocalDate(isoPrefix)) return isoPrefix;
  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    const converted = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    if (isValidLocalDate(converted)) return converted;
  }
  return safeFallback;
}

export function addMonthsIso(iso: string, months: number): string {
  const safeIso = normalizeLocalDate(iso);
  const d = new Date(`${safeIso}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Calcula juros, multa e status atualizado de uma conta a receber em CENTAVOS.
 * Para locações, respeita a regra oficial do Prompt 4 (computeLateFeeCents, nunca cobrança por diária fora da regra).
 */
export function computeReceivableState(
  item: ReceivableItem,
  todayIso: string,
  rentalRules?: RentalRules
): ComputedReceivable {
  if (item.statusOverride === 'estornado') {
    return {
      ...item,
      diasAtraso: 0,
      jurosCents: 0,
      multaCents: 0,
      saldoAbertoCents: 0,
      valorAtualizadoCents: item.valorOriginalCents,
      status: 'estornado',
    };
  }

  const remainingPrincipal = Math.max(0, item.valorOriginalCents - item.valorPagoCents);
  if (item.statusOverride === 'pago' || remainingPrincipal === 0) {
    return {
      ...item,
      diasAtraso: 0,
      jurosCents: 0,
      multaCents: 0,
      saldoAbertoCents: 0,
      valorAtualizadoCents: item.valorOriginalCents,
      status: 'pago',
    };
  }

  const safeDue = normalizeLocalDate(item.vencimento, todayIso);
  const safeToday = normalizeLocalDate(todayIso);
  const diasAtraso = Math.max(0, diffDaysLocal(safeDue, safeToday));
  let jurosCents = 0;
  let multaCents = 0;

  if (diasAtraso > 0) {
    const isRentalOrigin = item.origem.startsWith('locacao_') && item.origem !== 'locacao_atraso';
    if (isRentalOrigin && rentalRules) {
      multaCents = computeLateFeeCents(remainingPrincipal, diasAtraso, rentalRules);
    } else {
      multaCents = percentageOfCents(remainingPrincipal, Math.max(0, item.multaPercent));
    }

    if (item.jurosPercentMes > 0) {
      const proRataPercent = (item.jurosPercentMes / 30) * diasAtraso;
      jurosCents = percentageOfCents(remainingPrincipal, proRataPercent);
    }
  }

  const valorAtualizadoCents = remainingPrincipal + multaCents + jurosCents;
  let status: FinancialEntryStatus = 'a_vencer';
  if (diasAtraso > 0) status = 'atrasado';
  else if (safeDue === safeToday) status = 'vence_hoje';

  return {
    ...item,
    vencimento: safeDue,
    diasAtraso,
    jurosCents,
    multaCents,
    saldoAbertoCents: valorAtualizadoCents,
    valorAtualizadoCents,
    status,
  };
}

export function computePayableState(item: PayableItem, todayIso: string): ComputedPayable {
  if (item.statusOverride === 'estornado') {
    return { ...item, diasAtraso: 0, saldoAbertoCents: 0, status: 'estornado' };
  }
  const saldoAbertoCents = Math.max(0, item.valorCents - item.valorPagoCents);
  if (item.statusOverride === 'pago' || saldoAbertoCents === 0) {
    return { ...item, diasAtraso: 0, saldoAbertoCents: 0, status: 'pago' };
  }
  const safeDue = normalizeLocalDate(item.vencimento, todayIso);
  const safeToday = normalizeLocalDate(todayIso);
  const diasAtraso = Math.max(0, diffDaysLocal(safeDue, safeToday));
  const status: FinancialEntryStatus =
    diasAtraso > 0 ? 'atrasado' : safeDue === safeToday ? 'vence_hoje' : 'a_vencer';
  return { ...item, vencimento: safeDue, diasAtraso, saldoAbertoCents, status };
}

/**
 * Gera plano de parcelas exato em centavos (eventual resto vai na 1ª parcela).
 */
export function buildInstallmentSchedule(input: {
  totalCents: Cents;
  installmentsCount: number;
  firstDueIso: string;
  intervalDays?: number; // se omitido ou 30, usa meses consecutivos
}): Array<{ parcela: number; vencimento: string; valorCents: Cents }> {
  const parts = splitInstallmentsCents(Math.max(0, input.totalCents), input.installmentsCount);
  const useMonthly = !input.intervalDays || input.intervalDays === 30;
  return parts.map((valorCents, idx) => ({
    parcela: idx + 1,
    vencimento: useMonthly
      ? addMonthsIso(input.firstDueIso, idx)
      : addDaysIso(input.firstDueIso, idx * (input.intervalDays ?? 30)),
    valorCents,
  }));
}

/**
 * Rateia um valor em centavos proporcionalmente por pesos, garantindo que a soma das partes
 * seja rigorosamente igual ao total original (sem perder nem ganhar 1 centavo).
 */
export function allocateAmountByWeights<T extends string>(
  totalCents: Cents,
  weights: Array<{ key: T; weight: number }>
): Array<{ key: T; valorCents: Cents }> {
  if (weights.length === 0) return [];
  const positiveSum = weights.reduce((s, w) => s + Math.max(0, w.weight), 0);
  if (positiveSum <= 0) {
    const equal = splitInstallmentsCents(totalCents, weights.length);
    return weights.map((w, idx) => ({ key: w.key, valorCents: equal[idx] }));
  }

  const raw = weights.map((w) => ({
    key: w.key,
    valorCents: Math.floor((totalCents * Math.max(0, w.weight)) / positiveSum),
  }));
  const allocated = raw.reduce((s, r) => s + r.valorCents, 0);
  let diff = totalCents - allocated;

  // Distribui os centavos residuais em ordem pelos maiores pesos
  const order = [...weights]
    .map((w, idx) => ({ idx, weight: Math.max(0, w.weight) }))
    .sort((a, b) => b.weight - a.weight);

  let cursor = 0;
  while (diff !== 0 && order.length > 0) {
    const step = diff > 0 ? 1 : -1;
    const targetIdx = order[cursor % order.length].idx;
    raw[targetIdx].valorCents += step;
    diff -= step;
    cursor += 1;
  }

  return raw;
}

/** Calcula saldo atual de uma conta financeira a partir do saldo inicial + realizados. */
export function computeAccountBalanceCents(
  account: FinancialAccount,
  receivables: ComputedReceivable[],
  payables: ComputedPayable[]
): Cents {
  const entradas = receivables
    .filter((r) => r.status !== 'estornado' && r.contaId === account.id)
    .reduce((s, r) => s + r.valorPagoCents, 0);
  const saidas = payables
    .filter((p) => p.status !== 'estornado' && p.contaId === account.id)
    .reduce((s, p) => s + p.valorPagoCents, 0);
  return account.saldoInicialCents + entradas - saidas;
}

/** Constrói série de fluxo de caixa (previsto x realizado + saldo projetado). */
export function buildCashFlowSeries(input: {
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  accounts: FinancialAccount[];
  accountFilterId: string; // 'todas' ou id da conta
  granularity: 'dia' | 'semana' | 'mes';
  todayIso: string;
}): CashFlowBucket[] {
  const filteredAccounts =
    input.accountFilterId === 'todas'
      ? input.accounts.filter((a) => a.ativo)
      : input.accounts.filter((a) => a.id === input.accountFilterId);

  const startingBalance = filteredAccounts.reduce((s, a) => s + a.saldoInicialCents, 0);

  const map = new Map<string, CashFlowBucket>();

  const toBucketKey = (rawIso: string): { key: string; label: string } => {
    const iso = normalizeLocalDate(rawIso, input.todayIso);
    if (input.granularity === 'mes') {
      const ym = iso.slice(0, 7);
      const [y, m] = ym.split('-');
      return { key: ym, label: `${m}/${y}` };
    }
    if (input.granularity === 'semana') {
      const d = new Date(`${iso}T12:00:00`);
      const day = d.getDay();
      const diffToMon = (day + 6) % 7;
      d.setDate(d.getDate() - diffToMon);
      const monIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { key: monIso, label: `Sem ${monIso.slice(8, 10)}/${monIso.slice(5, 7)}` };
    }
    return { key: iso, label: `${iso.slice(8, 10)}/${iso.slice(5, 7)}` };
  };

  const ensureBucket = (iso: string): CashFlowBucket => {
    const { key, label } = toBucketKey(iso);
    const existing = map.get(key);
    if (existing) return existing;
    const created: CashFlowBucket = {
      label,
      dateKey: key,
      previstoEntradaCents: 0,
      realizadoEntradaCents: 0,
      previstoSaidaCents: 0,
      realizadoSaidaCents: 0,
      saldoProjetadoCents: 0,
    };
    map.set(key, created);
    return created;
  };

  for (const r of input.receivables) {
    if (r.status === 'estornado') continue;
    if (input.accountFilterId !== 'todas' && (r.contaId ?? 'acc-banco') !== input.accountFilterId) {
      continue;
    }
    const bucketPrev = ensureBucket(r.vencimento);
    bucketPrev.previstoEntradaCents += r.valorOriginalCents;

    if (r.valorPagoCents > 0) {
      const paidDate = r.dataPagamento ?? r.vencimento;
      const bucketReal = ensureBucket(paidDate);
      bucketReal.realizadoEntradaCents += r.valorPagoCents;
    }
  }

  for (const p of input.payables) {
    if (p.status === 'estornado') continue;
    if (input.accountFilterId !== 'todas' && (p.contaId ?? 'acc-banco') !== input.accountFilterId) {
      continue;
    }
    const bucketPrev = ensureBucket(p.vencimento);
    bucketPrev.previstoSaidaCents += p.valorCents;

    if (p.valorPagoCents > 0) {
      const paidDate = p.dataPagamento ?? p.vencimento;
      const bucketReal = ensureBucket(paidDate);
      bucketReal.realizadoSaidaCents += p.valorPagoCents;
    }
  }

  const sorted = Array.from(map.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  let running = startingBalance;
  for (const b of sorted) {
    const net =
      b.dateKey <= input.todayIso
        ? b.realizadoEntradaCents - b.realizadoSaidaCents || b.previstoEntradaCents - b.previstoSaidaCents
        : b.previstoEntradaCents - b.previstoSaidaCents;
    running += net;
    b.saldoProjetadoCents = running;
  }

  return sorted;
}

/** DRE simplificado do mês: Receita - Custos Operacionais - Despesas Administrativas - Comissões = Resultado. */
export function computeMonthlyDre(input: {
  monthPrefix: string; // YYYY-MM
  receivables: ComputedReceivable[];
  payables: ComputedPayable[];
  commissionsCents: Cents;
}): DreMonthlyReport {
  const monthRecs = input.receivables.filter(
    (r) => (r.dataPagamento ?? r.vencimento).startsWith(input.monthPrefix)
  );
  const receitaLocacoesCents = monthRecs
    .filter((r) => r.status !== 'estornado' && r.origem.startsWith('locacao_'))
    .reduce((s, r) => s + r.valorPagoCents, 0);
  const receitaPdvCents = monthRecs
    .filter((r) => r.status !== 'estornado' && r.origem === 'pdv_fiado')
    .reduce((s, r) => s + r.valorPagoCents, 0);
  const receitaOutrosCents = monthRecs
    .filter((r) => r.status !== 'estornado' && r.origem === 'manual')
    .reduce((s, r) => s + r.valorPagoCents, 0);

  const receitaBrutaCents = receitaLocacoesCents + receitaPdvCents + receitaOutrosCents;
  const deducoesEstornosCents = monthRecs
    .filter((r) => r.status === 'estornado')
    .reduce((s, r) => s + r.valorOriginalCents, 0);
  const receitaLiquidaCents = Math.max(0, receitaBrutaCents - deducoesEstornosCents);

  const monthPays = input.payables.filter(
    (p) => p.status !== 'estornado' && (p.dataPagamento ?? p.vencimento).startsWith(input.monthPrefix)
  );
  const custosOperacionaisCents = monthPays
    .filter((p) =>
      p.centroCusto === 'Estoque' ||
      p.centroCusto === 'Frota' ||
      p.categoria === 'Reposição' ||
      p.categoria === 'Manutenção' ||
      p.categoria === 'Fornecedores'
    )
    .reduce((s, p) => s + p.valorCents, 0);
  const despesasAdministrativasCents = monthPays
    .filter(
      (p) =>
        p.centroCusto !== 'Estoque' &&
        p.centroCusto !== 'Frota' &&
        p.categoria !== 'Reposição' &&
        p.categoria !== 'Manutenção' &&
        p.categoria !== 'Fornecedores'
    )
    .reduce((s, p) => s + p.valorCents, 0);

  const resultadoLiquidoCents =
    receitaLiquidaCents - custosOperacionaisCents - despesasAdministrativasCents - input.commissionsCents;
  const margemPercent =
    receitaLiquidaCents > 0 ? roundHalfUp((resultadoLiquidoCents * 100) / receitaLiquidaCents) : 0;

  return {
    monthPrefix: input.monthPrefix,
    receitaLocacoesCents,
    receitaPdvCents,
    receitaOutrosCents,
    receitaBrutaCents,
    deducoesEstornosCents,
    receitaLiquidaCents,
    custosOperacionaisCents,
    despesasAdministrativasCents,
    comissoesCents: input.commissionsCents,
    resultadoLiquidoCents,
    margemPercent,
  };
}

/** Parser simples offline para importação de extrato CSV (`data;descricao;valor`) ou OFX (`<STMTTRN>`). */
export function parseStatementFileText(rawText: string): BankStatementLine[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Suporte OFX básico (<STMTTRN>...</STMTTRN>)
  if (trimmed.includes('<STMTTRN>') || trimmed.includes('<OFX>')) {
    const blocks = trimmed.split('<STMTTRN>').slice(1);
    const lines: BankStatementLine[] = [];
    blocks.forEach((blk, idx) => {
      const dtMatch = blk.match(/<DTPOSTED>(\d{8})/);
      const amtMatch = blk.match(/<TRNAMT>([-+]?\d+(?:[.,]\d+)?)/);
      const memoMatch = blk.match(/<MEMO>([^<\r\n]+)/) ?? blk.match(/<NAME>([^<\r\n]+)/);
      if (!dtMatch || !amtMatch) return;
      const rawDate = dtMatch[1];
      const data = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
      const num = Number(amtMatch[1].replace(',', '.'));
      if (!Number.isFinite(num) || num === 0) return;
      const valorCents = roundHalfUp(Math.abs(num) * 100);
      lines.push({
        id: `ofx-${idx}-${rawDate}`,
        data,
        descricao: (memoMatch?.[1] ?? 'Lançamento OFX').trim(),
        valorCents: num < 0 ? -valorCents : valorCents,
        tipo: num < 0 ? 'saida' : 'entrada',
      });
    });
    return lines;
  }

  // Suporte CSV (separado por ; ou ,)
  const rows = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const parsed: BankStatementLine[] = [];
  rows.forEach((line, idx) => {
    const cols = line.includes(';') ? line.split(';') : line.split(',');
    if (cols.length < 3) return;
    const rawDate = cols[0].trim().replace(/['"]/g, '');
    // Ignora cabeçalho
    if (/data|date/i.test(rawDate)) return;

    let isoDate = rawDate;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(rawDate)) {
      const [d, m, y] = rawDate.split('/');
      isoDate = `${y}-${m}-${d}`;
    }
    const descricao = cols[1].trim().replace(/['"]/g, '') || 'Lançamento CSV';
    const rawVal = cols[2].trim().replace(/['"R$\s]/g, '');
    const normalized = rawVal.includes(',')
      ? rawVal.replace(/\./g, '').replace(',', '.')
      : rawVal;
    const numeric = Number(normalized);
    if (!Number.isFinite(numeric) || numeric === 0) return;
    const cents = roundHalfUp(Math.abs(numeric) * 100);
    parsed.push({
      id: `csv-${idx}-${isoDate}`,
      data: isoDate,
      descricao,
      valorCents: numeric < 0 ? -cents : cents,
      tipo: numeric < 0 ? 'saida' : 'entrada',
    });
  });
  return parsed;
}
