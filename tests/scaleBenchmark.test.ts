import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, type NavRouteId } from '../src/design/tokens';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import type { CatalogItem } from '../src/modules/catalogo/types';
import type { Customer } from '../src/modules/clientes/types';
import { checkItemAvailabilityForRental } from '../src/modules/locacao/rentalAvailabilityEngine';
import type { RentalContract } from '../src/modules/locacao/types';
import { computeDashboardSnapshot, runGlobalSearch } from '../src/modules/painel/dashboardEngine';

function buildScaleCatalog(count: number): CatalogItem[] {
  const items: CatalogItem[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    items[i] = {
      id: `prd-scale-${i}`,
      codigo: `ZNC-${String(i).padStart(5, '0')}`,
      nome: i === count - 1 ? 'Cadeira Tiffany Ouro Exclusiva Final' : `Item Decorativo ${i}`,
      categoriaId: 'cat-moveis',
      subcategoriaId: null,
      descricao: '',
      tipo: 'locacao',
      unidade: 'un',
      status: 'ativo',
      temas: ['Casamento'],
      cores: ['Dourado'],
      medidas: '45x45',
      pesoKg: 3,
      tags: [],
      fotos: [],
      valorLocacaoCents: 2500 + (i % 50) * 100,
      precoVendaCents: 0,
      valorReposicaoCents: 15000,
      custoCompraCents: 8000,
      dataCompra: '2026-01-01',
      descontosPorQtd: [],
      sobConsulta: false,
      estoqueTotal: 50,
      estoqueMinimo: 2,
      localDeposito: 'Setor A',
      folgaHigienizacaoHoras: 0,
      naturezaItem: 'duravel',
      toleranciaQuebraPercent: 5,
      variacoes: [],
      controlePorPeca: false,
      unidades: [],
      modoCobrancaServico: 'fixo',
      duracaoHorasPadrao: null,
      valorPorKmCents: 0,
      similaresIds: [],
      movimentacoes: [],
      criadoEm: '2026-01-01T00:00:00.000Z',
      atualizadoEm: '2026-01-01T00:00:00.000Z',
      excluidoEm: null,
      demonstracao: false,
    };
  }
  return items;
}

function buildScaleCustomers(count: number): Customer[] {
  const customers: Customer[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    customers[i] = {
      id: `cli-scale-${i}`,
      codigo: `CLI-${String(i).padStart(5, '0')}`,
      tipo: 'PF',
      nome: i === count - 1 ? 'Juliana Vasconcelos Rara' : `Cliente Escala ${i}`,
      documento: `000.000.${String(i).padStart(5, '0')}-00`,
      rg: '',
      dataNascimento: null,
      telefone: `(11) 9${String(10000000 + i).slice(0, 8)}`,
      email: `cli${i}@teste.local`,
      instagram: '',
      origem: 'Instagram',
      etiquetas: [],
      enderecos: [],
      documentos: [],
      autorizados: [],
      locaisFrequentes: [],
      preferenciasEstilo: '',
      preferenciasCores: '',
      restricoes: '',
      observacoes: '',
      clienteDeRisco: false,
      riscoMotivo: '',
      limiteCreditoCents: 0,
      pendenciasAbertasCents: 0,
      totalGastoCents: 15000,
      locacoesCount: 1,
      ultimaLocacaoData: '2026-12-01',
      historico: [],
      lgpdConsentimento: true,
      lgpdDataConsentimento: '2026-01-01',
      anonimizado: false,
      criadoEm: '2026-01-01T00:00:00.000Z',
      atualizadoEm: '2026-01-01T00:00:00.000Z',
      demonstracao: false,
    };
  }
  return customers;
}

function buildScaleRentals(count: number, productsCount: number): RentalContract[] {
  const rentals: RentalContract[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    // 99% encerradas no histórico e ~500 ativas no mês corrente para refletir produção real de longo prazo
    const isActive = i >= count - 400;
    const prodIdx = i % productsCount;
    const day = 1 + (i % 27);
    const dayStr = String(day).padStart(2, '0');
    const retDayStr = String(Math.max(1, day - 1)).padStart(2, '0');
    const devDayStr = String(Math.min(28, day + 1)).padStart(2, '0');

    rentals[i] = {
      id: `loc-scale-${i}`,
      numero: `LOC-2026-${String(i + 1).padStart(5, '0')}`,
      clienteId: `cli-scale-${i % 20000}`,
      clienteNome: i === count - 1 ? 'Contrato Especial Benchmarking' : `Cliente Escala ${i % 20000}`,
      clienteTelefone: '(11) 99999-0000',
      clienteDeRisco: false,
      autorizadosResumo: 'Titular',
      eventoTipo: 'Aniversário',
      convidados: 50,
      dataRetirada: `2026-12-${retDayStr}`,
      horaRetirada: '09:00',
      dataEvento: `2026-12-${dayStr}`,
      horaEvento: '18:00',
      dataDevolucaoPrevista: `2026-12-${devDayStr}`,
      horaDevolucao: '12:00',
      janelaEntrega: '09:00–12:00',
      localEvento: 'Buffet Central',
      enderecoEntrega: 'Av. Brasil, 500',
      equipeResponsavel: 'Equipe 1',
      itens: [
        {
          id: `li-s-${i}`,
          productId: `prd-scale-${prodIdx}`,
          codigo: `ZNC-${String(prodIdx).padStart(5, '0')}`,
          nome: `Item Decorativo ${prodIdx}`,
          tipo: 'produto',
          quantidade: 1,
          valorUnitarioCents: 2500,
          valorReposicaoCents: 15000,
          checkedOutQty: isActive ? 0 : 1,
          returnedOkQty: isActive ? 0 : 1,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
      subtotalCents: 2500,
      descontoCents: 0,
      freteCents: 0,
      montagemCents: 0,
      taxaUrgenciaCents: 0,
      caucaoCents: 0,
      cobrancaDanosCents: 0,
      totalCents: 2500,
      sinalPercent: 50,
      sinalSugeridoCents: 1250,
      valorPagoCents: isActive ? 1250 : 2500,
      saldoCents: isActive ? 1250 : 0,
      vencimentoSaldo: `2026-12-${dayStr}`,
      status: isActive ? 'confirmada' : 'finalizada',
      statusPagamento: isActive ? 'sinal_pago' : 'pago',
      contratoAssinado: true,
      pagamentos: [],
      historico: [],
      criadoEm: '2026-12-01T10:00:00.000Z',
      atualizadoEm: '2026-12-01T10:00:00.000Z',
      demonstracao: false,
    };
  }
  return rentals;
}

describe('Benchmark automatizado de escala (10.000 produtos / 20.000 clientes / 50.000 locações)', () => {
  const products = buildScaleCatalog(10_000);
  const customers = buildScaleCustomers(20_000);
  const rentals = buildScaleRentals(50_000, products.length);
  const allowedRoutes = new Set<NavRouteId>(NAV_ITEMS.map((i) => i.id));

  it('executa busca global instantânea em 80.000 registros (< 250ms)', () => {
    const t0 = performance.now();
    const hits = runGlobalSearch({
      query: 'Juliana Vasconcelos',
      allowedRoutes,
      navItems: NAV_ITEMS,
      customers,
      rentals,
      quotes: [],
      products,
      kits: [],
    });
    const hitsProduct = runGlobalSearch({
      query: 'Tiffany Ouro Exclusiva Final',
      allowedRoutes,
      navItems: NAV_ITEMS,
      customers,
      rentals,
      quotes: [],
      products,
      kits: [],
    });
    const hitsContract = runGlobalSearch({
      query: 'Contrato Especial Benchmarking',
      allowedRoutes,
      navItems: NAV_ITEMS,
      customers,
      rentals,
      quotes: [],
      products,
      kits: [],
    });
    const elapsedMs = performance.now() - t0;

    expect(hits.some((h) => h.title.includes('Juliana Vasconcelos'))).toBe(true);
    expect(hitsProduct.some((h) => h.title.includes('Tiffany Ouro'))).toBe(true);
    expect(hitsContract.some((h) => h.title.includes('LOC-2026-50000'))).toBe(true);
    expect(elapsedMs).toBeLessThan(250);
  });

  it('verifica disponibilidade de estoque sobre 50.000 locações dentro de limite responsivo (< 250ms)', () => {
    const targetProduct = products[0];
    const t0 = performance.now();
    const report = checkItemAvailabilityForRental(
      targetProduct,
      5,
      '2026-12-20',
      '2026-12-22',
      products,
      rentals,
      [],
      [],
      {
        folgaPreparoHoras: DEFAULT_RENTAL_RULES.folgaPreparoHoras,
        todayIso: '2026-12-19',
      }
    );
    const elapsedMs = performance.now() - t0;

    expect(report.status).toBe('disponivel');
    expect(report.availableQty).toBeGreaterThanOrEqual(5);
    expect(elapsedMs).toBeLessThan(250);
  });

  it('calcula snapshot completo do Painel sobre 10k produtos + 20k clientes + 50k locações sem degradação O(N^2) (< 1500ms)', () => {
    const t0 = performance.now();
    const snapshot = computeDashboardSnapshot({
      rentals,
      quotes: [],
      sales: [],
      customers,
      products,
      kits: [],
      maintenanceOrders: [],
      allocations: [],
      optionHolds: [],
      waitlist: [],
      waQueue: [],
      dailySteps: [],
      cardsByRentalId: {},
      customAgendaEntries: [],
      errors: [],
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
      nowHHMM: '10:00',
    });
    const elapsedMs = performance.now() - t0;

    expect(snapshot.customersCount).toBe(20_000);
    expect(snapshot.activeRentalsCount).toBe(400);
    expect(snapshot.topProducts.length).toBe(5);
    expect(elapsedMs).toBeLessThan(1500);
  });
});
