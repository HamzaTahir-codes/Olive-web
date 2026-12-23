import { create } from 'zustand';

interface CartUiState {
  drawerOpen: boolean;
  /** increments on each add, used to retrigger the badge bump animation */
  bumpKey: number;
  /** polite live-region message */
  announcement: string;
  openDrawer: () => void;
  closeDrawer: () => void;
  setDrawerOpen: (open: boolean) => void;
  bump: () => void;
  announce: (msg: string) => void;
}

export const useCartUi = create<CartUiState>((set) => ({
  drawerOpen: false,
  bumpKey: 0,
  announcement: '',
  openDrawer: () => set({ drawerOpen: true }),
  closeDrawer: () => set({ drawerOpen: false }),
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  bump: () => set((s) => ({ bumpKey: s.bumpKey + 1 })),
  announce: (announcement) => set({ announcement }),
}));
