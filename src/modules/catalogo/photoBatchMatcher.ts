import type { BatchPhotoMatchItem, CatalogItem } from './types';
import { generateId } from '../../shared/utils/codes';

/** Normaliza texto para comparação tolerante a acentos, espaços, hífens e underscores. */
export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/i, '') // remove extensão
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Extrai eventual sufixo numérico de ordem no nome do arquivo (ex.: foto-2.jpg -> 2). */
export function extractSuggestedPhotoOrder(filename: string): number {
  const withoutExt = filename.replace(/\.[a-z0-9]{2,5}$/i, '');
  const match = withoutExt.match(/(?:[-_\s]|foto)(\d{1,2})$/i);
  if (!match) return 1;
  const n = Number(match[1]);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/**
 * Vincula uma lista de arquivos de imagem ao catálogo pelo código interno (ex.: CAD-001.jpg)
 * ou pelo nome do produto (ex.: cadeira-tiffany-branca-2.jpg).
 */
export function matchBatchPhotosToProducts(
  files: Array<{ nomeArquivo: string; dataUrl: string }>,
  products: CatalogItem[]
): {
  matched: BatchPhotoMatchItem[];
  unmatchedCount: number;
  productsWithoutPhotos: CatalogItem[];
} {
  const activeProducts = products.filter((p) => !p.excluidoEm);
  const matchedIds = new Set<string>();

  const matched: BatchPhotoMatchItem[] = files.map((file) => {
    const rawNoExt = file.nomeArquivo.replace(/\.[a-z0-9]{2,5}$/i, '');
    const upperNoExt = rawNoExt.toUpperCase();
    const normFile = normalizeForMatch(file.nomeArquivo).replace(/\s+\d{1,2}$/, '').trim();
    const ordemSugerida = extractSuggestedPhotoOrder(file.nomeArquivo);

    // 1) Tenta vincular pelo código interno exato/prefixo (ex.: CAD-001.jpg ou CAD-001-2.jpg)
    const byCode = activeProducts.find((p) => {
      const code = p.codigo.toUpperCase();
      if (!code) return false;
      const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^A-Z0-9])${escaped}($|[^A-Z0-9])`);
      return regex.test(upperNoExt);
    });

    if (byCode) {
      matchedIds.add(byCode.id);
      return {
        photoId: generateId(),
        nomeArquivo: file.nomeArquivo,
        dataUrl: file.dataUrl,
        matchedProductId: byCode.id,
        matchedBy: 'codigo',
        ordemSugerida,
      };
    }

    // 2) Tenta vincular pelo nome normalizado do produto
    const byName = activeProducts
      .map((p) => ({ product: p, normName: normalizeForMatch(p.nome) }))
      .filter((entry) => entry.normName.length >= 3)
      .sort((a, b) => b.normName.length - a.normName.length)
      .find(
        (entry) =>
          normFile === entry.normName ||
          normFile.startsWith(`${entry.normName} `) ||
          entry.normName.startsWith(`${normFile} `)
      );

    if (byName) {
      matchedIds.add(byName.product.id);
      return {
        photoId: generateId(),
        nomeArquivo: file.nomeArquivo,
        dataUrl: file.dataUrl,
        matchedProductId: byName.product.id,
        matchedBy: 'nome',
        ordemSugerida,
      };
    }

    return {
      photoId: generateId(),
      nomeArquivo: file.nomeArquivo,
      dataUrl: file.dataUrl,
      matchedProductId: null,
      matchedBy: 'nenhum',
      ordemSugerida,
    };
  });

  const unmatchedCount = matched.filter((m) => !m.matchedProductId).length;
  const productsWithoutPhotos = activeProducts.filter(
    (p) => p.tipo !== 'servico' && p.fotos.length === 0 && !matchedIds.has(p.id)
  );

  return { matched, unmatchedCount, productsWithoutPhotos };
}
