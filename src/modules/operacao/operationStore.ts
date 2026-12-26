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
import type { RentalContract } from '../locacao/types';
import {
  DEFAULT_DAILY_STEPS,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_VEHICLES,
  createDefaultVehicleChecklist,
} from './defaults';
import { deriveInitialStageFromRental } from './operationHelpers';
import type {
  DailyStepRecord,
  DailyStepStatus,
  OperationStageId,
  RentalOperationCardState,
} from './types';

const STORAGE_KEY = STORAGE_KEYS.operacao;

interface PersistedOperationState {
  dailySteps: DailyStepRecord[];
  cardsByRentalId: Record<string, RentalOperationCardState>;
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function nowTimeStamp(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function createCardFromRental(
  rental: RentalContract,
  todayIso = todayLocal()
): RentalOperationCardState {
  const stage = deriveInitialStageFromRental(rental, todayIso);
  const pickedByLine: Record<string, number> = {};
  const checkedByLine: Record<string, number> = {};

  for (const line of rental.itens) {
    if (
      stage !== 'a_separar' &&
      stage !== 'separando'
    ) {
      pickedByLine[line.id] = line.quantidade;
      checkedByLine[line.id] = line.quantidade;
    } else if (stage === 'separando') {
      pickedByLine[line.id] = Math.max(0, Math.floor(line.quantidade / 2));
      checkedByLine[line.id] = 0;
    } else {
      pickedByLine[line.id] = 0;
      checkedByLine[line.id] = 0;
    }
  }

  return {
    rentalId: rental.id,
    stage,
    responsavel: rental.equipeResponsavel || DEFAULT_TEAM_MEMBERS[0],
    motorista: 'Marcos Alves',
    veiculo: DEFAULT_VEHICLES[0],
    separador: 'Carlos Lima',
    conferente: 'Ana Paula',
    conferenciaDuplaAtiva: true,
    pickedByLine,
    checkedByLine,
    missingLines: {},
    vehicleChecklist: createDefaultVehicleChecklist(),
    cargoPhotos: [],
    setupPhotos: [],
    history: [
      {
        id: `oh-${generateId().slice(0, 6)}`,
        at: nowTimeStamp(),
        actor: 'Sistema',
        message: `Cartão iniciado na coluna "${stage}"`,
      },
    ],
  };
}

function loadState(): PersistedOperationState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedOperationState> =>
      isPlainObject(val) && Array.isArray(val.dailySteps) && isPlainObject(val.cardsByRentalId)
  );
  if (res.status === 'corrupted') {
    return { dailySteps: [], cardsByRentalId: {} };
  }
  if (res.status === 'ok') {
    return {
      dailySteps: res.value.dailySteps ?? [],
      cardsByRentalId: res.value.cardsByRentalId ?? {},
    };
  }
  return {
    dailySteps: DEFAULT_DAILY_STEPS,
    cardsByRentalId: {},
  };
}

function saveState(state: PersistedOperationState): void {
  safeWriteJson(STORAGE_KEY, state);
}

export interface OperationStoreState extends PersistedOperationState {
  setStepStatus: (
    stepId: string,
    status: DailyStepStatus,
    justification?: string
  ) => void;
  updateStepMeta: (
    stepId: string,
    patch: Partial<Pick<DailyStepRecord, 'titulo' | 'horario' | 'responsavel' | 'descricao'>>
  ) => void;

  ensureCard: (rental: RentalContract, todayIso?: string) => RentalOperationCardState;
  moveCardStage: (
    rental: RentalContract,
    nextStage: OperationStageId,
    actor: string,
    note?: string
  ) => void;
  assignCardTeam: (
    rental: RentalContract,
    patch: Partial<
      Pick<
        RentalOperationCardState,
        'responsavel' | 'motorista' | 'veiculo' | 'separador' | 'conferente' | 'conferenciaDuplaAtiva'
      >
    >,
    actor: string
  ) => void;

  setPickedQty: (
    rental: RentalContract,
    lineId: string,
    qty: number,
    actor: string
  ) => void;
  setCheckedQty: (rental: RentalContract, lineId: string, qty: number) => void;
  scanCodeForCard: (
    rental: RentalContract,
    code: string,
    actor: string
  ) => { matched: boolean; lineName?: string; newQty?: number };
  markMissingItem: (
    rental: RentalContract,
    lineId: string,
    note: string,
    actor: string
  ) => void;

  toggleVehicleCheck: (rental: RentalContract, checkId: string) => void;
  addCardPhoto: (
    rental: RentalContract,
    kind: 'cargo' | 'setup',
    dataUrl: string,
    actor: string
  ) => void;
  saveDeliveryProof: (
    rental: RentalContract,
    signatureDataUrl: string,
    actualTime: string,
    notes: string,
    actor: string
  ) => void;
  saveCollectionCheck: (
    rental: RentalContract,
    ok: boolean,
    notes: string,
    actor: string
  ) => void;

  resetDemoOperation: () => void;
}

const initial = loadState();

function appendHistory(
  card: RentalOperationCardState,
  actor: string,
  message: string
): RentalOperationCardState {
  return {
    ...card,
    history: [
      { id: `oh-${generateId().slice(0, 6)}`, at: nowTimeStamp(), actor, message },
      ...card.history.slice(0, 39),
    ],
  };
}

export const useOperationStore = create<OperationStoreState>((set, get) => ({
  ...initial,

  setStepStatus: (stepId, status, justification) => {
    set((state) => {
      const stamp = nowTimeStamp();
      const nextSteps = state.dailySteps.map((s) => {
        if (s.id !== stepId) return s;
        return {
          ...s,
          status,
          justificativaPulo: status === 'pulada' ? justification?.trim() || 'Não informada' : undefined,
          iniciadoEm: status === 'em_andamento' ? s.iniciadoEm ?? stamp : s.iniciadoEm,
          concluidoEm: status === 'concluida' ? stamp : status === 'pendente' ? undefined : s.concluidoEm,
        };
      });
      const next = { dailySteps: nextSteps, cardsByRentalId: state.cardsByRentalId };
      saveState(next);
      return next;
    });
  },

  updateStepMeta: (stepId, patch) => {
    set((state) => {
      const nextSteps = state.dailySteps.map((s) => (s.id === stepId ? { ...s, ...patch } : s));
      const next = { dailySteps: nextSteps, cardsByRentalId: state.cardsByRentalId };
      saveState(next);
      return next;
    });
  },

  ensureCard: (rental, todayIso) => {
    const existing = get().cardsByRentalId[rental.id];
    if (existing) return existing;
    const created = createCardFromRental(rental, todayIso);
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: created },
      };
      saveState(next);
      return next;
    });
    return created;
  },

  moveCardStage: (rental, nextStage, actor, note) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const updated = appendHistory(
      { ...current, stage: nextStage },
      actor,
      note ? `Movido para "${nextStage}" — ${note}` : `Movido para "${nextStage}"`
    );
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  assignCardTeam: (rental, patch, actor) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const updated = appendHistory(
      { ...current, ...patch },
      actor,
      'Equipe/veículo atualizado'
    );
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  setPickedQty: (rental, lineId, qty, actor) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const line = rental.itens.find((l) => l.id === lineId);
    const max = line?.quantidade ?? 9999;
    const clamped = Math.max(0, Math.min(max, qty));
    const updated = appendHistory(
      {
        ...current,
        pickedByLine: { ...current.pickedByLine, [lineId]: clamped },
      },
      actor,
      line ? `Separado ${clamped}/${line.quantidade} de ${line.nome}` : 'Quantidade separada atualizada'
    );
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  setCheckedQty: (rental, lineId, qty) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const line = rental.itens.find((l) => l.id === lineId);
    const max = line?.quantidade ?? 9999;
    const clamped = Math.max(0, Math.min(max, qty));
    const updated: RentalOperationCardState = {
      ...current,
      checkedByLine: { ...current.checkedByLine, [lineId]: clamped },
    };
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  scanCodeForCard: (rental, code, actor) => {
    const clean = code.trim().toLowerCase();
    if (!clean) return { matched: false };
    const line = rental.itens.find(
      (l) =>
        l.codigo.toLowerCase() === clean ||
        l.nome.toLowerCase().includes(clean)
    );
    if (!line) return { matched: false };
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const nextQty = Math.min(line.quantidade, (current.pickedByLine[line.id] ?? 0) + 1);
    get().setPickedQty(rental, line.id, nextQty, actor);
    return { matched: true, lineName: line.nome, newQty: nextQty };
  },

  markMissingItem: (rental, lineId, note, actor) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const line = rental.itens.find((l) => l.id === lineId);
    const updated = appendHistory(
      {
        ...current,
        missingLines: { ...current.missingLines, [lineId]: note || 'Item em falta' },
      },
      actor,
      `Falta sinalizada em ${line?.nome ?? lineId}: ${note || 'Item em falta'}`
    );
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  toggleVehicleCheck: (rental, checkId) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const updated: RentalOperationCardState = {
      ...current,
      vehicleChecklist: current.vehicleChecklist.map((c) =>
        c.id === checkId ? { ...c, checked: !c.checked } : c
      ),
    };
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  addCardPhoto: (rental, kind, dataUrl, actor) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const updated = appendHistory(
      {
        ...current,
        cargoPhotos: kind === 'cargo' ? [dataUrl, ...current.cargoPhotos] : current.cargoPhotos,
        setupPhotos: kind === 'setup' ? [dataUrl, ...current.setupPhotos] : current.setupPhotos,
      },
      actor,
      kind === 'cargo' ? 'Foto da carga registrada' : 'Foto da montagem registrada'
    );
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  saveDeliveryProof: (rental, signatureDataUrl, actualTime, notes, actor) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const updated = appendHistory(
      {
        ...current,
        deliverySignature: signatureDataUrl || current.deliverySignature,
        deliveryActualTime: actualTime,
        deliveryNotes: notes,
        stage: 'entregue_montado',
      },
      actor,
      `Entrega registrada às ${actualTime}${signatureDataUrl ? ' (assinada)' : ''}`
    );
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  saveCollectionCheck: (rental, ok, notes, actor) => {
    const current = get().cardsByRentalId[rental.id] ?? createCardFromRental(rental);
    const updated = appendHistory(
      {
        ...current,
        collectionOk: ok,
        collectionNotes: notes,
        stage: ok ? 'coletado' : 'a_conferir',
      },
      actor,
      ok ? 'Coleta rápida sem pendências' : `Coleta com pendência: ${notes}`
    );
    set((state) => {
      const next = {
        dailySteps: state.dailySteps,
        cardsByRentalId: { ...state.cardsByRentalId, [rental.id]: updated },
      };
      saveState(next);
      return next;
    });
  },

  resetDemoOperation: () => {
    const fresh: PersistedOperationState = {
      dailySteps: DEFAULT_DAILY_STEPS,
      cardsByRentalId: {},
    };
    saveState(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useOperationStore.setState(loadState());
});
