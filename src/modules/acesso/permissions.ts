import { useSyncExternalStore } from 'react';
import type { NavRouteId } from '../../design/tokens';
import { addDaysLocal } from '../../shared/utils/dates';
import { useAccessStore } from './accessStore';
import type {
  CrudAction,
  RentalRules,
  RoleDefinition,
  SensitivePermissions,
  TeamUser,
} from './types';

export interface ActivePermissionContext {
  user: TeamUser | null;
  role: RoleDefinition | null;
  isAuthenticated: boolean;
  isHeadlessTest: boolean;
}

/**
 * Calcula a data de devolução sugerida de acordo com as regras da locação.
 * Trata os 3 modos: evento_mais_dias, dia_seguinte e retirada_mais_dias.
 */
export function computeSuggestedReturnDate(
  dataRetirada: string,
  dataEvento: string,
  rentalRules: Pick<RentalRules, 'devolucaoModo' | 'devolucaoDiasPadrao'>
): string {
  if (rentalRules.devolucaoModo === 'dia_seguinte') {
    const base = dataEvento || dataRetirada;
    return base ? addDaysLocal(base, 1) : '';
  }
  if (rentalRules.devolucaoModo === 'retirada_mais_dias') {
    const base = dataRetirada || dataEvento;
    return base ? addDaysLocal(base, Math.max(0, rentalRules.devolucaoDiasPadrao || 0)) : '';
  }
  const base = dataEvento || dataRetirada;
  return base ? addDaysLocal(base, Math.max(0, rentalRules.devolucaoDiasPadrao || 0)) : '';
}

let explicitHeadlessTestMode = false;

function isTestRuntime(): boolean {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') {
      return true;
    }
  } catch {
    // Ambiente sem import.meta.env
  }
  try {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
      return true;
    }
  } catch {
    // Ambiente sem process.env
  }
  return false;
}

/**
 * Permite que suítes automatizadas (NODE_ENV/MODE === 'test') ativem explicitamente
 * o contexto permissivo sem usuários cadastrados. Em produção é sempre ignorado (fail-closed).
 */
export function setHeadlessTestModeForTests(enabled: boolean): void {
  if (!enabled) {
    explicitHeadlessTestMode = false;
    return;
  }
  explicitHeadlessTestMode = isTestRuntime();
}

/**
 * Resolve o contexto de autorização atual a partir de useAccessStore.
 * - Sempre opera em modo fail-closed em produção: se não houver usuário ativo e autenticado
 *   (mesmo com lista de usuários vazia por dado corrompido ou restauração incompleta), nega tudo.
 * - Apenas quando explicitamente ativado por testes automatizados via setHeadlessTestModeForTests(true)
 *   é que libera execução sem usuários.
 */
export function getActivePermissionContext(): ActivePermissionContext {
  const state = useAccessStore.getState();
  const isHeadlessTest =
    explicitHeadlessTestMode && isTestRuntime() && state.users.length === 0 && !state.currentUserId;
  const user = state.users.find((u) => u.id === state.currentUserId && u.ativo) ?? null;
  const role = user ? (state.roles.find((r) => r.id === user.papelId) ?? null) : null;
  const isAuthenticated = Boolean(state.isAuthenticated && user);

  return {
    user,
    role,
    isAuthenticated,
    isHeadlessTest,
  };
}

/**
 * Retorna true se a permissão sensível booleana estiver concedida ao papel ativo.
 */
export function hasSensitivePermission(
  key: keyof Omit<SensitivePermissions, 'maxDescontoPercent'>
): boolean {
  const ctx = getActivePermissionContext();
  if (ctx.isHeadlessTest) return true;
  if (!ctx.isAuthenticated || !ctx.role) return false;
  return Boolean(ctx.role.sensitive[key]);
}

/**
 * Hook reativo para componentes React acompanharem mudanças de usuário/papel em tempo real.
 */
export function useSensitivePermission(
  key: keyof Omit<SensitivePermissions, 'maxDescontoPercent'>
): boolean {
  const read = () => hasSensitivePermission(key);
  return useSyncExternalStore(useAccessStore.subscribe, read, read);
}

/**
 * Retorna o percentual máximo de desconto autorizado para o usuário atual (0 a 100%).
 */
export function getMaxDiscountPercent(): number {
  const ctx = getActivePermissionContext();
  if (ctx.isHeadlessTest) return 100;
  if (!ctx.isAuthenticated || !ctx.role) return 0;
  const val = Number(ctx.role.sensitive.maxDescontoPercent);
  return Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 0;
}

/**
 * Hook reativo para obter o limite máximo de desconto do usuário autenticado.
 */
export function useMaxDiscountPercent(): number {
  return useSyncExternalStore(
    useAccessStore.subscribe,
    getMaxDiscountPercent,
    getMaxDiscountPercent
  );
}

export interface DiscountValidationResult {
  ok: boolean;
  discountPercent: number;
  maxAllowedPercent: number;
  error?: string;
}

/**
 * Valida se um desconto calculado em centavos ultrapassa o limite do papel atual.
 */
export function validateDiscount(
  discountCents: number,
  baseSubtotalCents: number
): DiscountValidationResult {
  const maxAllowedPercent = getMaxDiscountPercent();
  if (discountCents <= 0 || baseSubtotalCents <= 0) {
    return { ok: true, discountPercent: 0, maxAllowedPercent };
  }
  const discountPercent = (discountCents / baseSubtotalCents) * 100;
  // Margem de tolerância de 0.01% para arredondamentos de centavos (ex.: R$ 5,00 em R$ 99,90)
  if (discountPercent > maxAllowedPercent + 0.01) {
    const formattedPct = discountPercent.toFixed(1).replace('.', ',');
    const formattedMax = maxAllowedPercent.toFixed(1).replace('.', ',');
    return {
      ok: false,
      discountPercent,
      maxAllowedPercent,
      error: `Desconto informado (${formattedPct}%) excede o limite máximo permitido para seu perfil (${formattedMax}%).`,
    };
  }
  return { ok: true, discountPercent, maxAllowedPercent };
}

/**
 * Retorna true se o usuário ativo tiver permissão de ação CRUD em uma rota/módulo.
 */
export function hasModuleAction(route: NavRouteId, action: CrudAction): boolean {
  const ctx = getActivePermissionContext();
  if (ctx.isHeadlessTest) return true;
  if (!ctx.isAuthenticated || !ctx.role) return false;
  const actions = ctx.role.modules[route];
  return Array.isArray(actions) && actions.includes(action);
}

/**
 * Registra auditoria de tentativa de ação bloqueada por controle de permissão.
 */
export function logPermissionDenial(acao: string, detalhe: string): void {
  try {
    const ctx = getActivePermissionContext();
    const actor = ctx.user?.nome ?? 'Não autenticado';
    useAccessStore
      .getState()
      .logAudit(
        'Segurança',
        `Ação bloqueada: ${acao}`,
        `${detalhe} · Usuário: ${actor} (${ctx.role?.name ?? 'Sem perfil'})`
      );
  } catch {
    // Silencia em ambiente de teste desacoplado
  }
}
