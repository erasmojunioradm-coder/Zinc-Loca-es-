import { create } from 'zustand';
import { generateId } from '../../shared/utils';
import {
  isPlainObject,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { hashPasswordWithSalt, verifyPassword } from './crypto';
import {
  DEFAULT_COMPANY_INFO,
  DEFAULT_RENTAL_RULES,
  DEFAULT_ROLES,
  DEFAULT_TEMPLATES,
} from './defaults';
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

export interface LoginResult {
  ok: boolean;
  error?: string;
  lockedSeconds?: number;
}

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000; // 60s de bloqueio temporário após 5 erros
export const ACCESS_STORAGE_KEY = 'zinc_acesso_v1';

interface PersistedAccessState {
  users: TeamUser[];
  roles: RoleDefinition[];
  currentUserId: string;
  company: CompanyInfo;
  rentalRules: RentalRules;
  templates: DocumentTemplate[];
  auditLogs: AuditEntry[];
  trashItems: TrashItem[];
  inactivityMinutes: number;
  maskCpfDefault: boolean;
  printFormat: '80mm' | 'a4';
  printHeader: string;
  printFooter: string;
  alertLeadHours: number;
}

function saveAccessState(state: AccessStoreState): void {
  const payload: PersistedAccessState = {
    users: state.users,
    roles: state.roles,
    currentUserId: state.currentUserId,
    company: state.company,
    rentalRules: state.rentalRules,
    templates: state.templates,
    auditLogs: state.auditLogs.slice(0, 120),
    trashItems: state.trashItems,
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
  resetUserPassword: (id: string, newPassword: string) => void;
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
  }) => void;
}

const initialUsers: TeamUser[] = [
  {
    id: 'usr-admin-demo',
    nome: 'Erasmo Lemos Sousa Júnior',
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
    nome: 'Ana Paula Mendes',
    email: 'atendimento@zinc.com.br',
    telefone: '(11) 97777-2020',
    cargo: 'Consultora de Eventos',
    papelId: 'atendimento',
    ativo: true,
    pinPdv: '2244',
    comissaoPercent: 5,
    senhaHash: hashPasswordWithSalt('Atend@2026'),
    demonstracao: true,
  },
  {
    id: 'usr-oper-demo',
    nome: 'Carlos Lima',
    email: 'estoque@zinc.com.br',
    telefone: '(11) 96666-3030',
    cargo: 'Estoquista e Conferência',
    papelId: 'operacao',
    ativo: true,
    pinPdv: '3355',
    comissaoPercent: 0,
    senhaHash: hashPasswordWithSalt('Estoq@2026'),
    demonstracao: true,
  },
];

const accessLoad = loadAccessState();
const persistedAccess = accessLoad.data;
const hydratedUsers = accessLoad.corrupted
  ? []
  : Array.isArray(persistedAccess?.users) && persistedAccess.users.length > 0
  ? persistedAccess.users
  : initialUsers;
const hydratedCurrentUserId =
  persistedAccess?.currentUserId &&
  hydratedUsers.some((u) => u.id === persistedAccess.currentUserId)
    ? persistedAccess.currentUserId
    : hydratedUsers[0]?.id ?? '';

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
  currentUserId: hydratedCurrentUserId,
  company: (() => {
    const rawCompany: CompanyInfo =
      persistedAccess?.company &&
      typeof persistedAccess.company === 'object' &&
      !Array.isArray(persistedAccess.company)
        ? { ...DEFAULT_COMPANY_INFO, ...persistedAccess.company }
        : DEFAULT_COMPANY_INFO;

    const rawChave = (rawCompany.chavePix || '').trim();
    const rawVal = rawChave ? validateAndNormalizePixKey(rawChave) : null;

    const list: PixKeyEntry[] = Array.isArray(rawCompany.chavesPix) && rawCompany.chavesPix.length > 0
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
    : [
        {
          id: 'aud-1',
          dataIso: new Date().toISOString(),
          usuario: 'Erasmo Lemos Sousa Júnior',
          acao: 'Configuração inicial',
          modulo: 'Administração',
          detalhe: 'Regras padrão da locação carregadas (valor único, devolução evento + 2 dias).',
        },
        {
          id: 'aud-2',
          dataIso: new Date(Date.now() - 3600_000).toISOString(),
          usuario: 'Ana Paula Mendes',
          acao: 'Login realizado',
          modulo: 'Acesso',
          detalhe: 'Sessão iniciada como Atendimento/Vendas.',
        },
      ],
  trashItems: accessLoad.corrupted
    ? []
    : Array.isArray(persistedAccess?.trashItems)
    ? persistedAccess.trashItems
    : [
        {
          id: 'tr-1',
          tabela: 'orcamentos',
          nome: 'ORC-2026-0092 · Evento cancelado (demo)',
          excluidoEmIso: new Date(Date.now() - 86_400_000).toISOString(),
          excluidoPor: 'Erasmo Lemos Sousa Júnior',
        },
      ],
  loginOpen: false,
  wizardOpen: false,
  failedAttempts: 0,
  lockedUntilMs: 0,
  inactivityMinutes:
    typeof persistedAccess?.inactivityMinutes === 'number'
      ? persistedAccess.inactivityMinutes
      : 30,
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
      : 'ZiNC Decor & Festas · Excelência para o seu evento',
  printFooter:
    typeof persistedAccess?.printFooter === 'string'
      ? persistedAccess.printFooter
      : 'Agradecemos a preferência! Siga @zincdecorfestas',
  alertLeadHours:
    typeof persistedAccess?.alertLeadHours === 'number'
      ? persistedAccess.alertLeadHours
      : 24,

  setLoginOpen: (loginOpen) => set({ loginOpen }),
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
        nextCompany.chavePix = principalKey ? principalKey.chave : (nextCompany.chavePix || '');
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
      descricao: (input.descricao ?? '').trim() || `${val.label} ${input.banco ? `(${input.banco})` : ''}`.trim(),
      titular: (input.titular ?? '').trim() || undefined,
      banco: (input.banco ?? '').trim() || undefined,
      principal: makePrincipal,
      criadaEm: new Date().toISOString(),
    };

    const nextKeys: PixKeyEntry[] = makePrincipal
      ? [...currentKeys.map((k) => ({ ...k, principal: false })), newKey]
      : [...currentKeys, newKey];

    const actor = actorName || get().users.find((u) => u.id === get().currentUserId)?.nome || 'Administrador';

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

    const actor = actorName || get().users.find((u) => u.id === get().currentUserId)?.nome || 'Administrador';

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

    const actor = actorName || get().users.find((u) => u.id === get().currentUserId)?.nome || 'Administrador';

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

  setInactivityMinutes: (inactivityMinutes) => set({ inactivityMinutes }),
  setAlertLeadHours: (alertLeadHours) => set({ alertLeadHours }),

  attemptLogin: (email, password) => {
    const now = Date.now();
    const { lockedUntilMs, failedAttempts, users } = get();
    if (lockedUntilMs > now) {
      const secs = Math.ceil((lockedUntilMs - now) / 1000);
      return {
        ok: false,
        lockedSeconds: secs,
        error: `Muitas tentativas erradas. Aguarde ${secs} segundo(s) para tentar novamente.`,
      };
    }

    const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !user.ativo || !verifyPassword(password, user.senhaHash)) {
      const nextAttempts = failedAttempts + 1;
      const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;
      set({
        failedAttempts: shouldLock ? 0 : nextAttempts,
        lockedUntilMs: shouldLock ? now + LOCKOUT_MS : 0,
      });
      get().logAudit('Acesso', 'Falha de login', `Tentativa para "${email}" (${nextAttempts}/${MAX_LOGIN_ATTEMPTS})`);
      return {
        ok: false,
        error: shouldLock
          ? 'Acesso bloqueado temporariamente por 60 segundos após 5 tentativas incorretas.'
          : `E-mail ou senha incorretos (${nextAttempts} de ${MAX_LOGIN_ATTEMPTS} tentativas).`,
      };
    }

    set({ currentUserId: user.id, loginOpen: false, failedAttempts: 0, lockedUntilMs: 0 });
    get().logAudit('Acesso', 'Login realizado', `Entrou como ${user.nome} (${user.papelId}).`);
    return { ok: true };
  },

  createUser: (data) => {
    const exists = get().users.some((u) => u.email.toLowerCase() === data.email.trim().toLowerCase());
    if (exists) {
      return { ok: false, error: 'Já existe um usuário cadastrado com este e-mail.' };
    }
    const newUser: TeamUser = {
      id: generateId(),
      nome: data.nome.trim(),
      email: data.email.trim().toLowerCase(),
      telefone: data.telefone.trim(),
      cargo: data.cargo.trim() || 'Colaborador',
      papelId: data.papelId,
      ativo: true,
      pinPdv: data.pinPdv,
      comissaoPercent: data.comissaoPercent,
      senhaHash: hashPasswordWithSalt(data.senha),
      demonstracao: false,
    };
    set((s) => ({ users: [...s.users, newUser] }));
    get().logAudit('Equipe Usuários', 'Criou usuário', `${newUser.nome} (${newUser.papelId})`);
    return { ok: true };
  },

  toggleUserActive: (id) => {
    const { users } = get();
    const target = users.find((u) => u.id === id);
    if (!target) return { ok: false, error: 'Usuário não encontrado.' };

    const activeAdmins = users.filter((u) => u.papelId === 'admin' && u.ativo);
    if (target.papelId === 'admin' && target.ativo && activeAdmins.length <= 1) {
      return { ok: false, error: 'Não é possível desativar o último Administrador do sistema.' };
    }

    set((s) => ({
      users: s.users.map((u) => (u.id === id ? { ...u, ativo: !u.ativo } : u)),
    }));
    get().logAudit('Equipe Usuários', 'Alterou status', `${target.nome} → ${target.ativo ? 'Inativo' : 'Ativo'}`);
    return { ok: true };
  },

  deleteUserToTrash: (id) => {
    const { users, currentUserId } = get();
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
    set((s) => ({
      users: s.users.map((u) =>
        u.id === id ? { ...u, senhaHash: hashPasswordWithSalt(newPassword) } : u
      ),
    }));
    get().logAudit('Equipe Usuários', 'Redefiniu senha', id);
  },

  updateRoleSensitive: (roleId, patch) => {
    set((s) => ({
      roles: s.roles.map((r) =>
        r.id === roleId ? { ...r, sensitive: { ...r.sensitive, ...patch } } : r
      ),
    }));
    get().logAudit('Permissões', 'Alterou permissão sensível', `${roleId}: ${Object.keys(patch).join(', ')}`);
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
      pinPdv: typeof raw.pinPdv === 'string' ? raw.pinPdv : '',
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

  completeFirstRunWizard: (payload) => {
    const adminUser: TeamUser = {
      id: generateId(),
      nome: payload.adminName.trim(),
      email: payload.adminEmail.trim().toLowerCase(),
      telefone: payload.company.telefone,
      cargo: 'Proprietário / Administrador',
      papelId: 'admin',
      ativo: true,
      pinPdv: payload.adminPin,
      comissaoPercent: 0,
      senhaHash: hashPasswordWithSalt(payload.adminPassword),
      demonstracao: payload.mode === 'demo',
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

    set((s) => ({
      company: {
        ...payload.company,
        chavePix: valPix && valPix.valid ? valPix.normalized : payload.company.chavePix,
        chavesPix: finalChavesPix,
      },
      rentalRules: { ...s.rentalRules, ...payload.rules },
      users: [adminUser, ...s.users.filter((u) => u.email !== adminUser.email)],
      currentUserId: adminUser.id,
      wizardOpen: false,
    }));
    get().logAudit('Primeiro uso', 'Concluiu assistente inicial', `Modo: ${payload.mode}`);
  },
}));

// Persiste automaticamente qualquer alteração de acesso, empresa, regras, modelos e auditoria
useAccessStore.subscribe((state) => {
  saveAccessState(state);
});
