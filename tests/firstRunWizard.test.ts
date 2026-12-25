import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FirstRunWizardModal } from '../src/modules/acesso/FirstRunWizardModal';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import { previewDemoCleanup } from '../src/modules/acesso/demoCleanup';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useBackupStore } from '../src/modules/backup/backupStore';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { useFinanceStore } from '../src/modules/financeiro/financeStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';

function createMemoryStorage(): { map: Map<string, string>; storage: Storage } {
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
      map.set(key, String(value));
    },
  };
  return { map, storage };
}

function resetStoresForWizardTest(): void {
  useAccessStore.setState({
    company: { ...DEFAULT_COMPANY_INFO },
    rentalRules: { ...DEFAULT_RENTAL_RULES },
    roles: DEFAULT_ROLES.map((r) => ({
      ...r,
      modules: { ...r.modules },
      sensitive: { ...r.sensitive },
    })),
    users: [],
    currentUserId: '',
    isAuthenticated: false,
    lockedReason: null,
    adminConfigured: false,
    wizardOpen: true,
    auditLogs: [],
  });
  useBackupStore.setState({ backups: [] });
  useCustomersStore.getState().resetDemoCustomers();
  useCatalogStore.getState().resetDemoCatalog();
  useRentalsStore.getState().resetDemoRentals();
  useQuotesStore.getState().resetDemoQuotes();
  useFinanceStore.getState().resetDemoFinance();
}

describe('Assistente Inicial (FirstRunWizard) — Modos "zero" e "demo" com preservação de dados reais', () => {
  const originalStorage = globalThis.localStorage;
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    memory = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: memory.storage,
    });
    resetStoresForWizardTest();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: originalStorage,
    });
  });

  it('mostra contagem de registros de exemplo e tela de confirmação obrigatória antes de começar do zero', () => {
    const preview = previewDemoCleanup();
    expect(preview.total).toBeGreaterThan(0);

    const step4Html = renderToStaticMarkup(
      React.createElement(FirstRunWizardModal, {
        onNotify: () => {},
        open: true,
        initialStep: 4,
      })
    );
    expect(step4Html).toContain('Começar do zero (recomendado)');
    expect(step4Html).toContain('Carregar demonstração');
    expect(step4Html).toContain(String(preview.total));

    const confirmHtml = renderToStaticMarkup(
      React.createElement(FirstRunWizardModal, {
        onNotify: () => {},
        open: true,
        initialStep: 5,
        initialConfirmZeroOpen: true,
      })
    );
    expect(confirmHtml).toContain(
      `Confirmar remoção de ${preview.total} registro(s) de exemplo para começar do zero`
    );
    expect(confirmHtml).toContain(`Confirmar limpeza e concluir (${preview.total})`);
  });

  it('modo "zero": gera backup prévio, remove todos os exemplos e configura o administrador', async () => {
    expect(previewDemoCleanup().total).toBeGreaterThan(0);
    const backupsBefore = useBackupStore.getState().backups.length;

    const res = await useAccessStore.getState().completeFirstRunWizard({
      company: {
        ...DEFAULT_COMPANY_INFO,
        nomeFantasia: 'Locadora Real Zero',
      },
      adminName: 'Erasmo Admin',
      adminEmail: 'erasmo@locadorareal.com.br',
      adminPassword: 'SenhaForte@2026',
      adminPin: '4321',
      rules: { devolucaoDiasPadrao: 3 },
      mode: 'zero',
    });

    expect(res.ok).toBe(true);
    expect(res.purgeResult).toBeDefined();
    expect(previewDemoCleanup().total).toBe(0);
    expect(useBackupStore.getState().backups.length).toBeGreaterThan(backupsBefore);
    expect(useBackupStore.getState().backups[0].reason).toBe('pre_limpeza');

    const access = useAccessStore.getState();
    expect(access.wizardOpen).toBe(false);
    expect(access.adminConfigured).toBe(true);
    expect(access.isAuthenticated).toBe(true);
    expect(access.company.nomeFantasia).toBe('Locadora Real Zero');
    expect(access.rentalRules.devolucaoDiasPadrao).toBe(3);
  });

  it('modo "demo": mantém todos os dados de demonstração intactos', async () => {
    const beforePreview = previewDemoCleanup();
    expect(beforePreview.total).toBeGreaterThan(0);
    const customersBefore = useCustomersStore.getState().customers.length;
    const quotesBefore = useQuotesStore.getState().quotes.length;

    const res = await useAccessStore.getState().completeFirstRunWizard({
      company: {
        ...DEFAULT_COMPANY_INFO,
        nomeFantasia: 'Locadora Teste Demo',
      },
      adminName: 'Operador Demo',
      adminEmail: 'demo@locadora.com.br',
      adminPassword: 'SenhaDemo@2026',
      adminPin: '1234',
      rules: { devolucaoDiasPadrao: 4 },
      mode: 'demo',
    });

    expect(res.ok).toBe(true);
    expect(res.purgeResult).toBeUndefined();
    expect(previewDemoCleanup().total).toBe(beforePreview.total);
    expect(useCustomersStore.getState().customers.length).toBe(customersBefore);
    expect(useQuotesStore.getState().quotes.length).toBe(quotesBefore);
    expect(useAccessStore.getState().wizardOpen).toBe(false);
    expect(useAccessStore.getState().company.nomeFantasia).toBe('Locadora Teste Demo');
  });

  it('modo "zero" em base que já possui dados reais: remove exemplos e preserva 100% os dados reais', async () => {
    const realCustomer = useCustomersStore.getState().saveCustomer({
      tipo: 'PF',
      nome: 'Mariana Cliente Real',
      documento: '',
      rg: '',
      dataNascimento: null,
      telefone: '(11) 98888-1122',
      email: 'mariana.real@email.com',
      instagram: '@marianareal',
      origem: 'WhatsApp',
      etiquetas: ['VIP'],
      enderecos: [],
      documentos: [],
      autorizados: [],
      locaisFrequentes: [],
      preferenciasEstilo: '',
      preferenciasCores: '',
      restricoes: '',
      observacoes: 'Cliente cadastrada antes do assistente',
      clienteDeRisco: false,
      riscoMotivo: '',
      limiteCreditoCents: 500000,
      pendenciasAbertasCents: 0,
      totalGastoCents: 0,
      locacoesCount: 0,
      ultimaLocacaoData: null,
      historico: [],
      lgpdConsentimento: true,
      lgpdDataConsentimento: '2026-12-20',
      anonimizado: false,
    });

    const realQuote = useQuotesStore.getState().createQuote({
      clienteId: realCustomer.id,
      clienteNome: realCustomer.nome,
      clienteTelefone: realCustomer.telefone,
      eventoTipo: 'Bodas Reais',
      convidados: 60,
      localEvento: 'Espaço Real',
      dataRetirada: '2027-04-10',
      dataEvento: '2027-04-11',
      dataDevolucaoPrevista: '2027-04-13',
      validadeAte: '2027-03-30',
      atendente: 'Erasmo',
      itens: [],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: 'Não remover',
    });

    const realPayable = useFinanceStore.getState().createPayable({
      descricao: 'Aluguel Galpão Real',
      categoria: 'Outros',
      centroCusto: 'Administrativo',
      vencimento: '2027-02-05',
      valorCents: 350000,
      recorrencia: 'mensal',
      contaId: 'acc-banco',
      actorName: 'Admin',
    });

    const res = await useAccessStore.getState().completeFirstRunWizard({
      company: {
        ...DEFAULT_COMPANY_INFO,
        nomeFantasia: 'Locadora Com Histórico Real',
      },
      adminName: 'Dona Mariana',
      adminEmail: 'dona@locadora.com.br',
      adminPassword: 'SenhaReal@2026',
      adminPin: '9876',
      rules: { devolucaoDiasPadrao: 2 },
      mode: 'zero',
    });

    expect(res.ok).toBe(true);
    expect(previewDemoCleanup().total).toBe(0);

    // Dados reais preservados na memória e no armazenamento
    const customers = useCustomersStore.getState().customers;
    expect(customers.some((c) => c.id === realCustomer.id)).toBe(true);
    expect(customers.some((c) => c.demonstracao === true)).toBe(false);

    const quotes = useQuotesStore.getState().quotes;
    expect(quotes.some((q) => q.id === realQuote.id)).toBe(true);
    expect(quotes.some((q) => q.id === 'orc-1')).toBe(false);

    const payables = useFinanceStore.getState().payables;
    expect(payables.some((p) => p.id === realPayable.id)).toBe(true);
    expect(payables.some((p) => p.id === 'pag-001')).toBe(false);
  });

  it('se a limpeza falhar no modo "zero", mantém wizard aberto, accessStore e todos os dados como estavam', async () => {
    const beforeCustomersCount = useCustomersStore.getState().customers.length;
    const beforeQuotesCount = useQuotesStore.getState().quotes.length;
    const beforeCompanyName = useAccessStore.getState().company.nomeFantasia;
    const beforeRulesDays = useAccessStore.getState().rentalRules.devolucaoDiasPadrao;

    vi.spyOn(useBackupStore.getState(), 'createFullBackup').mockResolvedValueOnce({
      ok: false,
      error: 'Espaço insuficiente para gerar o backup prévio.',
    });

    const res = await useAccessStore.getState().completeFirstRunWizard({
      company: {
        ...DEFAULT_COMPANY_INFO,
        nomeFantasia: 'Nome Que Não Deve Ficar',
      },
      adminName: 'Admin Abortado',
      adminEmail: 'abortado@locadora.com.br',
      adminPassword: 'SenhaAbortada@2026',
      adminPin: '5555',
      rules: { devolucaoDiasPadrao: 9 },
      mode: 'zero',
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain('Espaço insuficiente');

    // Estado anterior de accessStore e dos dados preservado integralmente
    const accessAfter = useAccessStore.getState();
    expect(accessAfter.wizardOpen).toBe(true);
    expect(accessAfter.adminConfigured).toBe(false);
    expect(accessAfter.isAuthenticated).toBe(false);
    expect(accessAfter.users).toHaveLength(0);
    expect(accessAfter.company.nomeFantasia).toBe(beforeCompanyName);
    expect(accessAfter.rentalRules.devolucaoDiasPadrao).toBe(beforeRulesDays);

    expect(useCustomersStore.getState().customers.length).toBe(beforeCustomersCount);
    expect(useQuotesStore.getState().quotes.length).toBe(beforeQuotesCount);
  });
});
