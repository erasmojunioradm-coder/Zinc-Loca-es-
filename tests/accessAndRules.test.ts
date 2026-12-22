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
import { ACCESS_STORAGE_KEY, useAccessStore } from '../src/modules/acesso/accessStore';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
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

describe('Acesso, permissões e regras da locação (Prompt 4)', () => {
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

  it('impede excluir ou desativar o último Administrador', () => {
    const store = useAccessStore.getState();
    const admin = store.users.find((u) => u.papelId === 'admin')!;
    const delRes = store.deleteUserToTrash(admin.id);
    expect(delRes.ok).toBe(false);
    const toggleRes = store.toggleUserActive(admin.id);
    expect(toggleRes.ok).toBe(false);
  });

  it('bloqueia login após 5 tentativas incorretas', () => {
    useAccessStore.setState({ failedAttempts: 0, lockedUntilMs: 0 });
    for (let i = 0; i < 4; i++) {
      const r = useAccessStore.getState().attemptLogin('admin@zinc.com.br', 'errada');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('tentativas');
    }
    const fifth = useAccessStore.getState().attemptLogin('admin@zinc.com.br', 'errada');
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
    const store = useAccessStore.getState();
    const created = store.createUser({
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

    const createdUser = useAccessStore
      .getState()
      .users.find((u) => u.email === 'mariana.teste@zinc.com.br')!;
    expect(createdUser).toBeDefined();

    const delRes = useAccessStore.getState().deleteUserToTrash(createdUser.id);
    expect(delRes.ok).toBe(true);
    expect(
      useAccessStore.getState().users.some((u) => u.id === createdUser.id)
    ).toBe(false);

    const trashEntry = useAccessStore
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

    const restoreRes = useAccessStore.getState().restoreTrashItem(trashEntry.id);
    expect(restoreRes.ok).toBe(true);

    // Removido da lixeira e reinserido completo em users + persistido no localStorage
    expect(
      useAccessStore.getState().trashItems.some((t) => t.id === trashEntry.id)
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

    // Recarrega a store do zero a partir do localStorage e testa login com a senha original
    vi.resetModules();
    const { useAccessStore: reloaded } = await import('../src/modules/acesso/accessStore');
    expect(reloaded.getState().users.some((u) => u.id === createdUser.id)).toBe(true);
    const loginAttempt = reloaded
      .getState()
      .attemptLogin('mariana.teste@zinc.com.br', 'SenhaTeste@123');
    expect(loginAttempt.ok).toBe(true);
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
    expect(usersHtml).toContain('Novo usuário');

    const adminHtml = renderToStaticMarkup(
      React.createElement(AdministrationView, { onNotify: () => {} })
    );
    expect(adminHtml).toContain('Lixeira');
    expect(adminHtml).toContain('Regras da locação');
  });
});
