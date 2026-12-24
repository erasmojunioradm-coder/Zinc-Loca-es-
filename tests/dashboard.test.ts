import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NAV_ITEMS, type NavRouteId } from '../src/design/tokens';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { useKitsGalleryStore } from '../src/modules/kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { useOperationStore } from '../src/modules/operacao/operationStore';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import {
  buildSystemAlerts,
  computeDashboardSnapshot,
  runGlobalSearch,
  useAlertsStore,
} from '../src/modules/painel/dashboardEngine';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import { useWhatsAppStore } from '../src/modules/whatsapp/whatsappStore';

describe('Painel real, Alertas e Busca Global (Prompt 17)', () => {
  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useAlertsStore.getState().resetAlertsPrefs();
    useRentalsStore.getState().resetDemoRentals();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('calcula KPIs, gráficos, selos do menu e reage imediatamente a uma nova locação', () => {
    const baseInput = {
      rentals: useRentalsStore.getState().rentals,
      quotes: useQuotesStore.getState().quotes,
      sales: usePdvStore.getState().sales,
      customers: useCustomersStore.getState().customers,
      products: useCatalogStore.getState().items,
      kits: useKitsGalleryStore.getState().kits,
      maintenanceOrders: useStockStore.getState().maintenanceOrders,
      allocations: useStockStore.getState().allocations,
      optionHolds: useAdvancedRentalsStore.getState().optionHolds,
      waitlist: useAdvancedRentalsStore.getState().waitlist,
      waQueue: useWhatsAppStore.getState().queue,
      dailySteps: useOperationStore.getState().dailySteps,
      cardsByRentalId: useOperationStore.getState().cardsByRentalId,
      customAgendaEntries: [],
      errors: [],
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
      nowHHMM: '10:00',
    };

    const before = computeDashboardSnapshot(baseInput);
    expect(before.isEmptyWorkspace).toBe(false);
    expect(before.activeRentalsCount).toBeGreaterThan(0);
    expect(before.topProducts.length).toBeGreaterThan(0);
    expect(before.menuBadges.locacao).toBeGreaterThan(0);
    expect(before.menuBadges.whatsapp).toBeGreaterThan(0);

    // Simula criação de nova locação
    const sample = baseInput.rentals[0];
    useRentalsStore.getState().createRental(
      {
        ...sample,
        clienteNome: 'Cliente Teste Painel',
        dataRetirada: '2026-12-27',
        dataEvento: '2026-12-28',
        dataDevolucaoPrevista: '2026-12-29',
        totalCents: 150000,
        valorPagoCents: 0,
        saldoCents: 150000,
        status: 'confirmada',
        contratoAssinado: false,
      },
      'Erasmo Júnior'
    );

    const after = computeDashboardSnapshot({
      ...baseInput,
      rentals: useRentalsStore.getState().rentals,
    });
    expect(after.activeRentalsCount).toBe(before.activeRentalsCount + 1);
    expect(after.monthlySalesCents).toBe(before.monthlySalesCents + 150000);
    expect(after.menuBadges.locacao).toBe(before.menuBadges.locacao + 1);
  });

  it('gera alertas reais, respeita filtros de configuração e marca como lida', () => {
    const alerts = buildSystemAlerts({
      rentals: useRentalsStore.getState().rentals,
      quotes: useQuotesStore.getState().quotes,
      sales: [],
      customers: useCustomersStore.getState().customers,
      products: useCatalogStore.getState().items,
      kits: [],
      maintenanceOrders: [],
      allocations: [],
      optionHolds: useAdvancedRentalsStore.getState().optionHolds,
      waitlist: useAdvancedRentalsStore.getState().waitlist,
      waQueue: [],
      dailySteps: [],
      cardsByRentalId: {},
      customAgendaEntries: [],
      errors: [],
      rentalRules: DEFAULT_RENTAL_RULES,
      lastBackupIso: null,
      todayIso: '2026-12-19',
      enabledCategories: ['atraso_devolucao', 'sem_assinatura', 'backup'],
    });

    expect(alerts.some((a) => a.category === 'atraso_devolucao')).toBe(true);
    expect(alerts.some((a) => a.category === 'backup')).toBe(true);

    const firstId = alerts[0].id;
    useAlertsStore.getState().markRead(firstId);
    expect(useAlertsStore.getState().readAlertIds).toContain(firstId);

    useAlertsStore.getState().toggleCategory('backup');
    expect(useAlertsStore.getState().enabledCategories).not.toContain('backup');
  });

  it('busca global (Ctrl+K) encontra cliente por telefone, contrato e respeita permissões', () => {
    const allAllowed = new Set<NavRouteId>(NAV_ITEMS.map((i) => i.id));
    const customers = useCustomersStore.getState().customers;
    const rentals = useRentalsStore.getState().rentals;
    const quotes = useQuotesStore.getState().quotes;
    const products = useCatalogStore.getState().items;
    const kits = useKitsGalleryStore.getState().kits;

    const byPhone = runGlobalSearch({
      query: '991234455',
      allowedRoutes: allAllowed,
      navItems: NAV_ITEMS,
      customers,
      rentals,
      quotes,
      products,
      kits,
    });
    expect(byPhone.some((r) => r.group === 'Clientes' || r.group === 'Contratos')).toBe(true);

    // Usuário restrito sem acesso a clientes/locacao não vê resultados dessas áreas
    const restricted = new Set<NavRouteId>(['painel', 'etapas']);
    const restrictedRes = runGlobalSearch({
      query: '991234455',
      allowedRoutes: restricted,
      navItems: NAV_ITEMS,
      customers,
      rentals,
      quotes,
      products,
      kits,
    });
    expect(restrictedRes.some((r) => r.group === 'Clientes' || r.group === 'Contratos')).toBe(false);
  });
});
