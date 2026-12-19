import { describe, expect, it, beforeEach } from 'vitest';
import {
  computeKitAvailability,
  computeKitEconomics,
  expandKitToOrderLines,
} from '../src/modules/kits_galeria/kitCalculations';
import { DEFAULT_KITS } from '../src/modules/kits_galeria/defaults';
import { useKitsGalleryStore } from '../src/modules/kits_galeria/kitsGalleryStore';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';

describe('Kits (Tema) e Galeria de fotos (Prompt 6)', () => {
  beforeEach(() => {
    useKitsGalleryStore.getState().resetDemoKitsGallery();
  });

  it('calcula soma dos itens avulsos e economia do kit corretamente', () => {
    const kit = DEFAULT_KITS.find((k) => k.id === 'kit-mesa-rustica')!;
    const econ = computeKitEconomics(kit, DEFAULT_CATALOG_ITEMS);
    // 2 mesas (9000) + 16 cadeiras (22400) + 2 toalhas (4400) + 16 sousplats (7200) + 1 rechaud (4800) = 47800
    expect(econ.separateTotalCents).toBe(47800);
    expect(econ.kitPriceCents).toBe(38900);
    expect(econ.savingsCents).toBe(8900);
    expect(econ.savingsPercent).toBeGreaterThan(18);
  });

  it('identifica o item limitante correto na disponibilidade do kit', () => {
    const rustico = DEFAULT_KITS.find((k) => k.id === 'kit-mesa-rustica')!;
    const availRustico = computeKitAvailability(rustico, DEFAULT_CATALOG_ITEMS);
    // Sousplat tem 18 em estoque e o kit pede 16 -> apenas 1 kit disponível
    expect(availRustico.availableKits).toBe(1);
    expect(availRustico.limitingProductId).toBe('prd-sou-001');

    const casamento = DEFAULT_KITS.find((k) => k.id === 'kit-cerimonial-casamento')!;
    const availCasamento = computeKitAvailability(casamento, DEFAULT_CATALOG_ITEMS);
    // Aparador está em manutenção -> 0 kits disponíveis
    expect(availCasamento.availableKits).toBe(0);
    expect(availCasamento.limitingProductId).toBe('prd-apa-001');
  });

  it('expande o kit em linhas de separação respeitando opcionais', () => {
    const kit = DEFAULT_KITS.find((k) => k.id === 'kit-festa-completo')!;
    const withoutOptional = expandKitToOrderLines(kit, 2, DEFAULT_CATALOG_ITEMS);
    expect(withoutOptional.find((l) => l.itemId === 'prd-cad-001')?.quantidadeTotal).toBe(80);
    expect(withoutOptional.find((l) => l.itemId === 'prd-bol-001')).toBeUndefined();
    expect(withoutOptional.find((l) => l.itemId === 'srv-mon-001')?.tipo).toBe('servico');

    const withOptional = expandKitToOrderLines(kit, 2, DEFAULT_CATALOG_ITEMS, ['prd-bol-001']);
    expect(withOptional.find((l) => l.itemId === 'prd-bol-001')?.quantidadeTotal).toBe(4);
  });

  it('duplica kit e adiciona/reordena fotos em um álbum', () => {
    const store = useKitsGalleryStore.getState();
    const copy = store.duplicateKit('kit-festa-completo');
    expect(copy).not.toBeNull();
    expect(copy!.codigo).toBe('KIT-005');

    const album = store.saveAlbum({
      nome: 'Teste Álbum',
      tipo: 'evento',
      tema: 'Rústico',
      clienteNome: 'Ana',
      autorizacaoUsoImagem: true,
      descricao: '',
    });

    const added = store.addPhotosToAlbum(album.id, [
      { nomeArquivo: 'a.jpg', dataUrl: 'data:image/jpeg;base64,a' },
      { nomeArquivo: 'b.jpg', dataUrl: 'data:image/jpeg;base64,b' },
    ]);
    expect(added).toBe(2);

    const inAlbum = useKitsGalleryStore
      .getState()
      .photos.filter((p) => p.albumId === album.id)
      .sort((a, b) => a.ordem - b.ordem);
    expect(inAlbum).toHaveLength(2);

    store.reorderPhotoInAlbum(album.id, inAlbum[1].id, inAlbum[0].id);
    const reordered = useKitsGalleryStore
      .getState()
      .photos.filter((p) => p.albumId === album.id)
      .sort((a, b) => a.ordem - b.ordem);
    expect(reordered[0].id).toBe(inAlbum[1].id);
  });
});
