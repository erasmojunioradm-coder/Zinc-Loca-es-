import { create } from 'zustand';
import { generateId } from '../../shared/utils/codes';
import type { CustomAgendaEntry } from './types';

const STORAGE_KEY = 'zinc_agenda_v1';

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
    responsavel: 'Erasmo Júnior',
    detailText: 'Revisar roteiro de caminhões para semana de festas.',
  },
];

function loadAgenda(): PersistedAgendaState {
  if (canUseStorage()) {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedAgendaState>;
        if (Array.isArray(parsed.customEntries)) {
          return {
            customEntries: parsed.customEntries,
            dailyCapacityLimit: parsed.dailyCapacityLimit ?? 4,
          };
        }
      }
    } catch {
      // Fallback
    }
  }
  return { customEntries: DEFAULT_CUSTOM, dailyCapacityLimit: 4 };
}

function saveAgenda(state: PersistedAgendaState): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Memória
  }
}

export interface AgendaStoreState extends PersistedAgendaState {
  addCustomEntry: (entry: Omit<CustomAgendaEntry, 'id'>) => void;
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
