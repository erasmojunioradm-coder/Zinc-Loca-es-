import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO } from '../src/modules/acesso/defaults';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import type { RentalContract } from '../src/modules/locacao/types';
import {
  applyCustomStopOrder,
  buildDriverWhatsAppMessage,
  buildGoogleMapsLink,
  buildManifestHtml,
  buildStopsForDate,
  computeRouteLoadStats,
  consolidateDeliveryLoad,
} from '../src/modules/logistica/logisticsEngine';
import {
  DEFAULT_VEHICLES,
  LOGISTICS_STORAGE_KEY,
  useLogisticsStore,
} from '../src/modules/logistica/logisticsStore';

function makeRental(patch: Partial<RentalContract>): RentalContract {
  const base = DEFAULT_RENTALS[0];
  return {
    ...base,
    id: patch.id ?? 'loc-t1',
    numero: patch.numero ?? 'LOC-2026-9001',
    status: patch.status ?? 'confirmada',
    dataRetirada: patch.dataRetirada ?? '2026-12-20',
    dataDevolucaoPrevista: patch.dataDevolucaoPrevista ?? '2026-12-22',
    horaRetirada: patch.horaRetirada ?? '09:00',
    horaDevolucao: patch.horaDevolucao ?? '10:00',
    janelaEntrega: patch.janelaEntrega ?? '09:00 - 11:00',
    clienteNome: patch.clienteNome ?? 'Cliente Teste',
    clienteTelefone: patch.clienteTelefone ?? '(11) 99999-0000',
    localEvento: patch.localEvento ?? 'Salão Central',
    enderecoEntrega: patch.enderecoEntrega ?? 'Av. Paulista, 1000',
    itens: patch.itens ?? [
      {
        ...base.itens[0],
        productId: 'prod-known',
        codigo: 'MES-01',
        nome: 'Mesa Redonda',
        quantidade: 2,
      },
      {
        ...base.itens[0],
        productId: 'prod-unknown',
        codigo: 'CAD-01',
        nome: 'Cadeira Tiffany',
        quantidade: 10,
      },
    ],
    ...patch,
  };
}

describe('Módulo Rotas & Romaneio de Entregas/Coletas (Prompt 27)', () => {
  it('filtra entregas, coletas, atrasadas e ignora canceladas/rascunhos estimando peso', () => {
    const catalog = [
      {
        ...DEFAULT_CATALOG_ITEMS[0],
        id: 'prod-known',
        pesoKg: 10,
      },
    ];

    const rentals: RentalContract[] = [
      makeRental({
        id: 'r-entrega',
        numero: 'LOC-ENT',
        status: 'confirmada',
        dataRetirada: '2026-12-20',
        dataDevolucaoPrevista: '2026-12-25',
      }),
      makeRental({
        id: 'r-coleta-atrasada',
        numero: 'LOC-ATR',
        status: 'aguardando_devolucao',
        dataRetirada: '2026-12-10',
        dataDevolucaoPrevista: '2026-12-18',
      }),
      makeRental({
        id: 'r-semana',
        numero: 'LOC-SEM',
        status: 'confirmada',
        dataRetirada: '2026-12-23',
        dataDevolucaoPrevista: '2026-12-28',
      }),
      makeRental({
        id: 'r-cancelada',
        numero: 'LOC-CANC',
        status: 'cancelada',
        dataRetirada: '2026-12-20',
      }),
      makeRental({
        id: 'r-rascunho',
        numero: 'LOC-RASC',
        status: 'rascunho',
        dataRetirada: '2026-12-20',
      }),
    ];

    const stopsToday = buildStopsForDate({
      rentals,
      catalog,
      targetDate: '2026-12-20',
      todayIso: '2026-12-20',
    });

    expect(stopsToday.map((s) => s.id)).toEqual(['r-coleta-atrasada-coleta', 'r-entrega-entrega']);
    expect(stopsToday[0].atrasada).toBe(true);
    expect(stopsToday[1].atrasada).toBe(false);
    // 2 * 10kg + 10 * 2.5kg fallback = 45kg
    expect(stopsToday[1].pesoEstimadoKg).toBe(45);
    expect(stopsToday[1].totalPecas).toBe(12);

    const stopsWeek = buildStopsForDate({
      rentals,
      catalog,
      targetDate: '2026-12-20',
      includeWeek: true,
      weekEndDate: '2026-12-26',
      todayIso: '2026-12-20',
    });

    expect(stopsWeek.some((s) => s.id === 'r-semana-entrega')).toBe(true);
    expect(stopsWeek.some((s) => s.id === 'r-entrega-coleta')).toBe(true);
    expect(stopsWeek.some((s) => s.rentalId === 'r-cancelada')).toBe(false);
    expect(stopsWeek.some((s) => s.rentalId === 'r-rascunho')).toBe(false);
  });

  it('aplica ordenação customizada de paradas de forma determinística', () => {
    const rentals = [
      makeRental({ id: 'r1', dataRetirada: '2026-12-20', janelaEntrega: '08:00' }),
      makeRental({ id: 'r2', dataRetirada: '2026-12-20', janelaEntrega: '09:00' }),
      makeRental({ id: 'r3', dataRetirada: '2026-12-20', janelaEntrega: '10:00' }),
    ];
    const stops = buildStopsForDate({
      rentals,
      catalog: [],
      targetDate: '2026-12-20',
      todayIso: '2026-12-20',
    });
    const reordered = applyCustomStopOrder(stops, ['r3-entrega', 'r1-entrega']);
    expect(reordered.map((s) => s.id)).toEqual(['r3-entrega', 'r1-entrega', 'r2-entrega']);
  });

  it('consolida apenas cargas de entrega (ignorando coletas) e detecta sobrecarga do veículo', () => {
    const rentals = [
      makeRental({
        id: 'r-ent-1',
        dataRetirada: '2026-12-20',
        dataDevolucaoPrevista: '2026-12-25',
        itens: [
          { ...DEFAULT_RENTALS[0].itens[0], productId: 'p1', codigo: 'CAD-1', nome: 'Cadeira', quantidade: 100 },
        ],
      }),
      makeRental({
        id: 'r-ent-2',
        dataRetirada: '2026-12-20',
        dataDevolucaoPrevista: '2026-12-26',
        itens: [
          { ...DEFAULT_RENTALS[0].itens[0], productId: 'p1', codigo: 'CAD-1', nome: 'Cadeira', quantidade: 80 },
          { ...DEFAULT_RENTALS[0].itens[0], productId: 'p2', codigo: 'MES-1', nome: 'Mesa', quantidade: 10 },
        ],
      }),
      makeRental({
        id: 'r-col-1',
        status: 'aguardando_devolucao',
        dataRetirada: '2026-12-10',
        dataDevolucaoPrevista: '2026-12-20',
        itens: [
          { ...DEFAULT_RENTALS[0].itens[0], productId: 'p3', codigo: 'SOF-1', nome: 'Sofá Lounge', quantidade: 5 },
        ],
      }),
    ];

    const stops = buildStopsForDate({
      rentals,
      catalog: [],
      targetDate: '2026-12-20',
      todayIso: '2026-12-20',
    });

    const load = consolidateDeliveryLoad(stops);
    expect(load).toEqual([
      { codigo: 'CAD-1', nome: 'Cadeira', quantidadeTotal: 180 },
      { codigo: 'MES-1', nome: 'Mesa', quantidadeTotal: 10 },
    ]);

    const fiorino = DEFAULT_VEHICLES[0]; // capacidadeKg: 650, maxPecas: 160
    const stats = computeRouteLoadStats(stops, fiorino);
    expect(stats.deliveriesCount).toBe(2);
    expect(stats.pickupsCount).toBe(1);
    expect(stats.deliveryPieces).toBe(190);
    expect(stats.piecesUsagePercent).toBe(119);
    expect(stats.overloaded).toBe(true);
  });

  it('escapa payloads XSS no romaneio HTML e gera roteiro WhatsApp com link Google Maps', () => {
    const rental = makeRental({
      id: 'r-xss',
      clienteNome: 'João <script>alert(1)</script>',
      enderecoEntrega: 'Rua "A" & B, 42',
    });
    const stops = buildStopsForDate({
      rentals: [rental],
      catalog: [],
      targetDate: '2026-12-20',
      todayIso: '2026-12-20',
    });

    const html = buildManifestHtml({
      company: { ...DEFAULT_COMPANY_INFO, nomeFantasia: 'ZiNC <img src=x onerror=alert(2)>' },
      date: '2026-12-20',
      motorista: 'Carlos "B"',
      vehicle: DEFAULT_VEHICLES[1],
      stops,
      consolidated: consolidateDeliveryLoad(stops),
      observacoes: 'Ligar antes & confirmar portão',
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x onerror=alert(2)>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Rua &quot;A&quot; &amp; B, 42');
    expect(html).toContain('Carlos &quot;B&quot;');

    const msg = buildDriverWhatsAppMessage({
      company: DEFAULT_COMPANY_INFO,
      date: '2026-12-20',
      motorista: 'Marcos',
      vehicle: DEFAULT_VEHICLES[0],
      stops,
      observacoes: 'Atenção ao elevador de serviço',
    });

    expect(msg).toContain(rental.clienteTelefone);
    expect(msg).toContain('1. 🚚 ENTREGA');
    expect(msg).toContain(buildGoogleMapsLink(rental.enderecoEntrega));
    expect(msg).toContain('Atenção ao elevador de serviço');
  });

  it('persiste rota, ordem, conclusão e frota no localStorage impedindo excluir o último veículo', () => {
    const storeMap = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => storeMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storeMap.set(k, v);
        },
        removeItem: (k: string) => {
          storeMap.delete(k);
        },
        clear: () => {
          storeMap.clear();
        },
        key: (i: number) => Array.from(storeMap.keys())[i] ?? null,
        get length() {
          return storeMap.size;
        },
      },
    });

    try {
      const store = useLogisticsStore.getState();
      store.updateRouteMeta('2026-12-20', {
        motorista: 'Rafael Silva',
        observacoes: 'Saída às 07h30',
      });
      store.setStopOrder('2026-12-20', ['r2-entrega', 'r1-entrega']);
      store.toggleStopCompleted('2026-12-20', 'r2-entrega');
      store.addVehicle({
        nome: 'Caminhonete Extra',
        placa: 'xyz-9k99',
        capacidadeKg: 1000,
        maxPecas: 250,
        ativo: true,
      });

      const persisted = JSON.parse(storeMap.get(LOGISTICS_STORAGE_KEY) || '{}');
      expect(persisted.routesByDate['2026-12-20'].motorista).toBe('Rafael Silva');
      expect(persisted.routesByDate['2026-12-20'].stopOrder).toEqual(['r2-entrega', 'r1-entrega']);
      expect(persisted.routesByDate['2026-12-20'].completedStopIds).toContain('r2-entrega');
      expect(persisted.vehicles.some((v: { placa: string }) => v.placa === 'XYZ-9K99')).toBe(true);

      // Remove até restar 1 veículo — o último não pode ser removido
      let currentVehicles = useLogisticsStore.getState().vehicles;
      for (const v of [...currentVehicles]) {
        useLogisticsStore.getState().removeVehicle(v.id);
      }
      currentVehicles = useLogisticsStore.getState().vehicles;
      expect(currentVehicles.length).toBe(1);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
