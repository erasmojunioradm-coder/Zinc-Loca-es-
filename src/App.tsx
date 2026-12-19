import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  NAV_ITEMS,
  type NavRouteId,
  type SidebarTheme,
} from './design/tokens';
import { Sidebar } from './components/layout/Sidebar';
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
import { KitsView } from './modules/kits_galeria/KitsView';
import { GalleryView } from './modules/kits_galeria/GalleryView';
import { StockView } from './modules/estoque/StockView';
import { CustomersView } from './modules/clientes/CustomersView';
import { RentalsView } from './modules/locacao/RentalsView';
import { QuickAvailabilityModal } from './modules/locacao/QuickAvailabilityModal';
import { QuotesView } from './modules/orcamentos/QuotesView';
import { PdvView } from './modules/pdv/PdvView';
import { WhatsAppView } from './modules/whatsapp/WhatsAppView';
import { AgendaView } from './modules/agenda/AgendaView';
import { OperationsView } from './modules/operacao/OperationsView';
import { useOperationStore } from './modules/operacao/operationStore';
import {
  ZincModal,
  ZincToastContainer,
  type ToastItem,
} from './components/ui/ZincPrimitives';

export default function App() {
  const [activeRoute, setActiveRoute] = useState<NavRouteId>('painel');
  const [settingsTab, setSettingsTab] = useState<string | undefined>(undefined);
  const [sidebarTheme, setSidebarTheme] = useState<SidebarTheme>('dark');
  const [quickCheckOpen, setQuickCheckOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const users = useAccessStore((s) => s.users);
  const roles = useAccessStore((s) => s.roles);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const setLoginOpen = useAccessStore((s) => s.setLoginOpen);
  const dailySteps = useOperationStore((s) => s.dailySteps);
  const pendingDailyStepsCount = useMemo(
    () => dailySteps.filter((s) => s.status === 'pendente' || s.status === 'em_andamento').length,
    [dailySteps]
  );
  const badgeOverrides = useMemo(
    () => ({ etapas: pendingDailyStepsCount }) as Partial<Record<NavRouteId, number>>,
    [pendingDailyStepsCount]
  );

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) ?? users[0],
    [users, currentUserId]
  );
  const currentRole = useMemo(
    () => roles.find((r) => r.id === currentUser?.papelId) ?? roles[0],
    [roles, currentUser]
  );

  const allowedRoutes = useMemo(() => {
    const set = new Set<NavRouteId>();
    for (const item of NAV_ITEMS) {
      if (canAccessRoute(roles, currentRole.id, item.id)) {
        set.add(item.id);
      }
    }
    return set;
  }, [roles, currentRole.id]);

  // Se o usuário trocou de conta e não tem mais acesso à rota atual, volta para o Painel
  useEffect(() => {
    if (!allowedRoutes.has(activeRoute)) {
      setActiveRoute('painel');
    }
  }, [allowedRoutes, activeRoute]);

  const handleSelectRoute = useCallback((route: NavRouteId) => {
    setSettingsTab(undefined);
    setActiveRoute(route);
  }, []);

  const handleOpenDiagnostics = useCallback(() => {
    setSettingsTab('Diagnóstico');
    setActiveRoute('configuracoes');
  }, []);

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

  // Global keyboard shortcuts: F2 (Consulta rápida) and Ctrl+K (Busca global)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setQuickCheckOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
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

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    const list = NAV_ITEMS.filter(
      (item) =>
        allowedRoutes.has(item.id) &&
        (!q ||
          item.label.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q))
    );
    return list.slice(0, 6);
  }, [globalQuery, allowedRoutes]);

  return (
    <div className="w-screen h-screen overflow-hidden flex bg-[#F3F2FA] text-[#1E1B3A]">
      {/* Fixed-order sidebar respecting permissions */}
      <Sidebar
        activeRoute={activeRoute}
        onSelectRoute={handleSelectRoute}
        theme={sidebarTheme}
        allowedRoutes={allowedRoutes}
        badgeOverrides={badgeOverrides}
      />

      {/* Right column: TopBar + Main content */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <TopBar
          alertCount={3}
          userName={currentUser?.nome}
          roleLabel={currentRole?.name}
          onSwitchUser={() => setLoginOpen(true)}
          onOpenQuickCheck={() => setQuickCheckOpen(true)}
          onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
          onWindowAction={(msg) => notify(msg, 'info')}
        />

        <main className="flex-1 min-h-0 overflow-hidden">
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
              <RentalsView actorName={currentUser?.nome ?? 'Equipe ZiNC'} onNotify={notify} />
            )}

            {activeRoute === 'orcamentos' && (
              <QuotesView
                actorName={currentUser?.nome ?? 'Equipe ZiNC'}
                onOpenRentals={() => handleSelectRoute('locacao')}
                onNotify={notify}
              />
            )}

            {activeRoute === 'pdv' && (
              <PdvView actorName={currentUser?.nome ?? 'Equipe ZiNC'} onNotify={notify} />
            )}

            {activeRoute === 'whatsapp' && (
              <WhatsAppView actorName={currentUser?.nome ?? 'Equipe ZiNC'} onNotify={notify} />
            )}

            {activeRoute === 'etapas' && (
              <OperationsView
                actorName={currentUser?.nome ?? 'Equipe ZiNC'}
                onOpenStock={() => handleSelectRoute('estoque')}
                onNotify={notify}
              />
            )}

            {activeRoute === 'estoque' && (
              <StockView actorName={currentUser?.nome ?? 'Equipe ZiNC'} onNotify={notify} />
            )}

            {activeRoute === 'produtos' && (
              <CatalogView actorName={currentUser?.nome ?? 'Equipe ZiNC'} onNotify={notify} />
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

            {activeRoute !== 'painel' &&
              activeRoute !== 'agenda' &&
              activeRoute !== 'clientes' &&
              activeRoute !== 'locacao' &&
              activeRoute !== 'orcamentos' &&
              activeRoute !== 'pdv' &&
              activeRoute !== 'whatsapp' &&
              activeRoute !== 'etapas' &&
              activeRoute !== 'estoque' &&
              activeRoute !== 'produtos' &&
              activeRoute !== 'kits' &&
              activeRoute !== 'galeria' &&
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

      {/* Modal: Busca global (Ctrl+K) */}
      <ZincModal
        open={globalSearchOpen}
        title="Buscar em tudo (Ctrl+K)"
        subtitle="Navegue rapidamente pelos módulos permitidos ao seu usuário."
        onClose={() => setGlobalSearchOpen(false)}
      >
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-[#8E8AAE] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Digite um módulo (ex.: Locação, Estoque, PDV, WhatsApp)..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DEDBF0] bg-[#FAF9FE] text-[0.82rem] focus:bg-white focus:border-[#5B2FD8] focus:outline-none"
          />
        </div>
        <div className="rounded-xl border border-[#ECEAF7] divide-y divide-[#F3F2FA]">
          {searchResults.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  handleSelectRoute(item.id);
                  setGlobalSearchOpen(false);
                  setGlobalQuery('');
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#FAF8FF] transition-colors cursor-pointer"
              >
                <Icon className="w-4 h-4 text-[#5B2FD8] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.82rem] font-semibold text-[#1E1B3A]">{item.label}</p>
                  <p className="text-[0.72rem] text-[#6B6A86] truncate">{item.description}</p>
                </div>
                <span className="text-[0.68rem] text-[#8E8AAE] shrink-0">{item.phaseLabel}</span>
              </button>
            );
          })}
        </div>
      </ZincModal>

      <LoginOverlay onNotify={notify} />
      <FirstRunWizardModal onNotify={notify} />
      <ErrorCenterModal onNotify={notify} />
      <ErrorFloatingButton />
      <ZincToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
