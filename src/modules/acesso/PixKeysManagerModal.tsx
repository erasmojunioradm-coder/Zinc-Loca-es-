import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Plus,
  QrCode,
  Shield,
  Star,
  Trash2,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import {
  DEFAULT_COMPANY_DISPLAY_NAME,
  resolveCompanyDisplayName,
} from '../../config/brand.config';
import { PixQrCodeSvg } from '../../shared/ui/PixQrCodeSvg';
import { formatBRL } from '../../shared/utils/money';
import {
  buildPixBrCodeResult,
  formatPixKeyForDisplay,
  validateAndNormalizePixKey,
  type PixKeyType,
} from '../../shared/utils/pix';
import { useAccessStore } from './accessStore';
import { getActivePermissionContext } from './permissions';
import type { PixKeyEntry } from './types';

export const PixKeysManagerModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, onClose, onNotify }) => {
  const company = useAccessStore((s) => s.company);
  const users = useAccessStore((s) => s.users);
  const roles = useAccessStore((s) => s.roles);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const addPixKey = useAccessStore((s) => s.addPixKey);
  const setPrincipalPixKey = useAccessStore((s) => s.setPrincipalPixKey);
  const removePixKey = useAccessStore((s) => s.removePixKey);

  const isAuthenticated = useAccessStore((s) => s.isAuthenticated);
  const { isHeadlessTest } = getActivePermissionContext();
  const currentUser = users.find((u) => u.id === currentUserId && u.ativo) ?? null;
  const currentRole = currentUser ? roles.find((r) => r.id === currentUser.papelId) : null;
  const isAdmin =
    isHeadlessTest ||
    Boolean(
      isAuthenticated &&
        currentRole &&
        (currentRole.id === 'admin' ||
          currentRole.sensitive?.alterarRegrasLocacao ||
          currentRole.sensitive?.verFinanceiro)
    );

  const chaves: PixKeyEntry[] =
    Array.isArray(company.chavesPix) && company.chavesPix.length > 0
      ? company.chavesPix
      : company.chavePix && company.chavePix.trim()
      ? [
          {
            id: 'pix-migrated-default',
            tipo: validateAndNormalizePixKey(company.chavePix).valid
              ? (validateAndNormalizePixKey(company.chavePix) as { valid: true; type: PixKeyType }).type
              : 'email',
            chave: company.chavePix,
            descricao: 'Chave Principal',
            principal: true,
            criadaEm: new Date().toISOString(),
          },
        ]
      : [];

  // Estados do formulário de criação
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedTipo, setSelectedTipo] = useState<PixKeyType>('cnpj');
  const [chaveInput, setChaveInput] = useState('');
  const [descricaoInput, setDescricaoInput] = useState('');
  const [bancoInput, setBancoInput] = useState('');
  const [titularInput, setTitularInput] = useState('');
  const [makePrincipal, setMakePrincipal] = useState(false);

  // Confirmação inline de exclusão (sem window.confirm para funcionar em iframe)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Estado do modal de teste de QR Code
  const [testKey, setTestKey] = useState<PixKeyEntry | null>(null);
  const [testValorCents, setTestValorCents] = useState(1);

  if (!open) return null;

  // Validação em tempo real
  const validation = chaveInput.trim() ? validateAndNormalizePixKey(chaveInput) : null;

  const handleChaveInputChange = (val: string) => {
    // Se o usuário selecionou 'phone' e digitou um número sem +, facilita adicionando o +55 se for DDD + número
    if (selectedTipo === 'phone' && val.length > 0 && !val.startsWith('+')) {
      const digits = val.replace(/\D/g, '');
      if (digits.startsWith('55') && digits.length >= 4) {
        setChaveInput(`+${digits}`);
        return;
      }
      if (digits.length >= 2) {
        setChaveInput(`+55${digits}`);
        return;
      }
    }
    setChaveInput(val);
  };

  const handleSaveNewKey = () => {
    if (!isAdmin) {
      onNotify('Apenas administradores podem cadastrar chaves Pix.', 'warning');
      return;
    }

    if (!chaveInput.trim()) {
      onNotify('Digite a chave Pix.', 'warning');
      return;
    }

    const check = validateAndNormalizePixKey(chaveInput);
    if (!check.valid) {
      onNotify(check.reason, 'warning');
      return;
    }

    const res = addPixKey(
      {
        tipo: check.type,
        chave: check.normalized,
        descricao: descricaoInput.trim() || `${check.label}${bancoInput ? ` · ${bancoInput}` : ''}`,
        banco: bancoInput.trim() || undefined,
        titular: titularInput.trim() || undefined,
        principal: makePrincipal || chaves.length === 0,
      },
      currentUser?.nome
    );

    if (!res.ok) {
      onNotify(res.error || 'Erro ao salvar chave Pix.', 'warning');
      return;
    }

    onNotify('Chave Pix cadastrada com sucesso e auditada!', 'success');
    setShowAddForm(false);
    setChaveInput('');
    setDescricaoInput('');
    setBancoInput('');
    setTitularInput('');
    setMakePrincipal(false);
  };

  const handleSetPrincipal = (key: PixKeyEntry) => {
    if (!isAdmin) {
      onNotify('Apenas administradores podem alterar a chave principal.', 'warning');
      return;
    }
    const res = setPrincipalPixKey(key.id, currentUser?.nome);
    if (res.ok) {
      onNotify(`"${key.descricao}" agora é a chave Pix principal da empresa.`, 'success');
    }
  };

  const handleConfirmRemoveKey = (key: PixKeyEntry) => {
    if (!isAdmin) {
      onNotify('Apenas administradores podem remover chaves Pix.', 'warning');
      return;
    }

    const res = removePixKey(key.id, currentUser?.nome);
    setConfirmDeleteId(null);
    if (testKey?.id === key.id) {
      setTestKey(null);
    }
    if (res.ok) {
      onNotify(`Chave Pix "${key.descricao}" removida com sucesso.`, 'info');
    } else {
      onNotify(res.error || 'Erro ao remover chave Pix.', 'warning');
    }
  };

  const testPixResult = testKey
    ? buildPixBrCodeResult({
        chavePix: testKey.chave,
        valorCents: testValorCents,
        ref: 'TESTEPIX',
        merchantName:
          company.nomeFantasia?.trim() ||
          company.razaoSocial?.trim() ||
          DEFAULT_COMPANY_DISPLAY_NAME,
        merchantCity: company.cidade,
        merchantAddressFallback: company.endereco,
      })
    : null;

  return (
    <>
      <ZincModal
        open={open}
        onClose={onClose}
        title="Gerenciador de Chaves Pix"
        subtitle="Controle as chaves Pix oficiais de recebimento da empresa para locações, orçamentos e PDV."
        maxWidthClass="max-w-[44rem]"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#E8EEFC]/60 border border-[#CED8EC] text-[0.76rem]">
            <div className="flex items-center gap-2 text-[#163BB8]">
              <Shield className="w-4 h-4 shrink-0" />
              <span>
                Empresa: <strong>{resolveCompanyDisplayName(company.nomeFantasia)}</strong> · Cidade:{' '}
                <strong>{company.cidade || 'Não informada (usará padrão BRASIL)'}</strong>
              </span>
            </div>
            {isAdmin && !showAddForm && (
              <ZincButton size="sm" onClick={() => setShowAddForm(true)}>
                <Plus className="w-3.5 h-3.5" />
                Nova Chave Pix
              </ZincButton>
            )}
          </div>

          {!isAdmin && (
            <div className="p-2.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center gap-2 text-[0.73rem] text-[#92400E]">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" />
              <span>Modo somente visualização. Apenas usuários com perfil Administrador podem alterar as chaves.</span>
            </div>
          )}

          {showAddForm && (
            <ZincCard className="p-4 border-2 border-[#163BB8]/40 bg-[#F5F8FE] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[0.88rem] font-bold text-[#0E1A3B]">Cadastrar Nova Chave Pix</h4>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-[0.72rem] text-[#526082] hover:underline cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <ZincSelect
                  label="Tipo de Chave"
                  value={selectedTipo}
                  onChange={(e) => {
                    const next = e.target.value as PixKeyType;
                    setSelectedTipo(next);
                    if (next === 'phone' && !chaveInput.startsWith('+55')) {
                      setChaveInput('+55');
                    }
                  }}
                  options={[
                    { value: 'cnpj', label: 'CNPJ (14 dígitos com validação)' },
                    { value: 'phone', label: 'Celular (+55DDDNUMERO)' },
                    { value: 'email', label: 'E-mail' },
                    { value: 'cpf', label: 'CPF (11 dígitos com validação)' },
                    { value: 'evp', label: 'Chave Aleatória (UUID)' },
                  ]}
                />

                <div className="flex flex-col gap-1">
                  <ZincInput
                    label="Chave Pix"
                    placeholder={
                      selectedTipo === 'phone'
                        ? '+5511999998888'
                        : selectedTipo === 'cnpj'
                        ? '00.000.000/0001-00'
                        : selectedTipo === 'cpf'
                        ? '000.000.000-00'
                        : selectedTipo === 'email'
                        ? 'financeiro@empresa.com'
                        : '123e4567-e89b-12d3-a456-426614174000'
                    }
                    value={chaveInput}
                    onChange={(e) => handleChaveInputChange(e.target.value)}
                  />
                  {validation && (
                    <span
                      className={`text-[0.67rem] font-semibold ${
                        validation.valid ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {validation.valid
                        ? `✓ ${validation.label} válido: ${validation.normalized}`
                        : validation.reason}
                    </span>
                  )}
                </div>

                <ZincInput
                  label="Descrição / Identificação"
                  placeholder="Ex.: Banco Inter (PJ Principal), Nubank Balcão"
                  value={descricaoInput}
                  onChange={(e) => setDescricaoInput(e.target.value)}
                />

                <ZincInput
                  label="Banco / Instituição (opcional)"
                  placeholder="Ex.: Inter, Nubank, Itaú, Bradesco"
                  value={bancoInput}
                  onChange={(e) => setBancoInput(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-[0.74rem] text-[#0E1A3B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={makePrincipal || chaves.length === 0}
                    disabled={chaves.length === 0}
                    onChange={(e) => setMakePrincipal(e.target.checked)}
                    className="accent-[#163BB8]"
                  />
                  <span>Definir como Chave Principal (usada automaticamente no QR Code padrão)</span>
                </label>

                <ZincButton size="sm" onClick={handleSaveNewKey}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Salvar Chave
                </ZincButton>
              </div>
            </ZincCard>
          )}

          {/* Lista de chaves cadastradas */}
          <div className="space-y-2">
            <h4 className="text-[0.8rem] font-bold text-[#0E1A3B]">
              Chaves Cadastradas ({chaves.length})
            </h4>

            {chaves.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-[#CED8EC] bg-[#F5F8FE] text-[0.78rem] text-[#526082]">
                <p className="font-semibold text-[#0E1A3B]">Nenhuma chave Pix cadastrada ainda.</p>
                <p className="text-[0.72rem] mt-1">
                  Cadastre sua primeira chave para habilitar pagamentos Pix em locações, orçamentos e no PDV.
                </p>
                {isAdmin && (
                  <ZincButton size="sm" className="mt-3" onClick={() => setShowAddForm(true)}>
                    <Plus className="w-3.5 h-3.5" />
                    Cadastrar Primeira Chave
                  </ZincButton>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl overflow-hidden bg-white">
                {chaves.map((k) => (
                  <div
                    key={k.id}
                    className={`p-3 flex items-center justify-between gap-3 ${
                      k.principal ? 'bg-[#E8EEFC]/25' : 'hover:bg-[#F9FBFF]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[0.82rem] font-bold text-[#0E1A3B]">{k.descricao}</span>
                        <ZincStatusTag label={k.tipo.toUpperCase()} />
                        {k.principal && (
                          <span className="inline-flex items-center gap-1 text-[0.66rem] font-bold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full border border-[#86EFAC]">
                            <Star className="w-3 h-3 fill-current" />
                            Principal
                          </span>
                        )}
                        {k.banco && (
                          <span className="text-[0.68rem] text-[#526082]">({k.banco})</span>
                        )}
                      </div>
                      <p className="text-[0.76rem] font-mono text-[#163BB8] mt-0.5">
                        {formatPixKeyForDisplay(k.tipo, k.chave)}
                      </p>
                    </div>

                    {confirmDeleteId === k.id ? (
                      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] shrink-0">
                        <span className="text-[0.7rem] font-bold text-[#991B1B] pl-1">
                          Excluir chave?
                        </span>
                        <button
                          type="button"
                          onClick={() => handleConfirmRemoveKey(k)}
                          className="px-2.5 py-1 rounded-lg text-[0.72rem] font-bold bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer shadow-xs flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          Sim, excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg text-[0.72rem] font-medium bg-white hover:bg-[#F3F4F6] text-[#374151] border border-[#D1D5DB] transition-colors cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <ZincButton
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setTestKey(k);
                            setTestValorCents(1);
                          }}
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          Testar QR Code
                        </ZincButton>

                        {isAdmin && !k.principal && (
                          <ZincButton
                            size="sm"
                            variant="secondary"
                            onClick={() => handleSetPrincipal(k)}
                          >
                            Tornar Principal
                          </ZincButton>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(k.id)}
                            title="Excluir chave"
                            className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-[#DCE3F2]">
            <ZincButton variant="secondary" onClick={onClose}>
              Fechar
            </ZincButton>
          </div>
        </div>
      </ZincModal>

      {/* Sub-modal: Testar QR Code escaneável da chave selecionada */}
      {testKey && testPixResult && (
        <ZincModal
          open={Boolean(testKey)}
          onClose={() => setTestKey(null)}
          title={`Testar QR Code Pix · ${testKey.descricao}`}
          subtitle="Aponte o aplicativo do seu banco para ler o QR Code ou use o Copia e Cola."
          maxWidthClass="max-w-[28rem]"
        >
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="p-3 rounded-2xl bg-white border border-[#DCE3F2] shadow-sm">
              <PixQrCodeSvg value={testPixResult.ok ? testPixResult.payload : ''} size={160} />
            </div>

            <div className="space-y-1 text-[0.76rem]">
              <p className="font-bold text-[#0E1A3B]">
                Recebedor:{' '}
                <span className="text-[#15803D]">
                  {testPixResult.ok ? testPixResult.merchantName : ''}
                </span>
              </p>
              <p className="text-[#526082]">
                Cidade: {testPixResult.ok ? testPixResult.merchantCity : ''} · Valor:{' '}
                <strong>{formatBRL(testValorCents)}</strong>
              </p>
              <p className="text-[0.68rem] text-[#7C88A8]">
                Chave: {formatPixKeyForDisplay(testKey.tipo, testKey.chave)}
              </p>
            </div>

            <div className="w-full flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTestValorCents(1)}
                className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-bold border transition-colors cursor-pointer ${
                  testValorCents === 1
                    ? 'bg-[#163BB8] text-white border-[#163BB8]'
                    : 'bg-[#F5F8FE] text-[#526082] border-[#DCE3F2]'
                }`}
              >
                R$ 0,01
              </button>
              <button
                type="button"
                onClick={() => setTestValorCents(100)}
                className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-bold border transition-colors cursor-pointer ${
                  testValorCents === 100
                    ? 'bg-[#163BB8] text-white border-[#163BB8]'
                    : 'bg-[#F5F8FE] text-[#526082] border-[#DCE3F2]'
                }`}
              >
                R$ 1,00
              </button>
              <button
                type="button"
                onClick={() => setTestValorCents(1000)}
                className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-bold border transition-colors cursor-pointer ${
                  testValorCents === 1000
                    ? 'bg-[#163BB8] text-white border-[#163BB8]'
                    : 'bg-[#F5F8FE] text-[#526082] border-[#DCE3F2]'
                }`}
              >
                R$ 10,00
              </button>
            </div>

            {testPixResult.ok && (
              <div className="w-full p-2.5 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] text-left">
                <p className="text-[0.66rem] font-bold text-[#526082] mb-0.5">Código Copia e Cola:</p>
                <p className="text-[0.62rem] font-mono break-all text-[#2E3D66] line-clamp-3">
                  {testPixResult.payload}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(testPixResult.payload);
                    onNotify('Código Pix copia e cola copiado!', 'success');
                  }}
                  className="mt-1.5 inline-flex items-center gap-1 text-[0.72rem] font-bold text-[#163BB8] hover:underline cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar Código
                </button>
              </div>
            )}

            <div className="w-full flex justify-end pt-2 border-t border-[#DCE3F2]">
              <ZincButton size="sm" variant="secondary" onClick={() => setTestKey(null)}>
                Fechar Teste
              </ZincButton>
            </div>
          </div>
        </ZincModal>
      )}
    </>
  );
};
