import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAV_ITEMS, type NavRouteId } from '../src/design/tokens';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import type { RoleId, TeamUser } from '../src/modules/acesso/types';
import { useAgendaStore } from '../src/modules/agenda/agendaStore';
import { HELP_ARTICLES, TRAINING_CHECKLIST } from '../src/modules/ajuda/helpArticles';
import {
  enterTrainingMode,
  exitTrainingMode,
  isTrainingModeActive,
  loadTrainingChecklistProgress,
  saveTrainingChecklistProgress,
} from '../src/modules/ajuda/trainingMode';
import { useBackupStore } from '../src/modules/backup/backupStore';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { extractMonthPrefix, useAccountantStore } from '../src/modules/financeiro/accountantStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import { addDaysLocal, todayLocal } from '../src/shared/utils/dates';

function setAdminUser(roleId: RoleId = 'admin') {
  const user: TeamUser = {
    id: `user-${roleId}`,
    nome: 'Admin Upgrade',
    email: `${roleId}@zinc.local`,
    telefone: '(11) 99999-0000',
    cargo: roleId,
    papelId: roleId,
    ativo: true,
    comissaoPercent: 0,
    pinPdv: '1234',
    senhaHash: 'hash-test',
    demonstracao: false,
  };
  useAccessStore.setState({
    roles: DEFAULT_ROLES.map((r) => ({
      ...r,
      modules: { ...r.modules },
      sensitive: { ...r.sensitive },
    })),
    users: [user],
    currentUserId: user.id,
    isAuthenticated: true,
    rentalRules: { ...DEFAULT_RENTAL_RULES },
  });
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

describe('Novas funcionalidades operacionais (Ajuda/Treinamento, Troca PDV, Drag-and-Drop Agenda e Foto de Avaria)', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    useAccountantStore.getState().resetDemoAccountant();
    useCatalogStore.getState().resetDemoCatalog();
    useCustomersStore.getState().resetDemoCustomers();
    useRentalsStore.getState().resetDemoRentals();
    usePdvStore.getState().resetDemoPdv();
    useAgendaStore.getState().resetDemoAgenda();
    setAdminUser('admin');
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalLocalStorage === undefined) {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true,
      });
    }
  });

  it('Central de Ajuda Offline possui 33 artigos completos e rotas válidas de navegação', () => {
    const validRoutes = new Set<NavRouteId>(NAV_ITEMS.map((i) => i.id));
    expect(HELP_ARTICLES).toHaveLength(33);
    const ids = new Set<string>();
    for (const art of HELP_ARTICLES) {
      expect(ids.has(art.id)).toBe(false);
      ids.add(art.id);
      expect(art.title.trim().length).toBeGreaterThan(5);
      expect(art.summary.trim().length).toBeGreaterThan(10);
      expect(art.steps.length).toBeGreaterThanOrEqual(2);
      expect(validRoutes.has(art.route)).toBe(true);
    }
    expect(TRAINING_CHECKLIST.length).toBeGreaterThanOrEqual(6);
    for (const step of TRAINING_CHECKLIST) {
      expect(validRoutes.has(step.route)).toBe(true);
    }
  });

  it('Modo Treinamento isola prática em sandbox e restaura dados reais exatamente ao encerrar', async () => {
    // Cria um cliente real exclusivo antes do treino
    const realCustomer = useCustomersStore
      .getState()
      .quickCreateCustomer('Cliente Real VIP Oficial', '(11) 98888-7777');
    expect(isTrainingModeActive()).toBe(false);

    const preBackup = await useBackupStore.getState().createFullBackup({
      reason: 'pre_treinamento',
      actorName: 'Admin Upgrade',
    });
    expect(preBackup.ok).toBe(true);
    expect(preBackup.record).toBeTruthy();

    const entered = await enterTrainingMode({
      fileBackupVerified: {
        backupId: preBackup.record!.id,
        fileName: preBackup.record!.fileName,
      },
    });
    expect(entered.ok).toBe(true);
    expect(isTrainingModeActive()).toBe(true);

    // Dentro do treino, o cliente VIP oficial NÃO pode ser sujado e modificações ficam isoladas
    useCustomersStore
      .getState()
      .quickCreateCustomer('Cliente Treino Fictício', '(11) 91111-2222');
    expect(
      useCustomersStore.getState().customers.some((c) => c.nome === 'Cliente Treino Fictício')
    ).toBe(true);

    // Progresso do checklist salva e recarrega
    saveTrainingChecklistProgress({ 'step-1': true });
    expect(loadTrainingChecklistProgress()['step-1']).toBe(true);

    // Ao sair do modo treinamento, restaura cliente oficial e apaga dados fictícios
    const exited = await exitTrainingMode();
    expect(exited.ok).toBe(true);
    expect(isTrainingModeActive()).toBe(false);

    const afterCustomers = useCustomersStore.getState().customers;
    expect(afterCustomers.some((c) => c.id === realCustomer.id)).toBe(true);
    expect(afterCustomers.some((c) => c.nome === 'Cliente Treino Fictício')).toBe(false);
  });

  it('PDV: fluxo dedicado de troca ajusta estoque de ambos os produtos, calcula diferença em centavos e bloqueia em mês fechado', () => {
    const items = useCatalogStore.getState().items.filter((i) => !i.excluidoEm && i.tipo !== 'servico');
    const oldItem = items[0];
    const newItem = items[1];
    expect(oldItem).toBeTruthy();
    expect(newItem).toBeTruthy();

    useCatalogStore.getState().adjustStock(oldItem.id, 20, 'Setup teste', 'entrada', 'Teste');
    useCatalogStore.getState().adjustStock(newItem.id, 20, 'Setup teste', 'entrada', 'Teste');

    const oldProdBefore = useCatalogStore.getState().items.find((i) => i.id === oldItem.id)!;
    const newProdBefore = useCatalogStore.getState().items.find((i) => i.id === newItem.id)!;
    const oldPrice = oldProdBefore.precoVendaCents > 0 ? oldProdBefore.precoVendaCents : oldProdBefore.valorLocacaoCents;
    const newPrice = newProdBefore.precoVendaCents > 0 ? newProdBefore.precoVendaCents : newProdBefore.valorLocacaoCents;

    usePdvStore.getState().openRegister(10000, 'Operador PDV');
    const saleRes = usePdvStore.getState().completeSale({
      operador: 'Operador PDV',
      vendedor: 'Operador PDV',
      clienteNome: 'Maria Troca',
      itens: [
        {
          productId: oldItem.id,
          codigo: oldItem.codigo,
          nome: oldItem.nome,
          quantidade: 2,
          valorUnitarioCents: oldPrice,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'pix', valorCents: oldPrice * 2 }],
    });
    expect(saleRes.ok).toBe(true);
    const saleId = saleRes.sale!.id;

    // Estoque após venda inicial
    expect(useCatalogStore.getState().items.find((i) => i.id === oldItem.id)!.estoqueTotal).toBe(
      oldProdBefore.estoqueTotal - 2
    );

    // Efetua troca de 1 unidade do item antigo para 1 unidade do novo item usando dinheiro na diferença
    const exchangeRes = usePdvStore.getState().exchangeSaleItem({
      saleId,
      oldProductId: oldItem.id,
      newProductId: newItem.id,
      quantidade: 1,
      metodoDiferenca: 'dinheiro',
      motivo: 'Cliente preferiu modelo novo',
      operador: 'Operador PDV',
    });
    expect(exchangeRes.ok).toBe(true);
    expect(exchangeRes.diferencaCents).toBe(newPrice - oldPrice);
    expect(exchangeRes.sale?.trocas?.length).toBe(1);

    // Estoque devolvido (+1 no antigo) e baixado (-1 no novo)
    expect(useCatalogStore.getState().items.find((i) => i.id === oldItem.id)!.estoqueTotal).toBe(
      oldProdBefore.estoqueTotal - 1
    );
    expect(useCatalogStore.getState().items.find((i) => i.id === newItem.id)!.estoqueTotal).toBe(
      newProdBefore.estoqueTotal - 1
    );

    // Caixa em dinheiro refletiu exatamente a diferença em centavos
    const expectedCash = usePdvStore.getState().computeExpectedRegisterCash();
    expect(expectedCash).toBe(Math.max(0, 10000 + (newPrice - oldPrice)));

    // Competência fechada bloqueia nova troca
    const currentMonth = extractMonthPrefix(todayLocal())!;
    useAccountantStore.getState().closeMonth({
      monthPrefix: currentMonth,
      actorName: 'Contador',
      receitaBrutaCents: 100000,
      despesasTotaisCents: 20000,
      resultadoLiquidoCents: 80000,
    });

    const blockedExchange = usePdvStore.getState().exchangeSaleItem({
      saleId,
      oldProductId: oldItem.id,
      newProductId: newItem.id,
      quantidade: 1,
      metodoDiferenca: 'pix',
      motivo: 'Troca pós fechamento',
      operador: 'Operador PDV',
    });
    expect(blockedExchange.ok).toBe(false);
    expect(blockedExchange.error?.toLowerCase()).toContain('fechad');
  });

  it('Agenda Drag-and-Drop: remarca data deslocando janela, bloqueia contrato assinado e rejeita conflito de estoque', () => {
    const prod = useCatalogStore.getState().items.find((i) => !i.excluidoEm && i.tipo === 'locacao')!;
    const today = todayLocal();
    const baseEvent = addDaysLocal(today, 10);
    const freeDate = addDaysLocal(today, 18);
    const busyDate = addDaysLocal(today, 25);

    // Cria locação 1 ocupando TODO o estoque disponível em busyDate
    const availMax = Math.max(1, prod.estoqueTotal);
    const sample = useRentalsStore.getState().rentals[0];
    const rFull = useRentalsStore.getState().createRental(
      {
        ...sample,
        clienteNome: 'Cliente Lotando Estoque',
        dataRetirada: addDaysLocal(busyDate, -1),
        dataEvento: busyDate,
        dataDevolucaoPrevista: addDaysLocal(busyDate, 1),
        itens: [
          {
            id: 'li-full-1',
            productId: prod.id,
            codigo: prod.codigo,
            nome: prod.nome,
            tipo: 'produto',
            quantidade: availMax,
            valorUnitarioCents: 1000,
            valorReposicaoCents: 5000,
            checkedOutQty: 0,
            returnedOkQty: 0,
            returnedBrokenQty: 0,
            returnedLostQty: 0,
          },
        ],
        totalCents: 1000 * availMax,
        valorPagoCents: 0,
        saldoCents: 1000 * availMax,
        status: 'confirmada',
        contratoAssinado: false,
      },
      'Admin',
      { allowStockConflict: true }
    );
    expect(rFull.id).toBeTruthy();

    // Cria locação 2 em baseEvent (sem conflito em baseEvent/freeDate)
    const rMovable = useRentalsStore.getState().createRental(
      {
        ...sample,
        clienteNome: 'Cliente Movível',
        dataRetirada: addDaysLocal(baseEvent, -1),
        dataEvento: baseEvent,
        dataDevolucaoPrevista: addDaysLocal(baseEvent, 1),
        itens: [
          {
            id: 'li-move-1',
            productId: prod.id,
            codigo: prod.codigo,
            nome: prod.nome,
            tipo: 'produto',
            quantidade: 1,
            valorUnitarioCents: 1000,
            valorReposicaoCents: 5000,
            checkedOutQty: 0,
            returnedOkQty: 0,
            returnedBrokenQty: 0,
            returnedLostQty: 0,
          },
        ],
        totalCents: 1000,
        valorPagoCents: 0,
        saldoCents: 1000,
        status: 'confirmada',
        contratoAssinado: false,
      },
      'Admin'
    );

    // 1. Tentar arrastar para busyDate deve ser bloqueado por falta de estoque
    const conflictRes = useRentalsStore
      .getState()
      .rescheduleRentalFromAgenda(rMovable.id, busyDate, 'Agenda');
    expect(conflictRes.ok).toBe(false);

    // 2. Arrastar para freeDate deve mover dataEvento, dataRetirada e dataDevolucaoPrevista
    const okRes = useRentalsStore
      .getState()
      .rescheduleRentalFromAgenda(rMovable.id, freeDate, 'Agenda');
    expect(okRes.ok).toBe(true);
    expect(okRes.rental?.dataEvento).toBe(freeDate);
    expect(okRes.rental?.dataRetirada).toBe(addDaysLocal(freeDate, -1));
    expect(okRes.rental?.dataDevolucaoPrevista).toBe(addDaysLocal(freeDate, 1));

    // 3. Contrato assinado não pode ser remarcado direto pela agenda (exige Termo Aditivo)
    useRentalsStore
      .getState()
      .signRentalContract(rMovable.id, 'Assinatura Cliente', 'Assinatura Empresa', 'Admin');
    const signedRes = useRentalsStore
      .getState()
      .rescheduleRentalFromAgenda(rMovable.id, baseEvent, 'Agenda');
    expect(signedRes.ok).toBe(false);
    expect(signedRes.error).toContain('Aditivo');

    // 4. Compromissos customizados da agenda também movem de data
    useAgendaStore.getState().addCustomEntry({
      date: baseEvent,
      time: '10:00',
      title: 'Vistoria externa',
      kind: 'compromisso',
      responsavel: 'Equipe',
      detailText: 'Teste drag',
    });
    const addedCustom = useAgendaStore.getState().customEntries[0];
    expect(useAgendaStore.getState().updateCustomEntryDate(addedCustom.id, freeDate)).toBe(true);
    expect(
      useAgendaStore.getState().customEntries.find((c) => c.id === addedCustom.id)?.date
    ).toBe(freeDate);
  });

  it('Devolução registra fotos de avaria lado a lado com o item no contrato', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.itens.some((i) => i.tipo === 'produto'))!;
    const targetLine = rental.itens.find((i) => i.tipo === 'produto')!;
    const conference = rental.itens.map((line) => ({
      lineId: line.id,
      okQty: line.id === targetLine.id ? Math.max(0, line.quantidade - 1) : line.quantidade,
      brokenQty: line.id === targetLine.id ? 1 : 0,
      lostQty: 0,
    }));

    const samplePngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const ret = useRentalsStore.getState().performReturn(
      rental.id,
      conference,
      'Trinca detectada na conferência',
      'Conferente',
      {
        damagePhotos: [
          {
            lineId: targetLine.id,
            produtoId: targetLine.productId,
            produtoNome: targetLine.nome,
            photoDataUrl: samplePngDataUrl,
            recordedAtIso: '2026-12-20T15:00:00.000Z',
          },
        ],
      }
    );

    expect(ret.ok).toBe(true);
    const updated = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    expect(updated.avariaFotos?.length).toBe(1);
    expect(updated.avariaFotos?.[0].photoDataUrl).toBe(samplePngDataUrl);
    expect(updated.historico[0].detalhe).toContain('foto(s) de avaria anexada(s)');
  });
});
