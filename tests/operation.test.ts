import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import { OPERATION_COLUMNS } from '../src/modules/operacao/defaults';
import {
  buildEndOfDaySummaryText,
  buildTeamPerformance,
  computeDailyProgress,
  computeStepDynamicSummary,
  deriveInitialStageFromRental,
  getNextStage,
  isStepOverdue,
} from '../src/modules/operacao/operationHelpers';
import { useOperationStore } from '../src/modules/operacao/operationStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';

describe('Etapas do dia (Prompt 16)', () => {
  beforeEach(() => {
    useOperationStore.getState().resetDemoOperation();
  });

  it('possui exatamente as 11 colunas de operação e permite avançar uma locação até Finalizado', () => {
    expect(OPERATION_COLUMNS).toHaveLength(11);
    expect(OPERATION_COLUMNS[0].id).toBe('a_separar');
    expect(OPERATION_COLUMNS[OPERATION_COLUMNS.length - 1].id).toBe('finalizado');

    const rental = DEFAULT_RENTALS[0];
    let stage = OPERATION_COLUMNS[0].id;
    useOperationStore.getState().moveCardStage(rental, stage, 'Erasmo Júnior');

    while (stage !== 'finalizado') {
      const next = getNextStage(stage);
      expect(next).not.toBeNull();
      stage = next!;
      useOperationStore.getState().moveCardStage(rental, stage, 'Erasmo Júnior');
    }

    const card = useOperationStore.getState().cardsByRentalId[rental.id];
    expect(card.stage).toBe('finalizado');
    expect(card.history.length).toBeGreaterThanOrEqual(11);
  });

  it('confirma peças por código de barras/QR, sinaliza falta e registra entrega com assinatura', () => {
    const rental = DEFAULT_RENTALS[0];
    const line = rental.itens[0];

    const res = useOperationStore.getState().scanCodeForCard(rental, line.codigo, 'Carlos Lima');
    expect(res.matched).toBe(true);
    expect(res.newQty).toBeGreaterThan(0);

    useOperationStore.getState().markMissingItem(rental, line.id, 'Trocar por similar', 'Carlos Lima');
    useOperationStore
      .getState()
      .saveDeliveryProof(rental, 'data:image/png;base64,ABC', '14:10', 'Montado OK', 'Marcos Alves');

    const card = useOperationStore.getState().cardsByRentalId[rental.id];
    expect(card.missingLines[line.id]).toBe('Trocar por similar');
    expect(card.deliverySignature).toBe('data:image/png;base64,ABC');
    expect(card.stage).toBe('entregue_montado');
  });

  it('calcula progresso do roteiro, identifica etapas atrasadas e exige justificativa ao pular', () => {
    const steps = useOperationStore.getState().dailySteps;
    expect(steps).toHaveLength(11);

    const step4 = steps.find((s) => s.numero === 4)!;
    expect(isStepOverdue(step4, '12:00')).toBe(true);
    expect(isStepOverdue(step4, '09:00')).toBe(false);

    useOperationStore.getState().setStepStatus(step4.id, 'pulada', 'Sem cargas pela manhã');
    const updated = useOperationStore.getState().dailySteps.find((s) => s.id === step4.id)!;
    expect(updated.status).toBe('pulada');
    expect(updated.justificativaPulo).toBe('Sem cargas pela manhã');

    const progress = computeDailyProgress(useOperationStore.getState().dailySteps, '12:00');
    expect(progress.skipped).toBe(1);
    expect(progress.percent).toBeGreaterThan(0);

    const summary = buildEndOfDaySummaryText(
      useOperationStore.getState().dailySteps,
      '12:00',
      '19/12/2026'
    );
    expect(summary).toContain('Resumo do Dia (19/12/2026)');
    expect(summary).toContain('Sem cargas pela manhã');
  });

  it('gera resumos dinâmicos reais e desempenho da equipe', () => {
    const text = computeStepDynamicSummary(2, {
      rentals: DEFAULT_RENTALS,
      cardsByRentalId: {},
      quotes: useQuotesStore.getState().quotes,
      maintenanceOrders: useStockStore.getState().maintenanceOrders,
      todayIso: '2026-12-19',
    });
    expect(text.length).toBeGreaterThan(5);

    const overdueRental = DEFAULT_RENTALS.find((r) => r.numero === 'LOC-2026-0135');
    if (overdueRental) {
      expect(deriveInitialStageFromRental(overdueRental, '2026-12-19')).toBe('a_coletar');
    }

    const perf = buildTeamPerformance(DEFAULT_RENTALS, {}, '2026-12-19');
    expect(perf.length).toBeGreaterThan(0);
  });
});
