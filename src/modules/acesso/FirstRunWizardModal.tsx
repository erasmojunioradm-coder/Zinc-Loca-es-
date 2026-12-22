import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react';
import { ZincLogo } from '../../components/brand/ZincLogo';
import { ZincButton, ZincInput, ZincSelect } from '../../shared/ui';
import { useAccessStore } from './accessStore';
import { evaluatePasswordStrength } from './crypto';
import { validateAndNormalizePixKey } from '../../shared/utils/pix';
import type { CompanyInfo } from './types';

const STEP_LABELS = [
  'Boas-vindas',
  'Empresa',
  'Administrador',
  'Regras básicas',
  'Dados iniciais',
  'Pronto',
];

export const FirstRunWizardModal: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const wizardOpen = useAccessStore((s) => s.wizardOpen);
  const setWizardOpen = useAccessStore((s) => s.setWizardOpen);
  const currentCompany = useAccessStore((s) => s.company);
  const currentRules = useAccessStore((s) => s.rentalRules);
  const users = useAccessStore((s) => s.users);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const currentAdmin = users.find((u) => u.id === currentUserId);
  const completeWizard = useAccessStore((s) => s.completeFirstRunWizard);

  const [step, setStep] = useState(0);
  const [company, setCompany] = useState<CompanyInfo>({ ...currentCompany });
  const [adminName, setAdminName] = useState(() => currentAdmin?.nome ?? '');
  const [adminEmail, setAdminEmail] = useState(() => currentAdmin?.email ?? '');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [devolucaoDias, setDevolucaoDias] = useState(String(currentRules.devolucaoDiasPadrao));
  const [folgaHig, setFolgaHig] = useState(String(currentRules.folgaHigienizacaoLoucaHoras));
  const [sinalPct, setSinalPct] = useState(String(currentRules.sinalPercentPadrao));
  const [carenciaHoras, setCarenciaHoras] = useState(String(currentRules.atrasoCarenciaHoras));
  const [startMode, setStartMode] = useState<'zero' | 'demo'>('zero');

  if (!wizardOpen) return null;

  const strength = evaluatePasswordStrength(adminPassword);

  const handleFinish = () => {
    completeWizard({
      company,
      adminName,
      adminEmail,
      adminPassword,
      adminPin,
      rules: {
        devolucaoDiasPadrao: Number(devolucaoDias) || 2,
        folgaHigienizacaoLoucaHoras: Number(folgaHig) || 24,
        sinalPercentPadrao: Number(sinalPct) || 50,
        atrasoCarenciaHoras: Number(carenciaHoras) || 4,
      },
      mode: startMode,
    });
    setStep(0);
    onNotify('Configuração inicial concluída com sucesso!', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#071342]/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Assistente de primeiro uso"
    >
      <div className="zinc-animate-in w-full max-w-[46rem] bg-white rounded-3xl border border-[#DCE3F2] shadow-2xl overflow-hidden flex flex-col">
        {/* Header with step indicator */}
        <div className="bg-[#071342] px-6 py-4 text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-[0.68rem] uppercase tracking-wider text-[#F3DC9F] font-semibold">
              Passo {step + 1} de {STEP_LABELS.length} · {STEP_LABELS[step]}
            </p>
            <h2 className="text-[1.05rem] font-bold">Assistente de Primeiro Uso — ZiNC</h2>
          </div>
          <button
            type="button"
            onClick={() => setWizardOpen(false)}
            aria-label="Fechar assistente"
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Progress dots */}
        <div className="grid grid-cols-6 gap-1.5 px-6 pt-4">
          {STEP_LABELS.map((label, idx) => (
            <div key={label} className="flex flex-col gap-1">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= step ? 'bg-[#163BB8]' : 'bg-[#DCE3F2]'
                }`}
              />
              <span className="text-[0.64rem] text-[#526082] truncate">{label}</span>
            </div>
          ))}
        </div>

        {/* Step content */}
        <div className="p-6 min-h-[16.5rem] flex flex-col justify-center">
          {step === 0 && (
            <div className="flex flex-col items-center text-center gap-3">
              <div className="bg-[#071342] rounded-2xl px-6 py-2">
                <ZincLogo theme="dark" compact />
              </div>
              <h3 className="text-[1.15rem] font-bold text-[#0E1A3B]">
                Bem-vindo ao ZiNC Decor &amp; Festas!
              </h3>
              <p className="text-[0.82rem] text-[#526082] max-w-[30rem] leading-relaxed">
                Em menos de 2 minutos vamos configurar os dados da sua locadora, criar o acesso do Administrador e ajustar as regras iniciais da locação.
              </p>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-2 gap-3">
              <ZincInput
                label="Nome fantasia"
                value={company.nomeFantasia}
                onChange={(e) => setCompany({ ...company, nomeFantasia: e.target.value })}
              />
              <ZincInput
                label="Razão social"
                value={company.razaoSocial}
                onChange={(e) => setCompany({ ...company, razaoSocial: e.target.value })}
              />
              <ZincInput
                label="CNPJ / CPF"
                value={company.documento}
                onChange={(e) => setCompany({ ...company, documento: e.target.value })}
              />
              <ZincInput
                label="Telefone / WhatsApp"
                value={company.telefone}
                onChange={(e) => setCompany({ ...company, telefone: e.target.value })}
              />
              <ZincInput
                label="E-mail"
                value={company.email}
                onChange={(e) => setCompany({ ...company, email: e.target.value })}
              />
              <ZincInput
                label="Cidade (para Pix)"
                placeholder="Ex.: São Paulo"
                value={company.cidade ?? ''}
                onChange={(e) => setCompany({ ...company, cidade: e.target.value })}
              />
              <div className="col-span-2 flex flex-col gap-1">
                <ZincInput
                  label="Chave Pix (opcional)"
                  placeholder="CPF, CNPJ, e-mail, +55DDDNUMERO ou UUID"
                  value={company.chavePix}
                  onChange={(e) => setCompany({ ...company, chavePix: e.target.value })}
                />
                {company.chavePix.trim() && (() => {
                  const res = validateAndNormalizePixKey(company.chavePix);
                  return res.valid ? (
                    <span className="text-[0.68rem] font-semibold text-[#15803D]">
                      Tipo detectado: {res.label}
                    </span>
                  ) : (
                    <span className="text-[0.68rem] font-semibold text-[#B91C1C]">
                      {res.reason}
                    </span>
                  );
                })()}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-2 gap-3">
              <ZincInput
                label="Nome do Administrador"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
              />
              <ZincInput
                label="E-mail de acesso"
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
              />
              <div className="flex flex-col gap-1">
                <ZincInput
                  label="Senha forte"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                />
                <div className="flex items-center gap-2 mt-0.5">
                  <div className="flex-1 h-1.5 rounded-full bg-[#DCE3F2] overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${(strength.score / 4) * 100}%`,
                        backgroundColor: strength.color,
                      }}
                    />
                  </div>
                  <span className="text-[0.68rem] font-bold" style={{ color: strength.color }}>
                    {strength.label}
                  </span>
                </div>
              </div>
              <ZincInput
                label="PIN de 4 dígitos (PDV)"
                maxLength={4}
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-2 gap-3">
              <ZincInput
                label="Devolução sugerida (dias após evento)"
                type="number"
                value={devolucaoDias}
                onChange={(e) => setDevolucaoDias(e.target.value)}
              />
              <ZincInput
                label="Folga de higienização louça (horas)"
                type="number"
                value={folgaHig}
                onChange={(e) => setFolgaHig(e.target.value)}
              />
              <ZincInput
                label="Sinal sugerido para confirmar (%)"
                type="number"
                value={sinalPct}
                onChange={(e) => setSinalPct(e.target.value)}
              />
              <ZincInput
                label="Carência para atraso (horas)"
                type="number"
                value={carenciaHoras}
                onChange={(e) => setCarenciaHoras(e.target.value)}
              />
              <div className="col-span-2">
                <ZincSelect
                  label="Modelo de cobrança"
                  defaultValue="unico"
                  options={[
                    {
                      value: 'unico',
                      label: 'Valor único por locação (sem diária — padrão ZiNC)',
                    },
                  ]}
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStartMode('zero')}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  startMode === 'zero'
                    ? 'border-[#163BB8] bg-[#F5F8FE]'
                    : 'border-[#DCE3F2] hover:border-[#9BB3F2]'
                }`}
              >
                <p className="text-[0.9rem] font-bold text-[#0E1A3B]">
                  Começar do zero (recomendado)
                </p>
                <p className="text-[0.76rem] text-[#526082] mt-1">
                  Sistema limpo para cadastrar seus produtos, kits e clientes reais da locadora.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setStartMode('demo')}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  startMode === 'demo'
                    ? 'border-[#163BB8] bg-[#F5F8FE]'
                    : 'border-[#DCE3F2] hover:border-[#9BB3F2]'
                }`}
              >
                <p className="text-[0.9rem] font-bold text-[#0E1A3B] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#DFBC72]" />
                  Carregar demonstração
                </p>
                <p className="text-[0.76rem] text-[#526082] mt-1">
                  Cria exemplos marcados para testar sem misturar com seus dados reais.
                </p>
              </button>
            </div>
          )}

          {step === 5 && (
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-[1.15rem] font-bold text-[#0E1A3B]">Tudo pronto!</h3>
              <p className="text-[0.82rem] text-[#526082] max-w-[30rem]">
                Empresa <strong>{company.nomeFantasia}</strong> configurada, Administrador{' '}
                <strong>{adminName}</strong> criado e regras básicas aplicadas. Você pode alterar tudo a qualquer momento em Administração.
              </p>
            </div>
          )}
        </div>

        {/* Footer nav */}
        <div className="px-6 py-3.5 bg-[#F5F8FE] border-t border-[#DCE3F2] flex items-center justify-between">
          <ZincButton
            variant="outline"
            size="sm"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar
          </ZincButton>

          {step < STEP_LABELS.length - 1 ? (
            <ZincButton size="sm" onClick={() => setStep((s) => Math.min(STEP_LABELS.length - 1, s + 1))}>
              Avançar
              <ArrowRight className="w-3.5 h-3.5" />
            </ZincButton>
          ) : (
            <ZincButton size="sm" onClick={handleFinish}>
              Concluir e abrir ZiNC
            </ZincButton>
          )}
        </div>
      </div>
    </div>
  );
};
