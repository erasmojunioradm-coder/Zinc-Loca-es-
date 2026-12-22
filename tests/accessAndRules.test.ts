import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  evaluatePasswordStrength,
  hashPasswordWithSalt,
  verifyPassword,
} from '../src/modules/acesso/crypto';
import {
  canAccessRoute,
  DEFAULT_RENTAL_RULES,
  DEFAULT_ROLES,
} from '../src/modules/acesso/defaults';
import {
  generateRecoveryKey,
  getInactivityTimeoutMs,
  isSessionInactive,
  normalizeInactivityMinutes,
  normalizeRecoveryKey,
} from '../src/modules/acesso/inactivity';
import { ACCESS_STORAGE_KEY, useAccessStore } from '../src/modules/acesso/accessStore';

function createMemoryStorage(initial?: Record<string, string>): Storage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

describe('Acesso, permissões, login real e inatividade (Prompt 4 + Tarefa 21)', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('avalia força de senha e faz hash/verificação com sal', () => {
    expect(evaluatePasswordStrength('123').score).toBeLessThanOrEqual(1);
    expect(evaluatePasswordStrength('Zinc@2026!').score).toBe(4);

    const hash = hashPasswordWithSalt('MinhaSenha@9');
    expect(hash).not.toContain('MinhaSenha@9');
    expect(verifyPassword('MinhaSenha@9', hash)).toBe(true);
    expect(verifyPassword('errada', hash)).toBe(false);
  });

  it('filtra menu corretamente por papel', () => {
    expect(canAccessRoute(DEFAULT_ROLES, 'admin', 'administracao')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'atendimento', 'locacao')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'atendimento', 'financeiro')).toBe(false);
    expect(canAccessRoute(DEFAULT_ROLES, 'atendimento', 'administracao')).toBe(false);
    expect(canAccessRoute(DEFAULT_ROLES, 'motorista', 'etapas')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'motorista', 'pdv')).toBe(false);
  });

  it('impede excluir ou desativar o último Administrador', async () => {
    vi.resetModules();
    const { useAccessStore: freshStore } = await import('../src/modules/acesso/accessStore');
    const setup = freshStore.getState().setupFirstAdmin({
      nome: 'Admin Principal',
      email: 'dono@locadora.com.br',
      password: 'MinhaSenhaUnica@1',
      pinPdv: '4321',
    });
    expect(setup.ok).toBe(true);
    const admin = freshStore.getState().users.find((u) => u.papelId === 'admin')!;
    const delRes = freshStore.getState().deleteUserToTrash(admin.id);
    expect(delRes.ok).toBe(false);
    const toggleRes = freshStore.getState().toggleUserActive(admin.id);
    expect(toggleRes.ok).toBe(false);
  });

  it('bloqueia login após 5 tentativas incorretas', () => {
    useAccessStore.setState({ failedAttempts: 0, lockedUntilMs: 0 });
    for (let i = 0; i < 4; i++) {
      const r = useAccessStore.getState().attemptLogin('admin@locadora.com.br', 'errada');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('tentativas');
    }
    const fifth = useAccessStore.getState().attemptLogin('admin@locadora.com.br', 'errada');
    expect(fifth.ok).toBe(false);
    expect(fifth.error).toContain('bloqueado');
    // Reset clean for next tests
    useAccessStore.setState({ failedAttempts: 0, lockedUntilMs: 0 });
  });

  it('mantém regras padrão coerentes com valor único e atraso sem diária', () => {
    expect(DEFAULT_RENTAL_RULES.devolucaoModo).toBe('evento_mais_dias');
    expect(DEFAULT_RENTAL_RULES.devolucaoDiasPadrao).toBe(2);
    expect(DEFAULT_RENTAL_RULES.atrasoCarenciaHoras).toBe(4);
    expect(DEFAULT_RENTAL_RULES.diasNaoDevolvida).toBe(7);
  });

  it('guarda registro completo na lixeira ao excluir usuário e restaura de verdade no localStorage', async () => {
    vi.resetModules();
    const { useAccessStore: freshStore } = await import('../src/modules/acesso/accessStore');
    const store = freshStore.getState();
    store.setupFirstAdmin({
      nome: 'Admin Loja',
      email: 'dono.lixeira@locadora.com.br',
      password: 'AdminLixeira@99',
      pinPdv: '1010',
    });

    const created = freshStore.getState().createUser({
      nome: 'Mariana Lixeira',
      email: 'mariana.teste@zinc.com.br',
      telefone: '(11) 99111-2233',
      cargo: 'Atendente Pleno',
      papelId: 'atendimento',
      pinPdv: '7788',
      comissaoPercent: 7,
      senha: 'SenhaTeste@123',
    });
    expect(created.ok).toBe(true);

    const createdUser = freshStore
      .getState()
      .users.find((u) => u.email === 'mariana.teste@zinc.com.br')!;
    expect(createdUser).toBeDefined();

    const delRes = freshStore.getState().deleteUserToTrash(createdUser.id);
    expect(delRes.ok).toBe(true);
    expect(
      freshStore.getState().users.some((u) => u.id === createdUser.id)
    ).toBe(false);

    const trashEntry = freshStore
      .getState()
      .trashItems.find((t) => t.nome.includes('mariana.teste@zinc.com.br'))!;
    expect(trashEntry).toBeDefined();
    expect(trashEntry.registroCompleto).toMatchObject({
      id: createdUser.id,
      email: 'mariana.teste@zinc.com.br',
      cargo: 'Atendente Pleno',
      pinPdv: '7788',
      comissaoPercent: 7,
    });

    const restoreRes = freshStore.getState().restoreTrashItem(trashEntry.id);
    expect(restoreRes.ok).toBe(true);

    // Removido da lixeira e reinserido completo em users + persistido no localStorage
    expect(
      freshStore.getState().trashItems.some((t) => t.id === trashEntry.id)
    ).toBe(false);

    const rawPersisted = globalThis.localStorage.getItem(ACCESS_STORAGE_KEY);
    expect(rawPersisted).not.toBeNull();
    const parsedPersisted = JSON.parse(rawPersisted!) as {
      users: Array<{ id: string; email: string; cargo: string; pinPdv: string }>;
      trashItems: Array<{ id: string }>;
    };
    expect(parsedPersisted.trashItems.some((t) => t.id === trashEntry.id)).toBe(false);
    expect(parsedPersisted.users.find((u) => u.id === createdUser.id)).toMatchObject({
      id: createdUser.id,
      email: 'mariana.teste@zinc.com.br',
      cargo: 'Atendente Pleno',
      pinPdv: '7788',
    });

    // Recarrega a store do zero a partir do localStorage: começa bloqueada e exige senha real
    vi.resetModules();
    const { useAccessStore: reloaded } = await import('../src/modules/acesso/accessStore');
    expect(reloaded.getState().isAuthenticated).toBe(false);
    expect(reloaded.getState().currentUserId).toBe('');
    expect(reloaded.getState().users.some((u) => u.id === createdUser.id)).toBe(true);
    const loginAttempt = reloaded
      .getState()
      .attemptLogin('mariana.teste@zinc.com.br', 'SenhaTeste@123');
    expect(loginAttempt.ok).toBe(true);
    expect(reloaded.getState().isAuthenticated).toBe(true);
  });

  it('mantém item antigo sem registro completo na lixeira e retorna aviso', () => {
    const legacyTrashId = 'tr-legado-sem-dados';
    useAccessStore.setState((s) => ({
      trashItems: [
        {
          id: legacyTrashId,
          tabela: 'usuarios',
          nome: 'Usuário Antigo (antigo@zinc.com.br)',
          excluidoEmIso: '2026-12-01T10:00:00.000Z',
          excluidoPor: 'Admin',
        },
        ...s.trashItems,
      ],
    }));

    const res = useAccessStore.getState().restoreTrashItem(legacyTrashId);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/registro completo/i);
    expect(
      useAccessStore.getState().trashItems.some((t) => t.id === legacyTrashId)
    ).toBe(true);

    const persisted = JSON.parse(
      globalThis.localStorage.getItem(ACCESS_STORAGE_KEY) || '{}'
    ) as { trashItems?: Array<{ id: string }> };
    expect(persisted.trashItems?.some((t) => t.id === legacyTrashId)).toBe(true);
  });

  it('impede restaurar usuário quando já existe outro com o mesmo e-mail e mantém na lixeira', () => {
    const email = 'duplicado.lixeira@zinc.com.br';
    expect(
      useAccessStore.getState().createUser({
        nome: 'Primeiro Cadastro',
        email,
        telefone: '',
        cargo: 'Atendente',
        papelId: 'atendimento',
        pinPdv: '1122',
        comissaoPercent: 0,
        senha: 'Senha@123',
      }).ok
    ).toBe(true);

    const first = useAccessStore.getState().users.find((u) => u.email === email)!;
    expect(useAccessStore.getState().deleteUserToTrash(first.id).ok).toBe(true);
    const trashEntry = useAccessStore
      .getState()
      .trashItems.find((t) => t.nome.includes(email))!;

    // Cria outro usuário com o mesmo e-mail antes de restaurar
    expect(
      useAccessStore.getState().createUser({
        nome: 'Novo Cadastro',
        email,
        telefone: '',
        cargo: 'Gerente',
        papelId: 'gerente',
        pinPdv: '3344',
        comissaoPercent: 0,
        senha: 'Senha@456',
      }).ok
    ).toBe(true);

    const restoreConflict = useAccessStore.getState().restoreTrashItem(trashEntry.id);
    expect(restoreConflict.ok).toBe(false);
    expect(restoreConflict.error).toMatch(/mesmo e-mail/i);
    expect(
      useAccessStore.getState().trashItems.some((t) => t.id === trashEntry.id)
    ).toBe(true);
  });

  it('renderiza TeamUsersView e AdministrationView com estado persistido sem falhas', async () => {
    vi.resetModules();
    const { TeamUsersView } = await import('../src/modules/acesso/TeamUsersView');
    const { AdministrationView } = await import('../src/modules/acesso/AdministrationView');
    const usersHtml = renderToStaticMarkup(
      React.createElement(TeamUsersView, { onNotify: () => {} })
    );
    expect(usersHtml).toContain('Equipe Usuários');
    expect(usersHtml).toContain('Segurança e Inatividade');
    expect(usersHtml).toContain('Novo usuário');

    const adminHtml = renderToStaticMarkup(
      React.createElement(AdministrationView, { onNotify: () => {} })
    );
    expect(adminHtml).toContain('Lixeira');
    expect(adminHtml).toContain('Regras da locação');
  });

  it('inicia sem contas demo com senhas conhecidas, exige login/criação do 1º admin e nada aparece no DOM sem senha', async () => {
    vi.resetModules();
    const { useAccessStore: freshStore } = await import('../src/modules/acesso/accessStore');
    const { default: App } = await import('../src/App');

    const state = freshStore.getState();
    expect(state.users).toEqual([]);
    expect(state.isAuthenticated).toBe(false);
    expect(state.currentUserId).toBe('');
    expect(state.getAuthGateMode()).toBe('first_admin_setup');

    // Garante que nenhuma senha de demonstração funciona
    expect(state.attemptLogin('admin@zinc.com.br', 'Zinc@2026').ok).toBe(false);
    expect(state.attemptLogin('atendimento@zinc.com.br', 'Atend@2026').ok).toBe(false);
    expect(state.attemptLogin('estoque@zinc.com.br', 'Estoq@2026').ok).toBe(false);

    // App inteiro renderizado sem sessão exibe somente a tela de setup/login, sem X, sem atalhos demo e sem dados do ERP
    const unauthHtml = renderToStaticMarkup(React.createElement(App));
    expect(unauthHtml).toContain('Configuração do Primeiro Administrador');
    expect(unauthHtml).not.toContain('Fechar tela de login');
    expect(unauthHtml).not.toContain('Acesso rápido de demonstração');
    expect(unauthHtml).not.toContain('admin@zinc.com.br');
    expect(unauthHtml).not.toContain('Zinc@2026');
    expect(unauthHtml).not.toContain('Consulta rápida');
    expect(unauthHtml).not.toContain('Trocar usuário');
    expect(unauthHtml).not.toContain('Painel de Controle');
  });

  it('cria primeiro administrador com senha própria e recovery key, persiste somente o hash e bloqueia ao reabrir', async () => {
    vi.resetModules();
    const { useAccessStore: freshStore, ACCESS_STORAGE_KEY: key } = await import(
      '../src/modules/acesso/accessStore'
    );

    const badShort = freshStore.getState().setupFirstAdmin({
      nome: 'Gestora Real',
      email: 'gestora@sualocadora.com.br',
      password: '123',
      pinPdv: '1234',
    });
    expect(badShort.ok).toBe(false);

    const setup = freshStore.getState().setupFirstAdmin({
      nome: 'Gestora Real',
      email: 'gestora@sualocadora.com.br',
      password: 'SenhaPropria@2027',
      pinPdv: '5678',
    });
    expect(setup.ok).toBe(true);
    expect(setup.recoveryKey).toMatch(/^ZINC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(freshStore.getState().isAuthenticated).toBe(true);

    // Chave de recuperação nunca pode aparecer em texto puro no localStorage
    const rawSaved = globalThis.localStorage.getItem(key)!;
    expect(rawSaved).not.toContain(setup.recoveryKey!);
    expect(rawSaved).not.toContain('SenhaPropria@2027');

    // Simula fechar e reabrir o aplicativo
    vi.resetModules();
    const { useAccessStore: reopened, default: ReopenedApp } = await import('../src/App').then(
      async (appMod) => ({
        default: appMod.default,
        useAccessStore: (await import('../src/modules/acesso/accessStore')).useAccessStore,
      })
    );
    expect(reopened.getState().isAuthenticated).toBe(false);
    expect(reopened.getState().currentUserId).toBe('');
    expect(reopened.getState().getAuthGateMode()).toBe('login');

    const gateHtml = renderToStaticMarkup(React.createElement(ReopenedApp));
    expect(gateHtml).toContain('Entrar no sistema');
    expect(gateHtml).not.toContain('Fechar tela de login');
    expect(gateHtml).not.toContain('Acesso rápido de demonstração');
    expect(gateHtml).not.toContain('gestora@sualocadora.com.br');
    expect(gateHtml).not.toContain('Consulta rápida');

    // Só entra com a senha própria correta
    expect(reopened.getState().attemptLogin('gestora@sualocadora.com.br', 'errada').ok).toBe(false);
    expect(
      reopened.getState().attemptLogin('gestora@sualocadora.com.br', 'SenhaPropria@2027').ok
    ).toBe(true);
  });

  it('migra cópia legada sem trancar usuário atual: remove atendente/estoquista demo, bloqueia senha demo antiga e exige claim do admin', async () => {
    const legacySnapshot = {
      users: [
        {
          id: 'usr-admin-demo',
          nome: 'Dono Loja Antiga',
          email: 'admin@zinc.com.br',
          telefone: '(11) 98888-1000',
          cargo: 'Proprietário / Administrador',
          papelId: 'admin',
          ativo: true,
          pinPdv: '1234',
          comissaoPercent: 0,
          senhaHash: hashPasswordWithSalt('Zinc@2026'),
          demonstracao: true,
        },
        {
          id: 'usr-atend-demo',
          nome: 'Atendente Demo',
          email: 'atendimento@zinc.com.br',
          telefone: '',
          cargo: 'Consultora',
          papelId: 'atendimento',
          ativo: true,
          pinPdv: '2244',
          comissaoPercent: 5,
          senhaHash: hashPasswordWithSalt('Atend@2026'),
          demonstracao: true,
        },
        {
          id: 'usr-oper-demo',
          nome: 'Estoquista Demo',
          email: 'estoque@zinc.com.br',
          telefone: '',
          cargo: 'Estoquista',
          papelId: 'operacao',
          ativo: true,
          pinPdv: '3355',
          comissaoPercent: 0,
          senhaHash: hashPasswordWithSalt('Estoq@2026'),
          demonstracao: true,
        },
      ],
      roles: DEFAULT_ROLES,
      currentUserId: 'usr-admin-demo',
      company: {
        nomeFantasia: 'Locadora Legada Real',
        razaoSocial: 'Locadora Legada LTDA',
        documento: '',
        telefone: '',
        email: '',
        endereco: '',
        instagram: '',
        chavePix: '',
      },
      rentalRules: DEFAULT_RENTAL_RULES,
      templates: [],
      auditLogs: [],
      trashItems: [],
      inactivityMinutes: 15,
      maskCpfDefault: true,
      printFormat: 'a4',
      printHeader: '',
      printFooter: '',
      alertLeadHours: 24,
    };

    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage({
        [ACCESS_STORAGE_KEY]: JSON.stringify(legacySnapshot),
      }),
      configurable: true,
      writable: true,
    });

    vi.resetModules();
    const { useAccessStore: upgraded } = await import('../src/modules/acesso/accessStore');

    // Nunca abre autenticado e não deixa contas demo de atendimento/estoque ativas
    expect(upgraded.getState().isAuthenticated).toBe(false);
    expect(upgraded.getState().company.nomeFantasia).toBe('Locadora Legada Real');
    expect(upgraded.getState().users.some((u) => u.id === 'usr-atend-demo')).toBe(false);
    expect(upgraded.getState().users.some((u) => u.id === 'usr-oper-demo')).toBe(false);
    expect(upgraded.getState().attemptLogin('admin@zinc.com.br', 'Zinc@2026').ok).toBe(false);
    expect(upgraded.getState().getAuthGateMode()).toBe('claim_legacy_admin');

    // Usuário atual define senha própria e recebe chave de recuperação sem perder os dados
    const claim = upgraded.getState().claimLegacyAdmin({
      nome: 'Dono Loja Antiga',
      email: 'dono@locadoralegada.com.br',
      password: 'NovaSenhaPropria@2027',
      pinPdv: '4545',
    });
    expect(claim.ok).toBe(true);
    expect(claim.recoveryKey).toMatch(/^ZINC-/);
    expect(upgraded.getState().users.some((u) => u.id === 'usr-admin-demo')).toBe(false);
    expect(upgraded.getState().getAuthGateMode()).toBe('login');
    expect(upgraded.getState().attemptLogin('admin@zinc.com.br', 'Zinc@2026').ok).toBe(false);
    expect(
      upgraded.getState().attemptLogin('dono@locadoralegada.com.br', 'NovaSenhaPropria@2027').ok
    ).toBe(true);
  });

  it('recupera senha do Administrador com chave mestra válida e rotaciona a chave após o uso', async () => {
    vi.resetModules();
    const { useAccessStore: freshStore } = await import('../src/modules/acesso/accessStore');
    const setup = freshStore.getState().setupFirstAdmin({
      nome: 'Admin Recuperação',
      email: 'admin.rec@locadora.com.br',
      password: 'SenhaAntiga@1',
      pinPdv: '1111',
    });
    expect(setup.ok).toBe(true);
    const firstKey = setup.recoveryKey!;
    freshStore.getState().lockSession('manual');

    // Chave errada é rejeitada
    const badRec = freshStore.getState().recoverAdminPassword({
      email: 'admin.rec@locadora.com.br',
      recoveryKey: 'ZINC-ERR0-ERR0-ERR0-ERR0',
      newPassword: 'SenhaNova@2',
    });
    expect(badRec.ok).toBe(false);

    // Chave válida (mesmo sem hífens e em minúsculas) redefine senha e rotaciona chave
    const condensed = normalizeRecoveryKey(firstKey).toLowerCase();
    const okRec = freshStore.getState().recoverAdminPassword({
      email: 'admin.rec@locadora.com.br',
      recoveryKey: condensed,
      newPassword: 'SenhaNova@2',
    });
    expect(okRec.ok).toBe(true);
    expect(okRec.nextRecoveryKey).toBeTruthy();
    expect(okRec.nextRecoveryKey).not.toBe(firstKey);

    // Antiga senha e antiga chave de recuperação deixam de funcionar
    expect(freshStore.getState().attemptLogin('admin.rec@locadora.com.br', 'SenhaAntiga@1').ok).toBe(
      false
    );
    expect(
      freshStore.getState().recoverAdminPassword({
        email: 'admin.rec@locadora.com.br',
        recoveryKey: firstKey,
        newPassword: 'Outra@3',
      }).ok
    ).toBe(false);

    // Nova senha funciona
    expect(freshStore.getState().attemptLogin('admin.rec@locadora.com.br', 'SenhaNova@2').ok).toBe(
      true
    );
  });

  it('implementa bloqueio real por inatividade incluindo despertar após período ocioso', async () => {
    expect(normalizeInactivityMinutes(0)).toBe(30);
    expect(normalizeInactivityMinutes(15)).toBe(15);
    expect(getInactivityTimeoutMs(10)).toBe(600_000);
    expect(generateRecoveryKey()).toMatch(/^ZINC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const t0 = 1_700_000_000_000;
    expect(
      isSessionInactive({
        lastActivityAtMs: t0,
        nowMs: t0 + 9 * 60_000,
        inactivityMinutes: 10,
      })
    ).toBe(false);
    expect(
      isSessionInactive({
        lastActivityAtMs: t0,
        nowMs: t0 + 10 * 60_000,
        inactivityMinutes: 10,
      })
    ).toBe(true);

    vi.resetModules();
    const { useAccessStore: freshStore } = await import('../src/modules/acesso/accessStore');
    freshStore.getState().setupFirstAdmin({
      nome: 'Admin Ocioso',
      email: 'ocioso@locadora.com.br',
      password: 'SenhaOcioso@1',
      pinPdv: '2222',
    });
    freshStore.getState().setInactivityMinutes(5);
    freshStore.setState({ lastActivityAtMs: t0, isAuthenticated: true, recoveryAckPending: false });

    // Antes dos 5 minutos, atividade renova timer sem bloquear
    freshStore.getState().touchActivity(t0 + 2 * 60_000);
    expect(freshStore.getState().isAuthenticated).toBe(true);

    // Se passou >= 5 minutos desde última atividade, mesmo um touchActivity bloqueia imediatamente
    freshStore.getState().touchActivity(t0 + 7 * 60_000);
    expect(freshStore.getState().isAuthenticated).toBe(false);
    expect(freshStore.getState().currentUserId).toBe('');
    expect(freshStore.getState().lockedReason).toBe('inactivity');
  });
});
