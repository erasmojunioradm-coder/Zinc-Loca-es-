import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  canUseAnyPersistentStorage,
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { createPresetElement } from './salonEngine';
import type { SalonElement, SalonElementKind, SalonLayout } from './types';

export const SALON_STORAGE_KEY = STORAGE_KEYS.salao2d;

interface PersistedSalonState {
  layouts: SalonLayout[];
  activeLayoutId: string;
}

export function createDefaultSalonLayouts(): SalonLayout[] {
  return [
    {
      id: 'salao-demo-1',
      nome: 'Casamento Jardim · 80 convidados',
      localNome: 'Espaço Jardim Imperial',
      eventoTipo: 'Casamento',
      widthM: 14,
      lengthM: 10,
      gridStepM: 0.5,
      targetGuests: 80,
      observacoes: 'Manter corredor central livre com 1,80m até o arco floral.',
      atualizadoEm: todayLocal(),
      demonstracao: true,
      elements: [
        {
          id: 'el-ent',
          kind: 'entrada',
          label: 'Entrada Principal',
          shape: 'rect',
          xM: 5.8,
          yM: 0,
          widthM: 2.4,
          heightM: 0.45,
          rotationDeg: 0,
          seats: 0,
          color: '#047857',
        },
        {
          id: 'el-arco',
          kind: 'arco_floral',
          label: 'Arco Floral Cerimônia',
          shape: 'rect',
          xM: 5.4,
          yM: 0.9,
          widthM: 3.2,
          heightM: 0.6,
          rotationDeg: 0,
          seats: 0,
          color: '#BE185D',
        },
        {
          id: 'el-bolo',
          kind: 'aparador',
          label: 'Mesa do Bolo & Doces',
          shape: 'rect',
          xM: 5.75,
          yM: 1.85,
          widthM: 2.5,
          heightM: 0.9,
          rotationDeg: 0,
          seats: 0,
          color: '#B45309',
        },
        ...Array.from({ length: 10 }, (_, idx) => {
          const row = Math.floor(idx / 5);
          const col = idx % 5;
          const xM = 1.0 + col * 2.6;
          const yM = 3.2 + row * 2.3;
          return {
            id: `el-mesa-${idx + 1}`,
            kind: 'mesa_redonda' as SalonElementKind,
            label: `Mesa ${idx + 1}`,
            shape: 'circle' as const,
            xM,
            yM,
            widthM: 1.6,
            heightM: 1.6,
            rotationDeg: 0,
            seats: 8,
            color: '#163BB8',
          };
        }),
        {
          id: 'el-pista',
          kind: 'pista_danca',
          label: 'Pista de Dança',
          shape: 'rect',
          xM: 0.8,
          yM: 7.75,
          widthM: 3.6,
          heightM: 1.95,
          rotationDeg: 0,
          seats: 0,
          color: '#0E7490',
        },
        {
          id: 'el-buffet',
          kind: 'buffet',
          label: 'Ilha de Buffet',
          shape: 'rect',
          xM: 9.6,
          yM: 8.2,
          widthM: 3.4,
          heightM: 1.0,
          rotationDeg: 0,
          seats: 0,
          color: '#15803D',
        },
      ],
    },
  ];
}

function isValidPersistedSalon(val: unknown): val is PersistedSalonState {
  return isPlainObject(val) && Array.isArray(val.layouts) && typeof val.activeLayoutId === 'string';
}

function loadState(): PersistedSalonState {
  const res = safeReadJson(SALON_STORAGE_KEY, isValidPersistedSalon);
  if (res.status === 'ok' && res.value.layouts.length > 0) {
    return res.value;
  }
  const defaults = createDefaultSalonLayouts();
  return {
    layouts: defaults,
    activeLayoutId: defaults[0].id,
  };
}

function saveState(state: PersistedSalonState): void {
  if (!canUseAnyPersistentStorage()) return;
  safeWriteJson(SALON_STORAGE_KEY, state);
}

interface SalonStoreState extends PersistedSalonState {
  setActiveLayout: (layoutId: string) => void;
  createLayout: (input: {
    nome: string;
    localNome?: string;
    eventoTipo?: string;
    widthM: number;
    lengthM: number;
    targetGuests: number;
    rentalId?: string;
    dataEvento?: string;
  }) => SalonLayout;
  updateLayoutMeta: (layoutId: string, patch: Partial<Omit<SalonLayout, 'id' | 'elements'>>) => void;
  deleteLayout: (layoutId: string) => void;
  addElement: (layoutId: string, kind: SalonElementKind, xM?: number, yM?: number) => SalonElement | null;
  updateElement: (layoutId: string, elementId: string, patch: Partial<SalonElement>) => void;
  duplicateElement: (layoutId: string, elementId: string) => SalonElement | null;
  removeElement: (layoutId: string, elementId: string) => void;
  resetDemoSalons: () => void;
}

export const useSalonStore = create<SalonStoreState>((set, get) => {
  const initial = loadState();
  const persist = (layouts: SalonLayout[], activeLayoutId: string) => {
    const next = { layouts, activeLayoutId };
    saveState(next);
    set(next);
  };

  return {
    ...initial,

    setActiveLayout: (layoutId) => {
      const { layouts } = get();
      if (!layouts.some((l) => l.id === layoutId)) return;
      persist(layouts, layoutId);
    },

    createLayout: (input) => {
      const created: SalonLayout = {
        id: `salao-${generateId()}`,
        nome: input.nome.trim() || 'Novo Layout 2D',
        localNome: input.localNome?.trim() || '',
        eventoTipo: input.eventoTipo?.trim() || 'Casamento',
        rentalId: input.rentalId || undefined,
        dataEvento: input.dataEvento || undefined,
        widthM: Math.max(4, Math.min(60, Number(input.widthM) || 12)),
        lengthM: Math.max(4, Math.min(60, Number(input.lengthM) || 10)),
        gridStepM: 0.5,
        targetGuests: Math.max(1, Math.round(input.targetGuests || 60)),
        elements: [createPresetElement('entrada', `el-${generateId()}`, 5, 0)],
        observacoes: '',
        atualizadoEm: todayLocal(),
        demonstracao: false,
      };
      const nextLayouts = [created, ...get().layouts];
      persist(nextLayouts, created.id);
      return created;
    },

    updateLayoutMeta: (layoutId, patch) => {
      const nextLayouts = get().layouts.map((l) =>
        l.id === layoutId
          ? {
              ...l,
              ...patch,
              demonstracao: false,
              atualizadoEm: todayLocal(),
            }
          : l
      );
      persist(nextLayouts, get().activeLayoutId);
    },

    deleteLayout: (layoutId) => {
      const remaining = get().layouts.filter((l) => l.id !== layoutId);
      const nextLayouts = remaining.length > 0 ? remaining : createDefaultSalonLayouts();
      const nextActive =
        nextLayouts.some((l) => l.id === get().activeLayoutId) ? get().activeLayoutId : nextLayouts[0].id;
      persist(nextLayouts, nextActive);
    },

    addElement: (layoutId, kind, xM, yM) => {
      const layout = get().layouts.find((l) => l.id === layoutId);
      if (!layout) return null;
      const offset = (layout.elements.length % 5) * 0.5;
      const created = createPresetElement(
        kind,
        `el-${generateId()}`,
        xM ?? Math.min(layout.widthM - 2, 1 + offset),
        yM ?? Math.min(layout.lengthM - 2, 1 + offset)
      );
      const nextLayouts = get().layouts.map((l) =>
        l.id === layoutId
          ? { ...l, demonstracao: false, atualizadoEm: todayLocal(), elements: [...l.elements, created] }
          : l
      );
      persist(nextLayouts, get().activeLayoutId);
      return created;
    },

    updateElement: (layoutId, elementId, patch) => {
      const nextLayouts = get().layouts.map((l) =>
        l.id === layoutId
          ? {
              ...l,
              demonstracao: false,
              atualizadoEm: todayLocal(),
              elements: l.elements.map((el) => (el.id === elementId ? { ...el, ...patch } : el)),
            }
          : l
      );
      persist(nextLayouts, get().activeLayoutId);
    },

    duplicateElement: (layoutId, elementId) => {
      const layout = get().layouts.find((l) => l.id === layoutId);
      const target = layout?.elements.find((e) => e.id === elementId);
      if (!layout || !target) return null;
      const copy: SalonElement = {
        ...target,
        id: `el-${generateId()}`,
        label: `${target.label} (cópia)`,
        xM: Math.min(Math.max(0, layout.widthM - target.widthM), Number((target.xM + 0.5).toFixed(2))),
        yM: Math.min(Math.max(0, layout.lengthM - target.heightM), Number((target.yM + 0.5).toFixed(2))),
        locked: false,
      };
      const nextLayouts = get().layouts.map((l) =>
        l.id === layoutId
          ? { ...l, demonstracao: false, atualizadoEm: todayLocal(), elements: [...l.elements, copy] }
          : l
      );
      persist(nextLayouts, get().activeLayoutId);
      return copy;
    },

    removeElement: (layoutId, elementId) => {
      const nextLayouts = get().layouts.map((l) =>
        l.id === layoutId
          ? {
              ...l,
              demonstracao: false,
              atualizadoEm: todayLocal(),
              elements: l.elements.filter((el) => el.id !== elementId),
            }
          : l
      );
      persist(nextLayouts, get().activeLayoutId);
    },

    resetDemoSalons: () => {
      const defaults = createDefaultSalonLayouts();
      persist(defaults, defaults[0].id);
    },
  };
});

registerStoreRehydrator(SALON_STORAGE_KEY, () => {
  useSalonStore.setState(loadState());
});
