import React from 'react';
import {
  APP_VERSION,
  NAV_ITEMS,
  type NavRouteId,
  type SidebarTheme,
} from '../../design/tokens';
import { ZincLogo } from '../brand/ZincLogo';

interface SidebarProps {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  theme: SidebarTheme;
  customLogoUrl?: string | null;
  allowedRoutes?: Set<NavRouteId>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onSelectRoute,
  theme,
  customLogoUrl,
  allowedRoutes,
}) => {
  const isLight = theme === 'light';
  const visibleItems = allowedRoutes
    ? NAV_ITEMS.filter((item) => allowedRoutes.has(item.id))
    : NAV_ITEMS;

  let lastSectionShown: string | undefined;

  return (
    <aside
      className={`h-full w-[clamp(220px,14.5vw,300px)] shrink-0 flex flex-col justify-between select-none transition-colors duration-200 ${
        isLight ? 'zinc-sidebar-light' : 'zinc-sidebar-dark'
      }`}
      aria-label="Menu principal"
    >
      {/* Logo block (centered 4:3 3D gold crown emblem, compact on shorter screens) */}
      <div className="zinc-compact-logo-wrap pt-2.5 pb-1.5 shrink-0 w-full flex items-center justify-center">
        <ZincLogo theme={theme} customImageUrl={customLogoUrl} />
      </div>

      {/* Flat fixed-order navigation items (respects user permissions) */}
      <nav className="flex-1 min-h-0 flex flex-col px-0 py-0.5 overflow-hidden">
        <div className="flex flex-col min-h-0 h-full justify-start gap-[0.14rem]">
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
                    className={`zinc-compact-section px-5 pt-2 pb-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.09em] shrink-0 ${
                      isLight ? 'text-[#9690AE]' : 'text-[#8E8AAE]'
                    }`}
                  >
                    {item.section}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onSelectRoute(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`zinc-compact-nav-item mx-2.5 h-[2.02rem] px-2.5 rounded-[0.625rem] flex items-center justify-between gap-2 text-left transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E5B65B] ${
                    isActive
                      ? isLight
                        ? 'bg-[#F1E9F6] text-[#7A2A8C] font-bold'
                        : 'bg-[#5B2FD8] text-white font-bold shadow-[0_4px_12px_rgba(91,47,216,0.38)]'
                      : isLight
                      ? 'text-[#3F3B57] font-medium hover:bg-[#F5F2FA]'
                      : 'text-white/88 font-medium hover:bg-[#5B2FD8]/28 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className="w-[1.08rem] h-[1.08rem] shrink-0"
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

                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span
                      className="w-[1.22rem] h-[1.22rem] rounded-full text-white text-[0.68rem] font-bold flex items-center justify-center shrink-0 zinc-tabular"
                      style={{
                        backgroundColor:
                          item.badgeTone === 'green' ? '#22C55E' : '#B0185A',
                      }}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </nav>

      {/* Subtle footer version */}
      <div
        className={`px-4 py-2 text-center text-[0.66rem] shrink-0 ${
          isLight ? 'text-[#8E8AAE]' : 'text-white/40'
        }`}
      >
        ZiNC Decor &amp; Festas v{APP_VERSION}
      </div>
    </aside>
  );
};
