import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import { useAccessStore } from './accessStore';
import { evaluatePasswordStrength } from './crypto';

const LocaDecoraEmblemSvg: React.FC = () => (
  <div className="w-[4.7rem] h-[4.7rem] rounded-[1.15rem] overflow-hidden ring-1 ring-[#E8CB83]/60 shadow-[0_12px_28px_rgba(4,12,54,0.58),0_0_24px_rgba(223,188,114,0.18)] bg-[#0E2B5C] flex items-center justify-center">
    <svg
      viewBox="0 0 96 96"
      className="w-full h-full select-none pointer-events-none"
      role="img"
      aria-label={`Emblema ${BRAND_CONFIG.productName}`}
    >
      <defs>
        <linearGradient id="ldLoginBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#163BB8" />
          <stop offset="100%" stopColor="#091B62" />
        </linearGradient>
        <linearGradient id="ldLoginGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF0C4" />
          <stop offset="50%" stopColor="#E4BE6E" />
          <stop offset="100%" stopColor="#B88E3B" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="96" height="96" fill="url(#ldLoginBgGrad)" />
      <rect
        x="8"
        y="8"
        width="80"
        height="80"
        rx="14"
        fill="none"
        stroke="url(#ldLoginGoldGrad)"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <path d="M 48 15 L 51 20 L 48 25 L 45 20 Z" fill="url(#ldLoginGoldGrad)" opacity="0.9" />
      <text
        x="48"
        y="61"
        textAnchor="middle"
        fill="url(#ldLoginGoldGrad)"
        fontFamily="Playfair Display, Georgia, serif"
        fontWeight="700"
        fontSize="36"
        letterSpacing="1.5"
      >
        LD
      </text>
      <line
        x1="24"
        y1="72"
        x2="72"
        y2="72"
        stroke="url(#ldLoginGoldGrad)"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  </div>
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

function downloadRecoveryKeyTxt(companyName: string, adminEmail: string, recoveryKey: string) {
  const lines = [
    `${BRAND_CONFIG.productName} — Chave Mestra de Recuperação`,
    `Empresa: ${companyName || 'Sua empresa'}`,
    `Administrador: ${adminEmail}`,
    `Gerada em: ${new Date().toLocaleString('pt-BR')}`,
    '',
    `CHAVE DE RECUPERAÇÃO: ${recoveryKey}`,
    '',
    'Guarde este código em local seguro (cofre, gerenciador de senhas ou pendrive separado).',
    'Ele permite redefinir a senha do Administrador caso você a esqueça.',
    'Após cada uso, uma nova chave é gerada e a anterior deixa de valer.',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chave-recuperacao-locadecora.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LoginOverlay: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const users = useAccessStore((s) => s.users);
  const adminConfigured = useAccessStore((s) => s.adminConfigured);
  const accessCorrupted = useAccessStore((s) => s.accessCorrupted);
  const isAuthenticated = useAccessStore((s) => s.isAuthenticated);
  const recoveryAckPending = useAccessStore((s) => s.recoveryAckPending);
  const lockedReason = useAccessStore((s) => s.lockedReason);
  const inactivityMinutes = useAccessStore((s) => s.inactivityMinutes);
  const companyName = useAccessStore((s) => s.company.nomeFantasia);

  const getAuthGateMode = useAccessStore((s) => s.getAuthGateMode);
  const attemptLogin = useAccessStore((s) => s.attemptLogin);
  const setupFirstAdmin = useAccessStore((s) => s.setupFirstAdmin);
  const claimLegacyAdmin = useAccessStore((s) => s.claimLegacyAdmin);
  const recoverAdminPassword = useAccessStore((s) => s.recoverAdminPassword);
  const confirmRecoveryKeySaved = useAccessStore((s) => s.confirmRecoveryKeySaved);
  const resetAfterCorruption = useAccessStore((s) => s.resetAfterCorruption);

  const gateMode = useMemo(() => {
    void users;
    void adminConfigured;
    void accessCorrupted;
    return getAuthGateMode();
  }, [users, adminConfigured, accessCorrupted, getAuthGateMode]);

  const legacyAdmin = useMemo(
    () => users.find((u) => u.id === 'usr-admin-demo' && u.papelId === 'admin'),
    [users]
  );

  // Login state — SEMPRE começa vazio, sem preenchimento automático
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // First admin / Claim legacy admin state — senhas SEMPRE vazias
  const [setupName, setSetupName] = useState(() =>
    gateMode === 'claim_legacy_admin' && legacyAdmin ? legacyAdmin.nome : ''
  );
  const [setupEmail, setSetupEmail] = useState(() =>
    gateMode === 'claim_legacy_admin' && legacyAdmin ? legacyAdmin.email : ''
  );
  const [setupPhone, setSetupPhone] = useState(() =>
    gateMode === 'claim_legacy_admin' && legacyAdmin ? legacyAdmin.telefone : ''
  );
  const [setupPin, setSetupPin] = useState('');
  const [setupPass, setSetupPass] = useState('');
  const [setupPassConfirm, setSetupPassConfirm] = useState('');

  // Recovery key confirmation state (após criar ou atualizar admin)
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(null);
  const [recoveryOwnerEmail, setRecoveryOwnerEmail] = useState('');
  const [recoverySavedAck, setRecoverySavedAck] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Forgot password / recovery sub-screen inside 'login'
  const [recoveryViewOpen, setRecoveryViewOpen] = useState(false);
  const [recEmail, setRecEmail] = useState('');
  const [recKeyInput, setRecKeyInput] = useState('');
  const [recNewPass, setRecNewPass] = useState('');
  const [recNewPassConfirm, setRecNewPassConfirm] = useState('');
  const [rotatedRecoveryKey, setRotatedRecoveryKey] = useState<string | null>(null);

  // Corrupted storage confirm checkbox
  const [confirmCorruptedReset, setConfirmCorruptedReset] = useState(false);

  // Só desaparece quando autenticado E sem confirmação pendente da chave de recuperação
  if (isAuthenticated && !recoveryAckPending) return null;

  const setupStrength = evaluatePasswordStrength(setupPass);
  const recStrength = evaluatePasswordStrength(recNewPass);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = attemptLogin(email, password);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Falha ao entrar.');
      return;
    }
    setErrorMsg(null);
    setPassword('');
    onNotify('Acesso autorizado! Menu ajustado às permissões do usuário.', 'success');
  };

  const handleAdminSetupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (setupPass !== setupPassConfirm) {
      setErrorMsg('As duas senhas digitadas não conferem.');
      return;
    }

    const payload = {
      nome: setupName,
      email: setupEmail,
      telefone: setupPhone,
      password: setupPass,
      pinPdv: setupPin,
    };

    const res =
      gateMode === 'claim_legacy_admin'
        ? claimLegacyAdmin(payload)
        : setupFirstAdmin(payload);

    if (!res.ok || !res.recoveryKey) {
      setErrorMsg(res.error ?? 'Não foi possível criar o acesso de Administrador.');
      return;
    }

    setErrorMsg(null);
    setRecoveryOwnerEmail(setupEmail.trim().toLowerCase());
    setGeneratedRecoveryKey(res.recoveryKey);
    setRecoverySavedAck(false);
    setSetupPass('');
    setSetupPassConfirm('');
    setSetupPin('');
  };

  const handleRecoverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (recNewPass !== recNewPassConfirm) {
      setErrorMsg('A nova senha e a confirmação não conferem.');
      return;
    }
    const res = recoverAdminPassword({
      email: recEmail,
      recoveryKey: recKeyInput,
      newPassword: recNewPass,
    });
    if (!res.ok || !res.nextRecoveryKey) {
      setErrorMsg(res.error ?? 'Não foi possível redefinir a senha.');
      return;
    }

    setErrorMsg(null);
    setRotatedRecoveryKey(res.nextRecoveryKey);
    setRecNewPass('');
    setRecNewPassConfirm('');
    setRecKeyInput('');
    onNotify('Senha do Administrador redefinida com sucesso!', 'success');
  };

  const handleCopyKey = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2000);
      onNotify('Chave de recuperação copiada!', 'info');
    } catch {
      onNotify('Selecione e copie o código manualmente ou baixe o arquivo .txt.', 'info');
    }
  };

  const subtitleText =
    gateMode === 'corrupted'
      ? 'Verificação de Segurança'
      : generatedRecoveryKey
      ? 'Guarde sua Chave de Recuperação'
      : gateMode === 'first_admin_setup'
      ? 'Configuração do Primeiro Administrador'
      : gateMode === 'claim_legacy_admin'
      ? 'Defina Sua Senha de Administrador'
      : recoveryViewOpen
      ? 'Recuperação de Senha do Administrador'
      : 'Portal de Acesso Exclusivo';

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 overflow-hidden zinc-login-backdrop select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Autenticação obrigatória no ${BRAND_CONFIG.productName}`}
    >
      {/* Art-Deco geometric arches, gold lines, flowing satin ribbons & 4-point sparkles */}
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

        <polygon points="0,0 240,0 410,360 110,430" fill="url(#zincLightRayL)" />
        <polygon points="1440,0 1200,0 1030,360 1330,430" fill="url(#zincLightRayR)" />

        <g fill="none" stroke="url(#zincGoldLine)" strokeLinecap="round">
          <path d="M 330 900 L 330 430 A 390 390 0 0 1 1110 430 L 1110 900" strokeWidth="1.25" opacity="0.65" />
          <path d="M 368 900 L 368 430 A 352 352 0 0 1 1072 430 L 1072 900" strokeWidth="0.9" opacity="0.45" />
          <path d="M 426 900 L 426 420 A 294 294 0 0 1 1014 420 L 1014 900" strokeWidth="1.15" opacity="0.55" />
          <path d="M 456 900 L 456 420 A 264 264 0 0 1 984 420 L 984 900" strokeWidth="0.75" opacity="0.32" />
          <path d="M 105 900 L 105 470 A 150 150 0 0 1 405 470" strokeWidth="1.05" opacity="0.48" />
          <path d="M 185 900 L 185 520 A 90 90 0 0 1 365 520" strokeWidth="0.8" opacity="0.3" />
          <path d="M 1035 470 A 150 150 0 0 1 1335 470 L 1335 900" strokeWidth="1.05" opacity="0.48" />
          <path d="M 1075 520 A 90 90 0 0 1 1255 520 L 1255 900" strokeWidth="0.8" opacity="0.3" />
        </g>

        <g fill="none" stroke="url(#zincGoldLine)" strokeWidth="1.2">
          <path d="M 60 60 L 160 60 L 160 155 L 60 155 Z" opacity="0.6" />
          <path d="M 60 108 L 310 108 M 110 60 L 110 840 M 60 792 L 320 792" opacity="0.55" />
          <path d="M 60 745 L 160 745 L 160 840 L 60 840 Z" opacity="0.6" />
          <path d="M 0 190 L 125 65 M 0 225 L 160 65 M 0 710 L 130 840 M 0 675 L 165 840" opacity="0.45" />
          <path d="M 0 385 L 68 450 L 0 515 M 0 405 L 48 450 L 0 495" opacity="0.62" />
          <path d="M 1280 60 L 1380 60 L 1380 155 L 1280 155 Z" opacity="0.6" />
          <path d="M 1130 108 L 1380 108 M 1330 60 L 1330 840 M 1120 792 L 1380 792" opacity="0.55" />
          <path d="M 1280 745 L 1380 745 L 1380 840 L 1280 840 Z" opacity="0.6" />
          <path d="M 1440 190 L 1315 65 M 1440 225 L 1280 65 M 1440 710 L 1310 840 M 1440 675 L 1275 840" opacity="0.45" />
          <path d="M 1440 385 L 1372 450 L 1440 515 M 1440 405 L 1392 450 L 1440 495" opacity="0.62" />
          <line x1="250" y1="60" x2="1190" y2="60" stroke="url(#zincGoldLineSoft)" strokeWidth="0.9" />
          <line x1="250" y1="840" x2="1190" y2="840" stroke="url(#zincGoldLineSoft)" strokeWidth="0.9" />
        </g>

        <circle cx="160" cy="155" r="32" fill="url(#zincCornerGlow)" />
        <circle cx="1280" cy="155" r="32" fill="url(#zincCornerGlow)" />
        <circle cx="160" cy="745" r="28" fill="url(#zincCornerGlow)" />
        <circle cx="1280" cy="745" r="28" fill="url(#zincCornerGlow)" />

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
          <path
            d="M 10 648 C 125 568, 228 712, 375 655"
            fill="none"
            stroke="url(#zincRibbonLeftSheen)"
            strokeWidth="10"
            opacity="0.26"
          />
        </g>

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
        </g>

        <g>
          <StarFourPoint x={160} y={155} size={13} opacity={0.95} className="zinc-sparkle-twinkle" />
          <StarFourPoint x={1280} y={155} size={13} opacity={0.95} className="zinc-sparkle-twinkle-slow" />
          <StarFourPoint x={160} y={745} size={11} opacity={0.9} className="zinc-sparkle-twinkle-slow" />
          <StarFourPoint x={1280} y={745} size={11} opacity={0.9} className="zinc-sparkle-twinkle" />
          <StarFourPoint x={988} y={248} size={8} opacity={0.85} className="zinc-sparkle-twinkle" />
          <StarFourPoint x={1056} y={366} size={10} opacity={0.9} className="zinc-sparkle-twinkle-slow" />
          <StarFourPoint x={410} y={732} size={9} opacity={0.85} className="zinc-sparkle-twinkle" />
        </g>
      </svg>

      {/* Translucent royal-blue glassmorphism card with double champagne-gold border (NO X close button) */}
      <div className="zinc-animate-in zinc-login-card relative z-10 w-full max-w-[28.5rem] max-h-[94vh] overflow-y-auto rounded-[1.15rem] px-8 pt-6 pb-7">
        <div
          className="pointer-events-none absolute inset-[0.42rem] rounded-[0.82rem] border border-[#E6C983]/55"
          aria-hidden="true"
        />

        <span className="pointer-events-none absolute top-[0.58rem] left-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]" aria-hidden="true" />
        <span className="pointer-events-none absolute top-[0.58rem] right-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-[0.58rem] left-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-[0.58rem] right-[0.58rem] w-[0.34rem] h-[0.34rem] rounded-full bg-gradient-to-br from-[#FFF1C4] to-[#B78D38] shadow-[0_0_4px_rgba(243,216,148,0.6)]" aria-hidden="true" />

        {/* Centered emblem, title & ornate divider */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="relative mb-2 flex items-center justify-center">
            <LocaDecoraEmblemSvg />
          </div>

          <h1 className="zinc-gold-title font-serif font-bold text-[1.65rem] sm:text-[1.85rem] leading-tight tracking-[0.03em]">
            {BRAND_CONFIG.productName}
          </h1>
          <p className="font-serif text-[0.82rem] text-[#F5ECD4]/95 leading-snug mt-0.5 tracking-[0.015em] max-w-[22rem]">
            {BRAND_CONFIG.tagline}
          </p>
          <p className="text-[0.65rem] font-semibold tracking-[0.16em] text-[#E6CE96]/90 uppercase mt-1.5">
            {subtitleText}
          </p>

          <svg viewBox="0 0 320 20" className="w-full max-w-[18.5rem] h-[1rem] mt-2 mb-3.5" aria-hidden="true">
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
            <path d="M 122 10 Q 134 2 146 10 Q 152 14 156 10 M 198 10 Q 186 2 174 10 Q 168 14 164 10" fill="none" stroke="#EAD093" strokeWidth="1.05" strokeLinecap="round" />
            <path d="M 160 5 L 163 10 L 160 15 L 157 10 Z" fill="#FFF0C4" opacity="0.92" />
          </svg>
        </div>

        {/* 1) Modo: Corrupted storage */}
        {gateMode === 'corrupted' && (
          <div className="relative z-10 flex flex-col gap-3.5">
            <div className="rounded-[0.65rem] bg-[#7F1D1D]/75 border border-[#FCA5A5]/60 p-3.5 text-[0.78rem] text-[#FEE2E2] leading-relaxed flex gap-2.5">
              <ShieldAlert className="w-5 h-5 shrink-0 text-[#FCA5A5] mt-0.5" />
              <div>
                <p className="font-bold">Arquivo de usuários local corrompido</p>
                <p className="mt-1 text-[#FECACA]">
                  Para não apagar seus registros automaticamente, o {BRAND_CONFIG.shortName} manteve o arquivo original intacto. Se você tiver um backup salvo, restaure-o antes ou reinicie apenas o cadastro de acesso abaixo para criar um novo Administrador.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-[0.75rem] text-[#F4ECDC] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmCorruptedReset}
                onChange={(e) => setConfirmCorruptedReset(e.target.checked)}
                className="mt-0.5 accent-[#E4BE6E]"
              />
              <span>Confirmo que desejo reiniciar o cadastro de acesso para configurar um novo Administrador.</span>
            </label>

            <button
              type="button"
              disabled={!confirmCorruptedReset}
              onClick={() => {
                resetAfterCorruption();
                setConfirmCorruptedReset(false);
                onNotify('Cadastro de acesso reiniciado. Crie seu Administrador agora.', 'info');
              }}
              className="zinc-gold-btn w-full py-2.5 px-4 rounded-[0.55rem] font-bold text-[0.84rem] disabled:opacity-45 cursor-pointer"
            >
              Configurar novo Administrador
            </button>
          </div>
        )}

        {/* 2) Tela de confirmação da Chave Mestra de Recuperação após criar/migrar admin */}
        {gateMode !== 'corrupted' && generatedRecoveryKey && (
          <div className="relative z-10 flex flex-col gap-3.5">
            <div className="rounded-[0.65rem] bg-[#0B1F68]/75 border border-[#E6CE96]/55 p-3.5 text-[0.77rem] text-[#F5ECD4] leading-relaxed flex gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#4ADE80] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-white">Administrador configurado com sucesso!</p>
                <p className="mt-1 text-[#DCE4FA]">
                  Anote ou baixe a <strong>Chave Mestra de Recuperação</strong> abaixo. Ela é exibida apenas uma vez e permite redefinir sua senha caso você a esqueça.
                </p>
              </div>
            </div>

            <div className="rounded-[0.65rem] bg-[#061240] border border-[#E6CE96]/65 px-3.5 py-3 text-center">
              <p className="text-[0.66rem] uppercase tracking-[0.14em] text-[#E6CE96]/85 font-semibold">
                Chave Mestra de Recuperação
              </p>
              <p className="mt-1 font-mono text-[0.98rem] font-bold tracking-[0.08em] text-[#FFF0C4] select-all">
                {generatedRecoveryKey}
              </p>
              <div className="mt-2.5 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyKey(generatedRecoveryKey)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#163398]/70 hover:bg-[#1E40AF] border border-[#DFBC72]/50 text-[0.74rem] font-semibold text-[#FFF4D2] cursor-pointer"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey ? 'Copiada' : 'Copiar chave'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadRecoveryKeyTxt(companyName, recoveryOwnerEmail, generatedRecoveryKey)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#163398]/70 hover:bg-[#1E40AF] border border-[#DFBC72]/50 text-[0.74rem] font-semibold text-[#FFF4D2] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar (.txt)
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-[0.75rem] text-[#F4ECDC] cursor-pointer">
              <input
                type="checkbox"
                checked={recoverySavedAck}
                onChange={(e) => setRecoverySavedAck(e.target.checked)}
                className="mt-0.5 accent-[#E4BE6E]"
              />
              <span>Confirmo que salvei minha Chave Mestra de Recuperação em local seguro.</span>
            </label>

            <button
              type="button"
              disabled={!recoverySavedAck}
              onClick={() => {
                setGeneratedRecoveryKey(null);
                confirmRecoveryKeySaved();
                onNotify(`Bem-vindo ao ${BRAND_CONFIG.productName}! Acesso de Administrador liberado.`, 'success');
              }}
              className="zinc-gold-btn w-full py-2.5 px-4 rounded-[0.55rem] font-bold text-[0.86rem] disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Entrar no sistema</span>
            </button>
          </div>
        )}

        {/* 3) Modo: Primeiro Administrador ou Migração Segura (claim_legacy_admin) */}
        {gateMode !== 'corrupted' &&
          !generatedRecoveryKey &&
          (gateMode === 'first_admin_setup' || gateMode === 'claim_legacy_admin') && (
            <form onSubmit={handleAdminSetupSubmit} className="relative z-10 flex flex-col gap-3">
              {gateMode === 'claim_legacy_admin' ? (
                <div className="rounded-[0.55rem] bg-[#1E3A8A]/70 border border-[#93C5FD]/45 px-3.5 py-2.5 text-[0.74rem] text-[#E0F2FE] leading-relaxed">
                  <strong>Atualização de segurança:</strong> seus dados da loja continuam preservados. Defina uma <strong>senha própria</strong> para o Administrador e remova as antigas contas de demonstração.
                </div>
              ) : (
                <div className="rounded-[0.55rem] bg-[#0B1F68]/70 border border-[#E6CE96]/40 px-3.5 py-2.5 text-[0.74rem] text-[#E8EEFC] leading-relaxed flex items-start gap-2">
                  <UserPlus className="w-4 h-4 text-[#F0D594] shrink-0 mt-0.5" />
                  <span>
                    Cadastre o <strong>primeiro Administrador</strong> com sua própria senha. Nenhuma senha padrão de demonstração está ativa.
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="zinc-setup-name" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                  Nome completo do Administrador
                </label>
                <input
                  id="zinc-setup-name"
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="Ex.: Maria Clara Oliveira"
                  className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3.5 py-2 text-[0.82rem] text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-[1fr_7.5rem] gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="zinc-setup-email" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                    E-mail de acesso
                  </label>
                  <input
                    id="zinc-setup-email"
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="voce@sualocadora.com.br"
                    autoComplete="email"
                    className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3 py-2 text-[0.82rem] text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="zinc-setup-pin" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                    PIN PDV (4 díg.)
                  </label>
                  <input
                    id="zinc-setup-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={setupPin}
                    onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3 py-2 text-[0.82rem] text-white text-center tracking-[0.25em] placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="zinc-setup-pass" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                  Senha própria (mín. 6 caracteres)
                </label>
                <div className="relative">
                  <input
                    id="zinc-setup-pass"
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={setupPass}
                    onChange={(e) => setSetupPass(e.target.value)}
                    placeholder="Crie uma senha forte"
                    autoComplete="new-password"
                    className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 pl-3.5 pr-10 py-2 text-[0.82rem] text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#E6CE96]/78 hover:text-[#FFF0C4] cursor-pointer p-1"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {setupPass.length > 0 && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${(setupStrength.score / 4) * 100}%`,
                          backgroundColor: setupStrength.color,
                        }}
                      />
                    </div>
                    <span className="text-[0.68rem] font-bold text-[#FFF0C4]">
                      {setupStrength.label}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="zinc-setup-pass-confirm" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                  Confirmar senha
                </label>
                <input
                  id="zinc-setup-pass-confirm"
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={setupPassConfirm}
                  onChange={(e) => setSetupPassConfirm(e.target.value)}
                  placeholder="Repita a senha"
                  autoComplete="new-password"
                  className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3.5 py-2 text-[0.82rem] text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                />
              </div>

              {errorMsg && (
                <div className="rounded-[0.55rem] bg-[#7F1D1D]/75 border border-[#FCA5A5]/60 px-3.5 py-2 text-[0.75rem] text-[#FEE2E2] font-medium">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                className="zinc-gold-btn mt-1 w-full py-2.5 px-4 rounded-[0.55rem] font-bold text-[0.85rem] flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  {gateMode === 'claim_legacy_admin'
                    ? 'Ativar minha senha e continuar'
                    : 'Criar Administrador e gerar chave'}
                </span>
              </button>
            </form>
          )}

        {/* 4) Modo: Login normal OU Recuperação de senha via Chave Mestra */}
        {gateMode === 'login' && !generatedRecoveryKey && (
          recoveryViewOpen ? (
            rotatedRecoveryKey ? (
              <div className="relative z-10 flex flex-col gap-3.5">
                <div className="rounded-[0.65rem] bg-[#0B1F68]/75 border border-[#E6CE96]/55 p-3.5 text-[0.76rem] text-[#F5ECD4] leading-relaxed">
                  <p className="font-bold text-white">Senha redefinida com sucesso!</p>
                  <p className="mt-1 text-[#DCE4FA]">
                    Sua chave anterior foi invalidada. Guarde esta <strong>nova Chave Mestra</strong> para futuras emergências:
                  </p>
                </div>

                <div className="rounded-[0.65rem] bg-[#061240] border border-[#E6CE96]/65 px-3.5 py-3 text-center">
                  <p className="font-mono text-[0.96rem] font-bold tracking-[0.08em] text-[#FFF0C4] select-all">
                    {rotatedRecoveryKey}
                  </p>
                  <div className="mt-2.5 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyKey(rotatedRecoveryKey)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#163398]/70 hover:bg-[#1E40AF] border border-[#DFBC72]/50 text-[0.73rem] font-semibold text-[#FFF4D2] cursor-pointer"
                    >
                      {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey ? 'Copiada' : 'Copiar'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadRecoveryKeyTxt(companyName, recEmail, rotatedRecoveryKey)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#163398]/70 hover:bg-[#1E40AF] border border-[#DFBC72]/50 text-[0.73rem] font-semibold text-[#FFF4D2] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Baixar (.txt)
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRotatedRecoveryKey(null);
                    setRecoveryViewOpen(false);
                    setErrorMsg(null);
                  }}
                  className="zinc-gold-btn w-full py-2.5 px-4 rounded-[0.55rem] font-bold text-[0.84rem] cursor-pointer"
                >
                  Voltar para entrar com a nova senha
                </button>
              </div>
            ) : (
              <form onSubmit={handleRecoverSubmit} className="relative z-10 flex flex-col gap-3">
                <div className="rounded-[0.55rem] bg-[#0B1F68]/70 border border-[#E6CE96]/35 px-3.5 py-2.5 text-[0.73rem] text-[#DCE4FA] leading-relaxed">
                  <p>
                    Use o e-mail do <strong>Administrador</strong> e sua <strong>Chave Mestra de Recuperação</strong> (ex.: <span className="font-mono">ZINC-...</span>).
                  </p>
                  <p className="mt-1 text-[#A9B9E6]">
                    Colaboradores devem solicitar a redefinição diretamente a um Administrador em Equipe Usuários.
                  </p>
                </div>

                <div className="space-y-1">
                  <label htmlFor="zinc-rec-email" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                    E-mail do Administrador
                  </label>
                  <input
                    id="zinc-rec-email"
                    type="email"
                    required
                    value={recEmail}
                    onChange={(e) => setRecEmail(e.target.value)}
                    placeholder="admin@sualocadora.com.br"
                    autoComplete="email"
                    className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3.5 py-2 text-[0.82rem] text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="zinc-rec-key" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                    Chave Mestra de Recuperação
                  </label>
                  <input
                    id="zinc-rec-key"
                    type="text"
                    required
                    value={recKeyInput}
                    onChange={(e) => setRecKeyInput(e.target.value)}
                    placeholder="ZINC-XXXX-XXXX-XXXX-XXXX"
                    className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3.5 py-2 text-[0.82rem] font-mono text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="zinc-rec-pass" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                    Nova senha (mín. 6 caracteres)
                  </label>
                  <input
                    id="zinc-rec-pass"
                    type="password"
                    required
                    minLength={6}
                    value={recNewPass}
                    onChange={(e) => setRecNewPass(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3.5 py-2 text-[0.82rem] text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                  />
                  {recNewPass.length > 0 && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${(recStrength.score / 4) * 100}%`,
                            backgroundColor: recStrength.color,
                          }}
                        />
                      </div>
                      <span className="text-[0.68rem] font-bold text-[#FFF0C4]">
                        {recStrength.label}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="zinc-rec-pass-confirm" className="text-[0.74rem] font-semibold text-[#F4ECDC] block">
                    Confirmar nova senha
                  </label>
                  <input
                    id="zinc-rec-pass-confirm"
                    type="password"
                    required
                    minLength={6}
                    value={recNewPassConfirm}
                    onChange={(e) => setRecNewPassConfirm(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="w-full rounded-[0.55rem] border border-[#E6CE96]/42 bg-[#0B1E63]/55 px-3.5 py-2 text-[0.82rem] text-white placeholder:text-[#A9B9E6]/65 focus:border-[#F0D594] focus:outline-none"
                  />
                </div>

                {errorMsg && (
                  <div className="rounded-[0.55rem] bg-[#7F1D1D]/75 border border-[#FCA5A5]/60 px-3.5 py-2 text-[0.75rem] text-[#FEE2E2] font-medium">
                    {errorMsg}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryViewOpen(false);
                      setErrorMsg(null);
                    }}
                    className="px-3.5 py-2.5 rounded-[0.55rem] bg-[#0B1F68]/70 hover:bg-[#163398]/75 border border-[#E6CE96]/40 text-[0.8rem] font-semibold text-[#F5ECD4] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Voltar
                  </button>
                  <button
                    type="submit"
                    className="zinc-gold-btn flex-1 py-2.5 px-4 rounded-[0.55rem] font-bold text-[0.84rem] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>Redefinir senha</span>
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleLoginSubmit} className="relative z-10 flex flex-col gap-3.5">
              {lockedReason === 'inactivity' && (
                <div className="rounded-[0.55rem] bg-[#92400E]/65 border border-[#FCD34D]/60 px-3.5 py-2 text-[0.75rem] text-[#FEF3C7] font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#FCD34D]" />
                  <span>
                    Sessão bloqueada por inatividade ({inactivityMinutes} min). Digite seu e-mail e senha para continuar.
                  </span>
                </div>
              )}

              {lockedReason === 'manual' && (
                <div className="rounded-[0.55rem] bg-[#0B1F68]/70 border border-[#93C5FD]/45 px-3.5 py-2 text-[0.75rem] text-[#DBEAFE] font-medium">
                  Sessão encerrada com segurança. Entre novamente para continuar.
                </div>
              )}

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
                    autoComplete="username"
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
                className="zinc-gold-btn mt-1 w-full py-2.5 px-4 rounded-[0.55rem] font-bold text-[0.86rem] flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF0C4]"
              >
                <Lock className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                <span>Entrar no sistema</span>
              </button>

              <div className="pt-2 border-t border-[#E6C983]/22 flex items-center justify-between text-[0.73rem]">
                <span className="text-[#A9B9E6]/85">Sessão protegida</span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setRecoveryViewOpen(true);
                  }}
                  className="text-[#F3DC9F] hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer hover:underline"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Esqueci minha senha
                </button>
              </div>
            </form>
          )
        )}
      </div>
    </div>
  );
};
