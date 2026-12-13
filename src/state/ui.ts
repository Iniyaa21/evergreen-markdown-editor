import { create } from "zustand";
import { persist } from "zustand/middleware";

const MIN_RATIO = 0.22;
const MAX_RATIO = 0.78;

interface UiState {
  splitRatio: number;
  editorVisible: boolean;
  previewVisible: boolean;
  syncScroll: boolean;
  settingsOpen: boolean;
  recentOpen: boolean;

  setSplitRatio: (ratio: number) => void;
  resetSplit: () => void;
  toggleEditor: () => void;
  togglePreview: () => void;
  showBothPanes: () => void;
  toggleSyncScroll: () => void;
  setSettingsOpen: (open: boolean) => void;
  setRecentOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      splitRatio: 0.5,
      editorVisible: true,
      previewVisible: true,
      syncScroll: false,
      settingsOpen: false,
      recentOpen: false,

      setSplitRatio: (ratio) =>
        set({ splitRatio: Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio)) }),

      resetSplit: () =>
        set({ splitRatio: 0.5, editorVisible: true, previewVisible: true }),

      toggleEditor: () => {
        const { editorVisible, previewVisible } = get();
        // Never hide both panes at once.
        if (editorVisible && !previewVisible) return;
        set({ editorVisible: !editorVisible });
      },

      togglePreview: () => {
        const { editorVisible, previewVisible } = get();
        if (previewVisible && !editorVisible) return;
        set({ previewVisible: !previewVisible });
      },

      showBothPanes: () => set({ editorVisible: true, previewVisible: true }),
      toggleSyncScroll: () => set({ syncScroll: !get().syncScroll }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      setRecentOpen: (recentOpen) => set({ recentOpen }),
    }),
    {
      name: "evergreen:layout",
      version: 1,
      partialize: (state) => ({
        splitRatio: state.splitRatio,
        editorVisible: state.editorVisible,
        previewVisible: state.previewVisible,
        syncScroll: state.syncScroll,
      }),
    },
  ),
);

export const SPLIT_LIMITS = { min: MIN_RATIO, max: MAX_RATIO };
