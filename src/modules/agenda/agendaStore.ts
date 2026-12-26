import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import type { LocalDate } from '../../shared/utils/dates';
import type { CustomAgendaEntry } from './types';

const STORAGE_KEY = STORAGE_KEYS.agenda;

interface PersistedAgendaState {
  customEntries: CustomAgendaEntry[];
  dailyCapacityLimit: number;
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

const DEFAULT_CUSTOM: CustomAgendaEntry[] = [
  {
    id: 'ag-c1',
    date: '2026-12-22',
    time: '09:00',
    title: 'Reunião de montagem Réveillon',
    kind: 'compromisso',
    responsavel: 'Responsável Exemplo',
    detailText: 'Revisar roteiro de caminhões para semana de festas.',
  },
];

function loadAgenda(): PersistedAgendaState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedAgendaState> =>
      isPlainObject(val) && Array.isArray(val.customEntries)
  );
  if (res.status === 'corrupted') {
    return { customEntries: [], dailyCapacityLimit: 4 };
  }
  if (res.status === 'ok') {
    return {
      customEntries: res.value.customEntries ?? [],
      dailyCapacityLimit: res.value.dailyCapacityLimit ?? 4,
    };
  }
  return { customEntries: DEFAULT_CUSTOM, dailyCapacityLimit: 4 };
}

function saveAgenda(state: PersistedAgendaState): void {
  safeWriteJson(STORAGE_KEY, state);
}

export interface AgendaStoreState extends PersistedAgendaState {
  addCustomEntry: (entry: Omit<CustomAgendaEntry, 'id'>) => void;
  updateCustomEntryDate: (id: string, nextDate: LocalDate) => boolean;
  setDailyCapacityLimit: (limit: number) => void;
  resetDemoAgenda: () => void;
}

const initial = loadAgenda();

export const useAgendaStore = create<AgendaStoreState>((set) => ({
  ...initial,

  addCustomEntry: (entry) => {
    set((state) => {
      const next: PersistedAgendaState = {
        ...state,
        customEntries: [{ ...entry, id: `ag-c-${generateId().slice(0, 6)}` }, ...state.customEntries],
      };
      saveAgenda(next);
      return next;
    });
  },

  updateCustomEntryDate: (id, nextDate) => {
    let found = false;
    set((state) => {
      const nextEntries = state.customEntries.map((c) => {
        if (c.id !== id) return c;
        found = true;
        return { ...c, date: nextDate };
      });
      if (!found) return state;
      const next: PersistedAgendaState = {
        ...state,
        customEntries: nextEntries,
      };
      saveAgenda(next);
      return next;
    });
    return found;
  },

  setDailyCapacityLimit: (limit) => {
    set((state) => {
      const next = { ...state, dailyCapacityLimit: Math.max(1, limit) };
      saveAgenda(next);
      return next;
    });
  },

  resetDemoAgenda: () => {
    const fresh = { customEntries: DEFAULT_CUSTOM, dailyCapacityLimit: 4 };
    saveAgenda(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useAgendaStore.setState(loadAgenda());
});
