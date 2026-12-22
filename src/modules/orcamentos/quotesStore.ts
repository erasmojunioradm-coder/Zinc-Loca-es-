import { create } from 'zustand';
import { isArrayValue, safeReadJson, safeWriteJson } from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { nextYearlySequentialCode } from '../../shared/utils/sequence';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useStockStore } from '../estoque/stockStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import {
  checkItemAvailabilityForRental,
  expandRentalDemandByProduct,
} from '../locacao/rentalAvailabilityEngine';
import { useRentalsStore } from '../locacao/rentalsStore';
import type { QuoteItemLine, QuoteOptionTier, QuoteRecord, QuoteStatus } from './types';

const STORAGE_KEY = 'zinc_orcamentos_v1';

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

export const QUOTE_STATUS_META: Record<
  QuoteStatus,
  { label: string; bg: string; color: string }
> = {
  rascunho: { label: 'Rascunho', bg: '#F3F4F6', color: '#4B5563' },
  enviado: { label: 'Enviado', bg: '#DBEAFE', color: '#1D4ED8' },
  aprovado: { label: 'Aprovado', bg: '#E7F8EE', color: '#15803D' },
  convertido: { label: 'Convertido', bg: '#E8EEFC', color: '#163BB8' },
  recusado: { label: 'Recusado', bg: '#FEE2E2', color: '#B91C1C' },
  expirado: { label: 'Expirado', bg: '#FEF3C7', color: '#B45309' },
};

export function buildProposalTiers(totalCents: number): QuoteOptionTier[] {
  return [
    {
      nome: 'Básico',
      descricao: 'Itens essenciais selecionados (retirada pelo cliente).',
      multiplicador: 0.9,
      valorTotalCents: Math.round(totalCents * 0.9),
    },
    {
      nome: 'Completo',
      descricao: 'Proposta selecionada com entrega e conferência ZiNC.',
      multiplicador: 1,
      valorTotalCents: totalCents,
    },
    {
      nome: 'Premium',
      descricao: 'Proposta completa + montagem decorativa e peças de destaque.',
      multiplicador: 1.25,
      valorTotalCents: Math.round(totalCents * 1.25),
    },
  ];
}

export const DEFAULT_QUOTES: QuoteRecord[] = [
  {
    id: 'orc-1',
    numero: 'ORC-2026-0041',
    versao: 1,
    clienteId: 'cli-2',
    clienteNome: 'Fernanda Martins',
    clienteTelefone: '(11) 98765-3210',
    eventoTipo: 'Aniversário 15 anos',
    convidados: 100,
    localEvento: 'Espaço Villa Jardim',
    dataRetirada: '2026-12-26',
    dataEvento: '2026-12-27',
    dataDevolucaoPrevista: '2026-12-29',
    validadeAte: '2026-12-22',
    atendente: 'Erasmo Júnior',
    itens: [
      {
        id: 'qi-1',
        productId: 'prd-cad-001',
        codigo: 'CAD-001',
        nome: 'Cadeira Tiffany Branca',
        tipo: 'produto',
        quantidade: 50,
        valorUnitarioCents: 1400,
        valorReposicaoCents: 18500,
      },
      {
        id: 'qi-2',
        productId: 'prd-toa-001',
        codigo: 'TOA-001',
        nome: 'Toalha Oxford 3,00m',
        tipo: 'produto',
        quantidade: 12,
        valorUnitarioCents: 2200,
        valorReposicaoCents: 8900,
      },
    ],
    subtotalCents: 96400,
    freteCents: 18000,
    descontoCents: 4400,
    totalCents: 110000,
    sinalPercent: 50,
    mostrarValorUnitario: true,
    opcoesProposta: buildProposalTiers(110000),
    status: 'enviado',
    observacoes: 'Cliente avaliando cores das toalhas.',
    criadoEm: '2026-12-16',
    atualizadoEm: '2026-12-16',
  },
  {
    id: 'orc-2',
    numero: 'ORC-2026-0042',
    versao: 2,
    clienteId: 'cli-1',
    clienteNome: 'Lucas & Camila Ferreira',
    clienteTelefone: '(11) 99123-4455',
    eventoTipo: 'Mini Wedding',
    convidados: 45,
    localEvento: 'Chácara Bela Vista',
    dataRetirada: '2027-01-08',
    dataEvento: '2027-01-09',
    dataDevolucaoPrevista: '2027-01-11',
    validadeAte: '2026-12-26',
    atendente: 'Ana Atendimento',
    itens: [
      {
        id: 'qi-3',
        productId: 'prd-bol-001',
        codigo: 'BOL-001',
        nome: 'Boleira Cerâmica Pé Alto Rose Gold',
        tipo: 'produto',
        quantidade: 4,
        valorUnitarioCents: 3200,
        valorReposicaoCents: 18000,
      },
    ],
    subtotalCents: 12800,
    freteCents: 8000,
    descontoCents: 0,
    totalCents: 20800,
    sinalPercent: 50,
    mostrarValorUnitario: true,
    opcoesProposta: buildProposalTiers(20800),
    status: 'aprovado',
    observacoes: 'Pronto para virar locação!',
    criadoEm: '2026-12-17',
    atualizadoEm: '2026-12-18',
  },
];

function loadQuotes(): QuoteRecord[] {
  const res = safeReadJson(STORAGE_KEY, (val): val is QuoteRecord[] => isArrayValue(val));
  if (res.status === 'corrupted') return [];
  if (res.status === 'ok') return res.value;
  return DEFAULT_QUOTES;
}

function saveQuotes(quotes: QuoteRecord[]): void {
  safeWriteJson(STORAGE_KEY, quotes);
}

export interface QuotesStoreState {
  quotes: QuoteRecord[];
  createQuote: (input: {
    clienteId: string;
    clienteNome: string;
    clienteTelefone: string;
    eventoTipo: string;
    convidados: number;
    localEvento: string;
    dataRetirada: string;
    dataEvento: string;
    dataDevolucaoPrevista: string;
    validadeAte: string;
    atendente: string;
    itens: QuoteItemLine[];
    freteCents: number;
    descontoCents: number;
    sinalPercent: number;
    mostrarValorUnitario: boolean;
    observacoes: string;
    holdOption24h?: boolean;
  }) => QuoteRecord;
  duplicateQuote: (quoteId: string) => QuoteRecord | null;
  updateQuoteStatus: (quoteId: string, status: QuoteStatus, motivoRecusa?: string) => void;
  toggleShowUnitPrice: (quoteId: string) => void;
  convertQuoteToRental: (
    quoteId: string,
    actorName: string
  ) => { ok: boolean; rentalNumero?: string; warning?: string; error?: string };
  resetDemoQuotes: () => void;
}

export const useQuotesStore = create<QuotesStoreState>((set, get) => ({
  quotes: loadQuotes(),

  createQuote: (input) => {
    const subtotalCents = input.itens.reduce((s, i) => s + i.valorUnitarioCents * i.quantidade, 0);
    const totalCents = Math.max(0, subtotalCents + input.freteCents - input.descontoCents);
    const numero = nextYearlySequentialCode(
      'ORC',
      get().quotes.map((q) => q.numero),
      { minSequence: 42, minSequenceYear: 2026 }
    );
    const id = `orc-${generateId().slice(0, 8)}`;

    if (input.holdOption24h && input.itens[0]) {
      useAdvancedRentalsStore.getState().createOptionHold({
        clienteNome: input.clienteNome,
        clienteTelefone: input.clienteTelefone,
        productId: input.itens[0].productId,
        produtoNome: input.itens[0].nome,
        quantidade: input.itens[0].quantidade,
        dataRetirada: input.dataRetirada,
        dataDevolucao: input.dataDevolucaoPrevista,
        expiraEmIso: new Date(Date.now() + 24 * 3600_000).toISOString(),
      });
    }

    const created: QuoteRecord = {
      id,
      numero,
      versao: 1,
      clienteId: input.clienteId,
      clienteNome: input.clienteNome,
      clienteTelefone: input.clienteTelefone,
      eventoTipo: input.eventoTipo,
      convidados: input.convidados,
      localEvento: input.localEvento,
      dataRetirada: input.dataRetirada,
      dataEvento: input.dataEvento,
      dataDevolucaoPrevista: input.dataDevolucaoPrevista,
      validadeAte: input.validadeAte,
      atendente: input.atendente,
      itens: input.itens,
      subtotalCents,
      freteCents: input.freteCents,
      descontoCents: input.descontoCents,
      totalCents,
      sinalPercent: input.sinalPercent,
      mostrarValorUnitario: input.mostrarValorUnitario,
      opcoesProposta: buildProposalTiers(totalCents),
      status: 'rascunho',
      observacoes: input.observacoes,
      criadoEm: todayLocal(),
      atualizadoEm: todayLocal(),
    };

    set((state) => {
      const quotes = [created, ...state.quotes];
      saveQuotes(quotes);
      return { quotes };
    });
    return created;
  },

  duplicateQuote: (quoteId) => {
    const orig = get().quotes.find((q) => q.id === quoteId);
    if (!orig) return null;
    const copy: QuoteRecord = {
      ...orig,
      id: `orc-${generateId().slice(0, 8)}`,
      numero: nextYearlySequentialCode(
        'ORC',
        get().quotes.map((q) => q.numero),
        { minSequence: 42, minSequenceYear: 2026 }
      ),
      versao: orig.versao + 1,
      status: 'rascunho',
      rentalConvertidaId: undefined,
      rentalConvertidaNumero: undefined,
      criadoEm: todayLocal(),
      atualizadoEm: todayLocal(),
    };
    set((state) => {
      const quotes = [copy, ...state.quotes];
      saveQuotes(quotes);
      return { quotes };
    });
    return copy;
  },

  updateQuoteStatus: (quoteId, status, motivoRecusa) => {
    const today = todayLocal();
    set((state) => {
      const quotes = state.quotes.map((q) =>
        q.id === quoteId
          ? { ...q, status, motivoRecusa: motivoRecusa ?? q.motivoRecusa, atualizadoEm: today }
          : q
      );
      saveQuotes(quotes);
      return { quotes };
    });
  },

  toggleShowUnitPrice: (quoteId) => {
    set((state) => {
      const quotes = state.quotes.map((q) =>
        q.id === quoteId ? { ...q, mostrarValorUnitario: !q.mostrarValorUnitario } : q
      );
      saveQuotes(quotes);
      return { quotes };
    });
  },

  convertQuoteToRental: (quoteId, actorName) => {
    const quote = get().quotes.find((q) => q.id === quoteId);
    if (!quote) return { ok: false, error: 'Orçamento não encontrado.' };
    if (quote.status === 'convertido' && quote.rentalConvertidaNumero) {
      return { ok: false, error: `Já convertido na locação ${quote.rentalConvertidaNumero}.` };
    }

    // Re-checa disponibilidade usando o motor real de Locação (expandindo kits e somando linhas repetidas)
    const catalog = useCatalogStore.getState().items;
    const kits = useKitsGalleryStore.getState().kits;
    const rentals = useRentalsStore.getState().rentals;
    const maintenance = useStockStore.getState().maintenanceOrders;
    const thirdParty = useStockStore.getState().thirdPartyItems;
    const demandByProduct = expandRentalDemandByProduct(quote.itens, kits);

    let warning: string | undefined;
    for (const [productId, requestedQty] of demandByProduct.entries()) {
      const prod = catalog.find((p) => p.id === productId);
      if (!prod) continue;
      const report = checkItemAvailabilityForRental(
        prod,
        requestedQty,
        quote.dataRetirada,
        quote.dataDevolucaoPrevista,
        catalog,
        rentals,
        maintenance,
        thirdParty,
        { kits }
      );
      if (report.status !== 'disponivel') {
        warning = `Atenção: "${prod.nome}" está com disponibilidade ${report.status} (${report.availableQty} livre(s) para ${requestedQty} pedida(s)).`;
      }
    }

    const sinalSugeridoCents = Math.round((quote.totalCents * quote.sinalPercent) / 100);
    const createdRental = useRentalsStore.getState().createRental(
      {
        clienteId: quote.clienteId,
        clienteNome: quote.clienteNome,
        clienteTelefone: quote.clienteTelefone,
        clienteDeRisco: false,
        autorizadosResumo: 'Conforme ficha do cliente',
        eventoTipo: quote.eventoTipo,
        convidados: quote.convidados,
        dataRetirada: quote.dataRetirada,
        horaRetirada: '09:00',
        dataEvento: quote.dataEvento,
        horaEvento: '18:00',
        dataDevolucaoPrevista: quote.dataDevolucaoPrevista,
        horaDevolucao: '14:00',
        janelaEntrega: '09:00 às 12:00',
        localEvento: quote.localEvento,
        enderecoEntrega: quote.localEvento,
        equipeResponsavel: 'Equipe A',
        itens: quote.itens.map((i) => ({
          ...i,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        })),
        subtotalCents: quote.subtotalCents,
        descontoCents: quote.descontoCents,
        freteCents: quote.freteCents,
        montagemCents: 0,
        taxaUrgenciaCents: 0,
        caucaoCents: 0,
        cobrancaDanosCents: 0,
        totalCents: quote.totalCents,
        sinalPercent: quote.sinalPercent,
        sinalSugeridoCents,
        valorPagoCents: 0,
        saldoCents: quote.totalCents,
        vencimentoSaldo: quote.dataRetirada,
        status: 'aguardando_sinal',
        statusPagamento: 'pendente',
        contratoAssinado: false,
        pagamentos: [],
      },
      actorName
    );

    set((state) => {
      const quotes = state.quotes.map((q) =>
        q.id === quoteId
          ? {
              ...q,
              status: 'convertido' as const,
              rentalConvertidaId: createdRental.id,
              rentalConvertidaNumero: createdRental.numero,
              atualizadoEm: todayLocal(),
            }
          : q
      );
      saveQuotes(quotes);
      return { quotes };
    });

    return { ok: true, rentalNumero: createdRental.numero, warning };
  },

  resetDemoQuotes: () => {
    saveQuotes(DEFAULT_QUOTES);
    set({ quotes: DEFAULT_QUOTES });
  },
}));
