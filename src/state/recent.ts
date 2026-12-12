import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface RecentEntry {
  path: string;
  name: string;
  openedAt: number;
}

const MAX_RECENT = 8;

interface RecentStore {
  entries: RecentEntry[];
  add: (entry: { path: string; name: string }) => void;
  remove: (path: string) => void;
  clear: () => void;
}

export const useRecentStore = create<RecentStore>()(
  persist(
    (set) => ({
      entries: [],
      add: ({ path, name }) =>
        set((state) => ({
          entries: [
            { path, name, openedAt: Date.now() },
            ...state.entries.filter((entry) => entry.path !== path),
          ].slice(0, MAX_RECENT),
        })),
      remove: (path) =>
        set((state) => ({
          entries: state.entries.filter((e) => e.path !== path),
        })),
      clear: () => set({ entries: [] }),
    }),
    { name: "evergreen:recent", version: 1 },
  ),
);
