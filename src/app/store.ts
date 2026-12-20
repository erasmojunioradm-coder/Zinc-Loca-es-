import { create } from 'zustand';
import type { NavRouteId, SidebarTheme } from '../design/tokens';

interface AppState {
  activeRoute: NavRouteId;
  sidebarTheme: SidebarTheme;
  setActiveRoute: (route: NavRouteId) => void;
  setSidebarTheme: (theme: SidebarTheme) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeRoute: 'painel',
  sidebarTheme: 'light',
  setActiveRoute: (activeRoute) => set({ activeRoute }),
  setSidebarTheme: (sidebarTheme) => set({ sidebarTheme }),
}));
