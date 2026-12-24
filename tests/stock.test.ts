import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, beforeEach } from 'vitest';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import {
  buildMonthlyAvailabilityMap,
  computePeriodAvailability,
  computeProductAvailabilityOnDate,
} from '../src/modules/estoque/availabilityEngine';
import {
  DEFAULT_ALLOCATIONS,
  DEFAULT_MAINTENANCE_ORDERS,
  DEFAULT_THIRD_PARTY_STOCK,
} from '../src/modules/estoque/defaults';
import { StockInventoryTab } from '../src/modules/estoque/StockTabsOperations';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';

describe('Estoque e Motor Base de Disponibilidade (Prompt 7)', () => {
  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useCatalogStore.getState().resetDemoCatalog();
    useStockStore.getState().resetDemoStock();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('calcula disponibilidade diária somando subaluguel de terceiros e descontando bloqueios', () => {
    const chair = DEFAULT_CATALOG_ITEMS.find((p) => p.id === 'prd-cad-001')!;
    // Em 2026-12-20: 160 próprias + 40 terceiros - 80 na rua - 60 reservadas = 60 livres
    const day = computeProductAvailabilityOnDate(
      chair,
      '2026-12-20',
      DEFAULT_ALLOCATIONS,
      DEFAULT_MAINTENANCE_ORDERS,
      DEFAULT_THIRD_PARTY_STOCK
    );
    expect(day.totalProprio).toBe(160);
    expect(day.terceiros).toBe(40);
    expect(day.naRua).toBe(80);
    expect(day.reservado).toBe(60);
    expect(day.livre).toBe(60);
  });

  it('encontra o menor estoque livre em um período e gera mapa mensal completo', () => {
    const chair = DEFAULT_CATALOG_ITEMS.find((p) => p.id === 'prd-cad-001')!;
    const period = computePeriodAvailability(
      chair,
      '2026-12-19',
      '2026-12-22',
      DEFAULT_ALLOCATIONS,
      DEFAULT_MAINTENANCE_ORDERS,
      DEFAULT_THIRD_PARTY_STOCK
    );
    // Dia 2026-12-21: 160 + 40 - 80 - 60 = 60 livres
    expect(period.daysChecked).toBe(4);
    expect(period.minFree).toBe(60);

    const decMap = buildMonthlyAvailabilityMap(
      chair,
      2026,
      11,
      DEFAULT_ALLOCATIONS,
      DEFAULT_MAINTENANCE_ORDERS,
      DEFAULT_THIRD_PARTY_STOCK
    );
    expect(decMap).toHaveLength(31);
  });

  it('envia peças para higienização e libera de volta para o estoque disponível', () => {
    const store = useStockStore.getState();
    const order = store.sendToMaintenance(
      {
        productId: 'prd-cad-001',
        produtoNome: 'Cadeira Tiffany Branca',
        quantidade: 5,
        tipo: 'higienizacao',
        responsavel: 'Equipe Interna',
        prazo: '2026-12-21',
        custoCents: 2500,
        observacao: 'Teste',
      },
      'Teste'
    );

    const chair = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!;
    const during = computeProductAvailabilityOnDate(
      chair,
      '2026-12-01',
      useStockStore.getState().allocations,
      useStockStore.getState().maintenanceOrders,
      useStockStore.getState().thirdPartyItems
    );
    expect(during.emManutencao).toBe(5);
    expect(during.livre).toBe(155);

    store.releaseMaintenanceOrder(order.id, 'Teste');
    const after = computeProductAvailabilityOnDate(
      chair,
      '2026-12-01',
      useStockStore.getState().allocations,
      useStockStore.getState().maintenanceOrders,
      useStockStore.getState().thirdPartyItems
    );
    expect(after.emManutencao).toBe(0);
    expect(after.livre).toBe(160);
  });

  it('inicia inventário zerado (não contado), compara código de forma exata e protege não contados na aprovação (Tarefa 19)', () => {
    const store = useStockStore.getState();
    const boleiraBefore = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!.estoqueTotal;

    const session = store.startInventorySession('Contagem Teste', 'Geral');
    const chairLineInit = session.linhas.find((l) => l.productId === 'prd-cad-001')!;
    expect(chairLineInit.contado).toBeNull();

    // Sem nenhum item contado e sem confirmação, não aprova nem altera estoque
    expect(store.approveInventorySession(session.id, 'Vazio', 'Teste')).toBe(0);
    expect(
      useStockStore.getState().inventorySessions.find((s) => s.id === session.id)?.status
    ).toBe('em_andamento');

    // Códigos parciais ou parecidos NÃO podem casar (comparação exata)
    expect(store.incrementCountByCode(session.id, 'CAD-00').found).toBe(false);
    expect(store.incrementCountByCode(session.id, 'CAD-001-EXTRA').found).toBe(false);
    expect(store.incrementCountByCode(session.id, 'CAD-0010').found).toBe(false);

    // Primeiro bip de CAD-001 deve contar 1 (jamais 161)
    const scan1 = store.incrementCountByCode(session.id, 'cad-001');
    expect(scan1.found).toBe(true);
    expect(scan1.counted).toBe(1);

    const afterScan1 = useStockStore
      .getState()
      .inventorySessions.find((s) => s.id === session.id)!
      .linhas.find((l) => l.productId === 'prd-cad-001')!;
    expect(afterScan1.contado).toBe(1);

    // Segundo bip incrementa para 2
    const scan2 = store.incrementCountByCode(session.id, 'CAD-001');
    expect(scan2.found).toBe(true);
    expect(scan2.counted).toBe(2);

    // Aprovar sem confirmUncounted ajusta somente CAD-001 (160 -> 2) e NÃO zera os não contados
    const adjusted = store.approveInventorySession(session.id, 'Contagem parcial', 'Teste');
    expect(adjusted).toBe(1);

    const chairAfter = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!;
    expect(chairAfter.estoqueTotal).toBe(2);
    const boleiraAfter = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!;
    expect(boleiraAfter.estoqueTotal).toBe(boleiraBefore);

    // Bipar após sessão aprovada não altera nada
    expect(store.incrementCountByCode(session.id, 'CAD-001').found).toBe(false);

    // Sessão com confirmação explícita de não contados permite zerar pendentes e aceita EAN exato de unidade
    useCatalogStore.getState().generateUnitsForProduct('prd-bol-001', 2);
    const unitWithEan = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!.unidades[0];
    expect(unitWithEan).toBeDefined();

    const session2 = useStockStore.getState().startInventorySession('Contagem Completa', 'Geral');
    const scanUnit = useStockStore.getState().incrementCountByCode(session2.id, unitWithEan.codigoBarras);
    expect(scanUnit.found).toBe(true);
    expect(scanUnit.counted).toBe(1);

    const html = renderToStaticMarkup(
      React.createElement(StockInventoryTab, {
        actorName: 'Erasmo Júnior',
        onNotify: () => {},
      })
    );
    expect(html).toContain('Nova sessão');
    expect(html).toContain('Contagens cíclicas agendadas');

    const adjustedAll = useStockStore
      .getState()
      .approveInventorySession(session2.id, 'Zerar não localizados', 'Teste', {
        confirmUncounted: true,
      });
    expect(adjustedAll).toBeGreaterThan(1);
    expect(useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal).toBe(0);
    expect(useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!.estoqueTotal).toBe(1);
  });

  it('registra compra de reposição e dá entrada automática no estoque', () => {
    const store = useStockStore.getState();
    const before = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!.estoqueTotal;
    store.registerPurchase('rep-2', 'Teste'); // +6 boleiras
    const after = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!.estoqueTotal;
    expect(after).toBe(before + 6);
  });
});
