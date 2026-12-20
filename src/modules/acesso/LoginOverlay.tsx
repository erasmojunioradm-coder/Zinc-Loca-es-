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
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 backdrop-blur-md"
      style={{
        background:
          'radial-gradient(circle at 50% 25%, rgba(91,47,216,0.32) 0%, rgba(11,8,32,0.88) 60%, rgba(5,4,15,0.96) 100%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Entrar no ZiNC"
    >
      <div className="zinc-animate-in relative w-full max-w-[28rem] bg-white/95 backdrop-blur-xl rounded-[2.2rem] shadow-[0_25px_60px_-15px_rgba(11,8,32,0.65)] border border-white/40 overflow-hidden">
        {/* Top decorative gradient bar */}
        <div className="h-2 w-full bg-gradient-to-r from-[#E5B65B] via-[#5B2FD8] to-[#9B72FF]" />

        <button
          type="button"
          onClick={() => setLoginOpen(false)}
          aria-label="Fechar tela de login"
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[#FAF9FE] hover:bg-[#EFEAFE] text-[#4B4968] hover:text-[#1E1B3A] flex items-center justify-center transition-colors shadow-sm cursor-pointer z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative h-32 w-full overflow-hidden bg-[#0B0820]">
          <img
            src="https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=800&q=80"
            alt="ZiNC Decor & Festas"
            className="w-full h-full object-cover opacity-60 mix-blend-overlay hover:scale-105 transition-transform duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0820] via-[#0B0820]/60 to-transparent flex flex-col items-center justify-end pb-4 px-6 text-center">
            <div className="p-2 rounded-xl bg-black/40 backdrop-blur-md border border-white/20 mb-1 shadow-md">
              <ZincLogo theme="dark" compact />
            </div>
            <p className="text-[0.72rem] text-[#E5B65B] font-semibold tracking-wide uppercase">
              Portal de Acesso Exclusivo
            </p>
          </div>
        </div>


        <form onSubmit={handleSubmit} className="p-8 flex flex-col gap-4">
          <div className="space-y-1">
            <label className="text-[0.76rem] font-bold text-[#1E1B3A] block">E-mail corporativo</label>
            <ZincInput
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com.br"
              className="rounded-xl border-[#DEDBF0] bg-[#FAF9FE] focus:bg-white text-[0.85rem]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[0.76rem] font-bold text-[#1E1B3A] block">Senha de acesso</label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#DEDBF0] bg-[#FAF9FE] focus:bg-white pl-3.5 pr-10 py-2.5 text-[0.85rem] text-[#1E1B3A] focus:border-[#5B2FD8] focus:outline-none focus:ring-2 focus:ring-[#5B2FD8]/15 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6A86] hover:text-[#5B2FD8] cursor-pointer p-1"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-[0.78rem] text-[#991B1B] font-medium">
              {errorMsg}
            </div>
          )}

          <ZincButton type="submit" className="w-full py-3 rounded-xl font-semibold shadow-lg shadow-[#5B2FD8]/25 text-[0.88rem] mt-1 cursor-pointer">
            <Lock className="w-4 h-4" />
            Entrar no sistema
          </ZincButton>

          {/* Quick demo shortcuts */}
          <div className="pt-4 border-t border-[#ECEAF7] flex flex-col gap-2 mt-1">
            <p className="text-[0.72rem] text-[#6B6A86] font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#5B2FD8]" />
              Acesso rápido de demonstração:
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@zinc.com.br');
                  setPassword('Zinc@2026');
                  setErrorMsg(null);
                }}
                className="px-3 py-2 rounded-xl bg-[#FAF9FE] hover:bg-[#EFEAFE] border border-[#ECEAF7] hover:border-[#5B2FD8]/30 text-[0.75rem] font-bold text-[#1E1B3A] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span className="w-2 h-2 rounded-full bg-[#E5B65B]" />
                Administrador
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('atendimento@zinc.com.br');
                  setPassword('Atend@2026');
                  setErrorMsg(null);
                }}
                className="px-3 py-2 rounded-xl bg-[#FAF9FE] hover:bg-[#EFEAFE] border border-[#ECEAF7] hover:border-[#5B2FD8]/30 text-[0.75rem] font-bold text-[#1E1B3A] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span className="w-2 h-2 rounded-full bg-[#5B2FD8]" />
                Atendimento
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
