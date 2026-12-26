import React from 'react';
import {
  APP_VERSION,
  NAV_ITEMS,
  type NavRouteId,
  type SidebarTheme,
} from '../../design/tokens';
import { BRAND_CONFIG } from '../../config/brand.config';
import { ZincLogo } from '../brand/ZincLogo';

interface SidebarProps {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  theme: SidebarTheme;
  customLogoUrl?: string | null;
  allowedRoutes?: Set<NavRouteId>;
  badgeOverrides?: Partial<Record<NavRouteId, number>>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onSelectRoute,
  theme,
  customLogoUrl,
  allowedRoutes,
  badgeOverrides,
}) => {
  const isLight = theme === 'light';
  const visibleItems = allowedRoutes
    ? NAV_ITEMS.filter((item) => allowedRoutes.has(item.id))
    : NAV_ITEMS;

  let lastSectionShown: string | undefined;

  return (
    <aside
      className={`zinc-no-print h-screen w-[clamp(228px,15.2vw,308px)] shrink-0 flex flex-col select-none transition-colors duration-200 ${
        isLight ? 'zinc-sidebar-light' : 'zinc-sidebar-dark'
      }`}
      aria-label="Menu principal"
    >
      {/* Logo block (fixed at top, centered 4:3 3D gold crown emblem) */}
      <div className="zinc-compact-logo-wrap pt-1 pb-0.5 shrink-0 w-full flex items-center justify-center">
        <ZincLogo theme={theme} customImageUrl={customLogoUrl} />
      </div>

      {/* Scrollable navigation items (respects user permissions, never clips bottom links) */}
      <nav
        className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-0 py-0.5 zinc-sidebar-scroll ${
          isLight ? 'zinc-sidebar-scroll-light' : 'zinc-sidebar-scroll-dark'
        }`}
      >
        <div className="flex flex-col justify-start gap-[0.06rem] pb-1.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeRoute;
            const showSection =
              Boolean(item.section) && item.section !== lastSectionShown;
            if (item.section) lastSectionShown = item.section;

            return (
              <React.Fragment key={item.id}>
                {showSection && (
                  <div
                    className={`zinc-compact-section px-5 pt-1.5 pb-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em] shrink-0 ${
                      isLight ? 'text-[#7C88A8]' : 'text-[#A7B5DC]'
                    }`}
                  >
                    {item.section}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onSelectRoute(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`zinc-compact-nav-item mx-2.5 h-[1.82rem] px-2.5 rounded-[0.625rem] flex items-center justify-between gap-2 text-left transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#DFBC72] ${
                    isActive
                      ? isLight
                        ? 'bg-[#E8EEFC] text-[#163BB8] font-bold border border-[#D4E0FA]/90'
                        : 'bg-gradient-to-r from-[#1E47D1] to-[#163BB8] text-white font-bold border border-[#DFBC72]/40 shadow-[0_4px_12px_rgba(14,39,128,0.45)]'
                      : isLight
                      ? 'text-[#2E3D66] font-medium hover:bg-[#F1F5FC] hover:text-[#163BB8]'
                      : 'text-white/88 font-medium hover:bg-[#1E47D1]/30 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[1.02rem] h-[1.02rem] shrink-0 ${
                        isActive && !item.iconAccent
                          ? isLight
                            ? 'text-[#163BB8]'
                            : 'text-[#F3DC9F]'
                          : ''
                      }`}
                      strokeWidth={1.75}
                      style={
                        item.iconAccent && !(isActive && !isLight)
                          ? { color: item.iconAccent }
                          : undefined
                      }
                    />
                    <span className="text-[0.84rem] leading-none truncate">
                      {item.label}
                    </span>
                  </span>

                  {(() => {
                    const count =
                      badgeOverrides && typeof badgeOverrides[item.id] === 'number'
                        ? badgeOverrides[item.id]
                        : item.badgeCount;
                    if (typeof count !== 'number' || count <= 0) return null;
                    return (
                      <span
                        className="w-[1.22rem] h-[1.22rem] rounded-full text-white text-[0.68rem] font-bold flex items-center justify-center shrink-0 zinc-tabular"
                        style={{
                          backgroundColor:
                            item.badgeTone === 'green' ? '#22C55E' : '#B0185A',
                        }}
                      >
                        {count}
                      </span>
                    );
                  })()}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </nav>

      {/* Subtle footer version (fixed at bottom) */}
      <div
        className={`px-4 py-1.5 text-center text-[0.68rem] shrink-0 ${
          isLight ? 'text-[#7C88A8]' : 'text-[#DFBC72]/65'
        }`}
      >
        {BRAND_CONFIG.productName} v{APP_VERSION}
      </div>
    </aside>
  );
};
