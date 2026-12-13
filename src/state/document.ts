import { create } from "zustand";
import type { DocumentPayload, SaveResult } from "@/fs/api";

export type SaveState = "clean" | "dirty" | "saving" | "error";

export interface DocumentMeta {
  path: string | null;
  name: string;
  modifiedMs: number | null;
}

export interface RestoredDocument {
  path: string | null;
  name: string;
  content: string;
  baseline: string;
  modifiedMs: number | null;
}

interface DocumentStore extends DocumentMeta {
  content: string;
  baseline: string;
  saveState: SaveState;
  lastError: string | null;

  setContent: (content: string) => void;
  load: (payload: DocumentPayload) => void;
  /**
   * Restores a document from a persisted session. Unlike {@link load} this
   * accepts a separate baseline, so unsaved edits stay marked as unsaved and
   * are never implicitly treated as the saved-on-disk version.
   */
  restore: (payload: RestoredDocument) => void;
  markSaving: () => void;
  markSaved: (result: SaveResult, savedContent: string) => void;
  markError: (message: string) => void;
  updateModifiedMs: (modifiedMs: number) => void;
  startNewDocument: () => void;
}

export const UNTITLED = "Untitled.md";

export const useDocumentStore = create<DocumentStore>()((set, get) => ({
  path: null,
  name: UNTITLED,
  modifiedMs: null,
  content: "",
  baseline: "",
  saveState: "clean",
  lastError: null,

  setContent: (content) => {
    if (content === get().content) return;
    const { baseline, saveState } = get();
    set({
      content,
      saveState:
        content === baseline
          ? "clean"
          : saveState === "saving"
            ? "saving"
            : "dirty",
      lastError: null,
    });
  },

  load: (payload) =>
    set({
      path: payload.path,
      name: payload.name,
      content: payload.content,
      baseline: payload.content,
      modifiedMs: payload.modifiedMs,
      saveState: "clean",
      lastError: null,
    }),

  restore: (payload) =>
    set({
      path: payload.path,
      name: payload.name,
      content: payload.content,
      baseline: payload.baseline,
      modifiedMs: payload.modifiedMs,
      saveState: payload.content === payload.baseline ? "clean" : "dirty",
      lastError: null,
    }),

  markSaving: () => set({ saveState: "saving", lastError: null }),

  markSaved: (result, savedContent) =>
    set((state) => ({
      path: result.path,
      name: result.name,
      baseline: savedContent,
      modifiedMs: result.modifiedMs,
      saveState: state.content === savedContent ? "clean" : "dirty",
      lastError: null,
    })),

  markError: (message) => set({ saveState: "error", lastError: message }),

  updateModifiedMs: (modifiedMs) => set({ modifiedMs }),

  startNewDocument: () =>
    set({
      path: null,
      name: UNTITLED,
      modifiedMs: null,
      content: "",
      baseline: "",
      saveState: "clean",
      lastError: null,
    }),
}));

export const selectIsDirty = (state: DocumentStore) =>
  state.content !== state.baseline;

export const useIsDirty = () => useDocumentStore(selectIsDirty);

export const useIsEmptyDocument = () =>
  useDocumentStore(
    (state) => state.path === null && state.content.trim().length === 0,
  );
