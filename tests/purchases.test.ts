import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO } from '../src/modules/acesso/defaults';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';
import {
  buildPurchaseOrderHtml,
  buildPurchaseOrdersCsv,
  buildSupplierWhatsAppMessage,
  computeOrderReceiptProgress,
  computeOrderTotalCents,
  computeRestockSuggestions,
} from '../src/modules/compras/purchaseEngine';
import { PURCHASES_STORAGE_KEY, usePurchaseStore } from '../src/modules/compras/purchaseStore';
import type { PurchaseOrder } from '../src/modules/compras/types';

describe('Módulo Compras & Reposição de Estoque (Prompt 29)', () => {
  it('calcula sugestões priorizadas de reposição por estoque mínimo, demanda perdida e manutenção', () => {
    const base = DEFAULT_CATALOG_ITEMS[0];
    const catalog = [
      { ...base, id: 'p-critico', codigo: 'CAD-1', nome: 'Cadeira Zerada', tipo: 'locacao' as const, status: 'ativo' as const, estoqueTotal: 0, estoqueMinimo: 20, custoCompraCents: 10000 },
      { ...base, id: 'p-baixo', codigo: 'MES-1', nome: 'Mesa Abaixo', tipo: 'locacao' as const, status: 'ativo' as const, estoqueTotal: 5, estoqueMinimo: 10, custoCompraCents: 20000 },
      { ...base, id: 'p-ok', codigo: 'TOA-1', nome: 'Toalha OK', tipo: 'locacao' as const, status: 'ativo' as const, estoqueTotal: 50, estoqueMinimo: 10, custoCompraCents: 5000 },
      { ...base, id: 'p-serv', codigo: 'SRV-1', nome: 'Montagem', tipo: 'servico' as const, status: 'ativo' as const, estoqueTotal: 0, estoqueMinimo: 10, custoCompraCents: 0 },
    ];

    const suggestions = computeRestockSuggestions({
      catalog,
      lostDemands: [
        { id: 'ld1', data: '2026-12-19', productId: 'p-baixo', produtoNome: 'Mesa Abaixo', quantidadeFaltante: 3, observacao: 'Faltou' },
      ],
      maintenanceOrders: [
        {
          id: 'm1',
          codigo: 'MAN-1',
          productId: 'p-critico',
          produtoNome: 'Cadeira Zerada',
          quantidade: 4,
          tipo: 'conserto',
          responsavel: 'Equipe',
          prazo: '2026-12-22',
          custoCents: 0,
          status: 'em_andamento',
          observacao: '',
          criadoEm: '2026-12-20',
        },
      ],
    });

    expect(suggestions.length).toBe(2);
    expect(suggestions[0].prioridade).toBe('alta');
    expect(suggestions[1].prioridade).toBe('alta');
    const crit = suggestions.find((s) => s.productId === 'p-critico')!;
    expect(crit.quantidadeSugerida).toBe(22); // 20 déficit + ceil(4/2)
    const baixo = suggestions.find((s) => s.productId === 'p-baixo')!;
    expect(baixo.quantidadeSugerida).toBe(8); // 5 déficit + 3 demanda perdida
  });

  it('calcula total em centavos e progresso de recebimento parcial/total sem valores negativos', () => {
    const total = computeOrderTotalCents(
      [
        { quantidade: 10, custoUnitarioCents: 1500 },
        { quantidade: 2, custoUnitarioCents: 5000 },
      ],
      2000,
      1000
    );
    expect(total).toBe(26000);

    const floorZero = computeOrderTotalCents([{ quantidade: 1, custoUnitarioCents: 100 }], 0, 5000);
    expect(floorZero).toBe(0);

    const sample: PurchaseOrder = {
      id: 'cmp-1',
      numero: 'CMP-2026-0001',
      supplierNome: 'Forn A',
      supplierTelefone: '(11) 98888-0000',
      status: 'recebido_parcial',
      dataEmissao: '2026-12-20',
      previsaoEntrega: '2026-12-27',
      freteCents: 0,
      descontoCents: 0,
      totalCents: 10000,
      observacoes: '',
      itens: [
        { productId: 'p1', codigo: 'A', nome: 'Item A', quantidade: 10, quantidadeRecebida: 4, custoUnitarioCents: 1000 },
      ],
    };
    const prog = computeOrderReceiptProgress(sample);
    expect(prog.totalOrdered).toBe(10);
    expect(prog.totalReceived).toBe(4);
    expect(prog.percent).toBe(40);
    expect(prog.complete).toBe(false);
  });

  it('escapa payloads XSS no HTML/PDF, neutraliza CSV Injection e formata WhatsApp do fornecedor', () => {
    const order: PurchaseOrder = {
      id: 'cmp-xss',
      numero: '=CMP-2026-0002',
      supplierNome: 'Forn <script>alert(1)</script>',
      supplierTelefone: '(11) 97777-1111',
      status: 'enviado',
      dataEmissao: '2026-12-20',
      previsaoEntrega: '2026-12-27',
      freteCents: 5000,
      descontoCents: 1000,
      totalCents: 14000,
      observacoes: 'Portão lateral & ligar antes',
      itens: [
        { productId: 'p1', codigo: 'C-1', nome: 'Cadeira "Ouro"', quantidade: 5, quantidadeRecebida: 0, custoUnitarioCents: 2000 },
      ],
    };

    const html = buildPurchaseOrderHtml({
      order,
      company: { ...DEFAULT_COMPANY_INFO, nomeFantasia: 'ZiNC <img src=x onerror=alert(2)>' },
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x onerror=alert(2)>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Cadeira &quot;Ouro&quot;');

    const csv = buildPurchaseOrdersCsv([order]);
    expect(csv).toContain("'=CMP-2026-0002");

    const msg = buildSupplierWhatsAppMessage({ order, company: DEFAULT_COMPANY_INFO });
    expect(msg).toContain('5x Cadeira "Ouro"');
    expect(msg).toContain('Portão lateral & ligar antes');
  });

  it('cria, atualiza, recebe parcialmente/totalmente e persiste pedidos em locadecora_compras_v1', () => {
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
      usePurchaseStore.setState({ orders: [], nextSeq: 1 });
      const created = usePurchaseStore.getState().createOrder({
        supplierNome: 'Metalúrgica Festa',
        supplierTelefone: '(11) 96666-0000',
        previsaoEntrega: '2026-12-30',
        freteCents: 1500,
        descontoCents: 500,
        itens: [
          { productId: 'prod-inexistente-test', codigo: 'T-01', nome: 'Item Teste', quantidade: 10, custoUnitarioCents: 1000 },
        ],
      });

      expect(created.numero).toMatch(/^CMP-\d{4}-0001$/);
      expect(created.totalCents).toBe(11000);

      // Recebimento parcial (4 de 10)
      const partial = usePurchaseStore.getState().receiveOrder({
        orderId: created.id,
        receivedByProductId: { 'prod-inexistente-test': 4 },
        createPayable: false,
        actorName: 'Tester',
      });
      expect(partial.updatedOrder?.status).toBe('recebido_parcial');
      expect(partial.totalUnitsEntered).toBe(4);

      // Recebimento do restante (6 de 6)
      const full = usePurchaseStore.getState().receiveOrder({
        orderId: created.id,
        createPayable: false,
        actorName: 'Tester',
      });
      expect(full.updatedOrder?.status).toBe('recebido');
      expect(full.totalUnitsEntered).toBe(6);

      const persisted = JSON.parse(storeMap.get(PURCHASES_STORAGE_KEY) || '{}');
      expect(persisted.orders[0].status).toBe('recebido');
      expect(persisted.nextSeq).toBe(2);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
