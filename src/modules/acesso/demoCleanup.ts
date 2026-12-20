/**
 * Rotina de Limpeza de Dados de Demonstração (Começar do Zero)
 * Remove todos os registros fictícios de teste em TODOS os módulos e no banco local
 * usando exatamente as mesmas chaves e formatos de persistência de cada store,
 * deixando o sistema limpo mesmo após recarregar a página (F5).
 * Preserva cadastros reais do lojista, modelos de contrato, dados da empresa,
 * regras da locação e o usuário administrador atual.
 */
import { useCustomersStore } from '../clientes/customersStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import type { CatalogCategory } from '../catalogo/types';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useContractsStore } from '../contratos/contractsStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import { useFinanceStore } from '../financeiro/financeStore';
import { usePdvStore } from '../pdv/pdvStore';
import { useOperationStore } from '../operacao/operationStore';
import { useStockStore } from '../estoque/stockStore';
import { useWhatsAppStore } from '../whatsapp/whatsappStore';
import { useAgendaStore } from '../agenda/agendaStore';
import { useChecklistsStore, CHECKLISTS_STORAGE_KEY } from '../checklists/checklistStore';
import { useLogisticsStore, LOGISTICS_STORAGE_KEY } from '../logistica/logisticsStore';
import {
  useFinanceGoalsStore,
  FINANCE_GOALS_STORAGE_KEY,
} from '../financeiro/financeGoalsStore';
import {
  useAccountantStore,
  ACCOUNTANT_STORAGE_KEY,
} from '../financeiro/accountantStore';
import { usePurchaseStore, PURCHASES_STORAGE_KEY } from '../compras/purchaseStore';
import { useLoyaltyStore, LOYALTY_STORAGE_KEY } from '../fidelizacao/loyaltyStore';
import { useAccessStore } from './accessStore';
import { useErrorStore } from '../erros/errorStore';
import { getRepository } from '../../data/repository';

export interface PurgeResult {
  clientesRemovidos: number;
  produtosRemovidos: number;
  locacoesRemovidas: number;
  kitsRemovidos: number;
  contratosRemovidos: number;
  bancoRegistrosRemovidos: number;
}

function writeStorageJson(key: string, value: unknown): void {
  if (typeof globalThis === 'undefined' || typeof globalThis.localStorage === 'undefined') return;
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora cota cheia ou ambiente sem storage
  }
}

/**
 * Verifica se ainda existem dados de demonstração no sistema.
 */
export function hasDemoData(): boolean {
  const customers = useCustomersStore.getState().customers;
  const items = useCatalogStore.getState().items;
  const rentals = useRentalsStore.getState().rentals;
  const kits = useKitsGalleryStore.getState().kits;
  const albums = useKitsGalleryStore.getState().albums;
  const contracts = useContractsStore.getState().contracts;
  const users = useAccessStore.getState().users;

  return (
    customers.some((c) => c.demonstracao) ||
    items.some((i) => i.demonstracao) ||
    rentals.some((r) => r.demonstracao) ||
    kits.some((k) => k.demonstracao) ||
    albums.some((a) => a.demonstracao) ||
    contracts.some((c) => c.demonstracao) ||
    users.some((u) => u.demonstracao)
  );
}

/**
 * Remove todos os registros marcados como demonstração em todos os módulos,
 * persiste nas chaves oficiais do localStorage e limpa o repositório SQLite/Dexie.
 */
export async function purgeAllDemoData(): Promise<PurgeResult> {
  const result: PurgeResult = {
    clientesRemovidos: 0,
    produtosRemovidos: 0,
    locacoesRemovidas: 0,
    kitsRemovidos: 0,
    contratosRemovidos: 0,
    bancoRegistrosRemovidos: 0,
  };

  // 1. Clientes (chave: zinc_clientes_v1 -> Customer[])
  const customersStore = useCustomersStore.getState();
  const realCustomers = customersStore.customers.filter((c) => !c.demonstracao);
  result.clientesRemovidos = customersStore.customers.length - realCustomers.length;
  useCustomersStore.setState({ customers: realCustomers });
  writeStorageJson('zinc_clientes_v1', realCustomers);

  // 2. Catálogo e Categorias (chave: zinc_catalogo_v1 -> { categories, items, unitSeq })
  const catalogStore = useCatalogStore.getState();
  const realItems = catalogStore.items.filter((i) => !i.demonstracao);
  result.produtosRemovidos = catalogStore.items.length - realItems.length;
  const realCategories = catalogStore.categories.filter((cat) => !cat.demonstracao);
  const defaultCategory: CatalogCategory = {
    id: 'cat-geral',
    nome: 'Geral',
    paiId: null,
    icone: 'sparkles',
    cor: '#5B2FD8',
    folgaHigienizacaoHoras: 0,
    toleranciaQuebraPercent: 0,
    demonstracao: false,
  };
  const finalCategories = realCategories.length > 0 ? realCategories : [defaultCategory];
  useCatalogStore.setState({
    items: realItems,
    categories: finalCategories,
  });
  writeStorageJson('zinc_catalogo_v1', {
    categories: finalCategories,
    items: realItems,
    unitSeq: catalogStore.unitSeq,
  });

  // 3. Locações (chave: zinc_locacoes_v1 -> RentalContract[])
  const rentalsStore = useRentalsStore.getState();
  const realRentals = rentalsStore.rentals.filter((r) => !r.demonstracao);
  result.locacoesRemovidas = rentalsStore.rentals.length - realRentals.length;
  useRentalsStore.setState({ rentals: realRentals });
  writeStorageJson('zinc_locacoes_v1', realRentals);

  // 4. Locação Avançada (chave: zinc_locacao_avancada_v1 -> objeto)
  const advStore = useAdvancedRentalsStore.getState();
  const nextAdv = {
    addendums: [],
    optionHolds: [],
    waitlist: [],
    venues: advStore.venues,
    damageRules: advStore.damageRules,
  };
  useAdvancedRentalsStore.setState(nextAdv);
  writeStorageJson('zinc_locacao_avancada_v1', nextAdv);

  // 5. Kits e Galeria (chave: zinc_kits_galeria_v1 -> { kits, albums, photos })
  const kitsStore = useKitsGalleryStore.getState();
  const realKits = kitsStore.kits.filter((k) => !k.demonstracao);
  const realAlbums = kitsStore.albums.filter((a) => !a.demonstracao);
  const realAlbumIds = new Set(realAlbums.map((a) => a.id));
  const realPhotos = kitsStore.photos.filter((p) => realAlbumIds.has(p.albumId));
  result.kitsRemovidos = kitsStore.kits.length - realKits.length;
  useKitsGalleryStore.setState({ kits: realKits, albums: realAlbums, photos: realPhotos });
  writeStorageJson('zinc_kits_galeria_v1', {
    kits: realKits,
    albums: realAlbums,
    photos: realPhotos,
  });

  // 6. Contratos (chave: zinc_contratos_v1 -> { templates, contracts }) — preserva templates!
  const contractsStore = useContractsStore.getState();
  const realContracts = contractsStore.contracts.filter((c) => !c.demonstracao);
  result.contratosRemovidos = contractsStore.contracts.length - realContracts.length;
  useContractsStore.setState({ contracts: realContracts });
  writeStorageJson('zinc_contratos_v1', {
    templates: contractsStore.templates,
    contracts: realContracts,
  });

  // 7. Orçamentos (chave: zinc_orcamentos_v1 -> QuoteRecord[])
  useQuotesStore.setState({ quotes: [] });
  writeStorageJson('zinc_orcamentos_v1', []);

  // 8. Financeiro (chave: zinc_financeiro_v1 -> objeto, preserva contas/fornecedores reais)
  const finStore = useFinanceStore.getState();
  const nextFin = {
    accounts: finStore.accounts,
    suppliers: finStore.suppliers,
    manualReceivables: [],
    linkedOverrides: {},
    deposits: [],
    payables: [],
    paidCommissions: [],
    statementLines: [],
  };
  useFinanceStore.setState(nextFin);
  writeStorageJson('zinc_financeiro_v1', nextFin);

  // 8b. Metas & Cobrança (chave: zinc_financeiro_metas_v1 -> preserva metas definidas, limpa logs de cobrança)
  const finGoalsStore = useFinanceGoalsStore.getState();
  const nextFinGoals = {
    monthlyGoalCentsByMonth: finGoalsStore.monthlyGoalCentsByMonth,
    defaultMonthlyGoalCents: finGoalsStore.defaultMonthlyGoalCents,
    collectionLogs: {},
  };
  useFinanceGoalsStore.setState(nextFinGoals);
  writeStorageJson(FINANCE_GOALS_STORAGE_KEY, nextFinGoals);

  // 8c. Pacote do Contador (chave: zinc_contador_v1 -> preserva plano de contas, limpa fechamentos e pacotes demo)
  const accStore = useAccountantStore.getState();
  const nextAcc = {
    chartOfAccounts: accStore.chartOfAccounts,
    closedMonths: {},
    reopenHistory: [],
    packageHistory: [],
  };
  useAccountantStore.setState(nextAcc);
  writeStorageJson(ACCOUNTANT_STORAGE_KEY, nextAcc);

  // 9. Estoque (chave: zinc_estoque_v1 -> objeto, preserva locais de depósito)
  const stockStore = useStockStore.getState();
  const nextStock = {
    allocations: [],
    onStreet: [],
    movements: [],
    maintenanceOrders: [],
    inventorySessions: [],
    cyclicSchedules: [],
    lostDemands: [],
    replenishments: [],
    locations: stockStore.locations,
    thirdPartyItems: [],
  };
  useStockStore.setState(nextStock);
  writeStorageJson('zinc_estoque_v1', nextStock);

  // 10. Operação / Etapas do dia (chave: zinc_operacao_v1 -> objeto)
  const nextOp = { dailySteps: [], cardsByRentalId: {} };
  useOperationStore.setState(nextOp);
  writeStorageJson('zinc_operacao_v1', nextOp);

  // 11. PDV (chave: zinc_pdv_v1 -> objeto)
  const nextPdv = { register: null, sales: [], suspended: [], pastRegisters: [] };
  usePdvStore.setState(nextPdv);
  writeStorageJson('zinc_pdv_v1', nextPdv);

  // 12. WhatsApp (chave: zinc_whatsapp_v1 -> objeto, preserva templates/regras/horários/provedor)
  const waStore = useWhatsAppStore.getState();
  const nextWa = {
    providerMode: waStore.providerMode,
    queue: [],
    funnel: [],
    templates: waStore.templates,
    automations: waStore.automations,
    notes: [],
    dispatchLogs: [],
    quietHoursStart: waStore.quietHoursStart,
    quietHoursEnd: waStore.quietHoursEnd,
    dailyLimit: waStore.dailyLimit,
    businessPhone: waStore.businessPhone,
  };
  useWhatsAppStore.setState(nextWa);
  writeStorageJson('zinc_whatsapp_v1', nextWa);

  // 13. Agenda (chave: zinc_agenda_v1 -> objeto)
  const agendaStore = useAgendaStore.getState();
  const nextAgenda = {
    customEntries: [],
    dailyCapacityLimit: agendaStore.dailyCapacityLimit,
  };
  useAgendaStore.setState(nextAgenda);
  writeStorageJson('zinc_agenda_v1', nextAgenda);

  // 13b. Checklists & Portal (chave: zinc_checklists_v1 -> preserva modelos padrão)
  const checklistStore = useChecklistsStore.getState();
  const nextChecklists = {
    templates: checklistStore.templates,
    progressByRentalId: {},
  };
  useChecklistsStore.setState(nextChecklists);
  writeStorageJson(CHECKLISTS_STORAGE_KEY, nextChecklists);

  // 13c. Logística / Rotas (chave: zinc_logistica_v1 -> preserva veículos da frota)
  const logStore = useLogisticsStore.getState();
  const nextLog = {
    vehicles: logStore.vehicles,
    routesByDate: {},
  };
  useLogisticsStore.setState(nextLog);
  writeStorageJson(LOGISTICS_STORAGE_KEY, nextLog);

  // 13d. Compras & Reposição (chave: zinc_compras_v1)
  const nextPurchases = { orders: [], nextSeq: 1 };
  usePurchaseStore.setState(nextPurchases);
  writeStorageJson(PURCHASES_STORAGE_KEY, nextPurchases);

  // 13e. Pós-Evento, NPS & Fidelização (chave: zinc_fidelizacao_v1 -> preserva regras e cupons)
  const loyStore = useLoyaltyStore.getState();
  const nextLoyalty = {
    rules: loyStore.rules,
    surveys: [],
    adjustments: [],
    coupons: loyStore.coupons,
  };
  useLoyaltyStore.setState(nextLoyalty);
  writeStorageJson(LOYALTY_STORAGE_KEY, nextLoyalty);

  // 14. Usuários de Acesso (mantém usuários reais + administrador atual como permanente e remove lixeira demo)
  const accessStore = useAccessStore.getState();
  const activeUser =
    accessStore.users.find((u) => u.id === accessStore.currentUserId) ?? accessStore.users[0];
  const realUsers = accessStore.users.filter((u) => !u.demonstracao && u.id !== activeUser.id);
  const cleanedUsers = [
    { ...activeUser, demonstracao: false },
    ...realUsers,
  ];
  useAccessStore.setState({
    users: cleanedUsers,
    currentUserId: activeUser.id,
    trashItems: accessStore.trashItems.filter((t) => !t.nome.includes('(demo)')),
  });
  useAccessStore.getState().logAudit(
    'Administração',
    'Limpeza de demonstração',
    `Removidos: ${result.clientesRemovidos} clientes, ${result.produtosRemovidos} produtos, ${result.locacoesRemovidas} locações e ${result.kitsRemovidos} kits.`
  );
  useAccessStore.getState().persistNow();

  // 15. Limpar histórico de erros simulados
  useErrorStore.getState().clearSimulatedErrors();

  // 16. Limpar repositório persistente (Dexie e SQLite)
  try {
    const repo = getRepository();
    result.bancoRegistrosRemovidos = await repo.clearDemoRecords();
  } catch {
    // Em ambiente headless ou sem IndexedDB, ignora silenciosamente
  }

  return result;
}
