import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useAccessStore } from './accessStore';

const CROWN_EMBLEM_SRC = '/assets/aistudio/incozinc_4cb5157a.png';

const CrownFallbackSvg: React.FC = () => (
  <svg
    viewBox="0 0 120 100"
    className="w-[4.6rem] h-[3.9rem] drop-shadow-[0_6px_14px_rgba(3,10,48,0.55)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="zincCrownGoldFallback" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFF0C4" />
        <stop offset="48%" stopColor="#E4BE6E" />
        <stop offset="100%" stopColor="#B88E3B" />
      </linearGradient>
    </defs>
    <path
      d="M22 58 L14 26 L38 42 L60 14 L82 42 L106 26 L98 58 Z"
      fill="none"
      stroke="url(#zincCrownGoldFallback)"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
    <path
      d="M24 58 Q60 66 96 58"
      fill="none"
      stroke="url(#zincCrownGoldFallback)"
      strokeWidth="5"
      strokeLinecap="round"
    />
    <path
      d="M18 74 Q60 64 102 74 L96 86 Q60 76 24 86 Z"
      fill="url(#zincCrownGoldFallback)"
      opacity="0.92"
    />
    <text
      x="60"
      y="84"
      textAnchor="middle"
      fill="#0D2275"
      fontFamily="Playfair Display, Georgia, serif"
      fontWeight="700"
      fontSize="36"
    >
      Z
    </text>
  </svg>
);

const StarFourPoint: React.FC<{
  x: number;
  y: number;
  size: number;
  opacity?: number;
  className?: string;
}> = ({ x, y, size, opacity = 0.9, className = '' }) => {
  const inner = size * 0.22;
  const d = `M ${x} ${y - size} L ${x + inner} ${y - inner} L ${x + size} ${y} L ${x + inner} ${y + inner} L ${x} ${y + size} L ${x - inner} ${y + inner} L ${x - size} ${y} L ${x - inner} ${y - inner} Z`;
  return <path d={d} fill="#FFF2C6" opacity={opacity} className={className} />;
};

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
  const [emblemFailed, setEmblemFailed] = useState(false);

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
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 overflow-hidden zinc-login-backdrop select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Entrar no ZiNC"
    >
      {/* Lightweight Art-Deco geometric arches, gold lines, flowing satin ribbons & 4-point sparkles */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="zincGoldLine" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5DDA0" stopOpacity="0.58" />
            <stop offset="50%" stopColor="#D7B263" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#F7E5B4" stopOpacity="0.55" />
          </linearGradient>

          <linearGradient id="zincGoldLineSoft" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E9CC87" stopOpacity="0.16" />
            <stop offset="50%" stopColor="#F3D999" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#C49A45" stopOpacity="0.18" />
          </linearGradient>

          <linearGradient id="zincRibbonLeft" x1="0%" y1="80%" x2="100%" y2="20%">
            <stop offset="0%" stopColor="#DFBD74" stopOpacity="0.62" />
            <stop offset="35%" stopColor="#FFF0C7" stopOpacity="0.82" />
            <stop offset="70%" stopColor="#C9A04F" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#F4DA9C" stopOpacity="0.15" />
          </linearGradient>

          <linearGradient id="zincRibbonLeftSheen" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFF6D6" stopOpacity="0.55" />
            <stop offset="50%" stopColor="#D8B364" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFF0C2" stopOpacity="0.68" />
          </linearGradient>

          <linearGradient id="zincRibbonRight" x1="0%" y1="65%" x2="100%" y2="10%">
            <stop offset="0%" stopColor="#C49945" stopOpacity="0.22" />
            <stop offset="30%" stopColor="#F6DF9F" stopOpacity="0.72" />
            <stop offset="62%" stopColor="#FFF4D2" stopOpacity="0.84" />
            <stop offset="100%" stopColor="#D2AA59" stopOpacity="0.54" />
          </linearGradient>

          <radialGradient id="zincCornerGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF7DE" stopOpacity="0.85" />
            <stop offset="30%" stopColor="#F3D894" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#F3D894" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="zincLightRayL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF0C4" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#FFF0C4" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="zincLightRayR" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF0C4" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#FFF0C4" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle warm corner light shafts */}
        <polygon points="0,0 240,0 410,360 110,430" fill="url(#zincLightRayL)" />
        <polygon points="1440,0 1200,0 1030,360 1330,430" fill="url(#zincLightRayR)" />

        {/* Concentric art-deco arches behind card */}
        <g fill="none" stroke="url(#zincGoldLine)" strokeLinecap="round">
          <path d="M 330 900 L 330 430 A 390 390 0 0 1 1110 430 L 1110 900" strokeWidth="1.25" opacity="0.65" />
          <path d="M 368 900 L 368 430 A 352 352 0 0 1 1072 430 L 1072 900" strokeWidth="0.9" opacity="0.45" />
          <path d="M 426 900 L 426 420 A 294 294 0 0 1 1014 420 L 1014 900" strokeWidth="1.15" opacity="0.55" />
          <path d="M 456 900 L 456 420 A 264 264 0 0 1 984 420 L 984 900" strokeWidth="0.75" opacity="0.32" />
          {/* Side symmetrical arches */}
          <path d="M 105 900 L 105 470 A 150 150 0 0 1 405 470" strokeWidth="1.05" opacity="0.48" />
          <path d="M 185 900 L 185 520 A 90 90 0 0 1 365 520" strokeWidth="0.8" opacity="0.3" />
          <path d="M 1035 470 A 150 150 0 0 1 1335 470 L 1335 900" strokeWidth="1.05" opacity="0.48" />
          <path d="M 1075 520 A 90 90 0 0 1 1255 520 L 1255 900" strokeWidth="0.8" opacity="0.3" />
        </g>

        {/* Outer geometric art-deco double frame & diagonal corner facets */}
        <g fill="none" stroke="url(#zincGoldLine)" strokeWidth="1.2">
          {/* Left double frame */}
          <path d="M 60 60 L 160 60 L 160 155 L 60 155 Z" opacity="0.6" />
          <path d="M 60 108 L 310 108 M 110 60 L 110 840 M 60 792 L 320 792" opacity="0.55" />
          <path d="M 60 745 L 160 745 L 160 840 L 60 840 Z" opacity="0.6" />
          <path d="M 0 190 L 125 65 M 0 225 L 160 65 M 0 710 L 130 840 M 0 675 L 165 840" opacity="0.45" />
          {/* Left geometric chevron/diamond */}
          <path d="M 0 385 L 68 450 L 0 515 M 0 405 L 48 450 L 0 495" opacity="0.62" />

          {/* Right double frame */}
          <path d="M 1280 60 L 1380 60 L 1380 155 L 1280 155 Z" opacity="0.6" />
          <path d="M 1130 108 L 1380 108 M 1330 60 L 1330 840 M 1120 792 L 1380 792" opacity="0.55" />
          <path d="M 1280 745 L 1380 745 L 1380 840 L 1280 840 Z" opacity="0.6" />
          <path d="M 1440 190 L 1315 65 M 1440 225 L 1280 65 M 1440 710 L 1310 840 M 1440 675 L 1275 840" opacity="0.45" />
          {/* Right geometric chevron/diamond */}
          <path d="M 1440 385 L 1372 450 L 1440 515 M 1440 405 L 1392 450 L 1440 495" opacity="0.62" />

          {/* Fine horizontal accent lines framing top/bottom */}
          <line x1="250" y1="60" x2="1190" y2="60" stroke="url(#zincGoldLineSoft)" strokeWidth="0.9" />
          <line x1="250" y1="840" x2="1190" y2="840" stroke="url(#zincGoldLineSoft)" strokeWidth="0.9" />
        </g>

        {/* Subtle golden intersection glints */}
        <circle cx="160" cy="155" r="32" fill="url(#zincCornerGlow)" />
        <circle cx="1280" cy="155" r="32" fill="url(#zincCornerGlow)" />
        <circle cx="160" cy="745" r="28" fill="url(#zincCornerGlow)" />
        <circle cx="1280" cy="745" r="28" fill="url(#zincCornerGlow)" />

        {/* Flowing sheer champagne-gold satin ribbon — Bottom-Left sweeping behind card */}
        <g>
          <path
            d="M -40 690 C 90 540, 210 735, 360 660 C 445 618, 495 570, 560 548 L 570 598 C 495 628, 445 688, 345 724 C 190 778, 82 595, -40 735 Z"
            fill="url(#zincRibbonLeft)"
            opacity="0.72"
          />
          <path
            d="M -40 690 C 90 540, 210 735, 360 660 C 445 618, 495 570, 560 548"
            fill="none"
            stroke="#FFF4D0"
            strokeOpacity="0.65"
            strokeWidth="1.2"
          />
          <path
            d="M -40 735 C 82 595, 190 778, 345 724 C 445 688, 495 628, 570 598"
            fill="none"
            stroke="#F1CF80"
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
          {/* Soft inner satin highlight */}
          <path
            d="M 10 648 C 125 568, 228 712, 375 655"
            fill="none"
            stroke="url(#zincRibbonLeftSheen)"
            strokeWidth="10"
            opacity="0.26"
          />
        </g>

        {/* Flowing sheer champagne-gold satin ribbon — Right sweeping behind card to Top-Right */}
        <g>
          <path
            d="M 885 415 C 965 345, 1020 265, 1140 278 C 1265 292, 1345 270, 1475 110 L 1475 178 C 1352 332, 1265 352, 1138 336 C 1030 322, 982 396, 895 458 Z"
            fill="url(#zincRibbonRight)"
            opacity="0.76"
          />
          <path
            d="M 885 415 C 965 345, 1020 265, 1140 278 C 1265 292, 1345 270, 1475 110"
            fill="none"
            stroke="#FFF5D4"
            strokeOpacity="0.68"
            strokeWidth="1.3"
          />
          <path
            d="M 895 458 C 982 396, 1030 322, 1138 336 C 1265 352, 1352 332, 1475 178"
            fill="none"
            stroke="#E7C26F"
            strokeOpacity="0.45"
            strokeWidth="0.95"
          />
          {/* Second thin trailing silk fold */}
          <path
            d="M 920 398 C 1005 300, 1090 250, 1215 268 C 1310 282, 1378 242, 1470 142"
            fill="none"
            stroke="#FFF8E2"
            strokeOpacity="0.32"
            strokeWidth="1.8"
          />
        </g>

        {/* Crisp 4-point sparkles & subtle gold stardust (no bubbles) */}
        <g>
          <StarFourPoint x={160} y={155} size={13} opacity={0.95} className="zinc-sparkle-twinkle" />
          <StarFourPoint x={1280} y={155} size={13} opacity={0.95} className="zinc-sparkle-twinkle-slow" />
          <StarFourPoint x={160} y={745} size={11} opacity={0.9} className="zinc-sparkle-twinkle-slow" />
          <StarFourPoint x={1280} y={745} size={11} opacity={0.9} className="zinc-sparkle-twinkle" />

          <StarFourPoint x={988} y={248} size={8} opacity={0.85} className="zinc-sparkle-twinkle" />
          <StarFourPoint x={1056} y={366} size={10} opacity={0.9} className="zinc-sparkle-twinkle-slow" />
          <StarFourPoint x={946} y={272} size={5.5} opacity={0.78} />
          <StarFourPoint x={410} y={732} size={9} opacity={0.85} className="zinc-sparkle-twinkle" />
          <StarFourPoint x={468} y={778} size={5.5} opacity={0.72} />
          <StarFourPoint x={262} y={482} size={6} opacity={0.62} />
          <StarFourPoint x={1156} y={548} size={6.5} opacity={0.65} className="zinc-sparkle-twinkle-slow" />
          <StarFourPoint x={1326} y={372} size={5} opacity={0.6} />

          {/* Tiny crisp stardust specks */}
          <circle cx="290" cy="240" r="1.4" fill="#FFF3CA" opacity="0.6" />
          <circle cx="348" cy="312" r="1.1" fill="#F4D78E" opacity="0.52" />
          <circle cx="430" cy="186" r="1.3" fill="#FFF3CA" opacity="0.48" />
          <circle cx="1012" cy="176" r="1.5" fill="#FFF3CA" opacity="0.58" />
          <circle cx="1096" cy="224" r="1.1" fill="#F4D78E" opacity="0.54" />
          <circle cx="1182" cy="198" r="1.3" fill="#FFF3CA" opacity="0.48" />
          <circle cx="220" cy="610" r="1.2" fill="#FFF3CA" opacity="0.55" />
          <circle cx="318" cy="708" r="1.3" fill="#F4D78E" opacity="0.5" />
          <circle cx="1040" cy="692" r="1.2" fill="#FFF3CA" opacity="0.46" />
          <circle cx="1148" cy="634" r="1.4" fill="#F4D78E" opacity="0.54" />
          <circle cx="965" cy="542" r="1.1" fill="#FFF3CA" opacity="0.5" />
          <circle cx="490" cy="645" r="1.2" fill="#FFF3CA" opacity="0.45" />
          <circle cx="1222" cy="436" r="1.1" fill="#FFF3CA" opacity="0.44" />
          <circle cx="195" cy="346" r="1.1" fill="#F4D78E" opacity="0.46" />
        </g>
      </svg>

      {/* Translucent royal-blue glassmorphism card with double champagne-gold border */}
      <div className="zinc-animate-in zinc-login-card relative z-10 w-full max-w-[26.8rem] max-h-[94vh] overflow-y-auto rounded-[1.15rem] px-8 pt-6 pb-7">
        {/* Inner thin champagne-gold hairline frame */}
        <div
          className="pointer-events-none absolute inset-[0.42rem] rounded-[0.82rem] border border-[#E6C983]/55"
          aria-hidden="true"
        />

        {/* Subtle gold corner rivets */}
        <span
          className="pointer-events-none absolute top-[0.58rem] left-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute top-[0.58rem] right-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute bottom-[0.58rem] left-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute bottom-[0.58rem] right-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]"
          aria-hidden="true"
        />

        {/* Circular outlined close button */}
        <button
          type="button"
          onClick={() => setLoginOpen(false)}
          aria-label="Fechar tela de login"
          className="absolute top-4 right-4 z-20 w-7.5 h-7.5 rounded-full bg-[#0A1E66]/45 hover:bg-[#193BB0]/70 border border-[#E6C983]/50 text-[#F4E6C1] hover:text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3DC9F]"
        >
          <X className="w-3.5 h-3.5" strokeWidth={2} />
        </button>

        {/* Centered emblem, title & ornate divider */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="relative mb-2.5 flex items-center justify-center">
            {!emblemFailed ? (
              <div className="w-[5.15rem] h-[5.15rem] rounded-[1.22rem] overflow-hidden ring-1 ring-[#E8CB83]/60 shadow-[0_12px_28px_rgba(4,12,54,0.58),0_0_24px_rgba(223,188,114,0.18)] bg-[#0E2B5C]">
                <img
                  src={CROWN_EMBLEM_SRC}
                  alt="Emblema coroa ZiNC Decor & Festas"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemFailed(true)}
                  className="w-full h-full object-cover scale-[1.35] select-none pointer-events-none"
                />
              </div>
            ) : (
              <CrownFallbackSvg />
            )}
          </div>

          <h1 className="zinc-gold-title font-serif font-bold text-[2.45rem] leading-none tracking-[0.06em]">
            ZINC
          </h1>
          <p className="font-serif text-[1.05rem] text-[#F5ECD4] leading-tight mt-1 tracking-[0.03em]">
            Decor &amp; Festas
          </p>
          <p className="text-[0.65rem] font-semibold tracking-[0.18em] text-[#E6CE96]/90 uppercase mt-2">
            Portal de Acesso Exclusivo
          </p>

          {/* Delicate symmetric champagne-gold flourish divider */}
          <svg
            viewBox="0 0 320 20"
            className="w-full max-w-[18.5rem] h-[1.15rem] mt-2.5 mb-4"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="zincFlourishGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#E6C983" stopOpacity="0" />
                <stop offset="28%" stopColor="#E6C983" stopOpacity="0.62" />
                <stop offset="50%" stopColor="#FFF0C4" stopOpacity="0.9" />
                <stop offset="72%" stopColor="#E6C983" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#E6C983" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line x1="0" y1="10" x2="122" y2="10" stroke="url(#zincFlourishGrad)" strokeWidth="1" />
            <line x1="198" y1="10" x2="320" y2="10" stroke="url(#zincFlourishGrad)" strokeWidth="1" />
            <path
              d="M 122 10 Q 134 2 146 10 Q 152 14 156 10 M 198 10 Q 186 2 174 10 Q 168 14 164 10"
              fill="none"
              stroke="#EAD093"
              strokeWidth="1.05"
              strokeLinecap="round"
            />
            <path
              d="M 134 11 Q 144 18 156 13 M 186 11 Q 176 18 164 13"
              fill="none"
              stroke="#D9B463"
              strokeWidth="0.85"
              strokeLinecap="round"
              opacity="0.8"
            />
            <path
              d="M 160 5 L 163 10 L 160 15 L 157 10 Z"
              fill="#FFF0C4"
              opacity="0.92"
            />
          </svg>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="relative z-10 flex flex-col gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="zinc-login-email"
              className="text-[0.76rem] font-semibold text-[#F4ECDC] block tracking-[0.01em]"
            >
              E-mail corporativo
            </label>
            <div className="relative">
              <input
                id="zinc-login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com.br"
                autoComplete="email"
                className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 hover:border-[#E6CE96]/65 focus:border-[#F0D594] focus:bg-[#0B1E63]/72 pl-3.5 pr-10 py-2.5 text-[0.83rem] text-white placeholder:text-[#A9B9E6]/65 focus:outline-none focus:ring-2 focus:ring-[#DFBC72]/28 transition-all"
              />
              <Mail
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#E6CE96]/78"
                strokeWidth={1.75}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="zinc-login-password"
              className="text-[0.76rem] font-semibold text-[#F4ECDC] block tracking-[0.01em]"
            >
              Senha de acesso
            </label>
            <div className="relative">
              <input
                id="zinc-login-password"
                type={showPass ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 hover:border-[#E6CE96]/65 focus:border-[#F0D594] focus:bg-[#0B1E63]/72 pl-3.5 pr-10 py-2.5 text-[0.83rem] text-white placeholder:text-[#A9B9E6]/65 focus:outline-none focus:ring-2 focus:ring-[#DFBC72]/28 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#E6CE96]/78 hover:text-[#FFF0C4] cursor-pointer p-1 transition-colors"
              >
                {showPass ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-[0.55rem] bg-[#7F1D1D]/70 border border-[#FCA5A5]/60 px-3.5 py-2 text-[0.76rem] text-[#FEE2E2] font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            className="zinc-gold-btn mt-1.5 w-full py-2.5 px-4 rounded-[0.55rem] font-bold text-[0.86rem] flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF0C4]"
          >
            <Lock className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            <span>Entrar no sistema</span>
          </button>

          {/* Demo access shortcuts */}
          <div className="pt-3.5 mt-1 border-t border-[#E6C983]/22 flex flex-col gap-2.5">
            <p className="text-[0.72rem] text-[#DCE4FA]/85 font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#E6C983] shrink-0" strokeWidth={1.9} />
              <span>Acesso rápido de demonstração:</span>
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@zinc.com.br');
                  setPassword('Zinc@2026');
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 rounded-full bg-[#0B1F68]/60 hover:bg-[#163398]/72 border border-[#DFBC72]/55 hover:border-[#F0D594] text-[0.74rem] font-semibold text-[#F8F3E4] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,245,214,0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3DC9F]"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#F0D594] shrink-0" />
                <span>Administrador</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('atendimento@zinc.com.br');
                  setPassword('Atend@2026');
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 rounded-full bg-[#0B1F68]/60 hover:bg-[#163398]/72 border border-[#DFBC72]/55 hover:border-[#F0D594] text-[0.74rem] font-semibold text-[#F8F3E4] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,245,214,0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3DC9F]"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#DFBC72] shrink-0" strokeWidth={2} />
                <span>Atendimento</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
