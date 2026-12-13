import { useEffect } from "react";
import { saveCurrentDocument } from "@/fs/documents";
import { isSessionRestorePending } from "@/fs/session";
import { useDocumentStore } from "@/state/document";
import { useSettingsStore } from "@/state/settings";

/**
 * Debounced auto-save. Only reacts to genuine edits of a saved document, and
 * never overwrites a file that changed on disk without asking (handled by the
 * save flow's conflict check).
 */
export function useAutoSave() {
  const autoSave = useSettingsStore((state) => state.autoSave);
  const autoSaveDelay = useSettingsStore((state) => state.autoSaveDelay);

  useEffect(() => {
    if (!autoSave) return;

    let timer: number | null = null;

    const unsubscribe = useDocumentStore.subscribe((state, previous) => {
      // Never auto-save content that was just rehydrated from the session.
      if (isSessionRestorePending()) return;
      if (state.content === previous.content) return;
      if (!state.path) return;
      if (state.content === state.baseline) return;
      if (state.saveState === "saving") return;

      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        const current = useDocumentStore.getState();
        if (!current.path) return;
        if (current.content === current.baseline) return;
        void saveCurrentDocument({ silent: true });
      }, autoSaveDelay);
    });

    return () => {
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [autoSave, autoSaveDelay]);
}
