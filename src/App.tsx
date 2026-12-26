import { useCallback, useEffect, useMemo, useState } from 'react';
import { GraduationCap, RotateCcw, Search } from 'lucide-react';
import { BRAND_CONFIG } from './config/brand.config';
import { STORAGE_KEYS } from './config/storageKeys';
import {
  NAV_ITEMS,
  type NavRouteId,
  type SidebarTheme,
} from './design/tokens';
import { Sidebar } from './components/layout/Sidebar';
import { StorageHealthBanner } from './components/layout/StorageHealthBanner';
import { TopBar } from './components/layout/TopBar';
import { DashboardView } from './components/views/DashboardView';
import { ModulePlaceholderView } from './components/views/ModulePlaceholderView';
import { SettingsAndDesignView } from './components/views/SettingsAndDesignView';
import { ModuleErrorBoundary } from './modules/erros/ErrorBoundary';
import { ErrorFloatingButton } from './modules/erros/ErrorFloatingButton';
import { ErrorCenterModal } from './modules/erros/ErrorCenterModal';
import { useAccessStore } from './modules/acesso/accessStore';
import { canAccessRoute } from './modules/acesso/defaults';
import { LoginOverlay } from './modules/acesso/LoginOverlay';
import { FirstRunWizardModal } from './modules/acesso/FirstRunWizardModal';
import { TeamUsersView } from './modules/acesso/TeamUsersView';
import { AdministrationView } from './modules/acesso/AdministrationView';
import { CatalogView } from './modules/catalogo/CatalogView';
import { useCatalogStore } from './modules/catalogo/catalogStore';
import { KitsView } from './modules/kits_galeria/KitsView';
import { useKitsGalleryStore } from './modules/kits_galeria/kitsGalleryStore';
import { GalleryView } from './modules/kits_galeria/GalleryView';
import { StockView } from './modules/estoque/StockView';
import { CustomersView } from './modules/clientes/CustomersView';
import { useCustomersStore } from './modules/clientes/customersStore';
import { RentalsView } from './modules/locacao/RentalsView';
import { useRentalsStore } from './modules/locacao/rentalsStore';
import { QuickAvailabilityModal } from './modules/locacao/QuickAvailabilityModal';
import { QuotesView } from './modules/orcamentos/QuotesView';
import { CalculatorView } from './modules/calculadora/CalculatorView';
import { SalonLayoutView } from './modules/salao2d/SalonLayoutView';
import { AssistantView } from './modules/assistente/AssistantView';
import { useQuotesStore } from './modules/orcamentos/quotesStore';
import { PdvView } from './modules/pdv/PdvView';
import { WhatsAppView } from './modules/whatsapp/WhatsAppView';
import { AgendaView } from './modules/agenda/AgendaView';
import { OperationsView } from './modules/operacao/OperationsView';
import { ChecklistsView } from './modules/checklists/ChecklistsView';
import { LogisticsView } from './modules/logistica/LogisticsView';
import { PurchasesView } from './modules/compras/PurchasesView';
import { LoyaltyView } from './modules/fidelizacao/LoyaltyView';
import { FinanceView } from './modules/financeiro/FinanceView';
import { PricingSimulatorView } from './modules/precificacao/PricingSimulatorView';
import { ReportsView } from './modules/relatorios/ReportsView';
import { VitrineView } from './modules/vitrine/VitrineView';
import { UpdateWizardModal } from './modules/backup/UpdateWizardModal';
import { shouldRunDailyAutoBackup, useBackupStore } from './modules/backup/backupStore';
import { isRestoreWriteLocked } from './modules/backup/restoreLock';
import {
  runGlobalSearch,
  useAlertsStore,
  type GlobalSearchResultItem,
} from './modules/painel/dashboardEngine';
import { useLiveDashboardData } from './modules/painel/useLiveDashboardData';
import { getRepository } from './data/repository';
import { runSafeLocalStorageToDatabaseMigration } from './data/sqliteMigrationEngine';
import { HelpAndTrainingModal } from './modules/ajuda/HelpAndTrainingModal';
import {
  exitTrainingMode,
  inspectTrainingStateOnStartup,
  isTrainingModeActive,
  type TrainingStartupInspection,
} from './modules/ajuda/trainingMode';
import {
  ZincModal,
  ZincToastContainer,
  type ToastItem,
} from './components/ui/ZincPrimitives';

export default function App() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dbReady, setDbReady] = useState(() => typeof window === 'undefined');
  const [trainingRecovery, setTrainingRecovery] = useState<TrainingStartupInspection | null>(null);
  const [recoveringTraining, setRecoveringTraining] = useState(false);

  const isAuthenticated = useAccessStore((s) => s.isAuthenticated);
  const recoveryAckPending = useAccessStore((s) => s.recoveryAckPending);
  const users = useAccessStore((s) => s.users);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const authenticatedUser = useMemo(
    () => (isAuthenticated ? users.find((u) => u.id === currentUserId && u.ativo) : undefined),
    [isAuthenticated, users, currentUserId]
  );

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'warning' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const repo = getRepository();
        await repo.init();
        const migRes = await runSafeLocalStorageToDatabaseMigration(repo);
        if (!active) return;
        if (migRes.rolledBack) {
          notify(
            `Atenção: A migração para SQLite foi revertida automaticamente (${migRes.mismatches[0] || 'divergência'}). Seus dados continuam seguros.`,
            'warning'
          );
        }
        const trainingStatus = await inspectTrainingStateOnStartup();
        if (active && trainingStatus.active) {
          setTrainingRecovery(trainingStatus);
        }
        await useBackupStore.getState().syncSecretVaultStatus().catch(() => {});
      } catch {
        // Fallback silencioso para garantir renderização do applet
      } finally {
        if (active) {
          setDbReady(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [notify]);

  if (!dbReady) {
    return (
      <div className="w-screen h-screen flex flex-col items-center justify-center bg-[#071342] text-white">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2554E8] to-[#122B88] flex items-center justify-center shadow-lg border border-white/20">
            <span className="text-white font-black tracking-wider text-sm font-['Playfair_Display']">LD</span>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white font-['Playfair_Display']">
              {BRAND_CONFIG.productName}
            </h1>
            <p className="text-[0.7rem] text-[#8EA3D8] tracking-widest uppercase">
              Inicializando banco de dados local...
            </p>
          </div>
        </div>
        <div className="w-48 h-1 bg-white/10 rounded-full overflow-hidden">
          <div className="w-full h-full bg-[#3B82F6] animate-pulse rounded-full" />
        </div>
      </div>
    );
  }

  if (trainingRecovery?.active) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-[#071342] p-6">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-[#FDE68A] shadow-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6 text-[#B45309]" />
            </div>
            <div className="space-y-1">
              <h1 className="text-[1.1rem] font-bold text-[#0E1A3B]">
                Sessão de Treinamento interrompida
              </h1>
              <p className="text-[0.8rem] text-[#526082] leading-relaxed">
                O {BRAND_CONFIG.productName} foi fechado enquanto o Modo Treinamento estava ativo
                {trainingRecovery.startedAtIso
                  ? ` (iniciado em ${new Date(trainingRecovery.startedAtIso).toLocaleString('pt-BR')})`
                  : ''}
                . Para nunca misturar dados de exemplo com seus registros reais, restaure os dados oficiais antes de continuar.
              </p>
            </div>
          </div>

          {!trainingRecovery.hasValidSnapshot && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[0.76rem] text-[#991B1B]">
              A cópia automática pré-treinamento não foi localizada ou está incompleta. Use o arquivo de backup (.zip) salvo antes do treinamento em Administração → Backups.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F1F5FC]">
            {trainingRecovery.hasValidSnapshot ? (
              <button
                type="button"
                disabled={recoveringTraining}
                onClick={() => {
                  setRecoveringTraining(true);
                  void exitTrainingMode()
                    .then((res) => {
                      if (res.ok) {
                        setTrainingRecovery(null);
                        notify(
                          `Dados reais restaurados com segurança (${res.restoredKeys} módulos).`,
                          'success'
                        );
                      } else {
                        notify(res.error || 'Falha ao restaurar dados reais.', 'warning');
                      }
                    })
                    .finally(() => setRecoveringTraining(false));
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B45309] hover:bg-[#92400E] text-white text-[0.8rem] font-semibold cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-4 h-4" />
                {recoveringTraining ? 'Restaurando dados reais...' : 'Restaurar dados reais agora'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setTrainingRecovery(null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#163BB8] hover:bg-[#102D94] text-white text-[0.8rem] font-semibold cursor-pointer"
              >
                Abrir sistema para restaurar backup (.zip)
              </button>
            )}
          </div>
        </div>
        <ZincToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  if (!isAuthenticated || !authenticatedUser || recoveryAckPending) {
    return (
      <div className="w-screen h-screen overflow-hidden bg-[#071342]">
        <LoginOverlay onNotify={notify} />
        <ZincToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <>
      <AuthenticatedAppShell
        currentUser={authenticatedUser}
        notify={notify}
      />
      <ZincToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

const AuthenticatedAppShell: React.FC<{
  currentUser: ReturnType<typeof useAccessStore.getState>['users'][number];
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ currentUser, notify }) => {
  const [activeRoute, setActiveRoute] = useState<NavRouteId>('painel');
  const [settingsTab, setSettingsTab] = useState<string | undefined>(undefined);
  const [sidebarTheme, setSidebarThemeState] = useState<SidebarTheme>(() => {
    try {
      const migrated1304 = globalThis.localStorage?.getItem(STORAGE_KEYS.themeMigrated) === '1';
      const customized = globalThis.localStorage?.getItem(STORAGE_KEYS.sidebarThemeCustomized) === '1';
      if (!migrated1304) {
        globalThis.localStorage?.setItem(STORAGE_KEYS.themeMigrated, '1');
        if (!customized) {
          globalThis.localStorage?.setItem(STORAGE_KEYS.sidebarTheme, 'light');
          return 'light';
        }
      }
      const saved = globalThis.localStorage?.getItem(STORAGE_KEYS.sidebarTheme);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Fallback para tema claro padrão
    }
    return 'light';
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const repo = getRepository();
        await repo.init();
        const cfg = await repo.getById('configuracoes', 'cfg_aparencia_sistema');
        if (!active || !cfg) return;
        const customized = cfg.dados?.userCustomizedTheme === true;
        const dbTheme = cfg.dados?.sidebarTheme;
        if (customized && (dbTheme === 'dark' || dbTheme === 'light')) {
          setSidebarThemeState(dbTheme);
          globalThis.localStorage?.setItem(STORAGE_KEYS.sidebarTheme, dbTheme);
          globalThis.localStorage?.setItem(STORAGE_KEYS.sidebarThemeCustomized, '1');
        } else if (dbTheme === 'light') {
          setSidebarThemeState('light');
          globalThis.localStorage?.setItem(STORAGE_KEYS.sidebarTheme, 'light');
        }
      } catch {
        // Silencioso caso storage esteja indisponível
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setSidebarTheme = (theme: SidebarTheme) => {
    setSidebarThemeState(theme);
    try {
      globalThis.localStorage?.setItem(STORAGE_KEYS.sidebarTheme, theme);
      globalThis.localStorage?.setItem(STORAGE_KEYS.sidebarThemeCustomized, '1');
      globalThis.localStorage?.setItem(STORAGE_KEYS.themeMigrated, '1');
    } catch {
      // Ignora erro de armazenamento local
    }
    void (async () => {
      try {
        const repo = getRepository();
        const existing = await repo.getById('configuracoes', 'cfg_aparencia_sistema');
        if (existing) {
          await repo.update(
            'configuracoes',
            'cfg_aparencia_sistema',
            {
              chave: 'aparencia_sistema',
              sidebarTheme: theme,
              userCustomizedTheme: true,
            },
            'usuario'
          );
        }
      } catch {
        // Silencioso
      }
    })();
  };
  const [quickCheckOpen, setQuickCheckOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [trainingActive, setTrainingActive] = useState(() => isTrainingModeActive());
  const [trainingRestoring, setTrainingRestoring] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [selectedSearchIdx, setSelectedSearchIdx] = useState(0);

  const roles = useAccessStore((s) => s.roles);
  const inactivityMinutes = useAccessStore((s) => s.inactivityMinutes);
  const lockSession = useAccessStore((s) => s.lockSession);
  const touchActivity = useAccessStore((s) => s.touchActivity);
  const checkInactivityLock = useAccessStore((s) => s.checkInactivityLock);

  const customers = useCustomersStore((s) => s.customers);
  const rentals = useRentalsStore((s) => s.rentals);
  const quotes = useQuotesStore((s) => s.quotes);
  const products = useCatalogStore((s) => s.items);
  const kits = useKitsGalleryStore((s) => s.kits);

  const readAlertIds = useAlertsStore((s) => s.readAlertIds);
  const markAlertRead = useAlertsStore((s) => s.markRead);
  const markAllAlertsRead = useAlertsStore((s) => s.markAllRead);

  const { snapshot, alerts, unreadAlerts } = useLiveDashboardData();

  const badgeOverrides = useMemo(
    () =>
      ({
        locacao: snapshot.menuBadges.locacao,
        etapas: snapshot.menuBadges.etapas,
        whatsapp: snapshot.menuBadges.whatsapp,
      }) as Partial<Record<NavRouteId, number>>,
    [snapshot.menuBadges]
  );

  const currentRole = useMemo(
    () => roles.find((r) => r.id === currentUser.papelId) ?? roles[0],
    [roles, currentUser]
  );

  const allowedRoutes = useMemo(() => {
    const set = new Set<NavRouteId>();
    if (!currentRole) return set;
    for (const item of NAV_ITEMS) {
      if (canAccessRoute(roles, currentRole.id, item.id)) {
        set.add(item.id);
      }
    }
    return set;
  }, [roles, currentRole]);

  // Se o usuário trocou de conta e não tem mais acesso à rota atual, volta para o Painel
  useEffect(() => {
    if (!allowedRoutes.has(activeRoute)) {
      setActiveRoute('painel');
    }
  }, [allowedRoutes, activeRoute]);

  // Monitoramento real de bloqueio por inatividade
  useEffect(() => {
    let lastTouchSent = Date.now();

    const handleActivity = () => {
      const now = Date.now();
      if (checkInactivityLock(now)) return;
      if (now - lastTouchSent >= 4000) {
        lastTouchSent = now;
        touchActivity(now);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkInactivityLock(Date.now());
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'] as const;
    for (const evt of events) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(() => {
      checkInactivityLock(Date.now());
    }, 5000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, handleActivity);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [inactivityMinutes, touchActivity, checkInactivityLock]);

  const handleSelectRoute = useCallback((route: NavRouteId) => {
    setSettingsTab(undefined);
    setActiveRoute(route);
  }, []);

  const handleOpenDiagnostics = useCallback(() => {
    setSettingsTab('Diagnóstico');
    setActiveRoute('configuracoes');
  }, []);

  // Verificação silenciosa de atualização na inicialização e a cada 6h (sem travar offline)
  const checkFrequency = useBackupStore((s) => s.settings.checkFrequency);
  const snoozedDateIso = useBackupStore((s) => s.snoozedDateIso);
  const checkForUpdates = useBackupStore((s) => s.checkForUpdates);

  useEffect(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (checkFrequency === 'manual' || checkFrequency === 'nunca') return;
    if (snoozedDateIso === todayIso) return;
    const timer = window.setTimeout(() => {
      void checkForUpdates().catch(() => {});
    }, 1800);
    let intervalId: number | undefined;
    if (checkFrequency === '6h') {
      intervalId = window.setInterval(() => {
        void checkForUpdates().catch(() => {});
      }, 6 * 60 * 60 * 1000);
    }
    return () => {
      window.clearTimeout(timer);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [checkFrequency, snoozedDateIso, checkForUpdates]);

  // Agendador real de backup automático diário respeitando horário local configurado
  const autoDailyBackup = useBackupStore((s) => s.settings.autoDailyBackup);
  const autoBackupTime = useBackupStore((s) => s.settings.autoBackupTime);
  const lastBackupAtIso = useBackupStore((s) => s.settings.lastBackupAtIso);
  const createFullBackup = useBackupStore((s) => s.createFullBackup);

  useEffect(() => {
    if (!autoDailyBackup) return;
    let inFlight = false;
    const maybeRunAutoBackup = async () => {
      if (inFlight || isRestoreWriteLocked() || isTrainingModeActive()) return;
      const latestSettings = useBackupStore.getState().settings;
      if (!shouldRunDailyAutoBackup(latestSettings, new Date())) return;
      inFlight = true;
      try {
        const res = await createFullBackup({
          reason: 'automatico',
          actorName: 'Backup automático diário',
        });
        if (res.ok && res.record) {
          notify(`Backup automático diário concluído (${res.record.fileName}).`, 'success');
        } else if (!res.ok) {
          notify(res.error || 'Falha no backup automático diário.', 'warning');
        }
      } finally {
        inFlight = false;
      }
    };

    const startupTimer = window.setTimeout(() => {
      void maybeRunAutoBackup();
    }, 5000);
    const intervalId = window.setInterval(() => {
      void maybeRunAutoBackup();
    }, 60_000);

    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(intervalId);
    };
  }, [autoDailyBackup, autoBackupTime, lastBackupAtIso, createFullBackup, notify]);

  // Global keyboard shortcuts: F1 (Ajuda/Treinamento), F2 (Consulta rápida) and Ctrl+K (Busca global)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setHelpOpen(true);
      } else if (e.key === 'F2') {
        e.preventDefault();
        setQuickCheckOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSelectedSearchIdx(0);
        setGlobalSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const currentNavItem = useMemo(
    () => NAV_ITEMS.find((i) => i.id === activeRoute) ?? NAV_ITEMS[0],
    [activeRoute]
  );

  const searchResults = useMemo(
    () =>
      runGlobalSearch({
        query: globalQuery,
        allowedRoutes,
        navItems: NAV_ITEMS,
        customers,
        rentals,
        quotes,
        products,
        kits,
      }),
    [globalQuery, allowedRoutes, customers, rentals, quotes, products, kits]
  );

  const groupedResults = useMemo(() => {
    const groups = new Map<string, Array<{ item: GlobalSearchResultItem; flatIdx: number }>>();
    searchResults.forEach((item, idx) => {
      const arr = groups.get(item.group) ?? [];
      arr.push({ item, flatIdx: idx });
      groups.set(item.group, arr);
    });
    return Array.from(groups.entries());
  }, [searchResults]);

  const handleOpenSearchResult = (res: GlobalSearchResultItem) => {
    handleSelectRoute(res.route);
    setGlobalSearchOpen(false);
    setGlobalQuery('');
    setSelectedSearchIdx(0);
  };

  return (
    <div className="zinc-app-shell w-screen h-screen overflow-hidden flex bg-[#F1F5FC] text-[#0E1A3B]">
      {/* Fixed-order sidebar respecting permissions and live badges */}
      <Sidebar
        activeRoute={activeRoute}
        onSelectRoute={handleSelectRoute}
        theme={sidebarTheme}
        allowedRoutes={allowedRoutes}
        badgeOverrides={badgeOverrides}
      />

      {/* Right column: TopBar + Main content */}
      <div className="zinc-app-column flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <TopBar
          alerts={alerts}
          unreadCount={unreadAlerts.length}
          readAlertIds={readAlertIds}
          onMarkAlertRead={markAlertRead}
          onMarkAllAlertsRead={() => markAllAlertsRead(alerts.map((a) => a.id))}
          onNavigateRoute={handleSelectRoute}
          userName={currentUser.nome}
          roleLabel={currentRole?.name}
          onSwitchUser={() => lockSession('manual')}
          onOpenQuickCheck={() => setQuickCheckOpen(true)}
          onOpenGlobalSearch={() => {
            setSelectedSearchIdx(0);
            setGlobalSearchOpen(true);
          }}
          onOpenHelp={() => setHelpOpen(true)}
          onWindowAction={(action) => {
            const bridge = window.zincDesktop;
            if (bridge?.isDesktop) {
              if (action === 'minimize') {
                if (typeof bridge.minimizeWindow === 'function') bridge.minimizeWindow();
                else void bridge.windowAction('minimize');
              } else if (action === 'maximize') {
                if (typeof bridge.toggleMaximize === 'function') bridge.toggleMaximize();
                else if (typeof bridge.maximizeWindow === 'function') bridge.maximizeWindow();
                else void bridge.windowAction('maximize');
              } else if (action === 'close') {
                if (typeof bridge.closeWindow === 'function') bridge.closeWindow();
                else void bridge.windowAction('close');
              }
              return;
            }
            const labels: Record<'minimize' | 'maximize' | 'close', string> = {
              minimize: 'Minimizar janela (disponível no app desktop).',
              maximize: 'Maximizar / Restaurar janela (disponível no app desktop).',
              close: 'Fechar aplicativo (disponível no app desktop).',
            };
            notify(labels[action], 'info');
          }}
        />

        <StorageHealthBanner onOpenBackup={() => handleSelectRoute('administracao')} />

        {trainingActive && (
          <div className="shrink-0 bg-[#FFFBEB] border-b border-[#FDE68A] px-5 py-2 flex items-center justify-between gap-3 zinc-no-print">
            <div className="flex items-center gap-2 text-[0.76rem] text-[#92400E] min-w-0">
              <GraduationCap className="w-4 h-4 shrink-0 text-[#B45309]" />
              <span className="truncate">
                <strong>Modo Treinamento Ativo:</strong> alterações feitas agora ocorrem apenas na sandbox isolada e não afetam os dados reais.
              </span>
            </div>
            <button
              type="button"
              disabled={trainingRestoring}
              onClick={() => {
                setTrainingRestoring(true);
                void exitTrainingMode()
                  .then((res) => {
                    if (res.ok) {
                      setTrainingActive(false);
                      notify(
                        `Modo Treinamento encerrado (${res.restoredKeys} módulos reais restaurados).`,
                        'success'
                      );
                    } else {
                      notify(res.error || 'Falha ao restaurar dados reais.', 'warning');
                    }
                  })
                  .finally(() => setTrainingRestoring(false));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-[0.72rem] font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {trainingRestoring ? 'Restaurando...' : 'Encerrar e restaurar dados reais'}
            </button>
          </div>
        )}

        <main className="zinc-app-main flex-1 min-h-0 overflow-hidden">
          <ModuleErrorBoundary moduleName={currentNavItem.label} resetKey={activeRoute}>
            {activeRoute === 'painel' && (
              <DashboardView
                onNavigate={handleSelectRoute}
                onOpenDiagnostics={handleOpenDiagnostics}
                onNotify={notify}
              />
            )}

            {activeRoute === 'agenda' && (
              <AgendaView
                onOpenRentals={() => handleSelectRoute('locacao')}
                onNotify={notify}
              />
            )}

            {activeRoute === 'clientes' && <CustomersView onNotify={notify} />}

            {activeRoute === 'locacao' && (
              <RentalsView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute === 'orcamentos' && (
              <QuotesView
                actorName={currentUser?.nome ?? 'Equipe'}
                onOpenRentals={() => handleSelectRoute('locacao')}
                onNotify={notify}
              />
            )}

            {activeRoute === 'assistente' && (
              <AssistantView onNavigateRoute={handleSelectRoute} onNotify={notify} />
            )}

            {activeRoute === 'calculadora' && (
              <CalculatorView
                actorName={currentUser?.nome ?? 'Equipe'}
                onOpenQuotes={() => handleSelectRoute('orcamentos')}
                onNotify={notify}
              />
            )}

            {activeRoute === 'salao2d' && <SalonLayoutView onNotify={notify} />}

            {activeRoute === 'pdv' && (
              <PdvView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute === 'whatsapp' && (
              <WhatsAppView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute === 'etapas' && (
              <OperationsView
                actorName={currentUser?.nome ?? 'Equipe'}
                onOpenStock={() => handleSelectRoute('estoque')}
                onNotify={notify}
              />
            )}

            {activeRoute === 'checklists' && <ChecklistsView onNotify={notify} />}

            {activeRoute === 'logistica' && <LogisticsView onNotify={notify} />}
            {activeRoute === 'compras' && (
              <PurchasesView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}
            {activeRoute === 'fidelizacao' && <LoyaltyView onNotify={notify} />}

            {activeRoute === 'estoque' && (
              <StockView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute === 'produtos' && (
              <CatalogView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute === 'kits' && <KitsView onNotify={notify} />}

            {activeRoute === 'galeria' && <GalleryView onNotify={notify} />}

            {activeRoute === 'equipe' && <TeamUsersView onNotify={notify} />}

            {activeRoute === 'administracao' && <AdministrationView onNotify={notify} />}

            {activeRoute === 'configuracoes' && (
              <SettingsAndDesignView
                sidebarTheme={sidebarTheme}
                onChangeSidebarTheme={setSidebarTheme}
                onNotify={notify}
                initialTab={settingsTab}
              />
            )}

            {activeRoute === 'financeiro' && (
              <FinanceView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute === 'precificacao' && <PricingSimulatorView onNotify={notify} />}

            {activeRoute === 'relatorios' && (
              <ReportsView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute === 'vitrine' && (
              <VitrineView actorName={currentUser?.nome ?? 'Equipe'} onNotify={notify} />
            )}

            {activeRoute !== 'painel' &&
              activeRoute !== 'assistente' &&
              activeRoute !== 'agenda' &&
              activeRoute !== 'clientes' &&
              activeRoute !== 'locacao' &&
              activeRoute !== 'orcamentos' &&
              activeRoute !== 'calculadora' &&
              activeRoute !== 'salao2d' &&
              activeRoute !== 'pdv' &&
              activeRoute !== 'whatsapp' &&
              activeRoute !== 'etapas' &&
              activeRoute !== 'checklists' &&
              activeRoute !== 'logistica' &&
              activeRoute !== 'compras' &&
              activeRoute !== 'fidelizacao' &&
              activeRoute !== 'estoque' &&
              activeRoute !== 'produtos' &&
              activeRoute !== 'kits' &&
              activeRoute !== 'galeria' &&
              activeRoute !== 'financeiro' &&
              activeRoute !== 'precificacao' &&
              activeRoute !== 'relatorios' &&
              activeRoute !== 'vitrine' &&
              activeRoute !== 'equipe' &&
              activeRoute !== 'administracao' &&
              activeRoute !== 'configuracoes' && (
                <ModulePlaceholderView
                  item={currentNavItem}
                  onNavigate={handleSelectRoute}
                  onNotify={notify}
                />
              )}
          </ModuleErrorBoundary>
        </main>
      </div>

      {/* Modal: Consulta rápida de disponibilidade (F2) */}
      <QuickAvailabilityModal
        open={quickCheckOpen}
        onClose={() => setQuickCheckOpen(false)}
        onOpenRentals={() => handleSelectRoute('locacao')}
        onNotify={notify}
      />

      {/* Modal: Busca global real agrupada (Ctrl+K) */}
      <ZincModal
        open={globalSearchOpen}
        title="Buscar em tudo (Ctrl+K)"
        subtitle="Encontre clientes, contratos, orçamentos, produtos, kits, peças e módulos permitidos."
        onClose={() => setGlobalSearchOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={globalQuery}
            onChange={(e) => {
              setGlobalQuery(e.target.value);
              setSelectedSearchIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && searchResults.length > 0) {
                e.preventDefault();
                setSelectedSearchIdx((i) => (i + 1) % searchResults.length);
              } else if (e.key === 'ArrowUp' && searchResults.length > 0) {
                e.preventDefault();
                setSelectedSearchIdx((i) => (i - 1 + searchResults.length) % searchResults.length);
              } else if (e.key === 'Enter' && searchResults[selectedSearchIdx]) {
                e.preventDefault();
                handleOpenSearchResult(searchResults[selectedSearchIdx]);
              }
            }}
            placeholder="Digite nome, telefone, CPF/CNPJ, contrato (LOC-...), orçamento ou código..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CED8EC] bg-[#F5F8FE] text-[0.82rem] focus:bg-white focus:border-[#163BB8] focus:outline-none"
          />
        </div>

        <div className="max-h-[52vh] overflow-y-auto rounded-xl border border-[#DCE3F2] divide-y divide-[#DCE3F2]">
          {groupedResults.length === 0 ? (
            <div className="px-4 py-8 text-center text-[0.8rem] text-[#7C88A8]">
              Nenhum resultado encontrado para “{globalQuery}”.
            </div>
          ) : (
            groupedResults.map(([group, rows]) => (
              <div key={group}>
                <div className="px-3.5 py-1.5 bg-[#F5F8FE] text-[0.68rem] font-bold uppercase tracking-wider text-[#526082]">
                  {group}
                </div>
                <div className="divide-y divide-[#F1F5FC]">
                  {rows.map(({ item, flatIdx }) => {
                    const active = flatIdx === selectedSearchIdx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleOpenSearchResult(item)}
                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                          active ? 'bg-[#E8EEFC]' : 'hover:bg-[#F5F8FE]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[0.8rem] font-semibold text-[#0E1A3B] truncate">
                            {item.title}
                          </p>
                          <p className="text-[0.7rem] text-[#526082] truncate">{item.subtitle}</p>
                        </div>
                        {item.badge && (
                          <span className="px-2 py-0.5 rounded-md bg-white border border-[#DCE3F2] text-[0.66rem] font-semibold text-[#163BB8] shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
        <p className="mt-2 text-[0.68rem] text-[#7C88A8]">
          Dica: use as setas ↑ ↓ e pressione Enter para abrir o item selecionado.
        </p>
      </ZincModal>

      <HelpAndTrainingModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onNavigateRoute={handleSelectRoute}
        onTrainingStateChange={setTrainingActive}
        onNotify={notify}
      />

      <FirstRunWizardModal onNotify={notify} />
      <UpdateWizardModal actorName={currentUser.nome} onNotify={notify} />
      <ErrorCenterModal onNotify={notify} />
      <ErrorFloatingButton />
    </div>
  );
};
