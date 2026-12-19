import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import {
  checkItemAvailabilityForRental,
  computeRentalBlockWindow,
} from '../src/modules/locacao/rentalAvailabilityEngine';
import {
  buildPixCopyPastePayload,
  computeCardNetCents,
  computeLateFeeCents,
  computeRentalFinancials,
} from '../src/modules/locacao/rentalPricing';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';

describe('Locação (Contrato) — o núcleo (Prompt 9)', () => {
  beforeEach(() => {
    useCatalogStore.getState().resetDemoCatalog();
    useStockStore.getState().resetDemoStock();
    useRentalsStore.getState().resetDemoRentals();
  });

  it('calcula janela de bloqueio somando folgas de preparo e higienização', () => {
    const window = computeRentalBlockWindow('2026-12-19', '2026-12-21', 24, 12);
    expect(window.blockStart).toBe('2026-12-18');
    expect(window.blockEnd).toBe('2026-12-22');
    expect(window.blockedDays).toBe(5);
  });

  it('detecta conflito parcial entre contratos e sugere item similar', () => {
    const catalog = useCatalogStore.getState().items;
    const chair = catalog.find((p) => p.id === 'prd-cad-001')!;
    const rentals = useRentalsStore.getState().rentals;

    // 160 cadeiras próprias; LOC-0142 bloqueia 80 (18-21/12) e LOC-0148 bloqueia 60 (20-23/12) => 20 livres
    const report = checkItemAvailabilityForRental(
      chair,
      100,
      '2026-12-20',
      '2026-12-22',
      catalog,
      rentals,
      [],
      [],
      { folgaPreparoHoras: 0, folgaHigienizacaoHoras: 0, todayIso: '2026-12-19' }
    );

    expect(report.status).toBe('parcial');
    expect(report.availableQty).toBe(20);
    expect(report.conflicts.length).toBe(2);
    expect(report.conflicts.map((c) => c.contratoNumero)).toContain('LOC-2026-0142');
    expect(report.conflicts.map((c) => c.contratoNumero)).toContain('LOC-2026-0148');
    expect(report.suggestedSimilars.length).toBeGreaterThan(0);
  });

  it('mantém item atrasado na rua bloqueado após a data prevista de devolução', () => {
    const catalog = useCatalogStore.getState().items;
    const rechaud = catalog.find((p) => p.id === 'prd-rec-001')!;
    const rentals = useRentalsStore.getState().rentals;

    // LOC-2026-0135 tem devolução prevista em 17/12 mas ainda está na rua em 19/12
    const report = checkItemAvailabilityForRental(
      rechaud,
      1,
      '2026-12-19',
      '2026-12-20',
      catalog,
      rentals,
      [],
      [],
      { folgaPreparoHoras: 0, folgaHigienizacaoHoras: 0, todayIso: '2026-12-19' }
    );

    expect(report.conflicts.some((c) => c.contratoNumero === 'LOC-2026-0135')).toBe(true);
    expect(report.availableQty).toBe(rechaud.estoqueTotal - 4);
  });

  it('calcula valor único, sinal, saldo, taxa líquida no cartão e multa de atraso com teto', () => {
    const fin = computeRentalFinancials({
      itens: [
        {
          id: 't1',
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Cadeira Tiffany Branca',
          tipo: 'produto',
          quantidade: 100,
          valorUnitarioCents: 1400,
          valorReposicaoCents: 18500,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
      descontoCents: 10000,
      freteCents: 20000,
      montagemCents: 0,
      taxaUrgenciaCents: 0,
      caucaoCents: 30000,
      sinalPercent: 40,
      valorPagoCents: 50000,
    });

    expect(fin.subtotalCents).toBe(140000);
    expect(fin.totalCents).toBe(150000);
    expect(fin.sinalSugeridoCents).toBe(60000);
    expect(fin.saldoCents).toBe(100000);

    expect(computeCardNetCents(100000, 3.5)).toBe(96500);
    expect(buildPixCopyPastePayload('zinc@decor.com', 60000, 'LOC-0160')).toContain('600.00');

    // Multa de atraso respeita teto configurado em Administração
    const cappedFee = computeLateFeeCents(100000, 30, {
      ...DEFAULT_RENTAL_RULES,
      atrasoTipo: 'valor_fixo_dia',
      atrasoValorCentavos: 5000,
      atrasoTetoPercent: 50,
    });
    expect(cappedFee).toBe(50000);

    const flatFee = computeLateFeeCents(100000, 5, {
      ...DEFAULT_RENTAL_RULES,
      atrasoTipo: 'valor_unico',
      atrasoValorCentavos: 8000,
      atrasoTetoPercent: 50,
    });
    expect(flatFee).toBe(8000);
  });

  it('confirma locação automaticamente ao receber o sinal suficiente', () => {
    const store = useRentalsStore.getState();
    const created = store.createRental(
      {
        clienteId: 'cli-1',
        clienteNome: 'Cliente Teste',
        clienteTelefone: '(11) 99999-0000',
        clienteDeRisco: false,
        autorizadosResumo: 'Próprio cliente',
        eventoTipo: 'Aniversário',
        convidados: 40,
        dataRetirada: '2026-12-26',
        horaRetirada: '09:00',
        dataEvento: '2026-12-27',
        horaEvento: '18:00',
        dataDevolucaoPrevista: '2026-12-29',
        horaDevolucao: '14:00',
        janelaEntrega: '09:00 às 12:00',
        localEvento: 'Salão Teste',
        enderecoEntrega: 'Rua A, 10',
        equipeResponsavel: 'Equipe A',
        itens: [
          {
            id: 'li-t1',
            productId: 'prd-cad-001',
            codigo: 'CAD-001',
            nome: 'Cadeira Tiffany Branca',
            tipo: 'produto',
            quantidade: 20,
            valorUnitarioCents: 1400,
            valorReposicaoCents: 18500,
            checkedOutQty: 0,
            returnedOkQty: 0,
            returnedBrokenQty: 0,
            returnedLostQty: 0,
          },
        ],
        subtotalCents: 28000,
        descontoCents: 0,
        freteCents: 0,
        montagemCents: 0,
        taxaUrgenciaCents: 0,
        caucaoCents: 0,
        cobrancaDanosCents: 0,
        totalCents: 28000,
        sinalPercent: 50,
        sinalSugeridoCents: 14000,
        valorPagoCents: 0,
        saldoCents: 28000,
        vencimentoSaldo: '2026-12-26',
        status: 'aguardando_sinal',
        statusPagamento: 'pendente',
        contratoAssinado: false,
        pagamentos: [],
      },
      'Teste'
    );

    store.recordPayment(
      created.id,
      [
        {
          data: '2026-12-19',
          objetivo: 'sinal',
          metodo: 'pix',
          valorCents: 14000,
          liquidoCents: 14000,
        },
      ],
      'Teste'
    );

    const updated = useRentalsStore.getState().rentals.find((r) => r.id === created.id)!;
    expect(updated.statusPagamento).toBe('sinal_pago');
    expect(updated.status).toBe('confirmada');
    expect(updated.saldoCents).toBe(14000);
  });

  it('cobra reposição na devolução, envia quebrado para manutenção e dá baixa em perdido', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const chairLine = rental.itens.find((i) => i.productId === 'prd-cad-001')!;
    const beforeStock = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal;
    const beforeMaintCount = useStockStore.getState().maintenanceOrders.length;

    const result = useRentalsStore.getState().performReturn(
      rental.id,
      [
        { lineId: chairLine.id, okQty: 78, brokenQty: 1, lostQty: 1 },
        { lineId: 'li-2', okQty: 25, brokenQty: 0, lostQty: 0 },
      ],
      '1 cadeira trincada e 1 extraviada',
      'Marcos'
    );

    expect(result.totalDamagesCents).toBe(2 * chairLine.valorReposicaoCents);

    const afterMaint = useStockStore.getState().maintenanceOrders;
    expect(afterMaint.length).toBe(beforeMaintCount + 1);
    expect(afterMaint[0].productId).toBe('prd-cad-001');
    expect(afterMaint[0].quantidade).toBe(1);

    const afterStock = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal;
    expect(afterStock).toBe(beforeStock - 1);

    const afterRental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    expect(afterRental.cobrancaDanosCents).toBe(2 * chairLine.valorReposicaoCents);
    expect(afterRental.status).toBe('devolvida');
    expect(afterRental.saldoCents).toBe(2 * chairLine.valorReposicaoCents);
  });
});
