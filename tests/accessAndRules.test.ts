import { describe, expect, it } from 'vitest';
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
import { useAccessStore } from '../src/modules/acesso/accessStore';

describe('Acesso, permissões e regras da locação (Prompt 4)', () => {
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
});
