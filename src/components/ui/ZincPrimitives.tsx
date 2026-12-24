import React, { useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

/* ---------- Button ---------- */
interface ZincButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold';
  size?: 'sm' | 'md';
}

export const ZincButton: React.FC<ZincButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-[0.65rem] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163BB8]';
  const sizes = {
    sm: 'text-[0.78rem] px-3 py-1.5',
    md: 'text-[0.84rem] px-4 py-2',
  };
  const variants = {
    primary: 'bg-[#163BB8] hover:bg-[#102D94] text-white shadow-sm',
    secondary: 'bg-[#E8EEFC] hover:bg-[#D7E2FA] text-[#163BB8]',
    outline: 'bg-white border border-[#CED8EC] hover:bg-[#F5F8FE] text-[#0E1A3B]',
    ghost: 'bg-transparent hover:bg-[#E8EEFC]/75 text-[#2E3D66]',
    danger: 'bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-sm',
    gold: 'zinc-gold-btn font-bold text-[#101A3B] shadow-sm',
  };

  return (
    <button
      type={props.type ?? 'button'}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

/* ---------- Card ---------- */
export const ZincCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`zinc-card ${className}`}>{children}</div>
);

/* ---------- Status Label (subtle inline text or quiet badge) ---------- */
export const ZincStatusTag: React.FC<{
  label: string;
  bg?: string;
  color?: string;
}> = ({ label, bg = '#E8EEFC', color = '#163BB8' }) => (
  <span
    className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[0.74rem] font-semibold whitespace-nowrap shrink-0"
    style={{ backgroundColor: bg, color }}
  >
    {label}
  </span>
);

/* ---------- Tabs ---------- */
export const ZincTabs: React.FC<{
  tabs: string[];
  activeTab: string;
  onChange: (tab: string) => void;
}> = ({ tabs, activeTab, onChange }) => (
  <div
    className="flex items-center gap-1 p-1 bg-[#DCE3F2]/75 rounded-xl w-fit max-w-full overflow-x-auto"
    role="tablist"
  >
    {tabs.map((tab) => {
      const isActive = tab === activeTab;
      return (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(tab)}
          className={`px-3.5 py-1.5 rounded-lg text-[0.8rem] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163BB8] ${
            isActive
              ? 'bg-white text-[#163BB8] shadow-sm'
              : 'text-[#526082] hover:text-[#0E1A3B]'
          }`}
        >
          {tab}
        </button>
      );
    })}
  </div>
);

/* ---------- Input & Select ---------- */
interface ZincInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const ZincInput: React.FC<ZincInputProps> = ({ label, className = '', id, ...props }) => (
  <label className="flex flex-col gap-1 w-full">
    {label && <span className="text-[0.78rem] font-semibold text-[#2E3D66]">{label}</span>}
    <input
      id={id}
      className={`w-full rounded-[0.65rem] border border-[#CED8EC] bg-white px-3 py-2 text-[0.84rem] text-[#0E1A3B] placeholder:text-[#7C88A8] focus:border-[#163BB8] focus:outline-none focus:ring-2 focus:ring-[#163BB8]/15 transition-all ${className}`}
      {...props}
    />
  </label>
);

interface ZincSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: Array<{ value: string; label: string }>;
}

export const ZincSelect: React.FC<ZincSelectProps> = ({
  label,
  options,
  className = '',
  ...props
}) => (
  <label className="flex flex-col gap-1 w-full">
    {label && <span className="text-[0.78rem] font-semibold text-[#2E3D66]">{label}</span>}
    <select
      className={`w-full rounded-[0.65rem] border border-[#CED8EC] bg-white px-3 py-2 text-[0.84rem] text-[#0E1A3B] focus:border-[#163BB8] focus:outline-none focus:ring-2 focus:ring-[#163BB8]/15 transition-all ${className}`}
      {...props}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  </label>
);

/* ---------- Modal ---------- */
interface ZincModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  hideHeaderOnPrint?: boolean;
}

export const ZincModal: React.FC<ZincModalProps> = ({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-[38rem]',
  hideHeaderOnPrint = false,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071342]/52 backdrop-blur-[2px] p-4 zinc-print-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zinc-modal-title"
      onClick={onClose}
    >
      <div
        className={`zinc-animate-in w-full ${maxWidthClass} bg-white rounded-2xl border border-[#DCE3F2] shadow-2xl overflow-hidden zinc-print-shell`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex items-start justify-between px-5 py-4 border-b border-[#DCE3F2] ${
            hideHeaderOnPrint ? 'zinc-no-print' : ''
          }`}
        >
          <div>
            <h2 id="zinc-modal-title" className="text-[1.05rem] font-bold text-[#0E1A3B]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[0.78rem] text-[#526082] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="zinc-no-print p-1.5 rounded-lg text-[#526082] hover:text-[#0E1A3B] hover:bg-[#F1F5FC] transition-colors cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};

/* ---------- Pagination ---------- */
export const ZincPagination: React.FC<{
  page: number;
  totalPages: number;
  totalItems: number;
  onChange: (page: number) => void;
}> = ({ page, totalPages, totalItems, onChange }) => (
  <div className="flex items-center justify-between text-[0.78rem] text-[#526082]">
    <span className="zinc-tabular">{totalItems} registros</span>
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Página anterior"
        className="p-1 rounded-md border border-[#CED8EC] bg-white hover:bg-[#F1F5FC] disabled:opacity-40 cursor-pointer"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
      <span className="px-2 font-semibold text-[#0E1A3B] zinc-tabular">
        {page} / {totalPages}
      </span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Próxima página"
        className="p-1 rounded-md border border-[#CED8EC] bg-white hover:bg-[#F1F5FC] disabled:opacity-40 cursor-pointer"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
);

/* ---------- Toast ---------- */
export interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'warning';
}

export const ZincToastContainer: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="zinc-no-print fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-[22rem] pointer-events-none">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning'
            ? AlertTriangle
            : Info;
        const accent =
          toast.tone === 'success'
            ? 'text-[#16A34A]'
            : toast.tone === 'warning'
            ? 'text-[#D97706]'
            : 'text-[#163BB8]';
        return (
          <div
            key={toast.id}
            className="zinc-animate-in pointer-events-auto flex items-center gap-2.5 bg-white border border-[#DCE3F2] shadow-lg rounded-xl px-3.5 py-2.5 text-[0.82rem] text-[#0E1A3B]"
          >
            <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Fechar aviso"
              className="text-[#7C88A8] hover:text-[#0E1A3B] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
