import { resolveCompanyDisplayName } from '../../config/brand.config';
import { formatDateBR, todayLocal } from '../../shared/utils/dates';
import type { MaintenanceOrder } from '../estoque/types';
import type { RentalContract } from '../locacao/types';
import type { QuoteRecord } from '../orcamentos/types';
import { OPERATION_COLUMNS } from './defaults';
import type { DailyStepRecord, OperationStageId, RentalOperationCardState } from './types';

export function deriveInitialStageFromRental(
  rental: RentalContract,
  todayIso = todayLocal()
): OperationStageId {
  const isOverdue =
    (rental.status === 'na_rua' || rental.status === 'aguardando_devolucao') &&
    rental.dataDevolucaoPrevista < todayIso;

  if (isOverdue) return 'a_coletar';

  switch (rental.status) {
    case 'rascunho':
    case 'aguardando_sinal':
    case 'confirmada':
    case 'remarcada':
      return 'a_separar';
    case 'em_separacao':
      return 'separando';
    case 'pronta':
      return 'conferido';
    case 'na_rua':
      return 'em_rota';
    case 'em_evento':
      return 'entregue_montado';
    case 'aguardando_devolucao':
      return 'a_coletar';
    case 'devolvida':
      return 'a_conferir';
    case 'finalizada':
      return 'finalizado';
    default:
      return 'a_separar';
  }
}

export function getStageIndex(stage: OperationStageId): number {
  return OPERATION_COLUMNS.findIndex((c) => c.id === stage);
}

export function getNextStage(stage: OperationStageId): OperationStageId | null {
  const idx = getStageIndex(stage);
  if (idx < 0 || idx >= OPERATION_COLUMNS.length - 1) return null;
  return OPERATION_COLUMNS[idx + 1].id;
}

export function getPrevStage(stage: OperationStageId): OperationStageId | null {
  const idx = getStageIndex(stage);
  if (idx <= 0) return null;
  return OPERATION_COLUMNS[idx - 1].id;
}

export function isStepOverdue(step: DailyStepRecord, nowHHMM: string): boolean {
  if (step.status === 'concluida' || step.status === 'pulada') return false;
  return step.horario < nowHHMM;
}

export function computeDailyProgress(steps: DailyStepRecord[], nowHHMM: string): {
  total: number;
  completed: number;
  inProgress: number;
  skipped: number;
  pending: number;
  overdue: number;
  percent: number;
} {
  const total = steps.length || 1;
  const completed = steps.filter((s) => s.status === 'concluida').length;
  const inProgress = steps.filter((s) => s.status === 'em_andamento').length;
  const skipped = steps.filter((s) => s.status === 'pulada').length;
  const pending = steps.filter((s) => s.status === 'pendente' || s.status === 'em_andamento').length;
  const overdue = steps.filter((s) => isStepOverdue(s, nowHHMM)).length;
  const percent = Math.round(((completed + skipped) / total) * 100);
  return { total: steps.length, completed, inProgress, skipped, pending, overdue, percent };
}

export interface LiveStepContext {
  rentals: RentalContract[];
  cardsByRentalId: Record<string, RentalOperationCardState>;
  quotes: QuoteRecord[];
  maintenanceOrders: MaintenanceOrder[];
  todayIso?: string;
}

export function computeStepDynamicSummary(stepNumber: number, ctx: LiveStepContext): string {
  const today = ctx.todayIso ?? todayLocal();
  const activeRentals = ctx.rentals.filter((r) => r.status !== 'cancelada');
  const stageOf = (r: RentalContract): OperationStageId =>
    ctx.cardsByRentalId[r.id]?.stage ?? deriveInitialStageFromRental(r, today);

  const countItems = (list: RentalContract[]) =>
    list.reduce((s, r) => s + r.itens.reduce((acc, i) => acc + i.quantidade, 0), 0);

  switch (stepNumber) {
    case 1: {
      const overdue = activeRentals.filter(
        (r) =>
          (r.status === 'na_rua' || r.status === 'aguardando_devolucao') &&
          r.dataDevolucaoPrevista < today
      ).length;
      return `${activeRentals.length} locações ativas · ${overdue} em atraso`;
    }
    case 2: {
      const toPick = activeRentals.filter((r) => ['a_separar', 'separando'].includes(stageOf(r)));
      return toPick.length
        ? `Separar ${toPick.length} locação(ões): ${countItems(toPick)} itens`
        : 'Nenhuma locação aguardando separação';
    }
    case 3: {
      const toCheck = activeRentals.filter((r) => ['separando', 'conferido'].includes(stageOf(r)));
      return toCheck.length
        ? `${toCheck.length} pedido(s) em conferência (${countItems(toCheck)} itens)`
        : 'Sem pedidos aguardando conferência';
    }
    case 4: {
      const toLoad = activeRentals.filter((r) => ['conferido', 'carregado'].includes(stageOf(r)));
      return toLoad.length
        ? `${toLoad.length} carga(s) prontas para embarque`
        : 'Nenhum carregamento pendente';
    }
    case 5: {
      const inRoute = activeRentals.filter((r) =>
        ['carregado', 'em_rota', 'entregue_montado'].includes(stageOf(r))
      );
      return `${inRoute.length} entrega(s)/montagem(ns) no fluxo`;
    }
    case 6: {
      const toCollect = activeRentals.filter((r) => ['a_coletar', 'coletado'].includes(stageOf(r)));
      return toCollect.length
        ? `${toCollect.length} coleta(s) agendada(s)/pendente(s)`
        : 'Sem coletas pendentes agora';
    }
    case 7: {
      const toInspect = activeRentals.filter((r) => stageOf(r) === 'a_conferir');
      return `${toInspect.length} devolução(ões) aguardando conferência`;
    }
    case 8: {
      const pendingMaint = ctx.maintenanceOrders.filter((m) => m.status !== 'concluida');
      const totalPieces = pendingMaint.reduce((s, m) => s + m.quantidade, 0);
      return pendingMaint.length
        ? `${pendingMaint.length} ordem(ns) na fila (${totalPieces} peças)`
        : 'Fila de higienização zerada';
    }
    case 9: {
      const openQuotes = ctx.quotes.filter(
        (q) => q.status === 'rascunho' || q.status === 'enviado'
      );
      return `${openQuotes.length} orçamento(s) aguardando retorno`;
    }
    case 10: {
      const pendingBalance = activeRentals.filter((r) => r.saldoCents > 0).length;
      return `${pendingBalance} contrato(s) com saldo a receber`;
    }
    case 11: {
      const upcoming = activeRentals.filter((r) => r.dataRetirada > today).length;
      return `${upcoming} locação(ões) futuras para preparar`;
    }
    default:
      return `${activeRentals.length} locações monitoradas`;
  }
}

export interface TeamPerformanceRow {
  pessoa: string;
  ativas: number;
  finalizadas: number;
  itensMovimentados: number;
}

export function buildTeamPerformance(
  rentals: RentalContract[],
  cardsByRentalId: Record<string, RentalOperationCardState>,
  todayIso = todayLocal()
): TeamPerformanceRow[] {
  const map = new Map<string, TeamPerformanceRow>();
  for (const r of rentals) {
    if (r.status === 'cancelada') continue;
    const card = cardsByRentalId[r.id];
    const pessoa = card?.responsavel || r.equipeResponsavel || 'Sem responsável';
    const stage = card?.stage ?? deriveInitialStageFromRental(r, todayIso);
    const itemsQty = r.itens.reduce((s, i) => s + i.quantidade, 0);

    const existing = map.get(pessoa) ?? {
      pessoa,
      ativas: 0,
      finalizadas: 0,
      itensMovimentados: 0,
    };
    if (stage === 'finalizado') {
      existing.finalizadas += 1;
    } else {
      existing.ativas += 1;
    }
    existing.itensMovimentados += itemsQty;
    map.set(pessoa, existing);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.finalizadas + b.ativas - (a.finalizadas + a.ativas)
  );
}

export function buildEndOfDaySummaryText(
  steps: DailyStepRecord[],
  nowHHMM: string,
  dateLabel = formatDateBR(todayLocal()),
  companyName?: string | null
): string {
  const stats = computeDailyProgress(steps, nowHHMM);
  const resolvedCompany = resolveCompanyDisplayName(companyName);
  const doneLines = steps
    .filter((s) => s.status === 'concluida')
    .map((s) => `✅ ${s.numero}. ${s.titulo}`);
  const pendingLines = steps
    .filter((s) => s.status !== 'concluida')
    .map((s) => {
      const icon = s.status === 'pulada' ? '⏭️' : isStepOverdue(s, nowHHMM) ? '🔴' : '⏳';
      const extra = s.status === 'pulada' && s.justificativaPulo ? ` (Pulado: ${s.justificativaPulo})` : '';
      return `${icon} ${s.numero}. ${s.titulo}${extra}`;
    });

  return [
    `*${resolvedCompany} — Resumo do Dia (${dateLabel})*`,
    `Progresso: *${stats.percent}%* (${stats.completed}/${stats.total} concluídas · ${stats.overdue} atrasada(s))`,
    '',
    '*Concluídas hoje:*',
    ...(doneLines.length ? doneLines : ['- Nenhuma etapa concluída ainda.']),
    '',
    '*Pendências para acompanhar / amanhã:*',
    ...(pendingLines.length ? pendingLines : ['- Tudo concluído! 🎉']),
  ].join('\n');
}
