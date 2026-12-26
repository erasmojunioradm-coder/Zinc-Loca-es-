import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { generateId } from '../../shared/utils';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import {
  hashPasswordWithSalt,
  hashPin,
  isPlaintextPin,
  isProtectedPinHash,
  verifyPasswordWithUpgrade,
  verifyPinWithUpgrade,
} from './crypto';
import {
  DEFAULT_COMPANY_INFO,
  DEFAULT_RENTAL_RULES,
  DEFAULT_ROLES,
  DEFAULT_TEMPLATES,
} from './defaults';
import {
  DEFAULT_INACTIVITY_MINUTES,
  generateRecoveryKey,
  isSessionInactive,
  normalizeInactivityMinutes,
  normalizeRecoveryKey,
} from './inactivity';
import type {
  AuditEntry,
  CompanyInfo,
  DocumentTemplate,
  PixKeyEntry,
  RentalRules,
  RoleDefinition,
  RoleId,
  TeamUser,
  TrashItem,
} from './types';
import { validateAndNormalizePixKey, type PixKeyType } from '../../shared/utils/pix';
import { getActivePermissionContext } from './permissions';
import type { PurgeResult } from './demoCleanup';

function isAuthenticatedAdmin(state: {
  users: TeamUser[];
  currentUserId: string;
  isAuthenticated: boolean;
}): { ok: boolean; actorName: string } {
  const user = state.users.find((u) => u.id === state.currentUserId && u.ativo);
  if (!state.isAuthenticated || !user || user.papelId !== 'admin') {
    return { ok: false, actorName: user?.nome ?? 'Não autenticado' };
  }
  return { ok: true, actorName: user.nome };
}

function isAuthenticatedAdminOrSelf(
  state: {
    users: TeamUser[];
    currentUserId: string;
    isAuthenticated: boolean;
  },
  targetUserId: string
): { ok: boolean; actorName: string } {
  const user = state.users.find((u) => u.id === state.currentUserId && u.ativo);
  if (!state.isAuthenticated || !user) {
    return { ok: false, actorName: 'Não autenticado' };
  }
  if (user.papelId !== 'admin' && user.id !== targetUserId) {
    return { ok: false, actorName: user.nome };
  }
  return { ok: true, actorName: user.nome };
}

export interface LoginResult {
  ok: boolean;
  error?: string;
  lockedSeconds?: number;
}

export type AuthGateMode =
  | 'corrupted'
  | 'first_admin_setup'
  | 'claim_legacy_admin'
  | 'login';

export type SessionLockReason = 'startup' | 'manual' | 'inactivity' | null;

export interface AdminSetupPayload {
  nome: string;
  email: string;
  telefone?: string;
  password: string;
  pinPdv: string;
}

export interface AdminSetupResult {
  ok: boolean;
  error?: string;
  user?: TeamUser;
  recoveryKey?: string;
}

export interface RecoverPasswordResult {
  ok: boolean;
  error?: string;
  lockedSeconds?: number;
  nextRecoveryKey?: string;
}

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000; // 60s de bloqueio temporário após 5 erros
export const ACCESS_STORAGE_KEY = STORAGE_KEYS.acesso;

const FACTORY_DEMO_USER_IDS = new Set([
  'usr-admin-demo',
  'usr-atend-demo',
  'usr-oper-demo',
]);

function isFactoryNonAdminDemo(user: TeamUser): boolean {
  return (
    (user.id === 'usr-atend-demo' || user.id === 'usr-oper-demo') &&
    user.demonstracao === true
  );
}

function isLegacyUnclaimedAdmin(user: TeamUser, adminConfigured: boolean): boolean {
  return !adminConfigured && user.id === 'usr-admin-demo';
}

interface PersistedAccessState {
  users: TeamUser[];
  roles: RoleDefinition[];
  company: CompanyInfo;
  rentalRules: RentalRules;
  templates: DocumentTemplate[];
  auditLogs: AuditEntry[];
  trashItems: TrashItem[];
  adminConfigured: boolean;
  recoveryKeyHash: string | null;
  inactivityMinutes: number;
  maskCpfDefault: boolean;
  printFormat: '80mm' | 'a4';
  printHeader: string;
  printFooter: string;
  alertLeadHours: number;
}

let suppressAccessAutoSave = false;

function saveAccessState(state: AccessStoreState): void {
  if (suppressAccessAutoSave) return;
  const payload: PersistedAccessState = {
    users: state.users,
    roles: state.roles,
    company: state.company,
    rentalRules: state.rentalRules,
    templates: state.templates,
    auditLogs: state.auditLogs.slice(0, 120),
    trashItems: state.trashItems,
    adminConfigured: state.adminConfigured,
    recoveryKeyHash: state.recoveryKeyHash,
    inactivityMinutes: state.inactivityMinutes,
    maskCpfDefault: state.maskCpfDefault,
    printFormat: state.printFormat,
    printHeader: state.printHeader,
    printFooter: state.printFooter,
    alertLeadHours: state.alertLeadHours,
  };
  safeWriteJson(ACCESS_STORAGE_KEY, payload);
}

function loadAccessState(): { corrupted: boolean; data: Partial<PersistedAccessState> | null } {
  const res = safeReadJson(ACCESS_STORAGE_KEY, (val): val is Partial<PersistedAccessState> =>
    isPlainObject(val)
  );
  if (res.status === 'corrupted') return { corrupted: true, data: null };
  if (res.status === 'ok') return { corrupted: false, data: res.value };
  return { corrupted: false, data: null };
}

interface AccessStoreState {
  users: TeamUser[];
  roles: RoleDefinition[];
  currentUserId: string;
  isAuthenticated: boolean;
  recoveryAckPending: boolean;
  lockedReason: SessionLockReason;
  lastActivityAtMs: number;
  accessCorrupted: boolean;
  adminConfigured: boolean;
  recoveryKeyHash: string | null;
  company: CompanyInfo;
  rentalRules: RentalRules;
  templates: DocumentTemplate[];
  auditLogs: AuditEntry[];
  trashItems: TrashItem[];
  loginOpen: boolean;
  wizardOpen: boolean;
  failedAttempts: number;
  lockedUntilMs: number;
  inactivityMinutes: number;
  maskCpfDefault: boolean;
  printFormat: '80mm' | 'a4';
  printHeader: string;
  printFooter: string;
  alertLeadHours: number;

  getAuthGateMode: () => AuthGateMode;
  setLoginOpen: (open: boolean) => void;
  setWizardOpen: (open: boolean) => void;
  setCompany: (patch: Partial<CompanyInfo>) => void;
  setRentalRules: (patch: Partial<RentalRules>) => void;
  updateTemplate: (id: string, conteudo: string) => void;
  setPrintSettings: (format: '80mm' | 'a4', header: string, footer: string) => void;
  setInactivityMinutes: (minutes: number) => void;
  setAlertLeadHours: (hours: number) => void;
  persistNow: () => void;

  logAudit: (modulo: string, acao: string, detalhe: string) => void;
  attemptLogin: (email: string, password: string) => LoginResult;
  setupFirstAdmin: (payload: AdminSetupPayload) => AdminSetupResult;
  claimLegacyAdmin: (payload: AdminSetupPayload) => AdminSetupResult;
  recoverAdminPassword: (payload: {
    email: string;
    recoveryKey: string;
    newPassword: string;
  }) => RecoverPasswordResult;
  regenerateRecoveryKey: () => { ok: boolean; recoveryKey?: string; error?: string };
  resetAfterCorruption: () => void;
  lockSession: (reason?: 'manual' | 'inactivity') => void;
  confirmRecoveryKeySaved: () => void;
  touchActivity: (nowMs?: number) => void;
  checkInactivityLock: (nowMs?: number) => boolean;

  createUser: (data: {
    nome: string;
    email: string;
    telefone: string;
    cargo: string;
    papelId: RoleId;
    pinPdv: string;
    comissaoPercent: number;
    senha: string;
  }) => { ok: boolean; error?: string };
  toggleUserActive: (id: string) => { ok: boolean; error?: string };
  deleteUserToTrash: (id: string) => { ok: boolean; error?: string };
  resetUserPassword: (id: string, newPassword: string) => { ok: boolean; error?: string };
  verifyUserPin: (userId: string, pin: string) => boolean;
  updateUserPin: (userId: string, newPin: string) => { ok: boolean; error?: string };
  updateRoleSensitive: (
    roleId: RoleId,
    patch: Partial<RoleDefinition['sensitive']>
  ) => void;
  restoreTrashItem: (id: string) => { ok: boolean; error?: string };
  addPixKey: (
    entry: {
      tipo?: PixKeyType;
      chave: string;
      descricao?: string;
      titular?: string;
      banco?: string;
      principal?: boolean;
    },
    actorName?: string
  ) => { ok: boolean; key?: PixKeyEntry; error?: string };
  setPrincipalPixKey: (keyId: string, actorName?: string) => { ok: boolean; error?: string };
  removePixKey: (keyId: string, actorName?: string) => { ok: boolean; error?: string };
  completeFirstRunWizard: (payload: {
    company: CompanyInfo;
    adminName: string;
    adminEmail: string;
    adminPassword: string;
    adminPin: string;
    rules: Partial<RentalRules>;
    mode: 'zero' | 'demo';
  }) => Promise<{ ok: boolean; purgeResult?: PurgeResult; error?: string }>;
}

const accessLoad = loadAccessState();
const persistedAccess = accessLoad.data;

const rawPersistedUsers: TeamUser[] =
  !accessLoad.corrupted && Array.isArray(persistedAccess?.users)
    ? persistedAccess.users
    : [];

const persistedAdminConfigured = Boolean(persistedAccess?.adminConfigured);

// Strip factory non-admin demo accounts (atendimento@zinc.com.br / estoque@zinc.com.br)
const sanitizedNonDemoStaff = rawPersistedUsers.filter((u) => !isFactoryNonAdminDemo(u));

const hasCustomActiveAdmin = sanitizedNonDemoStaff.some(
  (u) => u.papelId === 'admin' && u.ativo && !isLegacyUnclaimedAdmin(u, persistedAdminConfigured)
);

function normalizePinForStorage(rawPin: unknown): string {
  if (typeof rawPin !== 'string') return '';
  const trimmed = rawPin.trim();
  if (isProtectedPinHash(trimmed)) return trimmed;
  if (isPlaintextPin(trimmed)) return hashPin(trimmed);
  return '';
}

const preHydratedUsers: TeamUser[] = hasCustomActiveAdmin
  ? sanitizedNonDemoStaff.filter((u) => !isLegacyUnclaimedAdmin(u, persistedAdminConfigured))
  : sanitizedNonDemoStaff;

let migratedPinOnHydration = false;
const hydratedUsers: TeamUser[] = preHydratedUsers.map((u) => {
  if (isPlaintextPin(u.pinPdv)) {
    migratedPinOnHydration = true;
    return { ...u, pinPdv: hashPin(u.pinPdv) };
  }
  return u;
});

const hydratedAdminConfigured =
  persistedAdminConfigured || hasCustomActiveAdmin;

function validateAdminCredentials(payload: AdminSetupPayload): string | null {
  if (!payload.nome.trim() || payload.nome.trim().length < 3) {
    return 'Informe o nome completo do Administrador (mín. 3 caracteres).';
  }
  const email = payload.email.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Informe um e-mail válido para o Administrador.';
  }
  if (!payload.password || payload.password.length < 6) {
    return 'A senha do Administrador deve ter pelo menos 6 caracteres.';
  }
  if (!/^\d{4}$/.test(payload.pinPdv)) {
    return 'O PIN do PDV deve ter exatamente 4 dígitos numéricos.';
  }
  return null;
}

export const useAccessStore = create<AccessStoreState>((set, get) => ({
  users: hydratedUsers,
  roles:
    Array.isArray(persistedAccess?.roles) && persistedAccess.roles.length > 0
      ? persistedAccess.roles.map((savedRole) => {
          const def = DEFAULT_ROLES.find((d) => d.id === savedRole.id);
          if (!def) return savedRole;
          return {
            ...savedRole,
            modules: { ...def.modules, ...(savedRole.modules || {}) },
          };
        })
      : DEFAULT_ROLES,
  // Nunca inicia autenticado a partir do storage — exige login ao abrir
  currentUserId: '',
  isAuthenticated: false,
  recoveryAckPending: false,
  lockedReason: 'startup',
  lastActivityAtMs: 0,
  accessCorrupted: accessLoad.corrupted,
  adminConfigured: hydratedAdminConfigured,
  recoveryKeyHash:
    typeof persistedAccess?.recoveryKeyHash === 'string' && persistedAccess.recoveryKeyHash.trim()
      ? persistedAccess.recoveryKeyHash
      : null,
  company: (() => {
    const rawCompany: CompanyInfo =
      persistedAccess?.company &&
      typeof persistedAccess.company === 'object' &&
      !Array.isArray(persistedAccess.company)
        ? { ...DEFAULT_COMPANY_INFO, ...persistedAccess.company }
        : DEFAULT_COMPANY_INFO;

    const rawChave = (rawCompany.chavePix || '').trim();
    const rawVal = rawChave ? validateAndNormalizePixKey(rawChave) : null;

    const list: PixKeyEntry[] =
      Array.isArray(rawCompany.chavesPix) && rawCompany.chavesPix.length > 0
        ? rawCompany.chavesPix
        : rawVal && rawVal.valid
        ? [
            {
              id: 'pix-migrated-default',
              tipo: rawVal.type,
              chave: rawVal.normalized,
              descricao: 'Chave Principal',
              principal: true,
              criadaEm: new Date().toISOString(),
            },
          ]
        : [];

    const principalKey = list.find((k) => k.principal) ?? list[0];
    return {
      ...rawCompany,
      chavePix: principalKey ? principalKey.chave : rawCompany.chavePix,
      chavesPix: list,
    };
  })(),
  rentalRules:
    persistedAccess?.rentalRules &&
    typeof persistedAccess.rentalRules === 'object' &&
    !Array.isArray(persistedAccess.rentalRules)
      ? { ...DEFAULT_RENTAL_RULES, ...persistedAccess.rentalRules }
      : DEFAULT_RENTAL_RULES,
  templates: accessLoad.corrupted
    ? []
    : Array.isArray(persistedAccess?.templates) && persistedAccess.templates.length > 0
    ? persistedAccess.templates
    : DEFAULT_TEMPLATES,
  auditLogs: accessLoad.corrupted
    ? []
    : Array.isArray(persistedAccess?.auditLogs)
    ? persistedAccess.auditLogs
    : [],
  trashItems: accessLoad.corrupted
    ? []
    : Array.isArray(persistedAccess?.trashItems)
    ? persistedAccess.trashItems
    : [],
  loginOpen: true,
  wizardOpen: false,
  failedAttempts: 0,
  lockedUntilMs: 0,
  inactivityMinutes: normalizeInactivityMinutes(
    typeof persistedAccess?.inactivityMinutes === 'number'
      ? persistedAccess.inactivityMinutes
      : DEFAULT_INACTIVITY_MINUTES
  ),
  maskCpfDefault:
    typeof persistedAccess?.maskCpfDefault === 'boolean'
      ? persistedAccess.maskCpfDefault
      : true,
  printFormat:
    persistedAccess?.printFormat === '80mm' || persistedAccess?.printFormat === 'a4'
      ? persistedAccess.printFormat
      : 'a4',
  printHeader:
    typeof persistedAccess?.printHeader === 'string'
      ? persistedAccess.printHeader
      : 'Sua empresa · Excelência para o seu evento',
  printFooter:
    typeof persistedAccess?.printFooter === 'string'
      ? persistedAccess.printFooter
      : 'Agradecemos a preferência!',
  alertLeadHours:
    typeof persistedAccess?.alertLeadHours === 'number'
      ? persistedAccess.alertLeadHours
      : 24,

  getAuthGateMode: () => {
    const state = get();
    if (state.accessCorrupted) return 'corrupted';
    const activeAdmins = state.users.filter((u) => u.papelId === 'admin' && u.ativo);
    const hasConfiguredAdmin = activeAdmins.some(
      (u) => !isLegacyUnclaimedAdmin(u, state.adminConfigured)
    );
    if (hasConfiguredAdmin) return 'login';
    const hasLegacyCandidate = activeAdmins.some((u) =>
      isLegacyUnclaimedAdmin(u, state.adminConfigured)
    );
    if (hasLegacyCandidate) return 'claim_legacy_admin';
    return 'first_admin_setup';
  },

  setLoginOpen: (loginOpen) => {
    // Enquanto não houver sessão autenticada, a tela de login não pode ser dispensada
    if (!loginOpen && !get().isAuthenticated) {
      return;
    }
    set({ loginOpen });
  },
  setWizardOpen: (wizardOpen) => set({ wizardOpen }),
  persistNow: () => saveAccessState(get()),

  logAudit: (modulo, acao, detalhe) => {
    const user = get().users.find((u) => u.id === get().currentUserId);
    const entry: AuditEntry = {
      id: generateId(),
      dataIso: new Date().toISOString(),
      usuario: user?.nome ?? 'Sistema',
      acao,
      modulo,
      detalhe,
    };
    set((state) => ({ auditLogs: [entry, ...state.auditLogs].slice(0, 120) }));
  },

  setCompany: (patch) => {
    const state = get();
    if (state.users.length > 0) {
      const auth = isAuthenticatedAdmin(state);
      if (!auth.ok) {
        state.logAudit(
          'Segurança',
          'Ação bloqueada: Atualizar dados da empresa',
          `Campos: ${Object.keys(patch).join(', ')} · Usuário: ${auth.actorName}`
        );
        return;
      }
    }
    set((s) => {
      const nextCompany = { ...s.company, ...patch };

      if (patch.chavePix !== undefined && patch.chavesPix === undefined) {
        const trimmed = (patch.chavePix || '').trim();
        if (trimmed) {
          const val = validateAndNormalizePixKey(trimmed);
          const normKey = val.valid ? val.normalized : trimmed;
          const currentList = s.company.chavesPix || [];
          const existing = currentList.find((k) => k.chave.toLowerCase() === normKey.toLowerCase());
          if (existing) {
            nextCompany.chavesPix = currentList.map((k) => ({
              ...k,
              principal: k.id === existing.id,
            }));
            nextCompany.chavePix = existing.chave;
          } else {
            const newKey: PixKeyEntry = {
              id: `pix-${generateId().slice(0, 8)}`,
              tipo: val.valid ? val.type : 'email',
              chave: normKey,
              descricao: 'Chave Principal',
              principal: true,
              criadaEm: new Date().toISOString(),
            };
            nextCompany.chavesPix = [...currentList.map((k) => ({ ...k, principal: false })), newKey];
            nextCompany.chavePix = normKey;
          }
        } else {
          nextCompany.chavePix = '';
        }
      } else if (Array.isArray(nextCompany.chavesPix)) {
        const principalKey = nextCompany.chavesPix.find((k) => k.principal) ?? nextCompany.chavesPix[0];
        nextCompany.chavePix = principalKey ? principalKey.chave : nextCompany.chavePix || '';
      }

      return { company: nextCompany };
    });
    get().logAudit('Administração', 'Atualizou dados da empresa', Object.keys(patch).join(', '));
  },

  addPixKey: (input, actorName) => {
    const val = validateAndNormalizePixKey(input.chave);
    if (!val.valid) {
      return { ok: false, error: val.reason };
    }

    const currentKeys = get().company.chavesPix ?? [];
    if (currentKeys.some((k) => k.chave.toLowerCase() === val.normalized.toLowerCase())) {
      return { ok: false, error: 'Esta chave Pix já está cadastrada na empresa.' };
    }

    const isFirst = currentKeys.length === 0;
    const makePrincipal = isFirst || Boolean(input.principal);

    const newKey: PixKeyEntry = {
      id: `pix-${generateId().slice(0, 8)}`,
      tipo: val.type,
      chave: val.normalized,
      descricao:
        (input.descricao ?? '').trim() ||
        `${val.label} ${input.banco ? `(${input.banco})` : ''}`.trim(),
      titular: (input.titular ?? '').trim() || undefined,
      banco: (input.banco ?? '').trim() || undefined,
      principal: makePrincipal,
      criadaEm: new Date().toISOString(),
    };

    const nextKeys: PixKeyEntry[] = makePrincipal
      ? [...currentKeys.map((k) => ({ ...k, principal: false })), newKey]
      : [...currentKeys, newKey];

    const actor =
      actorName ||
      get().users.find((u) => u.id === get().currentUserId)?.nome ||
      'Administrador';

    set((state) => ({
      company: {
        ...state.company,
        chavePix: makePrincipal ? newKey.chave : state.company.chavePix || newKey.chave,
        chavesPix: nextKeys,
      },
    }));

    get().logAudit(
      'Administração',
      'Chave Pix cadastrada',
      `${newKey.descricao} (${newKey.chave})${makePrincipal ? ' · Marcada como principal' : ''} por ${actor}`
    );
    saveAccessState(get());

    return { ok: true, key: newKey };
  },

  setPrincipalPixKey: (keyId, actorName) => {
    const currentKeys = get().company.chavesPix ?? [];
    const target = currentKeys.find((k) => k.id === keyId);
    if (!target) return { ok: false, error: 'Chave Pix não encontrada.' };

    const nextKeys = currentKeys.map((k) => ({
      ...k,
      principal: k.id === keyId,
    }));

    const actor =
      actorName ||
      get().users.find((u) => u.id === get().currentUserId)?.nome ||
      'Administrador';

    set((state) => ({
      company: {
        ...state.company,
        chavePix: target.chave,
        chavesPix: nextKeys,
      },
    }));

    get().logAudit(
      'Administração',
      'Chave Pix principal alterada',
      `Nova principal: ${target.descricao} (${target.chave}) por ${actor}`
    );
    saveAccessState(get());

    return { ok: true };
  },

  removePixKey: (keyId, actorName) => {
    let currentKeys = get().company.chavesPix ?? [];
    if (currentKeys.length === 0 && get().company.chavePix?.trim()) {
      const singleKey = get().company.chavePix.trim();
      const val = validateAndNormalizePixKey(singleKey);
      currentKeys = [
        {
          id: 'pix-migrated-default',
          tipo: val.valid ? val.type : 'email',
          chave: val.valid ? val.normalized : singleKey,
          descricao: 'Chave Principal',
          principal: true,
          criadaEm: new Date().toISOString(),
        },
      ];
    }

    const target = currentKeys.find((k) => k.id === keyId || k.chave === keyId);
    if (!target) return { ok: false, error: 'Chave Pix não encontrada.' };

    const filtered = currentKeys.filter((k) => k.id !== target.id && k.chave !== target.chave);
    let newPrincipalKey: PixKeyEntry | undefined;

    if (target.principal && filtered.length > 0) {
      filtered[0] = { ...filtered[0], principal: true };
      newPrincipalKey = filtered[0];
    } else {
      newPrincipalKey = filtered.find((k) => k.principal);
    }

    const actor =
      actorName ||
      get().users.find((u) => u.id === get().currentUserId)?.nome ||
      'Administrador';

    set((state) => ({
      company: {
        ...state.company,
        chavePix: newPrincipalKey ? newPrincipalKey.chave : '',
        chavesPix: filtered,
      },
    }));

    get().logAudit(
      'Administração',
      'Chave Pix removida',
      `Removida: ${target.descricao} (${target.chave}) por ${actor}`
    );
    saveAccessState(get());

    return { ok: true };
  },

  setRentalRules: (patch) => {
    const state = get();
    const { user, role, isAuthenticated, isHeadlessTest } = getActivePermissionContext();
    if (!isHeadlessTest && (!isAuthenticated || !user || !role?.sensitive.alterarRegrasLocacao)) {
      state.logAudit(
        'Segurança',
        'Ação bloqueada: Alterar regras da locação',
        `Campos: ${Object.keys(patch).join(', ')} · Usuário: ${user?.nome ?? 'Não autenticado'}`
      );
      return;
    }
    set((s) => ({ rentalRules: { ...s.rentalRules, ...patch } }));
    get().logAudit('Regras da locação', 'Alterou regras', Object.keys(patch).join(', '));
  },

  updateTemplate: (id, conteudo) => {
    set((s) => ({
      templates: s.templates.map((t) => (t.id === id ? { ...t, conteudo } : t)),
    }));
    get().logAudit('Modelos', 'Editou modelo de documento', id);
  },

  setPrintSettings: (printFormat, printHeader, printFooter) =>
    set({ printFormat, printHeader, printFooter }),

  setInactivityMinutes: (minutes) => {
    const normalized = normalizeInactivityMinutes(minutes);
    set({ inactivityMinutes: normalized });
    get().logAudit(
      'Segurança',
      'Alterou bloqueio por inatividade',
      `Tempo definido para ${normalized} minuto(s).`
    );
  },

  setAlertLeadHours: (alertLeadHours) => set({ alertLeadHours }),

  attemptLogin: (email, password) => {
    const now = Date.now();
    const { lockedUntilMs, failedAttempts, users, adminConfigured } = get();
    if (lockedUntilMs > now) {
      const secs = Math.ceil((lockedUntilMs - now) / 1000);
      return {
        ok: false,
        lockedSeconds: secs,
        error: `Muitas tentativas erradas. Aguarde ${secs} segundo(s) para tentar novamente.`,
      };
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = users.find((u) => u.email.trim().toLowerCase() === normalizedEmail);

    if (user && isLegacyUnclaimedAdmin(user, adminConfigured)) {
      return {
        ok: false,
        error: 'Esta conta padrão precisa definir uma senha própria antes do primeiro acesso.',
      };
    }

    const isBlockedFactoryDemo =
      Boolean(user) && FACTORY_DEMO_USER_IDS.has(user!.id) && user!.demonstracao === true;

    const passCheck =
      user && user.ativo && !isBlockedFactoryDemo
        ? verifyPasswordWithUpgrade(password, user.senhaHash)
        : { valid: false };

    if (!user || !user.ativo || isBlockedFactoryDemo || !passCheck.valid) {
      const nextAttempts = failedAttempts + 1;
      const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;
      set({
        failedAttempts: shouldLock ? 0 : nextAttempts,
        lockedUntilMs: shouldLock ? now + LOCKOUT_MS : 0,
      });
      get().logAudit(
        'Acesso',
        'Falha de login',
        `Tentativa para "${email}" (${nextAttempts}/${MAX_LOGIN_ATTEMPTS})`
      );
      return {
        ok: false,
        error: shouldLock
          ? 'Acesso bloqueado temporariamente por 60 segundos após 5 tentativas incorretas.'
          : `E-mail ou senha incorretos (${nextAttempts} de ${MAX_LOGIN_ATTEMPTS} tentativas).`,
      };
    }

    const needsPinUpgrade = isPlaintextPin(user.pinPdv);
    if (passCheck.upgradedHash || needsPinUpgrade) {
      set((s) => ({
        users: s.users.map((u) =>
          u.id === user.id
            ? {
                ...u,
                senhaHash: passCheck.upgradedHash ?? u.senhaHash,
                pinPdv: needsPinUpgrade ? hashPin(u.pinPdv) : u.pinPdv,
              }
            : u
        ),
        currentUserId: user.id,
        isAuthenticated: true,
        lockedReason: null,
        lastActivityAtMs: now,
        loginOpen: false,
        failedAttempts: 0,
        lockedUntilMs: 0,
      }));
      get().logAudit(
        'Acesso',
        'Login realizado',
        `Entrou como ${user.nome} (${user.papelId}). Credenciais atualizadas para PBKDF2.`
      );
    } else {
      set({
        currentUserId: user.id,
        isAuthenticated: true,
        lockedReason: null,
        lastActivityAtMs: now,
        loginOpen: false,
        failedAttempts: 0,
        lockedUntilMs: 0,
      });
      get().logAudit('Acesso', 'Login realizado', `Entrou como ${user.nome} (${user.papelId}).`);
    }
    return { ok: true };
  },

  setupFirstAdmin: (payload) => {
    const state = get();
    if (state.accessCorrupted) {
      return {
        ok: false,
        error: 'Os dados locais de acesso estão corrompidos. Restaure um backup ou reinicie o acesso.',
      };
    }
    const mode = state.getAuthGateMode();
    if (mode !== 'first_admin_setup') {
      return {
        ok: false,
        error: 'Já existe um Administrador configurado. Faça login ou recupere a senha.',
      };
    }

    const validationError = validateAdminCredentials(payload);
    if (validationError) {
      return { ok: false, error: validationError };
    }

    const recoveryKey = generateRecoveryKey();
    const recoveryKeyHash = hashPasswordWithSalt(normalizeRecoveryKey(recoveryKey));
    const now = Date.now();
    const adminUser: TeamUser = {
      id: `usr-${generateId()}`,
      nome: payload.nome.trim(),
      email: payload.email.trim().toLowerCase(),
      telefone: (payload.telefone ?? '').trim(),
      cargo: 'Proprietário / Administrador',
      papelId: 'admin',
      ativo: true,
      pinPdv: hashPin(payload.pinPdv),
      comissaoPercent: 0,
      senhaHash: hashPasswordWithSalt(payload.password),
      demonstracao: false,
    };

    const filteredUsers = state.users.filter(
      (u) => !FACTORY_DEMO_USER_IDS.has(u.id) && u.email.trim().toLowerCase() !== adminUser.email
    );

    set({
      users: [adminUser, ...filteredUsers],
      currentUserId: adminUser.id,
      isAuthenticated: true,
      recoveryAckPending: true,
      lockedReason: null,
      lastActivityAtMs: now,
      adminConfigured: true,
      recoveryKeyHash,
      loginOpen: false,
      failedAttempts: 0,
      lockedUntilMs: 0,
    });
    get().logAudit(
      'Acesso',
      'Primeiro administrador criado',
      `Administrador configurado: ${adminUser.nome} (${adminUser.email}).`
    );
    return { ok: true, user: adminUser, recoveryKey };
  },

  claimLegacyAdmin: (payload) => {
    const state = get();
    if (state.accessCorrupted) {
      return {
        ok: false,
        error: 'Os dados locais de acesso estão corrompidos.',
      };
    }
    if (state.getAuthGateMode() !== 'claim_legacy_admin') {
      return {
        ok: false,
        error: 'A conta de Administrador já possui senha própria configurada.',
      };
    }

    const validationError = validateAdminCredentials(payload);
    if (validationError) {
      return { ok: false, error: validationError };
    }

    const legacyAdmin = state.users.find(
      (u) => u.id === 'usr-admin-demo' && u.papelId === 'admin'
    );
    const recoveryKey = generateRecoveryKey();
    const recoveryKeyHash = hashPasswordWithSalt(normalizeRecoveryKey(recoveryKey));
    const now = Date.now();
    const emailNormalized = payload.email.trim().toLowerCase();

    const claimedAdmin: TeamUser = {
      id: `usr-${generateId()}`,
      nome: payload.nome.trim(),
      email: emailNormalized,
      telefone: (payload.telefone ?? legacyAdmin?.telefone ?? '').trim(),
      cargo: legacyAdmin?.cargo || 'Proprietário / Administrador',
      papelId: 'admin',
      ativo: true,
      pinPdv: hashPin(payload.pinPdv),
      comissaoPercent: legacyAdmin?.comissaoPercent ?? 0,
      senhaHash: hashPasswordWithSalt(payload.password),
      demonstracao: false,
    };

    const preservedUsers = state.users.filter(
      (u) =>
        !FACTORY_DEMO_USER_IDS.has(u.id) &&
        u.email.trim().toLowerCase() !== emailNormalized
    );

    set({
      users: [claimedAdmin, ...preservedUsers],
      currentUserId: claimedAdmin.id,
      isAuthenticated: true,
      recoveryAckPending: true,
      lockedReason: null,
      lastActivityAtMs: now,
      adminConfigured: true,
      recoveryKeyHash,
      loginOpen: false,
      failedAttempts: 0,
      lockedUntilMs: 0,
    });
    get().logAudit(
      'Acesso',
      'Senha própria do administrador ativada',
      `Conta padrão substituída com segurança por ${claimedAdmin.nome} (${claimedAdmin.email}).`
    );
    return { ok: true, user: claimedAdmin, recoveryKey };
  },

  recoverAdminPassword: ({ email, recoveryKey, newPassword }) => {
    const now = Date.now();
    const state = get();
    if (state.lockedUntilMs > now) {
      const secs = Math.ceil((state.lockedUntilMs - now) / 1000);
      return {
        ok: false,
        lockedSeconds: secs,
        error: `Muitas tentativas incorretas. Aguarde ${secs} segundo(s) para tentar novamente.`,
      };
    }

    if (!state.recoveryKeyHash) {
      return {
        ok: false,
        error: 'Nenhuma chave mestra de recuperação foi configurada nesta instalação.',
      };
    }

    if (!newPassword || newPassword.length < 6) {
      return {
        ok: false,
        error: 'A nova senha deve ter pelo menos 6 caracteres.',
      };
    }

    const normalizedEmail = email.trim().toLowerCase();
    const adminUser = state.users.find(
      (u) => u.email.trim().toLowerCase() === normalizedEmail && u.papelId === 'admin' && u.ativo
    );
    const keyValid = verifyPasswordWithUpgrade(
      normalizeRecoveryKey(recoveryKey),
      state.recoveryKeyHash
    ).valid;

    if (!adminUser || !keyValid) {
      const nextAttempts = state.failedAttempts + 1;
      const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;
      set({
        failedAttempts: shouldLock ? 0 : nextAttempts,
        lockedUntilMs: shouldLock ? now + LOCKOUT_MS : 0,
      });
      get().logAudit(
        'Acesso',
        'Falha na recuperação de senha',
        `Tentativa inválida para "${email}" (${nextAttempts}/${MAX_LOGIN_ATTEMPTS}).`
      );
      return {
        ok: false,
        error: shouldLock
          ? 'Recuperação bloqueada por 60 segundos após 5 tentativas incorretas.'
          : `E-mail de administrador ou chave de recuperação inválidos (${nextAttempts} de ${MAX_LOGIN_ATTEMPTS}).`,
      };
    }

    const nextRecoveryKey = generateRecoveryKey();
    const nextRecoveryKeyHash = hashPasswordWithSalt(normalizeRecoveryKey(nextRecoveryKey));

    set((s) => ({
      users: s.users.map((u) =>
        u.id === adminUser.id
          ? { ...u, senhaHash: hashPasswordWithSalt(newPassword), demonstracao: false }
          : u
      ),
      recoveryKeyHash: nextRecoveryKeyHash,
      failedAttempts: 0,
      lockedUntilMs: 0,
    }));
    get().logAudit(
      'Acesso',
      'Recuperação de senha via chave mestra',
      `Senha de ${adminUser.nome} (${adminUser.email}) redefinida e chave de recuperação rotacionada.`
    );
    return { ok: true, nextRecoveryKey };
  },

  regenerateRecoveryKey: () => {
    const state = get();
    const currentUser = state.users.find((u) => u.id === state.currentUserId);
    if (!state.isAuthenticated || !currentUser || currentUser.papelId !== 'admin') {
      return {
        ok: false,
        error: 'Apenas um Administrador autenticado pode gerar uma nova chave de recuperação.',
      };
    }

    const recoveryKey = generateRecoveryKey();
    const recoveryKeyHash = hashPasswordWithSalt(normalizeRecoveryKey(recoveryKey));
    set({ recoveryKeyHash });
    get().logAudit(
      'Segurança',
      'Chave de recuperação gerada',
      `Nova chave mestra gerada por ${currentUser.nome}.`
    );
    return { ok: true, recoveryKey };
  },

  resetAfterCorruption: () => {
    set({
      accessCorrupted: false,
      users: [],
      currentUserId: '',
      isAuthenticated: false,
      lockedReason: 'startup',
      lastActivityAtMs: 0,
      adminConfigured: false,
      recoveryKeyHash: null,
      templates: DEFAULT_TEMPLATES,
      auditLogs: [],
      trashItems: [],
      loginOpen: true,
      failedAttempts: 0,
      lockedUntilMs: 0,
    });
  },

  lockSession: (reason = 'manual') => {
    const state = get();
    const activeUser = state.users.find((u) => u.id === state.currentUserId);
    if (state.isAuthenticated && activeUser) {
      get().logAudit(
        'Acesso',
        reason === 'inactivity' ? 'Bloqueio por inatividade' : 'Sessão encerrada',
        reason === 'inactivity'
          ? `Sessão de ${activeUser.nome} bloqueada após ${state.inactivityMinutes} min sem atividade.`
          : `${activeUser.nome} saiu ou bloqueou a sessão manualmente.`
      );
    }
    set({
      isAuthenticated: false,
      recoveryAckPending: false,
      currentUserId: '',
      lockedReason: reason,
      lastActivityAtMs: 0,
      loginOpen: true,
    });
  },

  confirmRecoveryKeySaved: () => set({ recoveryAckPending: false }),

  touchActivity: (nowMs = Date.now()) => {
    const state = get();
    if (!state.isAuthenticated) return;
    if (
      isSessionInactive({
        lastActivityAtMs: state.lastActivityAtMs,
        nowMs,
        inactivityMinutes: state.inactivityMinutes,
      })
    ) {
      get().lockSession('inactivity');
      return;
    }
    set({ lastActivityAtMs: nowMs });
  },

  checkInactivityLock: (nowMs = Date.now()) => {
    const state = get();
    if (!state.isAuthenticated) return false;
    if (
      isSessionInactive({
        lastActivityAtMs: state.lastActivityAtMs,
        nowMs,
        inactivityMinutes: state.inactivityMinutes,
      })
    ) {
      get().lockSession('inactivity');
      return true;
    }
    return false;
  },

  createUser: (data) => {
    const state = get();
    if (state.users.length > 0) {
      const auth = isAuthenticatedAdmin(state);
      if (!auth.ok) {
        state.logAudit(
          'Segurança',
          'Ação bloqueada: Criar usuário',
          `E-mail alvo: ${data.email.trim().toLowerCase()} · Usuário: ${auth.actorName}`
        );
        return { ok: false, error: 'Apenas Administradores autenticados podem criar usuários.' };
      }
    }
    const exists = state.users.some(
      (u) => u.email.trim().toLowerCase() === data.email.trim().toLowerCase()
    );
    if (exists) {
      return { ok: false, error: 'Já existe um usuário cadastrado com este e-mail.' };
    }
    if (!/^\d{4}$/.test(data.pinPdv)) {
      return { ok: false, error: 'O PIN do PDV deve ter exatamente 4 dígitos numéricos.' };
    }
    if (!data.senha || data.senha.length < 6) {
      return { ok: false, error: 'A senha deve ter pelo menos 6 caracteres.' };
    }
    const newUser: TeamUser = {
      id: generateId(),
      nome: data.nome.trim(),
      email: data.email.trim().toLowerCase(),
      telefone: data.telefone.trim(),
      cargo: data.cargo.trim() || 'Colaborador',
      papelId: data.papelId,
      ativo: true,
      pinPdv: hashPin(data.pinPdv),
      comissaoPercent: data.comissaoPercent,
      senhaHash: hashPasswordWithSalt(data.senha),
      demonstracao: false,
    };
    set((s) => ({ users: [...s.users, newUser] }));
    get().logAudit('Equipe Usuários', 'Criou usuário', `${newUser.nome} (${newUser.papelId})`);
    return { ok: true };
  },

  toggleUserActive: (id) => {
    const state = get();
    if (state.users.length > 0) {
      const auth = isAuthenticatedAdmin(state);
      if (!auth.ok) {
        state.logAudit(
          'Segurança',
          'Ação bloqueada: Alterar status de usuário',
          `ID alvo: ${id} · Usuário: ${auth.actorName}`
        );
        return { ok: false, error: 'Apenas Administradores autenticados podem ativar ou desativar usuários.' };
      }
    }
    const { users } = state;
    const target = users.find((u) => u.id === id);
    if (!target) return { ok: false, error: 'Usuário não encontrado.' };

    const activeAdmins = users.filter((u) => u.papelId === 'admin' && u.ativo);
    if (target.papelId === 'admin' && target.ativo && activeAdmins.length <= 1) {
      return { ok: false, error: 'Não é possível desativar o último Administrador do sistema.' };
    }

    set((s) => ({
      users: s.users.map((u) => (u.id === id ? { ...u, ativo: !u.ativo } : u)),
    }));
    get().logAudit(
      'Equipe Usuários',
      'Alterou status',
      `${target.nome} → ${target.ativo ? 'Inativo' : 'Ativo'}`
    );
    return { ok: true };
  },

  deleteUserToTrash: (id) => {
    const state = get();
    if (state.users.length > 0) {
      const auth = isAuthenticatedAdmin(state);
      if (!auth.ok) {
        state.logAudit(
          'Segurança',
          'Ação bloqueada: Excluir usuário',
          `ID alvo: ${id} · Usuário: ${auth.actorName}`
        );
        return { ok: false, error: 'Apenas Administradores autenticados podem excluir usuários.' };
      }
    }
    const { users, currentUserId } = state;
    const target = users.find((u) => u.id === id);
    if (!target) return { ok: false, error: 'Usuário não encontrado.' };
    if (target.papelId === 'admin') {
      const admins = users.filter((u) => u.papelId === 'admin');
      if (admins.length <= 1) {
        return { ok: false, error: 'Impossível excluir o último Administrador do sistema.' };
      }
    }
    if (target.id === currentUserId) {
      return { ok: false, error: 'Você não pode excluir o usuário que está logado agora.' };
    }

    set((s) => ({
      users: s.users.filter((u) => u.id !== id),
      trashItems: [
        {
          id: generateId(),
          tabela: 'usuarios',
          nome: `${target.nome} (${target.email})`,
          excluidoEmIso: new Date().toISOString(),
          excluidoPor: s.users.find((u) => u.id === s.currentUserId)?.nome ?? 'Sistema',
          registroCompleto: { ...target },
        },
        ...s.trashItems,
      ],
    }));
    get().logAudit('Equipe Usuários', 'Moveu usuário para lixeira', target.nome);
    return { ok: true };
  },

  resetUserPassword: (id, newPassword) => {
    const state = get();
    if (state.users.length > 0) {
      const auth = isAuthenticatedAdmin(state);
      if (!auth.ok) {
        state.logAudit(
          'Segurança',
          'Ação bloqueada: Redefinir senha',
          `ID alvo: ${id} · Usuário: ${auth.actorName}`
        );
        return { ok: false, error: 'Apenas Administradores autenticados podem redefinir senhas.' };
      }
    }
    if (!newPassword || newPassword.length < 6) {
      return { ok: false, error: 'A nova senha deve ter pelo menos 6 caracteres.' };
    }
    const target = state.users.find((u) => u.id === id);
    if (!target) {
      return { ok: false, error: 'Usuário não encontrado.' };
    }
    set((s) => ({
      users: s.users.map((u) =>
        u.id === id
          ? { ...u, senhaHash: hashPasswordWithSalt(newPassword), demonstracao: false }
          : u
      ),
    }));
    get().logAudit('Equipe Usuários', 'Redefiniu senha', `${target.nome} (${target.email})`);
    return { ok: true };
  },

  verifyUserPin: (userId, pin) => {
    const user = get().users.find((u) => u.id === userId && u.ativo);
    if (!user) return false;
    const res = verifyPinWithUpgrade(pin, user.pinPdv);
    if (!res.valid) return false;
    if (res.upgradedHash) {
      set((s) => ({
        users: s.users.map((u) =>
          u.id === userId ? { ...u, pinPdv: res.upgradedHash! } : u
        ),
      }));
    }
    return true;
  },

  updateUserPin: (userId, newPin) => {
    const state = get();
    if (state.users.length > 0) {
      const auth = isAuthenticatedAdminOrSelf(state, userId);
      if (!auth.ok) {
        state.logAudit(
          'Segurança',
          'Ação bloqueada: Alterar PIN do PDV',
          `ID alvo: ${userId} · Usuário: ${auth.actorName}`
        );
        return { ok: false, error: 'Sem permissão para alterar o PIN deste usuário.' };
      }
    }
    if (!/^\d{4}$/.test(newPin)) {
      return { ok: false, error: 'O PIN do PDV deve ter exatamente 4 dígitos numéricos.' };
    }
    const target = state.users.find((u) => u.id === userId);
    if (!target) {
      return { ok: false, error: 'Usuário não encontrado.' };
    }
    set((s) => ({
      users: s.users.map((u) =>
        u.id === userId ? { ...u, pinPdv: hashPin(newPin) } : u
      ),
    }));
    get().logAudit('Equipe Usuários', 'Alterou PIN do PDV', `${target.nome} (${target.email})`);
    return { ok: true };
  },

  updateRoleSensitive: (roleId, patch) => {
    const state = get();
    const { user, isAuthenticated, isHeadlessTest } = getActivePermissionContext();
    if (!isHeadlessTest && (!isAuthenticated || !user || user.papelId !== 'admin')) {
      state.logAudit(
        'Segurança',
        'Ação bloqueada: Alterar permissão sensível',
        `Papel alvo: ${roleId} · Usuário: ${user?.nome ?? 'Não autenticado'}`
      );
      return;
    }
    set((s) => ({
      roles: s.roles.map((r) =>
        r.id === roleId ? { ...r, sensitive: { ...r.sensitive, ...patch } } : r
      ),
    }));
    get().logAudit(
      'Permissões',
      'Alterou permissão sensível',
      `${roleId}: ${Object.keys(patch).join(', ')}`
    );
  },

  restoreTrashItem: (id) => {
    const item = get().trashItems.find((t) => t.id === id);
    if (!item) {
      return { ok: false, error: 'Item não encontrado na lixeira.' };
    }
    if (item.registroCompleto === undefined || item.registroCompleto === null) {
      return {
        ok: false,
        error:
          'Este item antigo não possui o registro completo salvo para restauração automática e foi mantido na lixeira.',
      };
    }
    if (item.tabela !== 'usuarios') {
      return {
        ok: false,
        error: `A restauração automática para "${item.tabela}" não é suportada. O item foi mantido na lixeira.`,
      };
    }

    const raw = item.registroCompleto;
    if (
      !isPlainObject(raw) ||
      typeof raw.id !== 'string' ||
      !raw.id.trim() ||
      typeof raw.nome !== 'string' ||
      !raw.nome.trim() ||
      typeof raw.email !== 'string' ||
      !raw.email.trim() ||
      typeof raw.papelId !== 'string' ||
      !raw.papelId.trim() ||
      typeof raw.senhaHash !== 'string' ||
      !raw.senhaHash.trim()
    ) {
      return {
        ok: false,
        error: 'O registro completo deste usuário está corrompido ou incompleto. Item mantido na lixeira.',
      };
    }

    const restoredUser: TeamUser = {
      id: raw.id,
      nome: raw.nome,
      email: raw.email,
      telefone: typeof raw.telefone === 'string' ? raw.telefone : '',
      cargo: typeof raw.cargo === 'string' ? raw.cargo : 'Colaborador',
      papelId: raw.papelId as RoleId,
      ativo: typeof raw.ativo === 'boolean' ? raw.ativo : true,
      pinPdv: normalizePinForStorage(raw.pinPdv),
      comissaoPercent:
        typeof raw.comissaoPercent === 'number' && Number.isFinite(raw.comissaoPercent)
          ? raw.comissaoPercent
          : 0,
      senhaHash: raw.senhaHash,
      demonstracao: typeof raw.demonstracao === 'boolean' ? raw.demonstracao : false,
    };

    const normalizedEmail = restoredUser.email.trim().toLowerCase();
    const conflict = get().users.some(
      (u) => u.id === restoredUser.id || u.email.trim().toLowerCase() === normalizedEmail
    );
    if (conflict) {
      return {
        ok: false,
        error: `Já existe um usuário com o mesmo e-mail (${restoredUser.email}) ou identificador cadastrado. Item mantido na lixeira.`,
      };
    }

    set((s) => ({
      users: [...s.users, restoredUser],
      trashItems: s.trashItems.filter((t) => t.id !== id),
    }));
    get().logAudit('Lixeira', 'Restaurou item', `${item.tabela}: ${item.nome}`);
    return { ok: true };
  },

  completeFirstRunWizard: async (payload) => {
    const prevState = get();
    const beforeSnapshot = {
      company: prevState.company,
      rentalRules: prevState.rentalRules,
      users: prevState.users,
      currentUserId: prevState.currentUserId,
      isAuthenticated: prevState.isAuthenticated,
      lockedReason: prevState.lockedReason,
      lastActivityAtMs: prevState.lastActivityAtMs,
      adminConfigured: prevState.adminConfigured,
      wizardOpen: prevState.wizardOpen,
      auditLogs: prevState.auditLogs,
      trashItems: prevState.trashItems,
    };

    const emailNormalized = payload.adminEmail.trim().toLowerCase();
    const existingAdmin = prevState.users.find(
      (u) => u.email.trim().toLowerCase() === emailNormalized || u.id === prevState.currentUserId
    );
    const hasNewPassword = Boolean(payload.adminPassword && payload.adminPassword.length >= 6);

    const adminUser: TeamUser = {
      id: existingAdmin?.id && !FACTORY_DEMO_USER_IDS.has(existingAdmin.id)
        ? existingAdmin.id
        : `usr-${generateId()}`,
      nome: payload.adminName.trim() || existingAdmin?.nome || 'Administrador',
      email: emailNormalized || existingAdmin?.email || '',
      telefone: payload.company.telefone,
      cargo: 'Proprietário / Administrador',
      papelId: 'admin',
      ativo: true,
      pinPdv: /^\d{4}$/.test(payload.adminPin)
        ? hashPin(payload.adminPin)
        : existingAdmin?.pinPdv
        ? normalizePinForStorage(existingAdmin.pinPdv)
        : hashPin('0000'),
      comissaoPercent: 0,
      senhaHash: hasNewPassword
        ? hashPasswordWithSalt(payload.adminPassword)
        : existingAdmin?.senhaHash ?? hashPasswordWithSalt(generateId()),
      demonstracao: false,
    };

    const rawChave = (payload.company.chavePix || '').trim();
    const valPix = rawChave ? validateAndNormalizePixKey(rawChave) : null;
    const finalChavesPix: PixKeyEntry[] =
      Array.isArray(payload.company.chavesPix) && payload.company.chavesPix.length > 0
        ? payload.company.chavesPix
        : valPix && valPix.valid
        ? [
            {
              id: 'pix-wizard-initial',
              tipo: valPix.type,
              chave: valPix.normalized,
              descricao: 'Chave Principal',
              principal: true,
              criadaEm: new Date().toISOString(),
            },
          ]
        : [];

    const nextCompany: CompanyInfo = {
      ...payload.company,
      chavePix: valPix && valPix.valid ? valPix.normalized : payload.company.chavePix,
      chavesPix: finalChavesPix,
    };

    set((s) => ({
      company: nextCompany,
      rentalRules: { ...s.rentalRules, ...payload.rules },
      users: [
        adminUser,
        ...s.users.filter(
          (u) =>
            u.id !== adminUser.id &&
            u.email.trim().toLowerCase() !== adminUser.email &&
            !FACTORY_DEMO_USER_IDS.has(u.id)
        ),
      ],
      currentUserId: adminUser.id,
      isAuthenticated: true,
      lockedReason: null,
      lastActivityAtMs: Date.now(),
      adminConfigured: true,
      wizardOpen: payload.mode === 'zero' ? s.wizardOpen : false,
    }));

    if (payload.mode === 'demo') {
      get().logAudit('Primeiro uso', 'Concluiu assistente inicial', 'Modo: demo');
      saveAccessState(get());
      return { ok: true };
    }

    try {
      saveAccessState(get());
      const { purgeAllDemoData } = await import('./demoCleanup');
      const purgeResult = await purgeAllDemoData();
      set({ wizardOpen: false });
      get().logAudit(
        'Primeiro uso',
        'Concluiu assistente inicial',
        `Modo: zero · ${purgeResult.clientesRemovidos} clientes, ${purgeResult.produtosRemovidos} produtos e ${purgeResult.locacoesRemovidas} locações de exemplo removidos`
      );
      saveAccessState(get());
      return { ok: true, purgeResult };
    } catch (err) {
      set(beforeSnapshot);
      saveAccessState(get());
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível limpar os dados de demonstração. Nenhum dado foi alterado.';
      return { ok: false, error: message };
    }
  },
}));

if (migratedPinOnHydration) {
  saveAccessState(useAccessStore.getState());
}

// Persiste automaticamente qualquer alteração de acesso, empresa, regras, modelos e auditoria
useAccessStore.subscribe((state) => {
  saveAccessState(state);
});

registerStoreRehydrator(ACCESS_STORAGE_KEY, () => {
  const nextLoad = loadAccessState();
  const nextPersisted = nextLoad.data;
  const rawUsers: TeamUser[] =
    !nextLoad.corrupted && Array.isArray(nextPersisted?.users) ? nextPersisted.users : [];
  const nextAdminCfg = Boolean(nextPersisted?.adminConfigured);
  const nonDemo = rawUsers.filter((u) => !isFactoryNonAdminDemo(u));
  const hasCustomAdmin = nonDemo.some(
    (u) => u.papelId === 'admin' && u.ativo && !isLegacyUnclaimedAdmin(u, nextAdminCfg)
  );
  const filteredUsers: TeamUser[] = hasCustomAdmin
    ? nonDemo.filter((u) => !isLegacyUnclaimedAdmin(u, nextAdminCfg))
    : nonDemo;
  const nextUsers: TeamUser[] = filteredUsers.map((u) =>
    isPlaintextPin(u.pinPdv) ? { ...u, pinPdv: hashPin(u.pinPdv) } : u
  );
  const rawCompany: CompanyInfo =
    nextPersisted?.company &&
    typeof nextPersisted.company === 'object' &&
    !Array.isArray(nextPersisted.company)
      ? { ...DEFAULT_COMPANY_INFO, ...nextPersisted.company }
      : DEFAULT_COMPANY_INFO;
  const rawChave = (rawCompany.chavePix || '').trim();
  const rawVal = rawChave ? validateAndNormalizePixKey(rawChave) : null;
  const pixList: PixKeyEntry[] =
    Array.isArray(rawCompany.chavesPix) && rawCompany.chavesPix.length > 0
      ? rawCompany.chavesPix
      : rawVal && rawVal.valid
      ? [
          {
            id: 'pix-migrated-default',
            tipo: rawVal.type,
            chave: rawVal.normalized,
            descricao: 'Chave Principal',
            principal: true,
            criadaEm: new Date().toISOString(),
          },
        ]
      : [];
  const principalPix = pixList.find((k) => k.principal) ?? pixList[0];

  suppressAccessAutoSave = true;
  try {
    useAccessStore.setState({
      users: nextUsers,
      roles:
        Array.isArray(nextPersisted?.roles) && nextPersisted.roles.length > 0
          ? nextPersisted.roles.map((savedRole) => {
              const def = DEFAULT_ROLES.find((d) => d.id === savedRole.id);
              return def
                ? { ...savedRole, modules: { ...def.modules, ...(savedRole.modules || {}) } }
                : savedRole;
            })
          : DEFAULT_ROLES,
      accessCorrupted: nextLoad.corrupted,
      adminConfigured: nextAdminCfg || hasCustomAdmin,
      recoveryKeyHash:
        typeof nextPersisted?.recoveryKeyHash === 'string' && nextPersisted.recoveryKeyHash.trim()
          ? nextPersisted.recoveryKeyHash
          : null,
      company: {
        ...rawCompany,
        chavePix: principalPix ? principalPix.chave : rawCompany.chavePix,
        chavesPix: pixList,
      },
      rentalRules:
        nextPersisted?.rentalRules &&
        typeof nextPersisted.rentalRules === 'object' &&
        !Array.isArray(nextPersisted.rentalRules)
          ? { ...DEFAULT_RENTAL_RULES, ...nextPersisted.rentalRules }
          : DEFAULT_RENTAL_RULES,
      templates: nextLoad.corrupted
        ? []
        : Array.isArray(nextPersisted?.templates) && nextPersisted.templates.length > 0
        ? nextPersisted.templates
        : DEFAULT_TEMPLATES,
      auditLogs: nextLoad.corrupted
        ? []
        : Array.isArray(nextPersisted?.auditLogs)
        ? nextPersisted.auditLogs
        : [],
      trashItems: nextLoad.corrupted
        ? []
        : Array.isArray(nextPersisted?.trashItems)
        ? nextPersisted.trashItems
        : [],
      inactivityMinutes: normalizeInactivityMinutes(
        typeof nextPersisted?.inactivityMinutes === 'number'
          ? nextPersisted.inactivityMinutes
          : DEFAULT_INACTIVITY_MINUTES
      ),
      maskCpfDefault:
        typeof nextPersisted?.maskCpfDefault === 'boolean' ? nextPersisted.maskCpfDefault : true,
      printFormat:
        nextPersisted?.printFormat === '80mm' || nextPersisted?.printFormat === 'a4'
          ? nextPersisted.printFormat
          : 'a4',
      printHeader:
        typeof nextPersisted?.printHeader === 'string'
          ? nextPersisted.printHeader
          : 'Sua empresa · Excelência para o seu evento',
      printFooter:
        typeof nextPersisted?.printFooter === 'string'
          ? nextPersisted.printFooter
          : 'Agradecemos a preferência!',
      alertLeadHours:
        typeof nextPersisted?.alertLeadHours === 'number' ? nextPersisted.alertLeadHours : 24,
    });
  } finally {
    suppressAccessAutoSave = false;
  }
});
