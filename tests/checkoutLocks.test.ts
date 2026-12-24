import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import type { RoleId, TeamUser } from '../src/modules/acesso/types';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { RentalOperationsModal } from '../src/modules/locacao/RentalOperationsModal';
import {
  evaluateCheckoutEligibility,
  useRentalsStore,
} from '../src/modules/locacao/rentalsStore';
import type { RentalContract } from '../src/modules/locacao/types';

function setActiveUser(roleId: RoleId) {
  const user: TeamUser = {
    id: `user-${roleId}`,
    nome: `Usuário ${roleId}`,
    email: `${roleId}@zinc.local`,
    telefone: '(11) 99999-0000',
    cargo: roleId,
    papelId: roleId,
    ativo: true,
    comissaoPercent: 0,
    pinPdv: '1234',
    senhaHash: 'hash-test',
    demonstracao: false,
  };
  useAccessStore.setState({
    roles: DEFAULT_ROLES.map((r) => ({
      ...r,
      modules: { ...r.modules },
      sensitive: { ...r.sensitive },
    })),
    users: [user],
    currentUserId: user.id,
    isAuthenticated: true,
    rentalRules: { ...DEFAULT_RENTAL_RULES },
    auditLogs: [],
  });
}

function resetHeadless() {
  setHeadlessTestModeForTests(true);
  useAccessStore.setState({
    roles: DEFAULT_ROLES.map((r) => ({
      ...r,
      modules: { ...r.modules },
      sensitive: { ...r.sensitive },
    })),
    users: [],
    currentUserId: undefined,
    isAuthenticated: false,
    rentalRules: { ...DEFAULT_RENTAL_RULES },
    auditLogs: [],
  });
}

function buildTestRental(overrides: Partial<RentalContract> = {}): RentalContract {
  const base = useRentalsStore.getState().rentals[0];
  return {
    ...base,
    id: 'loc-chk-test',
    numero: 'LOC-2026-8888',
    status: 'pronta',
    totalCents: 100000,
    sinalPercent: 50,
    sinalSugeridoCents: 50000,
    valorPagoCents: 0,
    saldoCents: 100000,
    statusPagamento: 'pendente',
    contratoAssinado: false,
    pagamentos: [],
    historico: [],
    itens: base.itens.map((i) => ({
      ...i,
      checkedOutQty: 0,
      returnedOkQty: 0,
      returnedBrokenQty: 0,
      returnedLostQty: 0,
    })),
    ...overrides,
  };
}

describe('Travas de Saída na Locação (Tarefa 32)', () => {
  beforeEach(() => {
    resetHeadless();
    useCatalogStore.getState().resetDemoCatalog();
    useRentalsStore.getState().resetDemoRentals();
  });

  afterEach(() => {
    resetHeadless();
    setHeadlessTestModeForTests(false);
  });

  it('bloqueia saída regular quando pagamento parcial fica abaixo do sinal mínimo, no store e no modal', () => {
    setActiveUser('atendimento');
    const partialBelowSignal = buildTestRental({
      contratoAssinado: true,
      valorPagoCents: 10000, // R$ 100,00 pago vs R$ 500,00 de sinal mínimo
      saldoCents: 90000,
      statusPagamento: 'parcial',
    });
    useRentalsStore.setState((s) => ({
      rentals: [partialBelowSignal, ...s.rentals],
    }));

    const elig = evaluateCheckoutEligibility(partialBelowSignal);
    expect(elig.contractSigned).toBe(true);
    expect(elig.signalMet).toBe(false);
    expect(elig.requiresException).toBe(true);

    // Tentativa regular no store deve falhar claramente
    expect(() =>
      useRentalsStore
        .getState()
        .performCheckout(partialBelowSignal.id, 'Cliente Teste', false, 'Atendente')
    ).toThrow(/Saída bloqueada.*sinal mínimo não atingido/);

    // Tentativa via advanceStatus('na_rua') também não pode furar a trava
    expect(() =>
      useRentalsStore
        .getState()
        .advanceStatus(partialBelowSignal.id, 'na_rua', 'Atendente')
    ).toThrow(/sinal mínimo não atingido/);

    const updated = useRentalsStore
      .getState()
      .rentals.find((r) => r.id === partialBelowSignal.id)!;
    expect(updated.status).toBe('pronta');

    // No RentalOperationsModal, pagamento parcial abaixo do sinal bloqueia botão e não exibe checkbox para perfil sem permissão
    const modalHtml = renderToStaticMarkup(
      React.createElement(RentalOperationsModal, {
        mode: 'saida',
        rental: partialBelowSignal,
        onClose: () => {},
        onCheckout: () => true,
        onReturn: () => {},
      })
    );
    expect(modalHtml).toContain('sinal mínimo não atingido');
    expect(modalHtml).not.toContain('Autorizo liberação excepcional');
    expect(modalHtml).toContain('não possui permissão');
    expect(modalHtml).toMatch(/disabled=""[^>]*>.*Liberar saída/);
  });

  it('bloqueia saída regular quando contrato não está assinado mesmo com 100% pago', () => {
    setActiveUser('atendimento');
    const paidUnsigned = buildTestRental({
      contratoAssinado: false,
      valorPagoCents: 100000,
      saldoCents: 0,
      statusPagamento: 'pago',
    });
    useRentalsStore.setState((s) => ({
      rentals: [paidUnsigned, ...s.rentals],
    }));

    const elig = evaluateCheckoutEligibility(paidUnsigned);
    expect(elig.signalMet).toBe(true);
    expect(elig.contractSigned).toBe(false);
    expect(elig.requiresException).toBe(true);

    expect(() =>
      useRentalsStore
        .getState()
        .performCheckout(paidUnsigned.id, 'Cliente', false, 'Atendente')
    ).toThrow(/contrato ainda não assinado/);
  });

  it('exige permissão liberarRetiradaSemSinal para exceção e audita quando autorizado', () => {
    const blockedRental = buildTestRental({
      contratoAssinado: false,
      valorPagoCents: 10000,
      saldoCents: 90000,
      statusPagamento: 'parcial',
    });
    useRentalsStore.setState((s) => ({
      rentals: [blockedRental, ...s.rentals],
    }));

    // 1. Atendimento não tem permissão liberarRetiradaSemSinal
    setActiveUser('atendimento');
    expect(() =>
      useRentalsStore
        .getState()
        .performCheckout(blockedRental.id, 'Portador', true, 'Usuário atendimento')
    ).toThrow(/Permissão negada/);

    const denialLog = useAccessStore
      .getState()
      .auditLogs.find((l) => l.acao.includes('Ação bloqueada: Liberar saída sem sinal'));
    expect(denialLog).toBeTruthy();

    // 2. Operação/Estoquista também não tem permissão liberarRetiradaSemSinal
    setActiveUser('operacao');
    expect(() =>
      useRentalsStore
        .getState()
        .performCheckout(blockedRental.id, 'Portador', true, 'Usuário operacao')
    ).toThrow(/Permissão negada/);

    // 3. Gerente tem permissão: modal mostra checkbox de exceção e checkout registra auditoria
    setActiveUser('gerente');
    const managerModalHtml = renderToStaticMarkup(
      React.createElement(RentalOperationsModal, {
        mode: 'saida',
        rental: blockedRental,
        onClose: () => {},
        onCheckout: () => true,
        onReturn: () => {},
      })
    );
    expect(managerModalHtml).toContain('Autorizo liberação excepcional registrada em auditoria');

    useRentalsStore
      .getState()
      .performCheckout(blockedRental.id, 'Portador Autorizado', true, 'Usuário gerente');

    const released = useRentalsStore
      .getState()
      .rentals.find((r) => r.id === blockedRental.id)!;
    expect(released.status).toBe('na_rua');
    expect(released.historico[0].acao).toBe('Saída liberada com exceção');
    expect(released.historico[0].detalhe).toContain('sinal mínimo não atingido');

    const auditEntry = useAccessStore
      .getState()
      .auditLogs.find((l) => l.acao === 'Liberação excepcional de saída');
    expect(auditEntry).toBeTruthy();
    expect(auditEntry!.detalhe).toContain(blockedRental.numero);
    expect(auditEntry!.detalhe).toContain('Portador Autorizado');
  });

  it('permite saída regular sem exceção quando contrato está assinado e sinal foi atingido', () => {
    setActiveUser('atendimento');
    const regularRental = buildTestRental({
      contratoAssinado: true,
      valorPagoCents: 50000, // exato 50% do sinal
      saldoCents: 50000,
      statusPagamento: 'sinal_pago',
    });
    useRentalsStore.setState((s) => ({
      rentals: [regularRental, ...s.rentals],
    }));

    const modalHtml = renderToStaticMarkup(
      React.createElement(RentalOperationsModal, {
        mode: 'saida',
        rental: regularRental,
        onClose: () => {},
        onCheckout: () => true,
        onReturn: () => {},
      })
    );
    expect(modalHtml).toContain('Assinado ✓');
    expect(modalHtml).toContain('Atingido (R$ 500,00) ✓');
    expect(modalHtml).not.toContain('travas de saída pendentes');

    useRentalsStore
      .getState()
      .performCheckout(regularRental.id, 'Fernanda Cerimonial', false, 'Usuário atendimento');

    const released = useRentalsStore
      .getState()
      .rentals.find((r) => r.id === regularRental.id)!;
    expect(released.status).toBe('na_rua');
    expect(released.historico[0].acao).toBe('Saída / entrega realizada');
    expect(
      useAccessStore
        .getState()
        .auditLogs.some((l) => l.acao === 'Liberação excepcional de saída')
    ).toBe(false);
  });
});
