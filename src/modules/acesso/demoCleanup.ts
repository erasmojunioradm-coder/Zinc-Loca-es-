/**
 * Rotina Segura de Limpeza de Dados de Demonstração (Começar do Zero)
 * Remove SOMENTE registros comprovadamente de demonstração (marcados com demonstracao: true
 * ou com os IDs exatos dos dados de exemplo de fábrica). Na dúvida, preserva o registro.
 *
 * Sempre gera um backup completo antes de apagar qualquer registro; se o backup falhar
 * ou não puder ser gravado, a limpeza é cancelada sem alterar nenhum dado.
 *
 * Preserva integralmente:
 * - orçamentos, vendas/caixa do PDV, financeiro, compras, logística, checklists,
 *   fechamentos contábeis, fidelização, logs de cobrança e histórico de WhatsApp reais;
 * - modelos de contrato, dados da empresa, regras da locação e usuário administrador atual.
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
import { useOperationStore } from '../operacao/operationStore';
import { useStockStore } from '../estoque/stockStore';
import { useWhatsAppStore } from '../whatsapp/whatsappStore';
import { useAgendaStore } from '../agenda/agendaStore';
import { useChecklistsStore, CHECKLISTS_STORAGE_KEY } from '../checklists/checklistStore';
import { SALON_STORAGE_KEY, useSalonStore } from '../salao2d/salonStore';
import { useBackupStore } from '../backup/backupStore';
import { useAccessStore } from './accessStore';
import { useErrorStore } from '../erros/errorStore';
import { getRepository } from '../../data/repository';
import {
  canUseAnyPersistentStorage,
  flushDatabaseWrites,
  safeReadTextOrNull,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';

// IDs exatos dos registros de exemplo de fábrica em módulos sem campo `demonstracao`
const DEMO_ADDENDUM_IDS = new Set(['adt-1']);
const DEMO_OPTION_HOLD_IDS = new Set(['opt-1']);
const DEMO_WAITLIST_IDS = new Set(['wl-1']);
const DEMO_QUOTE_IDS = new Set(['orc-1', 'orc-2']);
const DEMO_MANUAL_RECEIVABLE_IDS = new Set(['rec-man-001']);
const DEMO_DEPOSIT_IDS = new Set(['cau-001']);
const DEMO_PAYABLE_IDS = new Set([
  'pag-001',
  'pag-002',
  'pag-003',
  'pag-004',
  'pag-005',
  'pag-006',
]);
const DEMO_STOCK_ALLOCATION_IDS = new Set(['al-1', 'al-2', 'al-3', 'al-4', 'al-5', 'al-6']);
const DEMO_ON_STREET_IDS = new Set(['rua-1', 'rua-2', 'rua-3']);
const DEMO_STOCK_MOVEMENT_IDS = new Set(['smv-1', 'smv-2', 'smv-3', 'smv-4']);
const DEMO_MAINTENANCE_ORDER_IDS = new Set(['os-1', 'os-2']);
const DEMO_CYCLIC_SCHEDULE_IDS = new Set(['cyc-1', 'cyc-2']);
const DEMO_LOST_DEMAND_IDS = new Set(['ld-1']);
const DEMO_REPLENISHMENT_IDS = new Set(['rep-1', 'rep-2']);
const DEMO_THIRD_PARTY_IDS = new Set(['tp-1']);
const DEMO_WA_QUEUE_IDS = new Set(['wa-q1', 'wa-q2', 'wa-q3', 'wa-q4']);
const DEMO_WA_FUNNEL_IDS = new Set(['fn-1', 'fn-2', 'fn-3', 'fn-4']);
const DEMO_WA_NOTE_IDS = new Set(['nt-1']);
const DEMO_AGENDA_CUSTOM_IDS = new Set(['ag-c1']);
const DEMO_TRASH_IDS = new Set(['tr-1']);

export interface DemoCleanupPreviewItem {
  label: string;
  count: number;
}

export interface DemoCleanupPreview {
  clientes: number;
  produtos: number;
  categorias: number;
  locacoes: number;
  locacaoAvancada: number;
  kits: number;
  albuns: number;
  contratos: number;
  orcamentos: number;
  financeiro: number;
  estoque: number;
  operacao: number;
  whatsapp: number;
  agenda: number;
  checklists: number;
  salao2d: number;
  usuarios: number;
  lixeira: number;
  total: number;
  items: DemoCleanupPreviewItem[];
}

export interface PurgeResult {
  clientesRemovidos: number;
  produtosRemovidos: number;
  locacoesRemovidas: number;
  kitsRemovidos: number;
  contratosRemovidos: number;
  bancoRegistrosRemovidos: number;
  orcamentosRemovidos: number;
  financeiroRemovidos: number;
  estoqueRemovidos: number;
  whatsappRemovidos: number;
  agendaRemovidos: number;
  locacaoAvancadaRemovidos: number;
  backupId?: string;
}

function isDemoByIdOrFlag(
  record: { id: string; demonstracao?: boolean },
  demoIds: ReadonlySet<string>
): boolean {
  return record.demonstracao === true || demoIds.has(record.id);
}

function writeStorageJson(key: string, value: unknown): void {
  safeWriteJson(key, value);
}

function computeDemoPartitions() {
  const customers = useCustomersStore.getState().customers;
  const realCustomers = customers.filter((c) => c.demonstracao !== true);

  const catalogStore = useCatalogStore.getState();
  const realItems = catalogStore.items.filter((i) => i.demonstracao !== true);
  const realCategories = catalogStore.categories.filter((cat) => cat.demonstracao !== true);

  const rentals = useRentalsStore.getState().rentals;
  const realRentals = rentals.filter((r) => r.demonstracao !== true);
  const removedDemoRentalIds = new Set(
    rentals.filter((r) => r.demonstracao === true).map((r) => r.id)
  );

  const advStore = useAdvancedRentalsStore.getState();
  const realAddendums = advStore.addendums.filter((a) => !isDemoByIdOrFlag(a, DEMO_ADDENDUM_IDS));
  const realOptionHolds = advStore.optionHolds.filter(
    (o) => !isDemoByIdOrFlag(o, DEMO_OPTION_HOLD_IDS)
  );
  const realWaitlist = advStore.waitlist.filter((w) => !isDemoByIdOrFlag(w, DEMO_WAITLIST_IDS));

  const kitsStore = useKitsGalleryStore.getState();
  const realKits = kitsStore.kits.filter((k) => k.demonstracao !== true);
  const realAlbums = kitsStore.albums.filter((a) => a.demonstracao !== true);
  const removedDemoAlbumIds = new Set(
    kitsStore.albums.filter((a) => a.demonstracao === true).map((a) => a.id)
  );
  const realPhotos = kitsStore.photos.filter((p) => !removedDemoAlbumIds.has(p.albumId));

  const contractsStore = useContractsStore.getState();
  const realContracts = contractsStore.contracts.filter((c) => c.demonstracao !== true);

  const quotes = useQuotesStore.getState().quotes;
  const realQuotes = quotes.filter((q) => !isDemoByIdOrFlag(q, DEMO_QUOTE_IDS));

  const finStore = useFinanceStore.getState();
  const realManualReceivables = finStore.manualReceivables.filter(
    (r) => !isDemoByIdOrFlag(r, DEMO_MANUAL_RECEIVABLE_IDS)
  );
  const realDeposits = finStore.deposits.filter((d) => !isDemoByIdOrFlag(d, DEMO_DEPOSIT_IDS));
  const realPayables = finStore.payables.filter((p) => !isDemoByIdOrFlag(p, DEMO_PAYABLE_IDS));

  const stockStore = useStockStore.getState();
  const realAllocations = stockStore.allocations.filter(
    (a) => !isDemoByIdOrFlag(a, DEMO_STOCK_ALLOCATION_IDS)
  );
  const realOnStreet = stockStore.onStreet.filter((o) => !isDemoByIdOrFlag(o, DEMO_ON_STREET_IDS));
  const realMovements = stockStore.movements.filter(
    (m) => !isDemoByIdOrFlag(m, DEMO_STOCK_MOVEMENT_IDS)
  );
  const realMaintenanceOrders = stockStore.maintenanceOrders.filter(
    (m) => !isDemoByIdOrFlag(m, DEMO_MAINTENANCE_ORDER_IDS)
  );
  const realCyclicSchedules = stockStore.cyclicSchedules.filter(
    (c) => !isDemoByIdOrFlag(c, DEMO_CYCLIC_SCHEDULE_IDS)
  );
  const realLostDemands = stockStore.lostDemands.filter(
    (l) => !isDemoByIdOrFlag(l, DEMO_LOST_DEMAND_IDS)
  );
  const realReplenishments = stockStore.replenishments.filter(
    (r) => !isDemoByIdOrFlag(r, DEMO_REPLENISHMENT_IDS)
  );
  const realThirdPartyItems = stockStore.thirdPartyItems.filter(
    (t) => !isDemoByIdOrFlag(t, DEMO_THIRD_PARTY_IDS)
  );

  const opStore = useOperationStore.getState();
  const nextCardsByRentalId: typeof opStore.cardsByRentalId = {};
  let removedOpCards = 0;
  for (const [rentalId, card] of Object.entries(opStore.cardsByRentalId)) {
    if (removedDemoRentalIds.has(rentalId)) {
      removedOpCards += 1;
    } else {
      nextCardsByRentalId[rentalId] = card;
    }
  }

  const waStore = useWhatsAppStore.getState();
  const realWaQueue = waStore.queue.filter((q) => !isDemoByIdOrFlag(q, DEMO_WA_QUEUE_IDS));
  const realWaFunnel = waStore.funnel.filter((f) => !isDemoByIdOrFlag(f, DEMO_WA_FUNNEL_IDS));
  const realWaNotes = waStore.notes.filter((n) => !isDemoByIdOrFlag(n, DEMO_WA_NOTE_IDS));

  const agendaStore = useAgendaStore.getState();
  const realCustomEntries = agendaStore.customEntries.filter(
    (e) => !isDemoByIdOrFlag(e, DEMO_AGENDA_CUSTOM_IDS)
  );

  const checklistStore = useChecklistsStore.getState();
  const nextProgressByRentalId: typeof checklistStore.progressByRentalId = {};
  let removedChecklists = 0;
  for (const [rentalId, progress] of Object.entries(checklistStore.progressByRentalId)) {
    if (removedDemoRentalIds.has(rentalId)) {
      removedChecklists += 1;
    } else {
      nextProgressByRentalId[rentalId] = progress;
    }
  }

  const salonStore = useSalonStore.getState();
  const realSalons = salonStore.layouts.filter((l) => l.demonstracao !== true);

  const accessStore = useAccessStore.getState();
  const activeUser =
    accessStore.users.find((u) => u.id === accessStore.currentUserId) ?? accessStore.users[0];
  const removableUsersCount = accessStore.users.filter(
    (u) => u.demonstracao === true && u.id !== activeUser?.id
  ).length;
  const realUsers = accessStore.users.filter(
    (u) => u.demonstracao !== true && u.id !== activeUser?.id
  );
  const realTrash = accessStore.trashItems.filter((t) => !DEMO_TRASH_IDS.has(t.id));

  return {
    customers,
    realCustomers,
    catalogStore,
    realItems,
    realCategories,
    rentals,
    realRentals,
    removedDemoRentalIds,
    advStore,
    realAddendums,
    realOptionHolds,
    realWaitlist,
    kitsStore,
    realKits,
    realAlbums,
    realPhotos,
    contractsStore,
    realContracts,
    quotes,
    realQuotes,
    finStore,
    realManualReceivables,
    realDeposits,
    realPayables,
    stockStore,
    realAllocations,
    realOnStreet,
    realMovements,
    realMaintenanceOrders,
    realCyclicSchedules,
    realLostDemands,
    realReplenishments,
    realThirdPartyItems,
    opStore,
    nextCardsByRentalId,
    removedOpCards,
    waStore,
    realWaQueue,
    realWaFunnel,
    realWaNotes,
    agendaStore,
    realCustomEntries,
    checklistStore,
    nextProgressByRentalId,
    removedChecklists,
    salonStore,
    realSalons,
    accessStore,
    activeUser,
    removableUsersCount,
    realUsers,
    realTrash,
  };
}

/**
 * Calcula quantos registros de cada tipo serão removidos pela limpeza de demonstração.
 */
export function previewDemoCleanup(): DemoCleanupPreview {
  const p = computeDemoPartitions();

  const clientes = p.customers.length - p.realCustomers.length;
  const produtos = p.catalogStore.items.length - p.realItems.length;
  const categorias = p.catalogStore.categories.length - p.realCategories.length;
  const locacoes = p.rentals.length - p.realRentals.length;
  const locacaoAvancada =
    p.advStore.addendums.length -
    p.realAddendums.length +
    (p.advStore.optionHolds.length - p.realOptionHolds.length) +
    (p.advStore.waitlist.length - p.realWaitlist.length);
  const kits = p.kitsStore.kits.length - p.realKits.length;
  const albuns = p.kitsStore.albums.length - p.realAlbums.length;
  const contratos = p.contractsStore.contracts.length - p.realContracts.length;
  const orcamentos = p.quotes.length - p.realQuotes.length;
  const financeiro =
    p.finStore.manualReceivables.length -
    p.realManualReceivables.length +
    (p.finStore.deposits.length - p.realDeposits.length) +
    (p.finStore.payables.length - p.realPayables.length);
  const estoque =
    p.stockStore.allocations.length -
    p.realAllocations.length +
    (p.stockStore.onStreet.length - p.realOnStreet.length) +
    (p.stockStore.movements.length - p.realMovements.length) +
    (p.stockStore.maintenanceOrders.length - p.realMaintenanceOrders.length) +
    (p.stockStore.cyclicSchedules.length - p.realCyclicSchedules.length) +
    (p.stockStore.lostDemands.length - p.realLostDemands.length) +
    (p.stockStore.replenishments.length - p.realReplenishments.length) +
    (p.stockStore.thirdPartyItems.length - p.realThirdPartyItems.length);
  const operacao = p.removedOpCards;
  const whatsapp =
    p.waStore.queue.length -
    p.realWaQueue.length +
    (p.waStore.funnel.length - p.realWaFunnel.length) +
    (p.waStore.notes.length - p.realWaNotes.length);
  const agenda = p.agendaStore.customEntries.length - p.realCustomEntries.length;
  const checklists = p.removedChecklists;
  const salao2d = p.salonStore.layouts.length - p.realSalons.length;
  const usuarios = p.removableUsersCount;
  const lixeira = p.accessStore.trashItems.length - p.realTrash.length;

  const rawItems: DemoCleanupPreviewItem[] = [
    { label: 'Clientes de exemplo', count: clientes },
    { label: 'Produtos de exemplo', count: produtos },
    { label: 'Categorias de exemplo', count: categorias },
    { label: 'Locações de exemplo', count: locacoes },
    { label: 'Aditivos / reservas / espera de exemplo', count: locacaoAvancada },
    { label: 'Kits de exemplo', count: kits },
    { label: 'Álbuns de exemplo', count: albuns },
    { label: 'Contratos de exemplo', count: contratos },
    { label: 'Orçamentos de exemplo', count: orcamentos },
    { label: 'Lançamentos financeiros de exemplo', count: financeiro },
    { label: 'Registros de estoque de exemplo', count: estoque },
    { label: 'Cartões de operação de locações demo', count: operacao },
    { label: 'Itens de fila / funil / notas WhatsApp de exemplo', count: whatsapp },
    { label: 'Compromissos de agenda de exemplo', count: agenda },
    { label: 'Checklists de locações demo', count: checklists },
    { label: 'Plantas de salão 2D de exemplo', count: salao2d },
    { label: 'Usuários de exemplo', count: usuarios },
    { label: 'Itens de exemplo na lixeira', count: lixeira },
  ];

  const items = rawItems.filter((item) => item.count > 0);
  const total = rawItems.reduce((sum, item) => sum + item.count, 0);

  return {
    clientes,
    produtos,
    categorias,
    locacoes,
    locacaoAvancada,
    kits,
    albuns,
    contratos,
    orcamentos,
    financeiro,
    estoque,
    operacao,
    whatsapp,
    agenda,
    checklists,
    salao2d,
    usuarios,
    lixeira,
    total,
    items,
  };
}

/**
 * Verifica se ainda existem dados de demonstração no sistema.
 */
export function hasDemoData(): boolean {
  return previewDemoCleanup().total > 0;
}

/**
 * Remove SOMENTE registros comprovadamente de demonstração, após gerar um backup completo.
 * Se o backup falhar, lança erro e nenhum registro é alterado.
 */
export async function purgeAllDemoData(): Promise<PurgeResult> {
  const actorName =
    useAccessStore.getState().users.find((u) => u.id === useAccessStore.getState().currentUserId)
      ?.nome ?? 'Administrador';

  // 0. Backup obrigatório antes de apagar qualquer registro
  const backupRes = await useBackupStore.getState().createFullBackup({
    reason: 'pre_limpeza',
    actorName,
  });
  if (!backupRes.ok || !backupRes.record) {
    throw new Error(
      backupRes.error ||
        'Não foi possível gerar o backup de segurança antes da limpeza. Nenhum dado foi apagado.'
    );
  }

  // Confirma que o backup foi realmente gravado no armazenamento ativo (SQLite/Dexie ou localStorage)
  if (canUseAnyPersistentStorage()) {
    const rawBackup = safeReadTextOrNull('zinc_backup_v1');
    if (!rawBackup || !rawBackup.includes(backupRes.record.id)) {
      throw new Error(
        'O backup de segurança não pôde ser salvo no armazenamento local (espaço insuficiente?). Nenhum dado foi apagado.'
      );
    }
  }

  const p = computeDemoPartitions();
  const preview = previewDemoCleanup();

  const result: PurgeResult = {
    clientesRemovidos: preview.clientes,
    produtosRemovidos: preview.produtos,
    locacoesRemovidas: preview.locacoes,
    kitsRemovidos: preview.kits,
    contratosRemovidos: preview.contratos,
    orcamentosRemovidos: preview.orcamentos,
    financeiroRemovidos: preview.financeiro,
    estoqueRemovidos: preview.estoque,
    whatsappRemovidos: preview.whatsapp,
    agendaRemovidos: preview.agenda,
    locacaoAvancadaRemovidos: preview.locacaoAvancada,
    bancoRegistrosRemovidos: 0,
    backupId: backupRes.record.id,
  };

  // 1. Clientes (chave: zinc_clientes_v1)
  useCustomersStore.setState({ customers: p.realCustomers });
  writeStorageJson('zinc_clientes_v1', p.realCustomers);

  // 2. Catálogo e Categorias (chave: zinc_catalogo_v1)
  const defaultCategory: CatalogCategory = {
    id: 'cat-geral',
    nome: 'Geral',
    paiId: null,
    icone: 'sparkles',
    cor: '#163BB8',
    folgaHigienizacaoHoras: 0,
    toleranciaQuebraPercent: 0,
    demonstracao: false,
  };
  const finalCategories = p.realCategories.length > 0 ? p.realCategories : [defaultCategory];
  useCatalogStore.setState({
    items: p.realItems,
    categories: finalCategories,
  });
  writeStorageJson('zinc_catalogo_v1', {
    categories: finalCategories,
    items: p.realItems,
    unitSeq: p.catalogStore.unitSeq,
  });

  // 3. Locações (chave: zinc_locacoes_v1)
  useRentalsStore.setState({ rentals: p.realRentals });
  writeStorageJson('zinc_locacoes_v1', p.realRentals);

  // 4. Locação Avançada (chave: zinc_locacao_avancada_v1) — remove apenas IDs de exemplo / flag demonstracao
  const nextAdv = {
    addendums: p.realAddendums,
    optionHolds: p.realOptionHolds,
    waitlist: p.realWaitlist,
    venues: p.advStore.venues,
    damageRules: p.advStore.damageRules,
  };
  useAdvancedRentalsStore.setState(nextAdv);
  writeStorageJson('zinc_locacao_avancada_v1', nextAdv);

  // 5. Kits e Galeria (chave: zinc_kits_galeria_v1)
  useKitsGalleryStore.setState({
    kits: p.realKits,
    albums: p.realAlbums,
    photos: p.realPhotos,
  });
  writeStorageJson('zinc_kits_galeria_v1', {
    kits: p.realKits,
    albums: p.realAlbums,
    photos: p.realPhotos,
  });

  // 6. Contratos (chave: zinc_contratos_v1) — preserva templates e contratos reais
  useContractsStore.setState({ contracts: p.realContracts });
  writeStorageJson('zinc_contratos_v1', {
    templates: p.contractsStore.templates,
    contracts: p.realContracts,
  });

  // 7. Orçamentos (chave: zinc_orcamentos_v1) — remove apenas IDs de exemplo / flag demonstracao
  useQuotesStore.setState({ quotes: p.realQuotes });
  writeStorageJson('zinc_orcamentos_v1', p.realQuotes);

  // 8. Financeiro (chave: zinc_financeiro_v1) — preserva contas, fornecedores, overrides, comissões, extratos e lançamentos reais
  const nextFin = {
    accounts: p.finStore.accounts,
    suppliers: p.finStore.suppliers,
    manualReceivables: p.realManualReceivables,
    linkedOverrides: p.finStore.linkedOverrides,
    deposits: p.realDeposits,
    payables: p.realPayables,
    paidCommissions: p.finStore.paidCommissions,
    statementLines: p.finStore.statementLines,
  };
  useFinanceStore.setState(nextFin);
  writeStorageJson('zinc_financeiro_v1', nextFin);

  // 8b. Metas & Cobrança (zinc_financeiro_metas_v1): não possui registros de exemplo -> preservado integralmente
  // 8c. Pacote do Contador (zinc_contador_v1): fechamentos/reaberturas/pacotes são reais -> preservados integralmente

  // 9. Estoque (chave: zinc_estoque_v1) — remove apenas IDs de exemplo / flag demonstracao; preserva inventários e locais
  const nextStock = {
    allocations: p.realAllocations,
    onStreet: p.realOnStreet,
    movements: p.realMovements,
    maintenanceOrders: p.realMaintenanceOrders,
    inventorySessions: p.stockStore.inventorySessions,
    cyclicSchedules: p.realCyclicSchedules,
    lostDemands: p.realLostDemands,
    replenishments: p.realReplenishments,
    locations: p.stockStore.locations,
    thirdPartyItems: p.realThirdPartyItems,
  };
  useStockStore.setState(nextStock);
  writeStorageJson('zinc_estoque_v1', nextStock);

  // 10. Operação (chave: zinc_operacao_v1) — preserva dailySteps e cartões de locações reais
  const nextOp = {
    dailySteps: p.opStore.dailySteps,
    cardsByRentalId: p.nextCardsByRentalId,
  };
  useOperationStore.setState(nextOp);
  writeStorageJson('zinc_operacao_v1', nextOp);

  // 11. PDV (zinc_pdv_v1): não possui dados demo de fábrica -> caixa aberto, vendas, suspensas e histórico preservados integralmente

  // 12. WhatsApp (chave: zinc_whatsapp_v1) — remove apenas IDs de exemplo; preserva dispatchLogs, templates e automações
  const nextWa = {
    providerMode: p.waStore.providerMode,
    queue: p.realWaQueue,
    funnel: p.realWaFunnel,
    templates: p.waStore.templates,
    automations: p.waStore.automations,
    notes: p.realWaNotes,
    dispatchLogs: p.waStore.dispatchLogs,
    quietHoursStart: p.waStore.quietHoursStart,
    quietHoursEnd: p.waStore.quietHoursEnd,
    dailyLimit: p.waStore.dailyLimit,
    businessPhone: p.waStore.businessPhone,
  };
  useWhatsAppStore.setState(nextWa);
  writeStorageJson('zinc_whatsapp_v1', nextWa);

  // 13. Agenda (chave: zinc_agenda_v1) — remove apenas compromisso de exemplo
  const nextAgenda = {
    customEntries: p.realCustomEntries,
    dailyCapacityLimit: p.agendaStore.dailyCapacityLimit,
  };
  useAgendaStore.setState(nextAgenda);
  writeStorageJson('zinc_agenda_v1', nextAgenda);

  // 13b. Checklists (chave: zinc_checklists_v1) — remove apenas progresso de locações demo removidas
  const nextChecklists = {
    templates: p.checklistStore.templates,
    progressByRentalId: p.nextProgressByRentalId,
  };
  useChecklistsStore.setState(nextChecklists);
  writeStorageJson(CHECKLISTS_STORAGE_KEY, nextChecklists);

  // 13c. Logística / Rotas (zinc_logistica_v1): não possui rotas de exemplo -> preservada integralmente
  // 13d. Compras & Reposição (zinc_compras_v1): não possui pedidos de exemplo -> preservada integralmente
  // 13e. Pós-Evento, NPS & Fidelização (zinc_fidelizacao_v1): não possui pesquisas/ajustes de exemplo -> preservada integralmente

  // 13f. Layout do Salão 2D (chave: zinc_salao_2d_v1) — remove apenas plantas marcadas como demonstracao
  const nextActiveSalonId =
    p.realSalons.find((l) => l.id === p.salonStore.activeLayoutId)?.id ??
    p.realSalons[0]?.id ??
    '';
  useSalonStore.setState({
    layouts: p.realSalons,
    activeLayoutId: nextActiveSalonId,
  });
  writeStorageJson(SALON_STORAGE_KEY, {
    layouts: p.realSalons,
    activeLayoutId: nextActiveSalonId,
  });

  // 14. Usuários de Acesso e Lixeira (mantém usuários reais + administrador atual como permanente)
  const cleanedUsers = p.activeUser
    ? [{ ...p.activeUser, demonstracao: false }, ...p.realUsers]
    : p.realUsers;
  useAccessStore.setState({
    users: cleanedUsers,
    currentUserId: p.activeUser?.id ?? p.accessStore.currentUserId,
    trashItems: p.realTrash,
  });
  useAccessStore.getState().logAudit(
    'Administração',
    'Limpeza de demonstração',
    `Backup ${backupRes.record.id}. Removidos: ${result.clientesRemovidos} clientes, ${result.produtosRemovidos} produtos, ${result.locacoesRemovidas} locações, ${result.kitsRemovidos} kits, ${result.orcamentosRemovidos} orçamentos e ${result.financeiroRemovidos} lançamentos financeiros de exemplo.`
  );
  useAccessStore.getState().persistNow();

  // 15. Limpar histórico de erros simulados
  useErrorStore.getState().clearSimulatedErrors();

  // 16. Limpar repositório persistente (Dexie e SQLite filtram exclusivamente demonstracao = true/1)
  try {
    await flushDatabaseWrites();
    const repo = getRepository();
    result.bancoRegistrosRemovidos = await repo.clearDemoRecords();
  } catch {
    // Em ambiente headless ou sem IndexedDB, ignora silenciosamente
  }

  return result;
}
