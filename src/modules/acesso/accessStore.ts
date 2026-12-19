import { create } from 'zustand';
import { generateId } from '../../shared/utils';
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
  RentalRules,
  RoleDefinition,
  RoleId,
  TeamUser,
  TrashItem,
} from './types';

export interface LoginResult {
  ok: boolean;
  error?: string;
  lockedSeconds?: number;
}

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000; // 60s de bloqueio temporário após 5 erros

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
  restoreTrashItem: (id: string) => void;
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

export const useAccessStore = create<AccessStoreState>((set, get) => ({
  users: initialUsers,
  roles: DEFAULT_ROLES,
  currentUserId: initialUsers[0].id,
  company: DEFAULT_COMPANY_INFO,
  rentalRules: DEFAULT_RENTAL_RULES,
  templates: DEFAULT_TEMPLATES,
  auditLogs: [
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
  trashItems: [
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
  inactivityMinutes: 30,
  maskCpfDefault: true,
  printFormat: 'a4',
  printHeader: 'ZiNC Decor & Festas · Excelência para o seu evento',
  printFooter: 'Agradecemos a preferência! Siga @zincdecorfestas',
  alertLeadHours: 24,

  setLoginOpen: (loginOpen) => set({ loginOpen }),
  setWizardOpen: (wizardOpen) => set({ wizardOpen }),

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
    set((s) => ({ company: { ...s.company, ...patch } }));
    get().logAudit('Administração', 'Atualizou dados da empresa', Object.keys(patch).join(', '));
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
    if (!item) return;
    set((s) => ({ trashItems: s.trashItems.filter((t) => t.id !== id) }));
    get().logAudit('Lixeira', 'Restaurou item', `${item.tabela}: ${item.nome}`);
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
    set((s) => ({
      company: payload.company,
      rentalRules: { ...s.rentalRules, ...payload.rules },
      users: [adminUser, ...s.users.filter((u) => u.email !== adminUser.email)],
      currentUserId: adminUser.id,
      wizardOpen: false,
    }));
    get().logAudit('Primeiro uso', 'Concluiu assistente inicial', `Modo: ${payload.mode}`);
  },
}));
