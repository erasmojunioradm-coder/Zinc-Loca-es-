import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { buildPixBrCodeWithCrc, getPdvAvailableStock, usePdvStore } from '../src/modules/pdv/pdvStore';
import { PdvView } from '../src/modules/pdv/PdvView';

describe('PDV · Vendas, estoque e estornos (Prompts 13 e Tarefa 20)', () => {
  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useCatalogStore.getState().resetDemoCatalog();
    useRentalsStore.getState().resetDemoRentals();
    useStockStore.getState().resetDemoStock();
    useAdvancedRentalsStore.setState({ optionHolds: [], waitlist: [], addendums: [] });
    usePdvStore.getState().resetDemoPdv();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('bloqueia venda com caixa fechado, gera Pix BR Code com CRC, vende dividido, estorna e fecha caixa', () => {
    const store = usePdvStore.getState();

    // Venda sem abrir caixa DEVE bloquear
    const blocked = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Balcão',
      itens: [{ productId: 'prd-cad-001', codigo: 'CAD-001', nome: 'Cadeira', quantidade: 1, valorUnitarioCents: 1400, descontoCents: 0 }],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 1400 }],
    });
    expect(blocked.ok).toBe(false);

    // Gera BR Code Pix com CRC-16 de 4 chars hex
    const brCode = buildPixBrCodeWithCrc('zinc@decor.com', 5000, 'PDV1');
    expect(brCode).toContain('6304');
    expect(brCode).toMatch(/[0-9A-F]{4}$/);

    // Abre caixa com R$ 200,00
    store.openRegister(20000, 'Erasmo');
    const beforeStock = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal;

    // Venda dividida: R$ 20 dinheiro + R$ 22 crédito = R$ 42
    const sold = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Maria',
      itens: [{ productId: 'prd-cad-001', codigo: 'CAD-001', nome: 'Cadeira', quantidade: 3, valorUnitarioCents: 1400, descontoCents: 0 }],
      descontoGeralCents: 0,
      pagamentos: [
        { metodo: 'dinheiro', valorCents: 2000 },
        { metodo: 'credito', valorCents: 2200 },
      ],
    });
    expect(sold.ok).toBe(true);
    expect(sold.sale?.itens[0].estoqueBaixado).toBe(3);
    expect(useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal).toBe(beforeStock - 3);
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(22000);

    // Estorna venda e devolve exatamente o que foi baixado
    const refunded = store.refundSale(sold.sale!.id, 'Troca', 'Erasmo');
    expect(refunded.ok).toBe(true);
    expect(useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal).toBe(beforeStock);

    // Fecha caixa
    const closed = store.closeRegister(20000);
    expect(closed).not.toBeNull();
    expect(closed!.diffCents).toBe(0);
  });

  it('impede vender quantidade acima do estoque disponível também na finalização e respeita bloqueios ativos', () => {
    const store = usePdvStore.getState();
    store.openRegister(10000, 'Erasmo');

    // Ajusta item prd-vel-001 (Guardanapo) para exatamente 1 unidade em estoque
    const item = useCatalogStore.getState().items.find((p) => p.id === 'prd-vel-001')!;
    useCatalogStore.getState().adjustStock(item.id, -(item.estoqueTotal - 1), 'Ajuste teste para 1 un', 'ajuste', 'Erasmo');
    expect(useCatalogStore.getState().items.find((p) => p.id === item.id)!.estoqueTotal).toBe(1);

    // Tenta vender 5 de um item que tem 1 -> deve bloquear na finalização e preservar estoque em 1
    const res5 = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente',
      itens: [
        {
          productId: item.id,
          codigo: item.codigo,
          nome: item.nome,
          quantidade: 5,
          valorUnitarioCents: 1850,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 9250 }],
    });
    expect(res5.ok).toBe(false);
    expect(res5.error).toContain('Estoque insuficiente');
    expect(useCatalogStore.getState().items.find((p) => p.id === item.id)!.estoqueTotal).toBe(1);
    expect(usePdvStore.getState().sales).toHaveLength(0);

    // Linhas repetidas do mesmo produto somando acima de 1 também bloqueiam
    const resSplitDup = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente',
      itens: [
        { productId: item.id, codigo: item.codigo, nome: item.nome, quantidade: 1, valorUnitarioCents: 1850, descontoCents: 0 },
        { productId: item.id, codigo: item.codigo, nome: item.nome, quantidade: 1, valorUnitarioCents: 1850, descontoCents: 0 },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 3700 }],
    });
    expect(resSplitDup.ok).toBe(false);
    expect(useCatalogStore.getState().items.find((p) => p.id === item.id)!.estoqueTotal).toBe(1);

    // Respeita reservas/manutenção reduzindo disponível hoje (boleira tem 6 totais e 2 na rua -> máximo vendável = 4)
    const boleira = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!;
    const boleiraAvail = getPdvAvailableStock(boleira);
    expect(boleiraAvail).toBeLessThan(boleira.estoqueTotal);

    const overAvail = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente',
      itens: [
        { productId: boleira.id, codigo: boleira.codigo, nome: boleira.nome, quantidade: boleiraAvail + 1, valorUnitarioCents: 3200, descontoCents: 0 },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'pix', valorCents: 3200 * (boleiraAvail + 1) }],
    });
    expect(overAvail.ok).toBe(false);
    expect(overAvail.error).toContain('Estoque insuficiente');

    // Serviços (estoqueTotal 0) continuam podendo ser vendidos e não inventam estoque no estorno
    const srv = useCatalogStore.getState().items.find((p) => p.id === 'srv-mon-001')!;
    const srvSale = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente',
      itens: [
        { productId: srv.id, codigo: srv.codigo, nome: srv.nome, quantidade: 1, valorUnitarioCents: 28000, descontoCents: 0 },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'pix', valorCents: 28000 }],
    });
    expect(srvSale.ok).toBe(true);
    expect(srvSale.sale?.itens[0].estoqueBaixado).toBe(0);
    store.refundSale(srvSale.sale!.id, 'Cancelado', 'Erasmo');
    expect(useCatalogStore.getState().items.find((p) => p.id === srv.id)!.estoqueTotal).toBe(0);
  });

  it('no estorno devolve somente o que realmente foi baixado (mesmo em vendas inconsistentes/legadas)', () => {
    const store = usePdvStore.getState();
    store.openRegister(10000, 'Erasmo');

    const item = useCatalogStore.getState().items.find((p) => p.id === 'prd-vel-001')!;
    // Deixa 1 unidade, simula baixa real de 1 em venda legada que registrou quantidade 5
    useCatalogStore.getState().adjustStock(item.id, -(item.estoqueTotal - 1), 'Para 1', 'ajuste', 'Erasmo');
    useCatalogStore.getState().adjustStock(item.id, -5, 'Venda PDV-2026-0099', 'saida', 'Erasmo');
    expect(useCatalogStore.getState().items.find((p) => p.id === item.id)!.estoqueTotal).toBe(0);
    expect(
      useCatalogStore.getState().items.find((p) => p.id === item.id)!.movimentacoes[0].quantidade
    ).toBe(-1);

    usePdvStore.setState((s) => ({
      ...s,
      sales: [
        {
          id: 'pdv-legacy-99',
          numero: 'PDV-2026-0099',
          dataHora: '22/12 10:00',
          operador: 'Erasmo',
          vendedor: 'Erasmo',
          clienteNome: 'Legado',
          itens: [
            {
              productId: item.id,
              codigo: item.codigo,
              nome: item.nome,
              quantidade: 5,
              valorUnitarioCents: 1850,
              descontoCents: 0,
            },
          ],
          subtotalCents: 9250,
          descontoGeralCents: 0,
          totalCents: 9250,
          pagamentos: [{ metodo: 'pix', valorCents: 9250 }],
          status: 'concluida',
          registerId: s.register?.id,
        },
        {
          id: 'pdv-nobx-100',
          numero: 'PDV-2026-0100',
          dataHora: '22/12 10:05',
          operador: 'Erasmo',
          vendedor: 'Erasmo',
          clienteNome: 'Sem baixa',
          itens: [
            {
              productId: item.id,
              codigo: item.codigo,
              nome: item.nome,
              quantidade: 5,
              valorUnitarioCents: 1850,
              descontoCents: 0,
              estoqueBaixado: 0,
            },
          ],
          subtotalCents: 9250,
          descontoGeralCents: 0,
          totalCents: 9250,
          pagamentos: [{ metodo: 'pix', valorCents: 9250 }],
          status: 'concluida',
          registerId: s.register?.id,
        },
      ],
    }));

    // Estornar venda que só baixou 1 devolve apenas 1 (nunca 5!)
    expect(usePdvStore.getState().refundSale('pdv-legacy-99', 'Devolução', 'Erasmo').ok).toBe(true);
    expect(useCatalogStore.getState().items.find((p) => p.id === item.id)!.estoqueTotal).toBe(1);

    // Estornar venda com estoqueBaixado: 0 devolve 0 (estoque continua 1)
    expect(usePdvStore.getState().refundSale('pdv-nobx-100', 'Sem baixa', 'Erasmo').ok).toBe(true);
    expect(useCatalogStore.getState().items.find((p) => p.id === item.id)!.estoqueTotal).toBe(1);

    const html = renderToStaticMarkup(
      React.createElement(PdvView, { actorName: 'Erasmo', onNotify: () => {} })
    );
    expect(html).toContain('PDV · Vendas');
    expect(html).toContain('Disp.:');
  });
});
