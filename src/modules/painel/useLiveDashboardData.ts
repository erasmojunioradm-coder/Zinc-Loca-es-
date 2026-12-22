import { useMemo } from 'react';
import { useAccessStore } from '../acesso/accessStore';
import { useAgendaStore } from '../agenda/agendaStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useErrorStore } from '../erros/errorStore';
import { useStockStore } from '../estoque/stockStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useOperationStore } from '../operacao/operationStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import { usePdvStore } from '../pdv/pdvStore';
import { useWhatsAppStore } from '../whatsapp/whatsappStore';
import { useBackupStore } from '../backup/backupStore';
import { isRemoteVersionNewer } from '../backup/githubUpdateService';
import { todayLocal } from '../../shared/utils/dates';
import {
  buildSystemAlerts,
  computeDashboardSnapshot,
  useAlertsStore,
  type DashboardSnapshot,
  type SystemAlertItem,
} from './dashboardEngine';

export function useLiveDashboardData(): {
  snapshot: DashboardSnapshot;
  alerts: SystemAlertItem[];
  unreadAlerts: SystemAlertItem[];
} {
  const rentals = useRentalsStore((s) => s.rentals);
  const quotes = useQuotesStore((s) => s.quotes);
  const sales = usePdvStore((s) => s.sales);
  const customers = useCustomersStore((s) => s.customers);
  const products = useCatalogStore((s) => s.items);
  const kits = useKitsGalleryStore((s) => s.kits);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const allocations = useStockStore((s) => s.allocations);
  const optionHolds = useAdvancedRentalsStore((s) => s.optionHolds);
  const waitlist = useAdvancedRentalsStore((s) => s.waitlist);
  const waQueue = useWhatsAppStore((s) => s.queue);
  const dailySteps = useOperationStore((s) => s.dailySteps);
  const cardsByRentalId = useOperationStore((s) => s.cardsByRentalId);
  const customAgendaEntries = useAgendaStore((s) => s.customEntries);
  const errors = useErrorStore((s) => s.errors);
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const alertLeadHours = useAccessStore((s) => s.alertLeadHours);

  const readAlertIds = useAlertsStore((s) => s.readAlertIds);
  const enabledCategories = useAlertsStore((s) => s.enabledCategories);
  const lastBackupIso = useAlertsStore((s) => s.lastBackupIso);
  const installedVersion = useBackupStore((s) => s.installedVersion);
  const checkState = useBackupStore((s) => s.checkState);
  const availableRelease = useBackupStore((s) => s.availableRelease);

  const todayIso = todayLocal();
  const nowHHMM = useMemo(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  const snapshot = useMemo(
    () =>
      computeDashboardSnapshot({
        rentals,
        quotes,
        sales,
        customers,
        products,
        kits,
        maintenanceOrders,
        allocations,
        optionHolds,
        waitlist,
        waQueue,
        dailySteps,
        cardsByRentalId,
        customAgendaEntries,
        errors,
        rentalRules,
        lastBackupIso,
        todayIso,
        nowHHMM,
      }),
    [
      rentals,
      quotes,
      sales,
      customers,
      products,
      kits,
      maintenanceOrders,
      allocations,
      optionHolds,
      waitlist,
      waQueue,
      dailySteps,
      cardsByRentalId,
      customAgendaEntries,
      errors,
      rentalRules,
      lastBackupIso,
      todayIso,
      nowHHMM,
    ]
  );

  const alerts = useMemo<SystemAlertItem[]>(() => {
    const base = buildSystemAlerts({
      rentals,
      quotes,
      sales,
      customers,
      products,
      kits,
      maintenanceOrders,
      allocations,
      optionHolds,
      waitlist,
      waQueue,
      dailySteps,
      cardsByRentalId,
      customAgendaEntries,
      errors,
      rentalRules,
      lastBackupIso,
      todayIso,
      nowHHMM,
      enabledCategories,
      leadHours: alertLeadHours,
    });
    const hasValidUpdate = Boolean(
      availableRelease &&
        (availableRelease.isSimulatedTest ||
          (checkState === 'update_available' &&
            isRemoteVersionNewer(availableRelease.version, installedVersion)))
    );
    if (hasValidUpdate && availableRelease && enabledCategories.includes('nova_versao')) {
      const updateAlert: SystemAlertItem = {
        id: `nova-versao-${availableRelease.version}`,
        category: 'nova_versao',
        severity: 'blue',
        title: `Nova versão ${availableRelease.tagName} disponível!`,
        description: availableRelease.isSimulatedTest
          ? 'Simulação ativa no Modo de Teste · clique para abrir o assistente.'
          : 'Backup automático + atualização assistida em 1 clique.',
        route: 'administracao',
        actionLabel: 'Atualizar',
      };
      return [updateAlert, ...base];
    }
    return base;
  }, [
    rentals,
    quotes,
    sales,
    customers,
    products,
    kits,
    maintenanceOrders,
    allocations,
    optionHolds,
    waitlist,
    waQueue,
    dailySteps,
    cardsByRentalId,
    customAgendaEntries,
    errors,
    rentalRules,
    lastBackupIso,
    todayIso,
    nowHHMM,
    enabledCategories,
    alertLeadHours,
    availableRelease,
    checkState,
    installedVersion,
  ]);

  const unreadAlerts = useMemo(() => {
    const readSet = new Set(readAlertIds);
    return alerts.filter((a) => !readSet.has(a.id));
  }, [alerts, readAlertIds]);

  return { snapshot, alerts, unreadAlerts };
}
