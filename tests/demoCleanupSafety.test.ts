import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { previewDemoCleanup, purgeAllDemoData } from '../src/modules/acesso/demoCleanup';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useAgendaStore } from '../src/modules/agenda/agendaStore';
import { useBackupStore } from '../src/modules/backup/backupStore';
import {
  CHECKLISTS_STORAGE_KEY,
  useChecklistsStore,
} from '../src/modules/checklists/checklistStore';
import {
  PURCHASES_STORAGE_KEY,
  usePurchaseStore,
} from '../src/modules/compras/purchaseStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import {
  LOYALTY_STORAGE_KEY,
  useLoyaltyStore,
} from '../src/modules/fidelizacao/loyaltyStore';
import {
  ACCOUNTANT_STORAGE_KEY,
  useAccountantStore,
} from '../src/modules/financeiro/accountantStore';
import {
  FINANCE_GOALS_STORAGE_KEY,
  useFinanceGoalsStore,
} from '../src/modules/financeiro/financeGoalsStore';
import { useFinanceStore } from '../src/modules/financeiro/financeStore';
import {
  LOGISTICS_STORAGE_KEY,
  useLogisticsStore,
} from '../src/modules/logistica/logisticsStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { useOperationStore } from '../src/modules/operacao/operationStore';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import { useWhatsAppStore } from '../src/modules/whatsapp/whatsappStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  const storage: Storage = {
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
      map.set(key, value);
    },
  };
  return { map, storage };
}

describe('Tarefa 1 — Segurança da limpeza de dados de demonstração', () => {
  const prevStorage = globalThis.localStorage;
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    memory = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: memory.storage,
    });
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  it('preserva orçamento, venda PDV, financeiro e registros reais no localStorage, removendo apenas exemplos', async () => {
    // 1. Orçamento real (além dos exemplos orc-1 e orc-2)
    const realQuote = useQuotesStore.getState().createQuote({
      clienteId: 'cli-real-1',
      clienteNome: 'Cliente Real Orçamento',
      clienteTelefone: '(11) 98888-7777',
      eventoTipo: 'Casamento Real',
      convidados: 120,
      localEvento: 'Salão Real',
      dataRetirada: '2027-02-10',
      dataEvento: '2027-02-11',
      dataDevolucaoPrevista: '2027-02-13',
      validadeAte: '2027-01-20',
      atendente: 'Erasmo',
      itens: [
        {
          id: 'qi-real-1',
          productId: 'prd-real-1',
          codigo: 'REAL-001',
          nome: 'Mesa Real',
          tipo: 'produto',
          quantidade: 5,
          valorUnitarioCents: 10000,
          valorReposicaoCents: 90000,
        },
      ],
      freteCents: 5000,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: 'Orçamento verdadeiro',
    });

    // 2. Venda e caixa reais no PDV
    usePdvStore.getState().openRegister(20000, 'Operador Real');
    const saleRes = usePdvStore.getState().completeSale({
      operador: 'Operador Real',
      vendedor: 'Vendedor Real',
      clienteNome: 'Comprador Balcão Real',
      itens: [
        {
          productId: 'prd-real-pdv',
          codigo: 'VEL-01',
          nome: 'Vela Aromática Real',
          quantidade: 2,
          valorUnitarioCents: 4500,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 9000 }],
      observacao: 'Venda real balcão',
    });
    expect(saleRes.ok).toBe(true);
    const realSaleId = saleRes.sale!.id;

    // 3. Conta financeira, conta a pagar e conta a receber manuais reais
    const realPayable = useFinanceStore.getState().createPayable({
      descricao: 'Energia elétrica loja real',
      categoria: 'Outros',
      centroCusto: 'Administrativo',
      vencimento: '2027-01-15',
      valorCents: 42000,
      recorrencia: 'mensal',
      contaId: 'acc-banco',
      actorName: 'Admin',
    });
    useFinanceStore.getState().createManualReceivables({
      clienteNome: 'Contrato Corporativo Real',
      descricao: 'Mensalidade real',
      valorTotalCents: 150000,
      parcelas: 1,
      primeiroVencimento: '2027-01-20',
      jurosPercentMes: 2,
      multaPercent: 2,
      contaId: 'acc-banco',
      actorName: 'Admin',
    });
    const realManualRec = useFinanceStore
      .getState()
      .manualReceivables.find((r) => r.clienteNome === 'Contrato Corporativo Real')!;
    expect(realManualRec).toBeTruthy();

    // 4. Outros módulos com dados reais
    useFinanceGoalsStore.getState().markCollectionSent('rec-real-99', '2026-12-21', 'Cobrança real');
    useAccountantStore.getState().closeMonth({
      monthPrefix: '2026-11',
      actorName: 'Admin',
      note: 'Fechamento real',
      receitaBrutaCents: 100000,
      despesasTotaisCents: 40000,
      resultadoLiquidoCents: 60000,
    });
    usePurchaseStore.getState().createOrder({
      supplierNome: 'Fornecedor Real Compras',
      previsaoEntrega: '2027-01-10',
      freteCents: 0,
      descontoCents: 0,
      itens: [
        {
          productId: 'prd-real-1',
          codigo: 'REAL-001',
          nome: 'Mesa Real',
          quantidade: 3,
          custoUnitarioCents: 25000,
        },
      ],
    });
    const realPurchaseOrderId = usePurchaseStore.getState().orders[0].id;
    const realPurchaseSeq = usePurchaseStore.getState().nextSeq;

    useAgendaStore.getState().addCustomEntry({
      date: '2027-01-18',
      time: '14:00',
      title: 'Visita técnica real',
      kind: 'compromisso',
      responsavel: 'Erasmo',
      detailText: 'Reunião verdadeira',
    });
    const realAgendaEntry = useAgendaStore
      .getState()
      .customEntries.find((e) => e.title === 'Visita técnica real')!;

    useWhatsAppStore.getState().addQueueItem({
      clienteNome: 'Cliente Real WA',
      clienteTelefone: '(11) 97777-6666',
      motivo: 'Orçamento real',
      categoria: 'orcamento',
      mensagem: 'Olá, cliente real!',
    });
    const realWaQueue = useWhatsAppStore
      .getState()
      .queue.find((q) => q.clienteNome === 'Cliente Real WA')!;

    useWhatsAppStore
      .getState()
      .addConversationNote('Cliente Real WA', 'Anotação real', 'Ligar amanhã');

    const realOs = useStockStore.getState().sendToMaintenance(
      {
        productId: 'prd-real-1',
        produtoNome: 'Mesa Real',
        quantidade: 2,
        tipo: 'conserto',
        responsavel: 'Oficina Real',
        prazo: '2027-01-20',
        custoCents: 8000,
        observacao: 'Manutenção real',
      },
      'Admin'
    );
    const realMovement = useStockStore
      .getState()
      .movements.find((m) => m.documentoOrigem === realOs.codigo)!;

    useLogisticsStore.getState().updateRouteMeta('2027-01-18', {
      motorista: 'Motorista Real',
      observacoes: 'Rota real',
    });

    useLoyaltyStore.getState().recordSurveySent({
      rentalId: 'loc-real-1',
      rentalNumero: 'LOC-2027-0001',
      clienteId: 'cli-real-1',
      clienteNome: 'Cliente Real',
      clienteTelefone: '(11) 97777-6666',
    });
    const realSurveyId = useLoyaltyStore.getState().surveys[0].id;

    // Locação real para testar checklist e operação
    const realRental = {
      ...useRentalsStore.getState().rentals[0],
      id: 'loc-real-persist-1',
      numero: 'LOC-2027-0001',
      demonstracao: false,
    };
    useRentalsStore.setState((s) => ({ rentals: [...s.rentals, realRental] }));
    useChecklistsStore.getState().setRentalNotes(realRental.id, 'Checklist real');
    useOperationStore.getState().ensureCard(realRental);

    // Registro real em locação avançada (aditivo)
    const prevAdv = useAdvancedRentalsStore.getState();
    useAdvancedRentalsStore.setState({
      addendums: [
        ...prevAdv.addendums,
        {
          id: 'adt-real-1',
          numero: 'ADT-2027-0001',
          rentalId: realRental.id,
          rentalNumero: realRental.numero,
          clienteNome: 'Cliente Real',
          versaoContrato: 2,
          tipo: 'ajustar_valor',
          descricao: 'Aditivo real',
          diferencaCents: 5000,
          assinado: false,
          criadoEm: '2026-12-21 10:00',
          criadoPor: 'Admin',
        },
      ],
    });

    // Confere prévia detalhada antes da limpeza
    const preview = previewDemoCleanup();
    expect(preview.orcamentos).toBe(2);
    expect(preview.financeiro).toBe(8);
    expect(preview.total).toBeGreaterThan(0);

    // Executa limpeza de demonstração
    const backupsBefore = useBackupStore.getState().backups.length;
    await purgeAllDemoData();

    // Confere backup automático gerado antes da limpeza
    expect(useBackupStore.getState().backups.length).toBeGreaterThan(backupsBefore);

    // Confere diretamente o que foi GRAVADO no localStorage
    const savedQuotes = JSON.parse(memory.map.get('locadecora_orcamentos_v1') || '[]');
    expect(savedQuotes.some((q: { id: string }) => q.id === realQuote.id)).toBe(true);
    expect(savedQuotes.some((q: { id: string }) => q.id === 'orc-1')).toBe(false);
    expect(savedQuotes.some((q: { id: string }) => q.id === 'orc-2')).toBe(false);

    const savedPdv = JSON.parse(memory.map.get('locadecora_pdv_v1') || '{}');
    expect(savedPdv.register).not.toBeNull();
    expect(savedPdv.sales.some((s: { id: string }) => s.id === realSaleId)).toBe(true);

    const savedFin = JSON.parse(memory.map.get('locadecora_financeiro_v1') || '{}');
    expect(savedFin.payables.some((p: { id: string }) => p.id === realPayable.id)).toBe(true);
    expect(savedFin.payables.some((p: { id: string }) => p.id === 'pag-001')).toBe(false);
    expect(
      savedFin.manualReceivables.some((r: { id: string }) => r.id === realManualRec.id)
    ).toBe(true);
    expect(
      savedFin.manualReceivables.some((r: { id: string }) => r.id === 'rec-man-001')
    ).toBe(false);
    expect(savedFin.deposits.some((d: { id: string }) => d.id === 'cau-001')).toBe(false);

    const savedGoals = JSON.parse(memory.map.get(FINANCE_GOALS_STORAGE_KEY) || '{}');
    expect(savedGoals.collectionLogs['rec-real-99']).toBeTruthy();

    const savedAcc = JSON.parse(memory.map.get(ACCOUNTANT_STORAGE_KEY) || '{}');
    expect(savedAcc.closedMonths['2026-11']).toBeTruthy();

    const savedPurchases = JSON.parse(memory.map.get(PURCHASES_STORAGE_KEY) || '{}');
    expect(savedPurchases.orders.some((o: { id: string }) => o.id === realPurchaseOrderId)).toBe(true);
    expect(savedPurchases.nextSeq).toBe(realPurchaseSeq);

    const savedAgenda = JSON.parse(memory.map.get('locadecora_agenda_v1') || '{}');
    expect(
      savedAgenda.customEntries.some((e: { id: string }) => e.id === realAgendaEntry.id)
    ).toBe(true);
    expect(savedAgenda.customEntries.some((e: { id: string }) => e.id === 'ag-c1')).toBe(false);

    const savedWa = JSON.parse(memory.map.get('locadecora_whatsapp_v1') || '{}');
    expect(savedWa.queue.some((q: { id: string }) => q.id === realWaQueue.id)).toBe(true);
    expect(savedWa.queue.some((q: { id: string }) => q.id === 'wa-q1')).toBe(false);
    expect(savedWa.notes.some((n: { resumo: string }) => n.resumo === 'Anotação real')).toBe(true);
    expect(savedWa.notes.some((n: { id: string }) => n.id === 'nt-1')).toBe(false);

    const savedStock = JSON.parse(memory.map.get('locadecora_estoque_v1') || '{}');
    expect(savedStock.movements.some((m: { id: string }) => m.id === realMovement.id)).toBe(true);
    expect(savedStock.movements.some((m: { id: string }) => m.id === 'smv-1')).toBe(false);

    const savedLog = JSON.parse(memory.map.get(LOGISTICS_STORAGE_KEY) || '{}');
    expect(savedLog.routesByDate['2027-01-18']?.motorista).toBe('Motorista Real');

    const savedLoyalty = JSON.parse(memory.map.get(LOYALTY_STORAGE_KEY) || '{}');
    expect(savedLoyalty.surveys.some((s: { id: string }) => s.id === realSurveyId)).toBe(true);

    const savedChecklists = JSON.parse(memory.map.get(CHECKLISTS_STORAGE_KEY) || '{}');
    expect(savedChecklists.progressByRentalId[realRental.id]?.observacoes).toBe('Checklist real');

    const savedOp = JSON.parse(memory.map.get('locadecora_operacao_v1') || '{}');
    expect(savedOp.cardsByRentalId[realRental.id]).toBeTruthy();

    const savedAdv = JSON.parse(memory.map.get('locadecora_locacao_avancada_v1') || '{}');
    expect(savedAdv.addendums.some((a: { id: string }) => a.id === 'adt-real-1')).toBe(true);
    expect(savedAdv.addendums.some((a: { id: string }) => a.id === 'adt-1')).toBe(false);
  });

  it('cancela a limpeza sem apagar nada se o backup automático falhar', async () => {
    const quote = useQuotesStore.getState().createQuote({
      clienteId: 'cli-keep',
      clienteNome: 'Cliente Protegido',
      clienteTelefone: '(11) 90000-0000',
      eventoTipo: 'Evento Protegido',
      convidados: 20,
      localEvento: 'Local',
      dataRetirada: '2027-03-01',
      dataEvento: '2027-03-02',
      dataDevolucaoPrevista: '2027-03-03',
      validadeAte: '2027-02-20',
      atendente: 'Admin',
      itens: [],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: 'Não pode sumir',
    });

    vi.spyOn(useBackupStore.getState(), 'createFullBackup').mockResolvedValueOnce({
      ok: false,
      error: 'Espaço insuficiente para backup.',
    });

    await expect(purgeAllDemoData()).rejects.toThrow(/backup/i);

    const savedQuotes = JSON.parse(memory.map.get('locadecora_orcamentos_v1') || '[]');
    expect(savedQuotes.some((q: { id: string }) => q.id === quote.id)).toBe(true);
  });
});
