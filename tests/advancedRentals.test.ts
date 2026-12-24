import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useContractsStore } from '../src/modules/contratos/contractsStore';
import {
  buildWaitlistWhatsAppMessage,
  computeDamageChargeCents,
  computeExtensionFeeCents,
  computeTieredCancellation,
  suggestDeliveryCrew,
} from '../src/modules/locacao/advanced/advancedCalculations';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { DEFAULT_DAMAGE_RULES } from '../src/modules/locacao/advanced/defaults';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';

describe('Locação avançada (Prompt 11)', () => {
  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useRentalsStore.getState().resetDemoRentals();
    useContractsStore.getState().resetDemoContracts();
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('cria aditivo de prorrogação, calcula taxa e sobe versão do contrato assinado para v2 (aditado)', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const beforeTotal = rental.totalCents;

    // Gera e assina contrato v1
    const doc = useContractsStore
      .getState()
      .generateFromRental(rental, 'entrega_montagem', DEFAULT_COMPANY_INFO, undefined, DEFAULT_RENTAL_RULES, 'Erasmo');
    useContractsStore
      .getState()
      .signOnScreen(
        doc.id,
        {
          clienteNome: rental.clienteNome,
          clienteDataUrl: 'data:image/png;base64,C',
          empresaNome: 'ZiNC',
          empresaDataUrl: 'data:image/png;base64,Z',
        },
        'Erasmo'
      );

    // Prorroga devolução de 2026-12-23 para 2026-12-25 (+2 dias × 10%/dia)
    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'prorrogar_devolucao',
        descricao: 'Cliente pediu mais 2 dias',
        novaDataDevolucao: '2026-12-25',
      },
      { ...DEFAULT_RENTAL_RULES, prorrogacaoTaxaDiaPercent: 10 },
      'Erasmo'
    );

    expect(adt).not.toBeNull();
    expect(adt!.numero).toMatch(/^ADT-2026-\d{4}$/);
    const expectedExt = computeExtensionFeeCents(beforeTotal, '2026-12-23', '2026-12-25', {
      ...DEFAULT_RENTAL_RULES,
      prorrogacaoTaxaDiaPercent: 10,
    });
    expect(adt!.diferencaCents).toBe(expectedExt.feeCents);

    const updatedRental = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    expect(updatedRental.dataDevolucaoPrevista).toBe('2026-12-25');
    expect(updatedRental.totalCents).toBe(beforeTotal + expectedExt.feeCents);

    const updatedContract = useContractsStore.getState().contracts.find((c) => c.id === doc.id)!;
    expect(updatedContract.status).toBe('aditado');
    expect(updatedContract.versao).toBe(2);
  });

  it('calcula retenção escalonada de cancelamento conforme antecedência', () => {
    const r30 = computeTieredCancellation(100000, 35, DEFAULT_RENTAL_RULES);
    expect(r30.retencaoPercent).toBe(20);
    expect(r30.reembolsoCents).toBe(80000);

    const r15 = computeTieredCancellation(100000, 18, DEFAULT_RENTAL_RULES);
    expect(r15.retencaoPercent).toBe(50);
    expect(r15.reembolsoCents).toBe(50000);

    const r5 = computeTieredCancellation(100000, 5, DEFAULT_RENTAL_RULES);
    expect(r5.retencaoPercent).toBe(100);
    expect(r5.reembolsoCents).toBe(0);
  });

  it('aplica tolerância de quebra e exigência de foto na Tabela de Danos', () => {
    const glassRule = DEFAULT_DAMAGE_RULES.find((d) => d.id === 'dr-4')!; // 100% reposição, foto >= 4000
    // 100 taças locadas, tolerância 2% = 2 perdoadas; quebrou 5 => cobra 3 × R$ 15,00 = R$ 45,00 (exige foto!)
    const res = computeDamageChargeCents(glassRule, 1500, 5, 100, 2);
    expect(res.billableQty).toBe(3);
    expect(res.totalCents).toBe(4500);
    expect(res.requiresPhoto).toBe(true);
  });

  it('libera opção com prazo, sugere equipe e gera aviso WhatsApp para lista de espera', () => {
    const store = useAdvancedRentalsStore.getState();
    store.releaseOptionHold('opt-1');
    expect(useAdvancedRentalsStore.getState().optionHolds[0].status).toBe('liberada');

    const crew = suggestDeliveryCrew(150, 200);
    expect(crew.montadores).toBe(3);

    const msg = buildWaitlistWhatsAppMessage('Marina', 'Cadeira Tiffany', 40, '2026-12-20');
    expect(msg).toContain('20/12/2026');
    expect(msg).toContain('Marina');
  });
});
