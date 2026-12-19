import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { ZincLogo } from '../../components/brand/ZincLogo';
import { ZincButton, ZincInput } from '../../shared/ui';
import { useAccessStore } from './accessStore';

export const LoginOverlay: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const loginOpen = useAccessStore((s) => s.loginOpen);
  const setLoginOpen = useAccessStore((s) => s.setLoginOpen);
  const attemptLogin = useAccessStore((s) => s.attemptLogin);

  const [email, setEmail] = useState('admin@zinc.com.br');
  const [password, setPassword] = useState('Zinc@2026');
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!loginOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = attemptLogin(email, password);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Falha ao entrar.');
      return;
    }
    setErrorMsg(null);
    onNotify('Acesso autorizado! Menu ajustado às permissões do usuário.', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4"
      style={{
        background:
          'radial-gradient(ellipse 65% 60% at 50% 25%, rgba(91,47,216,0.34), transparent 72%), linear-gradient(155deg, #090617 0%, #130B2E 52%, #0B0820 100%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Entrar no ZiNC"
    >
      <div className="zinc-animate-in relative w-full max-w-[27rem] bg-white rounded-3xl shadow-2xl border border-white/15 overflow-hidden">
        <button
          type="button"
          onClick={() => setLoginOpen(false)}
          aria-label="Fechar tela de login"
          className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 z-10 cursor-pointer"
        >
          <X className="w-4.5 h-4.5" />
        </button>

        <div className="bg-[#0B0820] pt-5 pb-3 px-6 flex flex-col items-center">
          <ZincLogo theme="dark" compact />
          <p className="text-[0.74rem] text-white/65 mt-1">
            Acesso seguro por usuário e permissões
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-3.5">
          <ZincInput
            label="E-mail"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com.br"
          />

          <label className="flex flex-col gap-1">
            <span className="text-[0.76rem] font-semibold text-[#4B4968]">Senha</span>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-[0.65rem] border border-[#DEDBF0] bg-white pl-3 pr-10 py-2 text-[0.82rem] text-[#1E1B3A] focus:border-[#5B2FD8] focus:outline-none focus:ring-2 focus:ring-[#5B2FD8]/15"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B6A86] hover:text-[#5B2FD8] cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          {errorMsg && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[0.74rem] text-[#991B1B] font-medium">
              {errorMsg}
            </div>
          )}

          <ZincButton type="submit" className="w-full mt-1">
            <Lock className="w-4 h-4" />
            Entrar no sistema
          </ZincButton>

          {/* Quick demo shortcuts for easy testing */}
          <div className="pt-3 border-t border-[#ECEAF7] flex flex-col gap-1.5">
            <p className="text-[0.7rem] text-[#6B6A86] font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#5B2FD8]" />
              Contas de demonstração (clique para preencher):
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@zinc.com.br');
                  setPassword('Zinc@2026');
                  setErrorMsg(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#FAF9FE] hover:bg-[#EFEAFE] border border-[#ECEAF7] text-[0.72rem] font-semibold text-[#1E1B3A] cursor-pointer"
              >
                Administrador
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('atendimento@zinc.com.br');
                  setPassword('Atend@2026');
                  setErrorMsg(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#FAF9FE] hover:bg-[#EFEAFE] border border-[#ECEAF7] text-[0.72rem] font-semibold text-[#1E1B3A] cursor-pointer"
              >
                Atendimento
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
