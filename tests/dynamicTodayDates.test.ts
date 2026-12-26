import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { todayLocal } from '../src/shared/utils/dates';
import { buildAgendaItems } from '../src/modules/agenda/agendaHelpers';
import { useContractsStore } from '../src/modules/contratos/contractsStore';
import { DEFAULT_CONTRACT_TEMPLATES } from '../src/modules/contratos/defaults';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { checkItemAvailabilityForRental } from '../src/modules/locacao/rentalAvailabilityEngine';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';
import {
  buildEndOfDaySummaryText,
  buildTeamPerformance,
  computeStepDynamicSummary,
  deriveInitialStageFromRental,
} from '../src/modules/operacao/operationHelpers';
import { DEFAULT_DAILY_STEPS } from '../src/modules/operacao/defaults';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import { buildSystemAlerts, computeDashboardSnapshot } from '../src/modules/painel/dashboardEngine';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';

function createMemoryStorage(initial?: Record<string, string>): Storage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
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

describe('Datas dinâmicas em horário local (Tarefa 6)', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    vi.useFakeTimers();
    // 05/01/2027 às 23:45 no horário local (evita troca indevida de dia por UTC)
    vi.setSystemTime(new Date(2027, 0, 5, 23, 45, 0));
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('todayLocal retorna a data local mesmo perto da meia-noite e motores usam essa data sem parâmetro', () => {
    expect(todayLocal()).toBe('2027-01-05');

    const prod = DEFAULT_CATALOG_ITEMS.find((i) => i.id === 'prd-cad-001')!;
    const lateRental = {
      ...DEFAULT_RENTALS[0],
      id: 'loc-atraso-2027',
      numero: 'LOC-2027-0001',
      status: 'na_rua' as const,
      dataRetirada: '2026-12-28',
      dataEvento: '2026-12-29',
      dataDevolucaoPrevista: '2026-12-30',
      itens: [
        {
          id: 'li-1',
          productId: prod.id,
          codigo: prod.codigo,
          nome: prod.nome,
          tipo: 'produto' as const,
          quantidade: 5,
          valorUnitarioCents: prod.valorLocacaoCents,
          valorReposicaoCents: prod.valorReposicaoCents,
          checkedOutQty: 5,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };

    // Como hoje é 2027-01-05 e a devolução prevista era 2026-12-30, locação continua bloqueando estoque na data atual
    const report = checkItemAvailabilityForRental(
      prod,
      1,
      '2027-01-05',
      '2027-01-06',
      DEFAULT_CATALOG_ITEMS,
      [lateRental],
      [],
      []
    );
    expect(report.conflicts.some((c) => c.contratoNumero === 'LOC-2027-0001')).toBe(true);

    // Operação reconhece atraso e resumo do dia exibe 05/01/2027
    expect(deriveInitialStageFromRental(lateRental)).toBe('a_coletar');
    expect(buildTeamPerformance([lateRental], {}).length).toBeGreaterThan(0);
    expect(computeStepDynamicSummary(1, {
      rentals: [lateRental],
      cardsByRentalId: {},
      quotes: [],
      maintenanceOrders: [],
    })).toContain('1 em atraso');
    expect(buildEndOfDaySummaryText(DEFAULT_DAILY_STEPS, '18:00')).toContain('Resumo do Dia (05/01/2027)');

    // Agenda marca atraso com base na data local atual quando todayIso é omitido
    const agendaItems = buildAgendaItems({
      rentals: [lateRental],
      quotes: [],
      maintenance: [],
      customEntries: [],
    });
    expect(agendaItems.some((item) => item.kind === 'atrasado')).toBe(true);

    // Painel usa 2027-01-05 quando todayIso é omitido
    const snapshot = computeDashboardSnapshot({
      rentals: [lateRental],
      quotes: [],
      sales: [],
      customers: [],
      products: DEFAULT_CATALOG_ITEMS,
      kits: [],
      maintenanceOrders: [],
      allocations: [],
      optionHolds: [],
      waitlist: [],
      waQueue: [],
      dailySteps: DEFAULT_DAILY_STEPS,
      cardsByRentalId: {},
      customAgendaEntries: [],
      errors: [],
      rentalRules: DEFAULT_RENTAL_RULES,
    });
    expect(snapshot.activeRentalsCount).toBe(1);

    const alerts = buildSystemAlerts({
      rentals: [lateRental],
      quotes: [],
      sales: [],
      customers: [],
      products: DEFAULT_CATALOG_ITEMS,
      kits: [],
      maintenanceOrders: [],
      allocations: [],
      optionHolds: [],
      waitlist: [],
      waQueue: [],
      dailySteps: DEFAULT_DAILY_STEPS,
      cardsByRentalId: {},
      customAgendaEntries: [],
      errors: [],
      rentalRules: DEFAULT_RENTAL_RULES,
    });
    expect(alerts.some((a) => a.category === 'atraso_devolucao')).toBe(true);
  });

  it('persiste a data local real em orçamentos, contratos, fila e PDV sem alterar datas antigas já gravadas', () => {
    const oldQuote = {
      id: 'orc-antigo',
      numero: 'ORC-2026-0001',
      versao: 1,
      clienteId: 'cli-1',
      clienteNome: 'Cliente Antigo',
      clienteTelefone: '(11) 99999-0000',
      eventoTipo: 'Festa',
      convidados: 50,
      localEvento: 'Salão',
      dataRetirada: '2026-11-10',
      dataEvento: '2026-11-11',
      dataDevolucaoPrevista: '2026-11-12',
      validadeAte: '2026-11-05',
      atendente: 'Ana',
      itens: [],
      subtotalCents: 10000,
      freteCents: 0,
      descontoCents: 0,
      totalCents: 10000,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      opcoesProposta: [],
      status: 'rascunho' as const,
      observacoes: '',
      criadoEm: '2026-11-01',
      atualizadoEm: '2026-11-02',
    };

    useQuotesStore.setState({ quotes: [oldQuote] });
    const createdQuote = useQuotesStore.getState().createQuote({
      clienteId: 'cli-2',
      clienteNome: 'Maria Teste',
      clienteTelefone: '(11) 98888-7777',
      eventoTipo: 'Casamento',
      convidados: 80,
      localEvento: 'Espaço Luz',
      dataRetirada: '2027-02-10',
      dataEvento: '2027-02-11',
      dataDevolucaoPrevista: '2027-02-13',
      validadeAte: '2027-01-12',
      atendente: 'Erasmo',
      itens: [],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });

    expect(createdQuote.criadoEm).toBe('2027-01-05');
    expect(createdQuote.atualizadoEm).toBe('2027-01-05');

    const duplicatedQuote = useQuotesStore.getState().duplicateQuote(createdQuote.id);
    expect(duplicatedQuote).not.toBeNull();
    expect(duplicatedQuote!.criadoEm).toBe('2027-01-05');
    expect(duplicatedQuote!.atualizadoEm).toBe('2027-01-05');

    useQuotesStore.getState().updateQuoteStatus(duplicatedQuote!.id, 'aprovado');
    const convertRes = useQuotesStore.getState().convertQuoteToRental(duplicatedQuote!.id, 'Erasmo');
    expect(convertRes.ok).toBe(true);

    const persistedQuotes = JSON.parse(localStorage.getItem('locadecora_orcamentos_v1') || '[]');
    const savedOldQuote = persistedQuotes.find((q: { id: string }) => q.id === 'orc-antigo');
    const savedNewQuote = persistedQuotes.find((q: { id: string }) => q.id === createdQuote.id);
    const savedConvertedQuote = persistedQuotes.find((q: { id: string }) => q.id === duplicatedQuote!.id);
    expect(savedOldQuote.criadoEm).toBe('2026-11-01');
    expect(savedOldQuote.atualizadoEm).toBe('2026-11-02');
    expect(savedNewQuote.criadoEm).toBe('2027-01-05');
    expect(savedConvertedQuote.status).toBe('convertido');
    expect(savedConvertedQuote.atualizadoEm).toBe('2027-01-05');

    // Contratos: salvar nova versão de modelo grava 2027-01-05 sem alterar outros
    useContractsStore.setState({
      templates: DEFAULT_CONTRACT_TEMPLATES,
      contracts: [],
    });
    useContractsStore.getState().saveTemplateVersion(DEFAULT_CONTRACT_TEMPLATES[0].id);
    const persistedContracts = JSON.parse(localStorage.getItem('locadecora_contratos_v1') || '{}');
    expect(persistedContracts.templates[0].atualizadoEm).toBe('2027-01-05');
    expect(persistedContracts.templates[1].atualizadoEm).toBe('2026-12-19');

    // Fila de espera: grava 2027-01-05
    useAdvancedRentalsStore.setState({
      addendums: [],
      optionHolds: [],
      waitlist: [],
      venues: [],
      damageRules: [],
    });
    useAdvancedRentalsStore.getState().addWaitlistEntry({
      clienteNome: 'João Fila',
      clienteTelefone: '(11) 97777-6666',
      productId: 'prd-cad-001',
      produtoNome: 'Cadeira Tiffany Branca',
      quantidade: 20,
      dataDesejada: '2027-01-20',
    });
    const persistedAdv = JSON.parse(localStorage.getItem('locadecora_locacao_avancada_v1') || '{}');
    expect(persistedAdv.waitlist[0].criadoEm).toBe('2027-01-05');

    // PDV recebimento de saldo de locação: grava pagamento com data 2027-01-05 mantendo pagamentos anteriores
    const targetRental = {
      ...DEFAULT_RENTALS[0],
      id: 'loc-pdv-2027',
      saldoCents: 15000,
      valorPagoCents: 5000,
      totalCents: 20000,
      pagamentos: [
        {
          id: 'pg-old',
          data: '2026-12-10',
          objetivo: 'sinal' as const,
          metodo: 'pix' as const,
          valorCents: 5000,
          liquidoCents: 5000,
        },
      ],
    };
    useRentalsStore.setState({ rentals: [targetRental] });
    usePdvStore.setState({
      register: {
        id: 'reg-2027',
        operador: 'Operador',
        abertoEm: '2027-01-05 08:00',
        valorInicialCents: 10000,
        status: 'aberto',
        movimentos: [],
      },
      sales: [],
      suspended: [],
      pastRegisters: [],
    });

    const pdvRes = usePdvStore.getState().receiveRentalBalance('loc-pdv-2027', 'dinheiro', 'Operador');
    expect(pdvRes.ok).toBe(true);
    const persistedRentals = JSON.parse(localStorage.getItem('locadecora_locacoes_v1') || '[]');
    const updatedRental = persistedRentals.find((r: { id: string }) => r.id === 'loc-pdv-2027');
    expect(updatedRental.pagamentos[0].data).toBe('2026-12-10');
    expect(updatedRental.pagamentos[1].data).toBe('2027-01-05');
  });

  it('renderiza telas e hook ao vivo sem "2026-12-19" nem "19/12/2026"', async () => {
    vi.resetModules();
    const { NewRentalWizard } = await import('../src/modules/locacao/NewRentalWizard');
    const { PaymentPanelModal } = await import('../src/modules/locacao/PaymentPanelModal');
    const { QuickAvailabilityModal } = await import('../src/modules/locacao/QuickAvailabilityModal');
    const { AgendaView } = await import('../src/modules/agenda/AgendaView');
    const { OperationsView } = await import('../src/modules/operacao/OperationsView');
    const { useLiveDashboardData } = await import('../src/modules/painel/useLiveDashboardData');

    const wizardHtml = renderToStaticMarkup(
      React.createElement(NewRentalWizard, {
        actorName: 'Admin',
        onFinished: () => {},
        onNotify: () => {},
      })
    );
    expect(wizardHtml).not.toContain('2026-12-19');
    expect(wizardHtml).not.toContain('19/12/2026');

    const paymentHtml = renderToStaticMarkup(
      React.createElement(PaymentPanelModal, {
        open: true,
        referenceCode: 'LOC-2027-0001',
        suggestedAmountCents: 25000,
        onClose: () => {},
        onConfirm: () => {},
        onNotify: () => {},
      })
    );
    expect(paymentHtml).not.toContain('2026-12-19');
    expect(paymentHtml).not.toContain('19/12/2026');

    const quickHtml = renderToStaticMarkup(
      React.createElement(QuickAvailabilityModal, {
        open: true,
        onClose: () => {},
        onOpenRentals: () => {},
        onNotify: () => {},
      })
    );
    expect(quickHtml).toContain('2027-01-05');
    expect(quickHtml).toContain('2027-01-08');
    expect(quickHtml).not.toContain('2026-12-19');

    const agendaHtml = renderToStaticMarkup(
      React.createElement(AgendaView, {
        onNotify: () => {},
      })
    );
    expect(agendaHtml).toContain('05/01/2027');
    expect(agendaHtml).not.toContain('19/12/2026');

    const opsHtml = renderToStaticMarkup(
      React.createElement(OperationsView, {
        actorName: 'Admin',
        onOpenStock: () => {},
        onNotify: () => {},
      })
    );
    expect(opsHtml).not.toContain('2026-12-19');
    expect(opsHtml).not.toContain('19/12/2026');

    const LiveDashboardProbe: React.FC = () => {
      const { snapshot, alerts } = useLiveDashboardData();
      return React.createElement(
        'div',
        null,
        `active=${snapshot.activeRentalsCount};alerts=${alerts.length}`
      );
    };
    const liveHtml = renderToStaticMarkup(React.createElement(LiveDashboardProbe));
    expect(liveHtml).toContain('active=');
  });
});
