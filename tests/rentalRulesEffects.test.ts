import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { AdministrationView } from '../src/modules/acesso/AdministrationView';
import { DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';
import { useLoyaltyStore } from '../src/modules/fidelizacao/loyaltyStore';
import type { ThemeKit } from '../src/modules/kits_galeria/types';
import {
  checkItemAvailabilityForRental,
  rentalHasTextileItem,
  resolveProductHygieneHours,
  resolveRentalHygieneHours,
} from '../src/modules/locacao/rentalAvailabilityEngine';
import {
  computeQuantityLockInfo,
  computeSuggestedDepositCents,
} from '../src/modules/locacao/rentalPricing';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';

describe('Tarefa 24 — Efeitos reais das regras da locação e cupons', () => {
  it('calcula caução sugerida corretamente quando caucaoAtiva e caucaoPercent estão configurados', () => {
    expect(
      computeSuggestedDepositCents(100000, { caucaoAtiva: true, caucaoPercent: 20 })
    ).toBe(20000);
    expect(
      computeSuggestedDepositCents(100000, { caucaoAtiva: true, caucaoPercent: 35 })
    ).toBe(35000);
    expect(
      computeSuggestedDepositCents(100000, { caucaoAtiva: false, caucaoPercent: 20 })
    ).toBe(0);
    expect(
      computeSuggestedDepositCents(100000, { caucaoAtiva: true, caucaoPercent: 0 })
    ).toBe(0);
    expect(
      computeSuggestedDepositCents(0, { caucaoAtiva: true, caucaoPercent: 20 })
    ).toBe(0);
  });

  it('exibe os campos de caução automática na tela de Regras da locação', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdministrationView, { onNotify: () => {} })
    );
    expect(html).toContain('Caução automática');
    expect(html).toContain('Caução sugerida (%)');
  });

  it('calcula prazo de fechamento de quantidades sem bloquear operação', () => {
    expect(computeQuantityLockInfo('', 5, '2026-05-01')).toBeNull();
    expect(computeQuantityLockInfo('2026-05-10', 0, '2026-05-01')).toBeNull();
    expect(computeQuantityLockInfo('2026-05-10', -2, '2026-05-01')).toBeNull();

    expect(computeQuantityLockInfo('2026-05-20', 5, '2026-05-10')).toEqual({
      deadlineIso: '2026-05-15',
      daysRemaining: 5,
      state: 'aberta',
    });

    expect(computeQuantityLockInfo('2026-05-17', 5, '2026-05-10')).toEqual({
      deadlineIso: '2026-05-12',
      daysRemaining: 2,
      state: 'urgente',
    });

    expect(computeQuantityLockInfo('2026-05-15', 5, '2026-05-10')).toEqual({
      deadlineIso: '2026-05-10',
      daysRemaining: 0,
      state: 'urgente',
    });

    expect(computeQuantityLockInfo('2026-05-14', 5, '2026-05-10')).toEqual({
      deadlineIso: '2026-05-09',
      daysRemaining: -1,
      state: 'vencida',
    });
  });

  it('aplica folgaHigienizacaoTextilHoras para itens têxteis avulsos ou dentro de kits', () => {
    const baseItem = DEFAULT_CATALOG_ITEMS[0];
    const textileItem = {
      ...baseItem,
      id: 'prod-textil-test',
      naturezaItem: 'textil' as const,
      tipo: 'locacao' as const,
      folgaHigienizacaoHoras: 48,
      estoqueTotal: 10,
    };
    const durableItem = {
      ...baseItem,
      id: 'prod-duravel-test',
      naturezaItem: 'duravel' as const,
      tipo: 'locacao' as const,
      folgaHigienizacaoHoras: 12,
      estoqueTotal: 10,
    };
    const serviceItem = {
      ...baseItem,
      id: 'prod-servico-test',
      naturezaItem: 'duravel' as const,
      tipo: 'servico' as const,
      folgaHigienizacaoHoras: 0,
    };
    const kitWithTextile: ThemeKit = {
      id: 'kit-textil-test',
      codigo: 'KIT-T',
      nome: 'Kit Mesa Têxtil',
      tema: 'Clássico',
      descricao: '',
      precoKitCents: 10000,
      capacidadePessoas: 10,
      capacidadeMesas: 1,
      itens: [{ productId: textileItem.id, quantidade: 2, obrigatorio: true }],
      servicosIds: [],
      fotos: [],
      ativo: true,
      mostrarNaVitrine: false,
      criadoEm: '2026-01-01',
      atualizadoEm: '2026-01-01',
      demonstracao: false,
    };

    const rulesUp = { folgaHigienizacaoLoucaHoras: 24, folgaHigienizacaoTextilHoras: 72 };
    const rulesDown = { folgaHigienizacaoLoucaHoras: 24, folgaHigienizacaoTextilHoras: 12 };
    const catalog = [textileItem, durableItem, serviceItem];

    expect(
      rentalHasTextileItem(
        [{ productId: durableItem.id, tipo: 'produto', quantidade: 1 }],
        catalog,
        [kitWithTextile]
      )
    ).toBe(false);
    expect(
      rentalHasTextileItem(
        [{ productId: kitWithTextile.id, tipo: 'kit', quantidade: 1 }],
        catalog,
        [kitWithTextile]
      )
    ).toBe(true);

    expect(resolveProductHygieneHours(textileItem, rulesUp)).toBe(72);
    expect(resolveProductHygieneHours(textileItem, rulesDown)).toBe(12);
    expect(resolveProductHygieneHours(durableItem, rulesUp)).toBe(12);
    expect(resolveProductHygieneHours(serviceItem, rulesUp)).toBe(0);

    expect(
      resolveRentalHygieneHours(
        [{ productId: durableItem.id, tipo: 'produto', quantidade: 1 }],
        catalog,
        [kitWithTextile],
        rulesUp
      )
    ).toBe(24);
    expect(
      resolveRentalHygieneHours(
        [{ productId: kitWithTextile.id, tipo: 'kit', quantidade: 1 }],
        catalog,
        [kitWithTextile],
        rulesUp
      )
    ).toBe(72);

    const reportTextil72 = checkItemAvailabilityForRental(
      textileItem,
      1,
      '2026-06-10',
      '2026-06-11',
      catalog,
      [],
      [],
      [],
      {
        folgaPreparoHoras: 0,
        folgaHigienizacaoTextilHoras: 72,
        todayIso: '2026-06-01',
      }
    );
    expect(reportTextil72.blockEnd).toBe('2026-06-14');

    const reportExplicitOverride = checkItemAvailabilityForRental(
      textileItem,
      1,
      '2026-06-10',
      '2026-06-11',
      catalog,
      [],
      [],
      [],
      {
        folgaPreparoHoras: 0,
        folgaHigienizacaoHoras: 0,
        folgaHigienizacaoTextilHoras: 72,
        todayIso: '2026-06-01',
      }
    );
    expect(reportExplicitOverride.blockEnd).toBe('2026-06-11');
  });

  it('valida cupom na criação da locação, incrementa uso, respeita limite do perfil e limpa ao duplicar', () => {
    const prevAccess = useAccessStore.getState();
    const prevCoupons = useLoyaltyStore.getState().coupons;
    const prevRentals = useRentalsStore.getState().rentals;

    try {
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
      });
      useRentalsStore.setState({ rentals: [] });
      useLoyaltyStore.setState({
        coupons: [
          {
            id: 'cpn-test-ok',
            codigo: 'FESTA50',
            descricao: 'R$ 50 off',
            tipo: 'valor_fixo',
            valor: 5000,
            valorMinimoCents: 30000,
            limiteUsos: 2,
            usosRealizados: 0,
            validade: '2027-12-31',
            ativo: true,
          },
          {
            id: 'cpn-test-exp',
            codigo: 'VENCIDO',
            descricao: 'Expirado',
            tipo: 'percentual',
            valor: 10,
            valorMinimoCents: 0,
            limiteUsos: 0,
            usosRealizados: 0,
            validade: '2020-01-01',
            ativo: true,
          },
          {
            id: 'cpn-test-off',
            codigo: 'INATIVO',
            descricao: 'Desativado',
            tipo: 'percentual',
            valor: 10,
            valorMinimoCents: 0,
            limiteUsos: 0,
            usosRealizados: 0,
            validade: '2027-12-31',
            ativo: false,
          },
        ],
      });

      const baseRentalInput = (subtotalCents: number, descontoCents: number, cupomCodigo?: string) => ({
        clienteId: 'cli-test',
        clienteNome: 'Cliente Teste',
        clienteTelefone: '(11) 99999-9999',
        clienteDeRisco: false,
        autorizadosResumo: '',
        eventoTipo: 'Aniversário',
        convidados: 50,
        dataRetirada: '2026-08-10',
        horaRetirada: '09:00',
        dataEvento: '2026-08-11',
        horaEvento: '18:00',
        dataDevolucaoPrevista: '2026-08-12',
        horaDevolucao: '14:00',
        janelaEntrega: '09:00 - 12:00',
        localEvento: 'Salão Teste',
        enderecoEntrega: 'Rua Teste, 1',
        equipeResponsavel: 'Equipe A',
        itens: [
          {
            id: 'li-1',
            productId: 'prod-inexistente-no-catalogo',
            codigo: 'TST-1',
            nome: 'Serviço Teste',
            tipo: 'servico' as const,
            quantidade: 1,
            valorUnitarioCents: subtotalCents,
            valorReposicaoCents: 0,
            checkedOutQty: 0,
            returnedOkQty: 0,
            returnedBrokenQty: 0,
            returnedLostQty: 0,
          },
        ],
        subtotalCents,
        descontoCents,
        cupomCodigo,
        freteCents: 0,
        montagemCents: 0,
        taxaUrgenciaCents: 0,
        caucaoCents: 0,
        cobrancaDanosCents: 0,
        totalCents: subtotalCents - descontoCents,
        sinalPercent: 30,
        sinalSugeridoCents: Math.round((subtotalCents - descontoCents) * 0.3),
        valorPagoCents: 0,
        saldoCents: subtotalCents - descontoCents,
        vencimentoSaldo: '2026-08-10',
        status: 'aguardando_sinal' as const,
        statusPagamento: 'pendente' as const,
        contratoAssinado: false,
        pagamentos: [],
      });

      // Rejeita inativo, vencido, inexistente e abaixo do mínimo sem criar locação nem incrementar uso
      expect(() =>
        useRentalsStore.getState().createRental(baseRentalInput(50000, 5000, 'NAOEXISTE'), 'Admin', {
          todayIso: '2026-06-01',
        })
      ).toThrow(/não encontrado/i);
      expect(() =>
        useRentalsStore.getState().createRental(baseRentalInput(50000, 5000, 'INATIVO'), 'Admin', {
          todayIso: '2026-06-01',
        })
      ).toThrow(/inativo/i);
      expect(() =>
        useRentalsStore.getState().createRental(baseRentalInput(50000, 5000, 'VENCIDO'), 'Admin', {
          todayIso: '2026-06-01',
        })
      ).toThrow(/vencido/i);
      expect(() =>
        useRentalsStore.getState().createRental(baseRentalInput(20000, 5000, 'FESTA50'), 'Admin', {
          todayIso: '2026-06-01',
        })
      ).toThrow(/mínimo/i);
      expect(useRentalsStore.getState().rentals).toHaveLength(0);
      expect(useLoyaltyStore.getState().coupons[0].usosRealizados).toBe(0);

      // Respeita maxDescontoPercent do perfil (atendimento = 5%)
      useAccessStore.setState({
        users: [
          {
            id: 'u-atend',
            nome: 'Atendimento',
            email: 'a@zinc.local',
            telefone: '',
            cargo: 'Atendimento',
            papelId: 'atendimento',
            ativo: true,
            comissaoPercent: 0,
            pinPdv: '1234',
            senhaHash: 'h',
            demonstracao: false,
          },
        ],
        currentUserId: 'u-atend',
        isAuthenticated: true,
      });
      expect(() =>
        useRentalsStore.getState().createRental(baseRentalInput(50000, 5000, 'FESTA50'), 'Atendente', {
          todayIso: '2026-06-01',
        })
      ).toThrow();
      expect(useLoyaltyStore.getState().coupons[0].usosRealizados).toBe(0);

      // Como admin, cria locação válida com cupom e incrementa uso
      useAccessStore.setState({
        users: [
          {
            id: 'u-admin',
            nome: 'Admin',
            email: 'adm@zinc.local',
            telefone: '',
            cargo: 'Admin',
            papelId: 'admin',
            ativo: true,
            comissaoPercent: 0,
            pinPdv: '1234',
            senhaHash: 'h',
            demonstracao: false,
          },
        ],
        currentUserId: 'u-admin',
        isAuthenticated: true,
      });

      const created = useRentalsStore
        .getState()
        .createRental(baseRentalInput(50000, 5000, 'festa50'), 'Admin', {
          todayIso: '2026-06-01',
        });
      expect(created.cupomCodigo).toBe('FESTA50');
      expect(created.historico.some((h) => h.acao === 'Cupom aplicado')).toBe(true);
      expect(useLoyaltyStore.getState().coupons[0].usosRealizados).toBe(1);

      // Duplicar não copia o cupom
      const dup = useRentalsStore.getState().duplicateRental(created.id, 'Admin');
      expect(dup?.cupomCodigo).toBeUndefined();

      // Segundo uso atinge o limite; terceiro deve falhar
      useRentalsStore
        .getState()
        .createRental(baseRentalInput(50000, 5000, 'FESTA50'), 'Admin', {
          todayIso: '2026-06-01',
        });
      expect(useLoyaltyStore.getState().coupons[0].usosRealizados).toBe(2);
      expect(() =>
        useRentalsStore.getState().createRental(baseRentalInput(50000, 5000, 'FESTA50'), 'Admin', {
          todayIso: '2026-06-01',
        })
      ).toThrow(/limite/i);
    } finally {
      setHeadlessTestModeForTests(false);
      useAccessStore.setState({
        roles: prevAccess.roles,
        users: prevAccess.users,
        currentUserId: prevAccess.currentUserId,
        isAuthenticated: prevAccess.isAuthenticated,
        rentalRules: prevAccess.rentalRules,
      });
      useLoyaltyStore.setState({ coupons: prevCoupons });
      useRentalsStore.setState({ rentals: prevRentals });
    }
  });
});
