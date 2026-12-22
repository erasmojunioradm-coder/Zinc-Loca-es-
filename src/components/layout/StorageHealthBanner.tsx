import React, { useSyncExternalStore } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import {
  dismissStorageAlert,
  getStorageAlerts,
  subscribeStorageAlerts,
} from '../../shared/storage/safeLocalStorage';

interface StorageHealthBannerProps {
  onOpenBackup: () => void;
}

export const StorageHealthBanner: React.FC<StorageHealthBannerProps> = ({ onOpenBackup }) => {
  const alerts = useSyncExternalStore(
    subscribeStorageAlerts,
    getStorageAlerts,
    getStorageAlerts
  );

  if (alerts.length === 0) return null;

  const hasCorrupted = alerts.some((a) => a.kind === 'corrupted');
  const visibleAlerts = alerts.slice(0, 3);
  const remainingCount = alerts.length - visibleAlerts.length;

  return (
    <div
      role="alert"
      className={`mx-4 mt-2 rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-3 shrink-0 ${
        hasCorrupted
          ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
          : 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {hasCorrupted ? (
          <ShieldAlert className="w-4.5 h-4.5 shrink-0 mt-0.5 text-[#DC2626]" />
        ) : (
          <AlertTriangle className="w-4.5 h-4.5 shrink-0 mt-0.5 text-[#D97706]" />
        )}
        <div className="min-w-0 space-y-1">
          <p className="text-[0.78rem] font-bold">
            {hasCorrupted
              ? 'Dado salvo corrompido detectado — original preservado sem sobrescrever'
              : 'Atenção: falha ao salvar dados neste computador'}
          </p>
          <ul className="space-y-0.5 text-[0.73rem]">
            {visibleAlerts.map((alert) => (
              <li key={alert.id} className="flex items-center gap-2">
                <span className="truncate">{alert.message}</span>
                {alert.kind === 'save_failed' && (
                  <button
                    type="button"
                    aria-label={`Dispensar aviso de ${alert.moduleLabel}`}
                    onClick={() => dismissStorageAlert(alert.id)}
                    className="p-0.5 rounded hover:bg-black/10 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {remainingCount > 0 && (
            <p className="text-[0.7rem] font-semibold">
              + {remainingCount} outro(s) aviso(s) de armazenamento.
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenBackup}
        className={`shrink-0 px-3 py-1.5 rounded-lg text-[0.74rem] font-bold border cursor-pointer transition-colors ${
          hasCorrupted
            ? 'bg-white border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEE2E2]'
            : 'bg-white border-[#FCD34D] text-[#92400E] hover:bg-[#FEF3C7]'
        }`}
      >
        Abrir Backup
      </button>
    </div>
  );
};
