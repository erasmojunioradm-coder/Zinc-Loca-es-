import { afterEach, describe, expect, it, beforeEach } from 'vitest';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import {
  computeCatalogMetrics,
  computeEffectiveRentalUnitCents,
  suggestNextProductCode,
  useCatalogStore,
} from '../src/modules/catalogo/catalogStore';
import {
  extractSuggestedPhotoOrder,
  matchBatchPhotosToProducts,
} from '../src/modules/catalogo/photoBatchMatcher';
import { DEFAULT_CATALOG_ITEMS, DEFAULT_CATEGORIES } from '../src/modules/catalogo/defaults';

describe('Catálogo — Produtos e Serviços (Prompt 5)', () => {
  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useCatalogStore.getState().resetDemoCatalog();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('inicia com categorias de fábrica e subcategorias esperadas', () => {
    const roots = DEFAULT_CATEGORIES.filter((c) => !c.paiId).map((c) => c.nome);
    expect(roots).toContain('Mobiliário');
    expect(roots).toContain('Louças e mesa posta');
    expect(roots).toContain('Buffet e serviço');
    expect(roots).toContain('Doces e bolos');
    expect(roots).toContain('Decoração');
    expect(roots).toContain('Kits prontos');
    expect(roots).toContain('Serviços');
  });

  it('calcula desconto por quantidade sobre valor único de locação', () => {
    const chair = DEFAULT_CATALOG_ITEMS.find((i) => i.codigo === 'CAD-001')!;
    expect(computeEffectiveRentalUnitCents(chair, 10)).toBe(1400); // sem desconto
    expect(computeEffectiveRentalUnitCents(chair, 50)).toBe(1330); // -5% sobre R$ 14,00
  });

  it('calcula indicadores de patrimônio, manutenção e estoque baixo corretamente', () => {
    const metrics = computeCatalogMetrics(DEFAULT_CATALOG_ITEMS);
    expect(metrics.totalItems).toBe(DEFAULT_CATALOG_ITEMS.length);
    expect(metrics.inMaintenanceCount).toBe(1);
    expect(metrics.lowStockCount).toBe(2); // Sousplat e Boleira
    expect(metrics.servicesCount).toBe(2);
    expect(metrics.patrimonyCents).toBeGreaterThan(0);
  });

  it('vincula fotos em lote por código interno e por nome normalizado', () => {
    const result = matchBatchPhotosToProducts(
      [
        { nomeArquivo: 'CAD-001.jpg', dataUrl: 'data:image/jpeg;base64,a' },
        { nomeArquivo: 'cadeira-tiffany-transparente-2.png', dataUrl: 'data:image/png;base64,b' },
        { nomeArquivo: 'foto-desconhecida-xyz.jpg', dataUrl: 'data:image/jpeg;base64,c' },
      ],
      DEFAULT_CATALOG_ITEMS
    );

    expect(result.matched[0].matchedBy).toBe('codigo');
    expect(result.matched[0].matchedProductId).toBe('prd-cad-001');
    expect(result.matched[1].matchedBy).toBe('nome');
    expect(result.matched[1].matchedProductId).toBe('prd-cad-002');
    expect(result.matched[1].ordemSugerida).toBe(2);
    expect(result.unmatchedCount).toBe(1);
    expect(extractSuggestedPhotoOrder('mesa-redonda-03.jpg')).toBe(3);
  });

  it('gera código interno sequencial, ajusta estoque com histórico e gera etiquetas EAN-13/QR', () => {
    const store = useCatalogStore.getState();
    const nextCode = suggestNextProductCode(store.items, 'CAD');
    expect(nextCode).toBe('CAD-003');

    store.adjustStock('prd-cad-001', 10, 'Compra extra', 'entrada', 'Teste');
    const updated = useCatalogStore.getState().items.find((i) => i.id === 'prd-cad-001')!;
    expect(updated.estoqueTotal).toBe(170);
    expect(updated.movimentacoes[0].motivo).toBe('Compra extra');

    const createdUnits = store.generateUnitsForProduct('prd-cad-001', 2);
    expect(createdUnits).toHaveLength(2);
    expect(createdUnits[0].codigoBarras).toMatch(/^\d{13}$/);
    expect(createdUnits[0].qrPayload).toContain('ZINC:UNIDADE:CAD-001-');
  });

  it('aplica ações em lote de reajuste percentual de locação', () => {
    const store = useCatalogStore.getState();
    store.batchAdjustRentalPricePercent(['prd-cad-001'], 10);
    const chair = useCatalogStore.getState().items.find((i) => i.id === 'prd-cad-001')!;
    expect(chair.valorLocacaoCents).toBe(1540); // 1400 + 10%
  });
});
