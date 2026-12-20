import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useErrorStore } from './errorStore';

/**
 * Botão vermelho flutuante no canto inferior direito que aparece sempre que há erro aberto.
 */
export const ErrorFloatingButton: React.FC = () => {
  const errors = useErrorStore((s) => s.errors);
  const setModalOpen = useErrorStore((s) => s.setModalOpen);
  const selectError = useErrorStore((s) => s.selectError);

  const openErrors = errors.filter((e) => e.status === 'aberto');
  if (openErrors.length === 0) return null;

  const latest = openErrors[0];
  const label = `${latest.name}: ${latest.message}`.slice(0, 62);

  return (
    <button
      type="button"
      onClick={() => {
        selectError(latest.id);
        setModalOpen(true);
      }}
      className="zinc-no-print fixed bottom-4 right-4 z-[70] max-w-[26rem] text-left bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-2xl px-4 py-2.5 shadow-[0_10px_28px_rgba(220,38,38,0.42)] border border-[#FCA5A5]/40 flex items-center gap-3 transition-transform hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      title="Abrir Central de Erros e copiar relatório para a IA"
    >
      <div className="w-8 h-8 rounded-xl bg-white/18 flex items-center justify-center shrink-0">
        <AlertTriangle className="w-4.5 h-4.5" />
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex items-center gap-2">
          <span className="text-[0.8rem] font-bold truncate">
            Erro: {label}
          </span>
          {openErrors.length > 1 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white text-[#B91C1C] text-[0.65rem] font-bold zinc-tabular shrink-0">
              {openErrors.length}
            </span>
          )}
        </div>
        <p className="text-[0.68rem] text-white/90 truncate mt-0.5">
          {latest.friendlyHint}
        </p>
      </div>
    </button>
  );
};
