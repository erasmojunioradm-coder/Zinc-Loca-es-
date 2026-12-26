import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isArrayValue,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId, generateInternalCode } from '../../shared/utils/codes';
import { DEFAULT_CUSTOMERS } from './defaults';
import { mergeCustomerRecords } from './customerUtils';
import type { Customer } from './types';

const STORAGE_KEY = STORAGE_KEYS.clientes;

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadCustomers(): Customer[] {
  const res = safeReadJson(STORAGE_KEY, (val): val is Customer[] => isArrayValue(val));
  if (res.status === 'corrupted') return [];
  if (res.status === 'ok') return res.value;
  return DEFAULT_CUSTOMERS;
}

function persistCustomers(customers: Customer[]): void {
  safeWriteJson(STORAGE_KEY, customers);
}

function nextCustomerCode(customers: Customer[]): string {
  let max = 0;
  for (const c of customers) {
    if (c.codigo.startsWith('CLI-')) {
      const n = Number(c.codigo.split('-')[1]);
      if (Number.isInteger(n) && n > max) max = n;
    }
  }
  return generateInternalCode('CLI', max + 1).replace(/-0(\d{3})$/, '-$1');
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface CustomersStoreState {
  customers: Customer[];

  quickCreateCustomer: (nome: string, telefone: string) => Customer;
  saveCustomer: (
    input: Omit<Customer, 'id' | 'codigo' | 'criadoEm' | 'atualizadoEm' | 'demonstracao'> & {
      id?: string;
      codigo?: string;
    }
  ) => Customer;
  mergeInto: (primaryId: string, secondaryId: string) => Customer | null;
  anonymizeLgpd: (id: string) => void;
  deleteCustomer: (id: string) => void;
  resetDemoCustomers: () => void;
}

export const useCustomersStore = create<CustomersStoreState>((set, get) => ({
  customers: loadCustomers(),

  quickCreateCustomer: (nome, telefone) => {
    const now = new Date().toISOString();
    const created: Customer = {
      id: `cli-${generateId().slice(0, 8)}`,
      codigo: nextCustomerCode(get().customers),
      tipo: 'PF',
      nome: nome.trim(),
      documento: '',
      rg: '',
      dataNascimento: null,
      telefone: telefone.trim(),
      email: '',
      instagram: '',
      origem: 'WhatsApp',
      etiquetas: [],
      enderecos: [],
      documentos: [
        { id: `doc-${generateId().slice(0, 6)}`, tipo: 'rg_cpf', label: 'RG / CPF do responsável', status: 'pendente' },
        { id: `doc-${generateId().slice(0, 6)}`, tipo: 'comprovante_residencia', label: 'Comprovante de residência', status: 'pendente' },
      ],
      autorizados: [],
      locaisFrequentes: [],
      preferenciasEstilo: '',
      preferenciasCores: '',
      restricoes: '',
      observacoes: 'Cadastro rápido — completar antes da assinatura do contrato.',
      clienteDeRisco: false,
      riscoMotivo: '',
      limiteCreditoCents: 300000,
      pendenciasAbertasCents: 0,
      totalGastoCents: 0,
      locacoesCount: 0,
      ultimaLocacaoData: null,
      historico: [],
      lgpdConsentimento: true,
      lgpdDataConsentimento: todayIso(),
      anonimizado: false,
      criadoEm: now,
      atualizadoEm: now,
      demonstracao: false,
    };

    set((state) => {
      const customers = [created, ...state.customers];
      persistCustomers(customers);
      return { customers };
    });
    return created;
  },

  saveCustomer: (input) => {
    const now = new Date().toISOString();
    const existing = input.id ? get().customers.find((c) => c.id === input.id) : undefined;
    const saved: Customer = {
      ...input,
      id: existing?.id ?? `cli-${generateId().slice(0, 8)}`,
      codigo: existing?.codigo ?? input.codigo ?? nextCustomerCode(get().customers),
      nome: input.nome.trim(),
      criadoEm: existing?.criadoEm ?? now,
      atualizadoEm: now,
      demonstracao: existing?.demonstracao ?? false,
    };
    set((state) => {
      const customers = existing
        ? state.customers.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...state.customers];
      persistCustomers(customers);
      return { customers };
    });
    return saved;
  },

  mergeInto: (primaryId, secondaryId) => {
    const primary = get().customers.find((c) => c.id === primaryId);
    const secondary = get().customers.find((c) => c.id === secondaryId);
    if (!primary || !secondary || primary.id === secondary.id) return null;

    const merged = mergeCustomerRecords(primary, secondary);
    set((state) => {
      const customers = state.customers
        .filter((c) => c.id !== secondaryId)
        .map((c) => (c.id === primaryId ? merged : c));
      persistCustomers(customers);
      return { customers };
    });
    return merged;
  },

  anonymizeLgpd: (id) => {
    const now = new Date().toISOString();
    set((state) => {
      const customers = state.customers.map((c) =>
        c.id !== id
          ? c
          : {
              ...c,
              nome: `Titular Anonimizado (${c.codigo})`,
              documento: '',
              rg: '',
              dataNascimento: null,
              telefone: '',
              email: '',
              instagram: '',
              enderecos: [],
              documentos: [],
              autorizados: [],
              observacoes: 'Dados pessoais anonimizados a pedido do titular (LGPD).',
              anonimizado: true,
              atualizadoEm: now,
            }
      );
      persistCustomers(customers);
      return { customers };
    });
  },

  deleteCustomer: (id) => {
    set((state) => {
      const customers = state.customers.filter((c) => c.id !== id);
      persistCustomers(customers);
      return { customers };
    });
  },

  resetDemoCustomers: () => {
    persistCustomers(DEFAULT_CUSTOMERS);
    set({ customers: DEFAULT_CUSTOMERS });
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useCustomersStore.setState({ customers: loadCustomers() });
});
