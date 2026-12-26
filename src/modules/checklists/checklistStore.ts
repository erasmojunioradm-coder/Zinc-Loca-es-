import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { DEFAULT_CHECKLIST_TEMPLATES } from './checklistEngine';
import type {
  ChecklistPhaseId,
  ChecklistTemplateItem,
  RentalChecklistProgress,
} from './types';

export const CHECKLISTS_STORAGE_KEY = STORAGE_KEYS.checklists;

interface PersistedChecklistsState {
  templates: ChecklistTemplateItem[];
  progressByRentalId: Record<string, RentalChecklistProgress>;
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedChecklistsState {
  const res = safeReadJson(CHECKLISTS_STORAGE_KEY, (val): val is Partial<PersistedChecklistsState> =>
    isPlainObject(val)
  );
  if (res.status === 'corrupted') {
    return { templates: [], progressByRentalId: {} };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      templates:
        Array.isArray(parsed.templates) && parsed.templates.length > 0
          ? parsed.templates
          : [...DEFAULT_CHECKLIST_TEMPLATES],
      progressByRentalId: isPlainObject(parsed.progressByRentalId)
        ? (parsed.progressByRentalId as Record<string, RentalChecklistProgress>)
        : {},
    };
  }
  return { templates: [...DEFAULT_CHECKLIST_TEMPLATES], progressByRentalId: {} };
}

function saveState(state: PersistedChecklistsState): void {
  safeWriteJson(CHECKLISTS_STORAGE_KEY, state);
}

function ensureProgress(
  map: Record<string, RentalChecklistProgress>,
  rentalId: string
): RentalChecklistProgress {
  return (
    map[rentalId] ?? {
      rentalId,
      checkedIds: [],
      customItems: [],
      observacoes: '',
      atualizadoEm: todayLocal(),
    }
  );
}

interface ChecklistsStoreState extends PersistedChecklistsState {
  toggleItem: (rentalId: string, itemId: string) => void;
  addCustomItem: (rentalId: string, fase: ChecklistPhaseId, texto: string, obrigatorio: boolean) => void;
  removeCustomItem: (rentalId: string, itemId: string) => void;
  setRentalNotes: (rentalId: string, observacoes: string) => void;
  resetRentalChecklist: (rentalId: string) => void;
  addTemplateItem: (fase: ChecklistPhaseId, texto: string, obrigatorio: boolean) => void;
  removeTemplateItem: (id: string) => void;
  resetDefaultTemplates: () => void;
}

const initial = loadState();

export const useChecklistsStore = create<ChecklistsStoreState>((set) => ({
  ...initial,

  toggleItem: (rentalId, itemId) =>
    set((s) => {
      const current = ensureProgress(s.progressByRentalId, rentalId);
      const exists = current.checkedIds.includes(itemId);
      const checkedIds = exists
        ? current.checkedIds.filter((id) => id !== itemId)
        : [...current.checkedIds, itemId];
      const next: PersistedChecklistsState = {
        templates: s.templates,
        progressByRentalId: {
          ...s.progressByRentalId,
          [rentalId]: { ...current, checkedIds, atualizadoEm: todayLocal() },
        },
      };
      saveState(next);
      return next;
    }),

  addCustomItem: (rentalId, fase, texto, obrigatorio) => {
    const clean = texto.trim();
    if (!clean) return;
    set((s) => {
      const current = ensureProgress(s.progressByRentalId, rentalId);
      const customItem = {
        id: `cus-${generateId().slice(0, 8)}`,
        fase,
        texto: clean,
        obrigatorio,
      };
      const next: PersistedChecklistsState = {
        templates: s.templates,
        progressByRentalId: {
          ...s.progressByRentalId,
          [rentalId]: {
            ...current,
            customItems: [...current.customItems, customItem],
            atualizadoEm: todayLocal(),
          },
        },
      };
      saveState(next);
      return next;
    });
  },

  removeCustomItem: (rentalId, itemId) =>
    set((s) => {
      const current = ensureProgress(s.progressByRentalId, rentalId);
      const next: PersistedChecklistsState = {
        templates: s.templates,
        progressByRentalId: {
          ...s.progressByRentalId,
          [rentalId]: {
            ...current,
            customItems: current.customItems.filter((i) => i.id !== itemId),
            checkedIds: current.checkedIds.filter((id) => id !== itemId),
            atualizadoEm: todayLocal(),
          },
        },
      };
      saveState(next);
      return next;
    }),

  setRentalNotes: (rentalId, observacoes) =>
    set((s) => {
      const current = ensureProgress(s.progressByRentalId, rentalId);
      const next: PersistedChecklistsState = {
        templates: s.templates,
        progressByRentalId: {
          ...s.progressByRentalId,
          [rentalId]: { ...current, observacoes, atualizadoEm: todayLocal() },
        },
      };
      saveState(next);
      return next;
    }),

  resetRentalChecklist: (rentalId) =>
    set((s) => {
      const nextMap = { ...s.progressByRentalId };
      delete nextMap[rentalId];
      const next: PersistedChecklistsState = {
        templates: s.templates,
        progressByRentalId: nextMap,
      };
      saveState(next);
      return next;
    }),

  addTemplateItem: (fase, texto, obrigatorio) => {
    const clean = texto.trim();
    if (!clean) return;
    set((s) => {
      const tpl: ChecklistTemplateItem = {
        id: `tpl-${generateId().slice(0, 8)}`,
        fase,
        texto: clean,
        obrigatorio,
      };
      const next: PersistedChecklistsState = {
        templates: [...s.templates, tpl],
        progressByRentalId: s.progressByRentalId,
      };
      saveState(next);
      return next;
    });
  },

  removeTemplateItem: (id) =>
    set((s) => {
      const next: PersistedChecklistsState = {
        templates: s.templates.filter((t) => t.id !== id),
        progressByRentalId: s.progressByRentalId,
      };
      saveState(next);
      return next;
    }),

  resetDefaultTemplates: () =>
    set((s) => {
      const next: PersistedChecklistsState = {
        templates: [...DEFAULT_CHECKLIST_TEMPLATES],
        progressByRentalId: s.progressByRentalId,
      };
      saveState(next);
      return next;
    }),
}));

registerStoreRehydrator(CHECKLISTS_STORAGE_KEY, () => {
  useChecklistsStore.setState(loadState());
});
