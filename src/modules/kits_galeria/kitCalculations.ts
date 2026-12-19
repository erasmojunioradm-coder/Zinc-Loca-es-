import type { CatalogItem } from '../catalogo/types';
import { multiplyCents, roundHalfUp } from '../../shared/utils/money';
import type { ExpandedKitLine, KitAvailability, KitEconomics, ThemeKit } from './types';

/**
 * Calcula preço se alugado separado (soma automática dos itens obrigatórios e serviços),
 * valor opcional separado e economia oferecida no kit.
 */
export function computeKitEconomics(kit: ThemeKit, catalogItems: CatalogItem[]): KitEconomics {
  const byId = new Map(catalogItems.map((i) => [i.id, i]));
  let separateTotalCents = 0;
  let optionalTotalCents = 0;

  for (const entry of kit.itens) {
    const product = byId.get(entry.productId);
    if (!product || entry.quantidade <= 0) continue;
    const subtotal = multiplyCents(product.valorLocacaoCents, entry.quantidade);
    if (entry.obrigatorio) {
      separateTotalCents += subtotal;
    } else {
      optionalTotalCents += subtotal;
    }
  }

  for (const srvId of kit.servicosIds) {
    const service = byId.get(srvId);
    if (!service) continue;
    separateTotalCents += service.valorLocacaoCents;
  }

  const savingsCents = Math.max(0, separateTotalCents - kit.precoKitCents);
  const savingsPercent =
    separateTotalCents > 0
      ? roundHalfUp((savingsCents / separateTotalCents) * 1000) / 10
      : 0;

  return {
    separateTotalCents,
    optionalTotalCents,
    kitPriceCents: kit.precoKitCents,
    savingsCents,
    savingsPercent,
  };
}

/**
 * Disponibilidade do kit = menor disponibilidade entre seus itens obrigatórios.
 * Informa exatamente qual item está limitando a montagem.
 */
export function computeKitAvailability(
  kit: ThemeKit,
  catalogItems: CatalogItem[]
): KitAvailability {
  const byId = new Map(catalogItems.map((i) => [i.id, i]));
  const mandatoryEntries = kit.itens.filter((e) => e.obrigatorio && e.quantidade > 0);

  if (mandatoryEntries.length === 0) {
    return {
      availableKits: 0,
      limitingProductId: null,
      limitingProductName: null,
      limitingStock: 0,
      requiredPerKit: 0,
      reason: 'Nenhum item obrigatório adicionado ao kit.',
    };
  }

  let best: KitAvailability | null = null;

  for (const entry of mandatoryEntries) {
    const product = byId.get(entry.productId);
    if (!product || product.excluidoEm) {
      return {
        availableKits: 0,
        limitingProductId: entry.productId,
        limitingProductName: 'Item removido do catálogo',
        limitingStock: 0,
        requiredPerKit: entry.quantidade,
        reason: 'Um item obrigatório não está mais ativo no catálogo.',
      };
    }
    if (product.tipo === 'servico') continue;

    const usableStock = product.status === 'ativo' ? Math.max(0, product.estoqueTotal) : 0;
    const possibleKits = Math.floor(usableStock / entry.quantidade);

    if (!best || possibleKits < best.availableKits) {
      best = {
        availableKits: possibleKits,
        limitingProductId: product.id,
        limitingProductName: product.nome,
        limitingStock: usableStock,
        requiredPerKit: entry.quantidade,
        reason:
          product.status !== 'ativo'
            ? `${product.nome} está ${product.status === 'manutencao' ? 'em manutenção' : 'inativo'}.`
            : undefined,
      };
    }
  }

  return (
    best ?? {
      availableKits: 0,
      limitingProductId: null,
      limitingProductName: null,
      limitingStock: 0,
      requiredPerKit: 0,
    }
  );
}

/**
 * Expande um kit nos seus itens individuais para separação/saída de estoque,
 * mantendo vínculo com o kit pai (cliente vê 1 linha só; operação vê cada peça).
 */
export function expandKitToOrderLines(
  kit: ThemeKit,
  kitQuantity: number,
  catalogItems: CatalogItem[],
  includeOptionalIds: string[] = []
): ExpandedKitLine[] {
  const qty = Math.max(1, Math.round(kitQuantity));
  const byId = new Map(catalogItems.map((i) => [i.id, i]));
  const optSet = new Set(includeOptionalIds);
  const lines: ExpandedKitLine[] = [];

  for (const entry of kit.itens) {
    if (!entry.obrigatorio && !optSet.has(entry.productId)) continue;
    const product = byId.get(entry.productId);
    if (!product) continue;
    lines.push({
      parentKitId: kit.id,
      parentKitName: kit.nome,
      itemId: product.id,
      codigo: product.codigo,
      nome: product.nome,
      tipo: product.tipo === 'servico' ? 'servico' : 'produto',
      quantidadeTotal: entry.quantidade * qty,
      obrigatorio: entry.obrigatorio,
    });
  }

  for (const srvId of kit.servicosIds) {
    const service = byId.get(srvId);
    if (!service) continue;
    lines.push({
      parentKitId: kit.id,
      parentKitName: kit.nome,
      itemId: service.id,
      codigo: service.codigo,
      nome: service.nome,
      tipo: 'servico',
      quantidadeTotal: qty,
      obrigatorio: true,
    });
  }

  return lines;
}
