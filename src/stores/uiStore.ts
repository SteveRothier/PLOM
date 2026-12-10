import { create } from "zustand";
import { persist } from "zustand/middleware";

type ViewMode = "list" | "grid";

export type SideTab = "assistant" | "comments" | "history" | "properties";
export type PlanTab = "plan" | "elements" | "search" | "comments" | "favorites";

export const zoomSteps = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 2] as const;

type UiState = {
  viewMode: ViewMode;
  navOpen: boolean;
  planDrawer: boolean;
  sideOpen: boolean;
  sideTab: SideTab;
  zoom: number;
  recentFonts: string[];
  reading: boolean;
  spellcheck: boolean;
  planWidth: number;
  planTab: PlanTab;
  favorites: Record<string, string[]>;
  setViewMode: (viewMode: ViewMode) => void;
  setNavOpen: (navOpen: boolean) => void;
  toggleNav: () => void;
  setPlanDrawer: (planDrawer: boolean) => void;
  setSideOpen: (sideOpen: boolean) => void;
  openSide: (tab: SideTab) => void;
  revealSide: (tab: SideTab) => void;
  setZoom: (zoom: number) => void;
  rememberFont: (id: string) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setReading: (reading: boolean) => void;
  toggleReading: () => void;
  toggleSpellcheck: () => void;
  togglePlan: () => void;
  setPlanWidth: (planWidth: number) => void;
  setPlanTab: (planTab: PlanTab) => void;
  toggleFavorite: (documentId: string, id: string) => void;
  moveFavorite: (documentId: string, id: string, index: number) => void;
};

function nearestZoomIndex(zoom: number) {
  let index = 0;
  zoomSteps.forEach((step, current) => {
    if (Math.abs(step - zoom) < Math.abs(zoomSteps[index] - zoom)) index = current;
  });
  return index;
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      viewMode: "list",
      navOpen: true,
      planDrawer: false,
      sideOpen: false,
      sideTab: "properties",
      zoom: 1,
      recentFonts: [],
      reading: false,
      spellcheck: true,
      planWidth: 260,
      planTab: "plan",
      favorites: {},
      setViewMode: (viewMode) => set({ viewMode }),
      setNavOpen: (navOpen) => set({ navOpen }),
      toggleNav: () => set((state) => ({ navOpen: !state.navOpen })),
      setPlanDrawer: (planDrawer) => set({ planDrawer }),
      setSideOpen: (sideOpen) => set({ sideOpen }),
      openSide: (tab) =>
        set((state) => ({
          sideTab: tab,
          sideOpen: !(state.sideOpen && state.sideTab === tab),
        })),
      revealSide: (tab) => set({ sideTab: tab, sideOpen: true }),
      setZoom: (zoom) => set({ zoom }),
      rememberFont: (id) =>
        set((state) => ({
          recentFonts: [id, ...state.recentFonts.filter((item) => item !== id)].slice(0, 4),
        })),
      zoomIn: () =>
        set((state) => {
          const index = nearestZoomIndex(state.zoom);
          return { zoom: zoomSteps[Math.min(zoomSteps.length - 1, index + 1)] };
        }),
      zoomOut: () =>
        set((state) => {
          const index = nearestZoomIndex(state.zoom);
          return { zoom: zoomSteps[Math.max(0, index - 1)] };
        }),
      setReading: (reading) => set({ reading }),
      toggleReading: () => set((state) => ({ reading: !state.reading })),
      toggleSpellcheck: () => set((state) => ({ spellcheck: !state.spellcheck })),
      setPlanWidth: (planWidth) => set({ planWidth: Math.min(360, Math.max(220, Math.round(planWidth))) }),
      setPlanTab: (planTab) => set({ planTab }),
      toggleFavorite: (documentId, id) =>
        set((state) => {
          const current = state.favorites[documentId] ?? [];
          const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
          return { favorites: { ...state.favorites, [documentId]: next } };
        }),
      moveFavorite: (documentId, id, index) =>
        set((state) => {
          const current = (state.favorites[documentId] ?? []).filter((item) => item !== id);
          const at = Math.max(0, Math.min(index, current.length));
          current.splice(at, 0, id);
          return { favorites: { ...state.favorites, [documentId]: current } };
        }),
      togglePlan: () => {
        const wide = window.matchMedia("(min-width: 768px)").matches;
        if (wide) set((state) => ({ navOpen: !state.navOpen }));
        else set({ planDrawer: !get().planDrawer });
      },
    }),
    {
      name: "plom-ui",
      partialize: (state) => ({
        viewMode: state.viewMode,
        navOpen: state.navOpen,
        sideOpen: state.sideOpen,
        sideTab: state.sideTab,
        zoom: state.zoom,
        recentFonts: state.recentFonts,
        spellcheck: state.spellcheck,
        planWidth: state.planWidth,
        planTab: state.planTab,
        favorites: state.favorites,
      }),
    },
  ),
);
