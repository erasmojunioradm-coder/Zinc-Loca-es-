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
import type { DailyRoutePlan, FleetVehicle } from './types';

export const LOGISTICS_STORAGE_KEY = STORAGE_KEYS.logistica;

export const DEFAULT_VEHICLES: FleetVehicle[] = [
  { id: 'veh-fiorino', nome: 'Utilitário Leve (Fiorino)', placa: 'ABC-1D23', capacidadeKg: 650, maxPecas: 160, ativo: true },
  { id: 'veh-van', nome: 'Van Furgão Carga', placa: 'DEF-4G56', capacidadeKg: 1400, maxPecas: 350, ativo: true },
  { id: 'veh-caminhao', nome: 'Caminhão Baú 3/4', placa: 'GHI-7J89', capacidadeKg: 3500, maxPecas: 900, ativo: true },
];

interface PersistedLogisticsState {
  vehicles: FleetVehicle[];
  routesByDate: Record<string, DailyRoutePlan>;
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedLogisticsState {
  const res = safeReadJson(LOGISTICS_STORAGE_KEY, (val): val is Partial<PersistedLogisticsState> =>
    isPlainObject(val)
  );
  if (res.status === 'corrupted') {
    return { vehicles: [], routesByDate: {} };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      vehicles:
        Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0
          ? parsed.vehicles
          : [...DEFAULT_VEHICLES],
      routesByDate: isPlainObject(parsed.routesByDate)
        ? (parsed.routesByDate as Record<string, DailyRoutePlan>)
        : {},
    };
  }
  return { vehicles: [...DEFAULT_VEHICLES], routesByDate: {} };
}

function saveState(state: PersistedLogisticsState): void {
  safeWriteJson(LOGISTICS_STORAGE_KEY, state);
}

function ensurePlan(
  map: Record<string, DailyRoutePlan>,
  date: LocalDate,
  defaultVehicleId: string
): DailyRoutePlan {
  return (
    map[date] ?? {
      id: `rt-${date}`,
      data: date,
      vehicleId: defaultVehicleId,
      motorista: '',
      observacoes: '',
      stopOrder: [],
      completedStopIds: [],
    }
  );
}

interface LogisticsStoreState extends PersistedLogisticsState {
  updateRouteMeta: (date: LocalDate, patch: Partial<Pick<DailyRoutePlan, 'vehicleId' | 'motorista' | 'observacoes'>>) => void;
  setStopOrder: (date: LocalDate, order: string[]) => void;
  toggleStopCompleted: (date: LocalDate, stopId: string) => void;
  addVehicle: (v: Omit<FleetVehicle, 'id'>) => void;
  removeVehicle: (id: string) => void;
}

const initial = loadState();

export const useLogisticsStore = create<LogisticsStoreState>((set) => ({
  ...initial,

  updateRouteMeta: (date, patch) =>
    set((s) => {
      const current = ensurePlan(s.routesByDate, date, s.vehicles[0]?.id ?? '');
      const next: PersistedLogisticsState = {
        vehicles: s.vehicles,
        routesByDate: { ...s.routesByDate, [date]: { ...current, ...patch } },
      };
      saveState(next);
      return next;
    }),

  setStopOrder: (date, stopOrder) =>
    set((s) => {
      const current = ensurePlan(s.routesByDate, date, s.vehicles[0]?.id ?? '');
      const next: PersistedLogisticsState = {
        vehicles: s.vehicles,
        routesByDate: { ...s.routesByDate, [date]: { ...current, stopOrder } },
      };
      saveState(next);
      return next;
    }),

  toggleStopCompleted: (date, stopId) =>
    set((s) => {
      const current = ensurePlan(s.routesByDate, date, s.vehicles[0]?.id ?? '');
      const exists = current.completedStopIds.includes(stopId);
      const completedStopIds = exists
        ? current.completedStopIds.filter((id) => id !== stopId)
        : [...current.completedStopIds, stopId];
      const next: PersistedLogisticsState = {
        vehicles: s.vehicles,
        routesByDate: { ...s.routesByDate, [date]: { ...current, completedStopIds } },
      };
      saveState(next);
      return next;
    }),

  addVehicle: (v) =>
    set((s) => {
      const vehicle: FleetVehicle = {
        ...v,
        id: `veh-${generateId().slice(0, 8)}`,
        nome: v.nome.trim() || 'Novo veículo',
        placa: v.placa.trim().toUpperCase(),
        capacidadeKg: Math.max(50, Math.round(v.capacidadeKg || 500)),
        maxPecas: Math.max(10, Math.round(v.maxPecas || 100)),
      };
      const next: PersistedLogisticsState = {
        vehicles: [...s.vehicles, vehicle],
        routesByDate: s.routesByDate,
      };
      saveState(next);
      return next;
    }),

  removeVehicle: (id) =>
    set((s) => {
      if (s.vehicles.length <= 1) return s;
      const next: PersistedLogisticsState = {
        vehicles: s.vehicles.filter((v) => v.id !== id),
        routesByDate: s.routesByDate,
      };
      saveState(next);
      return next;
    }),
}));

registerStoreRehydrator(LOGISTICS_STORAGE_KEY, () => {
  useLogisticsStore.setState(loadState());
});
