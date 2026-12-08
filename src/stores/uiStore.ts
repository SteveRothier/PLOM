import { create } from "zustand";
import { persist } from "zustand/middleware";

type ViewMode = "list" | "grid";

type UiState = {
  viewMode: ViewMode;
  navOpen: boolean;
  setViewMode: (viewMode: ViewMode) => void;
  setNavOpen: (navOpen: boolean) => void;
  toggleNav: () => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      viewMode: "list",
      navOpen: true,
      setViewMode: (viewMode) => set({ viewMode }),
      setNavOpen: (navOpen) => set({ navOpen }),
      toggleNav: () => set((state) => ({ navOpen: !state.navOpen })),
    }),
    { name: "plom-ui" },
  ),
);
