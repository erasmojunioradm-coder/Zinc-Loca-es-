import { beforeEach, describe, expect, it } from 'vitest';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';

describe('Orçamentos (Prompt 12)', () => {
  beforeEach(() => {
    useRentalsStore.getState().resetDemoRentals();
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
    useQuotesStore.getState().resetDemoQuotes();
  });

  it('cria orçamento em 3 opções com opção de 24h e converte em locação em 1 clique', () => {
    const holdsBefore = useAdvancedRentalsStore.getState().optionHolds.length;
    const q = useQuotesStore.getState().createQuote({
      clienteId: 'cli-1',
      clienteNome: 'Cliente Orçamento',
      clienteTelefone: '(11) 99999-1111',
      eventoTipo: 'Casamento',
      convidados: 50,
      localEvento: 'Salão Teste',
      dataRetirada: '2027-02-10',
      dataEvento: '2027-02-11',
      dataDevolucaoPrevista: '2027-02-13',
      validadeAte: '2027-01-20',
      atendente: 'Ana',
      itens: [
        {
          id: 'qi-t',
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Cadeira Tiffany Branca',
          tipo: 'produto',
          quantidade: 20,
          valorUnitarioCents: 1400,
          valorReposicaoCents: 18500,
        },
      ],
      freteCents: 10000,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
      holdOption24h: true,
    });

    expect(q.totalCents).toBe(38000);
    expect(q.opcoesProposta).toHaveLength(3);
    expect(useAdvancedRentalsStore.getState().optionHolds.length).toBe(holdsBefore + 1);

    const conv = useQuotesStore.getState().convertQuoteToRental(q.id, 'Ana');
    expect(conv.ok).toBe(true);
    expect(conv.rentalNumero).toMatch(/^LOC-2026-\d{4}$/);

    const afterQuote = useQuotesStore.getState().quotes.find((x) => x.id === q.id)!;
    expect(afterQuote.status).toBe('convertido');
  });
});
