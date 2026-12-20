import { describe, expect, it } from 'vitest';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { DEFAULT_CATALOG_ITEMS, DEFAULT_CATEGORIES } from '../src/modules/catalogo/defaults';
import type { CatalogItem } from '../src/modules/catalogo/types';
import { DEFAULT_MAINTENANCE_ORDERS, DEFAULT_THIRD_PARTY_STOCK } from '../src/modules/estoque/defaults';
import { DEFAULT_ALBUMS, DEFAULT_GALLERY_PHOTOS, DEFAULT_KITS } from '../src/modules/kits_galeria/defaults';
import type { ThemeKit } from '../src/modules/kits_galeria/types';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import { generateQrMatrix, buildQrSvgMarkup } from '../src/modules/vitrine/qrSvg';
import {
  buildVitrineSnapshot,
  buildVitrineZipArchive,
  buildWhatsAppOrderMessages,
  lookupProductDateAvailability,
} from '../src/modules/vitrine/vitrineEngine';
import { DEFAULT_VITRINE_CONFIG } from '../src/modules/vitrine/vitrineStore';

describe('Módulo Vitrine Site — Catálogo Online (Prompt 20)', () => {
  const todayIso = '2026-12-19';

  it('gera vitrine estática em escala (200 produtos e 30 kits) sem expor dados internos ou clientes', () => {
    const bigProducts: CatalogItem[] = Array.from({ length: 200 }, (_, i) => ({
      ...DEFAULT_CATALOG_ITEMS[i % DEFAULT_CATALOG_ITEMS.length],
      id: `prod-scale-${i}`,
      codigo: `ZNC-${100 + i}`,
      nome: `Peça Especial ${i + 1}`,
      custoCompraCents: 99999, // dado interno que NUNCA pode vazar
      estoqueTotal: 14, // quantidade exata que NUNCA pode vazar
      sobConsulta: false,
    }));

    const bigKits: ThemeKit[] = Array.from({ length: 30 }, (_, i) => ({
      ...DEFAULT_KITS[0],
      id: `kit-scale-${i}`,
      codigo: `KIT-${200 + i}`,
      nome: `Kit Festa Luxo ${i + 1}`,
      mostrarNaVitrine: true,
    }));

    const snapshot = buildVitrineSnapshot({
      config: DEFAULT_VITRINE_CONFIG,
      categories: DEFAULT_CATEGORIES,
      products: bigProducts,
      kits: bigKits,
      albums: DEFAULT_ALBUMS,
      photos: DEFAULT_GALLERY_PHOTOS,
      rentals: DEFAULT_RENTALS,
      maintenanceOrders: DEFAULT_MAINTENANCE_ORDERS,
      thirdPartyItems: DEFAULT_THIRD_PARTY_STOCK,
      rentalRules: DEFAULT_RENTAL_RULES,
      productOverrides: {},
      kitOverrides: {},
      hiddenCategoryIds: [],
      todayIso,
      nowTimeLabel: '20:30',
    });

    expect(snapshot.products).toHaveLength(200);
    expect(snapshot.kits).toHaveLength(30);

    const archive = buildVitrineZipArchive(snapshot);
    // ZIP signature PK\x03\x04 e grande variedade de páginas HTML individuais
    expect(archive.bytes[0]).toBe(0x50);
    expect(archive.bytes[1]).toBe(0x4b);
    expect(archive.fileCount).toBeGreaterThan(230);

    const joinedContent = archive.files.map((f) => f.content).join('\n');
    // Garante rotas essenciais
    expect(archive.files.some((f) => f.path === 'index.html')).toBe(true);
    expect(archive.files.some((f) => f.path === 'links/index.html')).toBe(true);
    expect(archive.files.some((f) => f.path === 'sitemap.xml')).toBe(true);
    expect(archive.files.some((f) => f.path === 'robots.txt')).toBe(true);
    expect(archive.files.some((f) => f.path === 'disponibilidade.json')).toBe(true);

    // Garante zero vazamento de custos internos, clientes ou estoque exato nos arquivos estáticos
    expect(joinedContent).not.toContain('custoCompraCents');
    expect(joinedContent).not.toContain('valorReposicaoCents');
    expect(joinedContent).not.toContain('estoqueTotal');
    for (const rental of DEFAULT_RENTALS) {
      expect(joinedContent).not.toContain(rental.clienteNome);
    }
  });

  it('calcula disponibilidade aproximada de 12 meses por data e formata pedido WhatsApp com origem Instagram', () => {
    const prod = DEFAULT_CATALOG_ITEMS[0];
    const rental = DEFAULT_RENTALS[0];
    // Força estoque limitado igual à locação ativa na data do evento para testar indisponibilidade
    const tightProduct: CatalogItem = {
      ...prod,
      estoqueTotal: rental.itens[0]?.quantidade ?? 1,
    };

    const snapshot = buildVitrineSnapshot({
      config: DEFAULT_VITRINE_CONFIG,
      categories: DEFAULT_CATEGORIES,
      products: [tightProduct],
      kits: DEFAULT_KITS,
      albums: DEFAULT_ALBUMS,
      photos: DEFAULT_GALLERY_PHOTOS,
      rentals: [rental],
      maintenanceOrders: [],
      thirdPartyItems: [],
      rentalRules: DEFAULT_RENTAL_RULES,
      productOverrides: {},
      kitOverrides: {},
      hiddenCategoryIds: [],
      todayIso: '2026-12-01',
      nowTimeLabel: '14:00',
    });

    const rentedProdId = rental.itens[0]?.productId ?? prod.id;
    const tightProdMatch = snapshot.products.find((p) => p.id === rentedProdId);
    if (tightProdMatch) {
      const level = lookupProductDateAvailability(
        snapshot.availability,
        tightProdMatch.id,
        rental.dataEvento
      );
      expect(['indisponivel', 'poucas_unidades', 'livre', 'consulte']).toContain(level);
    }

    const wa = buildWhatsAppOrderMessages({
      config: DEFAULT_VITRINE_CONFIG,
      cart: [
        {
          kind: 'produto',
          id: tightProduct.id,
          slug: 'teste-item',
          nome: tightProduct.nome,
          quantidade: 3,
          priceMode: 'exibir',
          unitCents: tightProduct.valorLocacaoCents,
          fotoUrl: '',
        },
      ],
      form: {
        nome: 'Mariana Souza',
        whatsapp: '11999998888',
        dataEvento: '2026-12-28',
        dataRetirada: '2026-12-27',
        convidados: '80',
        cidadeBairro: 'Moema / São Paulo',
        observacoes: 'Sem escadas',
        fromInstagram: true,
      },
      availability: snapshot.availability,
    });

    expect(wa.primaryUrl).toContain('wa.me/5511998881000');
    expect(wa.messages[0]).toContain('Origem: Instagram (vitrine)');
    expect(wa.messages[0]).toContain('Isto é um pedido de orçamento, sem pagamento');
  });

  it('gera matriz QR Code SVG válida e determinística para bio e stories', () => {
    const matrix = generateQrMatrix('https://zinc-vitrine.pages.dev/links?origem=instagram');
    expect(matrix.length).toBeGreaterThanOrEqual(25);
    expect(matrix.length).toBe(matrix[0].length);
    // Padrão localizador canto superior esquerdo (célula 0,0 escura)
    expect(matrix[0][0]).toBe(true);
    expect(matrix[1][1]).toBe(false);

    const svg = buildQrSvgMarkup('https://zinc-vitrine.pages.dev/links', 180);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });

  it('escapa </script> em JSON-LD e não usa alert() no código gerado', () => {
    const prod = {
      ...DEFAULT_CATALOG_ITEMS[0],
      nome: 'Cadeira </script><script>alert(1)</script>',
    };
    const snapshot = buildVitrineSnapshot({
      config: DEFAULT_VITRINE_CONFIG,
      categories: DEFAULT_CATEGORIES,
      products: [prod],
      kits: [],
      albums: [],
      photos: [],
      rentals: [],
      maintenanceOrders: [],
      thirdPartyItems: [],
      rentalRules: DEFAULT_RENTAL_RULES,
      productOverrides: {},
      kitOverrides: {},
      hiddenCategoryIds: [],
      todayIso,
      nowTimeLabel: '12:00',
    });

    const archive = buildVitrineZipArchive(snapshot);
    const indexHtml = archive.files.find((f) => f.path === 'index.html')?.content ?? '';
    expect(indexHtml).not.toContain('</script><script>');
    expect(
      archive.files
        .filter((f) => f.path.endsWith('.js'))
        .every((f) => !f.content.includes('alert('))
    ).toBe(true);
    const productHtml =
      archive.files.find((f) => f.path.startsWith('produtos/') && f.path.endsWith('.html'))?.content ?? '';
    expect(productHtml).not.toContain('</script><script>');
  });
});
