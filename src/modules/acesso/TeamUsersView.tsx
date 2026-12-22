import React, { useState } from 'react';
import { KeyRound, Plus, Shield, Trash2, UserCog, UserCheck, UserX } from 'lucide-react';
import { z } from 'zod';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincPagination,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { useAccessStore } from './accessStore';
import { evaluatePasswordStrength } from './crypto';
import type { RoleId } from './types';

const UserFormSchema = z.object({
  nome: z.string().min(3, 'Informe o nome completo (mín. 3 letras).'),
  email: z.string().email('Informe um e-mail válido.'),
  telefone: z.string().min(8, 'Informe um telefone válido.'),
  cargo: z.string().min(2, 'Informe o cargo.'),
  pinPdv: z.string().regex(/^\d{4}$/, 'O PIN do PDV deve ter 4 dígitos.'),
  comissaoPercent: z.number().min(0).max(50),
  senha: z.string().min(6, 'A senha precisa ter pelo menos 6 caracteres.'),
});

const SENSITIVE_LABELS: Array<{
  key: keyof ReturnType<typeof useAccessStore.getState>['roles'][number]['sensitive'];
  label: string;
}> = [
  { key: 'alterarDevolucaoSugerida', label: 'Alterar data de devolução sugerida' },
  { key: 'liberarRetiradaSemSinal', label: 'Liberar retirada sem sinal' },
  { key: 'aprovarAditivo', label: 'Aprovar aditivo de contrato' },
  { key: 'cancelarContratoAssinado', label: 'Cancelar contrato assinado' },
  { key: 'perdoarAtrasoOuDano', label: 'Perdoar ou reduzir atraso / dano' },
  { key: 'ajustarEstoque', label: 'Ajustar estoque manualmente' },
  { key: 'verCustosELucro', label: 'Ver custos e lucro estimado' },
  { key: 'verFinanceiro', label: 'Acessar módulo Financeiro' },
  { key: 'fecharCaixa', label: 'Fechar caixa do PDV' },
  { key: 'alterarRegrasLocacao', label: 'Alterar regras da locação' },
];

export const TeamUsersView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const {
    users,
    roles,
    auditLogs,
    createUser,
    toggleUserActive,
    deleteUserToTrash,
    resetUserPassword,
    updateRoleSensitive,
  } = useAccessStore();

  const [activeTab, setActiveTab] = useState('Usuários');
  const [selectedRoleId, setSelectedRoleId] = useState<RoleId>('atendimento');
  const [createOpen, setCreateOpen] = useState(false);
  const [auditPage, setAuditPage] = useState(1);

  // Form state
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cargo, setCargo] = useState('Atendente');
  const [papelId, setPapelId] = useState<RoleId>('atendimento');
  const [pinPdv, setPinPdv] = useState('4455');
  const [comissao, setComissao] = useState('5');
  const [senha, setSenha] = useState('Zinc@123');
  const [formErr, setFormErr] = useState<string | null>(null);

  const strength = evaluatePasswordStrength(senha);
  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? roles[0];

  const auditPageSize = 7;
  const auditTotalPages = Math.max(1, Math.ceil(auditLogs.length / auditPageSize));
  const pagedAudit = auditLogs.slice((auditPage - 1) * auditPageSize, auditPage * auditPageSize);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = UserFormSchema.safeParse({
      nome,
      email,
      telefone,
      cargo,
      pinPdv,
      comissaoPercent: Number(comissao) || 0,
      senha,
    });
    if (!parsed.success) {
      setFormErr(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
      return;
    }
    const res = createUser({ ...parsed.data, papelId });
    if (!res.ok) {
      setFormErr(res.error ?? 'Erro ao criar usuário.');
      return;
    }
    setCreateOpen(false);
    setNome('');
    setEmail('');
    setTelefone('');
    setFormErr(null);
    onNotify(`Usuário "${parsed.data.nome}" criado! Teste entrar com ele em "Trocar usuário".`, 'success');
  };

  return (
    <div className="w-full h-full flex flex-col gap-4 p-[1.25rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#E8EEFC] border border-[#CFDCF8] flex items-center justify-center">
            <UserCog className="w-5 h-5 text-[#163BB8]" />
          </div>
          <div>
            <h1 className="text-[1.25rem] font-bold text-[#0E1A3B]">Equipe Usuários</h1>
            <p className="text-[0.8rem] text-[#526082]">
              Logins, papéis, matriz de permissões sensíveis e atividade da equipe.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ZincTabs
            tabs={['Usuários', 'Papéis e permissões', 'Atividade da equipe']}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
          <ZincButton size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Novo usuário
          </ZincButton>
        </div>
      </div>

      {activeTab === 'Usuários' && (
        <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="grid grid-cols-[1.5fr_1.3fr_1fr_0.6fr_0.6fr_0.9fr] bg-[#F3F6FC] border-b border-[#DCE3F2] px-4 py-2.5 text-[0.74rem] font-bold text-[#2E3D66] shrink-0">
            <span>Nome</span>
            <span>E-mail</span>
            <span>Papel</span>
            <span>Comissão</span>
            <span>Status</span>
            <span className="text-right">Ações</span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5FC]">
            {users.map((u) => {
              const role = roles.find((r) => r.id === u.papelId);
              return (
                <div
                  key={u.id}
                  className="grid grid-cols-[1.5fr_1.3fr_1fr_0.6fr_0.6fr_0.9fr] items-center px-4 py-2.5 text-[0.8rem] hover:bg-[#FAF9FF]"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-semibold text-[#0E1A3B] truncate">{u.nome}</p>
                    <p className="text-[0.68rem] text-[#526082] truncate">{u.cargo}</p>
                  </div>
                  <span className="text-[#2E3D66] truncate pr-2">{u.email}</span>
                  <span>
                    <ZincStatusTag label={role?.name ?? u.papelId} />
                  </span>
                  <span className="zinc-tabular text-[#2E3D66]">{u.comissaoPercent}%</span>
                  <span>
                    <ZincStatusTag
                      label={u.ativo ? 'Ativo' : 'Inativo'}
                      bg={u.ativo ? '#E7F8EE' : '#FEE2E2'}
                      color={u.ativo ? '#15803D' : '#B91C1C'}
                    />
                  </span>
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      title="Redefinir senha para Zinc@123"
                      onClick={() => {
                        resetUserPassword(u.id, 'Zinc@123');
                        onNotify(`Senha de ${u.nome} redefinida para Zinc@123.`, 'info');
                      }}
                      className="p-1.5 rounded-lg text-[#526082] hover:bg-[#E8EEFC] hover:text-[#163BB8] cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={u.ativo ? 'Desativar' : 'Ativar'}
                      onClick={() => {
                        const res = toggleUserActive(u.id);
                        if (!res.ok) onNotify(res.error ?? 'Erro', 'warning');
                        else onNotify(`Status de ${u.nome} atualizado.`, 'success');
                      }}
                      className="p-1.5 rounded-lg text-[#526082] hover:bg-[#E8EEFC] hover:text-[#163BB8] cursor-pointer"
                    >
                      {u.ativo ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      title="Mover para lixeira"
                      onClick={() => {
                        const res = deleteUserToTrash(u.id);
                        if (!res.ok) onNotify(res.error ?? 'Erro', 'warning');
                        else onNotify(`${u.nome} movido para a lixeira.`, 'info');
                      }}
                      className="p-1.5 rounded-lg text-[#526082] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </ZincCard>
      )}

      {activeTab === 'Papéis e permissões' && (
        <div className="flex-1 min-h-0 grid grid-cols-[17rem_1fr] gap-4">
          <ZincCard className="p-3 flex flex-col gap-1.5">
            <h2 className="text-[0.82rem] font-bold text-[#526082] px-2 py-1">Papéis da equipe</h2>
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRoleId(r.id)}
                className={`text-left px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                  r.id === selectedRoleId
                    ? 'bg-[#E8EEFC] border-[#163BB8] text-[#163BB8]'
                    : 'bg-white border-[#DCE3F2] text-[#0E1A3B] hover:bg-[#F5F8FE]'
                }`}
              >
                <p className="text-[0.82rem] font-bold">{r.name}</p>
                <p className="text-[0.68rem] text-[#526082] truncate">{r.description}</p>
              </button>
            ))}
          </ZincCard>

          <ZincCard className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[1rem] font-bold text-[#0E1A3B] flex items-center gap-2">
                  <Shield className="w-4.5 h-4.5 text-[#163BB8]" />
                  {selectedRole.name} — Ações sensíveis
                </h2>
                <p className="text-[0.76rem] text-[#526082]">
                  Desconto máximo permitido:{' '}
                  <strong className="text-[#163BB8]">{selectedRole.sensitive.maxDescontoPercent}%</strong>
                </p>
              </div>
              <span className="text-[0.72rem] text-[#526082]">
                As alterações refletem imediatamente no menu.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0 content-start">
              {SENSITIVE_LABELS.map((item) => {
                const checked = Boolean(selectedRole.sensitive[item.key]);
                return (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] text-[0.78rem] cursor-pointer"
                  >
                    <span className="font-medium text-[#0E1A3B]">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={selectedRole.id === 'admin'}
                      onChange={(e) => {
                        updateRoleSensitive(selectedRole.id, {
                          [item.key]: e.target.checked,
                        });
                        onNotify('Permissão atualizada.', 'success');
                      }}
                      className="w-4 h-4 accent-[#163BB8]"
                    />
                  </label>
                );
              })}
            </div>
          </ZincCard>
        </div>
      )}

      {activeTab === 'Atividade da equipe' && (
        <ZincCard className="flex-1 min-h-0 flex flex-col p-4 gap-3">
          <div className="flex-1 min-h-0 divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl overflow-hidden">
            {pagedAudit.map((entry) => (
              <div
                key={entry.id}
                className="grid grid-cols-[10rem_11rem_10rem_1fr] items-center px-4 py-2.5 text-[0.78rem]"
              >
                <span className="font-mono text-[0.7rem] text-[#526082] zinc-tabular">
                  {new Date(entry.dataIso).toLocaleString('pt-BR')}
                </span>
                <span className="font-semibold text-[#0E1A3B] truncate pr-2">{entry.usuario}</span>
                <span className="text-[#163BB8] font-semibold truncate pr-2">{entry.acao}</span>
                <span className="text-[#526082] truncate">{entry.detalhe}</span>
              </div>
            ))}
          </div>
          <ZincPagination
            page={auditPage}
            totalPages={auditTotalPages}
            totalItems={auditLogs.length}
            onChange={setAuditPage}
          />
        </ZincCard>
      )}

      <ZincModal
        open={createOpen}
        title="Novo usuário da equipe"
        subtitle="Defina papel, comissão do vendedor e senha de acesso."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <ZincInput label="Nome completo" value={nome} onChange={(e) => setNome(e.target.value)} />
            <ZincInput label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <ZincInput label="Telefone / WhatsApp" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
            <ZincInput label="Cargo" value={cargo} onChange={(e) => setCargo(e.target.value)} />
            <ZincSelect
              label="Papel"
              value={papelId}
              onChange={(e) => setPapelId(e.target.value as RoleId)}
              options={roles.map((r) => ({ value: r.id, label: r.name }))}
            />
            <div className="grid grid-cols-2 gap-2">
              <ZincInput
                label="PIN PDV"
                maxLength={4}
                value={pinPdv}
                onChange={(e) => setPinPdv(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
              <ZincInput
                label="Comissão %"
                type="number"
                value={comissao}
                onChange={(e) => setComissao(e.target.value)}
              />
            </div>
            <div className="col-span-2">
              <ZincInput
                label="Senha inicial"
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
              <div className="flex items-center gap-2 mt-1">
                <div className="flex-1 h-1.5 rounded-full bg-[#DCE3F2] overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${(strength.score / 4) * 100}%`, backgroundColor: strength.color }}
                  />
                </div>
                <span className="text-[0.68rem] font-bold" style={{ color: strength.color }}>
                  {strength.label}
                </span>
              </div>
            </div>
          </div>

          {formErr && <p className="text-[0.74rem] text-[#DC2626] font-semibold">{formErr}</p>}

          <div className="flex justify-end gap-2 mt-2">
            <ZincButton variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </ZincButton>
            <ZincButton type="submit">Criar usuário</ZincButton>
          </div>
        </form>
      </ZincModal>
    </div>
  );
};
