import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { usePdvStore } from '../src/modules/pdv/pdvStore';

describe('Tarefa 10 · Fechamento de caixa por sessão aberta', () => {
  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useCatalogStore.getState().resetDemoCatalog();
    useRentalsStore.getState().resetDemoRentals();
    usePdvStore.getState().resetDemoPdv();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('isola cada turno: vende R$ 190,50, fecha, abre com R$ 0,00 -> esperado R$ 0,00 (sem apagar vendas)', () => {
    const store = usePdvStore.getState();

    // Turno 1: abre com R$ 100,00 e vende R$ 190,50 em dinheiro
    store.openRegister(10000, 'Erasmo');
    const s1 = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente Anterior',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Produto Anterior',
          quantidade: 1,
          valorUnitarioCents: 19050,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 19050 }],
    });
    expect(s1.ok).toBe(true);
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(29050);

    const closed1 = store.closeRegister(29050);
    expect(closed1).toEqual({ expectedCents: 29050, diffCents: 0 });
    expect(usePdvStore.getState().pastRegisters[0]?.valorEsperadoCents).toBe(29050);

    // Turno 2: abre com R$ 0,00 -> esperado deve ser exatamente R$ 0,00 (venda antiga preservada)
    store.openRegister(0, 'Erasmo');
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(0);
    expect(usePdvStore.getState().sales.length).toBe(1);
  });

  it('cenário real relatado: após fechar vendas antigas, abre com R$ 2,00 e vende R$ 48,00 -> esperado R$ 50,00', () => {
    const store = usePdvStore.getState();

    // Venda antiga (turno 1 já fechado) de R$ 190,50
    store.openRegister(0, 'Erasmo');
    store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente 1',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Item Antigo',
          quantidade: 1,
          valorUnitarioCents: 19050,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 19050 }],
    });
    store.closeRegister(19050);

    // Turno 2: abre com R$ 2,00 e vende R$ 48,00 em dinheiro
    store.openRegister(200, 'Erasmo');
    const sale2 = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente Teste',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Rechaud',
          quantidade: 1,
          valorUnitarioCents: 4800,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 4800 }],
    });
    expect(sale2.ok).toBe(true);

    // Deve ser R$ 50,00 (R$ 2,00 + R$ 48,00), NUNCA R$ 240,50!
    const breakdown = usePdvStore.getState().getExpectedRegisterCashBreakdown();
    expect(breakdown.valorInicialCents).toBe(200);
    expect(breakdown.vendasDinheiroCents).toBe(4800);
    expect(breakdown.esperadoCents).toBe(5000);
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(5000);
  });

  it('trata caixa já aberto com vendas legadas sem registerId sem somar vendas antigas', () => {
    usePdvStore.setState({
      register: {
        id: 'cx-aberto-legado',
        operador: 'Erasmo',
        abertoEm: '21/12 19:00',
        valorInicialCents: 200,
        status: 'aberto',
        movimentos: [],
      },
      sales: [
        {
          id: 'legacy-1',
          numero: 'PDV-2026-0001',
          dataHora: '20/12 10:00',
          operador: 'Erasmo',
          vendedor: 'Erasmo',
          clienteNome: 'Legado',
          itens: [],
          subtotalCents: 19050,
          descontoGeralCents: 0,
          totalCents: 19050,
          pagamentos: [{ metodo: 'dinheiro', valorCents: 19050 }],
          status: 'concluida',
        },
      ],
      suspended: [],
      pastRegisters: [],
    });

    const before = usePdvStore.getState().getExpectedRegisterCashBreakdown();
    expect(before.esperadoCents).toBe(200);
    expect(before.vendasLegadoSemVinculoCount).toBe(1);

    // Nova venda no mesmo caixa aberto ganha registerId e soma corretamente
    usePdvStore.getState().completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Novo',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Rechaud',
          quantidade: 1,
          valorUnitarioCents: 4800,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 4800 }],
    });
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(5000);
  });

  it('inclui recebimentos de locação em dinheiro no caixa aberto e ignora Pix', () => {
    const store = usePdvStore.getState();
    store.openRegister(1000, 'Erasmo'); // R$ 10,00

    const rentals = useRentalsStore.getState().rentals;
    const targetCash = rentals.find((r) => r.saldoCents > 0);
    const targetPix = rentals.find((r) => r.saldoCents > 0 && r.id !== targetCash?.id);
    expect(targetCash).toBeDefined();
    expect(targetPix).toBeDefined();

    const cashAmount = targetCash!.saldoCents;
    const resCash = store.receiveRentalBalance(targetCash!.id, 'dinheiro', 'Erasmo');
    expect(resCash.ok).toBe(true);
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(1000 + cashAmount);
    expect(usePdvStore.getState().getExpectedRegisterCashBreakdown().recebimentosLocacaoCents).toBe(cashAmount);

    // Recebimento via Pix não altera dinheiro físico na gaveta
    const resPix = store.receiveRentalBalance(targetPix!.id, 'pix', 'Erasmo');
    expect(resPix.ok).toBe(true);
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(1000 + cashAmount);
  });

  it('trata estorno do turno atual (sem descontar 2x) e estorno de turno anterior (sangria de estorno)', () => {
    const store = usePdvStore.getState();

    // Turno 1: abre com R$ 50,00 e vende R$ 30,00 em dinheiro
    store.openRegister(5000, 'Erasmo');
    const prevSale = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente Turno 1',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Cadeira',
          quantidade: 1,
          valorUnitarioCents: 3000,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 3000 }],
    });
    expect(prevSale.ok).toBe(true);
    store.closeRegister(8000);

    // Turno 2: abre com R$ 100,00 e vende R$ 40,00 em dinheiro -> esperado R$ 140,00
    store.openRegister(10000, 'Erasmo');
    const curSale = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente Turno 2',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Cadeira',
          quantidade: 1,
          valorUnitarioCents: 4000,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 4000 }],
    });
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(14000);

    // Estornar venda do turno ATUAL volta o esperado para R$ 100,00 (sem descontar 2x!)
    expect(store.refundSale(curSale.sale!.id, 'Desistiu', 'Erasmo').ok).toBe(true);
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(10000);

    // Estornar venda do turno ANTERIOR tira R$ 30,00 da gaveta aberta (R$ 70,00)
    expect(store.refundSale(prevSale.sale!.id, 'Devolução', 'Erasmo').ok).toBe(true);
    const breakdown = usePdvStore.getState().getExpectedRegisterCashBreakdown();
    expect(breakdown.estornosTurnoAnteriorCents).toBe(3000);
    expect(breakdown.esperadoCents).toBe(7000);
  });

  it('modal de fechamento em PdvView não pré-preenche valor contado e permite escolher dinheiro na locação', () => {
    const viewSource = readFileSync(resolve('src/modules/pdv/PdvView.tsx'), 'utf-8');
    expect(viewSource).not.toContain('setCashAmountReais((computeExpectedRegisterCash()');
    expect(viewSource).toContain("setCashAmountReais('');\n                  setCashModal('fechar');");
    expect(viewSource).toContain('Dinheiro (soma no caixa aberto)');
  });
});
