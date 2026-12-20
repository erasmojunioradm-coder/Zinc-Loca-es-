import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckCheck,
  LogOut,
  Minus,
  Search,
  Square,
  User,
  X,
  Zap,
} from 'lucide-react';
import { DEMO_USER_NAME, type NavRouteId } from '../../design/tokens';
import type { SystemAlertItem } from '../../modules/painel/dashboardEngine';

interface TopBarProps {
  alerts: SystemAlertItem[];
  unreadCount: number;
  readAlertIds: string[];
  onMarkAlertRead: (id: string) => void;
  onMarkAllAlertsRead: () => void;
  onNavigateRoute: (route: NavRouteId) => void;
  userName?: string;
  roleLabel?: string;
  onSwitchUser?: () => void;
  onOpenQuickCheck: () => void;
  onOpenGlobalSearch: () => void;
  onWindowAction: (action: 'minimize' | 'maximize' | 'close') => void;
}

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function formatClock(now: Date) {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return {
    dateStr: `${dd}/${mm}/${yyyy}`,
    subStr: `${WEEKDAYS_PT[now.getDay()]} · ${hh}:${min}`,
  };
}

type AlertFilter = 'todos' | 'atrasos' | 'contratos' | 'estoque' | 'sistema';

export const TopBar: React.FC<TopBarProps> = ({
  alerts,
  unreadCount,
  readAlertIds,
  onMarkAlertRead,
  onMarkAllAlertsRead,
  onNavigateRoute,
  userName = DEMO_USER_NAME,
  roleLabel,
  onSwitchUser,
  onOpenQuickCheck,
  onOpenGlobalSearch,
  onWindowAction,
}) => {
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [filter, setFilter] = useState<AlertFilter>('todos');

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock(new Date())), 30000);
    return () => window.clearInterval(id);
  }, []);

  const readSet = useMemo(() => new Set(readAlertIds), [readAlertIds]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (filter === 'todos') return true;
      if (filter === 'atrasos') {
        return a.category === 'atraso_devolucao' || a.category === 'pagamento_vencido';
      }
      if (filter === 'contratos') {
        return (
          a.category === 'sem_assinatura' ||
          a.category === 'sem_separacao' ||
          a.category === 'expirando'
        );
      }
      if (filter === 'estoque') {
        return a.category === 'estoque_minimo' || a.category === 'lista_espera';
      }
      return a.category === 'backup' || a.category === 'nova_versao' || a.category === 'erro_sistema';
    });
  }, [alerts, filter]);

  return (
    <header className="zinc-titlebar-drag relative z-30 h-[clamp(52px,6.6vh,72px)] shrink-0 bg-white/85 backdrop-blur-sm border-b border-[#ECEAF7]/80 px-5 flex items-center justify-between gap-4 select-none zinc-no-print">
      {/* Left: user greeting + quick switch */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-[2.5rem] h-[2.5rem] rounded-full bg-[#EFEAFE] border border-[#DDD4FB] flex items-center justify-center shrink-0">
          <User className="w-[1.25rem] h-[1.25rem] text-[#5B2FD8]" strokeWidth={2} />
        </div>
        <div className="min-w-0 leading-tight">
          <p className="text-[0.92rem] font-bold text-[#1E1B3A] truncate">
            Olá, {userName}!
          </p>
          <p className="text-[0.74rem] text-[#6B6A86] truncate">
            {roleLabel ? `${roleLabel} · ` : ''}Seja bem-vindo ao seu sistema de locações.
          </p>
        </div>
        {onSwitchUser && (
          <button
            type="button"
            onClick={onSwitchUser}
            title="Trocar usuário"
            className="zinc-titlebar-no-drag ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9FE] hover:bg-[#EFEAFE] text-[#5B2FD8] text-[0.72rem] font-semibold border border-[#E3DCFA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            Trocar usuário
          </button>
        )}
      </div>

      {/* Right: actions, alerts, clock, and frameless window controls */}
      <div className="zinc-titlebar-no-drag flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenQuickCheck}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F2FF] hover:bg-[#EAE3FF] text-[#5B2FD8] text-[0.78rem] font-semibold border border-[#E3DCFA] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B2FD8]"
          title="Consulta rápida de disponibilidade (F2)"
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Consulta rápida</span>
          <kbd className="text-[0.66rem] px-1.5 py-0.5 rounded bg-white text-[#6B6A86] border border-[#E3DCFA] font-mono">
            F2
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenGlobalSearch}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F6FC] text-[#4B4968] text-[0.78rem] font-semibold border border-[#E3E0F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B2FD8]"
          title="Buscar em tudo (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Buscar em tudo</span>
          <kbd className="text-[0.66rem] px-1.5 py-0.5 rounded bg-[#F5F4FB] text-[#6B6A86] border border-[#E3E0F2] font-mono">
            Ctrl+K
          </kbd>
        </button>

        {/* Live Notification Bell Alert Center */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setAlertsOpen((v) => !v)}
            aria-label="Alertas e notificações"
            className="relative p-2 rounded-lg text-[#4B4968] hover:bg-[#F3F2FA] hover:text-[#5B2FD8] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B2FD8]"
          >
            <Bell className="w-[1.15rem] h-[1.15rem]" />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[1rem] h-[1rem] px-0.5 rounded-full bg-[#DC2626] text-white text-[0.62rem] font-bold flex items-center justify-center zinc-tabular">
                {unreadCount}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div className="zinc-animate-in absolute right-0 top-[calc(100%+0.5rem)] w-[24rem] bg-white border border-[#ECEAF7] shadow-xl rounded-2xl overflow-hidden z-40">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#ECEAF7]">
                <span className="text-[0.84rem] font-bold text-[#1E1B3A]">
                  Central de Alertas ({unreadCount} não lido(s))
                </span>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllAlertsRead}
                      className="text-[0.7rem] text-[#5B2FD8] font-semibold inline-flex items-center gap-1 cursor-pointer hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Marcar todas
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(false)}
                    className="text-[0.72rem] text-[#6B6A86] font-semibold cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>

              {/* Filter pills */}
              <div className="flex items-center gap-1 px-3 py-2 bg-[#FAF9FE] border-b border-[#ECEAF7] overflow-x-auto">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'atrasos', label: 'Atrasos' },
                    { id: 'contratos', label: 'Contratos' },
                    { id: 'estoque', label: 'Estoque' },
                    { id: 'sistema', label: 'Sistema' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`px-2 py-0.5 rounded-md text-[0.68rem] font-semibold whitespace-nowrap cursor-pointer ${
                      filter === f.id
                        ? 'bg-[#5B2FD8] text-white'
                        : 'text-[#5C5B75] hover:bg-[#ECEAF7]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="max-h-[22rem] overflow-y-auto divide-y divide-[#F3F2FA]">
                {filteredAlerts.length === 0 ? (
                  <div className="px-4 py-6 text-center text-[0.76rem] text-[#8E8AAE]">
                    Nenhum alerta nesta categoria.
                  </div>
                ) : (
                  filteredAlerts.map((a) => {
                    const isRead = readSet.has(a.id);
                    return (
                      <div
                        key={a.id}
                        className={`px-4 py-2.5 flex items-start justify-between gap-2 transition-colors ${
                          isRead ? 'bg-white opacity-60' : 'bg-[#FAF9FE]/60 hover:bg-[#F3F2FA]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[0.76rem] font-bold ${
                              a.severity === 'red'
                                ? 'text-[#B91C1C]'
                                : a.severity === 'amber'
                                ? 'text-[#B45309]'
                                : 'text-[#1D4ED8]'
                            }`}
                          >
                            {a.title}
                          </p>
                          <p className="text-[0.7rem] text-[#6B6A86] mt-0.5">{a.description}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              onMarkAlertRead(a.id);
                              onNavigateRoute(a.route);
                              setAlertsOpen(false);
                            }}
                            className="px-2 py-1 rounded-md bg-[#EFEAFE] text-[#5B2FD8] text-[0.68rem] font-bold hover:bg-[#E1D8FD] cursor-pointer"
                          >
                            {a.actionLabel}
                          </button>
                          {!isRead && (
                            <button
                              type="button"
                              onClick={() => onMarkAlertRead(a.id)}
                              title="Marcar como lida"
                              className="p-1 rounded-md text-[#6B6A86] hover:bg-[#ECEAF7] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Vertical divider */}
        <div className="w-px h-7 bg-[#E5E3F3] mx-0.5" aria-hidden="true" />

        {/* Live date & time */}
        <div className="flex items-center gap-2 text-[#1E1B3A] shrink-0">
          <Calendar className="w-[1.05rem] h-[1.05rem] text-[#5B2FD8]" />
          <div className="leading-tight">
            <p className="text-[0.78rem] font-bold zinc-tabular">{clock.dateStr}</p>
            <p className="text-[0.68rem] text-[#6B6A86] zinc-tabular">{clock.subStr}</p>
          </div>
        </div>

        {/* Electron frameless window controls */}
        <div className="zinc-titlebar-no-drag flex items-center gap-0.5 ml-1 pl-2 border-l border-[#ECEAF7]">
          <button
            type="button"
            onClick={() => onWindowAction('minimize')}
            aria-label="Minimizar"
            title="Minimizar"
            className="zinc-titlebar-no-drag w-7 h-7 rounded-md flex items-center justify-center text-[#6B6A86] hover:bg-[#F3F2FA] hover:text-[#1E1B3A] transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onWindowAction('maximize')}
            aria-label="Maximizar"
            title="Maximizar / Restaurar"
            className="zinc-titlebar-no-drag w-7 h-7 rounded-md flex items-center justify-center text-[#6B6A86] hover:bg-[#F3F2FA] hover:text-[#1E1B3A] transition-colors cursor-pointer"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onWindowAction('close')}
            aria-label="Fechar"
            title="Fechar"
            className="zinc-titlebar-no-drag w-7 h-7 rounded-md flex items-center justify-center text-[#6B6A86] hover:bg-[#DC2626] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
