import { create } from "zustand";

export interface PendingCursor {
  line: number;
  column: number;
}

interface SessionStore {
  /** Cursor from the restored session, waiting for the editor to apply it. */
  pendingCursor: PendingCursor | null;
  setPendingCursor: (cursor: PendingCursor | null) => void;
}

/**
 * Transient state that only exists while booting. Kept separate from the
 * document store so restoring a caret position never re-renders panes.
 */
export const useSessionStore = create<SessionStore>()((set) => ({
  pendingCursor: null,
  setPendingCursor: (pendingCursor) => set({ pendingCursor }),
}));
