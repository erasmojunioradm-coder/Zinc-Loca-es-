import { describe, expect, it, beforeEach } from 'vitest';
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
import { useStockStore } from '../src/modules/estoque/stockStore';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';

describe('Estoque e Motor Base de Disponibilidade (Prompt 7)', () => {
  beforeEach(() => {
    useCatalogStore.getState().resetDemoCatalog();
    useStockStore.getState().resetDemoStock();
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

  it('faz sessão de inventário com leitura de código e ajusta o estoque após aprovação', () => {
    const store = useStockStore.getState();
    const session = store.startInventorySession('Contagem Teste', 'Geral');
    const scan = store.incrementCountByCode(session.id, 'CAD-001');
    expect(scan.found).toBe(true);

    const adjusted = store.approveInventorySession(session.id, 'Achada 1 cadeira extra', 'Teste');
    expect(adjusted).toBe(1);
    const chair = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!;
    expect(chair.estoqueTotal).toBe(161);
  });

  it('registra compra de reposição e dá entrada automática no estoque', () => {
    const store = useStockStore.getState();
    const before = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!.estoqueTotal;
    store.registerPurchase('rep-2', 'Teste'); // +6 boleiras
    const after = useCatalogStore.getState().items.find((p) => p.id === 'prd-bol-001')!.estoqueTotal;
    expect(after).toBe(before + 6);
  });
});
