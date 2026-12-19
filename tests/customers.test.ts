import { describe, expect, it, beforeEach } from 'vitest';
import {
  buildCustomerLgpdExport,
  findDuplicateCustomers,
  getBirthdaysOfMonth,
  getInactiveCustomers,
  mergeCustomerRecords,
} from '../src/modules/clientes/customerUtils';
import { DEFAULT_CUSTOMERS } from '../src/modules/clientes/defaults';
import { useCustomersStore } from '../src/modules/clientes/customersStore';

describe('Clientes (Prompt 8)', () => {
  beforeEach(() => {
    useCustomersStore.getState().resetDemoCustomers();
  });

  it('detecta duplicidade por CPF/CNPJ ou telefone ignorando pontuação', () => {
    const byCpf = findDuplicateCustomers(DEFAULT_CUSTOMERS, { documento: '52998224725' });
    expect(byCpf).toHaveLength(1);
    expect(byCpf[0].codigo).toBe('CLI-001');

    const byPhone = findDuplicateCustomers(DEFAULT_CUSTOMERS, { telefone: '11987651122' });
    expect(byPhone).toHaveLength(1);
    expect(byPhone[0].codigo).toBe('CLI-002');
  });

  it('cria cliente rápido em 5s e mescla duas fichas preservando histórico e totais', () => {
    const store = useCustomersStore.getState();
    const quick = store.quickCreateCustomer('Lucas Duplicado', '(11) 99123-4455');
    expect(quick.codigo).toBe('CLI-005');

    const merged = mergeCustomerRecords(DEFAULT_CUSTOMERS[0], DEFAULT_CUSTOMERS[1]);
    expect(merged.locacoesCount).toBe(9);
    expect(merged.totalGastoCents).toBe(485000 + 720000);
    expect(merged.etiquetas).toContain('Cerimonialista');
    expect(merged.etiquetas).toContain('VIP');
  });

  it('identifica aniversariantes do mês e clientes inativos há mais de 3 meses', () => {
    const decBirthdays = getBirthdaysOfMonth(DEFAULT_CUSTOMERS, 12);
    expect(decBirthdays.map((c) => c.codigo)).toContain('CLI-001');
    expect(decBirthdays.map((c) => c.codigo)).toContain('CLI-002');

    const inactive = getInactiveCustomers(DEFAULT_CUSTOMERS, '2026-12-19', 3);
    expect(inactive.map((c) => c.codigo)).toEqual(['CLI-004']);
  });

  it('exporta dados LGPD e anonimiza titular preservando registro financeiro', () => {
    const exported = buildCustomerLgpdExport(DEFAULT_CUSTOMERS[0]);
    expect(exported).toContain('Art. 18 da LGPD');
    expect(exported).toContain('CLI-001');

    useCustomersStore.getState().anonymizeLgpd('cli-1');
    const updated = useCustomersStore.getState().customers.find((c) => c.id === 'cli-1')!;
    expect(updated.anonimizado).toBe(true);
    expect(updated.documento).toBe('');
    expect(updated.totalGastoCents).toBe(485000); // histórico contábil mantido
  });
});
