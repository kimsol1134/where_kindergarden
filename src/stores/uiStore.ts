import { create } from 'zustand';

interface UIState {
  isAreaPickerOpen: boolean;
  setAreaPickerOpen: (open: boolean) => void;
  isFavoritesPanelOpen: boolean;
  compareBarHeight: number;
  toast: { message: string; type: 'success' | 'error' } | null;
  setFavoritesPanelOpen: (open: boolean) => void;
  setCompareBarHeight: (height: number) => void;
  showToast: (message: string, type: 'success' | 'error') => void;
  dismissToast: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  isAreaPickerOpen: false,
  setAreaPickerOpen: (isAreaPickerOpen) => set({ isAreaPickerOpen }),
  isFavoritesPanelOpen: false,
  compareBarHeight: 0,
  toast: null,
  setFavoritesPanelOpen: (open) => set({ isFavoritesPanelOpen: open }),
  setCompareBarHeight: (height) => set({ compareBarHeight: height }),
  showToast: (message, type) => set({ toast: { message, type } }),
  dismissToast: () => set({ toast: null }),
}));
