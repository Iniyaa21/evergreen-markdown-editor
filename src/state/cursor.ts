import { create } from "zustand";

interface CursorState {
  line: number;
  column: number;
  selectedChars: number;
  setCursor: (line: number, column: number, selectedChars: number) => void;
}

/** Kept apart from the document store so cursor movement never re-renders panes. */
export const useCursorStore = create<CursorState>()((set, get) => ({
  line: 1,
  column: 1,
  selectedChars: 0,
  setCursor: (line, column, selectedChars) => {
    const current = get();
    if (
      current.line === line &&
      current.column === column &&
      current.selectedChars === selectedChars
    ) {
      return;
    }
    set({ line, column, selectedChars });
  },
}));
