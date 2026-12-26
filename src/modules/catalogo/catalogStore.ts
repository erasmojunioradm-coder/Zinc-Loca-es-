import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import type {
  CatalogCategory,
  CatalogItem,
  ProductMovement,
  ProductPhoto,
  ProductUnit,
} from './types';
import { DEFAULT_CATALOG_ITEMS, DEFAULT_CATEGORIES } from './defaults';
import {
  generateAssetQrPayload,
  generateId,
  generateInternalCode,
  generateInternalEan13,
} from '../../shared/utils/codes';
import { multiplyCents, percentageOfCents, roundHalfUp, type Cents } from '../../shared/utils/money';
import { hasSensitivePermission, logPermissionDenial } from '../acesso/permissions';

const STORAGE_KEY = STORAGE_KEYS.catalogo;

interface PersistedCatalogState {
  categories: CatalogCategory[];
  items: CatalogItem[];
  unitSeq: number;
}

function canUseLocalStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadPersisted(): PersistedCatalogState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedCatalogState> =>
      isPlainObject(val) && Array.isArray(val.categories) && Array.isArray(val.items)
  );
  if (res.status === 'corrupted') {
    return { categories: [], items: [], unitSeq: 500 };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      categories: parsed.categories ?? [],
      items: parsed.items ?? [],
      unitSeq: typeof parsed.unitSeq === 'number' ? parsed.unitSeq : 500,
    };
  }
  return {
    categories: DEFAULT_CATEGORIES,
    items: DEFAULT_CATALOG_ITEMS,
    unitSeq: 500,
  };
}

function persist(state: PersistedCatalogState): void {
  safeWriteJson(STORAGE_KEY, state);
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Calcula preço unitário efetivo de locação aplicando melhor desconto por quantidade. */
export function computeEffectiveRentalUnitCents(item: CatalogItem, quantity: number): Cents {
  if (!item.descontosPorQtd.length || quantity <= 0) return item.valorLocacaoCents;
  const eligible = item.descontosPorQtd
    .filter((t) => quantity >= t.minQtd && t.descontoPercent > 0)
    .sort((a, b) => b.descontoPercent - a.descontoPercent)[0];
  if (!eligible) return item.valorLocacaoCents;
  const discount = percentageOfCents(item.valorLocacaoCents, eligible.descontoPercent);
  return Math.max(0, item.valorLocacaoCents - discount);
}

/** Calcula indicadores do topo da tela de Produtos e Serviços. */
export function computeCatalogMetrics(items: CatalogItem[]) {
  const active = items.filter((i) => !i.excluidoEm);
  const totalItems = active.length;
  const patrimonyCents = active.reduce((acc, item) => {
    if (item.tipo === 'servico') return acc;
    return acc + multiplyCents(item.custoCompraCents, Math.max(0, item.estoqueTotal));
  }, 0);
  const inMaintenanceCount = active.filter((i) => i.status === 'manutencao').length;
  const lowStockCount = active.filter(
    (i) => i.tipo !== 'servico' && i.estoqueMinimo > 0 && i.estoqueTotal <= i.estoqueMinimo
  ).length;
  const withoutPhotoCount = active.filter((i) => i.tipo !== 'servico' && i.fotos.length === 0).length;
  const servicesCount = active.filter((i) => i.tipo === 'servico').length;

  return {
    totalItems,
    patrimonyCents,
    inMaintenanceCount,
    lowStockCount,
    withoutPhotoCount,
    servicesCount,
  };
}

/** Sugere próximo código interno com base no prefixo da categoria/tipo e itens existentes. */
export function suggestNextProductCode(
  items: CatalogItem[],
  prefix: string
): string {
  const cleanPrefix = prefix
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3) || 'ITM';

  let maxNum = 0;
  for (const item of items) {
    if (item.codigo.toUpperCase().startsWith(`${cleanPrefix}-`)) {
      const n = Number(item.codigo.split('-')[1]);
      if (Number.isInteger(n) && n > maxNum) maxNum = n;
    }
  }
  return generateInternalCode(cleanPrefix, maxNum + 1).replace(/-0(\d{3})$/, '-$1');
}

export interface CatalogStoreState {
  categories: CatalogCategory[];
  items: CatalogItem[];
  unitSeq: number;

  saveCategory: (cat: Omit<CatalogCategory, 'id' | 'demonstracao'> & { id?: string }) => CatalogCategory;
  deleteCategory: (id: string) => void;

  saveItem: (
    item: Omit<CatalogItem, 'id' | 'criadoEm' | 'atualizadoEm' | 'excluidoEm' | 'demonstracao'> & {
      id?: string;
      demonstracao?: boolean;
    },
    actorName?: string
  ) => CatalogItem;
  duplicateItem: (id: string, actorName?: string) => CatalogItem | null;
  softDeleteItem: (id: string, actorName?: string) => void;

  adjustStock: (
    id: string,
    delta: number,
    motivo: string,
    tipo: ProductMovement['tipo'],
    actorName?: string,
    options?: { systemSource?: 'pdv' | 'devolucao' | 'compra' | 'manutencao' }
  ) => void;

  generateUnitsForProduct: (id: string, count: number) => ProductUnit[];

  attachBatchPhotos: (
    assignments: Array<{ productId: string; dataUrl: string; nomeArquivo: string; ordem: number }>
  ) => number;

  batchUpdateStatus: (ids: string[], status: CatalogItem['status']) => void;
  batchUpdateCategory: (ids: string[], categoriaId: string) => void;
  batchAdjustRentalPricePercent: (ids: string[], percentDelta: number) => void;
  resetDemoCatalog: () => void;
}

const initial = loadPersisted();

export const useCatalogStore = create<CatalogStoreState>((set, get) => ({
  categories: initial.categories,
  items: initial.items,
  unitSeq: initial.unitSeq,

  saveCategory: (input) => {
    const existing = input.id ? get().categories.find((c) => c.id === input.id) : undefined;
    const saved: CatalogCategory = {
      id: existing?.id ?? `cat-${generateId().slice(0, 8)}`,
      nome: input.nome.trim(),
      paiId: input.paiId,
      icone: input.icone,
      cor: input.cor,
      folgaHigienizacaoHoras: Math.max(0, Math.round(input.folgaHigienizacaoHoras)),
      toleranciaQuebraPercent: Math.max(0, Math.min(100, input.toleranciaQuebraPercent)),
      descricao: input.descricao?.trim(),
      demonstracao: existing?.demonstracao ?? false,
    };
    set((state) => {
      const categories = existing
        ? state.categories.map((c) => (c.id === saved.id ? saved : c))
        : [...state.categories, saved];
      persist({ categories, items: state.items, unitSeq: state.unitSeq });
      return { categories };
    });
    return saved;
  },

  deleteCategory: (id) => {
    set((state) => {
      const categories = state.categories.filter((c) => c.id !== id && c.paiId !== id);
      persist({ categories, items: state.items, unitSeq: state.unitSeq });
      return { categories };
    });
  },

  saveItem: (input, actorName = 'Equipe padrão') => {
    const now = new Date().toISOString();
    const existing = input.id ? get().items.find((i) => i.id === input.id) : undefined;
    const category = get().categories.find((c) => c.id === input.categoriaId);
    const fallbackCode = suggestNextProductCode(get().items, category?.nome ?? 'ITM');
    const finalCode = (input.codigo?.trim() || existing?.codigo || fallbackCode).toUpperCase();

    const movement: ProductMovement | null = !existing && input.tipo !== 'servico' && input.estoqueTotal > 0
      ? {
          id: `mv-${generateId().slice(0, 8)}`,
          data: getTodayIsoDate(),
          tipo: 'entrada',
          quantidade: input.estoqueTotal,
          motivo: 'Cadastro inicial no catálogo',
          usuario: actorName,
        }
      : null;

    const baseMovs = Array.isArray(input.movimentacoes) ? input.movimentacoes : (existing?.movimentacoes ?? []);
    const movimentacoes = movement ? [movement, ...baseMovs] : baseMovs;

    const saved: CatalogItem = {
      ...input,
      id: existing?.id ?? `prd-${generateId().slice(0, 8)}`,
      nome: (input.nome || 'Produto sem nome').trim(),
      codigo: finalCode,
      movimentacoes,
      criadoEm: existing?.criadoEm ?? now,
      atualizadoEm: now,
      excluidoEm: existing?.excluidoEm ?? null,
      demonstracao: input.demonstracao ?? existing?.demonstracao ?? false,
    };

    set((state) => {
      const items = existing
        ? state.items.map((i) => (i.id === saved.id ? saved : i))
        : [saved, ...state.items];
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
    return saved;
  },

  duplicateItem: (id, actorName = 'Equipe padrão') => {
    const original = get().items.find((i) => i.id === id);
    if (!original) return null;
    const prefix = original.codigo.split('-')[0] || (original.tipo === 'servico' ? 'SRV' : 'ITM');
    const nextCode = suggestNextProductCode(get().items, prefix);
    const now = new Date().toISOString();
    const copy: CatalogItem = {
      ...original,
      id: `prd-${generateId().slice(0, 8)}`,
      codigo: nextCode,
      nome: `${original.nome} (Cópia)`,
      unidades: [],
      movimentacoes: [
        {
          id: `mv-${generateId().slice(0, 8)}`,
          data: getTodayIsoDate(),
          tipo: 'ajuste',
          quantidade: 0,
          motivo: `Duplicado de ${original.codigo}`,
          usuario: actorName,
        },
      ],
      criadoEm: now,
      atualizadoEm: now,
      excluidoEm: null,
      demonstracao: false,
    };
    set((state) => {
      const items = [copy, ...state.items];
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
    return copy;
  },

  softDeleteItem: (id) => {
    const now = new Date().toISOString();
    set((state) => {
      const items = state.items.map((i) =>
        i.id === id ? { ...i, excluidoEm: now, atualizadoEm: now } : i
      );
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
  },

  adjustStock: (id, delta, motivo, tipo, actorName = 'Equipe padrão', options) => {
    if (!options?.systemSource && !hasSensitivePermission('ajustarEstoque')) {
      logPermissionDenial(
        'Ajuste manual de estoque',
        `Item: ${id} · Quantidade: ${delta} · Usuário: ${actorName}`
      );
      throw new Error(
        'Permissão negada: seu perfil não possui autorização para ajuste manual de estoque (ajustarEstoque).'
      );
    }

    const now = new Date().toISOString();
    set((state) => {
      const items = state.items.map((item) => {
        if (item.id !== id) return item;
        const nextStock = Math.max(0, item.estoqueTotal + Math.round(delta));
        const appliedDelta = nextStock - item.estoqueTotal;
        const movement: ProductMovement = {
          id: `mv-${generateId().slice(0, 8)}`,
          data: getTodayIsoDate(),
          tipo,
          quantidade: appliedDelta,
          motivo: motivo.trim() || 'Ajuste manual de estoque',
          usuario: actorName,
        };
        return {
          ...item,
          estoqueTotal: nextStock,
          movimentacoes: [movement, ...item.movimentacoes],
          atualizadoEm: now,
        };
      });
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
  },

  generateUnitsForProduct: (id, count) => {
    const target = get().items.find((i) => i.id === id);
    if (!target || count <= 0) return [];
    const safeCount = Math.min(200, Math.round(count));
    const existingCount = target.unidades.length;
    let seq = get().unitSeq;

    const newUnits: ProductUnit[] = Array.from({ length: safeCount }, (_, idx) => {
      seq += 1;
      const num = String(existingCount + idx + 1).padStart(2, '0');
      const pat = `${target.codigo}-${num}`;
      return {
        id: `unit-${generateId().slice(0, 8)}`,
        numeroPatrimonio: pat,
        codigoBarras: generateInternalEan13(seq),
        qrPayload: generateAssetQrPayload('unidade', pat),
        status: 'disponivel',
        locacoesCount: 0,
        avariasCount: 0,
        receitaAcumuladaCents: 0,
      };
    });

    set((state) => {
      const items = state.items.map((i) =>
        i.id === id
          ? {
              ...i,
              controlePorPeca: true,
              unidades: [...i.unidades, ...newUnits],
              atualizadoEm: new Date().toISOString(),
            }
          : i
      );
      persist({ categories: state.categories, items, unitSeq: seq });
      return { items, unitSeq: seq };
    });
    return newUnits;
  },

  attachBatchPhotos: (assignments) => {
    if (!assignments.length) return 0;
    let attached = 0;
    const byProduct = new Map<string, ProductPhoto[]>();
    for (const a of assignments) {
      if (!a.productId) continue;
      const list = byProduct.get(a.productId) ?? [];
      list.push({
        id: `ph-${generateId().slice(0, 8)}`,
        dataUrl: a.dataUrl,
        nomeArquivo: a.nomeArquivo,
        ordem: a.ordem,
        marcaDagua: false,
      });
      byProduct.set(a.productId, list);
      attached += 1;
    }

    set((state) => {
      const items = state.items.map((item) => {
        const additions = byProduct.get(item.id);
        if (!additions) return item;
        const merged = [...item.fotos, ...additions].sort((a, b) => a.ordem - b.ordem);
        return {
          ...item,
          fotos: merged.map((p, idx) => ({ ...p, ordem: idx + 1 })),
          atualizadoEm: new Date().toISOString(),
        };
      });
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
    return attached;
  },

  batchUpdateStatus: (ids, status) => {
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    set((state) => {
      const items = state.items.map((item) =>
        idSet.has(item.id) ? { ...item, status, atualizadoEm: now } : item
      );
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
  },

  batchUpdateCategory: (ids, categoriaId) => {
    const idSet = new Set(ids);
    const cat = get().categories.find((c) => c.id === categoriaId);
    const now = new Date().toISOString();
    set((state) => {
      const items = state.items.map((item) =>
        idSet.has(item.id)
          ? {
              ...item,
              categoriaId,
              subcategoriaId: null,
              folgaHigienizacaoHoras: cat?.folgaHigienizacaoHoras ?? item.folgaHigienizacaoHoras,
              toleranciaQuebraPercent: cat?.toleranciaQuebraPercent ?? item.toleranciaQuebraPercent,
              atualizadoEm: now,
            }
          : item
      );
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
  },

  batchAdjustRentalPricePercent: (ids, percentDelta) => {
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    set((state) => {
      const items = state.items.map((item) => {
        if (!idSet.has(item.id)) return item;
        const delta = percentageOfCents(item.valorLocacaoCents, percentDelta);
        const nextPrice = Math.max(0, roundHalfUp(item.valorLocacaoCents + delta));
        return { ...item, valorLocacaoCents: nextPrice, atualizadoEm: now };
      });
      persist({ categories: state.categories, items, unitSeq: state.unitSeq });
      return { items };
    });
  },

  resetDemoCatalog: () => {
    const fresh: PersistedCatalogState = {
      categories: DEFAULT_CATEGORIES,
      items: DEFAULT_CATALOG_ITEMS,
      unitSeq: 500,
    };
    persist(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useCatalogStore.setState(loadPersisted());
});
